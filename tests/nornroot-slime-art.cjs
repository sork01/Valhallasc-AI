// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the six Nornroot sheets and the Ember Key Ashwarden.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['barrow_hound', 'barrow_scarab', 'barrow_spinner', 'barrow_doorward', 'barrow_threadkeeper', 'barrow_fatebound', 'ember_firelord'])
  .catch(e => { console.error(e); process.exitCode = 1; });
