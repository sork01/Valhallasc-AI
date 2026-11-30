#!/usr/bin/env python3
"""The twelve mounts' art: every frame present, unclipped, with depth and hard edges; the colour atlas is exactly what the
saved SpriteMaker project draws; the rebirth coat colours are in it; and every run goes forwards.
MUTATE=pixel (one atlas pixel changed) | depth (depth wiped) | gait (a backwards stride) must fail."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import mount_art

MUTATE = os.environ.get('MUTATE')
meta = json.loads((ROOT / 'client/assets/mounts_sprites.txt').read_text())
receipt = json.loads((ROOT / 'scripts/spritemaker-mounts.json').read_text())
assert set(meta['mounts']) == set(mount_art.BUILDERS) == set(receipt) and len(receipt) == 12
NODE = shutil.which('node') or os.path.expanduser('~/.nvm/versions/node/v20.20.2/bin/node')
DRAW = """
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const sm = process.env.SPRITEMAKER_DIR || path.join(os.homedir(), 'webserver/www/spritemaker');
const {normalizeProject} = await import(path.join(sm, 'shared/engine/schema.js'));
const {renderFrame} = await import(path.join(sm, 'shared/engine/renderer.js'));
const p = normalizeProject(JSON.parse(fs.readFileSync(process.argv[1])));
const out = [];
for (const [clip, n] of [['idle', 4], ['run', 8]]) for (const direction of ['S','SW','W','NW','N','NE','E','SE']) for (let k = 0; k < n; k++)
  out.push(Buffer.from(renderFrame(p, {clipId: clip, direction, frameIndex: k, noCache: true}).rgba));
fs.writeFileSync(process.argv[2], Buffer.concat(out));
"""
frames = 0
for name, m in meta['mounts'].items():
    assert m['spritemaker'] == receipt[name]['projectId'] and 'sprites' not in m, name
    colour = np.array(Image.open(ROOT / 'client/assets' / m['png']).convert('RGBA'))
    depth = np.array(Image.open(ROOT / 'client/assets' / m['depth']).convert('RGB')).astype(np.int32)
    if MUTATE == 'pixel':
        y, x = np.argwhere(colour[:, :, 3] > 0)[0]
        colour[y, x, 0] ^= 40
    if MUTATE == 'depth':
        depth[:] = 255
    assert colour.shape == (2560, 1280, 4) and depth.shape == (2560, 1280, 3), name
    assert set(np.unique(colour[:, :, 3])) == {0, 255}, (name, 'soft edges')
    with tempfile.NamedTemporaryFile(suffix='.rgba') as out:
        subprocess.run([NODE, '--input-type=module', '-e', DRAW, str(ROOT / 'scripts/spritemaker-projects' / (m['spritemaker'] + '.json')), out.name], check=True)
        saved = np.frombuffer(Path(out.name).read_bytes(), np.uint8).reshape(96, 160, 160, 4)
    at = 0
    for clip, n in (('idle', 4), ('run', 8)):
        c = m['clips'][clip]
        assert c['n'] == n and len(m['bob'][clip]) == n, (name, clip)
        firsts = []
        for d in range(8):
            hashes = []
            for k in range(n):
                box = (slice((c['row0'] + d) * 160, (c['row0'] + d + 1) * 160), slice(k * 160, (k + 1) * 160))
                cell, z = colour[box], depth[box]
                solid = cell[:, :, 3] > 0
                assert np.array_equal(solid, saved[at, :, :, 3] > 0) and np.array_equal(cell[solid], saved[at][solid]), (name, clip, d, k, 'differs from the SpriteMaker project')
                yy, xx = np.nonzero(solid)
                assert len(xx) > 600 and xx.min() > 0 and xx.max() < 159 and yy.min() > 0 and yy.max() < 159, (name, clip, d, k, 'blank or clipped')
                enc = z[:, :, 0] * 256 + z[:, :, 1]
                assert (enc[solid] < 65535).all() and (enc[~solid] == 65535).all(), (name, clip, d, k, 'depth')
                hashes.append(hashlib.sha256(cell.tobytes()).digest())
                at += 1
                frames += 1
            assert len(set(hashes)) >= (n - 1 if clip == 'run' else 2), (name, clip, d, 'frames repeat')
            firsts.append(hashes[0])
        assert len(set(firsts)) == 8, (name, clip, 'facings repeat')
    # the rebirth tint repaints exactly the four coat colours (client/mountart.js)
    present = {'#%02x%02x%02x' % tuple(v) for v in np.unique(colour[colour[:, :, 3] > 0][:, :3], axis=0)}
    assert len(m['coat']) == 4 and sum(c in present for c in m['coat']) >= 3, (name, 'coat colours', m['coat'])
# Every walking mount's own feet, read from the shapes it is built from (not from a shared stride helper: the bunny has its
# own hop). The mount faces +y: a foot on the ground travels back and a lifted one forwards, over the loop's seam too.
HOOVED = {f'hoof{i}': 'b' for i in range(4)}
FEET = {'horse': HOOVED, 'nightmare': HOOVED, 'reindeer': HOOVED, 'sunwoven': HOOVED, 'roseheart': HOOVED,
        'sabertooth': {f'paw{i}': 'c' for i in range(4)}, 'lizard': {f'foot{i}': 'b' for i in range(4)},
        'raptor': {f'shank{i}': 'b' for i in range(2)},
        'gryphon': {'shank0': 'b', 'shank1': 'b', 'paw2': 'c', 'paw3': 'c'},
        'springtide': {'paw-1': 'c', 'paw1': 'c', 'hfoot-1': 'a', 'hfoot1': 'a'}}
assert set(FEET) == set(mount_art.BUILDERS) - {'rocket', 'seahorse'}
for name, feet in FEET.items():
    built = [mount_art.BUILDERS[name]('run', k, 8)[0] for k in range(8)]
    if MUTATE == 'gait':
        built = built[:1] + built[:0:-1]
    for part, end in feet.items():
        path = np.array([next(getattr(p, end) for p in prims if getattr(p, 'part', None) == part and hasattr(p, end)) for prims in built])
        y, z = path[:, 1], path[:, 2]
        low = z < z.min() + 1.8          # the solved hoof height wobbles a little on the ground; a lifted foot is far higher
        steps = [(y[(k + 1) % 8] - y[k], low[k], low[(k + 1) % 8], k) for k in range(8)]
        planted = [(dy, k) for dy, a, b, k in steps if a and b]
        lifted = [(dy, k) for dy, a, b, k in steps if not a and not b]
        assert planted and lifted, (name, part, 'never planted or never lifted')
        assert all(dy < .1 for dy, _ in planted), (name, part, 'a planted foot slides forwards', [(k, round(float(dy), 1)) for dy, k in planted])
        assert sum(dy for dy, _ in lifted) > 0 and all(dy > -1.5 for dy, _ in lifted), (name, part, 'a lifted foot travels backwards', [(k, round(float(dy), 1)) for dy, k in lifted])
# The bunny's footfall order: the forepaws touch down first after the flight and the hind feet push off last. Each foot
# sliding the right way is not enough; with the pairs the other way round the hop reads as played backwards.
def beats(part, end):
    z = np.array([next(getattr(p, end) for p in prims if getattr(p, 'part', None) == part and hasattr(p, end))[2]
                  for prims in (mount_art.BUILDERS['springtide']('run', k, 8)[0] for k in range(8))])
    if MUTATE == 'gait':
        z = np.concatenate([z[:1], z[:0:-1]])
    air = z > z.min() + 1.8
    off = [k for k in range(8) if air[k] and not air[k - 1]]
    land = [k for k in range(8) if not air[k] and air[k - 1]]
    assert len(off) == len(land) == 1, (part, 'one flight per stride', air.tolist())
    return off[0], land[0]


fore, hind = beats('paw1', 'c'), beats('hfoot1', 'a')
assert 1 <= (hind[1] - fore[1]) % 8 <= 3, ('the forepaws must land first', fore, hind)
assert 1 <= (hind[0] - fore[0]) % 8 <= 3, ('the hind feet must push off last', fore, hind)
print(f'mount-sharp-art: {frames} frames of 12 mounts match their SpriteMaker projects, hard edged, unclipped, with depth; the run goes forwards')
