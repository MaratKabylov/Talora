import {
  comparisonPage,
  COMPARISON_PAGE_SIZE,
  comparisonSortVersionId,
  comparisonTestColumns,
  DEFAULT_COMPARISON_FILTERS,
  groupComparisonScores,
  type ComparisonPageFilters,
  type ComparisonTestColumn,
  type ComparisonTestRecord,
  type ComparisonTestScore,
  type ComparisonTestScoreRecord,
} from "./pagination";
import { createClient } from "@/lib/supabase/server";
import { measureServerOperation } from "@/lib/observability/server-performance";

import type { ApplicationStatus } from "@/lib/candidates/constants";
import type { JobStatus } from "@/lib/jobs/constants";

type ComparisonRow = {
  candidate_id: string;
  completed_at: string | null;
  email: string | null;
  full_name: string | null;
  id: string;
  percentage: number | null;
  requires_review: boolean;
  status: ApplicationStatus;
};

type ScoreRow = ComparisonTestScoreRecord & {
  application_id: string;
  test_sessions: { package_passing_score: number | null } | null;
};

type JobRecord = {
  id: string;
  status: JobStatus;
  title: string;
};

export type ComparisonCandidate = {
  candidate: {
    email: string | null;
    fullName: string;
    id: string;
  };
  completedAt: string | null;
  id: string;
  requiresReview: boolean;
  scores: Record<string, ComparisonTestScore>;
  status: ApplicationStatus;
};

export type ComparisonSummary = { participantCount: number; completedCount: number; shortlistedCount: number };

export type JobComparisonData = {
  nextCursor: string | null;
  summary: ComparisonSummary;
  applications: ComparisonCandidate[];
  job: JobRecord;
  tests: ComparisonTestColumn[];
};

async function getJobComparisonDataUninstrumented(companyId: string, jobId: string, filters: ComparisonPageFilters, cursor?: string) {
  const supabase = await createClient();
  const page = comparisonPage(companyId, jobId, filters, cursor);
  let query = supabase
    .rpc("job_comparison_rows", {
      target_job_id: jobId,
      target_test_version_id: comparisonSortVersionId(filters.sort) ?? undefined,
    })
    .eq("company_id", companyId);
  if (filters.status) query = query.eq("status", filters.status);
  if (page.predicate) query = query.or(page.predicate);
  const [jobResult, rowsResult, summaryResult, testsResult] = await Promise.all([
    supabase.from("jobs").select("id, title, status").eq("company_id", companyId).eq("id", jobId).maybeSingle(),
    query.order(page.column, { ascending: page.ascending, nullsFirst: false })
      .order("id", { ascending: true }).limit(COMPARISON_PAGE_SIZE + 1),
    supabase.from("job_comparison_summary")
      .select("participant_count, completed_count, shortlisted_count")
      .eq("company_id", companyId).eq("id", jobId).maybeSingle(),
    supabase.from("job_comparison_tests")
      .select("test_version_id, title, version_number, result_shape, order_index")
      .eq("company_id", companyId).eq("job_id", jobId),
  ]);

  if (jobResult.error || rowsResult.error || summaryResult.error || testsResult.error) {
    throw new Error("Unable to load candidate comparison.");
  }

  if (!jobResult.data) {
    return null;
  }

  const resultPage = page.finish((rowsResult.data ?? []) as ComparisonRow[]);
  const applicationIds = resultPage.items.map((application) => application.id);
  const scoresResult = applicationIds.length === 0
    ? { data: [] as ScoreRow[], error: null }
    : await supabase
        .from("test_results")
        .select("application_id, test_version_id, percentage, requires_review, test_sessions(package_passing_score)")
        .in("application_id", applicationIds);
  if (scoresResult.error) {
    throw new Error("Unable to load candidate comparison results.");
  }
  const scoresByApplication = groupComparisonScores(
    (scoresResult.data ?? []).map((row) => ({
      ...row,
      minimum: row.test_sessions?.package_passing_score ?? null,
      parentId: row.application_id,
    })),
  );

  return {
    applications: resultPage.items.map((row) => ({
      candidate: {
        email: row.email,
        fullName: row.full_name ?? "Без имени",
        id: row.candidate_id,
      },
      completedAt: row.completed_at,
      id: row.id,
      requiresReview: row.requires_review,
      scores: scoresByApplication.get(row.id) ?? {},
      status: row.status,
    })),
    nextCursor: resultPage.nextCursor,
    summary: {
      participantCount: Number(summaryResult.data?.participant_count ?? 0),
      completedCount: Number(summaryResult.data?.completed_count ?? 0),
      shortlistedCount: Number(summaryResult.data?.shortlisted_count ?? 0),
    },
    job: jobResult.data as JobRecord,
    tests: comparisonTestColumns((testsResult.data ?? []) as ComparisonTestRecord[]),
  } satisfies JobComparisonData;
}

export function getJobComparisonData(companyId: string, jobId: string, filters: ComparisonPageFilters = DEFAULT_COMPARISON_FILTERS, cursor?: string) {
  return measureServerOperation("comparisons.candidate", () =>
    getJobComparisonDataUninstrumented(companyId, jobId, filters, cursor),
  );
}
