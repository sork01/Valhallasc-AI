const { run, replace } = require('./lib/touch.cjs');
const suite = {
  name: 'touch-cache',
  // the fault to catch: a cache too small that also gives up ground in view (the limit alone does no harm: ground in view is kept)
  mutate: async page => { const fs = require('node:fs'), path = require('node:path'), a = 'if (O.ox < r && O.oy < b && O.ox + O.w > l && O.oy + O.h > t) return; freeChunk(old)', b = 'const steps = inSteps(); waiting = 0;', code = fs.readFileSync(path.join(__dirname, '../client/field.js'), 'utf8'); if (!code.includes(a) || !code.includes(b)) throw Error('the lines to break are gone'); await page.route('**/field.js*', r => r.fulfill({ contentType: 'application/javascript', body: code.replace(a, 'freeChunk(old)').replace(b, 'chunkCacheLimit = 3; ' + b) })); },
  async test({ player, check, sleep }) {
    const page = await player('GroundCache');
    await sleep(300);
    await page.evaluate(() => {
      window.newCanvases = 0;
      const create = document.createElement;
      document.createElement = function(tag, ...args) {
        if (tag.toLowerCase() === 'canvas') newCanvases++;
        return create.call(this, tag, ...args);
      };
    });
    // The first ground, and plants and poses seen for the first time, are painted once and kept. After that a whole second must pass without a single new canvas.
    // Canvases are used again, so a cache that is too small shows in the pieces of ground it gives up, not in new canvases: both are counted.
    const settle = async () => {
      let created;
      for (let i = 0; i < 25; i++) {
        await page.evaluate(() => { newCanvases = 0; window.freed0 = Field._debug.groundFreed; });
        await sleep(1000);
        created = await page.evaluate(() => newCanvases + Field._debug.groundFreed - freed0);
        if (!created) break;
      }
      return created;
    };
    let created = await settle();
    check(created === 0, `stationary ground reuses its canvas tiles (${created} new canvases or pieces of ground given up)`);
    await page.evaluate(() => { Field.setPaused(true); Settings.show(); });
    created = await settle();
    check(created === 0, `opening Settings keeps the ground cache stable (${created} new canvases or pieces of ground given up)`);
  },
};
module.exports = suite;
if (require.main === module) run([suite]).catch(e => { console.error(e); process.exitCode = 1; });
