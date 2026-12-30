'use strict';
// Original canvas artwork, inspired by Prontera's stone plazas and timber houses.
(() => {
  const cache = new Map();
  // Scenery sprites are megabytes per zone and were never released. Each carries the "stay" it was last drawn in; Field calls
  // sweepSprites on every zone change, and a sprite not drawn during the last two stays gives its pixels back (redrawn on return).
  let spriteStay = 0;
  function sweepSprites() { spriteStay++; if (window.Field?.zone > 0) window.Plates?.sweep(); let n = 0; for (const [k, c] of cache) if (c.stay < spriteStay - 2) { c.width = 0; c.height = 0; cache.delete(k); n++; } return n; }
  const spriteInfo = () => { let px = 0; for (const c of cache.values()) px += c.width * c.height; return { sprites: cache.size, mb: Math.round(px * 4 / 1048576) }; };
  const area = () => window.Field?.zone > 0 ? WORLD_MAP.zones[Field.zone - 1] : WORLD_MAP;
  const iso = (x, y, z = 0) => [(x - y) * 44, (x + y) * 22 - z];
  // A zone has one hub (`city`) or several (`city` plus `camps`, like the Wyrdwood's Hollowmoot and Skuldwatch).
  const hubsOf = a => [a.city, ...(a.camps || [])].filter(Boolean);
  const inside = (x, y) => hubsOf(area()).some(city => x >= city.x0 && x <= city.x1 && y >= city.y0 && y <= city.y1);
  function poly(g, points, fill, stroke = '#54483e', line = 2) {
    g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
    g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = line; g.lineJoin = 'round'; g.stroke(); }
  }
  function line(g, points, color, width = 2) {
    g.beginPath(); points.forEach(([x,y],i) => i ? g.lineTo(x,y) : g.moveTo(x,y)); g.strokeStyle = color; g.lineWidth = width; g.stroke();
  }
  function ellipse(g,x,y,rx,ry,col,stroke) { g.beginPath(); g.ellipse(x,y,rx,ry,0,0,Math.PI*2); g.fillStyle=col; g.fill(); if(stroke){g.strokeStyle=stroke;g.lineWidth=2;g.stroke();} }
  function prism(g, w, d, h, top, left, right, z = 0) {
    const a=iso(-w/2,-d/2,z+h), b=iso(w/2,-d/2,z+h), c=iso(w/2,d/2,z+h), e=iso(-w/2,d/2,z+h);
    poly(g,[e,c,iso(w/2,d/2,z),iso(-w/2,d/2,z)],left);
    poly(g,[b,c,iso(w/2,d/2,z),iso(w/2,-d/2,z)],right);
    poly(g,[a,b,c,e],top);
  }
  // The same block laid in coursed stone (wilds.js); false when only the plain colours could be drawn.
  function block(g, w, d, h, top, left, right, z = 0, row = 15, wide = 30) {
    prism(g, w, d, h, top, left, right, z); const M = window.Wilds?.mat; if (!M) return false; const p = (x, y, k) => iso(x * w / 2, y * d / 2, z + k * h);
    M.ashlar(g, M.face(p(-1, 1, 1), p(1, 1, 1), p(1, 1, 0), p(-1, 1, 0)), left, row, wide); M.ashlar(g, M.face(p(1, 1, 1), p(1, -1, 1), p(1, -1, 0), p(1, 1, 0)), right, row, wide); M.ashlar(g, M.face(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)), top, 12, wide); return true;
  }
  function text(g, value, x, y, size=17, color='#fff2d5') {
    g.font=`${size}px "Jua", sans-serif`; g.textAlign='center'; g.lineWidth=4; g.strokeStyle='#463d36';g.strokeText(value,x,y);g.fillStyle=color;g.fillText(value,x,y);
  }
  function stoneTile(g, px, py, x, y) {
    const city = area().city; if (!city) return false;
    if (Field.zone > 0 && (Field.zoneTheme === 'city' || Field.zoneTheme === 'nacre' || Field.zoneTheme === 'asterion')) return false;     // zone roads are painted by field.js
    const inCity=inside(x+.5,y+.5), sh=(city && area().shape ? area().shape.offset : [0,0]), road=!Field.zone && y>=69+sh[1] && y<city.y0 && Math.abs(x+.5-36-sh[0])<1.6;
    if (!inCity && !road) return false;
    if (Field.zone > 0) {
      if (Field.zoneTheme === 'worldtree') {
        if (Math.hypot(x+.5-city.plaza.x,y+.5-city.plaza.y)>=city.radius+1) return false;
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],
          (x+y)&1?'#a98553':'#bd9c63','#406b4e',1.3);
        line(g,[[px-24,py+16],[px+23,py+30]],'rgba(80,55,34,.3)',1.3);
        return true;
      }
      if (Field.zoneTheme === 'heartwood') {
        const ring=Math.hypot(x+.5-48,y+.5-48);
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],
          `hsl(${34+ring*.12}, 35%, ${45+((x*7+y*13)%8)}%)`,'rgba(71,48,35,.4)',.8);
        if (Math.abs(ring%8-4)<.8) line(g,[[px-27,py+20],[px+28,py+23]],'rgba(246,211,138,.3)',2);
        return true;
      }
      if (Field.zoneTheme === 'tanglecrown') {
        if (Math.hypot(x+.5-city.plaza.x,y+.5-city.plaza.y)>=city.radius) return false;
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],
          (x+y)&1?'#bb9862':'#d0ad73','#705d3f',1.2);
        return true;
      }
      if (Field.zoneTheme === 'yearwheel') {
        if (Math.hypot(x+.5-city.plaza.x,y+.5-city.plaza.y)>=city.radius) return false;
        const yc=Field.yearCentre||[200,200],season=(x<yc[0]?(y<yc[1]?3:0):(y<yc[1]?2:1));
        const colors=[['#b9ddae','#d6efbd','#f3b5cf'],['#efd89d','#ffe8ae','#edab61'],['#dba070','#efc583','#bd684b'],['#b9dce7','#e5f4f4','#8ec6dc']][season];
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],colors[(x+y)%2],colors[2],1.3);
        if((x*5+y*7)%6===0)ellipse(g,px,py+21,2.8,2.8,colors[2]);
        return true;
      }
      if (Field.zoneTheme === 'cairnspine') {
        if (Math.hypot(x+.5-city.plaza.x,y+.5-city.plaza.y)>=city.radius) return false;
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],(x+y)&1?'#aa9a80':'#c1ac89','#5b5960',1.2);return true;
      }
      if (Field.zoneTheme === 'frostwake') {
        if (Math.hypot(x+.5-city.plaza.x,y+.5-city.plaza.y)>=city.radius) return false;
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],(x+y)&1?'#a9d6e2':'#c9e8ee','#5e9bb5',1.2);
        if((x+y)%3===0)ellipse(g,px,py+22,2,2,'#e9faf7');return true;
      }
      if (Field.zoneTheme === 'lapiserg') {
        if (Math.hypot(x+.5-city.plaza.x,y+.5-city.plaza.y)>=city.radius) return false;
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],
          (x+y)&1?'#e6c184':'#f0d39c','#71aaa8',1.2);
        if ((x+y)%3===0) ellipse(g,px,py+22,2,2,'#72b9b6');
        return true;
      }
      if (Field.zoneTheme === 'ribbonwild') {
        // The market sits in painted lawns; only its central dance square is paved.
        if (Math.hypot(x+.5-city.plaza.x,y+.5-city.plaza.y)>=city.radius) return false;
        const colors=['#f4bdd0','#f9dea0','#a7e5df','#d2baf0'];
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],
          colors[(Math.floor(x/2)+Math.floor(y/2)+16)%4],'#fff0cb',.9);
        return true;
      }
      if (Field.zoneTheme === 'sunward') {
        // Millbridge is a village in a meadow: keep the grass and orchard
        // underfoot, with a small pale stone circle around the common.
        if (Math.hypot(x+.5-city.plaza.x,y+.5-city.plaza.y)>=city.radius) return false;
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],
          `hsl(42, 29%, ${66+(x*17+y*31)%8}%)`,'#b09d76',.6);
        return true;
      }
      if (Field.zoneTheme === 'fen' || Field.zoneTheme === 'wyrd') {      // Lanternmere, Hollowmoot and Skuldwatch stand on timber decking
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],`hsl(${26+(x*7+y*3)%5}, 30%, ${27+(x*17+y*31)%7}%)`,'#3a2818',.6);
        for(const t of [.33,.66]){g.strokeStyle='rgba(20,12,6,.5)';g.lineWidth=1.4;g.beginPath();g.moveTo(px+t*44,py+t*22);g.lineTo(px-44+t*44,py+22+t*22);g.stroke();}
        return true;
      }
      if (Field.zoneTheme === 'deep') {                                   // Keelhaven: the bleached, weed-furred decks of overturned longships
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],`hsl(${24+(x*7+y*3)%6}, 16%, ${33+(x*17+y*31)%7}%)`,'#1c3640',.7);
        for(const t of [.33,.66]){g.strokeStyle='rgba(8,24,30,.55)';g.lineWidth=1.4;g.beginPath();g.moveTo(px+t*44,py+t*22);g.lineTo(px-44+t*44,py+22+t*22);g.stroke();}
        if(((x*5+y*11)%9)===0){poly(g,[[px,py+14],[px+9,py+22],[px,py+30],[px-9,py+22]],'rgba(60,150,120,.35)',null);}
        return true;
      }
      if (Field.zoneTheme === 'sky') {                                    // Heimdall's Perch: pale cloud-marble flags
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],`hsl(${228+(x*7+y*3)%9}, 30%, ${80+(x*17+y*31)%8}%)`,'#a9b3d6',.7);
        if(((x*5+y*11)%7)===0){poly(g,[[px,py+13],[px+11,py+22],[px,py+31],[px-11,py+22]],`hsl(${(x*40+y*70)%360}, 70%, 84%)`,null);}
        return true;
      }
      if (Field.zoneTheme === 'astral') {
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],`hsl(${207+(x*7+y*3)%12}, 24%, ${49+(x*17+y*31)%8}%)`,'#66758f',.8);
        if (((x*7+y*13)%6)===0) {g.strokeStyle='rgba(188,242,249,.65)';g.lineWidth=1.4;g.beginPath();g.moveTo(px-7,py+22);g.lineTo(px,py+15);g.lineTo(px+7,py+22);g.moveTo(px,py+15);g.lineTo(px,py+30);g.stroke();}
        return true;
      }
      if (Field.zoneTheme === 'prismwaste') {
        poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],`hsl(${32+(x*7+y*3)%8}, 28%, ${62+(x*17+y*31)%7}%)`,'#9a8290',.8);
        if (((x*7+y*13)%7)===0) {g.strokeStyle='rgba(255,245,220,.65)';g.lineWidth=1.4;g.beginPath();g.moveTo(px-8,py+22);g.lineTo(px,py+16);g.lineTo(px+8,py+22);g.stroke();}
        return true;
      }
      Field.zoneTheme === 'frost' ? poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],`hsl(210, 20%, ${52+(x*17+y*31)%7}%)`,'#6f8399',.6) : poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],`hsl(22, 14%, ${25+(x*17+y*31)%6}%)`,'#51413c',.6);
      return true;
    }
    // Greenmeadow's hamlets stand on the region's own ground; only Alderhaven is paved.
    if (Field.zone===0 && !(x>=WORLD_MAP.city.x0 && x<=WORLD_MAP.city.x1 && y>=WORLD_MAP.city.y0 && y<=WORLD_MAP.city.y1)) return false;
    const garden=inCity && Math.abs(x+.5-36)>7 && (y<78 || y>88);
    if(garden) { poly(g,[[px,py],[px+44,py+22],[px,py+44],[px-44,py+22]],'#779969',null);return true; }
    const plaza=Math.hypot(x+.5-city.plaza.x,y+.5-city.plaza.y)<city.radius;
    for(let a=0;a<4;a++) for(let b=0;b<4;b++) {
      const p=iso(a/4,b/4), tone=((x*17+y*31+a*7+b*13)%9);
      const color=plaza?`hsl(40, 22%, ${72+tone}%)`:`hsl(38, 13%, ${62+tone}%)`;
      poly(g,[[px+p[0],py+p[1]],[px+p[0]+11,py+p[1]+5.5],[px+p[0],py+p[1]+11],[px+p[0]-11,py+p[1]+5.5]],color,'#aa9f8b',.65);
    }
    return true;
  }
  // Windows: whoever paints one says where its glass is, and the list stays with the building's picture. At night those panes are lit, behind
  // whatever stands in front of the house, and daynight.js lets their light fall on the wall and the ground.
  let panes=null;
  function pane(g,pts){if(!panes)return;const T=g.getTransform(),[ox,oy]=panes.at;panes.push(pts.map(([x,y])=>[(T.a*x+T.c*y+T.e)/2-ox,(T.b*x+T.d*y+T.f)/2-oy]));}
  const glowing=[];
  function lightPanes(g,o,sx,sy,list){
    const n=window.DayNight?.nightMix||0;if(n<.04)return;const W=o.width||3.6,D=o.depth||3.5;
    list.forEach((q,i)=>{
      const r=((Math.imul(Math.round(o.x*8)+i*7,374761393)^Math.imul(Math.round(o.y*8)+i*3,668265263))>>>0)%1000/1000;if(r>.74)return;      // someone sleeps, someone sits up
      const p=q.map(([x,y])=>[x+sx,y+sy]),top=Math.min(...p.map(v=>v[1])),low=Math.max(...p.map(v=>v[1])),cx=(p[0][0]+p[2][0])/2,cy=(p[0][1]+p[2][1])/2,k=n*(.80+.20*r),G=g.createLinearGradient(0,top,0,low);
      G.addColorStop(0,'#ffd88a');G.addColorStop(.55,'#ffe9b4');G.addColorStop(1,'#f4a848');g.save();g.globalAlpha*=k;g.beginPath();p.forEach((v,j)=>j?g.lineTo(...v):g.moveTo(...v));g.closePath();g.fillStyle=G;g.fill();
      const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];g.strokeStyle='#6a4526';g.lineWidth=2;g.beginPath();g.moveTo(...mid(p[0],p[1]));g.lineTo(...mid(p[3],p[2]));g.moveTo(...mid(p[0],p[3]));g.lineTo(...mid(p[1],p[2]));g.stroke();g.lineWidth=2.4;g.strokeStyle='#4a2f1c';g.beginPath();p.forEach((v,j)=>j?g.lineTo(...v):g.moveTo(...v));g.closePath();g.stroke();g.restore();
      const front=(p[1][1]-p[0][1])*(p[1][0]-p[0][0])>0,x=cx-sx,y=cy-sy,z=front?x/2+22*D-y:22*W-x/2-y;glowing.push({x:cx,y:cy,gx:cx+(front?-34:34),gy:cy+Math.max(20,Math.min(150,z))+17,k});
    });
  }
  // Every household has built to its own taste: the timber's age, the wash on the plaster, a stone ground floor, how the frame is braced, shutters,
  // door, chimney and what grows or stands by the wall. It follows from size and roof, so it costs no picture more than before.
  function manner(o){
    let q=2166136261;for(const c of [o.width,o.depth,o.color,o.v||0,o.big?1:0].join('|'))q=Math.imul(q^c.charCodeAt(0),16777619)>>>0;const pick=(a)=>{q=Math.imul(q^q>>>15,2246822519)>>>0;q=(q^q>>>13)>>>0;return a[q%a.length];};
    return {tim:pick(['#76533d','#5f4636','#8b6b4c','#4f3d35','#6b5647']),wall:pick(['#efdfbb','#ead3a4','#e7dfd0','#dcdcc6','#ebd0b8','#e2d8c4']),stone:o.kind==='chapel'||pick([0,0,1,0,1]),brace:pick([0,1,2,3]),shut:pick(['#74906f','#5f7f97','#96504a','#b1894c','#5a6e50','#6f6080']),
      door:pick(['#7d5238','#4f6b5c','#74403a','#4a617a','#5c4b3d']),stack:pick([[-.9,-.5],[.95,-.55],[-.2,-.7]]),brick:pick(['#a5745a','#9c9488','#8c6a5a']),by:o.kind==='chapel'?0:pick([1,2,3,4,0]),attic:o.kind!=='chapel'&&pick([1,0,1]),rock:pick(['#a59a88','#9a9a96','#ab9a80'])};
  }
  const leafy=(g,x,y,r,seed,tones=['#33502f','#4b6d3a','#6c9048','#93b25c'])=>{const R=Flora.rngf(seed);for(let k=0;k<4;k++)for(let i=0;i<r*(5-k)*.55;i++){const a=R()*6.283,q=Math.sqrt(R())*r,s=1.4+R()*2.1;g.fillStyle=tones[k];g.beginPath();g.ellipse(x+Math.cos(a)*q*(1-k*.08)-k*.8,y+Math.sin(a)*q*.9*(1-k*.08)-k*1.1,s*1.25,s*.8,R()*3,0,6.283);g.fill();}};
  function building(g,o,live=false) {
    const w=o.width,d=o.depth,h=o.kind==='chapel'?150:o.big?140:117, roof=o.color;
    ellipse(g,12,35,135,42,'#37362833');
    const M=window.Wilds?.mat,K=manner(o),mix=(a,c,t)=>Wilds.mix(a,c,t);prism(g,w+.25,d+.25,12,'#c9beb0','#a89b8b','#918879');
    prism(g,w,d,h,'#e8dbb9','#efdfbb','#ccbfa2',12);
    if(M){const q=.125;M.ashlar(g,M.face(iso(-w/2-q,d/2+q,12),iso(w/2+q,d/2+q,12),iso(w/2+q,d/2+q,0),iso(-w/2-q,d/2+q,0)),'#a89b8b',12,22);M.ashlar(g,M.face(iso(w/2+q,d/2+q,12),iso(w/2+q,-d/2-q,12),iso(w/2+q,-d/2-q,0),iso(w/2+q,d/2+q,0)),'#8b8072',12,22);
      M.plaster(g,M.face(iso(-w/2,d/2,h+12),iso(w/2,d/2,h+12),iso(w/2,d/2,12),iso(-w/2,d/2,12)),K.wall);M.plaster(g,M.face(iso(w/2,d/2,h+12),iso(w/2,-d/2,h+12),iso(w/2,-d/2,12),iso(w/2,d/2,12)),mix(K.wall,'#4a3c44',.20));
      if(K.stone){M.ashlar(g,M.face(iso(-w/2,d/2,69),iso(w/2,d/2,69),iso(w/2,d/2,12),iso(-w/2,d/2,12)),K.rock,12,24);M.ashlar(g,M.face(iso(w/2,d/2,69),iso(w/2,-d/2,69),iso(w/2,-d/2,12),iso(w/2,d/2,12)),mix(K.rock,'#3a3440',.26),12,24);}}
    // Timber frames on the two street-facing walls.
    for (const side of ['x','y']) {
      const point=(t,z)=>side==='x'?iso(t,d/2,z):iso(w/2,t,z);
      const half=side==='x'?w/2:d/2;
      const tim=(a,b,c,q)=>M?M.beam(g,a,b,q+.5,side==='x'?c:Wilds.mix(c,'#2a1c18',.22)):line(g,[a,b],c,q);
      const pale=M?mix(K.tim,'#d9a878',.20):'#8a6243',low=M&&K.stone;
      if(!M||K.brace===0){tim(point(-half,72),point(-.1,h+5),pale,4);tim(point(.1,h+5),point(half,72),pale,4);}
      else if(K.brace===1){for(const t of [-half,0])tim(point(t+.08,70),point(t+.42,h+6),pale,4.5);for(const t of [0,half])tim(point(t-.08,70),point(t-.42,h+6),pale,4.5);if(!low)for(const [u,v] of [[-half,-half*.5],[half*.5,half]]){tim(point(u+.06,27),point(v,67),pale,4);tim(point(v,27),point(u+.06,67),pale,4);}}
      else if(K.brace===2){const n=Math.max(4,Math.round(half*3.1));for(let i=1;i<n;i++){const t=-half+i*2*half/n;if(Math.abs(Math.abs(t)-.9)>.56||half>2.5)tim(point(t,h-22),point(t,h+8),pale,3.6);if(!low&&(side==='y'||Math.abs(t)>.62))tim(point(t,26),point(t,68),pale,3.6);}}
      else{for(const t of [-half,half]){const e=t<0?1:-1;tim(point(t,h-26),point(t+e*.62,h+7),pale,5);if(!low)tim(point(t,58),point(t+e*.50,26),pale,5);}}
      for(const z of low?[69,h+8]:[25,69,h+8])tim(point(-half,z),point(half,z),M?K.tim:'#76533d',7);
      for(const t of [-half,0,half])tim(point(t,low?70:13),point(t,h+12),M?K.tim:'#76533d',7);
      // Inset windows with glowing panes and wooden shutters (a wide wall gets one every 2.2 tiles).
      const span=side==='x'?w:d, windows=span>5?Array.from({length:Math.floor(span/2.2)},(_,i)=>(i-(Math.floor(span/2.2)-1)/2)*2.2):[-.9,.9];
      for(const t of windows) {
        const z=94, span=.33;
        poly(g,[point(t-span,z+19),point(t+span,z+19),point(t+span,z-16),point(t-span,z-16)],'#537787','#795638',3);
        if(M){const p0=point(t-span,z+19),p1=point(t+span,z-16),G=g.createLinearGradient(p0[0],p0[1],p1[0],p1[1]);G.addColorStop(0,'#8fb2bd');G.addColorStop(.38,'#4f7384');G.addColorStop(.40,'#3a5868');G.addColorStop(1,'#2c4350');poly(g,[point(t-span,z+19),point(t+span,z+19),point(t+span,z-16),point(t-span,z-16)],G,'#5a3d2b',3);poly(g,[point(t-span-.05,z-17),point(t+span+.05,z-17),point(t+span+.05,z-21),point(t-span-.05,z-21)],'#a78a68','#5a3d2b',1);}
        pane(g,[point(t-span,z+19),point(t+span,z+19),point(t+span,z-16),point(t-span,z-16)]);line(g,[point(t,z+19),point(t,z-16)],'#e8d4a0',2);line(g,[point(t-span,z),point(t+span,z)],'#e8d4a0',2);
        for(const edge of [-1,1])poly(g,[point(t+edge*.38,z+21),point(t+edge*.55,z+21),point(t+edge*.55,z-18),point(t+edge*.38,z-18)],'#7e967a');
        if(M)for(const edge of [-1,1]){const a=Math.min(edge*.38,edge*.55),b=Math.max(edge*.38,edge*.55);M.boards(g,M.face(point(t+a,z+21),point(t+b,z+21),point(t+b,z-18),point(t+a,z-18)),side==='x'?K.shut:mix(K.shut,'#241c28',.24),3,true);}
        if(M&&K.by===1){const f=side==='x'?1:.8,q=(u,v)=>{const p=point(t+u,z+v);return side==='x'?[p[0]-5,p[1]+3]:[p[0]+5,p[1]+3];};M.boards(g,M.face(q(-.36,-19),q(.36,-19),q(.36,-29),q(-.36,-29)),mix(K.tim,'#1c1418',1-f),2);const T=o.width*7+(side==='x'?0:5)+t*3|0;for(let k=0;k<5;k++){const [x,y]=q(-.30+k*.15,-17);leafy(g,x,y-1,4.6,T*31+k*7+91);for(let m=0;m<3;m++)ellipse(g,x-3+m*3,y-4-((m+k)%2)*2.6,1.7,1.5,[['#e8708a','#f7c0cb'],['#f0c04e','#fbe39a'],['#e9e4f2','#b79fd8']][((T%3)+3)%3][(m+k)%2]);}}
      }
    }
    // Street door, lintel and stoop.
    const door=t=>iso(t,d/2+.02,0);
    const DH=90,DW=.36;poly(g,[door(-DW),door(DW),iso(DW,d/2+.02,DH),iso(-DW,d/2+.02,DH)],'#77513b','#4f3c30',3);
    if(M){M.boards(g,M.face(iso(-DW,d/2+.02,DH),door(DW).map((q,i)=>i?q-DH:q),door(DW),door(-DW)),K.door,5,true);for(const z of [18,72]){line(g,[iso(-DW+.02,d/2+.04,z),iso(.14,d/2+.04,z)],'#2c2624',4);line(g,[iso(-DW+.02,d/2+.04,z+1),iso(.14,d/2+.04,z+1)],'#6d6762',1);}for(const s of [-1,1])M.beam(g,iso(s*(DW+.05),d/2+.03,0),iso(s*(DW+.05),d/2+.03,DH+3),6,mix(K.tim,'#241812',.12));M.beam(g,iso(-DW-.10,d/2+.03,DH+4),iso(DW+.10,d/2+.03,DH+4),8,K.tim);}else line(g,[iso(-.3,d/2+.04,8),iso(-.3,d/2+.04,53)],'#a77b4d',2);
    const knob=iso(.22,d/2+.05,40);ellipse(g,...knob,3,3,'#eacb75');
    g.save();g.translate(...iso(0,d/2+.25));prism(g,1.25,.5,8,'#e2d4ba','#bcac93','#a59b89');g.restore();
    // Tall gabled roof. The ridge runs in the x direction.
    const rw=w+.65,rd=d+.65,rise=o.kind==='chapel'?90:o.big?88:69;
    const a=iso(-rw/2,-rd/2,h+12),b=iso(rw/2,-rd/2,h+12),c=iso(rw/2,rd/2,h+12),e=iso(-rw/2,rd/2,h+12);
    const r0=iso(-rw/2,0,h+12+rise),r1=iso(rw/2,0,h+12+rise);
    poly(g,[b,c,r1],'#ddcbb0','#6a5042',3);
    poly(g,[a,b,r1,r0],roof,'#6a5042',3);poly(g,[r0,r1,c,e],roof,'#6a5042',3);
    if(M){(K.brace===3?M.boards(g,M.face(r1,r1,b,c),mix(K.tim,'#c9a077',.18),9,true):M.plaster(g,M.face(r1,r1,b,c),mix(K.wall,'#4a3c44',.13)));M.beam(g,c,r1,7,mix(K.tim,'#20140e',.10));M.beam(g,b,r1,7,mix(K.tim,'#20140e',.26));if(K.brace!==3&&!K.attic)M.beam(g,iso(rw/2,0,h+12),r1,5,mix(K.tim,'#20140e',.16));
      if(K.attic){const Z=h+12+rise*.36,ring=(a,b)=>Array.from({length:18},(_,i)=>{const t=i/18*Math.PI*2;return iso(rw/2+.01,Math.cos(t)*a,Z+Math.sin(t)*b);});poly(g,ring(.30,15.5),mix(K.tim,'#20140e',.10),'#33231c',1.2);poly(g,ring(.22,11.2),'#3d5a69','#2b1f1a',1);poly(g,[iso(rw/2+.01,-.14,Z+7),iso(rw/2+.01,.04,Z+10),iso(rw/2+.01,.15,Z+3),iso(rw/2+.01,-.03,Z)],'#7f9fab');pane(g,[iso(rw/2,.16,Z+8),iso(rw/2,-.16,Z+8),iso(rw/2,-.16,Z-8),iso(rw/2,.16,Z-8)]);line(g,[iso(rw/2+.01,0,Z+11),iso(rw/2+.01,0,Z-11)],'#d8c49a',1.8);line(g,[iso(rw/2+.01,.22,Z),iso(rw/2+.01,-.22,Z)],'#d8c49a',1.8);}M.tiles(g,M.face(r0,r1,b,a),Wilds.mix(roof.length===7?roof:'#7a6a60','#20242e',.16));M.tiles(g,M.face(r0,r1,c,e),roof);line(g,[e,c],'rgba(40,26,24,.75)',2.5);}
    // Rows of individually staggered terracotta/slate shingles.
    else for(let row=1;row<8;row++) {
      const t=row/8;
      line(g,[iso(-rw/2,rd/2*t,h+12+rise*(1-t)),iso(rw/2,rd/2*t,h+12+rise*(1-t))],'#f4d3b855',1.4);
      for(let col=0;col<10;col++) {
        const x=-rw/2+(col+(row%2)*.5)*rw/10;
        line(g,[iso(x,rd/2*(t-.12),h+12+rise*(1-t+.12)),iso(x,rd/2*t,h+12+rise*(1-t))],'#573d3844',1);
      }
    }
    if(M){const n=Math.max(5,Math.round(rw*3.2));for(let i=n-1;i>=0;i--){const p=[r0[0]+(r1[0]-r0[0])*(i+.5)/n,r0[1]+(r1[1]-r0[1])*(i+.5)/n];g.save();g.translate(p[0],p[1]);g.rotate(Math.atan2(r1[1]-r0[1],r1[0]-r0[0]));const L=Math.hypot(r1[0]-r0[0],r1[1]-r0[1])/n;g.beginPath();g.ellipse(0,0,L*.56,5,0,0,Math.PI*2);g.fillStyle=Wilds.mix(roof.length===7?roof:'#7a6a60',i%3?'#fff0d8':'#d8b48c',.20+(i*7%5)*.04);g.fill();g.strokeStyle='rgba(40,26,26,.55)';g.lineWidth=1.2;g.stroke();g.restore();}}else line(g,[r0,r1],'#eacbaa',5);
    // Chimney and guild pennant.
    g.save();const chimney=iso(M?K.stack[0]*Math.min(1,w/3):-.9,M?K.stack[1]:-.5,h+50);g.translate(...chimney);prism(g,.4,.4,58,'#d8bc9a','#a2866c','#796b5b');if(M){M.ashlar(g,M.face(iso(-.2,.2,58),iso(.2,.2,58),iso(.2,.2,0),iso(-.2,.2,0)),K.brick,6,9);M.ashlar(g,M.face(iso(.2,.2,58),iso(.2,-.2,58),iso(.2,-.2,0),iso(.2,.2,0)),mix(K.brick,'#2a1c22',.28),6,9);prism(g,.5,.5,6,'#4a4240','#8d7f72','#6b6058',58);}g.restore();
    if(o.kind==='chapel') {
      g.save();g.translate(...iso(.6,0,h+rise+12));prism(g,.65,.65,62,'#aeb9bd','#d9d4c1','#aaa99e');
      poly(g,[[-35,-77],[0,-118],[35,-77],[0,-59]],roof);line(g,[[0,-118],[0,-142]],'#d5b56d',5);line(g,[[-11,-134],[11,-134]],'#d5b56d',4);g.restore();
    } else if(!M||K.by===0) {
      const [bx,by]=iso(w/2+.04,-.7,h+6);line(g,[[bx,by],[bx,by+56]],'#574b3c',3);poly(g,[[bx,by+7],[bx+22,by+12],[bx+20,by+41],[bx+10,by+35],[bx,by+40]],'#d7b15f');
    }
    if(M&&K.by===2){      // ivy, from a root at the corner up under the eaves
      const R=Flora.rngf(w*97+d*31|0);for(let i=0;i<64;i++){const u=i/64,s=(1-u)*.15+.12+Math.sin(u*3.1)*.34,on=i%2,t=R()*s*1.9,z=14+u*(h-16)*(.8+R()*.2),p=on?iso(w/2-t,d/2+.03,z):iso(w/2+.03,d/2-t,z);leafy(g,p[0],p[1],5.5+R()*4,i*77+(w*10|0),on?undefined:['#263f2a','#38552f','#50713a','#6f8e48']);}
    }
    if(M&&K.by===3){      // firewood under the eaves
      const T=(a,z)=>iso(w/2+.30,a,z),a0=-d/2+.25,a1=Math.min(-.02,d/2-.6);poly(g,[iso(w/2+.02,a0,0),iso(w/2+.02,a1,0),T(a1+.02,0),T(a0,0)],'rgba(28,24,30,.35)');const R=Flora.rngf(d*53|0);for(let r=0;r<5;r++)for(let c=0,n=Math.floor((a1-a0)/.135)-(r%2);c<n;c++){const [x,y]=T(a0+.07+(c+(r%2)*.5)*.135,5+r*7.4),k=3.3+R()*.8;ellipse(g,x,y,k+.8,k+1.4,'#3b2a20');ellipse(g,x,y,k,k+.5,['#c39a68','#b38956','#d0ab79'][R()*3|0]);ellipse(g,x+.3,y+.2,k*.45,k*.55,'#9a7144');}M.boards(g,M.face(iso(w/2+.02,a0-.05,52),iso(w/2+.02,a1+.08,52),iso(w/2+.42,a1+.08,44),iso(w/2+.42,a0-.05,44)),mix(K.tim,'#8f8578',.3),4);
    }
    if(M&&K.by===4){      // a barrel for rain and a bench along the wall
      const q=iso(w/2+.32,d/2-.35),G=g.createLinearGradient(q[0]-12,0,q[0]+12,0);G.addColorStop(0,'#9a7350');G.addColorStop(.4,'#7a5638');G.addColorStop(1,'#442f22');ellipse(g,q[0]+5,q[1]+3,17,7,'rgba(28,24,30,.35)');g.beginPath();g.moveTo(q[0]-10,q[1]-30);g.quadraticCurveTo(q[0]-14,q[1]-14,q[0]-10,q[1]+1);g.ellipse(q[0],q[1]+1,10,4.6,0,Math.PI,0,true);g.quadraticCurveTo(q[0]+14,q[1]-14,q[0]+10,q[1]-30);g.closePath();g.fillStyle=G;g.fill();g.strokeStyle='#2c2019';g.lineWidth=1.2;g.stroke();for(const y of [-23,-6]){g.beginPath();g.ellipse(q[0],q[1]+y,12.6,4.8,0,Math.PI,0,true);g.strokeStyle='#4d4a4c';g.lineWidth=2.6;g.stroke();}ellipse(g,q[0],q[1]-30,10,4.4,'#5a4230');ellipse(g,q[0],q[1]-29.6,8.2,3.3,'#47697a');ellipse(g,q[0]-2,q[1]-30.2,3.4,1.1,'#a9c6cf');
      const S=(t,k,z)=>iso(w/2+.12+k,t,z),a0=-d/2+.35,a1=-.05;for(const t of [a0+.12,a1-.12])poly(g,[S(t,.26,15),S(t+.07,.26,15),S(t+.07,.26,0),S(t,.26,0)],'#4a3528');M.boards(g,M.face(S(a0,0,17),S(a1,0,17),S(a1,.30,17),S(a0,.30,17)),mix(K.tim,'#b99a78',.3),2);poly(g,[S(a0,.30,17),S(a1,.30,17),S(a1,.30,13),S(a0,.30,13)],mix(K.tim,'#201612',.3));
    }
    if(!live)signBoard(g,o,0,0);
    // Pots of flowers on the doorstep.
    for(const side of [-1,1]) {const [x,y]=iso(side*1.3,d/2+.15);if(window.Flora&&window.Wilds){ellipse(g,x+2,y+12,11,4,'#1d1a2030');const G=g.createLinearGradient(x-8,0,x+8,0);G.addColorStop(0,'#c98a68');G.addColorStop(.5,'#a7654a');G.addColorStop(1,'#6d3f32');poly(g,[[x-8,y-3],[x+8,y-3],[x+5.5,y+12],[x-5.5,y+12]],G,'#4a2c24',1);poly(g,[[x-9.5,y-6],[x+9.5,y-6],[x+9,y-1],[x-9,y-1]],G,'#4a2c24',1);for(let k=0;k<3;k++){const p=Flora.sprig('flowers',((side+1)*3+k*5+(w*7|0))%12);g.drawImage(p.c,x-6+k*6+p.x*.5,y-4+(k%2)*2+p.y*.5,p.w*.5,p.h*.5);}continue;}poly(g,[[x-8,y-3],[x+8,y-3],[x+5,y+12],[x-5,y+12]],'#ad7054');ellipse(g,x,y-7,15,9,'#5b8850');for(let k=0;k<4;k++)ellipse(g,x-9+k*6,y-11-(k%2)*4,3,3,['#edb6c0','#f1d57e'][k%2]);}
  }
  // Residential addresses are catalog metadata, not decoration on the houses.
  const residentialAddress=o=>o.sign==='live'&&/^(?:\d+\s|.*\s\d+$)/.test(o.label||'');
  function signHeight(o){
    if(!o.label||residentialAddress(o)||!['house','chapel'].includes(o.kind))return 0;
    const h=o.kind==='chapel'?150:o.big?140:117,rise=o.kind==='chapel'?90:o.big?88:69;
    const ridge=h+12+rise+(o.width+.65)*11,chimney=h+108+1.4*22;
    return Math.max(ridge,chimney,o.kind==='chapel'?h+rise+12-.6*22+142:0)+18;
  }
  function signBoard(g,o,ox,oy) {
    const top=signHeight(o);if(!top)return;
    g.font='15px "Jua",sans-serif';const width=Math.max(130,g.measureText(o.label).width+24);
    g.fillStyle='#594739';g.fillRect(ox-width/2,oy-top-25,width,25);
    text(g,o.label,ox,oy-top-7,15,'#ffe7ad');
  }
  function fountain(g) {
    if(window.Wilds&&window.City?.drum)return City.drum.fountain(g);
    ellipse(g,10,12,95,39,'#3b493430');
    ellipse(g,0,8,78,37,'#918c83','#6c716c');ellipse(g,0,0,78,37,'#e3d9c0','#8c938e');ellipse(g,0,0,65,29,'#6ea8b2','#a8bfc0');ellipse(g,-8,-5,46,19,'#8dc9ce');
    prism(g,.65,.65,67,'#e7e5cf','#c5c9bc','#9caeaa');ellipse(g,0,-66,35,15,'#e2dfcd','#8c9d9c');ellipse(g,0,-69,28,10,'#77bac7');
    prism(g,.3,.3,40,'#ece8d4','#d5d7c8','#acbcb6',68);ellipse(g,0,-108,9,6,'#e1ded0');
    for(const dx of [-25,25])line(g,[[dx,-66],[dx*1.3,-34],[dx*1.6,-5]],'#cbf3efb0',3);
  }
  function objectArt(g,o,live=false) {
    if(o.kind==='tent') {
      const w=o.width,d=o.depth,h=110;
      ellipse(g,8,9,115,35,'#160f1738');
      const a=iso(-w/2,-d/2),b=iso(w/2,-d/2),c=iso(w/2,d/2),e=iso(-w/2,d/2);
      const r0=iso(-w/2,0,h),r1=iso(w/2,0,h),M=window.Wilds?.mat;
      if(M){const T=g=>{M.cloth(g,M.face(r0,r1,b,a),Wilds.mix(o.color,'#1e1c30',.34),{folds:5});M.cloth(g,M.face(r1,r1,b,c),'#c4aa80',{folds:3});};T(g);poly(g,[iso(w/2,-.46),iso(w/2,.46),iso(w/2,0,82)],'#1d1518');M.cloth(g,M.face(iso(w/2,.05,84),iso(w/2,0,84),iso(w/2+.02,.40),iso(w/2+.05,.86)),'#dcc49a',{folds:2,dirt:.5});M.cloth(g,M.face(r0,r1,c,e),o.color,{folds:6,dirt:.5});
        M.beam(g,iso(-w/2-.12,0,h+3),iso(w/2+.16,0,h+3),5,'#7a5a3c');M.beam(g,iso(w/2+.08,0,0),iso(w/2+.08,0,h+12),4,'#80603f');for(let i=0;i<4;i++){const u=-w/2+(i+.15)*w/3.3,p=iso(u,d/2),q=iso(u,d/2+.62);line(g,[iso(u,d/2,8),q],'#c9b58c',1.4);line(g,[[q[0],q[1]-6],[q[0]+1,q[1]+3]],'#5b4129',3);}for(const s of [-1,1])line(g,[iso(w/2,0,h),iso(w/2+.95,s*.75)],'#c9b58c',1.4);text(g,o.label,0,-145,17);return;}
      poly(g,[a,b,r1,r0],o.color);poly(g,[r0,r1,c,e],o.color);
      poly(g,[b,c,r1],'#d1b891');
      poly(g,[iso(w/2,-.42),iso(w/2,.42),iso(w/2,0,78)],'#34272c');
      line(g,[r0,r1],'#efd3a0',4);
      for(const t of [-1,1])line(g,[iso(t*w/2,0,h),iso(t*(w/2+.7),d/2+.45)],'#d5bc8e',2);
      text(g,o.label,0,-145,17);return;
    }
    if(o.kind==='campfire'&&window.Wilds) {
      const W=Wilds,rnd=Flora.rngf(41);W.pool(g,0,0,74,32,'255,150,60',.42);ellipse(g,0,1,33,14,'#1d1615');W.pool(g,0,0,28,12,'255,110,30',.8);const ring=[];for(let i=0;i<11;i++){const a=i/11*Math.PI*2+.2;ring.push([Math.cos(a)*31,Math.sin(a)*13.5,6.5+rnd()*3]);}
      const rock=([x,y,r])=>{const P=[];for(let i=0;i<7;i++){const a=i/7*6.283+rnd()*.4;P.push([x+Math.cos(a)*r,y+Math.sin(a)*r*.68-r*.3]);}poly(g,P,'#6b6166','#241c22',1.4);poly(g,[P[4],P[5],P[6],[x,y-r*.35]],'#a09398',null);poly(g,[P[0],P[1],P[2],[x,y-r*.35]],y<0?'#b5653a':'#463c42',null);};ring.filter(p=>p[1]<0).forEach(rock);
      for(const [a,b] of [[[-22,3],[14,-14]],[[22,3],[-14,-14]],[[-3,9],[3,-18]]])W.mat.beam(g,a,b,8,'#4a3026');
      const tongue=(x,w,H,c,lean)=>{g.beginPath();g.moveTo(x-w,-4);g.bezierCurveTo(x-w*1.3,-H*.42,x-w*.2+lean,-H*.52,x+lean*1.6,-H);g.bezierCurveTo(x+w*.5+lean,-H*.62,x+w*1.35,-H*.40,x+w,-4);g.quadraticCurveTo(x,3,x-w,-4);const G=g.createLinearGradient(0,0,0,-H);G.addColorStop(0,c[0]);G.addColorStop(.55,c[1]);G.addColorStop(1,c[2]);g.fillStyle=G;g.fill();};
      tongue(-9,8,40,['#ff9a3a','#e4561f','rgba(190,50,20,.15)'],-4);tongue(10,8,46,['#ff9a3a','#e4561f','rgba(190,50,20,.15)'],5);tongue(0,12,66,['#ffb347','#f2702a','rgba(214,66,26,.12)'],2);tongue(-3,7,40,['#fff0b0','#ffc24d','rgba(255,150,50,.1)'],-2);tongue(5,5,28,['#fffbe0','#ffe08a','rgba(255,190,80,.1)'],2);ring.filter(p=>p[1]>=0).forEach(rock);return;
    }
    if(o.kind==='campfire') {
      ellipse(g,0,0,37,17,'#ef88352b');
      for(let i=0;i<9;i++){const a=i/9*Math.PI*2;ellipse(g,Math.cos(a)*27,Math.sin(a)*12,9,6,'#706572','#2b222b');}
      line(g,[[-19,-1],[19,-9]],'#6b4330',9);line(g,[[-19,-9],[19,-1]],'#98613d',8);
      poly(g,[[-19,-7],[-11,-33],[-4,-22],[3,-59],[12,-32],[20,-8]],'#f58635','#aa4d34',2);
      poly(g,[[-9,-9],[0,-34],[10,-9]],'#ffe6a0',null);return;
    }
    if(o.kind==='noticeboard'&&window.Wilds) {
      const M=Wilds.mat;ellipse(g,3,2,40,17,'#1d1a2030');g.save();g.transform(1,.5,0,1,0,0);      // stands in the +y wall plane, like a house door
      for(const x of [-36,36])M.beam(g,[x,3],[x,-112],8,'#6d5039');M.boards(g,M.face([-54,-112],[54,-112],[54,-54],[-54,-54]),'#8b6848',5);for(const y of [-113,-53])M.beam(g,[-58,y],[58,y],6,'#5c4230');
      const sheet=(x,y,w,h,a,c)=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle='rgba(30,18,12,.35)';g.fillRect(-w/2+2,2,w,h);const G=g.createLinearGradient(0,0,w/2,h);G.addColorStop(0,c);G.addColorStop(1,Wilds.mix(c,'#8a6b42',.3));poly(g,[[-w/2,0],[w/2,0],[w/2,h-5],[w/2-5,h],[-w/2,h]],G,'rgba(80,56,34,.55)',.8);for(let i=0;i<h/5-2;i++)line(g,[[-w/2+3,6+i*4.4],[w/2-3-(i*7%5)*1.6,6+i*4.4]],'rgba(70,52,44,.6)',1);ellipse(g,0,2,2,2,'#b0463c','#5a201c');g.restore();};
      sheet(-33,-105,22,30,-.05,'#ecdcb2');sheet(-5,-107,26,38,.03,'#f1e4c0');sheet(27,-103,20,24,-.03,'#e2cf9e');sheet(33,-78,16,18,.08,'#eadab0');sheet(-34,-73,15,14,.06,'#e6d6aa');
      M.tiles(g,M.face([-60,-130],[60,-130],[66,-112],[-66,-112]),'#7a5a48',7,11);line(g,[[-66,-112],[66,-112]],'#38261e',2);g.restore();text(g,o.label,0,-152,17,'#ffd58d');return;
    }
    if(o.kind==='noticeboard') {
      g.save();g.transform(1,.5,0,1,0,0);       // the board stands in the +y wall plane (wallPlane), like a house door: isometric, never a front-on elevation
      line(g,[[-34,0],[-34,-100]],'#72543c',7);line(g,[[34,0],[34,-100]],'#72543c',7);
      poly(g,[[-56,-116],[56,-116],[56,-54],[-56,-54]],'#624533','#d4b27b',3);
      for(const x of [-31,0,31])poly(g,[[x-10,-101],[x+11,-99],[x+9,-67],[x-11,-69]],'#e9d3a0',null);
      g.restore();
      text(g,o.label,0,-137,17,'#ffd58d');return;
    }
    if(o.kind==='house'||o.kind==='chapel')return building(g,o,live);
    if(o.kind==='fountain')return fountain(g);
    if(o.kind==='wall'&&window.Wilds) {      // the town wall: courses, a capstone run, squat merlons
      const w=o.width,d=o.depth,along=w>d,L=along?w:d,n=Math.max(2,Math.round(L/.72));block(g,w,d,35,'#c9c3ab','#aaa48e','#8b8875',0,11.7,24);block(g,w+.10,d+.10,5,'#d6d0b8','#bdb69e','#97937f',35,5,30);
      for(let i=0;i<n;i++){g.save();g.translate(...iso(along?-w/2+(i+.5)*L/n:0,along?0:-d/2+(i+.5)*L/n,40));block(g,along?L/n*.56:Math.min(w,.5),along?Math.min(d,.5):L/n*.56,12,'#d9d3bc','#b7b099','#918d79',0,12,20);g.restore();}return;
    }
    if(o.kind==='gate'&&window.Wilds) {
      const M=Wilds.mat;ellipse(g,8,8,62,25,'#1d221830');block(g,1.24,1.24,14,'#c4bda5','#a8a18b','#85816e',0,14,24);block(g,1.1,1.1,105,'#cfc9b2','#b9b29a','#918d79',14,14,24);block(g,1.36,1.36,12,'#d6d0b8','#c0b9a1','#98947f',119,12,26);
      for(const [x,y] of [[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]]){g.save();g.translate(...iso(x,y,131));block(g,.34,.34,13,'#ddd7c0','#c0b9a1','#969280',0,13,16);g.restore();}
      poly(g,[iso(-.13,.56,92),iso(.13,.56,92),iso(.13,.56,58),iso(-.13,.56,58)],'#26282a','#5f5a4c',2);M.beam(g,[0,-131],[0,-217],4,'#70593f');
      g.beginPath();g.moveTo(1,-215);g.quadraticCurveTo(14,-220,24,-212);g.quadraticCurveTo(31,-207,38,-210);g.lineTo(30,-197);g.lineTo(37,-185);g.quadraticCurveTo(24,-181,15,-187);g.quadraticCurveTo(8,-191,1,-187);g.closePath();const G=g.createLinearGradient(0,0,38,0);G.addColorStop(0,'#8c3f4c');G.addColorStop(.35,'#bd6675');G.addColorStop(.62,'#93444f');G.addColorStop(1,'#b45e6b');g.fillStyle=G;g.fill();g.strokeStyle='#54303a';g.lineWidth=1.2;g.stroke();text(g,'✦',15,-195,12);return;
    }
    if(o.kind==='lamp'&&window.Wilds) {      // cast iron: a stepped foot, a collar, a glazed lantern under a hood
      ellipse(g,3,3,19,8,'#1d221838');const rod=(y0,y1,w)=>{const G=g.createLinearGradient(-w,0,w,0);G.addColorStop(0,'#52605c');G.addColorStop(.3,'#7d8e88');G.addColorStop(.55,'#3b4744');G.addColorStop(1,'#232b2a');g.fillStyle=G;g.fillRect(-w,y1,w*2,y0-y1);};
      ellipse(g,0,0,12,5.4,'#2b3432','#1b2221');rod(0,-7,8.5);ellipse(g,0,-7,8.5,3.6,'#53625d');rod(-7,-17,5);ellipse(g,0,-17,5,2.1,'#5c6c67');rod(-17,-104,2.6);for(const y of [-24,-62,-98]){rod(y+1.6,y-1.8,4.2);ellipse(g,0,y-1.8,4.2,1.6,'#71827c');}
      for(const s of [-1,1]){g.strokeStyle='#33403c';g.lineWidth=2.2;g.beginPath();g.moveTo(0,-88);g.quadraticCurveTo(s*13,-90,s*12,-101);g.quadraticCurveTo(s*11,-106,s*7,-103);g.stroke();}
      poly(g,[[-14,-106],[14,-106],[10,-110],[-10,-110]],'#33403c','#1f2827',1.2);const G=g.createRadialGradient(0,-118,1,0,-120,17);G.addColorStop(0,'#fffbe6');G.addColorStop(.35,'#ffe39c');G.addColorStop(1,'#e6a552');poly(g,[[-8.5,-110],[-12,-134],[12,-134],[8.5,-110]],G,'#26302e',1.8);line(g,[[-3,-110],[-4.2,-134]],'#2c3734',1.4);line(g,[[4,-110],[5.4,-134]],'#2c3734',1.4);poly(g,[[-7.4,-112],[-10,-131],[-7,-131],[-5,-112]],'#ffffff66',null);
      poly(g,[[-16,-134],[-6,-145],[6,-145],[16,-134]],'#4a5a55','#1f2827',1.4);poly(g,[[-16,-134],[-6,-145],[-1,-145],[-5,-134]],'#7c8e87',null);rod(-144,-149,2.4);ellipse(g,0,-151,3,3,'#6c7d77','#1f2827');return;
    }
    if(o.kind==='wall') {prism(g,o.width,o.depth,39,'#d7d3bc','#afa993','#949c91');for(let i=-1;i<=1;i++){g.save();g.translate(...iso(o.width>o.depth?i*o.width/3:0,o.depth>o.width?i*o.depth/3:0,39));prism(g,.32,.32,12,'#e4dfc9','#c0b8a0','#a9ac9d');g.restore();}return;}
    if(o.kind==='gate') {prism(g,1.1,1.1,119,'#dad5be','#b9b4a1','#939e95');prism(g,1.35,1.35,17,'#e7dec3','#bab79f','#9ca899',119);line(g,[[0,-148],[0,-215]],'#70593f',4);poly(g,[[0,-214],[32,-205],[25,-182],[0,-188]],'#ac6570');text(g,'✦',13,-194,14);return;}
    if(o.kind==='lamp') {ellipse(g,0,0,13,6,'#8a8f7c');line(g,[[0,0],[0,-106]],'#465d58',6);line(g,[[-16,-105],[16,-105]],'#465d58',4);poly(g,[[-13,-108],[-9,-133],[9,-133],[13,-108]],'#ffdea0','#526960',3);poly(g,[[-16,-135],[0,-147],[16,-135]],'#60736a');return;}
    if(o.kind==='flowers') {prism(g,1,.7,11,'#8c9d69','#b9b19a','#989f89');if(window.Flora){for(let i=0;i<5;i++){const p=Flora.sprig('flowers',(o.x*3+o.y*5+i*7|0)%12),u=i/4*2-1;g.drawImage(p.c,u*13+p.x*.62,-12-Math.abs(u)*3+(i%2)*4+p.y*.62,p.w*.62,p.h*.62);}}else for(let i=0;i<16;i++){const x=Math.sin(i*13)*23,y=Math.cos(i*9)*9;line(g,[[x,y],[x,y-16]],'#58824d',2);ellipse(g,x,y-16,4,3,['#f4d99b','#e69fb4','#c7c0df'][i%3]);}return;}
    if(o.kind==='bench'&&window.Wilds) {const M=Wilds.mat;ellipse(g,4,5,42,17,'#1d1a2030');for(const x of [-.6,.6]){M.beam(g,iso(x,.16),iso(x,.16,17),6,'#5a4a3c');M.beam(g,iso(x,-.2),iso(x,-.24,44),6,'#5a4a3c');}M.boards(g,M.face(iso(-.78,-.22,19),iso(.78,-.22,19),iso(.78,.24,19),iso(-.78,.24,19)),'#a8804f',3);M.boards(g,M.face(iso(-.78,.24,19),iso(.78,.24,19),iso(.78,.24,14),iso(-.78,.24,14)),'#6f5236',1);M.boards(g,M.face(iso(-.78,-.26,46),iso(.78,-.26,46),iso(.78,-.24,28),iso(-.78,-.24,28)),'#b08a58',2);return;}
    if(o.kind==='bench') {prism(g,1.5,.45,17,'#b69364','#8c704e','#6f6551');line(g,[[-33,-18],[-33,-43],[30,-16],[30,7]],'#6b705e',5);line(g,[[-33,-39],[30,-10]],'#b69364',13);return;}
    if(o.kind==='stall') {
      const M=window.Wilds?.mat;prism(g,1.8,1.2,37,'#cbac78','#a78960','#857053');if(M){M.boards(g,M.face(iso(-.9,-.6,37),iso(.9,-.6,37),iso(.9,.6,37),iso(-.9,.6,37)),'#c0a070',5);M.boards(g,M.face(iso(-.9,.6,37),iso(.9,.6,37),iso(.9,.6),iso(-.9,.6)),'#9c7a52',4);M.boards(g,M.face(iso(.9,.6,37),iso(.9,-.6,37),iso(.9,-.6),iso(.9,.6)),'#7a5f43',4);for(const [x,y] of [[-.9,.6],[.9,.6],[.9,-.6]])M.beam(g,iso(x,y),iso(x,y,y>0?90:104),5,'#7d5e42');}
      else for(const side of [-1,1])line(g,[iso(side*.9,.6),iso(side*.9,.6,95)],'#836649',5);
      if(M){window.Wares?.draw(g,o.label,iso);window.Wares?.hang(g,o.label,iso);M.cloth(g,M.face(iso(-1.02,-.75,107),iso(1.02,-.75,107),iso(1.02,.86,85),iso(-1.02,.86,85)),o.color,{folds:9,dirt:.12,stripes:['#eadbbd',[8,5,11,6][(o.label||'').length%4]]});for(let i=0;i<8;i++){const p=iso(-1.02+i*.255,.86,85),q=iso(-1.02+(i+1)*.255,.86,85);g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.quadraticCurveTo((p[0]+q[0])/2+3,(p[1]+q[1])/2+20,p[0],p[1]);g.fillStyle=i%2?Wilds.mix(o.color.length===7?o.color:'#8a7a60','#201820',.12):'#d3c3a4';g.fill();g.strokeStyle='rgba(60,40,36,.45)';g.lineWidth=1;g.stroke();}
        text(g,o.label,0,-118,17);return;}
      for(let i=0;i<8;i++){const x=-1+i*.25;poly(g,[iso(x,-.7,106),iso(x+.25,-.7,106),iso(x+.25,.85,86),iso(x,.85,86)],i%2?'#efdfc1':o.color,null);}
      line(g,[iso(-1,.85,86),iso(1,.85,86)],'#745d48',3);
      for(let i=0;i<7;i++){const [x,y]=iso(-.6+i*.2,.2,44);ellipse(g,x,y,6,4,o.label==='Market'?'#b9cf95':'#eac085','#a88959');}
      text(g,o.label,0,-112,17);return;
    }
  }
  // Extra kinds from cityart.js: art[kind] = { box: [w, h, originX, originY] in logical px (default 360x470 at 180,400), draw(g, o, kit), animate?(g, o, sx, sy, t) }.
  const art={};
  // A house's sprite box grows with its footprint: the roof reaches (w+d)/2*44 px to each side and the front corner (w+d)/2*22 px below the origin, so a fixed box clipped the stoop, the pots and the sides.
  function spriteBox(o) {
    if(o.kind!=='house'&&o.kind!=='chapel')return [360,470,180,400];
    const span=(o.width||0)+(o.depth||0), hw=Math.max(180,Math.ceil((span+1.3)*22)+16), below=Math.max(70,Math.ceil(span*11)+36);
    return [hw*2,400+below,hw,400];
  }
  // Local horizontal pixels follow a vertical wall; its vertical axis stays upright.
  // +Y/front runs down-right, +X/right runs up-right in this camera.
  function wallPlane(g,x,y,side='y') { g.transform(1,side==='x'?-.5:.5,0,1,x,y); }
  const kit={block,iso,poly,line,ellipse,prism,text,wallPlane};
  const BUILT=/^(house|chapel|tower|rampart|wall|gate|meadow_\w+|stall|well|barrels|bench|inn|shop|smithy|mill|barn|chapel_ruin|cf_furnace|cf_anvil|cf_bellows|ew_basalt|cairn_boulder|cairn_signal|lamphouse|moonwell|moonaltar|mooncaps|gloomstalk|moonstone)$/;      // solid things that get plaster grain, grime and shade when their picture is made
  function drawObject(g,o,sx,sy,fade=1) {
    const def=art[o.kind];if(def?.live){if(!g){def.near(o);return null;}g.save();g.globalAlpha=fade;def.live(g,o,sx,sy);g.restore();return;}      // a picture from a file (peaks.js)
    const live=!!o.label&&(o.sign==='live'||['house','chapel'].includes(o.kind));
    const key=o.kind+'|'+o.width+'|'+o.depth+'|'+o.color+'|'+(live?'':o.label)+'|'+(o.v||0)+'|'+(o.big?1:0)+'|'+(def?.wallMounted&&o.z>0?1:0)+'|'+(o.style||'');let sprite=cache.get(key);
    const [bw,bh,ox,oy]=def?.box||spriteBox(o);
    let built=false;if(!sprite){const c=document.createElement('canvas');c.width=bw*2;c.height=bh*2;const cg=c.getContext('2d');cg.scale(2,2);cg.translate(ox,oy);panes=[];panes.at=[ox,oy];if(def)def.draw(cg,o,kit);else objectArt(cg,o,live);const glass=panes;panes=null;if(BUILT.test(o.kind))window.Flora?.weather(c,2,ox,oy,o);sprite=c;{const p=window.Flora?.trim?.({c,x:0,y:0,w:bw,h:bh});if(p&&p.c!==c){c.height=1;sprite=p.c;sprite.cutTo=[p.x,p.y,p.w,p.h];}}sprite.panes=glass.length?glass:null;cache.set(key,sprite);built=true;}      // only what is painted is kept: the margins of a great tree's box were most of its memory

    if(!g)return built?sprite:null;      // (only made ready: see prepare)
    sprite.stay=spriteStay;
    g.save();g.globalAlpha=fade;const P=sprite.cutTo;if(P)g.drawImage(sprite,sx-ox+P[0],sy-oy+P[1],P[2],P[3]);else g.drawImage(sprite,sx-ox,sy-oy,bw,bh);
    if(sprite.panes)lightPanes(g,o,sx,sy,sprite.panes);
    if(live)signBoard(g,o,sx,sy);
    g.restore();
  }
  // Live decoration of a kind (a fountain's jets, a stone's glowing runes), drawn right after the object's sprite.
  function animateObject(g,o,sx,sy,t) {const def=art[o.kind];if(def?.animate)def.animate(g,o,sx,sy,t,kit);}
  // ---- walking townspeople: the same arithmetic as model.rs Npc::position_at, driven by the server's clock ----
  function routePoint(n,time) {
    const r=n.route;if(!r||r.length<2||!(n.speed>0))return {x:n.x0??n.x,y:n.y0??n.y,fx:0,fy:0};
    const m=r.length,leg=i=>{const a=r[i],b=r[(i+1)%m];return Math.hypot(a[0]-b[0],a[1]-b[1]);};
    let cycle=0;for(let i=0;i<m;i++)cycle+=n.pause+leg(i)/n.speed;
    let t=(((time+n.phase)%cycle)+cycle)%cycle;
    for(let i=0;i<m;i++){
      if(t<n.pause)return {x:r[i][0],y:r[i][1],fx:0,fy:0};
      t-=n.pause;const walk=leg(i)/n.speed;
      if(t<walk){const a=r[i],b=r[(i+1)%m],f=t/walk;return {x:a[0]+(b[0]-a[0])*f,y:a[1]+(b[1]-a[1])*f,fx:b[0]-a[0],fy:b[1]-a[1]};}
      t-=walk;
    }
    return {x:r[0][0],y:r[0][1],fx:0,fy:0};
  }
  // One mutable copy of each zone's people (the walkers move), made on first use.
  const folk=new Map();
  function folkOf(zone) {
    if(!folk.has(zone)){
      const A=zone>0?WORLD_MAP.zones[zone-1]:WORLD_MAP,quests=(A.quests||[]);
      folk.set(zone,(A.npcs||[]).map(n=>({...n,x0:n.x,y0:n.y,moving:false,fx:0,fy:1,key:!n.look||!!n.offers.length||!!n.buys||!!n.travelStop||quests.some(q=>q.npc===n.id)})));
    }
    const people=folk.get(zone),dead=!!window.Field?.hero?.dead;
    return people.some(n=>n.season||n.art==='spirit_guide')?people.filter(n=>(!n.season||window.Seasonal?.isActive(n.season))&&(dead||n.art!=='spirit_guide')):people;
  }
  let clockAt=0;
  // Called every frame with the server's world time (seconds); walkers are placed, and face the way they go.
  function update(time) {
    clockAt=time;
    for(const n of [...folkOf(Field.zone||0),...(Field.vaultZones||[]).flatMap(folkOf)]){      // the other side of a vault walks too
      if(!n.route)continue;
      // Snapshot clock corrections can briefly move the sampled position backwards.
      // Face the active route leg, so that correction never reverses a swimmer.
      const p=routePoint(n,time);
      n.moving=!!(p.fx||p.fy);if(n.moving){n.fx=p.fx;n.fy=p.fy;}
      n.x=p.x;n.y=p.y;
    }
  }
  // Distance from the feet to the top of each NPC's head gear (the guard's banner, the baker's hat), so the nameplate sits just above it.
  const ownModel=n=>!!n.escort&&!!window.EscortLook?.ready(n);   // a stranded person drawn as the player they become (escort-look.js)
  const baseHeadTop=n=>ownModel(n)?window.EscortLook.top:n.art==='mailbox'?96:n.art==='spirit_guide'?(window.NpcArt?.top(n)||112):window.NpcArt?.top(n) || (n.art==='stone'?330:n.art==='scenery'?90:n.art?.startsWith('sun_')?113:n.look?.species==='merfolk'?120:n.look?(n.look.prop?145:n.look.hat?(n.look.hat==='straw'||n.look.hat==='feather'?112:108):98)*(n.look.scale||1)+4:n.id==='gatekeeper'?125:n.id==='baker'?114:101);
  const headTop=n=>ownModel(n)?baseHeadTop(n):window.Seasonal?.headTop?.(n,baseHeadTop(n))??baseHeadTop(n);
  // World of Warcraft nameplate: yellow name over a <Role> line, both in a heavy black outline, with the quest mark above them.
  function plate(g,value,y,size,color) {
    g.font=`${size}px "Jua", sans-serif`;g.textAlign='center';g.lineJoin='round';g.lineWidth=size>14?5:3;g.strokeStyle='#000';
    g.strokeText(value,0,y);g.fillStyle=color;g.fillText(value,0,y);
  }
  // A townsperson drawn from data (n.look): skin, hair and its style, a hat, an apron, a beard, a size. Frontal like the originals.
  function drawFolk(g,n,t,swing) {
    const L=n.look,skin=L.skin||'#edc5a1',hair=L.hair||'#755841',style=L.style||'short',hat=L.hat,hatColor=L.hatColor||'#7a5a3c',darker='#4a4543';
    const sw=swing?Math.sin(t*9+n.x*3)*5:0;
    line(g,[[-8,-26],[-9+sw,-5]],'#584d46',10);line(g,[[8,-26],[9-sw,-5]],'#584d46',10);
    if(style==='long')poly(g,[[-17,-84],[17,-84],[19,-48],[-19,-48]],hair,null);
    poly(g,[[-15,-64],[15,-64],[20,-25],[-20,-25]],n.color,darker,2.5);
    if(L.apron)poly(g,[[-9,-58],[9,-58],[13,-26],[-13,-26]],L.apron);
    const armSwing=swing?-sw*.8:0;
    line(g,[[-15,-57],[-24,-33+armSwing]],n.color,11);line(g,[[15,-57],[24,-33-armSwing]],n.color,11);ellipse(g,-24,-30+armSwing,5,6,skin);ellipse(g,24,-30-armSwing,5,6,skin);
    ellipse(g,0,-77,18,20,skin,'#634d42');
    if(L.beard)poly(g,[[-14,-72],[14,-72],[10,-56],[0,-52],[-10,-56]],L.beard,'#4a3b30',1.5);
    if(style!=='bald')poly(g,[[-18,-80],[-17,-93],[-6,-100],[12,-96],[19,-84],[10,-84],[6,-92],[-5,-83]],hair);
    if(style==='bun')ellipse(g,0,-101,9,8,hair);
    ellipse(g,-6,-77,2,2.8,'#443c39');ellipse(g,6,-77,2,2.8,'#443c39');line(g,[[-4,-66],[0,-64],[4,-66]],'#a86b5d',1.5);
    if(hat==='cap')poly(g,[[-19,-88],[-14,-100],[14,-100],[19,-88],[26,-86],[10,-84],[-10,-84]],hatColor,'#3a2e28',2);
    else if(hat==='straw'){ellipse(g,0,-92,30,9,hatColor,'#8a7040');poly(g,[[-13,-94],[-11,-108],[11,-108],[13,-94]],hatColor,'#8a7040',2);}
    else if(hat==='helm'){poly(g,[[-19,-84],[-17,-102],[0,-109],[17,-102],[19,-84],[11,-84],[0,-88],[-11,-84]],hatColor,'#4a5560',2.5);line(g,[[0,-109],[0,-88]],'#7a8590',3);}
    else if(hat==='feather'){poly(g,[[-19,-88],[-14,-101],[14,-101],[19,-88],[26,-86],[10,-84],[-10,-84]],hatColor,'#3a2e28',2);line(g,[[8,-100],[20,-120],[22,-112]],'#f4e8c8',4);}
    else if(hat==='hood'){poly(g,[[-21,-70],[-20,-96],[-8,-107],[8,-107],[20,-96],[21,-70],[12,-76],[-12,-76]],hatColor,'#3a3a3a',2.5);}
    else if(hat==='bonnet'){ellipse(g,0,-90,19,12,hatColor,'#8a7a60');line(g,[[-16,-78],[-18,-68]],hatColor,5);line(g,[[16,-78],[18,-68]],hatColor,5);}
    if(L.prop==='crown'){
      poly(g,[[-22,-100],[-16,-123],[-7,-111],[0,-132],[7,-111],[16,-123],[22,-100]],'#e7cf8e','#755a8c',2);
      for(const x of [-14,0,14])ellipse(g,x,-105,3,4,'#90e7e5');
    } else if(L.prop==='map'){
      poly(g,[[16,-52],[38,-55],[40,-25],[17,-23]],'#e9ddad','#715d78',2);
      line(g,[[20,-47],[34,-32]],'#89b8c0',2);line(g,[[32,-47],[24,-31]],'#89b8c0',2);
    } else if(L.prop==='bells'){
      line(g,[[24,-34],[31,-115]],'#b8a2a0',4);
      for(let i=0;i<3;i++)ellipse(g,30+i%2*8,-117-i*10,8,6,'#e9d091','#715e82',2);
    } else if(L.prop==='vine'){
      line(g,[[-30,-29],[-37,-123]],'#498f72',5);
      for(let i=0;i<5;i++)ellipse(g,-39+(i%2)*9,-119+i*18,9,5,'#88c789','#4e866e',1);
    } else if(L.prop==='prism'){
      line(g,[[27,-22],[27,-128]],'#6c759e',4);
      poly(g,[[27,-140],[39,-124],[27,-109],[15,-124]],'#a2f0e6','#5e8eb7',2);
    } else if(L.prop==='kite'){
      line(g,[[30,-35],[36,-125]],'#d6bbab',2);
      poly(g,[[36,-144],[47,-125],[36,-106],[25,-125]],'#f1aa9c','#9b68a4',2);
      line(g,[[36,-106],[28,-90],[39,-74]],'#d6bbab',1.5);
    } else if(L.prop==='key'){
      line(g,[[28,-30],[28,-121]],'#e7d797',5);ellipse(g,28,-126,10,10,'#e7d797','#786b91',2);
      line(g,[[26,-45],[39,-45],[39,-53]],'#e7d797',4);
    } else if(L.prop==='lyre'){
      poly(g,[[-39,-30],[-44,-68],[-33,-78],[-23,-68],[-28,-30]],'#c79b66','#654972',2);
      for(let i=0;i<4;i++)line(g,[[-40+i*4,-60],[-37+i*3,-34]],'#f4eac6',1);
    } else if(L.prop==='hammer'){
      line(g,[[25,-35],[30,-114]],'#8d7054',5);
      poly(g,[[17,-119],[43,-119],[43,-106],[17,-106]],'#c7b9c4','#55536e',2);
    } else if(L.prop==='lantern'){
      line(g,[[27,-28],[27,-126]],'#7e7287',3);ellipse(g,27,-129,8,10,'#ffe6a0','#947297',2);
    }
  }
  function drawSpiritGuide(g,n,t) {
    const hover=Math.sin(t*2.4+n.x)*4;
    g.save();g.translate(0,hover);
    g.globalAlpha*=0.24;ellipse(g,0,-60,30,48,'#9beeff');
    g.globalAlpha=0.88;
    poly(g,[[-18,-72],[18,-72],[23,-26],[10,-12],[0,-20],[-10,-10],[-22,-25]],'#6fa7c4','#d8f6ff',2);
    poly(g,[[-11,-66],[11,-66],[14,-28],[0,-22],[-14,-28]],'#b7ecff');
    line(g,[[-15,-60],[-25,-39]],'#8ecae6',9);line(g,[[15,-60],[25,-39]],'#8ecae6',9);
    poly(g,[[-20,-68],[-19,-96],[0,-110],[19,-96],[20,-68],[11,-74],[-11,-74]],'#5c90ad','#d8f6ff',2);
    ellipse(g,0,-79,13,15,'#193247','#a6ecff',1.5);
    ellipse(g,-4.5,-80,2.3,3,'#d7fbff');ellipse(g,4.5,-80,2.3,3,'#d7fbff');
    const wx=27+Math.sin(t*3.1)*2.5,wy=-58+Math.cos(t*2.7)*3;
    g.globalAlpha=0.35;ellipse(g,wx,wy,11,11,'#a8f4ff');
    g.globalAlpha=0.95;ellipse(g,wx,wy,4.5,4.5,'#e9feff','#7dd3fc',1.5);
    g.restore();
  }
  function drawNpc(g,n,sx,sy,t,near,portrait=false,skipPlate=false) {
    g.save();g.translate(sx,sy);const L=n.look,sc=L?.scale||1,moving=!!n.moving;
    if(n.travelStop)window.Spark?.draw(g,n,t,true);
    const bob=L&&moving?Math.abs(Math.sin(t*9+n.x*3))*2.4:Math.sin(t*2+n.x)*1.2;
    ellipse(g,0,1,21*sc,9*sc,'#233d3833');
    if(near){g.strokeStyle='#ffe2a2';g.lineWidth=2;g.beginPath();g.ellipse(0,0,27,12,0,0,Math.PI*2);g.stroke();}
    const own=ownModel(n);g.save();g.scale(sc,sc);if(n.art!=='mailbox'&&!own&&!window.NpcArt?.frame(n,t,current?.id===n.id))g.translate(0,-bob);
    if(n.art==='stone'||n.art==='scenery'){}    // a speaking stone or tablet is drawn as an object
    else if(n.art==='mailbox'){window.Mail?.draw(g);}
    else if(n.art==='spirit_guide'){if(!window.NpcArt?.draw(g,n,t,current?.id===n.id,portrait))drawSpiritGuide(g,n,t);}
    else if(own&&window.EscortLook.draw(g,n,t)){}
    else if(window.NpcArt?.draw(g,n,t,current?.id===n.id,portrait)){}
    else if(n.art?.startsWith('sun_') && Field.sunwardSprites?.img[n.art]){
      const src=Field.sunwardSprites,{frame:[w,h],clips}=src.meta,step=Math.floor(t*6)%clips.idle.n;
      g.imageSmoothingEnabled=false;
      g.drawImage(src.img[n.art],step*w,0,w,h,-47,-103,94,103);
    }
    else if(n.art?.startsWith('ribbon_') && Field.ribbonwildSprites?.img[n.art]){
      const src=Field.ribbonwildSprites,{frame:[w,h],clips}=src.meta,step=Math.floor(t*6)%clips.idle.n;
      g.imageSmoothingEnabled=false;
      g.drawImage(src.img[n.art],step*w,0,w,h,-47,-103,94,103);
    }
    else if(n.art?.startsWith('tangle_') && Field.tanglecrownSprites?.img[n.art]){
      const src=Field.tanglecrownSprites,{frame:[w,h],clips}=src.meta,step=Math.floor(t*6)%clips.idle.n;
      g.imageSmoothingEnabled=false;
      g.drawImage(src.img[n.art],step*w,0,w,h,-47,-103,94,103);
    }
    else if(n.art?.startsWith('heart_') && Field.worldheartSprites?.img[n.art]){
      const src=Field.worldheartSprites,{frame:[w,h],clips}=src.meta,step=Math.floor(t*6)%clips.idle.n;
      g.imageSmoothingEnabled=false;
      g.drawImage(src.img[n.art],step*w,0,w,h,-47,-103,94,103);
    }
    else if(n.art?.startsWith('year_') && Field.yearSprites?.img[n.art]){
      const src=Field.yearSprites,{frame:[w,h],clips}=src.meta,step=Math.floor(t*6)%clips.idle.n;
      g.imageSmoothingEnabled=false;g.drawImage(src.img[n.art],step*w,0,w,h,-47,-103,94,103);
    }
    else if(n.art?.startsWith('cairn_') && Field.cairnSprites?.img[n.art]){
      const src=Field.cairnSprites,{frame:[w,h],clips}=src.meta,step=Math.floor(t*6)%clips.idle.n;
      g.imageSmoothingEnabled=false;g.drawImage(src.img[n.art],step*w,0,w,h,-47,-103,94,103);
    }
    else if(n.art?.startsWith('frostwake_') && Field.frostwakeSprites?.img[n.art]){
      const src=Field.frostwakeSprites,{frame:[w,h],clips}=src.meta,step=Math.floor(t*6)%clips.idle.n;
      g.imageSmoothingEnabled=false;g.drawImage(src.img[n.art],step*w,0,w,h,-47,-103,94,103);
    }
    else if(n.art?.startsWith('lapis_') && Field.lapisSprites?.img[n.art]){
      const src=Field.lapisSprites,{frame:[w,h],clips}=src.meta,step=Math.floor(t*6)%clips.idle.n;
      g.imageSmoothingEnabled=false;
      g.drawImage(src.img[n.art],step*w,0,w,h,-47,-103,94,103);
    }
    else if(n.art?.startsWith('bank_') && Field.bankSprites?.img[n.art]){
      const src=Field.bankSprites,{frame:[w,h],clips}=src.meta,clip=(current?.id===n.id&&clips.talk)||clips.idle,step=Math.floor(t*clip.fps)%clip.n;
      g.imageSmoothingEnabled=false;g.drawImage(src.img[n.art],step*w,clip.row*h,w,h,-47,-103,94,103);
    }
    else if(L?.species==='merfolk'&&window.NacreArt)NacreArt.merfolk(g,n,t);
    else if(L)drawFolk(g,n,t,moving);
    else {
    line(g,[[-8,-26],[-9,-5]],'#584d46',10);line(g,[[8,-26],[9,-5]],'#584d46',10);
    poly(g,[[-15,-64],[15,-64],[20,-25],[-20,-25]],n.color,'#4a4543',2.5);
    if(['baker','smith','innkeeper','apothecary'].includes(n.id))poly(g,[[-8,-57],[8,-57],[12,-26],[-12,-26]],'#e7d6b4');
    line(g,[[-15,-57],[-24,-33]],n.color,11);line(g,[[15,-57],[24,-33]],n.color,11);ellipse(g,-24,-30,5,6,'#eac3a0');ellipse(g,24,-30,5,6,'#eac3a0');
    ellipse(g,0,-77,18,20,'#edc5a1','#634d42');
    poly(g,[[-18,-80],[-17,-93],[-6,-100],[12,-96],[19,-84],[10,-84],[6,-92],[-5,-83]],n.id==='healer'?'#eae8df':n.id==='smith'?'#8a6550':'#755841');
    ellipse(g,-6,-77,2,2.8,'#443c39');ellipse(g,6,-77,2,2.8,'#443c39');line(g,[[-4,-66],[0,-64],[4,-66]],'#a86b5d',1.5);
    if(n.id==='gatekeeper'){poly(g,[[-19,-91],[-12,-105],[12,-105],[20,-91]],'#a4b5c0');line(g,[[29,-8],[29,-107]],'#7a6954',3);poly(g,[[25,-108],[29,-123],[33,-108]],'#d6d9ce');}
    if(n.id==='baker'){ellipse(g,-9,-103,10,9,'#f6ecd2');ellipse(g,8,-103,12,10,'#f6ecd2');g.fillStyle='#f6ecd2';g.fillRect(-17,-103,34,12);}
    }
    g.restore();
    if(!own)window.Seasonal?.drawNpc(g,n,t,baseHeadTop(n),current?.id===n.id);
    g.restore();
    if(!portrait&&!skipPlate)drawNpcPlate(g,n,sx,sy,near);
  }
  function drawNpcPlate(g,n,sx,sy,near) {
    // Everyone with work or wares always shows a nameplate; a passer-by in the city shows one only when you are close.
    const hero=window.Field?.hero,close=!hero||Math.hypot(hero.x-n.x,hero.y-n.y)<9;
    if(!(n.key||close||near))return;
    g.save();g.translate(sx,sy);
    const top=headTop(n),roleY=-(top+5),nameY=roleY-17;
    plate(g,`<${n.role}>`,roleY,13,'#f3e1a0');plate(g,n.name,nameY,18,'#ffd100');
    const mark=window.Quests?.markerInfo(n.id);if(mark?.symbol)plate(g,mark.symbol,nameY-15,28,mark.color);
    if(near)plate(g,'[ F ] Talk',30,13,'#ffdf88');
    g.restore();
  }
  function drawPlaza(g,w2s) {
    const city = area().city; if (!city || Field.zone > 0) return;
    const [x,y]=w2s(city.plaza.x,city.plaza.y);
    Plates.plaza(g,x,y,city.radius);
  }
  let current=null,previousFocus=null,view={kind:'gossip'},lastPacket=null,pendingAccept=null,acceptTimer=0;
  const $=id=>document.getElementById(id);
  const node=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
  const phoneQuest = window.matchMedia?.('(pointer: coarse) and (max-width: 900px), (pointer: coarse) and (max-height: 500px)');
  const paneScroll = { list: 0, detail: 0 };
  function questPane(pane, focus = false) {
    const shell = $('npc-dialogue').querySelector('.gossip-window');
    const panes = { list: $('npc-quest-list'), detail: $('npc-quest-page') };
    for (const [key, node] of Object.entries(panes)) if (node?.getClientRects().length) paneScroll[key] = node.scrollTop;
    shell.dataset.questPane = pane;
    for (const b of shell.querySelectorAll('[data-quest-pane]')) b.setAttribute('aria-pressed', String(b.dataset.questPane === pane));
    if (panes[pane]) panes[pane].scrollTop = paneScroll[pane];
    window.Inventory?.hideTooltip();
    if (focus && phoneQuest?.matches) panes[pane]?.focus({ preventScroll: true });
  }
  // Fixed markup, never player text: small glyphs for the kinds of service an NPC offers.
  const ICONS={
    vendor:'<svg viewBox="0 0 24 24"><path d="M6 9h12l1.5 11h-15z" fill="#8a5a2b" stroke="#3b2410" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 9V7a3 3 0 0 1 6 0v2" fill="none" stroke="#3b2410" stroke-width="1.5"/></svg>',
    heal:'<svg viewBox="0 0 24 24"><path d="M12 21C5 15.5 3 12 3 8.5A4.5 4.5 0 0 1 12 6.6 4.5 4.5 0 0 1 21 8.5C21 12 19 15.5 12 21z" fill="#c23b32" stroke="#4a1410" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    gear:'<svg viewBox="0 0 24 24"><path d="M12 2.5 20 6v6c0 5-3.4 8.2-8 9.5C7.4 20.2 4 17 4 12V6z" fill="#7b8a96" stroke="#27323a" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    coin:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="#e8b92f" stroke="#6b4a08" stroke-width="1.5"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="#a87a10" stroke-width="1.5"/></svg>',
  };
  const iconFor=offer=>offer.heal?'heal':(offer.gear||offer.merc)?'gear':(offer.item||offer.bag)?'vendor':'coin';
  function row(icon,label,tag){
    const b=document.createElement('button');b.type='button';b.className='gossip-row';
    const i=document.createElement('span');i.className='gossip-icon gossip-glyph';i.setAttribute('aria-hidden','true');i.innerHTML=ICONS[icon];
    const l=document.createElement('span');l.className='gossip-label';l.textContent=label;
    const t=document.createElement('span');t.className='gossip-tag';if(tag&&typeof tag==='object')t.innerHTML=Money.html(tag.money);else t.textContent=tag||'';
    b.append(i,l,t);return b;
  }
  function show(next,focus){
    if(view.kind!==next.kind||view.id!==next.id){paneScroll.detail=0;if($('npc-quest-page'))$('npc-quest-page').scrollTop=0;}
    view=next;render(focus);if(next.kind==='quest')questPane('detail',true);
  }
  function render(focus) {
    const nav=$('npc-quest-list'),paper=$('npc-quest-page');
    if(nav?.getClientRects().length)paneScroll.list=nav.scrollTop;
    if(paper?.getClientRects().length)paneScroll.detail=paper.scrollTop;
    const packet=lastPacket,npc=current,offered=window.Quests?.offered(npc.id)||[];
    let quest=view.kind==='quest'&&offered.find(q=>q.id===view.id);
    if(view.kind==='quest'&&!quest)view={kind:'gossip'};
    // One parchment column (owner references questgiver.webp / npc_dialogue1.png, 2026-11-13): the greeting with quests and services as rows, or one
    // quest's page with Accept and Decline under it. The two-pane journal frame is the journal's alone again.
    const gossip=view.kind==='gossip',classic=false;
    if($('npc-dialogue').dataset.service!==view.kind)$('npc-dialogue').dataset.service=view.kind;
    $('npc-dialogue').classList.toggle('transmog-mode',view.kind==='transmog');
    $('npc-dialogue').classList.toggle('smith-mode',view.kind==='smith'||view.kind==='alchemy');
    const shell=$('npc-dialogue').querySelector('.gossip-window');
    if(shell){
      shell.classList.toggle('quest-panel',classic);$('npc-dialogue').classList.toggle('quest-conversation',classic);shell.classList.toggle('quest-view',!!quest);delete shell.dataset.questPane;
      const header=shell.querySelector('.gossip-titlebar');header.classList.toggle('journal-titlebar',classic);
      let emblem=header.querySelector('.journal-emblem');
      if(!emblem&&classic){emblem=$('quest-journal')?.querySelector('.journal-emblem')?.cloneNode(true);if(emblem)header.prepend(emblem);}
      if(emblem)emblem.hidden=!classic;
      shell.querySelector('.gossip-parchment').classList.toggle('journal-parchment',classic);
      shell.querySelector('.gossip-footer').classList.toggle('journal-footer',classic);
      const toolbar=shell.querySelector('.npc-quest-toolbar');if(toolbar)toolbar.hidden=!classic;
    }
    if($('npc-quest-layout'))$('npc-quest-layout').classList.toggle('journal-pages',classic);
    if($('npc-quest-list')){
      $('npc-quest-list').hidden=!gossip||!offered.length;
      window.Quests.npc(npc.id,$('npc-quest-list'),q=>show({kind:'quest',id:q.id},'[data-action="decline"]'),quest?.id);
      $('npc-quest-count').textContent=`Quests: ${offered.length}`;
      $('npc-quest-actions').replaceChildren();$('npc-quest-actions').hidden=!quest;
      $('npc-quest-close').hidden=!gossip;
    }
    $('npc-name').textContent=npc.name;$('npc-role').textContent=npc.role;portrait(npc);
    $('npc-text').textContent=npc.dialogue;$('npc-text').hidden=!gossip;$('npc-role').hidden=!gossip;
    if(!['merchant','sell'].includes(view.kind))$('npc-notice').textContent=packet.notice;
    $('npc-gold').innerHTML=`${Locale.translate('Your purse:')} ${Money.html(packet.gold)}`;
    $('npc-gold').hidden=!!quest;
    $('npc-back').hidden=!['merchant','sell','merge','refine','repair','stat_reset','fisher','transmog','smith'].includes(view.kind);
    $('npc-back').textContent=view.kind==='merchant'?'Quests / services':'Back';
    // Quests come first, then whatever the NPC sells or does.
    if(view.kind==='quest'){
      window.Quests.detail(quest,$('npc-quests'),()=>show({kind:'gossip'},`[data-quest="${view.id}"]`),npc.id,$('npc-quest-actions'));
    }
    if(view.kind==='gossip'){
      $('npc-quests').replaceChildren();
    }
    else if(['merchant','sell','merge','refine','repair','stat_reset','fisher','transmog','smith'].includes(view.kind))$('npc-quests').replaceChildren();
    const offers=[];
    if(view.kind==='gossip')offers.push(...(window.GMIsland?.controls(packet)||[]));
    if(view.kind==='gossip'){
      if(packet.travel?.length){
        // Destinations are chosen on the world map: it shows every station, its fare and the stops on the way.
        const b=row('vendor','Spark Travel','Choose on the map');b.dataset.view='sparkmap';
        b.addEventListener('click',()=>{const offers=packet.travel,stops=packet.travelStops;close(false);if(!window.WorldMap.showTravel(npc,offers,stops))Field.setPaused(false);});offers.push(b);
      }
      if(npc.buys){const b=row('vendor','Sell');b.dataset.view='sell';b.addEventListener('click',()=>show({kind:'merchant'},'#npc-x'));offers.push(b);}
      if(npc.offers.some(offer=>window.Shop?.isStockOffer(offer))){
        const b=row('vendor','Buy');b.dataset.view='buy';
        b.addEventListener('click',()=>show({kind:'merchant'},'#npc-x'));offers.push(b);
      }
      for(const offer of npc.offers){
        if(offer.id.startsWith('gmi:'))continue;
        const meta=(area().npcs||[]).find(n=>n.id===npc.id)?.offers?.find(o=>o.id===offer.id)||offer;
        if(meta.season&&!window.Seasonal?.isActive(meta.season)||meta.quest&&!window.Quests?.active(meta.quest))continue;
        if(window.Shop?.isStockOffer(offer))continue;
        if(offer.id==='learn_enchanting' && packet.enchantingSkill>0)continue;
        if(offer.id.startsWith('rod:')||offer.id.startsWith('cook:'))continue;
        if(offer.id==='alchemy_workshop'){
          if(!packet.alchemy)continue;
          const b=row('vendor','Alchemy workshop');b.dataset.view='alchemy';
          b.addEventListener('click',()=>show({kind:'alchemy'},'#npc-back'));offers.push(b);continue;
        }
        if(offer.id==='blacksmithing_workshop'){
          if(!packet.blacksmithing)continue;
          const b=row('vendor','Blacksmithing workshop');b.dataset.view='smith';
          b.addEventListener('click',()=>show({kind:'smith'},'#npc-back'));offers.push(b);continue;
        }
        if(offer.id==='fishing_workshop'){
          const b=row('vendor','Fisher workshop','Craft rods and cook fish');b.dataset.view='fisher';
          b.addEventListener('click',()=>show({kind:'fisher'},'#npc-back'));offers.push(b);continue;
        }
        if(offer.id==='mail') {
          const b=row('coin',offer.label||'Open mailbox','');b.dataset.offer='mail';b.addEventListener('click',()=>window.Mail?.open(npc));offers.push(b);continue;
        }
        if(offer.id==='bank') {
          const b=row('coin',offer.label||'Open the bank','');
          b.dataset.offer='bank';b.addEventListener('click',()=>{if(window.Bank?.open(npc))b.disabled=true;});offers.push(b);continue;
        }
        if(offer.id==='repair') {
          // An older server sends no repairQuote and cannot repair, so it offers nothing.
          if(!packet.repairQuote)continue;
          const total=packet.repairQuote.reduce((sum,[,price])=>sum+price,0);
          const b=row('coin',offer.label||'Repair worn gear',packet.repairQuote.length?{money:total}:'Nothing to repair');
          b.dataset.view='repair';b.dataset.offer='repair';b.addEventListener('click',()=>show({kind:'repair'},'#npc-back'));offers.push(b);continue;
        }
        if(offer.id==='spirit_resurrect') {
          const b=row('heal',offer.label||'Resurrect at Spirit Guide',Field.hero?.ghost?'50% durability · 10m sickness':'Only available in Spirit Form');
          b.dataset.offer='spirit_resurrect';b.disabled=!Field.hero?.ghost;
          b.addEventListener('click',()=>{if(Online.send({type:'interact',npc:npc.id,offer:'spirit_resurrect'}))b.disabled=true;});
          offers.push(b);continue;
        }
        if(offer.id==='transmogrify') {
          const b=row('coin','Transmogrify');b.dataset.view='transmog';
          b.addEventListener('click',()=>show({kind:'transmog'},'#npc-back'));offers.push(b);continue;
        }
        if(offer.id==='stat_reset') {
          const b=row('coin','Reset trained attributes',{money:packet.statResetPrice||0});
          b.dataset.view='stat_reset';b.addEventListener('click',()=>show({kind:'stat_reset'},'#npc-back'));offers.push(b);continue;
        }
        const cost=offer.merc&&offer.merc!=='dismiss'&&packet.mercPrice?packet.mercPrice:offer.cost;
        const b=row(iconFor(offer),offer.label,cost?{money:cost}:'Free');b.dataset.offer=offer.id;
        b.disabled=packet.gold<cost;
        b.addEventListener('click',()=>{
          if(offer.id==='merge'||offer.id==='refine')show({kind:offer.id},'#npc-back');
          else if(Online.send({type:'interact',npc:npc.id,offer:offer.id})&&offer.id!=='summon_party')b.disabled=true;
        });offers.push(b);
      }
    }else if(view.kind==='stat_reset'){
      const price=packet.statResetPrice||0,refunded=packet.trainedPoints||0;
      const heading=document.createElement('h4');heading.textContent='Reset trained attributes';offers.push(heading);
      offers.push(node('p',`Refund ${refunded} trained point${refunded===1?'':'s'}. Your ${(packet.statPoints||0)} unspent points remain available.`, 'stat-reset-detail'));
      {const p=node('p','', 'stat-reset-price');p.innerHTML=`${Locale.translate('Price:')} ${Money.html(price)} · ${Locale.translate('Your purse:')} ${Money.html(packet.gold||0)} · ${Locale.translate('Previous resets:')} ${packet.statResets||0}`;offers.push(p);}
      offers.push(node('p','This purchase cannot be undone. Gear, skills and passive bonuses stay in place. Use Recommended in the character panel to spend the refunded points.', 'stat-reset-warning'));
      if(refunded>0 && packet.gold<price)offers.push(node('p',`You need ${Money.text(price-packet.gold)} more.`, 'stat-reset-short'));
      const confirm=row('coin','Confirm stat reset',{money:price});confirm.dataset.offer='stat_reset';
      confirm.disabled=!refunded||packet.gold<price;
      confirm.addEventListener('click',()=>{if(Online.send({type:'interact',npc:npc.id,offer:'stat_reset'}))confirm.disabled=true;});offers.push(confirm);
    }
    $('npc-offers').replaceChildren(...offers);
    if(view.kind!=='transmog')window.Transmog?.close();
    if(view.kind!=='fisher')window.FisherWorkshop?.close();
    if(view.kind!=='smith')window.Blacksmithing?.close();
    if(view.kind!=='alchemy')window.Alchemy?.close();
    $('npc-inventory').replaceChildren();
    if(view.kind==='merchant'||view.kind==='sell')window.Shop?.render(npc,$('npc-inventory'),packet);
    else { window.Shop?.close(); $('npc-inventory').className=''; }
    if(view.kind==='transmog')window.Transmog?.render(npc,packet,$('npc-inventory'));
    if(view.kind==='fisher')window.FisherWorkshop?.render(npc,packet,$('npc-inventory'));
    if(view.kind==='smith')window.Blacksmithing?.render(npc,packet,$('npc-inventory'));
    if(view.kind==='alchemy')window.Alchemy?.render(npc,packet,$('npc-inventory'));
    if(view.kind==='merge'||view.kind==='refine'||view.kind==='repair')window.GearServices?.render(view.kind,npc,packet,$('npc-inventory'));
    if(nav)nav.scrollTop=paneScroll.list;if(paper)paper.scrollTop=paneScroll.detail;
    const target=focus&&$('npc-dialogue').querySelector(focus);
    (target&&!target.hidden?target:$('npc-x')).focus({preventScroll:true});
  }
  // The speaker's face in the round frame at the window's corner (the merchant view has its own, shop.js).
  // `c` is the dialogue's round frame by default; the target frame passes its own (any square canvas). True once the art is ready.
  function portrait(npc,c=$('npc-portrait')){
    if(!c)return false;const g=c.getContext('2d'),plain=npc.art==='stone'||npc.art==='scenery'||npc.art==='mailbox',N=c.width,k=N/128;
    g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,N,N);g.save();g.beginPath();g.arc(N/2,N/2,N/2,0,Math.PI*2);g.clip();
    const sky=g.createLinearGradient(0,0,0,N);sky.addColorStop(0,'#3a4d63');sky.addColorStop(1,'#1c2530');g.fillStyle=sky;g.fillRect(0,0,N,N);
    const ready=plain||!!window.NpcArt?.readyFor?.([npc]);
    if(!plain){window.NpcArt?.readyFor?.([npc]);try{g.translate(N/2,0);g.scale(2.3*k,2.3*k);drawNpc(g,npc,0,headTop(npc)+7,0,false,true);}catch{/* art still loading */}}
    else if(npc.art==='mailbox'&&window.Mail?.draw){g.translate(N/2,N*.93);g.scale(1.1*k,1.1*k);Mail.draw(g);}
    g.restore();c.dataset.npc=npc.id;return ready;
  }
  setInterval(()=>{if(current&&!$('npc-dialogue').hidden)portrait(current);},700);   // late-loading art
  function acceptQuest(quest, button) {
    if (pendingAccept || current?.id !== quest.npc) return false;
    if (!Online.send({type:'interact',npc:quest.npc,offer:`quest:accept:${quest.id}`})) return false;
    pendingAccept=quest.id; button.disabled=true;
    acceptTimer=setTimeout(()=>{pendingAccept=null;button.disabled=false;},4000); return true;
  }
  function dialogue(packet) {
    if(!Online.connected || (Field.hero.dead ? (!Field.hero.ghost || packet.npc?.art!=='spirit_guide') : packet.npc?.art==='spirit_guide'))return;
    const accepting=current?.id===packet.npc.id && pendingAccept;
    if(accepting){clearTimeout(acceptTimer);pendingAccept=null;}
    if(accepting && packet.quests?.some(q=>q.id===accepting&&!q.claimed)){
      window.Quests?.update(packet.quests, packet.abandonedQuests); close(); return;
    }
    window.Inventory?.hideTooltip();
    window.Skillbar?.close(false);
    if($('equipment')) $('equipment').hidden=true; if($('pause')) $('pause').hidden=true;
    window.Quests?.close(false);
    const same=current?.id===packet.npc.id;
    previousFocus=current?previousFocus:document.activeElement;current=packet.npc;
    window.Quests?.update(packet.quests || [], packet.abandonedQuests);
    // Keep a selected quest readable after a refusal or a repeatable turn-in.
    if(accepting)view={kind:'quest',id:accepting};
    else if(!same){view={kind:'gossip'};paneScroll.list=0;paneScroll.detail=0;questPane('list');}
    else if(view.kind==='quest'&&window.Quests?.offered(current.id).some(q=>q.id===view.id)){}
    else if(!['merchant','sell','merge','refine','repair','stat_reset','fisher','transmog','smith'].includes(view.kind))view={kind:'gossip'};
    Field.setPaused(true);$('npc-dialogue').hidden=false;
    window.Inventory?.update(packet.inventory || [], packet.look, packet.equipment || {}, packet.bags || [], packet.gearInstances || [], {}, packet.transmogs || {});
    if(packet.statPlayer)window.Attributes?.update(packet.statPlayer);
    lastPacket=packet;render();
  }
  function alchemyUpdate(packet) {
    if (!current || !lastPacket?.alchemy || (packet.npc && current.id !== packet.npc)) return;
    Object.assign(lastPacket.alchemy, {skill:packet.skill, recipes:packet.recipes});
    lastPacket.inventory = packet.inventory;
  }
  function blacksmithingUpdate(packet) {
    if (!current || !lastPacket?.blacksmithing || (packet.npc && current.id !== packet.npc)) return;
    Object.assign(lastPacket.blacksmithing, {skill:packet.skill, maxSkill:packet.maxSkill, training:packet.training, recipes:packet.recipes});
    lastPacket.inventory = packet.inventory;
    City.shopGold(packet.gold);
  }
  function close(resume=true) {window.Transmog?.close();window.FisherWorkshop?.close();window.Blacksmithing?.close();window.Alchemy?.close();clearTimeout(acceptTimer);pendingAccept=null;window.Inventory?.hideTooltip();window.Shop?.close();if(!current)return;current=null;view={kind:'gossip'};$('npc-dialogue').hidden=true;if(resume){Field.setPaused(false);previousFocus?.focus?.({preventScroll:true});}}
  for(const b of $('npc-dialogue').querySelectorAll('.quest-mobile-tabs button'))b.addEventListener('click',()=>questPane(b.dataset.questPane));
  $('npc-x').addEventListener('click',()=>close());
  $('npc-quest-close')?.addEventListener('click',()=>close());
  $('npc-back').addEventListener('click',()=>{const previous=view.kind==='merchant'?'buy':view.kind;show({kind:'gossip'},`[data-view="${previous}"]`);});
  $('npc-dialogue').addEventListener('keydown',event=>{
    if(event.key==='Tab') {const buttons=[...$('npc-dialogue').querySelectorAll('button:not(:disabled)')].filter(b=>b.offsetParent);const first=buttons[0],last=buttons.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
  });
  window.City={pane,glowing,portraitTo:portrait,signHeight,nameplateTop:n=>headTop(n)+24,inside,spriteBox,stoneTile,drawObject,sweepSprites,prepare:o=>drawObject(null,o,0,0),get spriteInfo(){return spriteInfo();},animateObject,drawNpc,drawNpcPlate,drawPlaza,update,routePoint,art,kit,get npcs(){return folkOf(Field.zone||0);},npcsOf:folkOf,refresh(){if(current&&lastPacket)render();},dialogue,close,acceptQuest,blacksmithingUpdate,alchemyUpdate,shopGold(gold) { if(lastPacket) lastPacket.gold=gold; $('npc-gold').innerHTML=`${Locale.translate('Your purse:')} ${Money.html(gold)}`; },get open(){return !!current;}};
})();
