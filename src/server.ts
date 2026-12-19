import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { exec } from "node:child_process";
import { platform } from "node:os";
import { existsSync, readFileSync } from "node:fs";
import { CsvAuditWriter } from "./audit.js";
import { openDb } from "./db.js";
import { auditLogPath, ensureDataDir, isDemo } from "./paths.js";
import { finishLogin, openLogin, type Site } from "./login.js";
import { buildState } from "./state.js";
import { renderPage } from "./ui.js";
import { demoDownload, demoRedeemBatch, demoReset, demoSync } from "./demo.js";

/** Only the local machine can reach this server (task 6.3). */
export const HOST = "127.0.0.1";
export const PORT = Number(process.env.HUMBLE_SORT_PORT ?? 4823);

const SITE_LABEL: Record<Site, string> = { humble: "Humble Bundle", steam: "Steam" };
const NOT_BUILT = "Real sync is not built yet. Try the demo with: npm run demo";

type Result = { ok: boolean; message: string };

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

function send(res: ServerResponse, status: number, type: string, body: string | Buffer): void {
  res.writeHead(status, { "content-type": type });
  res.end(body);
}

export function startServer(): void {
  ensureDataDir();
  const db = openDb();
  const audit = new CsvAuditWriter(auditLogPath());

  async function route(method: string, url: string, res: ServerResponse): Promise<void> {
    const connect = url.match(/^\/api\/connect\/(humble|steam)$/);
    const finish = url.match(/^\/api\/finish\/(humble|steam)$/);
    const dl = url.match(/^\/api\/download\/([^/]+)$/);

    if (method === "GET" && (url === "/" || url === "/index.html")) {
      return send(res, 200, "text/html; charset=utf-8", renderPage());
    }
    if (method === "GET" && url === "/api/state") {
      return json(res, 200, buildState(db));
    }
    if (method === "GET" && url === "/audit-log.csv") {
      const path = auditLogPath();
      if (existsSync(path)) {
        res.writeHead(200, { "content-type": "text/csv; charset=utf-8", "content-disposition": "attachment; filename=audit-log.csv" });
        return void res.end(readFileSync(path));
      }
      return send(res, 404, "text/plain", "No audit log yet.");
    }
    if (method !== "POST") return send(res, 404, "text/plain", "not found");

    if (connect) {
      const site = connect[1] as Site;
      try {
        await openLogin(site);
        return json(res, 200, { ok: true, message: `Login window opened for ${SITE_LABEL[site]}. Log in there, then click Done.` } satisfies Result);
      } catch (err) {
        return json(res, 200, { ok: false, message: `Could not open the login window: ${err instanceof Error ? err.message : String(err)}` } satisfies Result);
      }
    }
    if (finish) {
      const site = finish[1] as Site;
      try {
        const count = await finishLogin(site);
        return json(res, 200, { ok: true, message: `${SITE_LABEL[site]} connected (${count} cookies saved).` } satisfies Result);
      } catch (err) {
        return json(res, 200, { ok: false, message: err instanceof Error ? err.message : String(err) } satisfies Result);
      }
    }
    if (url === "/api/sync") {
      if (!isDemo()) return json(res, 200, { ok: false, message: NOT_BUILT } satisfies Result);
      const r = demoSync(db, audit);
      return json(res, 200, { ok: true, message: `Synced ${r.items} items from ${r.orders} orders.` } satisfies Result);
    }
    if (url === "/api/redeem-next") {
      if (!isDemo()) return json(res, 200, { ok: false, message: NOT_BUILT } satisfies Result);
      const r = demoRedeemBatch(db, audit);
      return json(res, 200, { ok: true, message: `${r.message} Redeemed ${r.redeemed}, failed ${r.failed}, pending ${r.pending}.` } satisfies Result);
    }
    if (url === "/api/download-all") {
      if (!isDemo()) return json(res, 200, { ok: false, message: NOT_BUILT } satisfies Result);
      const r = await demoDownload(db, audit);
      return json(res, 200, { ok: true, message: `Downloaded ${r.downloaded}, skipped ${r.skipped} already complete, failed ${r.failed}.` } satisfies Result);
    }
    if (dl) {
      if (!isDemo()) return json(res, 200, { ok: false, message: NOT_BUILT } satisfies Result);
      const r = await demoDownload(db, audit, decodeURIComponent(dl[1]));
      return json(res, 200, { ok: r.failed === 0, message: r.downloaded ? "Downloaded." : r.skipped ? "That file is already downloaded." : "Download failed." } satisfies Result);
    }
    if (url === "/api/demo/reset") {
      if (!isDemo()) return json(res, 200, { ok: false, message: "Reset is only available in demo mode." } satisfies Result);
      demoReset(db);
      return json(res, 200, { ok: true, message: "Demo data cleared." } satisfies Result);
    }
    return send(res, 404, "text/plain", "not found");
  }

  const server = createServer((req, res) => {
    route(req.method ?? "GET", req.url ?? "/", res).catch((err) => {
      json(res, 500, { ok: false, message: String(err) });
    });
  });
  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(`Port ${PORT} is already in use by another program. Close it and try again.`);
      process.exit(1);
    }
    throw err;
  });
  server.listen(PORT, HOST, () => {
    const url = `http://${HOST}:${PORT}/`;
    console.log(`Humble Sort running at ${url}${isDemo() ? " (DEMO: fake data)" : ""}`);
    const opener = platform() === "darwin" ? "open" : "xdg-open";
    if (!process.env.HUMBLE_SORT_NO_OPEN) exec(`${opener} ${url}`);
  });
}

// Start when run directly (node dist/server.js)
if (import.meta.url === `file://${process.argv[1]}`) {
  startServer();
}
