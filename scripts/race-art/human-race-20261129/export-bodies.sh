#!/usr/bin/env bash
# Body and headgear-body atlases for the ten rigs, one memory-capped process each (resumable).
set -euo pipefail
cd "$(dirname "$0")"
for flag in "" "--female"; do
  for cls in assassin mage hunter warrior priest; do
    stem=$([ $cls = warrior ] && echo warrior_layered || echo $cls)$([ -n "$flag" ] && echo _f || true)
    [ -f valhalla/art/${stem}_body_export.json ] && continue
    ./careful.sh python3 body/export.py $cls $flag
  done
done
echo BODIES DONE
