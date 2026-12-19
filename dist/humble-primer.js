import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { isLoginOpen, launchProfile } from "./login.js";
import { dataDir } from "./paths.js";
/**
 * Humble creates an item's signed download links when its file button is clicked on the item page.
 * This does that click in a hidden browser with the saved Humble login, and cancels the browser's own
 * download. The app then fetches the file itself, with its own size checks. Links last about 24 hours.
 */
export function browserPrimer() {
    let context = null;
    async function open() {
        if (context)
            return context;
        if (isLoginOpen("humble"))
            throw new Error("Close the Humble login window (click Done logging in) before downloading.");
        const profile = join(dataDir(), "profiles", "humble");
        mkdirSync(profile, { recursive: true, mode: 0o700 });
        context = await launchProfile(profile, true);
        return context;
    }
    return {
        async prime(entryId) {
            const ctx = await open();
            const page = await ctx.newPage();
            try {
                page.on("download", (d) => void d.cancel().catch(() => undefined));
                await page.goto("https://www.humblebundle.com/home/library/content/" + encodeURIComponent(entryId), { waitUntil: "networkidle", timeout: 60000 });
                if (!page.url().includes("/home/library/content/"))
                    throw new Error("Humble did not accept the saved login. Click Connect Humble and log in again.");
                const buttons = page.locator("main button", { hasText: /\(\s*[\d.]+\s*[KMGT]?B\s*\)/ });
                const n = await buttons.count();
                if (n === 0)
                    throw new Error("Humble's item page shows no files");
                const ready = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/home/library/content/"), { timeout: 20000 }).catch(() => null);
                await buttons.first().click();
                await ready;
                await page.waitForTimeout(1500);
            }
            finally {
                await page.close().catch(() => undefined);
            }
        },
        async close() {
            await context?.close().catch(() => undefined);
            context = null;
        },
    };
}
