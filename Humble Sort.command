#!/bin/zsh
# Start Humble Sort. Keep this window open while you use the app. Closing it stops the app.
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
OPENER="${HUMBLE_SORT_OPENER:-open}"
cd "$(dirname "$0")" || { echo "Could not find the Humble Sort folder."; read "?Press Return to close. "; exit 1; }
node_major() { command -v node >/dev/null 2>&1 && node -p 'process.versions.node.split(".")[0]' 2>/dev/null; }

MAJOR=$(node_major)
if [ -z "$MAJOR" ] || [ "$MAJOR" -lt 24 ] || [ ! -f dist/server.js ] || [ ! -d node_modules/playwright ]; then
  echo ""
  echo "Humble Sort isn't set up yet (or needs Node.js 24 or newer)."
  echo "Double-click 'Set Up Humble Sort.command' first, then try again."
  read "?Press Return to close. "
  exit 1
fi

echo "Humble Sort is starting. Keep this window open while you use it."
node dist/server.js
