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
# a planted foot travels back (-y, the mount faces +y) and a lifted one forwards
for k in range(64):
    a, b = k / 64, (k + 1) / 64
    (ya, za), (yb, zb) = mount_art.step(a, 7, 6), mount_art.step(b, 7, 6)
    if MUTATE == 'gait':
        ya, yb = -ya, -yb
    if za == 0 and zb == 0:
        assert yb <= ya + 1e-9, ('planted foot slides forwards', a)
    elif za > 0 and zb > 0:
        assert yb >= ya - 1e-9, ('lifted foot travels backwards', a)
print(f'mount-sharp-art: {frames} frames of 12 mounts match their SpriteMaker projects, hard edged, unclipped, with depth; the run goes forwards')
