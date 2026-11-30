// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs its SpriteMaker sheets (the six Nornroot enemies and the Ember Key Ashwarden).
require('./lib/spritemaker-art.cjs')(['cathedral'])
  .catch(e => { console.error(e); process.exitCode = 1; });
