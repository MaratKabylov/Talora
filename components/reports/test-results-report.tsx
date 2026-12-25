import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  reportTestFacts,
  summarizeReportTests,
  type MinimumStatus,
  type ReportTestResult,
  type ReportTestStatus,
} from "@/lib/reports/test-results";

const STATUS_LABELS: Record<ReportTestStatus, string> = {
  cancelled: "Отменен",
  completed: "Завершен",
  expired: "Истек",
  in_progress: "В процессе",
  not_started: "Не начат",
};

const MINIMUM_LABELS: Record<MinimumStatus, string> = {
  failed: "Не достигнут",
  passed: "Достигнут",
  undetermined: "Не определён",
};

function formatNumber(value: number) {
  return value.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
}

function resultText(test: ReportTestResult) {
  if (test.requiresReview) return "Ждёт проверки";
  if (test.percentage !== null) return `${formatNumber(test.percentage)}%`;
  return test.profileOnly && test.status === "completed" ? "Профиль" : "—";
}

/** Summary cards shared by the candidate and employee reports. */
export function TestSummaryCards({
  completedAt,
  statusLabel,
  tests,
}: {
  completedAt: string | null;
  statusLabel: string;
  tests: ReportTestResult[];
}) {
  const summary = summarizeReportTests(tests);
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card>
        <CardHeader>
          <CardDescription>Статус</CardDescription>
          <CardTitle className="text-xl">{statusLabel}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {completedAt
              ? new Intl.DateTimeFormat("ru-RU").format(new Date(completedAt))
              : "Не завершено"}
          </p>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>Тесты завершены</CardDescription>
          <CardTitle className="text-xl">
            {summary.total === 0 ? "Не начаты" : `${summary.completed} из ${summary.total}`}
          </CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>Минимумы достигнуты</CardDescription>
          <CardTitle className="text-xl">
            {summary.minimumsTotal === 0
              ? "Не заданы"
              : `${summary.minimumsPassed} из ${summary.minimumsTotal}`}
          </CardTitle>
          {summary.minimumsFailed > 0 ? (
            <p className="text-sm text-destructive">Не достигнуто: {summary.minimumsFailed}</p>
          ) : null}
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>Ручная проверка</CardDescription>
          <CardTitle className="text-xl">
            {summary.pendingReview === 0 ? "Не требуется" : `Ждут проверки: ${summary.pendingReview}`}
          </CardTitle>
        </CardHeader>
      </Card>
    </div>
  );
}

export function TestResultsReport({ tests }: { tests: ReportTestResult[] }) {
  const facts = reportTestFacts(tests);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Результаты тестов</CardTitle>
        <CardDescription>
          Каждый тест оценивается отдельно. Общий балл по пакету не рассчитывается.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 pt-6">
        {tests.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Результаты появятся после начала прохождения оценки.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Тест</th>
                  <th className="px-4 py-3 font-medium">Статус</th>
                  <th className="px-4 py-3 font-medium">Результат</th>
                  <th className="px-4 py-3 font-medium">Баллы</th>
                  <th className="px-4 py-3 font-medium">Минимум</th>
                </tr>
              </thead>
              <tbody>
                {tests.map((test) => (
                  <tr className="border-t align-top" key={test.sessionId}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{test.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {test.isRequired ? "Обязательный" : "Необязательный"}
                      </p>
                    </td>
                    <td className="px-4 py-3">{STATUS_LABELS[test.status] ?? test.status}</td>
                    <td className="px-4 py-3 font-medium">{resultText(test)}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {test.rawScore !== null && test.maxScore !== null && test.maxScore > 0
                        ? `${formatNumber(test.rawScore)} из ${formatNumber(test.maxScore)}`
                        : "—"}
                    </td>
                    <td
                      className={
                        test.minimumStatus === "failed" ? "px-4 py-3 text-destructive" : "px-4 py-3"
                      }
                    >
                      {test.minimumStatus !== null && test.minimum !== null
                        ? `${MINIMUM_LABELS[test.minimumStatus]} (${formatNumber(test.minimum)}%)`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {facts.length > 0 ? (
          <div className="space-y-2 text-sm">
            <h2 className="font-medium">Обратить внимание</h2>
            <ul className="space-y-2">
              {facts.map((fact) => (
                <li className="rounded-md border p-3" key={fact}>{fact}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
