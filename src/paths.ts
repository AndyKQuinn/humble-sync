import { homedir, platform } from "node:os";
import { join } from "node:path";
import { chmodSync, mkdirSync } from "node:fs";

/** Demo mode uses fake data and a separate folder. Start it with: npm run demo */
export function isDemo(): boolean {
  return process.env.HUMBLE_SORT_DEMO === "1";
}

/** Per-user data folder: cookies, catalog database, audit log. Never inside the project. */
export function dataDir(): string {
  const base =
    process.env.HUMBLE_SORT_DATA_DIR ??
    (platform() === "darwin"
      ? join(homedir(), "Library", "Application Support", "HumbleSort")
      : join(homedir(), ".local", "share", "humble-sort"));
  return isDemo() ? join(base, "demo") : base;
}

/** Creates the data folder readable and writable by the current user only. */
export function ensureDataDir(): string {
  const dir = dataDir();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700);
  return dir;
}

export function auditLogPath(): string {
  return join(dataDir(), "audit-log.csv");
}

export function downloadsDir(): string {
  return join(dataDir(), "downloads");
}
