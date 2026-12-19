import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.HUMBLE_SORT_DATA_DIR = mkdtempSync(join(tmpdir(), "hs-humble-"));
delete process.env.HUMBLE_SORT_DEMO;
const { openDb, allItems } = await import("./db.js");
const { CsvAuditWriter } = await import("./audit.js");
const { parseOrder, syncHumble, SessionExpiredError, filenameOf, itemTypeFor } = await import("./humble.js");
const { auditLogPath } = await import("./paths.js");
const ORDER_1 = {
    product: { human_name: "Test Bundle One" },
    subproducts: [
        { human_name: "Field Guide", machine_name: "field_guide", developers: [{ developer_name: "Open Shelf" }],
            downloads: [{ download_struct: [{ file_size: 3072, url: { web: "https://dl.example/a/Field%20Guide.pdf?sig=abc" } }] }] },
        { human_name: "Quiet Engine", machine_name: "quiet_engine", downloads: [] },
    ],
    tpkd_dict: { all_tpkds: [{ key_type: "steam" }, { key_type: "other" }] },
};
const ORDER_2 = {
    product: { human_name: "Test Bundle Two" },
    subproducts: [
        { human_name: "Comet Kids 1", machine_name: "comet1", downloads: [{ download_struct: [{ file_size: 6144, url: { web: "https://dl.example/b/Comet-Kids-01.cbz?sig=x" } }] }] },
    ],
};
function fakeFetcher(orders, listing = [{ gamekey: "k1" }, { gamekey: "k2" }], failOn) {
    const calls = [];
    const fetcher = async (path) => {
        calls.push(path);
        if (path === "/api/v1/user/order")
            return listing;
        const gk = path.match(/\/order\/([^?]+)/)?.[1] ?? "";
        if (gk === failOn)
            throw new Error("network down");
        return orders[gk];
    };
    return { fetcher, calls };
}
test("parseOrder reads bundle, items, file types, and Steam key entries", () => {
    const p = parseOrder(ORDER_1, "k1");
    assert.equal(p.bundle, "Test Bundle One");
    assert.equal(p.items.length, 2);
    const pdf = p.items[0];
    assert.equal(pdf.filename, "Field Guide.pdf");
    assert.equal(pdf.fileType, "pdf");
    assert.equal(pdf.itemType, "ebook");
    assert.equal(pdf.size, 3072);
    assert.equal(pdf.publisher, "Open Shelf");
    assert.equal(p.items[1].filename, "");
    assert.equal(p.steamKeyEntries, 1);
});
test("helpers: filename decoding and type mapping", () => {
    assert.equal(filenameOf("https://x/y/My%20File.mp3?sig=1"), "My File.mp3");
    assert.equal(itemTypeFor("flac"), "audio");
    assert.equal(itemTypeFor("zip"), "game");
});
test("sync saves orders, then skips them on the next run", async () => {
    const db = openDb(":memory:");
    const audit = new CsvAuditWriter(auditLogPath());
    const { fetcher } = fakeFetcher({ k1: ORDER_1, k2: ORDER_2 });
    const first = await syncHumble(db, audit, fetcher, 0);
    assert.equal(first.orders, 2);
    assert.equal(first.items, 3);
    assert.equal(first.problem, undefined);
    assert.equal(allItems(db).length, 3);
    const { fetcher: again, calls } = fakeFetcher({ k1: ORDER_1, k2: ORDER_2 });
    const second = await syncHumble(db, audit, again, 0);
    assert.equal(second.orders, 0);
    assert.equal(second.skipped, 2);
    assert.deepEqual(calls, ["/api/v1/user/order"]);
});
test("a failure part-way keeps finished orders and resumes on the next run", async () => {
    const db = openDb(":memory:");
    const audit = new CsvAuditWriter(auditLogPath());
    const { fetcher } = fakeFetcher({ k1: ORDER_1, k2: ORDER_2 }, undefined, "k2");
    const first = await syncHumble(db, audit, fetcher, 0);
    assert.equal(first.orders, 1);
    assert.match(first.problem ?? "", /Progress is saved/);
    const { fetcher: retry } = fakeFetcher({ k1: ORDER_1, k2: ORDER_2 });
    const second = await syncHumble(db, audit, retry, 0);
    assert.equal(second.orders, 1);
    assert.equal(second.skipped, 1);
    assert.equal(allItems(db).length, 3);
});
test("expired login stops the sync with a clear message and saves nothing", async () => {
    const db = openDb(":memory:");
    const audit = new CsvAuditWriter(auditLogPath());
    const expired = async () => { throw new SessionExpiredError("Log in again."); };
    const r = await syncHumble(db, audit, expired, 0);
    assert.equal(r.problem, "Log in again.");
    assert.equal(allItems(db).length, 0);
});
test("empty listing explains what to do", async () => {
    const db = openDb(":memory:");
    const audit = new CsvAuditWriter(auditLogPath());
    const { fetcher } = fakeFetcher({}, []);
    const r = await syncHumble(db, audit, fetcher, 0);
    assert.match(r.problem ?? "", /Done logging in/);
});
