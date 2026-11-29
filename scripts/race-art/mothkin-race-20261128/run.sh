#!/usr/bin/env bash
# Bounded runner (shared production host): ./run.sh script.mjs [args]
cd "$(dirname "$0")"
exec systemd-run --user --scope --quiet -p MemoryMax=3G -p MemorySwapMax=0 -p CPUQuota=150% \
  timeout 10m /home/serveperry/.nvm/versions/node/v20.20.2/bin/node "$@"
