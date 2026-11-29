"""The Gnome as the game uses it: new bodies in the Human's pose and, per pose, how a worn Human picture moves onto them.
    export_gnome.py <class> [--female]
Writes game/<stem>_gnome_{body,body_hat}.png + _depth.png, game/<stem>_gnome_fit.txt and game/<stem>_gnome_bounds.json.

fit.txt, per pose "clip/dir/frame":
  s  8 limb segments of the Human picture [ax, ay, bx, by, width], order upperL foreL thighL shinL upperR foreR thighR shinR
  p  [capL, capR, handL, handR] screen points of the Human      w  waist point      u  unit vector up the body
  d  1 when the weapon lies on the floor
  t  16 regions, order REGIONS: [inverse affine (6, Gnome pixel -> Human pixel), forward affine (6), depth shift]
"""
import base64, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
HERE = Path(__file__).resolve().parent
job_arg = next(a for a in sys.argv[1:] if not a.startswith('--'))
sys.path.insert(0, str(HERE))
import pose
v, cc, V, g = pose.v, pose.cc, pose.V, pose.g
female = g.FEMALE
cc.FEMALE = female; cc.SHOULDER_X, cc.HIP_X = (7.2, 4.7) if female else (8, 4.2)
job = job_arg; stem = ('warrior_layered' if job == 'warrior' else job) + ('_f' if female else '')
m, configure = pose.setup(job)
skirt = v.skirt_legs
LIVE = Path('/home/serveperry/webserver/www/Valhalla/current/assets'); meta = json.loads((LIVE / f'{stem}_sprites.txt').read_text())
OUT = HERE / 'game'
SEGMENTS = ('upperL', 'foreL', 'thighL', 'shinL', 'upperR', 'foreR', 'thighR', 'shinR')
REGIONS = SEGMENTS + ('torso', 'lower', 'head', 'capL', 'capR', 'handL', 'handR', 'floor')
def box(xs, ys, zs): return [(x, y, z) for x in xs for y in ys for z in zs]
TORSO = box((-9, 9), (-5, 5), (38, 52, 66))

def affine(src, dst):
    A = np.array([[*p, 1] for p in src]); B = np.array(dst)
    return np.linalg.lstsq(A, B, rcond=None)[0].T

def segment(a, b, a2, b2, across, fallback):
    d, d2 = b - a, b2 - a2; l, l2 = np.linalg.norm(d), np.linalg.norm(d2)
    u = d / l if l > 1e-3 else np.array([0., 1.]); u2 = d2 / l2 if l2 > 1e-3 else u
    n, n2 = np.array([-u[1], u[0]]), np.array([-u2[1], u2[0]])
    along = float(np.clip(l2 / l, .25, 1.6)) if l > 3 else fallback
    L = along * np.outer(u2, u) + across * np.outer(n2, n)
    return np.c_[L, a2 - L @ a]

def scene(clip, d, k):
    p, h, gn = configure(clip, k)
    _, hx, _ = pose.human_joints(job, p); _, gx, _ = cc.skeleton(p)
    ink = cc.Ink(cc.rig.psi_for(cc.DIRS[d]), m.COLOR)
    P = lambda q: v.orig_project(ink, q)
    fit = lambda q: v.raw_fit(q, v.CURRENT)
    seg, T, depth = {}, {}, lambda a, b: float(b[1] - a[1])
    for key in 'LR':
        for name, a, b, ext, width in (('upper', 'shoulder', 'elbow', 0, 5.6), ('fore', 'elbow', 'hand', .28, 5.6), ('thigh', 'hip', 'knee', 0, 4.4), ('shin', 'knee', 'ankle', .3, 4.4)):
            a0, a1, b0, b1 = P(h[key][a]), P(gn[key][a]), P(h[key][b]), P(gn[key][b])
            seg[name + key] = (a0[0], b0[0] + (b0[0] - a0[0]) * ext, width)
            arm = name in ('upper', 'fore')
            T[name + key] = (segment(a0[0], b0[0], a1[0], b1[0], 1.0 if arm else 1.15, pose.ARM if arm else pose.LEG), (depth(a0, a1) + depth(b0, b1)) / 2)
    a = [P(hx(V(*q))) for q in TORSO]; b = [P(fit(gx(V(*q)))) for q in TORSO]
    T['torso'] = (affine([x for x, _ in a], [x for x, _ in b]), float(np.mean([z for _, z in b]) - np.mean([z for _, z in a])))
    low = box((-10, 10), (-6, 6), (37,)); hem = box((-11, 11), (-7, 7), (14,))
    a = [P(hx(V(*q))) for q in low + hem]
    b = [P(fit(gx(V(*q)))) for q in low] + [P(fit(gx(V(0, 0, 37))) + (gx(V(*q)) - gx(V(0, 0, 37))) * np.array([1.4, 1.2, pose.LEG])) for q in hem]
    T['lower'] = (affine([x for x, _ in a], [x for x, _ in b]), float(np.mean([z for _, z in b]) - np.mean([z for _, z in a])))
    h0, h1 = P(hx(V(0, 0, 87))), P(fit(gx(V(0, 0, 87))))
    T['head'] = (np.c_[np.eye(2), h1[0] - h0[0]], depth(h0, h1))
    points = {}
    for key in 'LR':
        s0, s1 = P(h[key]['shoulder']), P(gn[key]['shoulder'])
        T['cap' + key] = (np.c_[np.eye(2), s1[0] - s0[0]], depth(s0, s1))
        w0, w1 = P(h[key]['hand']), P(gn[key]['hand'])
        T['hand' + key] = (np.c_[np.eye(2) * .85, w1[0] - .85 * w0[0]], depth(w0, w1))
        points['cap' + key], points['hand' + key] = s0[0], w0[0]
    waist = P(hx(V(0, 0, 38)))[0]; up = P(hx(V(0, 0, 66)))[0] - waist
    c0, c1 = P(hx(V(0, 0, 50)))[0], P(fit(gx(V(0, 0, 50))))[0]
    T['floor'] = (np.c_[np.eye(2) * .85, c1 - .85 * c0], 0.)
    r = lambda values, n=4: [round(float(x), n) for x in np.ravel(values)]
    entry = {'s': [r([*seg[n][0], *seg[n][1], seg[n][2]]) for n in SEGMENTS],
             'p': r([points[n] for n in ('capL', 'capR', 'handL', 'handR')]), 'w': r(waist), 'u': r(up / max(np.linalg.norm(up), 1e-6), 6),
             'd': int(bool(p.get('dropped'))), 't': []}
    for name in REGIONS:
        M, dz = T[name]; full = np.vstack([M, [0, 0, 1]])
        entry['t'].append(r(np.linalg.pinv(full)[:2], 6) + r(M, 6) + [round(float(dz), 4)])
    return entry

def body(clip, d, k, hat):
    facing = cc.DIRS[d]
    configure(clip, k)
    idx, z = v.art.new_body(m, clip, facing, k, female, hat)
    if job in skirt.CLASSES:      # trousers stay behind the near side of the robe (skirt_legs.py)
        R, xf, _ = cc.skeleton({**m.DEFAULT, **m.CLIPS[clip][2](k)}); ink = cc.Ink(cc.rig.psi_for(facing), m.COLOR)
        z = skirt.push(job, clip, lambda: v.art.new_body(m, clip, facing, k, female, hat)[0], m.COLOR['pants'],
                       lambda point: v.orig_project(ink, v.raw_fit(xf(V(*point)), v.CURRENT)), z)
    return idx, z

def main():
    palette = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] + [0 if n == 0 else 255] for n, c in enumerate(m.PALETTE)], np.uint8)
    size = (160 * 8 * len(meta['clips']), 1280)
    colour = {p: np.zeros((*size, 4), np.uint8) for p in ('body', 'body_hat')}
    depth = {p: np.zeros((*size, 3), np.uint8) for p in colour}
    for p in depth: depth[p][..., :2] = 255
    frames, clipped = {}, []
    for clip, info in meta['clips'].items():
        for d in range(8):
            for k in range(info['n']):
                for part, hat in (('body', False), ('body_hat', True)):
                    idx, z = body(clip, d, k, hat); opaque = idx > 0
                    assert opaque.any(), (clip, d, k, 'empty')
                    if opaque[[0, -1], :].any() or opaque[:, [0, -1]].any(): clipped.append(f'{part}/{clip}/{d}/{k}')
                    enc = np.where(opaque, np.clip(np.round((np.where(opaque, z, 0) + 512) * 64), 0, 65534), 65535).astype(np.uint16)
                    at = (slice((info['row0'] + d) * 160, (info['row0'] + d + 1) * 160), slice(k * 160, (k + 1) * 160))
                    colour[part][at] = np.where(opaque[..., None], palette[idx], 0)
                    depth[part][at][..., 0] = enc >> 8; depth[part][at][..., 1] = enc & 255
                frames[f'{clip}/{d}/{k}'] = scene(clip, d, k)
    assert not clipped, clipped[:8]
    sys.path.insert(0, str(g.GAME / 'scripts')); import sprite_bounds
    bounds = {}
    for part in colour:
        Image.fromarray(colour[part], 'RGBA').save(OUT / f'{stem}_gnome_{part}.png', optimize=True)
        Image.fromarray(depth[part], 'RGB').save(OUT / f'{stem}_gnome_{part}_depth.png', optimize=True)
        bounds[f'gnome_{part}'] = base64.b64encode(sprite_bounds.part_bounds(OUT / f'{stem}_gnome_{part}.png', meta)).decode()
    (OUT / f'{stem}_gnome_bounds.json').write_text(json.dumps(bounds))
    # Which hand each staff or mace is held in: the one its picture covers when standing.
    grip = {}
    if job in ('mage', 'priest'):
        for part, info in meta['parts'].items():
            if not part.startswith('weapon_'): continue
            atlas = Image.open(LIVE / info['png']).convert('RGBA'); near = {'L': 0, 'R': 0}
            for d in range(8):
                for k in range(meta['clips']['idle']['n']):
                    top = (meta['clips']['idle']['row0'] + d) * 160
                    a = np.asarray(atlas.crop((k * 160, top, k * 160 + 160, top + 160)))[..., 3] > 0
                    yy, xx = np.nonzero(a)
                    for key, i in (('L', 2), ('R', 3)):
                        px, py = frames[f'idle/{d}/{k}']['p'][2 * i: 2 * i + 2]
                        near[key] += int((np.hypot(xx + .5 - px, yy + .5 - py) < 3.5).sum())
            grip[part] = max(near, key=near.get)
    head = body_head = None
    configure('idle', 0)
    R, xf, _ = cc.skeleton({**m.DEFAULT, **m.CLIPS['idle'][2](0)}); ink = cc.Ink(cc.rig.psi_for('S'), m.COLOR)
    portrait = v.orig_project(ink, v.raw_fit(xf(V(0, 0, 87)), v.CURRENT))[0]
    (OUT / f'{stem}_gnome_fit.txt').write_text(json.dumps({'version': 1, 'class': job, 'regions': REGIONS, 'portrait': [round(float(q), 2) for q in portrait],
                                                           'grip': grip, 'frames': frames}, separators=(',', ':')) + '\n')
    print(stem, len(frames), 'poses; grips', {k: sum(1 for x in grip.values() if x == k) for k in 'LR'}, 'portrait', portrait.round(1).tolist(), flush=True)

main()
