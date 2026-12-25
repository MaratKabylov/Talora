import Link from "next/link";

import { ComparisonScore, ComparisonSortSelect } from "@/components/comparison/test-score-columns";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { ComparisonSort, ComparisonTestColumn } from "@/lib/comparison/pagination";
import {
  EMPLOYEE_PARTICIPANT_STATUS_LABELS,
  EMPLOYEE_PARTICIPANT_STATUS_VALUES,
} from "@/lib/employee-assessments/constants";
import type { EmployeeComparisonParticipant } from "@/lib/employee-assessments/data";

export type EmployeeComparisonFilters = {
  department: string;
  group: string;
  roleTitle: string;
  sort: ComparisonSort;
  status: string;
};

function formatDate(value: string | null) {
  return value ? new Intl.DateTimeFormat("ru-RU").format(new Date(value)) : "-";
}

function formatScore(value: number | null | undefined) {
  return value === null || value === undefined
    ? "-"
    : `${value.toLocaleString("ru-RU", { maximumFractionDigits: 2 })}%`;
}

function hasReport(participant: EmployeeComparisonParticipant) {
  return (
    participant.status === "completed" ||
    Object.keys(participant.scores).length > 0 ||
    participant.requiresReview
  );
}

export function EmployeeComparisonFilterForm({
  assessmentId,
  departments,
  filters,
  reportGroups,
  roleTitles,
  tests,
}: {
  assessmentId: string;
  departments: string[];
  filters: EmployeeComparisonFilters;
  reportGroups: Array<{ key: string; title: string }>;
  roleTitles: string[];
  tests: ComparisonTestColumn[];
}) {
  return (
    <form className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
      <ComparisonSortSelect sort={filters.sort} tests={tests} />
      <Select defaultValue={filters.status} name="status">
        <option value="">Все статусы</option>
        {EMPLOYEE_PARTICIPANT_STATUS_VALUES.map((status) => (
          <option key={status} value={status}>
            {EMPLOYEE_PARTICIPANT_STATUS_LABELS[status]}
          </option>
        ))}
      </Select>
      <Select defaultValue={filters.group} name="group">
        {reportGroups.map((group) => (
          <option key={group.key} value={group.key}>
            {group.title}
          </option>
        ))}
      </Select>
      <Select defaultValue={filters.department} name="department">
        <option value="">Все отделы</option>
        {departments.map((department) => (
          <option key={department} value={department}>
            {department}
          </option>
        ))}
      </Select>
      <Select defaultValue={filters.roleTitle} name="role">
        <option value="">Все должности</option>
        {roleTitles.map((roleTitle) => (
          <option key={roleTitle} value={roleTitle}>
            {roleTitle}
          </option>
        ))}
      </Select>
      <div className="flex gap-2">
        <Button className="flex-1" type="submit" variant="outline">
          Применить
        </Button>
        <Link
          className={buttonVariants({ variant: "ghost" })}
          href={`/dashboard/employee-assessments/${assessmentId}/compare`}
        >
          Сбросить
        </Link>
      </div>
    </form>
  );
}

export function EmployeeComparisonTable({
  dimensions,
  participants,
  tests,
}: {
  dimensions: Array<{ id: string; title: string }>;
  participants: EmployeeComparisonParticipant[];
  tests: ComparisonTestColumn[];
}) {
  if (participants.length === 0) {
    return (
      <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
        Сотрудники с выбранными фильтрами не найдены.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="min-w-[1100px] w-full text-sm">
        <thead className="bg-muted/50 text-left text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">Сотрудник</th>
            <th className="px-4 py-3 font-medium">Отдел</th>
            <th className="px-4 py-3 font-medium">Должность</th>
            <th className="px-4 py-3 font-medium">Дата прохождения</th>
            <th className="px-4 py-3 font-medium">Статус</th>
            {tests.map((test) => (
              <th className="px-4 py-3 font-medium" key={test.id}>{test.title}</th>
            ))}
            {dimensions.map((dimension) => (
              <th className="px-4 py-3 font-medium" key={dimension.id}>
                {dimension.title}
              </th>
            ))}
            <th className="px-4 py-3 text-right font-medium">Действия</th>
          </tr>
        </thead>
        <tbody>
          {participants.map((participant) => (
            <tr className="border-t align-top" key={participant.id}>
              <td className="px-4 py-3">
                <p className="font-medium">{participant.employee.fullName}</p>
                <p className="text-muted-foreground">{participant.employee.email}</p>
              </td>
              <td className="px-4 py-3">{participant.employee.department ?? "-"}</td>
              <td className="px-4 py-3">{participant.employee.roleTitle ?? "-"}</td>
              <td className="px-4 py-3">{formatDate(participant.completedAt)}</td>
              <td className="px-4 py-3">
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                  {EMPLOYEE_PARTICIPANT_STATUS_LABELS[participant.status]}
                </span>
              </td>
              {tests.map((test) => (
                <td className="px-4 py-3" key={test.id}>
                  <ComparisonScore score={participant.scores[test.id]} />
                </td>
              ))}
              {dimensions.map((dimension) => (
                <td className="px-4 py-3" key={dimension.id}>
                  {formatScore(participant.dimensions[dimension.id])}
                </td>
              ))}
              <td className="px-4 py-3 text-right">
                {hasReport(participant) ? (
                  <Link
                    className={buttonVariants({ size: "sm", variant: "outline" })}
                    href={`/dashboard/employee-assessments/participants/${participant.id}/report`}
                  >
                    Отчет
                  </Link>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
