// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract: both Moonwell banks (the
// Echo and the six garden kinds) run it, and the geometry of every cell is checked by tests/spritemaker-enemies.py.
require('./lib/spritemaker-art.cjs')(['moonwell', 'moonwell_garden'])
  .catch(e => { console.error(e); process.exitCode = 1; });
