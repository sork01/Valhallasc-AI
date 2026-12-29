# iou.py : how well every pose of every built creature covers its original picture -> iou.json {kind: {clip: [overlap…]}} (box, in beasts/)
import json,gzip,os,sys,struct,numpy as np
from multiprocessing import Pool
from PIL import Image,ImageDraw
V=os.path.expanduser('~/dev/valhalla-dev/'); E={e['kind']:e for e in json.load(open(V+'scripts/spritemaker-enemies.json'))['entries']}; D=os.environ.get('D','out')
def body(k):
    b=gzip.decompress(open(f'{D}/{k}.bin','rb').read()); hl=struct.unpack('<I',b[:4])[0]; m=json.loads(b[4:4+hl]); nv,nf=m['nv'],m['nf']; o=4+hl+nv*8
    X=np.frombuffer(b,'<i2',nv*nf*2,o).reshape(nf,nv,2).astype(np.int32); X=np.cumsum(X,0).astype(np.int16)/32.; ix=np.frombuffer(b,'<u2',m['ni'],o+nv*nf*4).reshape(-1,3); return m,X,ix
def one(k):
    try:
        e=E[k]; m,X,ix=body(k); im=Image.open(V+'client/assets/'+e['atlas']).convert('RGBA').getchannel('A'); w,h=e['frame']; ax,ay=e['anchor']; r={}
        for c,q in m['clips'].items():
            C=e['clips'].get(c); L=[]
            if not C: continue
            for i in range(min(q['n'],C['n'])):
                a=np.array(im.crop((i*w,C['row']*h,i*w+w,C['row']*h+h)))>90; s=Image.new('1',(w,h)); d=ImageDraw.Draw(s); P=X[q['at']+i]; T=[(float(x)+ax,ay-float(y)) for x,y in P]
                for t in ix: d.polygon([T[t[0]],T[t[1]],T[t[2]]],fill=1)
                b=np.array(s); u=(a|b).sum(); L.append(round(float((a&b).sum()/u),2) if u and a.sum()>40 else None)
            r[c]=L
        return k,r
    except Exception as x: return k,str(x)
if __name__=='__main__':
    K=sys.argv[1:] or sorted(f[:-4] for f in os.listdir(D) if f.endswith('.bin') and f[:-4] in E)
    with Pool(7) as p: R=dict(p.imap_unordered(one,K,4))
    json.dump(R,open('iou.json','w')); print(len(R),'kinds; failed',[(k,v) for k,v in R.items() if isinstance(v,str)][:5])
    base={k:np.mean([v for v in r['idle'] if v]) for k,r in R.items() if not isinstance(r,str)}
    print('idle mean',np.mean(list(base.values())))
    for c in ('walk','attack','hurt','die'):
        bad={k:[v for v in r[c]] for k,r in R.items() if k in base and any(v is not None and v<base[k]-.28 for v in r.get(c,[]))}; print(c,len(bad)); print('  ',sorted(bad)[:400] if len(bad)<60 else str(sorted(bad))[:2500])
