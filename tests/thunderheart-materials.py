#!/usr/bin/env python3
"""Check material-specific deaths in the exported Thunderheart atlases, independently of the model renderer.

MUTATE_KIND=<kind> replaces that kind's death with its idle key in memory and must fail.
"""
import json
import os
from pathlib import Path
import sys
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import kindframe

# The material ramps of the pinned SpriteMaker sources (see their scripts).
GOLD = ['#2e1604', '#6a3a08', '#b07410', '#eab024', '#ffdc4e', '#fff8c0']
BRONZE = ['#1e0b04', '#46200a', '#7a4214', '#ae6a22', '#da9a3c', '#ffd88a']
COPPER = ['#240804', '#561608', '#8e2e12', '#c65020', '#ee8044', '#ffc896']
SLATE = ['#0a0f1a', '#1a2434', '#2e3e54', '#4a6078', '#718ca4', '#b4cede']
PALE = ['#121a28', '#324458', '#587088', '#86a2b8', '#b6d0de', '#f0faff']
COBALT = ['#040c36', '#0a1c68', '#1434a0', '#2260d4', '#46a0f4', '#bce8ff']
SKYGL = ['#0a2c58', '#14609c', '#2698d0', '#50ccec', '#a0f0fc', '#f0ffff']
VIOLET = ['#12052a', '#280c54', '#451a88', '#6a32bc', '#9c5ee4', '#dab4ff']
PEARL = ['#262640', '#5e6084', '#9a9ec0', '#cdd2e8', '#eef0fa']
# glows: teal plasma and gold lightning (their rims, bodies and hearts)
TEAL_GLOW = ['#08948c', '#2cf2d8', '#defff8']
BOLT_GLOW = ['#e88c0c', '#ffe23c', '#fffcd8']

meta = json.loads((ROOT / 'client/assets/cathedral.txt').read_text())
checks = 0
FLYING = ('thunder_spark', 'thunder_ray', 'thunder_heart')


def check(value, label):
    global checks
    assert value, label
    checks += 1
    print(f'{checks}: {label}')


def cell(kind, clip, n):
    if os.environ.get('MUTATE_KIND') == kind and clip == 'die':
        clip, n = 'idle', 0
    w, h, _, _ = kindframe.frame_of(meta, kind)
    atlas = Image.open(ROOT / f'client/assets/cathedral_{kind}.png').convert('RGBA')
    row = meta['clips'][clip]['row']
    return np.array(atlas.crop((n * w, row * h, (n + 1) * w, (row + 1) * h)))


def material(im, ramp):
    colors = np.array([list(bytes.fromhex(c[1:])) for c in ramp])
    return (im[:, :, None, :3] == colors).all(-1).any(-1) & (im[:, :, 3] > 0)


def area(im, *ramps):
    return int(sum(material(im, r).sum() for r in ramps))


def bounds(mask):
    ys, xs = np.nonzero(mask)
    assert len(ys), 'Material vanished'
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


# kind: (materials that must survive the fall, the share of their idle area they keep, what they are)
KEEP = {
    'thunder_spark': ([(BRONZE, PALE)], .65, 'bronze-and-slate capacitor shell'),
    'thunder_ray': ([(COBALT, SKYGL, PEARL)], .60, 'stormglass body, wings and pearl belly'),
    'thunder_guard': ([(SLATE, PALE, BRONZE)], .65, 'slate plate, shield and bronze trim'),
    'thunder_conductor': ([(VIOLET,), (COPPER,)], .55, 'violet coat and copper shoulder coils'),
    'thunder_bastion': ([(SLATE, PALE), (BRONZE,)], .65, 'stone blocks and bronze work'),
    'thunder_heart': ([(PALE,), (BRONZE,), (VIOLET,)], .55, 'steel ring, bronze ring and crystal'),
}
for kind, (groups, share, label) in KEEP.items():
    idle, dead = cell(kind, 'idle', 0), cell(kind, 'die', 7)
    w, h, ax, ay = kindframe.frame_of(meta, kind)
    check((w, h, ax, ay) == (176, 172, 88, 164), f'{kind}: 176x172 frame and (88, 164) anchor')
    for ramps in groups:
        ratio = area(dead, *ramps) / area(idle, *ramps)
        check(ratio > share, f'{kind}: {label} stays solid ({ratio:.2f} > {share})')
    check(area(idle, TEAL_GLOW) > 40 and area(dead, TEAL_GLOW) == 0 and area(dead, BOLT_GLOW) == 0,
          f'{kind}: plasma, eyes and arcs go out')
    lows = [bounds(cell(kind, 'die', n)[:, :, 3] > 0)[3] for n in range(8)]
    if kind in FLYING:
        idle_low = bounds(idle[:, :, 3] > 0)[3]
        check(idle_low <= ay - 12, f'{kind}: hovers well above anchor row {ay} (lowest {idle_low})')
        check(lows[0] < ay and lows[-1] == ay and all(a <= b for a, b in zip(lows, lows[1:])),
              f'{kind}: falls from its hover onto the floor and stays down ({lows})')
    else:
        check(bounds(dead[:, :, 3] > 0)[1] >= bounds(idle[:, :, 3] > 0)[1] + 30 and lows[-1] == ay,
              f'{kind}: collapses into a low heap on the floor')

# lightning gold that discharges: the Spark's horns and the Ray's ribs and barb (a few brass studs may remain)
for kind, limit in (('thunder_spark', .10), ('thunder_ray', .02), ('thunder_heart', .15)):
    ratio = area(cell(kind, 'die', 7), GOLD) / area(cell(kind, 'idle', 0), GOLD)
    check(ratio <= limit, f'{kind}: charged gold goes dark ({ratio:.2f} <= {limit})')

print(f'thunderheart-materials: {checks} checks passed')
