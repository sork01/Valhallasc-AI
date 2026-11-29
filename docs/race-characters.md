# Drawn Human, Mothkin and Tidekin characters

Installed on `feat/spritemaker-zone-enemies` (https://gunning.se/ValhallaSprites/) in 1.17.0. The public game is not
changed. Gnomes keep their attachment look (the class body scaled, with traits) until their new body and gear are fitted.

## What is drawn

- Each race has its own body for all ten rigs (five classes, female and male), 160x160, anchor (80,119):
  `<stem>_<race>_body`, `<stem>_<race>_body_hat` (under headgear), plus `<stem>_mothkin_wings` or
  `<stem>_tidekin_tail`.
- Each race has its own death. Humans fall stiff (knees never bend); Mothkin and Tidekin share a flat fall. Every worn
  piece has a death-only atlas for it, listed in `<stem>_human_die.txt` or `<stem>_mothkin_die.txt` with the fall's head
  poses.
- A Mage's or Priest's trousers stay behind the near side of the robe (body depth only).
- The released class bodies and worn atlases are unchanged. They are the fallback.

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
  the three races and the unchanged Gnome, the death gate, and writes portrait and mounted pictures to `test-results/`.
  `MUTATE=gate|human|over` must fail. `RECORD=1` re-records after an intended art change.
- `tests/playable-race-art.cjs` covers the attachment figure (Gnomes, and the others while loading).

## Known limits

- Hunters' bows cross the bow arm in most idle and walk frames, as in the released art.
- A knee can show past a robe's edge in side views; worn trousers can show through a robe.
- Gear coverage of the new bodies was sampled, not checked for every piece.
