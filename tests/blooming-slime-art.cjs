// The PixelFlow pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the six Blooming Labyrinth sheets. Control: MUTATE_SHEET=cathedral_bloom_heart.png must fail.
// Draw scales: the owner chose lower ones than the bank's stats x .72 for the sharper art.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['bloom_spore', 'bloom_moth', 'bloom_guard', 'bloom_thornkeeper', 'bloom_mirror', 'bloom_heart'],
  { bloom_spore: .8, bloom_moth: .85, bloom_guard: 1.05, bloom_thornkeeper: 1.35, bloom_mirror: 1.25, bloom_heart: 1.35 })
  .catch(e => { console.error(e); process.exitCode = 1; });
