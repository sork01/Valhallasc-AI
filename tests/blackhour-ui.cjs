const soundtrack = require('./lib/soundtrack.cjs');
// One new dungeon only: real client travel, readable art, sign, music and controls.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium,STUB}=require('./lib/playwright.cjs');
const {Client}=require('@modelcontextprotocol/sdk/client/index.js');
const {StdioClientTransport,getDefaultEnvironment}=require('@modelcontextprotocol/sdk/client/stdio.js');
const root=path.resolve(__dirname,'..');
const client=new Client({name:'blackhour-private-ui',version:'1'});
let browser,started=false;
const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args});assert.ok(!r.isError,JSON.stringify(r.content));return r.structuredContent;};
(async()=>{
  await client.connect(new StdioClientTransport({command:process.execPath,args:[path.join(root,'scripts/test-mcp.cjs')],cwd:root,stderr:'pipe',
    env:{...getDefaultEnvironment(),VALHALLA_BINARY:process.env.VALHALLA_BINARY||path.join(root,'target/debug/valhalla-server')}}));
  const world=await call('start_world',{godMode:true,levelSpread:0});started=true;
  browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const errors=[],bad=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400&&/blackhour|null_|cathedral\.txt/.test(r.url()))bad.push([r.url(),r.status()]);});
  await page.addInitScript(()=>localStorage.setItem('valhallasc.save.v1',JSON.stringify({lang:'en',sound:true,musicVol:.45,sfxVol:0})));
  await page.goto(world.url);await page.locator('#start').click();await page.locator('#login-guest').click();
  await page.locator('#name').fill('Null Artist');await page.locator('#go').click({timeout:60000});
  await page.waitForFunction(()=>Online.connected&&window.BlackhourArt&&Field.hero,{timeout:60000});
  const debug=command=>page.evaluate(command=>Online.send({type:'debug',command}),command);
  const teleport=async(zone,x,y)=>{
    await debug({op:'teleport',zone,x,y});
    await page.waitForFunction(([z,x,y])=>Field.zone===z&&Math.hypot(Field.hero.x-x,Field.hero.y-y)<1.5,[zone,x,y],{timeout:15000});
  };
  const shot=async name=>{
    await page.waitForTimeout(650);
    await page.locator('#fieldcv').screenshot({path:path.join(world.artifacts,`blackhour-${name}-${STUB?'stub':'real'}.png`)});
  };
  await debug({op:'set_level',level:99});await debug({op:'explore_all'});
  await page.waitForFunction(()=>Field.hero.level===99);
  await page.locator('#levelup-banner').waitFor({state:'hidden'});
  const gear=await page.evaluate(()=>WORLD_ITEMS.filter(i=>i.source==='blackhour'&&i.kind!=='cloak'&&(!i.class||i.class==='warrior')).map(i=>({id:i.id,slot:({armor:'chest',weapon:'hands',accessory:'accessory1'})[i.kind]||i.kind})));
  assert.equal(gear.length,8);
  for(const piece of gear){
    await debug({op:'give_item',item:piece.id,quantity:1});
    await page.waitForFunction(id=>Field.hero.inventory?.some(s=>s.item===id),piece.id);
  }
  await page.evaluate(gear=>Online.send({type:'equip',slots:Object.fromEntries(gear.map(p=>[p.slot,p.id]))}),gear);
  await page.waitForFunction(()=>Field.hero.setCounts?.blackhour===8);
  if(!STUB)await page.waitForFunction(()=>Field.warriorSprites?.equipment?.armor==='regearnull'&&Field.warriorSprites?.source?.parts?.weapon_regearnull);
  // The Foundry door is shut until the Four Hours Returned quest (null_keys) is complete (Portal.needs_quest).
  await debug({op:'quest',id:'null_keys',action:'accept'});
  for(const shard of ['hour_shard_bloom','hour_shard_solar','hour_shard_amber','hour_shard_silent'])await debug({op:'give_item',item:shard,quantity:1});
  await page.waitForTimeout(500);await debug({op:'quest',id:'null_keys',action:'finish'});await page.waitForTimeout(500);
  // The Yearwheel door is the year_blackhour portal at (448,480) in the shaped Yearwheel.
  await debug({op:'teleport',zone:28,x:448,y:486});
  await page.waitForFunction(()=>Field.zone===28&&Math.hypot(Field.hero.x-448,Field.hero.y-486)<3,null,{timeout:15000});await shot('entrance');
  await page.evaluate(()=>Online.send({type:'move',x:448,y:480}));
  await page.waitForFunction(()=>Field.zone===44,null,{timeout:15000});
  await page.evaluate(()=>Online.send({type:'stop'}));
  await page.waitForFunction(()=>valhalla.blackhourMusic?.running&&valhalla.blackhourMusic.loaded,null,{timeout:30000});
  assert.ok(await page.evaluate(seconds=>Math.abs(valhalla.blackhourMusic.duration-seconds)<.05, soundtrack('blackhour')),'The new 4/4 music decodes at the replacement recording length');
  assert.ok(await page.evaluate(()=>DayNight.nightMix<.01),'Dungeon keeps indoor light and its own score');
  assert.ok(await page.evaluate(()=>CSS.supports('color',BlackhourArt.ground(80,143,.5,0,WORLD_MAP.zones[43]))),'Foundry floor colors are valid independently of prior canvas state');
  assert.ok(await page.evaluate(()=>{const SC={null_hauler:1,null_breaker:1,null_coil:.9,null_bell:1.3,null_conductor:1.2,null_hour:1.3},list=Field.slimes.filter(s=>s.kind.startsWith('null_'));return list.length===15&&list.every(s=>s.d.scale===SC[s.kind]);}),'All fifteen enemies draw at their SpriteMaker scales (about the old on-screen size) without a screen-filling visual multiplier');
  assert.ok(await page.evaluate(()=>WORLD_MAP.zones[43].name==='The Black Hour Foundry'&&!WORLD_MAP.zones[43].sealedTemplate&&WORLD_MAP.zones[27].portals.some(p=>p.to===44)),'Open client map, correct Yearwheel entrance and stable zone ID');
  if(!STUB)assert.equal(await page.evaluate(async()=>{
    const meta=await(await fetch('assets/cathedral.txt')).json();let n=0;
    for(const kind of meta.kinds.filter(k=>k.startsWith('null_'))){
      const i=new Image();i.src=`assets/cathedral_${kind}.png`;await i.decode();
      const fr=Field.frameOf({meta},kind);
      if(i.width===8*fr.w&&i.height===5*fr.h&&meta.sprites[kind]&&meta.tops[kind])n++;
    }return n;
  }),6,'All six editable enemy atlases decode');
  for(const [name,x,y] of [['entry',80,143],['rim',55,125],['bell',35,80],['bellframe',35,67],['current',125,80],['turbine',125,67],['sump',80,64],['clock',80,27],['clockwork',80,15]]){
    await teleport(44,x,y);await shot(name);
  }
  const mapOpen=await page.evaluate(()=>({opened:WorldMap.show(),connected:Online.connected,dead:Field.hero.dead,
    hidden:Object.fromEntries(['scene-game','pause','equipment','npc-dialogue'].map(id=>[id,document.getElementById(id).hidden])),
    skill:Skillbar.open,quests:Quests.open,social:Social.open,city:City.open,settings:Settings.active}));
  assert.ok(mapOpen.opened,JSON.stringify(mapOpen));
  // Dungeon interiors have no atlas tile: the Foundry opens from its entrance marker on the Yearwheel (data-to 44).
  await page.locator('.wm-entrance[data-to="44"]').click();
  await page.waitForFunction(()=>WorldMap.zone===44&&WorldMap.view==='zone');
  assert.ok(await page.evaluate(()=>WORLD_MAP.zones[43].blackhourFloor[100][80]===' '&&WORLD_MAP.zones[43].blackhourFloor[143][80]==='='),'World-map floor follows the physical clock and sump');
  await page.screenshot({path:path.join(world.artifacts,'blackhour-map.png')});
  await page.locator('#wm-close').click();
  const sign=await page.evaluate(()=>Field.signs.find(s=>s.id==='null_hour'));
  assert.ok(sign,'The server provides the final boss sign');
  await teleport(44,sign.x,sign.y);
  await page.evaluate(()=>Online.send({type:'sign_read',sign:'null_hour'}));
  await page.locator('#sign-panel').waitFor({state:'visible'});
  assert.match(await page.locator('#sign-panel').innerText(),/red strip/);
  await page.screenshot({path:path.join(world.artifacts,`blackhour-sign-${STUB?'stub':'real'}.png`)});
  await page.keyboard.press('Escape');
  await page.evaluate(()=>Prefs.set({musicVol:.3,sound:true}));await page.waitForTimeout(700);
  assert.ok(await page.evaluate(()=>Math.abs(valhalla.blackhourMusic.output.gain.value-.09)<.005),'Saved music volume reaches this score');
  await page.evaluate(()=>Prefs.set({sound:false}));await page.waitForTimeout(700);
  assert.ok(await page.evaluate(()=>valhalla.blackhourMusic.output.gain.value<.001),'Mute reaches this score');
  await debug({op:'set_time',hour:12,freeze:true});   // outdoors, the day score
  await teleport(44,78,143);await page.evaluate(()=>Online.send({type:'move',x:72,y:143}));
  await page.waitForFunction(()=>Field.zone===28,null,{timeout:15000});
  // Returning selects The Yearwheel music: scores change through silence (client 1.14.7), so wait for the fade.
  await page.waitForFunction(()=>!valhalla.blackhourMusic.running&&valhalla.yearMusic.running,null,{timeout:10000});
  assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,mode:STUB?'stub':'real',artifacts:world.artifacts}));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  if(browser)await browser.close();if(started)try{await call('stop_world');}catch{}
  await client.close();
});
