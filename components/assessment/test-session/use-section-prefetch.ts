"use client";

import { useEffect } from "react";

import type { PublicFlowSection as FlowSection } from "@/lib/assessment/section-contract";
import type { FlowGuards } from "./use-flow-guards";
import type { LockState } from "./use-session-lease";

const PREFETCH_DELAY_MS = 500;

// Speculatively loads the next section's immutable content. Skipped in review, on
// the last section, offline, and on slow or data-saver connections. Every
// transition still revalidates live state on the server.
export function useSectionPrefetch({
  assessmentType,
  guards,
  lockState,
  reviewMode,
  section,
  sectionCount,
  sectionIndex,
  sessionId,
  token,
}: {
  assessmentType: "candidate" | "employee";
  guards: FlowGuards;
  lockState: LockState;
  reviewMode: boolean;
  section: FlowSection | null;
  sectionCount: number;
  sectionIndex: number;
  sessionId: string;
  token: string;
}) {
  const { completionPendingRef, navigatingRef, sectionPrefetch, sectionRequestRef } = guards;
  useEffect(() => {
    const clear = () => sectionPrefetch.clear();
    if (lockState !== "active" || reviewMode
      || !section || sectionIndex + 1 >= sectionCount) { clear(); return; }
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (!navigator.onLine || connection?.saveData || ["slow-2g", "2g"].includes(connection?.effectiveType ?? "")) { clear(); return; }
    const timer = setTimeout(() => {
      if (!sectionRequestRef.current && !navigatingRef.current && !completionPendingRef.current && navigator.onLine) {
        void sectionPrefetch.start({ assessmentType, token, sessionId, sectionIndex });
      }
    }, PREFETCH_DELAY_MS);
    window.addEventListener("offline", clear);
    return () => { clearTimeout(timer); window.removeEventListener("offline", clear); clear(); };
  }, [completionPendingRef, navigatingRef, sectionPrefetch, sectionRequestRef, lockState, reviewMode, section, sectionIndex, sectionCount, assessmentType, token, sessionId]);
}
