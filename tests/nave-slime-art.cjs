// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the 5 Grand Nave sheets. Control: MUTATE_SHEET=cathedral_hierophant.png must fail.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['abysszealot', 'chainmarshal', 'starseraph', 'tidejudicator', 'hierophant'])
  .catch(e => { console.error(e); process.exitCode = 1; });
