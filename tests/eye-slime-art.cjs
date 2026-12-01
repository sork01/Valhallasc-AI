// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the six Eye Below sheets. Control: MUTATE_SHEET=cathedral_eye_unblinking.png must fail.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['eye_drifter', 'eye_adept', 'eye_lurker', 'eye_lenswarden', 'eye_undertide', 'eye_unblinking'])
  .catch(e => { console.error(e); process.exitCode = 1; });
