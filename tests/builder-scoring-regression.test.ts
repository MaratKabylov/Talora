import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_SCORING_CONFIG } from "../lib/scoring/derived-items.ts";
import type {
  ScoringAnswerRecord,
  ScoringOptionRecord,
  ScoringPackageTestRecord,
  ScoringQuestionRecord,
  ScoringSessionRecord,
} from "../lib/scoring/models/criterion-engine.ts";
import { scoreSession } from "../lib/scoring/session.ts";

// Builder tests carry no explicit question scoring. These fixtures pin the
// point, competency and remediation arithmetic they had under the former
// legacy scorer, now reached through the v2 engine with derived criterion items.

const packageTest: ScoringPackageTestRecord = {
  is_required: true,
  passing_score: 65,
  test_version_id: "version-1",
  weight: 1,
};

function session(resultShape: "score" | "profile" | "hybrid") {
  return {
    id: "session-1",
    status: "completed",
    test_version_id: "version-1",
    test_versions: {
      assessment_domain: "other",
      result_shape: resultShape,
      scoring_config_json: DEFAULT_SCORING_CONFIG,
      scoring_schema_version: "2.0",
      title: "Builder fixture",
    },
  } satisfies ScoringSessionRecord;
}

function option(
  id: string,
  input: Partial<Omit<ScoringOptionRecord, "id">> = {},
): ScoringOptionRecord {
  return {
    competency_effect_json: null,
    id,
    is_correct: null,
    match_target_id: id,
    order_index: 0,
    points: 0,
    ...input,
  };
}

function answer(
  id: string,
  questionId: string,
  input: Partial<Omit<ScoringAnswerRecord, "id" | "question_id" | "session_id">> = {},
): ScoringAnswerRecord {
  return {
    answer_json: null,
    answer_text: null,
    id,
    question_id: questionId,
    selected_option_id: null,
    session_id: "session-1",
    ...input,
  };
}

test("builder questions keep point, scale and competency arithmetic", () => {
  const questions: ScoringQuestionRecord[] = [
    {
      answer_options: [
        option("wrong", { is_correct: false, points: 0 }),
        option("correct", { is_correct: true, points: 3 }),
      ],
      competency_key: "logical_reasoning",
      id: "single",
      points: 3,
      question_type: "single_choice",
      settings_json: null,
    },
    {
      answer_options: [],
      competency_key: "attention_to_detail",
      id: "scale",
      points: 0,
      question_type: "scale",
      settings_json: { max: 5, min: 1 },
    },
  ];
  const result = scoreSession(session("score"), packageTest, questions, [
    answer("a-single", "single", { selected_option_id: "correct" }),
    answer("a-scale", "scale", { answer_json: { value: 4 } }),
  ]);

  assert.equal(result.score.rawScore, 7);
  assert.equal(result.score.maxScore, 8);
  assert.equal(result.score.percentage, 87.5);
  assert.equal(result.score.requiresReview, false);
  assert.deepEqual(result.score.competencies.get("logical_reasoning"), {
    maxScore: 3,
    minScore: 0,
    score: 3,
  });
  assert.deepEqual(result.score.competencies.get("attention_to_detail"), {
    maxScore: 5,
    minScore: 0,
    score: 4,
  });
  assert.deepEqual(result.answerScores.get("a-single"), {
    isCorrect: true,
    pointsAwarded: 3,
    rawScore: 3,
  });
});

test("builder remediation excludes an inactive recovery item from all totals", () => {
  const questions: ScoringQuestionRecord[] = [
    {
      answer_options: [
        option("incorrect", { is_correct: false, points: 0 }),
        option("correct", { is_correct: true, points: 1 }),
      ],
      competency_key: "learning_ability",
      id: "initial",
      points: 1,
      question_type: "single_choice",
      settings_json: {
        incorrectFeedback: "Review the rule.",
        remediationQuestionId: "recovery",
      },
    },
    {
      answer_options: [
        option("retry-wrong", { is_correct: false, points: 0 }),
        option("retry-correct", { is_correct: true, points: 1 }),
      ],
      competency_key: "learning_ability",
      id: "recovery",
      points: 1,
      question_type: "single_choice",
      settings_json: null,
    },
  ];
  const result = scoreSession(session("score"), packageTest, questions, [
    answer("a-initial", "initial", { selected_option_id: "correct" }),
    answer("a-recovery", "recovery", { selected_option_id: "retry-correct" }),
  ]);

  assert.equal(result.score.rawScore, 1);
  assert.equal(result.score.maxScore, 1);
  assert.equal(result.score.percentage, 100);
  assert.deepEqual(result.answerScores.get("a-recovery"), {
    isCorrect: null,
    pointsAwarded: null,
    rawScore: null,
  });
});

test("builder forced choice remains a profile without a manufactured overall score", () => {
  const question: ScoringQuestionRecord = {
    answer_options: [
      option("most", { competency_effect_json: { communication: 1 } }),
      option("middle", { competency_effect_json: { responsibility: 1 } }),
      option("least", { competency_effect_json: { work_behavior: 1 } }),
    ],
    competency_key: null,
    id: "forced",
    points: 0,
    question_type: "forced_choice",
    settings_json: { mode: "most_least" },
  };
  const result = scoreSession(session("profile"), packageTest, [question], [
    answer("a-forced", "forced", {
      answer_json: { leastOptionId: "least", mostOptionId: "most" },
    }),
  ]);

  assert.equal(result.score.hasForcedChoice, true);
  assert.equal(result.score.rawScore, 0);
  assert.equal(result.score.maxScore, 0);
  assert.equal(result.score.percentage, null);
  assert.deepEqual(result.score.competencies.get("communication"), {
    maxScore: 1,
    minScore: -1,
    score: 1,
  });
  assert.deepEqual(result.score.competencies.get("work_behavior"), {
    maxScore: 1,
    minScore: -1,
    score: -1,
  });
});

test("builder open-text tests require review and have no overall score", () => {
  const question: ScoringQuestionRecord = {
    answer_options: [],
    competency_key: null,
    id: "essay",
    points: 0,
    question_type: "open_text",
    settings_json: null,
  };
  const result = scoreSession(session("score"), packageTest, [question], [
    answer("a-essay", "essay", { answer_text: "My answer" }),
  ]);

  assert.equal(result.score.requiresReview, true);
  assert.equal(result.score.percentage, null);
  assert.equal(result.score.scoringResult.status, "requires_review");
  assert.deepEqual(result.answerScores.get("a-essay"), {
    isCorrect: null,
    pointsAwarded: null,
    rawScore: null,
  });
});

test("builder zero-point questions feed competencies without changing the point total", () => {
  const questions: ScoringQuestionRecord[] = [
    {
      answer_options: [
        option("calm", { competency_effect_json: { work_adaptability: 2 } }),
        option("rush", { competency_effect_json: { work_adaptability: 0 } }),
      ],
      competency_key: null,
      id: "style",
      points: 0,
      question_type: "single_choice",
      settings_json: null,
    },
    {
      answer_options: [
        option("wrong", { is_correct: false, points: 0 }),
        option("right", { is_correct: true, points: 2 }),
      ],
      competency_key: null,
      id: "fact",
      points: 2,
      question_type: "single_choice",
      settings_json: null,
    },
  ];
  const result = scoreSession(session("hybrid"), packageTest, questions, [
    answer("a-style", "style", { selected_option_id: "calm" }),
    answer("a-fact", "fact", { selected_option_id: "wrong" }),
  ]);

  assert.equal(result.score.rawScore, 0);
  assert.equal(result.score.maxScore, 2);
  assert.equal(result.score.percentage, 0);
  assert.equal(result.score.scoringType, "mixed");
  assert.deepEqual(result.score.competencies.get("work_adaptability"), {
    maxScore: 2,
    minScore: 0,
    score: 2,
  });
});
