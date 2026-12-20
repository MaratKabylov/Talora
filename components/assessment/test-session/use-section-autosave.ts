"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

import type {
  PublicFlowQuestion as FlowQuestion,
  PublicFlowSection as FlowSection,
} from "@/lib/assessment/section-contract";
import { draftForQuestion } from "./answer-draft";
import { postControl, type ControlResponse } from "./session-control-client";
import type { FlowGuards } from "./use-flow-guards";
import type { LockState, SessionIdentity } from "./use-session-lease";

export type SaveState = "idle" | "saving" | "saved" | "offline" | "error";

const RETRY_DELAYS_MS = [0, 1_000, 3_000];
const BACKGROUND_RETRY_MS = 10_000;

// Background draft autosave for whole-section mode. Writes for one question are
// serialized; failed writes are retried and then rescheduled. Section submit and
// completion drain all pending writes before their authoritative request.
export function useSectionAutosave({
  applyControlResponse,
  formRef,
  guards,
  identity,
  isOneQuestion,
  lastQuestionIdRef,
  lockState,
  markQuestionTimeSaved,
  questionsById,
  questionTimeSeconds,
  section,
  sectionSubmittingRef,
}: {
  applyControlResponse: (response: ControlResponse) => void;
  formRef: RefObject<HTMLFormElement | null>;
  guards: FlowGuards;
  identity: () => SessionIdentity;
  isOneQuestion: boolean;
  lastQuestionIdRef: RefObject<string | null>;
  lockState: LockState;
  markQuestionTimeSaved: (questionId: string, seconds?: number) => void;
  questionsById: Map<string, FlowQuestion>;
  questionTimeSeconds: (questionId: string) => number | undefined;
  section: FlowSection | null;
  sectionSubmittingRef: RefObject<boolean>;
}) {
  const { completionPendingRef, mountedRef, navigatingRef } = guards;
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const pendingSavesRef = useRef(0);
  const queueAutosaveRef = useRef<(questionId: string) => void>(() => undefined);
  const sectionQuestionIdsRef = useRef((section?.questions ?? []).map(question => question.id));
  const saveChainsRef = useRef(new Map<string, Promise<void>>());
  const saveTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const queueAutosave = useCallback(
    (questionId: string) => {
      const form = formRef.current;
      const question = questionsById.get(questionId);
      if (!mountedRef.current || !form || !question || lockState !== "active" || isOneQuestion
        || sectionSubmittingRef.current || completionPendingRef.current) {
        return;
      }

      const answer = draftForQuestion(form, question);
      const timeSpentSeconds = questionTimeSeconds(questionId);
      const previous = saveChainsRef.current.get(questionId) ?? Promise.resolve();
      const next = previous
        .catch(() => undefined)
        .then(async () => {
          if (!mountedRef.current || navigatingRef.current) return;
          pendingSavesRef.current += 1;
          setSaveState("saving");
          let lastError: unknown = null;

          for (const retryDelay of RETRY_DELAYS_MS) {
            if (retryDelay) {
              await new Promise((resolve) => setTimeout(resolve, retryDelay));
            }
            if (!mountedRef.current || navigatingRef.current) break;
            try {
              const response = await postControl({
                ...identity(),
                answer,
                operation: "autosave",
                questionId,
                ...(timeSpentSeconds === undefined ? {} : { timeSpentSeconds }),
              });
              applyControlResponse(response);
              if (response.status === "active") {
                markQuestionTimeSaved(questionId, timeSpentSeconds);
                setSavedAt(response.savedAt ?? new Date().toISOString());
              }
              lastError = null;
              break;
            } catch (error) {
              lastError = error;
              if (!navigator.onLine) {
                setSaveState("offline");
              }
            }
          }

          pendingSavesRef.current -= 1;
          if (lastError && mountedRef.current && !navigatingRef.current) {
            setSaveState(navigator.onLine ? "error" : "offline");
            const retryTimer = setTimeout(() => {
              saveTimersRef.current.delete(questionId);
              queueAutosaveRef.current(questionId);
            }, BACKGROUND_RETRY_MS);
            saveTimersRef.current.set(questionId, retryTimer);
          } else if (pendingSavesRef.current === 0) {
            setSaveState("saved");
          }
        })
        .finally(() => {
          if (saveChainsRef.current.get(questionId) === next) {
            saveChainsRef.current.delete(questionId);
          }
        });
      saveChainsRef.current.set(questionId, next);
    },
    [
      applyControlResponse,
      completionPendingRef,
      formRef,
      identity,
      isOneQuestion,
      lockState,
      markQuestionTimeSaved,
      mountedRef,
      navigatingRef,
      questionTimeSeconds,
      questionsById,
      sectionSubmittingRef,
    ],
  );

  useEffect(() => {
    queueAutosaveRef.current = queueAutosave;
    sectionQuestionIdsRef.current = (section?.questions ?? []).map(question => question.id);
  }, [queueAutosave, section]);

  useEffect(() => {
    const timers = saveTimersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
    };
  }, []);

  const scheduleAutosave = useCallback(
    (questionId: string | null, delay: number) => {
      if (!questionId) {
        return;
      }
      lastQuestionIdRef.current = questionId;
      const current = saveTimersRef.current.get(questionId);
      if (current) {
        clearTimeout(current);
      }
      saveTimersRef.current.set(
        questionId,
        setTimeout(() => {
          saveTimersRef.current.delete(questionId);
          queueAutosave(questionId);
        }, delay),
      );
    },
    [lastQuestionIdRef, queueAutosave],
  );

  const cancelScheduledAutosaves = useCallback(() => {
    for (const timer of saveTimersRef.current.values()) clearTimeout(timer);
    saveTimersRef.current.clear();
  }, []);

  // Let writes already sent finish before an authoritative request. Retries can
  // schedule another timer, so timers are cleared again after draining all chains.
  const drainAutosaves = useCallback(async () => {
    cancelScheduledAutosaves();
    await Promise.all([...saveChainsRef.current.values()]);
    cancelScheduledAutosaves();
  }, [cancelScheduledAutosaves]);

  const hasAutosavesInFlight = useCallback(() => saveChainsRef.current.size > 0, []);

  // After the connection returns, retry every question of the section at once.
  const retryAutosavesNow = useCallback(() => {
    for (const questionId of sectionQuestionIdsRef.current) {
      const timer = saveTimersRef.current.get(questionId);
      if (timer) {
        clearTimeout(timer);
      }
      saveTimersRef.current.set(questionId, setTimeout(() => queueAutosaveRef.current(questionId), 0));
    }
  }, []);

  return {
    cancelScheduledAutosaves,
    drainAutosaves,
    hasAutosavesInFlight,
    retryAutosavesNow,
    savedAt,
    saveState,
    scheduleAutosave,
    setSavedAt,
    setSaveState,
  };
}
