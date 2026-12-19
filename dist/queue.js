import { statSync } from "node:fs";
import { basename, join } from "node:path";
import { folderFor } from "./downloads.js";
/**
 * Runs `worker` over `items` with a fixed number of parallel workers.
 * Each item gets up to `attempts` tries; after that it is marked failed and the queue moves on.
 */
export async function runQueue(items, worker, opts = {}) {
    const concurrency = Math.max(1, opts.concurrency ?? 3);
    const attempts = Math.max(1, opts.attempts ?? 3);
    const results = [];
    let next = 0;
    async function lane() {
        while (next < items.length) {
            const item = items[next++];
            let lastError;
            let ok = false;
            for (let i = 0; i < attempts && !ok; i++) {
                try {
                    await worker(item);
                    ok = true;
                }
                catch (err) {
                    lastError = err instanceof Error ? err.message : String(err);
                }
            }
            results.push(ok ? { item, ok } : { item, ok, error: lastError });
        }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => lane()));
    return results;
}
/** True when the file already exists with the expected size (task 5.4). */
export function isComplete(path, expectedSize) {
    try {
        return statSync(path).size === expectedSize;
    }
    catch {
        return false;
    }
}
/** Where a download is saved: <chosen folder>/<Games|Audio|Video|Comics|Other>/<filename> (task 5.3). */
export function targetPath(downloadRoot, fileType, filename) {
    // Humble file names can include a folder (e.g. "studio/game.zip"). Keep only the last part so nothing is written outside the folder.
    const name = basename(filename);
    return join(downloadRoot, folderFor(fileType), name === ".." || name === "." || name === "" ? "_" : name);
}
