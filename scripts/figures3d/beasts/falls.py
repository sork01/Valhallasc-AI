# falls.py : writes into each creature file the last pose of its death that still looks like the original drawing (from iou.json, made by iou.py).
# After that pose the original was drawn with other parts, so the game lets the solid body fall instead (beasts3d.js, falling()).
import json,gzip,struct,os,sys
A=os.path.expanduser('~/dev/valhalla-dev/client/assets/beasts3d/'); R=json.load(open(sys.argv[1])); n=0
for k,r in R.items():
    if k=="wisp": continue      # sculpted by hand, with a death of its own (wisp.mjs)
    d=[v if v is not None else 0 for v in r['die']]; ok=[v for v in r['idle'] if v]; base=sum(ok)/len(ok); bad=[i for i,v in enumerate(d) if v<base-.19]; p=A+k+'.bin'; b=gzip.decompress(open(p,'rb').read()); hl=struct.unpack('<I',b[:4])[0]; m=json.loads(b[4:4+hl]); was=(m.pop('fall',None),m.pop('use',None))
    if bad: m['fall']=max(0,bad[0]-1); n+=1
    use={}
    for c in ('idle','walk','attack','hurt'):      # a pose lost in another clip: the nearest good one is held instead
        L=[v if v is not None else 0 for v in r.get(c,[])]; good=[i for i,v in enumerate(L) if v>=base-.22]
        if good and len(good)<len(L): use[c]=[min(good,key=lambda g:(abs(g-i),g)) for i in range(len(L))]
    if use: m['use']=use; print(k,{c:(r[c],use[c]) for c in use})
    if was!=(m.get('fall'),m.get('use')): h=json.dumps(m,separators=(',',':')).encode(); open(p,'wb').write(gzip.compress(struct.pack('<I',len(h))+h+b[4+hl:],9,mtime=0))
print(n,'of',len(R),'fall by themselves')
