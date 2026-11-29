"""Render the Tidekin atlases for one gender in the game's layout: python3 export.py [--female]
Writes <rig>_tidekin_{body,body_hat,tail}.png + _depth.png and <rig>_tidekin_bounds.txt to ../valhalla/assets."""
import base64, hashlib, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'mothkin-race-20261128' / 'body'))
import gamerig as g
import tidekin_body as tb

sys.path.insert(0, str(g.GAME / 'scripts'))
import sprite_bounds

OUT = Path(__file__).resolve().parent.parent / 'valhalla' / 'assets'
OUT.mkdir(parents=True, exist_ok=True)
PARTS = ('tidekin_body', 'tidekin_body_hat', 'tidekin_tail')
report = {}
ONLY = [a for a in sys.argv[1:] if a in g.CLASSES]
for cls in ONLY or g.CLASSES:
    stem = g.STEMS[cls]
    meta = json.loads((g.LIVE / f'assets/{stem}_sprites.txt').read_text())
    size = (1280, 160 * 8 * len(meta['clips']))
    colour = {p: Image.new('RGBA', size) for p in PARTS}
    depth = {p: Image.new('RGB', size, (255, 255, 0)) for p in PARTS}
    frames, clipped, empty = 0, [], []
    for clip, info in meta['clips'].items():
        for d, facing in enumerate(g.cc.DIRS):
            for k in range(info['n']):
                bare, palette = tb.render(cls, clip, facing, k)
                hat, _ = tb.render(cls, clip, facing, k, hat=True)
                rgba = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] + [0 if n == 0 else 255] for n, c in enumerate(palette)], np.uint8)
                position = (k * 160, (info['row0'] + d) * 160)
                for part, (idx, z) in (('tidekin_body', bare['body']), ('tidekin_body_hat', hat['body']), ('tidekin_tail', bare['tail'])):
                    opaque = idx > 0
                    if opaque[[0, -1], :].any() or opaque[:, [0, -1]].any():
                        clipped.append(f'{part}/{clip}/{facing}/{k}')
                    if not opaque.any() and part != 'tidekin_tail':
                        empty.append(f'{part}/{clip}/{facing}/{k}')
                    encoded = np.full((160, 160), 65535, np.uint16)
                    encoded[opaque] = np.clip(np.round((z[opaque] + 512) * 64), 0, 65534).astype(np.uint16)
                    rgb = np.zeros((160, 160, 3), np.uint8); rgb[..., 0], rgb[..., 1] = encoded >> 8, encoded & 255
                    colour[part].paste(Image.fromarray(rgba[idx], 'RGBA'), position)
                    depth[part].paste(Image.fromarray(rgb, 'RGB'), position)
                frames += 1
    bounds = {'version': 1, 'frames': frames, 'parts': {}}
    for part in PARTS:
        colour[part].save(OUT / f'{stem}_{part}.png', optimize=True)
        depth[part].save(OUT / f'{stem}_{part}_depth.png', optimize=True)
        bounds['parts'][part] = base64.b64encode(sprite_bounds.part_bounds(OUT / f'{stem}_{part}.png', meta)).decode()
    (OUT / f'{stem}_tidekin_bounds.txt').write_text(json.dumps(bounds, separators=(',', ':')) + '\n')
    report[stem] = {'frames': frames, 'clipped': clipped, 'empty': empty}
    print(stem, frames, 'frames; clipped', len(clipped), clipped[:6], 'empty', len(empty), flush=True)
target = OUT.parent / f'export-report{"-female" if g.FEMALE else "-male"}.json'
if ONLY and target.exists():
    report = {**json.loads(target.read_text()), **report}
target.write_text(json.dumps(report, indent=1))
