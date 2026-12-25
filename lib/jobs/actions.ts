"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireCompanyContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";

import {
  canManageJobs,
  EMPLOYMENT_TYPE_VALUES,
  JOB_STATUS_VALUES,
} from "./constants";
import { isAssessmentPackageAvailable } from "./package-access";

const optionalText = (maximum: number) =>
  z.preprocess(
    (value) => {
      const text = typeof value === "string" ? value.trim() : "";
      return text || null;
    },
    z.string().max(maximum, "Значение слишком длинное.").nullable(),
  );

const jobSchema = z.object({
  assessmentPackageId: z.preprocess(
    (value) => (typeof value === "string" && value ? value : null),
    z.string().uuid().nullable(),
  ),
  department: optionalText(120),
  description: optionalText(4000),
  employmentType: z.preprocess(
    (value) => (typeof value === "string" && value ? value : null),
    z.enum(EMPLOYMENT_TYPE_VALUES).nullable(),
  ),
  location: optionalText(160),
  status: z.enum(JOB_STATUS_VALUES),
  title: z.string().trim().min(2, "Укажите название вакансии.").max(180, "Название слишком длинное."),
});

function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithFeedback(path: string, type: "error" | "message", text: string): never {
  const separator = path.includes("?") ? "&" : "?";
  const params = new URLSearchParams({ [type]: text });
  redirect(`${path}${separator}${params.toString()}`);
}

function parseJob(formData: FormData) {
  return jobSchema.safeParse({
    assessmentPackageId: formString(formData, "assessmentPackageId"),
    department: formString(formData, "department"),
    description: formString(formData, "description"),
    employmentType: formString(formData, "employmentType"),
    location: formString(formData, "location"),
    status: formString(formData, "status"),
    title: formString(formData, "title"),
  });
}

function getJobPath(jobId: string) {
  return `/dashboard/jobs/${jobId}`;
}

async function isAvailablePackage(
  supabase: Awaited<ReturnType<typeof createClient>>,
  companyId: string,
  packageId: string | null,
) {
  return isAssessmentPackageAvailable(supabase, companyId, packageId);
}

export async function createJobAction(formData: FormData) {
  const context = await requireCompanyContext();
  const path = "/dashboard/jobs/new";

  if (!canManageJobs(context.activeCompany.role)) {
    redirectWithFeedback(path, "error", "У вашей роли нет права создавать вакансии.");
  }

  const job = parseJob(formData);

  if (!job.success) {
    redirectWithFeedback(path, "error", job.error.issues[0].message);
  }

  const supabase = await createClient();
  if (!(await isAvailablePackage(supabase, context.activeCompany.id, job.data.assessmentPackageId))) {
    redirectWithFeedback(path, "error", "Выбранный пакет оценки недоступен для этой компании.");
  }

  const { data: createdJob, error: jobError } = await supabase
    .from("jobs")
    .insert({
      assessment_package_id: job.data.assessmentPackageId,
      company_id: context.activeCompany.id,
      created_by: context.user.id,
      department: job.data.department,
      description: job.data.description,
      employment_type: job.data.employmentType,
      location: job.data.location,
      status: job.data.status,
      title: job.data.title,
    })
    .select("id")
    .single();

  if (jobError || !createdJob) {
    redirectWithFeedback(path, "error", "Не удалось создать вакансию.");
  }

  revalidatePath("/dashboard/jobs");
  redirectWithFeedback(getJobPath(createdJob.id), "message", "Вакансия создана.");
}

export async function updateJobAction(formData: FormData) {
  const jobId = z.string().uuid().safeParse(formString(formData, "jobId"));

  if (!jobId.success) {
    redirect("/dashboard/jobs");
  }

  const path = getJobPath(jobId.data);
  const context = await requireCompanyContext();

  if (!canManageJobs(context.activeCompany.role)) {
    redirectWithFeedback(path, "error", "У вашей роли нет права изменять вакансии.");
  }

  const job = parseJob(formData);
  if (!job.success) {
    redirectWithFeedback(path, "error", job.error.issues[0].message);
  }

  const supabase = await createClient();
  if (!(await isAvailablePackage(supabase, context.activeCompany.id, job.data.assessmentPackageId))) {
    redirectWithFeedback(path, "error", "Выбранный пакет оценки недоступен для этой компании.");
  }

  const { data: updatedJob, error } = await supabase
    .from("jobs")
    .update({
      assessment_package_id: job.data.assessmentPackageId,
      department: job.data.department,
      description: job.data.description,
      employment_type: job.data.employmentType,
      location: job.data.location,
      status: job.data.status,
      title: job.data.title,
    })
    .eq("company_id", context.activeCompany.id)
    .eq("id", jobId.data)
    .select("id")
    .maybeSingle();

  if (error || !updatedJob) {
    redirectWithFeedback("/dashboard/jobs", "error", "Вакансия не найдена или недоступна.");
  }

  revalidatePath("/dashboard/jobs");
  revalidatePath(path);
  redirectWithFeedback(path, "message", "Параметры вакансии обновлены.");
}
