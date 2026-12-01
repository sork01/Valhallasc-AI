// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the seven Solar Crucible sheets (the Cinder is the Heart's boss add). Control: MUTATE_SHEET=cathedral_solar_heart.png must fail.
// Draw scales: the owner chose lower ones than the bank's stats x .72 for the sharper art.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['solar_emberling', 'solar_sunmoth', 'solar_crucible_guard', 'solar_ashwarden', 'solar_heliomancer', 'solar_heart', 'solar_cinder'],
  { solar_emberling: .85, solar_sunmoth: .95, solar_crucible_guard: 1.15, solar_ashwarden: 1.3, solar_heliomancer: 1.3, solar_heart: 1.4, solar_cinder: 1.35 })
  .catch(e => { console.error(e); process.exitCode = 1; });
