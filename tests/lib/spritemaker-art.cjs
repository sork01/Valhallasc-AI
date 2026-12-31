// Exercise the real loader and compositor, without starting a gameplay session.
process.env.REAL_SPRITES = '1';
require('./touch.cjs').requireMemoryLimit();
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { chromium } = require('./playwright.cjs');
const root = path.resolve(__dirname, '../..');

module.exports = async function run(banks = [], kinds = [], scales = {}) {
  const entries = JSON.parse(fs.readFileSync(path.join(root, 'scripts/spritemaker-enemies.json'))).entries
    .filter(e => (!banks.length || banks.includes(e.bank)) && (!kinds.length || kinds.includes(e.kind)));
  assert(entries.length);
  const source = fs.readFileSync(path.join(root, 'client/field.js'), 'utf8');
  const hook = 'enemyCullMargin, enemyShadowK, enemySource },';
  assert.equal(source.split(hook).length, 2);
  const field = source.replace(hook, 'enemyCullMargin, enemyShadowK, enemySource, loadSceneEnemyArt, loadSlimeSprites, slimeDefinitions: SLIME },');
  const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.txt': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(root, 'client', '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(path.join(root, 'client') + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    if (pathname === '/field.js') res.end(field); else fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  const errors = [], receipt = [];
  try {
    browser = await chromium.launch({ headless: true, args: ['--disable-gpu'] });
    for (let start = 0; start < entries.length; start += 5) {
      const batch = entries.slice(start, start + 5);
      const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
      page.on('pageerror', e => errors.push(e.message));
      // A failing control serves the previous green sheet; on-disk candidate files stay intact.
      if (process.env.MUTATE_SPRITEMAKER) {
        const old = require('node:child_process').execFileSync('git', ['show', '83a697bc:client/assets/slimes_green.png'], { cwd: root });
        await page.route('**/assets/slimes_green.png', r => r.fulfill({ body: old, contentType: 'image/png' }));
      }
      // MUTATE_SHEET=<atlas.png> serves that one sheet as it was before its SpriteMaker import (any bank).
      if (process.env.MUTATE_SHEET) {
        const name = process.env.MUTATE_SHEET;
        const old = require('node:child_process').execFileSync('git', ['show', 'dcd5d662:client/assets/' + name], { cwd: root, maxBuffer: 1 << 26 });
        await page.route('**/assets/' + name + '*', r => r.fulfill({ body: old, contentType: 'image/png' }));   // `*`: versioned sheet URLs carry ?v=
      }
      await page.addInitScript(() => { window.AudioContext = window.webkitAudioContext = undefined; });
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      await page.waitForFunction(() => !!window.Field?._debug.loadSceneEnemyArt);
      await page.evaluate(() => { if (window.Figures) Figures.draw = (g, ...a) => g.drawImage(...a); });      // the raw sheet: which frame is drawn, and where (the game paints every frame over smoothly)
      await page.evaluate(async entries => {
        if (entries.some(e => e.bank === 'slimes')) await Field._debug.loadSlimeSprites({ png: 'assets/slimes_%k.png', json: 'assets/slimes.txt' });
        await Field._debug.loadSceneEnemyArt(entries.map(e => ({ kind: e.kind, state: 'idle' })));
      }, batch);
      await page.waitForFunction(kinds => kinds.every(kind => Field._debug.enemySource({ kind })?.img[kind]?.complete), batch.map(e => e.kind), { timeout: 30000 });
      const results = await page.evaluate(async entries => {
        const output = [];
        const hash = async b => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), x => x.toString(16).padStart(2, '0')).join('');
        for (const e of entries) {
          const { kind } = e, src = Field._debug.enemySource({ kind }), f = Field.frameOf(src, kind), image = src.img[kind];
          const canvas = document.createElement('canvas'), reference = document.createElement('canvas');
          canvas.width = reference.width = f.w * 2 + 8; canvas.height = reference.height = f.h + 8;
          const g = canvas.getContext('2d', { willReadFrequently: true }), rg = reference.getContext('2d', { willReadFrequently: true });
          const states = [];
          for (const [i, t] of [0, 1, 2, 5].map((n, i) => [n, (i === 3 ? 5 : i) / src.meta.clips.idle.fps])) states.push({ clip: 'idle', n: i, t });
          states.push({ clip: 'idle', n: 3, blink: -1 });
          if (src.meta.walkCycles?.[kind]) {
            for (let n = 0; n < 8; n++) states.push({ clip: 'walk', n, hop: .2, t: (n + .1) / src.meta.clips.walk.fps });
            states.push({ clip: 'idle', n: 0, landT: .1 });
          } else {
            states.push({ clip: 'walk', n: 2, hop: .1, hopV: 1 }, { clip: 'walk', n: 3, hop: .4, hopV: 1 }, { clip: 'walk', n: 4, hop: .2, hopV: -1 });
            for (let n = 5; n < 8; n++) states.push({ clip: 'walk', n, landT: .25 * (1 - (n - 5 + .1) / 3) });
          }
          for (let n = 0; n < 8; n++) states.push(n < 3 ? { clip: 'attack', n, state: 'windup', st: .45 * (1 - (n + .1) / 3) } : n < 6 ? { clip: 'attack', n, state: 'lunge', st: .3 * (1 - (n - 3 + .1) / 3) } : { clip: 'attack', n, recT: .22 * (1 - (n - 6 + .1) / 2) });
          for (let n = 0; n < 4; n++) states.push({ clip: 'hurt', n, hurtT: .4 - (n + .1) / src.meta.clips.hurt.fps });
          for (let n = 0; n < 8; n++) states.push({ clip: 'die', n, dead: true, dieT: (n + .1) / src.meta.clips.die.fps });
          states.push({ clip: 'die', n: 7, dead: true, dieT: 1.3, hurtT: .3, state: 'windup', st: .2 });
          states.push({ clip: 'hurt', n: 1, hurtT: .4 - 1.1 / src.meta.clips.hurt.fps, state: 'lunge', st: .2, hop: .2 });
          let draws = 0;
          for (const state of states) for (const dir of [1, -1]) {
            const actor = { kind, d: { scale: 1 / 2.1 }, dir, seed: 0, dead: false, dieT: 0, hurtT: 0, recT: 0, hop: 0, hopV: 0, landT: 0, blink: 0, state: 'idle', st: 0, windupTime: .45, ...state };
            const alpha = actor.dead ? Math.min(1, Math.max(0, (1.7 - actor.dieT) / .5)) : 1;
            g.clearRect(0, 0, canvas.width, canvas.height); rg.clearRect(0, 0, canvas.width, canvas.height);
            g.save(); g.translate(f.w + 4, f.ay + 4); Field._debug.drawSlimeSprite(g, actor, state.t || 0); g.restore();
            rg.save(); rg.translate(f.w + 4, f.ay + 4); rg.scale(dir, 1); rg.globalAlpha = alpha; rg.imageSmoothingEnabled = false;
            const sheet = kind === 'ember_firelord' ? RaidKey.tint(image, WORLD_MAP.crosses?.[0]?.color || '#ed9152') : image;
            rg.drawImage(sheet, state.n * f.w, src.meta.clips[state.clip].row * f.h, f.w, f.h, -f.ax, -f.ay, f.w, f.h); rg.restore();
            const actual = g.getImageData(0, 0, canvas.width, canvas.height).data, wanted = rg.getImageData(0, 0, canvas.width, canvas.height).data;
            if (!actual.some((v, i) => i % 4 === 3 && v) || !actual.every((v, i) => v === wanted[i])) throw Error(`${kind} ${state.clip} ${state.n} facing ${dir}: production compositor differs`);
            draws++;
          }
          const portrait = document.createElement('canvas'); portrait.width = portrait.height = 96;
          const ready = Field.drawTargetPortrait({ kind }, portrait);
          output.push({ kind, sha256: await hash(await (await fetch(image.src)).arrayBuffer()), frame: [f.w, f.h], anchor: [f.ax, f.ay],
            project: src.meta.spritemakerProjects[kind].id, top: Field._debug.slimeDefinitions[kind].top, expectedTop: src.meta.tops[kind],
            scale: Field._debug.slimeDefinitions[kind].scale,
            ready, visible: portrait.getContext('2d').getImageData(0, 0, 96, 96).data.some((v, i) => i % 4 === 3 && v), draws });
        }
        return output;
      }, batch);
      for (let i = 0; i < results.length; i++) {
        const actual = results[i], e = batch[i];
        const expectedHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'client/assets', e.atlas))).digest('hex');
        assert.equal(actual.sha256, expectedHash, e.kind + ': exact installed SpriteMaker sheet');
        assert.equal(actual.project, e.project); assert.deepEqual(actual.frame, e.frame); assert.deepEqual(actual.anchor, e.anchor);
        assert.equal(actual.top, actual.expectedTop, e.kind + ': measured health-bar top applied');
        assert(actual.ready && actual.visible, e.kind + ': visible production portrait');
        if (e.kind in scales) assert(Math.abs(actual.scale - scales[e.kind]) < 1e-9, `${e.kind}: draw scale ${actual.scale}, expected ${scales[e.kind]}`);
      }
      receipt.push(...results); await page.close();
      console.log(`${receipt.length}/${entries.length}: SpriteMaker loader, portrait, health bar and both-facing playback pass`);
    }
    assert.deepEqual(errors, []);
    const out = path.join(root, 'test-results/spritemaker'); fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'browser-' + (banks.join('-') || 'all') + '.json'), JSON.stringify(receipt, null, 2) + '\n');
    console.log(`PASS ${receipt.length} enemies; ${receipt.reduce((n, r) => n + r.draws, 0)} production compositor draws`);
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
};
