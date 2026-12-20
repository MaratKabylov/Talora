import type { CriterionScoringConfig } from "./types.ts";

/**
 * Version-level definition for tests authored in the builder: questions are scored
 * from their content and the overall score is the criterion point total. The same
 * JSON is the database default for test_versions.scoring_config_json.
 */
export const DEFAULT_SCORING_CONFIG = {
  composites: [],
  normAssignments: [],
  overallScore: { sourceId: "criterion_total", sourceType: "criterion" },
  scales: [],
  schemaVersion: "2.0",
  thresholds: [],
} as const;

export const DEFAULT_ASSESSMENT_DOMAIN = "other" as const;

/** The question fields needed to resolve its v2 scoring item. */
export type ScorableQuestion = {
  answer_options?: ReadonlyArray<{ points?: number | string | null }> | null;
  id: string;
  points?: number | string | null;
  question_type: string;
  scoring_config_json?: unknown;
  scoring_model?: string | null;
  settings_json?: { max?: unknown } | Record<string, unknown> | null;
};

/** Unvalidated item input for validateScoringDefinitionV2. */
export type RawScoringItem = {
  config: unknown;
  id: string;
  questionType: string;
  scoringModel: string | null;
};

function finiteNumber(value: unknown, fallback = 0) {
  const parsed = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Criterion configuration implied by a question's own content: the strategy follows
 * the question type and the maximum follows its points. Builder questions carry no
 * explicit scoring model, so this is how they join the v2 engine.
 */
export function deriveCriterionConfig(question: ScorableQuestion): CriterionScoringConfig | null {
  const points = Math.max(finiteNumber(question.points), 0);
  switch (question.question_type) {
    case "single_choice":
      return {
        maxPoints: Math.max(
          points,
          ...(question.answer_options ?? []).map((option) => finiteNumber(option.points)),
        ),
        minPoints: 0,
        strategy: "single_choice_points",
      };
    case "multiple_choice":
      return { maxPoints: points, minPoints: 0, strategy: "multiple_choice_v1" };
    case "scale":
      return {
        maxPoints: Math.max(finiteNumber((question.settings_json as { max?: unknown } | null)?.max, 5), 0),
        minPoints: 0,
        strategy: "scale_value",
      };
    case "ordering":
      return { maxPoints: points, minPoints: 0, strategy: "ordering" };
    case "matching":
      return { maxPoints: points, minPoints: 0, strategy: "matching" };
    case "forced_choice":
      return { maxPoints: 0, minPoints: 0, strategy: "forced_choice_effects" };
    default:
      return null;
  }
}

/**
 * Explicit question scoring (imported v2 tests) wins; every other question is
 * scored by the criterion configuration derived from its content, and open-text
 * answers stay unscored for manual review.
 */
export function scoringItemsForQuestions(
  questions: readonly ScorableQuestion[],
): RawScoringItem[] {
  return questions.map((question) => {
    if (question.scoring_model) {
      return {
        config: question.scoring_config_json,
        id: question.id,
        questionType: question.question_type,
        scoringModel: question.scoring_model,
      };
    }
    const config = deriveCriterionConfig(question);
    return {
      config,
      id: question.id,
      questionType: question.question_type,
      scoringModel: config ? "criterion" : null,
    };
  });
}
