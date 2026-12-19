import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { AuditWriter } from "./audit.js";
import { upsertItem, upsertOrder, type ItemRow } from "./db.js";
import { cookieFile } from "./login.js";
import { dataDir } from "./paths.js";

/**
 * Humble Bundle sync. The endpoints and field names come from unofficial community code
 * and have NOT been verified against a live account. Sync saves each order as it goes,
 * skips orders it already has, and writes a keys-only description of the response shape
 * to humble-sync-shape.json so the parser can be checked and fixed.
 */

const BASE = "https://www.humblebundle.com";

export class SessionExpiredError extends Error {}

export type Fetcher = (path: string) => Promise<unknown>;

export interface SyncSummary {
  orders: number;
  items: number;
  skipped: number;
  steamKeyEntries: number;
  /** files found on item pages (new library sync) */
  files?: number;
  problem?: string;
}

export function loadCookieHeader(): string {
  const path = cookieFile("humble");
  if (!existsSync(path)) throw new SessionExpiredError("Humble is not connected yet. Click Connect Humble first.");
  const cookies = JSON.parse(readFileSync(path, "utf8")) as { name: string; value: string }[];
  if (cookies.length === 0) throw new SessionExpiredError("No Humble login was saved. Click Connect Humble and log in again.");
  return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}

export function makeFetcher(cookie: string): Fetcher {
  return async (path) => {
    const res = await fetch(BASE + path, {
      headers: { cookie, accept: "application/json", "x-requested-with": "XMLHttpRequest" },
      redirect: "manual",
    });
    if (res.status === 401 || res.status === 403 || (res.status >= 300 && res.status < 400)) {
      throw new SessionExpiredError("Humble did not accept the saved login. Click Connect Humble and log in again.");
    }
    if (!res.ok) throw new Error(`Humble returned HTTP ${res.status} for ${path.split("?")[0]}`);
    if (!(res.headers.get("content-type") ?? "").includes("json")) {
      throw new SessionExpiredError("Humble returned a web page instead of data. Log in again.");
    }
    return res.json();
  };
}

const arr = (x: any): any[] => (Array.isArray(x) ? x : []);
const str = (x: any): string => (typeof x === "string" ? x : "");

export function filenameOf(url: string): string {
  const path = url.split("?")[0];
  const last = path.substring(path.lastIndexOf("/") + 1);
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

export function extOf(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot === -1 ? "" : filename.substring(dot + 1).toLowerCase();
}

export function itemTypeFor(fileType: string): string {
  if (["mp3", "flac", "ogg", "m4a", "wav"].includes(fileType)) return "audio";
  if (["mp4", "mkv", "avi", "webm"].includes(fileType)) return "video";
  if (["cbz", "cbr"].includes(fileType)) return "comic";
  if (["pdf", "epub", "mobi"].includes(fileType)) return "ebook";
  if (["exe", "msi", "dmg", "pkg", "zip"].includes(fileType)) return "game";
  return "other";
}

export interface ParsedOrder {
  bundle: string;
  items: ItemRow[];
  steamKeyEntries: number;
}

/** Turns one Humble order into catalog rows. Field names are unverified; see the module note. */
export function parseOrder(order: any, gamekey: string): ParsedOrder {
  const bundle = str(order?.product?.human_name) || gamekey;
  const items: ItemRow[] = [];
  for (const sp of arr(order?.subproducts)) {
    const title = str(sp?.human_name) || "Untitled";
    const machine = str(sp?.machine_name) || title;
    const publisher = str(sp?.developers?.[0]?.developer_name);
    let added = 0;
    for (const dl of arr(sp?.downloads)) {
      for (const f of arr(dl?.download_struct)) {
        const url = str(f?.url?.web);
        if (!url) continue;
        const filename = filenameOf(url);
        const fileType = extOf(filename);
        items.push({
          id: `${gamekey}:${machine}:${filename}`, orderKey: gamekey, title, publisher,
          itemType: itemTypeFor(fileType), fileType, filename, size: Number(f?.file_size) || 0,
        });
        added++;
      }
    }
    if (added === 0) {
      items.push({ id: `${gamekey}:${machine}:`, orderKey: gamekey, title, publisher, itemType: "other", fileType: "", filename: "", size: 0 });
    }
  }
  const steamKeyEntries = arr(order?.tpkd_dict?.all_tpkds).filter((t) => t?.key_type === "steam").length;
  return { bundle, items, steamKeyEntries };
}

/** Keys and value types only, never values, so the file is safe to share. */
function shapeOf(value: any, depth = 0): any {
  if (depth > 4) return "…";
  if (Array.isArray(value)) return value.length ? [shapeOf(value[0], depth + 1)] : [];
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shapeOf(v, depth + 1)]));
  }
  return typeof value;
}

function writeShapeOnce(order: unknown): void {
  const path = join(dataDir(), "humble-sync-shape.json");
  if (existsSync(path)) return;
  writeFileSync(path, JSON.stringify(shapeOf(order), null, 2), { mode: 0o600 });
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function syncHumble(
  db: DatabaseSync,
  audit: AuditWriter,
  fetcher: Fetcher,
  delayMs = 400,
): Promise<SyncSummary> {
  const summary: SyncSummary = { orders: 0, items: 0, skipped: 0, steamKeyEntries: 0 };

  let listing: unknown;
  try {
    listing = await fetcher("/api/v1/user/order");
  } catch (e) {
    return { ...summary, problem: msg(e) };
  }
  const gamekeys = arr(listing).map((o) => str(o?.gamekey)).filter(Boolean);
  if (gamekeys.length === 0) {
    return { ...summary, problem: "Humble returned no orders. If you just logged in, click Done logging in, then try again." };
  }

  const known = new Set((db.prepare("SELECT order_key FROM orders").all() as { order_key: string }[]).map((r) => r.order_key));
  for (const gk of gamekeys) {
    if (known.has(gk)) {
      summary.skipped++;
      continue;
    }
    let order: unknown;
    try {
      order = await fetcher(`/api/v1/order/${encodeURIComponent(gk)}?all_tpkds=true`);
    } catch (e) {
      const problem = e instanceof SessionExpiredError ? msg(e) : `Stopped at one order (${msg(e)}). Progress is saved; run Sync library again to continue.`;
      return { ...summary, problem };
    }
    writeShapeOnce(order);
    const parsed = parseOrder(order, gk);
    const now = new Date().toISOString();
    db.exec("BEGIN");
    try {
      upsertOrder(db, gk, now, parsed.bundle);
      for (const item of parsed.items) {
        upsertItem(db, item);
        audit.write({ eventType: "catalog item seen", itemId: item.id, title: item.title, publisher: item.publisher, itemType: item.itemType, result: "success" });
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    summary.orders++;
    summary.items += parsed.items.length;
    summary.steamKeyEntries += parsed.steamKeyEntries;
    await sleep(delayMs);
  }
  return summary;
}
