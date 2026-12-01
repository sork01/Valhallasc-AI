// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the six Pavilion sheets. Control: MUTATE_SHEET=cathedral_pavilion_sovereign.png must fail.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['pavilion_foldling', 'pavilion_inkmoth', 'pavilion_silkguard', 'pavilion_mirror', 'pavilion_weaver', 'pavilion_sovereign'])
  .catch(e => { console.error(e); process.exitCode = 1; });
