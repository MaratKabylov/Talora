"use client";

import { useCallback, useRef } from "react";

import type { SectionSavedAnswer as SavedAnswer } from "@/lib/assessment/section-contract";

function savedSeconds(answers: Record<string, SavedAnswer>) {
  return new Map(Object.entries(answers).map(([questionId, answer]) => [questionId, answer.timeSpentSeconds ?? 0]));
}

// Per-question active time. Only one question is timed at once; time stops while
// the page is hidden, the tab warning is open or the session is not active.
// Saved seconds come from the server and grow only by locally measured time.
export function useQuestionTimer({ canRun, captureQuestionTime, initialAnswers }: {
  canRun: boolean;
  captureQuestionTime: boolean;
  initialAnswers: Record<string, SavedAnswer>;
}) {
  const activeQuestionIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const elapsedRef = useRef(new Map<string, number>());
  const savedRef = useRef<Map<string, number> | null>(null);
  if (savedRef.current === null) savedRef.current = savedSeconds(initialAnswers);

  const pauseQuestionTimer = useCallback(() => {
    const questionId = activeQuestionIdRef.current;
    const startedAt = startedAtRef.current;
    if (!questionId || startedAt === null) {
      return;
    }

    elapsedRef.current.set(questionId, (elapsedRef.current.get(questionId) ?? 0) + (performance.now() - startedAt));
    startedAtRef.current = null;
  }, []);

  const startQuestionTimer = useCallback(
    (questionId: string) => {
      if (!captureQuestionTime || !canRun || document.visibilityState !== "visible") {
        return;
      }

      if (activeQuestionIdRef.current !== questionId) {
        pauseQuestionTimer();
        activeQuestionIdRef.current = questionId;
      }
      if (startedAtRef.current === null) {
        startedAtRef.current = performance.now();
      }
    },
    [canRun, captureQuestionTime, pauseQuestionTimer],
  );

  const questionTimeSeconds = useCallback(
    (questionId: string) => {
      if (!captureQuestionTime) {
        return undefined;
      }
      if (activeQuestionIdRef.current === questionId) {
        pauseQuestionTimer();
      }
      const persistedSeconds = savedRef.current?.get(questionId) ?? 0;
      const activeMilliseconds = elapsedRef.current.get(questionId) ?? 0;
      return Math.max(0, persistedSeconds + Math.round(activeMilliseconds / 1000));
    },
    [captureQuestionTime, pauseQuestionTimer],
  );

  const markQuestionTimeSaved = useCallback((questionId: string, seconds?: number) => {
    if (seconds === undefined) {
      return;
    }
    savedRef.current?.set(questionId, seconds);
    elapsedRef.current.set(questionId, 0);
  }, []);

  // A new section replaces all question timing with the server state.
  const resetQuestionTimers = useCallback((answers: Record<string, SavedAnswer>) => {
    elapsedRef.current.clear();
    savedRef.current = savedSeconds(answers);
    activeQuestionIdRef.current = null;
    startedAtRef.current = null;
  }, []);

  return { markQuestionTimeSaved, pauseQuestionTimer, questionTimeSeconds, resetQuestionTimers, startQuestionTimer };
}
