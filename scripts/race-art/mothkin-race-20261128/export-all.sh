#!/usr/bin/env bash
# The long export on the shared host, bounded to two cores: death frames for every worn piece, then both body sets.
cd "$(dirname "$0")"
./snapshots.sh $(python3 -c 'import json; print(*sorted({c for g in ("male", "female") for c in json.load(open(f"gear-sources-{g}.json"))["found"].values() if c != "HEAD"}))')
cd body
exec systemd-run --user --scope --quiet -p MemoryMax=3G -p MemorySwapMax=0 -p CPUQuota=200% \
  timeout 4h env PYTHONDONTWRITEBYTECODE=1 VALHALLA_TOOLS=/media/raid/valhallasc-data/valhalla-tools \
  bash -c 'python3 export_die_all.py 2 && python3 export.py && python3 export.py --female'
