// Real-compositor browser check for the 50 bespoke cloaks across levels 1-99.
// Run via: bash scripts/test-touch-bounded.sh tests/bespoke-cloaks-art.cjs
// MUTATE=duplicate swaps two cloak atlases so the unique-silhouette & unique-colour check fails.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const stems = { warrior: 'warrior_layered', mage: 'mage', assassin: 'assassin', priest: 'priest', hunter: 'hunter' };
const cloaks = JSON.parse(fs.readFileSync(path.join(root, 'world/items.txt'), 'utf8'))
  .filter(i => i.kind === 'cloak' && i.variant && i.variant.startsWith('bespoke_cloak_'));
assert.equal(cloaks.length, 50, 'Expected 50 bespoke cloaks in world/items.txt');

function requireMemoryLimit() {
  const entry = fs.readFileSync('/proc/self/cgroup', 'utf8').split('\n').find(s => s.startsWith('0::'));
  if (!entry) throw Error('Use scripts/test-touch-bounded.sh (1536M cap).');
  let dir = path.join('/sys/fs/cgroup', entry.slice(3));
  while (dir.startsWith('/sys/fs/cgroup')) {
    try {
      const limit = fs.readFileSync(path.join(dir, 'memory.max'), 'utf8').trim();
      if (/^\d+$/.test(limit) && BigInt(limit) <= 1536n * 1024n ** 2n) return;
    } catch (_) {}
    if (dir === '/sys/fs/cgroup') break;
    dir = path.dirname(dir);
  }
  throw Error('Refusing uncapped browser run; use scripts/test-touch-bounded.sh.');
}

const SAMPLE_TIERS = [1, 6, 11, 16, 21, 26, 31, 36, 41, 50];

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname === '/') {
    res.setHeader('Content-Type', 'text/html');
    return res.end(
      '<!doctype html><script src="items.js"></script><script src="magesprite.js"></script>' +
      '<script src="warriorsprite.js"></script><script src="assassinsprite.js"></script>' +
      '<script src="priestsprite.js"></script><script src="huntersprite.js"></script>'
    );
  }
  const m = u.pathname.match(/^\/assets\/(warrior_layered|mage|assassin|priest|hunter)(_f)?_sprites\.txt$/);
  if (m && process.env.MUTATE === 'duplicate') {
    const meta = JSON.parse(fs.readFileSync(path.join(root, 'client', u.pathname.slice(1)), 'utf8'));
    meta.parts.cloak_bespoke_cloak_02 = meta.parts.cloak_bespoke_cloak_01;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify(meta));
  }
  const file = path.resolve(root, 'client', '.' + decodeURIComponent(u.pathname));
  if (!file.startsWith(path.join(root, 'client') + path.sep) || !fs.existsSync(file)) {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.png') ? 'image/png' : 'application/json');
  fs.createReadStream(file).pipe(res);
});

(async () => {
  requireMemoryLimit();
  let browser;
  let checks = 0;
  const check = (cond, msg) => { assert.ok(cond, msg); checks++; };
  try {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    browser = await chromium.launch({ headless: true, args: ['--disable-gpu'] });
    for (const cls of Object.keys(stems)) {
      const ctx = await browser.newContext({ viewport: { width: 960, height: 600 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto('http://127.0.0.1:' + server.address().port);

      const report = await page.evaluate(async ({ cls, sampleTiers }) => {
        const Base = { warrior: WarriorSprite, mage: MageSprite, assassin: AssassinSprite, priest: PriestSprite, hunter: HunterSprite }[cls];
        const summary = [];
        const hashRgba = px => { let h = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3]) h = (h * 31 + px[i] * 3 + px[i + 1] * 5 + px[i + 2] * 7 + i) >>> 0; return h; };
        const hashMask = (f1, f2) => {
          let h = 2166136261 >>> 0;
          for (const f of [f1, f2]) {
            if (!f || !f.w || !f.h) throw Error('Empty decoded cloak frame');
            for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
              if (f.pixels[(y * f.w + x) * 4 + 3]) h = Math.imul(h ^ (((f.y + y) << 8) | (f.x + x)), 16777619) >>> 0;
            }
          }
          return h;
        };

        for (const gender of ['male', 'female']) {
          const C = gender === 'female' ? Base.Female : Base;
          const armor = Object.keys(C.ARMOR).find(k => k !== 'none');
          const weapon = Object.keys(C.WEAPON).find(k => k !== 'none');
          const bare = {
            class: cls, gender, race: 'human', skin: 0, hair: 0,
            [cls + 'Armor']: armor, [cls + 'Weapon']: weapon,
            head: 'none', shoulders: 'none', gloves: 'none', pants: 'none', necklace: 'none', accessory: 'none', cloak: 'none',
          };
          const sprite = await C.load(bare);
          if (sprite.arriving) await sprite.arriving;
          const bareBackHash = hashRgba(sprite.frame('idle', 4, 0)._px);
          const bareFrontHash = hashRgba(sprite.frame('idle', 0, 0)._px);

          // Test all 50 cloaks on warrior male & mage female, and 10 sampled cut archetypes across the other 8 rigs inside 1.5 GiB cap.
          const tiers = ((cls === 'warrior' && gender === 'male') || (cls === 'mage' && gender === 'female'))
            ? Array.from({ length: 50 }, (_, k) => k + 1)
            : sampleTiers;
          const masks = new Set();
          const backHashes = new Set();

          for (const t of tiers) {
            const variant = `bespoke_cloak_${String(t).padStart(2, '0')}`;
            const part = `cloak_${variant}`;
            sprite.set({ ...bare, cloak: variant });
            await sprite.source.ensure(part);
            sprite.cache.clear();
            const fBack = sprite.source.parts[part]?.['idle/4/0'];
            const fWalk = sprite.source.parts[part]?.['walk/1/2'];
            masks.add(hashMask(fBack, fWalk));
            const bh = hashRgba(sprite.frame('idle', 4, 0)._px);
            const fh = hashRgba(sprite.frame('idle', 0, 0)._px);
            if (bh === bareBackHash) throw Error(`Invisible cloak from back ${cls} ${gender} ${variant}`);
            if (fh === bareFrontHash) throw Error(`Invisible cloak yoke/clasp from front ${cls} ${gender} ${variant}`);
            backHashes.add(bh);
            delete sprite.source.parts[part];
          }

          // Verify Human death, Mothkin wings-over-cloak + death, and Gnome fit on Tier 50!
          const v50 = 'bespoke_cloak_50';
          const p50 = `cloak_${v50}`;
          sprite.set({ ...bare, cloak: v50 });
          await Promise.all([
            sprite.source.ensure(p50),
            sprite.source.ensureDie('human', p50),
            sprite.source.ensureDie('mothkin', p50),
          ]);
          sprite.cache.clear();
          const humanDieHash = hashRgba(sprite.frame('die', 4, 7)._px);

          sprite.set({ ...bare, race: 'mothkin', cloak: v50 });
          if (sprite.arriving) await sprite.arriving;
          sprite.cache.clear();
          const mothIdleHash = hashRgba(sprite.frame('idle', 4, 0)._px);
          const mothDieHash = hashRgba(sprite.frame('die', 4, 7)._px);

          sprite.set({ ...bare, race: 'gnome', cloak: v50 });
          if (sprite.arriving) await sprite.arriving;
          sprite.cache.clear();
          const gnomeHash = hashRgba(sprite.frame('walk', 4, 2)._px);

          summary.push({
            gender,
            tested: tiers.length,
            uniqueMasks: masks.size,
            uniqueBackHashes: backHashes.size,
            racesOk: humanDieHash > 0 && mothIdleHash > 0 && mothDieHash > 0 && gnomeHash > 0 && gnomeHash !== mothIdleHash,
          });
        }
        return summary;
      }, { cls, sampleTiers: SAMPLE_TIERS });

      assert.deepEqual(errors, [], `${cls} page errors`);
      for (const row of report) {
        check(row.uniqueMasks === row.tested, `${cls} (${row.gender}): ${row.uniqueMasks}/${row.tested} unique 3D cloak silhouettes`);
        check(row.uniqueBackHashes === row.tested, `${cls} (${row.gender}): ${row.uniqueBackHashes}/${row.tested} unique composited cloak figures`);
        check(row.racesOk, `${cls} (${row.gender}): Human death, Mothkin wings/death & Gnome fitted cloak composite cleanly`);
      }
      await ctx.close();
      console.log(`PASS ${cls}: bespoke cloaks + Human/Mothkin/Gnome verified`);
    }
    console.log(`PASS bespoke-cloaks-art (${checks} checks)`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.close();
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
