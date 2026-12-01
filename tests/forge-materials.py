#!/usr/bin/env python3
"""Chained Forge material semantics in the exported SpriteMaker atlases, independent of the model renderer.

Per kind: the native frame, the fire/quench glow that must go out in the last death key, a collapse to a low heap on the floor
(a flyer falls from its hover onto it), and the Empty Seat shades that borrow Kettil's and Eldmarr's atlases keeping their
source, health bar and frame. MUTATE_KIND=<kind> swaps that kind's death for its idle key in memory and must fail.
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

# hot metal, furnace glow and quench light of the pinned SpriteMaker sources (see their scripts)
MAGMA = ['#4a0a02', '#a82406', '#e8500a', '#ff8a14', '#ffc436', '#fff4a0']
GFIRE = ['#d63a08', '#ff9a14', '#ffe66c']
GWHITE = ['#ffaa18', '#fff06a', '#ffffff']
GCYAN = ['#0a7a96', '#38e0f0', '#e8ffff']
ICE = ['#04162a', '#0a3658', '#146890', '#2aa2c8', '#6ad8ee', '#d4fbff']
HOT = MAGMA[3:] + GFIRE + GWHITE + GCYAN + ICE[4:]
KINDS = ['cf_brute', 'cf_crawler', 'cf_caster', 'cf_sentry', 'cf_ingot', 'cf_kettil', 'cf_ysolt', 'cf_hallgrim', 'cf_sigrun', 'cf_dagfinn',
         'cf_thorbjorg', 'cf_ragnhild', 'cf_orm', 'cf_hildr', 'cf_eldmarr']
FLYING = ('cf_caster',)
FRAME = (176, 172, 72, 164)
meta = json.loads((ROOT / 'client/assets/cathedral.txt').read_text())
checks = 0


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


def area(im, ramp):
    colors = np.array([list(bytes.fromhex(c[1:])) for c in ramp])
    return int(((im[:, :, None, :3] == colors).all(-1).any(-1) & (im[:, :, 3] > 0)).sum())


def rows(im):
    ys = np.nonzero(im[:, :, 3] > 0)[0]
    return int(ys.min()), int(ys.max())


for kind in KINDS:
    check(kindframe.frame_of(meta, kind) == FRAME, f'{kind}: 176x172 native frame with the (72, 164) anchor')
    idle, dead = cell(kind, 'idle', 0), cell(kind, 'die', 7)
    hot_idle, hot_dead = area(idle, HOT), area(dead, HOT)
    check(hot_idle >= 15 and hot_dead * 10 <= hot_idle, f'{kind}: fire and quench glow goes out ({hot_idle} px alive, {hot_dead} px after the fall)')
    lows = [rows(cell(kind, 'die', n))[1] for n in range(8)]
    if kind in FLYING:
        check(rows(idle)[1] <= FRAME[3] - 12, f'{kind}: hovers well above the floor row (lowest {rows(idle)[1]})')
        check(lows[0] < FRAME[3] and lows[-1] == FRAME[3] and all(a <= b for a, b in zip(lows, lows[1:])), f'{kind}: falls from its hover onto the floor and stays down ({lows})')
    else:
        top_i, top_d = rows(idle)[0], rows(dead)[0]
        check((kind in ('cf_ingot', 'cf_eldmarr') or top_d >= top_i + 30) and lows[-1] == FRAME[3], f'{kind}: ends as a low heap on the floor')

# the Empty Seat shades draw Kettil's and Eldmarr's atlases: same source, health bar and frame
for e in json.loads((ROOT / 'world/empty-seat-enemies.txt').read_text()):
    source = e.get('artFrom')
    if source in KINDS:
        alias = e['kind']
        check(meta['sprites'][alias] == meta['sprites'][source] and meta['tops'][alias] == meta['tops'][source]
              and kindframe.frame_of(meta, alias) == kindframe.frame_of(meta, source), f'{alias}: borrows {source} with its source, health bar and frame')
print(f'forge-materials: {checks} checks passed')
