import { loadCookieHeader } from "./humble.js";
/**
 * Diagnostic for the Humble sync. Run: npm run build && node dist/probe.js
 * Prints only status codes, headers, and response shape. No cookies, order keys, or values.
 */
const BASE = "https://www.humblebundle.com";
function shapeOf(v, d = 0) {
    if (d > 2)
        return "…";
    if (Array.isArray(v))
        return { array: v.length, first: v.length ? shapeOf(v[0], d + 1) : null };
    if (v && typeof v === "object")
        return Object.fromEntries(Object.entries(v).slice(0, 20).map(([k, x]) => [k, shapeOf(x, d + 1)]));
    return typeof v;
}
async function probe(label, path, cookie) {
    try {
        const res = await fetch(BASE + path, {
            headers: { cookie, accept: "application/json", "x-requested-with": "XMLHttpRequest" },
            redirect: "manual",
        });
        const type = res.headers.get("content-type") ?? "";
        const out = { label, path, status: res.status, location: res.headers.get("location")?.split("?")[0], type };
        const text = await res.text();
        out.bytes = text.length;
        if (type.includes("json")) {
            try {
                out.shape = shapeOf(JSON.parse(text));
            }
            catch {
                out.shape = "invalid json";
            }
        }
        else {
            out.title = /<title>([^<]*)/i.exec(text)?.[1];
        }
        console.log(JSON.stringify(out, null, 2));
        return out;
    }
    catch (e) {
        console.log(JSON.stringify({ label, path, error: String(e) }));
    }
}
const cookie = loadCookieHeader();
const listing = await probe("order list (current code)", "/api/v1/user/order", cookie);
await probe("home page (is the login valid?)", "/home/library", cookie);
await probe("order list, no x-requested-with variant", "/api/v1/user/order?ts=" + Date.now(), cookie);
void listing;
