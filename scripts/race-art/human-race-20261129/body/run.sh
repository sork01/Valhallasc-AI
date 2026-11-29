#!/usr/bin/env bash
# Bounded runner on the shared production host: ./run.sh script.py [args]
cd "$(dirname "$0")"
exec systemd-run --user --scope --quiet -p MemoryMax=2G -p MemorySwapMax=0 -p CPUQuota=200% \
  timeout 40m env PYTHONDONTWRITEBYTECODE=1 python3 "$@"
