// Private GM island controls and scenery. Fake local SSO, real GM authorization;
// no test flags. Run controls with stub class sprites, then GMI_ART_ONLY=1
// REAL_SPRITES=1 separately to avoid accumulating three class banks in 1.5 GiB.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('./lib/playwright.cjs');
const root = path.resolve(__dirname, '..');
const version = fs.readFileSync(path.join(root, 'client/index.html'), 'utf8').match(/class="version">([^<]+)/)[1];
const timeout = (promise, ms, label) => Promise.race([promise, new Promise((_, reject) => { const timer = setTimeout(() => reject(Error(label)), ms); timer.unref(); })]);
let server, fake, browser, url, logs = '', checks = 0;
const check = (value, message) => { assert.ok(value, message); checks++; };
const SORK = 'sorksession1234567890', OTHER = 'othersession1234567890';
async function startFakeSso() {
  fake = http.createServer((req, res) => {
    const cookie = req.headers.cookie || '', user = cookie.includes('sso_session=' + SORK) ? 'Sork' : cookie.includes('sso_session=' + OTHER) ? 'Other_User' : null;
    res.writeHead(user ? 200 : 401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(user ? { authenticated: true, username: user, email: '' } : { authenticated: false }));
  });
  await new Promise(resolve => fake.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${fake.address().port}/sso/kriswe-session.php`;
}
async function startServer(ssoUrl, db) {
  const binary = process.env.VALHALLA_BINARY || path.join(root, 'target/debug/valhalla-server');
  const env = { ...process.env, VALHALLA_BIND: '127.0.0.1:0', VALHALLA_DB: db, RUST_LOG: 'valhalla_server=info', VALHALLA_LEVEL_SPREAD: '0', VALHALLA_SSO_URL: ssoUrl };
  for (const name of ['VALHALLA_ORIGIN', 'VALHALLA_SSO_RESOLVE', 'VALHALLA_GOD_MODE', 'VALHALLA_TEST_COMMANDS']) delete env[name];
  server = spawn(binary, [], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stderr.on('data', data => { logs += data.toString().replace(/\x1b\[[0-9;]*m/g, ''); });
  await timeout(new Promise((resolve, reject) => {
    server.stdout.on('data', data => { logs += data.toString().replace(/\x1b\[[0-9;]*m/g, ''); const match = logs.match(/address=(127\.0\.0\.1:\d+)/); if (match) { url = 'http://' + match[1] + '/'; resolve(); } });
    server.once('error', reject); server.once('exit', code => reject(Error(`Server exited ${code}: ${logs}`)));
  }), 15000, 'Server did not start');
}
async function newPlayer(cookie) {
  const context = await browser.newContext({ viewport: process.env.GMI_PHONE ? {width:740,height:360} : { width: 1440, height: 900 }, hasTouch:!!process.env.GMI_PHONE, reducedMotion: 'reduce' });
  await context.addInitScript(currentVersion => {
    window.__valhallaTestSprites = !location.search.includes('real');
    localStorage.setItem('valhallasc.whats-new.v1', currentVersion);
    if (!localStorage.getItem('valhallasc.save.v1')) localStorage.setItem('valhallasc.save.v1', JSON.stringify({ lang: 'en', sound: false, char: null, draft: null }));
  }, version);
  await context.addCookies([{ name: 'sso_session', value: cookie, url }]);
  const page = await context.newPage(); page.errors = [];
  // MUTATE_SEASONAL=1 serves seasonal.js from before the island dressing (83a697bc), so the new assertions must fail.
  if (process.env.MUTATE_SEASONAL) await page.route(/\/seasonal\.js/, route => route.fulfill({ contentType: 'text/javascript', body: require('node:child_process').execFileSync('git', ['show', '83a697bc:client/seasonal.js'], { cwd: root }).toString() }));
  const mutated = { skills: 'skillbar', tutorial: 'tutorial', order: 'gm-island' }[process.env.MUTATE_GMI];
  if (mutated) {
    const body = require('node:child_process').execFileSync('git', ['show', `b6993857:client/${mutated}.js`], { cwd: root });
    await page.route(`**/${mutated}.js`, route => route.fulfill({ contentType: 'text/javascript', body }));
  }
  page.on('pageerror', e => page.errors.push(e.message));
  await page.goto(url + (process.env.REAL_SPRITES ? '?real=1' : ''));
  return page;
}
const signIn = async page => {
  await page.locator('#start').click(); await page.locator('#login-title').waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('#login-sso').click(); await page.locator('#chars-title').waitFor({ state: 'visible', timeout: 10000 });
};
const connected = page => page.waitForFunction(() => Online.connected && !!Field.hero, null, { timeout: 60000 });

(async () => {
  const dir = fs.mkdtempSync(path.join(root,'test-results/gm-island-ui-'));
  await startServer(await startFakeSso(),path.join(dir,'test.sqlite'));
  browser=await chromium.launch({headless:true});
  let page;
  try {
    page=await newPlayer(SORK); await signIn(page);await page.locator('#chars-gm').click();await connected(page);
    const tutorial = page.locator('#tutorial-layer');
    const skillSlots = () => page.locator('#skillbar-slots button').evaluateAll(buttons => buttons.map(button => button.dataset.skill));
    let originalSlots;
    if (!process.env.GMI_ART_ONLY) {
      await page.locator('#connection-overlay').waitFor({ state: 'hidden' });
      await page.evaluate(() => {
        Tutorial.complete('repair');
        Tutorial.disable();
        Skillbar.show();
        document.querySelector('#skill-clear').click();
        document.querySelector('#skill-editor-slots [data-slot="12"]').click();
        document.querySelector('#skill-library [data-skill="attack"]').click();
        Skillbar.close();
      });
      originalSlots = await skillSlots();
      assert.deepEqual(originalSlots, [...Array(11).fill(''), 'attack']);
    }
    await page.evaluate(()=>GM.request({op:'set_time',hour:12,freeze:true}));
    await page.locator('#gmtest-open').click();await page.getByRole('button',{name:'Visit GM Island',exact:true}).click();
    await page.waitForFunction(()=>Field.zone===47&&Field.hero?.gm);
    check(await page.evaluate(()=>Field.zoneTheme)==='gm_island','island theme active');
    async function at(npc) {
      await page.evaluate(async id=>{City.close();const n=WORLD_MAP.zones[46].npcs.find(n=>n.id===id);const r=await GM.request({op:'teleport',zone:47,x:n.x+1,y:n.y});if(!r.ok)throw Error(r.error);},npc);
      await page.waitForTimeout(650);
      await page.evaluate(id=>Online.send({type:'interact',npc:id}),npc);
      await page.locator('.gmi-controls').waitFor();
    }
    if (!process.env.GMI_ART_ONLY) {
    check(await tutorial.isHidden(), 'the tutorial stays hidden on arrival at GM Island');
    await at('gmi_quartermaster');
    check(await page.locator('.gmi-controls p').first().evaluate(p=>getComputedStyle(p).color)==='rgb(245, 232, 201)','service instructions have readable text');
    check(await page.locator('.gmi-controls').evaluate(p=>p.scrollWidth<=p.clientWidth+1),'service controls fit the panel width');
    await page.locator('#gmi-class').selectOption('mage');await page.locator('#gmi-level').fill('60');await page.locator('#gmi-gear').selectOption('rare');
    await page.locator('[data-gmi=setup]').click();await page.waitForFunction(()=>Field.hero.look.class==='mage'&&Field.hero.level===60);
    check(/10 pieces/.test(await page.locator('.gmi-status').innerText()),'NPC applies full class loadout');
    await page.waitForSelector('#skillbar-slots [data-skill="twinbolt"]');
    assert.deepEqual(await skillSlots(), [
      'attack', 'twinbolt', 'arcaneward', 'fireball', 'barrage', 'chainlightning', 'blink', 'meteor', 'lifedrain', 'arcanestorm', 'starfall', '',
    ], 'the mage loadout fills the skillbar in unlock order');
    await page.evaluate(() => City.close());
    check(await page.evaluate(() => {
      Tutorial.render();
      const { active, done, disabled } = Tutorial.state();
      return !active && disabled && done.includes('repair');
    }), 'the new loadout keeps the tutorial paused and preserves its progress');
    await at('gmi_summoner');
    const opponentLevels = () => page.locator('#gmi-enemy option').evaluateAll(options => options.map(option => Number(option.dataset.level)));
    const allLevels = await opponentLevels();
    assert.ok(new Set(allLevels).size > 1, 'the summoner offers opponents at multiple levels');
    assert.deepEqual(allLevels, [...allLevels].sort((a, b) => a - b), 'opponents are listed in ascending level order');
    await page.locator('#gmi-search').fill('slime');
    const filteredLevels = await opponentLevels();
    assert.ok(new Set(filteredLevels).size > 1, 'the search returns opponents at multiple levels');
    assert.deepEqual(filteredLevels, [...filteredLevels].sort((a, b) => a - b), 'search results stay in ascending level order');
    await page.locator('#gmi-search').fill('Hollow King');
    check(await page.locator('#gmi-enemy option').count()>0,'boss searchable by rendered name');
    check(await page.evaluate(()=>{const o=document.querySelector('#gmi-enemy').selectedOptions[0];return !!o&&document.querySelector('#gmi-level').value===o.dataset.level;}),'summon level follows the selected opponent after searching');
    await page.locator('#gmi-enemy').selectOption('hollowking');await page.locator('#gmi-level').fill('60');await page.locator('#gmi-count').fill('2');
    await page.locator('[data-gmi=summon]').click();await page.waitForFunction(()=>document.querySelector('.gmi-status').textContent==='Done.');
    await page.waitForFunction(()=>Field.slimes.filter(s=>s.kind==='hollowking'&&!s.dead).length===2);
    check((await page.evaluate(()=>Field.slimes.filter(s=>s.kind==='hollowking'&&!s.dead).length))===2,'two bosses appear in arena');
    await page.waitForTimeout(600);await page.locator('[data-gmi=clear]').click();
    await at('gmi_recruiter');await page.locator('#gmi-class').selectOption('priest');await page.locator('#gmi-count').fill('1');
    await page.locator('[data-gmi=mercs]').click();await page.waitForFunction(()=>document.querySelector('.gmi-status').textContent==='Done.');
    check(true,'mercenary NPC accepts chosen class');
    await at('gmi_trainer');await page.locator('[data-gmi=reset_dps]').click();await page.waitForFunction(()=>document.querySelector('.gmi-status').textContent==='Done.');
    await page.waitForTimeout(600);await page.locator('[data-gmi=refresh]').click();await page.waitForFunction(()=>document.querySelector('.gmi-status').textContent==='Done.');
    await page.screenshot({path:path.join(dir,'training-controls.png')});
    await at('gmi_quartermaster');
    await page.locator('#gmi-class').selectOption('warrior');
    await page.locator('[data-gmi=setup]').click();
    await page.waitForFunction(() => Field.hero.look.class === 'warrior' && Field.hero.level === 60);
    await page.waitForSelector('#skillbar-slots [data-skill="cleave"]');
    check((await skillSlots())[0] === 'attack', 'switching back fills the warrior loadout');
    } else {
      await page.waitForFunction(()=>!!Field.warriorSprites&&NpcArt.readyFor(City.npcs),null,{timeout:60000});
      check(true,'real GM sprite and all island NPC atlases finish loading');
      check((await page.locator('#world-weather').innerText()).includes('Clear'),'island weather HUD reports clear outdoor weather');
      check(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=96;return Field.drawTargetPortrait({kind:'gmi_dummy'},c);}), 'dummy target portrait finishes drawing');
      check(await page.evaluate(async()=>{
        const draw=()=>{const c=document.createElement('canvas');c.width=128;c.height=160;const g=c.getContext('2d');g.translate(64,154);GMIsland.dummy(g,{hurtT:0},0);return g.getImageData(0,0,128,160).data;};
        draw();await new Promise(r=>setTimeout(r,1000));const a=draw();
        const im=await new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.src='assets/gmi_dummy.png';});
        const e=document.createElement('canvas');e.width=128;e.height=160;e.getContext('2d').drawImage(im,0,0,128,160,0,0,128,160);const b=e.getContext('2d').getImageData(0,0,128,160).data;
        for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return a.some((v,i)=>i%4===3&&v>0);
      }), 'the Training Dummy draws its SpriteMaker sheet');
      await page.evaluate(()=>GM.request({op:'teleport',zone:47,x:209,y:265}));
      await page.waitForTimeout(6000);
    }
    await page.screenshot({path:path.join(dir,'training-yard.png')});
    if (process.env.GMI_ART_ONLY) {
    await page.evaluate(()=>GM.request({op:'teleport',zone:47,x:212,y:220}));
    await page.waitForTimeout(1200);await page.screenshot({path:path.join(dir,'arena.png')});
    for(const town of ['christmas','halloween','easter','solstice','valentine','newyear']) {
      await page.evaluate(async season=>{const n=WORLD_MAP.zones[46].gmIsland.towns.find(t=>t.id===season);await GM.request({op:'teleport',zone:47,x:n.x+4,y:n.y-6});},town);
      await page.waitForTimeout(1200);await page.screenshot({path:path.join(dir,town+'.png')});
      check(true,`${town} village renders`);
      // Dressed all year, whatever the calendar says: its own season's pieces, a dressed keeper, an undressed Spark Keeper (as in the public cities).
      const dressing=await page.evaluate(season=>{
        const zone=WORLD_MAP.zones[46],mine=Seasonal.decor(47).filter(d=>d.town===season),keeper=zone.npcs.find(n=>n.id==='gmi_host_'+season),spark=zone.npcs.find(n=>n.id==='gmi_travel_'+season);
        const art=mine.filter(d=>!City.art[d.kind]).map(d=>d.kind);
        const hero={x:zone.gmIsland.towns.find(t=>t.id===season).x,y:zone.gmIsland.towns.find(t=>t.id===season).y};
        return {count:mine.length,missingArt:[...new Set(art)],village:Seasonal.villageOf?.(keeper),keeperTaller:Seasonal.headTop(keeper,100)>100,sparkSame:Seasonal.headTop(spark,100)===100,
          fireworks:NewYear.fireworksPlan(47,hero,0,true,1440,900).length,calendarOn:Seasonal.active};
      },town);
      check(dressing.count>=30&&dressing.missingArt.length===0,`${town}: ${dressing.count} festival pieces, all with art (${dressing.missingArt})`);
      check(dressing.village===town&&dressing.keeperTaller&&dressing.sparkSame,`${town}: keeper wears the season, Spark Keeper unchanged`);
      check(town==='newyear'?dressing.fireworks>0:(dressing.calendarOn||dressing.fireworks===0),`${town}: fireworks only over Midnight Quay`);
    }
    // Public cities stay calendar-gated: with no event running, Alderhaven has no festival dressing.
    check(await page.evaluate(()=>Seasonal.active||(Seasonal.decor(0).length===0&&Seasonal.decor(4).length===0)),'public cities are not dressed out of season');
    await page.locator('#wm-open').click();check(await page.locator('#worldmap').isVisible(),'island detailed map opens');
    await page.screenshot({path:path.join(dir,'island-map.png')});await page.locator('#wm-close').click();
    }
    await at('gmi_ferryman');await page.locator('[data-gmi=leave]').click();await page.waitForFunction(()=>Field.zone===0&&Field.hero.level===1&&Field.hero.look.class==='warrior');
    check(true,'leaving restores original GM class and level');
    if (!process.env.GMI_ART_ONLY) {
      await page.waitForSelector('#skillbar-slots [data-slot="12"][data-skill="attack"]');
      assert.deepEqual(await skillSlots(), originalSlots, 'leaving restores the saved skillbar layout');
      check(await page.evaluate(() => {
        const { done, disabled } = Tutorial.state();
        return disabled && done.includes('repair');
      }), 'leaving restores tutorial progress and the disabled setting');
    }
    check(page.errors.length===0,`no browser errors: ${page.errors.join('; ')}`);
    await page.context().close();page=null;
    console.log(`gm-island-ui: ${checks} checks passed; screenshots ${dir}`);
  } catch(error) {
    if(page){console.error('Browser errors:',page.errors);await page.screenshot({path:path.join(dir,'failure.png')}).catch(()=>{});console.error('Connection:',await page.locator('#connection-overlay').innerText().catch(()=>''));}
    throw error;
  } finally {
    await page?.context().close().catch(()=>{});await browser?.close().catch(()=>{});server?.kill();fake?.close();
  }
})().catch(error=>{console.error(error);console.error(logs.slice(-2000));process.exit(1);});
