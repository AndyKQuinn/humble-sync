import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { CsvAuditWriter, maskKey } from "./audit.js";
import { isOfferedByDefault } from "./downloads.js";
import { auditLogPath, downloadsDir } from "./paths.js";
import { runQueue, isComplete, targetPath } from "./queue.js";
import { allItems, clearCatalog, pendingKeyRows, setKeyState, upsertItem, upsertOrder } from "./db.js";
import { applyBatchResults, BATCH_SIZE, type KeyResult } from "./steam.js";

/** Fake library: three orders, games with Steam keys (one duplicated), ebooks, comics, audio, video. */
const ORDERS = ["demo-order-1", "demo-order-2", "demo-order-3"];
const BUNDLE_NAMES: Record<string, string> = {
  "demo-order-1": "Starfall & Friends Bundle",
  "demo-order-2": "Harbor Sounds & Lanterns Bundle",
  "demo-order-3": "Pocket Comics & Gadgets Bundle",
};

interface Fixture {
  id: string; order: string; title: string; publisher: string;
  itemType: string; fileType: string; filename: string; size: number; steamKey?: string;
}

const FIXTURES: Fixture[] = [
  { id: "g1", order: ORDERS[0], title: "Starfall Tactics", publisher: "Nebula Forge", itemType: "game", fileType: "", filename: "", size: 0, steamKey: "AB12C-DE34F-GH56I-JK78L" },
  { id: "g2", order: ORDERS[0], title: "Starfall Tactics", publisher: "Nebula Forge", itemType: "game", fileType: "", filename: "", size: 0, steamKey: "MN90O-PQ12R-ST34U-VW56X" },
  { id: "g3", order: ORDERS[0], title: "Rust Garden", publisher: "Pixel Orchard", itemType: "game", fileType: "", filename: "", size: 0, steamKey: "YZ78A-BC90D-EF12G-HI34J" },
  { id: "g4", order: ORDERS[1], title: "Lantern Keep", publisher: "Warm Lamp Studio", itemType: "game", fileType: "", filename: "", size: 0, steamKey: "KL56M-NO78P-QR90S-TU12V" },
  { id: "g5", order: ORDERS[1], title: "Glass Harbor", publisher: "Tidewater Games", itemType: "game", fileType: "", filename: "", size: 0, steamKey: "WX34Y-ZA56B-CD78E-FG90H" },
  { id: "g6", order: ORDERS[2], title: "Moss & Iron", publisher: "Small Hinge", itemType: "game", fileType: "", filename: "", size: 0, steamKey: "JK12L-MN34O-PQ56R-ST78U" },
  { id: "g7", order: ORDERS[2], title: "Paper Comet", publisher: "Tallow Labs", itemType: "game", fileType: "", filename: "", size: 0, steamKey: "VW90X-YZ12A-BC34D-EF56G" },
  { id: "g8", order: ORDERS[2], title: "Quiet Engine", publisher: "Grit & Gear", itemType: "game", fileType: "", filename: "", size: 0, steamKey: "HI78J-KL90M-NO12P-QR34S" },
  { id: "g9", order: ORDERS[1], title: "Ferrous Dawn", publisher: "Anvil Works", itemType: "game", fileType: "", filename: "", size: 0, steamKey: "TU56V-WX78Y-ZA90B-CD12E" },
  { id: "g10", order: ORDERS[0], title: "Ember Chess", publisher: "Board Hearth", itemType: "game", fileType: "", filename: "", size: 0, steamKey: "FG34H-IJ56K-LM78N-OP90Q" },
  { id: "g11", order: ORDERS[2], title: "Ember Chess", publisher: "Board Hearth", itemType: "game", fileType: "", filename: "", size: 0, steamKey: "RS12T-UV34W-XY56Z-AB78C" },
  { id: "g12", order: ORDERS[1], title: "Pocket Railway", publisher: "Little Loop", itemType: "game", fileType: "", filename: "", size: 0, steamKey: "DE90F-GH12I-JK34L-MN56O" },
  { id: "i1", order: ORDERS[0], title: "Installer: Starfall Tactics", publisher: "Nebula Forge", itemType: "game", fileType: "exe", filename: "Starfall-Setup.exe", size: 4096 },
  { id: "i2", order: ORDERS[1], title: "Installer: Glass Harbor", publisher: "Tidewater Games", itemType: "game", fileType: "exe", filename: "GlassHarbor-Setup.exe", size: 4096 },
  { id: "b1", order: ORDERS[0], title: "The Field Guide to Small Machines", publisher: "Open Shelf Press", itemType: "ebook", fileType: "pdf", filename: "Field-Guide.pdf", size: 3072 },
  { id: "b2", order: ORDERS[1], title: "Salt and Signal", publisher: "Open Shelf Press", itemType: "ebook", fileType: "epub", filename: "Salt-and-Signal.epub", size: 2048 },
  { id: "c1", order: ORDERS[2], title: "Comet Kids, Vol. 1", publisher: "Brightline Comics", itemType: "comic", fileType: "cbz", filename: "Comet-Kids-01.cbz", size: 6144 },
  { id: "c2", order: ORDERS[2], title: "Comet Kids, Vol. 2", publisher: "Brightline Comics", itemType: "comic", fileType: "cbz", filename: "Comet-Kids-02.cbz", size: 6144 },
  { id: "a1", order: ORDERS[1], title: "Lo-Fi Harbor Soundtrack", publisher: "Tidewater Games", itemType: "audio", fileType: "mp3", filename: "Harbor-OST-01.mp3", size: 5120 },
  { id: "a2", order: ORDERS[1], title: "Lo-Fi Harbor Soundtrack (Lossless)", publisher: "Tidewater Games", itemType: "audio", fileType: "flac", filename: "Harbor-OST-01.flac", size: 5120 },
  { id: "v1", order: ORDERS[0], title: "Making Starfall: Documentary", publisher: "Nebula Forge", itemType: "video", fileType: "mp4", filename: "Making-Starfall.mp4", size: 8192 },
];

/** Steam keys the fake store rejects. */
const INVALID_KEYS = new Set(["RS12T-UV34W-XY56Z-AB78C"]);
/** Fake Steam throttles after this many successful redemptions in one batch. */
const THROTTLE_AFTER = 9;

export function demoSync(db: DatabaseSync, audit: CsvAuditWriter): { orders: number; items: number } {
  const now = new Date().toISOString();
  for (const order of ORDERS) upsertOrder(db, order, now, BUNDLE_NAMES[order]);
  for (const f of FIXTURES) {
    upsertItem(db, {
      id: f.id, orderKey: f.order, title: f.title, publisher: f.publisher, itemType: f.itemType,
      fileType: f.fileType, steamKey: f.steamKey, filename: f.filename, size: f.size,
    });
    audit.write({ eventType: "catalog item seen", itemId: f.id, title: f.title, publisher: f.publisher, itemType: f.itemType, result: "success" });
  }
  return { orders: ORDERS.length, items: FIXTURES.length };
}

export function demoRedeemBatch(db: DatabaseSync, audit: CsvAuditWriter): { message: string; redeemed: number; failed: number; pending: number } {
  const rows = pendingKeyRows(db, BATCH_SIZE);
  if (rows.length === 0) return { message: "No pending keys to redeem.", redeemed: 0, failed: 0, pending: 0 };

  const batchId = "demo-" + new Date().toISOString().replace(/[:.]/g, "-");
  let successes = 0;
  const results: KeyResult[] = rows.map((r) => {
    if (INVALID_KEYS.has(r.steamKey)) return "invalid";
    if (successes >= THROTTLE_AFTER) return "throttled";
    successes++;
    return "redeemed";
  });
  const keys = rows.map((r) => r.steamKey);
  const outcome = applyBatchResults(keys, results);

  rows.forEach((row) => {
    const state = outcome.states[row.steamKey];
    setKeyState(db, row.id, state);
    const eventType = state === "redeemed" ? "key redeemed" : state === "failed" ? "key failed" : "key pending";
    audit.write({
      eventType, itemId: row.id, title: row.title, key: row.steamKey, batchId,
      result: state === "redeemed" ? "success" : state === "failed" ? "invalid" : "not attempted",
    });
  });
  if (outcome.stoppedForThrottle) {
    audit.write({ eventType: "steam throttled", batchId, result: "stopped", message: "Remaining keys stay pending; wait before the next batch." });
  }
  const count = (s: string) => Object.values(outcome.states).filter((v) => v === s).length;
  return { message: outcome.stoppedForThrottle ? "Steam asked for a short wait. The remaining keys stay pending." : "Batch finished.", redeemed: count("redeemed"), failed: count("failed"), pending: count("pending") };
}

interface DownloadTarget { id: string; title: string; fileType: string; filename: string; size: number; path: string }

function targetsFor(db: DatabaseSync, onlyId?: string): DownloadTarget[] {
  const root = downloadsDir();
  return allItems(db)
    .filter((i) => i.filename !== "" && (onlyId ? i.id === onlyId : isOfferedByDefault(i.fileType)))
    .map((i) => ({ id: i.id, title: i.title, fileType: i.fileType, filename: i.filename, size: i.size, path: targetPath(root, i.fileType, i.filename) }));
}

/** Downloads offered items (or one item when onlyId is given, the per-item override). Skips files already complete. */
export async function demoDownload(db: DatabaseSync, audit: CsvAuditWriter, onlyId?: string): Promise<{ downloaded: number; skipped: number; failed: number }> {
  const targets = targetsFor(db, onlyId);
  const todo: DownloadTarget[] = [];
  let skipped = 0;
  for (const t of targets) {
    if (isComplete(t.path, t.size)) {
      skipped++;
      audit.write({ eventType: "download skipped", itemId: t.id, title: t.title, path: t.path, result: "already complete" });
    } else {
      todo.push(t);
    }
  }
  const results = await runQueue(todo, async (t) => {
    audit.write({ eventType: "download started", itemId: t.id, title: t.title, path: t.path });
    mkdirSync(dirname(t.path), { recursive: true, mode: 0o700 });
    writeFileSync(t.path, "x".repeat(t.size));
    audit.write({ eventType: "download completed", itemId: t.id, title: t.title, path: t.path, result: "success" });
  }, { concurrency: 2, attempts: 2 });
  let failed = 0;
  for (const r of results) {
    if (!r.ok) {
      failed++;
      audit.write({ eventType: "download failed", itemId: r.item.id, title: r.item.title, path: r.item.path, result: "failed", message: r.error ?? "" });
    }
  }
  return { downloaded: results.length - failed, skipped, failed };
}

/** Clears the demo catalog, audit log, and downloaded files. Refuses to run outside demo mode. */
export function demoReset(db: DatabaseSync): void {
  clearCatalog(db);
  rmSync(auditLogPath(), { force: true });
  rmSync(downloadsDir(), { recursive: true, force: true });
}

export { maskKey };
