import { createAdminClient } from "@/lib/supabase/admin";
import { measureServerOperation } from "@/lib/observability/server-performance";
import { sanitizeRichTextValue } from "@/lib/rich-text.server";
import type { QuestionType } from "@/lib/tests/builder-constants";
import {
  normalizePresentationSettings,
  type TestPresentationSettings,
} from "@/lib/tests/presentation-settings";
import type { MatchingScoringMode, OrderingScoringMode } from "@/lib/structured-questions";

type InvitationStatus =
  | "created"
  | "sent"
  | "opened"
  | "started"
  | "completed"
  | "expired"
  | "cancelled";

type InvitationRecord = {
  application_id: string;
  candidate_id: string;
  company_id: string;
  consent_given_at: string | null;
  expires_at: string | null;
  id: string;
  job_id: string;
  status: InvitationStatus;
};

type CandidateRecord = {
  city: string | null;
  email: string | null;
  full_name: string | null;
  id: string;
  phone: string | null;
  profile_completed_at: string | null;
};

type TestTemplateRecord = {
  title: string;
};

type TestVersionRecord = {
  description: string | null;
  duration_minutes: number | null;
  id: string;
  instructions: string | null;
  settings_json: unknown;
  status: string;
  test_templates: TestTemplateRecord | TestTemplateRecord[] | null;
  title: string;
};

type PackageTestRecord = {
  order_index: number;
  test_version_id: string;
  test_versions: TestVersionRecord | TestVersionRecord[] | null;
};

type PackageRecord = {
  assessment_package_tests?: PackageTestRecord[] | null;
  description: string | null;
  id: string;
  title: string;
};

type JobRecord = {
  assessment_packages: PackageRecord | PackageRecord[] | null;
  department: string | null;
  id: string;
  location: string | null;
  title: string;
};

type SessionRecord = {
  completed_at: string | null;
  deadline_at: string | null;
  id: string;
  started_at: string | null;
  status: "not_started" | "in_progress" | "completed" | "expired" | "cancelled";
  test_version_id: string;
};

export type AssessmentTest = {
  description: string | null;
  durationMinutes: number | null;
  instructions: string | null;
  orderIndex: number;
  presentationSettings: TestPresentationSettings;
  title: string;
  versionId: string;
};

export type AssessmentSession = {
  completedAt: string | null;
  deadlineAt: string | null;
  id: string;
  startedAt: string | null;
  status: SessionRecord["status"];
  test: AssessmentTest;
};

export type ActiveAssessment = {
  applicationId: string;
  availability: "active" | "completed";
  candidate: {
    city: string | null;
    email: string | null;
    fullName: string;
    id: string;
    phone: string | null;
    profileCompletedAt: string | null;
  };
  companyName: string;
  consentGivenAt: string | null;
  invitationId: string;
  invitationStatus: InvitationStatus;
  job: {
    department: string | null;
    location: string | null;
    title: string;
  };
  package: {
    description: string | null;
    title: string;
  };
  sessions: AssessmentSession[];
  tests: AssessmentTest[];
  totalDurationMinutes: number;
};

export type AssessmentAvailability =
  | ActiveAssessment
  | { availability: "invalid" | "expired" | "cancelled" };

export type FlowOption = {
  id: string;
  text: string;
};

export type FlowMatchingTarget = {
  id: string;
  text: string;
};

export type FlowQuestion = {
  description: string | null;
  id: string;
  incorrectFeedback: string | null;
  isRequired: boolean;
  isStructured: boolean;
  matchingScoringMode: MatchingScoringMode;
  matchingTargets: FlowMatchingTarget[];
  maxSelections: number;
  minSelections: number;
  forcedChoiceMode: "most_least" | null;
  options: FlowOption[];
  orderIndex: number;
  orderingScoringMode: OrderingScoringMode;
  questionType: QuestionType;
  remediationParentId: string | null;
  remediationQuestionId: string | null;
  scaleMax: number;
  scaleMin: number;
  sectionTitle: string;
  text: string;
};

export type FlowContentBlock = {
  description: string | null;
  id: string;
  orderIndex: number;
  positionIndex: number;
  title: string;
};

export type FlowSection = {
  contentBlocks: FlowContentBlock[];
  description: string | null;
  id: string;
  questions: FlowQuestion[];
  title: string;
};

function related<T>(value: T | T[] | null) {
  return Array.isArray(value) ? value[0] ?? null : value;
}

function hasExpired(record: InvitationRecord) {
  return Boolean(record.expires_at && new Date(record.expires_at).getTime() < Date.now());
}

function normalizeTests(job: JobRecord) {
  const assessmentPackage = related(job.assessment_packages);
  const tests = (assessmentPackage?.assessment_package_tests ?? [])
    .flatMap((packageTest) => {
      const version = related(packageTest.test_versions);

      if (!version || version.status !== "published") {
        return [];
      }

      const template = related(version.test_templates);

      return [
        {
          description: sanitizeRichTextValue(version.description),
          durationMinutes: version.duration_minutes,
          instructions: sanitizeRichTextValue(version.instructions),
          orderIndex: packageTest.order_index,
          presentationSettings: normalizePresentationSettings(version.settings_json),
          title: template?.title ?? version.title,
          versionId: version.id,
        },
      ];
    })
    .sort((left, right) => left.orderIndex - right.orderIndex);

  return {
    assessmentPackage,
    tests,
  };
}

async function getAssessmentByTokenUninstrumented(token: string): Promise<AssessmentAvailability> {
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return { availability: "invalid" };
  }

  const admin = createAdminClient();
  const { data: invitationData, error: invitationError } = await admin
    .from("invitations")
    .select(
      "id, company_id, job_id, candidate_id, application_id, status, expires_at, consent_given_at",
    )
    .eq("token", token)
    .maybeSingle();

  if (invitationError || !invitationData) {
    return { availability: "invalid" };
  }

  const invitation = invitationData as InvitationRecord;

  if (invitation.status === "cancelled") {
    return { availability: "cancelled" };
  }

  if (invitation.status === "expired" || (invitation.status !== "completed" && hasExpired(invitation))) {
    if (invitation.status !== "expired") {
      await admin.from("invitations").update({ status: "expired" }).eq("id", invitation.id);
      await admin
        .from("test_sessions")
        .update({ status: "expired" })
        .eq("application_id", invitation.application_id)
        .in("status", ["not_started", "in_progress"]);
    }

    return { availability: "expired" };
  }

  if (invitation.status === "sent") {
    const openedAt = new Date().toISOString();
    await admin
      .from("invitations")
      .update({ opened_at: openedAt, status: "opened" })
      .eq("id", invitation.id)
      .eq("status", "sent");
    invitation.status = "opened";
  }

  const [companyResult, jobResult, candidateResult, sessionsResult] = await Promise.all([
    admin.from("companies").select("name").eq("id", invitation.company_id).maybeSingle(),
    admin
      .from("jobs")
      .select(
        "id, title, department, location, assessment_packages(id, title, description, assessment_package_tests(order_index, test_version_id, test_versions(id, title, description, instructions, duration_minutes, settings_json, status, test_templates(title))))",
      )
      .eq("id", invitation.job_id)
      .eq("company_id", invitation.company_id)
      .maybeSingle(),
    admin
      .from("candidates")
      .select("id, full_name, email, phone, city, profile_completed_at")
      .eq("id", invitation.candidate_id)
      .eq("company_id", invitation.company_id)
      .maybeSingle(),
    admin
      .from("test_sessions")
      .select("id, test_version_id, status, started_at, completed_at, deadline_at")
      .eq("application_id", invitation.application_id),
  ]);

  if (
    companyResult.error ||
    jobResult.error ||
    candidateResult.error ||
    sessionsResult.error ||
    !companyResult.data ||
    !jobResult.data ||
    !candidateResult.data
  ) {
    return { availability: "invalid" };
  }

  const job = jobResult.data as unknown as JobRecord;
  const candidate = candidateResult.data as CandidateRecord;
  const { assessmentPackage, tests } = normalizeTests(job);
  const testsByVersion = new Map(tests.map((test) => [test.versionId, test]));
  const sessions = ((sessionsResult.data ?? []) as SessionRecord[])
    .flatMap((session) => {
      const test = testsByVersion.get(session.test_version_id);
      return test ? [{ ...session, test }] : [];
    })
    .map((session) => ({
      completedAt: session.completed_at,
      deadlineAt: session.deadline_at,
      id: session.id,
      startedAt: session.started_at,
      status: session.status,
      test: session.test,
    }))
    .sort((left, right) => left.test.orderIndex - right.test.orderIndex);

  if (!assessmentPackage) {
    return { availability: "invalid" };
  }

  return {
    applicationId: invitation.application_id,
    availability: invitation.status === "completed" ? "completed" : "active",
    candidate: {
      city: candidate.city,
      email: candidate.email,
      fullName: candidate.full_name ?? "",
      id: candidate.id,
      phone: candidate.phone,
      profileCompletedAt: candidate.profile_completed_at,
    },
    companyName: companyResult.data.name,
    consentGivenAt: invitation.consent_given_at,
    invitationId: invitation.id,
    invitationStatus: invitation.status,
    job: {
      department: job.department,
      location: job.location,
      title: job.title,
    },
    package: {
      description: assessmentPackage.description,
      title: assessmentPackage.title,
    },
    sessions,
    tests,
    totalDurationMinutes: tests.reduce((sum, test) => sum + (test.durationMinutes ?? 0), 0),
  };
}

export function getAssessmentByToken(token: string): Promise<AssessmentAvailability> {
  return measureServerOperation("assessment.load_candidate", () =>
    getAssessmentByTokenUninstrumented(token),
  );
}
