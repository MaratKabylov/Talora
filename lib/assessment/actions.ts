"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";

import { startCandidateSession } from "./completion";
import { getAssessmentByToken, type ActiveAssessment } from "./data";

const TOKEN_PATTERN = /^[a-f0-9]{64}$/i;

const profileSchema = z.object({
  city: z.string().trim().max(120, "Название города слишком длинное.").nullable(),
  email: z.string().trim().email("Укажите корректный email.").max(255),
  fullName: z.string().trim().min(2, "Укажите имя и фамилию.").max(180),
  phone: z.string().trim().max(40, "Телефон слишком длинный.").nullable(),
  token: z.string().regex(TOKEN_PATTERN),
});

function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function optionalFormString(formData: FormData, key: string) {
  const value = formString(formData, key).trim();
  return value || null;
}

function startPath(token: string) {
  return `/assessment/${token}`;
}

function profilePath(token: string) {
  return `/assessment/${token}/profile`;
}

function testPath(token: string, sessionId: string, section = 0) {
  return `/assessment/${token}/test/${sessionId}?section=${section}`;
}

function redirectWithError(path: string, message: string): never {
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${path}${separator}error=${encodeURIComponent(message)}`);
}

function getToken(formData: FormData) {
  const parsed = z.string().regex(TOKEN_PATTERN).safeParse(formString(formData, "token"));
  return parsed.success ? parsed.data : null;
}

async function requireActiveAssessment(token: string) {
  const assessment = await getAssessmentByToken(token);

  if (assessment.availability === "completed") {
    redirect(`/assessment/${token}/complete`);
  }

  if (assessment.availability !== "active") {
    redirectWithError(startPath(token), "Ссылка больше не доступна.");
  }

  return assessment;
}

function nextPendingSession(assessment: ActiveAssessment, excludedSessionId?: string) {
  return assessment.sessions.find(
    (session) => session.id !== excludedSessionId && session.status !== "completed",
  );
}

async function startSession(token: string, assessment: ActiveAssessment, sessionId: string) {
  try {
    await startCandidateSession(assessment, sessionId);
  } catch {
    redirectWithError(profilePath(token), "Не удалось начать тест.");
  }
}

export async function acceptAssessmentConsentAction(formData: FormData) {
  const token = getToken(formData);

  if (!token) {
    redirect("/");
  }

  if (formData.get("consent") !== "accepted") {
    redirectWithError(startPath(token), "Для продолжения необходимо согласие на обработку данных.");
  }

  const assessment = await requireActiveAssessment(token);
  const admin = createAdminClient();
  const { error } = await admin
    .from("invitations")
    .update({
      consent_given_at: new Date().toISOString(),
      consent_version: "mvp_v1",
      status: assessment.invitationStatus === "sent" ? "opened" : assessment.invitationStatus,
    })
    .eq("id", assessment.invitationId);

  if (error) {
    redirectWithError(startPath(token), "Не удалось сохранить согласие.");
  }

  redirect(profilePath(token));
}

export async function submitCandidateProfileAction(formData: FormData) {
  const parsed = profileSchema.safeParse({
    city: optionalFormString(formData, "city"),
    email: formString(formData, "email"),
    fullName: formString(formData, "fullName"),
    phone: optionalFormString(formData, "phone"),
    token: formString(formData, "token"),
  });

  if (!parsed.success) {
    const token = getToken(formData);
    redirectWithError(token ? profilePath(token) : "/", parsed.error.issues[0].message);
  }

  const assessment = await requireActiveAssessment(parsed.data.token);
  if (!assessment.consentGivenAt) {
    redirectWithError(startPath(parsed.data.token), "Подтвердите согласие перед заполнением анкеты.");
  }

  if (assessment.tests.length === 0) {
    redirectWithError(profilePath(parsed.data.token), "Для вакансии не настроены опубликованные тесты.");
  }

  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { error: candidateError } = await admin
    .from("candidates")
    .update({
      city: parsed.data.city,
      email: parsed.data.email.toLowerCase(),
      full_name: parsed.data.fullName,
      phone: parsed.data.phone,
      profile_completed_at: now,
    })
    .eq("id", assessment.candidate.id);

  if (candidateError) {
    redirectWithError(profilePath(parsed.data.token), "Не удалось сохранить анкету кандидата.");
  }

  const { error: sessionError } = await admin.from("test_sessions").upsert(
    assessment.tests.map((test) => ({
      application_id: assessment.applicationId,
      candidate_id: assessment.candidate.id,
      status: "not_started",
      test_version_id: test.versionId,
    })),
    { ignoreDuplicates: true, onConflict: "application_id,test_version_id" },
  );

  if (sessionError) {
    redirectWithError(profilePath(parsed.data.token), "Не удалось подготовить тесты.");
  }

  const refreshed = await getAssessmentByToken(parsed.data.token);
  if (refreshed.availability !== "active") {
    redirectWithError(startPath(parsed.data.token), "Ссылка больше не доступна.");
  }

  const firstSession = nextPendingSession(refreshed);
  if (!firstSession) {
    redirect(`/assessment/${parsed.data.token}/complete`);
  }

  const [{ error: invitationError }, { error: applicationError }] = await Promise.all([
    admin
      .from("invitations")
      .update({ status: "started" })
      .eq("id", refreshed.invitationId)
      .in("status", ["sent", "opened", "started"]),
    admin
      .from("candidate_applications")
      .update({ current_stage: "assessment", status: "in_progress" })
      .eq("id", refreshed.applicationId)
      .in("status", ["invited", "in_progress"]),
  ]);

  if (invitationError || applicationError) {
    redirectWithError(profilePath(parsed.data.token), "Не удалось начать оценку.");
  }

  await startSession(parsed.data.token, refreshed, firstSession.id);
  redirect(testPath(parsed.data.token, firstSession.id));
}
