#!/usr/bin/env python3
"""Check material-specific deaths, grounding and hovering in the exported Blooming Labyrinth atlases, independently of
the model renderer.

MUTATE_KIND=bloom_spore replaces its final corpse key with the living idle key in memory and must fail on a material or
landing check (the other seven death keys stay, so the distinct-key count still passes).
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
PINK = ['#6e1c4c', '#b23a74', '#e8669a', '#ff9cc0', '#ffe0ee']
BLUSH = ['#8a3c68', '#c86c96', '#f6a0bc', '#ffcada', '#fff2f6']
ROSE = ['#560c26', '#8e1838', '#c8304c', '#f0606a', '#ffbcae']
VIOLET = ['#2a1058', '#47228e', '#6e42c6', '#a276ee', '#e2d0ff']
PLUM = ['#26102e', '#42204c', '#63346e', '#8c5498', '#c898d0']
TEAL = ['#07425e', '#0c6c90', '#1ca0c4', '#52d4ea', '#d2fcff']
AQUA = ['#0a5450', '#128474', '#28bc9c', '#74e8c4', '#dcfff0']
LEAF = ['#0c3a22', '#166034', '#2c9048', '#62c468', '#cdf6a4']
VINE = ['#22300c', '#3a4e14', '#587420', '#86a434', '#cfe474']
GOLD = ['#62320a', '#a06414', '#dc9c24', '#ffd24c', '#fff4ac']
AMBER = ['#5e2408', '#964210', '#cc681c', '#f09a3c', '#ffd68c']
STRAW = ['#664010', '#9c6a1c', '#d09c30', '#f2cc5c', '#fff0ae']
BARK = ['#321812', '#522a1c', '#78422a', '#a66440', '#dc9c6c']
SILVER = ['#2e2a54', '#544e86', '#8680bc', '#bcb8ea', '#f2f0ff']
GLASSY = ['#0a4660', '#14769a', '#30b0d0', '#7ce4f2', '#e8feff']
PEARL = ['#58546e', '#8c88a8', '#c2c0d8', '#ecebf6', '#ffffff']
GGOLD = ['#ffd23a', '#fff8c8']
GPINK = ['#ff62b0', '#ffe2f2']
BONE = ['#6d6050', '#9c8d72', '#cfc09b', '#f1e8c9', '#fffbe8']
KINDS = ['bloom_spore', 'bloom_moth', 'bloom_guard', 'bloom_thornkeeper', 'bloom_mirror', 'bloom_heart']
FLYING = ('bloom_spore', 'bloom_moth', 'bloom_mirror', 'bloom_heart')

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

keeps('bloom_spore', VIOLET, .70, 'cracked glass pod keeps its area')
keeps('bloom_spore', PINK, .90, 'shed rose petals lie about the pod')
goes_out('bloom_spore', GGOLD, 'the prism eye goes out')
goes_out('bloom_spore', GOLD, 'pollen stamens wither')
sinks('bloom_spore', 40, 'the pod drops to the floor')

keeps('bloom_moth', VIOLET, .75, 'banded abdomen stays whole')
keeps('bloom_moth', PINK, .22, 'rose wings stay visible lying open')
goes_out('bloom_moth', TEAL, 'teal glass insets and the chest lens go dark')
goes_out('bloom_moth', GPINK, 'compound eyes go out')
sinks('bloom_moth', 80, 'the moth falls to the floor')

keeps('bloom_guard', TEAL, .55, 'blue glass armour keeps its area')
keeps('bloom_guard', VINE, .90, 'braided vine limbs fold into the heap')
keeps('bloom_guard', PINK, .45, 'rose crest and flower shield remain')
goes_out('bloom_guard', GGOLD, 'visor eyes and chest pollen go out')
keeps('bloom_guard', PLUM, .40, 'the plum cape pools under the fallen knight')
sinks('bloom_guard', 30, 'the knight collapses to the floor')

keeps('bloom_thornkeeper', SILVER, .60, 'rigid pruning shears keep their length on the floor')
keeps('bloom_thornkeeper', PLUM, .80, 'plum coat keeps its mass')
keeps('bloom_thornkeeper', VINE, .80, 'thorn vines keep their mass')
keeps('bloom_thornkeeper', BONE, .65, 'tusks and thorns stay rigid')
sinks('bloom_thornkeeper', 45, 'the keeper folds onto the brambles')

keeps('bloom_mirror', PINK, .60, 'fallen petals keep their area')
keeps('bloom_mirror', VINE, .55, 'thorn whips stay beside the frame')
goes_out('bloom_mirror', GGOLD, 'the face leaves the glass')
goes_out('bloom_mirror', PEARL, 'the needle grin goes with it')
goes_out('bloom_mirror', AQUA, 'crystal studs go dull')
sinks('bloom_mirror', 60, 'the frame comes down')

keeps('bloom_heart', ROSE, .42, 'both halves of the crystal heart remain')
keeps('bloom_heart', PINK, .35, 'fallen petals remain')
goes_out('bloom_heart', GGOLD, 'all three eyes go out')
goes_out('bloom_heart', AQUA, 'the four prisms and glass blades go dull')
sinks('bloom_heart', 80, 'the heart breaks onto the floor')

print(f'blooming-materials: {checks} checks passed')
