import { reportClientOperation } from "@/lib/observability/client-performance";
import type { ClientPerformanceOperation } from "@/lib/observability/performance-core";

export type ControlResponse =
  | {
      answerIsCorrect?: boolean | null;
      deadlineAt: string | null;
      incorrectFeedback?: string | null;
      savedAt?: string;
      status: "active";
    }
  | { retryAfterSeconds: number; status: "blocked" }
  | { redirectTo: string; status: "redirect" };

export const DEVICE_STORAGE_KEY = "talvia_assessment_device_id";
const CONTROL_PERFORMANCE_OPERATIONS: Partial<Record<string, ClientPerformanceOperation>> = {
  autosave: "assessment.autosave",
  claim: "assessment.claim",
  complete: "assessment.complete",
  event: "assessment.event",
  expire: "assessment.expire",
  heartbeat: "assessment.heartbeat",
};

export function createId() {
  return crypto.randomUUID();
}

export function storedId(storage: Storage, key: string) {
  try {
    const current = storage.getItem(key);
    if (current) {
      return current;
    }
    const created = createId();
    storage.setItem(key, created);
    return created;
  } catch {
    return createId();
  }
}

export async function postControl(
  body: Record<string, unknown>,
  keepalive = false,
): Promise<ControlResponse> {
  const metricOperation =
    typeof body.operation === "string"
      ? CONTROL_PERFORMANCE_OPERATIONS[body.operation]
      : undefined;
  const startedAt = performance.now();

  try {
    const response = await fetch("/api/assessment/session-control", {
      body: JSON.stringify(body),
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      keepalive,
      method: "POST",
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: unknown } | null;
      throw new Error(
        typeof payload?.error === "string" ? payload.error : "Не удалось обновить состояние теста.",
      );
    }

    const result = (await response.json()) as ControlResponse;
    if (metricOperation) {
      reportClientOperation(metricOperation, performance.now() - startedAt, "success");
    }
    return result;
  } catch (error) {
    if (metricOperation) {
      reportClientOperation(metricOperation, performance.now() - startedAt, "failure");
    }
    throw error;
  }
}
