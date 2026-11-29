# Drawn Human, Mothkin and Tidekin characters

Installed on `feat/spritemaker-zone-enemies` (https://gunning.se/ValhallaSprites/) in 1.17.0. The public game is not
changed. Gnomes were added in 1.18.0.

## What is drawn

- Each race has its own body for all ten rigs (five classes, female and male), 160x160, anchor (80,119):
  `<stem>_<race>_body`, `<stem>_<race>_body_hat` (under headgear), plus `<stem>_mothkin_wings` or
  `<stem>_tidekin_tail`.
- Each race has its own death. Humans fall stiff (knees never bend); Mothkin and Tidekin share a flat fall. Every worn
  piece has a death-only atlas for it, listed in `<stem>_human_die.txt` or `<stem>_mothkin_die.txt` with the fall's head
  poses.
- A Mage's or Priest's trousers stay behind the near side of the robe (body depth only).
- The released class bodies and worn atlases are unchanged. They are the fallback.

## The Gnome: Human pose, the Human's equipment moved to fit

The owner asked that Gnome equipment be scaled, not redrawn, and that the Gnome use the Human's pose so it fits. The
Gnome body (`<stem>_gnome_body`, `_body_hat`) keeps every joint direction of the Human, with arms 0.78 and legs 0.45 of
Human length, a barrel torso, Human elbows and the Human fall. It has no equipment art of its own.

`<stem>_gnome_fit.txt` holds, per pose, the Human picture's limb segments, a few points, and for 16 regions an affine
move onto the Gnome (inverse and forward) with a depth shift. `fitGear()` labels each pixel of a worn picture by region
(by slot: sleeves go with the arms, boots with the shins, cloth below the waist with the legs, a staff or mace with the
hand in `grip`, the shield with the left forearm, the quiver with the back), moves each region with nearest-pixel
sampling, pulls cloth a few depth units nearer so the body does not poke through, closes one-pixel seams and drops
crumbs. The death uses the Human fall's equipment pictures. Results are cached per piece and pose (1,500 entries).
In a desktop browser the first draw of a dressed Gnome frame with seven pieces took about 4 ms (median) against 1 ms for
a Human; cached frames cost nothing.

Until the Gnome body, its fit table and (for a death) the worn pieces' death art have arrived, the old attachment figure
is shown at its old .76/.67 size. A drawn frame carries its own scale (`canvas._scale`), Gnome head point
(`canvas._head`, for portraits) and saddle lift (`canvas._seat`, rig units: MountArt raises the shorter-hipped rider).

Regenerate on the project host with `spritemaker/data/exports/gnome-gear-20261129/export_gnome.py <class> [--female]`
(archived in `scripts/race-art/gnome-gear-20261129/`), then `python3 scripts/install_race_art.py --update`.

## Compositor (`client/magesprite.js`)

- `raceArt(race)` names a race's body and fall. Mothkin and Tidekin are in `RACE_APPEARANCE`. Human is in
  `HUMAN_APPEARANCE`, kept out of `RACE_APPEARANCE` so no trait art is requested for it. A look without a race is Human.
- The drawn body is used only once all its layers have loaded; a death also waits for the death art of every worn piece.
  Until then the released body (with attachments for the racial looks) is shown, so a new fall is never drawn under old
  equipment.
- Wings and tails are painted over a worn cloak. A tail is left out of mounted frames.

## Install and sources

`python3 scripts/install_race_art.py` copies the art from the SpriteMaker exports on the project host and merges the
metadata (`--check` compares). It only adds files. The art sources are archived in `scripts/race-art/<export folder>/`
as they were run from `spritemaker/data/exports/`; they read the game's class art scripts and never write them. Re-exporting
the class bodies from `scripts/make_*_sprites.py` does not touch these race files.

## Checks

- At install, the branch client drew all 30 saved SpriteMaker characters (Human, Mothkin, Tidekin; 272 frames each)
  pixel for pixel.
- `bash scripts/test-touch-bounded.sh tests/race-characters.cjs` pins every frame of every class's starting look for
  the four races, the death and fit-table gates, and writes portrait and mounted pictures to `test-results/`.
  `MUTATE=gate|human|over|fit|gnome|seat` must fail. `RECORD=1` re-records after an intended art change.
- `tests/playable-race-art.cjs` covers the attachment figure (Gnomes, and the others while loading).

## Known limits

- Hunters' bows cross the bow arm in most idle and walk frames, as in the released art.
- A knee can show past a robe's edge in side views; worn trousers can show through a robe.
- Moved Gnome equipment is approximate: death frames fit more loosely than standing ones, wide pieces (scarves, cloak
  trims, tall hoods) keep their spread, and a few pixels can part at joints. Not every piece was looked at.
- Gear coverage of the new bodies was sampled, not checked for every piece.
