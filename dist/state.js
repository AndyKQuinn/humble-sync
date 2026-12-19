import { existsSync, readFileSync } from "node:fs";
import { parseCsvLine, maskKey } from "./audit.js";
import { allItems, redeemedKeys, unredeemedKeys } from "./db.js";
import { isOfferedByDefault } from "./downloads.js";
import { auditLogPath, downloadsDir, isDemo } from "./paths.js";
import { isConnected, isLoginOpen } from "./login.js";
import { isComplete, targetPath } from "./queue.js";
export function buildState(db) {
    const items = allItems(db);
    const root = downloadsDir();
    const rows = items.map((i) => {
        const offered = isOfferedByDefault(i.fileType);
        const downloaded = i.filename !== "" && isComplete(targetPath(root, i.fileType, i.filename), i.size);
        return {
            id: i.id, title: i.title, bundle: i.bundle, publisher: i.publisher, itemType: i.itemType, fileType: i.fileType,
            keyState: i.steamKey ? i.keyState : "none", hasKey: i.steamKey !== null,
            offered, downloaded, downloadable: i.filename !== "",
        };
    });
    const keyRows = unredeemedKeys(db);
    const count = (pred) => rows.filter(pred).length;
    return {
        demo: isDemo(),
        connected: { humble: isConnected("humble"), steam: isConnected("steam") },
        loginOpen: { humble: isLoginOpen("humble"), steam: isLoginOpen("steam") },
        counts: {
            items: rows.length,
            withKey: count((r) => r.hasKey),
            redeemed: count((r) => r.keyState === "redeemed"),
            waiting: count((r) => r.keyState === "pending" || r.keyState === "failed"),
            failed: count((r) => r.keyState === "failed"),
            offered: count((r) => r.offered && r.downloadable),
            downloaded: count((r) => r.downloaded),
        },
        items: rows,
        redeemed: redeemedKeys(db).map((k) => ({ id: k.id, title: k.title, bundle: k.bundle, key: k.steamKey })),
        unredeemed: keyRows.map((k) => ({ id: k.id, title: k.title, masked: maskKey(k.steamKey), state: k.state })),
        activity: readActivity(25),
    };
}
function readActivity(limit) {
    const path = auditLogPath();
    if (!existsSync(path))
        return [];
    const lines = readFileSync(path, "utf8").trimEnd().split("\n");
    const header = parseCsvLine(lines[0] ?? "");
    return lines.slice(1).slice(-limit).reverse().map((line) => {
        const cells = parseCsvLine(line);
        return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""]));
    });
}
