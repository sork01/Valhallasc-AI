#!/usr/bin/env python3
"""Emberwake SpriteMaker atlases: grounded corpses, extinguished fire, retained bodies, strike fire and the fallen crown.

MUTATE_MATERIAL=<kind> reads that kind's idle key as its corpse; the check must fail."""
import json
import os
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'client/assets'
KINDS = ['ew_ashback', 'ew_glasswing', 'ew_slagjaw', 'ew_cinderhorn', 'ew_chainmaw', 'ew_bellows', 'ew_crown']
FLYER = 'ew_glasswing'
# the two hottest fire tones of the shared drawing kit
HOT = {(255, 154, 36), (255, 233, 138), (255, 241, 168)}
meta = json.loads((ASSETS / 'cathedral.txt').read_text())
checks = 0


def check(value, label):
    global checks
    assert value, label
    checks += 1
    print(f'{checks}: {label}')


def pixels(im):
    px = im.load()
    return [((x, y), px[x, y]) for y in range(im.height) for x in range(im.width) if px[x, y][3]]


def hot(im):
    return sum(p[:3] in HOT for _, p in pixels(im))


selected = os.environ.get('EMBERWAKE_MATERIAL_KINDS', ','.join(KINDS)).split(',')
assert selected and all(k in KINDS for k in selected)
for kind in selected:
    profile = meta['kindFrames'][kind]
    (w, h), (ax, ay) = profile['frame'], profile['anchor']
    atlas = Image.open(ASSETS / f'cathedral_{kind}.png').convert('RGBA')

    def cell(clip, n):
        row = meta['clips'][clip]['row']
        return atlas.crop((n * w, row * h, (n + 1) * w, (row + 1) * h))

    idle = cell('idle', 0)
    attacks = [cell('attack', n) for n in range(8)]
    deaths = [cell('die', n) for n in range(8)]
    check(len({im.tobytes() for im in attacks}) == len({im.tobytes() for im in deaths}) == 8, f'{kind}: eight distinct attacks and deaths')
    corpse = idle if os.environ.get('MUTATE_MATERIAL') == kind else deaths[-1]
    ib, cb = idle.getbbox(), corpse.getbbox()
    check(cb[3] - 1 == ay, f'{kind}: corpse rests on the ground')
    check(hot(idle) > 50 and hot(corpse) == 0 and all(hot(im) == 0 for im in deaths[5:]), f'{kind}: the fire burns in life and is out in death')
    check(len(pixels(corpse)) > len(pixels(idle)) * .5, f'{kind}: the solid body remains')
    check(cb[3] - cb[1] < (ib[3] - ib[1]) * .85, f'{kind}: it is down, lower than it stood')
    if kind == FLYER:
        living = [cell(clip, n) for clip in ('idle', 'walk', 'attack', 'hurt') for n in range(meta['clips'][clip]['n'])]
        check(all(im.getbbox()[3] - 1 <= ay - 12 for im in living), 'Glasswing: hovers in every living key')
        check(deaths[1].getbbox()[3] - 1 < ay - 12 and deaths[-1].getbbox()[3] - 1 == ay, 'Glasswing: falls from the air onto the floor')
    if kind in ('ew_chainmaw', 'ew_bellows', 'ew_crown'):
        check(max(hot(attacks[3]), hot(attacks[4])) > hot(idle) * 1.7, f'{kind}: the strike throws fire')
    if kind == 'ew_crown':
        gold = [(x, y) for (x, y), (r, g, b, _) in pixels(corpse) if r > 140 and g > 100 and r - b > 55 and g - b > 30]
        check(len(gold) > 60 and max(y for _, y in gold) >= ay - 6 and sum(x for x, _ in gold) / len(gold) > ax + 20,
              'Uncrowned Ember: the crown lies on the floor ahead of the head')
print(f'emberwake-materials: {checks} checks')
