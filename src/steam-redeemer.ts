import { chromium, type BrowserContext, type Page } from "playwright";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { dataDir } from "./paths.js";
import { isLoginOpen } from "./login.js";
import type { KeyRedeemer } from "./redeem.js";
import type { KeyResult } from "./steam.js";

const REGISTER_URL = "https://store.steampowered.com/account/registerkey";

/** Sorts Steam's page text into our result types. Wording is unverified; unknown text stops the batch. */
export function classifySteamText(text: string): KeyResult | "unknown" {
  const t = text.toLowerCase();
  if (t.includes("too many") && t.includes("attempt")) return "throttled";
  if (t.includes("already") && (t.includes("activated") || t.includes("registered") || t.includes("redeemed"))) return "already_used";
  if (t.includes("successfully") || t.includes("has been added to your account") || t.includes("purchase receipt")) return "redeemed";
  if (t.includes("invalid") || t.includes("not valid") || t.includes("doesn't appear") || t.includes("does not appear")) return "invalid";
  return "unknown";
}

export class SteamRedeemer implements KeyRedeemer {
  private constructor(private readonly context: BrowserContext, private readonly page: Page) {}

  /** Opens a visible browser on the saved Steam login. Fails if the login window is still open. */
  static async open(): Promise<SteamRedeemer> {
    if (isLoginOpen("steam")) throw new Error("Close the Steam login window (click Done logging in) before redeeming.");
    const profile = join(dataDir(), "profiles", "steam");
    mkdirSync(profile, { recursive: true, mode: 0o700 });
    const context = await chromium.launchPersistentContext(profile, {
      headless: process.env.HUMBLE_SORT_HEADLESS === "1",
    });
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(REGISTER_URL);
    if (page.url().includes("/login")) {
      await context.close();
      throw new Error("Steam is not logged in. Click Connect Steam and log in first.");
    }
    return new SteamRedeemer(context, page);
  }

  async redeemOne(key: string): Promise<KeyResult | "unknown"> {
    await this.page.goto(REGISTER_URL);
    const input = this.page.locator('input[name="product_key"]');
    await input.fill(key);
    await input.press("Enter");
    await this.page.waitForTimeout(2500);
    const text = await this.page.locator("body").innerText();
    return classifySteamText(text);
  }

  async close(): Promise<void> {
    await this.context.close();
  }
}
