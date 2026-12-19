import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CsvAuditWriter, csvCell, maskKey, AUDIT_HEADER } from "./audit.js";
test("maskKey shows only the last 4 characters", () => {
    assert.equal(maskKey("ABCDE-FGHIJ-KLMNO-PQRST"), "XXXXX-XXXXX-XXXXX-XQRST");
    assert.equal(maskKey("AB"), "XX");
});
test("csvCell quotes commas, quotes and newlines", () => {
    assert.equal(csvCell("plain"), "plain");
    assert.equal(csvCell("Hello, World"), '"Hello, World"');
    assert.equal(csvCell('say "hi"'), '"say ""hi"""');
});
test("writer creates header once and appends aligned rows", () => {
    const path = join(mkdtempSync(join(tmpdir(), "hs-audit-")), "audit-log.csv");
    const w1 = new CsvAuditWriter(path, () => "2026-01-01T00:00:00Z");
    w1.write({ eventType: "key redeemed", itemId: "a1", title: "Doom, the Game", key: "ABCDE-FGHIJ-KLMNO-PQRST", batchId: "b1", result: "success" });
    new CsvAuditWriter(path, () => "2026-01-02T00:00:00Z").write({ eventType: "download completed", path: "/x/y.pdf" });
    const lines = readFileSync(path, "utf8").trimEnd().split("\n");
    assert.equal(lines.length, 3);
    assert.equal(lines[0], AUDIT_HEADER.join(","));
    assert.equal(lines[1], '2026-01-01T00:00:00Z,key redeemed,a1,"Doom, the Game",,,XXXXX-XXXXX-XXXXX-XQRST,b1,success,,');
    assert.ok(!readFileSync(path, "utf8").includes("ABCDE-FGHIJ"));
});
