"""Art-only gnome masters. Writes solely into SpriteMaker exports; never the game."""
import sys, math, json, importlib
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, '/media/raid/valhallasc-data/firefox-scrolling/scripts')
import cel_common as cc
from cel_common import V

def new_body(m,clip,facing,k,female,hat=False):
 p={**m.DEFAULT,**m.CLIPS[clip][2](k)}
 R,xf,joints=cc.skeleton(p); psi=cc.rig.psi_for(facing)
 cls=m.__name__.replace('make_','').replace('_cel_sprites','').replace('_sprites','')
 if cls=='priest':
  for sx,key in [(-1,'L'),(1,'R')]:
   shoulder=V(sx*cc.SHOULDER_X,0,cc.SHOULDER)
   elbow,hand=cc.rig.ik2(shoulder,V(*p['hand'+key]),13.5,13.5,cc.unit(V(sx*.3,-.45,-1)))
   joints[key]['elbow'],joints[key]['hand']=xf(elbow),xf(hand)
 ink=cc.Ink(psi,m.COLOR); C=m.COLOR
 # Whole new anatomy, on the actual wearable skeleton: generous forearms,
 # barrel waist, sturdy calves and broad hands; equipment contact points fixed.
 was_female=cc.FEMALE;cc.FEMALE=False
 cc.base_body(ink,xf,joints,R,w=1.24,torso_width=8.0 if female else 8.25,torso_depth=3.9)
 cc.FEMALE=was_female
 metal='ironbrass'; leather='leather' if 'leather' in C else 'umber'
 for key,j in joints.items():
  ink.bone(j['knee']+(j['ankle']-j['knee'])*.45,j['ankle'],2.9,2.35,'pants',-.18)
  ink.bone(j['ankle']+V(0,-.8,-1.6),j['ankle']+V(0,4,-2),2.4,2.65,leather,-.16)
  # Full finger/knuckle silhouette terminates at the unchanged weapon grip.
  ink.bone(j['hand']-R@V(0,0,1.2),j['hand']+R@V(0,0,1.65),2.9,2.3,'skin',-.20)
 # A practical fitted under-tunic: short panels, asymmetric fastening, no
 # projecting belts or pouches to cut through an equipped chest piece.
 ink.plate([xf(q) for q in [(-7.5,3.8,62),(7.5,3.8,62),(7.7,3.8,43),(-7.7,3.8,43)]],'cloth',1)
 ink.plate([xf(q) for q in [(-5.8,3.95,62),(-3.9,3.95,62),(2.6,3.95,45),(.7,3.95,45)]],'cloth',3,True)
 head=cc.head_frame(ink,xf,psi,p,turn={'assassin':1.,'mage':.6,'hunter':.3,'warrior':.5,'priest':1.}[cls])
 H,hd,front,side=head['H'],head['hd'],head['front'],head['side']
 if hat:
  original_H=H
  H=lambda x,y:original_H(x*.86,y)
 # Facial planes use the original skin/hair ramps, retaining player tinting.
 def poly(points,mat,tone,z,outline=True):ink.poly([H(*q)for q in points],C[mat][tone],hd+z,outline)
 def local(points,mat,tone,z=0,outline=True):
  # True yaw for ears and hair, with projection-dependent depth.
  a=[];ds=[]
  for x,y,z0 in points:
   near=-side*x+front*y;a.append(H(front*x+side*y,z0-near*.32));ds.append(hd-3.7-near*.22-z0*.025+z)
  ink.poly(a,C[mat][tone],float(np.mean(ds)),outline)
 # Broad pointed ears attach to the skull; far ear drawn before face.
 if not hat:
  for sx in sorted([-1,1],key=lambda s:s*side):
   local([(sx*9,1,4),(sx*13,-2,7),(sx*17,-2,5),(sx*18,-5,1),(sx*16,-5,-4),(sx*12,-2,-5),(sx*9,1,-2)],'skin',1 if sx*side<0 else 2,-.12)
   local([(sx*11.5,-1.7,2),(sx*14.5,-2.5,4),(sx*16,-4,1),(sx*14.5,-4,-2),(sx*12,-1.7,-2)],'skin',0,-.25,False)
   local([(sx*12,-1.9,1),(sx*14.5,-2.7,2),(sx*14,-3.3,-1),(sx*12,-1.9,-2)],'skin',1,-.28,False)
 # Chunky cheek/jaw silhouette instead of the human's long pointed chin.
 face=[(-9,8),(-11.3,4),(-11.4,-2),(-9.3,-7.5),(-5,-11.5),(0,-12.2),(5,-11.5),(9.3,-7.5),(11.4,-2),(11.3,4),(9,8),(0,11)]
 poly(face,'skin',2,-4)
 poly([(4,8),(9,7),(11,1),(9,-6),(4,-11.5),(-1,-12),(2,-5)],'skin',1,-4.05,False)
 poly([(-9,1),(-6,5),(-2,4),(-4,-1),(-8,-4)],'skin',3,-4.08,False)
 # Directional cropped, swept hair. No human crown/fringe is copied.
 n=12
 def v(r,i):
  a=i*math.tau/n
  rad=[11.5,11.7,8.1,3.6][r] + (.7*math.sin(a*3+.8) if r<3 else 0)
  lower=-1+5*math.cos(a)-max(0,math.cos(a))*2*math.sin(a*3+.8)
  zz=[lower,8.7,13.4+1.3*math.sin(a*3+.3),15.2][r]
  return (rad*math.sin(a)-r*.7,rad*.78*math.cos(a)-r*.2,zz)
 for r in range(3):
  for i in range(n):
   ang=(i+.5)*math.tau/n; light=math.sin(ang)*.65+math.cos(ang)*.35; tone=1 if r==0 else (3 if r==2 and light<-.4 else 2)
   local([v(r,i),v(r,i+1),v(r+1,i+1),v(r+1,i)],'hair',tone,-.05,False)
 # Swept forelock follows yaw; three broad planes read at delivered size.
 local([(-10,6,8),(-8,8,12),(-3,7,16),(1,7,14),(6,7,16),(9,7,10),(4,9,9),(-1,10,8),(-3,9,9)],'hair',2,-.25)
 local([(-7,7.8,10),(-1,7.8,13),(3,7.8,12),(-1,9,8)],'hair',3,-.32,False)
 local([(-10,6,7),(-3,9,9),(-1,10,7),(-6,8,6)],'hair',1,-.34,False)
 if female and not hat:
  # One tucked braided knot at the nape, rather than a full human hair curtain.
  local([(-9,-5,2),(-12,-8,-2),(-10,-10,-8),(-5,-10,-11),(0,-8,-7),(-2,-6,-1)],'hair',1,.12)
  for i in range(3):local([(-9+i*.8,-10,-2-i*2),(-6+i*.8,-10,-1-i*2),(-5+i*.8,-10,-3-i*2),(-8+i*.8,-10,-4-i*2)],'hair',2,.03,False)
  local([(-7,-10,-7),(-3,-10,-7),(-3,-10,-8.5),(-6,-10,-8.5)],metal,2,-.02,False)
 if front>-.35:
  # Readable almond eyes, emphatic brows, broad bridge and rounded tip.
  for sx in [-1,1]:
   if abs(side)>.85 and sx*side<0:continue
   ex=sx*4.6*max(.32,front)+side*3.5; ey=-.2
   if p.get('eyes')=='closed':poly([(ex-2.5,ey),(ex,ey-.7),(ex+2.5,ey+.3)],'brow',0,-5.8,False)
   else:
    poly([(ex-2.8,ey+.4),(ex-1.5,ey+2.1),(ex+2.8,ey+1.5),(ex+2.5,ey-1.4),(ex-.7,ey-1.8)],'white',2,-5.4)
    poly([(ex-.6,ey+1.8),(ex+1.2,ey+1.5),(ex+1.2,ey-1.4),(ex-.6,ey-1.4)],'iris',2,-5.5,False)
    poly([(ex,ey+1.2),(ex+.6,ey+1),(ex+.6,ey-1.2),(ex,ey-1.2)],'brow',0,-5.6,False)
    poly([(ex-.7,ey+1),(ex+.1,ey+1),(ex+.1,ey+1.8),(ex-.7,ey+1.8)],'white',3,-5.65,False)
   poly([(ex-3,3.5),(ex-1.7,5.1),(ex+2.5,4.4),(ex+2.7,3.2),(ex,3.8)],'hair',1,-5.85,False)
   # Widely spaced freckles, kept off the eyes and nose.
   for x,y in [(ex-2,-4.1)]:poly([(x,y),(x+.8,y),(x+.8,y-.8),(x,y-.8)],'skin',1,-5.91,False)
  nx=side*7
  if abs(side)>.75 and not hat:
   nx=side*10.5;s=1 if side>0 else-1
   poly([(nx-s*1.5,-1.5),(nx+s*1.8,-2),(nx+s*5.2,-3),(nx+s*6,-4.2),(nx+s*5.8,-5.5),(nx+s*2.4,-6.5),(nx-s*.8,-6.8),(nx-s*2.5,-5.2)],'skin',2,-6,False)
   poly([(nx-s*.5,-2.8),(nx+s*1.8,-3),(nx+s*2.5,-4),(nx+s*2,-5.2),(nx-s*.3,-5.5)],'skin',3,-6.05,False)
  else:
   poly([(nx-2.7,-1.7),(nx+1.8,-1.7),(nx+4,-4.3),(nx+3,-6.5),(nx-.8,-7),(nx-3.5,-5.2)],'skin',2,-6,False)
   poly([(nx-1.5,-2.5),(nx+.6,-2.4),(nx+1.9,-4.7),(nx+.8,-5.7),(nx-1.9,-5)],'skin',3,-6.05,False)
  nx=side*6
  if not female:
   # Cropped forked whiskers and a small chin braid, a new gnome face shape.
   poly([(nx-1,-6.3),(nx-4.5,-6),(nx-7,-8.7),(nx-3.7,-8.8),(nx-.4,-7.9)],'hair',1,-6.12)
   poly([(nx+.5,-6.4),(nx+3.8,-6.4),(nx+6.3,-8.5),(nx+3,-9),(nx+.4,-8)],'hair',2,-6.13)
   poly([(nx-3.5,-10),(nx+2.5,-10),(nx+2,-14.8),(nx-.4,-17),(nx-2.6,-14.2)],'hair',1,-5.3)
   poly([(nx-1.8,-11),(nx+.5,-11.3),(nx+1,-13),(nx-1.7,-12.8)],'hair',3,-5.4,False)
   poly([(nx-2,-14),(nx+1.9,-14),(nx+1.5,-15.4),(nx-1.8,-15.4)],metal,2,-5.5,False)
  else:
   poly([(nx-2.1,-8.8),(nx+2.4,-8.4),(nx+1,-9.6),(nx-1,-9.8)],'mouth',1,-6.2,False)
 # Under a helmet, scalp stays inside the existing headgear envelope. Ears,
 # braid and ornaments are hidden by the dedicated body_hat, as in the client.
 return ink.resolve(clip in ('hurt','die') and k==0)
