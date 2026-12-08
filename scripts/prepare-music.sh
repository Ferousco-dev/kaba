#!/bin/sh
# Makes the background songs small and gentle: mono 64 kbps MP3 (about half the size) at a soft,
# even loudness (-24 LUFS). Needs ffmpeg. Usage: npm run music:prepare -- <in-folder> <out-folder>
# Then upload the out-folder with npm run music:upload.
set -e
in="${1:?Give the folder with the original songs}"
out="${2:?Give a folder for the small copies}"
mkdir -p "$out"
for name in Appreciation128k Merciful_God128k; do
  ffmpeg -hide_banner -loglevel error -y -i "$in/$name.mp3" -map 0:a -map_metadata -1 \
    -af "loudnorm=I=-24:TP=-3:LRA=11" -ac 1 -ar 44100 -c:a libmp3lame -b:a 64k "$out/$name.mp3"
done
