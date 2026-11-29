#!/usr/bin/env bash
# After export.py (both genders): merge, patch, check, save to SpriteMaker, preview and package. One memory-capped step at a
# time (careful.sh), safe to rerun. Takes about 30 minutes; run it in the foreground or under nohup.
set -euo pipefail
cd "$(dirname "$0")"
NODE=/home/serveperry/.nvm/versions/node/v20.20.2/bin/node
CHARACTERS="Assassin Mage Hunter Warrior Priest"
RIGS="assassin assassin_f mage mage_f hunter hunter_f warrior_layered warrior_layered_f priest priest_f"
node_() { ./careful.sh $NODE --max-old-space-size=900 "$@"; }
./careful.sh python3 integrate.py
node_ patch.mjs
rm -rf parts && mkdir parts
for job in $CHARACTERS; do for body in female male; do node_ verify.mjs $job $body parts/verify-$job-$body.json; done; done
./careful.sh python3 verify_merge.py
for rig in $RIGS; do ./careful.sh python3 body/fit_part.py $rig; done
./careful.sh python3 body/fit_part.py --merge | tee fit-log.txt
node_ preview/live.mjs
if [ -f projects-remodel.json ]; then      # re-render the saved projects, writing their files directly
  for i in 0 1 2 3 4 5 6 7 8 9; do node_ save.mjs $i; done
else                                       # first time only: create them through a private SpriteMaker with a larger heap
  echo 'Create the projects with build.mjs against a temporary instance (see README.txt), then rerun.' >&2; exit 1
fi
node_ page.mjs
node_ review.mjs
node_ mounted.mjs
node_ portraits.mjs
rm -f tidekin-valhalla-prepared.zip
./careful.sh bash -c 'cd valhalla && zip -q -r -X ../tidekin-valhalla-prepared.zip assets races-compositor.patch'
unzip -tq tidekin-valhalla-prepared.zip
rm -rf parts
echo FINISHED
