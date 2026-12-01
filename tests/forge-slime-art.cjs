// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the fifteen Chained Forge sheets. Control: MUTATE_SHEET=cathedral_cf_eldmarr.png must fail.
// Draw scales: the new art is about twice as tall as the old, so each kind draws below the old 1.95 / 2.6 / 3.2 rule.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['cf_brute', 'cf_crawler', 'cf_caster', 'cf_sentry', 'cf_ingot', 'cf_kettil', 'cf_ysolt', 'cf_hallgrim', 'cf_sigrun', 'cf_dagfinn', 'cf_thorbjorg', 'cf_ragnhild', 'cf_orm', 'cf_hildr', 'cf_eldmarr'],
  { cf_brute: 0.9, cf_crawler: 1.1, cf_caster: 1.3, cf_sentry: 0.95, cf_ingot: 0.65, cf_kettil: 1.05, cf_ysolt: 1.25, cf_hallgrim: 1.1, cf_sigrun: 1.15, cf_dagfinn: 1.1, cf_thorbjorg: 1.25, cf_ragnhild: 1.05, cf_orm: 1.15, cf_hildr: 1.25, cf_eldmarr: 1.4 })
  .catch(e => { console.error(e); process.exitCode = 1; });
