// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the six Elder Hollow sheets. Control: MUTATE_SHEET=cathedral_elder_heart.png must fail.
// Draw scales: the regulars keep the bank's stats x .72; the owner chose lower ones for the three bosses.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['elder_thornling', 'elder_moth', 'elder_barkguard', 'elder_gatekeeper', 'elder_matron', 'elder_heart'],
  { elder_thornling: 1.35 * .72, elder_moth: 1.4 * .72, elder_barkguard: 1.75 * .72, elder_gatekeeper: 1.25, elder_matron: 1.25, elder_heart: 1.5 })
  .catch(e => { console.error(e); process.exitCode = 1; });
