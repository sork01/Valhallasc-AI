"""Which body element covers worn pieces? python3 ablate.py [--female]"""
import json
import numpy as np
from PIL import Image
import gamerig as g
import mothkin_body as mb
Image.MAX_IMAGE_PIXELS = None
cls = 'assassin' if g.FEMALE else 'mage'
stem = g.STEMS[cls]
meta = json.loads((g.LIVE / f'assets/{stem}_sprites.txt').read_text())
tier = meta['defaultEquipment']['armor']
parts = [f'armor_{tier}', f'shoulders_{tier}', f'gloves_{tier}', 'necklace_moonstone', 'cloak_travel']
def sheet(part):
    P = meta['parts'][part]
    a = np.asarray(Image.open(g.LIVE / 'assets' / P['png']).convert('RGBA'))[..., 3] > 0
    d = np.asarray(Image.open(g.LIVE / 'assets' / P['depth']).convert('RGB')).astype(np.int32)
    return a, np.where(a, d[..., 0] * 256 + d[..., 1], 65535)
gear = {p: sheet(p) for p in parts}; human = sheet('body')[1]
frames = [(c, d, k) for c, i in meta['clips'].items() for d in range(8) for k in range(0, i['n'], 3)]
def run(label):
    total = dict.fromkeys(parts, 0); lost = dict.fromkeys(parts, 0)
    for clip, d, k in frames:
        layers, _ = mb.render(cls, clip, g.cc.DIRS[d], k)
        idx, z = layers['body']
        moth = np.where(idx > 0, np.clip(np.round((np.where(np.isfinite(z), z, 0) + 512) * 64), 0, 65534), 65535)
        y, x = (meta['clips'][clip]['row0'] + d) * 160, k * 160
        for p, (a, depth) in gear.items():
            a, depth = a[y:y + 160, x:x + 160], depth[y:y + 160, x:x + 160]
            seen = a & (depth <= human[y:y + 160, x:x + 160])
            total[p] += int(seen.sum()); lost[p] += int((seen & ~(depth <= moth)).sum())
    print(f'{label:10}', '  '.join(f"{p.split('_')[0]} {100 * lost[p] / max(1, total[p]):4.1f}" for p in parts), flush=True)
run('full')
saved = {n: getattr(mb, n) for n in ('ruff', 'mane', 'puff', 'fur', 'face', 'body')}
for name in ('ruff', 'mane', 'fur'):
    setattr(mb, name, lambda *a, **k: None); run('no ' + name); setattr(mb, name, saved[name])
mb.body = lambda ink, cls, p, R, xf, joints: g.cc.base_body(ink, xf, joints, R); run('plain limbs'); mb.body = saved['body']
for name in ('ruff', 'mane'): setattr(mb, name, lambda *a, **k: None)
mb.body = lambda ink, cls, p, R, xf, joints: g.cc.base_body(ink, xf, joints, R)
mb.fur = lambda *a, **k: None; run('bare base')
