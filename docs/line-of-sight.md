# Line of sight

Owner rule (2026-12-05): whether something blocks sight depends on how tall it is, not how wide. Walls, big rocks,
water and lava block; small rocks and other small things do not.

- `world/low-objects.txt` lists the object kinds drawn under 80 px (a person is about 100). `client/field.js`
  carries the same list (`LOW_OBJECTS`); `tests/sight-low-objects.cjs` fails when they differ.
- Walls, water, lava and the void are never listed, whatever their height. An unlisted kind blocks, so give a new
  low decoration an entry. Measure with `bash scripts/test-touch-bounded.sh tests/tools/object-heights.cjs`.
- `Map::sight_clear` is for noticing, aiming, shots (both ways), skills, gathering reach and the Eye's gaze.
  `Map::line_clear` is for walking and still stops at everything.
- Thin tall things (lamp posts, torches, banners, notice boards, trees) block, because they are tall.
