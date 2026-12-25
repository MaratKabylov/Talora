import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/empty-state";
import { CancelCandidateAssessmentForm } from "@/components/candidates/cancel-candidate-assessment-form";
import { FeedbackMessage } from "@/components/feedback-message";
import { AssessmentDimensionsReport } from "@/components/reports/assessment-dimensions-report";
import { ReportAnswerPagesNote, ReportDetailsPagination } from "@/components/reports/report-details-pagination";
import { TestResultsReport, TestSummaryCards } from "@/components/reports/test-results-report";
import { ScoringResultDetails } from "@/components/scoring-result-details";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireCompanyContext } from "@/lib/auth/context";
import {
  APPLICATION_STATUS_LABELS,
  canCancelCandidateAssessment,
  canManageCandidates,
} from "@/lib/candidates/constants";
import {
  getCandidateReportData,
  getCandidateReportDetailsData,
  type CandidateReportDetailsData,
  type ReportIntegrityEventType,
} from "@/lib/reports/data";
import { formatReportAnswerSummary } from "@/lib/reports/answer-counts";
import { QUESTION_TYPE_LABELS } from "@/lib/tests/builder-constants";

type ReportParams = Promise<{ id: string }>;
type ReportSearchParams = Promise<{
  answersPage?: string | string[];
  error?: string;
  eventsPage?: string | string[];
  message?: string;
}>;

const TEST_SESSION_STATUS_LABELS = {
  cancelled: "Отменен",
  completed: "Завершен",
  expired: "Истек",
  in_progress: "В процессе",
  not_started: "Не начат",
} as const;

function score(value: number | null) {
  return value === null ? "-" : `${value}%`;
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short",
    timeStyle: "medium",
  }).format(new Date(value));
}

function formatDuration(seconds: number) {
  if (seconds < 60) {
    return `${seconds} сек.`;
  }
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes} мин. ${rest} сек.` : `${minutes} мин.`;
}

const INTEGRITY_EVENT_LABELS: Record<ReportIntegrityEventType, string> = {
  clipboard_copy: "Попытка копирования",
  clipboard_cut: "Попытка вырезания",
  clipboard_paste: "Попытка вставки",
  concurrent_session_blocked: "Заблокирован параллельный вход",
  focus_lost: "Страница потеряла фокус",
  focus_returned: "Кандидат вернулся на страницу",
  session_recovered: "Сессия восстановлена после тайм-аута активности",
  timer_expired: "Тест завершен по таймеру",
};

export default async function CandidateReportPage({
  params,
  searchParams,
}: {
  params: ReportParams;
  searchParams: ReportSearchParams;
}) {
  const context = await requireCompanyContext();
  const { id } = await params;
  const feedback = await searchParams;
  const report = await getCandidateReportData(context.activeCompany.id, id);

  if (!report) {
    notFound();
  }

  const mayCancel =
    canManageCandidates(context.activeCompany.role) && canCancelCandidateAssessment(report.status);
  const reportPath = `/dashboard/applications/${report.id}/report`;
  const detailsPageParams = {
    answersPage: feedback.answersPage,
    eventsPage: feedback.eventsPage,
  };
  const detailsPromise = getCandidateReportDetailsData(
    context.activeCompany.id,
    id,
    detailsPageParams,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Карточка кандидата / {report.job.title}</p>
          <h1 className="text-3xl font-semibold tracking-tight">{report.candidate.fullName}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {[report.candidate.email, report.candidate.phone, report.candidate.city]
              .filter(Boolean)
              .join(" / ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {mayCancel ? (
            <CancelCandidateAssessmentForm applicationId={report.id} returnTo={reportPath} />
          ) : null}
          <Link className={buttonVariants({ variant: "outline" })} href={`/dashboard/jobs/${report.job.id}`}>
            К вакансии
          </Link>
          <Link className={buttonVariants({ variant: "outline" })} href="/dashboard/candidates">
            К кандидатам
          </Link>
        </div>
      </div>

      <FeedbackMessage error={feedback.error} message={feedback.message} />

      {report.requiresReview ? (
        <p className="rounded-md border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          В отчете есть развернутые ответы, требующие ручной проверки перед решением по кандидату.
        </p>
      ) : null}

      <TestSummaryCards
        completedAt={report.completedAt}
        statusLabel={APPLICATION_STATUS_LABELS[report.status]}
        tests={report.tests}
      />

      <TestResultsReport tests={report.tests} />

      <Suspense fallback={<ReportDetailsSkeleton title="Контроль прохождения" />}>
        <CandidateIntegrityDetails
          detailsPromise={detailsPromise}
          pageParams={detailsPageParams}
          path={reportPath}
        />
      </Suspense>

      <AssessmentDimensionsReport groups={report.groups} highlights={report.highlights} />

      <Suspense fallback={<ReportDetailsSkeleton title="Ответы кандидата" />}>
        <CandidateAnswersDetails
          detailsPromise={detailsPromise}
          pageParams={detailsPageParams}
          path={reportPath}
        />
      </Suspense>
    </div>
  );
}


type CandidateDetailsPromise = Promise<CandidateReportDetailsData | null>;

function ReportDetailsSkeleton({ title }: { title: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>Загружаем подробные данные отчёта…</CardDescription>
      </CardHeader>
      <CardContent className="pt-6">
        <div className="h-20 animate-pulse rounded-lg bg-muted" />
      </CardContent>
    </Card>
  );
}

async function CandidateIntegrityDetails({
  detailsPromise,
  pageParams,
  path,
}: {
  detailsPromise: CandidateDetailsPromise;
  pageParams: { answersPage?: string | string[]; eventsPage?: string | string[] };
  path: string;
}) {
  const details = await detailsPromise;
  if (!details) return null;
  const { integrity } = details;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Контроль прохождения</CardTitle>
            <CardDescription className="mt-1">
              События показываются отдельно и не изменяют результаты тестов. Сводка рассчитана
              по текущей странице журнала.
            </CardDescription>
          </div>
          <span
            className={
              integrity.status === "critical"
                ? "rounded-full bg-destructive/10 px-3 py-1 text-sm font-medium text-destructive"
                : integrity.status === "attention"
                  ? "rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary"
                  : "rounded-full bg-muted px-3 py-1 text-sm font-medium"
            }
          >
            {integrity.status === "critical"
              ? "Существенные события"
              : integrity.status === "attention"
                ? "Требует внимания"
                : "Событий нет"}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-5 pt-6">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Потери фокуса</p>
            <p className="mt-1 text-2xl font-semibold">{integrity.focusLossCount}</p>
            <p className="text-xs text-muted-foreground">
              Вне страницы: {formatDuration(integrity.focusLossDurationSeconds)}
            </p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Clipboard</p>
            <p className="mt-1 text-2xl font-semibold">{integrity.clipboardAttemptCount}</p>
            <p className="text-xs text-muted-foreground">copy / cut / paste</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Параллельные входы</p>
            <p className="mt-1 text-2xl font-semibold">{integrity.concurrentSessionAttemptCount}</p>
            <p className="text-xs text-muted-foreground">
              Восстановлений: {integrity.recoveredSessionCount}
            </p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Завершено по таймеру</p>
            <p className="mt-1 text-2xl font-semibold">{integrity.timerExpiredCount}</p>
            <p className="text-xs text-muted-foreground">По всем тестам пакета</p>
          </div>
        </div>

        <details className="rounded-lg border p-4">
          <summary className="cursor-pointer font-medium">
            Журнал событий ({integrity.events.length})
          </summary>
          <div className="mt-4 space-y-3 border-t pt-4">
            {integrity.events.length === 0 ? (
              <p className="text-sm text-muted-foreground">Контрольные события не зафиксированы.</p>
            ) : (
              integrity.events.map((event) => (
                <div className="rounded-md bg-muted/50 p-3 text-sm" key={event.id}>
                  <div className="flex flex-wrap justify-between gap-2">
                    <p className="font-medium">{INTEGRITY_EVENT_LABELS[event.eventType]}</p>
                    <time className="text-muted-foreground" dateTime={event.occurredAt}>
                      {formatDateTime(event.occurredAt)}
                    </time>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    {event.testTitle}
                    {event.question ? ` / ${event.question}` : ""}
                  </p>
                </div>
              ))
            )}
          </div>
        </details>
        <ReportDetailsPagination
          pageParam="eventsPage"
          pagination={details.pagination.integrityEvents}
          params={pageParams}
          path={path}
        />
      </CardContent>
    </Card>
  );
}

async function CandidateAnswersDetails({
  detailsPromise,
  pageParams,
  path,
}: {
  detailsPromise: CandidateDetailsPromise;
  pageParams: { answersPage?: string | string[]; eventsPage?: string | string[] };
  path: string;
}) {
  const details = await detailsPromise;
  if (!details) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ответы кандидата</CardTitle>
        <CardDescription>
          {details.answerCounts.hasCorrectness
            ? `История прохождения по конкретным версиям тестов. Всего верных ответов: ${details.answerCounts.correct}, неверных: ${details.answerCounts.incorrect}.`
            : "История прохождения по конкретным версиям тестов. Для профильных тестов показываются количество ответов и полнота без оценки правильности."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-6">
        {details.tests.length === 0 ? (
          <EmptyState
            className="py-6"
            description="История ответов появится после начала прохождения оценки."
            title="Кандидат еще не проходил тесты"
          />
        ) : (
          details.tests.map((test) => (
            <details className="rounded-lg border p-4" key={test.id}>
              <summary className="cursor-pointer list-none">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-medium">{test.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {TEST_SESSION_STATUS_LABELS[test.status]}
                    {test.answerSummary.kind === "correctness" && test.percentage !== null
                      ? ` / ${score(test.percentage)}`
                      : ""}
                    {` / ${formatReportAnswerSummary(test.answerSummary)}`}
                    {test.requiresReview ? " / Нужна проверка" : ""}
                  </p>
                </div>
                {test.summary ? <p className="mt-2 text-sm text-muted-foreground">{test.summary}</p> : null}
                {test.startedAt || test.completedAt ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {test.startedAt ? `Начат: ${formatDateTime(test.startedAt)}` : ""}
                    {test.startedAt && test.completedAt ? " / " : ""}
                    {test.completedAt ? `Завершен: ${formatDateTime(test.completedAt)}` : ""}
                  </p>
                ) : null}
              </summary>
              <div className="mt-4 space-y-4 border-t pt-4">
                <ScoringResultDetails details={test.scoringDetails} />
                <ReportAnswerPagesNote
                  answerPages={test.answerPages}
                  currentPage={details.pagination.answers.page}
                  hasAnswersHere={test.answers.length > 0}
                  params={pageParams}
                  path={path}
                />
                {test.answers.length === 0 ? null : (
                  test.answers.map((answer, index) => (
                    <div className="space-y-2 text-sm" key={`${test.id}-${index}`}>
                      <div className="flex flex-wrap justify-between gap-3">
                        <p className="font-medium">
                          {test.answerNumberOffset + index + 1}. {answer.question}
                        </p>
                        <span className="text-muted-foreground">
                          {QUESTION_TYPE_LABELS[answer.questionType]}
                          {answer.competencyLabel ? ` / ${answer.competencyLabel}` : ""}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap rounded-md bg-muted/50 p-3">{answer.answer}</p>
                      {test.answerSummary.kind === "correctness" &&
                      (answer.pointsAwarded !== null || answer.isCorrect !== null) ? (
                        <p className="text-muted-foreground">
                          {answer.pointsAwarded !== null ? `Баллы: ${answer.pointsAwarded}` : ""}
                          {answer.isCorrect !== null
                            ? `${answer.pointsAwarded !== null ? " / " : ""}${answer.isCorrect ? "Верно" : "Неверно"}`
                            : ""}
                        </p>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </details>
          ))
        )}
        <ReportDetailsPagination
          pageParam="answersPage"
          pagination={details.pagination.answers}
          params={pageParams}
          path={path}
        />
      </CardContent>
    </Card>
  );
}
