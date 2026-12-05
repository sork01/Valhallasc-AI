// Measures how tall each map object is drawn (logical px above its feet; a person is about 100). Kinds under 80 belong in
// world/low-objects.txt (not walls or water). Run: bash scripts/test-touch-bounded.sh tests/tools/object-heights.cjs
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','..','client'),S=process.argv[2]||path.join(__dirname,'..','..','test-results');fs.mkdirSync(S,{recursive:true});
// pick the sample objects in node, so the page does not have to walk the whole world (that ran out of memory)
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync(root+'/world.js','utf8'),ctx);
const M=ctx.window.WORLD_MAP||ctx.WORLD_MAP,zones=[M,...M.zones],picks=new Map();
zones.forEach((z,zi)=>{const theme=z.theme||'meadow';for(const o of z.objects||[]){if(o.kind==='void')continue;
 const set=['ember','frost','fen','meadow','city'].includes(theme)&&['tree','bush','rock','spire','ice','thicket'].includes(o.kind)?theme:'-';
 const k=o.kind+'@'+set;let e=picks.get(k);if(!e)picks.set(k,e={kind:o.kind,theme,zi,n:0,lo:o,hi:o,z:new Set()});e.n++;e.z.add(zi);
 const s=q=>q.width?Math.max(q.width,q.depth):q.r||0;if(s(o)<s(e.lo))e.lo=o;if(s(o)>s(e.hi))e.hi=o;}});
(async()=>{
 const b=await chromium.launch({args:['--disable-gpu','--renderer-process-limit=1']});const p=await b.newPage({viewport:{width:320,height:240}});
 await p.route('http://m.test/**',r=>{let u=decodeURIComponent(new URL(r.request().url()).pathname).slice(1)||'index.html';const f=path.join(root,u);
  if(!f.startsWith(root)||!fs.existsSync(f)||/\.(png|mp3)$/.test(f)||/^music/.test(u))return r.fulfill({status:200,contentType:'text/javascript',body:''});
  let body=fs.readFileSync(f);
  if(u==='field.js')body=body.toString().replace('window.Field = Field;','window.__sets=()=>{if(!sprites.tree.length)buildSprites();return {meadow:sprites,city:sprites,ember:emberSprites,frost:frostSprites,fen:fenSprites};};window.Field = Field;');
  const t={'.js':'text/javascript','.html':'text/html','.css':'text/css'}[path.extname(f)]||'text/plain';r.fulfill({status:200,contentType:t,body});});
 await p.goto('http://m.test/index.html',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.__sets&&window.City,null,{timeout:90000});
 await p.evaluate(()=>{const c=document.createElement('canvas');c.width=800;c.height=800;const g=c.getContext('2d',{willReadFrequently:true});
  const top=(d,w,h)=>{for(let y=0;y<h;y++){let n=0;for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>160&&++n>2)return y;}return null;};
  window.__h=(o,theme)=>{const set=window.__sets()[theme];if(set&&set[o.kind]){const s=set[o.kind][(o.v||0)%4];const t=top(s.c.getContext('2d').getImageData(0,0,s.c.width,s.c.height).data,s.c.width,s.c.height);return t==null?0:Math.round(s.ay-t*s.h/s.c.height);}
   g.clearRect(0,0,800,800);g.save();const q={...o,label:''},A=City.art[o.kind];if(A){g.translate(400,650);A.draw(g,q,City.kit);g.restore();City.animateObject(g,q,400,650,1.3);}else{City.drawObject(g,q,400,650,1);g.restore();}
   const t=top(g.getImageData(0,0,800,800).data,800,800);return t==null?0:650-t;};});
 const out=[];
 for(const [key,e] of picks){let lo,hi;try{lo=await p.evaluate(([o,t])=>__h(o,t),[e.lo,e.theme]);hi=await p.evaluate(([o,t])=>__h(o,t),[e.hi,e.theme]);}
  catch(x){console.log('FAIL',key,x.message.split('\n')[0]);if(/closed|crash/i.test(x.message))break;lo=hi=null;}
  out.push({key,kind:e.kind,n:e.n,lo,hi,r:e.hi.width?Math.max(e.hi.width,e.hi.depth):e.hi.r,zones:[...e.z].slice(0,4)});fs.writeFileSync(S+'/heights.json',JSON.stringify(out));}
 console.log('measured',out.length,'of',picks.size,'->',S+'/heights.json');
 console.log('under 80 px:',[...new Set(out.map(x=>x.kind))].filter(k=>out.every(x=>x.kind!==k||x.hi<80)).join(' '));await b.close();
})().catch(e=>{console.error(e.message);process.exit(1)});
