// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract: the seven Cairnspine sheets
// and the Avalanche Bear.
require('./lib/spritemaker-art.cjs')(['cairn', 'cairnelites'],
  ['screeferret', 'stoneibex', 'slateraven', 'ridgeadder', 'cairnbehemoth', 'whitebarktitan', 'stormcondor', 'avalanchebear'])
  .catch(e => { console.error(e); process.exitCode = 1; });
