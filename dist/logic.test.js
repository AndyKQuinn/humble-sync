import { test } from "node:test";
import assert from "node:assert/strict";
import { isOfferedByDefault, folderFor } from "./downloads.js";
import { applyBatchResults, nextBatch } from "./steam.js";
import { openDb, upsertItem, unredeemedKeys, setKeyState } from "./db.js";
test("file-type filter offers the listed types only", () => {
    assert.equal(isOfferedByDefault("CBZ"), true);
    assert.equal(isOfferedByDefault("mp3"), true);
    assert.equal(isOfferedByDefault("exe"), false);
});
test("folders map by type", () => {
    assert.equal(folderFor("flac"), "Audio");
    assert.equal(folderFor("mkv"), "Video");
    assert.equal(folderFor("cbr"), "Comics");
    assert.equal(folderFor("msi"), "Games");
    assert.equal(folderFor("zip"), "Other");
});
test("batches are at most 15 keys", () => {
    const keys = Array.from({ length: 20 }, (_, i) => "K" + i);
    assert.equal(nextBatch(keys).length, 15);
});
test("throttle stops the batch and leaves the rest pending", () => {
    const batch = Array.from({ length: 15 }, (_, i) => "K" + i);
    const results = [...Array(9).fill("redeemed"), "throttled"];
    const out = applyBatchResults(batch, [...results]);
    assert.equal(out.stoppedForThrottle, true);
    assert.equal(out.states["K8"], "redeemed");
    assert.equal(out.states["K9"], "pending");
    assert.equal(out.states["K14"], "pending");
    assert.equal(Object.values(out.states).filter(s => s === "redeemed").length, 9);
    assert.equal(Object.values(out.states).filter(s => s === "pending").length, 6);
});
test("invalid keys are marked failed, not retried in the same batch", () => {
    const out = applyBatchResults(["A", "B"], ["invalid", "redeemed"]);
    assert.equal(out.states["A"], "failed");
    assert.equal(out.states["B"], "redeemed");
    assert.equal(out.stoppedForThrottle, false);
});
test("unredeemed list keeps duplicate copies as separate rows", () => {
    const db = openDb(":memory:");
    db.prepare("INSERT INTO orders (order_key, synced_at) VALUES ('o1', 'now')").run();
    upsertItem(db, { id: "i1", orderKey: "o1", title: "Game X", publisher: "P", itemType: "game", fileType: "", steamKey: "KEY-1" });
    upsertItem(db, { id: "i2", orderKey: "o1", title: "Game X", publisher: "P", itemType: "game", fileType: "", steamKey: "KEY-2" });
    upsertItem(db, { id: "i3", orderKey: "o1", title: "Game Y", publisher: "P", itemType: "game", fileType: "", steamKey: "KEY-3" });
    setKeyState(db, "i3", "redeemed");
    const rows = unredeemedKeys(db);
    assert.deepEqual(rows.map(r => r.id), ["i1", "i2"]);
});
