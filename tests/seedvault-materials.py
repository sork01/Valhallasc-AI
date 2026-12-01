#!/usr/bin/env python3
"""Semantic deaths in the installed Seed Vault SpriteMaker sheets: each corpse keeps what its material would keep and
loses what died. Flyers hover while alive and fall steadily; the others rest on the floor row in every key.
MUTATE_MATERIAL=<kind> substitutes the living idle frame for that corpse and must fail on that kind."""
import json
import os
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
meta = json.loads((ROOT / 'client/assets/cathedral.txt').read_text())
KINDS = ['seed_mote', 'seed_amberwing', 'seed_rootguard', 'seed_warden',
         'seed_germinator', 'seed_worldseed', 'seed_sprout', 'seed_treant']
FLYING = ('seed_mote', 'seed_amberwing')
W, H, AY = 176, 172, 164
# The material ramps of the SpriteMaker rig, dark to light. The darkest step is left out: outlines and creases share it.
RAMPS = dict(
    husk=['6e3208', 'ad5a10', 'e58f1e', 'ffc247', 'ffeaa4'],
    bark=['341208', '55210e', '7c3416', 'a65024', 'd0783c', '47220c', '704016', '9e6222', 'c98c38', 'ecbc68'],
    chitin=['341208', '55210e', '7c3416', 'a65024', 'd0783c'],
    honey=['6f2603', 'b04a04', 'e9780c', 'ffa628', 'ffd77a'],
    gold=['6c4004', 'a87408', 'dcab14', 'ffda3e', 'fff7b0'],
    leaf=['0f3f1b', '217b2b', '48bd3a', '99e65a', 'e2ffac'],
    petal=['5f0a3d', 'a71866', 'e2408f', 'ff86ba', 'ffd2e6'],
    blossom=['8e2a52', 'cd5a86', 'f693b3', 'ffc6d8', 'fff1f5'],
)
checks = 0


def check(value, label):
    global checks
    assert value, label
    checks += 1
    print(f'{checks}: {label}')


def cell(kind, clip, n):
    if clip == 'die' and n == 7 and os.environ.get('MUTATE_MATERIAL') == kind:
        clip, n = 'idle', 0
    atlas = Image.open(ROOT / f'client/assets/cathedral_{kind}.png').convert('RGBA')
    row = meta['clips'][clip]['row']
    return np.array(atlas.crop((n * W, row * H, (n + 1) * W, (row + 1) * H)))


def material(im, name):
    colors = np.array([list(bytes.fromhex(c)) for c in RAMPS[name]])
    return (im[:, :, None, :3] == colors).all(-1).any(-1) & (im[:, :, 3] > 0)


def bounds(mask):
    ys, xs = np.nonzero(mask)
    assert len(ys), 'Material vanished'
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def kept(kind, name):
    return material(cell(kind, 'die', 7), name).sum() / material(cell(kind, 'idle', 0), name).sum()


def sunk(kind):
    return bounds(cell(kind, 'die', 7)[:, :, 3] > 0)[1] - bounds(cell(kind, 'idle', 0)[:, :, 3] > 0)[1]


for kind in KINDS:
    assert meta['kindFrames'][kind] == {'frame': [W, H], 'anchor': [88, AY]}, kind
    for clip in ('attack', 'die'):
        check(len({cell(kind, clip, n).tobytes() for n in range(8)}) == 8, f'{kind}: eight distinct {clip} keys')
    lows = {(clip, n): bounds(cell(kind, clip, n)[:, :, 3] > 0)[3]
            for clip, spec in meta['clips'].items() for n in range(spec['n'])}
    if kind in FLYING:
        check(all(low <= AY - 12 for (clip, _), low in lows.items() if clip != 'die'), f'{kind}: hovers 12 px clear while alive')
        fall = [lows['die', n] for n in range(7)]
        check(fall == sorted(fall) and fall[-1] <= AY, f'{kind}: falls steadily toward the floor row')
    else:
        check(all(low == AY for low in lows.values()), f'{kind}: rests on the floor row in every key')

for kind in ('seed_mote', 'seed_worldseed'):
    a, b = (bounds(material(cell(kind, *k), 'husk')) for k in (('idle', 0), ('die', 7)))
    check(b[2] - b[0] > (a[2] - a[0]) * 1.15 and b[3] - b[1] < (a[3] - a[1]) * .85,
          f'{kind}: the seed shell splits wider and lower across the floor')


def wing_span(clip, n):
    mask = material(cell('seed_amberwing', clip, n), 'honey')
    mask[AY - 24:] = False  # the honey-banded body and head are not wing
    box = bounds(mask)
    return box[2] - box[0]


check(wing_span('die', 7) < wing_span('idle', 0) * .6, 'seed_amberwing: the wings fold shut over its back')
check(kept('seed_amberwing', 'chitin') > .5, 'seed_amberwing: the rigid wings keep their mass')
check(kept('seed_rootguard', 'bark') > .7 and sunk('seed_rootguard') >= 10, 'seed_rootguard: topples with bark, shield and club whole')
check(.75 < kept('seed_warden', 'gold') < 1.25 and sunk('seed_warden') >= 10,
      'seed_warden: the robes collapse while the rigid gold rings keep their area')
check(kept('seed_germinator', 'petal') > .5 and kept('seed_germinator', 'leaf') > .55 and sunk('seed_germinator') >= 12,
      'seed_germinator: the pod and petals settle low without dissolving')
check(kept('seed_sprout', 'husk') > .65 and kept('seed_sprout', 'chitin') > .65 and sunk('seed_sprout') >= 8,
      'seed_sprout: tips onto its side with the cap and hull whole')
check(kept('seed_treant', 'bark') > .65 and kept('seed_treant', 'blossom') > .55 and sunk('seed_treant') >= 10,
      'seed_treant: the trunk settles with its bark and blossom whole')
for kind in FLYING:
    check(bounds(cell(kind, 'die', 7)[:, :, 3] > 0)[3] == AY, f'{kind}: its corpse lies on the floor row')
print(f'seedvault-materials: {checks} checks passed')
