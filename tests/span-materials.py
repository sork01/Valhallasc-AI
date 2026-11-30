#!/usr/bin/env python3
"""Semantic deaths in the installed Shattered Span SpriteMaker sheets: each corpse keeps what its material would keep and
loses what died. MUTATE_MATERIAL=<kind> substitutes the living idle frame for that corpse and must fail."""
import json
import os
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
meta = json.loads((ROOT / 'client/assets/cathedral.txt').read_text())
KINDS = ['span_lynx', 'span_sentinel', 'span_caster', 'span_warden', 'span_weaver', 'span_archon']
checks = 0


def check(value, label):
    global checks
    assert value, label
    checks += 1
    print(f'{checks}: {label}')


def cell(kind, clip, n):
    w, h = meta['kindFrames'][kind]['frame']
    atlas = Image.open(ROOT / f'client/assets/cathedral_{kind}.png').convert('RGBA')
    row = meta['clips'][clip]['row']
    return atlas.crop((n * w, row * h, (n + 1) * w, (row + 1) * h))


def count(image, colours):
    wanted = {tuple(bytes.fromhex(c[1:])) for c in colours}
    return sum(1 for p in image.getdata() if p[3] and p[:3] in wanted)


def size(image):
    x0, y0, x1, y1 = image.getbbox()
    return x1 - x0, y1 - y0


# Ramps and lights as authored in the pinned SpriteMaker sources.
GLASS = ['#0a4670', '#1478a8', '#26aed4', '#74e2f2', '#e6feff']
GOLD = ['#6a3606', '#a8620a', '#dc9416', '#ffc63c', '#fff0a2']
SPECTRAL = ['#321262', '#521e98', '#7c34c8', '#b064ee', '#e8b8ff']
MARBLE = ['#48547c', '#7886ac', '#aebcd8', '#e0eaf8']
SKIN = ['#6a3424', '#a05a3c', '#cc845a', '#eab488', '#ffdcb8']
RAYS = ['#ff4a6e', '#ff9434', '#ffe14a', '#46dc7c', '#32c8f4', '#6a6cf8', '#cc62f4']
LYNX_EYE = ['#ff9c0e', '#ffd84a', '#fff8d8']
VISOR = ['#0e9ac8', '#52ecff']
MASK_EYE = ['#b01c90', '#ff5ad8']
TOLL_IRIS = ['#12609a']
WEAVER_IRIS = ['#7c28d0']

selected = os.environ.get('SPAN_MATERIAL_KINDS', ','.join(KINDS)).split(',')
assert selected and all(k in KINDS for k in selected)
for kind in selected:
    frame, anchor = meta['kindFrames'][kind]['frame'], meta['kindFrames'][kind]['anchor']
    check((frame, anchor) == (([192, 160], [88, 152]) if kind == 'span_archon' else ([176, 172], [88, 164])),
          f'{kind}: declared frame and anchor')
    deaths = [cell(kind, 'die', n) for n in range(8)]
    for clip in ('attack', 'die'):
        check(len({cell(kind, clip, n).tobytes() for n in range(8)}) == 8, f'{kind}: eight distinct {clip} poses')
    lows = [im.getbbox()[3] - 1 for im in deaths]
    check(lows[-1] == anchor[1] and all(a <= b + 1 for a, b in zip(lows, lows[1:])), f'{kind}: the fall settles on the ground {lows}')
    idle, dead = cell(kind, 'idle', 0), deaths[-1]
    if os.environ.get('MUTATE_MATERIAL') == kind:
        dead = idle.copy()
    (iw, ih), (dw, dh) = size(idle), size(dead)
    if kind == 'span_lynx':
        check(dh < ih * .7 and dw > iw, 'Lynx: the cat lies low and long with folded legs')
        check(count(dead, GLASS) > count(idle, GLASS) * .6, 'Lynx: the glass body keeps its volume')
        check(count(idle, LYNX_EYE) > 0 and count(dead, LYNX_EYE) == 0, 'Lynx: the amber eye closes')
    elif kind == 'span_sentinel':
        check(dh < ih * .75 and dw > iw * 1.3, 'Sentinel: the plates come down into a long heap')
        check(count(dead, GOLD) > count(idle, GOLD) * .6 and count(dead, GLASS) > count(idle, GLASS) * .7,
              'Sentinel: rigid gold and both crystal clubs remain')
        check(count(idle, VISOR) > 0 and count(dead, VISOR) == 0 and count(dead, RAYS) == 0, 'Sentinel: visor and prism core go dark')
    elif kind == 'span_caster':
        check(count(dead, SPECTRAL) < count(idle, SPECTRAL) * .5, 'Refractor: the spirit unravels, leaving hood and mask')
        check(dh < ih * .5 and count(dead, GOLD) > 20, 'Refractor: the solid rings settle on the ground')
        check(count(idle, MASK_EYE) > 0 and count(dead, MASK_EYE) == 0 and count(dead, RAYS) == 0, 'Refractor: eyes and split light go out')
    elif kind == 'span_warden':
        check(dh < ih * .7 and dw > iw * 1.3, 'Torstein: armour, shield and polearm topple sideways')
        check(count(dead, GOLD) > count(idle, GOLD) * .5 and count(dead, GLASS) > 20, 'Torstein: plate, shield and blade stay solid')
        check(count(dead, SKIN) > 15 and count(idle, TOLL_IRIS) > 0 and count(dead, TOLL_IRIS) == 0, 'Torstein: his face remains, eyes shut')
    elif kind == 'span_weaver':
        check(dh < ih * .5 and dw > iw * 1.4, 'Sunniva: the standing figure folds into her gown')
        check(count(dead, SPECTRAL) > count(idle, SPECTRAL) * .25 and len({p[:3] for p in dead.getdata() if p[3]}
              & {tuple(bytes.fromhex(c[1:])) for c in SPECTRAL}) >= 4, 'Sunniva: shaded cloth remains')
        # Thread pixels grow with the model's scale, dropped halo blades with its square: at 1.65x the corpse keeps 53%.
        check(count(idle, WEAVER_IRIS) > 0 and count(dead, WEAVER_IRIS) == 0 and count(dead, RAYS) < count(idle, RAYS) * .6,
              'Sunniva: her eyes close and the threads are gone')
    else:
        check(dh < ih * .6 and dw > iw * 1.3, 'Vaelor: the crowned figure becomes a broad fallen heap')
        check(count(dead, MARBLE) > count(idle, MARBLE) * .6 and count(dead, GOLD) > count(idle, GOLD) * .5
              and count(dead, GLASS) > count(idle, GLASS) * .4, 'Vaelor: plate, crown, glaive and broken glass remain solid')
        check(count(idle, VISOR) > 0 and count(dead, VISOR) == 0, 'Vaelor: the eye slit goes dark')
print(f'span-materials: {checks} checks')
