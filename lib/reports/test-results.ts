/** One test of a package as the report shows it. There is no package-level score. */
export type ReportTestStatus = "not_started" | "in_progress" | "completed" | "expired" | "cancelled";

/** `undetermined`: a minimum is set, but the test has no final percentage yet. */
export type MinimumStatus = "passed" | "failed" | "undetermined";

export type ReportTestResult = {
  completedAt: string | null;
  isRequired: boolean;
  maxScore: number | null;
  minimum: number | null;
  minimumStatus: MinimumStatus | null;
  percentage: number | null;
  /** The test version describes a profile and never produces a percentage. */
  profileOnly: boolean;
  rawScore: number | null;
  requiresReview: boolean;
  sessionId: string;
  status: ReportTestStatus;
  title: string;
};

export type ReportTestResultInput = {
  completedAt: string | null;
  isRequired: boolean | null;
  minimum: number | null;
  order: number | null;
  result: {
    maxScore: number | null;
    percentage: number | null;
    rawScore: number | null;
    requiresReview: boolean;
  } | null;
  resultShape: string | null;
  sessionId: string;
  status: string;
  title: string;
};

/** Returns null when the package sets no minimum for the test. */
export function resolveMinimumStatus(input: {
  minimum: number | null;
  percentage: number | null;
  requiresReview: boolean;
}): MinimumStatus | null {
  if (input.minimum === null) return null;
  if (input.requiresReview || input.percentage === null) return "undetermined";
  return input.percentage >= input.minimum ? "passed" : "failed";
}

export function buildReportTestResults(inputs: readonly ReportTestResultInput[]): ReportTestResult[] {
  return inputs
    .slice()
    .sort((left, right) =>
      (left.order ?? Number.MAX_SAFE_INTEGER) - (right.order ?? Number.MAX_SAFE_INTEGER) ||
      left.title.localeCompare(right.title, "ru") ||
      left.sessionId.localeCompare(right.sessionId))
    .map((input) => {
      const requiresReview = input.result?.requiresReview ?? false;
      const profileOnly = input.resultShape === "profile";
      const percentage = requiresReview ? null : input.result?.percentage ?? null;
      const scored = percentage !== null;
      const minimum = profileOnly ? null : input.minimum;
      return {
        completedAt: input.completedAt,
        isRequired: input.isRequired ?? true,
        maxScore: scored ? input.result?.maxScore ?? null : null,
        minimum,
        minimumStatus: resolveMinimumStatus({ minimum, percentage, requiresReview }),
        percentage,
        profileOnly,
        rawScore: scored ? input.result?.rawScore ?? null : null,
        requiresReview,
        sessionId: input.sessionId,
        status: input.status as ReportTestStatus,
        title: input.title,
      };
    });
}

export type ReportTestSummary = {
  completed: number;
  minimumsFailed: number;
  minimumsPassed: number;
  minimumsTotal: number;
  pendingReview: number;
  total: number;
};

export function summarizeReportTests(tests: readonly ReportTestResult[]): ReportTestSummary {
  return {
    completed: tests.filter((test) => test.status === "completed").length,
    minimumsFailed: tests.filter((test) => test.minimumStatus === "failed").length,
    minimumsPassed: tests.filter((test) => test.minimumStatus === "passed").length,
    minimumsTotal: tests.filter((test) => test.minimumStatus !== null).length,
    pendingReview: tests.filter((test) => test.requiresReview).length,
    total: tests.length,
  };
}

/** Facts worth attention. Nothing here is a conclusion about the person. */
export function reportTestFacts(tests: readonly ReportTestResult[]): string[] {
  const percent = (value: number) => value.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
  return tests.flatMap((test) => {
    if (test.status !== "completed") {
      return test.isRequired ? [`Обязательный тест «${test.title}» не завершён.`] : [];
    }
    if (test.requiresReview) {
      return [`Тест «${test.title}» ждёт ручной проверки ответов.`];
    }
    return test.minimumStatus === "failed" && test.percentage !== null && test.minimum !== null
      ? [`Результат теста «${test.title}» — ${percent(test.percentage)}% при минимуме ${percent(test.minimum)}%.`]
      : [];
  });
}
