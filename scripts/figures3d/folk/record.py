"""record.py <what>... : what each worn item is made of, as solids' primitives in one still pose, each with the joint it hangs on.
what: bespoke | regear | first | all. Writes prims/<class>_<kind>_<variant>.json : {mats, prims:[{t, at, pts, r, mat, tone, ...}]}"""
import importlib, json, os, sys, math
from pathlib import Path
import numpy as np
S = Path.home() / 'dev/valhalla-dev/scripts'; os.chdir(S); sys.path.insert(0, str(S)); sys.argv = sys.argv[:1] + sys.argv[1:]
WHAT = sys.argv[1:] or ['all']; sys.argv = sys.argv[:1]
import cel_common as cc
V, unit = cc.V, cc.unit
OUT = Path(__file__).resolve().parent / 'prims'; OUT.mkdir(exist_ok=True)
J0 = {'shoulder': (8, 0, 66), 'elbow': None, 'hand': None, 'hip': (4.2, 0, 37), 'knee': (4.6, .5, 20), 'ankle': (4.8, -.6, 4)}
up, low = unit(V(.120, -.010, -.233)), unit(V(.128, .062, -.300))      # the same directions as the figure's own arms at rest
J0['elbow'] = tuple(V(*J0['shoulder']) + up * 13.5); J0['hand'] = tuple(V(*J0['elbow']) + low * 13.5)
NAMES = [k + '.' + s for s in 'LR' for k in J0]
nudge = {}      # joint name -> displacement, 'torso', 'head'

def skeleton(p, arm=13.5, leg=17):
    j = {s: {k: V((-1 if s == 'L' else 1) * v[0], v[1], v[2]) + nudge.get(k + '.' + s, 0) for k, v in J0.items()} for s in 'LR'}
    d = nudge.get('torso', 0)
    return TURN, (lambda a: V(*a) + d), j
TURN = np.eye(3)
class H2(np.ndarray): pass
def head_frame(ink, xf, psi, p, turn=.3):
    return dict(H=lambda x, y: V(x, y), hd=0., front=1., side=0.)
made = []
class Rec:
    def __init__(self, psi, color): self.turn = np.eye(3); self.color = color; self.back = {v: (m, i) for m, r in color.items() for i, v in enumerate(r)}; self.l = []; self.index = np.zeros((2, 2)); self.z = np.zeros((2, 2)); made.append(self)
    def project(self, q): return V(q[0], q[2]), q[1]
    def add(self, t, pts, mat, tone, **k): self.l.append(dict(t=t, pts=[np.array(q, float) for q in pts], mat=mat, tone=int(tone), **k))
    def plate(self, points, mat, tone=2, detail=False, **k): self.add('plate', points, mat, tone, detail=bool(detail))
    def bone(self, a, b, r1, r2, mat, zpush=0, tone=2, **k): self.add('bone', [a, b], mat, tone, r=[r1, r2])
    def ribbon(self, points, w0, w1, mat, tone=2, zpush=0, outline=True, **k): self.add('ribbon', points, mat, tone, r=[w0, w1])
    def poly(self, points, color, depth, outline=True, gradient=None, **k):
        m, i = self.back.get(color, ('ink', 0)); self.add('head', points, m, i, z=float(depth), detail=not outline)
    def gem(self, c, a, u, rx, ry, rim, core): self.add('gem', [c], rim, 3, core=core, a=[float(v) for v in unit(a)], u=[float(v) for v in unit(u)], r=[rx, ry])
    def resolve(self, flash=False): return self, None
cc.Ink = Rec; cc.skeleton = skeleton; cc.head_frame = head_frame; cc.FEMALE = False
cc.torso = lambda ink, xf, mat, w, y, bottom=38, top=67, push=0: ink.add('torso', [xf((0, 0, bottom)), xf((0, 0, top))], mat, 2, r=[w, y])
cc.rig.psi_for = lambda f: 0.
import bespoke_class_shapes as B, gear_shapes as G
B._gem = lambda ink, c, a, u, rx=2.4, ry=2.8, rim='trim', core='gem': ink.gem(c, a, u, rx, ry, rim, core)
G.jewel = lambda ink, c, a, u, size=2.5: ink.gem(c, a, u, size, size, 'trim', 'gem')
# held things run straight ahead of the fist, their flat side to the side; the bow stands upright
POSE = dict(blade=(0, 1, 0), bladeL=(0, 1, 0), bladeR=(0, 1, 0), staff=(0, 1, 0), mace=(0, 1, 0), bow=(0, 1, 0), aim=(0, 0, -1), draw=False, arrow=False, dropped=False, sway=0, twist=0, lean=0, roll=0, root=(0, 0, 0), ground=False)

def trace(draw):
    """Draw once still and once with every joint moved; a primitive hangs on whatever it followed."""
    global nudge
    def run(n):
        global nudge
        nudge.clear(); nudge.update(n); r = draw(); nudge.clear(); return r
    base = run({}); ds = {}
    for n in ['torso', 'head'] + NAMES: ds[n] = run({n: V(.01, .013, .017)})
    out = []
    for i, e in enumerate(base):
        w = {}
        for n, l in ds.items():
            if len(l) != len(base): continue
            m = np.mean([np.linalg.norm(q - p) for q, p in zip(l[i]['pts'], e['pts'])]) / np.linalg.norm(V(.01, .013, .017))
            if m > .02: w[n] = round(float(min(m, 1)), 2)
        e = {**e, 'at': {'head': 1} if e['t'] == 'head' else w, 'pts': [[round(float(v), 2) for v in q] for q in e['pts']]}
        out.append(e)
    return out
def save(name, prims, mats):
    json.dump(dict(mats={k: v for k, v in mats.items()}, prims=prims), open(OUT / (name + '.json'), 'w'), separators=(',', ':'))

def piece(M, cls, kind, call):
    """Weapons are drawn twice: held things with their flat side to the side, what is on the other arm as it is."""
    def one(turn):
        def f():
            global TURN
            TURN = turn; R, xf, j = skeleton(None); ink = Rec(0, call[1]); h = head_frame(ink, xf, 0, POSE); call[0](ink, R, xf, j, h); TURN = np.eye(3); return ink.l
        return trace(f)
    return one(np.eye(3))
def bespoke():
    for cls in B.CLASSES:
        for t in range(50):
            for kind in B.KINDS:
                _, col, _ = B.palette_for(cls, kind, t); hx = B.palette_for(cls, kind, t)[0]
                def go(ink, R, xf, j, h):
                    if kind == 'armor': B.draw_armor(ink, cls, t, POSE, R, xf, j)
                    elif kind == 'headgear': B.draw_headgear(ink, cls, t, h, ink.color)
                    elif kind == 'shoulders': B.draw_shoulders(ink, cls, t, R, j)
                    elif kind == 'gloves': B.draw_gloves(ink, cls, t, R, j)
                    else: B.draw_weapon(ink, cls, t, POSE, R, xf, j)
                save(f'{cls}_{B.SLOT_OF[kind]}_{B.variant_of(cls, t)}', piece(B, cls, kind, (go, col)), {m: [hx[i] for i in r] for m, r in col.items()})
def ramps(M, theme, pal, col):
    """A set's colours: the module paints with shared inks and swaps them for its own afterwards."""
    f = getattr(M, 'recolor0', None)
    if not f: return {m: [pal[i] for i in r] for m, r in col.items()}
    return {m: [pal[int(f(np.array([[i]], np.uint8), theme)[0, 0])] for i in r] for m, r in col.items()}
def regear():
    """Every progression, dungeon and raid set, each through the module that draws it."""
    import make_progression_gear as P, gear_shapes_high as GH, dungeon_gear_shapes as DG, instance_gear_shapes as IG, late_instance_gear_shapes as LG, keel_gear_shapes as KG, null_gear_shapes as NG, raid_pack_gear_shapes as RG, chainforged_shapes as CF, nornroot_gear_shapes as NR
    def pose(cls, gender, clip, facing, k):
        ink = Rec(0, G.COLOR); R, xf, j = skeleton(None); return importlib.import_module(G.MODULES[cls]), ink, dict(POSE), R, xf, j, head_frame(ink, xf, 0, POSE)
    G.pose = pose
    for M in (DG, IG, LG, KG, NG, RG, CF, NR, GH):
        for n in ('jewel', '_gem', 'gem'):
            if hasattr(M, n) and M is not NR: print(M.__name__, 'has', n)
        if hasattr(M, 'jewel'): M.jewel = G.jewel
        if hasattr(M, 'recolor') and M in (DG, IG, LG): M.recolor0 = M.recolor; M.recolor = lambda i, th: i
    bad = 0
    tasks = [(cls, th, kind) for th in [*G.DESIGNS, 'nornroot'] for cls in B.CLASSES for kind in ('armor', 'headgear', 'shoulders', 'gloves', 'weapon', 'pants', 'necklace', 'accessory')]
    for cls, th, kind in tasks:
        shared = kind in ('pants', 'necklace', 'accessory')
        if shared and cls != 'warrior': continue
        K = ('male', 'idle', 'S', 0); slot = 'head' if kind == 'headgear' else kind
        if th == 'chainforged': M, f = CF, lambda: CF.render(cls, th, kind, *K)
        elif th == 'cfpack': M, f = RG, lambda: RG.render(cls, th, kind, *K)
        elif th == 'null': M, f = NG, lambda: NG.render(cls, th, kind, *K)
        elif th == 'keel': M, f = KG, lambda: KG.render(cls, th, kind, *K)
        elif th in ('vault', 'moonwell'): M, f = DG, lambda: DG.render(cls, th, kind, *K)
        elif th in ('eye', 'elder'): M, f = IG, lambda: IG.render(cls, th, kind, *K)
        elif th in LG.STYLES: M, f = LG, lambda: LG.render(cls, th, kind, *K)
        elif th == 'nornroot': M, f = NR, lambda: NR.render(cls, 'male', 'idle', 'S', 0, slot)
        elif cls == 'mage' and kind == 'headgear' and G.DESIGNS[th]['index'] >= 9: M, f = G, lambda: GH.render_mage_head(th, *K)
        elif cls == 'mage' and kind == 'weapon' and G.DESIGNS[th]['index'] >= 9: M, f = G, lambda: GH.render_mage_staff(th, *K)
        else: M, f = G, lambda: G.render(cls, th, kind, *K)
        def go():
            made.clear(); r = f()[0]; return r.l if isinstance(r, Rec) else max(made, key=lambda i: len(i.l)).l
        try:
            l = trace(go); ink = max(made, key=lambda i: len(i.l)); go()
            pal = LG.palette(th)[0] if M is LG else CF.palette_for(dict(className=None if shared else cls, group=th, kind=kind)) if M is CF else M.PALETTE
            save(f"{'any' if shared else cls}_{slot}_{'fatewoven' if th == 'nornroot' else G.variant(th)}", l, ramps(M, th, pal, made[-1].color if made else ink.color))
        except Exception as e:
            bad += 1
            if bad < 14: import traceback; print(cls, th, kind, repr(e)[:150], traceback.format_exc().splitlines()[-3][:120])
    print('regear', len(tasks), 'bad', bad)
def first():
    """The classes' own first two sets, from their frame scripts."""
    for cls, mod in G.MODULES.items():
        M = importlib.import_module(mod); M.CLIPS['idle'] = (*M.CLIPS['idle'][:2], lambda k: dict(POSE))
        for n in ('surface', 'hair_surface'):
            if hasattr(M, n):
                if n == 'surface': M.surface = lambda ink, points, mat, tone=2, bias=0., outline=True: ink.add('plate', points, mat, tone, detail=not outline)
                else: M.hair_surface = lambda ink, points, tone, bias=0., outline=True: ink.add('plate', points, 'hair', tone, detail=not outline)
        if cls == 'priest':      # it has a pen and arms of its own
            col = getattr(M, 'COLOR', None) or cc.palette_of(M.MATS)[1]; M.Ink = lambda psi: Rec(psi, col)
            def ik(a, b, l1, l2, pole):
                s = 'L' if a[0] < 0 else 'R'; j = skeleton(None)[2][s]; return (j['elbow'], j['hand']) if l1 < 15 else (j['knee'], j['ankle'])
            M.rig.ik2 = ik; M.rig.psi_for = lambda f: 0.
        def go(): r = M.render_frame('idle', 'S', 0); go.names = list(r); return [x for n in r for x in [dict(e, part=n) for e in (r[n][0].l if isinstance(r[n][0], Rec) else [])]]
        l = trace(go); 
        for n in go.names: save(f"{'any' if n.split('_')[0] in ('pants', 'necklace', 'accessory') else cls}_{n}", [e for e in l if e['part'] == n], M.MATS)
        print(cls, go.names, len(l))
def old():
    """The assassin's first two sets exist only as finished pictures: the same cut, rebuilt in the pictures' own colours."""
    import make_assassin_sprites as O
    N = O.MATS; put = lambda **k: k
    for v, ix, c in (('shadow', 0, put(leather='night', cloth='night', metal='leather', trim='scarf', gem='scarf', veil='scarf')), ('moon', 4, put(leather='moon', cloth='moon', metal='silver', trim='ribbon', gem='rune', veil='ribbon'))):
        mats = {m: N[k] for m, k in c.items()}; d = dict(index=ix, hem=26, cape=22 if v == 'shadow' else 34, collar=4, spikes=0)
        def go(ink, R, xf, j, h): G.armor(ink, 'assassin', d, POSE, R, xf, j)
        save(f'assassin_armor_{v}', piece(G, 'assassin', 'armor', (go, G.COLOR)), mats)
    for v, ix, c in (('daggers', 0, dict(leather='leather', metal='silver', trim='leather', gem='silver', cloth='night', veil='night')), ('moonfang', 2, dict(leather='moon', metal='silver', trim='ribbon', gem='rune', cloth='moon', veil='moon'))):
        d = dict(index=ix, hem=0, cape=0, collar=0, spikes=0)
        def go(ink, R, xf, j, h): G.weapon(ink, 'assassin', d, POSE, R, xf, j)
        save(f'assassin_weapon_{v}', piece(G, 'assassin', 'weapon', (go, G.COLOR)), {m: N[k] for m, k in c.items()})
for w in (['bespoke', 'regear', 'first'] if WHAT == ['all'] else WHAT): print(w); globals()[w]()
print(len(list(OUT.glob('*.json'))), 'items')
