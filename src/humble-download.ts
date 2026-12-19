import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { AuditWriter } from "./audit.js";
import type { Fetcher } from "./humble.js";
import type { StoredItem } from "./db.js";
import { fetchContentFiles, type ContentFile } from "./humble-content.js";
import { targetPath, isComplete, runQueue } from "./queue.js";

export type FileFetch = (url: string, cookie: string) => Promise<Response>;

export const defaultFileFetch: FileFetch = (url, cookie) =>
  // Signed links need no login. With an empty cookie none is sent, so Humble cookies never go to the file host.
  fetch(url, { headers: cookie ? { cookie } : {}, redirect: cookie ? "manual" : "follow" }).then((res) => {
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    return res;
  });

/** Finds a fresh signed link for one file by re-reading its order. Links expire, so this runs at download time. */
export function findFileUrl(order: any, filename: string): string | undefined {
  for (const sp of Array.isArray(order?.subproducts) ? order.subproducts : []) {
    for (const dl of Array.isArray(sp?.downloads) ? sp.downloads : []) {
      for (const f of Array.isArray(dl?.download_struct) ? dl.download_struct : []) {
        const url: string | undefined = f?.url?.web;
        if (url && decodeURIComponent(url.split("?")[0].split("/").pop() ?? "") === filename) return url;
      }
    }
  }
  return undefined;
}

export type UrlResolver = (item: StoredItem) => Promise<string | undefined>;

/** Resolves signed links by reading each item's page once (the new library). Links expire, so this runs at download time. */
export function makeContentResolver(
  cookie: string,
  read: (entryId: string, cookie: string) => Promise<ContentFile[]> = fetchContentFiles,
  /** Asks Humble to create the signed links (see humble-primer.ts) when the page has none yet. */
  prime?: (entryId: string) => Promise<void>,
): UrlResolver {
  const pages = new Map<string, Promise<ContentFile[]>>();
  async function load(entryId: string): Promise<ContentFile[]> {
    let files = await read(entryId, cookie);
    if (prime && files.some((f) => !f.url)) {
      await prime(entryId);
      files = await read(entryId, cookie);
    }
    return files;
  }
  return async (item) => {
    const entryId = item.id.split(":")[0];
    if (!pages.has(entryId)) pages.set(entryId, load(entryId));
    return (await pages.get(entryId)!).find((f) => f.filename === item.filename)?.url;
  };
}

/** Old order-API flow, kept for the tests and any order-shaped data. */
export async function downloadItems(
  items: StoredItem[],
  root: string,
  audit: AuditWriter,
  fetcher: Fetcher,
  cookie: string,
  fileFetch: FileFetch = defaultFileFetch,
): Promise<{ downloaded: number; skipped: number; failed: number }> {
  const orderCache = new Map<string, Promise<any>>();
  const getOrder = (gk: string) => {
    if (!orderCache.has(gk)) orderCache.set(gk, fetcher(`/api/v1/order/${encodeURIComponent(gk)}?all_tpkds=true`));
    return orderCache.get(gk)!;
  };
  return downloadItemsWith(items, root, audit, async (item) => findFileUrl(await getOrder(item.orderKey), item.filename), cookie, fileFetch);
}

export async function downloadItemsWith(
  items: StoredItem[],
  root: string,
  audit: AuditWriter,
  resolveUrl: UrlResolver,
  fileCookie: string,
  fileFetch: FileFetch = defaultFileFetch,
): Promise<{ downloaded: number; skipped: number; failed: number }> {
  let skipped = 0;
  const todo: { item: StoredItem; path: string }[] = [];
  for (const item of items) {
    const path = targetPath(root, item.fileType, item.filename);
    if (isComplete(path, item.size)) {
      skipped++;
      audit.write({ eventType: "download skipped", itemId: item.id, title: item.title, path, result: "already complete" });
    } else {
      todo.push({ item, path });
    }
  }

  const results = await runQueue(todo, async ({ item, path }) => {
    audit.write({ eventType: "download started", itemId: item.id, title: item.title, path });
    const url = await resolveUrl(item);
    if (!url) throw new Error("Humble no longer lists this file");
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const part = path + ".part";
    const res = await fileFetch(url, fileCookie);
    try {
      await pipeline(Readable.fromWeb(res.body as any), createWriteStream(part));
      if (item.size > 0 && statSync(part).size !== item.size) throw new Error("file size does not match Humble's listing");
      renameSync(part, path);
    } catch (e) {
      if (existsSync(part)) rmSync(part, { force: true });
      throw e;
    }
    audit.write({ eventType: "download completed", itemId: item.id, title: item.title, path, result: "success" });
  }, { concurrency: 2, attempts: 2 });

  let failed = 0;
  for (const r of results) {
    if (!r.ok) {
      failed++;
      audit.write({ eventType: "download failed", itemId: r.item.item.id, title: r.item.item.title, path: r.item.path, result: "failed", message: r.error ?? "" });
    }
  }
  return { downloaded: results.length - failed, skipped, failed };
}
