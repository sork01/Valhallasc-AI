// Settings > Video > Models: solid figures, or the original sprites; changes on the spot (client/look.js). Its neighbour World has a test of its own, world-look-ui.cjs.
const { run, replace, safeSpot } = require('./lib/touch.cjs');
const suite = {
  name: 'figure-style',
  mutate: page => replace(page, 'figures.js', "get on() { return window.Look?.models !== false; }", 'on: true'),
  async test({ player, check, sleep }) {
    const asked = [], page = await player('FigureStyle'); await safeSpot(page);
    page.on('request', r => { if (/(figures|folk|beasts|mounts)3d\/.*\.(bin|webp|json)/.test(r.url())) asked.push(r.url()); });
    // what the running game really drew in the last moment: the hero and the people of the town, as models or not
    const watch = () => page.evaluate(() => { window.__drew = { hero: null, folk: null }; const { draw, npc } = Folk3D; Folk3D.draw = (...a) => { const r = draw(...a); if (a[2] === Field.hero) __drew.hero = r === true; return r; }; Folk3D.npc = (...a) => { const r = npc(...a); if (r === true) __drew.folk = true; return r; }; });
    const drew = async () => { await page.evaluate(() => { __drew.hero = __drew.folk = null; }); await sleep(1500); return page.evaluate(() => ({ ...__drew })); };
    await watch();
    check(await page.evaluate(() => Look.models === null && Figures3D.on === Figures3D.quick), 'without a choice, only a machine with a graphics chip gets the models');
    // (The settings are opened before the models are drawn: on a processor every frame of them is slow, and a click has to wait for one.)
    const world = page.locator('#set-world'), models = page.locator('#set-models'), open = async () => { await page.locator('#touch-actions [data-action="menu"]').click(); await page.locator('#p-settings').click(); await page.locator('#set-tab-video').click(); }, choose = (box, to) => box.selectOption(to, { noWaitAfter: true });
    await open(); check(await world.inputValue() === 'new' && await models.inputValue() === 'new', 'Settings shows what is drawn');
    await page.evaluate(() => Look.setModels(true)); await page.waitForFunction(() => __drew.hero && __drew.folk, null, { polling: 200, timeout: 60000 });
    check((await drew()).hero, 'the hero is drawn as a model'); check((await drew()).folk, 'and the people of the town');
    // the round pictures in the target frame and the talk window: a slime, a creature and a person (each asked again until its model is in)
    const faces = await page.evaluate(async () => { const out = {}, look = { slime: { kind: 'green', id: 'a' }, creature: { kind: 'yeti', id: 'b' }, person: { npc: true, id: City.npcs.find(n => n.look && !n.art).id } }; const face = Figures3D.face; let models = 0; Figures3D.face = (...a) => { const r = face(...a); if (r === true) models++; return r; }; for (const k in look) { const c = document.createElement('canvas'); c.width = c.height = 96; const T = performance.now(); while (!Field.drawTargetPortrait(look[k], c) && performance.now() - T < 90000) await new Promise(r => setTimeout(r, 200)); out[k] = c.getContext('2d').getImageData(0, 0, 96, 96).data.filter((v, i) => i % 4 === 3 && v > 200).length; out[k + 'Ms'] = Math.round(performance.now() - T); } Figures3D.face = face; return { ...out, models }; });
    check(faces.slime > 1500 && faces.creature > 1500 && faces.person > 1500 && faces.models === 2, 'the portraits show the models too: ' + JSON.stringify(faces));
    await choose(models, 'old'); await sleep(300); check(!(d => d.hero || d.folk)(await drew()), 'the original sprites take over at once'); check(await page.evaluate(() => !Figures.on), 'and nothing is painted over them');
  },
};
module.exports = suite;
if (require.main === module) run([suite]).catch(e => { console.error(e); process.exitCode = 1; });
