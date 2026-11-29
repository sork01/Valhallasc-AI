#!/usr/bin/env bash
# Extracts the release art sources at older commits (read-only on the game repo): ./snapshots.sh <commit>...
set -eu
cd "$(dirname "$0")"
for c in "$@"; do
  [ -d "snapshots/$c" ] && continue
  mkdir -p "snapshots/$c"
  git -C /media/raid/valhallasc-data/firefox-scrolling archive "$c" scripts docs world | tar -x -C "snapshots/$c" --exclude='*.npz' --exclude='*.png'
done
