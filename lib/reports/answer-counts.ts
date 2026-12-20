type AnswerCorrectness = {
  isCorrect: boolean | null;
};

export type ReportAnswerSummary =
  | {
      correct: number;
      incorrect: number;
      kind: "correctness";
    }
  | {
      answered: number;
      completionRate: number | null;
      eligible: number;
      kind: "completion";
    };

export function usesCorrectnessSummary(input: {
  assessmentDomain?: string | null;
  resultShape?: string | null;
}) {
  if (input.resultShape === "profile") return false;
  return !["behavior", "motivation", "personality", "sjt"].includes(
    input.assessmentDomain ?? "",
  );
}

export function countAnswerCorrectness(answers: readonly AnswerCorrectness[]) {
  return answers.reduce(
    (counts, answer) => {
      if (answer.isCorrect === true) {
        counts.correct += 1;
      } else if (answer.isCorrect === false) {
        counts.incorrect += 1;
      }

      return counts;
    },
    { correct: 0, incorrect: 0 },
  );
}

export type SessionAnswerIndex = {
  answered: number;
  correct: number;
  incorrect: number;
  /** Report answer pages (1-based) that contain this session's answers. */
  pages: number[];
  /** This session's answers on pages before `currentPage`, for continuous numbering. */
  offsetOnCurrentPage: number;
};

/**
 * Indexes every answer of the report, not just the current page. `rows` must use
 * the same order as the paged answer query, so page numbers line up with it.
 */
export function indexSessionAnswers(
  rows: readonly { isCorrect: boolean | null; sessionId: string }[],
  pageSize: number,
  currentPage = 1,
) {
  const bySession = new Map<string, SessionAnswerIndex>();
  const currentPageStart = (currentPage - 1) * pageSize;
  rows.forEach((row, index) => {
    const entry = bySession.get(row.sessionId)
      ?? { answered: 0, correct: 0, incorrect: 0, offsetOnCurrentPage: 0, pages: [] };
    entry.answered += 1;
    if (index < currentPageStart) entry.offsetOnCurrentPage += 1;
    if (row.isCorrect === true) entry.correct += 1;
    else if (row.isCorrect === false) entry.incorrect += 1;
    const page = Math.floor(index / pageSize) + 1;
    if (entry.pages.at(-1) !== page) entry.pages.push(page);
    bySession.set(row.sessionId, entry);
  });
  return { bySession, total: rows.length };
}

export function buildReportAnswerSummary(input: {
  answeredCount: number;
  correctness: { correct: number; incorrect: number };
  eligibleCount: number;
  usesCorrectness: boolean;
}): ReportAnswerSummary {
  if (input.usesCorrectness) {
    return { kind: "correctness", correct: input.correctness.correct, incorrect: input.correctness.incorrect };
  }

  const completionRate = input.eligibleCount > 0
    ? Math.round((input.answeredCount / input.eligibleCount) * 10_000) / 100
    : null;

  return {
    answered: input.answeredCount,
    completionRate,
    eligible: input.eligibleCount,
    kind: "completion",
  };
}

export function formatReportAnswerSummary(summary: ReportAnswerSummary) {
  if (summary.kind === "correctness") {
    return `Верных: ${summary.correct} / Неверных: ${summary.incorrect}`;
  }

  const completion = summary.completionRate === null
    ? "—"
    : `${summary.completionRate.toLocaleString("ru-RU", { maximumFractionDigits: 2 })}%`;
  return `Ответов: ${summary.answered} / ${summary.eligible} / Полнота: ${completion}`;
}
