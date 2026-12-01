// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract: the six Prismwaste sheets and
// the Shatterhorn.
require('./lib/spritemaker-art.cjs')(['prism', 'prismelites'],
  ['miragejackal', 'shardscarab', 'glassharrier', 'prismsentinel', 'mirrorqueen', 'sunshard', 'shatterhorn'])
  .catch(e => { console.error(e); process.exitCode = 1; });
