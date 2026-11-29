Tidekin remodelled (2026-11-29). Prepared only: nothing installed in Valhalla.

Rebuild order, from this folder:
  body/run.sh export.py && body/run.sh export.py --female    # body, body_hat and tail atlases (about 8 min if run in parallel)
  ./finish-run.sh                                            # merge, patch, checks, re-save projects, preview, package (~30 min)

Memory: the host is shared. careful.sh runs one step with a 1.5 GB cap and refuses to start under 2.5 GB available; save.mjs
writes project files directly so the running SpriteMaker is not loaded with them (ten through its API crashed it once).
To create the ten projects from nothing (build.mjs): start `PORT=7799 HOST=127.0.0.1 node --max-old-space-size=4096
server/server.js` in the SpriteMaker folder, run `SM_URL=http://127.0.0.1:7799 node build.mjs`, then compact.py, and stop it.

Source of the art: body/tidekin_body.py. body/preview.py renders dressed contact sheets for fast iteration.
body/fit_sample.py (add --female) measures in a minute how much worn gear the body covers; run it before exporting.
What keeps gear in front: anything past the body's silhouette counts as farther (REACH), and long locks lie on the body.
Needs ../mothkin-race-20261128: body/{gamerig,death,mothkin_body}.py (rig loader, the shared flat fall, helpers) and
valhalla/assets (the Mothkin bodies and the death art of every worn piece, which both races use). Delete neither.

Package, to install later (only if the owner asks):
  1. unzip ../mothkin-race-20261128/mothkin-valhalla-prepared.zip   (assets: death art both races need)
  2. unzip tidekin-valhalla-prepared.zip over it                    (assets: metadata and bounds listing both races)
  3. apply races-compositor.patch to client/magesprite.js           (replaces mothkin-compositor.patch; do not apply both)
Without step 1 a Tidekin still draws, but falls the released way.

Compositor changes beyond the Mothkin patch: each race names its over-cloak layer (wings or tail) and its death art;
the tail takes the chosen skin colour; a tucked layer (the tail) is left out of mounted frames.

Checks: verify-report.json, fit-report.json, saved-report.json, preview/mounted.png, preview/portraits.png.
Preview page: index.html (https://gunning.se/spritemaker/exports/tidekin-race-20261129/index.html).

2026-11-29 evening: legs through robes (Mage and Priest). A robe skirt is flat plates with one depth each, so a nearer
thigh was painted over it. ../human-race-20261129/body/skirt_legs.py, called by every race's body renderer, moves the
trousers inside the skirt back behind its near side: body DEPTH only, no colour or equipment change. Part of the normal
export, so a rebuild keeps it. Not covered: a knee past the robe's outline in side views (owner has not asked to widen
robes), and worn trousers. Before/after counts, backups of the earlier projects and atlases, and the scripts used:
../robe-legfix-preview-20261129/.
