import { scoringResultV2Schema } from "../scoring/result.ts";
import type {
  AssessmentDomain,
  CompositeDefinition,
  OverallScoreMapping,
  ResultShape,
  ScaleDefinition,
  ScoreValue,
  ScoringResultV2,
} from "../scoring/types.ts";

import { resolveAssessmentReportGroup } from "./report-groups.ts";
import type { AssessmentDimensionResult } from "./types";

export type ScoringDefinitionMetadata = {
  composites?: Array<Pick<CompositeDefinition, "id" | "title"> & { displayOrder: number }>;
  overallScore?: OverallScoreMapping | null;
  scales?: Pick<ScaleDefinition, "displayOrder" | "id" | "title">[];
};

export type AssessmentDimensionSessionInput = {
  definition?: ScoringDefinitionMetadata | null;
  passingScore?: number | null;
  scoringResult: unknown;
  sessionId?: string | null;
  testTitle?: string | null;
  testVersionId?: string | null;
};

function recordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function extractScoringDefinitionMetadata(
  value: unknown,
): ScoringDefinitionMetadata | null {
  if (!recordValue(value)) return null;

  const scales = Array.isArray(value.scales)
    ? value.scales.flatMap((item) => {
        if (
          !recordValue(item) ||
          typeof item.id !== "string" ||
          typeof item.title !== "string" ||
          typeof item.displayOrder !== "number"
        ) {
          return [];
        }
        return [{ displayOrder: item.displayOrder, id: item.id, title: item.title }];
      })
    : [];
  const composites = Array.isArray(value.composites)
    ? value.composites.flatMap((item, displayOrder) => {
        if (!recordValue(item) || typeof item.id !== "string" || typeof item.title !== "string") {
          return [];
        }
        return [{ displayOrder, id: item.id, title: item.title }];
      })
    : [];
  const overallScore = recordValue(value.overallScore) &&
      typeof value.overallScore.sourceId === "string" &&
      (value.overallScore.sourceType === "criterion" || value.overallScore.sourceType === "composite")
    ? {
        sourceId: value.overallScore.sourceId,
        sourceType: value.overallScore.sourceType,
      } satisfies OverallScoreMapping
    : null;

  return scales.length > 0 || composites.length > 0 || overallScore
    ? { composites, overallScore, scales }
    : null;
}

const DERIVED_SCORE_TITLES: Record<string, string> = {
  attention_accuracy: "Внимательность",
  criterion_total: "Итоговый результат",
  learning_final: "Обучаемость",
  learning_initial: "Первичное усвоение",
  learning_recovery: "Восстановление после обратной связи",
  sjt_total: "Качество решений в рабочих ситуациях",
};

const SAFE_DERIVED_CRITERION_IDS = new Set(Object.keys(DERIVED_SCORE_TITLES));
const DERIVED_SCORE_ORDER: Record<string, number> = {
  learning_final: 10,
  learning_initial: 11,
  learning_recovery: 12,
  attention_accuracy: 20,
  sjt_total: 0,
  criterion_total: 0,
};

function humanizeKey(key: string) {
  return key
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (letter) => letter.toLocaleUpperCase("ru-RU"));
}

function directionFor(
  domain: AssessmentDomain,
  shape: ResultShape,
  sourceType: AssessmentDimensionResult["sourceType"],
) {
  const isProfileDimension =
    shape === "profile" ||
    ((domain === "motivation" || domain === "personality" || domain === "behavior") &&
      (sourceType === "scale" || sourceType === "forced_choice"));
  return isProfileDimension ? "neutral" as const : "higher_better" as const;
}

function normFor(score: ScoreValue) {
  const primary = score.norm_score?.primary;
  return primary
    ? {
        metric: primary.metric,
        populationLabel: score.norm_score?.population_label,
        value: primary.value,
      }
    : null;
}

function isOverallScore(
  result: ScoringResultV2,
  definition: ScoringDefinitionMetadata | null | undefined,
  sourceType: AssessmentDimensionResult["sourceType"],
  key: string,
) {
  if (definition?.overallScore) {
    return definition.overallScore.sourceType === sourceType &&
      definition.overallScore.sourceId === key;
  }
  if (sourceType !== "criterion") return false;
  if (result.assessmentDomain === "learning") return key === "learning_final";
  if (result.assessmentDomain === "attention") return key === "attention_accuracy";
  if (result.assessmentDomain === "sjt") return key === "sjt_total";
  return key === "criterion_total";
}

function isReportableCriterion(
  result: ScoringResultV2,
  definition: ScoringDefinitionMetadata | null | undefined,
  key: string,
) {
  if (result.assessmentDomain === "learning") {
    return key === "learning_final";
  }
  if (result.assessmentDomain === "attention") return key === "attention_accuracy";
  if (result.assessmentDomain === "sjt") return key === "sjt_total";
  if (definition?.overallScore) {
    return definition.overallScore.sourceType === "criterion" &&
      definition.overallScore.sourceId === key;
  }
  if (definition) return key === "criterion_total";
  return SAFE_DERIVED_CRITERION_IDS.has(key);
}

function resultDimensions(
  result: ScoringResultV2,
  session: AssessmentDimensionSessionInput,
) {
  const definition = session.definition;
  const scaleMetadata = new Map((definition?.scales ?? []).map((item) => [item.id, item]));
  const compositeMetadata = new Map((definition?.composites ?? []).map((item) => [item.id, item]));
  const testVersionId = session.testVersionId ?? result.definitionVersionId ?? null;
  const sources = [
    ...result.criterionScores
      .filter((score) => isReportableCriterion(result, definition, score.id))
      .map((score) => ({ order: DERIVED_SCORE_ORDER[score.id] ?? null, score, sourceType: "criterion" as const })),
    ...result.scaleScores.map((score) => ({
      order: scaleMetadata.get(score.id)?.displayOrder ?? null,
      score,
      sourceType: "scale" as const,
    })),
    ...result.forcedChoiceScores.map((score) => ({
      order: scaleMetadata.get(score.id)?.displayOrder ?? null,
      score,
      sourceType: "forced_choice" as const,
    })),
    ...result.compositeScores.map((score) => ({
      order: compositeMetadata.get(score.id)?.displayOrder ?? null,
      score,
      sourceType: "composite" as const,
    })),
  ];

  return sources.map(({ order, score, sourceType }): AssessmentDimensionResult => {
    const reportGroup = resolveAssessmentReportGroup({
      assessmentDomain: result.assessmentDomain,
    });
    const interpretationDirection = directionFor(
      result.assessmentDomain,
      result.resultShape,
      sourceType,
    );
    const overall = isOverallScore(result, definition, sourceType, score.id);
    const valueStatus = result.status === "requires_review"
      ? "requires_review" as const
      : score.status === "not_applicable"
        ? "not_applicable" as const
        : score.status === "ok" && (score.normalized_score !== null || score.raw_score !== null)
          ? "available" as const
          : "insufficient_data" as const;
    const threshold = interpretationDirection !== "neutral" &&
        overall &&
        session.passingScore !== null &&
        session.passingScore !== undefined &&
        valueStatus === "available" &&
        result.overallScore !== null
      ? {
          status: result.overallScore >= session.passingScore ? "passed" as const : "failed" as const,
          value: session.passingScore,
        }
      : null;
    const thresholdStatus = threshold?.status ?? (
      interpretationDirection === "neutral" || valueStatus === "not_applicable"
        ? "not_applicable" as const
        : "not_configured" as const
    );
    const title = scaleMetadata.get(score.id)?.title ??
      compositeMetadata.get(score.id)?.title ??
      DERIVED_SCORE_TITLES[score.id] ??
      humanizeKey(score.id);

    return {
      assessmentDomain: result.assessmentDomain,
      id: `${testVersionId ?? "unknown"}:${sourceType}:${score.id}`,
      interpretation: overall && result.interpretation
        ? { code: result.interpretation.code, label: result.interpretation.label }
        : null,
      interpretationDirection,
      key: score.id,
      norm: normFor(score),
      normalizedScore: overall && result.overallScore !== null
        ? result.overallScore
        : score.normalized_score,
      order,
      reportGroup,
      resultShape: result.resultShape,
      score: score.raw_score,
      sessionId: session.sessionId ?? null,
      sourceType,
      testTitle: session.testTitle ?? null,
      testVersionId,
      threshold,
      thresholdStatus,
      title,
      valueStatus,
    };
  });
}

export function collectAssessmentDimensions(input: {
  sessions: readonly AssessmentDimensionSessionInput[];
}) {
  return input.sessions
    .flatMap((session) => {
      const parsed = scoringResultV2Schema.safeParse(session.scoringResult);
      return parsed.success ? resultDimensions(parsed.data as ScoringResultV2, session) : [];
    })
    .filter(
      (dimension, index, dimensions) =>
        dimensions.findIndex((candidate) => candidate.id === dimension.id) === index,
    );
}
