import { chromium } from "playwright";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dataDir } from "./paths.js";
const LOGIN_URLS = {
    humble: "https://www.humblebundle.com/login",
    steam: "https://store.steampowered.com/login",
};
const COOKIE_DOMAINS = {
    humble: "humblebundle.com",
    steam: "steampowered.com",
};
const openWindows = {};
/** Opens a login window for the site. The user logs in there, including 2FA. The tool never sees the password. */
export async function openLogin(site) {
    if (openWindows[site])
        return;
    const profile = join(dataDir(), "profiles", site);
    mkdirSync(profile, { recursive: true, mode: 0o700 });
    const context = await chromium.launchPersistentContext(profile, {
        headless: process.env.HUMBLE_SORT_HEADLESS === "1",
    });
    openWindows[site] = context;
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(LOGIN_URLS[site]);
}
/** Saves the site's cookies to the data folder (owner-only) and closes the login window. Returns the cookie count. */
export async function finishLogin(site) {
    const context = openWindows[site];
    if (!context)
        throw new Error(`No login window is open for ${site}.`);
    const cookies = (await context.cookies()).filter((c) => c.domain.endsWith(COOKIE_DOMAINS[site]));
    writeFileSync(cookieFile(site), JSON.stringify(cookies, null, 2), { mode: 0o600 });
    await context.close();
    delete openWindows[site];
    return cookies.length;
}
export function cookieFile(site) {
    return join(dataDir(), `cookies-${site}.json`);
}
export function isConnected(site) {
    return existsSync(cookieFile(site));
}
export function isLoginOpen(site) {
    return openWindows[site] !== undefined;
}
