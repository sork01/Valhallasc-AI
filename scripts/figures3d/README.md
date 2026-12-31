# 3D figures

How the solid creatures, people, gear and mounts in `client/assets/{beasts3d,folk3d,mounts3d}` are made. The game never needs these scripts.
They write to an `out/` folder beside them (not committed) and need Node 20 and Python with Pillow and NumPy.

## Creatures (`beasts/`)
Every enemy is built from its own SpriteMaker script, so each solid follows the pose of the original in every picture.

1. `bash all.sh list.json` builds all of them, 7 at a time (about 10 minutes on 8 cores). `python3 pick.py wolf,yeti && bash all.sh some.json` builds only those.
   - `record.mjs` runs a script and notes every shape it paints. `build.mjs` matches the shapes from pose to pose, inflates them to solids (`shape.mjs`), melts what belongs together, keeps apart what moves apart, and paints the skins. `reduce.mjs` brings the triangles down.
   - The inside of a mouth and opened wings are only drawn in some poses. They are built from the picture where they are largest.
   - Then the drawing itself goes onto the side that faces the viewer, so faces, teeth and seams are exactly as drawn: `bash smoothall.sh` takes the first standing picture of each creature at four times the size (`smooth.cjs`), and `node face.mjs <kinds or all>` lays it on every surface seen in that pose. Run it once after each build.
   - The Cinder Wisp is not built from its script: flames came out as a mop. `node wisp.mjs wisp out` sculpts, paints and moves it by hand. `batch.mjs`, `face.mjs` and `falls.py` leave it alone. A good pattern for any other creature that is worth more than the automatic way gives.
2. `python3 skins.py` turns the skins into WebP.
3. `node pack.mjs ../../../client/assets/beasts3d <kinds or all>` makes the files the game loads.
   Then `python3 tone.py` compares light and colour of every solid with its drawing (`tone.json`); run steps 2 and 3 once more and the skins are brought to it.
4. `python3 iou.py` measures how well every pose covers the original picture (`iou.json`). About 0.9 is normal; under 0.7 a part has been lost.
5. `python3 falls.py iou.json` marks, in the packed files, where a death was redrawn with other parts. From there the game lets the solid body fall instead. **Run it after every pack.**
6. `python3 ../stamp.py` stamps a fingerprint of the files into the client, so nobody gets old ones from the browser's cache. Run it after packing people or mounts too.

`node mstrip.cjs out.jpg wolf,yeti` shows ten pictures of each beside the original; `node dstrip.cjs out.jpg wolf,yeti` shows how they die. Both read `../p3d/figures3d.js` and `beasts3d.js`: copy those from `client/` first.
`list.json` holds a few hand-set options per creature (`o`): `front` for one drawn from the front, `body` for which part is the body, `mats` for what a palette is made of (`skin fur bone ice metal stone shell wood cloth glow slime`), `thin: false` for wings that should stay thick, `horn` (thickness) and `hornz` (how far out to the sides) for horns that would cover the face.

## People and gear (`folk/`), mounts (`mounts/`)
`p3d/human.mjs` is the body, `folk/people.mjs`, `hair.mjs`, `gear.mjs`, `wear.mjs`, `cloak.mjs` and `race.mjs` what is put on it, and `folk/pack.mjs` writes the files. `p3d/sdf.mjs` does the sculpting. `mounts/export.py` and `mounts/build.mjs` do the same for the mounts.

## Festival bosses (`bosses/`)
The six seasonal bosses are sculpted from scratch and moved by code (`client/bosses3d.js`), so they do not follow their old sprites.

1. One file per boss (`yulebuck.mjs` is the Grinch: a straw goat with a stolen tree). `kit.mjs` holds what they share: limbs, fists, leaves, roses, straw, cloaks. The skeletons, poses and lamps are in `client/bosses3d.js`.
2. `LO=1 COARSE=1.4 node build.mjs yulebuck,briarheart` writes `out/<name>.bin` and the light copy `out/<name>_lo.bin`, which the game uses at normal size and for shadows. Two at a time, about 30 s on 8 cores.
3. `node pack.mjs ../../../client/assets/bosses3d yulebuck` makes the file the game loads. Then run `python3 ../stamp.py`.
4. To look: copy `client/figures3d.js` and `client/bosses3d.js` here, then `node see.cjs out.jpg 300 3 'yulebuck,idle,0,.5;yulebuck,slash,.52,1'` (name, movement, moment, turn; `LIGHT=1`, `NIGHT=1`).
   `node act.cjs yulebuck out.jpg 0 10 80 0:5 12` plays a whole fight through the game's own drawing and names frames that jump. `node low.cjs yulebuck` measures how far body and weapon are from the ground.
