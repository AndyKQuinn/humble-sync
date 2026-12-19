import { upsertItem, upsertOrder } from "./db.js";
import { isLoginOpen, launchProfile } from "./login.js";
import { dataDir } from "./paths.js";
import { SessionExpiredError } from "./humble.js";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
/**
 * Humble's old order API (/api/v1/user/order) no longer exists. The library page now loads your items
 * through a page-internal request (a Next.js server action). This opens the saved Humble login in a hidden
 * browser, lets the page make that request itself, and reads the answer. Steam key values and download
 * links are NOT in this listing (keys are null until revealed), so this catalogs titles and bundles only.
 */
const LIBRARY_URL = "https://www.humblebundle.com/home/library";
const str = (x) => (typeof x === "string" ? x : "");
/** Reads the "1:{...}" line of a server-action response. Returns null if it is not a library listing. */
export function parseLibraryResponse(text) {
    for (const line of text.split("\n")) {
        if (!/^\d+:\{/.test(line))
            continue;
        try {
            const j = JSON.parse(line.slice(line.indexOf(":") + 1));
            if (Array.isArray(j?.results) && j?.pagination) {
                return { results: j.results, totalPages: Number(j.pagination.totalPages) || 1 };
            }
        }
        catch {
            // not JSON, keep looking
        }
    }
    return null;
}
/** Turns library entries into catalog rows. The bundle is the entry's subTitle. */
export function parseLibrary(entries) {
    const bundles = new Map();
    const items = [];
    let steamKeyEntries = 0;
    for (const e of entries) {
        const id = str(e?.id);
        if (!id)
            continue;
        const bundle = str(e.subTitle) || "Unknown bundle";
        const orderKey = "bundle:" + bundle;
        bundles.set(orderKey, bundle);
        const type = str(e.type);
        if (type === "steam")
            steamKeyEntries++;
        items.push({
            id, orderKey, title: str(e.title) || "Untitled", publisher: "",
            itemType: type === "steam" ? "game" : type === "download_drm_free" ? "other" : type || "other",
            fileType: "",
        });
    }
    return { bundles, items, steamKeyEntries };
}
/** Collects every library page by watching the page's own requests, then replaying them for later pages. */
export async function fetchLibraryEntries() {
    if (isLoginOpen("humble"))
        throw new Error("Close the Humble login window (click Done logging in) before syncing.");
    const profile = join(dataDir(), "profiles", "humble");
    mkdirSync(profile, { recursive: true, mode: 0o700 });
    const context = await launchProfile(profile, true);
    try {
        const page = context.pages()[0] ?? (await context.newPage());
        let first = null;
        page.on("response", async (r) => {
            try {
                if (first || r.request().method() !== "POST" || !r.url().includes("/home/library"))
                    return;
                const parsed = parseLibraryResponse(await r.text());
                if (parsed && parsed.results.length > 0) {
                    const h = r.request().headers();
                    first = { page: parsed, headers: { "next-action": h["next-action"], "next-router-state-tree": h["next-router-state-tree"] }, form: r.request().postData() ?? "" };
                }
            }
            catch {
                // response body unavailable, ignore
            }
        });
        await page.goto(LIBRARY_URL, { waitUntil: "networkidle", timeout: 60000 });
        if (!page.url().includes("/home/library")) {
            throw new SessionExpiredError("Humble did not accept the saved login. Click Connect Humble and log in again.");
        }
        await page.waitForTimeout(1500);
        const got = first;
        if (!got)
            return [];
        const all = [...got.page.results];
        for (let n = 2; n <= got.page.totalPages; n++)
            all.push(...(await replayPage(page, got, n)));
        return all;
    }
    finally {
        await context.close();
    }
}
export async function replayPage(page, got, n) {
    const text = await page.evaluate(async ({ headers, form, n }) => {
        const boundary = /^--(\S+)/.exec(form)?.[1] ?? "";
        const parts = form.split("--" + boundary).filter((p) => p.includes("name="));
        const fd = new FormData();
        for (const p of parts) {
            const m = /name="([^"]+)"\r?\n\r?\n([\s\S]*?)\r?\n$/.exec(p.replace(/--\s*$/, ""));
            if (!m)
                continue;
            fd.append(m[1], m[1] === "_1_page" ? String(n) : m[2]);
        }
        const res = await fetch(location.pathname, { method: "POST", headers, body: fd });
        return res.text();
    }, { headers: got.headers, form: got.form, n });
    return parseLibraryResponse(text)?.results ?? [];
}
/** Writes the library into the catalog. Safe to run again: existing items are updated, not duplicated. */
export function saveLibrary(db, audit, entries) {
    const parsed = parseLibrary(entries);
    const now = new Date().toISOString();
    db.exec("BEGIN");
    try {
        for (const [orderKey, name] of parsed.bundles)
            upsertOrder(db, orderKey, now, name);
        for (const item of parsed.items) {
            upsertItem(db, item);
            audit.write({ eventType: "catalog item seen", itemId: item.id, title: item.title, itemType: item.itemType, result: "success" });
        }
        db.exec("COMMIT");
    }
    catch (e) {
        db.exec("ROLLBACK");
        throw e;
    }
    return { orders: parsed.bundles.size, items: parsed.items.length, skipped: 0, steamKeyEntries: parsed.steamKeyEntries };
}
export async function syncHumbleLibrary(db, audit, fetchEntries = fetchLibraryEntries) {
    let entries;
    try {
        entries = await fetchEntries();
    }
    catch (e) {
        return { orders: 0, items: 0, skipped: 0, steamKeyEntries: 0, problem: e instanceof Error ? e.message : String(e) };
    }
    if (entries.length === 0) {
        return { orders: 0, items: 0, skipped: 0, steamKeyEntries: 0, problem: "Humble's library came back empty. Check that Connect Humble is logged in to the account that owns your games." };
    }
    return saveLibrary(db, audit, entries);
}
