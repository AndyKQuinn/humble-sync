import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { AuditWriter } from "./audit.js";
import type { Fetcher } from "./humble.js";
import type { StoredItem } from "./db.js";
import { targetPath, isComplete, runQueue } from "./queue.js";

export type FileFetch = (url: string, cookie: string) => Promise<Response>;

export const defaultFileFetch: FileFetch = (url, cookie) =>
  fetch(url, { headers: { cookie }, redirect: "manual" }).then((res) => {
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
    const url = findFileUrl(await getOrder(item.orderKey), item.filename);
    if (!url) throw new Error("Humble no longer lists this file");
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const part = path + ".part";
    const res = await fileFetch(url, cookie);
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
