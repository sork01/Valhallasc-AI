// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the eight Seed Vault sheets, two of them boss adds. Control: MUTATE_SHEET=cathedral_seed_worldseed.png must fail.
// Draw scales: the Seedling, Moth and Worldseed Seed keep the bank's stats x .72; the owner chose lower ones for the rest.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['seed_mote', 'seed_amberwing', 'seed_rootguard', 'seed_warden', 'seed_germinator', 'seed_worldseed', 'seed_sprout', 'seed_treant'],
  { seed_mote: 1.25 * .72, seed_amberwing: 1.45 * .72, seed_sprout: 1 * .72,
    seed_rootguard: 1, seed_warden: 1.2, seed_germinator: 1.2, seed_worldseed: 1.25, seed_treant: 1.05 })
  .catch(e => { console.error(e); process.exitCode = 1; });
