#!/usr/bin/env bash
# Downloads the audio of every video in a playlist as <videoId>.m4a, for the Colab notebook.
# Run it on your laptop (or Termux). YouTube blocks Colab's addresses, so do this part at home.
#
# Setup:  pip install -U yt-dlp      (Termux: pkg install python && pip install -U yt-dlp)
# Usage:  bash tools/fetch_audio.sh "<playlist url>" [output folder]
set -euo pipefail
URL="${1:?Usage: fetch_audio.sh <playlist url> [output folder]}"
OUT="${2:-./audio}"
mkdir -p "$OUT"
yt-dlp \
  -f "bestaudio[ext=m4a]/bestaudio" \
  -o "$OUT/%(id)s.%(ext)s" \
  --download-archive "$OUT/.done.txt" \
  --no-overwrites --ignore-errors --sleep-interval 2 \
  "$URL"
echo
echo "Done: $(ls "$OUT" | grep -v '^\.' | wc -l) files in $OUT"
echo "Upload that folder to Google Drive at MyDrive/golpokothon/audio/ then open the notebook."
