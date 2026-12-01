// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract: the seven Ribbonwild sheets.
require('./lib/spritemaker-art.cjs')(['ribbonwild', 'ribbonelites'],
  ['ribbongecko', 'balloonbeetle', 'paintedmacaw', 'jesterling', 'paradegryphon', 'maskcolossus', 'whorlshell'])
  .catch(e => { console.error(e); process.exitCode = 1; });
