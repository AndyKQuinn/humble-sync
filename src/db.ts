import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { ensureDataDir } from "./paths.js";
import type { KeyState } from "./steam.js";

export interface ItemRow {
  id: string;
  orderKey: string;
  title: string;
  publisher: string;
  itemType: string;
  fileType: string;
  steamKey?: string;
  filename?: string;
  size?: number;
}

export interface StoredItem {
  id: string;
  orderKey: string;
  title: string;
  publisher: string;
  itemType: string;
  fileType: string;
  steamKey: string | null;
  keyState: KeyState;
  filename: string;
  size: number;
  bundle: string;
}

/** Opens the catalog database. Pass ":memory:" in tests. */
export function openDb(path: string = join(ensureDataDir(), "humble-sort.db")): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE IF NOT EXISTS orders (
    order_key TEXT PRIMARY KEY,
    synced_at TEXT NOT NULL,
    bundle_name TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    order_key TEXT NOT NULL REFERENCES orders(order_key),
    title TEXT NOT NULL,
    publisher TEXT NOT NULL DEFAULT '',
    item_type TEXT NOT NULL DEFAULT '',
    file_type TEXT NOT NULL DEFAULT '',
    steam_key TEXT,
    key_state TEXT NOT NULL DEFAULT 'none',
    filename TEXT NOT NULL DEFAULT '',
    size INTEGER NOT NULL DEFAULT 0
  );`);
  // Older databases predate bundle_name, and CREATE TABLE IF NOT EXISTS never adds columns to an existing table.
  const cols = (db.prepare("PRAGMA table_info(orders)").all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes("bundle_name")) db.exec("ALTER TABLE orders ADD COLUMN bundle_name TEXT NOT NULL DEFAULT ''");
  return db;
}

export function upsertOrder(db: DatabaseSync, orderKey: string, syncedAt: string, bundleName: string): void {
  db.prepare(`INSERT INTO orders (order_key, synced_at, bundle_name) VALUES (?, ?, ?)
    ON CONFLICT(order_key) DO UPDATE SET synced_at = excluded.synced_at, bundle_name = excluded.bundle_name`)
    .run(orderKey, syncedAt, bundleName);
}

/** Stores or updates one catalog item (task 3.2). New Steam keys start as pending. */
export function upsertItem(db: DatabaseSync, item: ItemRow): void {
  db.prepare(`INSERT INTO items (id, order_key, title, publisher, item_type, file_type, steam_key, filename, size, key_state)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET title = excluded.title, publisher = excluded.publisher,
      item_type = excluded.item_type, file_type = excluded.file_type, steam_key = excluded.steam_key,
      filename = excluded.filename, size = excluded.size`)
    .run(
      item.id, item.orderKey, item.title, item.publisher, item.itemType, item.fileType,
      item.steamKey ?? null, item.filename ?? "", item.size ?? 0, item.steamKey ? "pending" : "none",
    );
}

export function setKeyState(db: DatabaseSync, itemId: string, state: KeyState): void {
  db.prepare("UPDATE items SET key_state = ? WHERE id = ?").run(state, itemId);
}

/** Keys waiting for redemption: pending, or failed in an earlier batch (failed keys retry only in a later confirmed batch). */
export function pendingKeyRows(db: DatabaseSync, limit: number): { id: string; title: string; steamKey: string }[] {
  return db.prepare(`SELECT id, title, steam_key AS steamKey FROM items
    WHERE steam_key IS NOT NULL AND key_state IN ('pending', 'failed')
    ORDER BY title, id LIMIT ?`).all(limit) as { id: string; title: string; steamKey: string }[];
}

/** Every Steam key not yet redeemed, one row per copy so duplicates show separately (task 4.5). */
export function unredeemedKeys(db: DatabaseSync): { id: string; title: string; steamKey: string; state: string }[] {
  return db.prepare(`SELECT id, title, steam_key AS steamKey, key_state AS state FROM items
    WHERE steam_key IS NOT NULL AND key_state != 'redeemed' ORDER BY title, id`)
    .all() as { id: string; title: string; steamKey: string; state: string }[];
}

export function allItems(db: DatabaseSync): StoredItem[] {
  return db.prepare(`SELECT items.id, items.order_key AS orderKey, items.title, items.publisher,
    items.item_type AS itemType, items.file_type AS fileType, items.steam_key AS steamKey,
    items.key_state AS keyState, items.filename, items.size, COALESCE(orders.bundle_name, '') AS bundle
    FROM items LEFT JOIN orders ON orders.order_key = items.order_key
    ORDER BY bundle, items.title, items.id`).all() as unknown as StoredItem[];
}

/** Keys already redeemed on Steam, with the bundle each came from, grouped by bundle. */
export function redeemedKeys(db: DatabaseSync): { id: string; title: string; bundle: string; steamKey: string }[] {
  return db.prepare(`SELECT items.id, items.title, COALESCE(orders.bundle_name, '') AS bundle,
    items.steam_key AS steamKey FROM items LEFT JOIN orders ON orders.order_key = items.order_key
    WHERE items.key_state = 'redeemed' AND items.steam_key IS NOT NULL
    ORDER BY bundle, items.title, items.id`).all() as { id: string; title: string; bundle: string; steamKey: string }[];
}

export function orderCount(db: DatabaseSync): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM orders").get() as { n: number }).n;
}

/** Empties the catalog. Used by demo reset only. */
export function clearCatalog(db: DatabaseSync): void {
  db.exec("DELETE FROM items; DELETE FROM orders;");
}
