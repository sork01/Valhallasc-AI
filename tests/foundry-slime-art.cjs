// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the six Black Hour Foundry sheets. Control: MUTATE_SHEET=cathedral_null_hour.png must fail.
// Draw scales: the new art is about twice as tall as the old, so each kind draws below the null_ 1.9 / 2.6 rule.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['null_hauler', 'null_breaker', 'null_coil', 'null_bell', 'null_conductor', 'null_hour'],
  { null_hauler: 1.0, null_breaker: 1.0, null_coil: 0.9, null_bell: 1.3, null_conductor: 1.2, null_hour: 1.3 })
  .catch(e => { console.error(e); process.exitCode = 1; });
