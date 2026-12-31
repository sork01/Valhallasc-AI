'use strict';
// Server-owned New Year availability; fixed-budget fireworks and the seasonal launchpad.
(() => {
 const areas=[WORLD_MAP,...WORLD_MAP.zones],colors=['#ffd46a','#ff5e99','#42d5ed','#ad81ff','#6adea4'];
 const {ellipse,line,prism,poly}=City.kit;
 let state=null,rolls={},day=0,source=null,loading=null;
 const inCity=(zone,hero)=>{const c=areas[zone]?.city;return [0,4,9,17,24].includes(zone)&&c&&hero.x>=c.x0&&hero.x<=c.x1&&hero.y>=c.y0&&hero.y<=c.y1;};
 function plan(zone,hero,t,reduced,w,h){
  // GM Island's Midnight Quay keeps its fireworks all year; elsewhere only the calendar's New Year shows them.
  const quay=!!window.Seasonal?.onIsland?.()&&window.Seasonal.villageOf(hero)==='newyear';
  if(!quay&&!window.Seasonal?.isActive('newyear'))return [];
  const city=quay||inCity(zone,hero),count=reduced?(city?4:1):(city?10:2);
  return Array.from({length:count},(_,i)=>({x:w*(.08+((i*.61803398875+zone*.173)%1)*.84),y:h*(.09+((i*.371+zone*.071)%1)*.29),r:Math.min(w,h)*(.045+(i%3)*.012),color:colors[i%colors.length],phase:reduced ? .54 : ((t*.3+i*.173)%1+1)%1}));
 }
 City.art.newyearLaunchpad={box:[240,240,120,205],draw(g){
  ellipse(g,0,0,78,27,'#252b454d');prism(g,2.1,1.65,19,'#b39ab9','#645a80','#413750');
  for(const x of [-43,43]){line(g,[[x,-17],[x,-122]],'#c3a262',7);ellipse(g,x,-126,6,6,'#ffe5a6');}
  poly(g,[[0,-53],[-18,-78],[-18,-130],[0,-162],[18,-130],[18,-78]],'#976ba0','#342d51',3);
  poly(g,[[0,-162],[-18,-130],[18,-130]],'#e47b86','#783f62',2);
  ellipse(g,0,-115,8,10,'#b4ece7');line(g,[[-32,-46],[0,-55],[32,-46]],'#edc36e',5);
 }};

 // The Midnight Quay kit (GM Island decor): gold, violet, rose and teal on night blue, matching the launchpad.
 const wall=(g,o)=>{if(o.z>0)g.transform(Math.sqrt(.8),Math.sqrt(.2),0,1,0,0);};
 const star=(g,x,y,r,fill='#ffe49a',edge='#8a6a34')=>{const p=[];for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,k=i%2?r*.45:r;p.push([x+Math.cos(a)*k,y+Math.sin(a)*k]);}poly(g,p,fill,edge,1.5);};
 const PARTY=['#e47b86','#b4ece7','#edc36e','#a98bd9','#e8e4f0'];
 City.art.newyearWreath={box:[115,130,57,85],wallMounted:true,draw(g,o){
  g.save();wall(g,o);g.strokeStyle='#4a3d78';g.lineWidth=15;g.beginPath();g.ellipse(0,-12,27,28,0,0,Math.PI*2);g.stroke();
  for(let i=0;i<14;i++){const a=i*Math.PI/7;ellipse(g,Math.cos(a)*27,-12+Math.sin(a)*28,6,5,i%2?'#e9c970':'#cfd3e6');}
  star(g,0,-12,13);poly(g,[[-2,14],[-20,8],[-17,28],[0,21],[17,28],[20,8]],'#e47b86','#7b3f67',2);ellipse(g,0,19,5,5,'#f1d88e');g.restore();
 }};
 City.art.newyearGarland={box:[166,115,83,80],wallMounted:true,draw(g,o){
  g.save();wall(g,o);line(g,[[-67,-22],[-35,-9],[0,-4],[35,-9],[67,-22]],'#b8995a',4);
  for(let i=0;i<9;i++){const x=-64+i*16,y=-22+18*(1-(x/70)**2);
   if(i%2)star(g,x,y+8,7);else poly(g,[[x-6,y],[x+6,y],[x,y+17]],PARTY[(i/2)%PARTY.length|0],'#3d3563',1.5);}
  g.restore();
 }};
 City.art.newyearLights={box:[200,175,100,150],draw(g){
  for(const x of [-72,72]){line(g,[[x,0],[x,-133]],'#4d4670',7);star(g,x,-137,9);}
  line(g,[[-72,-125],[-36,-107],[0,-101],[36,-107],[72,-125]],'#3f3a62',3);
  for(let i=0;i<9;i++){const x=-64+i*16,y=-123+21*(1-(x/72)**2);line(g,[[x,y],[x,y+9]],'#3f3a62',2);ellipse(g,x,y+12,5,7,PARTY[i%PARTY.length]);ellipse(g,x-1.5,y+10,1.4,2,'#ffffffcc');}
 }};
 City.art.newyearLantern={box:[128,190,64,174],draw(g){
  ellipse(g,0,1,23,8,'#1b203a55');line(g,[[0,0],[0,-138],[26,-138],[26,-120]],'#47406a',8);line(g,[[-2,-1],[-2,-141],[25,-141]],'#9d8bc4',2);
  ellipse(g,26,-98,21,25,'#2d2a4d');ellipse(g,26,-98,17,21,'#cfe9ee');ellipse(g,26,-98,10,15,'#fff6c7');
  line(g,[[6,-120],[46,-120]],'#59507e',4);line(g,[[7,-76],[45,-76]],'#59507e',4);star(g,26,-134,8);
 }};
 City.art.newyearBalloons={box:[150,210,75,190],draw(g){
  ellipse(g,0,1,26,9,'#1b203a44');prism(g,.5,.5,14,'#756a9c','#5a5080','#443d66');
  for(const [x,h,c]of[[-24,150,PARTY[0]],[-9,175,PARTY[2]],[11,160,PARTY[1]],[26,140,PARTY[3]],[2,128,PARTY[4]]]){
   line(g,[[0,-14],[x,-h+20]],'#c8c2dc',1.5);ellipse(g,x,-h,13,17,c,'#3d3563',1.5);ellipse(g,x-4,-h-6,3.5,5,'#ffffffaa');poly(g,[[x-3,-h+16],[x+3,-h+16],[x,-h+21]],c,null);
  }
 }};
 City.art.newyearClock={box:[170,310,85,280],occludes:true,draw(g){
  ellipse(g,0,3,60,20,'#1b203a44');prism(g,1.3,1.3,36,'#8b84ad','#6a6290','#4d4673');
  prism(g,.7,.7,170,'#9e96c4','#6f6798','#51497a');line(g,[[-20,-36],[-20,-90]],'#b8995a',3);
  ellipse(g,0,-198,41,41,'#3c3563','#dcc07a',5);ellipse(g,0,-198,34,34,'#f5f1e4');
  for(let i=0;i<12;i++){const a=i*Math.PI/6;line(g,[[Math.sin(a)*27,-198-Math.cos(a)*27],[Math.sin(a)*31,-198-Math.cos(a)*31]],'#3c3563',i%3?2:3.5);}
  line(g,[[0,-198],[-5,-224]],'#2e2850',4);line(g,[[0,-198],[3,-229]],'#2e2850',3);ellipse(g,0,-198,3.5,3.5,'#c9a24e');
  star(g,0,-250,15);
 }};
 window.NewYear={
  sync(next,nextRolls,seasons){state=next;rolls=nextRolls||{};day=seasons?.find(s=>s.id==='newyear')?.day||0;},
  get source(){return source;},
  load(){if(source)return Promise.resolve();if(loading)return loading;
   if(window.__valhallaTestSprites){const c=document.createElement('canvas');c.width=768;c.height=480;const g=c.getContext('2d');g.fillStyle='#a682b2';for(let y=0;y<5;y++)for(let x=0;x<8;x++)g.fillRect(x*96+28,y*96+15,40,75);source={meta:{frame:[96,96],anchor:[48,90],clips:{idle:{fps:6,n:6,row:0},walk:{fps:10,n:8,row:1},attack:{fps:12,n:8,row:2},hurt:{fps:10,n:4,row:3},die:{fps:8,n:8,row:4}}},img:{starrocketeer:c}};return Promise.resolve();}
   loading=fetch('assets/newyear.txt').then(r=>r.json()).then(async meta=>{const img=new Image();img.src='assets/newyear_starrocketeer.png';await img.decode();source={meta,img:{starrocketeer:img}};}).catch(()=>{}).finally(()=>{loading=null;});return loading;
  },
  head(n,t,talk=false){return window.NpcArt?.head?.(n,t,talk)||{x:0,y:-98*(n.look?.scale||1),width:17*(n.look?.scale||1),collar:-58*(n.look?.scale||1)};},
  headTop(n,t=0){const head=this.head(n,t);return -head.y+40*head.width/17;},
  // Island villagers only (the calendar's New Year dresses nobody): a party hat and a gold bow tie.
  drawNpc(g,n,t,top,talk=false){
   const head=this.head(n,t,talk),k=head.width/17,hy=head.y;g.save();g.translate(head.x,0);
   poly(g,[[-9*k,head.collar-2*k],[0,head.collar+3*k],[-9*k,head.collar+8*k]],'#e0b84e','#7b6228',1.2);poly(g,[[9*k,head.collar-2*k],[0,head.collar+3*k],[9*k,head.collar+8*k]],'#e0b84e','#7b6228',1.2);ellipse(g,0,head.collar+3*k,3*k,3*k,'#e47b86');
   poly(g,[[-12*k,hy+2*k],[1*k,hy-36*k],[13*k,hy+2*k]],'#8a63b0','#3f2f66',1.5);
   line(g,[[-8*k,hy-7*k],[9*k,hy-9*k]],'#edc36e',3*k);line(g,[[-4*k,hy-19*k],[5*k,hy-20*k]],'#b4ece7',3*k);
   ellipse(g,-12*k,hy+2*k,3*k,3*k,'#edc36e');ellipse(g,13*k,hy+2*k,3*k,3*k,'#edc36e');star(g,1*k,hy-39*k,6*k);g.restore();
  },
  objects(zone){return state&&zone===state.zone?[{kind:'newyearLaunchpad',x:state.summonX,y:state.summonY,r:0}]:[];},
  drawFloor(g,zone,w2s){if(!state||zone!==state.zone)return;const[x,y]=w2s(state.x,state.y);g.save();g.strokeStyle=state.active?'#f3a5a6':'#c4b3e8';g.fillStyle='#bea5df20';g.lineWidth=3;g.beginPath();g.ellipse(x,y,state.radius*62.225,state.radius*31.112,0,0,Math.PI*2);g.fill();g.stroke();g.restore();},
  drawLabel(g,zone,w2s){if(!state||zone!==state.zone)return;const[x,y]=w2s(state.summonX,state.summonY,210);g.save();g.font='20px "Jua",sans-serif';g.textAlign='center';g.strokeStyle='#27243d';g.lineWidth=5;g.fillStyle='#fff0ba';
   const lines=[state.active?`The Starfire Rocketeer · Level ${state.level}`:'Five fighters · highest party level',rolls.newyear_hunt===day?'Daily mount roll used · resets at Stockholm midnight':'Daily Starflight Rocket chance: 5% per hero'];
   for(const[i,t]of lines.entries()){const text=window.Locale?.translate(t)||t;g.strokeText(text,x,y+i*25);g.fillText(text,x,y+i*25);}g.restore();
  },
  fireworksPlan:plan,
  drawFireworks(g,zone,hero,t,w,h,reduced){
   const bursts=plan(zone,hero,t,reduced,w,h);if(!bursts.length)return {bursts:0,rays:0};
   const rays=reduced?10:window.Prefs?.lowGraphics?12:24;let painted=0;
   g.save();g.globalCompositeOperation='source-over';g.lineCap='round';
   for(const b of bursts){
    const p=b.phase;
    if(!reduced&&p<.23){const y=b.y+(1-p/.23)*h*.19;g.globalAlpha=.5;line(g,[[b.x,y+15],[b.x,y]],b.color,2);continue;}
    const age=reduced?.45:(p-.23)/.77,fade=reduced?.32:Math.max(0,1-age)*.95,r=b.r*(.2+Math.sqrt(age)*1.45);
    g.globalAlpha=fade;
    for(let i=0;i<rays;i++){
     const a=i*Math.PI*2/rays,spread=1+(i%3)*.08,x=b.x+Math.cos(a)*r*spread,y=b.y+Math.sin(a)*r*.85*spread+age*age*22;
     line(g,[[b.x+Math.cos(a)*r*.72*spread,b.y+Math.sin(a)*r*.72*.85*spread+age*age*18],[x,y]],b.color,reduced?1.5:2.8);
     if(!reduced&&!window.Prefs?.lowGraphics){ellipse(g,x,y,1.6,1.6,'#fff1cb');}
    }
    painted++;
   }
   g.restore();return {bursts:painted,rays:painted*rays};
  }
 };
})();
