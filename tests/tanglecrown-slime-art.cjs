// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract: the seven Tanglecrown sheets.
require('./lib/spritemaker-art.cjs')(['tanglecrown', 'tangleelites'],
  ['orchidmantis', 'canopyglider', 'poolcaiman', 'drumgorilla', 'jadeanaconda', 'crownjaguar', 'rootcentipede'])
  .catch(e => { console.error(e); process.exitCode = 1; });
