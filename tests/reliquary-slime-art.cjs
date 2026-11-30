// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the 6 Coral Reliquary sheets. Control: MUTATE_SHEET=cathedral_reliquarypearl.png must fail.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['reliccrab', 'pearlwidow', 'glasscantor', 'relicwarden', 'coralregent', 'reliquarypearl'])
  .catch(e => { console.error(e); process.exitCode = 1; });
