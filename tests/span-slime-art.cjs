// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract. The Cathedral bank is shared:
// this runs the six Shattered Span sheets.
require('./lib/spritemaker-art.cjs')(['cathedral'],
  ['span_lynx', 'span_sentinel', 'span_caster', 'span_warden', 'span_weaver', 'span_archon'])
  .catch(e => { console.error(e); process.exitCode = 1; });
