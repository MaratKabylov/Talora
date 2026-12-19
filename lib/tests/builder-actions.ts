"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireCompanyContext } from "@/lib/auth/context";

import { canManageTests } from "./constants";
import { clonePublishedTestVersion } from "./clone-service";

function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function parseId(formData: FormData, key: string) {
  return z.string().uuid().safeParse(formString(formData, key));
}

function getBuilderPath(templateId: string, versionId: string) {
  return `/dashboard/tests/${templateId}/builder?version=${versionId}`;
}

function redirectWithFeedback(path: string, type: "error" | "message", text: string): never {
  const separator = path.includes("?") ? "&" : "?";
  const params = new URLSearchParams({ [type]: text });
  redirect(`${path}${separator}${params.toString()}`);
}

export async function createDraftFromPublishedVersionAction(formData: FormData) {
  const templateId = parseId(formData, "templateId");
  const versionId = parseId(formData, "versionId");
  if (!templateId.success || !versionId.success) {
    redirect("/dashboard/tests");
  }

  const context = await requireCompanyContext();
  const previewPath = getBuilderPath(templateId.data, versionId.data);
  if (!canManageTests(context.activeCompany.role)) {
    redirectWithFeedback(previewPath, "error", "У вашей роли нет права создавать новую версию.");
  }

  const result = await clonePublishedTestVersion(
    { userId: context.user.id, companyId: context.activeCompany.id }, templateId.data, versionId.data,
  );
  if (!result.ok) redirectWithFeedback(previewPath, "error", result.error);

  revalidatePath(`/dashboard/tests/${templateId.data}`);
  revalidatePath("/dashboard/tests");
  redirectWithFeedback(
    getBuilderPath(templateId.data, result.versionId),
    "message",
    result.created ? "Создан новый черновик на основе опубликованной версии." : "Открыт уже существующий черновик.",
  );
}
