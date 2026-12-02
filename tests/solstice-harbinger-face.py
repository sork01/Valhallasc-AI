#!/usr/bin/env python3
"""Check the pale mask, glowing eyes, mouth and shaded dusk robe in exported Harbinger art."""
import json
import os
import sys
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import kindframe

SNOW = ['#2a3460', '#5c6c9e', '#9aa8d0', '#d2dcf2', '#f0f5ff', '#ffffff']
DUSK_ROBE = ['#241058', '#44208c', '#6a3cc0', '#9a6ee6']
EYE_GLOW = ['#6a28d8', '#ffc83c']
EYE_SHUT = ['#0a0e1a']
MOUTH = ['#2a0820']

meta = json.loads((ROOT / 'client/assets/cathedral.txt').read_text())
w, h, _, _ = kindframe.frame_of(meta, 'solstice_harbinger')
atlas = Image.open(os.environ.get('MUTATE_FACE_PNG', ROOT / 'client/assets/cathedral_solstice_harbinger.png')).convert('RGBA')


def mask(im, colors):
    rgb = np.array([list(bytes.fromhex(c[1:])) for c in colors])
    return (im[:, :, None, :3] == rgb).all(-1).any(-1) & (im[:, :, 3] > 0)


checks = 0
for clip in ('idle', 'walk', 'attack', 'hurt'):
    spec = meta['clips'][clip]
    for n in range(spec['n']):
        if clip == 'hurt' and n == 0:
            continue  # White hit flash deliberately conceals all materials.
        im = np.array(atlas.crop((n * w, spec['row'] * h, (n + 1) * w, (spec['row'] + 1) * h)))
        face_mask = mask(im[22:66, 72:114], SNOW).sum()
        assert face_mask >= 80, (clip, n, f'pale mask visible in hood ({face_mask} px)')
        if (clip, n) == ('idle', 3):
            shut = mask(im[28:58, 72:112], EYE_SHUT).sum()
            assert shut >= 20, (clip, n, f'shut blink eyes ({shut} px)')
        else:
            eyes = mask(im[26:60, 72:114], EYE_GLOW).sum()
            assert eyes >= 15, (clip, n, f'glowing eyes visible ({eyes} px)')
        mouth = mask(im[42:68, 74:112], MOUTH).sum()
        assert mouth >= 6, (clip, n, f'readable mouth below the eyes ({mouth} px)')
        robe = np.array([mask(im, [c]).sum() for c in DUSK_ROBE])
        assert robe.min() >= 200 and robe.max() / robe.sum() < 0.65, (
            clip, n, f'robe has substantial shadows, midtones and highlights ({robe.tolist()})'
        )
        checks += 4

print(f'Harbinger face/mask/robe: {checks} checks across 25 living poses')
