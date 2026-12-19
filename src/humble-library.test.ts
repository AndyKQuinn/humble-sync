import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "./db.js";
import { parseLibrary, parseLibraryResponse, saveLibrary, syncHumbleLibrary, type LibraryEntry } from "./humble-library.js";

const entries: LibraryEntry[] = [
  { id: "a", title: "Stellaris", subTitle: "Humble Strategy Bundle", type: "steam" },
  { id: "b", title: "Some Book", subTitle: "Humble Strategy Bundle", type: "download_drm_free" },
  { id: "c", title: "Pack", subTitle: "Other Bundle", type: "generic" },
];
const noAudit = { write() {} } as any;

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
  assert.equal((db.prepare("SELECT COUNT(*) n FROM items").get() as any).n, 3);
  assert.equal((db.prepare("SELECT COUNT(*) n FROM orders").get() as any).n, 2);
});

test("syncHumbleLibrary reports a problem instead of throwing", async () => {
  const db = openDb(":memory:");
  const r1 = await syncHumbleLibrary(db, noAudit, async () => { throw new Error("boom"); });
  assert.equal(r1.problem, "boom");
  const r2 = await syncHumbleLibrary(db, noAudit, async () => []);
  assert.match(r2.problem ?? "", /empty/);
});
