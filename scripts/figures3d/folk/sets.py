# sets.py out.json <cls:variant-of-all-slots>... : full sets, for looking at
import json,sys,os
o={}
for a in sys.argv[2:]:
    c,v=a.split(':'); b=v
    if v.isdigit(): b='bespoke_%s_%02d'%(c,int(v))
    if v.startswith('l'): b='regear'+v
    alt={'crimson':('sword',),'azure':('royal',),'apprentice':('ash',),'runic':('crystal',),'pilgrim':('mace',),'dawn':('sunmace',),'scout':('shortbow',),'warden':('wardenbow',),'shadow':('daggers',),'moon':('moonfang',)}
    items=[f'{c}_{s}_{b}' for s in ('armor','head','shoulders','gloves')]+[f'{c}_weapon_{alt.get(b,(b,))[0]}']+[f'{c}_{s}_{b}' for s in ('pants','necklace')]
    o[c+'_'+v]={'items':[i for i in items if os.path.exists(f'prims/{i}.json')]}
json.dump(o,open(sys.argv[1],'w'))
