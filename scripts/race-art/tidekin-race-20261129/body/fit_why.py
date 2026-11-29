"""What on the Tidekin body covers worn pixels that show on a Human? Breakdown by colour family: python3 fit_why.py [folder]"""
import json, sys
from collections import Counter
from pathlib import Path
import numpy as np
from PIL import Image
import fit

OURS = Path(sys.argv[1]) if len(sys.argv) > 1 else fit.OURS
TIDE = {'fin': ['#1f474c', '#337378', '#4fa39b', '#98d5bf'], 'pearl': ['#77a8a2', '#b2d9cb', '#e1f2e3', '#fbfbe9'], 'deep': ['#08161d', '#102a34', '#1d4a54', '#3a7578']}
total = Counter(); per = Counter(); human_px = Counter()
for stem in [c + g for c in ('assassin', 'mage', 'hunter', 'warrior_layered', 'priest') for g in ('', '_f')]:
    meta = json.loads((fit.OURS / f'{stem}_sprites.txt').read_text())
    human = fit.load(fit.LIVE, meta, 'body')[1]
    ink = fit.load(OURS, meta, 'tidekin_body')[1]
    rows = meta['clips']['die']['row0'] * 160
    colour = np.asarray(Image.open(OURS / meta['parts']['tidekin_body']['png']).convert('RGBA'))[:rows, :, :3].astype(np.int32)
    packed = colour[..., 0] * 65536 + colour[..., 1] * 256 + colour[..., 2]
    families = {**{n: meta['ramps'][n] for n in ('skin', 'hair', 'cloth', 'pants', 'brow', 'iris') if n in meta['ramps']}, **TIDE, 'ink': ['#18182a']}
    # a stride through each slot keeps this quick
    chosen = {}
    for part in meta['parts']:
        slot = part.split('_')[0]
        if slot in ('shoulders', 'weapon', 'armor', 'gloves'):
            chosen.setdefault(slot, []).append(part)
    for slot, parts in chosen.items():
        for part in parts[::9]:
            alpha, depth = fit.load(fit.LIVE, meta, part)
            seen = alpha & (depth <= human); lost = seen & ~(depth <= ink)
            human_px[slot] += int(seen.sum()); total[slot] += int(lost.sum())
            values = packed[lost]
            known = 0
            for name, ramp in families.items():
                n = int(np.isin(values, [int(c[1:], 16) for c in ramp]).sum()); per[slot, name] += n; known += n
            per[slot, 'other'] += len(values) - known
for slot, n in human_px.items():
    print(f'{slot:10} hidden {100 * total[slot] / n:5.1f}%  ' + '  '.join(f'{k[1]} {100 * v / n:.1f}' for k, v in sorted(per.items(), key=lambda kv: -kv[1]) if k[0] == slot and 100 * v / n >= .2))
