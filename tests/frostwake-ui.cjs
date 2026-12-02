// Private real-browser checks and real game captures of Frostwake Shelf.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {chromium,STUB}=require('./lib/playwright.cjs');
const {Client}=require('@modelcontextprotocol/sdk/client/index.js');
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js');
const root=path.resolve(__dirname,'..');
const client=new Client({name:'valhallasc-frostwake-ui',version:'1.0.0'});
let browser,started=false,checks=0;
const check=(v,message)=>{assert.ok(v,message);checks++;};
async function call(name,args={}){const r=await client.callTool({name,arguments:args});assert.ok(!r.isError,`${name}: ${JSON.stringify(r.content)}`);return r.structuredContent;}
(async()=>{
  await client.connect(new StdioClientTransport({command:process.execPath,args:[path.join(root,'scripts/test-mcp.cjs')],cwd:root,stderr:'pipe'}));
  const world=await call('start_world',{startLevel:85,levelSpread:0});started=true;
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const capture=async name=>{const png=await page.evaluate(()=>document.querySelector('#fieldcv').toDataURL('image/png'));fs.writeFileSync(path.join(world.artifacts,name),Buffer.from(png.split(',')[1],'base64'));};
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&!/401|Failed to load resource/.test(m.text()))errors.push(m.text());});
  await page.addInitScript(()=>localStorage.setItem('valhallasc.save.v1',JSON.stringify({lang:'en',sound:false,char:null,draft:null})));
  await page.goto(world.url);await page.locator('#start').click();await page.locator('#login-guest').click();
  await page.locator('#cls-warrior').click();await page.locator('#name').fill('FrostUI');await page.locator('#go').click({timeout:60000});
  await page.waitForFunction(()=>Online.connected&&!!Field.warriorSprites,null,{timeout:60000});
  let ref=701;const debug=async command=>check(await page.evaluate(([command,ref])=>Online.send({type:'debug',ref,command}),[command,ref++]),`Send ${command.op}`);
  async function stage(x,y,label){await debug({op:'teleport',zone:26,x,y});await page.waitForFunction(([x,y])=>Field.zone===26&&Math.hypot(Field.hero.x-x,Field.hero.y-y)<3,[x,y],{timeout:15000});await page.waitForTimeout(950);await page.screenshot({path:path.join(world.artifacts,`frostwake-${label}.png`)});await capture(`frostwake-${label}-clean.png`);}
  await stage(40,145,'hub');check(await page.evaluate(()=>Field.zoneTheme==='frostwake'&&City.npcs.length===24),'Frostwake Station paints live (24 people shown: 28 entries less the four spirit guides, alive)');
  // Frostwake atlases load when a zone-26 snapshot arrives (the hub stage above), not at login on the pier.
  await page.waitForFunction(()=>!!Field.frostwakeSprites?.img.crevasseleviathan,null,{timeout:60000});
  const data=await page.evaluate(()=>{const z=Field._debug.zones,a=z[26],src=Field.frostwakeSprites;return {count:z.length,name:a.name,theme:a.theme,levels:a.levels,npcs:a.npcs.length,quests:a.quests.filter(q=>!q.id.startsWith('fisher_')).length,enemies:a.slimes.length,fractures:a.objects.filter(o=>o.kind==='frostwake_crevasse').length,gates:[z[27].portals.find(p=>p.id==='cairn_frostwake_gate'),a.portals.find(p=>p.id==='frostwake_cairn_gate')],kinds:src.meta.kinds,sizes:src.meta.kinds.map(k=>[src.img[k].naturalWidth,src.img[k].naturalHeight]),art:['frostwake_crevasse','frostwake_obelisk','frostwake_snow_pine','frostwake_camp'].every(k=>!!City.art[k]),layout:WorldMap._layout.length,travel:a.npcs.find(n=>n.id==='travel_frostwake')};});
  check(data.count===48&&data.name==='Frostwake Shelf'&&data.theme==='frostwake'&&data.levels.join(',')==='85,90','Level 85–90 glacier loads');
  check(data.npcs===28&&data.quests===27&&data.enemies===157&&data.fractures>=20,'Camp, quests, elite territories and blue fissures load');
  check(data.kinds.length===7&&(STUB||data.sizes.every(([w,h])=>w===768&&h===480)),'Seven enemy atlases load (the old villager frames are not loaded)');
  check(data.art&&data.layout===48,'Glacier scenery and world-map placement load');
  check(data.gates.every(Boolean)&&data.gates[0].to===26&&data.gates[1].to===27,'The seamless border with Cairnspine loads both sides (the Yearwheel and Lapis have no gate)');
  check(data.travel?.travelLinks.includes('travel_bellward')&&data.travel?.art==='frostwake_travel','Travel Master Eira has unique art and return service');
  await stage(208,84,'frozen-pool');
  await stage(244,50,'aurora-obelisk');
  await stage(198,30,'leviathan-rib');
  check(await page.evaluate(()=>Field._debug.zones[26].slimes.filter(s=>['bellmammoth','auroramanta','crevasseleviathan'].includes(s.kind)).length===3),'Three unique elite kinds are placed');
  check(errors.length===0,`No browser errors: ${errors.join('; ')}`);
  console.log(`Frostwake UI: ${checks} checks; screenshots in ${world.artifacts}`);
})().catch(e=>{console.error(e.stack);process.exitCode=1;}).finally(async()=>{await browser?.close();if(started)await call('stop_world').catch(()=>{});await client.close();});
