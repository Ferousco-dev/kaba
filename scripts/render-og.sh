#!/bin/sh
# Renders docs/og.html to public/og-image.png (1200x630) with headless Chrome.
set -e
chrome="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
"$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=1200,630 --virtual-time-budget=2000 \
  --screenshot="$PWD/public/og-image.png" "file://$PWD/docs/og.html"
