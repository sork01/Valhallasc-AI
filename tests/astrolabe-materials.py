#!/usr/bin/env python3
"""Check material-specific deaths, grounding and hovering in the exported Sunken Astrolabe atlases, independently of
the model renderer.

MUTATE_KIND=astro_gearling replaces its final corpse key with the living idle key in memory and must fail on a
material or landing check (the other seven death keys stay, so the distinct-key count still passes).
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

# The material ramps and glows of the pinned SpriteMaker sources (see their scripts), without the shared crease tone.
GOLD = ['#5e3208', '#9a6212', '#d49a22', '#f8cc4a', '#fff2a8']
COBALT = ['#10205c', '#1c3a98', '#2f62d0', '#68a0f4', '#cce4ff']
SLATE = ['#221f42', '#3e3a6c', '#62609c', '#9694cc', '#d6d8fa']
STEEL = ['#22324e', '#3e5878', '#6a8cb0', '#a8c8e4', '#eefaff']
TURQ = ['#094c52', '#11807e', '#26c0b2', '#66eeda', '#d6fff6', '#0a8c9c', '#3cf0e8', '#e8ffff']
VIOLET = ['#27105a', '#432098', '#6c3ed0', '#a276f6', '#e4d4ff', '#5a28c0', '#b080ff', '#f4e8ff']
COAT = ['#07283e', '#0d4668', '#166c9c', '#34a0cc', '#a8e0f4']
PEARL = ['#58546e', '#8c88a8', '#c2c0d8', '#ecebf6']
KINDS = ['astro_gearling', 'astro_starling', 'astro_sentinel', 'astro_warden', 'astro_navigator', 'astro_axis']
FLYING = ('astro_starling', 'astro_axis')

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
    check(idle > 150 and dead > idle * least, f'{kind}: {label} ({dead / max(idle, 1):.2f}, at least {least})')


def goes_out(kind, ramp, label):
    idle, dead = material(cell(kind, 'idle', 0), ramp).sum(), material(cell(kind, 'die', 7), ramp).sum()
    check(idle > 30 and dead == 0, f'{kind}: {label} ({idle} -> {dead} pixels)')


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

keeps('astro_gearling', GOLD, .70, 'rigid brass wheel keeps its solid area')
goes_out('astro_gearling', TURQ, 'aether core, eyes and ram crystal shut off')
sinks('astro_gearling', 6, 'piston legs buckle and the wheel settles')

keeps('astro_starling', GOLD, .85, 'rigid five-pointed star stays whole on the floor')
goes_out('astro_starling', COBALT, 'cobalt comet tails go out completely')
goes_out('astro_starling', TURQ, 'turquoise comet core goes out completely')

keeps('astro_sentinel', SLATE, .65, 'steel armour and dome keep their mass')
keeps('astro_sentinel', GOLD, .65, 'brass bands, shield and staff keep their mass')
goes_out('astro_sentinel', TURQ, 'chest core, orbiting bead and staff stone shut off')
sinks('astro_sentinel', 20, 'brass knees buckle and the torso topples')

keeps('astro_warden', COBALT, .65, 'cobalt plate keeps its area')
keeps('astro_warden', GOLD, .65, 'gold trim and the Meridian Shield keep their area')
goes_out('astro_warden', TURQ, 'shield boss and breast stone shut off')
goes_out('astro_warden', VIOLET, 'celestial blade goes dark')
sinks('astro_warden', 30, 'the knight collapses to the floor')

keeps('astro_navigator', COAT, .55, 'greatcoat stays whole as he slumps')
keeps('astro_navigator', PEARL, .60, 'pearl hair and plaited beard stay whole')
goes_out('astro_navigator', TURQ, 'monocle, cockade and spyglass glints go dark')
sinks('astro_navigator', 30, 'he slumps into his greatcoat')

keeps('astro_axis', GOLD, .55, 'brass ring and meridian cradle keep their mass in the heap')
keeps('astro_axis', STEEL, .55, 'steel ring keeps its mass in the heap')
goes_out('astro_axis', VIOLET, 'celestial core extinguishes')
goes_out('astro_axis', TURQ, 'third eye and star nodes extinguish')

print(f'astrolabe-materials: {checks} checks passed')
