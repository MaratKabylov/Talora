"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type RefObject,
} from "react";

import { questionIdFromTarget } from "./answer-draft";
import { createId, postControl, type ControlResponse } from "./session-control-client";
import type { FlowGuards } from "./use-flow-guards";
import type { LockState, SessionIdentity } from "./use-session-lease";

type IntegrityEventType = "focus_lost" | "focus_returned" | "clipboard_copy" | "clipboard_cut" | "clipboard_paste";
type ClipboardEventType = Extract<IntegrityEventType, `clipboard_${string}`>;

// Records leaving the page and clipboard attempts as integrity events. A failed
// telemetry write never affects answers.
export function useIntegrityMonitor({
  applyControlResponse,
  guards,
  identity,
  lastQuestionIdRef,
  lockState,
  onPageReturn,
  pauseQuestionTimer,
}: {
  applyControlResponse: (response: ControlResponse) => void;
  guards: FlowGuards;
  identity: () => SessionIdentity;
  lastQuestionIdRef: RefObject<string | null>;
  lockState: LockState;
  onPageReturn: () => void;
  pauseQuestionTimer: () => void;
}) {
  const { completionPendingRef, navigatingRef } = guards;
  const hiddenAtRef = useRef<number | null>(null);
  const [integrityNotice, setIntegrityNotice] = useState<string | null>(null);

  const recordEvent = useCallback(
    async (
      eventType: IntegrityEventType,
      questionId?: string | null,
      metadata?: Record<string, unknown>,
      keepalive = false,
    ) => {
      if (lockState !== "active" || completionPendingRef.current || navigatingRef.current) {
        return;
      }

      try {
        const response = await postControl(
          {
            ...identity(),
            clientEventId: createId(),
            clientOccurredAt: new Date().toISOString(),
            eventType,
            metadata,
            operation: "event",
            questionId: questionId ?? null,
          },
          keepalive,
        );
        if (!completionPendingRef.current && !navigatingRef.current) applyControlResponse(response);
      } catch {
        // A failed telemetry write must not discard the participant's answers.
      }
    },
    [applyControlResponse, completionPendingRef, identity, lockState, navigatingRef],
  );

  useEffect(() => {
    if (lockState !== "active") {
      return;
    }

    const handleVisibility = () => {
      if (navigatingRef.current) {
        return;
      }

      if (document.visibilityState === "hidden" && hiddenAtRef.current === null) {
        pauseQuestionTimer();
        hiddenAtRef.current = Date.now();
        void recordEvent("focus_lost", lastQuestionIdRef.current, undefined, true);
        return;
      }

      if (document.visibilityState === "visible" && hiddenAtRef.current !== null) {
        const durationMs = Date.now() - hiddenAtRef.current;
        hiddenAtRef.current = null;
        onPageReturn();
        void recordEvent("focus_returned", lastQuestionIdRef.current, { durationMs });
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [lastQuestionIdRef, lockState, navigatingRef, onPageReturn, pauseQuestionTimer, recordEvent]);

  function handleClipboard(event: ReactClipboardEvent<HTMLDivElement>, eventType: ClipboardEventType) {
    event.preventDefault();
    const questionId = questionIdFromTarget(event.target);
    lastQuestionIdRef.current = questionId;
    setIntegrityNotice("Буфер обмена отключен во время прохождения теста. Попытка зафиксирована.");
    void recordEvent(eventType, questionId);
  }

  return { handleClipboard, integrityNotice };
}
