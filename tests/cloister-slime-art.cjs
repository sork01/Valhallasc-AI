// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the 8 Flooded Cloister sheets. Control: MUTATE_SHEET=cathedral_choirsinger.png must fail.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['tidetemplar', 'tidecantor', 'tideleech', 'bellkeeper', 'mournsister', 'rootabbot', 'choirmother', 'choirsinger'])
  .catch(e => { console.error(e); process.exitCode = 1; });
