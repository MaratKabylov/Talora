import type {
  ComparisonSort,
  ComparisonTestColumn,
  ComparisonTestScore,
} from "@/lib/comparison/pagination";
import { Select } from "@/components/ui/select";

function formatPercent(value: number) {
  return `${value.toLocaleString("ru-RU", { maximumFractionDigits: 2 })}%`;
}

/** Result of one test version, with its minimum when the package sets one. */
export function ComparisonScore({ score }: { score: ComparisonTestScore | undefined }) {
  if (!score) return <span className="text-muted-foreground">—</span>;
  if (score.requiresReview) return <span className="text-primary">Ждёт проверки</span>;
  if (score.percentage === null) return <span className="text-muted-foreground">—</span>;
  const failed = score.minimumStatus === "failed";
  return (
    <>
      <p className={failed ? "font-medium text-destructive" : "font-medium"}>
        {formatPercent(score.percentage)}
      </p>
      {score.minimum !== null ? (
        <p className={failed ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {failed ? "Ниже минимума" : "Минимум достигнут"} ({formatPercent(score.minimum)})
        </p>
      ) : null}
    </>
  );
}

export function ComparisonSortSelect({
  sort,
  tests,
}: {
  sort: ComparisonSort;
  tests: ComparisonTestColumn[];
}) {
  return (
    <Select aria-label="Сортировка" defaultValue={sort} name="sort">
      <option value="completed_desc">Дата прохождения: сначала новые</option>
      <option value="completed_asc">Дата прохождения: сначала старые</option>
      {tests.map((test) => (
        <optgroup key={test.id} label={test.title}>
          <option value={`score_desc:${test.id}`}>{test.title}: сначала высокий</option>
          <option value={`score_asc:${test.id}`}>{test.title}: сначала низкий</option>
        </optgroup>
      ))}
    </Select>
  );
}
