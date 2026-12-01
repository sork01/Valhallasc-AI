// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract: the seven Frostwake sheets.
require('./lib/spritemaker-art.cjs')(['frostwake'],
  ['snowhare', 'iceotter', 'frostheron', 'glaciercrab', 'bellmammoth', 'auroramanta', 'crevasseleviathan'])
  .catch(e => { console.error(e); process.exitCode = 1; });
