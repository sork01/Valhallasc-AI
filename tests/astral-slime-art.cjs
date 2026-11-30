// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract (the three elites run here too).
require('./lib/spritemaker-art.cjs')(['astral', 'astralelites'])
  .catch(e => { console.error(e); process.exitCode = 1; });
