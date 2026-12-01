// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the six Sunken Astrolabe sheets. Control: MUTATE_SHEET=cathedral_astro_axis.png must fail.
// Draw scales: the Gearling keeps the bank's stats x .72; the owner chose lower ones for the other five.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['astro_gearling', 'astro_starling', 'astro_sentinel', 'astro_warden', 'astro_navigator', 'astro_axis'],
  { astro_gearling: 1.25 * .72, astro_starling: .95, astro_sentinel: 1.05, astro_warden: 1.2, astro_navigator: 1.3, astro_axis: 1.35 })
  .catch(e => { console.error(e); process.exitCode = 1; });
