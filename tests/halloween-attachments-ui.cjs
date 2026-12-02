// Halloween: wall pieces follow the house wall, and the host's witch hat sits on the real head in every pose.
require('./lib/touch.cjs').requireMemoryLimit();
const assert=require('node:assert/strict');
const {chromium}=require('./lib/playwright.cjs'),{TestWorld}=require('../scripts/testing/driver.cjs');
const w=new TestWorld();let browser,checks=0;const errors=[];
const check=(v,s)=>{assert.ok(v,s);console.log(++checks+': '+s);};
(async()=>{try{
 w.startLevel=99;w.godMode=true;await w.start();browser=await chromium.launch({headless:true});
 const p=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{window.AudioContext=window.webkitAudioContext=undefined;window.__valhallaTestSprites=true;localStorage.setItem('valhallasc.save.v1',JSON.stringify({lang:'en',sound:false,lowGraphics:true,lowGraphicsSet:true,touchGraphicsSuggested:true}));});
 await p.goto(w.url);await p.locator('#start').click();await p.locator('#login-guest').click();await p.locator('#cls-warrior').click();await p.locator('#name').fill('Halloween Fit');await p.locator('#go').click({timeout:60000});await p.waitForFunction(()=>Online.connected&&Field.hero.hp>0);
 // 31 October 2026, noon Stockholm.
 await p.evaluate(()=>Online.send({type:'debug',command:{op:'season_time',unix:1793444400}}));await p.waitForFunction(()=>Seasonal.isActive('halloween'));
 const walls=await p.evaluate(()=>{
  const out=[];
  for(const kind of ['festivalWreath','festivalWeb'])for(const z of [0,76]){
   const c=document.createElement('canvas');c.width=400;c.height=320;const g=c.getContext('2d');City.drawObject(g,{kind,z,v:0,color:'#d48b45'},200,180);
   const px=g.getImageData(0,0,400,320).data;let edge=0;const cols=new Map();
   for(let y=0;y<320;y++)for(let x=0;x<400;x++){const i=(y*400+x)*4;if(px[i+3]<200||(kind==='festivalWeb'&&px[i]+px[i+1]+px[i+2]<500))continue;if(x===0||y===0||x===399||y===319)edge++;(cols.get(x)||cols.set(x,[]).get(x)).push(y);}
   const xs=[...cols.keys()].sort((a,b)=>a-b),lo=xs[0],hi=xs[xs.length-1],span=hi-lo,mean=(from,to)=>{let n=0,sx=0,sy=0;for(const x of xs)if(x>=from&&x<=to)for(const y of cols.get(x)){n++;sx+=x;sy+=y;}return[sx/n,sy/n];};
   const l=mean(lo,lo+span*.3),r=mean(hi-span*.3,hi);out.push({kind,z,slope:(r[1]-l[1])/(r[0]-l[0]),edge});
  }
  return out;
 });
 for(const o of walls){check(o.edge===0,`${o.kind} z=${o.z}: nothing is clipped by the sprite box`);if(o.z)check(Math.abs(o.slope-.5)<.16,`${o.kind}: wall-mounted piece follows the house wall's 1:2 slope (${o.slope.toFixed(2)})`);else check(Math.abs(o.slope)<.16,`${o.kind}: ground piece stays upright (${o.slope.toFixed(2)})`);}
 const hostIds=['baker','city_bard','nacre_gardener','asterion_singer','hw_baker'];let frames=0,hats=0;
 for(const zone of [0,4,9,17,24]){
  const host=await p.evaluate(([z,ids])=>[WORLD_MAP,...WORLD_MAP.zones][z].npcs.find(n=>ids.includes(n.id)),[zone,hostIds]);if(!host)continue;
  await p.evaluate(([zone,x,y])=>{Field.clearInput();Online.send({type:'stop'});Online.send({type:'debug',command:{op:'teleport',zone,x,y}});},[zone,host.x,host.y]);await p.waitForFunction(z=>Field.zone===z,zone);await p.waitForFunction(()=>City.npcs.length>0);await p.waitForTimeout(1200);
  const result=await p.evaluate(()=>{
   const people=City.npcs.filter(n=>Seasonal.hat(n)),bad=[];
   const c=document.createElement('canvas');c.width=320;c.height=320;const g=c.getContext('2d',{willReadFrequently:true});let frames=0;
   for(const base of people){
    if(!NpcArt.manifest.npcs[base.id])continue;
    const phase=[...base.id].reduce((s,ch)=>s+ch.charCodeAt(0),0);
    for(const clip of ['idle','walk','talk'])for(const mirrored of clip==='walk'?[false,true]:[false])for(let step=0;step<NpcArt.manifest.clips[clip].n;step++){
     const n={...base,moving:clip==='walk',fx:mirrored?0:1,fy:mirrored?1:0},spec=NpcArt.manifest.clips[clip],t=(step-phase+spec.n*200)/spec.fps,talk=clip==='talk';
     g.clearRect(0,0,320,320);g.save();g.translate(160,260);g.scale(n.look?.scale||1,n.look?.scale||1);NpcArt.draw(g,n,t,talk);g.restore();
     // The sprite alone; then record where the production brim is drawn.
     const body=g.getImageData(0,0,320,320).data;let brim=null;const ell=g.ellipse;
     g.ellipse=function(x,y,rx,ry,...r){if(this.fillStyle==='#30223f'){const m=this.getTransform();brim={x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f,rx,ry};}return ell.call(this,x,y,rx,ry,...r);};
     g.save();g.translate(160,260);Seasonal.drawNpc(g,n,t,NpcArt.top(n),talk);g.restore();g.ellipse=ell;
     frames++;if(!brim){bad.push({id:n.id,clip,step,why:'no brim'});continue;}
     let count=0;for(let y=Math.floor(brim.y-brim.ry);y<=Math.ceil(brim.y+brim.ry*2);y++)for(let x=Math.floor(brim.x-brim.rx*.5);x<=Math.ceil(brim.x+brim.rx*.5);x++)if(y>=0&&y<320&&x>=0&&x<320&&body[(y*320+x)*4+3])count++;
     const brow=260+NpcArt.head(n,t,talk).brow,onBrow=brim.y<=brow&&brim.y>=brow-9;if(count<12||!onBrow)bad.push({id:n.id,clip,step,mirrored,count,brimY:brim.y-260,browY:brow-260});
    }
   }
   return{people:people.length,frames,bad:bad.slice(0,8)};
  });
  check(result.bad.length===0,`City ${zone}: the witch hat overlaps the real head/headwear and sits just above the eyebrows in ${result.frames} poses: ${JSON.stringify(result.bad)}`);frames+=result.frames;hats+=result.people;
 }
 check(hats>=4&&frames>=100,`Hat hosts covered: ${hats} hosts, ${frames} poses`);
 check(errors.length===0,'No browser errors: '+errors.join('; '));console.log(`halloween-attachments-ui: ${checks} checks; ${w.runDir}`);
}finally{await browser?.close();await w.stop();}})().catch(e=>{console.error(e);process.exitCode=1;});
