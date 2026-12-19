"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";
import { sanitizeRichTextValue } from "@/lib/rich-text.server";
import { SCORING_TYPE_VALUES, TEST_TEMPLATE_STATUS_VALUES } from "@/lib/tests/constants";
import { formatTestVersionTitle } from "@/lib/tests/version-title";
import { clonePublishedTestVersion } from "@/lib/tests/clone-service";

import { canManageSystemTests } from "./constants";
import { requirePlatformContext, type PlatformContext } from "./context";
import { recordPlatformAudit } from "./data";

const optionalText = (maximum: number) =>
  z.preprocess(
    (value) => {
      const text = typeof value === "string" ? value.trim() : "";
      return text || null;
    },
    z.string().max(maximum, "Значение слишком длинное.").nullable(),
  );

const optionalDuration = z.preprocess(
  (value) => {
    const text = typeof value === "string" ? value.trim() : "";
    return text ? Number(text) : null;
  },
  z
    .number()
    .int("Длительность должна быть указана в целых минутах.")
    .min(1, "Длительность должна быть больше нуля.")
    .max(1440, "Длительность слишком велика.")
    .nullable(),
);

const templateSchema = z.object({
  category: optionalText(100),
  description: optionalText(2000),
  title: z.string().trim().min(2, "Укажите название теста.").max(180, "Название слишком длинное."),
});

const versionSchema = z.object({
  description: optionalText(20000),
  durationMinutes: optionalDuration,
  instructions: optionalText(40000),
  scoringType: z.enum(SCORING_TYPE_VALUES),
});

function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function parseId(formData: FormData, name: string) {
  return z.string().uuid().safeParse(formString(formData, name));
}

function parseTemplate(formData: FormData) {
  return templateSchema.safeParse({
    category: formString(formData, "category"),
    description: formString(formData, "templateDescription"),
    title: formString(formData, "templateTitle"),
  });
}

function parseVersion(formData: FormData) {
  return versionSchema.safeParse({
    description: formString(formData, "versionDescription"),
    durationMinutes: formString(formData, "durationMinutes"),
    instructions: formString(formData, "instructions"),
    scoringType: formString(formData, "scoringType"),
  });
}

function getTestPath(templateId: string) {
  return `/admin/tests/${templateId}`;
}

function getBuilderPath(templateId: string, versionId: string) {
  return `/admin/tests/${templateId}/builder?version=${versionId}`;
}

function redirectWithFeedback(path: string, type: "error" | "message", text: string): never {
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${path}${separator}${new URLSearchParams({ [type]: text }).toString()}`);
}

function revalidateSystemTestPaths(templateId: string) {
  revalidatePath("/admin/tests");
  revalidatePath(getTestPath(templateId));
  revalidatePath(`/admin/tests/${templateId}/builder`);
  revalidatePath("/dashboard/tests");
}

function revalidateSystemTestPublicationPaths(templateId: string) {
  revalidateSystemTestPaths(templateId);
  revalidatePath("/admin/packages");
  revalidatePath("/dashboard/packages");
  revalidatePath("/dashboard/jobs");
}

async function requireSystemTestManager(path: string) {
  const context = await requirePlatformContext();
  if (!canManageSystemTests(context.role)) {
    redirectWithFeedback(path, "error", "У вашей роли нет права управлять системными тестами.");
  }
  return { admin: createAdminClient(), context };
}

async function findEditableSystemTemplate(
  admin: ReturnType<typeof createAdminClient>,
  templateId: string,
) {
  const { data, error } = await admin
    .from("test_templates")
    .select("id, status")
    .eq("id", templateId)
    .eq("is_system", true)
    .is("company_id", null)
    .maybeSingle();

  return error ? null : data;
}

async function auditSystemVersion(
  context: PlatformContext,
  action: string,
  versionId: string,
  templateId: string,
) {
  await recordPlatformAudit(context, action, "test_version", versionId, null, null, {
    testTemplateId: templateId,
  });
}

function systemTestRevertErrorMessage(message: string) {
  if (message.includes("SYSTEM_TEST_REVERT_PACKAGE_REFERENCES")) {
    return "Отмена публикации невозможна: версия добавлена хотя бы в один пакет оценки.";
  }
  if (message.includes("SYSTEM_TEST_REVERT_CANDIDATE_USAGE")) {
    return "Отмена публикации невозможна: по версии уже есть сессии или результаты кандидатов.";
  }
  if (message.includes("SYSTEM_TEST_REVERT_EMPLOYEE_USAGE")) {
    return "Отмена публикации невозможна: по версии уже есть сессии или результаты сотрудников.";
  }
  if (message.includes("SYSTEM_TEST_REVERT_DRAFT_EXISTS")) {
    return "У системного теста уже есть черновик. Сначала завершите работу с ним.";
  }
  if (message.includes("SYSTEM_TEST_REVERT_NOT_LATEST")) {
    return "Отменить публикацию можно только у последней версии системного теста.";
  }
  if (message.includes("SYSTEM_TEST_REVERT_NOT_PUBLISHED")) {
    return "Отменить публикацию можно только у опубликованной версии.";
  }
  if (message.includes("SYSTEM_TEST_REVERT_TEMPLATE_INACTIVE")) {
    return "Сначала активируйте системный тест.";
  }
  if (message.includes("SYSTEM_TEST_REVERT_ACTOR_FORBIDDEN")) {
    return "У вашей роли нет права отменять публикацию системных тестов.";
  }
  if (message.includes("SYSTEM_TEST_REVERT_NOT_FOUND")) {
    return "Системный тест или его версия не найдены.";
  }

  return "Не удалось отменить публикацию. Обновите страницу и повторите попытку.";
}

function systemTestVersionArchiveErrorMessage(message: string) {
  if (message.includes("TEST_VERSION_ARCHIVE_NOT_SUPERSEDED")) {
    return "Текущую опубликованную версию нельзя архивировать. Сначала опубликуйте новую версию.";
  }
  if (message.includes("TEST_VERSION_ARCHIVE_PACKAGE_REFERENCES")) {
    return "Версия используется в пакете оценки. Сначала замените ее в пакете на новую версию.";
  }
  if (message.includes("TEST_VERSION_ARCHIVE_ACTIVE_SESSIONS")) {
    return "Версию нельзя архивировать, пока по ней есть незавершенные прохождения.";
  }
  if (message.includes("TEST_VERSION_ARCHIVE_TEMPLATE_INACTIVE")) {
    return "Архивировать версии можно только в активном системном тесте.";
  }

  return "Не удалось архивировать версию системного теста.";
}

function systemTestDeleteErrorMessage(message: string) {
  if (message.includes("SYSTEM_TEST_DELETE_PACKAGE_REFERENCES")) {
    return "Удаление невозможно: одна из версий добавлена в пакет оценки.";
  }
  if (message.includes("SYSTEM_TEST_DELETE_CANDIDATE_USAGE")) {
    return "Удаление невозможно: по тесту уже есть сессии или результаты кандидатов.";
  }
  if (message.includes("SYSTEM_TEST_DELETE_EMPLOYEE_USAGE")) {
    return "Удаление невозможно: по тесту уже есть сессии или результаты сотрудников.";
  }
  if (message.includes("SYSTEM_TEST_DELETE_NOT_ARCHIVED")) {
    return "Удалить можно только архивный системный тест.";
  }
  if (message.includes("SYSTEM_TEST_DELETE_ACTOR_FORBIDDEN")) {
    return "У вашей роли нет права удалять системные тесты.";
  }
  if (message.includes("SYSTEM_TEST_DELETE_NOT_FOUND")) {
    return "Системный тест не найден.";
  }
  if (message.includes("SYSTEM_TEST_DELETE_REFERENCED") || message.includes("23503")) {
    return "Удаление невозможно: тест используется другими данными платформы.";
  }
  if (
    message.includes("delete_unused_archived_system_test") &&
    (message.includes("schema cache") || message.includes("Could not find the function"))
  ) {
    return "Функция удаления еще не установлена в базе данных. Примените последнюю миграцию Supabase.";
  }

  return "Не удалось удалить системный тест. Обновите страницу и повторите попытку.";
}

export async function createSystemTestTemplateAction(formData: FormData) {
  const path = "/admin/tests/new";
  const { admin, context } = await requireSystemTestManager(path);
  const template = parseTemplate(formData);
  const version = parseVersion(formData);

  if (!template.success) {
    redirectWithFeedback(path, "error", template.error.issues[0].message);
  }
  if (!version.success) {
    redirectWithFeedback(path, "error", version.error.issues[0].message);
  }

  const { data: createdTemplate, error: templateError } = await admin
    .from("test_templates")
    .insert({
      category: template.data.category,
      company_id: null,
      created_by: context.user.id,
      description: template.data.description,
      is_system: true,
      status: "active",
      title: template.data.title,
    })
    .select("id")
    .single();

  if (templateError || !createdTemplate) {
    redirectWithFeedback(path, "error", "Не удалось создать системный тест.");
  }

  const versionNumber = 1;
  const { data: createdVersion, error: versionError } = await admin
    .from("test_versions")
    .insert({
      description: sanitizeRichTextValue(version.data.description),
      duration_minutes: version.data.durationMinutes,
      instructions: sanitizeRichTextValue(version.data.instructions),
      scoring_type: version.data.scoringType,
      status: "draft",
      test_template_id: createdTemplate.id,
      title: formatTestVersionTitle(versionNumber),
      version_number: versionNumber,
    })
    .select("id")
    .single();

  if (versionError || !createdVersion) {
    await admin.from("test_templates").update({ status: "archived" }).eq("id", createdTemplate.id);
    redirectWithFeedback(path, "error", "Не удалось создать черновую версию системного теста.");
  }

  await recordPlatformAudit(context, "create_system_test", "test_template", createdTemplate.id);
  await auditSystemVersion(context, "create_system_test_version", createdVersion.id, createdTemplate.id);
  revalidateSystemTestPaths(createdTemplate.id);
  redirectWithFeedback(getTestPath(createdTemplate.id), "message", "Системный тест и первая версия созданы.");
}

export async function updateSystemTestTemplateAction(formData: FormData) {
  const templateId = parseId(formData, "templateId");
  if (!templateId.success) {
    redirect("/admin/tests");
  }

  const path = getTestPath(templateId.data);
  const { admin, context } = await requireSystemTestManager(path);
  const template = parseTemplate(formData);
  if (!template.success) {
    redirectWithFeedback(path, "error", template.error.issues[0].message);
  }

  const { data, error } = await admin
    .from("test_templates")
    .update({
      category: template.data.category,
      description: template.data.description,
      title: template.data.title,
    })
    .eq("id", templateId.data)
    .eq("is_system", true)
    .is("company_id", null)
    .eq("status", "active")
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirectWithFeedback(path, "error", "Изменять можно только активный системный тест.");
  }

  await recordPlatformAudit(context, "update_system_test", "test_template", templateId.data);
  revalidateSystemTestPaths(templateId.data);
  redirectWithFeedback(path, "message", "Карточка системного теста обновлена.");
}

export async function setSystemTestTemplateStatusAction(formData: FormData) {
  const templateId = parseId(formData, "templateId");
  const status = z.enum(TEST_TEMPLATE_STATUS_VALUES).safeParse(formString(formData, "status"));
  if (!templateId.success || !status.success) {
    redirect("/admin/tests");
  }

  const path = getTestPath(templateId.data);
  const { admin, context } = await requireSystemTestManager(path);
  const { data, error } = await admin
    .from("test_templates")
    .update({ status: status.data })
    .eq("id", templateId.data)
    .eq("is_system", true)
    .is("company_id", null)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirectWithFeedback(path, "error", "Системный тест не найден.");
  }

  await recordPlatformAudit(
    context,
    status.data === "archived" ? "archive_system_test" : "activate_system_test",
    "test_template",
    templateId.data,
  );
  revalidateSystemTestPaths(templateId.data);
  redirectWithFeedback(
    path,
    "message",
    status.data === "archived" ? "Системный тест перемещен в архив." : "Системный тест активирован.",
  );
}

export async function deleteUnusedArchivedSystemTestAction(formData: FormData) {
  const templateId = parseId(formData, "templateId");
  if (!templateId.success) {
    redirect("/admin/tests");
  }

  const path = getTestPath(templateId.data);
  const { admin, context } = await requireSystemTestManager(path);
  const { error } = await admin.rpc("delete_unused_archived_system_test", {
    acting_user_id: context.user.id,
    acting_user_role: context.role,
    target_template_id: templateId.data,
  });

  if (error) {
    redirectWithFeedback(path, "error", systemTestDeleteErrorMessage(error.message));
  }

  revalidateSystemTestPublicationPaths(templateId.data);
  revalidatePath("/admin/audit");
  redirectWithFeedback(
    "/admin/tests",
    "message",
    "Архивный системный тест и все его версии удалены.",
  );
}

export async function createSystemTestVersionAction(formData: FormData) {
  const templateId = parseId(formData, "templateId");
  if (!templateId.success) {
    redirect("/admin/tests");
  }

  const path = getTestPath(templateId.data);
  const { admin, context } = await requireSystemTestManager(path);
  const version = parseVersion(formData);
  if (!version.success) {
    redirectWithFeedback(path, "error", version.error.issues[0].message);
  }

  const template = await findEditableSystemTemplate(admin, templateId.data);
  if (!template || template.status !== "active") {
    redirectWithFeedback(path, "error", "Версии можно создавать только для активного системного теста.");
  }

  const [{ data: existingDraft }, { data: latestVersion, error: versionLookupError }] =
    await Promise.all([
      admin
        .from("test_versions")
        .select("id")
        .eq("test_template_id", templateId.data)
        .eq("status", "draft")
        .limit(1)
        .maybeSingle(),
      admin
        .from("test_versions")
        .select("version_number")
        .eq("test_template_id", templateId.data)
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  if (existingDraft) {
    redirectWithFeedback(path, "error", "Сначала завершите существующий черновик.");
  }
  if (versionLookupError) {
    redirectWithFeedback(path, "error", "Не удалось определить номер новой версии.");
  }

  const nextVersionNumber = (latestVersion?.version_number ?? 0) + 1;
  const { data: createdVersion, error } = await admin
    .from("test_versions")
    .insert({
      description: sanitizeRichTextValue(version.data.description),
      duration_minutes: version.data.durationMinutes,
      instructions: sanitizeRichTextValue(version.data.instructions),
      scoring_type: version.data.scoringType,
      status: "draft",
      test_template_id: templateId.data,
      title: formatTestVersionTitle(nextVersionNumber),
      version_number: nextVersionNumber,
    })
    .select("id")
    .single();

  if (error || !createdVersion) {
    redirectWithFeedback(path, "error", "Не удалось создать новую версию.");
  }

  await auditSystemVersion(context, "create_system_test_version", createdVersion.id, templateId.data);
  revalidateSystemTestPaths(templateId.data);
  redirectWithFeedback(path, "message", "Новая черновая версия создана.");
}

export async function archiveSystemTestDraftVersionAction(formData: FormData) {
  const templateId = parseId(formData, "templateId");
  const versionId = parseId(formData, "versionId");
  if (!templateId.success || !versionId.success) {
    redirect("/admin/tests");
  }

  const path = getTestPath(templateId.data);
  const { admin, context } = await requireSystemTestManager(path);
  const template = await findEditableSystemTemplate(admin, templateId.data);
  if (!template || template.status !== "active") {
    redirectWithFeedback(path, "error", "Черновики можно архивировать только в активном системном тесте.");
  }

  const { data, error } = await admin
    .from("test_versions")
    .update({ status: "archived" })
    .eq("id", versionId.data)
    .eq("test_template_id", templateId.data)
    .eq("status", "draft")
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirectWithFeedback(path, "error", "Архивировать можно только черновую версию.");
  }

  await auditSystemVersion(context, "archive_system_test_version", versionId.data, templateId.data);
  revalidateSystemTestPaths(templateId.data);
  redirectWithFeedback(path, "message", "Черновая версия перемещена в архив.");
}

export async function archivePublishedSystemTestVersionAction(formData: FormData) {
  const templateId = parseId(formData, "templateId");
  const versionId = parseId(formData, "versionId");
  if (!templateId.success || !versionId.success) {
    redirect("/admin/tests");
  }

  const path = getTestPath(templateId.data);
  const { admin, context } = await requireSystemTestManager(path);
  const { error } = await admin.rpc("archive_old_test_version", {
    acting_platform_role: context.role,
    acting_user_id: context.user.id,
    target_template_id: templateId.data,
    target_version_id: versionId.data,
  });

  if (error) {
    redirectWithFeedback(path, "error", systemTestVersionArchiveErrorMessage(error.message));
  }

  revalidateSystemTestPublicationPaths(templateId.data);
  revalidatePath("/admin/audit");
  redirectWithFeedback(
    path,
    "message",
    "Старая версия перемещена в архив. Исторические отчеты и результаты сохранены.",
  );
}

export async function publishSystemTestVersionAction(formData: FormData) {
  const templateId = parseId(formData, "templateId");
  const versionId = parseId(formData, "versionId");
  if (!templateId.success || !versionId.success) {
    redirect("/admin/tests");
  }

  const path = getTestPath(templateId.data);
  const { admin, context } = await requireSystemTestManager(path);
  const template = await findEditableSystemTemplate(admin, templateId.data);
  if (!template || template.status !== "active") {
    redirectWithFeedback(path, "error", "Публиковать версии можно только в активном системном тесте.");
  }

  const { publishCurrentBuilderV2 } = await import("@/lib/tests/builder-v2-service");
  const result = await publishCurrentBuilderV2({ userId: context.user.id, companyId: null }, templateId.data, versionId.data);
  if (!result.ok) redirectWithFeedback(path, "error", result.error);
  revalidateSystemTestPaths(templateId.data);
  redirectWithFeedback(path, "message", "Версия опубликована и теперь доступна только для чтения.");
}

export async function revertUnusedSystemTestPublicationAction(formData: FormData) {
  const templateId = parseId(formData, "templateId");
  const versionId = parseId(formData, "versionId");
  if (!templateId.success || !versionId.success) {
    redirect("/admin/tests");
  }

  const path = getTestPath(templateId.data);
  const { admin, context } = await requireSystemTestManager(path);
  const { error } = await admin.rpc("revert_unused_system_test_version_to_draft", {
    acting_user_id: context.user.id,
    acting_user_role: context.role,
    target_template_id: templateId.data,
    target_version_id: versionId.data,
  });

  if (error) {
    redirectWithFeedback(path, "error", systemTestRevertErrorMessage(error.message));
  }

  revalidateSystemTestPublicationPaths(templateId.data);
  redirectWithFeedback(
    path,
    "message",
    "Публикация отменена. Версия снова доступна как черновик.",
  );
}

export async function createSystemDraftFromPublishedVersionAction(formData: FormData) {
  const templateId = parseId(formData, "templateId");
  const versionId = parseId(formData, "versionId");
  if (!templateId.success || !versionId.success) {
    redirect("/admin/tests");
  }

  const sourcePath = getBuilderPath(templateId.data, versionId.data);
  const { context } = await requireSystemTestManager(sourcePath);
  const result = await clonePublishedTestVersion(
    { userId: context.user.id, companyId: null }, templateId.data, versionId.data,
  );
  if (!result.ok) redirectWithFeedback(sourcePath, "error", result.error);

  revalidateSystemTestPaths(templateId.data);
  redirectWithFeedback(
    getBuilderPath(templateId.data, result.versionId),
    "message",
    result.created ? "Создан новый черновик на основе опубликованной версии." : "Открыт уже существующий черновик.",
  );
}
