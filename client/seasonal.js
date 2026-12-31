'use strict';
// Cosmetic event state comes only from the authoritative snapshot calendar.
(() => {
  let events=[], claims={}, key='';
  const areas=[WORLD_MAP,...WORLD_MAP.zones];
  const hosts=new Set(['baker','city_bard','nacre_gardener','asterion_singer','hw_baker','gmi_host_halloween']);
  // GM Island: each village wears its own season all year, whatever the calendar says (`islandDecor` in the zone, client-only).
  const island=Math.max(0,areas.findIndex(z=>z.gmOnly)),towns=areas[island]?.gmIsland?.towns||[];
  const onIsland=()=>island>0&&(window.Field?.zone||0)===island;
  const townOf=(x,y)=>towns.reduce((a,b)=>Math.hypot(x-b.x,y-b.y)<Math.hypot(x-a.x,y-a.y)?b:a,towns[0]);
  const villageOf=n=>{const t=towns.length&&townOf(n.x,n.y);return t&&Math.hypot(n.x-t.x,n.y-t.y)<24?t.id:null;};
  const halloween=()=>events.some(e=>e.id==='halloween');
  const valentine=()=>events.some(e=>e.id==='valentine');
  const solstice=()=>events.some(e=>e.id==='solstice');
  const easter=()=>events.some(e=>e.id==='easter');
  const christmas=()=>events.some(e=>e.id==='christmas');
  const calendarEligible=n=>(halloween()||christmas()||easter()||solstice()||valentine()) && [0,4,9,17,24].includes(window.Field?.zone||0) && /* Skaldholm, Nacrehold, Asterion and Heartwood are cities from edge to edge (their decor already covers the whole zone); only Alderhaven sits inside a larger zone, so only zone 0 is limited to its city box. */ ((window.Field?.zone||0)!==0||[areas[0]?.city].some(h=>h&&n.x>=h.x0&&n.x<=h.x1&&n.y>=h.y0&&n.y<=h.y1)) && !n.travelStop && !['stone','scenery','mailbox'].includes(n.art) && n.id.indexOf('meetingstone')<0 && n.art!=='stone';
  // The season dressing an NPC wears: the island village it stands in, else the calendar's (valentine, solstice, easter, christmas, halloween).
  const seasonOf=n=>onIsland()?(!n.travelStop&&!['stone','scenery','mailbox'].includes(n.art)?villageOf(n):null):!calendarEligible(n)?null:valentine()?'valentine':solstice()?'solstice':easter()?'easter':christmas()?'christmas':'halloween';
  const eligible=n=>seasonOf(n)!==null;
  const dress={valentine:()=>window.Valentines,solstice:()=>window.Solstice,easter:()=>window.Easter,christmas:()=>window.Christmas,newyear:()=>window.NewYear};
  const line=(g,points,color,width=2)=>{g.strokeStyle=color;g.lineWidth=width;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();};
  const ellipse=(g,x,y,rx,ry,color)=>{g.fillStyle=color;g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fill();};
  City.art.festivalPumpkins={box:[132,110,66,96],draw(g,o){
    for(const [x,y,k] of [[-19,-8,.8],[17,0,1],[-1,12,.65]]){
      g.save();g.translate(x,y);g.scale(k,k);ellipse(g,0,-20,26,24,'#342132');
      ellipse(g,-11,-21,13,21,'#c45b24');ellipse(g,11,-21,13,21,'#dc7026');ellipse(g,0,-21,13,22,'#ef942f');
      line(g,[[0,-42],[3,-51],[7,-53]],'#5d6840',5);
      g.fillStyle='#ffe4a0';g.strokeStyle='#573220';g.lineWidth=2;
      for(const side of [-1,1]){g.beginPath();g.moveTo(side*7,-30);g.lineTo(side*14,-20);g.lineTo(side*4,-20);g.closePath();g.fill();g.stroke();}
      line(g,[[-13,-13],[-7,-8],[0,-12],[7,-8],[13,-13]],'#fff0af',3);g.restore();
    }
  }};
  City.art.festivalLantern={box:[128,190,64,174],draw(g){
    ellipse(g,0,1,23,8,'#2a24324d');line(g,[[0,0],[0,-138],[26,-138],[26,-120]],'#3a293c',9);
    line(g,[[-2,-1],[-2,-141],[25,-141]],'#b88f62',3);
    ellipse(g,26,-96,21,27,'#41233f');ellipse(g,26,-96,17,23,'#f3a443');ellipse(g,26,-96,10,20,'#ffdc80');
    line(g,[[6,-119],[46,-119],[41,-125],[11,-125],[6,-119]],'#49364b',4);line(g,[[7,-73],[45,-73]],'#49364b',4);
    for(const x of [17,35])line(g,[[x,-116],[x,-76]],'#bd753c',2);
  }};
  City.art.festivalBunting={box:[190,156,95,140],draw(g){
    for(const x of [-66,66]){line(g,[[x,0],[x,-120]],'#4b3241',7);ellipse(g,x,-124,7,7,'#f4b24f');}
    g.strokeStyle='#cfa470';g.lineWidth=3;g.beginPath();g.moveTo(-66,-113);g.quadraticCurveTo(0,-76,66,-113);g.stroke();
    for(let i=0;i<7;i++){
      const x=-52+i*17.3,y=-111+18*(1-(x/66)**2);g.fillStyle=i%2?'#8b5aaa':'#e88c36';g.strokeStyle='#3b293a';g.lineWidth=2;
      g.beginPath();g.moveTo(x-7,y);g.lineTo(x+7,y);g.lineTo(x,y+22);g.closePath();g.fill();g.stroke();
    }
    ellipse(g,-64,0,12,6,'#352336');ellipse(g,64,0,12,6,'#352336');
  }};
  City.art.festivalCandles={box:[116,120,58,103],draw(g,o){
    ellipse(g,0,0,36,13,'#3a283d66');for(const [x,h]of[[-22,40],[0,66],[23,47]]){
      g.fillStyle='#553849';g.fillRect(x-10,-h,20,h);g.fillStyle='#e3b67c';g.fillRect(x-7,-h+3,14,h-5);
      line(g,[[x-5,-h+4],[x-5,-h+14]],'#fff0b7',3);ellipse(g,x,-h-8,5,11,'#ec8131');ellipse(g,x,-h-8,2,6,'#fff1b1');
    }
  }};
  City.art.festivalWreath={box:[100,110,50,70],wallMounted:true,draw(g,o){
    g.save();if(o.z>0)g.transform(Math.sqrt(.8),Math.sqrt(.2),0,1,0,0);
    g.strokeStyle='#34243a';g.lineWidth=15;g.beginPath();g.ellipse(0,-12,25,26,0,0,Math.PI*2);g.stroke();
    for(let i=0;i<12;i++){const a=i*Math.PI/6;ellipse(g,Math.cos(a)*25,-12+Math.sin(a)*26,8,6,i%2?(o.color||'#9565a4'):'#c17b37');}
    ellipse(g,0,15,13,11,'#e49b37');line(g,[[-8,10],[0,20],[8,10]],'#3d2842',3);g.restore();
  }};
  City.art.festivalWeb={box:[145,165,72,105],wallMounted:true,draw(g,o){
    g.save();if(o.z>0)g.transform(Math.sqrt(.8),Math.sqrt(.2),0,1,0,0);
    const p=(a,r)=>[Math.cos(a)*r,Math.sin(a)*r*.8-14];g.strokeStyle='#e4dce4bb';g.lineWidth=2;
    for(let i=0;i<8;i++)line(g,[p(i*Math.PI/4,0),p(i*Math.PI/4,53)],'#e4dce4bb',2);
    for(const r of [16,31,47]){g.beginPath();for(let i=0;i<=8;i++){const q=p(i*Math.PI/4,r);i?g.lineTo(...q):g.moveTo(...q);}g.stroke();}
    ellipse(g,20,16,5,8,'#3b2446');for(let i=0;i<4;i++)for(const side of [-1,1])line(g,[[20+side*4,13+i*3],[20+side*11,7+i*6]],'#3b2446',2);g.restore();
  }};
  City.art.festivalScarecrow={box:[140,210,70,180],draw(g,o){
    line(g,[[0,0],[0,-142]],'#583c37',8);line(g,[[-39,-91],[39,-91]],'#66483c',6);
    g.fillStyle=o.color||'#86516b';g.strokeStyle='#33253c';g.lineWidth=3;g.beginPath();g.moveTo(-26,-100);g.lineTo(26,-100);g.lineTo(17,-48);g.lineTo(3,-56);g.lineTo(-10,-44);g.lineTo(-20,-57);g.closePath();g.fill();g.stroke();
    ellipse(g,0,-125,26,24,'#dc8131');line(g,[[-13,-130],[-7,-127],[-11,-123]],'#4a2d38',3);line(g,[[13,-130],[7,-127],[11,-123]],'#4a2d38',3);line(g,[[-12,-113],[0,-106],[12,-113]],'#fce7ab',4);
    ellipse(g,0,-147,34,6,'#3b264c');g.fillStyle='#523761';g.beginPath();g.moveTo(-22,-147);g.lineTo(-8,-178);g.lineTo(24,-147);g.closePath();g.fill();
    for(const side of [-1,1])for(let i=0;i<4;i++)line(g,[[side*36,-93+i*2],[side*(44+i),-102+i*5]],'#dfbc74',2);
  }};
  // Lamps and candles that glow at night. The public set is unchanged; the island adds every season's lamps (all year, so all lit).
  const GLOW=new Set(['festivalPumpkins','festivalLantern','festivalCandles','christmasTree','christmasGrandTree','christmasLantern','christmasCandles','christmasLights','easterLantern','easterCandles','easterLights','easterEgg','easterGrandEgg','solsticeLantern']);
  const ISLAND_GLOW=new Set([...GLOW,'valentineLantern','valentineCandles','solsticeLights','valentineLights','newyearLantern','newyearLights','newyearClock']);
  // Where each of them burns, for the night (daynight.js): sideways and up from its foot, colour, how far it reaches.
  const WARM=[255,190,104],candles=[[0,-70,...WARM,.72]],string=(r,g,b)=>[[-38,-108,r,g,b,.55],[38,-108,r,g,b,.55]];
  const BURNS={festivalPumpkins:[[-2,-32,255,146,44,.62]],festivalLantern:[[35,-112,255,158,62,.85]],festivalCandles:candles,christmasCandles:candles,easterCandles:candles,valentineCandles:candles,
    christmasTree:[[0,-62,255,206,120,.95],[0,-165,255,222,140,.72]],christmasGrandTree:[[0,-80,255,206,120,1.5],[0,-220,255,222,140,1.2]],christmasLights:string(255,214,170),easterLights:string(255,226,190),solsticeLights:string(255,222,130),valentineLights:string(255,170,180),newyearLights:string(214,220,255),
    christmasLantern:[[35,-112,...WARM,.85]],easterLantern:[[35,-118,255,208,132,.85]],solsticeLantern:[[35,-120,255,214,92,.95]],valentineLantern:[[35,-118,255,146,170,.85]],newyearLantern:[[35,-122,156,214,255,.85]],
    valentineHeart:[[0,-150,255,112,140,.6]],valentineGrandHeart:[[0,-150,255,112,140,1.2]],newyearClock:[[-22,-180,255,228,170,.7]]};let burning=[],burnsFor=null;
  window.Seasonal={
    lights(zone){const L=this.decor(zone),F=window.Festival?.objects(zone)||[],id=zone+key+L.length+F.length;if(id!==burnsFor){burnsFor=id;burning=[...L,...F].flatMap(o=>(BURNS[o.kind]||[]).map(([x,y,r,g,b,far])=>({kind:'festive',x:o.x,y:o.y,at:[x,y,r,g,b],far,body:.9})));}return burning;},
    update(next,nextClaims){const signature=JSON.stringify([next||[],nextClaims||{}]);if(signature===key)return;
      key=signature;events=next||[];claims=nextClaims||{};window.Quests?.seasonChanged();window.WorldMap?.seasonChanged();return true;},
    get active(){return events.length>0;},
    isActive(id){return events.some(e=>e.id===id);},
    questState(q){if(!q.season)return null;const event=events.find(e=>e.id===q.season);return !event?'inactive':claims[q.id]===(q.seasonCadence==='daily'?event.day:event.year)?'completed':'open';},
    onIsland,villageOf,
    decor(zone){return zone===island&&island>0?areas[zone].islandDecor||[]:![0,4,9,17,24].includes(zone)?[]:halloween()?areas[zone]?.seasonDecor||[]:christmas()?areas[zone]?.christmasDecor||[]:easter()?areas[zone]?.easterDecor||[]:solstice()?areas[zone]?.solsticeDecor||[]:valentine()?areas[zone]?.valentineDecor||[]:[];},
    hat(n){return eligible(n)&&hosts.has(n.id);},
    headTop(n,base){const s=seasonOf(n),m=s&&dress[s]?.();if(m)return Math.max(base,m.headTop?.(n)||base);
      const h=this.hat(n)&&window.NpcArt?.head?.(n,0),f=h&&window.Christmas?.fit?.(h);return f?Math.max(base,-f.hy+36*f.s):base+(this.hat(n)?28:0);},
    drawNpc(g,n,t,top,talk=false){
      const s=seasonOf(n);if(s===null)return;
      const m=dress[s]?.();if(m){m.drawNpc?.(g,n,t,top,talk);return;}
      if(s!=='halloween')return;
      const head=window.NpcArt?.head?.(n,t,talk);
      if(head){window.Festive.witch(g,head,hosts.has(n.id));return;}      // the bat bow at the collar, and the witch hat sunk onto the real head from the same socket Christmas uses
      const scale=n.look?.scale||1,pose=window.NpcArt?.frame(n,t),bob=pose?.clip==='walk'?Math.abs(Math.sin(pose.step*Math.PI/4))*1.4:0;
      g.save();g.lineJoin='round';const y=-top*.58;
      g.fillStyle='#3a244a';g.strokeStyle='#1f1b32';g.lineWidth=2;
      for(const side of [-1,1]){g.beginPath();g.moveTo(0,y);g.lineTo(side*16*scale,y-8*scale);g.lineTo(side*12*scale,y+7*scale);g.closePath();g.fill();g.stroke();}
      ellipse(g,0,y,5*scale,5*scale,'#f1a23c');
      if(hosts.has(n.id)){
        const hy=-top+7-bob;ellipse(g,0,hy,27*scale,6*scale,'#30223f');
        g.fillStyle='#654578';g.beginPath();g.moveTo(-17*scale,hy);g.lineTo(-6*scale,hy-33*scale);g.lineTo(20*scale,hy);g.closePath();g.fill();g.stroke();
        line(g,[[-13*scale,hy-7*scale],[14*scale,hy-7*scale]],'#eea547',5*scale);
      }
      g.restore();
    },
    glow(g,zone,w2s){const own=zone===island&&island>0;if(!this.active&&!own)return;g.save();g.globalCompositeOperation='screen';
      for(const o of this.decor(zone)){if(!(own?ISLAND_GLOW:GLOW).has(o.kind)||BURNS[o.kind]&&!window.Prefs?.lowGraphics)continue;const [x,y]=w2s(o.x,o.y,o.kind==='festivalLantern'?88:20);g.globalAlpha=.30;g.drawImage(Craft.puff([255,191,108]),x-64,y-36,128,72);}g.restore();}
  };
})();
