"""export.py : the twelve mounts as solids for every step of standing (8) and running (16), with samples of their painted markings. Writes raw/<name>.json"""
import sys, json, os, math
from pathlib import Path
import numpy as np
S = Path.home() / 'dev/valhalla-dev/scripts'; sys.path.insert(0, str(S)); OUT = Path(__file__).resolve().parent / 'raw'; OUT.mkdir(exist_ok=True)
import mount_art as m
r3 = lambda a: [round(float(v), 3) for v in np.asarray(a, float).ravel()]
def geo(p):
    t = type(p).__name__
    if t == 'Ell': return r3(p.c) + r3(p.r) + r3(p.M)
    if t == 'Cone': return r3(p.a) + r3(p.b) + [round(p.ra, 3), round(p.rb, 3)]
    if t == 'Blade' : return r3(p.pts)
    if t == 'Stroke': return r3(p.pts)
    if t == 'Eye': return r3(p.c) + r3(p.normal)
    return r3(p.c)
def surface(p, n=900):
    k = np.arange(n) + .5; z = 1 - 2 * k / n; a = np.pi * (1 + 5 ** .5) * k; q = np.c_[np.cos(a) * np.sqrt(1 - z * z), np.sin(a) * np.sqrt(1 - z * z), z]
    if type(p).__name__ == 'Ell': return p.c + (q * p.r) @ p.M.T
    f = (k / n)[:, None]; ax = p.b - p.a; ln = np.linalg.norm(ax) or 1; ax = ax / ln; s = np.cross(ax, [1, 0, 0] if abs(ax[0]) < .8 else [0, 1, 0]); s /= np.linalg.norm(s); u = np.cross(ax, s); th = a[:, None]; r = p.ra + (p.rb - p.ra) * f
    return p.a + (p.b - p.a) * f + (s * np.cos(th) + u * np.sin(th)) * r
for name in (sys.argv[1:] or m.REGISTRY):
    build, mats, flat, seat = m.REGISTRY[name]; seq = [('idle', k, 8) for k in range(8)] + [('run', k, 16) for k in range(16)]; keyed = []; bobs = []
    for clip, k, n in seq:
        prims, bob = build(clip, k, n); bobs.append(round(float(bob), 3)); seen = {}; row = {}
        for p in prims:
            q = (type(p).__name__, str(getattr(p, 'part', '')), str(getattr(p, 'mat', '')), len(getattr(p, 'pts', ()))); seen[q] = seen.get(q, 0) + 1; row[q + (seen[q],)] = p
        keyed.append(row)
    order = []; [order.append(q) for row in keyed for q in row if q not in order]; out = []
    for q in order:
        first = next(i for i, row in enumerate(keyed) if q in row); p = keyed[first][q]; t = q[0]
        if t == 'Stroke' and p.ink: continue
        e = dict(t=t, part=q[1], mat=q[2], tone=getattr(p, 'tone', None), f=[geo(row[q]) if q in row else None for row in keyed], first=first)
        if t == 'Blade': e['normal'] = None if p.normal is None else r3(p.normal)
        if t == 'Eye': e.update(iris=p.iris, size=p.size, kind=p.kind)
        if t == 'Stamp':
            from collections import Counter
            c = Counter(p.keys[ch][0] for r in p.rows for ch in r if ch in p.keys and isinstance(p.keys[ch], tuple)); e.update(mat=c.most_common(1)[0][0] if c else 'gold', w=max(map(len, p.rows)), h=len(p.rows), normal=None if p.normal is None else r3(p.normal))
        if t in ('Ell', 'Cone') and p.paint is not None:
            P = surface(p); lab = np.full(len(P), p.mat, dtype=object)
            for mat, mask in p.paint(P): lab[np.asarray(mask)] = mat
            if any(v != p.mat for v in lab): e['paint'] = [r3(P), [list(mats).index(v) if v in mats else 0 for v in lab]]
        out.append(e)
    json.dump(dict(name=name, mats={k: list(v) for k, v in mats.items()}, seat=seat, bob=bobs, prims=out), open(OUT / f'{name}.json', 'w')); print(name, len(out), sum('paint' in e for e in out), [e['part'] for e in out if e['t'] == 'Cone'][:1])
