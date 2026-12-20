import { validateScoringDefinitionV2 } from "./definition.ts";
import { scoreRegisteredDomain } from "./domain-registry.ts";
import { buildScoringResultV2 } from "./engine.ts";
import { scoringItemsForQuestions } from "./derived-items.ts";
import {
  type AnswerScore,
  type CompetencyTotal,
  type ScoringAnswerRecord,
  type ScoringPackageTestRecord,
  type ScoringQuestionRecord,
  type ScoringSessionRecord,
  type ScoringVersionRecord,
} from "./models/criterion-engine.ts";
import type { CompetencyKey } from "../jobs/constants.ts";
import {
  buildCompatibilityCompetencies,
  scoreRegisteredModels,
  type ModelScoringContext,
} from "./model-registry.ts";
import { roundOutput } from "./normalization.ts";
import {
  DERIVED_CRITERION_SCORE_IDS,
  ScoringDomainError,
  type ScoringDefinitionV2,
  type ScoringResultV2,
  type ScoringWarning,
} from "./types.ts";

export type SessionResultType = "points" | "competency_profile" | "mixed";

export type SessionScore = {
  competencies: Map<CompetencyKey, CompetencyTotal>;
  hasForcedChoice: boolean;
  maxScore: number;
  packageTest: ScoringPackageTestRecord;
  percentage: number | null;
  rawScore: number;
  requiresReview: boolean;
  scoringResult: ScoringResultV2;
  scoringType: SessionResultType;
  session: ScoringSessionRecord;
};

export type SessionCalculation = {
  answerScores: Map<string, AnswerScore>;
  score: SessionScore;
};

/** Every test version is scored by the versioned v2 definition. */
export function scoreSession(
  session: ScoringSessionRecord,
  packageTest: ScoringPackageTestRecord,
  questions: ScoringQuestionRecord[],
  answers: ScoringAnswerRecord[],
): SessionCalculation {
  const version = related(session.test_versions);
  if (!version || version.scoring_schema_version !== "2.0") {
    throw new ScoringDomainError(
      "INVALID_SCORING_DEFINITION",
      "A scored session must reference a test version with a v2 scoring definition.",
    );
  }

  const definition = hydrateDefinition(version);
  const rawItems = scoringItemsForQuestions(questions);
  const validation = validateScoringDefinitionV2({
    criterionScoreIds: DERIVED_CRITERION_SCORE_IDS,
    definition,
    items: rawItems,
  });
  if (!validation.ok) {
    const first = validation.issues[0];
    throw new ScoringDomainError(first.code, first.message, first.path);
  }

  const items = validation.items;
  const answerByQuestion = new Map(answers.map((answer) => [answer.question_id, answer]));
  const questionById = new Map(questions.map((question) => [question.id, question]));
  if (
    items.some((item) =>
      DERIVED_CRITERION_SCORE_IDS.includes(
        item.id as (typeof DERIVED_CRITERION_SCORE_IDS)[number],
      ),
    )
  ) {
    throw new ScoringDomainError(
      "INVALID_SCORING_DEFINITION",
      "Derived criterion score IDs are reserved and cannot be used as question IDs.",
    );
  }

  const context: ModelScoringContext = {
    answerByQuestion,
    answers,
    definition,
    items,
    packageTest,
    questionById,
    questions,
    session,
  };
  const modelResult = scoreRegisteredModels(context);
  const domainResult = scoreRegisteredDomain(context, modelResult);
  modelResult.criterionScores.push(...domainResult.criterionScores);

  const openTextItems = items.filter((item) => item.scoringModel === null);
  for (const item of openTextItems) {
    const answer = answerByQuestion.get(item.id);
    if (!answer) continue;
    modelResult.answerScores.set(answer.id, {
      isCorrect: null,
      pointsAwarded: null,
      rawScore: null,
    });
  }
  const warnings: ScoringWarning[] = [
    ...domainResult.warnings,
    ...modelResult.warnings,
  ];
  const requiresReview = openTextItems.length > 0 || modelResult.requiresReview;
  if (requiresReview) {
    warnings.push({
      code: "REQUIRES_REVIEW",
      message: "The assessment contains responses that require manual review.",
    });
  }

  const scoringResult = buildScoringResultV2({
    attentionMetrics: domainResult.attentionMetrics,
    criterionScores: modelResult.criterionScores,
    definition,
    definitionVersionId: session.test_version_id,
    forcedChoiceScores: modelResult.forcedChoiceScores,
    learningMetrics: domainResult.learningMetrics,
    scaleScores: modelResult.scaleScores,
    status: requiresReview
      ? "requires_review"
      : domainResult.warnings.length
        ? "partial"
        : undefined,
    warnings,
  });
  const competencies = buildCompatibilityCompetencies(
    modelResult.criterionCompetencies,
    definition,
    modelResult.scaleScores,
    modelResult.forcedChoiceScores,
  );
  const mappedTotal = definition.overallScore?.sourceType === "criterion"
    ? modelResult.totals.get(definition.overallScore.sourceId)
    : undefined;
  const rawScore = mappedTotal?.rawScore ?? scoringResult.overallScore ?? 0;
  const maxScore = mappedTotal?.maxScore ?? (scoringResult.overallScore === null ? 0 : 100);

  return {
    answerScores: modelResult.answerScores,
    score: {
      competencies,
      hasForcedChoice: modelResult.hasForcedChoice,
      maxScore: roundOutput(maxScore),
      packageTest,
      percentage: scoringResult.overallScore,
      rawScore: roundOutput(rawScore),
      requiresReview,
      scoringResult,
      scoringType:
        definition.resultShape === "profile"
          ? "competency_profile"
          : definition.resultShape === "hybrid"
            ? "mixed"
            : "points",
      session,
    },
  };
}

function hydrateDefinition(
  version: ScoringVersionRecord,
): ScoringDefinitionV2 {
  const config = isRecord(version.scoring_config_json) ? version.scoring_config_json : {};
  return {
    ...config,
    assessmentDomain: version.assessment_domain,
    resultShape: version.result_shape,
    schemaVersion: version.scoring_schema_version,
  } as ScoringDefinitionV2;
}

function related<T>(value: T | T[] | null) {
  return Array.isArray(value) ? value[0] ?? null : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
