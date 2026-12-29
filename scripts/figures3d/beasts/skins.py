import glob,os
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
def do(f):
    w=f[:-3]+"webp"
    if os.path.exists(w) and os.path.getmtime(w)>=os.path.getmtime(f): return
    b=open(f,"rb").read(); i=b.index(b"ENDHDR\n")+7; h=dict(l.split(b" ",1) for l in b[:i].split(b"\n") if b" " in l); Image.frombytes("RGBA",(int(h[b"WIDTH"]),int(h[b"HEIGHT"])),b[i:]).save(w,quality=86,method=4,exact=True)
with ThreadPoolExecutor(4) as x: list(x.map(do,glob.glob("out/*.pam")))
