#!/usr/bin/env python3
"""Check material-specific deaths, grounding and hovering in the exported Solar Crucible atlases, independently of the
model renderer. Fire, seams, eyes and lights go out; iron, brass, basalt, cloth and wings keep their own colours.

MUTATE_KIND=solar_emberling replaces its final corpse key with the living idle key in memory and must fail on a material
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

# The material ramps and glows of the pinned SpriteMaker sources (their scripts, SpriteMaker data/exports/solar-crucible-20261201).
IRON = ['#070712', '#161830', '#262c52', '#3e4a7e', '#6676ae', '#b8c8f0']      # blue-black forge iron
OBSID = ['#0c0614', '#1e102c', '#341c4a', '#54306e', '#8454a6', '#cca2e8']
BASALT = ['#0c090e', '#1d1720', '#312732', '#4c3c48', '#735c68', '#b89ca4']
BRASS = ['#251003', '#59300a', '#935a10', '#d29220', '#ffc93e', '#fff09c']
EMBER = ['#2a0803', '#681705', '#a83008', '#e45a0e', '#ff9420', '#ffd25c']
CRIMSON = ['#1e030a', '#4c0817', '#7e1222', '#b4222c', '#e4483a', '#ff9c78']
ASH = ['#131217', '#2a2830', '#46434f', '#696573', '#96919f', '#d4cfda']
MAGMA = ['#4a0a02', '#a82406', '#e8500a', '#ff8a14', '#ffc436', '#fff4a0']      # fire and molten metal
SUNWING = ['#3a1c04', '#9a560a', '#d88c14', '#ffbe2c', '#ffe468', '#fffac8']
SKIN = ['#1c0b06', '#44200f', '#6e371a', '#9c5528', '#c87c40', '#f0b06c']
SLAG = ['#140e16', '#33263a', '#52405a', '#78607a', '#a88ca0', '#e0c8d0']
COAL = ['#150a0a', '#2c1614', '#48241c', '#6a3628', '#945240', '#c88a6a']
LIGHTS = ['#d63a08', '#ff9a14', '#ffe66c', '#e07c10', '#ffd02c', '#fff8c0', '#ffaa18', '#fff06a', '#ffffff', '#8e0a14', '#ff3420', '#ffb070']
KINDS = ['solar_emberling', 'solar_sunmoth', 'solar_crucible_guard', 'solar_ashwarden', 'solar_heliomancer', 'solar_heart', 'solar_cinder']
FLYING = ('solar_sunmoth', 'solar_heart')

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

goes_out('solar_emberling', MAGMA, 'the flame crown and every seam gutter out')
goes_out('solar_emberling', EMBER, 'the hot head and the live coal go cold')
goes_out('solar_emberling', LIGHTS, 'the white-hot eyes go out')
keeps('solar_emberling', IRON, .45, 'the blue-iron pot keeps its colour')
check(material(cell('solar_emberling', 'die', 7), COAL).sum() > 100, 'solar_emberling: the head lies as dead coal')
sinks('solar_emberling', 35, 'the imp comes down to the floor')

goes_out('solar_sunmoth', LIGHTS, 'the eyes and the spark go out')
keeps('solar_sunmoth', SUNWING, .12, 'the gold forewing stays visible lying open')
keeps('solar_sunmoth', IRON, .8, 'the iron body stays whole')
sinks('solar_sunmoth', 50, 'the moth falls to the floor')

goes_out('solar_crucible_guard', MAGMA, 'the molten gold and the grate burn out of every part')
goes_out('solar_crucible_guard', LIGHTS, 'the visor eyes go out')
keeps('solar_crucible_guard', IRON, .70, 'the blue-iron armour keeps its area')
keeps('solar_crucible_guard', BRASS, .55, 'the spilled gold sets as brass')
keeps('solar_crucible_guard', CRIMSON, .20, 'the crimson cape pools under the fallen guard')
sinks('solar_crucible_guard', 40, 'the guard folds onto the floor')

goes_out('solar_ashwarden', MAGMA, 'braziers, seams and the blade edge go out')
goes_out('solar_ashwarden', LIGHTS, 'the visor slits go out')
keeps('solar_ashwarden', OBSID, .50, 'the obsidian plate keeps its area')
keeps('solar_ashwarden', ASH, .55, 'the ash mantle and the spilled urn remain')
sinks('solar_ashwarden', 55, 'the warden slumps into its ash')

goes_out('solar_heliomancer', MAGMA, 'the beard of fire burns out')
goes_out('solar_heliomancer', LIGHTS, 'the eyes and the suns go dark')
keeps('solar_heliomancer', CRIMSON, .35, 'the crimson vestments keep their mass')
keeps('solar_heliomancer', BRASS, .50, 'halo, mitre and scepter stay as dim gold')
keeps('solar_heliomancer', SKIN, .70, 'the face lies under the mitre')
sinks('solar_heliomancer', 55, 'the prelate settles into his vestments')

goes_out('solar_heart', MAGMA, 'the corona, the seams and the molten gold go out')
goes_out('solar_heart', LIGHTS, 'all three eyes go out')
keeps('solar_heart', IRON, .55, 'both halves of the iron crucible remain')
keeps('solar_heart', BRASS, .55, 'the bands and the fallen fins stay brass')
sinks('solar_heart', 40, 'the crucible splits onto the floor')

goes_out('solar_cinder', MAGMA, 'every magma seam goes black')
goes_out('solar_cinder', LIGHTS, 'the eyes go out')
keeps('solar_cinder', BASALT, .45, 'the basalt halves keep their area')
keeps('solar_cinder', SLAG, .25, 'the slag fists lie beside them')
sinks('solar_cinder', 50, 'the boulder splits into two low heaps')

print(f'crucible-materials: {checks} checks passed')
