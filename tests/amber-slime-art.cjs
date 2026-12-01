// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the seven Amber Archive sheets (the Cocoon is the Last Memory's Amber Stasis boss add). Control: MUTATE_SHEET=cathedral_amber_memory.png must fail.
// Draw scales: the owner chose lower ones than the bank's stats x .72 for the sharper art.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['amber_page', 'amber_moth', 'amber_sentinel', 'amber_curator', 'amber_chronicle', 'amber_memory', 'amber_cocoon'],
  { amber_page: .8, amber_moth: .85, amber_sentinel: 1.1, amber_curator: 1.25, amber_chronicle: 1.6, amber_memory: 1.4, amber_cocoon: .95 })
  .catch(e => { console.error(e); process.exitCode = 1; });
