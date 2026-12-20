import assert from "node:assert/strict";
import test from "node:test";

import {
  buildReportAnswerSummary,
  countAnswerCorrectness,
  formatReportAnswerSummary,
  indexSessionAnswers,
  usesCorrectnessSummary,
} from "../lib/reports/answer-counts.ts";

test("counts only answers with explicit correctness", () => {
  assert.deepEqual(
    countAnswerCorrectness([
      { isCorrect: true },
      { isCorrect: false },
      { isCorrect: null },
      { isCorrect: true },
    ]),
    { correct: 2, incorrect: 1 },
  );
});

test("returns zero counts when no answer is evaluated", () => {
  assert.deepEqual(countAnswerCorrectness([{ isCorrect: null }]), {
    correct: 0,
    incorrect: 0,
  });
});

test("profile and ipsative domains use completion instead of correctness", () => {
  assert.equal(usesCorrectnessSummary({ resultShape: "profile" }), false);
  assert.equal(usesCorrectnessSummary({ assessmentDomain: "behavior", resultShape: "hybrid" }), false);
  assert.equal(usesCorrectnessSummary({ assessmentDomain: "sjt", resultShape: "hybrid" }), false);
  assert.equal(usesCorrectnessSummary({ assessmentDomain: "attention", resultShape: "score" }), true);
});

test("completion summary uses total counts independently of the current answer page", () => {
  assert.deepEqual(
    buildReportAnswerSummary({
      answeredCount: 27,
      correctness: { correct: 0, incorrect: 0 },
      eligibleCount: 27,
      usesCorrectness: false,
    }),
    { answered: 27, completionRate: 100, eligible: 27, kind: "completion" },
  );
  assert.deepEqual(
    buildReportAnswerSummary({
      answeredCount: 2,
      correctness: { correct: 1, incorrect: 1 },
      eligibleCount: 32,
      usesCorrectness: true,
    }),
    { correct: 1, incorrect: 1, kind: "correctness" },
  );
});

test("answer summary wording never uses correctness for a profile", () => {
  assert.equal(
    formatReportAnswerSummary({ answered: 27, completionRate: 100, eligible: 27, kind: "completion" }),
    "Ответов: 27 / 27 / Полнота: 100%",
  );
  assert.equal(
    formatReportAnswerSummary({ correct: 3, incorrect: 1, kind: "correctness" }),
    "Верных: 3 / Неверных: 1",
  );
});

test("answer index counts whole sessions and maps them to report pages", () => {
  const rows = [
    ...Array.from({ length: 26 }, (_, i) => ({ isCorrect: i < 10, sessionId: "learning" })),
    ...Array.from({ length: 32 }, (_, i) => ({ isCorrect: i < 8, sessionId: "attention" })),
    ...Array.from({ length: 27 }, () => ({ isCorrect: null, sessionId: "motivation" })),
    ...Array.from({ length: 24 }, () => ({ isCorrect: null, sessionId: "behavior" })),
  ];
  const index = indexSessionAnswers(rows, 50);
  assert.equal(index.total, 109);
  assert.deepEqual(index.bySession.get("learning"), { answered: 26, correct: 10, incorrect: 16, offsetOnCurrentPage: 0, pages: [1] });
  assert.deepEqual(index.bySession.get("attention"), { answered: 32, correct: 8, incorrect: 24, offsetOnCurrentPage: 0, pages: [1, 2] });
  assert.deepEqual(index.bySession.get("motivation")?.pages, [2]);
  assert.deepEqual(index.bySession.get("behavior")?.pages, [2, 3]);
  assert.equal(index.bySession.get("missing"), undefined);
  const secondPage = indexSessionAnswers(rows, 50, 2);
  assert.equal(secondPage.bySession.get("attention")?.offsetOnCurrentPage, 24);
  assert.equal(secondPage.bySession.get("motivation")?.offsetOnCurrentPage, 0);
});
