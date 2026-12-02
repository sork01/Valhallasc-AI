// Exercise installed assets through both real NPC compositors, without a gameplay session.
require('./lib/touch.cjs').requireMemoryLimit();
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{chromium}=require('./lib/playwright.cjs');
const root=path.resolve(__dirname,'..'),read=p=>JSON.parse(fs.readFileSync(path.join(root,p))),full=read('scripts/spritemaker-npcs.json'),map=read('world/map.txt');
// ZONES=4 limits a run to one town's placements: the bounded runner's memory cap allows one town comfortably. Zone 0 is the top level.
const ZONES=(process.env.ZONES||'0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,41,42,43,44,45,46,47').split(',').map(Number),people=ZONES.flatMap(z=>(z?map.zones[z-1]:map).npcs),here=new Set(people.map(n=>n.id));
const catalog={...full,entries:full.entries.map(e=>({...e,npcIds:e.npcIds.filter(id=>here.has(id))})).filter(e=>e.npcIds.length)},overridden=full.entries.flatMap(e=>e.npcIds);
assert(catalog.entries.length,'no SpriteMaker people in ZONES');
// Only the people under test reach the page: the full map once hit the memory cap.
const world={npcs:people,city:map.city};
(async()=>{
 const mime={'.js':'application/javascript','.txt':'application/json','.png':'image/png'};
 const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),pathname=decodeURIComponent(url.pathname);
  if(pathname==='/'){res.setHeader('Content-Type','text/html');res.end('<html><body style="background:#35454d;color:white;font:16px sans-serif"><h1>Installed SpriteMaker townsfolk</h1><div id="npc-dialogue"><button id="npc-x"></button><button id="npc-back"></button></div><canvas id="lineup" width="1200" height="'+(40+235*Math.ceil(catalog.entries.length/6))+'"></canvas></body></html>');return;}
  const file=path.resolve(root,'client','.'+pathname);if(!file.startsWith(path.join(root,'client')+path.sep)||!fs.existsSync(file)){res.writeHead(404).end();return;}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  if(process.env.MUTATE_SPRITEMAKER_NPCS==='species'&&pathname==='/assets/npcp.txt'){const m=read('client/assets/npcp.txt');for(const d of Object.values(m.designs))if(d.swim){delete d.species;delete d.swim;}res.end(JSON.stringify(m));}
  else if(process.env.MUTATE_SPRITEMAKER_NPCS==='assignment'&&pathname==='/assets/npcp.txt'){const m=read('client/assets/npcp.txt');delete m.npcOverrides[catalog.entries[0].npcIds[0]];res.end(JSON.stringify(m));}
  else if(process.env.MUTATE_SPRITEMAKER_NPCS==='spirit'&&pathname==='/city.js'){const s=fs.readFileSync(file,'utf8'),from="else if(n.art==='spirit_guide'){if(!window.NpcArt?.draw(g,n,t,current?.id===n.id,portrait))drawSpiritGuide(g,n,t);}";assert(s.includes(from));res.end(s.replace(from,"else if(n.art==='spirit_guide'){drawSpiritGuide(g,n,t);}"));}
  else fs.createReadStream(file).pipe(res);
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{browser=await chromium.launch({headless:true,args:['--disable-gpu']});const page=await browser.newPage({viewport:{width:1240,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  // Reduced motion keeps a swimmer's lift and lean and drops the bob, tail wave and bubbles, so exact pixels stay comparable.
  await page.emulateMedia({reducedMotion:'reduce'});await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.evaluate(w=>{window.WORLD_MAP=w;window.Field={zone:0};},{npcs:world.npcs,zones:[],city:world.city});await page.addScriptTag({url:'/npc-art.js'});await page.addScriptTag({url:'/city.js'});await page.evaluate(()=>NpcArt.ready);
  const npcs=catalog.entries.flatMap(e=>e.npcIds.map(id=>({...world.npcs.find(n=>n.id===id),design:e.design})));
  await page.waitForFunction(npcs=>NpcArt.readyFor(npcs),npcs);
  const result=await page.evaluate(async({npcs,catalog,overridden})=>{
   const demand=(ok,msg)=>{if(!ok)throw Error(msg);},hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
   const c=document.createElement('canvas'),r=document.createElement('canvas');c.width=r.width=192;c.height=r.height=192;const g=c.getContext('2d',{willReadFrequently:true}),e=r.getContext('2d',{willReadFrequently:true});
   const images=new Map();for(const en of catalog.entries){const url='assets/npcp_'+en.design+'.png',bytes=await(await fetch(url)).arrayBuffer();demand(await hash(bytes)===NpcArt.fresh.spritemakerProjects[en.design].atlasSha256,en.key+': asset hash');const im=new Image();im.src=url;await im.decode();images.set(en.design,im);}
   let frames=0,heads=0,wraps=0,stops=0,spirits=0,swimmers=0;
   // What the game does to a merfolk: float 25 px up and, while swimming, lean half a radian about the waist.
   const float=(ctx,en,moving,mirrored)=>{if(!en.swim)return;ctx.translate(0,-25);if(moving){const py=-(90-en.swim.waist)*1.4;ctx.translate(0,py);ctx.rotate(mirrored?-.5:.5);ctx.translate(0,-py);}};
   const pixels=ctx=>ctx.getImageData(0,0,192,192).data;
   for(const n of npcs){const entry=catalog.entries.find(v=>v.design===n.design);if(entry.swim)swimmers++;n.fx=1;n.fy=0;const phase=[...n.id].reduce((a,v)=>a+v.charCodeAt(0),0),im=images.get(n.design);demand(NpcArt.frame(n,0).art===n.design,n.id+': assignment');
    for(const [clip,mirrored]of [['idle',false],['walk',false],['walk',true],['talk',false]]){const spec=NpcArt.fresh.clips[clip];n.moving=clip==='walk';n.fx=mirrored?-1:1;
     for(let f=0;f<spec.n;f++){const t=(spec.n-phase%spec.n+f)/spec.fps+1e-7,pose=NpcArt.frame(n,t,clip==='talk');demand(pose.step===f&&pose.clip===clip&&pose.mirrored===mirrored,n.id+': selector');
      g.clearRect(0,0,192,192);g.save();g.translate(96,160);NpcArt.draw(g,n,t,clip==='talk');g.restore();e.clearRect(0,0,192,192);e.save();e.imageSmoothingEnabled=false;e.translate(96,160);float(e,entry,clip==='walk',mirrored);if(mirrored)e.scale(-1,1);e.drawImage(im,f*96,spec.row*96,96,96,-48*1.4,-90*1.4,96*1.4,96*1.4);e.restore();let a=pixels(g),b=pixels(e);demand(a.every((v,i)=>v===b[i]),n.id+': sprite pixels '+clip+'/'+f);frames++;
      const h=NpcArt.head(n,t,clip==='talk');demand(h&&Number.isFinite(h.x)&&Number.isFinite(h.y)&&h.width>=5&&h.width<=50,n.id+': head socket');heads++;
      // City must actually select the new sheet, including the four previously procedural guides.
      g.clearRect(0,0,192,192);City.drawNpc(g,n,96,160,t,false,true,true);
      // City.drawNpc uses its dialogue selection for talk; test idle/walk here, NpcArt above covers talk.
      if(clip!=='talk'){e.clearRect(0,0,192,192);e.save();e.translate(96,160);e.beginPath();const sc=n.look?.scale||1;e.ellipse(0,1,21*sc,9*sc,0,0,Math.PI*2);e.fillStyle='#233d3833';e.fill();e.scale(sc,sc);e.imageSmoothingEnabled=false;float(e,entry,false,mirrored);   // portrait mode: a swimmer floats but does not lean
      if(mirrored)e.scale(-1,1);e.drawImage(im,f*96,spec.row*96,96,96,-48*1.4,-90*1.4,96*1.4,96*1.4);e.restore();a=pixels(g);b=pixels(e);demand(a.every((v,i)=>v===b[i]),n.id+': City compositor '+clip+'/'+f);frames++;}
     }
     const t=(spec.n-phase%spec.n)/spec.fps+1e-7;for(let j=0;j<=spec.n*3;j++)demand(NpcArt.frame(n,t+j/spec.fps,clip==='talk').step===j%spec.n,n.id+': wrap');wraps+=3;
    }
    n.moving=false;demand(NpcArt.frame(n,.01).clip==='idle'&&!NpcArt.frame(n,.01).mirrored,n.id+': stop');demand(NpcArt.frame(n,.02,true).clip==='talk',n.id+': talk');stops++;if(n.art==='spirit_guide')spirits++;
   }
   const assigned=new Set(overridden);let controls=0;for(const [id,who]of Object.entries(NpcArt.manifest.npcs)){if(assigned.has(id))continue;demand(NpcArt.frame({id,moving:false},0).art===who.art,id+': unrelated NPC assignment changed');controls++;}
   demand(NpcArt.frame({id:'festival_dance_christmas_4',art:'scenery'},0)===null,'An unassigned festival dancer should use its existing procedural fallback');
   const canvas=document.getElementById('lineup'),out=canvas.getContext('2d');catalog.entries.forEach((en,i)=>{const n={...npcs.find(n=>n.design===en.design),moving:false};out.fillStyle='white';out.fillText(n.name,20+(i%6)*195,24+Math.floor(i/6)*235);out.save();out.translate(105+(i%6)*195,220+Math.floor(i/6)*235);out.scale(1.6,1.6);NpcArt.draw(out,n,0);out.restore();});
   return{placements:npcs.length,frames,heads,wraps,stops,spirits,swimmers,unrelatedAssignmentControls:controls};
  },{npcs,catalog,overridden});
  // With motion allowed, a merfolk's tail waves over time on one saved frame while everything above the hips only bobs.
  const waved=catalog.entries.find(v=>v.swim);
  if(waved){await page.emulateMedia({reducedMotion:'no-preference'});
   const moved=await page.evaluate(({id,design})=>{const n={id,moving:false,fx:1,fy:0},c=document.createElement('canvas');c.width=c.height=192;const g=c.getContext('2d',{willReadFrequently:true});
    const clip=NpcArt.fresh.clips.idle,phase=[...id].reduce((a,v)=>a+v.charCodeAt(0),0),t0=(clip.n-phase%clip.n)/clip.fps+1e-7,seen=new Set();
    for(let k=0;k<8;k++){g.clearRect(0,0,192,192);g.save();g.translate(96,175);NpcArt.draw(g,n,t0+k*clip.n/clip.fps);g.restore();seen.add(c.toDataURL());}
    return seen.size;},{id:waved.npcIds[0],design:waved.design});
   assert(moved>=4,waved.key+': a merfolk should wave and bob');result.waveShapes=moved;}
  assert.deepEqual(errors,[]);const out=path.join(root,'test-results/spritemaker-npcs');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'browser-proof-'+ZONES.join('-')+'.json'),JSON.stringify(result,null,2)+'\n');await page.screenshot({path:path.join(out,'installed-lineup-'+ZONES.join('-')+'.png'),fullPage:true});console.log('PASS',JSON.stringify(result));
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
