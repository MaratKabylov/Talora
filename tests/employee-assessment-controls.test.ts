import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(path, "utf8");
}

test("employee and candidate routes use the same controlled test session UI", () => {
  const candidatePage = source("app/assessment/[token]/test/[sessionId]/page.tsx");
  const employeePage = source("app/employee-assessment/[token]/test/[sessionId]/page.tsx");
  const sharedPage = source("components/assessment/assessment-test-page.tsx");
  const flow = source("components/assessment/assessment-test-flow.tsx");
  const lease = source("components/assessment/test-session/use-session-lease.ts");
  const autosave = source("components/assessment/test-session/use-section-autosave.ts");

  assert.match(candidatePage, /AssessmentTestPage/);
  assert.match(candidatePage, /assessmentType="candidate"/);
  assert.match(employeePage, /AssessmentTestPage/);
  assert.match(employeePage, /assessmentType="employee"/);
  assert.match(sharedPage, /AssessmentTestFlow/);
  assert.match(flow, /<AssessmentTestSession assessmentType=\{assessmentType\}/);
  assert.match(lease, /operation: "claim"/);
  assert.match(lease, /operation: "heartbeat"/);
  assert.match(autosave, /operation: "autosave"/);
  assert.match(lease, /operation: "expire"/);
});

test("the shared session timer has a deterministic hydration value", () => {
  const lease = source("components/assessment/test-session/use-session-lease.ts");

  assert.match(
    lease,
    /const \[remainingSeconds, setRemainingSeconds\] = useState<number \| null>\(null\);/,
  );
});

test("one-question forced choice enables progression after both choices are selected", () => {
  const sessionUi = source("components/assessment/test-session/assessment-test-session.tsx");
  const form = source("components/assessment/test-session/one-question-form.tsx");

  assert.match(form, /onChangeCapture=\{onChange\}/);
  assert.match(sessionUi, /onChange=\{handleOneQuestionChange\}/);
  assert.match(
    sessionUi,
    /activeQuestion\.questionType === "forced_choice"\) \{\s*updateForcedChoiceCompletion\(event\.currentTarget, activeQuestion\)/,
  );
  assert.match(sessionUi, /\[question\.id\]: hasDraftAnswer\(question, draftForQuestion\(form, question\)\)/);
});

test("employee sessions persist the same deadline and single-client lease controls", () => {
  const migration = source(
    "supabase/migrations/20260827170000_employee_assessment_integrity_controls.sql",
  );
  const completion = source("lib/employee-assessments/completion.ts");

  for (const column of [
    "deadline_at",
    "active_client_id_hash",
    "active_device_id_hash",
    "lease_expires_at",
    "last_heartbeat_at",
    "submission_reason",
  ]) {
    assert.match(migration, new RegExp(column));
  }

  assert.match(completion, /deadline_at: deadlineFrom/);
  assert.match(completion, /submission_reason: reason/);
  assert.match(completion, /"time_expired"/);
});

test("employee answers are autosaved, timed, and rejected after the server deadline", () => {
  const migration = source(
    "supabase/migrations/20260827170000_employee_assessment_integrity_controls.sql",
  );

  for (const path of [
    "supabase/migrations/20260906130000_assessment_answer_v2.sql",
    "supabase/migrations/20260907150000_assessment_section_save_v2.sql",
  ]) {
    const write = source(path);
    assert.match(write, /employee_assessment_answers/);
    assert.match(write, /captureQuestionTime/);
    assert.match(write, /time_spent_seconds/);
  }
  assert.match(migration, /session\.deadline_at > now\(\)/);
});

test("employee integrity events use a tenant-scoped audit table", () => {
  const migration = source(
    "supabase/migrations/20260827170000_employee_assessment_integrity_controls.sql",
  );
  const report = source("lib/employee-assessments/data.ts");

  assert.match(migration, /create table if not exists public\.employee_assessment_session_events/);
  assert.match(migration, /public\.is_company_member\(company_id\)/);
  assert.match(migration, /concurrent_session_blocked/);
  assert.match(migration, /timer_expired/);
  assert.match(report, /employee_assessment_session_events/);
  assert.match(report, /employeeIntegritySummary/);
});
