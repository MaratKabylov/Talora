import type { FormEvent, RefObject, SyntheticEvent } from "react";

import { QuestionResponseFields } from "@/components/assessment/question-response-fields";
import { Button } from "@/components/ui/button";
import { RichTextContent } from "@/components/ui/rich-text-content";
import type {
  PublicFlowQuestion as FlowQuestion,
  SectionSavedAnswer as SavedAnswer,
} from "@/lib/assessment/section-contract";
import { ContentBlockNote, RemediationNotice, type ContentBlock } from "./session-views";

export type SectionContentItem =
  | { kind: "content-block"; block: ContentBlock; orderIndex: number; sortIndex: number }
  | { kind: "question"; question: FlowQuestion; orderIndex: number; sortIndex: number };

// Whole-section mode: every visible question of the section in one form.
export function SectionQuestionsForm({
  answers,
  canGoBack,
  content,
  error,
  formRef,
  isLastSection,
  nextDisabled,
  onAnswerChange,
  onBlur,
  onChange,
  onInput,
  onSubmit,
  saving,
  visibleQuestions,
}: {
  answers: Record<string, SavedAnswer>;
  canGoBack: boolean;
  content: SectionContentItem[];
  error: string | null;
  formRef: RefObject<HTMLFormElement | null>;
  isLastSection: boolean;
  nextDisabled: boolean;
  onAnswerChange: (questionId: string) => void;
  onBlur: (event: SyntheticEvent<HTMLFormElement>) => void;
  onChange: (event: FormEvent<HTMLFormElement>) => void;
  onInput: (event: FormEvent<HTMLFormElement>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  saving: boolean;
  visibleQuestions: FlowQuestion[];
}) {
  return (
    <form
      className="space-y-8"
      onBlurCapture={onBlur}
      onChangeCapture={onChange}
      onInputCapture={onInput}
      onSubmit={onSubmit}
      ref={formRef}
    >
      {content.length === 0 ? (
        <p className="text-sm text-muted-foreground">В этой секции нет вопросов.</p>
      ) : (
        content.map((item) => {
          if (item.kind === "content-block") {
            return <ContentBlockNote block={item.block} key={item.block.id} />;
          }

          const question = item.question;
          const index = visibleQuestions.findIndex((entry) => entry.id === question.id);
          return (
            <div
              className="space-y-4 border-b pb-8 last:border-0 last:pb-0"
              data-question-id={question.id}
              key={question.id}
            >
              <div>
                {question.remediationParentId ? (
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-primary">
                    Повторный вопрос
                  </p>
                ) : null}
                <p className="whitespace-pre-wrap font-medium">
                  {index + 1}. {question.text}
                  {question.isRequired ? <span className="ml-1 text-destructive">*</span> : null}
                </p>
                {question.description ? (
                  <RichTextContent className="mt-1 text-sm text-muted-foreground" value={question.description} />
                ) : null}
              </div>
              <QuestionResponseFields
                answer={answers[question.id] ?? null}
                inputPrefix={`q_${question.id}`}
                onAnswerChange={() => onAnswerChange(question.id)}
                question={question.remediationParentId ? { ...question, isRequired: true } : question}
              />
              {answers[question.id]?.remediationRequired && question.incorrectFeedback ? (
                <RemediationNotice text={question.incorrectFeedback} />
              ) : null}
            </div>
          );
        })
      )}
      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
      <div className="-mx-6 -mb-6 flex flex-col-reverse gap-3 border-t bg-background/95 px-6 py-4 sm:mx-0 sm:mb-0 sm:flex-row sm:justify-between sm:border-0 sm:p-0">
        {canGoBack ? (
          <Button
            className="w-full sm:w-auto"
            disabled={saving}
            name="direction"
            type="submit"
            value="previous"
            variant="outline"
          >
            {saving ? "Сохраняем..." : "Назад"}
          </Button>
        ) : (
          <span className="hidden sm:block" />
        )}
        <Button
          className="w-full sm:w-auto"
          disabled={nextDisabled}
          name="direction"
          type="submit"
          value="next"
        >
          {saving ? "Сохраняем ответы..." : isLastSection ? "Завершить тест" : "Сохранить и далее"}
        </Button>
      </div>
    </form>
  );
}
