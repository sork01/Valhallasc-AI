// A stranded person with an escort quest is drawn as the player they become: Lotta Millward (priest, Greenmeadow; PERSON=ulf for
// Ulf Greyboots, a warrior in a cloak, whose zone's real art is too big for the 1.5 GiB runner) is drawn by City.drawNpc, then his escort is started for real (quest accepted, spoken to), and the escort player the
// server made is drawn at the same spot and the same moment. Every pixel of the player must be the same pixel of the NPC.
// Needs a server binary with the escort fix (VALHALLA_BINARY = a `--profile test` build). Without REAL_SPRITES it runs in stub mode (fits the
// 1.5 GiB runner) and proves the wiring only: the stub figures ignore the look, so MUTATE=1 passes there. Real art (REAL_SPRITES=1) is killed by the
// 1.5 GiB cap even at 320x200 (Greenmeadow + two class sources + NPC art); the look itself is pinned by tests/escort-look.cjs and escort_look_tests.rs.
// MUTATE=1 serves an escort-look.js that drops the cloak and makes everyone male, and must fail.
// Picture: ESCORT_PNG=<file> saves  old NPC art | new NPC | the escort player  side by side.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('./lib/playwright.cjs');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport, getDefaultEnvironment } = require('@modelcontextprotocol/sdk/client/stdio.js');
const root = path.resolve(__dirname, '..');
const client = new Client({ name: 'valhallasc-escort-look', version: '1.0.0' });
let browser, started = false, checks = 0, debugRef = 1;
const check = (value, message) => { assert.ok(value, message); checks++; };
async function call(name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  assert.ok(!result.isError, `${name}: ${JSON.stringify(result.content)}`); return result.structuredContent;
}
const errors = [];
const SOLID = process.env.REAL_SPRITES ? 800 : 100, DIFF = process.env.REAL_SPRITES ? 300 : 20;   // stub mode (no REAL_SPRITES) draws tiny figures
const PEOPLE = {
  lotta: { cls: 'priest', id: 'apple_lotta', zone: 0, x: 346.5, y: 227, quest: 'apple_mill', first: ['apple_windfall'] },
  ulf: { cls: 'warrior', id: 'ford_ulf', zone: 1, x: 201, y: 145, quest: 'ford_cart', first: [] },
};
const P = PEOPLE[process.env.PERSON || 'lotta'];
(async () => {
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(root, 'scripts/test-mcp.cjs')], cwd: root, stderr: 'pipe', env: { ...getDefaultEnvironment(), VALHALLA_LEVEL_SPREAD: '0' } }));
  const world = await call('start_world'); started = true;
  browser = await chromium.launch({ headless: true, args: ['--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: Number(process.env.VW || 640), height: Number(process.env.VH || 400) }, reducedMotion: 'reduce' });
  page.on('pageerror', e => errors.push(e.message));
  if (process.env.MUTATE) await page.route('**/escort-look.js*', route => route.fulfill({ contentType: 'text/javascript',
    body: fs.readFileSync(path.join(root, 'client/escort-look.js'), 'utf8').replace("cloak: cloakFor(e.level, items)", "cloak: 'none'").replace("e.female ? 'female' : 'male'", "'male'") }));
  await page.addInitScript(() => localStorage.setItem('valhallasc.save.v1', JSON.stringify({ lang: 'en', sound: false })));
  await page.goto(world.url);
  await page.locator('#start').click(); await page.locator('#login-guest').click();
  await page.locator('#name').fill('Rescuer');  await page.locator('#go').click({ timeout: 60000 });
  await page.waitForFunction(() => Online.connected && !!Field.hero.x, null, { timeout: 60000 });
  const debug = command => page.evaluate(([command, ref]) => Online.send({ type: 'debug', ref, command }), [command, debugRef++]);
  await debug({ op: 'set_level', level: 10 });
  await debug({ op: 'teleport', zone: P.zone, x: P.x, y: P.y });
  await page.waitForFunction(p => Field.zone === p.zone && Math.hypot(Field.hero.x - p.x, Field.hero.y - p.y) < 3, P, { timeout: 20000 });
  for (const id of P.first) await debug({ op: 'quest', id, action: 'finish' });
  await debug({ op: 'quest', id: P.quest, action: 'accept' });
  await page.waitForTimeout(1200);

  // The person before the journey: drawn with the player model once its sprite has loaded.
  await page.waitForFunction(id => { const n = City.npcs.find(x => x.id === id); return n && window.EscortLook.ready(n); }, P.id, { timeout: 60000 });
  check(true, 'The person is drawn with the player model once the class sprite has loaded');
  const W = 240, H = 260, AX = 120, AY = 215, T = 1.37;
  const draw = (g, mode) => page.evaluate(([mode, W, H, AX, AY, T, id]) => {
    const n = City.npcs.find(x => x.id === id), c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    if (mode === 'npc') City.drawNpc(g, n, AX, AY, T, false, true, true);
    else if (mode === 'old') { const saved = window.EscortLook; window.EscortLook = undefined; try { City.drawNpc(g, n, AX, AY, T, false, true, true); } finally { window.EscortLook = saved; } }
    else {
      const r = Field.remotePlayers.find(p => p.escort && p.escort.npc === id);
      g.translate(AX, AY); r.sprite.draw(g, { ...r, fx: 1, fy: 1, moving: false, atkT: 0, hurtT: 0, walk: 0, mounted: false }, T);
    }
    return { url: c.toDataURL(), px: Array.from(g.getImageData(0, 0, W, H).data) };
  }, [mode, W, H, AX, AY, T, P.id]);
  const before = await draw(null, 'npc'), old = await draw(null, 'old');
  const opaque = a => { let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] > 200) n++; return n; };
  check(opaque(before.px) > SOLID, `The person is drawn (${opaque(before.px)} solid pixels)`);
  let differs = 0; for (let i = 0; i < before.px.length; i += 4) if (before.px[i + 3] > 200 && (before.px[i] !== old.px[i] || before.px[i + 1] !== old.px[i + 1] || before.px[i + 2] !== old.px[i + 2])) differs++;
  check(differs > DIFF, `The player model is not the old art (${differs} pixels differ)`);

  // Start the journey the real way and wait for the escort player.
  await page.evaluate(id => Online.send({ type: 'interact', npc: id }), P.id);
  await page.waitForFunction(id => { const r = Field.remotePlayers.find(p => p.escort && p.escort.npc === id); return r && r.sprite; }, P.id, { timeout: 30000 });
  check(true, 'The person joins as an escort player and his sprite loads');
  const after = await draw(null, 'escort');
  let same = 0, wrong = 0, solid = 0;
  for (let i = 0; i < after.px.length; i += 4) {
    if (after.px[i + 3] < 200) continue; solid++;
    if (after.px[i] === before.px[i] && after.px[i + 1] === before.px[i + 1] && after.px[i + 2] === before.px[i + 2] && before.px[i + 3] > 200) same++; else wrong++;
  }
  check(solid > SOLID, `The escort player is drawn (${solid} solid pixels)`);
  check(wrong === 0, `Every solid pixel of the escort player is the same pixel of the person before the journey (${wrong} of ${solid} differ)`);
  if (process.env.ESCORT_PNG) {
    const png = await page.evaluate(async ([a, b, c, W, H]) => {
      const out = document.createElement('canvas'); out.width = W * 3 * 2; out.height = H * 2; const g = out.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#6f8f58'; g.fillRect(0, 0, out.width, out.height);
      for (const [i, url] of [a, b, c].entries()) { const im = new Image(); im.src = url; await im.decode(); g.drawImage(im, i * W * 2, 0, W * 2, H * 2); }
      return out.toDataURL();
    }, [old.url, before.url, after.url, W, H]);
    fs.writeFileSync(process.env.ESCORT_PNG, Buffer.from(png.split(',')[1], 'base64'));
  }
  check(errors.length === 0, `No page errors: ${errors.join('; ')}`);
  console.log(`escort-look-ui: ${checks} checks passed`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => {
  await browser?.close().catch(() => {});
  if (started) await call('stop_world').catch(() => {});
  await client.close().catch(() => {});
});
