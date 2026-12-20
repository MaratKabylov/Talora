"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireCompanyContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";

import { canManageCandidates } from "./constants";
import { nullableArg } from "@/lib/supabase/rpc-args";

const optionalText = (maximum: number) =>
  z.preprocess(
    (value) => {
      const text = typeof value === "string" ? value.trim() : "";
      return text || null;
    },
    z.string().max(maximum, "Значение слишком длинное.").nullable(),
  );

const invitationSchema = z.object({
  city: optionalText(120),
  email: z.string().trim().email("Укажите корректный email кандидата.").max(255),
  expiresAt: z.preprocess(
    (value) => {
      const text = typeof value === "string" ? value.trim() : "";
      return text || null;
    },
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Укажите корректную дату окончания ссылки.").nullable(),
  ),
  fullName: z.string().trim().min(2, "Укажите имя кандидата.").max(180, "Имя слишком длинное."),
  jobId: z.string().uuid(),
  phone: optionalText(40),
  source: optionalText(120),
});

type CandidateInvitationTarget = {
  candidates:
    | {
        city: string | null;
        email: string | null;
        full_name: string | null;
        phone: string | null;
        source: string | null;
      }
    | {
        city: string | null;
        email: string | null;
        full_name: string | null;
        phone: string | null;
        source: string | null;
      }[]
    | null;
  job_id: string;
  status: string;
};

function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function getJobPath(jobId: string) {
  return `/dashboard/jobs/${jobId}/candidates`;
}

function redirectWithFeedback(path: string, type: "error" | "message", text: string): never {
  const separator = path.includes("?") ? "&" : "?";
  const params = new URLSearchParams({ [type]: text });
  redirect(`${path}${separator}${params.toString()}`);
}

function getInvitationErrorMessage(message: string) {
  if (message.includes("Invitation expiration must be in the future")) {
    return "Дата окончания ссылки должна быть в будущем.";
  }

  if (message.includes("Job is unavailable for invitations or has no assessment package")) {
    return "Для приглашения назначьте вакансии пакет оценки и убедитесь, что вакансия не закрыта.";
  }

  if (message.includes("This application cannot receive a new invitation")) {
    return "Этот кандидат уже завершил участие в вакансии, либо его отклик закрыт.";
  }

  if (message.includes("Candidate has already started the assessment")) {
    return "Кандидат уже начал оценку. Создать новую ссылку для этого отклика нельзя.";
  }

  if (message.includes("User cannot invite candidates for this company")) {
    return "У вашей роли нет права приглашать кандидатов.";
  }

  if (message.includes("Could not find the function") || message.includes("schema cache")) {
    return "Функция приглашений не настроена в базе. Примените последние миграции Supabase.";
  }

  if (message.includes("gen_random_bytes")) {
    return "Не удалось сгенерировать ссылку. Примените последние миграции Supabase.";
  }

  return "Не удалось создать приглашение. Проверьте настройку вакансии и миграции Supabase.";
}

function getReturnPath(formData: FormData) {
  const returnTo = formString(formData, "returnTo");
  const jobPath = /^\/dashboard\/jobs\/[0-9a-f-]{36}(?:\/candidates)?$/i;
  const applicationPath = /^\/dashboard\/applications\/[0-9a-f-]{36}\/report$/i;

  return jobPath.test(returnTo) || applicationPath.test(returnTo)
    ? returnTo
    : "/dashboard/candidates";
}

export async function inviteCandidateAction(formData: FormData) {
  const invitation = invitationSchema.safeParse({
    city: formString(formData, "city"),
    email: formString(formData, "email"),
    expiresAt: formString(formData, "expiresAt"),
    fullName: formString(formData, "fullName"),
    jobId: formString(formData, "jobId"),
    phone: formString(formData, "phone"),
    source: formString(formData, "source"),
  });

  if (!invitation.success) {
    const rawJobId = z.string().uuid().safeParse(formString(formData, "jobId"));
    const path = rawJobId.success ? getJobPath(rawJobId.data) : "/dashboard/jobs";
    redirectWithFeedback(path, "error", invitation.error.issues[0].message);
  }

  const context = await requireCompanyContext();
  const path = getJobPath(invitation.data.jobId);

  if (!canManageCandidates(context.activeCompany.role)) {
    redirectWithFeedback(path, "error", "У вашей роли нет права приглашать кандидатов.");
  }

  const expiresAt = invitation.data.expiresAt
    ? new Date(`${invitation.data.expiresAt}T23:59:59.999Z`).toISOString()
    : null;
  const supabase = await createClient();
  const { error } = await supabase.rpc("invite_candidate_to_job", {
    candidate_city: nullableArg(invitation.data.city),
    candidate_email: invitation.data.email,
    candidate_full_name: invitation.data.fullName,
    candidate_phone: nullableArg(invitation.data.phone),
    candidate_source: nullableArg(invitation.data.source),
    invitation_expires_at: nullableArg(expiresAt),
    target_company_id: context.activeCompany.id,
    target_job_id: invitation.data.jobId,
  });

  if (error) {
    redirectWithFeedback(path, "error", getInvitationErrorMessage(error.message));
  }

  revalidatePath(path);
  revalidatePath("/dashboard/candidates");
  redirectWithFeedback(path, "message", "Кандидат добавлен, ссылка-приглашение создана.");
}

export async function resendInvitationAction(formData: FormData) {
  const applicationId = z.string().uuid().safeParse(formString(formData, "applicationId"));
  const path = getReturnPath(formData);

  if (!applicationId.success) {
    redirect(path);
  }

  const context = await requireCompanyContext();
  if (!canManageCandidates(context.activeCompany.role)) {
    redirectWithFeedback(path, "error", "У вашей роли нет права повторно приглашать кандидатов.");
  }

  const supabase = await createClient();
  const { data, error: applicationError } = await supabase
    .from("candidate_applications")
    .select("job_id, status, candidates(full_name, email, phone, city, source)")
    .eq("company_id", context.activeCompany.id)
    .eq("id", applicationId.data)
    .maybeSingle();
  const application = data as CandidateInvitationTarget | null;
  const candidate = Array.isArray(application?.candidates)
    ? application.candidates[0]
    : application?.candidates;

  if (applicationError || !application || !candidate) {
    redirectWithFeedback(path, "error", "Отклик кандидата не найден или недоступен.");
  }

  if (application.status !== "invited") {
    redirectWithFeedback(path, "error", "Повторное приглашение доступно только до начала оценки.");
  }

  if (!candidate.email || !candidate.full_name) {
    redirectWithFeedback(path, "error", "Для повторного приглашения у кандидата должны быть имя и email.");
  }

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase.rpc("invite_candidate_to_job", {
    candidate_city: nullableArg(candidate.city),
    candidate_email: candidate.email,
    candidate_full_name: candidate.full_name,
    candidate_phone: nullableArg(candidate.phone),
    candidate_source: nullableArg(candidate.source),
    invitation_expires_at: nullableArg(expiresAt),
    target_company_id: context.activeCompany.id,
    target_job_id: application.job_id,
  });

  if (error) {
    redirectWithFeedback(path, "error", getInvitationErrorMessage(error.message));
  }

  revalidatePath(path);
  revalidatePath(`/dashboard/jobs/${application.job_id}/candidates`);
  revalidatePath("/dashboard/candidates");
  redirectWithFeedback(
    path,
    "message",
    "Новое приглашение создано на 7 дней. Предыдущая ссылка больше не действует.",
  );
}

export async function cancelInvitationAction(formData: FormData) {
  const invitationId = z.string().uuid().safeParse(formString(formData, "invitationId"));
  const path = getReturnPath(formData);

  if (!invitationId.success) {
    redirect(path);
  }

  const context = await requireCompanyContext();
  if (!canManageCandidates(context.activeCompany.role)) {
    redirectWithFeedback(path, "error", "У вашей роли нет права отменять приглашения.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invitations")
    .update({ status: "cancelled" })
    .eq("company_id", context.activeCompany.id)
    .eq("id", invitationId.data)
    .in("status", ["created", "sent", "opened"])
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirectWithFeedback(path, "error", "Это приглашение уже нельзя отменить.");
  }

  revalidatePath(path);
  revalidatePath("/dashboard/candidates");
  redirectWithFeedback(path, "message", "Приглашение отменено.");
}

export async function cancelCandidateAssessmentAction(formData: FormData) {
  const applicationId = z.string().uuid().safeParse(formString(formData, "applicationId"));
  const path = getReturnPath(formData);

  if (!applicationId.success) {
    redirect(path);
  }

  const context = await requireCompanyContext();
  if (!canManageCandidates(context.activeCompany.role)) {
    redirectWithFeedback(path, "error", "У вашей роли нет права отменять прохождение оценки.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_candidate_assessment", {
    target_application_id: applicationId.data,
    target_company_id: context.activeCompany.id,
  });

  if (error) {
    const message = error.message.includes("can no longer be cancelled")
      ? "Это прохождение уже нельзя отменить."
      : error.message.includes("not found")
        ? "Отклик кандидата не найден или недоступен."
        : error.message.includes("cannot cancel candidate assessments")
          ? "У вашей роли нет права отменять прохождение оценки."
          : "Не удалось отменить прохождение. Проверьте миграции базы данных.";
    redirectWithFeedback(path, "error", message);
  }

  revalidatePath(path);
  revalidatePath("/dashboard/candidates");
  redirectWithFeedback(path, "message", "Прохождение оценки отменено.");
}
