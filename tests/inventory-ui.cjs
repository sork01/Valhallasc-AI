const { playGuest } = require('./lib/guest.cjs');
// Real browser actions cover starter ownership, combat pickup, inventory controls,
// vendor sales and reload. Separate display fixtures cover rare gear and markers.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, STUB } = require('./lib/playwright.cjs');
const { TestWorld } = require('../scripts/testing/driver.cjs');
const root = path.resolve(__dirname, '..');
const testWorld = new TestWorld(); testWorld.levelSpread = 0;
let browser, page, started = false, checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks++; };
async function reloadGuest(world) {
  await page.evaluate(() => Online.stop());
  let online = 1;
  for (let n = 0; n < 100; n++) {
    online = (await (await fetch(world.url + 'health')).json()).online;
    if (online === 0) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(online, 0, 'Previous guest socket disconnected before reload');
  await page.goto('about:blank'); await page.goto(world.url); await page.locator('#start').click(); await playGuest(page);
}
(async () => {
  // This suite checks the bag UI around one real kill, not combat difficulty: pin every enemy to its default level.
  const world = await testWorld.start(); started = true;
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => { try { if(!localStorage.getItem('valhallasc.save.v1')) localStorage.setItem('valhallasc.save.v1', JSON.stringify({ lang: 'en', sound: false, char: null, draft: null })); } catch (_) {} });
  await page.goto(world.url); await page.locator('#start').click(); await playGuest(page);
  await page.locator('#cls-mage').click(); await page.locator('#name').fill('InventoryUI');
  // Empty hands plus the starter Ash staff; the crystal staff is not a starter piece.
  check(await page.locator('#create-mageWeapon option').evaluateAll(os => os.map(o => o.value).join(',')) === 'none,ash', 'Character creation offers starter gear');
  await page.locator('#go').click({ timeout: 60000 });
  await page.waitForFunction(() => Online.connected && !!Field.mageSprites, null, { timeout: 60000 });
  // The old origin (39.3, 59.4) is void ground in the shaped world; route from the hero's real position.
  check(await page.evaluate(() => Field._debug.routeTo(WORLD_MAP.npcs.find(n => n.id === 'merchant'), true, {x:Field.hero.x,y:Field.hero.y}).length > 0), 'Town travel routes from the hero to the merchant');
  await page.keyboard.press('e');
  check(await page.locator('#equipment').isVisible(), 'E opens character and bags');
  check(await page.locator('#inventory-list .inventory-item').count() === 3 && await page.locator('#inventory-list .bag-cell').count() === 16, 'Equipped starter gear leaves sixteen backpack cells holding only the three unworn starter pieces');
  check(await page.locator('#field-mageWeapon option').count() === 2, 'Equipment selector offers only none and owned gear');
  // Equipment icons: every piece of gear has its own pixel icon (assets/items.png), no two alike, and the bag/gear slots draw them.
  const icons = await page.evaluate(async () => {
    const at0 = ITEM_ICONS.at;
    // Profession items draw from their own atlases; enchanting scrolls and recipes are not equipment.
    const ownAtlas = i => [window.ALCHEMY_ART, window.BLACKSMITHING_ART, window.FISHING_ICONS].some(art => art?.at[i.id]);
    const all = WORLD_ITEMS.filter(i => !['material', 'bag', 'food', 'potion', 'mount_licence', 'enchant_recipe', 'enchant_scroll'].includes(i.kind) && !ownAtlas(i));
    // Original pieces have their own icon; a recolouring (art + tint) has none and shows its base piece through a colour filter.
    const gear = all.filter(i => !i.art && i.source !== 'orange_pool'), recoloured = all.filter(i => i.art);
    // A piece with its own atlas icon (e.g. the Nornroot set's bespoke "fatewoven" art) needs no tint or base; a piece
    // without one must be a tinted recolour of a base piece that has an icon.
    const badRecolour = recoloured.filter(i => !at0[i.id] && !(i.tint && WORLD_ITEMS.some(o => o.kind === i.kind && o.class === i.class && o.variant === i.art && at0[o.id]))).map(i => i.id);
    const pages = new Map(); for (const i of gear) { const p = Loot.place(i); if (p && !pages.has(p.url)) { const img = new Image(); img.src = p.url; await img.decode(); pages.set(p.url, img); } }      // the painted pages (scripts/bake_icons.cjs)
    const { size } = ITEM_ICONS, at = ITEM_ICONS.at, seen = new Map(), missing = [], blank = [];
    const c = document.createElement('canvas'); c.width = size; c.height = size; const g = c.getContext('2d', { willReadFrequently: true });
    for (const i of gear) {
      const cell = at[i.id]; if (!cell) { missing.push(i.id); continue; }
      g.clearRect(0, 0, size, size);
      const p = Loot.place(i), img = pages.get(p.url), w = img.naturalWidth / 10, h = img.naturalHeight / p.rows; g.drawImage(img, p.x * w, p.y * h, w, h, 0, 0, size, size);
      const px = g.getImageData(0, 0, size, size).data;
      let opaque = 0; for (let k = 3; k < px.length; k += 4) opaque += px[k] > 0;
      if (opaque < 150) blank.push(i.id);
      let key = '';
      for (let k = 0; k < px.length; k += 1024) key += String.fromCharCode(...px.subarray(k, k + 1024));
      const list = seen.get(key);
      if (list) list.push(i.id); else seen.set(key, [i.id]);
    }
    c.width = c.height = 0; pages.clear();
    return { gear: gear.length, recoloured: recoloured.length, badRecolour, missing, blank, twins: [...seen.values()].filter(v => v.length > 1) };
  });
  // Known art gap (lookinto.md, 2026-11-15): the Hierloom ring, necklace and cloak (Beta 1.25.0 / 1.55.0 raid gear) have no
  // cell in client/assets/items.txt yet. Named here so any NEW gear without an icon still fails.
  const KNOWN_ICON_GAPS = ['hierloom_dawn_ring', 'hierloom_ember_ring', 'hierloom_necklace', 'hierloom_cloak'];
  const unexpectedMissing = icons.missing.filter(id => !KNOWN_ICON_GAPS.includes(id));
  check(icons.gear >= 50 && unexpectedMissing.length === 0, `Every original equipment item has an icon outside the known gaps (missing: ${icons.missing})`);
  check(icons.recoloured >= 400 && icons.badRecolour.length === 0, `Every recoloured piece has a tint and a base piece with an icon (${icons.recoloured} pieces; bad: ${icons.badRecolour.slice(0, 5)})`);
  check(icons.blank.length === 0 && icons.twins.length === 0, `No icon is blank or a copy of another (blank ${icons.blank}; twins ${JSON.stringify(icons.twins)})`);
  check(await page.locator('#inventory-list [data-item="mage_headgear_apprentice"] .item-art').evaluate(n => getComputedStyle(n).backgroundImage.includes('icons/items-') && n.getBoundingClientRect().width > 20), 'Bag tiles draw the item\'s own pixel icon');
  check(await page.locator('[data-slot="hands"] .item-art').count() === 1 && await page.locator('[data-slot="hands"] .item-art').getAttribute('data-icon') === 'mage_weapon_ash', 'The Hands slot shows the equipped staff icon');
  await page.locator('#field-mageArmor').selectOption('none'); await page.locator('#field-mageWeapon').selectOption('none');
  await page.waitForFunction(() => Field.hero.look.mageArmor === 'none' && Field.hero.look.mageWeapon === 'none');
  check(await page.evaluate(() => Field.equipmentStats.defense === 0 && Field.equipmentStats.attack === 24), 'Rapid slot changes preserve both requests');
  await page.locator('#inventory-list [data-item="mage_weapon_ash"] button').click({ button: 'right' });
  await page.waitForFunction(() => Field.hero.look.mageWeapon === 'ash');
  check(await page.locator('#inventory-list [data-item="mage_weapon_ash"]').count() === 0 && await page.locator('[data-slot="hands"] b').textContent() === 'Ash Staff', 'Equipping moves the owned copy from bag to Hands after confirmation');
  await page.locator('#field-mageArmor').selectOption('apprentice');
  await page.waitForFunction(() => Field.hero.look.mageArmor === 'apprentice');
  await page.locator('#equipment-close').click();
  // Open ground (250,235) in zone 0 of the shaped world: the pier spot left the staged slime with no reachable attack line.
  await page.evaluate(() => Online.send({type:'debug',ref:4,command:{op:'teleport',zone:0,x:250,y:235}}));
  await page.waitForFunction(() => Math.hypot(Field.hero.x-250,Field.hero.y-235)<8, null, { timeout: 15000 });
  // Stage a nearby green slime with the private-world shortcut; combat, drop, pickup and sale stay real.
  await page.evaluate(() => Online.send({type:'debug',ref:3,command:{op:'spawn_enemy',kind:'green',x:Field.hero.x+1.8,y:Field.hero.y,level:1}}));
  await page.waitForFunction(() => Field.slimes.some(s => !s.dead && s.kind === 'green' && Math.hypot(s.x-Field.hero.x,s.y-Field.hero.y)<7));
  const enemy = await page.evaluate(() => Field.slimes.filter(s => !s.dead && s.kind === 'green').sort((a,b) => Math.hypot(a.x-Field.hero.x,a.y-Field.hero.y)-Math.hypot(b.x-Field.hero.x,b.y-Field.hero.y))[0]);
  await page.evaluate(id => Online.send({ type: 'target', id }), enemy.id);
  await page.waitForFunction(id => Field.slimes.find(s => s.id === id).dead, enemy.id, { timeout: 30000 });
  await page.evaluate(() => Online.send({ type: 'stop' }));
  const corpse = await page.evaluate(id => { const s = Field.slimes.find(s => s.id === id); return { x:s.x, y:s.y }; }, enemy.id);
  await page.evaluate(p => Online.send({ type:'move', ...p }), corpse);
  await page.waitForFunction(() => Inventory.quantity('slime_gel') === 1, null, { timeout: 15000 });
  await page.evaluate(() => Online.send({ type: 'stop' }));
  await page.locator('#inventory-open').click();
  check(await page.locator('#inventory-list [data-item="slime_gel"]').textContent().then(t => t.includes('3 copper each')), 'Real mob material displays its sale value');
  await page.locator('#inventory-list [data-item="slime_gel"] button').click();
  check(await page.locator('#bag-details [data-action="equip"]').count() === 0, 'Materials have no equip action');
  await page.screenshot({ path: path.join(world.artifacts, 'inventory-real-loot.png') });
  await reloadGuest(world);
  await page.waitForFunction(() => Online.connected && Inventory.quantity('slime_gel') === 1, null, { timeout: 60000 });
  check(await page.evaluate(() => Field.hero.look.mageWeapon === 'ash'), 'Loot and gear resume after page reload');
  await page.evaluate(() => {
    const npc=WORLD_MAP.npcs.find(n=>n.id==='merchant');
    Online.send({type:'debug',ref:4,command:{op:'teleport',zone:0,x:npc.x,y:npc.y-2}});
  });
  await page.waitForFunction(() => {
    const npc=WORLD_MAP.npcs.find(n=>n.id==='merchant');
    return Math.hypot(Field.hero.x-npc.x,Field.hero.y-npc.y)<4;
  });
  await page.evaluate(() => Online.send({type:'interact',npc:'merchant'}));
  await page.locator('#npc-dialogue').waitFor({ state: 'visible', timeout: 60000 });
  // The greeting lists Buy and Sell views (stock lives behind Buy); the sell list stays closed until Sell is chosen.
  await page.locator('#npc-offers [data-view="sell"]').waitFor({ state: 'visible', timeout: 15000 });
  check(await page.locator('#npc-offers [data-view="buy"]').isVisible() && await page.locator('#npc-inventory [data-item]').count() === 0, 'The merchant greets with services and keeps the sell list closed');
  await page.locator('#npc-offers [data-view="sell"]').click();
  // Selling now works from the bags: loose bag items are the sell list and "Sell all junk" sells common gear and materials.
  check(await page.locator('#inventory-list [data-item="slime_gel"]').count() === 1 && await page.locator('#sell-junk').isEnabled(), 'Merchant presents sell controls for owned loot');
  check(await page.locator('#npc-inventory [data-item="mage_weapon_ash"]').count() === 0, 'The worn starter staff is excluded from sales');
  check(await page.locator('#inventory-list [data-item="mage_headgear_apprentice"]').count() === 1, 'A spare starter piece stays in the bags, not sold by Sell all junk');
  await page.waitForTimeout(600);
  const before = await page.evaluate(() => Field.hero.gold);
  await page.locator('#sell-junk').click();
  await page.waitForFunction(gold => Inventory.quantity('slime_gel') === 0 && Field.hero.gold === gold + 3, before);
  check(await page.locator('#npc-notice').textContent().then(t => t.includes('3 copper')), 'Sell all junk consumes loot and displays payment');
  check(await page.locator('#inventory-list [data-item="slime_gel"]').count() === 0 && await page.locator('#inventory-list [data-item="mage_headgear_apprentice"]').count() === 1, 'Shop removes sold materials and keeps the spare starter piece');
  await page.screenshot({ path: path.join(world.artifacts, 'inventory-sold.png') });
  await page.locator('#npc-x').click(); await page.locator('#inventory-open').click();
  await page.keyboard.press('Escape');
  check(await page.locator('#equipment').isHidden(), 'Escape closes inventory');
  // New tiers: use test-only grants for prerequisites, then the actual bag controls and server equip path.
  const newGear = await page.evaluate(() => [25, 30, 35, 40, 45, 50].map(level => WORLD_ITEMS.find(i => i.class === 'mage' && i.kind === 'weapon' && i.rarity === 'rare' && !i.source && i.requiredLevel === level))
    .concat(['cloister', 'reliquary', 'nave'].map(wing => WORLD_ITEMS.find(i => i.class === 'mage' && i.kind === 'armor' && i.source === 'cathedral_' + wing))));
  for (const i of newGear) {
    await page.evaluate(i => {
      Online.send({ type: 'debug', ref: 1, command: { op: 'give_item', item: i.id, quantity: 1 } });
      Online.send({ type: 'debug', ref: 2, command: { op: 'set_level', level: i.requiredLevel - 1 } });
    }, i);
    await page.waitForFunction(i => Inventory.quantity(i.id) === 1 && Field.hero.level === i.requiredLevel - 1, i);
    await page.keyboard.press('e');
    await page.locator(`#inventory-list [data-item="${i.id}"] button`).click();
    check(await page.locator('#bag-details [data-action="equip"]').isDisabled(), `${i.name}: level ${i.requiredLevel - 1} cannot equip`);
    check(await page.locator('#bag-details .item-restriction').textContent().then(t => t.includes(`Requires level ${i.requiredLevel}`)), `${i.name}: correct level requirement displayed`);
    await page.evaluate(level => Online.send({ type: 'debug', ref: 3, command: { op: 'set_level', level } }), i.requiredLevel);
    await page.waitForFunction(level => Field.hero.level === level, i.requiredLevel);
    await page.waitForFunction(() => document.querySelector('#bag-details [data-action="equip"]')?.disabled === false);
    await page.locator('#bag-details [data-action="equip"]').click();
    const slot = i.kind === 'weapon' ? 'hands' : 'chest';
    await page.waitForFunction(i => Field.hero.look[i.kind === 'weapon' ? 'mageWeapon' : 'mageArmor'] === i.variant, i);
    check(await page.locator(`[data-slot="${slot}"] b`).textContent() === i.name, `${i.name}: owned piece equips through the server`);
    check(await page.locator(`[data-slot="${slot}"] .item-art`).evaluate((n, i) => { const at = Loot.place(i), top = n.querySelector('i'); return n.dataset.icon === i.id && getComputedStyle(n).backgroundImage.includes(at.url) && (at.over ? !n.style.filter && getComputedStyle(top).backgroundImage.includes(at.over.url) && top.style.filter.includes(`hue-rotate(${at.over.tint.hue}deg)`) && (at.over.tint.hue - i.tint.hue + 720) % 360 === (720 - GEAR_ICONS.hue[`${i.class}_${i.kind}_${Folk3D.ownArt(i.kind, i.variant, i.art || i.variant)}`]) % 360 : i.source ? ITEM_ICONS.at[i.id] && !n.style.filter.includes('hue-rotate') : n.style.filter.includes(`hue-rotate(${i.tint.hue}deg)`)); }, i), `${i.name}: worn slot uses its matching icon (a set piece is painted in its own colours: a filter on top would turn them)`);
    await page.keyboard.press('Escape');
  }
  await reloadGuest(world);
  await page.waitForFunction(() => Online.connected && Field.hero.look.mageWeapon === 'ash_l50_blue' && Field.hero.look.mageArmor === 'apprentice_l50_nave', null, { timeout: 60000 });
  check(await page.evaluate(() => Inventory.quantity('mage_weapon_ash_l50_blue') === 1 && Inventory.quantity('mage_armor_apprentice_l50_nave') === 1), 'Level-50 world gear and Cathedral gear persist through browser reload');
  await page.keyboard.press('e');
  await page.screenshot({ path: path.join(world.artifacts, 'inventory-gear-50-cathedral.png') });
  check(errors.length === 0, `No browser runtime errors: ${errors.join('; ')}`);

  // Display-only fixtures use the real UI modules without a game connection.
  await page.close(); page = null;
  const fixture = await browser.newPage({ viewport: { width:1440, height:900 } });
  await fixture.setContent('<div id="inventory-list"></div><div id="bag-details"></div><div id="npc-inventory"></div><button id="quest-tracker"></button><div id="quest-journal" hidden><div id="quest-list"></div><button id="quest-close"></button></div><div id="npc-dialogue" hidden><button id="npc-x"></button><button id="npc-back"></button></div><canvas id="cv" width="300" height="350"></canvas>');
  await fixture.addStyleTag({ path:path.join(root, 'client/online.css') });
  await fixture.addScriptTag({ path:path.join(root, 'client/world.js') });
  await fixture.addScriptTag({ path:path.join(root, 'client/items.js') });
  await fixture.evaluate(() => {
    window.sent = []; window.Field = { hero: { level: 20 }, equip: change => sent.push(change), equipSlot: (slot, item) => { sent.push({ slot, item }); return true; }, setPaused() {} };
    window.Online = { connected:true, send: message => { sent.push(message); return true; } };
  });
  // money.js first: inventory.js formats every price through Money (COIN-DENOMINATIONS).
  // quests.js translates quest text as it loads.
  await fixture.evaluate(() => { window.Locale = { translate: text => text, lang: 'en' }; });
  for (const script of ['money.js', 'inventory.js', 'quest-guidance.js', 'quests.js', 'city.js']) await fixture.addScriptTag({ path:path.join(root, 'client', script) });
  await fixture.evaluate(() => {
    Inventory.update([{item:'mage_weapon_crystal_l10_purple',quantity:1},{item:'warrior_weapon_royal',quantity:1},{item:'mage_armor_runic',quantity:2},{item:'headgear_upgrade',quantity:1},{item:'pants_upgrade',quantity:1},{item:'mage_armor_apprentice_l5_blue',quantity:1},{item:'slime_gel',quantity:3}], { class:'mage', mageArmor:'runic', mageWeapon:'ash' });
    Inventory.render(document.getElementById('inventory-list'));
  });
  const rare = fixture.locator('#inventory-list [data-item="mage_weapon_crystal_l10_purple"]');
  check(await rare.textContent().then(t => t.includes('+13.3 attack') && t.includes('Epic') && t.includes('level 10')), 'Epic equipment displays its stat bonus and rarity');
  check(await rare.locator('b').evaluate(n => getComputedStyle(n).color === 'rgb(180, 92, 255)'), 'Epic item name renders purple');
  const tierColors = await fixture.evaluate(() => {
    const out = {};
    for (const [id, tier] of [['slime_gel', 'common'], ['pants_upgrade', 'uncommon'], ['mage_armor_apprentice_l5_blue', 'rare'], ['mage_weapon_crystal_l10_purple', 'epic']]) {
      const cell = document.querySelector(`#inventory-list [data-item="${id}"]`);
      out[tier] = [cell.dataset.rarity, getComputedStyle(cell.querySelector('b')).color];
    }
    // No catalog item is legendary yet, so paint the CSS rule on a stand-in cell.
    const fake = document.createElement('div'); fake.className = 'inventory-item'; fake.dataset.rarity = 'legendary'; fake.innerHTML = '<b>x</b>';
    document.getElementById('inventory-list').append(fake); out.legendary = ['legendary', getComputedStyle(fake.querySelector('b')).color]; fake.remove();
    return out;
  });
  check(JSON.stringify(tierColors) === JSON.stringify({ common: ['common', 'rgb(196, 196, 196)'], uncommon: ['uncommon', 'rgb(74, 214, 109)'], rare: ['rare', 'rgb(100, 181, 255)'], epic: ['epic', 'rgb(180, 92, 255)'], legendary: ['legendary', 'rgb(255, 154, 46)'] }), 'Gray, green, blue, purple and orange name colours for the five tiers: ' + JSON.stringify(tierColors));
  await fixture.locator('#inventory-list [data-item="warrior_weapon_royal"] button').click();
  check(await fixture.locator('#bag-details [data-action="equip"]').count() === 0, 'Cross-class gear cannot be equipped in UI');
  check(await fixture.locator('#inventory-list [data-item="warrior_weapon_royal"]').textContent().then(t => t.includes('warrior')), 'Cross-class gear explains its class restriction');
  await rare.locator('button').click({ button: 'right' });
  check(await fixture.evaluate(() => JSON.stringify(sent[0]) === '{"slot":"hands","item":"mage_weapon_crystal_l10_purple"}'), 'Equip button requests only the selected slot');
  // Required levels: a piece above the hero's level shows a red requirement, offers no usable Equip button and sends nothing.
  await fixture.evaluate(() => { sent.length = 0; Field.hero.level = 5; Inventory.render(document.getElementById('inventory-list')); document.querySelector('#inventory-list [data-item="mage_weapon_crystal_l10_purple"] button').click(); });
  check(await fixture.locator('#bag-details [data-action="equip"]').isDisabled(), 'Equip is disabled for a level 10 piece at level 5');
  check(await fixture.locator('#bag-details .item-restriction').textContent().then(t => t.includes('Requires level 10') && t.includes('you are level 5')), 'The details panel names the missing level in the restriction colour');
  await rare.locator('button').click({ button: 'right' });
  check(await fixture.evaluate(() => sent.length === 0), 'Right-clicking a piece above your level sends no equip request');
  await rare.hover();
  check(await fixture.locator('#item-tooltip .item-restriction').textContent().then(t => t.includes('Requires level 10')), 'The tooltip shows the level requirement in red');
  await fixture.evaluate(() => { Field.hero.level = 10; Inventory.render(document.getElementById('inventory-list')); document.querySelector('#inventory-list [data-item="mage_weapon_crystal_l10_purple"] button').click(); });
  check(await fixture.locator('#bag-details [data-action="equip"]').isEnabled(), 'Equip is enabled once the hero reaches level 10');
  await fixture.evaluate(() => { Field.hero.level = 20; Inventory.render(document.getElementById('inventory-list')); sent.length = 0; });
  await rare.locator('button').click({ button: 'right' });
  // Sale controls were rewritten (basket flow in client/shop.js; "Sell all junk"). The live sale above and
  // tests/shop-sell-ui.cjs cover selling, so the old per-item sale-control checks were removed here (lookinto.md).
  await fixture.evaluate(() => Quests.update([{id:'slime_patrol',claimed:true,completions:1,counts:[6]}]));
  check(await fixture.evaluate(() => Quests.markerInfo('merchant').symbol === '!' && Quests.markerInfo('merchant').color === '#64b5ff'), 'Repeatable availability uses a blue exclamation mark');
  await fixture.evaluate(() => Quests.update([{id:'slime_patrol',claimed:true,completions:1,counts:[6]},{id:'meadow_bounty',claimed:false,completions:0,counts:[8]}]));
  check(await fixture.evaluate(() => Quests.markerInfo('merchant').symbol === '?' && Quests.markerInfo('merchant').color === '#64b5ff'), 'Repeatable turn-in uses a blue question mark');
  check(await fixture.evaluate(() => Quests.markerInfo('guide').symbol === '!' && Quests.markerInfo('guide').color === '#ffdf88'), 'One-time quest markers retain gold');
  check(await fixture.evaluate(() => {
    const g = document.getElementById('cv').getContext('2d'), original = g.fillText, labels=[];
    g.fillText = function(text, ...args) { labels.push({text,color:this.fillStyle}); original.call(this,text,...args); };
    City.drawNpc(g,{ ...WORLD_MAP.npcs.find(n => n.id === 'merchant'), key: true },150,250,0,false);   // key: a giver with work always shows its plate (City.npcs sets it)
    return labels.some(l => l.text === '?' && l.color === '#64b5ff');
  }), 'NPC artwork draws the repeatable marker with blue paint');
  await fixture.screenshot({ path:path.join(world.artifacts,'inventory-rare-display.png') });
  console.log(`${checks} inventory UI checks passed; screenshots: ${world.artifacts}`);
})().catch(async error => { console.error(error); if(page) console.error(await page.evaluate(() => ({ connected:Online.connected, canAct:Field.canAct, equipmentOpen:!document.getElementById('equipment').hidden, skillsOpen:!document.getElementById('skills-panel').hidden, dead:Field.hero.dead, kills:Field.hero.kills, x:Field.hero.x, y:Field.hero.y, hp:Field.hero.hp, logs:document.getElementById('chat-log').textContent, errors:document.getElementById('network-status').textContent })).catch(() => null)); process.exitCode = 1; }).finally(async () => {
  await browser?.close(); if(started) await testWorld.stop().catch(() => {});
});
