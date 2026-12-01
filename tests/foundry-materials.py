#!/usr/bin/env python3
"""Check material-specific deaths in the exported Black Hour Foundry atlases, independently of the model renderer.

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
IRON = ['#06060b', '#12131c', '#222434', '#363a52', '#545a7a', '#8c93b4']
NVIO = ['#0e0420', '#220a48', '#3c1678', '#5c2aa8', '#8a50dc', '#cfa8ff']
BRONZE = ['#1e0b04', '#46200a', '#7a4214', '#ae6a22', '#da9a3c', '#ffd88a']
PEARL = ['#262640', '#5e6084', '#9a9ec0', '#cdd2e8', '#eef0fa']
# glows: cyan plasma, violet dead current and hot furnace acid (their rims, bodies and hearts)
TEAL_GLOW = ['#08948c', '#2cf2d8', '#defff8']
VIO_GLOW = ['#4a14b8', '#a86cff', '#f2e6ff']
ACID_HOT = ['#8a9c0c', '#fbffd0']

meta = json.loads((ROOT / 'client/assets/cathedral.txt').read_text())
checks = 0
FLYING = ('null_coil', 'null_conductor')
FRAMES = {'null_breaker': (192, 160, 76, 152)}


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
    'null_hauler': ([(NVIO,), (BRONZE,)], [.65, .40], 'violet kiln and its brass bands'),
    'null_breaker': ([(NVIO,), (IRON,), (BRONZE,)], [.65, .70, .40], 'violet plates, black iron and brass'),
    'null_coil': ([(BRONZE,), (NVIO,)], [.50, .25], 'brass bands and the violet cabinet'),
    'null_bell': ([(NVIO,), (BRONZE,)], [.65, .30], 'the violet-cast bell and its brass bands'),
    'null_conductor': ([(PEARL,), (NVIO,)], [.50, .15], 'the pale mask and the coat settled in folds'),
    'null_hour': ([(IRON,), (PEARL,)], [.50, .60], 'the black iron drum and the loose minute blade (the fangs go with the upright drum)'),
}
for kind, (groups, shares, label) in KEEP.items():
    idle, dead = cell(kind, 'idle', 0), cell(kind, 'die', 7)
    w, h, ax, ay = kindframe.frame_of(meta, kind)
    check((w, h, ax, ay) == FRAMES.get(kind, (176, 172, 88, 164)), f'{kind}: {w}x{h} frame and ({ax}, {ay}) anchor')
    for ramps, share in zip(groups, shares):
        ratio = area(dead, *ramps) / area(idle, *ramps)
        check(ratio > share, f'{kind}: {label} stays solid ({ratio:.2f} > {share})')
    check(area(idle, TEAL_GLOW, VIO_GLOW, ACID_HOT) > 40 and area(dead, TEAL_GLOW, VIO_GLOW, ACID_HOT) == 0,
          f'{kind}: plasma, dead current and furnace glow go out')
    lows = [bounds(cell(kind, 'die', n)[:, :, 3] > 0)[3] for n in range(8)]
    if kind in FLYING:
        idle_low = bounds(idle[:, :, 3] > 0)[3]
        check(idle_low <= ay - 12, f'{kind}: hovers well above anchor row {ay} (lowest {idle_low})')
        check(lows[0] < ay and lows[-1] == ay and all(a <= b for a, b in zip(lows, lows[1:])),
              f'{kind}: falls from its hover onto the floor and stays down ({lows})')
    else:
        check(bounds(dead[:, :, 3] > 0)[1] >= bounds(idle[:, :, 3] > 0)[1] + 30 and lows[-1] == ay,
              f'{kind}: collapses into a low heap on the floor')

print(f'foundry-materials: {checks} checks passed')
