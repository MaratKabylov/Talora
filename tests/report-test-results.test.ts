import assert from "node:assert/strict";
import test from "node:test";

import {
  buildReportTestResults,
  reportTestFacts,
  resolveMinimumStatus,
  summarizeReportTests,
  type ReportTestResultInput,
} from "../lib/reports/test-results.ts";

const input = (patch: Partial<ReportTestResultInput> = {}): ReportTestResultInput => ({
  completedAt: "2026-12-25T10:00:00Z", isRequired: true, minimum: null, order: 0,
  result: { maxScore: 10, percentage: 80, rawScore: 8, requiresReview: false },
  resultShape: "score", sessionId: "session", status: "completed", title: "Тест", ...patch,
});

test("a minimum is passed, failed or undetermined, and absent when not set", () => {
  const status = (minimum: number | null, percentage: number | null, requiresReview = false) =>
    resolveMinimumStatus({ minimum, percentage, requiresReview });
  assert.equal(status(null, 10), null);
  assert.equal(status(60, 60), "passed");
  assert.equal(status(60, 59.99), "failed");
  assert.equal(status(0, 0), "passed");
  assert.equal(status(60, null), "undetermined");
  assert.equal(status(60, 90, true), "undetermined");
});

test("missing and unreviewed results stay null instead of zero", () => {
  const [pending, missing, profile] = buildReportTestResults([
    input({ minimum: 60, result: { maxScore: 10, percentage: 90, rawScore: 9, requiresReview: true } }),
    input({ minimum: 60, order: 1, result: null, status: "in_progress" }),
    input({ minimum: 60, order: 2, result: { maxScore: 0, percentage: null, rawScore: 0, requiresReview: false }, resultShape: "profile" }),
  ]);
  assert.deepEqual([pending.percentage, pending.rawScore, pending.minimumStatus], [null, null, "undetermined"]);
  assert.deepEqual([missing.percentage, missing.minimumStatus], [null, "undetermined"]);
  assert.deepEqual([profile.profileOnly, profile.percentage, profile.minimum, profile.minimumStatus], [true, null, null, null]);
});

test("tests follow the package order; the summary counts tests and never averages them", () => {
  const tests = buildReportTestResults([
    input({ minimum: 90, order: 2, sessionId: "c", title: "Третий" }),
    input({ order: 1, result: null, sessionId: "b", status: "not_started", title: "Второй" }),
    input({ minimum: 50, order: 0, sessionId: "a", title: "Первый" }),
    input({ isRequired: false, order: 3, result: null, sessionId: "d", status: "not_started", title: "Дополнительный" }),
  ]);
  assert.deepEqual(tests.map((item) => item.sessionId), ["a", "b", "c", "d"]);
  assert.deepEqual(summarizeReportTests(tests), {
    completed: 2, minimumsFailed: 1, minimumsPassed: 1, minimumsTotal: 2, pendingReview: 0, total: 4,
  });
  assert.deepEqual(reportTestFacts(tests), [
    "Обязательный тест «Второй» не завершён.",
    "Результат теста «Третий» — 80% при минимуме 90%.",
  ]);
});
