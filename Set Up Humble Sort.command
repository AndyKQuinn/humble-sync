#!/bin/zsh
# Set Up Humble Sort. Double-click once after you get the folder. Safe to run again.
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
OPENER="${HUMBLE_SORT_OPENER:-open}"
cd "$(dirname "$0")" || { echo "Could not find the Humble Sort folder."; read "?Press Return to close. "; exit 1; }
node_major() { command -v node >/dev/null 2>&1 && node -p 'process.versions.node.split(".")[0]' 2>/dev/null; }

fail() {
  echo ""
  echo "Setup stopped at: $1"
  echo "Copy everything in this window and send it to Andy."
  read "?Press Return to close. "
  exit 1
}

echo ""
echo "=== Humble Sort setup ==="
echo ""

MAJOR=$(node_major)
if [ -z "$MAJOR" ] || [ "$MAJOR" -lt 24 ]; then
  if [ -z "$MAJOR" ]; then
    echo "Node.js is not installed on this Mac."
  else
    echo "Node.js version $MAJOR is installed, but Humble Sort needs version 24 or newer."
  fi
  echo "I'm opening the Node.js download page. Install the LTS version,"
  echo "then double-click this file again."
  "$OPENER" "https://nodejs.org/"
  read "?Press Return to close. "
  exit 1
fi

echo "Step 1 of 3: installing app parts (this can take a minute)..."
npm install || fail "installing app parts"

echo ""
echo "Step 2 of 3: downloading the browser used for logins (about 190 MB)..."
npx playwright install chromium || fail "downloading the browser"

echo ""
echo "Step 3 of 3: building the app..."
npm run build || fail "building the app"

echo ""
echo "Setup complete. Next time, double-click 'Humble Sort.command' to start the app."
read "?Press Return to close. "
