// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the six Thunderheart sheets. Control: MUTATE_SHEET=cathedral_thunder_heart.png must fail.
// Draw scales: the Spark and Ray keep the bank's stats x .72; the owner chose lower ones for the Guard and bosses.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['thunder_spark', 'thunder_ray', 'thunder_guard', 'thunder_conductor', 'thunder_bastion', 'thunder_heart'],
  { thunder_spark: 1.3 * .72, thunder_ray: 1.55 * .72, thunder_guard: 1, thunder_conductor: 1.35, thunder_bastion: 1.35, thunder_heart: 1.55 })
  .catch(e => { console.error(e); process.exitCode = 1; });
