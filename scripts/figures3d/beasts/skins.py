# skins.py : the painted skins as WebP, brought to the light and colour of the drawing (tone.json, made by tone.py)
import glob,json,os
import numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
T=json.load(open("tone.json")) if os.path.exists("tone.json") else {}; tm=os.path.getmtime("tone.json") if T else 0
def do(f):
    w=f[:-3]+"webp"; k=os.path.basename(f)[:-4]
    if os.path.exists(w) and os.path.getmtime(w)>=max(os.path.getmtime(f),tm): return
    b=open(f,"rb").read(); i=b.index(b"ENDHDR\n")+7; h=dict(l.split(b" ",1) for l in b[:i].split(b"\n") if b" " in l); W,H=int(h[b"WIDTH"]),int(h[b"HEIGHT"]); a=np.frombuffer(b,np.uint8,W*H*4,i).reshape(H,W,4).copy()
    if k in T:
        l,s=T[k]; q=a[...,:3].astype(np.float32); y=(q@np.array([.3,.59,.11],np.float32))[...,None]; e=(a[...,3:]/255.); a[...,:3]=np.clip(q*(1-e)+((y+(q-y)*(1+(s-1)*np.clip(1.35-np.ptp(q,axis=2,keepdims=True)/np.maximum(q.max(2,keepdims=True),1)*1.9,0,1)))*l)*e,0,255)      # what glows keeps its own light
    Image.fromarray(a,"RGBA").save(w,quality=86,method=4,exact=True)
with ThreadPoolExecutor(6) as x: list(x.map(do,glob.glob("out/*.pam")))
