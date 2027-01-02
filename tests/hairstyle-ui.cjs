// hairstyle-ui.cjs [desktop|journey|phone] : the ten hairstyles and the ten faces: picked on the creation screen, kept by the server, worn by the 3D figure, and changed for free at the Transmog Master.
require('./lib/touch.cjs').requireMemoryLimit();
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('./lib/playwright.cjs'), { playGuest } = require('./lib/guest.cjs'), { TestWorld } = require('../scripts/testing/driver.cjs');
const npc = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../world/map.txt'))).zones[3].npcs.find(n => n.id === 'city_transmog');
const out = path.resolve(__dirname, '../test-results/hairstyles'); fs.mkdirSync(out, { recursive: true });
const GL = { headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
let checks = 0; const check = (v, m) => { assert.ok(v, m); checks++; console.log('ok ' + m); }, errors = [];
const drawn = (page, k = 'hairStyle') => page.waitForFunction(k => [...document.querySelectorAll('.hair-pick[data-k="' + k + '"] canvas')].every(c => c.getContext('2d').getImageData(0, 0, 96, 96).data.some((v, i) => i % 4 === 3 && v > 0)), k, { timeout: 120000 });
const pictures = (page, k = 'hairStyle') => page.evaluate(k => [...document.querySelectorAll('.hair-pick[data-k="' + k + '"] canvas')].map(c => c.toDataURL()), k);
async function open(browser, url, options, lang, models = true) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options }), page = await context.newPage(); page.setDefaultTimeout(120000); page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(lang => { window.AudioContext = undefined; window.webkitAudioContext = undefined; if (!localStorage.getItem('valhallasc.save.v1')) localStorage.setItem('valhallasc.save.v1', JSON.stringify({ lang, sound: false, char: null, draft: null })); }, lang);
  await page.goto(url); await page.locator('#start').click(); await playGuest(page); await page.locator('#cls-mage').waitFor({ state: 'visible' }); if (models) await page.evaluate(() => Figures3D.set(true));
  return { context, page };
}
async function desktop(world) {
  const browser = await chromium.launch(GL);
  try {
    const { page } = await open(browser, world.url, { viewport: { width: 1280, height: 720 } }, 'en');
    await page.locator('#cls-mage').click(); check(await page.locator('.hair-pick[data-k="hairStyle"]').count() === 6, 'the class hair and five styles');
    await drawn(page); const him = await pictures(page); check(new Set(him).size === 6, 'six different pictures for him');
    await page.locator('.hair-pick[data-k="hairStyle"][data-v="1"]').click(); check(await page.locator('.hair-picks:not(.face-picks) .hair-name').textContent() === 'Mohawk', 'the chosen style is named');
    await drawn(page, 'faceStyle'); const hisFaces = await pictures(page, 'faceStyle'); check(new Set(hisFaces).size === 6, 'six different faces for him');
    await page.locator('.hair-pick[data-k="faceStyle"][data-v="2"]').click(); check(await page.locator('.face-picks .hair-name').textContent() === 'Full beard', 'the chosen face is named'); await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(out, 'create-him.png') });
    await page.locator('#gender-female').click(); check(await page.locator('.hair-pick[data-k="hairStyle"][data-v="0"]').getAttribute('aria-pressed') === 'true', 'the other body starts with its own hair');
    await drawn(page); const her = await pictures(page); check(new Set([...him, ...her]).size === 12, 'her styles are her own');
    await page.locator('.hair-pick[data-k="hairStyle"][data-v="2"]').click(); check(await page.locator('.hair-picks:not(.face-picks) .hair-name').textContent() === 'Double buns', 'hers are named too');
    await page.locator('[data-k="hairColor"][data-v="2"]').click(); await page.waitForFunction(old => document.querySelector('.hair-pick[data-k="hairStyle"][data-v="2"] canvas').toDataURL() !== old, her[2], { timeout: 120000 }); check(true, 'the pictures follow the hair colour');
    check(await page.locator('.hair-pick[data-k="faceStyle"][data-v="0"]').getAttribute('aria-pressed') === 'true', 'the other body starts with the original face'); await drawn(page, 'faceStyle'); check(new Set([...hisFaces, ...await pictures(page, 'faceStyle')]).size === 12, 'her faces are her own'); await page.locator('.hair-pick[data-k="faceStyle"][data-v="4"]').click();
    await page.locator('#gender-male').click(); check(await page.locator('.hair-pick[data-k="hairStyle"][data-v="1"]').getAttribute('aria-pressed') === 'true', 'going back finds the first choice again'); check(await page.locator('.hair-pick[data-k="faceStyle"][data-v="2"]').getAttribute('aria-pressed') === 'true', 'and his face');
    await page.locator('#gender-female').click(); check(await page.locator('.hair-pick[data-k="hairStyle"][data-v="2"]').getAttribute('aria-pressed') === 'true', 'and so does the other body');
    await page.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 120000 }); await page.waitForTimeout(1200); await page.screenshot({ path: path.join(out, 'create-her.png') });
  } finally { await browser.close(); }
}
// Without an emulated graphics chip, like the other tests of the world: the picker shows numbers here.
async function journey(world) {
  const browser = await chromium.launch({ headless: true });
  try {
    const { page } = await open(browser, world.url, { viewport: { width: 1280, height: 720 } }, 'en', false);
    await page.locator('#cls-mage').click(); await page.locator('#gender-female').click(); await page.locator('.hair-pick[data-k="hairStyle"][data-v="2"]').click();
    await page.locator('.hair-pick[data-k="faceStyle"][data-v="3"]').click(); await page.locator('#name').fill('Hairstyle'); await page.locator('#go').click();
    await page.waitForFunction(() => Online.connected && Field.hero?.look?.hairStyle === 2, null, { timeout: 120000 }); check(true, 'the server keeps the choice');
    check(await page.evaluate(() => Folk3D.recipe('mage', Field.hero.look, {}).hair) === 'body_hair_s2_f', 'the figure in the world wears it');
    check(await page.evaluate(() => Field.hero.look.faceStyle === 3 && Folk3D.recipe('mage', Field.hero.look, {}).body[0] === 'body_face3_f'), 'the face is kept and worn too');
    await page.locator('#connection-overlay').waitFor({ state: 'hidden' }); await page.evaluate(() => window.Tutorial?.disable?.());
    const debug = command => page.evaluate(command => Online.send({ type: 'debug', command }), command);
    await debug({ op: 'set_gold', gold: 777 }); await debug({ op: 'teleport', zone: 4, x: npc.x + 1, y: npc.y });
    await page.waitForFunction(n => Field.zone === 4 && Field.hero.gold === 777 && Math.hypot(Field.hero.x - n.x, Field.hero.y - n.y) < 2.5, npc, { timeout: 120000 });
    if (await page.locator('#low-gfx-dismiss').isVisible()) await page.locator('#low-gfx-dismiss').click();
    await page.evaluate(() => Online.send({ type: 'interact', npc: 'city_transmog' })); await page.locator('[data-view="transmog"]').click();
    const apply = page.locator('[data-action="transmog-apply"]'); check(await page.locator('.transmog-hair .hair-pick[data-k="hairStyle"][data-v="2"]').getAttribute('aria-pressed') === 'true', 'the master sees the hair she wears'); check(await apply.isDisabled(), 'nothing to apply yet');
    await page.locator('.transmog-hair .hair-pick[data-k="hairStyle"][data-v="4"]').click(); check(await apply.isEnabled(), 'a new style alone can be applied'); check(await page.locator('.transmog-total').getAttribute('data-cost') === '0', 'it is free');
    await page.locator('[data-look="face"]').click(); check(await page.locator('.transmog-hair .face-picks').isVisible() && !await page.locator('.transmog-hair .hair-pick[data-k="hairStyle"][data-v="4"]').isVisible(), 'the second tab shows the faces'); check(await page.locator('.transmog-hair .hair-pick[data-k="faceStyle"][data-v="3"]').getAttribute('aria-pressed') === 'true', 'with her own marked'); await page.locator('.transmog-hair .hair-pick[data-k="faceStyle"][data-v="5"]').click(); check(await page.locator('.transmog-total').getAttribute('data-cost') === '0', 'a face is free as well');
    await page.waitForTimeout(1500); await page.screenshot({ path: path.join(out, 'master.png') });
    await apply.click(); await page.waitForFunction(() => Field.hero.look.hairStyle === 4 && Field.hero.look.faceStyle === 5, null, { timeout: 120000 }); check(await page.evaluate(() => Field.hero.gold === 777), 'no gold was taken');
    await page.waitForFunction(() => document.querySelector('[data-action="transmog-apply"]')?.disabled && document.querySelector('.transmog-hair .hair-pick[data-k="hairStyle"][data-v="4"]').getAttribute('aria-pressed') === 'true', null, { timeout: 120000 }); check(true, 'the window shows the new hair as worn');
    await page.locator('#npc-x').click(); check(await page.evaluate(() => Folk3D.recipe('mage', Field.hero.look, {}).hair) === 'body_hair_s4_f', 'and so does the figure in the world');
    await page.reload(); await page.locator('#start').click(); await playGuest(page); await page.waitForFunction(() => Online.connected && Field.hero?.look?.hairStyle === 4 && Field.hero.look.faceStyle === 5, null, { timeout: 120000 }); check(true, 'it is still there after coming back');
  } finally { await browser.close(); }
}
async function phone(world) {
  const browser = await chromium.launch(GL);
  try {
    const { page } = await open(browser, world.url, { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }, 'sv');
    await page.locator('#cls-hunter').tap(); await page.locator('#gender-female').tap(); await page.locator('.hair-pick[data-k="hairStyle"][data-v="5"]').scrollIntoViewIfNeeded(); await page.locator('.hair-pick[data-k="hairStyle"][data-v="5"]').tap();
    check(await page.locator('.hair-picks:not(.face-picks) .hair-name').textContent() === 'Sidofläta', 'named in Swedish'); await drawn(page);
    for (const box of await page.locator('.hair-pick').evaluateAll(all => all.map(e => e.getBoundingClientRect()).map(r => [r.width, r.height, r.left, r.right]))) check(box[0] >= 44 && box[1] >= 44 && box[2] >= 0 && box[3] <= 844, 'each picture is a full touch target inside the screen');
    await page.locator('.hair-pick[data-k="faceStyle"][data-v="5"]').scrollIntoViewIfNeeded(); await page.locator('.hair-pick[data-k="faceStyle"][data-v="5"]').tap(); check(await page.locator('.face-picks .hair-name').textContent() === 'Sierska', 'the face is named in Swedish'); await drawn(page, 'faceStyle');
    await page.screenshot({ path: path.join(out, 'create-phone.png') });
    await page.evaluate(() => Figures3D.set(false)); await page.locator('#gender-male').tap(); await page.waitForFunction(() => document.querySelector('.hair-picks.plain'), null, { timeout: 10000 }); check(true, 'with the old sprites the choices are numbers, not empty pictures');
  } finally { await browser.close(); }
}
(async () => {
  const world = new TestWorld(); world.startLevel = 1;
  try { await world.start(); for (const [name, part] of Object.entries({ desktop, journey, phone })) if (!process.argv[2] || process.argv[2] === name) await part(world); check(errors.length === 0, errors.join('; ')); console.log(`hairstyle-ui: ${checks} checks passed`); } finally { await world.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
