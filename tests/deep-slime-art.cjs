// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract.
require('./lib/spritemaker-art.cjs')(['deep'])
  .catch(e => { console.error(e); process.exitCode = 1; });
