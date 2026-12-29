// The Character style setting (Settings > Video): 3D models or the classic sprites, switched on the spot and kept over a reload.
const { playGuest } = require('./lib/guest.cjs');
const { run, replace, safeSpot } = require('./lib/touch.cjs');
const suite = {
  name: 'figure-style',
  mutate: page => replace(page, 'game.js', "if ('models3d' in patch) save.models3d = !!patch.models3d;", ''),
  async test({ player, check, sleep }) {
    const asked = [], page = await player('FigureStyle'); await safeSpot(page);
    page.on('request', r => { if (/(figures|folk|beasts|mounts)3d\/.*\.(bin|webp|json)/.test(r.url())) asked.push(r.url()); });
    // what the running game really drew in the last moment: the hero and the people of the town, as models or not
    const watch = () => page.evaluate(() => { window.__drew = { hero: null, folk: null }; const { draw, npc } = Folk3D; Folk3D.draw = (...a) => { const r = draw(...a); if (a[2] === Field.hero) __drew.hero = !!r; return r; }; Folk3D.npc = (...a) => { const r = npc(...a); if (r) __drew.folk = true; return r; }; });
    const drew = async () => { await page.evaluate(() => { __drew.hero = __drew.folk = null; }); await sleep(1500); return page.evaluate(() => ({ ...__drew })); };
    await watch();
    check(await page.evaluate(() => Prefs.models3d === Figures3D.quick && Figures3D.on === Figures3D.quick), 'without a choice, only a machine with a graphics chip gets the models');
    const open = async () => { await page.locator('#touch-actions [data-action="menu"]').click(); await page.locator('#p-settings').click(); await page.locator('#set-tab-video').click(); };
    const pick = page.locator('#set-figure-style');
    await open(); check(await pick.isEnabled() && await pick.inputValue() === (await page.evaluate(() => Figures3D.quick) ? 'models' : 'sprites'), 'Settings shows what is drawn');
    await pick.selectOption('models'); await page.waitForFunction(() => __drew.hero && __drew.folk, null, { polling: 200, timeout: 60000 });
    check(await page.evaluate(() => Prefs.models3d && Figures3D.on) && (await drew()).hero, 'choosing the models draws the hero as one, without a reload');
    check((await drew()).folk, 'and the people of the town');
    await pick.selectOption('sprites');
    check(await page.evaluate(() => !Prefs.models3d && !Figures3D.on) && !(d => d.hero || d.folk)(await drew()), 'and the classic sprites take over at once');
    asked.length = 0;
    await page.reload(); await page.locator('#start').click(); await playGuest(page); await page.waitForFunction(() => Online.connected && Field.hero?.hp > 0, null, { polling: 200 });
    await sleep(500);
    check(await page.evaluate(() => !Prefs.models3d && !Figures3D.on), 'the choice survives a reload');
    check(!asked.length, 'no model is downloaded for someone who plays with sprites');
  },
};
module.exports = suite;
if (require.main === module) run([suite]).catch(e => { console.error(e); process.exitCode = 1; });
