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
import { loadCookieHeader } from "./humble.js";
import { status } from "./status.js";
import { syncHumbleLibrary } from "./humble-library.js";
import { downloadItemsWith, makeContentResolver } from "./humble-download.js";
import { browserPrimer } from "./humble-primer.js";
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
    async function exclusive(res, action, label, run) {
        if (busy)
            return json(res, 200, { ok: false, message: "Another action is still running. Wait for it to finish." });
        busy = true;
        status.busy = { action, label, since: new Date().toISOString() };
        let result;
        try {
            result = await run();
        }
        catch (err) {
            result = { ok: false, message: errText(err) };
        }
        finally {
            busy = false;
            status.busy = null;
        }
        if (action !== "login")
            status.last[action] = { ok: result.ok, message: result.message, at: new Date().toISOString() };
        return json(res, 200, result);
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
            return exclusive(res, "login", "Opening the login window", async () => {
                await openLogin(site);
                audit.write({ eventType: "login window opened", result: "success", message: SITE_LABEL[site] });
                return { ok: true, message: `Login window opened for ${SITE_LABEL[site]}. Log in there, then click Done.` };
            });
        }
        if (finish) {
            const site = finish[1];
            return exclusive(res, "login", "Saving your login", async () => {
                const count = await finishLogin(site);
                audit.write({ eventType: "login connected", result: "success", message: `${SITE_LABEL[site]}, ${count} cookies` });
                return { ok: true, message: `${SITE_LABEL[site]} connected (${count} cookies saved).` };
            });
        }
        if (url === "/api/sync") {
            return exclusive(res, "sync", "Syncing your library from Humble (opens a hidden browser, can take a minute)", async () => {
                if (isDemo()) {
                    const r = demoSync(db, audit);
                    return { ok: true, message: `Synced ${r.items} items from ${r.orders} orders.` };
                }
                const r = await syncHumbleLibrary(db, audit);
                status.session.humble = r.problem && /log ?in|connect|accept/i.test(r.problem) ? "bad" : r.problem ? status.session.humble : "ok";
                const parts = [r.files !== undefined ? `Found ${r.items} library entries in ${r.orders} bundles, with ${r.files} downloadable files.` : `Added ${r.orders} orders (${r.items} items). ${r.skipped} orders were already in your catalog.`];
                if (r.steamKeyEntries > 0)
                    parts.push(`${r.steamKeyEntries} Steam key entries are in your library; fetching the key values is not built yet.`);
                if (r.problem)
                    parts.push(r.problem);
                return { ok: !r.problem, message: parts.join(" ") };
            });
        }
        if (url === "/api/redeem-next") {
            if (query.get("confirm") !== "yes") {
                return json(res, 200, { ok: false, message: "Tick the confirm box before redeeming a batch." });
            }
            return exclusive(res, "redeem", "Redeeming a batch of keys on Steam", async () => {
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
            return exclusive(res, "download", "Downloading files", async () => {
                if (isDemo()) {
                    const r = await demoDownload(db, audit);
                    return { ok: r.failed === 0, message: `Downloaded ${r.downloaded}, skipped ${r.skipped} already complete, failed ${r.failed}.` };
                }
                const cookie = loadCookieHeader();
                const items = allItems(db).filter((i) => i.filename !== "" && isOfferedByDefault(i.fileType));
                const primer = browserPrimer();
                let r;
                try {
                    r = await downloadItemsWith(items, downloadsDir(), audit, makeContentResolver(cookie, undefined, primer.prime), "");
                }
                finally {
                    await primer.close();
                }
                return { ok: r.failed === 0, message: `Downloaded ${r.downloaded}, skipped ${r.skipped} already complete, failed ${r.failed}.` };
            });
        }
        if (dl) {
            const id = decodeURIComponent(dl[1]);
            return exclusive(res, "download", "Downloading a file", async () => {
                if (isDemo()) {
                    const r = await demoDownload(db, audit, id);
                    return { ok: r.failed === 0, message: r.downloaded ? "Downloaded." : r.skipped ? "That file is already downloaded." : "Download failed." };
                }
                const cookie = loadCookieHeader();
                const items = allItems(db).filter((i) => (i.id === id || i.id.startsWith(id + ":")) && i.filename !== "");
                if (items.length === 0)
                    return { ok: false, message: "That item has no downloadable file." };
                const primer = browserPrimer();
                let r;
                try {
                    r = await downloadItemsWith(items, downloadsDir(), audit, makeContentResolver(cookie, undefined, primer.prime), "");
                }
                finally {
                    await primer.close();
                }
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
