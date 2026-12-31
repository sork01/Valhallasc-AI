// Settings > Video > World: the new one, or the original game's page (classic.html, client/look.js). Changing it goes straight back into the world as the same character, both
// ways; the new models can stand in the old world. Models has a test of its own, figure-style-ui.cjs.
const { playGuest } = require('./lib/guest.cjs');
const { run, replace, safeSpot } = require('./lib/touch.cjs');
const suite = {
  name: 'world-look',
  mutate: page => replace(page, 'look.js', 'if (b && b.key', 'if (false && b.key'),
  async test({ player, check, sleep }) {
    const asked = [], page = await player('WorldLook'); await safeSpot(page);
    page.on('request', r => { if (/(figures|folk|beasts|mounts)3d\/.*\.(bin|webp|json)/.test(r.url())) asked.push(r.url()); });
    // what the running game really drew in the last moment: the hero and the people of the town, as models or not
    const watch = () => page.evaluate(() => { window.__drew = { hero: null, folk: null }; const { draw, npc } = Folk3D; Folk3D.draw = (...a) => { const r = draw(...a); if (a[2] === Field.hero) __drew.hero = r === true; return r; }; Folk3D.npc = (...a) => { const r = npc(...a); if (r === true) __drew.folk = true; return r; }; });
    const drew = async () => { await page.evaluate(() => { __drew.hero = __drew.folk = null; }); await sleep(1500); return page.evaluate(() => ({ ...__drew })); };
    await watch();
    const world = page.locator('#set-world'), models = page.locator('#set-models'), open = async () => { await page.locator('#touch-actions [data-action="menu"]').click(); await page.locator('#p-settings').click(); await page.locator('#set-tab-video').click(); }, choose = (box, to) => box.selectOption(to, { noWaitAfter: true });
    const back = classic => page.waitForFunction(classic => window.Look?.classic === classic && window.Online?.connected && window.Field?.hero?.hp > 0 && !document.getElementById('look-curtain'), classic, { polling: 200, timeout: 90000 });
    const who = () => page.evaluate(() => Online.currentKey), me = await who();
    await open(); check(await world.inputValue() === 'new', 'Settings shows the world in use'); await choose(models, 'old');
    asked.length = 0; await choose(world, 'old'); await back(true);
    check(await who() === me, 'the old world opens with the same character in it');
    check(await page.evaluate(() => !window.Landscape && !window.Water && !Figures3D.on && location.pathname.endsWith('/classic.html')) && !asked.length, 'with none of the new painters, and no model downloaded');
    await open(); check(await world.inputValue() === 'old' && await models.inputValue() === 'old', 'Settings shows both choices there too');
    await watch(); await choose(models, 'new'); await page.waitForFunction(() => __drew.hero && __drew.folk, null, { polling: 200, timeout: 60000 }); check(true, 'the new models stand in the old world too'); await choose(models, 'old');
    await page.evaluate(() => { setTimeout(() => location.assign('./')); }); await page.waitForFunction(() => !window.Online?.connected && window.Look?.classic && document.readyState === 'complete', null, { polling: 200 }); check(await page.evaluate(() => Look.models === false), 'both choices hold on the next visit');
    await page.locator('#start').click(); await playGuest(page); await page.waitForFunction(() => Online.connected && Field.hero?.hp > 0, null, { polling: 200 });
    await open(); await choose(world, 'new'); await back(false); check(await who() === me && await page.evaluate(() => !!window.Landscape), 'and the new world comes back the same way');
  },
};
module.exports = suite;
if (require.main === module) run([suite]).catch(e => { console.error(e); process.exitCode = 1; });
