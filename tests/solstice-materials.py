#!/usr/bin/env python3
"""Check material-specific deaths in the exported Silent Solstice atlases, independently of the model renderer.

MUTATE_KIND=<kind> (or MUTATE_MATERIAL=<kind>) replaces that kind's final death key (key 7) with its idle key in memory and must fail.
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

# Material ramps of the pinned SpriteMaker sources (from solstice.js).
NIGHT = ['#04050d', '#0b1024', '#16203f', '#26376a', '#41609c', '#7ea0d4']
ICE = ['#082640', '#16547e', '#2a88bc', '#5cc2e6', '#a6eaf8', '#f0ffff']
SNOW = ['#2a3460', '#5c6c9e', '#9aa8d0', '#d2dcf2', '#f0f5ff', '#ffffff']
CANDLE = ['#2c1204', '#6c3406', '#b4740c', '#f0b030', '#ffd860', '#fff2b0']
DUSK = ['#0e0626', '#241058', '#44208c', '#6a3cc0', '#9a6ee6', '#d6baff']
# Unique glow colors (GICE excludes #f0ffff because it is shared with ICE[5] crystal edge highlights).
GICE_U = ['#1a9ad0', '#78e6ff']
GDUSK_U = ['#6a28d8', '#b890ff', '#f4eaff']
CANDLE_HI = ['#f0b030', '#ffd860', '#fff2b0']

meta = json.loads((ROOT / 'client/assets/cathedral.txt').read_text())
checks = 0
KINDS = ('solstice_flurry', 'solstice_owl', 'solstice_guard', 'solstice_watcher', 'solstice_harbinger', 'solstice_heart')
FLYING = ('solstice_flurry', 'solstice_harbinger', 'solstice_heart')
MUTATE = os.environ.get('MUTATE_KIND') or os.environ.get('MUTATE_MATERIAL') or ''


def check(value, label):
    global checks
    assert value, label
    checks += 1
    print(f'{checks}: {label}')


def cell(kind, clip, n):
    if MUTATE == kind and clip == 'die' and n == 7:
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


height = lambda b: b[3] - b[1] + 1
width = lambda b: b[2] - b[0] + 1

for kind in KINDS:
    w, h, ax, ay = kindframe.frame_of(meta, kind)
    check((w, h, ax, ay) == (176, 172, 88, 164), f'{kind}: 176x172 frame and (88, 164) anchor')
    attacks = [cell(kind, 'attack', n) for n in range(8)]
    deaths = [cell(kind, 'die', n) for n in range(8)]
    check(len({im.tobytes() for im in attacks}) == 8, f'{kind}: eight distinct attack poses')
    if MUTATE != kind:
        check(len({im.tobytes() for im in deaths}) == 8, f'{kind}: eight distinct death poses')
    idle, dead = cell(kind, 'idle', 0), deaths[-1]
    ib, db = bounds(idle[:, :, 3] > 0), bounds(dead[:, :, 3] > 0)
    lows = [bounds(im[:, :, 3] > 0)[3] for im in deaths]
    if kind in FLYING:
        check(ib[3] <= ay - 12, f'{kind}: hovers well above anchor row {ay} (lowest {ib[3]})')
        check(lows[0] < ay and lows[-1] == ay and (MUTATE == kind or all(a <= b for a, b in zip(lows, lows[1:]))),
              f'{kind}: falls from its hover onto the floor ({lows})')
    else:
        check(db[1] >= ib[1] + 30 and lows[-1] == ay,
              f'{kind}: collapses into a low heap on the floor (top {ib[1]} -> {db[1]}, bottom {lows[-1]})')
    if kind == 'solstice_flurry':
        check(area(dead, SNOW) / area(idle, SNOW) > 0.15 and area(dead, ICE) / area(idle, ICE) > 0.25,
              'solstice_flurry: snow drift and ice shard remain on the floor')
        check(area(idle, GICE_U) > 20 and area(dead, GICE_U) == 0, 'solstice_flurry: cold glow extinguishes')
        check(height(db) < height(ib) * 0.30, 'solstice_flurry: snow vortex disperses into a low drift')
    elif kind == 'solstice_owl':
        check(area(dead, NIGHT) / area(idle, NIGHT) > 0.45 and area(dead, SNOW) / area(idle, SNOW) > 0.70,
              'solstice_owl: night plumage and snow chest remain intact')
        check(area(idle, CANDLE_HI) > 100 and area(dead, CANDLE_HI) < area(idle, CANDLE_HI) * 0.50,
              'solstice_owl: golden eyes shut while beak and talons stay')
        check(width(db) > width(ib), 'solstice_owl: feathered body falls sideways')
    elif kind == 'solstice_guard':
        check(area(dead, NIGHT) / area(idle, NIGHT) > 0.25 and area(dead, ICE) / area(idle, ICE) > 0.25,
              'solstice_guard: night plate, ice shield and spear remain')
        check(area(idle, GICE_U) > 15 and area(dead, GICE_U) == 0, 'solstice_guard: visor glow extinguishes')
        check(width(db) > width(ib), 'solstice_guard: plate and shield topple sideways')
    elif kind == 'solstice_watcher':
        check(area(dead, ICE) / area(idle, ICE) > 0.30 and area(dead, NIGHT) / area(idle, NIGHT) > 0.50,
              'solstice_watcher: split glacier halves and dark socket remain')
        check(area(idle, DUSK) > 20 and area(dead, DUSK) == 0 and area(idle, CANDLE_HI) > 10 and area(dead, CANDLE_HI) == 0,
              'solstice_watcher: huge violet/gold eye extinguishes')
        check(width(db) > width(ib) * 1.25, 'solstice_watcher: hard ice halves separate into wide shards')
    elif kind == 'solstice_harbinger':
        check(area(dead, NIGHT) / area(idle, NIGHT) > 0.35 and area(dead, SNOW) / area(idle, SNOW) > 0.15 and area(dead, CANDLE) / area(idle, CANDLE) > 0.20,
              'solstice_harbinger: fallen crescent relic, staff and feathers remain')
        check(area(idle, GDUSK_U) > 40 and area(dead, GDUSK_U) == 0, 'solstice_harbinger: dusk glow goes out')
        check(area(dead, DUSK) / area(idle, DUSK) < 0.10 and height(db) < height(ib) * 0.25,
              'solstice_harbinger: spectral robe and wings dissipate into a low relic')
    elif kind == 'solstice_heart':
        check(area(dead, ICE) / area(idle, ICE) > 0.25 and area(dead, NIGHT) / area(idle, NIGHT) > 0.70,
              'solstice_heart: dim midnight core and shattered ice petals remain')
        check(area(idle, CANDLE_HI) > 150 and area(dead, CANDLE_HI) < area(idle, CANDLE_HI) * 0.60,
              'solstice_heart: central star aperture goes dark while gold rim stays')
        check(height(db) < height(ib) * 0.55 and width(db) > width(ib) * 1.10,
              'solstice_heart: petals shatter outward and settle low')

print(f'solstice-materials: {checks} checks passed')
