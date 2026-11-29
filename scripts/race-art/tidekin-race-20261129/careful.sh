#!/usr/bin/env bash
# One memory-careful step on the shared host: ./careful.sh command [args]
# Refuses to start with under 2.5 GB available (exit 75). The step may use at most 1.5 GB and no swap, so overrunning kills
# only the step, and the kernel is told to pick it first if the machine runs short.
cd "$(dirname "$0")"
free_kb=$(awk '/^MemAvailable/ {print $2}' /proc/meminfo)
if [ "$free_kb" -lt 2500000 ]; then echo "not starting: only $((free_kb / 1024)) MB available" >&2; exit 75; fi
exec systemd-run --user --scope --quiet -p MemoryMax=1500M -p MemorySwapMax=0 -p CPUQuota=150% \
  choom -n 700 -- timeout 9m env PYTHONDONTWRITEBYTECODE=1 "$@"
