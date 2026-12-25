import Link from "next/link";

import { ComparisonScore, ComparisonSortSelect } from "@/components/comparison/test-score-columns";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { addApplicationToShortlistAction } from "@/lib/comparison/actions";
import type { ComparisonCandidate } from "@/lib/comparison/data";
import type { ComparisonSort, ComparisonTestColumn } from "@/lib/comparison/pagination";
import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_VALUES,
} from "@/lib/candidates/constants";

export type ComparisonFilters = {
  sort: ComparisonSort;
  status: string;
};

function formatDate(value: string | null) {
  return value ? new Intl.DateTimeFormat("ru-RU").format(new Date(value)) : "-";
}

function hasReport(application: ComparisonCandidate) {
  return (
    application.status === "completed" ||
    application.status === "shortlisted" ||
    Object.keys(application.scores).length > 0 ||
    application.requiresReview
  );
}

export function ComparisonFilterForm({
  filters,
  jobId,
  tests,
}: {
  filters: ComparisonFilters;
  jobId: string;
  tests: ComparisonTestColumn[];
}) {
  return (
    <form className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <ComparisonSortSelect sort={filters.sort} tests={tests} />
      <Select defaultValue={filters.status} name="status">
        <option value="">Все статусы</option>
        {APPLICATION_STATUS_VALUES.map((status) => (
          <option key={status} value={status}>
            {APPLICATION_STATUS_LABELS[status]}
          </option>
        ))}
      </Select>
      <div className="flex gap-2">
        <Button className="flex-1" type="submit" variant="outline">
          Применить
        </Button>
        <Link className={buttonVariants({ variant: "ghost" })} href={`/dashboard/jobs/${jobId}/compare`}>
          Сбросить
        </Link>
      </div>
    </form>
  );
}

export function CandidateComparisonTable({
  applications,
  jobId,
  mayManage,
  tests,
}: {
  applications: ComparisonCandidate[];
  jobId: string;
  mayManage: boolean;
  tests: ComparisonTestColumn[];
}) {
  if (applications.length === 0) {
    return (
      <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
        Кандидаты с выбранными фильтрами не найдены.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="min-w-[900px] w-full text-sm">
        <thead className="bg-muted/50 text-left text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">Кандидат</th>
            <th className="px-4 py-3 font-medium">Дата прохождения</th>
            <th className="px-4 py-3 font-medium">Статус</th>
            {tests.map((test) => (
              <th className="px-4 py-3 font-medium" key={test.id}>{test.title}</th>
            ))}
            <th className="px-4 py-3 text-right font-medium">Действия</th>
          </tr>
        </thead>
        <tbody>
          {applications.map((application) => (
            <tr className="border-t align-top" key={application.id}>
              <td className="px-4 py-3">
                <p className="font-medium">{application.candidate.fullName}</p>
                <p className="text-muted-foreground">{application.candidate.email ?? "Email не указан"}</p>
              </td>
              <td className="px-4 py-3">{formatDate(application.completedAt)}</td>
              <td className="px-4 py-3">
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                  {APPLICATION_STATUS_LABELS[application.status]}
                </span>
              </td>
              {tests.map((test) => (
                <td className="px-4 py-3" key={test.id}>
                  <ComparisonScore score={application.scores[test.id]} />
                </td>
              ))}
              <td className="px-4 py-3">
                <div className="flex flex-wrap justify-end gap-2">
                  <Link
                    className={buttonVariants({ size: "sm", variant: "outline" })}
                    href={`/dashboard/applications/${application.id}/report`}
                  >
                    {hasReport(application) ? "Отчет" : "Карточка"}
                  </Link>
                  {application.status === "shortlisted" ? (
                    <span className="rounded-md bg-muted px-3 py-2 text-xs font-medium">
                      В шорт-листе
                    </span>
                  ) : mayManage && application.status === "completed" ? (
                    <form action={addApplicationToShortlistAction}>
                      <input name="applicationId" type="hidden" value={application.id} />
                      <input name="jobId" type="hidden" value={jobId} />
                      <Button size="sm" type="submit">
                        В шорт-лист
                      </Button>
                    </form>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
