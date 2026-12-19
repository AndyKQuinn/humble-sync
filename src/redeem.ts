import type { DatabaseSync } from "node:sqlite";
import type { AuditWriter } from "./audit.js";
import { maskKey } from "./audit.js";
import { pendingKeyRows, setKeyState } from "./db.js";
import { applyBatchResults, BATCH_SIZE, type KeyResult } from "./steam.js";

/** One key at a time in the logged-in Steam window. "unknown" means Steam showed something we could not read. */
export interface KeyRedeemer {
  redeemOne(key: string): Promise<KeyResult | "unknown">;
  close(): Promise<void>;
}

export interface BatchReport {
  batchId: string;
  message: string;
  redeemed: number;
  failed: number;
  pending: number;
  stopped: boolean;
}

/**
 * Runs one confirmed batch. Keys are tried in order. The first throttle or unreadable
 * response stops the batch; that key and the rest stay pending. Failed keys are not retried here.
 */
export async function runRedeemBatch(db: DatabaseSync, audit: AuditWriter, redeemer: KeyRedeemer): Promise<BatchReport> {
  const rows = pendingKeyRows(db, BATCH_SIZE);
  const batchId = "batch-" + new Date().toISOString().replace(/[:.]/g, "-");
  if (rows.length === 0) {
    return { batchId, message: "No pending keys to redeem.", redeemed: 0, failed: 0, pending: 0, stopped: false };
  }

  const results: KeyResult[] = [];
  let stopReason: string | undefined;
  for (const row of rows) {
    const r = await redeemer.redeemOne(row.steamKey);
    if (r === "unknown") {
      stopReason = "Steam showed a response the app could not read. Stopped; check the Steam window.";
      results.push("throttled"); // stop semantics: this key and the rest stay pending
      break;
    }
    results.push(r);
    if (r === "throttled") {
      stopReason = "Steam asked for a short wait. The remaining keys stay pending.";
      break;
    }
  }
  await redeemer.close();

  const outcome = applyBatchResults(rows.map((r) => r.steamKey), results);
  rows.forEach((row) => {
    const state = outcome.states[row.steamKey];
    setKeyState(db, row.id, state);
    audit.write({
      eventType: state === "redeemed" ? "key redeemed" : state === "failed" ? "key failed" : "key pending",
      itemId: row.id, title: row.title, key: row.steamKey, batchId,
      result: state === "redeemed" ? "success" : state === "failed" ? "invalid" : "not attempted",
    });
  });
  if (stopReason) audit.write({ eventType: "steam stopped", batchId, result: "stopped", message: stopReason });

  const count = (s: string) => Object.values(outcome.states).filter((v) => v === s).length;
  return {
    batchId,
    message: stopReason ?? "Batch finished.",
    redeemed: count("redeemed"),
    failed: count("failed"),
    pending: count("pending"),
    stopped: stopReason !== undefined,
  };
}

export { maskKey };
