export const BATCH_SIZE = 15;

export type KeyState = "none" | "pending" | "redeemed" | "failed";

/** Steam's response for one key entered in a batch. */
export type KeyResult = "redeemed" | "invalid" | "already_used" | "throttled";

/** Takes the next batch of pending keys (task 4.2 batch size). */
export function nextBatch(pending: string[], size: number = BATCH_SIZE): string[] {
  return pending.slice(0, size);
}

export interface BatchOutcome {
  states: Record<string, KeyState>;
  stoppedForThrottle: boolean;
}

/**
 * Applies Steam's results to one batch (tasks 4.4 and the no-retry rule).
 * Stops at the first throttle message: that key and every key after it stay pending.
 * Invalid or already-used keys are marked failed and are not retried in this run.
 */
export function applyBatchResults(batch: string[], results: KeyResult[]): BatchOutcome {
  const states: Record<string, KeyState> = {};
  let stoppedForThrottle = false;
  batch.forEach((key, i) => {
    const r = results[i];
    if (stoppedForThrottle || r === undefined || r === "throttled") {
      if (r === "throttled") stoppedForThrottle = true;
      states[key] = "pending";
    } else if (r === "redeemed") {
      states[key] = "redeemed";
    } else {
      states[key] = "failed";
    }
  });
  return { states, stoppedForThrottle };
}
