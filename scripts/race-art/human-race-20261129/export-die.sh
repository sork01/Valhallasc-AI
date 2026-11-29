#!/usr/bin/env bash
# New death frames for every worn piece, two cores, memory capped. Resumable: delete die-report/ after changing the pose.
cd "$(dirname "$0")/body"
exec systemd-run --user --scope --quiet -p MemoryMax=2500M -p MemorySwapMax=0 -p CPUQuota=200% \
  choom -n 700 -- timeout 4h env PYTHONDONTWRITEBYTECODE=1 VALHALLA_TOOLS=/media/raid/valhallasc-data/valhalla-tools \
  python3 export_die_all.py 2
