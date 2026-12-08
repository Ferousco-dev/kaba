#!/bin/sh
# Puts the background songs in R2. Usage: npm run music:upload -- <folder> [--local|--remote]
# The folder must hold Appreciation128k.mp3 and Merciful_God128k.mp3. Keys match src/shared/music.ts.
set -e
dir="${1:?Give the folder with the songs}"
where="${2:---local}"
wrangler r2 object put convo-photos/music/appreciation.mp3 --file "$dir/Appreciation128k.mp3" --content-type audio/mpeg "$where"
wrangler r2 object put convo-photos/music/merciful-god.mp3 --file "$dir/Merciful_God128k.mp3" --content-type audio/mpeg "$where"
