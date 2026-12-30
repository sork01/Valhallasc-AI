'use strict';
// Iron courts suspended over the first forge. The visible banks use the collision floor mask.
(()=>{
  const {iso,poly}=City.kit,TAU=Math.PI*2;
  const C={ink:'#160f18',basalt:'#302b36',edge:'#827c87',iron:'#504852',hot:'#ff9751',lava:'#ed512e',cyan:'#77e5df',pink:'#f281be',pale:'#fff0ce'};
  const line=(g,p,c,w=2)=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.strokeStyle=c;g.lineWidth=w;g.lineJoin='round';g.lineCap='round';g.stroke();};
  const oval=(g,x,y,rx,ry,c,edge=C.ink,w=2)=>{g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);g.fillStyle=c;g.fill();if(edge){g.strokeStyle=edge;g.lineWidth=w;g.stroke();}};
  const beam=(g,p,w=12,c=C.iron)=>{line(g,p,C.ink,w+5);line(g,p,c,w);line(g,p.map(([x,y])=>[x-2,y-2]),C.edge,2);};
  const floor=(z,x,y)=>z.forgeFloor?.[y]?.[x]==='=';
  const hall=(z,x,y)=>z.forgeHalls?.find(h=>((x-h.x)/h.rx)**2+((y-h.y)/h.ry)**2<1);
  function ground(x,y,tone,alt,z){
    const h=hall(z,x,y),edge=!floor(z,x-1,y)||!floor(z,x+1,y)||!floor(z,x,y-1)||!floor(z,x,y+1);
    return edge?'#87716b':h?`hsl(${h.id==='throne'?343:260},${h.id==='rhythm'?16:9}%,${25+tone*9+(x+y)%2}%)`:`hsl(275,8%,${30+tone*8+alt*.4}%)`;
  }
  function detail(g,px,py,x,y,tw,th,z){      // (the slabs themselves are painted by floors.js) inlays of the rhythm court, and the kerb over the melt
    const at=(u,v)=>[px+(u-v)*tw/2,py+th/2+(u+v)*th/2],path=p=>{g.beginPath();p.forEach(([X,Y],i)=>i?g.lineTo(X,Y):g.moveTo(X,Y));g.closePath();},fill=(p,c)=>{path(p);g.fillStyle=c;g.fill();},R=k=>Math.abs(Math.sin(x*127.1+y*311.7+k*74.7)*43758.5453)%1;
    const h=hall(z,x,y);
    if(h?.id==='rhythm'&&x%4===0&&y%4===0){      // a pane of rose glass let into the stone, framed in steel, lit from under
      const ring=q=>[at(-q,-q),at(q,-q),at(q,q),at(-q,q)];fill(ring(.47),'#17121c');fill(ring(.43),'#77717f');fill(ring(.39),'#3b3542');const [cx,cy]=at(0,0),G=g.createRadialGradient(cx,cy,2,cx,cy,tw*.42);G.addColorStop(0,'#ffd3ee');G.addColorStop(.32,'#d877b4');G.addColorStop(1,'#5a2c55');fill(ring(.35),G);
      g.save();path(ring(.35));g.clip();g.strokeStyle='rgba(36,16,36,.62)';g.lineWidth=1.6;g.beginPath();for(const [a,c] of [[[-.35,0],[.35,0]],[[0,-.35],[0,.35]]]){g.moveTo(...at(...a));g.lineTo(...at(...c));}g.stroke();fill([at(-.35,-.35),at(.02,-.35),at(-.35,.20)],'rgba(255,240,252,.26)');g.restore();line(g,[at(-.43,.43),at(-.43,-.43),at(.43,-.43)],'rgba(232,226,240,.5)',1);
    }
    for(const [dx,dy,A,B] of [[-1,0,[-.5,.5],[-.5,-.5]],[0,-1,[-.5,-.5],[.5,-.5]],[1,0,[.5,-.5],[.5,.5]],[0,1,[.5,.5],[-.5,.5]]])if(!floor(z,x+dx,y+dy)){
      const near=dx+dy>0,nx=dx*.17,ny=dy*.17,a=at(...A),b=at(...B),c=at(B[0]-nx,B[1]-ny),d=at(A[0]-nx,A[1]-ny),T=near?26:0;
      if(near){      // its outer face: two courses of black stone, scorched and lit from the melt below
        const lit=dy>0,G=g.createLinearGradient(0,Math.min(a[1],b[1]),0,Math.max(a[1],b[1])+T);G.addColorStop(0,lit?'#5d535f':'#433b48');G.addColorStop(.62,lit?'#46343a':'#342830');G.addColorStop(1,'#a4481f');fill([a,b,[b[0],b[1]+T],[a[0],a[1]+T]],G);
        const F=(u,z)=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u+z];g.strokeStyle='rgba(12,8,14,.62)';g.lineWidth=1.4;g.beginPath();g.moveTo(...F(0,13));g.lineTo(...F(1,13));for(const [u,z0,z1] of [[.5+(R(1)-.5)*.2,0,13],[.02,13,T],[.70+(R(2)-.5)*.2,13,T]]){g.moveTo(...F(u,z0));g.lineTo(...F(u,z1));}g.stroke();
        g.strokeStyle='rgba(255,206,160,.13)';g.beginPath();g.moveTo(...F(0,14.4));g.lineTo(...F(1,14.4));g.stroke();
      }
      const tone=k=>{const q=Math.round(92+R(k)*26);return `rgb(${q+6},${q-3},${q})`;},M=.44+R(3)*.12,m=[a[0]+(b[0]-a[0])*M,a[1]+(b[1]-a[1])*M],n=[d[0]+(c[0]-d[0])*M,d[1]+(c[1]-d[1])*M];fill([a,m,n,d],tone(4));fill([m,b,c,n],tone(5));      // two kerb stones a tile
      line(g,[d,c],'rgba(14,9,16,.72)',2);line(g,[m,n],'rgba(14,9,16,.6)',1.4);line(g,[a,b],near?'rgba(255,176,112,.85)':'rgba(20,12,18,.8)',near?1.6:2);if(!near)line(g,[[d[0],d[1]-1.4],[c[0],c[1]-1.4]],'rgba(236,222,226,.26)',1);
      if((x*3+y*5)%4===0){const [sx,sy]=[(m[0]+n[0]+b[0]+c[0])/4,(m[1]+n[1]+b[1]+c[1])/4];oval(g,sx,sy+.8,3.6,2.3,'#1c161f',null);oval(g,sx,sy,3,1.9,'#a79ca6',null);oval(g,sx-.7,sy-.6,1.2,.7,'#efe6ec',null);}      // a bolt
    }
  }
  City.art.cf_lantern={box:[110,180,55,150],draw(g,o){
    beam(g,[[0,4],[0,-87]],10);poly(g,[[-16,-86],[0,-112],[16,-86],[9,-61],[-9,-61]],C.iron,C.ink,3);
    oval(g,0,-85,7,13,o.v%2?C.pink:C.cyan,C.pale,1);
  }};
  City.art.cf_pylon={box:[250,420,125,350],draw(g,o){
    poly(g,[[-35,12],[-44,-208],[-24,-264],[20,-282],[42,-208],[34,12],[0,30]],C.basalt,C.ink,4);
    line(g,[[-22,-17],[-29,-202],[-12,-242]],o.v%2?C.pink:C.cyan,6);
    for(let k=0;k<5;k++)oval(g,12,-34-k*35,23,10,C.iron,C.edge,2);
    beam(g,[[0,-272],[31,-315],[59,-320]],11);oval(g,59,-306,18,24,C.iron,C.edge,4);
  }};
  City.art.cf_chain={box:[620,350,310,290],draw(g){
    for(let s of [-1,1])beam(g,[[s*205,16],[s*180,-218]],27);
    for(let k=0;k<11;k++){const x=-180+k*36,y=-184+Math.sin(k*Math.PI/10)*65;
      oval(g,x,y,k%2?13:23,k%2?25:13,C.basalt,C.edge,5);}
  }};
  City.art.cf_bellows={box:[520,440,260,360],draw(g){
    for(let s of [-1,1]){poly(g,[[s*14,-30],[s*168,-70],[s*137,-219],[s*36,-234]],C.iron,C.ink,5);
      for(let j=0;j<6;j++)line(g,[[s*(41+j*18),-73-j*2],[s*(33+j*17),-214+j*2]],'#201b25',8);}
    beam(g,[[-28,0],[-28,-256],[28,-256],[28,0]],19);oval(g,0,-179,26,45,C.hot,C.ink,4);
  }};
  City.art.cf_anvil={box:[400,300,200,240],draw(g){
    if(window.Wilds){      // forged iron: a bright worn face, a horn, a waist in shadow, scale and rust below
      const W=Wilds,iron=(P,a,b,x0,x1)=>{const q=g.createLinearGradient(x0,0,x1,0);q.addColorStop(0,a);q.addColorStop(.45,b);q.addColorStop(1,'#1f242c');poly(g,P,q,C.ink,3);W.mat.weather(g,P,{moss:0,grain:1.2,streak:1});};
      W.pool(g,6,6,128,30,'20,12,16',.55);iron([[-104,8],[-88,-8],[-44,-14],[44,-14],[88,-8],[104,8],[96,18],[-96,18]],'#5b6470','#444d59',-100,100);iron([[-46,-72],[46,-72],[30,-44],[34,-22],[52,-10],[-52,-10],[-34,-22],[-30,-44]],'#59626e','#3c444f',-50,50);
      iron([[-96,-112],[88,-112],[88,-84],[52,-68],[-56,-68],[-96,-88]],'#707b88','#4d5662',-96,90);const h=g.createLinearGradient(0,-116,0,-78);h.addColorStop(0,'#a9b6c2');h.addColorStop(.4,'#66717d');h.addColorStop(1,'#262c35');g.beginPath();g.moveTo(86,-113);g.quadraticCurveTo(124,-114,152,-104);g.quadraticCurveTo(128,-86,86,-82);g.closePath();g.fillStyle=h;g.fill();g.strokeStyle=C.ink;g.lineWidth=3;g.stroke();
      const T=[[-96,-112],[-74,-126],[98,-126],[88,-112]];poly(g,T,'#aebac5',C.ink,3);W.mat.weather(g,T,{moss:0,grain:1.6,streak:0});line(g,[[-90,-113],[86,-113]],'#e6eef4',2);poly(g,[[-78,-116],[-70,-122],[-58,-122],[-66,-116]],'#20262e',null);for(const [x,y,l]of [[-30,-120,24],[10,-117,30],[48,-121,18]])line(g,[[x,y],[x+l,y-1.5]],'rgba(40,48,58,.5)',1.1);
      for(let i=0;i<26;i++){const x=Math.sin(i*7.3)*90,y=-86+(i*37%96);if(Math.abs(x)>40&&y>-66&&y<-12)continue;g.fillStyle=i%2?'rgba(150,78,42,.34)':'rgba(96,48,30,.36)';g.beginPath();g.ellipse(x,y,2+i%4*1.6,1.4+i%3,0,0,TAU);g.fill();}return;
    }
    poly(g,[[-91,-116],[85,-116],[136,-91],[69,-68],[43,-65],[31,-14],[67,4],[-68,4],[-31,-14],[-44,-71],[-91,-82]],C.iron,C.ink,5);
    line(g,[[-88,-109],[77,-109],[121,-92]],C.cyan,4);beam(g,[[-100,9],[99,9]],20);
  }};
  City.art.cf_furnace={box:[440,480,220,400],draw(g){
    if(window.Wilds){      // a hearth of black stone: battered walls, an arched mouth full of coals behind bars, two flues
      const W=Wilds,M=W.mat;g.save();W.pool(g,0,8,190,60,'255,110,40',.30);
      for(const s of [-1,1])M.ashlar(g,M.face([s*58-13,-346],[s*58+13,-346],[s*58+15,-262],[s*58-15,-262]),s<0?'#5d5763':'#3f3a45',11,15);for(const s of [-1,1]){poly(g,[[s*58-17,-352],[s*58+17,-352],[s*58+15,-340],[s*58-15,-340]],'#6d6671',C.ink,2);W.pool(g,s*58,-354,26,12,'255,130,60',.5);}
      poly(g,[[-108,15],[-108,-213],[-62,-280],[62,-280],[108,-213],[108,15]],'#2a262f',C.ink,5);M.ashlar(g,M.face([-106,-212],[106,-212],[106,14],[-106,14]),'#4b4652',19,38);M.ashlar(g,M.face([-62,-278],[62,-278],[106,-213],[-106,-213]),'#6a6470',16,32);
      const mouth=q=>{g.beginPath();g.moveTo(-62*q,-30);g.lineTo(-62*q,-150);g.quadraticCurveTo(-60*q,-206*q-4,0,-208*q);g.quadraticCurveTo(60*q,-206*q-4,62*q,-150);g.lineTo(62*q,-30);g.closePath();};
      mouth(1.17);g.fillStyle='#1b1820';g.fill();for(let i=0;i<13;i++){const a=Math.PI*(1+i/12),x=Math.cos(a)*67,y=-150+Math.sin(a)*60;g.save();g.translate(x,y);g.rotate(a+Math.PI/2);g.fillStyle=W.mix('#7d7580',i%2?'#2a2630':'#b0a6a8',.22);g.fillRect(-8,-8,16,15);g.strokeStyle='#17141b';g.lineWidth=1.5;g.strokeRect(-8,-8,16,15);g.restore();}
      mouth(1);const q=g.createLinearGradient(0,-206,0,-30);q.addColorStop(0,'#5c1710');q.addColorStop(.45,'#c4401c');q.addColorStop(.8,'#ff8c36');q.addColorStop(1,'#ffd27a');g.fillStyle=q;g.fill();g.save();mouth(1);g.clip();const rnd=Flora.rngf(9);for(let i=0;i<70;i++){const x=(rnd()-.5)*120,y=-32-rnd()*rnd()*60,r=5+rnd()*8;g.fillStyle=['#2a1512','#7a2414','#e0581e','#ffb04e'][rnd()*4|0];g.beginPath();g.ellipse(x,y,r,r*.7,rnd()*3,0,TAU);g.fill();}W.pool(g,0,-60,90,60,'255,190,90',.45);g.restore();
      for(let x=-48;x<=48;x+=24){line(g,[[x,-196+Math.abs(x)*.5],[x,-30]],'#120e12',8);line(g,[[x-1.5,-194+Math.abs(x)*.5],[x-1.5,-32]],'#6a4a44',2);}line(g,[[-62,-112],[62,-112]],'#120e12',7);line(g,[[-62,-114],[62,-114]],'#6a4a44',1.6);poly(g,[[-74,-32],[74,-32],[82,-16],[-82,-16]],'#6f6872',C.ink,2.5);g.restore();return;
    }
    poly(g,[[-104,15],[-108,-213],[-62,-278],[62,-278],[108,-213],[104,15]],C.basalt,C.ink,5);
    poly(g,[[-63,-31],[-65,-178],[-41,-211],[41,-211],[65,-178],[63,-31]],C.hot,C.lava,8);
    for(let x=-48;x<=48;x+=24)beam(g,[[x,-198],[x,-35]],8);
    for(let s of [-1,1])beam(g,[[s*58,-276],[s*58,-337]],23);
  }};
  City.art.cf_valve={box:[360,300,180,240],draw(g){
    beam(g,[[0,12],[0,-124]],24);oval(g,0,-142,74,55,C.basalt,C.ink,6);
    for(let i=0;i<6;i++){const a=i*TAU/6;beam(g,[[0,-142],[Math.cos(a)*66,-142+Math.sin(a)*48]],9,C.hot);}
    oval(g,0,-142,17,14,C.cyan,C.ink,3);
  }};
  City.art.cf_quench={box:[460,300,230,230],draw(g){
    oval(g,0,-18,153,64,C.iron,C.ink,6);oval(g,0,-27,130,49,'#33575d',C.cyan,4);
    for(let k=0;k<4;k++){const x=-80+k*55;beam(g,[[x,-63],[x,-126]],9);oval(g,x,-132,11,19,C.cyan,C.ink,2);}
  }};
  City.art.cf_speaker={box:[390,420,195,350],draw(g){
    for(let s of [-1,1]){poly(g,[[s*25,8],[s*139,8],[s*139,-255],[s*25,-255]],C.basalt,C.ink,5);
      for(let k=0;k<2;k++){oval(g,s*82,-64-k*119,43,47,'#211c2b',C.pink,5);oval(g,s*82,-64-k*119,18,20,C.iron,C.edge,3);}}
  }};
  City.art.cf_mirror={box:[400,430,200,360],draw(g){
    beam(g,[[-85,15],[-85,-211],[0,-287],[85,-211],[85,15]],20);
    poly(g,[[-64,-16],[-64,-191],[0,-251],[64,-191],[64,-16]],'#a3bbbf',C.cyan,6);
    line(g,[[-43,-38],[37,-179]],C.pale,7);line(g,[[-38,-110],[20,-212]],'#dce8e4',3);
  }};
  City.art.cf_throne={box:[780,670,390,570],draw(g){
    for(let s of [-1,1]){poly(g,[[s*44,16],[s*220,16],[s*190,-138],[s*113,-150]],C.basalt,C.ink,6);
      beam(g,[[s*113,-151],[s*131,-371],[s*73,-475]],29);line(g,[[s*129,-162],[s*140,-351]],C.hot,6);}
    poly(g,[[-101,-107],[-113,-360],[0,-432],[113,-360],[101,-107]],C.iron,C.ink,7);
    for(let k=0;k<9;k++){const x=-80+k*20;line(g,[[x,-122],[x,-330-Math.abs(x)*.4]],k%2?C.pink:C.cyan,5);}
    oval(g,0,-318,37,53,C.hot,C.ink,5);beam(g,[[-104,-105],[104,-105]],34,C.basalt);
    poly(g,[[-153,47],[153,47],[111,-43],[-111,-43]],C.iron,C.ink,5);
  }};
  City.art.cf_rally={box:[210,130,105,80],draw(g,o){
    oval(g,0,0,64,27,C.iron,C.ink,4);oval(g,0,-4,43,18,C.basalt,C.cyan,3);
    g.font='24px "Jua", sans-serif';g.textAlign='center';g.fillStyle=C.pale;g.fillText(String(o.v+1),0,-1);
  }};
  City.art.cf_vent={box:[230,150,115,90],draw(g){
    oval(g,0,0,72,29,C.basalt,C.ink,4);oval(g,0,-5,54,21,'#b74733',C.hot,3);
    for(let x=-36;x<=36;x+=18)line(g,[[x-14,-16],[x+14,8]],C.iron,7);
    line(g,[[-53,9],[-27,22],[26,22],[53,9]],C.edge,3);
  }};
  City.art.cf_lavafall={box:[520,620,260,210],draw(g){
    poly(g,[[-115,-54],[-64,-103],[45,-90],[104,-28],[77,24],[-76,30]],C.basalt,C.ink,5);
    const gr=g.createLinearGradient(0,-61,0,338);gr.addColorStop(0,C.pale);gr.addColorStop(.3,C.hot);gr.addColorStop(1,'#ba3b2d');
    poly(g,[[-58,-53],[52,-53],[47,294],[13,343],[-33,308]],gr,C.lava,5);
    for(let k=0;k<6;k++)line(g,[[-42+k*16,-40],[-35+k*14,150],[k*7-15,302]],k%2?C.hot:C.pale,k%2?5:3);
    oval(g,0,-54,62,22,C.hot,C.pale,4);
  }};
  City.art.cf_gateway={box:[420,390,210,320],draw(g){for(let s of [-1,1])beam(g,[[s*104,10],[s*104,-202],[s*45,-263]],25);beam(g,[[-44,-262],[44,-262]],22);}};
  // The melt round the courts. A square is painted coarsely the moment it is needed and again, finely, in the spare time of the next frames.
  const moltenChunks=new WeakMap(),LAVA_CHUNK=8,ROUGH=7,FINE=26;let due=[],timer=0;
  function rows(z,cx,cy,RES){
    const x0=cx*LAVA_CHUNK,y0=cy*LAVA_CHUNK,c=document.createElement('canvas');c.width=c.height=LAVA_CHUNK*RES+2;
    const g=c.getContext('2d'),pixels=g.createImageData(c.width,c.height),banks=[];
    // Match the river's cooled shoreline against the actual floor, including bridges.
    for(let y=y0-2;y<=y0+LAVA_CHUNK+1;y++)for(let x=x0-2;x<=x0+LAVA_CHUNK+1;x++)
      if(floor(z,x,y)&&(!floor(z,x-1,y)||!floor(z,x+1,y)||!floor(z,x,y-1)||!floor(z,x,y+1)))banks.push([x,y]);
    let py=0;return {c,RES,run(until){for(;py<c.height;py++){if(until&&performance.now()>until)return false;for(let px=0;px<c.width;px++){
      const x=x0+(px-.5)/RES,y=y0+(py-.5)/RES;let edge=Infinity;
      for(const [bx,by]of banks){const dx=Math.max(bx-x,0,x-bx-1),dy=Math.max(by-y,0,y-by-1);if(dx<1.5&&dy<1.5)edge=Math.min(edge,Math.hypot(dx,dy));}
      const q=EmberwakeArt.calderaColor(x,y,edge),n=(py*c.width+px)*4;pixels.data[n]=q[0];pixels.data[n+1]=q[1];pixels.data[n+2]=q[2];pixels.data[n+3]=255;
    }}g.putImageData(pixels,0,0), window.giveBack?.(pixels);return true;}};
  }
  function refine(){timer=0;const until=performance.now()+6;while(due.length&&performance.now()<until){const [cache,key,job]=due[0];if(!cache.has(key)){due.shift();continue;}if(!job.run(until))break;const was=cache.get(key);cache.set(key,job);was.c.width=was.c.height=1;due.shift();}if(due.length)timer=setTimeout(refine,16);}
  function moltenChunk(z,cx,cy){
    let cache=moltenChunks.get(z);if(!cache){cache=new Map();moltenChunks.set(z,cache);}
    const key=cx+','+cy;
    if(cache.has(key)){const c=cache.get(key);cache.delete(key);cache.set(key,c);return c;}
    const c=rows(z,cx,cy,ROUGH);c.run();cache.set(key,c);due.push([cache,key,rows(z,cx,cy,FINE)]);if(!timer)timer=setTimeout(refine,30);
    if(cache.size>72){const k=cache.keys().next().value;cache.get(k).c.width=1;cache.delete(k);}
    return c;
  }
  function background(g,w,h,t,z,cx,cy,tw=88,th=44){
    g.fillStyle='#292533';g.fillRect(0,0,w,h);
    const corners=[[0,0],[w,0],[w,h],[0,h]].map(([x,y])=>[(x-w/2+cx)/tw+(y-h/2+cy)/th,
      (y-h/2+cy)/th-(x-w/2+cx)/tw]);
    const minX=Math.floor(Math.min(...corners.map(p=>p[0]))/LAVA_CHUNK),maxX=Math.floor(Math.max(...corners.map(p=>p[0]))/LAVA_CHUNK);
    const minY=Math.floor(Math.min(...corners.map(p=>p[1]))/LAVA_CHUNK),maxY=Math.floor(Math.max(...corners.map(p=>p[1]))/LAVA_CHUNK);
    g.save();g.imageSmoothingEnabled=true;
    g.transform(tw/2,th/2,-tw/2,th/2,w/2-cx,h/2-cy);
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
      const left=(x-y-1)*LAVA_CHUNK*tw/2+w/2-cx,top=(x+y)*LAVA_CHUNK*th/2+h/2-cy;
      if(left>w||left+LAVA_CHUNK*tw<0||top>h||top+LAVA_CHUNK*th<0)continue;
      const m=moltenChunk(z,x,y),pad=1/m.RES;
      g.drawImage(m.c,x*LAVA_CHUNK-pad,y*LAVA_CHUNK-pad,LAVA_CHUNK+2*pad,LAVA_CHUNK+2*pad);
    }
    g.restore();
  }
  function portal(g,p,sx,sy,t){
    g.save();g.translate(sx,sy);for(let s of [-1,1])beam(g,[[s*64,8],[s*65,-127],[s*26,-176]],18);
    const gr=g.createRadialGradient(0,-80,3,0,-80,67);gr.addColorStop(0,C.pale);gr.addColorStop(.4,C.hot);gr.addColorStop(1,'#5b2637');
    oval(g,0,-85,49,72,gr,C.ink,4);line(g,[[-37,-29],[-37,-122],[0,-159],[37,-122],[37,-29]],C.cyan,3);
    for(let k=0;k<3;k++)oval(g,-40+k*40,-181-(k%2)*8,8,12,C.iron,C.edge,3);
    g.font='15px "Jua",sans-serif';g.textAlign='center';g.strokeStyle=C.ink;g.lineWidth=4;g.fillStyle=C.pale;
    const name=window.Locale?.translate(p.name)||p.name;g.strokeText(name,0,-216);g.fillText(name,0,-216);g.restore();
  }
  window.ChainedForgeArt={floor,ground,detail,background,portal};
})();
