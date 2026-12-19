import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "./db.js";
import { parseLibrary, parseLibraryResponse, saveLibrary, syncHumbleLibrary } from "./humble-library.js";
import { parseContentPage } from "./humble-content.js";
const entries = [
    { id: "a", title: "Stellaris", subTitle: "Humble Strategy Bundle", type: "steam" },
    { id: "b", title: "Some Book", subTitle: "Humble Strategy Bundle", type: "download_drm_free" },
    { id: "c", title: "Pack", subTitle: "Other Bundle", type: "generic" },
];
const noAudit = { write() { } };
test("parseLibraryResponse reads the results line and ignores others", () => {
    const text = '0:{"a":"$@1"}\n1:' + JSON.stringify({ results: entries, pagination: { page: 1, totalPages: 3, totalDocs: 3 } }) + "\n";
    const p = parseLibraryResponse(text);
    assert.equal(p?.results.length, 3);
    assert.equal(p?.totalPages, 3);
    assert.equal(parseLibraryResponse('0:{"a":"$@1"}\n1:{"status":"ok"}\n'), null);
});
test("parseLibrary groups by bundle and counts Steam entries", () => {
    const p = parseLibrary(entries);
    assert.equal(p.bundles.size, 2);
    assert.equal(p.items.length, 3);
    assert.equal(p.steamKeyEntries, 1);
});
test("saveLibrary is safe to run twice", () => {
    const db = openDb(":memory:");
    saveLibrary(db, noAudit, entries);
    saveLibrary(db, noAudit, entries);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM items").get().n, 3);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM orders").get().n, 2);
});
test("syncHumbleLibrary reports a problem instead of throwing", async () => {
    const db = openDb(":memory:");
    const r1 = await syncHumbleLibrary(db, noAudit, async () => { throw new Error("boom"); });
    assert.equal(r1.problem, "boom");
    const r2 = await syncHumbleLibrary(db, noAudit, async () => ({ entries: [], files: new Map(), pageFailures: 0 }));
    assert.match(r2.problem ?? "", /empty/);
});
test("saveLibrary stores one row per file and replaces the placeholder", () => {
    const db = openDb(":memory:");
    saveLibrary(db, noAudit, entries); // earlier sync: placeholder row for "b"
    const files = new Map([["b", [
                { filename: "book_mp3.zip", label: "ZIP", size: 100, md5: "x" },
                { filename: "book_flac.zip", label: "ZIP", size: 200, md5: "y" },
            ]]]);
    const s = saveLibrary(db, noAudit, entries, files);
    assert.equal(s.files, 2);
    const rows = db.prepare("SELECT id, filename, size, file_type FROM items WHERE id LIKE 'b%' ORDER BY id").all();
    assert.deepEqual(rows.map((r) => r.id), ["b:book_flac.zip", "b:book_mp3.zip"]);
    assert.equal(rows[1].size, 100);
    assert.equal(rows[1].file_type, "zip");
});
test("syncHumbleLibrary flags item pages that could not be read", async () => {
    const db = openDb(":memory:");
    const r = await syncHumbleLibrary(db, noAudit, async () => ({ entries, files: new Map(), pageFailures: 2 }));
    assert.match(r.problem ?? "", /2 item page/);
    assert.equal(r.items, 3); // still saved
});
test("parseContentPage reads files and signed links from the page data", () => {
    const data = JSON.stringify({ x: 1 });
    const flight = '1:{"downloads":[{"key":"dl_key","downloadStruct":[{"fileSize":42,"md5":"abc","name":"PDF","url":{"web":"guide.pdf","bittorrent":"guide.pdf.torrent"}}]}],"signedUrls":{"subproductMachineName":"sp","signedUrls":{"sp":{"dl_key":{"guide.pdf":"https://cdn.example/guide.pdf?sig=1"}}},"expiresAt":"2030-01-01"}}\n' + data;
    const html = "<script>self.__next_f.push([1," + JSON.stringify(flight) + "])</script>";
    const f = parseContentPage(html);
    assert.equal(f.length, 1);
    assert.deepEqual({ ...f[0] }, { filename: "guide.pdf", label: "PDF", size: 42, md5: "abc", url: "https://cdn.example/guide.pdf?sig=1" });
});
