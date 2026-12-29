'use strict';
// Gate signs, crossing labels and vault arches.
(() => {
  function stroke(g,pts,color,width){g.strokeStyle=color;g.lineWidth=width;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();}
  // The vault is laid once, block by block, and kept: it stands still, and forty faces of dressed stone are too much for every frame.
  const laid=new Map();
  function vault(a){
    const key=[a.vertical?1:0,a.halfWidth||4.5,a.towers?1:0].join(),had=laid.get(key);if(had)return had;
    const inner=a.halfWidth||4.5,outer=inner+1.2,X=(outer+1.4)*44+8,up=330+outer*22,down=outer*22+50,k=1.5,c=document.createElement('canvas'),M=Wilds.mat;c.width=Math.ceil(X*2*k);c.height=Math.ceil((up+down)*k);const g=c.getContext('2d');g.setTransform(k,0,0,k,X*k,up*k);
    const P=(u,v,h=0)=>City.kit.iso(a.vertical?v:u,a.vertical?u:v,h),point=(q,out,v)=>P(Math.cos(q)*(out?outer:inner),v,108+Math.sin(q)*(out?192:148));
    if(!a.towers)for(const side of [-1,1]){const [x,y]=P(side*(inner+.6),0);g.save();g.translate(x,y);City.kit.block(g,a.vertical?1.8:1.2,a.vertical?1.2:1.8,108,'#d9d1ba','#cbc2a8','#9d9680',0,15,30);g.restore();}
    const N=21;      // odd, so that a keystone closes the crown
    for(const surface of ['inner','roof','front'])for(let i=0;i<N;i++){const p=Math.PI*i/N,q=Math.PI*(i+1)/N;
      if(surface==='front'){M.dressed(g,M.face(point(p,true,.9),point(q,true,.9),point(q,false,.9),point(p,false,.9)),i===10?'#e9e2cd':'#ddd5bd');continue;}
      const out=surface==='roof',cut=(i%2?[-.9,-.2,.9]:[-.9,.3,.9]);for(let j=0;j<2;j++)M.dressed(g,M.face(point(p,out,cut[j]),point(q,out,cut[j]),point(q,out,cut[j+1]),point(p,out,cut[j+1])),out?'#dad3bc':'#8d8571');}
    const s={c,x:-X,y:-up,w:c.width/k,h:c.height/k};laid.set(key,s);return s;
  }
  function arch(g,a,w2s){
    if(window.Wilds?.mat&&City.kit.block){const p=vault(a),[x,y]=w2s(a.x,a.y,0);g.drawImage(p.c,x+p.x,y+p.y,p.w,p.h);return;}
    const P=(u,v,h=0)=>w2s(a.x+(a.vertical?v:u),a.y+(a.vertical?u:v),h);
    const poly=(pts,color)=>{g.fillStyle=color;g.strokeStyle='#6e6756';g.lineWidth=1.5;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();g.stroke();};
    g.save();g.lineJoin='round';
    // Each pier is a complete prism in world axes, so both wall orientations
    // show the correct front face rather than an exposed rear face.
    const inner=a.halfWidth||4.5,outer=inner+1.2;
    if(!a.towers)for(const side of [-1,1]){const [x,y]=P(side*(inner+.6),0);g.save();g.translate(x,y);City.kit.prism(g,a.vertical?1.8:1.2,a.vertical?1.2:1.8,108,'#eee8d4','#d4ccb2','#a9a38c');g.restore();}
    const point=(angle,outside,v)=>P(Math.cos(angle)*(outside?outer:inner),v,108+Math.sin(angle)*(outside?192:148));
    // Finish each continuous surface before the next. Painting one complete
    // wedge at a time let later roof faces slice triangles out of its neighbour.
    for(const surface of ['inner','roof','front'])for(let i=0;i<13;i++){
      const a0=Math.PI*i/13,a1=Math.PI*(i+1)/13;
      if(surface==='inner')poly([point(a0,false,-.9),point(a1,false,-.9),point(a1,false,.9),point(a0,false,.9)],'#aaa18b');
      if(surface==='roof')poly([point(a0,true,-.9),point(a1,true,-.9),point(a1,true,.9),point(a0,true,.9)],'#eee8d4');
      if(surface==='front')poly([point(a0,true,.9),point(a1,true,.9),point(a1,false,.9),point(a0,false,.9)],i%2?'#e6dfc9':'#dcd3b9');
    }
    g.restore();
  }
  function gate(g,p,z,dest,w2s,t,still){
    window.ZoneJourney?.approach(g,p,z,dest,w2s,t,still);
    const [x,y]=w2s(p.x-p.walk[1]*1.8,p.y+p.walk[0]*1.8);
    g.save();g.lineCap='round';stroke(g,[[x,y],[x,y-105]],'#322f38',10);stroke(g,[[x-2,y-3],[x-2,y-107]],'#ddc38a',4);
    g.fillStyle='#cc8d35';g.strokeStyle='#332b31';g.lineWidth=3;g.beginPath();g.moveTo(x,y-104);g.lineTo(x+50,y-104);g.lineTo(x+38,y-88);g.lineTo(x+50,y-72);g.lineTo(x,y-72);g.closePath();g.fill();g.stroke();
    const [ax,ay]=w2s(p.x,p.y),[bx,by]=w2s(p.x+p.walk[0],p.y+p.walk[1]),length=Math.hypot(bx-ax,by-ay),ux=(bx-ax)/length,uy=(by-ay)/length;
    const cx=x+25,cy=y-88,tip=[cx+ux*12,cy+uy*12];
    stroke(g,[[cx-ux*12,cy-uy*12],tip,[tip[0]-ux*9-uy*6,tip[1]-uy*9+ux*6],tip,[tip[0]-ux*9+uy*6,tip[1]-uy*9-ux*6]],'#fff0c9',3);g.restore();
  }
  function plaque(g,p,zones,w2s,zoom){
    const size=Math.max(19,13/Math.max(.35,zoom)),[x,y]=w2s(p.x,p.y,132),dest=zones[p.to];
    const name=window.Locale?.translate(dest?.name||p.name)||dest?.name||p.name;
    const level=dest?.levels?.join('–'),label=name+(level?` · ${level}`:'');
    g.font=`${size}px "Jua",sans-serif`;
    return {x,y,size,label,width:g.measureText(label).width+34};
  }
  function hit(g,p,zones,w2s,mx,my,zoom){
    if(!p.walk)return false;g.save();const b=plaque(g,p,zones,w2s,zoom);g.restore();
    return Math.abs(mx-b.x)<=b.width/2&&Math.abs(my-b.y)<=b.size;
  }
  function labels(g,z,zones,w2s,hero,zoom){
    const size=Math.max(19,13/Math.max(.35,zoom));g.save();g.font=`${size}px "Jua",sans-serif`;g.textAlign='center';g.textBaseline='middle';
    for(const p of z.portals){if(!p.walk||p.vault||Math.hypot(p.x-hero.x,p.y-hero.y)>28)continue;
      const {x,y,size,label,width}=plaque(g,p,zones,w2s,zoom);g.fillStyle='#18232ef0';g.strokeStyle='#f3d595';g.lineWidth=2;
      g.beginPath();g.roundRect(x-width/2,y-size,width,size*2,7);g.fill();g.stroke();g.fillStyle='#fff0c9';g.fillText(label,x,y);
    }g.restore();
  }
  window.ExitPaths={arch,gate,labels,hit};
})();
