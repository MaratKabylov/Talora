"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { SectionPrefetchCache } from "@/lib/assessment/section-prefetch";

// Shared guards of one mounted test session. Every async step checks them before it
// touches state, so a late response never acts after unmount, a terminal redirect,
// or a started completion. The returned object and its refs are stable.
export function useFlowGuards() {
  const mountedRef = useRef(true);
  const navigatingRef = useRef(false);
  const completionPendingRef = useRef(false);
  const sectionRequestRef = useRef<AbortController | null>(null);
  const [sectionPrefetch] = useState(() => new SectionPrefetchCache());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  return useMemo(
    () => ({ completionPendingRef, mountedRef, navigatingRef, sectionPrefetch, sectionRequestRef }),
    [sectionPrefetch],
  );
}

export type FlowGuards = ReturnType<typeof useFlowGuards>;
