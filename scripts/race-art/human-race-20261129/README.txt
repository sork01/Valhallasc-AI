Human playable characters reconstructed (2026-11-29). Saved in SpriteMaker only. NOT installed: the owner said
"don't install anything". No game file was changed.

SpriteMaker: ten projects "Human <class> — <body> (Reconstruction)", ids in projects-human.json. Layers: body and
starting gear, 160x160, anchor (80,119), 272 frames, the sprites' own colours (the game paints the creator's hair
colour over them; the Warrior's first choice is a dark grey-purple, not the art's brown).

Source: body/human_body.py (body, faces per class in FACES, hair), body/death.py (stiff fall, knees never bend).
Needs ../mothkin-race-20261128 for gear-sources and the older-source list (snapshots/ via ./snapshots.sh).
Rebuild: ./export-die.sh (gear fall, about 1 h; delete die-report/ and valhalla/die after changing the pose; it writes
valhalla/die) -> ./careful.sh python3 body/die_manifest.py [--female] -> rm valhalla/art/*_body_export.json;
./export-bodies.sh (about 40 min) -> ./careful.sh node --max-old-space-size=900 save.mjs <0-9>.

Fit rule: where the released body had a pixel the new one is never nearer; past its outline counts 3 farther,
contour lines 20 farther; a woman's hair below the ears is trimmed to the released outline plus 1 px.

Verified on the final art: 2,720 poses x 2 bodies none clipped/empty/nearer than released; saved projects match the
game compositor on all 272 frames. Verified on the unchanged death pose: knees straight in every art source
(body/check_knees.py); 3,051 gear pieces redrawn, unchanged clips pixel-identical to the release, no frame-edge
contact (mage weapons redrawn after a staff tilt); the two shared Assassin blade sets identical for both bodies.
Gear coverage: only a SAMPLE on the final rules (0.1-4.6% hidden). fit-report.json is from the first draft: stale.

NOT done: full gear-coverage run on the final art, whole-compositor check of other outfits/headgear, mounts, portraits,
browser test. valhalla/apply.py + manifest.json (package.py) were written for a later install and have NEVER been run:
untested, not a ready package. verify.mjs and check_atlases.py expect an installed copy and are stale/unrun.
Installing later also needs death.py/human_body.py in the game's art sources, or a re-export reverts pieces.

Hunter bow: the released poses put the bow through the bow arm (bow_clear.py: nearly every idle and walk frame, all
37 designs). A re-posed arm fixed it, then was UNDONE the same day on the owner's rule: "don't change anything that
needs to redraw lots of equipment". It needed every Hunter item redrawn (and the other races' prepared Hunter bodies).
The saved Hunters are back on the released arm pose, so the clipping is still there. body/bowfix.py is kept with
ENABLED = False (save.mjs REPOSED = false). Angling only the bow could not clear it.

Other races (live game 1.15.16): Mothkin, Tidekin and Gnomes have no body of their own; they use the Human class body
plus attachments (Gnomes scaled). Installing this Human body and death would change them too, unless the prepared
Mothkin/Tidekin race bodies are installed (own die art). The new death needs the die frames of all worn pieces
(already drawn, as requested).

2026-11-29 evening: legs through robes (Mage and Priest). A robe skirt is flat plates with one depth each, so a nearer
thigh was painted over it. ../human-race-20261129/body/skirt_legs.py, called by every race's body renderer, moves the
trousers inside the skirt back behind its near side: body DEPTH only, no colour or equipment change. Part of the normal
export, so a rebuild keeps it. Not covered: a knee past the robe's outline in side views (owner has not asked to widen
robes), and worn trousers. Before/after counts, backups of the earlier projects and atlases, and the scripts used:
../robe-legfix-preview-20261129/.
