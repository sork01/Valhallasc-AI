"""Check material-specific deaths in the exported atlas, independently of the model renderer.

MUTATE_KIND=rain_crown_droplet replaces its death with idle in memory and must fail.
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

# The material ramps of the pinned SpriteMaker sources (see their scripts).
AQUA = ['#041a3a', '#0a3768', '#1664a8', '#2aa2dc', '#6cdcf6', '#e4fdff']
GOLD = ['#2e1604', '#68370a', '#a86a12', '#e0a124', '#ffd352', '#fff4b4']
TEAL = ['#04201e', '#0a3e3c', '#14686a', '#259a96', '#52cdbe', '#c2f6e6']
STEEL = ['#10182c', '#2c3c5c', '#54708e', '#8aa8c0', '#c4dce8']
JADE_ROBE = ['#093418', '#125428', '#1f7a3a', '#3aa854', '#8ade8c', '#2a7a46', '#52b46a', '#8ce89a', '#c4fcc4']
STONE = ['#272250', '#423c78', '#665ea6', '#968ece', '#d2caf8', '#2c2c40', '#4a4a66', '#707092', '#a2a2c4', '#e0e0f4']
CLOUD = ['#4a4870', '#7e7aa8', '#b4b0d8', '#e2e0f6']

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
    return np.array(atlas.crop((n*w, row*h, (n+1)*w, (row+1)*h)))


def material(im, ramp):
    colors = np.array([list(bytes.fromhex(c[1:])) for c in ramp])
    return (im[:, :, None, :3] == colors).all(-1).any(-1) & (im[:, :, 3] > 0)


def bounds(mask):
    ys, xs = np.nonzero(mask)
    assert len(ys), 'Material vanished'
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


for kind in ('rain_crown_droplet', 'rain_crown_sovereign'):
    idle, dead = cell(kind, 'idle', 0), cell(kind, 'die', 7)
    iw, dw = material(idle, AQUA), material(dead, AQUA)
    ib, db = bounds(iw), bounds(dw)
    check(db[3]-db[1] < (ib[3]-ib[1])*.6 and db[2]-db[0] > (ib[2]-ib[0])*(1.3 if kind == 'rain_crown_droplet' else 1.0),
          f'{kind}: water drains to a wider, shallow pool')
    ig, dg = material(idle, GOLD), material(dead, GOLD)
    check(.8 < dg.sum()/ig.sum() < 1.2, f'{kind}: rigid gold crown retains its area ({dg.sum()/ig.sum():.2f})')
    gb = bounds(dg)
    check(gb[3] >= db[1]-2 and gb[1] < db[1], f'{kind}: crown rests against its water, with no support gap')
    lows = [bounds(cell(kind, 'die', n)[:, :, 3] > 0)[3] for n in range(8)]
    anchor = kindframe.frame_of(meta, kind)[3]
    check(lows[0] < anchor and lows[-1] == anchor and all(abs(low - anchor) <= 1 for low in lows[lows.index(anchor):]),
          f'{kind}: falls from its hover, lands and stays down ({lows})')

kind = 'rain_crown_oracle'
idle, dead = cell(kind, 'idle', 0), cell(kind, 'die', 7)
check(material(dead, JADE_ROBE).sum() > material(idle, JADE_ROBE).sum()*.35,
      f'Oracle retains jade skin and cloth instead of dissolving ({material(dead, JADE_ROBE).sum()/material(idle, JADE_ROBE).sum():.2f})')
check(bounds(dead[:, :, 3] > 0)[1] >= bounds(idle[:, :, 3] > 0)[1]+8,
      'Oracle buckles down as the robe settles')

kind = 'rain_crown_guard'
idle, dead = cell(kind, 'idle', 0), cell(kind, 'die', 7)
for ramp, label in ((TEAL, 'umbrella shield and hat'), (STEEL, 'spearhead and ferrule')):
    ratio = material(dead, ramp).sum()/material(idle, ramp).sum()
    check(.75 < ratio < 1.25, f'Guard rigid {label} keep their area through the fall ({ratio:.2f})')

check(bounds(dead[:, :, 3] > 0)[1] >= bounds(idle[:, :, 3] > 0)[1]+40,
      'Guard armour has folded into a low heap')

kind = 'rain_crown_gatekeeper'
idle, dead = cell(kind, 'idle', 0), cell(kind, 'die', 7)
check(material(dead, STONE).sum() > material(idle, STONE).sum()*.65,
      f'Gatekeeper retains solid stone ({material(dead, STONE).sum()/material(idle, STONE).sum():.2f})')
check(material(idle, AQUA).sum() > 100 and not material(dead, AQUA).any(), 'Gatekeeper water jets stop at death')
check(bounds(material(dead, STONE))[3] >= kindframe.frame_of(meta, kind)[3] - 2,
      'Gatekeeper stone corpse itself rests on the ground, without a jet as false support')

kind = 'rain_crown_sibyl'
idle, dead = cell(kind, 'idle', 0), cell(kind, 'die', 7)
check(material(idle, CLOUD).sum() > 500 and material(dead, CLOUD).sum() < material(idle, CLOUD).sum()*.1,
      'Sibyl cloud disperses as her body settles')
check(material(idle, AQUA).sum() > 20 and not material(dead, AQUA).any(), 'Sibyl rain stops at death')
check(bounds(dead[:, :, 3] > 0)[3] == kindframe.frame_of(meta, kind)[3],
      'Sibyl corpse lands on the anchor row')
print(f'raincrown-materials: {checks} checks')
