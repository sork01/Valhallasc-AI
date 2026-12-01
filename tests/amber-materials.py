#!/usr/bin/env python3
"""Check material-specific deaths, grounding and hovering in the exported Amber Archive atlases, independently of the
model renderer. Lights, spirits and sleepers go out; amber, oxblood leather, brass, indigo plate, paper and cloth keep
their own colours.

MUTATE_KIND=amber_memory replaces its final corpse key with the living idle key in memory and must fail on a material
or landing check (the other seven death keys stay, so the distinct-key count still passes).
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

# The material ramps and glows of the pinned SpriteMaker sources (their scripts, SpriteMaker data/exports/amber-archive-20261201).
INKB = ['#05060f', '#10142c', '#1c2347', '#2c3868', '#4a5c98', '#8a9cd0']      # inkwell indigo plate
OXB = ['#1a0509', '#430b14', '#6e1420', '#9c2230', '#c8453f', '#f08f78']       # oxblood leather
AMB = ['#2a1404', '#6b3a0a', '#b06a10', '#e8a022', '#ffcf55', '#fff0b0']       # clear amber
VIOL = ['#10062a', '#2c1264', '#4d229e', '#7442d0', '#a67cf2', '#e0ceff']      # spirit violet
VERD = ['#04100e', '#0c2c28', '#175048', '#28806c', '#4cb49a', '#a8ecd6']
PARCH = ['#2a1c10', '#5e4428', '#9c7c52', '#d4b684', '#f2e0b0', '#fffbe6']      # old paper
BRASS = ['#251003', '#59300a', '#935a10', '#d29220', '#ffc93e', '#fff09c']
HAIR = ['#3a3848', '#6c6a80', '#a4a2b8', '#d4d2e4', '#f0f0fa', '#ffffff']
SKIN = ['#2a1c1e', '#5c4048', '#8a6a68', '#b89488', '#dcbaa8', '#f6dccc']
LIGHTS = ['#c8680c', '#ffb830', '#fff2a0', '#ffaa18', '#fff06a', '#ffffff', '#b894ff', '#f4eaff']
KINDS = ['amber_page', 'amber_moth', 'amber_sentinel', 'amber_curator', 'amber_chronicle', 'amber_memory', 'amber_cocoon']
FLYING = ('amber_page', 'amber_moth', 'amber_chronicle', 'amber_memory')

meta = json.loads((ROOT / 'client/assets/cathedral.txt').read_text())
checks = 0


def check(value, label):
    global checks
    assert value, label
    checks += 1
    print(f'{checks}: {label}')


def cell(kind, clip, n):
    if os.environ.get('MUTATE_KIND') == kind and clip == 'die' and n == 7:
        clip, n = 'idle', 0
    w, h, _, _ = kindframe.frame_of(meta, kind)
    atlas = Image.open(ROOT / f'client/assets/cathedral_{kind}.png').convert('RGBA')
    row = meta['clips'][clip]['row']
    return np.array(atlas.crop((n * w, row * h, (n + 1) * w, (row + 1) * h)))


def material(im, ramp):
    colors = np.array([list(bytes.fromhex(c[1:])) for c in ramp])
    return (im[:, :, None, :3] == colors).all(-1).any(-1) & (im[:, :, 3] > 0)


def bounds(mask):
    ys, xs = np.nonzero(mask)
    assert len(ys), 'Material vanished'
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def keeps(kind, ramp, least, label):
    idle, dead = material(cell(kind, 'idle', 0), ramp).sum(), material(cell(kind, 'die', 7), ramp).sum()
    check(idle > 100 and dead > idle * least, f'{kind}: {label} ({dead / max(idle, 1):.2f}, at least {least})')


def goes_out(kind, ramp, label, most=0):
    idle, dead = material(cell(kind, 'idle', 0), ramp).sum(), material(cell(kind, 'die', 7), ramp).sum()
    check(idle > 30 and dead <= most, f'{kind}: {label} ({idle} -> {dead} pixels)')


def sinks(kind, least, label):
    top = lambda clip, n: bounds(cell(kind, clip, n)[:, :, 3] > 0)[1]
    check(top('die', 7) >= top('idle', 0) + least, f'{kind}: {label} ({top("die", 7) - top("idle", 0)} px lower)')


for kind in KINDS:
    w, h, ax, ay = kindframe.frame_of(meta, kind)
    check((w, h, ax, ay) == (176, 172, 88, 164), f'{kind}: 176x172 frame and (88, 164) anchor')
    for clip in ('attack', 'die'):
        check(len({cell(kind, clip, n).tobytes() for n in range(8)}) == 8, f'{kind}: 8 distinct {clip} frames')
    if kind in FLYING:
        living = [bounds(cell(kind, clip, n)[:, :, 3] > 0)[3] for clip, count in (('idle', 6), ('walk', 8), ('attack', 8), ('hurt', 4)) for n in range(count)]
        check(max(living) <= ay - 12, f'{kind}: every living key hovers at least 12 px above the floor ({ay - max(living)})')
        lows = [bounds(cell(kind, 'die', n)[:, :, 3] > 0)[3] for n in range(8)]
        check(lows[-1] == ay and all(a <= b for a, b in zip(lows, lows[1:])), f'{kind}: falls steadily to the floor and stays ({lows})')
    else:
        low = {bounds(cell(kind, clip, n)[:, :, 3] > 0)[3] for clip, count in (('idle', 6), ('walk', 8), ('attack', 8), ('hurt', 4), ('die', 8)) for n in range(count)}
        check(low == {ay}, f'{kind}: rests on the floor row in all 34 frames ({sorted(low)})')

goes_out('amber_moth', LIGHTS, 'the eyes and the spark go out', 20)
keeps('amber_moth', AMB, .4, 'the amber forewing stays visible lying open')
keeps('amber_moth', INKB, .4, 'the indigo body stays')
sinks('amber_moth', 70, 'the moth falls to the floor')

keeps('amber_page', PARCH, .04, 'the paper lies in a heap')
check(material(cell('amber_page', 'die', 7), OXB).sum() > 100, 'amber_page: the wax seal stays on the floor')
sinks('amber_page', 80, 'the page drops to the floor')

goes_out('amber_sentinel', LIGHTS, 'the visor slot goes dark', 5)
keeps('amber_sentinel', INKB, .9, 'the indigo armour keeps its area')
keeps('amber_sentinel', BRASS, .55, 'the brass bands and the key stay')
keeps('amber_sentinel', OXB, .2, 'the oxblood cape pools under the fallen guard')
check(material(cell('amber_sentinel', 'die', 7), PARCH).sum() > 40, 'amber_sentinel: loose pages lie on the floor')
sinks('amber_sentinel', 45, 'the sentinel folds onto the floor')

goes_out('amber_curator', LIGHTS, 'the glaring eyes go out', 5)
keeps('amber_curator', OXB, .1, 'the oxblood mantle settles in a heap')
keeps('amber_curator', BRASS, .35, 'the keys and trim stay brass')
keeps('amber_curator', HAIR, .8, 'the white hair lies on the floor')
keeps('amber_curator', SKIN, .6, 'the pale face lies under it')
sinks('amber_curator', 50, 'the keeper settles into his robes')

goes_out('amber_chronicle', LIGHTS, 'the amber pupil goes out', 5)
keeps('amber_chronicle', OXB, .3, 'both covers and the spine stay oxblood')
keeps('amber_chronicle', PARCH, .15, 'the leaves settle')
keeps('amber_chronicle', BRASS, .1, 'the corners and bands stay brass')
sinks('amber_chronicle', 80, 'the binding splits onto the floor')

goes_out('amber_memory', VIOL, 'the spirit streams away')
keeps('amber_memory', AMB, .35, 'both amber halves remain as shells')
sinks('amber_memory', 100, 'the casket opens onto the floor')

goes_out('amber_cocoon', VIOL, 'the sleeper is freed')
keeps('amber_cocoon', AMB, .3, 'both resin shells remain')
sinks('amber_cocoon', 70, 'the egg splits onto the floor')

print(f'amber-materials: {checks} checks passed')
