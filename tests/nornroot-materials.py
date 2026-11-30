#!/usr/bin/env python3
"""Semantic deaths in the installed Nornroot SpriteMaker sheets: each corpse keeps what its material would keep and loses
what died. MUTATE_MATERIAL=<kind> substitutes the living idle frame for that corpse and must fail."""
import json
import os
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
meta = json.loads((ROOT / 'client/assets/cathedral.txt').read_text())
KINDS = ['barrow_hound', 'barrow_scarab', 'barrow_spinner', 'barrow_doorward', 'barrow_threadkeeper', 'barrow_fatebound']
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
FUR = ['#3b2470', '#5b3e9c', '#8462c4', '#b494e8', '#e6d2ff']
HOUND_EYE = ['#18c8b4', '#6ff6dc']
RESIN = ['#8a3804', '#cc660a', '#fa9c16', '#ffc63a', '#ffee9c']
SCARAB_LIGHTS = ['#16c8b4', '#6ff6dc', '#3cf0d2']
SPIRIT = ['#084048', '#0e6e72', '#1ea49c', '#5ee2c4', '#1d6c62', '#3c9e88', '#6cc4a8', '#a8e8d0']
FLANGE = ['#5c3a08', '#946410', '#cc941c', '#f4c440', '#553619', '#7c5226', '#aa7a3a']
VISOR = ['#30b6f4', '#a8ecff']
DOOR_AMBER = ['#8c4406', '#cc700a', '#f8a418', '#ffcc46']
PLUM = ['#2a164c', '#432874', '#64409e', '#8e66c6', '#c4a2ee']
ORCHID = ['#f08cf4']
BONE = ['#9c8a6e', '#cfba90', '#f0e2bc', '#fffbe8']
CROWN = ['#946410', '#cc941c', '#f4c440', '#fff09c']
SOCKET_LIGHTS = ['#ff9a1e', '#fff0b0', '#3cf0d2']

for kind in KINDS:
    check(meta['kindFrames'][kind] == {'frame': [176, 172], 'anchor': [88, 164]}, f'{kind}: declared frame and anchor')
    idle, dead = cell(kind, 'idle', 0), cell(kind, 'die', 7)
    if os.environ.get('MUTATE_MATERIAL') == kind:
        dead = idle.copy()
    lows = [cell(kind, 'die', n).getbbox()[3] - 1 for n in range(8)]
    check(163 <= lows[-1] <= 164, f'{kind}: the corpse rests on the ground row')
    (iw, ih), (dw, dh) = size(idle), size(dead)
    if kind == 'barrow_hound':
        check(dh < ih * .7 and dw > iw * .8, 'Hound: the body lies low and long with its legs folded')
        check(count(dead, FUR) > count(idle, FUR) * .55, 'Hound: the bound body survives the fall')
        check(count(idle, HOUND_EYE) > 0 and count(dead, HOUND_EYE) == 0, 'Hound: the eye closes')
    elif kind == 'barrow_scarab':
        check(count(dead, RESIN) > count(idle, RESIN) * .65, 'Scarab: the rigid amber keeps its volume')
        check(dw >= iw * .85 and dh < ih, 'Scarab: it settles on its belly without rolling over')
        check(count(idle, SCARAB_LIGHTS) > 0 and count(dead, SCARAB_LIGHTS) == 0, 'Scarab: its eyes and the trapped skull go dark')
    elif kind == 'barrow_spinner':
        check(count(idle, SPIRIT) > 200 and count(dead, SPIRIT) == 0, 'Spinner: the spirit unravels completely')
        check(dh < ih * .5 and count(dead, FLANGE) > 80, 'Spinner: the solid spindle pieces fall and stay')
        for clip, spec in meta['clips'].items():
            if clip != 'die':
                assert all(cell(kind, clip, n).getbbox()[3] - 1 <= 152 for n in range(spec['n'])), clip
        check(all(a <= b for a, b in zip(lows[2:], lows[3:])), 'Spinner: it flies while alive and only ever sinks as it dies')
    elif kind == 'barrow_doorward':
        check(count(idle, VISOR) > 0 and count(dead, VISOR) == 0, 'Arn: the visor goes dark')
        check(dh < ih * .65 and dw > iw * .9, 'Arn: armour, door and mace come down')
        check(count(dead, DOOR_AMBER) > count(idle, DOOR_AMBER) * .4, 'Arn: the rigid amber pieces remain')
    elif kind == 'barrow_threadkeeper':
        check(dh < ih * .55, 'Vessa: the loom and the standing figure are gone')
        check(count(dead, PLUM) > count(idle, PLUM) * .25 and len({p[:3] for p in dead.getdata() if p[3]} & {tuple(bytes.fromhex(c[1:])) for c in PLUM}) >= 4, 'Vessa: shaded cloth remains')
        check(count(idle, ORCHID) > 0 and count(dead, ORCHID) == 0, 'Vessa: her eyes close and the threads stop glowing')
    else:
        check(dh < ih * .5 and dw > iw * 1.05, 'King: the upright figure breaks into a low, wider heap')
        check(count(dead, BONE) > 60 and count(dead, CROWN) > 30, 'King: bone and crown remain solid')
        check(count(idle, SOCKET_LIGHTS) > 0 and count(dead, SOCKET_LIGHTS) == 0, 'King: both socket lights go out')
print(f'nornroot-materials: {checks} checks')
