// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract (the elite runs here too).
require('./lib/spritemaker-art.cjs')(['orrery', 'orreryelites'])
  .catch(e => { console.error(e); process.exitCode = 1; });
