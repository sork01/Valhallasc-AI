#!/bin/bash
# ship.sh : on the box, take over what is sculpted in out/ into the client: files, list of kinds, fingerprint
cd ~/dev/valhalla-dev; S=scripts/figures3d/creatures; mkdir -p client/assets/creatures3d; cp $S/out/*.bin client/assets/creatures3d/; K=$(ls client/assets/creatures3d | sed 's/\.bin$//' | tr '\n' ' ' | sed 's/ $//'); K="$K" python3 - <<'P'
import os
s=open('scripts/figures3d/creatures/creatures3d.js').read(); assert '/*KINDS*/' in s; open('client/creatures3d.js','w').write(s.replace('/*KINDS*/',os.environ['K']))
P
python3 scripts/figures3d/stamp.py | tail -1; ls client/assets/creatures3d | wc -l; du -sh client/assets/creatures3d
