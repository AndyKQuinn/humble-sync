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
/**
 * Launch options for the login/redeem browser. Google refuses sign-in ("this browser or app may not be secure")
 * in Playwright's bundled Chromium, so use the user's installed Chrome with automation hints turned off,
 * falling back to the bundled browser if Chrome is not installed.
 */
export const browserOptions = {
    headless: process.env.HUMBLE_SORT_HEADLESS === "1",
    channel: "chrome",
    chromiumSandbox: true, // Playwright adds --no-sandbox by default, which makes Chrome show an "unsupported flag" warning bar
    ignoreDefaultArgs: ["--enable-automation"],
    args: ["--disable-blink-features=AutomationControlled"],
};
export async function launchProfile(profile, headless = browserOptions.headless) {
    try {
        return await chromium.launchPersistentContext(profile, { ...browserOptions, headless, ignoreDefaultArgs: [...browserOptions.ignoreDefaultArgs], args: [...browserOptions.args] });
    }
    catch {
        return await chromium.launchPersistentContext(profile, { headless });
    }
}
const openWindows = {};
/** Opens a login window for the site. The user logs in there, including 2FA. The tool never sees the password. */
export async function openLogin(site) {
    if (openWindows[site])
        return;
    const profile = join(dataDir(), "profiles", site);
    mkdirSync(profile, { recursive: true, mode: 0o700 });
    const context = await launchProfile(profile);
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
