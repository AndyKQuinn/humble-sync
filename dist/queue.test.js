import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runQueue, isComplete, targetPath } from "./queue.js";
test("queue never runs more than the concurrency limit at once", async () => {
    let running = 0, peak = 0;
    const items = Array.from({ length: 10 }, (_, i) => i);
    await runQueue(items, async () => {
        running++;
        peak = Math.max(peak, running);
        await new Promise(r => setTimeout(r, 5));
        running--;
    }, { concurrency: 3 });
    assert.equal(peak, 3);
});
test("failed item is retried then marked failed, and the queue continues", async () => {
    const calls = {};
    const results = await runQueue(["bad", "good"], async (item) => {
        calls[item] = (calls[item] ?? 0) + 1;
        if (item === "bad")
            throw new Error("boom");
    }, { concurrency: 1, attempts: 3 });
    assert.equal(calls["bad"], 3);
    assert.equal(calls["good"], 1);
    const bad = results.find(r => r.item === "bad");
    assert.equal(bad?.ok, false);
    assert.equal(bad?.error, "boom");
    assert.equal(results.find(r => r.item === "good")?.ok, true);
});
test("isComplete checks size; targetPath sorts by type", () => {
    const dir = mkdtempSync(join(tmpdir(), "hs-dl-"));
    const f = join(dir, "book.pdf");
    writeFileSync(f, "12345");
    assert.equal(isComplete(f, 5), true);
    assert.equal(isComplete(f, 6), false);
    assert.equal(isComplete(join(dir, "missing.pdf"), 5), false);
    assert.equal(targetPath("/dl", "mp3", "song.mp3"), "/dl/Audio/song.mp3");
});
