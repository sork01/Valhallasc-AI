# takes only the tables and the colour functions out of the two cloak scripts, without the rest of the sprite tool chain
import ast,json,os,colorsys,math
from PIL import Image
def part(f,names):
    t=ast.parse(open(f).read()); t.body=[n for n in t.body if isinstance(n,ast.FunctionDef) and n.name in names or isinstance(n,(ast.Assign,ast.AnnAssign)) and getattr((n.targets[0] if isinstance(n,ast.Assign) else n.target),"id","") in names]; return compile(t,f,"exec")
class cc:
    @staticmethod
    def palette_of(m): return m,None
import types
class NP: 
    uint8=None
    @staticmethod
    def array(*a): return None
g={"colorsys":colorsys,"math":math,"cc":cc,"np":NP}
src=open("scripts/bespoke_cloak_shapes.py").read()
t=ast.parse(src)
exec(part("scripts/bespoke_cloak_shapes.py",{"TIERS","CLOAK_COLOR_THEMES","_hls_hex","_ramp","cloak_profile"}),g)
fn=src[src.index("def palette_for"):src.index("def compute_pose")]; fn=fn[:fn.index("    pal_hex, color")]+"    return mats\n"; g["_PALETTE_CACHE"]={}; exec(fn,g)
out={"%02d"%(i+1):{"mats":g["palette_for"](i),"p":g["cloak_profile"](i)} for i in range(50)}
json.dump(out,open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"cloaks.json"),"w")); print(out["01"])
a=Image.open("client/assets/warrior_progression_cloak_regearchainforged.png").convert("RGBA"); print(a.size)
from collections import Counter; print(Counter("#%02x%02x%02x"%p[:3] for p in a.getdata() if p[3]>200).most_common(14)); a.crop((0,0,1100,560)).save("/tmp/cfc.png")
