# 3D figures

How the solid creatures, people, gear and mounts in `client/assets/{creatures3d,folk3d,mounts3d}` are made. The game never needs these scripts.
They write to an `out/` folder beside them (not committed) and need Node 20 and Python with Pillow and NumPy.

## Creatures (`creatures/`)
Every enemy is sculpted from its own design: 302 of them, bosses included. Two ways, same result:

- `d_<family>.mjs`: solids written as distance fields (`core.mjs`, `mammal.mjs`, `human.mjs`, `parts.mjs`).
- `b_*.mjs` and `t_*.mjs`: made in the 3DMaker app. `node to3dmaker.mjs <kinds>` saves each as a project `valhalla_sculpt_<kind>` there and its data in `3dm/<kind>.json`. A version in `3dm/` wins over one in `d_*.mjs`. The build needs 3DMaker's engine beside it (`from3dm.mjs` says where).

1. `node build.mjs <kinds, family or all>` writes `out/<kind>.bin` (all of them: about 4 minutes on 8 cores). Limits: 52 bones, 65,535 corners.
2. `node look.cjs out.jpg <pixels per metre> <columns> "kind,clip,moment,turn;..."` takes pictures with the game's own drawing code. Clips: idle walk attack hurt die.
3. `node floor.cjs [kinds]` measures how every dead body lies: nothing may hover.
4. `bash ship.sh` puts `out/` and `creatures3d.js` into the client and stamps the fingerprint (`stamp.py`).

For selected adult enemies, `fit.mjs` adjusts the torso and its named clothing and ornaments during packing. The model keeps its original animation weights. The profile uses metres in the resting pose. Check the packed files and layer names with `node tests/creature-fit.mjs` from the repository root.

Movement is code, one plan per body type (`PLAN` in `creatures3d.js`): quad crawl slug fly strut serpent octo man thing eldmarr. `look.cjs` does not pass through `foe()`, the function the game calls: after a change to the drawing code, look in the game as well.

## People and gear (`folk/`), mounts (`mounts/`)
`p3d/human.mjs` is the body, `folk/people.mjs`, `hair.mjs`, `gear.mjs`, `wear.mjs`, `cloak.mjs` and `race.mjs` what is put on it, and `folk/pack.mjs` writes the files. `p3d/sdf.mjs` does the sculpting. `mounts/export.py` and `mounts/build.mjs` do the same for the mounts.

### Fitted player armour

The female Crimson variant is self-contained. Other cuts in `gear/crimson.mjs` share tops and reuse whole lower components from the original armour. The four swatches carry the main colour, accent, trim and stone. The client uses the original outfit if the cut is missing or the mesh counts differ.

From the repository root, rebuild the tops after editing the cuts. Regenerate `fits.json` after any armour repack, since its ranges refer to the original triangle order. Run the stamp and test last.

```sh
mkdir -p scripts/figures3d/folk/cache
node scripts/figures3d/folk/pack.mjs ground client/assets/folk3d
WORKERS=4 node scripts/figures3d/gear/build.mjs client/assets/folk3d fitted
node scripts/figures3d/gear/fits.mjs client/assets/folk3d
python3 scripts/figures3d/stamp.py
node tests/folk3d-fit.cjs
```

### Fitted NPC clothing

Adult female NPCs use the same cuts with their own cloth, sash, trim and accent colours. The wardrobe in `folk/people.mjs` supplies the skirt, sleeves, waist apron and open outer layers. Keep the full `_f` outfits for fallback. After preparing the ground cache above, rebuild the NPC layers with the following commands.

```sh
node scripts/figures3d/folk/people.mjs client/assets/folk3d 0 1 \
  coat_tunic_waist coat_long_waist coat_robe_waist coat_dress_waist coat_gown_waist \
  coat_vest_waist coat_armor_waist apron_long_waist apron_short_waist over_tabard_waist \
  neck_mantle_open over_cloak_open
python3 scripts/figures3d/stamp.py
node tests/folk3d-fit.cjs
```

## Festival bosses (`bosses/`)
The six seasonal bosses are sculpted from scratch and moved by code (`client/bosses3d.js`), so they do not follow their old sprites.

1. One file per boss (`yulebuck.mjs` is the Grinch: a straw goat with a stolen tree). `kit.mjs` holds what they share: limbs, fists, leaves, roses, straw, cloaks. The skeletons, poses and lamps are in `client/bosses3d.js`.
2. `LO=1 COARSE=1.4 node build.mjs yulebuck,briarheart` writes `out/<name>.bin` and the light copy `out/<name>_lo.bin`, which the game uses at normal size and for shadows. Two at a time, about 30 s on 8 cores.
3. `node pack.mjs ../../../client/assets/bosses3d yulebuck` makes the file the game loads. Then run `python3 ../stamp.py`.
4. To look: copy `client/figures3d.js` and `client/bosses3d.js` here, then `node see.cjs out.jpg 300 3 'yulebuck,idle,0,.5;yulebuck,slash,.52,1'` (name, movement, moment, turn; `LIGHT=1`, `NIGHT=1`).
   `node act.cjs yulebuck out.jpg 0 10 80 0:5 12` plays a whole fight through the game's own drawing and names frames that jump. `node low.cjs yulebuck` measures how far body and weapon are from the ground.
