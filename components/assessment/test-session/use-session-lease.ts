"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { safeAssessmentDestination } from "@/lib/assessment/completion-contract";
import type { FlowGuards } from "./use-flow-guards";
import {
  createId,
  DEVICE_STORAGE_KEY,
  postControl,
  storedId,
  type ControlResponse,
} from "./session-control-client";

export type LockState = "checking" | "active" | "blocked" | "error" | "expiring";

type LeaseInput = {
  assessmentType: "candidate" | "employee";
  guards: FlowGuards;
  initialDeadlineAt: string | null;
  sessionId: string;
  token: string;
};

// Single-client lease of the session: tab/device identity, claim on mount, the
// server deadline countdown with expiration, and the shared reaction to every
// control response (active / blocked / terminal redirect).
export function useSessionLease({ assessmentType, guards, initialDeadlineAt, sessionId, token }: LeaseInput) {
  const router = useRouter();
  const [terminalNavigating, setTerminalNavigating] = useState(false);
  const [deadlineAt, setDeadlineAt] = useState(initialDeadlineAt);
  const [lockState, setLockState] = useState<LockState>("checking");
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [timerWarning, setTimerWarning] = useState<"five" | "one" | null>(null);
  const clientIdRef = useRef("");
  const deviceIdRef = useRef("");
  const expiryRequestedRef = useRef(false);
  const { completionPendingRef, navigatingRef, sectionPrefetch, sectionRequestRef } = guards;

  const applyControlResponse = useCallback((response: ControlResponse) => {
    if (response.status === "redirect") {
      sectionRequestRef.current?.abort();
      sectionPrefetch.clear();
      navigatingRef.current = true;
      if (safeAssessmentDestination(response.redirectTo, { assessmentType, token })) {
        setTerminalNavigating(true);
        try { router.replace(response.redirectTo); }
        catch (error) { navigatingRef.current = false; setTerminalNavigating(false); throw error; }
      } else window.location.assign(response.redirectTo);
      return;
    }

    if (response.status === "blocked") {
      setLockState("blocked");
      return;
    }

    setDeadlineAt(response.deadlineAt);
    setRemainingSeconds(
      response.deadlineAt
        ? Math.max(0, Math.ceil((new Date(response.deadlineAt).getTime() - Date.now()) / 1000))
        : null,
    );
    setLockState("active");
  }, [navigatingRef, sectionPrefetch, sectionRequestRef, assessmentType, token, router]);

  const identity = useCallback(
    () => ({
      assessmentType,
      clientId: clientIdRef.current,
      deviceId: deviceIdRef.current,
      sessionId,
      token,
    }),
    [assessmentType, sessionId, token],
  );

  const claimSession = useCallback(async () => {
    if (!clientIdRef.current || !deviceIdRef.current) {
      return;
    }

    setLockState("checking");
    try {
      const response = await postControl({
        ...identity(),
        clientEventId: createId(),
        operation: "claim",
      });
      applyControlResponse(response);
    } catch {
      setLockState("error");
    }
  }, [applyControlResponse, identity]);

  useEffect(() => {
    let cancelled = false;
    const instanceId = createId();
    const channel = typeof BroadcastChannel === "undefined"
      ? null
      : new BroadcastChannel(`talvia-assessment-${sessionId}`);

    async function initialize() {
      const nextDeviceId = storedId(window.localStorage, DEVICE_STORAGE_KEY);
      const clientStorageKey = `talvia_assessment_client_${sessionId}`;
      let nextClientId = storedId(window.sessionStorage, clientStorageKey);
      let duplicated = false;

      if (channel) {
        channel.onmessage = (event) => {
          const message = event.data as {
            clientId?: string;
            instanceId?: string;
            type?: string;
          };
          if (
            message.type === "probe" &&
            message.clientId === nextClientId &&
            message.instanceId !== instanceId
          ) {
            channel.postMessage({ clientId: nextClientId, instanceId, type: "active" });
          }
          if (
            message.type === "active" &&
            message.clientId === nextClientId &&
            message.instanceId !== instanceId
          ) {
            duplicated = true;
          }
        };
        channel.postMessage({ clientId: nextClientId, instanceId, type: "probe" });
        await new Promise((resolve) => setTimeout(resolve, 180));
      }

      if (duplicated) {
        nextClientId = createId();
        try {
          window.sessionStorage.setItem(clientStorageKey, nextClientId);
        } catch {
          // The in-memory identifier still keeps this tab distinct.
        }
      }

      if (cancelled) {
        return;
      }

      clientIdRef.current = nextClientId;
      deviceIdRef.current = nextDeviceId;

      try {
        const response = await postControl({
          assessmentType,
          clientEventId: createId(),
          clientId: nextClientId,
          deviceId: nextDeviceId,
          operation: "claim",
          sessionId,
          token,
        });
        if (!cancelled) {
          applyControlResponse(response);
        }
      } catch {
        if (!cancelled) {
          setLockState("error");
        }
      }
    }

    void initialize();
    return () => {
      cancelled = true;
      channel?.close();
    };
  }, [applyControlResponse, assessmentType, sessionId, token]);

  useEffect(() => {
    if (!deadlineAt) {
      return;
    }

    function updateTimer() {
      const seconds = Math.max(0, Math.ceil((new Date(deadlineAt!).getTime() - Date.now()) / 1000));
      setRemainingSeconds(seconds);
      if (seconds <= 60 && seconds > 0) {
        setTimerWarning("one");
      } else if (seconds <= 300 && seconds > 60) {
        setTimerWarning((current) => current ?? "five");
      }

      if (seconds === 0 && !expiryRequestedRef.current && !completionPendingRef.current && !navigatingRef.current) {
        expiryRequestedRef.current = true;
        setLockState("expiring");
        void postControl({
          ...identity(),
          clientEventId: createId(),
          operation: "expire",
        })
          .then(applyControlResponse)
          .catch(() => {
            expiryRequestedRef.current = false;
            setLockState("error");
          });
      }
    }

    updateTimer();
    const interval = window.setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [applyControlResponse, completionPendingRef, deadlineAt, identity, lockState, navigatingRef]);

  return {
    applyControlResponse,
    claimSession,
    clientIdRef,
    deviceIdRef,
    identity,
    lockState,
    remainingSeconds,
    terminalNavigating,
    timerWarning,
  };
}

export type SessionIdentity = ReturnType<ReturnType<typeof useSessionLease>["identity"]>;

// Keeps the lease alive every 30 seconds and reacts to connectivity changes.
// Callbacks must be stable: they are effect dependencies.
export function useLeaseHeartbeat({
  applyControlResponse,
  guards,
  identity,
  lockState,
  onConnectionLost,
  onConnectionRestored,
  onHeartbeatFailed,
}: {
  applyControlResponse: (response: ControlResponse) => void;
  guards: FlowGuards;
  identity: () => SessionIdentity;
  lockState: LockState;
  onConnectionLost: () => void;
  onConnectionRestored: () => void;
  onHeartbeatFailed: () => void;
}) {
  const { completionPendingRef, navigatingRef } = guards;
  useEffect(() => {
    if (lockState !== "active") {
      return;
    }

    async function heartbeat() {
      if (completionPendingRef.current || navigatingRef.current) return;
      try {
        const response = await postControl({ ...identity(), operation: "heartbeat" });
        if (!completionPendingRef.current && !navigatingRef.current) applyControlResponse(response);
      } catch {
        if (!completionPendingRef.current && !navigatingRef.current) onHeartbeatFailed();
      }
    }

    const interval = window.setInterval(() => void heartbeat(), 30_000);
    const handleOnline = () => {
      void heartbeat();
      onConnectionRestored();
    };
    // A closing tab releases its lease so the test reopens at once elsewhere.
    // Reload keeps the tab's client ID and simply claims the lease back.
    const handlePageHide = () => {
      if (completionPendingRef.current) return;
      void postControl({ ...identity(), operation: "release" }, true).catch(() => undefined);
    };
    // A tab restored from the back/forward cache renews its released lease (or
    // learns that another tab has taken it).
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void heartbeat();
    };
    window.addEventListener("offline", onConnectionLost);
    window.addEventListener("online", handleOnline);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      clearInterval(interval);
      window.removeEventListener("offline", onConnectionLost);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [applyControlResponse, completionPendingRef, identity, lockState, navigatingRef, onConnectionLost, onConnectionRestored, onHeartbeatFailed]);
}
