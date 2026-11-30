#!/usr/bin/env python3
"""Semantic deaths in the installed Drowned Longship SpriteMaker sheets: each corpse keeps what its material would keep and
loses what died. MUTATE_MATERIAL=<kind> substitutes the living idle frame for that corpse and must fail."""
import json
import os
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
meta = json.loads((ROOT / 'client/assets/cathedral.txt').read_text())
KINDS = ['keel_crab', 'keel_deckhand', 'keel_lantern', 'keel_cargomaw', 'keel_bosun', 'keel_captain']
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
COPPER = ['#6a2c10', '#a04c1e', '#d87830', '#f8ac58', '#ffe0a8']
AMBER_EYES = ['#b8600a', '#ffb024', '#fff2b4']
SEA_EYES = ['#0c9c90', '#44f4d8', '#eafffa']
NAVY = ['#101c46', '#1c3070', '#2c4c9e', '#4c78cc', '#a4c4f4']
SALT_WOOD = ['#24100b', '#3e1e12', '#5c301a', '#824a26']
FLAME = ['#0b6f7c', '#17b8b0', '#46f2d6', '#b2ffee', '#eefffb']
GOLD_HOARD = ['#946410', '#cc941c', '#f4c440']
TONGUE = ['#ae263a', '#e64852', '#ff7e6e']
IVORY = ['#ac9466', '#dcc894', '#faecc0']

for kind in KINDS:
    check(meta['kindFrames'][kind] == {'frame': [176, 172], 'anchor': [88, 164]}, f'{kind}: declared frame and anchor')
    for clip in ('attack', 'die'):
        check(len({cell(kind, clip, n).tobytes() for n in range(8)}) == 8, f'{kind}: eight distinct {clip} keys')
    idle, dead = cell(kind, 'idle', 0), cell(kind, 'die', 7)
    if os.environ.get('MUTATE_MATERIAL') == kind:
        dead = idle.copy()
    lows = [cell(kind, 'die', n).getbbox()[3] - 1 for n in range(8)]
    check(lows[-1] == 164 and all(a <= b for a, b in zip(lows, lows[1:])), f'{kind}: the death only sinks and the corpse rests on the ground row')
    (iw, ih), (dw, dh) = size(idle), size(dead)
    if kind == 'keel_crab':
        check(dh < ih * .8 and dw >= iw, 'Scavenger: it settles on its belly with the legs slid out, without rolling over')
        check(count(dead, COPPER) > count(idle, COPPER) * .65, 'Scavenger: the rigid copper carapace and claws keep their volume')
        check(count(idle, AMBER_EYES) > 0 and count(dead, AMBER_EYES) == 0, 'Scavenger: both stalk eyes go dark')
    elif kind == 'keel_deckhand':
        check(dh < ih * .5 and dw > iw * 1.4, 'Deckhand: the body lies flat on its back')
        check(count(dead, NAVY) > count(idle, NAVY) * .45 and count(dead, COPPER) > count(idle, COPPER) * .7, 'Deckhand: the jumper and the cleaver remain')
        check(count(idle, SEA_EYES) > 0 and count(dead, SEA_EYES) == 0, 'Deckhand: both socket lights go out')
    elif kind == 'keel_lantern':
        for clip, spec in meta['clips'].items():
            if clip != 'die':
                assert all(cell(kind, clip, n).getbbox()[3] - 1 <= 152 for n in range(spec['n'])), (clip, 'a living lantern touches down')
        check(True, 'Lantern: every living key flies at least 12 pixels above the ground row')
        # the first death key is the white hit flash, which recolours the whole sprite
        glow = [count(cell(kind, 'die', n), FLAME) for n in range(1, 8)]
        check(glow[0] > 100 and glow[-1] == 0 and all(a >= b for a, b in zip(glow, glow[1:])), 'Lantern: the flame only gutters down and goes out')
        check(count(idle, FLAME) > 100 and count(dead, FLAME) == 0, 'Lantern: no living light is left in the corpse')
        check(dh < ih * .7 and dw > iw * 1.3, 'Lantern: the rigid cage lands on its side')
        check(count(dead, COPPER) > count(idle, COPPER) * .65, 'Lantern: the copper cage stays intact')
    elif kind == 'keel_cargomaw':
        check(dh < ih * .9 and dw > iw * 1.1, 'Cargo Maw: the legs give way and splay under the landed chest')
        check(count(dead, SALT_WOOD) > count(idle, SALT_WOOD) * .7, 'Cargo Maw: the wooden chest stays solid')
        check(count(idle, AMBER_EYES) > 0 and count(dead, AMBER_EYES) == 0, 'Cargo Maw: both keyhole eyes go dark')
        check(count(idle, TONGUE) > 0 and count(dead, TONGUE) == 0 and count(dead, GOLD_HOARD) > count(idle, GOLD_HOARD), 'Cargo Maw: the lid shuts over the tongue and the hoard spills out')
    else:
        check(dh < ih * .6 and dw > iw * 1.4, f'{kind}: the body lies flat')
        check(count(dead, NAVY) > count(idle, NAVY) * .6 and count(dead, COPPER) > count(idle, COPPER) * .7, f'{kind}: the navy coat and the copper weapon remain')
        check(count(idle, SEA_EYES) > 0 and count(dead, SEA_EYES) == 0, f'{kind}: the eye light goes out')
        if kind == 'keel_captain':
            check(count(dead, IVORY) > count(idle, IVORY) * .8, 'Captain: the knotted braid and jabot stay readable')
print(f'longship-materials: {checks} checks')
