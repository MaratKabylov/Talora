import { randomUUID } from "node:crypto";

import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";
import { completeEmployeeAssessmentSessionAndGetPath } from "@/lib/employee-assessments/completion";
import { getEmployeeAssessmentByToken } from "@/lib/employee-assessments/public-data";

import { completeCandidateSessionAndGetPath } from "./completion";
import { controlSessionLeaseV2 } from "./session-control-v2";
import { getAssessmentByToken } from "./data";
import { jsonArg } from "@/lib/supabase/rpc-args";

const TOKEN_PATTERN = /^[a-f0-9]{64}$/i;

export const ASSESSMENT_INTEGRITY_EVENT_TYPES = [
  "focus_lost",
  "focus_returned",
  "clipboard_copy",
  "clipboard_cut",
  "clipboard_paste",
] as const;

export type AssessmentIntegrityEventType =
  (typeof ASSESSMENT_INTEGRITY_EVENT_TYPES)[number];

export type AssessmentAnswerDraft = {
  answerText?: string | null;
  leastOptionId?: string | null;
  mostOptionId?: string | null;
  matches?: Array<{ optionId: string; targetId: string }>;
  orderedOptionIds?: string[];
  scaleValue?: number | null;
  selectedOptionId?: string | null;
  selectedOptionIds?: string[];
};

export type CandidateSessionControlResponse =
  | {
      answerIsCorrect?: boolean | null;
      deadlineAt: string | null;
      incorrectFeedback?: string | null;
      savedAt?: string;
      status: "active";
    }
  | { retryAfterSeconds: number; status: "blocked" }
  | { redirectTo: string; status: "redirect" };

type InvitationRecord = {
  company_id: string;
  expires_at: string | null;
  id: string;
  owner_id: string;
  status: string;
};

type SessionRecord = {
  active_client_id_hash: string | null;
  active_device_id_hash: string | null;
  deadline_at: string | null;
  id: string;
  last_heartbeat_at: string | null;
  lease_expires_at: string | null;
  started_at: string | null;
  status: string;
  test_version_id: string;
  test_versions:
    | { settings_json: unknown }
    | Array<{ settings_json: unknown }>
    | null;
};

type AssessmentType = "candidate" | "employee";

type CandidateSessionAccess = {
  admin: ReturnType<typeof createAdminClient>;
  assessmentType: AssessmentType;
  invitation: InvitationRecord;
  session: SessionRecord;
};

export type ClientIdentity = {
  assessmentType?: AssessmentType;
  clientId: string;
  deviceId: string;
  sessionId: string;
  token: string;
};

type IntegrityEventInput = ClientIdentity & {
  clientEventId: string;
  clientOccurredAt?: string | null;
  eventType: AssessmentIntegrityEventType;
  metadata?: Record<string, unknown>;
  questionId?: string | null;
};

const identitySchema = z.object({
  assessmentType: z.enum(["candidate", "employee"]).default("candidate"),
  clientId: z.string().uuid(),
  deviceId: z.string().uuid(),
  sessionId: z.string().uuid(),
  token: z.string().regex(TOKEN_PATTERN),
});

function assessmentType(identity: ClientIdentity): AssessmentType {
  return identity.assessmentType ?? "candidate";
}

function assessmentRoot(identity: ClientIdentity) {
  return assessmentType(identity) === "employee"
    ? `/employee-assessment/${identity.token}`
    : `/assessment/${identity.token}`;
}

function sessionTable(type: AssessmentType) {
  return type === "employee" ? "employee_assessment_sessions" : "test_sessions";
}

function ownerColumn(type: AssessmentType) {
  return type === "employee" ? "participant_id" : "application_id";
}

function isPast(value: string | null) {
  return Boolean(value && new Date(value).getTime() <= Date.now());
}

async function redirectForAssessment(identity: ClientIdentity) {
  const type = assessmentType(identity);
  const assessment =
    type === "employee"
      ? await getEmployeeAssessmentByToken(identity.token)
      : await getAssessmentByToken(identity.token);
  if (assessment.availability === "completed") {
    return `${assessmentRoot(identity)}/complete`;
  }

  if (assessment.availability !== "active") {
    return assessmentRoot(identity);
  }

  const activeSession = assessment.sessions.find((session) => session.status === "in_progress");
  return activeSession
    ? `${assessmentRoot(identity)}/test/${activeSession.id}`
    : `${assessmentRoot(identity)}/profile`;
}

async function loadCandidateSessionAccess(
  identity: ClientIdentity,
): Promise<CandidateSessionAccess | null> {
  const parsed = identitySchema.safeParse(identity);
  if (!parsed.success) {
    return null;
  }

  const admin = createAdminClient();
  const type = parsed.data.assessmentType;
  const invitationTable =
    type === "employee" ? "employee_assessment_invitations" : "invitations";
  const invitationOwnerColumn = ownerColumn(type);
  const { data: invitationData, error: invitationError } = await admin
    .from(invitationTable)
    .select(`id, company_id, ${invitationOwnerColumn}, status, expires_at`)
    .eq("token", parsed.data.token)
    .maybeSingle();

  if (invitationError || !invitationData) {
    return null;
  }

  const invitationRow = invitationData as unknown as Record<string, unknown>;
  const ownerId = invitationRow[invitationOwnerColumn];
  if (typeof ownerId !== "string") {
    return null;
  }
  const invitation: InvitationRecord = {
    company_id: String(invitationRow.company_id),
    expires_at:
      typeof invitationRow.expires_at === "string" ? invitationRow.expires_at : null,
    id: String(invitationRow.id),
    owner_id: ownerId,
    status: String(invitationRow.status),
  };
  if (
    invitation.status !== "started" ||
    (invitation.expires_at && new Date(invitation.expires_at).getTime() <= Date.now())
  ) {
    return null;
  }

  const sessionColumns =
    "id, test_version_id, status, started_at, deadline_at, active_client_id_hash, active_device_id_hash, lease_expires_at, last_heartbeat_at, test_versions(settings_json)";
  const { data: sessionData, error: sessionError } = await (type === "employee"
    ? admin.from("employee_assessment_sessions").select(sessionColumns).eq("participant_id", invitation.owner_id)
    : admin.from("test_sessions").select(sessionColumns).eq("application_id", invitation.owner_id))
    .eq("id", parsed.data.sessionId)
    .maybeSingle();

  if (sessionError || !sessionData) {
    return null;
  }

  const session = sessionData as SessionRecord;
  if (session.status === "in_progress" && session.started_at && !session.deadline_at) {
    const { data: versionData, error: versionError } = await admin
      .from("test_versions")
      .select("duration_minutes")
      .eq("id", session.test_version_id)
      .maybeSingle();

    if (versionError) {
      throw new Error("Unable to load the assessment duration.");
    }

    const durationMinutes = versionData?.duration_minutes;
    if (typeof durationMinutes === "number") {
      session.deadline_at = new Date(
        new Date(session.started_at).getTime() + durationMinutes * 60_000,
      ).toISOString();
      const { error: deadlineError } = await admin
        .from(sessionTable(type))
        .update({ deadline_at: session.deadline_at })
        .eq("id", session.id)
        .is("deadline_at", null);

      if (deadlineError) {
        throw new Error("Unable to establish the assessment deadline.");
      }
    }
  }

  return { admin, assessmentType: type, invitation, session };
}

async function insertIntegrityEvent(
  access: CandidateSessionAccess,
  input: {
    clientEventId: string;
    clientOccurredAt?: string | null;
    eventType:
      | AssessmentIntegrityEventType
      | "concurrent_session_blocked"
      | "session_recovered"
      | "timer_expired";
    metadata?: Record<string, unknown>;
    questionId?: string | null;
  },
) {
  const event = {
    client_event_id: input.clientEventId,
    client_occurred_at: input.clientOccurredAt ?? null,
    company_id: access.invitation.company_id,
    event_type: input.eventType,
    metadata: jsonArg(input.metadata ?? {}),
    question_id: input.questionId ?? null,
    session_id: access.session.id,
  };
  const upsertOptions = { ignoreDuplicates: true, onConflict: "session_id,client_event_id" };
  const { error } = await (access.assessmentType === "employee"
    ? access.admin
        .from("employee_assessment_session_events")
        .upsert({ ...event, participant_id: access.invitation.owner_id }, upsertOptions)
    : access.admin
        .from("assessment_session_events")
        .upsert({ ...event, application_id: access.invitation.owner_id }, upsertOptions));

  if (error) {
    throw new Error("Unable to record the assessment integrity event.");
  }
}

async function expireCandidateSession(
  identity: ClientIdentity,
  access: CandidateSessionAccess,
  clientEventId: string = randomUUID(),
): Promise<CandidateSessionControlResponse> {
  await insertIntegrityEvent(access, {
    clientEventId,
    eventType: "timer_expired",
  });

  const redirectTo =
    access.assessmentType === "employee"
      ? await (async () => {
          const assessment = await getEmployeeAssessmentByToken(identity.token);
          if (assessment.availability !== "active") {
            return redirectForAssessment(identity);
          }
          return completeEmployeeAssessmentSessionAndGetPath(
            identity.token,
            assessment,
            identity.sessionId,
            "time_expired",
          );
        })()
      : await (async () => {
          const assessment = await getAssessmentByToken(identity.token);
          if (assessment.availability !== "active") {
            return redirectForAssessment(identity);
          }
          return completeCandidateSessionAndGetPath(
            identity.token,
            assessment,
            identity.sessionId,
            "time_expired",
          );
        })();
  return { redirectTo, status: "redirect" };
}

export async function claimCandidateSession(
  identity: ClientIdentity & { clientEventId: string },
): Promise<CandidateSessionControlResponse> {
  return controlCandidateSessionLeaseV2(identity, "claim", {
    clientEventId: identity.clientEventId,
  });
}

export async function heartbeatCandidateSession(
  identity: ClientIdentity,
): Promise<CandidateSessionControlResponse> {
  return controlCandidateSessionLeaseV2(identity, "heartbeat");
}

// Sent by a closing tab. Only the current owner's lease is shortened; any other
// outcome (not owner, terminal, expired) is ignored because nobody reads it.
export async function releaseCandidateSession(identity: ClientIdentity): Promise<{ status: "released" | "ignored" }> {
  if (!identitySchema.safeParse(identity).success) return { status: "ignored" };
  const response = await controlSessionLeaseV2(identity, "release");
  return { status: response.status === "released" ? "released" : "ignored" };
}

export async function recordCandidateSessionEvent(
  input: IntegrityEventInput,
): Promise<CandidateSessionControlResponse> {
  return controlCandidateSessionLeaseV2(input, "event", {
    clientEventId: input.clientEventId,
    clientOccurredAt: input.clientOccurredAt ?? null,
    eventType: input.eventType,
    metadata: input.metadata ?? {},
    questionId: input.questionId ?? null,
  });
}

// Only terminal paths need the existing assessment loader/completion pipeline.
// Active V2 operations use exactly one RPC and no application-side reads.
async function controlCandidateSessionLeaseV2(
  identity: ClientIdentity,
  operation: "claim" | "heartbeat" | "event" | "autosave" | "expire",
  payload: Record<string, unknown> = {},
): Promise<CandidateSessionControlResponse> {
  if (!identitySchema.safeParse(identity).success) {
    return { redirectTo: assessmentRoot(identity), status: "redirect" };
  }
  const response = await controlSessionLeaseV2(identity, operation, payload);
  if (response.status === "active" || response.status === "blocked") return response;
  if (response.status === "unavailable") {
    return { redirectTo: assessmentRoot(identity), status: "redirect" };
  }
  if (response.status === "expired") {
    // Revalidate after the RPC transaction, before the existing expiration flow.
    const access = await loadCandidateSessionAccess(identity);
    if (!access) return { redirectTo: assessmentRoot(identity), status: "redirect" };
    if (access.session.status === "in_progress" && isPast(access.session.deadline_at)) {
      return expireCandidateSession(
        identity,
        access,
        operation === "claim" || operation === "expire" ? String(payload.clientEventId) : undefined,
      );
    }
  }
  return { redirectTo: await redirectForAssessment(identity), status: "redirect" };
}

export async function autosaveCandidateAnswer(
  identity: ClientIdentity & {
    answer: AssessmentAnswerDraft;
    finalize?: boolean;
    questionId: string;
    timeSpentSeconds?: number;
  },
): Promise<CandidateSessionControlResponse> {
  return controlCandidateSessionLeaseV2(identity, "autosave", {
    answer: identity.answer, finalize: identity.finalize ?? false,
    questionId: identity.questionId, timeSpentSeconds: identity.timeSpentSeconds,
  });
}

export async function expireCandidateSessionIfNeeded(
  identity: ClientIdentity & { clientEventId: string },
): Promise<CandidateSessionControlResponse> {
  return controlCandidateSessionLeaseV2(identity, "expire", { clientEventId: identity.clientEventId });
}
