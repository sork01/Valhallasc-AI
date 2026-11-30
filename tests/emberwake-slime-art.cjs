// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the seven Emberwake sheets.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['ew_ashback', 'ew_glasswing', 'ew_slagjaw', 'ew_cinderhorn', 'ew_chainmaw', 'ew_bellows', 'ew_crown'])
  .catch(e => { console.error(e); process.exitCode = 1; });
