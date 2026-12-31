'use strict';
// Basalt terraces and molten river: every lava footprint matches map collision.
(() => {
  const {iso,poly}=City.kit,TAU=Math.PI*2;
  const C={ink:'#201e2b',rock:'#484552',light:'#77717a',iron:'#3b4350',hot:'#f1803c',pale:'#ffdc8d',cyan:'#8fc6d0'};
  const line=(g,p,c,w=2)=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.strokeStyle=c;g.lineWidth=w;g.lineJoin='round';g.stroke();};
  const oval=(g,x,y,rx,ry,c,edge=C.ink)=>{g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);g.fillStyle=c;g.fill();if(edge){g.strokeStyle=edge;g.lineWidth=3;g.stroke();}};
  const beam=(g,p,w=12,c=C.iron)=>{line(g,p,C.ink,w+5);line(g,p,c,w);};
  const chain=(g,x,y,n)=>{for(let j=0;j<n;j++){oval(g,x+Math.sin(j)*3,y+j*19,10,15,C.light);oval(g,x+Math.sin(j)*3,y+j*19,4,8,C.ink,null);}};
  City.art.ew_basalt={box:[240,280,120,230],draw(g,o){
    const h=70+(Math.floor(o.x*7)%4)*23;
    for(const [x,y,k]of [[-32,7,.7],[26,12,.9],[0,0,1]]){
      poly(g,[[x-23,y],[x-23,y-h*k],[x,y-h*k-14],[x+24,y-h*k],[x+24,y],[x,y+12]],C.rock,C.ink,3);
      poly(g,[[x,y+12],[x,y-h*k-14],[x+24,y-h*k],[x+24,y]],'#393843',C.ink,2);
      line(g,[[x-17,y-h*k+4],[x,y-h*k-7],[x+17,y-h*k+3]],C.light,2);
    }
  }};
  // Lava is painted once as continuous terrain, never as repeated object stamps.
  City.art.ew_lava={box:[1,1,0,0],draw(){}};
  // A mountain of the painted atlas: three sizes (`v`), its foot the collision circle. Ochre rock, a dark lee side, snow on top.
  const PEAK=[4.6,5.2,6.1];
  City.art.crag_peak={box:[820,840,410,630],occludes:true,draw(g,o){
    const size=PEAK[Math.min(o.v||0,2)],W=size*62.2,D=size*31.1,H=size*96,ax=((o.v||0)-1)*10,top=[ax,-H];
    const edge=[];for(let i=0;i<=10;i++){const a=Math.PI*i/10;edge.push([Math.cos(a)*W,Math.sin(a)*D]);}
    const left=[-W,0],right=[W,0],foot=[W*.16,D];
    poly(g,[top,left,...edge.slice(5).reverse(),foot],'#a2653a',C.ink,3);
    poly(g,[top,foot,...edge.slice(0,4).reverse(),right],'#5e3a2c',C.ink,3);
    // strata and gullies follow the two faces down
    for(const [t,k] of [[.22,.5],[.4,-.34],[.55,.18],[.7,-.62],[.34,.72]]){
      const y=-H*(1-t*.9),x=ax*(1-t)+W*t*k;
      line(g,[[x,y],[x+W*.06*Math.sign(k||1),y+H*.12],[x+W*.02,y+H*.2],[x+W*.1*Math.sign(k||1),y+H*.32]],k<0?'#6e4630':'#3c2622',3);
    }
    poly(g,[top,[ax-W*.24,-H*.72],[ax-W*.14,-H*.76],[ax-W*.08,-H*.66],[ax+W*.02,-H*.75],[ax+W*.1,-H*.68],[ax+W*.22,-H*.74]],'#efeae2',C.ink,2.5);
    poly(g,[top,[ax+W*.02,-H*.75],[ax+W*.1,-H*.68],[ax+W*.22,-H*.74]],'#b7c0cc','#b7c0cc',1);
  }};
  const lavaPieces=z=>z.objects.filter(o=>o.kind==='ew_lava'||(z.theme==='ember'&&o.kind==='lava'));
  const moltenCache=new WeakMap();
  const hash=(x,y)=>{let n=Math.imul(x|0,374761393)^Math.imul(y|0,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
  const smooth=t=>t*t*(3-2*t),mix=(a,b,t)=>a+(b-a)*t;
  function noise(x,y){
    const ix=Math.floor(x),iy=Math.floor(y),u=smooth(x-ix),v=smooth(y-iy);
    return mix(mix(hash(ix,iy),hash(ix+1,iy),u),mix(hash(ix,iy+1),hash(ix+1,iy+1),u),v);
  }
  // Shared molten crust, fissures and cooled banks, sampled in world coordinates.
  function moltenColor(x,y,edge=Infinity,openFlow=false){
    const drift=noise(x*.31,y*.47),warp=noise(x*.74+19,y*.49-31);
    if(openFlow){
      // Crags' narrow rivers need open molten centres. The caldera's broad
      // crust plates and metre-wide cooled banks made these look walkable.
      // Hottest where it runs deepest, skinned over towards the sides; rafts of crust ride on it, each lit from below round its rim.
      const chill=.10+noise(x*2.3,y*2.3)*.13+noise(x*7,y*7)*.05,depth=smooth(Math.max(0,Math.min(1,(edge-chill)/1.5))),q=1.25,u=(x+warp*1.1+noise(x*2.6,y*2.6)*.35)*q,v=(y+drift*1.1+noise(x*2.6+9,y*2.6-4)*.35)*q,ix=Math.floor(u),iy=Math.floor(v);
      let first=1e9,second=1e9,seed=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const gx=ix+dx,gy=iy+dy,h=hash(gx+7,gy-3),d=(u-gx-.12-h*.76)**2+(v-gy-.12-hash(gx+83,gy-29)*.76)**2;if(d<first){second=first;first=d;seed=h;}else if(d<second)second=d;}
      const gap=Math.sqrt(second)-Math.sqrt(first),plate=smooth(Math.max(0,Math.min(1,(gap-.06-warp*.08)*9))),raft=seed>.925?smooth(Math.max(0,Math.min(1,(gap-.10-warp*.10)*13))):0,swirl=noise(x*2.1+drift*5,y*2.1-warp*5),fine=noise(x*6.5+swirl*3,y*6.5),vein=Math.exp(-Math.abs(noise(x*1.5+warp*2,y*1.5+drift*2)-.5)*26);
      let heat=.30+depth*.16+(swirl-.5)*.40+(fine-.5)*.14+vein*.30+Math.exp(-gap*12)*.16-plate*(.10+seed*.26);heat=Math.max(0,Math.min(1,heat));
      const ramp=[[186,26,14],[212,44,14],[240,78,18],[255,130,34],[255,216,112]],k=heat*3.999,a=ramp[k|0],b2=ramp[(k|0)+1],f=k-(k|0);let R=mix(a[0],b2[0],f),G=mix(a[1],b2[1],f),B=mix(a[2],b2[2],f);
      if(raft>0){const rim=Math.exp(-(gap-.10)*13),grain=noise(x*13,y*13),lift=noise(x*4,y*4);R=mix(R,44+grain*26+lift*14+rim*150,raft);G=mix(G,28+grain*18+lift*10+rim*40,raft);B=mix(B,30+grain*16+lift*10+rim*4,raft);}
      // the chilled levee: black and rough, with the melt showing in a line under its lip
      const lip=Math.exp(-Math.abs(edge-chill-.03)*26),bank=smooth(Math.max(0,Math.min(1,(chill-edge)*16))),grit=noise(x*15,y*15);R=mix(R+lip*50,40+grit*30,bank);G=mix(G+lip*44,28+grit*20,bank);B=mix(B+lip*10,28+grit*18,bank);
      return [Math.min(255,R),Math.min(255,G),Math.min(255,B),Math.round(255*smooth(Math.max(0,Math.min(1,edge*2.4))))];      // the same footprint as every other lava: its banks are the obstacles
    }
    const u=(x+warp*2.6+noise(x*1.1,y*1.3)*.7)/1.8,v=(y+drift*2.5+noise(x*1.4+9,y*.9)*.7)/1.4;
    const ix=Math.floor(u),iy=Math.floor(v);
    let first=1e9,second=1e9,seed=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const gx=ix+dx,gy=iy+dy,h=hash(gx,gy);
      const sx=gx+.16+h*.68,sy=gy+.16+hash(gx+83,gy-29)*.68;
      const d=(u-sx)**2+(v-sy)**2;
      if(d<first){second=first;first=d;seed=h;}else if(d<second)second=d;
    }
    const gap=Math.sqrt(second)-Math.sqrt(first);
    const crust=seed>.22&&gap>.105+warp*.075;
    const bank=Math.max(0,Math.min(1,(.72+noise(x*2,y*2)*.65-edge)*1.8));
    let r,g,b;
    if(crust){
      const rim=Math.exp(-gap*9),grain=noise(x*8,y*8);
      r=34+grain*22+rim*145;g=29+grain*16+rim*32;b=31+grain*14;
    }else{
      const heat=Math.max(0,Math.min(1,.28+drift*.55+Math.exp(-gap*18)*.32));
      r=239+heat*16;g=71+heat*155;b=7+heat*91;
    }
    const grain=noise(x*6+80,y*6-21);
    return [mix(r,29+grain*19,bank),mix(g,27+grain*15,bank),mix(b,30+grain*13,bank),
      Math.round(255*smooth(Math.max(0,Math.min(1,edge*2.4))))];
  }
  // One ground chunk at a time, straight from the collision circles: a whole-zone texture was 4320 x 2800 px once the Crags' rivers spread over the map.
  const MOLTEN_RES=12,FLOW_RES=26,HALO=1.5;      // the Crags' rivers are finer, and light the ground beside them (`shine`, a layer of its own under the melt)
  // ---- the broad lava of the caldera and of the forge: slabs of cooled crust adrift on melt, sampled in world coordinates ----
  const LAT=(()=>{const T=new Float32Array(65536);for(let i=0;i<65536;i++)T[i]=hash(i&255,(i>>8)+911);return T;})(),cell=(x,y)=>LAT[(y&255)<<8|x&255];
  function vn(x,y){const ix=Math.floor(x),iy=Math.floor(y);let u=x-ix,v=y-iy;u=u*u*(3-2*u);v=v*v*(3-2*v);const a=cell(ix,iy),b=cell(ix+1,iy),c=cell(ix,iy+1),d=cell(ix+1,iy+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
  const sat=t=>t<0?0:t>1?1:t,step=t=>{t=sat(t);return t*t*(3-2*t);},MELT=[[118,16,10],[190,38,12],[236,86,16],[255,146,38],[255,204,74],[255,228,112]];
  function calderaColor(x,y,edge=Infinity){
    const drift=vn(x*.31,y*.47),warp=vn(x*.74+19,y*.49+31),chip=(vn(x*4.6,y*4.6)-.5)*.10+(vn(x*12,y*12)-.5)*.045;
    const u=(x+warp*2.6+vn(x*1.1,y*1.3)*.7)/1.8,v=(y+drift*2.5+vn(x*1.4+9,y*.9)*.7)/1.4,ix=Math.floor(u),iy=Math.floor(v);
    let first=1e9,second=1e9,seed=0,du=0,dv=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const gx=ix+dx,gy=iy+dy,h=cell(gx,gy),a=u-gx-.16-h*.68,b=v-gy-.16-cell(gx+83,gy+29)*.68,d=a*a+b*b;if(d<first){second=first;first=d;seed=h;du=a;dv=b;}else if(d<second)second=d;}
    const gap=Math.sqrt(second)-Math.sqrt(first)+chip,crust=seed>.31?step((gap-.12-warp*.07)*13):0;
    let r=0,g=0,b=0;
    if(crust<1){      // the melt: hottest along the middle of a crack and where it wells up, dulled by a skin that tears as it is pulled along
      const swirl=vn(x*1.5+warp*4,y*1.5-drift*4),pull=vn(x*3.4+swirl*3.4,y*1.3-swirl*2.2),skin=step((vn(x*1.9+swirl*2.6+50,y*1.9+drift*3)-.52)*6),fine=vn(x*9+swirl*5,y*9);
      let q=.40+(swirl-.5)*.55+(pull-.5)*.42+(fine-.5)*.12+Math.exp(-Math.max(0,gap)*13)*.30-skin*(seed>.31?.10:.30)*(1-Math.exp(-Math.abs(pull-.5)*22)*.0)+Math.exp(-Math.abs(pull-.5)*34)*.16;
      q=sat(q)*4.999;const a=MELT[q|0],c=MELT[(q|0)+1],f=q-(q|0);r=mix(a[0],c[0],f);g=mix(a[1],c[1],f);b=mix(a[2],c[2],f);
    }
    if(crust>0){      // a slab: domed, so its far side catches the light, wrinkled like rope, red-hot round its rim and along a few cracks
      const over=Math.max(0,gap-.12-warp*.07),turn=seed*9,rope=Math.sin((x*Math.cos(turn)+y*Math.sin(turn))*8.5+vn(x*1.7,y*1.7)*9),high=(X,Y)=>vn(X*2.6+7,Y*2.6)*.8+vn(X*7,Y*7)*.34,lit=(high(x,y)-high(x-.10,y-.07))*1.5;
      const tone=sat(.40+lit-(du*.42+dv*.30)*.62+rope*.055*step(over*5)+(vn(x*17,y*17)-.5)*.26+(seed-.6)*.22),edgeLit=Math.exp(-over*26)*step(.5-(du+dv)*1.6),rim=Math.exp(-over*10),split=step(1-Math.abs(vn(x*.9+turn,y*.9+3)-.5)*34)*step((vn(x*.5+3,y*.5+60)-.50)*7)*sat(1-over*.8);
      const R=18+tone*66+edgeLit*30+rim*104+split*170,G=15+tone*55+edgeLit*16+rim*21+split*52,B=20+tone*56+edgeLit*12+rim*3+split*6;
      r=mix(r,R,crust);g=mix(g,G,crust);b=mix(b,B,crust);
    }
    if(edge<2){      // the shore: melt that has set against the rock, a hot line still showing under its lip
      const chill=.34+vn(x*1.8,y*1.8)*.42+vn(x*6,y*6)*.14,bank=step((chill-edge)*7),lip=Math.exp(-Math.abs(edge-chill-.05)*20)*(1-crust*.6),grit=vn(x*11,y*11),slope=(vn(x*3.2,y*3.2)-vn(x*3.2-.3,y*3.2-.22))*1.4;
      r=mix(r+lip*70,34+grit*30+slope*40+Math.exp(-Math.max(0,chill-edge)*9)*52,bank);g=mix(g+lip*34,28+grit*25+slope*33+Math.exp(-Math.max(0,chill-edge)*9)*12,bank);b=mix(b+lip*4,31+grit*25+slope*32,bank);
    }
    return [r,g,b,edge===Infinity?255:Math.round(255*smooth(Math.max(0,Math.min(1,edge*2.4))))];
  }
  const broad=z=>z.theme==='emberwake'||z.theme==='chained_forge';
  function moltenPatch(z,X0,Y0,N,shine=false,fine=false){
    const flow=z.theme==='ember',deep=(flow||broad(z))&&!fine&&!shine,wide=broad(z),RES=shine?6:fine?FLOW_RES:MOLTEN_RES,far=shine?HALO:0;
    let pieces=moltenCache.get(z);if(!pieces){pieces=lavaPieces(z);moltenCache.set(z,pieces);}
    const near=pieces.filter(o=>o.x+o.r+far>X0&&o.x-o.r-far<X0+N&&o.y+o.r+far>Y0&&o.y-o.r-far<Y0+N);if(!near.length)return null;
    const c=document.createElement('canvas');c.width=c.height=N*RES;
    const ctx=c.getContext('2d'),pixels=ctx.createImageData(c.width,c.height);
    // Raster columns sample the actual collision footprint. The wide causeway
    // remains clear; the cooled broken banks belong to the impassable channel.
    const columns=Array.from({length:c.width},(_,px)=>near.filter(o=>Math.abs(X0+(px+.5)/RES-o.x)<=o.r+far));
    for(let py=0;py<c.height;py++)for(let px=0;px<c.width;px++){
      const nearby=columns[px];if(!nearby.length)continue;
      const x=X0+(px+.5)/RES,y=Y0+(py+.5)/RES;
      let edge=-Infinity;
      for(const o of nearby)edge=Math.max(edge,o.r-Math.hypot(x-o.x,y-o.y));
      if(edge<=0){if(edge>-far){const q=1+edge/far;const n=(py*c.width+px)*4;pixels.data[n]=255;pixels.data[n+1]=92;pixels.data[n+2]=26;pixels.data[n+3]=q*q*96;}continue;}
      if(shine){const n=(py*c.width+px)*4;pixels.data[n]=255;pixels.data[n+1]=92;pixels.data[n+2]=26;pixels.data[n+3]=96;continue;}
      if(deep&&edge>.6){const n=(py*c.width+px)*4;pixels.data[n]=226;pixels.data[n+1]=62;pixels.data[n+2]=16;pixels.data[n+3]=255;continue;}      // the finer texture covers it whole
      pixels.data.set(wide?calderaColor(x,y,edge):moltenColor(x,y,edge,flow),(py*c.width+px)*4);
    }
    ctx.putImageData(pixels,0,0), window.giveBack?.(pixels);return c;
  }
  function shine(g,G,CH,TW,TH,z){if(z.theme==='ember'||z.theme==='emberwake')molten(g,G,CH,TW,TH,z,true);}
  function molten(g,G,CH,TW,TH,z,shine=false){
    const X0=Math.floor(G.x0)-1,Y0=Math.floor(G.y0)-1,N=CH+3,patch=moltenPatch(z,X0,Y0,N,shine);if(!patch)return;
    const point=(x,y)=>[(x-y)*TW/2-G.ox,(x+y)*TH/2-G.oy];
    const corners=[point(G.x0-.06,G.y0-.06),point(G.x0+CH+.06,G.y0-.06),point(G.x0+CH+.06,G.y0+CH+.06),point(G.x0-.06,G.y0+CH+.06)];
    g.save();g.beginPath();corners.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.clip();
    g.transform(TW/2,TH/2,-TW/2,TH/2,-G.ox,-G.oy);g.imageSmoothingEnabled=true;
    g.drawImage(patch,X0,Y0,N,N);
    // The Crags' finer texture only recolours what the shared footprint has already covered.
    if((z.theme==='ember'||broad(z))&&!shine){const fine=moltenPatch(z,X0,Y0,N,false,true);g.globalCompositeOperation='source-atop';g.drawImage(fine,X0,Y0,N,N);fine.width=0;}
    g.restore();
  }
  // Sparse motion above the cached terrain. Cache world anchors, never animated
  // textures; both zones use the same clock, fissures and collision footprint.
  const motionCache=new WeakMap(),MOTION_CHUNK=4;
  function motionChunk(z,cx,cy){
    let cache=motionCache.get(z);
    if(!cache){cache={chunks:new Map(),pieces:lavaPieces(z)};motionCache.set(z,cache);}
    const key=cx+','+cy;
    if(cache.chunks.has(key))return cache.chunks.get(key);
    const points=[];
    for(let i=0;i<5;i++){
      const seed=hash(cx*7+i,cy*11-i),x=(cx+.08+hash(cx*13+i,cy*3)*.84)*MOTION_CHUNK,
        y=(cy+.08+hash(cx*3,cy*13+i)*.84)*MOTION_CHUNK;
      if(z.theme==='chained_forge'){
        // Leave the cooled bank and every bridge clear, including floor corners.
        let bank=false;
        for(let iy=Math.floor(y)-1;iy<=Math.floor(y)+1;iy++)for(let ix=Math.floor(x)-1;ix<=Math.floor(x)+1;ix++){
          if(z.forgeFloor?.[iy]?.[ix]==='='&&Math.hypot(Math.max(ix-x,0,x-ix-1),Math.max(iy-y,0,y-iy-1))<1)bank=true;
        }
        if(bank)continue;
      }else if(!cache.pieces.some(o=>o.r-Math.hypot(x-o.x,y-o.y)>(z.theme==='ember'?.7:1)))continue;
      // Glints belong in the hot fissures, not on the dark crust plates.
      if((broad(z)?calderaColor(x,y):moltenColor(x,y,Infinity,z.theme==='ember'))[0]<200)continue;
      points.push({x,y,seed});
    }
    cache.chunks.set(key,points);
    if(cache.chunks.size>192)cache.chunks.delete(cache.chunks.keys().next().value);
    return points;
  }
  // Melt gives its own light: over it the darkness is burnt away again (a colour dodge: what is bright grows brighter, what stands there is
  // lit, and nothing shines through anybody), and a red light reaches the banks. Small smooth masks of eight by eight tiles, kept.
  const shineCache=new WeakMap(),SHINE=5,SHINE_TILES=8,REACH=3;
  function shinePatch(z,ix,iy){
    let cache=shineCache.get(z);if(!cache){cache={kept:new Map(),pieces:lavaPieces(z)};shineCache.set(z,cache);}
    const key=ix+','+iy;if(cache.kept.has(key))return cache.kept.get(key);
    const M=SHINE_TILES,near=cache.pieces.filter(o=>Math.abs(o.x-(ix+.5)*M)<o.r+M/2+REACH+.4&&Math.abs(o.y-(iy+.5)*M)<o.r+M/2+REACH+.4);let c=null;
    if(near.length){const N=M*SHINE+2;c=document.createElement('canvas');c.width=c.height=N;const q=c.getContext('2d'),I=q.createImageData(N,N);
      for(let py=0;py<N;py++)for(let px=0;px<N;px++){const x=ix*M+(px-.5)/SHINE,y=iy*M+(py-.5)/SHINE,n=(py*N+px)*4;let e=-9;for(const o of near)e=Math.max(e,o.r-Math.hypot(x-o.x,y-o.y));if(e<=-REACH)continue;
        const far=Math.min(1,1+e/REACH),halo=far*far,m=smooth(sat((e+.25)/.8));I.data[n]=mix(150*halo,176,m);I.data[n+1]=mix(58*halo,126,m);I.data[n+2]=mix(10*halo,34,m);I.data[n+3]=255;}
      q.putImageData(I,0,0), window.giveBack?.(I);}
    cache.kept.set(key,c);if(cache.kept.size>120)cache.kept.delete(cache.kept.keys().next().value);return c;
  }
  function nightShine(g,w,h,z,cx,cy,dark,tw=88,th=44){
    if(!(z.theme==='ember'||broad(z))||dark<.05)return;const M=SHINE_TILES,ox=w/2-cx,oy=h/2-cy,at=(a,b)=>[Math.floor((a/tw+b/th)/M),Math.floor((b/th-a/tw)/M)];
    const [x0]=at(cx-w/2,cy-h/2),[x1]=at(cx+w/2,cy+h/2),y0=at(cx+w/2,cy-h/2)[1],y1=at(cx-w/2,cy+h/2)[1];
    g.save();g.globalCompositeOperation='color-dodge';g.globalAlpha=Math.min(1,dark*(z.theme==='ember'?.74:1.05));g.imageSmoothingEnabled=true;const T=g.getTransform();
    for(let iy=y0;iy<=y1;iy++)for(let ix=x0;ix<=x1;ix++){const X=(ix-iy)*M*tw/2+ox,Y=(ix+iy)*M*th/2+oy;if(X-M*tw/2>w||X+M*tw/2<0||Y>h||Y+M*th<0)continue;const c=shinePatch(z,ix,iy);if(!c)continue;
      g.setTransform(T);g.transform(tw/2,th/2,-tw/2,th/2,X,Y);g.drawImage(c,1,1,M*SHINE,M*SHINE,0,0,M,M);}
    g.restore();
  }
  let hot=null;function heat(){if(hot)return hot;hot=document.createElement('canvas');hot.width=128;hot.height=64;const q=hot.getContext('2d');q.scale(1,.5);const G=q.createRadialGradient(64,64,2,64,64,64);G.addColorStop(0,'rgba(255,176,70,.95)');G.addColorStop(.45,'rgba(255,104,28,.42)');G.addColorStop(1,'rgba(255,70,16,0)');q.fillStyle=G;q.fillRect(0,0,128,128);return hot;}
  function moltenMotion(g,w,h,t,z,cx,cy,tw=88,th=44,calm=false){
    if(calm)return;
    const ox=w/2-cx,oy=h/2-cy;
    const x0=Math.floor(((cx-w/2)/tw+(cy-h/2)/th-2.5)/MOTION_CHUNK),
      x1=Math.floor(((cx+w/2)/tw+(cy+h/2)/th+2.5)/MOTION_CHUNK),
      y0=Math.floor(((cy-h/2)/th-(cx+w/2)/tw-2.5)/MOTION_CHUNK),
      y1=Math.floor(((cy+h/2)/th-(cx-w/2)/tw+2.5)/MOTION_CHUNK);
    let saved=false;const E=z.theme==='ember'||broad(z)?110:20;      // the glow reaches far beyond its middle: skipped too early it winks at the edge of the screen
    for(let iy=y0;iy<=y1;iy++)for(let ix=x0;ix<=x1;ix++){
      const left=(ix-iy-1)*MOTION_CHUNK*tw/2+ox,top=(ix+iy)*MOTION_CHUNK*th/2+oy;
      if(left>w+E||left+MOTION_CHUNK*tw< -E||top>h+E||top+MOTION_CHUNK*th< -E)continue;
      for(const p of motionChunk(z,ix,iy)){
        const phase=p.seed*TAU,drift=Math.sin(t*.24+phase)*.12,
          sx=Math.round(((p.x-p.y+drift)*tw/2+ox)*8)/8,sy=Math.round(((p.x+p.y+drift)*th/2+oy)*8)/8;
        if(sx< -E||sx>w+E||sy< -E||sy>h+E)continue;
        if(!saved){g.save();g.lineCap='round';saved=true;}
        if(z.theme==='ember'||broad(z)){      // slow breaths of heat welling up; at night they light the river
          const q=heat(),a=.5+.5*Math.sin(t*(.5+p.seed*.5)+phase),w=70+p.seed*44;g.globalCompositeOperation='lighter';g.globalAlpha=.10+.20*a;g.drawImage(q,sx-w/2,sy-w/4,w,w/2);g.globalCompositeOperation='source-over';window.Wilds?.ember(q,sx,sy,w*1.7,.06+.07*a);
        }
        g.globalAlpha=.09+.05*Math.sin(t*.37+phase);g.strokeStyle='#efa565';g.lineWidth=1.3;
        g.beginPath();g.moveTo(sx-11,sy+1);g.quadraticCurveTo(sx-2,sy-3,sx+12,sy-1);g.stroke();
        if(p.seed<.68)continue;
        const age=(t+p.seed*31)%(13+p.seed*9);
        if(age>2.6)continue;
        const rise=Math.min(1,age/2),pop=Math.max(0,(age-2)/.6),radius=1.4+rise*3+pop*2;
        g.globalAlpha=pop?(.28*(1-pop)):(.28*Math.sin(rise*Math.PI/2));
        g.strokeStyle='#f5b879';g.lineWidth=1.1;
        g.beginPath();g.ellipse(sx,sy-rise*2,radius,radius*(pop?.35:.62),0,0,TAU);g.stroke();
      }
    }
    if(saved)g.restore();
  }
  City.art.ew_lantern={box:[150,260,75,220],draw(g){
    beam(g,[[0,6],[0,-145],[20,-155]],10);
    poly(g,[[8,-153],[31,-153],[34,-105],[5,-105]],C.iron,C.ink,3);
    oval(g,19,-127,9,18,C.pale);line(g,[[19,-152],[19,-104]],C.iron,4);
  }};
  City.art.ew_shackle={box:[380,390,190,320],draw(g){
    for(let s of [-1,1]){beam(g,[[s*75,6],[s*67,-151]],22,C.rock);chain(g,s*61,-132,6);}
    oval(g,0,-135,72,37,C.iron);oval(g,0,-138,48,23,C.ink);
    line(g,[[-14,-168],[4,-135],[-9,-117]],C.hot,5);
  }};
  City.art.ew_vent={box:[300,270,150,180],draw(g){
    oval(g,0,0,91,39,C.rock);oval(g,0,-8,58,24,C.ink);oval(g,0,-11,39,15,C.hot);
    for(let x of [-26,0,26])beam(g,[[x,-31],[x+17,-7]],8);
  },animate(g,o,sx,sy,t){
    g.save();for(let j=0;j<4;j++){const k=(t*.16+j*.25)%1;g.globalAlpha=(1-k)*.12;oval(g,sx+Math.sin(j+t*.2)*12,sy-30-k*80,13+k*14,8+k*12,'#d7b7a4',null);}g.restore();
  }};
  City.art.ew_door={box:[640,600,320,438],draw(g,o){
    // A basalt curtain wall between two flush towers. The pieces do not overlap, so they are drawn left to right and nothing stands in front of the doorway.
    const K=City.kit,{iso,poly,prism,wallPlane}=K,w=o.width||10,d=o.depth||3,tw=1.6;
    oval(g,0,10,250,64,'rgba(0,0,0,.3)',null);
    const tower=s=>{
      g.save();g.translate(...iso(s*(w-tw)/2,0));prism(g,tw,d,290,C.light,C.rock,'#393843');g.restore();
      g.save();wallPlane(g,...iso(s*(w-tw)/2,d/2+.02,0),'y');
      line(g,[[-14,-12],[-8,-140],[-16,-250]],C.hot,5);line(g,[[14,-20],[8,-130],[16,-240]],C.hot,4);
      g.restore();
      const t=iso(s*(w-tw)/2,0,290);poly(g,[[t[0]-18,t[1]+6],[t[0],t[1]-44],[t[0]+18,t[1]+6]],C.rock,C.ink,3);
    };
    tower(-1);
    prism(g,w-2*tw,d,170,C.light,C.rock,'#393843');
    g.save();wallPlane(g,...iso(0,d/2+.02,0),'y');
    const arch=(k,c)=>{g.beginPath();g.moveTo(-100*k,0);g.lineTo(-100*k,-120*k);g.quadraticCurveTo(-100*k,-160*k,0,-164*k);g.quadraticCurveTo(100*k,-160*k,100*k,-120*k);g.lineTo(100*k,0);g.closePath();g.fillStyle=c;g.fill();};
    arch(.86,'#292731');g.strokeStyle=C.ink;g.lineWidth=6;g.lineJoin='round';g.stroke();
    line(g,[[0,0],[0,-158]],'#ad6743',5);
    for(let n=0;n<8;n++){const x=-70+n*20;chain(g,x,-125+Math.abs(n-3.5)*5,5);}
    oval(g,0,-70,24,30,C.iron);oval(g,0,-71,9,12,C.hot);
    g.restore();
    tower(1);
  }};
  City.art.ew_well={box:[260,230,130,155],draw(g){
    oval(g,0,0,67,31,C.rock);oval(g,0,-29,64,28,C.light);oval(g,0,-31,41,17,C.ink);
    line(g,[[31,-48],[20,-26],[33,-14],[24,13]],C.hot,4);
  }};
  City.art.ew_warmstone={box:[160,80,80,40],draw(g){poly(g,[[-41,0],[-5,-22],[42,0],[2,22]],C.rock,C.ink,2);line(g,[[-26,0],[-2,-8],[10,4],[26,1]],C.hot,3);}};
  City.art.ew_tablet={box:[190,190,95,140],draw(g){
    poly(g,[[-36,5],[-31,-80],[0,-97],[31,-80],[36,5]],C.rock,C.ink,4);
    for(let j=0;j<3;j++){const x=-18+j*18;line(g,[[x,-22],[x,-67],[x+8,-56]],C.pale,2);}
  }};
  City.art.ew_echo={box:[220,210,110,145],draw(g){
    poly(g,[[-51,8],[-33,-43],[-12,-71],[22,-54],[49,-12],[38,13]],C.rock,C.ink,4);
    line(g,[[-5,-62],[4,-39],[-8,-23],[6,4]],C.hot,7);
    oval(g,2,-27,11,15,C.pale,C.hot);
  }};
  // The caldera's ground classes (scripts/ember_design.py): ash, cinder, obsidian glass, basalt plates, scorched earth, crater floor, quenched basin, pale ash, black sand, cooled slag.
  function classGround(k,tone,alt){
    switch(k){
      case 2:return `hsl(${10+tone*8},22%,${22+tone*7+alt*.12}%)`;
      case 3:return `hsl(${232+tone*10},18%,${18+tone*7+alt*.1}%)`;
      case 4:return `hsl(${250+tone*6},6%,${30+tone*7+alt*.12}%)`;
      case 5:return `hsl(${24+tone*8},30%,${24+tone*7+alt*.12}%)`;
      case 6:return `hsl(${8+tone*6},34%,${19+tone*6+alt*.1}%)`;
      case 7:return `hsl(${190+tone*20},5%,${35+tone*8+alt*.1}%)`;
      case 8:return `hsl(${28+tone*6},8%,${42+tone*6+alt*.12}%)`;
      case 9:return `hsl(${240+tone*8},8%,${15+tone*5+alt*.1}%)`;
      case 10:return `hsl(${14+tone*8},18%,${20+tone*6+alt*.1}%)`;
    }
    return `hsl(${22+tone*8},8%,${25+tone*8+alt*.12}%)`;
  }
  function ground(x,y,tone,alt,z,dirt,k){return dirt?`hsl(28,17%,${40+tone*5+alt*.08}%)`:k?classGround(k,tone,alt):`hsl(${22+tone*8},8%,${25+tone*8+alt*.12}%)`;}
  // Scenery of the authored caldera: a lodge of basalt slabs, volcano cones, obsidian shards, cooled slag, burnt trees and half-buried chain links.
  // A hut on its w x d footprint in the game's 2:1 projection: walls, a gabled roof (ridge along x), a door and windows on the +y wall and a window on the +x wall.
  const hut=(g,o,P)=>{
    const K=City.kit,{iso,poly,prism,wallPlane}=K,w=o.width||4.5,d=o.depth||3.5,z0=8,zt=z0+P.h;
    const fill=(x,y,rx,ry,c)=>{g.beginPath();g.ellipse(x,y,rx,ry,0,0,6.2832);g.fillStyle=c;g.fill();};
    fill(0,6,(w+d)*25,(w+d)*10,'rgba(5,16,30,.38)');
    prism(g,w+.3,d+.3,z0,...P.base);
    prism(g,w,d,P.h,...P.wall,z0);
    const onWall=(side,fn)=>{g.save();wallPlane(g,...(side==='y'?iso(0,d/2+.02,z0):iso(w/2+.02,0,z0)),side);fn();g.restore();};
    onWall('y',()=>{
      poly(g,[[-24,0],[-24,-P.h*.74],[24,-P.h*.74],[24,0]],P.door,P.trim,3);
      for(const x of [-w*13,w*13]){fill(x,-P.h*.58,12,15,P.glow);}
    });
    onWall('x',()=>fill(0,-P.h*.58,12,15,P.glow));
    const rw=w+.7,rd=d+.7,rise=P.rise;
    const a=iso(-rw/2,-rd/2,zt),b=iso(rw/2,-rd/2,zt),c=iso(rw/2,rd/2,zt),e=iso(-rw/2,rd/2,zt),r0=iso(-rw/2,0,zt+rise),r1=iso(rw/2,0,zt+rise);
    poly(g,[a,b,r1,r0],P.roof,P.line,3);
    poly(g,[b,c,r1],P.gable,P.line,3);
    poly(g,[r0,r1,c,e],P.roof,P.line,3);
    for(let row=1;row<6;row++){const t=row/6;K.line(g,[iso(-rw/2,rd/2*t,zt+rise*(1-t)),iso(rw/2,rd/2*t,zt+rise*(1-t))],P.course,1.6);}
    K.line(g,[r0,r1],P.ridge||P.line,5);
  };
  City.art.ew_hut={box:[440,320,220,200],draw(g,o){
    hut(g,o,{h:70,rise:45,base:['#77717a','#58545f','#3f3c48'],wall:['#77717a','#484552','#393843'],door:'#1d1a25',trim:C.hot,glow:'#e59a52',roof:'#3b4350',gable:'#2b2f3a',line:C.ink,course:'rgba(241,128,60,.35)',ridge:C.hot});
  }};
  const CONE=[4.6,5.2,6.1];
  City.art.ew_cone={box:[820,840,410,630],occludes:true,draw(g,o){
    const size=CONE[Math.min(o.v||0,2)],W=size*62.2,D=size*31.1,H=size*92,ax=((o.v||0)-1)*8,top=[ax,-H];
    const edge=[];for(let i=0;i<=10;i++){const a=Math.PI*i/10;edge.push([Math.cos(a)*W,Math.sin(a)*D]);}
    const left=[-W,0],right=[W,0],foot=[W*.16,D];
    poly(g,[top,left,...edge.slice(5).reverse(),foot],'#4d4756',C.ink,3);
    poly(g,[top,foot,...edge.slice(0,4).reverse(),right],'#2c2832',C.ink,3);
    for(const [t,k] of [[.2,.5],[.38,-.34],[.52,.18],[.68,-.62],[.34,.72]]){
      const y=-H*(1-t*.9),x=ax*(1-t)+W*t*k;
      line(g,[[x,y],[x+W*.06*Math.sign(k||1),y+H*.12],[x+W*.02,y+H*.2],[x+W*.1*Math.sign(k||1),y+H*.32]],k<0?'#5e5766':'#1f1c25',3);
    }
    // the cone's crater: a glowing lip and a lava tongue down the lee face
    poly(g,[top,[ax-W*.2,-H*.8],[ax-W*.1,-H*.86],[ax,-H*.78],[ax+W*.1,-H*.86],[ax+W*.2,-H*.8]],'#d96a32',C.ink,2);
    poly(g,[[ax-W*.08,-H*.84],[ax,-H*.9],[ax+W*.08,-H*.84],[ax,-H*.8]],'#ffd68a',null,0);
    line(g,[[ax+W*.04,-H*.78],[ax+W*.1,-H*.55],[ax+W*.07,-H*.38],[ax+W*.16,-H*.2]],C.hot,4);
  }};
  City.art.ew_obsidian={box:[130,170,65,150],draw(g,o){
    oval(g,0,3,34,9,'rgba(10,8,16,.35)',null);
    const h=[[-14,70,18],[10,104,22],[26,58,16]];
    h.forEach(([x,ht,w],i)=>{
      const j=(o.v+i)%2?1:.8;
      poly(g,[[x-w,0],[x-w*.6,-ht*j],[x+w*.1,-ht*j-14],[x+w,0]],'#26283c',C.ink,3);
      poly(g,[[x+w*.1,-ht*j-14],[x+w,0],[x+w*.2,-6]],'#4a5a8a',null,0);
      line(g,[[x-w*.3,-ht*j*.8],[x-w*.1,-ht*j*.2]],'#9db4e6',2);
    });
  }};
  City.art.ew_slag={box:[130,80,65,60],draw(g,o){
    oval(g,0,2,36,10,'rgba(10,6,8,.35)',null);
    poly(g,[[-34,0],[-26,-18],[-6,-30],[18,-22],[34,0]],o.v%2?'#3b3236':'#2f292d',C.ink,3);
    line(g,[[-20,-14],[-4,-24],[6,-8],[22,-12]],C.hot,2);
    oval(g,6,-14,3,2,C.pale,null);
  }};
  City.art.ew_ashtree={box:[130,250,65,235],draw(g,o){
    oval(g,0,3,28,8,'rgba(10,8,10,.3)',null);
    const lean=(o.v%3-1)*8;
    line(g,[[0,0],[lean*.4,-60],[lean,-120]],'#1d1a1f',9);
    line(g,[[lean*.4,-60],[lean-22,-98]],'#1d1a1f',5);line(g,[[lean*.7,-90],[lean+24,-128]],'#1d1a1f',5);line(g,[[lean,-120],[lean-10,-160]],'#1d1a1f',4);
    line(g,[[lean*.4,-60],[lean*.5+6,-110]],'#3a3036',2);
    oval(g,lean-22,-98,2,2,C.hot,null);oval(g,lean+24,-128,2,2,C.hot,null);
  }};
  City.art.ew_link={box:[220,180,110,120],draw(g,o){
    oval(g,0,2,56,13,'rgba(10,6,8,.38)',null);
    const flip=o.v%2?-1:1;
    g.save();g.translate(0,-34);g.rotate(.35*flip);
    g.beginPath();g.ellipse(0,0,48,30,0,0,TAU);g.strokeStyle=C.ink;g.lineWidth=24;g.stroke();
    g.beginPath();g.ellipse(0,0,48,30,0,0,TAU);g.strokeStyle=C.iron;g.lineWidth=18;g.stroke();
    g.beginPath();g.ellipse(0,-3,48,30,0,Math.PI*1.1,Math.PI*1.8);g.strokeStyle=C.light;g.lineWidth=4;g.stroke();
    g.restore();
    poly(g,[[-44,0],[-36,-16],[0,-12],[40,-18],[48,0]],'#3b3236',C.ink,3);
  }};
  function detail(g,px,py,x,y,tw,th){
    const h=Math.abs(Math.sin(x*127.1+y*311.7)*43758.5453)%1;
    if(h<.15){
      const q=h/.15,hot=h<.022,xx=px-22+q*35,yy=py+th*(.3+q*.3);
      line(g,[[xx-17,yy-6],[xx-3,yy],[xx+6,yy-3],[xx+24,yy+5]],hot?'#a9643a':'#352f31',hot?1.8:1.3);
      line(g,[[xx-3,yy],[xx-8,yy+9],[xx+1,yy+13]],hot?'#8d5236':'#3c3435',1);
    }
    if(h>.65){g.fillStyle=h>.85?'#80746b':'#544b48';g.fillRect(px-15+h*24,py+th*.5,2+h*2,1.4);}
  }
  function background(g,w,h,t){
    const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#292533');gr.addColorStop(1,'#713b36');g.fillStyle=gr;g.fillRect(0,0,w,h);
    g.save();g.globalAlpha=.12;for(let j=0;j<25;j++){const x=(j*173.7)%w,y=h-(t*10+j*97)%(h+30);oval(g,x,y,1.5,3,C.pale,null);}g.restore();
  }
  function portal(g,p,sx,sy,t){
    g.save();g.translate(sx,sy);
    for(let s of [-1,1])beam(g,[[s*61,4],[s*56,-118],[s*22,-160]],18,C.rock);
    const gr=g.createRadialGradient(0,-75,4,0,-75,59);gr.addColorStop(0,'#f6dca3');gr.addColorStop(.45,'#d47641');gr.addColorStop(1,'#4b2e38');oval(g,0,-75,45,64,gr);
    for(let s of [-1,1])chain(g,s*60,-115,5);
    g.font='15px "Jua",sans-serif';g.textAlign='center';g.strokeStyle=C.ink;g.lineWidth=4;g.fillStyle=C.pale;const name=window.Locale?.translate(p.name)||p.name;g.strokeText(name,0,-192);g.fillText(name,0,-192);g.restore();
  }
  window.EmberwakeArt={nightShine,ground,detail,background,portal,molten,shine,moltenColor,calderaColor,moltenMotion};
})();
