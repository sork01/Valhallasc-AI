"""Contact sheet of dressed Tidekin bodies using the Python rig (fast iteration).
python3 preview.py out.png [--female] --cls mage --poses idle/0/0,... --gear starter|none|full|hat --scale 4 --crop x,y,w,h"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'mothkin-race-20261128' / 'body'))
import gamerig as g
import tidekin_body as tb

args = sys.argv[1:]
opt = lambda name, default: args[args.index('--' + name) + 1] if '--' + name in args else default
out = args[0]
poses = opt('poses', ','.join(f'idle/{d}/0' for d in range(8))).split(',')
classes = opt('cls', 'mage').split(',')
gear = opt('gear', 'starter')
x0, y0, w, h = map(int, opt('crop', '30,0,100,135').split(','))
scale = int(opt('scale', '4'))
sheet = Image.new('RGBA', (w * len(poses), h * len(classes)), '#4a6052')
for row, cls in enumerate(classes):
    m = g.maker(cls)
    meta = json.loads((g.LIVE / f'assets/{g.STEMS[cls]}_sprites.txt').read_text())
    atlases = {}
    rigs = {}
    def layer(part, clip, d, k):
        if part not in atlases:
            P = meta['parts'][part]
            atlases[part] = (np.asarray(Image.open(g.LIVE / 'assets' / P['png']).convert('RGBA')),
                             np.asarray(Image.open(g.LIVE / 'assets' / P['depth']).convert('RGB')).astype(np.int32))
        c, z = atlases[part]; y = (meta['clips'][clip]['row0'] + d) * 160
        return c[y:y + 160, k * 160:(k + 1) * 160], z[y:y + 160, k * 160:(k + 1) * 160]
    base = meta['defaultEquipment']
    equip = {} if gear == 'none' else {'armor': base['armor'], 'weapon': base['weapon']}
    tier = base['armor']
    if gear in ('full', 'hat'):
        equip.update({'shoulders': tier, 'gloves': tier, 'pants': 'wayfarer', 'necklace': 'moonstone', 'accessory': 'amber'})
    if gear == 'hat':
        equip['head'] = tier
    if gear == 'cloak':
        equip.update({'cloak': opt('cloak', 'travel')})
    order = ['cloak', 'armor', 'pants', 'shoulders', 'gloves', 'head', 'necklace', 'accessory', 'weapon']
    equip = {s: equip[s] for s in order if s in equip}
    for col, pose in enumerate(poses):
        clip, d, k = pose.split('/'); d, k = int(d), int(k)
        layers, pal = tb.render(cls, clip, g.cc.DIRS[d], k, hat='head' in equip)
        rgb = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] + [0 if n == 0 else 255] for n, c in enumerate(pal)], np.uint8)
        def tinted(idx):
            picture = rgb[idx]
            if opt('tint', 'tide') == 'tide':      # the compositor's Tidekin skin recolour (preview only)
                lum = lambda c: c[0] * .299 + c[1] * .587 + c[2] * .114
                ramp = [np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) for c in meta['ramps']['skin']]
                to = np.array([0x55, 0x9d, 0x86]); source = picture.copy()
                for c in ramp:
                    ratio = lum(c) / lum(ramp[2]); ratio = ratio if ratio < 1 else 1 + (ratio - 1) * .35
                    picture[(source[..., :3] == c).all(-1) & (source[..., 3] > 0), :3] = np.minimum(255, np.round(to * ratio))
            return picture
        result = np.zeros((160, 160, 4), np.uint8); best = np.full((160, 160), 65535); cloaked = np.zeros((160, 160), bool)
        stack = [('body', None)] + ([('cloak_' + equip['cloak'], None)] if 'cloak' in equip else []) + [('tail', None)]
        stack += [(f'{slot}_{v}', None) for slot, v in equip.items() if slot != 'cloak']
        for part, _ in stack:
            if part in layers:
                idx, z = layers[part]; colour = tinted(idx)
                depth = np.clip(np.round((np.where(np.isfinite(z), z, 0) + 512) * 64), 0, 65534)
            elif part in meta['parts'] and clip == 'die':      # worn pieces in the shared flat fall
                stem = meta['parts'][part]['png'].removesuffix('.png') + '_mothkin_die'
                if part not in rigs:
                    folder = Path(__file__).resolve().parents[2] / 'mothkin-race-20261128' / 'valhalla' / 'assets'
                    rigs[part] = (np.asarray(Image.open(folder / f'{stem}.png').convert('RGBA')),
                                  np.asarray(Image.open(folder / f'{stem}_depth.png').convert('RGB')).astype(np.int32))
                box = (slice(d * 160, (d + 1) * 160), slice(k * 160, (k + 1) * 160))
                colour = rigs[part][0][box]; depth = rigs[part][1][box][..., 0] * 256 + rigs[part][1][box][..., 1]
            elif part in meta['parts']:
                colour, zz = layer(part, clip, d, k); depth = zz[..., 0] * 256 + zz[..., 1]
            else:
                continue
            take = (colour[..., 3] > 0) & (depth <= best)
            if part == 'tail':      # the tail lies over a worn cloak and takes its depth there
                over = (colour[..., 3] > 0) & cloaked
                take |= over
                depth = np.where(over, np.minimum(depth, best), depth)
            result[take] = colour[take]; best[take] = depth[take]
            if part.startswith('cloak_'):
                cloaked = take.copy()
        tile = Image.fromarray(result, 'RGBA').crop((x0, y0, x0 + w, y0 + h))
        sheet.alpha_composite(tile, (col * w, row * h))
sheet.resize((sheet.width * scale, sheet.height * scale), Image.Resampling.NEAREST).save(out)
print(out, sheet.width * scale, sheet.height * scale)
