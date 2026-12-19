# Humble Sort

A local tool that catalogs a Humble Bundle account and a Steam account, shares unredeemed Steam keys, and downloads DRM-free files.

## Language

**Catalog**:
The local record of everything purchased on Humble, with metadata such as title and publisher. Built by the catalog pass.
_Avoid_: library, inventory

**Steam key**:
A product code bought in a Humble order that can be redeemed on Steam.
_Avoid_: code (when it could mean any code)

**Redemption**:
Adding a Steam key to the Steam account through Steam's web redemption page. Done in batches, with a cooldown when Steam throttles.
_Avoid_: activation, claim

**Download pass**:
The slow run that fetches files for catalog items, separate from the catalog pass.

## Decisions

- Authentication: the tool opens a login window and stores the resulting session cookies locally. It never stores passwords.
- Interface: a local web page served on localhost, opened by a launcher on the user's own machine.
- Downloads: saved to one chosen folder, sorted into subfolders by type (Games, Audio, Video, Comics).
- Redemption: done in the logged-in browser window, one batch at a time (about 15 keys), with a cooldown when Steam throttles. The user confirms each batch.
