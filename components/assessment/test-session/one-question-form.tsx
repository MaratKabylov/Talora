import type { FormEvent, RefObject } from "react";

import { QuestionResponseFields } from "@/components/assessment/question-response-fields";
import { Button } from "@/components/ui/button";
import { RichTextContent } from "@/components/ui/rich-text-content";
import type {
  PublicFlowQuestion as FlowQuestion,
  SectionSavedAnswer as SavedAnswer,
} from "@/lib/assessment/section-contract";
import { ContentBlockNote, RemediationNotice, type ContentBlock } from "./session-views";

// One question at a time. The parent keys this component by question id so each
// question starts with a fresh form.
export function OneQuestionForm({
  answer,
  canGoBack,
  contentBlocks,
  error,
  formRef,
  instructions,
  onAnswerChange,
  onBack,
  onChange,
  onSubmit,
  question,
  questionNumber,
  remediationFeedback,
  saving,
  submitDisabled,
  totalQuestions,
}: {
  answer: SavedAnswer | null;
  canGoBack: boolean;
  contentBlocks: ContentBlock[];
  error: string | null;
  formRef: RefObject<HTMLFormElement | null>;
  instructions: string | null;
  onAnswerChange: () => void;
  onBack: () => void;
  onChange: (event: FormEvent<HTMLFormElement>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  question: FlowQuestion;
  questionNumber: number;
  remediationFeedback: string | null;
  saving: boolean;
  submitDisabled: boolean;
  totalQuestions: number;
}) {
  return (
    <form className="space-y-6" onChangeCapture={onChange} onSubmit={onSubmit} ref={formRef}>
      <p className="text-sm font-medium text-muted-foreground">
        Вопрос {questionNumber} из{" "}
        {totalQuestions}
      </p>

      {instructions ? (
        <RichTextContent className="rounded-lg border bg-muted/40 p-4 text-sm" value={instructions} />
      ) : null}

      {contentBlocks.length > 0 ? (
        <div className="space-y-4">
          {contentBlocks.map((block) => <ContentBlockNote block={block} key={block.id} />)}
        </div>
      ) : null}

      {remediationFeedback ? <RemediationNotice text={remediationFeedback} /> : null}

      <div className="space-y-4" data-question-id={question.id}>
        <div>
          {question.remediationParentId ? (
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-primary">
              Повторный вопрос
            </p>
          ) : null}
          <p className="whitespace-pre-wrap text-lg font-medium">
            {question.text}
            {question.isRequired ? <span className="ml-1 text-destructive">*</span> : null}
          </p>
          {question.description ? (
            <RichTextContent className="mt-2 text-sm text-muted-foreground" value={question.description} />
          ) : null}
        </div>
        <QuestionResponseFields
          answer={answer}
          inputPrefix={`q_${question.id}`}
          key={question.id}
          onAnswerChange={onAnswerChange}
          question={question.remediationParentId ? { ...question, isRequired: true } : question}
        />
      </div>

      {error ? (
        <p
          className="rounded-md border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:justify-between">
        {canGoBack ? (
          <Button className="w-full sm:w-auto" disabled={saving} onClick={onBack} type="button" variant="outline">
            Назад
          </Button>
        ) : (
          <span className="hidden sm:block" />
        )}
        <Button className="w-full sm:w-auto" disabled={submitDisabled} type="submit">
          {saving ? "Сохраняем ответ..." : "Ответить и далее"}
        </Button>
      </div>
    </form>
  );
}
