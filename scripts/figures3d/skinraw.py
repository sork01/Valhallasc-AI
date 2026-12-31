import os,struct,sys
from PIL import Image
A=os.path.expanduser("~/dev/valhalla-dev/client/assets/beasts3d/"); O=sys.argv[1]+"/skin/"; os.makedirs(O,exist_ok=True)
for f in sorted(os.listdir(A)):
    if f.endswith(".webp"):
        i=Image.open(A+f).convert("RGBA"); i=i.resize((max(1,i.width//2),max(1,i.height//2)),4) if 0 else i; open(O+f[:-5]+".raw","wb").write(struct.pack("<II",*i.size)+i.tobytes())
