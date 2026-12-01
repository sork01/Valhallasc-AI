// The PixelFlow palette/pose assertions were replaced with the installed SpriteMaker contract: the five Stormglass sheets and
// the two Stormglass elites.
require('./lib/spritemaker-art.cjs')(['stormglass', 'stormelites'],
  ['saltclaw', 'stormgull', 'glassray', 'breakersentinel', 'maelstromheart', 'lamphermit', 'stormtusk'])
  .catch(e => { console.error(e); process.exitCode = 1; });
