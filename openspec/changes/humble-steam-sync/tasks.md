## 1. Project setup

- [x] 1.1 Create Node.js and TypeScript project with a single start command
- [x] 1.2 Add SQLite and set up per-user data folder with restricted permissions
- [x] 1.3 Add Playwright and bundle the browser for the login window
- [x] 1.4 Create launcher that starts the local server and opens the page

## 2. Login

- [x] 2.1 Implement login window for Humble and capture cookies
- [ ] 2.2 Implement login window for Steam and capture cookies
- [x] 2.3 Store cookies in per-user data folder only
- [x] 2.4 Detect expired sessions and prompt reconnect

## 3. Humble catalog

- [x] 3.1 Read all orders and items from Humble with the stored session
- [x] 3.2 Store items with title, publisher, type, and download availability
- [x] 3.3 Save progress per order and resume interrupted syncs
- [x] 3.4 Implement incremental sync

## 4. Steam key redemption

- [ ] 4.1 Identify Humble Steam keys in the catalog and mark their state
- [x] 4.2 Implement batch redemption of up to 15 keys in the logged-in Steam window
- [x] 4.3 Require user confirmation before each batch
- [x] 4.4 Stop on throttle message, keep remaining keys pending, and show cooldown
- [x] 4.5 Implement list of unredeemed keys including duplicates

## 5. Downloads

- [x] 5.1 Filter catalog items by file type with per-item override
- [x] 5.2 Implement download queue with limited concurrency and retries
- [x] 5.3 Sort downloads into Games, Audio, Video, Comics folders
- [x] 5.4 Skip files already complete in the download folder

## 6. Local web page

- [x] 6.1 Build page with Connect Humble, Connect Steam, Sync, Redeem, Download actions
- [x] 6.2 Show plain-language status for each action
- [x] 6.3 Bind server to loopback address only

## 7. Verification

- [ ] 7.1 Test login capture and cookie storage location with a manual run
- [ ] 7.2 Test catalog sync against a real Humble account and resume after interruption
- [ ] 7.3 Test batch redemption stops on throttle message
- [ ] 7.4 Check Steam terms on browser-driven redemption before release

## 8. Audit log

- [x] 8.1 Create audit log CSV in the per-user data folder with a header row
- [x] 8.2 Append a row for each login, catalog, redemption, and download event
- [x] 8.3 Mask Steam keys to the last 4 characters before writing
- [ ] 8.4 Verify the CSV imports cleanly into Google Sheets
- [x] 8.5 Add an "Open audit log" link to the local web page

- [x] 8.6 Define the AuditWriter interface and implement the CSV writer behind it
