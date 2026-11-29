"""Stocky gnome master and refitted equipment, using Tidekin's reviewed death."""
import sys,importlib.util,json,math,gc,hashlib,inspect
from pathlib import Path
import numpy as np
from PIL import Image
spec=importlib.util.spec_from_file_location('gnome_art',str(Path(__file__).with_name('gnome_body.py')));art=importlib.util.module_from_spec(spec);spec.loader.exec_module(art)
cc=art.cc
sys.path.insert(0,str(Path(__file__).resolve().parent))
import death_reference as death
sys.path.append(str(Path(__file__).resolve().parents[2]/'human-race-20261129'/'body'))
import skirt_legs
OUT=Path(__file__).resolve().parents[1];OUT.mkdir(parents=True,exist_ok=True)
CURRENT=None
LEGS=None
DROPPED=False
def mark_inks(source):
 lines=source.splitlines();out=[]
 for line in lines:
  out.append(line)
  if 'inks = {'in line:out.append(line[:len(line)-len(line.lstrip())]+'for part,ink in inks.items():ink.gnome_part=part')
 return chr(10).join(out)+chr(10)
# All native class renderers share this actual arm solver. Lower the elbow
# pole and shorten both arm bones; body, sleeves, gloves and grips use it.
original_ik2=cc.rig.ik2
def gnome_ik2(a,b,l1,l2,pole):
 if abs(l1-13.5)<1e-8 and abs(l2-13.5)<1e-8:
  return original_ik2(a,b,11.5,11.5,cc.unit(art.V(.12 if a[0]>=0 else -.12,-.35,-1)))
 return original_ik2(a,b,l1,l2,pole)
cc.rig.ik2=gnome_ik2

def barrel_panels(halfwidth,y,bottom=38,top=67):
 # One compact barrel silhouette for either body, including the actual armor.
 levels=[(top,.88,.82),(bottom+(top-bottom)*.68,1.03,1.08),(bottom+(top-bottom)*.30,1.08,1.06),(bottom,1.0,.98)]
 def at(j,i):
  z,w,d=levels[j];a=(i+.5)*math.tau/8
  return (math.sin(a)*halfwidth*w,math.cos(a)*y*d,z)
 return [([at(j,i),at(j,i+1),at(j+1,i+1),at(j+1,i)],2 if math.cos((i+1)*math.tau/8)>.1 else 1) for j in range(3)for i in range(8)]
def barrel_torso(ink,xf,mat,halfwidth,y,bottom=38,top=67,push=0):
 previous=ink.z.copy()
 for points,tone in barrel_panels(halfwidth,y,bottom,top):
  q=[ink.project(xf(v)) for v in points];xy=np.array([a for a,b in q]);dep=np.array([b for a,b in q]);plane=np.linalg.lstsq(np.c_[np.ones(4),xy],dep,rcond=None)[0];axis=plane[1:]
  if np.linalg.norm(axis)<1e-6:ink.poly(xy,ink.color[mat][tone],dep.mean()+push-.01,False)
  else:
   axis=cc.unit(axis);along=xy@axis;c=xy.mean(0);a=c+axis*(along.min()-c@axis);b=c+axis*(along.max()-c@axis)
   ink.poly(xy,ink.color[mat][tone],push-.01,False,gradient=(a,b,plane[0]+a@plane[1:],plane[0]+b@plane[1:]))
 mask=ink.z<previous;ink.index[mask&~cc.ndi.binary_erosion(mask,iterations=cc.SS)]=1
cc.torso_panels=barrel_panels;cc.torso=barrel_torso

def refit_assassin(m):
 # Fork only in memory. Compact, connected fabric straps remain part of the
 # original colored armor layer instead of edge-on polygon hairs.
 for obj,name in [(m,'female_layers'),(m.old,'render_frame')]:
  source=inspect.getsource(getattr(obj,name));a=source.index('        for sx, length in');b=source.index("        if mat == 'moon':",a)
  source=source[:a]+"""        for sx in (-1,1):
            wind=p['sway']*.3
            A=xf((sx*3.5,-5.5,73));B=xf((sx*7+wind,-7,61));C=xf((sx*10+wind,-8,49))
            ink.bone(A,B,2.7,2.3,scarf,-.15)
            ink.bone(B,C,2.3,1.3,scarf,-.15)
"""+source[b:]
  if name=='render_frame':
   a=source.index('    def torso(');b=source.index("    torso(body,",a)
   source=source[:a]+"""    def torso(ink,mat,halfwidth,y,bottom=38,top=67):
        cc.torso(ink,xf,mat,halfwidth,y,bottom,top)

"""+source[b:]
   obj.cc=cc;obj.Ink.color=obj.COLOR
  exec(compile(mark_inks(source),'<gnome-compact-assassin>','exec'),obj.__dict__)

FITTING_REVISION='barrel-short-arms-20261129-3'
def local_shape(point):
 x,y,z=point
 # One 3D fitting map is used for new anatomy and every original gear vertex.
 # Short, broad biological proportions; head-local facial artwork keeps its size.
 if z<=4:zz=z
 elif z<=37:zz=4+(z-4)*.4284848485
 elif z<=66:zz=18.14+(z-37)*.8620689655
 else:zz=43.14+(z-66)*.76
 # Volume belongs to the torso, while stride and the lying corpse stay compact.
 t=max(0.,min(1.,(z-25)/50))
 depth=1.15+.5*math.sin(math.pi*t)**2
 return art.V(x*1.5,y*depth,zz)
def raw_fit(point,state):
 R,old_root,new_root,_=state
 local=art.V(0,0,37)+R.T@(point-old_root)
 return new_root+R@(local_shape(local)-art.V(0,0,18.14))
def configure(m,clip,k):
 global CURRENT,LEGS,DROPPED
 p={**m.DEFAULT,**m.CLIPS[clip][2](k)}
 DROPPED=p.get('dropped',False)
 R,xf,joints=cc.skeleton(p);old_root=xf((0,0,37))
 new_root=art.V(old_root[0]*1.5,old_root[1]*.72,18.14+(old_root[2]-37)*.64)
 if clip=='die'and p['lean']<=-75:new_root[2]=6+(old_root[2]-6)*.64
 CURRENT=(R,old_root,new_root,0.)
 # Solve a real short-legged rig. Merely squeezing original knee coordinates
 # changes bone lengths when the legs bend or the actor falls.
 LEGS={'joints':[],'segments':[],'feet':[]}
 def rotation(a,b):
  a=cc.unit(a);b=cc.unit(b);cross=np.cross(a,b);c=float(a@b)
  if c> .999999:return np.eye(3)
  if c<-.999999:
   axis=cc.unit(np.cross(a,art.V(1,0,0)if abs(a[0])<.8 else art.V(0,1,0)))
   return 2*np.outer(axis,axis)-np.eye(3)
  x,y,z=cross;K=np.array([[0,-z,y],[z,0,-x],[-y,x,0]])
  return np.eye(3)+K+K@K/(1+c)
 for sx,key in [(-1,'L'),(1,'R')]:
  old=joints[key];hip=raw_fit(old['hip'],CURRENT)
  ankle=art.V(old['ankle'][0]*1.5,old['ankle'][1]*.64,4+(old['ankle'][2]-4)*.64)
  if clip=='die'and k>=4 and old['ankle'][2]<=5.1:
   horizontal=ankle[:2]-hip[:2];goal=math.sqrt(max(0.,17.8**2-(ankle[2]-hip[2])**2))
   if np.linalg.norm(horizontal)>1e-6:ankle[:2]=hip[:2]+horizontal/np.linalg.norm(horizontal)*goal
  pole=raw_fit(old['knee'],CURRENT)-(hip+ankle)*.5
  if np.linalg.norm(pole)<1e-6:pole=R@art.V(sx*.1,1,.1)
  knee,ankle=cc.rig.ik2(hip,ankle,9.,9.,cc.unit(pole))
  new={'hip':hip,'knee':knee,'ankle':ankle}
  LEGS['feet'].append((old['ankle'],ankle))
  for name in new:LEGS['joints'].append((old[name],new[name]))
  for a,b in [('hip','knee'),('knee','ankle')]:
   LEGS['segments'].append((old[a],old[b],new[a],new[b],rotation(old[b]-old[a],new[b]-new[a])))
def reshape(point):
 if CURRENT is None:raise RuntimeError('Configure the body-local fitting pose first')
 fitted=raw_fit(point,CURRENT)
 local=art.V(0,0,37)+CURRENT[0].T@(point-CURRENT[1])
 if LEGS is not None:
  for old,new in LEGS['joints']:
   if np.linalg.norm(point-old)<1e-7:return new.copy()
  if local[2]<37.9:
   for old,new in LEGS['feet']:
    if np.linalg.norm(point-old)<6.5:return new+(point-old)*1.25
   best=None
   for a,b,A,B,Q in LEGS['segments']:
    t=max(0.,min(1.,float((point-a)@(b-a))/float((b-a)@(b-a))))
    offset=point-(a+t*(b-a));distance=float(offset@offset)
    if distance<49 and (best is None or distance<best[0]):best=(distance,A+t*(B-A)+Q@offset*1.25)
   if best is not None:return best[1]
 return fitted
orig_project=cc.Ink.project
def fit_for_ink(ink,point):
 if DROPPED and getattr(ink,'gnome_part','').startswith('weapon_'):return art.V(point[0]*1.15,point[1]*.85,point[2])
 return reshape(point)
def project(self,point):
 xy,depth=orig_project(self,fit_for_ink(self,point));return xy,depth-getattr(self,'gnome_bias',0)
cc.Ink.project=project

def patch_legacy(m):
 if hasattr(m,'old')and hasattr(m.old,'Ink'):
  legacy=m.old.Ink
  if not getattr(legacy,'gnome_retarget',False):
   before=legacy.project
   def p(self,point,_before=before):return _before(self,fit_for_ink(self,point))
   legacy.project=p;legacy.gnome_retarget=True
 if hasattr(m,'Ink')and m.Ink is not cc.Ink and not getattr(m.Ink,'gnome_retarget',False):
  legacy=m.Ink;before=legacy.project
  def p(self,point,_before=before):return _before(self,fit_for_ink(self,point))
  legacy.project=p;legacy.gnome_retarget=True

def render_gear(m,cls,clip,facing,k):
 parts=m.render_frame(clip,facing,k)
 if cls=='assassin':
  # Legacy gear uses the same original skeleton; retarget its projection too.
  old=m.old.render_frame(clip,facing,k)
  for key in ['armor_shadow','armor_moon','weapon_daggers','weapon_moonfang']:
   if key not in parts:parts[key]=old[key]
 return {k:v for k,v in parts.items()if k!='body'}

# The fitted corpse is shorter and deeper than the Human's, so its trousers are set farther back (measured).
GNOME_FALL=((12,26,40),-16.)
def body_art(m,job,clip,facing,k,female,hat):
 """The gnome body, with a Mage's or Priest's trousers kept behind the near side of the robe (skirt_legs.py).
 Call configure() for the pose first. The skirt is projected through the body fit alone, without the leg snapping."""
 index,depth=art.new_body(m,clip,facing,k,female,hat)
 if job in skirt_legs.CLASSES:
  R,xf,joints=cc.skeleton({**m.DEFAULT,**m.CLIPS[clip][2](k)});ink=cc.Ink(cc.rig.psi_for(facing),m.COLOR)
  depth=skirt_legs.push(job,clip,lambda:art.new_body(m,clip,facing,k,female,hat)[0],m.COLOR['pants'],
                        lambda point:orig_project(ink,raw_fit(xf(art.V(*point)),CURRENT)),depth,fall=GNOME_FALL)
 return index,depth
def prepare(job):
 """The class maker with the gnome fall, arm, projection and weapon refits installed (also used by the all-gear export)."""
 m=art.importlib.import_module('make_'+job+('_sprites'if job=='priest'else'_cel_sprites'));death.install(m);patch_legacy(m)
 if job=='hunter'and not getattr(m,'gnome_bow_fit',False):
  original_bow=m.bow_points
  def fitted_bow(centre,axis,face,half,bulge,n=8):
   # A smaller bow model, around the unchanged gripping hand. String nock,
   # arrow and back-mounted quiver keep their original attachment points.
   return original_bow(centre,axis,face,half*.78,bulge*.85,n)
  m.bow_points=fitted_bow;m.gnome_bow_fit=True
 if job=='warrior'and not getattr(m,'gnome_blade_fit',False):
  # Refit blade length only. Hilts, guards and shields remain on their actual
  # hand/forearm anchors; the design is consistent through every clip.
  source=inspect.getsource(m.render_frame)
  assert source.count('length = 37 if royal else 34')==1
  assert source.count('tip = guard + u * 38')==1
  source=source.replace('length = 37 if royal else 34','length = (37 if royal else 34) * .60')
  source=source.replace('tip = guard + u * 38','tip = guard + u * (38 * .56)')
  # Shield: carried forward of the fist, and while its front is toward the
  # viewer it covers the broad gnome hand and forearm that showed through it.
  def cut(a,b):
   nonlocal source
   assert source.count(a)==1,a;source=source.replace(a,b)
  cut('centre = (elbow_l + hand_l) / 2 + shield_n * 3.6','centre = (elbow_l + hand_l) / 2 + shield_n * 6')
  for line in ["        face = 'gold' if royal else 'steel'\n","    face_n = shield_n\n"]:
   pad=line[:len(line)-len(line.lstrip())]
   cut(line,pad+"ink.gnome_bias = 7 if float((ink.turn @ shield_n) @ V(0, -.866, .5)) > .15 else 0\n"+line)
  exec(compile(mark_inks(source),'<gnome-fitted-warrior>','exec'),m.__dict__)
  m.gnome_blade_fit=True
 if job=='priest'and not getattr(m,'gnome_mace_fit',False):
  # Shorten the shaft around its unchanged fist. Preserve the flanged head,
  # grip and Sunbreaker details consistently across all poses.
  source=inspect.getsource(m.render_frame)
  assert source.count('neck = hand + u * (21 if sun else 19)')==1
  source=source.replace('neck = hand + u * (21 if sun else 19)','neck = hand + u * ((21 if sun else 19) * .62)')
  source=source.replace('if cc.FEMALE:\n            cc.torso','if True:\n            cc.torso')
  exec(compile(mark_inks(source),'<gnome-fitted-priest>','exec'),m.__dict__)
  m.gnome_mace_fit=True
 if job=='mage'and not getattr(m,'gnome_staff_fit',False):
  # Shorten the shaft above the unchanged fist so the crystal head and spell
  # glow stay inside the frame in every attack facing.
  source=inspect.getsource(m.render_frame)
  assert source.count('top = hand + u * 36')==1
  source=source.replace('top = hand + u * 36','top = hand + u * (36 * .85)')
  exec(compile(mark_inks(source),'<gnome-fitted-mage>','exec'),m.__dict__)
  m.gnome_staff_fit=True
 if job=='assassin':refit_assassin(m)
 if job not in ['warrior','priest','mage']:
  source=inspect.getsource(m.render_frame);exec(compile(mark_inks(source),'<gnome-tagged-equipment>','exec'),m.__dict__)
 return m
def render(job,gender,full=False):
 cc.FEMALE=gender=='female';cc.SHOULDER_X,cc.HIP_X=(7.2,4.7)if cc.FEMALE else(8,4.2)
 m=prepare(job)
 meta=json.loads((Path('/home/serveperry/webserver/www/Valhalla/current/assets')/((('warrior_layered'if job=='warrior'else job)+('_f'if cc.FEMALE else''))+'_sprites.txt')).read_text())
 palette=np.array([[0,0,0,0]]+[[int(c[i:i+2],16)for i in(1,3,5)]+[255]for c in m.PALETTE[1:]],np.uint8)
 stem=job+'-'+gender
 scratch=OUT/('scratch-'+stem);scratch.mkdir(exist_ok=True)
 all_parts=set()
 clips=meta['clips'].items()if full else[(c,meta['clips'][c])for c in ['idle','walk','die']]
 only_clip=sys.argv[sys.argv.index('--clip')+1]if'--clip'in sys.argv else None
 for clip,info in clips:
  if only_clip and clip!=only_clip:continue
  if '--assemble-only'in sys.argv:continue
  sheets={};depths={}
  for di,facing in enumerate(cc.DIRS):
   for k in range(info['n']if full or clip in ['walk','die']else 1):
    configure(m,clip,k)
    parts=render_gear(m,job,clip,facing,k)
    for hat,name in [(False,'body'),(True,'body_hat')]:parts[name]=body_art(m,job,clip,facing,k,cc.FEMALE,hat)
    for name,(ix,z)in parts.items():
     if name not in sheets:sheets[name]=Image.new('RGBA',(1280,1280));depths[name]=Image.new('RGB',(1280,1280),(255,255,0))
     mask=ix>0
     assert not mask[[0,-1],:].any()and not mask[:,[0,-1]].any(),(job,gender,clip,facing,k,name,'clipped')
     encoded=np.full(ix.shape,65535,np.uint16);encoded[mask]=np.clip(np.round((z[mask]+512)*64),0,65534).astype(np.uint16)
     rgb=np.zeros((*ix.shape,3),np.uint8);rgb[...,0]=encoded>>8;rgb[...,1]=encoded&255
     xy=(k*160,di*160);sheets[name].paste(Image.fromarray(palette[ix]),xy);depths[name].paste(Image.fromarray(rgb),xy)
  all_parts.update(sheets)
  for key in sheets:
   sheets[key].save(scratch/(clip+'-'+key+'.png'));depths[key].save(scratch/(clip+'-'+key+'-depth.png'))
   sheets[key].close();depths[key].close()
  sheets.clear();depths.clear();gc.collect()
  print(job,gender,clip,flush=True)
 # A separate bounded call can render each clip. Assemble only when all five
 # strips are present, and infer the exact part names from their filenames.
 if full and not all((scratch/(c+'-body_hat-depth.png')).exists()for c in meta['clips']):return
 all_parts={p.name[len('idle-'):-4]for p in scratch.glob('idle-*.png')if not p.name.endswith('-depth.png')}
 for key in sorted(all_parts):
  for depth in [False,True]:
   suffix='-depth'if depth else''
   im=Image.new('RGB'if depth else'RGBA',(1280,6400),(255,255,0)if depth else(0,0,0,0))
   for clip,info in meta['clips'].items():
    path=scratch/(clip+'-'+key+suffix+'.png')
    if path.exists():
     with Image.open(path)as strip:im.paste(strip,(0,info['row0']*160))
   target=OUT/(stem+'-'+key+suffix+'.png');temp=target.with_suffix('.next.png');im.save(temp);im.close();temp.replace(target);gc.collect()
 (OUT/(stem+'-manifest.json')).write_text(json.dumps({'parts':sorted(all_parts),'full':full,'sourceDirections':cc.DIRS,'fittingRevision':FITTING_REVISION,'headRevision':hashlib.sha256(Path(str(Path(__file__).with_name('gnome_body.py'))).read_bytes()).hexdigest(),'legBoneLength':9.,'fittingMap':'body-local width 1.5, barrel torso depth 1.15–1.65; hip 18.14, shoulder 43.14, true leg bones 9; lowered compact arms, fixed ground props; pose rotation follows fitting, planted ankles at z4','death':'Tidekin/Mothkin reviewed eight-key fall'}))
if __name__=='__main__':
 if '--gender'not in sys.argv:raise SystemExit('Run one body per process: --gender female or --gender male')
 full='--full'in sys.argv; jobs=[a for a in sys.argv[1:]if a in ['assassin','mage','hunter','warrior','priest']]or['assassin']
 for j in jobs:
  for gender in ['female','male']:
   if '--gender'in sys.argv and gender!=sys.argv[sys.argv.index('--gender')+1]:continue
   render(j,gender,full)
