"""The ten new Human body atlases in the game's own layout and file names:  export.py <class> [--female]
Writes ../valhalla/art/<stem>_{body,body_hat}.png + _depth.png and <stem>_body_export.json (bounds, head poses of
the fall, and counts). `body_hat` is new for the men: the client already uses that part under any headgear."""
import base64
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

import gamerig as g
import human_body as hb
import old
import gear
import headgear_poses  # noqa: E402
import sprite_bounds  # noqa: E402
import gear_shapes  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / 'valhalla' / 'art'
OUT.mkdir(parents=True, exist_ok=True)
cls = next(a for a in sys.argv[1:] if a in g.CLASSES)
stem = g.STEMS[cls]
g.maker(cls)      # installs the new death
meta = json.loads((g.LIVE / f'assets/{stem}_sprites.txt').read_text())
size = (1280, 160 * 8 * len(meta['clips']))
PARTS = ('body', 'body_hat')
colour = {p: Image.new('RGBA', size) for p in PARTS}
depth = {p: Image.new('RGB', size, (255, 255, 0)) for p in PARTS}
report = {'stem': stem, 'frames': 0, 'clipped': [], 'empty': [], 'newOutside': 0, 'oldUncovered': 0, 'nearerThanOld': 0}
for clip, info in meta['clips'].items():
    for d, facing in enumerate(g.cc.DIRS):
        for k in range(info['n']):
            for part in PARTS:
                hat = part == 'body_hat'
                reference = old.reference(cls, clip, facing, k, hat and g.FEMALE)
                (index, z), palette = hb.render(cls, clip, facing, k, hat, reference)
                opaque = index > 0
                if opaque[[0, -1], :].any() or opaque[:, [0, -1]].any():
                    report['clipped'].append(f'{part}/{clip}/{facing}/{k}')
                if not opaque.any():
                    report['empty'].append(f'{part}/{clip}/{facing}/{k}')
                was, was_z = reference
                report['newOutside'] += int((opaque & ~was).sum())
                report['oldUncovered'] += int((was & ~opaque).sum())
                encoded = gear.encode(index, z)
                # The fit rule, measured on what is written: never nearer than the released body (1/64 unit rounding).
                report['nearerThanOld'] += int((opaque & was & (z < was_z - 1 / 32)).sum())
                rgb = np.zeros((160, 160, 3), np.uint8)
                rgb[..., 0], rgb[..., 1] = encoded >> 8, encoded & 255
                position = (k * 160, (info['row0'] + d) * 160)
                colour[part].paste(Image.fromarray(gear.rgba_of(palette)[index], 'RGBA'), position)
                depth[part].paste(Image.fromarray(rgb, 'RGB'), position)
            report['frames'] += 1
report['bounds'] = {}
for part in PARTS:
    colour[part].save(OUT / f'{stem}_{part}.png', optimize=True)
    depth[part].save(OUT / f'{stem}_{part}_depth.png', optimize=True)
    report['bounds'][part] = base64.b64encode(sprite_bounds.part_bounds(OUT / f'{stem}_{part}.png', meta)).decode()
heads = {}      # the client rebuilds head art per facing from these, so the new fall needs its own
for direction, facing in enumerate(meta['dirs']):
    for frame in range(meta['clips']['die']['n']):
        _, ink, p, _, xf, _, _ = gear_shapes.pose(cls, 'female' if g.FEMALE else 'male', 'die', facing, frame)
        head = g.cc.head_frame(ink, xf, g.cc.rig.psi_for(facing), p, turn=headgear_poses.TURNS[cls])
        origin = head['H'](0, 0)
        right = head['H'](1, 0) - origin
        heads[f'die/{direction}/{frame}'] = [round(float(v), 5) for v in (*origin, *right, head['front'], head['side'])]
report['headFrames'] = heads
(OUT / f'{stem}_body_export.json').write_text(json.dumps(report))
print(stem, report['frames'], 'frames; clipped', len(report['clipped']), report['clipped'][:6], 'empty', len(report['empty']),
      'nearer than released', report['nearerThanOld'], 'pixels outside released silhouette', report['newOutside'],
      'released pixels now clear', report['oldUncovered'], flush=True)
