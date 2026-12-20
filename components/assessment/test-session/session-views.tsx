import { ClipboardX, Cloud, CloudOff, ShieldAlert, ShieldCheck, Timer } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RichTextContent } from "@/components/ui/rich-text-content";
import type { PublicFlowSection as FlowSection } from "@/lib/assessment/section-contract";
import type { SaveState } from "./use-section-autosave";
import type { LockState } from "./use-session-lease";

export type ContentBlock = NonNullable<FlowSection>["contentBlocks"][number];

function remainingLabel(seconds: number | null) {
  if (seconds === null) {
    return "Без ограничения";
  }

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function saveLabel(saveState: SaveState, savedAt: string | null, isOneQuestion: boolean) {
  if (saveState === "saving") return "Сохраняем ответы...";
  if (saveState === "saved") {
    return `Сохранено${savedAt ? ` в ${new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(savedAt))}` : ""}`;
  }
  if (saveState === "offline") return "Нет соединения — повторим автоматически";
  if (saveState === "error") return "Не удалось сохранить — продолжаем попытки";
  return isOneQuestion ? "Ответ сохраняется по кнопке «Ответить и далее»" : "Автосохранение включено";
}

export function SessionStatusPanel({ isOneQuestion, remainingSeconds, savedAt, saveState }: {
  isOneQuestion: boolean;
  remainingSeconds: number | null;
  savedAt: string | null;
  saveState: SaveState;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex items-center gap-3 rounded-lg border bg-background p-3">
        <Timer className="size-5 text-primary" aria-hidden="true" />
        <div>
          <p className="text-xs text-muted-foreground">Осталось времени</p>
          <p className="font-mono text-lg font-semibold" aria-live="polite">
            {remainingLabel(remainingSeconds)}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-3 rounded-lg border bg-background p-3">
        {saveState === "offline" || saveState === "error" ? (
          <CloudOff className="size-5 text-destructive" aria-hidden="true" />
        ) : saveState === "saving" ? (
          <Cloud className="size-5 text-primary" aria-hidden="true" />
        ) : (
          <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
        )}
        <div>
          <p className="text-xs text-muted-foreground">Состояние ответов</p>
          <p className="text-sm font-medium" aria-live="polite">{saveLabel(saveState, savedAt, isOneQuestion)}</p>
        </div>
      </div>
    </div>
  );
}

export function SessionLockScreen({ lockState, onRetry, statusPanel }: {
  lockState: Exclude<LockState, "active">;
  onRetry: () => void;
  statusPanel: ReactNode;
}) {
  const blocked = lockState === "blocked";
  return (
    <div className="space-y-4">
      {statusPanel}
      <Card>
        <CardHeader>
          <CardTitle>
            {blocked
              ? "Тест уже открыт в другой вкладке или на другом устройстве"
              : lockState === "expiring"
                ? "Время завершилось"
                : lockState === "error"
                  ? "Не удалось проверить сессию"
                  : "Проверяем активную сессию"}
          </CardTitle>
          <CardDescription>
            {blocked
              ? "Закройте предыдущую вкладку. Через 90 секунд без активности тест можно будет продолжить здесь; таймер не останавливается."
              : lockState === "expiring"
                ? "Сохраняем ответы и завершаем текущий тест."
                : lockState === "error"
                  ? "Проверьте соединение и повторите попытку. Таймер продолжает идти."
                  : "Это займет несколько секунд."}
          </CardDescription>
        </CardHeader>
        {(blocked || lockState === "error") ? (
          <CardContent className="pt-6">
            <Button onClick={onRetry} type="button">Повторить проверку</Button>
          </CardContent>
        ) : null}
      </Card>
    </div>
  );
}

export function TimerWarning({ isOneQuestion, warning }: { isOneQuestion: boolean; warning: "five" | "one" }) {
  return (
    <p className="rounded-md border border-primary/20 bg-primary/5 px-4 py-3 text-sm" role="status">
      {warning === "one" ? "Осталась 1 минута." : "Осталось 5 минут."}{" "}
      {isOneQuestion ? "Не забудьте подтвердить текущий ответ." : "Ответы сохраняются автоматически."}
    </p>
  );
}

export function IntegrityNotice({ message }: { message: string }) {
  return (
    <p className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm" role="alert">
      <ClipboardX className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export function ContentBlockNote({ block }: { block: ContentBlock }) {
  return (
    <div className="border-l-4 border-l-primary bg-muted/30 px-4 py-3">
      <h3 className="font-semibold">{block.title}</h3>
      {block.description ? (
        <RichTextContent className="mt-1 text-sm text-muted-foreground" value={block.description} />
      ) : null}
    </div>
  );
}

export function RemediationNotice({ text }: { text: string }) {
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950" role="status">
      <p className="text-sm font-semibold">Разбор ответа</p>
      <p className="mt-2 whitespace-pre-wrap text-sm">{text}</p>
    </div>
  );
}

export function EmptyTestCard({ disabled, onContinue, submitting }: {
  disabled: boolean;
  onContinue: () => void;
  submitting: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>В тесте нет вопросов</CardTitle>
        <CardDescription>Перейдите к следующему тесту в пакете оценки.</CardDescription>
      </CardHeader>
      <CardContent className="pt-6">
        <Button className="w-full sm:w-auto" disabled={disabled} onClick={onContinue} type="button">
          {submitting ? "Переходим..." : "Продолжить"}
        </Button>
      </CardContent>
    </Card>
  );
}

export function SectionCompleteNotice({ blocks, error, hasNextSection, onContinue, saving }: {
  blocks: ContentBlock[];
  error: string | null;
  hasNextSection: boolean;
  onContinue: () => void;
  saving: boolean;
}) {
  return (
    <div className="space-y-4">
      {blocks.map((block) => <ContentBlockNote block={block} key={block.id} />)}
      <p className="text-sm text-muted-foreground">
        Все доступные вопросы секции сохранены. Продолжите прохождение.
      </p>
      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
      <Button disabled={saving} onClick={onContinue} type="button">
        {saving ? "Завершаем..." : hasNextSection ? "Следующая секция" : "Завершить тест"}
      </Button>
    </div>
  );
}

export function TabWarningDialog({ onContinue }: { onContinue: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation">
      <div
        aria-describedby="tab-warning-description"
        aria-labelledby="tab-warning-title"
        aria-modal="true"
        className="w-full max-w-md rounded-xl border bg-background p-6 shadow-xl"
        role="alertdialog"
      >
        <ShieldAlert className="size-8 text-destructive" aria-hidden="true" />
        <h2 className="mt-4 text-xl font-semibold" id="tab-warning-title">Не покидайте страницу теста</h2>
        <p className="mt-2 text-sm text-muted-foreground" id="tab-warning-description">
          Переход в другую вкладку или приложение зафиксирован и будет показан работодателю в отчете. Общий таймер теста продолжал идти.
        </p>
        <Button className="mt-5 w-full" onClick={onContinue} type="button">
          Продолжить тест
        </Button>
      </div>
    </div>
  );
}
