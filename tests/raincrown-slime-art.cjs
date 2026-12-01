// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the six Rain Crown sheets. Control: MUTATE_SHEET=cathedral_rain_crown_sovereign.png must fail.
// Draw scales: the Droplet and Oracle keep the bank's stats x .72; the owner chose lower ones for the Guard and bosses.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['rain_crown_droplet', 'rain_crown_oracle', 'rain_crown_guard', 'rain_crown_gatekeeper', 'rain_crown_sibyl', 'rain_crown_sovereign'],
  { rain_crown_droplet: 1.25 * .72, rain_crown_oracle: 1.4 * .72, rain_crown_guard: 1, rain_crown_gatekeeper: 1.35, rain_crown_sibyl: 1.2, rain_crown_sovereign: 1.3 })
  .catch(e => { console.error(e); process.exitCode = 1; });
