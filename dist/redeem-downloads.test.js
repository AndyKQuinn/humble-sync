import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
process.env.HUMBLE_SORT_DATA_DIR = mkdtempSync(join(tmpdir(), "hs-rd-"));
delete process.env.HUMBLE_SORT_DEMO;
const { openDb, upsertOrder, upsertItem, allItems } = await import("./db.js");
const { CsvAuditWriter } = await import("./audit.js");
const { auditLogPath } = await import("./paths.js");
const { runRedeemBatch } = await import("./redeem.js");
const { classifySteamText } = await import("./steam-redeemer.js");
const { downloadItems, downloadItemsWith, findFileUrl, makeContentResolver } = await import("./humble-download.js");
function seededDb(n) {
    const db = openDb(":memory:");
    upsertOrder(db, "o1", "now", "Test Bundle");
    for (let i = 0; i < n; i++) {
        upsertItem(db, { id: "g" + i, orderKey: "o1", title: "Game " + String(i).padStart(2, "0"), publisher: "", itemType: "game", fileType: "", steamKey: "KEY" + i + "-AAAA-BBBB-CCC" + i });
    }
    return db;
}
const fakeRedeemer = (answers) => {
    let i = 0;
    return { calls: [], closed: false,
        async redeemOne(key) { this.calls.push(key); return answers[i++]; },
        async close() { this.closed = true; } };
};
test("batch stops at throttle; later keys stay pending and are not tried", async () => {
    const db = seededDb(5);
    const audit = new CsvAuditWriter(auditLogPath());
    const r = fakeRedeemer(["redeemed", "redeemed", "throttled"]);
    const rep = await runRedeemBatch(db, audit, r);
    assert.equal(r.calls.length, 3);
    assert.equal(rep.redeemed, 2);
    assert.equal(rep.pending, 3);
    assert.equal(rep.stopped, true);
    assert.equal(r.closed, true);
});
test("invalid key is marked failed and not retried in the same batch", async () => {
    const db = seededDb(2);
    const r = fakeRedeemer(["invalid", "redeemed"]);
    const rep = await runRedeemBatch(db, new CsvAuditWriter(auditLogPath()), r);
    assert.equal(rep.failed, 1);
    assert.equal(rep.redeemed, 1);
    assert.equal(rep.stopped, false);
});
test("unreadable Steam response stops the batch and leaves that key pending", async () => {
    const db = seededDb(3);
    const r = fakeRedeemer(["redeemed", "unknown"]);
    const rep = await runRedeemBatch(db, new CsvAuditWriter(auditLogPath()), r);
    assert.equal(rep.stopped, true);
    assert.equal(rep.redeemed, 1);
    assert.equal(rep.pending, 2);
    assert.match(rep.message, /could not read/);
});
test("classifySteamText maps wording to result types", () => {
    assert.equal(classifySteamText("Too many activation attempts. Try again later."), "throttled");
    assert.equal(classifySteamText("This product code has already been activated on this account."), "already_used");
    assert.equal(classifySteamText("Thanks! The product has been added to your account."), "redeemed");
    assert.equal(classifySteamText("That product code is not valid."), "invalid");
    assert.equal(classifySteamText("Something else entirely"), "unknown");
});
const ORDER = {
    subproducts: [{ human_name: "Field Guide", downloads: [{ download_struct: [
                        { file_size: 5, url: { web: "https://dl.example/x/Field%20Guide.pdf?sig=new" } },
                    ] }] }],
};
test("findFileUrl matches a decoded filename", () => {
    assert.equal(findFileUrl(ORDER, "Field Guide.pdf"), "https://dl.example/x/Field%20Guide.pdf?sig=new");
    assert.equal(findFileUrl(ORDER, "nope.pdf"), undefined);
});
test("download saves the file and renames from .part; size mismatch leaves nothing behind", async () => {
    const db = openDb(":memory:");
    upsertOrder(db, "o1", "now", "Test Bundle");
    upsertItem(db, { id: "b1", orderKey: "o1", title: "Field Guide", publisher: "", itemType: "ebook", fileType: "pdf", filename: "Field Guide.pdf", size: 5 });
    const root = mkdtempSync(join(tmpdir(), "hs-dl-root-"));
    const audit = new CsvAuditWriter(auditLogPath());
    const fetcher = async () => ORDER;
    const goodFetch = async () => new Response(Readable.toWeb(Readable.from([Buffer.from("hello")])));
    const ok = await downloadItems(allItems(db), root, audit, fetcher, "c=1", goodFetch);
    assert.equal(ok.downloaded, 1);
    assert.equal(readFileSync(join(root, "Comics", "Field Guide.pdf"), "utf8"), "hello");
    assert.equal(existsSync(join(root, "Comics", "Field Guide.pdf.part")), false);
    upsertItem(db, { id: "b2", orderKey: "o1", title: "Other", publisher: "", itemType: "ebook", fileType: "pdf", filename: "Field Guide.pdf", size: 99 });
    const badFetch = async () => new Response(Readable.toWeb(Readable.from([Buffer.from("hi")])));
    const bad = await downloadItems(allItems(db).filter((i) => i.id === "b2"), mkdtempSync(join(tmpdir(), "hs-dl-bad-")), audit, fetcher, "c=1", badFetch);
    assert.equal(bad.failed, 1);
});
test("content resolver finds a fresh link by filename and reads each item page once", async () => {
    const db = openDb(":memory:");
    upsertOrder(db, "o1", "now", "Test Bundle");
    upsertItem(db, { id: "e1:one.zip", orderKey: "o1", title: "T", publisher: "", itemType: "download", fileType: "zip", filename: "one.zip", size: 5 });
    upsertItem(db, { id: "e1:two.zip", orderKey: "o1", title: "T", publisher: "", itemType: "download", fileType: "zip", filename: "two.zip", size: 5 });
    let reads = 0;
    const resolver = makeContentResolver("c=1", async () => {
        reads++;
        return [
            { filename: "one.zip", label: "ZIP", size: 5, md5: "", url: "https://cdn.example/one.zip?sig=1" },
            { filename: "two.zip", label: "ZIP", size: 5, md5: "", url: "https://cdn.example/two.zip?sig=2" },
        ];
    });
    const seen = [];
    const root = mkdtempSync(join(tmpdir(), "hs-dl-res-"));
    const goodFetch = async (url, cookie) => { seen.push(url + "|" + cookie); return new Response(Readable.toWeb(Readable.from([Buffer.from("hello")]))); };
    const r = await downloadItemsWith(allItems(db), root, new CsvAuditWriter(auditLogPath()), resolver, "", goodFetch);
    assert.equal(r.downloaded, 2);
    assert.equal(reads, 1);
    assert.ok(seen.every((s) => s.endsWith("|")), "no cookies are sent to the file host");
    assert.equal(readFileSync(join(root, "Other", "one.zip"), "utf8"), "hello");
});
test("content resolver primes links once when the page has none, then re-reads", async () => {
    let primed = 0;
    let linked = false;
    const read = async () => [{ filename: "a.zip", label: "ZIP", size: 1, md5: "", url: linked ? "https://cdn.example/a.zip?sig=1" : undefined }];
    const resolver = makeContentResolver("c=1", read, async () => { primed++; linked = true; });
    const item = (n) => ({ id: "e9:" + n, filename: n });
    assert.equal(await resolver(item("a.zip")), "https://cdn.example/a.zip?sig=1");
    assert.equal(await resolver(item("a.zip")), "https://cdn.example/a.zip?sig=1");
    assert.equal(primed, 1);
});
test("download path keeps only the file name, never a folder from Humble", async () => {
    const { targetPath } = await import("./queue.js");
    assert.equal(targetPath("/root", "zip", "studio/game.zip"), join("/root", "Other", "game.zip"));
    assert.equal(targetPath("/root", "zip", "../../evil.zip"), join("/root", "Other", "evil.zip"));
});
