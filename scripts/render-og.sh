#!/bin/sh
# Renders docs/og.html to public/og-image.png (1200x630) with headless Chrome, and the same
# picture without words to public/og-card-bg.jpg, which phones draw each place's share card on.
set -e
chrome="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
"$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=1200,630 --virtual-time-budget=2000 \
  --screenshot="$PWD/public/og-image.png" "file://$PWD/docs/og.html"
tmp="${TMPDIR:-/tmp}/kaba-og-card-bg.png"
"$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=1200,630 --virtual-time-budget=2000 \
  --screenshot="$tmp" "file://$PWD/docs/og.html#blank"
sips -s format jpeg -s formatOptions 82 "$tmp" --out "$PWD/public/og-card-bg.jpg" >/dev/null
rm -f "$tmp"
