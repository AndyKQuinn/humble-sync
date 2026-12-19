import { createServer } from "node:http";
import { exec } from "node:child_process";
import { platform } from "node:os";
import { existsSync, readFileSync } from "node:fs";
import { CsvAuditWriter } from "./audit.js";
import { allItems, openDb } from "./db.js";
import { isOfferedByDefault } from "./downloads.js";
import { auditLogPath, downloadsDir, ensureDataDir, isDemo } from "./paths.js";
import { finishLogin, openLogin } from "./login.js";
import { buildState } from "./state.js";
import { renderPage } from "./ui.js";
import { demoDownload, demoRedeemBatch, demoReset, demoSync } from "./demo.js";
import { loadCookieHeader, makeFetcher } from "./humble.js";
import { syncHumbleLibrary } from "./humble-library.js";
import { downloadItems } from "./humble-download.js";
import { SteamRedeemer } from "./steam-redeemer.js";
import { runRedeemBatch } from "./redeem.js";
/** Only the local machine can reach this server (task 6.3). */
export const HOST = "127.0.0.1";
export const PORT = Number(process.env.HUMBLE_SORT_PORT ?? 4823);
const SITE_LABEL = { humble: "Humble Bundle", steam: "Steam" };
function json(res, status, body) {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify(body));
}
function send(res, status, type, body) {
    res.writeHead(status, { "content-type": type });
    res.end(body);
}
const errText = (err) => (err instanceof Error ? err.message : String(err));
export function startServer() {
    ensureDataDir();
    const db = openDb();
    const audit = new CsvAuditWriter(auditLogPath());
    let busy = false;
    /** Runs one long action at a time, so two clicks cannot start two browsers or two downloads. */
    async function exclusive(res, run) {
        if (busy)
            return json(res, 200, { ok: false, message: "Another action is still running. Wait for it to finish." });
        busy = true;
        try {
            return json(res, 200, await run());
        }
        catch (err) {
            return json(res, 200, { ok: false, message: errText(err) });
        }
        finally {
            busy = false;
        }
    }
    async function route(method, rawUrl, res) {
        const url = rawUrl.split("?")[0];
        const query = new URLSearchParams(rawUrl.includes("?") ? rawUrl.split("?")[1] : "");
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
        if (method !== "POST")
            return send(res, 404, "text/plain", "not found");
        if (connect) {
            const site = connect[1];
            return exclusive(res, async () => {
                await openLogin(site);
                audit.write({ eventType: "login window opened", result: "success", message: SITE_LABEL[site] });
                return { ok: true, message: `Login window opened for ${SITE_LABEL[site]}. Log in there, then click Done.` };
            });
        }
        if (finish) {
            const site = finish[1];
            return exclusive(res, async () => {
                const count = await finishLogin(site);
                audit.write({ eventType: "login connected", result: "success", message: `${SITE_LABEL[site]}, ${count} cookies` });
                return { ok: true, message: `${SITE_LABEL[site]} connected (${count} cookies saved).` };
            });
        }
        if (url === "/api/sync") {
            return exclusive(res, async () => {
                if (isDemo()) {
                    const r = demoSync(db, audit);
                    return { ok: true, message: `Synced ${r.items} items from ${r.orders} orders.` };
                }
                const r = await syncHumbleLibrary(db, audit);
                const parts = [`Added ${r.orders} orders (${r.items} items). ${r.skipped} orders were already in your catalog.`];
                if (r.steamKeyEntries > 0)
                    parts.push(`Found ${r.steamKeyEntries} Steam key entries; importing keys is not built yet.`);
                if (r.problem)
                    parts.push(r.problem);
                return { ok: !r.problem, message: parts.join(" ") };
            });
        }
        if (url === "/api/redeem-next") {
            if (query.get("confirm") !== "yes") {
                return json(res, 200, { ok: false, message: "Tick the confirm box before redeeming a batch." });
            }
            return exclusive(res, async () => {
                if (isDemo()) {
                    const r = demoRedeemBatch(db, audit);
                    return { ok: true, message: `${r.message} Redeemed ${r.redeemed}, failed ${r.failed}, pending ${r.pending}.` };
                }
                const redeemer = await SteamRedeemer.open();
                const r = await runRedeemBatch(db, audit, redeemer);
                return { ok: !r.stopped, message: `${r.message} Redeemed ${r.redeemed}, failed ${r.failed}, pending ${r.pending}.` };
            });
        }
        if (url === "/api/download-all") {
            return exclusive(res, async () => {
                if (isDemo()) {
                    const r = await demoDownload(db, audit);
                    return { ok: r.failed === 0, message: `Downloaded ${r.downloaded}, skipped ${r.skipped} already complete, failed ${r.failed}.` };
                }
                const cookie = loadCookieHeader();
                const items = allItems(db).filter((i) => i.filename !== "" && isOfferedByDefault(i.fileType));
                const r = await downloadItems(items, downloadsDir(), audit, makeFetcher(cookie), cookie);
                return { ok: r.failed === 0, message: `Downloaded ${r.downloaded}, skipped ${r.skipped} already complete, failed ${r.failed}.` };
            });
        }
        if (dl) {
            const id = decodeURIComponent(dl[1]);
            return exclusive(res, async () => {
                if (isDemo()) {
                    const r = await demoDownload(db, audit, id);
                    return { ok: r.failed === 0, message: r.downloaded ? "Downloaded." : r.skipped ? "That file is already downloaded." : "Download failed." };
                }
                const cookie = loadCookieHeader();
                const items = allItems(db).filter((i) => i.id === id && i.filename !== "");
                if (items.length === 0)
                    return { ok: false, message: "That item has no downloadable file." };
                const r = await downloadItems(items, downloadsDir(), audit, makeFetcher(cookie), cookie);
                return { ok: r.failed === 0, message: r.downloaded ? "Downloaded." : r.skipped ? "That file is already downloaded." : "Download failed." };
            });
        }
        if (url === "/api/demo/reset") {
            if (!isDemo())
                return json(res, 200, { ok: false, message: "Reset is only available in demo mode." });
            demoReset(db);
            return json(res, 200, { ok: true, message: "Demo data cleared." });
        }
        return send(res, 404, "text/plain", "not found");
    }
    const server = createServer((req, res) => {
        route(req.method ?? "GET", req.url ?? "/", res).catch((err) => {
            json(res, 500, { ok: false, message: errText(err) });
        });
    });
    server.on("error", (err) => {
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
        if (!process.env.HUMBLE_SORT_NO_OPEN)
            exec(`${opener} ${url}`);
    });
}
// Start when run directly (node dist/server.js)
if (import.meta.url === `file://${process.argv[1]}`) {
    startServer();
}
