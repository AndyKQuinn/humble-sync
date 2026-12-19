import type { DatabaseSync } from "node:sqlite";
import type { Page } from "playwright";
import type { AuditWriter } from "./audit.js";
import { upsertItem, upsertOrder, type ItemRow } from "./db.js";
import { isLoginOpen, launchProfile } from "./login.js";
import { dataDir } from "./paths.js";
import { SessionExpiredError, extOf, loadCookieHeader, type SyncSummary } from "./humble.js";
import { fetchContentFiles, type ContentFile } from "./humble-content.js";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Humble's old order API (/api/v1/user/order) no longer exists. The library page now loads your items
 * through a page-internal request (a Next.js server action). This opens the saved Humble login in a hidden
 * browser, lets the page make that request itself, and reads the answer. Steam key values and download
 * links are NOT in this listing (keys are null until revealed), so this catalogs titles and bundles only.
 */

const LIBRARY_URL = "https://www.humblebundle.com/home/library";

export interface LibraryEntry {
  id: string;
  title: string;
  subTitle: string;
  type: string;
  entitlements?: { keys?: unknown[]; downloads?: unknown[] };
}

export interface LibraryPage {
  results: LibraryEntry[];
  totalPages: number;
}

const str = (x: unknown): string => (typeof x === "string" ? x : "");

/** Reads the "1:{...}" line of a server-action response. Returns null if it is not a library listing. */
export function parseLibraryResponse(text: string): LibraryPage | null {
  for (const line of text.split("\n")) {
    if (!/^\d+:\{/.test(line)) continue;
    try {
      const j = JSON.parse(line.slice(line.indexOf(":") + 1));
      if (Array.isArray(j?.results) && j?.pagination) {
        return { results: j.results as LibraryEntry[], totalPages: Number(j.pagination.totalPages) || 1 };
      }
    } catch {
      // not JSON, keep looking
    }
  }
  return null;
}

export interface ParsedLibrary {
  /** bundle name -> its order row */
  bundles: Map<string, string>;
  items: ItemRow[];
  steamKeyEntries: number;
}

/** Turns library entries into catalog rows. The bundle is the entry's subTitle. */
export function parseLibrary(entries: LibraryEntry[]): ParsedLibrary {
  const bundles = new Map<string, string>();
  const items: ItemRow[] = [];
  let steamKeyEntries = 0;
  for (const e of entries) {
    const id = str(e?.id);
    if (!id) continue;
    const bundle = str(e.subTitle) || "Unknown bundle";
    const orderKey = "bundle:" + bundle;
    bundles.set(orderKey, bundle);
    const type = str(e.type);
    if (type === "steam") steamKeyEntries++;
    items.push({
      id, orderKey, title: str(e.title) || "Untitled", publisher: "",
      itemType: type === "steam" ? "steam" : type === "download_drm_free" ? "download" : type || "other",
      fileType: "",
    });
  }
  return { bundles, items, steamKeyEntries };
}

/** Collects every library page by watching the page's own requests, then replaying them for later pages. */
export async function fetchLibraryEntries(): Promise<LibraryEntry[]> {
  if (isLoginOpen("humble")) throw new Error("Close the Humble login window (click Done logging in) before syncing.");
  const profile = join(dataDir(), "profiles", "humble");
  mkdirSync(profile, { recursive: true, mode: 0o700 });
  const context = await launchProfile(profile, true);
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    let first: { page: LibraryPage; headers: Record<string, string>; form: string } | null = null;
    page.on("response", async (r) => {
      try {
        if (first || r.request().method() !== "POST" || !r.url().includes("/home/library")) return;
        const parsed = parseLibraryResponse(await r.text());
        if (parsed && parsed.results.length > 0) {
          const h = r.request().headers();
          first = { page: parsed, headers: { "next-action": h["next-action"], "next-router-state-tree": h["next-router-state-tree"] }, form: r.request().postData() ?? "" };
        }
      } catch {
        // response body unavailable, ignore
      }
    });
    await page.goto(LIBRARY_URL, { waitUntil: "networkidle", timeout: 60000 });
    if (!page.url().includes("/home/library")) {
      throw new SessionExpiredError("Humble did not accept the saved login. Click Connect Humble and log in again.");
    }
    await page.waitForTimeout(1500);
    const got = first as { page: LibraryPage; headers: Record<string, string>; form: string } | null;
    if (!got) return [];
    const all = [...got.page.results];
    for (let n = 2; n <= got.page.totalPages; n++) all.push(...(await replayPage(page, got, n)));
    return all;
  } finally {
    await context.close();
  }
}

export async function replayPage(page: Page, got: { headers: Record<string, string>; form: string }, n: number): Promise<LibraryEntry[]> {
  const text = await page.evaluate(async ({ headers, form, n }) => {
    const boundary = /^--(\S+)/.exec(form)?.[1] ?? "";
    const parts = form.split("--" + boundary).filter((p) => p.includes("name="));
    const fd = new FormData();
    for (const p of parts) {
      const m = /name="([^"]+)"\r?\n\r?\n([\s\S]*?)\r?\n$/.exec(p.replace(/--\s*$/, ""));
      if (!m) continue;
      fd.append(m[1], m[1] === "_1_page" ? String(n) : m[2]);
    }
    const res = await fetch(location.pathname, { method: "POST", headers, body: fd });
    return res.text();
  }, { headers: got.headers, form: got.form, n });
  return parseLibraryResponse(text)?.results ?? [];
}

export interface LibraryData {
  entries: LibraryEntry[];
  /** entry id -> its files, for entries whose item page could be read */
  files: Map<string, ContentFile[]>;
  /** how many item pages could not be read */
  pageFailures: number;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The listing, plus each downloadable entry's file list from its item page (read-only). */
export async function fetchLibraryData(): Promise<LibraryData> {
  const entries = await fetchLibraryEntries();
  const files = new Map<string, ContentFile[]>();
  let pageFailures = 0;
  const cookie = loadCookieHeader();
  for (const e of entries) {
    if (e.type !== "download_drm_free") continue;
    try {
      files.set(e.id, await fetchContentFiles(e.id, cookie));
    } catch (err) {
      if (err instanceof Error && /did not accept/.test(err.message)) throw new SessionExpiredError(err.message);
      pageFailures++;
    }
    await wait(300);
  }
  return { entries, files, pageFailures };
}

/** Writes the library into the catalog. Safe to run again: existing items are updated, not duplicated. */
export function saveLibrary(db: DatabaseSync, audit: AuditWriter, entries: LibraryEntry[], files: Map<string, ContentFile[]> = new Map()): SyncSummary {
  const parsed = parseLibrary(entries);
  const now = new Date().toISOString();
  let fileCount = 0;
  db.exec("BEGIN");
  try {
    for (const [orderKey, name] of parsed.bundles) upsertOrder(db, orderKey, now, name);
    for (const item of parsed.items) {
      const found = files.get(item.id) ?? [];
      if (found.length === 0) {
        upsertItem(db, item);
        audit.write({ eventType: "catalog item seen", itemId: item.id, title: item.title, itemType: item.itemType, result: "success" });
        continue;
      }
      // One catalog row per file, and drop the placeholder row an earlier sync made for this entry.
      db.prepare("DELETE FROM items WHERE id = ?").run(item.id);
      for (const f of found) {
        const fileItem: ItemRow = { ...item, id: item.id + ":" + f.filename, filename: f.filename, fileType: extOf(f.filename), size: f.size };
        upsertItem(db, fileItem);
        fileCount++;
        audit.write({ eventType: "catalog item seen", itemId: fileItem.id, title: item.title, itemType: item.itemType, result: "success", message: f.label + " " + f.size + " bytes" });
      }
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return { orders: parsed.bundles.size, items: parsed.items.length, skipped: 0, steamKeyEntries: parsed.steamKeyEntries, files: fileCount };
}

export async function syncHumbleLibrary(db: DatabaseSync, audit: AuditWriter, fetchData: () => Promise<LibraryData> = fetchLibraryData): Promise<SyncSummary> {
  const none = { orders: 0, items: 0, skipped: 0, steamKeyEntries: 0 };
  let data: LibraryData;
  try {
    data = await fetchData();
  } catch (e) {
    return { ...none, problem: e instanceof Error ? e.message : String(e) };
  }
  if (data.entries.length === 0) {
    return { ...none, problem: "Humble's library came back empty. Check that Connect Humble is logged in to the account that owns your games." };
  }
  const summary = saveLibrary(db, audit, data.entries, data.files);
  if (data.pageFailures > 0) summary.problem = data.pageFailures + " item page(s) could not be read, so their files are missing. Run Sync library again.";
  return summary;
}
