import "server-only";

import {
  type ScoringAnswerRecord as AnswerRecord,
  type ScoringPackageTestRecord as PackageTestRecord,
  type ScoringQuestionRecord as QuestionRecord,
  type ScoringSectionRecord as SectionRecord,
  type ScoringSessionRecord as SessionRecord,
} from "@/lib/scoring/models/criterion-engine";
import {
  scoreSession,
  type SessionResultType as ScoringType,
} from "@/lib/scoring/session";
import { interpretScore as interpretTestScore } from "@/lib/scoring/thresholds";
import {
  SCORING_ENGINE_VERSION,
  SCORING_SCHEMA_VERSION,
  type ScoringResultV2,
} from "@/lib/scoring/types";
import {
  collectAssessmentDimensions,
  extractScoringDefinitionMetadata,
} from "@/lib/assessment-results/collect-dimensions";
import { materializeEmployeeDimensions } from "@/lib/assessment-results/materialized-dimensions";
import { createAdminClient } from "@/lib/supabase/admin";
import { jsonArg } from "@/lib/supabase/rpc-args";
import { measureServerOperation } from "@/lib/observability/server-performance";

type Relation<T> = T | T[] | null;

type JobRecord = {
  assessment_package_id: string | null;
  id: string;
};

type ApplicationRecord = {
  candidate_id: string;
  id: string;
  job_id: string;
  jobs: Relation<JobRecord>;
  scoring_revision: number;
};

type EmployeeAssessmentScoringRecord = {
  assessment_package_id: string;
  id: string;
};

type EmployeeParticipantScoringRecord = {
  employee_assessment_id: string;
  employee_assessments: Relation<EmployeeAssessmentScoringRecord>;
  employee_id: string;
  id: string;
  scoring_revision: number;
};

type PackageSessionScoringRecord = SessionRecord & {
  package_is_required: boolean | null;
  package_passing_score: number | null;
};

function related<T>(value: Relation<T>) {
  return Array.isArray(value) ? value[0] ?? null : value;
}

function getResultLevel(
  value: number | null,
  requiresReview: boolean,
  scoringType: ScoringType,
  configuredLevel?: string | null,
) {
  if (requiresReview) {
    return "requires_review";
  }

  if (scoringType === "competency_profile") {
    return "profile";
  }

  if (value === null) {
    return "not_scored";
  }

  if (configuredLevel) {
    return configuredLevel;
  }

  return interpretTestScore(value)?.code ?? "not_scored";
}

function getV2MetricsSummary(result: ScoringResultV2 | null) {
  if (result?.assessmentDomain === "sjt") {
    const dimensions = result.scaleScores
      .filter((score) => score.status === "ok" && score.normalized_score !== null)
      .map((score) => `${score.id}: ${score.normalized_score}%`)
      .join(", ");
    return `Situational score: ${result.overallScore === null ? "нет данных" : `${result.overallScore}%`}.${dimensions ? ` Dimensions: ${dimensions}.` : ""}`;
  }
  const attention = result?.metrics.attention;
  if (attention) {
    const accuracy = attention.accuracy === null
      ? "нет данных"
      : `${attention.accuracy}%`;
    const time = attention.median_response_time_ms === null
      ? "нет данных"
      : `${attention.median_response_time_ms} мс`;
    return `Точность: ${accuracy}. Ошибки: ${attention.incorrect_count}. Пропуски: ${attention.omitted_count}. Медианное время ответа: ${time}.`;
  }
  const learning = result?.metrics.learning;
  if (learning) {
    const initial = learning.initial_score === null ? "нет данных" : `${learning.initial_score}%`;
    const recovery = learning.recovery_rate === null ? "не применимо" : `${learning.recovery_rate}%`;
    const final = learning.final_score === null ? "нет данных" : `${learning.final_score}%`;
    return `Первичный результат: ${initial}. Recovery: ${recovery}. Learning gain: ${learning.learning_gain ?? "нет данных"}. Итог: ${final}.`;
  }
  return null;
}

export async function scoreCompletedApplication(
  applicationId: string,
  persistenceContext?: ScoringPersistenceContext,
) {
  const admin = createAdminClient();
  const { data: applicationData, error: applicationError } = await admin
    .from("candidate_applications")
    .select("id, candidate_id, job_id, scoring_revision, jobs(id, assessment_package_id)")
    .eq("id", applicationId)
    .maybeSingle();

  if (applicationError || !applicationData) {
    throw new Error("Unable to load application for scoring.");
  }

  const application = applicationData as ApplicationRecord;
  const job = related(application.jobs);
  if (!job?.assessment_package_id) {
    throw new Error("Application job has no assessment package.");
  }

  const sessionsResult = await admin
    .from("test_sessions")
    .select("id, status, test_version_id, package_is_required, package_passing_score, test_versions(title, scoring_schema_version, assessment_domain, result_shape, scoring_config_json)")
    .eq("application_id", applicationId);

  if (sessionsResult.error) {
    throw new Error("Unable to load scoring configuration.");
  }

  const allSessions = (sessionsResult.data ?? []) as PackageSessionScoringRecord[];
  const hasFrozenPackageConfiguration =
    allSessions.length > 0 &&
    allSessions.every((session) => session.package_is_required !== null);
  let packageTests: PackageTestRecord[];
  if (hasFrozenPackageConfiguration) {
    packageTests = allSessions.map((session) => ({
        is_required: session.package_is_required!,
        passing_score: session.package_passing_score,
        test_version_id: session.test_version_id,
      }));
  } else {
    const { data, error } = await admin
      .from("assessment_package_tests")
      .select("test_version_id, is_required, passing_score")
      .eq("package_id", job.assessment_package_id);
    if (error) {
      throw new Error("Unable to load scoring configuration.");
    }
    packageTests = (data ?? []) as PackageTestRecord[];
  }
  const packageTestsByVersion = new Map(packageTests.map((test) => [test.test_version_id, test]));
  const sessions = hasFrozenPackageConfiguration
    ? allSessions
    : allSessions.filter((session) => packageTestsByVersion.has(session.test_version_id));

  if (
    sessions.length !== packageTests.length ||
    sessions.some((session) => session.status !== "completed")
  ) {
    throw new Error("All package test sessions must be completed before scoring.");
  }

  const testVersionIds = sessions.map((session) => session.test_version_id);
  const sessionIds = sessions.map((session) => session.id);
  const [contentResult, answersResult] = await Promise.all([
    admin
      .from("test_sections")
      .select(
        "test_version_id, questions(id, question_type, points, competency_key, settings_json, scoring_model, scoring_config_json, answer_options(id, is_correct, points, competency_effect_json, match_target_id, order_index))",
      )
      .in("test_version_id", testVersionIds),
    admin
      .from("candidate_answers")
      .select("id, session_id, question_id, selected_option_id, answer_text, answer_json, time_spent_seconds, is_correct, points_awarded, raw_score")
      .in("session_id", sessionIds),
  ]);

  if (contentResult.error || answersResult.error) {
    throw new Error("Unable to load submitted answers for scoring.");
  }

  const sections = (contentResult.data ?? []) as SectionRecord[];
  const answers = (answersResult.data ?? []) as AnswerRecord[];
  const questionsByVersion = new Map<string, QuestionRecord[]>();
  const answersBySession = new Map<string, AnswerRecord[]>();

  for (const section of sections) {
    const existing = questionsByVersion.get(section.test_version_id) ?? [];
    existing.push(...(section.questions ?? []));
    questionsByVersion.set(section.test_version_id, existing);
  }

  for (const answer of answers) {
    const existing = answersBySession.get(answer.session_id) ?? [];
    existing.push(answer);
    answersBySession.set(answer.session_id, existing);
  }
  const candidateAnswerById = new Map(answers.map((answer) => [answer.id, answer]));
  const candidateQuestionById = new Map(
    [...questionsByVersion.values()].flat().map((question) => [question.id, question]),
  );

  const calculations = await measureServerOperation(
    "scoring.candidate.calculate",
    () =>
      sessions.map((session) =>
        scoreSession(
          session,
          packageTestsByVersion.get(session.test_version_id)!,
          questionsByVersion.get(session.test_version_id) ?? [],
          answersBySession.get(session.id) ?? [],
        ),
      ),
  );

  const answerUpdates = calculations.flatMap((calculation) =>
    [...calculation.answerScores.entries()].flatMap(([answerId, scoredAnswer]) => {
      const storedAnswer = candidateAnswerById.get(answerId);
      const preserveManualReview =
        candidateQuestionById.get(storedAnswer?.question_id ?? "")?.question_type === "open_text" &&
        storedAnswer !== undefined &&
        [storedAnswer.is_correct, storedAnswer.points_awarded, storedAnswer.raw_score].some(
          (value) => value !== null && value !== undefined,
        );
      return preserveManualReview
        ? []
        : [{
            id: answerId,
            is_correct: scoredAnswer.isCorrect,
            points_awarded: scoredAnswer.pointsAwarded,
            raw_score: scoredAnswer.rawScore,
          }];
    }),
  );

  const sessionScores = calculations.map((calculation) => calculation.score);
  const resultRows = sessionScores.map((score) => ({
        application_id: application.id,
        candidate_id: application.candidate_id,
        max_score: score.maxScore,
        percentage: score.percentage,
        raw_score: score.rawScore,
        requires_review: score.requiresReview,
        scored_at: score.scoringResult?.scoredAt ?? null,
        scoring_engine_version: score.scoringResult?.engineVersion ?? null,
        scoring_schema_version: score.scoringResult?.schemaVersion ?? null,
        scoring_result_json: score.scoringResult,
        session_id: score.session.id,
        summary: (!score.requiresReview ? getV2MetricsSummary(score.scoringResult) : null) ?? (score.requiresReview
          ? "Содержит ответы, требующие ручной проверки."
          : score.hasForcedChoice && score.percentage !== null
            ? `Качество рабочих решений: ${score.percentage} / 100. Forced Choice формирует отдельный профиль компетенций.`
            : score.hasForcedChoice
              ? "Forced Choice формирует профиль компетенций без оценки правильности."
          : score.scoringType === "competency_profile"
            ? "Профильная шкала без оценки правильности."
            : null),
        test_version_id: score.session.test_version_id,
        level: getResultLevel(
          score.percentage,
          score.requiresReview,
          score.scoringType,
          score.scoringResult?.interpretation?.code,
        ),
      }));

  const requiresReview = sessionScores.some((score) => score.requiresReview);
  const expectedRevision = persistenceContext?.expectedRevision ?? application.scoring_revision ?? 0;
  const candidateSnapshot = {
    aggregate: { requires_review: requiresReview },
    answers: answerUpdates,
    results: resultRows,
    sessions: sessionScores.map((score) => ({
      id: score.session.id,
      max_score: score.maxScore,
      percentage: score.percentage,
      score: score.rawScore,
    })),
  };
  const { data: persisted, error: persistenceError } = await measureServerOperation(
    "scoring.candidate.persist",
    async () =>
      persistenceContext?.job
        ? admin.rpc("try_persist_queued_scoring_snapshot", {
            p_audit: null,
            p_expected_revision: expectedRevision,
            p_job_id: persistenceContext.job.jobId,
            p_parent_id: application.id,
            p_scope: "candidate",
            p_snapshot: candidateSnapshot,
            p_worker_id: persistenceContext.job.workerId,
          })
        : admin.rpc("try_persist_scoring_snapshot", {
            p_audit: jsonArg(persistenceContext?.audit),
            p_expected_revision: expectedRevision,
            p_parent_id: application.id,
            p_scope: "candidate",
            p_snapshot: candidateSnapshot,
          }),
  );
  if (persistenceError || !persisted) {
    throw new Error(persistenceError?.message ?? "Unable to persist candidate scoring snapshot.");
  }
  const persistenceResult = persisted as {
    audit_id?: string | null;
    conflict?: boolean;
    revision?: number;
  };
  const persistedRevision = Number(persistenceResult.revision ?? 0);
  if (
    persistenceResult.conflict &&
    (persistenceContext !== undefined || persistedRevision <= expectedRevision)
  ) {
    throw new Error(
      `Scoring revision conflict: expected ${expectedRevision}, found ${persistedRevision}.`,
    );
  }

  return {
    requiresReview,
    auditId: persistenceResult.audit_id ?? null,
    revision: persistedRevision,
  };
}

export async function scoreCompletedEmployeeAssessmentParticipant(
  participantId: string,
  persistenceContext?: ScoringPersistenceContext,
) {
  const admin = createAdminClient();
  const { data: participantData, error: participantError } = await admin
    .from("employee_assessment_participants")
    .select("id, employee_id, employee_assessment_id, scoring_revision, employee_assessments(id, assessment_package_id)")
    .eq("id", participantId)
    .maybeSingle();

  if (participantError || !participantData) {
    throw new Error("Unable to load employee assessment participant for scoring.");
  }

  const participant = participantData as EmployeeParticipantScoringRecord;
  const assessment = related(participant.employee_assessments);
  if (!assessment?.assessment_package_id) {
    throw new Error("Employee assessment has no assessment package.");
  }

  const sessionsResult = await admin
    .from("employee_assessment_sessions")
    .select("id, status, test_version_id, package_is_required, package_passing_score, test_versions(title, scoring_schema_version, assessment_domain, result_shape, scoring_config_json)")
    .eq("participant_id", participantId);

  if (sessionsResult.error) {
    throw new Error("Unable to load employee scoring configuration.");
  }

  const allSessions = (sessionsResult.data ?? []) as PackageSessionScoringRecord[];
  const hasFrozenPackageConfiguration =
    allSessions.length > 0 &&
    allSessions.every((session) => session.package_is_required !== null);
  let packageTests: PackageTestRecord[];
  if (hasFrozenPackageConfiguration) {
    packageTests = allSessions.map((session) => ({
        is_required: session.package_is_required!,
        passing_score: session.package_passing_score,
        test_version_id: session.test_version_id,
      }));
  } else {
    const { data, error } = await admin
      .from("assessment_package_tests")
      .select("test_version_id, is_required, passing_score")
      .eq("package_id", assessment.assessment_package_id);
    if (error) {
      throw new Error("Unable to load employee scoring configuration.");
    }
    packageTests = (data ?? []) as PackageTestRecord[];
  }
  const packageTestsByVersion = new Map(packageTests.map((test) => [test.test_version_id, test]));
  const sessions = hasFrozenPackageConfiguration
    ? allSessions
    : allSessions.filter((session) => packageTestsByVersion.has(session.test_version_id));

  if (
    sessions.length !== packageTests.length ||
    sessions.some((session) => session.status !== "completed")
  ) {
    throw new Error("All employee assessment package test sessions must be completed before scoring.");
  }

  const testVersionIds = sessions.map((session) => session.test_version_id);
  const sessionIds = sessions.map((session) => session.id);
  const [contentResult, answersResult] = await Promise.all([
    admin
      .from("test_sections")
      .select(
        "test_version_id, questions(id, question_type, points, competency_key, settings_json, scoring_model, scoring_config_json, answer_options(id, is_correct, points, competency_effect_json, match_target_id, order_index))",
      )
      .in("test_version_id", testVersionIds),
    admin
      .from("employee_assessment_answers")
      .select("id, session_id, question_id, selected_option_id, answer_text, answer_json, time_spent_seconds, is_correct, points_awarded, raw_score")
      .in("session_id", sessionIds),
  ]);

  if (contentResult.error || answersResult.error) {
    throw new Error("Unable to load submitted employee answers for scoring.");
  }

  const sections = (contentResult.data ?? []) as SectionRecord[];
  const answers = (answersResult.data ?? []) as AnswerRecord[];
  const questionsByVersion = new Map<string, QuestionRecord[]>();
  const answersBySession = new Map<string, AnswerRecord[]>();

  for (const section of sections) {
    const existing = questionsByVersion.get(section.test_version_id) ?? [];
    existing.push(...(section.questions ?? []));
    questionsByVersion.set(section.test_version_id, existing);
  }

  for (const answer of answers) {
    const existing = answersBySession.get(answer.session_id) ?? [];
    existing.push(answer);
    answersBySession.set(answer.session_id, existing);
  }
  const employeeAnswerById = new Map(answers.map((answer) => [answer.id, answer]));
  const employeeQuestionById = new Map(
    [...questionsByVersion.values()].flat().map((question) => [question.id, question]),
  );

  const calculations = await measureServerOperation(
    "scoring.employee.calculate",
    () =>
      sessions.map((session) =>
        scoreSession(
          session,
          packageTestsByVersion.get(session.test_version_id)!,
          questionsByVersion.get(session.test_version_id) ?? [],
          answersBySession.get(session.id) ?? [],
        ),
      ),
  );

  const answerUpdates = calculations.flatMap((calculation) =>
    [...calculation.answerScores.entries()].flatMap(([answerId, scoredAnswer]) => {
      const storedAnswer = employeeAnswerById.get(answerId);
      const preserveManualReview =
        employeeQuestionById.get(storedAnswer?.question_id ?? "")?.question_type === "open_text" &&
        storedAnswer !== undefined &&
        [storedAnswer.is_correct, storedAnswer.points_awarded, storedAnswer.raw_score].some(
          (value) => value !== null && value !== undefined,
        );
      return preserveManualReview
        ? []
        : [{
            id: answerId,
            is_correct: scoredAnswer.isCorrect,
            points_awarded: scoredAnswer.pointsAwarded,
            raw_score: scoredAnswer.rawScore,
          }];
    }),
  );

  const sessionScores = calculations.map((calculation) => calculation.score);
  const resultRows = sessionScores.map((score) => ({
        employee_id: participant.employee_id,
        max_score: score.maxScore,
        participant_id: participant.id,
        percentage: score.percentage,
        raw_score: score.rawScore,
        requires_review: score.requiresReview,
        scored_at: score.scoringResult?.scoredAt ?? null,
        scoring_engine_version: score.scoringResult?.engineVersion ?? null,
        scoring_schema_version: score.scoringResult?.schemaVersion ?? null,
        scoring_result_json: score.scoringResult,
        session_id: score.session.id,
        summary: (!score.requiresReview ? getV2MetricsSummary(score.scoringResult) : null) ?? (score.requiresReview
          ? "Содержит ответы, требующие ручной проверки."
          : score.hasForcedChoice && score.percentage !== null
            ? `Качество рабочих решений: ${score.percentage} / 100. Forced Choice формирует отдельный профиль компетенций.`
            : score.hasForcedChoice
              ? "Forced Choice формирует профиль компетенций без оценки правильности."
          : score.scoringType === "competency_profile"
            ? "Профильная шкала без оценки правильности."
            : null),
        test_version_id: score.session.test_version_id,
        level: getResultLevel(
          score.percentage,
          score.requiresReview,
          score.scoringType,
          score.scoringResult?.interpretation?.code,
        ),
      }));

  const dimensionRows = materializeEmployeeDimensions(
    collectAssessmentDimensions({
      sessions: sessionScores.map((score) => {
        const version = related(score.session.test_versions);
        return {
          definition: extractScoringDefinitionMetadata(version?.scoring_config_json),
          passingScore: score.packageTest.passing_score,
          scoringResult: score.scoringResult,
          sessionId: score.session.id,
          testTitle: version?.title ?? null,
          testVersionId: score.session.test_version_id,
        };
      }),
    }),
  );

  const requiresReview = sessionScores.some((score) => score.requiresReview);
  const expectedRevision = persistenceContext?.expectedRevision ?? participant.scoring_revision ?? 0;
  const employeeSnapshot = {
    aggregate: { requires_review: requiresReview },
    answers: answerUpdates,
    dimensions: dimensionRows,
    results: resultRows,
    sessions: sessionScores.map((score) => ({
      id: score.session.id,
      max_score: score.maxScore,
      percentage: score.percentage,
      score: score.rawScore,
    })),
  };
  const { data: persisted, error: persistenceError } = await measureServerOperation(
    "scoring.employee.persist",
    async () =>
      persistenceContext?.job
        ? admin.rpc("try_persist_queued_scoring_snapshot", {
            p_audit: null,
            p_expected_revision: expectedRevision,
            p_job_id: persistenceContext.job.jobId,
            p_parent_id: participant.id,
            p_scope: "employee",
            p_snapshot: employeeSnapshot,
            p_worker_id: persistenceContext.job.workerId,
          })
        : admin.rpc("try_persist_scoring_snapshot", {
            p_audit: jsonArg(persistenceContext?.audit),
            p_expected_revision: expectedRevision,
            p_parent_id: participant.id,
            p_scope: "employee",
            p_snapshot: employeeSnapshot,
          }),
  );
  if (persistenceError || !persisted) {
    throw new Error(persistenceError?.message ?? "Unable to persist employee scoring snapshot.");
  }
  const persistenceResult = persisted as {
    audit_id?: string | null;
    conflict?: boolean;
    revision?: number;
  };
  const persistedRevision = Number(persistenceResult.revision ?? 0);
  if (
    persistenceResult.conflict &&
    (persistenceContext !== undefined || persistedRevision <= expectedRevision)
  ) {
    throw new Error(
      `Scoring revision conflict: expected ${expectedRevision}, found ${persistedRevision}.`,
    );
  }

  return {
    requiresReview,
    auditId: persistenceResult.audit_id ?? null,
    revision: persistedRevision,
  };
}

export const RECALCULATION_REASONS = [
  "manual",
  "scoring_upgrade",
  "definition_change",
  "admin_repair",
] as const;

export type RecalculationReason = (typeof RECALCULATION_REASONS)[number];

export type RecalculateSessionScoreInput = {
  actorId?: string | null;
  reason: RecalculationReason;
  sessionId: string;
};

type AdminClient = ReturnType<typeof createAdminClient>;

type RecalculationSnapshot = {
  aggregate: Record<string, unknown> | null;
  companyId: string;
  engineVersion: string | null;
  revision: number;
  result: Record<string, unknown> | null;
  schemaVersion: string | null;
};

type AtomicAuditInput = {
  actor_id: string | null;
  previous_aggregate_json: Record<string, unknown> | null;
  previous_engine_version: string | null;
  previous_result_json: Record<string, unknown> | null;
  previous_revision: number;
  previous_schema_version: string | null;
  reason: RecalculationReason;
  session_id: string;
};

type ScoringPersistenceContext =
  | { audit: AtomicAuditInput; expectedRevision: number; job?: never }
  | {
      audit?: null;
      expectedRevision: number;
      job: { jobId: string; workerId: string };
    };

function createAtomicAuditInput(
  request: { actorId?: string | null; reason: RecalculationReason; sessionId: string },
  snapshot: RecalculationSnapshot,
): AtomicAuditInput {
  return {
    actor_id: request.actorId ?? null,
    previous_aggregate_json: snapshot.aggregate,
    previous_engine_version: snapshot.engineVersion,
    previous_result_json: snapshot.result,
    previous_revision: snapshot.revision,
    previous_schema_version: snapshot.schemaVersion,
    reason: request.reason,
    session_id: request.sessionId,
  };
}

/**
 * Rebuilds a completed assessment from persisted raw answers. This entry point
 * delegates to the same parent pipeline as normal completion, and records the
 * previous snapshot before any derived scoring data is replaced.
 */
export async function recalculateSessionScore(
  input: string | RecalculateSessionScoreInput,
) {
  const request = typeof input === "string"
    ? { actorId: null, reason: "manual" as const, sessionId: input }
    : input;
  if (!RECALCULATION_REASONS.includes(request.reason)) {
    throw new Error("Invalid recalculation reason.");
  }

  const admin = createAdminClient();
  const { data: candidateSession, error: candidateError } = await admin
    .from("test_sessions")
    .select("application_id, status")
    .eq("id", request.sessionId)
    .maybeSingle();
  if (candidateError) {
    throw new Error("Unable to locate candidate session for recalculation.");
  }
  if (candidateSession) {
    if (candidateSession.status !== "completed") {
      throw new Error("Only completed sessions can be recalculated.");
    }
    const applicationId = candidateSession.application_id as string;
    const before = await loadCandidateRecalculationSnapshot(
      admin,
      applicationId,
      request.sessionId,
    );
    try {
      const result = await scoreCompletedApplication(applicationId, {
        audit: createAtomicAuditInput(request, before),
        expectedRevision: before.revision,
      });
      return { auditId: result.auditId, scope: "candidate" as const, result };
    } catch (error) {
      await recordFailedRecalculationAudit(admin, {
        actorId: request.actorId ?? null,
        cause: error,
        reason: request.reason,
        scope: "candidate",
        sessionId: request.sessionId,
        snapshot: before,
      });
      throw error;
    }
  }

  const { data: employeeSession, error: employeeError } = await admin
    .from("employee_assessment_sessions")
    .select("participant_id, status")
    .eq("id", request.sessionId)
    .maybeSingle();
  if (employeeError) {
    throw new Error("Unable to locate employee session for recalculation.");
  }
  if (!employeeSession) {
    throw new Error("Assessment session was not found.");
  }
  if (employeeSession.status !== "completed") {
    throw new Error("Only completed sessions can be recalculated.");
  }

  const participantId = employeeSession.participant_id as string;
  const before = await loadEmployeeRecalculationSnapshot(
    admin,
    participantId,
    request.sessionId,
  );
  try {
    const result = await scoreCompletedEmployeeAssessmentParticipant(participantId, {
      audit: createAtomicAuditInput(request, before),
      expectedRevision: before.revision,
    });
    return { auditId: result.auditId, scope: "employee" as const, result };
  } catch (error) {
    await recordFailedRecalculationAudit(admin, {
      actorId: request.actorId ?? null,
      cause: error,
      reason: request.reason,
      scope: "employee",
      sessionId: request.sessionId,
      snapshot: before,
    });
    throw error;
  }
}

async function loadCandidateRecalculationSnapshot(
  admin: AdminClient,
  applicationId: string,
  sessionId: string,
): Promise<RecalculationSnapshot> {
  const [application, result] = await Promise.all([
    admin
      .from("candidate_applications")
      .select("company_id, requires_review, scoring_revision")
      .eq("id", applicationId)
      .single(),
    admin
      .from("test_results")
      .select("scoring_result_json, scoring_engine_version, scoring_schema_version")
      .eq("session_id", sessionId)
      .maybeSingle(),
  ]);
  if (application.error || !application.data || result.error) {
    throw new Error("Unable to snapshot candidate scoring before recalculation.");
  }
  return {
    aggregate: { requires_review: application.data.requires_review },
    companyId: application.data.company_id as string,
    engineVersion: (result.data?.scoring_engine_version as string | null | undefined) ?? null,
    revision: Number(application.data.scoring_revision ?? 0),
    result: (result.data?.scoring_result_json as Record<string, unknown> | null | undefined) ?? null,
    schemaVersion: (result.data?.scoring_schema_version as string | null | undefined) ?? null,
  };
}

async function loadEmployeeRecalculationSnapshot(
  admin: AdminClient,
  participantId: string,
  sessionId: string,
): Promise<RecalculationSnapshot> {
  const [participant, result] = await Promise.all([
    admin
      .from("employee_assessment_participants")
      .select("company_id, requires_review, scoring_revision")
      .eq("id", participantId)
      .single(),
    admin
      .from("employee_assessment_test_results")
      .select("scoring_result_json, scoring_engine_version, scoring_schema_version")
      .eq("session_id", sessionId)
      .maybeSingle(),
  ]);
  if (participant.error || !participant.data || result.error) {
    throw new Error("Unable to snapshot employee scoring before recalculation.");
  }
  return {
    aggregate: { requires_review: participant.data.requires_review },
    companyId: participant.data.company_id as string,
    engineVersion: (result.data?.scoring_engine_version as string | null | undefined) ?? null,
    revision: Number(participant.data.scoring_revision ?? 0),
    result: (result.data?.scoring_result_json as Record<string, unknown> | null | undefined) ?? null,
    schemaVersion: (result.data?.scoring_schema_version as string | null | undefined) ?? null,
  };
}

async function recordFailedRecalculationAudit(
  admin: AdminClient,
  input: {
    actorId: string | null;
    cause: unknown;
    reason: RecalculationReason;
    scope: "candidate" | "employee";
    sessionId: string;
    snapshot: RecalculationSnapshot;
  },
) {
  await admin
    .from("scoring_recalculation_history")
    .insert({
      actor_id: input.actorId,
      completed_at: new Date().toISOString(),
      company_id: input.snapshot.companyId,
      error_message: (
        input.cause instanceof Error ? input.cause.message : "Unknown scoring error"
      ).slice(0, 4_000),
      new_engine_version: SCORING_ENGINE_VERSION,
      new_revision: null,
      new_schema_version: SCORING_SCHEMA_VERSION,
      previous_aggregate_json: jsonArg(input.snapshot.aggregate),
      previous_engine_version: input.snapshot.engineVersion,
      previous_result_json: jsonArg(input.snapshot.result),
      previous_revision: input.snapshot.revision,
      previous_schema_version: input.snapshot.schemaVersion,
      reason: input.reason,
      scope: input.scope,
      session_id: input.sessionId,
      status: "failed",
    });
}
