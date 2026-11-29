Mothkin reimagined (2026-11-28/29). Prepared only: nothing installed in Valhalla.

Rebuild order, from this folder:
  ./export-all.sh > export-all.log                           # death frames for every worn piece (resumable; delete
                                                             # die-report/ after changing a pose or renderer), then both body sets
  body/run.sh die_manifest.py && body/run.sh die_manifest.py --female
  python3 integrate.py                                       # merged metadata and bounds
  ./run.sh patch.mjs && ./run.sh verify.mjs verify-report.json
  body/run.sh fit.py                                         # fit-report.json (slow)
  ./run.sh build.mjs                                         # new projects; add --refresh "<label>" to update saved ones
  ./run.sh saved.mjs && ./run.sh page.mjs && ./run.sh review.mjs
  (cd valhalla && zip -q -r -X ../mothkin-valhalla-prepared.zip assets mothkin-compositor.patch)

Source of the art: body/mothkin_body.py; the fall: body/death.py (reads the game's scripts in
/media/raid/valhallasc-data/firefox-scrolling, release 83a697bc, never writes them).
Worn pieces are redrawn from source by body/gear.py. Some released pieces predate later source changes:
gear-sources-*.json names the commit that reproduces each (./export-all.sh recreates snapshots/ with ./snapshots.sh).
49 shoulder and helmet pieces per body were drawn with source never committed: body/refit.py + refit.json
redraw their released pixels (body/fit_shoulders.py recovered the shoulder sizes).
2026-11-29: new death (flat fall, fanned wings) and the camera-side wing in the back-left/back-right views.
2026-11-29 (owner): the wings are painted over a worn cloak in every facing (compositor patch).
Previous art source and scripts: superseded-20261129/.
superseded-antennae/ holds the first, antennae-only draft.

2026-11-29 evening: legs through robes (Mage and Priest). A robe skirt is flat plates with one depth each, so a nearer
thigh was painted over it. ../human-race-20261129/body/skirt_legs.py, called by every race's body renderer, moves the
trousers inside the skirt back behind its near side: body DEPTH only, no colour or equipment change. Part of the normal
export, so a rebuild keeps it. Not covered: a knee past the robe's outline in side views (owner has not asked to widen
robes), and worn trousers. Before/after counts, backups of the earlier projects and atlases, and the scripts used:
../robe-legfix-preview-20261129/.
Re-save one project with  node save.mjs <i>  (2, 3, 8, 9 = Mage f/m, Priest f/m), not build.mjs --refresh, which goes
through the running app with all ten projects.
