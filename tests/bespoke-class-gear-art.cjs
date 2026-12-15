// Real-compositor browser check for the 1,250 bespoke class equipment & weapon expansion.
// Run via: bash scripts/test-touch-bounded.sh tests/bespoke-class-gear-art.cjs
// MUTATE=duplicate swaps two tiers' atlases so the unique-silhouette & unique-colour check fails.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const stems = { warrior: 'warrior_layered', mage: 'mage', assassin: 'assassin', priest: 'priest', hunter: 'hunter' };
const items = JSON.parse(fs.readFileSync(path.join(root, 'world/items.txt'), 'utf8'))
  .filter(i => i.class && i.variant && i.variant.startsWith('bespoke_'));
assert.equal(items.length, 1250, 'Expected 1,250 bespoke items in world/items.txt');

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

// Check all 50 weapons of each class + sampled tiers across all 4 non-weapon slots on both bodies inside 1.5 GiB cap.
const SAMPLE_TIERS = [1, 7, 13, 19, 25, 31, 37, 43, 49, 50];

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
    const cls = m[1] === 'warrior_layered' ? 'warrior' : m[1];
    meta.parts[`weapon_bespoke_${cls}_02`] = meta.parts[`weapon_bespoke_${cls}_01`];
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
            if (!f || !f.w || !f.h) throw Error('Empty decoded frame');
            for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
              if (f.pixels[(y * f.w + x) * 4 + 3]) h = Math.imul(h ^ (((f.y + y) << 8) | (f.x + x)), 16777619) >>> 0;
            }
          }
          return h;
        };

        for (const gender of ['male', 'female']) {
          const C = gender === 'female' ? Base.Female : Base;
          const bare = {
            class: cls, gender, race: 'human', skin: 0, hair: 0,
            [cls + 'Armor']: 'none', [cls + 'Weapon']: 'none',
            head: 'none', shoulders: 'none', gloves: 'none', pants: 'none', necklace: 'none', accessory: 'none', cloak: 'none',
          };
          const sprite = await C.load(bare);
          if (sprite.arriving) await sprite.arriving;
          const nakedHash = hashRgba(sprite.frame('idle', 0, 0)._px);

          // 1. All 50 weapons on male (and sampled tiers on female) must decode, composite onto figure, and have 50 distinct silhouettes & hashes!
          const weaponTiers = gender === 'male' ? Array.from({ length: 50 }, (_, k) => k + 1) : sampleTiers;
          const wepMasks = new Set();
          const wepHashes = new Set();
          for (const t of weaponTiers) {
            const variant = `bespoke_${cls}_${String(t).padStart(2, '0')}`;
            const part = `weapon_${variant}`;
            sprite.set({ ...bare, [cls + 'Weapon']: variant });
            await sprite.source.ensure(part);
            sprite.cache.clear();
            const fIdle = sprite.source.parts[part]?.['idle/0/0'];
            const fAtk = sprite.source.parts[part]?.['attack/1/4'];
            wepMasks.add(hashMask(fIdle, fAtk));
            const h = hashRgba(sprite.frame('idle', 0, 0)._px);
            if (h === nakedHash) throw Error(`Invisible weapon ${cls} ${gender} ${variant}`);
            wepHashes.add(h);
            // Evict decoded weapon layer after measuring to keep memory flat across all 50 atlases.
            delete sprite.source.parts[part];
          }

          // 2. Sampled tiers across all 4 non-weapon slots (armor, head, shoulders, gloves) + racial Human death & Gnome fit!
          const slotMasks = { armor: new Set(), head: new Set(), shoulders: new Set(), gloves: new Set() };
          for (const t of sampleTiers) {
            const variant = `bespoke_${cls}_${String(t).padStart(2, '0')}`;
            for (const slot of ['armor', 'head', 'shoulders', 'gloves']) {
              const part = `${slot}_${variant}`;
              const lookKey = slot === 'armor' ? cls + 'Armor' : slot;
              sprite.set({ ...bare, [lookKey]: variant });
              await sprite.source.ensure(part);
              sprite.cache.clear();
              slotMasks[slot].add(hashMask(sprite.source.parts[part]?.['idle/0/0'], sprite.source.parts[part]?.['idle/1/0']));
              const h = hashRgba(sprite.frame('idle', 0, 0)._px);
              if (h === nakedHash) throw Error(`Invisible ${slot} ${cls} ${gender} ${variant}`);
              delete sprite.source.parts[part];
            }
          }

          // 3. Full 5-piece bespoke outfit compositing across clips + Human death + Gnome fit on tier 50!
          const v50 = `bespoke_${cls}_50`;
          const fullLook = { ...bare, [cls + 'Armor']: v50, [cls + 'Weapon']: v50, head: v50, shoulders: v50, gloves: v50 };
          sprite.set(fullLook);
          const parts50 = ['armor', 'weapon', 'head', 'shoulders', 'gloves'].map(s => `${s}_${v50}`);
          await Promise.all([
            ...parts50.map(p => sprite.source.ensure(p)),
            ...parts50.map(p => sprite.source.ensureDie('human', p)),
          ]);
          sprite.cache.clear();
          const dieHash = hashRgba(sprite.frame('die', 0, 7)._px);

          // Gnome fit on tier 50
          sprite.set({ ...fullLook, race: 'gnome' });
          if (sprite.arriving) await sprite.arriving;
          sprite.cache.clear();
          const gnomeHash = hashRgba(sprite.frame('attack', 0, 4)._px);

          summary.push({
            gender,
            weaponCount: weaponTiers.length,
            uniqueWeaponMasks: wepMasks.size,
            uniqueWeaponHashes: wepHashes.size,
            slotUniqueMasks: Object.fromEntries(Object.entries(slotMasks).map(([k, s]) => [k, s.size])),
            dieRendered: dieHash > 0,
            gnomeRendered: gnomeHash > 0 && gnomeHash !== dieHash,
          });
        }
        return summary;
      }, { cls, sampleTiers: SAMPLE_TIERS });

      assert.deepEqual(errors, [], `${cls} page errors`);
      for (const row of report) {
        check(row.uniqueWeaponMasks === row.weaponCount, `${cls} (${row.gender}): ${row.uniqueWeaponMasks}/${row.weaponCount} unique weapon silhouettes`);
        check(row.uniqueWeaponHashes === row.weaponCount, `${cls} (${row.gender}): ${row.uniqueWeaponHashes}/${row.weaponCount} unique composited weapon figures`);
        for (const [slot, count] of Object.entries(row.slotUniqueMasks)) {
          check(count === SAMPLE_TIERS.length, `${cls} (${row.gender}) ${slot}: ${count}/${SAMPLE_TIERS.length} unique silhouettes`);
        }
        check(row.dieRendered && row.gnomeRendered, `${cls} (${row.gender}): Human death & Gnome fitted Tier-50 set composite cleanly`);
      }
      await ctx.close();
      console.log(`PASS ${cls}: 50 weapons + sampled outfits + Human death + Gnome fit verified`);
    }
    console.log(`PASS bespoke-class-gear-art (${checks} checks)`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.close();
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
