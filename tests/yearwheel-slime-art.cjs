// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract: the seventeen Yearwheel sheets.
require('./lib/spritemaker-art.cjs')(['yearwheel', 'yearwheelelites'],
  ['brooknewt', 'sundarter', 'acornmimic', 'snowstoat', 'bloomtortoise', 'petalchimera', 'rainseraph', 'glasslion',
   'sunwheel', 'firephoenix', 'lanternowl', 'harvestreaper', 'ambermantis', 'rimesaber', 'snowgiant', 'longnightwyrm', 'equinoxstag'])
  .catch(e => { console.error(e); process.exitCode = 1; });
