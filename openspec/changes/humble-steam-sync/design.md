## Context

The plan in `starting-point.md` needs four things from two websites that offer no public API for purchases or key redemption: Humble orders and downloads, and Steam key redemption. Access is through the user's own logged-in browser session. The primary user is a non-technical family member who runs the tool on their own computer. See `CONTEXT.md` for the shared terms and decisions already made.

## Goals / Non-Goals

**Goals:**
- Run unattended for a whole library: catalog once, then download and redeem in resumable steps.
- Never store passwords. Store session cookies locally only.
- Keep the user in control of every Steam redemption batch.

**Non-Goals:**
- Packaged desktop app or installer (possible later; the logic stays the same).
- Fully automatic Steam redemption in the background.
- Cross-device sync or a hosted service.
- Checking whether files are truly DRM-free. Filtering is by file type, with a manual override.

## Decisions

**Login via a browser window (not a password form or pasted cookies).** The tool launches a bundled Playwright browser, the user logs in (including 2FA), and the tool captures the cookies. Alternative: pasting cookies from devtools, rejected because it is too hard for the target user. Alternative: reading the browser's cookie store, rejected because it triggers Keychain prompts on macOS and breaks with browser updates.

**Node.js and TypeScript.** Playwright is first-class in Node, and the local web server, the catalog code, and the download queue can share one language. Alternative: Python, which works equally well but splits the stack between the server and browser automation.

**Local web page via a small HTTP server bound to 127.0.0.1.** Only the user's own browser can reach it. The page is plain HTML with minimal JavaScript, so there is no front-end build step. Alternative: a packaged desktop app, deferred.

**SQLite for the catalog and key state.** One file in the per-user data folder, no server to run. Alternative: JSON files, rejected because resumable sync and key-state queries are simpler in SQL.

**Steam redemption in batches of about 15, with a cooldown.** Steam throttles entry of about 20 to 25 keys at once, with a cooldown of roughly an hour (community reports; not confirmed by Valve). The tool redeems one batch, stops when Steam shows the throttle message, and records the remaining keys as pending. The user starts the next batch when ready. Failed keys are retried in a later batch, never in a loop.

**Downloads filtered by file type (PDF, EPUB, CBZ, CBR, MP3, FLAC, MP4, MKV), with a per-item override.** Humble's own DRM-free labels were not verified, so the tool does not rely on them. Games are not offered by default because file type does not show whether a game is DRM-free; the user decides per item.

**Downloads sorted by type into one chosen folder.** Subfolders: Games, Audio, Video, Comics.

**Audit log as a CSV file, appended to by the tool, with masked keys.** One row per event: timestamp, event type (catalog item seen, key redeemed, key failed, key pending, download started, download completed, download failed, download skipped, login connected), item ID, title, publisher, item type, masked key, batch ID, and result/message. Masked keys show only the last 4 characters, so the log can be shared or imported without exposing redeemable codes. All audit writes go through one AuditWriter interface. The first implementation writes the local CSV. A Google Sheets implementation (E1: Sheets API with the drive.file scope) is deferred to a later change, and it plugs into the same interface without touching the rest of the code. The CSV still imports into Google Sheets as-is, so it works as a fallback.

**Two passes: catalog (metadata, fast, resumable), then downloads (files, slow, limited concurrency).** The catalog pass runs over the whole library in one go. The download pass is a separate run.

## Risks / Trade-offs

- **Humble or Steam change their web pages or endpoints.** → Keep site-specific code in one module per site, so a fix touches one file.
- **Steam may treat browser-driven redemption as automation.** → Human confirms each batch; the tool never redeems silently. Check Steam's terms before release.
- **Session cookies expire mid-run.** → Detect the expired session, stop cleanly, and prompt for login again. Resume where it stopped.
- **Playwright browser download is large (about 150 MB) on first run.** → Show progress on the first-run screen.
- **Cookies on disk are sensitive.** → Store them in the per-user data folder with restricted file permissions, outside the project folder.
- **File-type filter misses or includes items.** → Per-item override in the UI.
- **Audit log grows large or is edited by hand.** → Append-only writes; each run adds rows and never rewrites earlier ones. Deleting it only loses history, not catalog or key state.

## Migration Plan

Not applicable. This is a new tool with no existing data. Rollback is removing the app folder and the data folder.

## Open Questions

- Exact Humble endpoints for listing orders and item downloads. To be confirmed during the catalog pass implementation.
- Whether Humble labels items as DRM-free. Not needed for the current design, but worth checking.
- Steam's terms on browser-driven key redemption. Must be checked before release.
