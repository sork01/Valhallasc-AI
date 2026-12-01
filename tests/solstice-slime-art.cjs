// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the six Silent Solstice sheets. Control: MUTATE_SHEET=cathedral_solstice_heart.png must fail.
// Draw scales: the new art is about twice as tall as the old, so each kind draws below stats x 0.72 ("fit on screen").
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['solstice_flurry', 'solstice_owl', 'solstice_guard', 'solstice_watcher', 'solstice_harbinger', 'solstice_heart'],
  { solstice_flurry: 0.62, solstice_owl: 0.75, solstice_guard: 0.9, solstice_watcher: 1.15, solstice_harbinger: 1.15, solstice_heart: 1.35 })
  .catch(e => { console.error(e); process.exitCode = 1; });
