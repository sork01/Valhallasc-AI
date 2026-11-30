// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract (the elites run here too).
require('./lib/spritemaker-art.cjs')(['moonspore'])
  .catch(e => { console.error(e); process.exitCode = 1; });
