#!/bin/bash
# smoothall.sh : makes the missing out/<kind>.face files, ten creatures to a browser, three browsers
cd "$(dirname "$0")"; . ~/.dev-env; for f in out/*.bin; do k=$(basename $f .bin); [ -f out/$k.face ] || echo $k; done | xargs -n 10 | tr " " , | xargs -P 3 -I{} timeout 120 nice node smooth.cjs {}; echo all-done
