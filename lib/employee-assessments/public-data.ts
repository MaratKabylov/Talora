import { sanitizeRichTextValue } from "@/lib/rich-text.server";
import { createAdminClient } from "@/lib/supabase/admin";
import { measureServerOperation } from "@/lib/observability/server-performance";
import {
  normalizePresentationSettings,
  type TestPresentationSettings,
} from "@/lib/tests/presentation-settings";
import type { InvitationStatus } from "@/lib/candidates/constants";

type Relation<T> = T | T[] | null;

type InvitationRecord = {
  company_id: string;
  consent_given_at: string | null;
  employee_assessment_id: string;
  employee_id: string;
  expires_at: string | null;
  id: string;
  participant_id: string;
  status: InvitationStatus;
};

type EmployeeRecord = {
  department: string | null;
  email: string;
  full_name: string;
  id: string;
  phone: string | null;
  profile_completed_at: string | null;
  role_title: string | null;
};

type TestVersionRecord = {
  description: string | null;
  duration_minutes: number | null;
  id: string;
  instructions: string | null;
  settings_json: unknown;
  status: string;
  test_templates: Relation<{
    title: string;
  }>;
  title: string;
};

type PackageTestRecord = {
  order_index: number;
  test_version_id: string;
  test_versions: Relation<TestVersionRecord>;
};

type PackageRecord = {
  assessment_package_tests?: PackageTestRecord[] | null;
  description: string | null;
  id: string;
  title: string;
};

type EmployeeAssessmentRecord = {
  assessment_packages: Relation<PackageRecord>;
  description: string | null;
  id: string;
  title: string;
};

type SessionRecord = {
  assessment_packages: Relation<{
    description: string | null;
    title: string;
  }>;
  completed_at: string | null;
  deadline_at: string | null;
  id: string;
  package_id: string | null;
  package_order_index: number | null;
  started_at: string | null;
  status: "not_started" | "in_progress" | "completed" | "expired" | "cancelled";
  test_version_id: string;
  test_versions: Relation<TestVersionRecord>;
};

export type EmployeeAssessmentTest = {
  description: string | null;
  durationMinutes: number | null;
  instructions: string | null;
  orderIndex: number;
  presentationSettings: TestPresentationSettings;
  title: string;
  versionId: string;
};

export type EmployeeAssessmentSession = {
  completedAt: string | null;
  deadlineAt: string | null;
  id: string;
  startedAt: string | null;
  status: SessionRecord["status"];
  test: EmployeeAssessmentTest;
};

export type ActiveEmployeeAssessment = {
  assessment: {
    description: string | null;
    title: string;
  };
  availability: "active" | "completed";
  companyName: string;
  consentGivenAt: string | null;
  employee: {
    department: string | null;
    email: string;
    fullName: string;
    id: string;
    phone: string | null;
    profileCompletedAt: string | null;
    roleTitle: string | null;
  };
  invitationId: string;
  invitationStatus: InvitationStatus;
  package: {
    description: string | null;
    title: string;
  };
  participantId: string;
  sessions: EmployeeAssessmentSession[];
  tests: EmployeeAssessmentTest[];
  totalDurationMinutes: number;
};

export type EmployeeAssessmentAvailability =
  | ActiveEmployeeAssessment
  | { availability: "invalid" | "expired" | "cancelled" };

function related<T>(value: Relation<T>) {
  return Array.isArray(value) ? value[0] ?? null : value;
}

function hasExpired(record: InvitationRecord) {
  return Boolean(record.expires_at && new Date(record.expires_at).getTime() < Date.now());
}

function normalizeTestVersion(version: TestVersionRecord, orderIndex: number) {
  const template = related(version.test_templates);

  return {
    description: sanitizeRichTextValue(version.description),
    durationMinutes: version.duration_minutes,
    instructions: sanitizeRichTextValue(version.instructions),
    orderIndex,
    presentationSettings: normalizePresentationSettings(version.settings_json),
    title: template?.title ?? version.title,
    versionId: version.id,
  } satisfies EmployeeAssessmentTest;
}

function normalizeTests(assessment: EmployeeAssessmentRecord) {
  const assessmentPackage = related(assessment.assessment_packages);
  const tests = (assessmentPackage?.assessment_package_tests ?? [])
    .flatMap((packageTest) => {
      const version = related(packageTest.test_versions);

      if (!version || version.status !== "published") {
        return [];
      }

      return [normalizeTestVersion(version, packageTest.order_index)];
    })
    .sort((left, right) => left.orderIndex - right.orderIndex);

  return {
    assessmentPackage,
    tests,
  };
}

async function getEmployeeAssessmentByTokenUninstrumented(
  token: string,
): Promise<EmployeeAssessmentAvailability> {
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return { availability: "invalid" };
  }

  const admin = createAdminClient();
  const { data: invitationData, error: invitationError } = await admin
    .from("employee_assessment_invitations")
    .select(
      "id, company_id, employee_assessment_id, employee_id, participant_id, status, expires_at, consent_given_at",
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
      await admin
        .from("employee_assessment_invitations")
        .update({ status: "expired" })
        .eq("id", invitation.id);
      await admin
        .from("employee_assessment_sessions")
        .update({ status: "expired" })
        .eq("participant_id", invitation.participant_id)
        .in("status", ["not_started", "in_progress"]);
    }

    return { availability: "expired" };
  }

  if (invitation.status === "sent") {
    const openedAt = new Date().toISOString();
    await admin
      .from("employee_assessment_invitations")
      .update({ opened_at: openedAt, status: "opened" })
      .eq("id", invitation.id)
      .eq("status", "sent");
    invitation.status = "opened";
  }

  const [companyResult, assessmentResult, employeeResult, sessionsResult] = await Promise.all([
    admin.from("companies").select("name").eq("id", invitation.company_id).maybeSingle(),
    admin
      .from("employee_assessments")
      .select(
        "id, title, description, assessment_packages(id, title, description, assessment_package_tests(order_index, test_version_id, test_versions(id, title, description, instructions, duration_minutes, status, settings_json, test_templates(title))))",
      )
      .eq("id", invitation.employee_assessment_id)
      .eq("company_id", invitation.company_id)
      .maybeSingle(),
    admin
      .from("employees")
      .select("id, full_name, email, phone, department, role_title, profile_completed_at")
      .eq("id", invitation.employee_id)
      .eq("company_id", invitation.company_id)
      .maybeSingle(),
    admin
      .from("employee_assessment_sessions")
      .select(
        "id, test_version_id, status, started_at, deadline_at, completed_at, package_id, package_order_index, assessment_packages(title, description), test_versions(id, title, description, instructions, duration_minutes, status, settings_json, test_templates(title))",
      )
      .eq("participant_id", invitation.participant_id),
  ]);

  if (
    companyResult.error ||
    assessmentResult.error ||
    employeeResult.error ||
    sessionsResult.error ||
    !companyResult.data ||
    !assessmentResult.data ||
    !employeeResult.data
  ) {
    return { availability: "invalid" };
  }

  const assessment = assessmentResult.data as unknown as EmployeeAssessmentRecord;
  const employee = employeeResult.data as EmployeeRecord;
  const { assessmentPackage, tests: currentPackageTests } = normalizeTests(assessment);
  const currentTestsByVersion = new Map(
    currentPackageTests.map((test) => [test.versionId, test]),
  );
  const sessionRecords = (sessionsResult.data ?? []) as unknown as SessionRecord[];
  const snapshotPackage = related(
    sessionRecords.find((session) => session.package_id)?.assessment_packages ?? null,
  );
  const sessions = sessionRecords
    .flatMap((session, index) => {
      const version = related(session.test_versions);
      const test =
        currentTestsByVersion.get(session.test_version_id) ??
        (version
          ? normalizeTestVersion(version, session.package_order_index ?? index)
          : null);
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
  const tests = sessions.length > 0
    ? sessions.map((session) => session.test)
    : currentPackageTests;

  const displayPackage = snapshotPackage ?? assessmentPackage;
  if (!displayPackage) {
    return { availability: "invalid" };
  }

  return {
    assessment: {
      description: assessment.description,
      title: assessment.title,
    },
    availability: invitation.status === "completed" ? "completed" : "active",
    companyName: companyResult.data.name,
    consentGivenAt: invitation.consent_given_at,
    employee: {
      department: employee.department,
      email: employee.email,
      fullName: employee.full_name,
      id: employee.id,
      phone: employee.phone,
      profileCompletedAt: employee.profile_completed_at,
      roleTitle: employee.role_title,
    },
    invitationId: invitation.id,
    invitationStatus: invitation.status,
    package: {
      description: displayPackage.description,
      title: displayPackage.title,
    },
    participantId: invitation.participant_id,
    sessions,
    tests,
    totalDurationMinutes: tests.reduce((sum, test) => sum + (test.durationMinutes ?? 0), 0),
  };
}

export function getEmployeeAssessmentByToken(
  token: string,
): Promise<EmployeeAssessmentAvailability> {
  return measureServerOperation("assessment.load_employee", () =>
    getEmployeeAssessmentByTokenUninstrumented(token),
  );
}
