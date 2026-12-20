import type {
  PublicFlowQuestion as FlowQuestion,
  SectionSavedAnswer as SavedAnswer,
} from "@/lib/assessment/section-contract";

export function questionIdFromTarget(target: EventTarget | null) {
  return target instanceof Element
    ? target.closest<HTMLElement>("[data-question-id]")?.dataset.questionId ?? null
    : null;
}

export type AnswerDraft = {
  answerText?: string | null;
  leastOptionId?: string | null;
  mostOptionId?: string | null;
  matches?: Array<{ optionId: string; targetId: string }>;
  orderedOptionIds?: string[];
  scaleValue?: number | null;
  selectedOptionId?: string | null;
  selectedOptionIds?: string[];
};

export function draftForQuestion(form: HTMLFormElement, question: FlowQuestion): AnswerDraft {
  const formData = new FormData(form);
  const prefix = `q_${question.id}_`;

  if (question.questionType === "forced_choice") {
    const mostOptionId = formData.get(`${prefix}mostOptionId`);
    const leastOptionId = formData.get(`${prefix}leastOptionId`);
    return {
      leastOptionId: typeof leastOptionId === "string" && leastOptionId ? leastOptionId : null,
      mostOptionId: typeof mostOptionId === "string" && mostOptionId ? mostOptionId : null,
    };
  }

  if (question.questionType === "single_choice") {
    const value = formData.get(`${prefix}optionId`);
    return { selectedOptionId: typeof value === "string" && value ? value : null };
  }

  if (question.questionType === "multiple_choice") {
    return {
      selectedOptionIds: formData
        .getAll(`${prefix}optionIds`)
        .filter((value): value is string => typeof value === "string"),
    };
  }

  if (question.questionType === "scale") {
    const value = formData.get(`${prefix}scaleValue`);
    const parsed = typeof value === "string" && value ? Number(value) : null;
    return { scaleValue: parsed !== null && Number.isInteger(parsed) ? parsed : null };
  }

  if (question.questionType === "ordering" && question.isStructured) {
    return {
      orderedOptionIds: formData
        .getAll(`${prefix}orderedOptionIds`)
        .filter((value): value is string => typeof value === "string" && Boolean(value)),
    };
  }

  if (question.questionType === "matching" && question.isStructured) {
    return {
      matches: question.options.flatMap((option) => {
        const targetId = formData.get(`${prefix}match_${option.id}`);
        return typeof targetId === "string" && targetId
          ? [{ optionId: option.id, targetId }]
          : [];
      }),
    };
  }

  const value = formData.get(`${prefix}answerText`);
  return { answerText: typeof value === "string" ? value : null };
}

export function hasDraftAnswer(question: FlowQuestion, answer: AnswerDraft) {
  if (question.questionType === "forced_choice") {
    return Boolean(
      answer.mostOptionId &&
        answer.leastOptionId &&
        answer.mostOptionId !== answer.leastOptionId,
    );
  }
  if (question.questionType === "single_choice") {
    return Boolean(answer.selectedOptionId);
  }
  if (question.questionType === "multiple_choice") {
    const count = new Set(answer.selectedOptionIds ?? []).size;
    return count >= question.minSelections && count <= question.maxSelections;
  }
  if (question.questionType === "scale") {
    return answer.scaleValue !== null && answer.scaleValue !== undefined;
  }
  if (question.questionType === "ordering" && question.isStructured) {
    return answer.orderedOptionIds?.length === question.options.length;
  }
  if (question.questionType === "matching" && question.isStructured) {
    return answer.matches?.length === question.options.length;
  }
  return Boolean(answer.answerText?.trim());
}

export function savedAnswerFromDraft(
  question: FlowQuestion,
  answer: AnswerDraft,
  isCorrect: boolean | null,
  timeSpentSeconds: number | null,
): SavedAnswer {
  const remediationRequired = Boolean(question.remediationQuestionId && isCorrect === false);
  if (question.questionType === "forced_choice") {
    const hasAnswer = Boolean(
      answer.mostOptionId &&
        answer.leastOptionId &&
        answer.mostOptionId !== answer.leastOptionId,
    );
    return {
      answerJson: hasAnswer
        ? { leastOptionId: answer.leastOptionId, mostOptionId: answer.mostOptionId }
        : { skipped: true },
      answerText: null,
      remediationRequired: false,
      selectedOptionId: null,
      timeSpentSeconds,
    };
  }
  if (question.questionType === "single_choice") {
    return {
      answerJson: answer.selectedOptionId ? {} : { skipped: true },
      answerText: null,
      remediationRequired,
      selectedOptionId: answer.selectedOptionId ?? null,
      timeSpentSeconds,
    };
  }
  if (question.questionType === "multiple_choice") {
    return {
      answerJson: answer.selectedOptionIds?.length
        ? { selectedOptionIds: answer.selectedOptionIds }
        : { skipped: true },
      answerText: null,
      remediationRequired,
      selectedOptionId: null,
      timeSpentSeconds,
    };
  }
  if (question.questionType === "scale") {
    return {
      answerJson:
        answer.scaleValue === null || answer.scaleValue === undefined
          ? { skipped: true }
          : { value: answer.scaleValue },
      answerText:
        answer.scaleValue === null || answer.scaleValue === undefined
          ? null
          : String(answer.scaleValue),
      remediationRequired,
      selectedOptionId: null,
      timeSpentSeconds,
    };
  }
  if (question.questionType === "ordering" && question.isStructured) {
    return {
      answerJson: answer.orderedOptionIds?.length
        ? { orderedOptionIds: answer.orderedOptionIds }
        : { skipped: true },
      answerText: null,
      remediationRequired,
      selectedOptionId: null,
      timeSpentSeconds,
    };
  }
  if (question.questionType === "matching" && question.isStructured) {
    return {
      answerJson: answer.matches?.length ? { matches: answer.matches } : { skipped: true },
      answerText: null,
      remediationRequired,
      selectedOptionId: null,
      timeSpentSeconds,
    };
  }
  return {
    answerJson: answer.answerText?.trim() ? {} : { skipped: true },
    answerText: answer.answerText?.trim() || null,
    remediationRequired,
    selectedOptionId: null,
    timeSpentSeconds,
  };
}
