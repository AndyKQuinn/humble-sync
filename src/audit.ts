import { existsSync, appendFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export interface AuditEvent {
  eventType: string;
  itemId?: string;
  title?: string;
  publisher?: string;
  itemType?: string;
  /** Full Steam key. Masked by the writer; never written in full. */
  key?: string;
  batchId?: string;
  result?: string;
  message?: string;
  path?: string;
}

/** Single interface for audit output (task 8.6). Google Sheets can be added later as another writer. */
export interface AuditWriter {
  write(event: AuditEvent): void;
}

export const AUDIT_HEADER = [
  "timestamp", "event_type", "item_id", "title", "publisher", "item_type",
  "masked_key", "batch_id", "result", "message", "path",
];

/** Shows only the last 4 characters of a key (task 8.3). Short keys are fully masked. */
export function maskKey(key: string): string {
  if (key.length <= 4) return "X".repeat(key.length);
  const prefix = key.slice(0, -4).replace(/[A-Za-z0-9]/g, "X");
  return prefix + key.slice(-4);
}

/** RFC 4180-style quoting: wrap in quotes when the value has a comma, quote, or newline. */
export function csvCell(value: string | undefined): string {
  const v = value ?? "";
  return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}

export function toCsvRow(cells: string[]): string {
  return cells.map(csvCell).join(",") + "\n";
}

/** Appends rows to a CSV file. Writes the header when the file is created (task 8.1). */
export class CsvAuditWriter implements AuditWriter {
  constructor(
    private readonly path: string,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    if (!existsSync(path)) {
      writeFileSync(path, toCsvRow(AUDIT_HEADER), { encoding: "utf8", mode: 0o600 });
    }
  }

  write(e: AuditEvent): void {
    const row = [
      this.now(),
      e.eventType,
      e.itemId ?? "",
      e.title ?? "",
      e.publisher ?? "",
      e.itemType ?? "",
      e.key !== undefined ? maskKey(e.key) : "",
      e.batchId ?? "",
      e.result ?? "",
      e.message ?? "",
      e.path ?? "",
    ];
    appendFileSync(this.path, toCsvRow(row), { encoding: "utf8" });
  }
}

/** Parses one CSV line produced by toCsvRow (handles quoted cells and doubled quotes). */
export function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      cells.push(cur); cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells;
}
