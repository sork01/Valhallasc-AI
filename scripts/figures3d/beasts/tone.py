# tone.py : how bright and how colourful every solid is beside its drawing -> tone.json {kind: [light, colour]}; skins.py applies it. Run after pack, then skins.py and pack again. (box, in beasts/)
import json,os,subprocess,sys,numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
c=120; bg=np.array([124,154,80.]); K=sorted(f[:-5] for f in os.listdir("out") if f.endswith(".webp")); old=json.load(open("tone.json")) if os.path.exists("tone.json") else {}
def st(b,sh):
    d=np.abs(b-bg).sum(2)>26; l=b@[.3,.59,.11]
    if sh: r=b/np.maximum(bg,1); d&=~((np.ptp(r,axis=2)<.16)&(l<130)&(l>50))
    p=l[d]; s=(b.max(2)-b.min(2))[d]/np.maximum(b.max(2)[d],1); return p.mean(),s.mean()
def go(q):
    n,ks=q; f=f"/tmp/tone{n}.jpg"; subprocess.run(["node","mstrip.cjs",f,",".join(ks),str(c)],check=True,capture_output=True); a=np.array(Image.open(f).convert("RGB")).astype(float); r={}
    for j,k in enumerate(ks):
        X=j%2*c*10; Y=j//2*c*2; v=[(st(a[Y:Y+c,X+i*c:X+i*c+c],0),st(a[Y+c:Y+2*c,X+i*c:X+i*c+c],1)) for i in (0,2)]; r[k]=[float(np.mean([m[t]/o[t] for o,m in v])) for t in (0,1)]
    os.remove(f); return r
R={}
with ThreadPoolExecutor(5) as x:
    for r in x.map(go,enumerate([K[i:i+22] for i in range(0,len(K),22)])): R.update(r)
A=np.array(list(R.values())); print("light",np.percentile(A[:,0],[2,10,50,90,98]).round(2),"colour",np.percentile(A[:,1],[2,10,50,90,98]).round(2))
T={k:[round(float(np.clip(old.get(k,[1,1])[0]*(1.02/v[0])**1.0,.62,1.22)),3),round(float(np.clip(old.get(k,[1,1])[1]*(1/v[1])**.8,.85,1.45)),3)] for k,v in R.items()}; json.dump(T,open("tone.json","w"))
