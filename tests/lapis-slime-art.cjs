// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract: the seven Lapis Erg sheets.
// Control: MUTATE_SHEET=lapis_dunecolossus.png must fail.
require('./lib/spritemaker-art.cjs')(['lapis', 'lapiselites'], ['sandhopper', 'dunefennec', 'glassscorpion', 'sunvulture', 'dunecolossus', 'mirageroc', 'cobaltbasilisk'])
  .catch(e => { console.error(e); process.exitCode = 1; });
