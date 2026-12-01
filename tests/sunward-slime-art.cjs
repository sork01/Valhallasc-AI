// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract: the seven Sunward sheets.
require('./lib/spritemaker-art.cjs')(['sunward', 'sunwardelites'],
  ['meadowhare', 'sunbacksnail', 'brushfox', 'spadebadger', 'honeyjaw', 'wickerwarden', 'harrowox'])
  .catch(e => { console.error(e); process.exitCode = 1; });
