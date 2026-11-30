// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the six Drowned Longship sheets.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['keel_crab', 'keel_deckhand', 'keel_lantern', 'keel_cargomaw', 'keel_bosun', 'keel_captain'])
  .catch(e => { console.error(e); process.exitCode = 1; });
