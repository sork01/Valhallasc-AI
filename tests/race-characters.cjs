// The drawn Human, Mothkin, Tidekin and Gnome bodies and their deaths (docs/race-characters.md), in a real browser. The
// Gnome wears the Human's equipment pictures, moved onto its body by magesprite's fitGear.
//   bash scripts/test-touch-bounded.sh tests/race-characters.cjs
// tests/fixtures/race-characters.txt pins every frame of each class's starting look; it was recorded (RECORD=1) after the
// same compositor drew all 30 saved SpriteMaker characters pixel for pixel. MUTATE=gate|human|over|fit|gnome|seat must fail.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');      // not tests/lib/playwright.cjs: these checks need the real art
const { requireMemoryLimit } = require('./lib/touch.cjs');

requireMemoryLimit();
const client = path.resolve(process.env.CLIENT_DIR || path.join(__dirname, '../client'));
const output = path.resolve(__dirname, '../test-results');
const pins = path.join(__dirname, 'fixtures/race-characters.txt');
const recorded = fs.existsSync(pins) ? JSON.parse(fs.readFileSync(pins)) : {};
const classes = ['Mage', 'Hunter', 'Warrior', 'Assassin', 'Priest'].filter(name => !process.env.CLASSES || process.env.CLASSES.split(',').includes(name));
const faults = {
  gate: ["if (race && clip === 'die' && !chosen.slice(1).every(part => this.source.parts[fallen + part])) race = null;", ''],
  human: ["const raceArt = race => !race || race === 'human' ? HUMAN_APPEARANCE : RACE_APPEARANCE[race];", 'const raceArt = race => RACE_APPEARANCE[race];'],
  over: ['if (overPart && !tuck) chosen.splice(', 'if (false) chosen.splice('],
  fit: ["if (fit && !isBody(part)) f = this.source.fitted(", 'if (false) f = this.source.fitted('],
  gnome: ["portraitAbove: 29, body: 'gnome', fall: 'human', fit: true },", 'portraitAbove: 29 },'],
  seat: ['canvas._seat = fit ? FIT_SEAT : 0;', 'canvas._seat = 0;'],
};
const server = http.createServer((req, res) => {
  if (req.url === '/') {
    res.setHeader('Content-Type', 'text/html');
    const scripts = ['items', 'magesprite', 'mountart', ...['hunter', 'warrior', 'assassin', 'priest'].map(name => name + 'sprite')];
    return res.end('<!doctype html>' + scripts.map(name => '<script src="' + name + '.js"></script>').join(''));
  }
  const file = path.resolve(client, '.' + req.url.split('?')[0]);
  if (!file.startsWith(client + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.png') ? 'image/png' : 'text/plain');
  fs.createReadStream(file).on('error', error => res.destroy(error)).pipe(res);
});

(async () => {
  let browser, checks = 0;
  const seen = {};
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    browser = await chromium.launch({ headless: true });
    for (const name of classes) for (const gender of ['female', 'male']) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (/could not be loaded/.test(message.text())) errors.push(message.text()); });
      if (process.env.DEBUG) page.on('console', message => console.log('console', message.text()));
      const fault = faults[process.env.MUTATE];
      if (fault) {
        const source = fs.readFileSync(path.join(client, 'magesprite.js'), 'utf8');
        assert.ok(source.includes(fault[0]), 'the mutation target moved');
        await page.route('**/magesprite.js', route => route.fulfill({ contentType: 'text/javascript', body: source.replace(...fault) }));
      }
      await page.goto('http://127.0.0.1:' + server.address().port);
      const result = await page.evaluate(async ({ name, gender }) => {
        const fail = message => { throw Error(name + '/' + gender + ': ' + message); };
        const cls = name.toLowerCase(), Base = window[name + 'Sprite'], look = { class: cls, gender, hairColor: 0, skin: 0, head: 'none' };
        const sprite = await Base.variant(look).load(look);
        const worn = () => Object.entries(sprite.equipment).filter(([, id]) => id !== 'none').map(([slot, id]) => slot + '_' + id);
        const over = { mothkin: 'wings', tidekin: 'tail' };
        const drawn = ['human', 'mothkin', 'tidekin', 'gnome'];
        const bodies = async race => {
          for (const part of worn()) await sprite.source.ensure(part);
          for (const part of ['body', 'body_hat', over[race]].filter(Boolean)) await sprite.source.ensure(race + '_' + part);
          if (race === 'gnome') await sprite.source.ensureFit(race);
        };
        const fall = race => race === 'human' || race === 'gnome' ? 'human' : 'mothkin';
        const die = () => Array.from({ length: 8 }, (_, dir) => Array.from(sprite.frame('die', dir, 7)._px).join());
        // 1. Never the new fall under old equipment: while the worn pieces' death art is missing, the released death shows.
        const ensureDie = sprite.source.ensureDie;
        // Loading the sprite already asked for the Human fall: let that finish, take it away, and hold every later request.
        for (const part of worn()) await ensureDie('human', part);
        const held = {};
        for (const key of Object.keys(sprite.source.parts)) if (key.includes('_die/')) { held[key] = sprite.source.parts[key]; delete sprite.source.parts[key]; }
        if (!Object.keys(held).length) fail('no Human death art was loaded to hold back');
        sprite.source.ensureDie = () => new Promise(() => {});
        for (const race of drawn) {
          sprite.set({ ...look, race }); await bodies(race); sprite.cache.clear();
          if (!sprite.source.parts[race + '_body']) fail(race + ' body did not load');
          const waiting = die();
          sprite.raceBody = null; sprite.cache.clear();
          const released = die();
          if (waiting.some((px, dir) => px !== released[dir])) fail(race + ' drew its new fall before the equipment art arrived');
        }
        sprite.source.ensureDie = ensureDie;
        Object.assign(sprite.source.parts, held);
        // 2. Every frame of each race, once everything has arrived.
        const hashes = {}, sheet = [];
        for (const race of drawn) {
          sprite.set({ ...look, race }); await bodies(race);
          for (const part of worn()) await sprite.source.ensureDie(fall(race), part);
          sprite.cache.clear();
          const chunks = [];
          let frames = 0;
          for (const [clip, info] of Object.entries(sprite.meta.clips)) for (let dir = 0; dir < 8; dir++) for (let i = 0; i < info.n; i++) {
            const px = sprite.frame(clip, dir, i)._px;
            let opaque = 0;
            for (let k = 3; k < px.length; k += 4) if (px[k]) opaque++;
            if (opaque < 150) fail(race + ' ' + clip + '/' + dir + '/' + i + ' is nearly empty');
            chunks.push(px.slice()); frames++;
          }
          const bytes = await new Blob(chunks).arrayBuffer();
          hashes[race] = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), v => v.toString(16).padStart(2, '0')).join('');
          const fallen = die(), scale = sprite.frame()._scale.join();
          sprite.raceBody = null; sprite.cache.clear();
          if (die().every((px, dir) => px === fallen[dir])) fail(race + ' still shows the released death');
          // The drawn Gnome is Gnome sized already; only the attachment figure it replaces is shrunk when drawn.
          if (scale !== '1,1') fail(race + ' drawn body is scaled again: ' + scale);
          if (race === 'gnome' && sprite.frame()._scale.join() !== '0.76,0.67') fail('the loading Gnome lost its size');
          sprite.set({ ...look, race }); sprite.cache.clear();
          if (race === 'gnome') {      // without its fit table the Gnome must stay the old figure, never wear unmoved gear
            const table = sprite.source.fits.gnome; delete sprite.source.fits.gnome; sprite.cache.clear();
            const waiting = die(); sprite.raceBody = null; sprite.cache.clear();
            if (die().some((px, dir) => px !== waiting[dir])) fail('the Gnome body was drawn before its fit table');
            sprite.source.fits.gnome = table; sprite.set({ ...look, race }); sprite.cache.clear();
          }
          // Portrait and mounted rider, for the eye (test-results/race-characters-*.png).
          const picture = document.createElement('canvas'); picture.width = 460; picture.height = 260;
          const g = picture.getContext('2d'); g.fillStyle = '#3c4a3c'; g.fillRect(0, 0, 460, 260); g.imageSmoothingEnabled = false;
          const portrait = new Image(); portrait.src = sprite.portrait(); await portrait.decode(); g.drawImage(portrait, 0, 0);
          const art = window.MountArt, start = performance.now();
          while (!art.ready('horse')) { if (performance.now() - start > 20000) fail('horse art did not load'); await new Promise(r => setTimeout(r, 50)); }
          for (const [x, fx, fy] of [[200, 1, 1], [340, 1, -1]]) { g.save(); g.translate(x, 190); sprite.draw(g, { fx, fy, mounted: true, mount: 'horse' }, 0, 1.4); g.restore(); }
          for (const [x, state] of [[40, {}], [90, { moving: true, walk: 3 }]]) { g.save(); g.translate(x, 250); sprite.draw(g, { fx: 1, fy: 1, ...state }, 0, 1.1); g.restore(); }
          g.fillStyle = '#fff'; g.fillText(name + ' ' + gender + ' ' + race, 140, 14);
          sheet.push(picture.toDataURL('image/png').split(',')[1]);
        }
        // A mounted Gnome sits on the saddle, not in the horse: its head shows only a little lower than a Human's.
        const art = window.MountArt, [fw, fh] = sprite.meta.frame;
        const blank = { _px: new Uint8ClampedArray(fw * fh * 4), _z: new Uint16Array(fw * fh) };
        const pixels = canvas => new Uint32Array(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.buffer);
        const tops = async race => {
          sprite.set({ ...look, race }); await bodies(race); sprite.cache.clear();
          return Array.from({ length: 8 }, (_, dir) => {
            const rider = sprite.frame('idle', dir, 0);
            const bare = pixels(art.compose(blank, 'horse', 'idle', dir, 0, 0)), ridden = pixels(art.compose(rider, 'horse', 'idle', dir, 0, 0, rider._scale));
            const at = ridden.findIndex((value, i) => value !== bare[i]);
            if (at < 0) fail(race + ' rider is hidden on the horse');
            return Math.floor(at / fw);
          });
        };
        const humanTops = await tops('human'), gnomeTops = await tops('gnome');
        const lower = gnomeTops.map((row, dir) => row - humanTops[dir]);
        if (lower.some(rows => rows < -4 || rows > 14)) fail('the mounted Gnome sits at the wrong height, rows below the Human: ' + lower.join());
        sprite.set({ ...look, race: undefined }); await bodies('human'); sprite.cache.clear();
        const legacy = die();
        sprite.set({ ...look, race: 'human' }); sprite.cache.clear();
        if (die().some((px, dir) => px !== legacy[dir])) fail('a look without a race is not drawn as Human');
        return { hashes, sheet };
      }, { name, gender });
      assert.deepEqual(errors, []);
      const key = name + ' ' + gender;
      seen[key] = result.hashes;
      if (!process.env.RECORD) for (const [race, hash] of Object.entries(result.hashes)) { assert.equal(hash, recorded[key]?.[race], key + ' ' + race + ' differs from the installed art'); checks++; }
      fs.mkdirSync(output, { recursive: true });
      result.sheet.forEach((png, i) => fs.writeFileSync(path.join(output, 'race-characters-' + name + '-' + gender + '-' + ['human', 'mothkin', 'tidekin', 'gnome'][i] + '.png'), Buffer.from(png, 'base64')));
      console.log(key + ' checked');
      await page.close();
    }
    if (process.env.RECORD) { fs.writeFileSync(pins, JSON.stringify({ ...recorded, ...seen }, null, 1) + '\n'); console.log('recorded', Object.keys(seen).length); }
    else console.log('race characters: ' + checks + ' pinned looks match');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error.message || error); process.exitCode = 1; });
