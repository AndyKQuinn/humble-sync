## Why

The owner has a large Humble Bundle library and a Steam account, and both need to be tidied up: purchases are not cataloged anywhere, Steam keys sit unredeemed, and DRM-free files are hard to get in bulk. The tool will be used by a non-technical family member, so it has to run as a local web page with no command line.

## What Changes

- Add a local web app, served on localhost and opened by a launcher on the user's own machine.
- Log in to Humble Bundle and Steam through a browser window the tool opens. Store the resulting session cookies locally. Never store passwords.
- Build a catalog of all Humble orders and their items (title, publisher, type), stored locally.
- Add Steam keys from Humble orders to the Steam account, in batches of about 15 with a cooldown when Steam throttles. The user confirms each batch.
- List Steam keys that are not yet redeemed, including duplicates, so they can be shared.
- Keep an append-only audit log (CSV) of every catalog, redemption, and download event, with a masked key value (no full keys in the log).
- Download catalog items to one chosen folder, sorted into Games, Audio, Video, and Comics. Files are offered for download by file type, with a manual override per item.

No **BREAKING** changes: this is a new tool.

## Capabilities

### New Capabilities

- `account-login`: Opening a login window for Humble and Steam, capturing and storing session cookies locally, and detecting expired sessions.
- `humble-catalog`: Reading all Humble orders and items into a local catalog, with resumable sync.
- `steam-key-redemption`: Redeeming Humble Steam keys in batches with cooldown, confirmation, and retry of failed keys; listing unredeemed keys.
- `download-manager`: Filtering catalog items to downloadable types, running a limited-concurrency download queue, sorting into folders, and skipping completed files.
- `local-web-ui`: The localhost page and launcher that ties the other capabilities together.
- `audit-log`: An append-only record of every catalog, key, and download event, with masked keys. Written to a local CSV now, behind an interface so a live Google Sheets writer can be added later without changing the rest of the tool.

### Modified Capabilities

None. `openspec/specs/` is empty.

## Impact

- New application code (Node.js and TypeScript), a local SQLite database, and a bundled Playwright browser for the login window.
- External services: Humble Bundle and Steam websites, using the user's own session. No official APIs are used for purchases or key redemption.
- Terms of service: Steam key redemption happens in the logged-in browser with a human confirming each batch. This must be checked against Steam's terms before release.
- Data stored locally: session cookies, catalog database, downloaded files, audit log CSV. Cookies must not be inside the project folder.
