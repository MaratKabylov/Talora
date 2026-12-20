import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import {
  reportDetailsPageHref,
  type ReportDetailsPageParams,
  type ReportDetailsPageState,
} from "@/lib/reports/details-pagination";

export function ReportDetailsPagination({
  pageParam,
  pagination,
  params,
  path,
}: {
  pageParam: "answersPage" | "eventsPage";
  pagination: ReportDetailsPageState;
  params: ReportDetailsPageParams;
  path: string;
}) {
  const href = (page: number) => reportDetailsPageHref(path, params, pageParam, page);

  if (pagination.page === 1 && !pagination.hasNextPage) return null;

  return (
    <nav aria-label="Страницы подробностей отчёта" className="mt-4 flex flex-wrap items-center gap-3 text-sm">
      <span className="text-muted-foreground">
        {pagination.totalItems === undefined
          ? `Страница ${pagination.page} · до ${pagination.pageSize} записей`
          : `Записи ${Math.min((pagination.page - 1) * pagination.pageSize + 1, pagination.totalItems)}–${Math.min(pagination.page * pagination.pageSize, pagination.totalItems)} из ${pagination.totalItems}`}
      </span>
      {pagination.page > 1 ? (
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          href={href(pagination.page - 1)}
        >
          Предыдущая страница
        </Link>
      ) : null}
      {pagination.hasNextPage ? (
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          href={href(pagination.page + 1)}
        >
          Следующая страница
        </Link>
      ) : null}
    </nav>
  );
}

// A test's answers can span report pages; point to the pages that hold the rest.
export function ReportAnswerPagesNote({
  answerPages,
  currentPage,
  hasAnswersHere,
  params,
  path,
}: {
  answerPages: number[];
  currentPage: number;
  hasAnswersHere: boolean;
  params: ReportDetailsPageParams;
  path: string;
}) {
  const otherPages = answerPages.filter((page) => page !== currentPage);
  if (otherPages.length === 0) {
    return hasAnswersHere ? null : <p className="text-sm text-muted-foreground">Ответы отсутствуют.</p>;
  }

  return (
    <p className="text-sm text-muted-foreground">
      {hasAnswersHere ? "Остальные ответы этого теста — на " : "Ответы этого теста — на "}
      {otherPages.length === 1 ? "странице " : "страницах "}
      {otherPages.map((page, index) => (
        <span key={page}>
          {index > 0 ? ", " : ""}
          <Link
            className="font-medium text-primary underline-offset-4 hover:underline"
            href={reportDetailsPageHref(path, params, "answersPage", page)}
          >
            {page}
          </Link>
        </span>
      ))}
      .
    </p>
  );
}
