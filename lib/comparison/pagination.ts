import { createHash } from "node:crypto";

import { resolveMinimumStatus, type MinimumStatus } from "../reports/test-results.ts";

export const COMPARISON_PAGE_SIZE = 50;

const uuidSource = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const uuid = new RegExp(`^${uuidSource}$`, "i");
const scoreSort = new RegExp(`^score_(?:asc|desc):(${uuidSource})$`, "i");
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

/** People are ordered by completion date or by the result of one test version. */
export type ComparisonSort =
  | "completed_asc"
  | "completed_desc"
  | `score_asc:${string}`
  | `score_desc:${string}`;

export type ComparisonPageFilters = {
  status: string;
  sort: ComparisonSort;
  department?: string;
  roleTitle?: string;
};

export const DEFAULT_COMPARISON_FILTERS: ComparisonPageFilters = {
  status: "", sort: "completed_desc",
};

export function parseComparisonSort(value: string | undefined): ComparisonSort {
  if (value === "completed_asc") return value;
  return value && scoreSort.test(value) ? value as ComparisonSort : "completed_desc";
}

export function comparisonSortVersionId(sort: ComparisonSort) {
  return scoreSort.exec(sort)?.[1] ?? null;
}

type Cursor = { scope: string; id: string; value: number | string | null };

function scopeKey(companyId: string, parentId: string, filters: ComparisonPageFilters) {
  return createHash("sha256").update(JSON.stringify([
    companyId, parentId, filters.status, filters.sort,
    filters.department ?? "", filters.roleTitle ?? "",
  ])).digest("hex");
}

export function comparisonPage(companyId: string, parentId: string, filters: ComparisonPageFilters, token?: string) {
  const scope = scopeKey(companyId, parentId, filters);
  const column = comparisonSortVersionId(filters.sort) ? "percentage" as const : "completed_at" as const;
  const validValue = (value: unknown): value is Cursor["value"] =>
    value === null || (column === "percentage"
      ? typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100
      : typeof value === "string" && timestamp.test(value) && Number.isFinite(Date.parse(value)));
  let cursor: Cursor | null = null;
  if (token && token.length <= 1024 && /^[A-Za-z0-9_-]+$/.test(token)) {
    try {
      const value: unknown = JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
      if (value && typeof value === "object" && "scope" in value && value.scope === scope &&
          "id" in value && typeof value.id === "string" && uuid.test(value.id) &&
          "value" in value && validValue(value.value)) {
        cursor = value as Cursor;
      }
    } catch { /* Invalid or stale cursor starts a fresh page. */ }
  }
  const ascending = filters.sort === "completed_asc" || filters.sort.startsWith("score_asc:");
  const predicate = !cursor ? null : cursor.value === null
    ? `and(${column}.is.null,id.gt.${cursor.id})`
    : `${column}.${ascending ? "gt" : "lt"}.${cursor.value},and(${column}.eq.${cursor.value},id.gt.${cursor.id}),${column}.is.null`;
  return {
    ascending, column, predicate,
    finish<T extends { id: string; completed_at: string | null; percentage: number | null }>(rows: T[]) {
      const items = rows.slice(0, COMPARISON_PAGE_SIZE);
      const last = items.at(-1);
      return {
        items,
        nextCursor: rows.length > COMPARISON_PAGE_SIZE && last
          ? Buffer.from(JSON.stringify({ scope, id: last.id, value: last[column] })).toString("base64url") : null,
      };
    },
  };
}

export type ComparisonTestRecord = {
  order_index: number | null;
  result_shape: string | null;
  test_version_id: string;
  title: string;
  version_number: number;
};

export type ComparisonTestColumn = { id: string; title: string };

/** Profile versions have no percentage, so they are neither columns nor sort keys. */
export function comparisonTestColumns(records: readonly ComparisonTestRecord[]): ComparisonTestColumn[] {
  const scored = records.filter((record) => record.result_shape !== "profile");
  const titleCounts = new Map<string, number>();
  for (const record of scored) titleCounts.set(record.title, (titleCounts.get(record.title) ?? 0) + 1);
  return scored
    .slice()
    .sort((left, right) =>
      (left.order_index ?? Number.MAX_SAFE_INTEGER) - (right.order_index ?? Number.MAX_SAFE_INTEGER) ||
      left.title.localeCompare(right.title, "ru") ||
      right.version_number - left.version_number ||
      left.test_version_id.localeCompare(right.test_version_id))
    .map((record) => ({
      id: record.test_version_id,
      title: titleCounts.get(record.title) === 1 ? record.title : `${record.title} (версия ${record.version_number})`,
    }));
}

export type ComparisonTestScoreRecord = {
  percentage: number | null;
  requires_review: boolean;
  test_version_id: string;
};
export type ComparisonTestScore = {
  minimum: number | null;
  minimumStatus: MinimumStatus | null;
  percentage: number | null;
  requiresReview: boolean;
};

export function groupComparisonScores(rows: ReadonlyArray<ComparisonTestScoreRecord & { minimum: number | null; parentId: string }>) {
  const byParent = new Map<string, Record<string, ComparisonTestScore>>();
  for (const row of rows) {
    const scores = byParent.get(row.parentId) ?? {};
    const percentage = row.requires_review || row.percentage === null ? null : Number(row.percentage);
    scores[row.test_version_id] = {
      minimum: row.minimum,
      minimumStatus: resolveMinimumStatus({
        minimum: row.minimum, percentage, requiresReview: row.requires_review,
      }),
      percentage,
      requiresReview: row.requires_review,
    };
    byParent.set(row.parentId, scores);
  }
  return byParent;
}
