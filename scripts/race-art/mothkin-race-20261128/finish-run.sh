#!/usr/bin/env bash
# Checks, preview and package after an export: ./finish-run.sh ["<label>" to also re-render the saved projects]
set -eu
cd "$(dirname "$0")"
NODE=/home/serveperry/.nvm/versions/node/v20.20.2/bin/node
bounded() { systemd-run --user --scope --quiet -p MemoryMax=3G -p MemorySwapMax=0 -p CPUQuota=200% timeout 60m "$@"; }
bounded $NODE verify.mjs verify-report.json
bounded env PYTHONDONTWRITEBYTECODE=1 python3 body/fit.py | tee fit-log.txt
if [ -n "${1:-}" ]; then bounded $NODE build.mjs --refresh "$1"; fi
bounded $NODE saved.mjs
bounded $NODE page.mjs
bounded $NODE review.mjs
(cd valhalla && rm -f ../mothkin-valhalla-prepared.zip && bounded zip -q -r -X ../mothkin-valhalla-prepared.zip assets mothkin-compositor.patch)
unzip -tq mothkin-valhalla-prepared.zip
echo FINISHED
