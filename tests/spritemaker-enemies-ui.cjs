require('./lib/spritemaker-art.cjs')(process.env.SPRITEMAKER_BANKS?.split(',') || [])
  .catch(e => { console.error(e); process.exitCode = 1; });
