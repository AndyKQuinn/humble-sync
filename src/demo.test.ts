import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Point the app at a temp folder in demo mode before any module reads the paths.
const tmp = mkdtempSync(join(tmpdir(), "hs-demo-"));
process.env.HUMBLE_SORT_DEMO = "1";
process.env.HUMBLE_SORT_DATA_DIR = tmp;

const { openDb, allItems, unredeemedKeys } = await import("./db.js");
const { CsvAuditWriter } = await import("./audit.js");
const { auditLogPath, downloadsDir } = await import("./paths.js");
const { demoSync, demoRedeemBatch, demoDownload } = await import("./demo.js");
const { buildState } = await import("./state.js");

test("demo flow: sync, redeem with throttle and rejected key, download, no full keys in audit", async () => {
  const db = openDb(":memory:");
  const audit = new CsvAuditWriter(auditLogPath());

  const synced = demoSync(db, audit);
  assert.equal(synced.items, 21);
  assert.equal(allItems(db).length, 21);

  const first = demoRedeemBatch(db, audit);
  assert.equal(first.redeemed, 9);
  assert.equal(first.failed, 1);
  assert.equal(first.pending, 2);
  assert.match(first.message, /Steam asked for a short wait/);

  const second = demoRedeemBatch(db, audit);
  assert.equal(second.redeemed, 2);
  assert.equal(second.failed, 1);
  assert.equal(second.pending, 0);

  assert.deepEqual(unredeemedKeys(db).map((r) => r.state), ["failed"]);

  const dl = await demoDownload(db, audit);
  assert.equal(dl.downloaded, 7);
  assert.equal(dl.skipped, 0);
  assert.equal(existsSync(join(downloadsDir(), "Comics", "Comet-Kids-01.cbz")), true);
  assert.equal(existsSync(join(downloadsDir(), "Audio", "Harbor-OST-01.mp3")), true);

  const again = await demoDownload(db, audit);
  assert.equal(again.downloaded, 0);
  assert.equal(again.skipped, 7);

  const override = await demoDownload(db, audit, "i1");
  assert.equal(override.downloaded, 1);
  assert.equal(existsSync(join(downloadsDir(), "Games", "Starfall-Setup.exe")), true);

  const log = readFileSync(auditLogPath(), "utf8");
  assert.ok(!/AB12C-DE34F-GH56I-JK78L|FG34H-IJ56K-LM78N-OP90Q|RS12T-UV34W-XY56Z-AB78C/.test(log), "full key leaked into audit log");
  assert.ok(log.includes("key redeemed"));
  assert.ok(log.includes("steam throttled"));

  const state = buildState(db);
  assert.equal(state.demo, true);
  assert.equal(state.counts.redeemed, 11);
  assert.equal(state.unredeemed.length, 1);
  assert.match(state.unredeemed[0].masked, /^X{5}-X{5}-X{5}-X[A-Z0-9]{4}$/);
  assert.ok(state.activity.length > 0);
  assert.equal(state.redeemed.length, 11);
  assert.ok(state.redeemed.every((k) => k.bundle !== ""), "every redeemed key has a bundle");
  const starfall = state.redeemed.filter((k) => k.title === "Starfall Tactics");
  assert.equal(starfall.length, 2);
  assert.ok(starfall.every((k) => k.bundle === "Starfall & Friends Bundle"));
});
