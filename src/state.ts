import { existsSync, readFileSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { parseCsvLine, maskKey } from "./audit.js";
import { allItems, redeemedKeys, unredeemedKeys } from "./db.js";
import { isOfferedByDefault } from "./downloads.js";
import { auditLogPath, downloadsDir, isDemo } from "./paths.js";
import { isConnected, isLoginOpen } from "./login.js";
import { isComplete, targetPath } from "./queue.js";
import { status } from "./status.js";

type Entry = ReturnType<typeof entryRow>;

function entryRow(i: ReturnType<typeof allItems>[number], root: string) {
  const downloaded = i.filename !== "" && isComplete(targetPath(root, i.fileType, i.filename), i.size);
  const hasSteam = i.steamKey !== null || i.itemType === "steam";
  const hasFile = i.filename !== "" || i.itemType === "download";
  return {
    id: i.id, title: i.title, bundle: i.bundle, publisher: i.publisher, fileType: i.fileType, itemType: i.itemType,
    hasSteam, hasKeyValue: i.steamKey !== null, keyState: i.steamKey ? i.keyState : "none",
    hasFile, downloadable: i.filename !== "", offered: isOfferedByDefault(i.fileType), downloaded,
  };
}

/**
 * A Humble library lists a game's Steam key and its download as separate entries, so show them as one row.
 * Extra copies of a key stay separate rows, because duplicate keys are worth seeing (they can be shared).
 */
function mergeEntries(entries: Entry[]) {
  const groups = new Map<string, Entry[]>();
  for (const e of entries) {
    const k = (e.bundle + " | " + e.title).toLowerCase();
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const rows: ReturnType<typeof buildRow>[] = [];
  for (const g of groups.values()) {
    const keyed = g.filter((e) => e.hasSteam);
    const rest = g.filter((e) => !e.hasSteam);
    if (keyed.length === 0) rows.push(buildRow(g));
    else keyed.forEach((k, idx) => rows.push(buildRow(idx === 0 ? [k, ...rest] : [k])));
  }
  return rows.sort((a, b) => a.bundle.localeCompare(b.bundle) || a.title.localeCompare(b.title));
}

function buildRow(g: Entry[]) {
  const keyEntry = g.find((e) => e.hasKeyValue);
  const fileEntry = g.find((e) => e.downloadable) ?? g.find((e) => e.hasFile);
  const hasKey = g.some((e) => e.hasSteam);
  const kinds = [hasKey ? "Steam key" : "", g.some((e) => e.hasFile) ? "Download" : "", g.every((e) => !e.hasSteam && !e.hasFile) ? "Other" : ""].filter(Boolean);
  const downloadable = g.some((e) => e.downloadable);
  return {
    id: (fileEntry ?? g[0]).id.split(":")[0], title: g[0].title, bundle: g[0].bundle, publisher: g[0].publisher,
    itemType: kinds.join(" + "), fileType: g.map((e) => e.fileType).find(Boolean) ?? "",
    hasKey, keyState: keyEntry ? keyEntry.keyState : hasKey ? "unrevealed" : "none",
    hasFile: g.some((e) => e.hasFile), downloadable,
    offered: g.some((e) => e.offered && e.downloadable), downloaded: downloadable && g.filter((e) => e.downloadable).every((e) => e.downloaded),
  };
}

export function buildState(db: DatabaseSync) {
  const root = downloadsDir();
  const rows = mergeEntries(allItems(db).map((i) => entryRow(i, root)));
  const keyRows = unredeemedKeys(db);
  const count = (pred: (r: (typeof rows)[number]) => boolean) => rows.filter(pred).length;

  return {
    demo: isDemo(),
    connected: { humble: isConnected("humble"), steam: isConnected("steam") },
    loginOpen: { humble: isLoginOpen("humble"), steam: isLoginOpen("steam") },
    busy: status.busy,
    last: status.last,
    session: status.session,
    counts: {
      items: rows.length,
      withKey: count((r) => r.hasKey),
      keysFetched: count((r) => r.keyState !== "unrevealed" && r.keyState !== "none"),
      redeemed: count((r) => r.keyState === "redeemed"),
      waiting: count((r) => r.keyState === "pending" || r.keyState === "failed"),
      failed: count((r) => r.keyState === "failed"),
      withFiles: count((r) => r.hasFile),
      offered: count((r) => r.offered && r.downloadable),
      downloaded: count((r) => r.downloaded),
    },
    items: rows,
    redeemed: redeemedKeys(db).map((k) => ({ id: k.id, title: k.title, bundle: k.bundle, key: k.steamKey })),
    unredeemed: keyRows.map((k) => ({ id: k.id, title: k.title, masked: maskKey(k.steamKey), state: k.state })),
    activity: readActivity(200),
  };
}

function readActivity(limit: number) {
  const path = auditLogPath();
  if (!existsSync(path)) return [];
  const lines = readFileSync(path, "utf8").trimEnd().split("\n");
  const header = parseCsvLine(lines[0] ?? "");
  return lines.slice(1).slice(-limit).reverse().map((line) => {
    const cells = parseCsvLine(line);
    return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""]));
  });
}
