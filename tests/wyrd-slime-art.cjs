// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract.
require('./lib/spritemaker-art.cjs')(['wyrd', 'wyrdelites'])
  .catch(e => { console.error(e); process.exitCode = 1; });
