"""Quick fit measure from source, without exporting: share of worn pixels a Human shows that the Tidekin body hides.
python3 fit_sample.py [--female]   (idle, walk, attack and hurt samples in eight facings, every 9th worn piece)"""
import json
from collections import Counter
from pathlib import Path
import numpy as np
from PIL import Image
import fit
import tidekin_body as tb      # puts the Mothkin rig loader on the path
import gamerig as g

Image.MAX_IMAGE_PIXELS = None
POSES = [('idle', 0), ('walk', 2), ('walk', 6), ('attack', 4), ('hurt', 1)]
SLOTS = ('armor', 'pants', 'shoulders', 'gloves', 'weapon')
lost, seen_total = Counter(), Counter()
for cls in g.CLASSES:
    stem = g.STEMS[cls]
    meta = json.loads((g.LIVE / f'assets/{stem}_sprites.txt').read_text())
    keys = [(clip, d, k) for clip, k in POSES for d in range(8)]
    def cells(array):
        return np.stack([array[(meta['clips'][c]['row0'] + d) * 160:(meta['clips'][c]['row0'] + d + 1) * 160, k * 160:(k + 1) * 160] for c, d, k in keys])
    human = cells(fit.load(g.LIVE / 'assets', meta, 'body')[1])
    ours = []
    for clip, d, k in keys:
        idx, z = tb.render(cls, clip, g.cc.DIRS[d], k)[0]['body']
        ours.append(np.where(idx > 0, np.clip(np.round((np.where(np.isfinite(z), z, 0) + 512) * 64), 0, 65534), 65535))
    ours = np.stack(ours)
    for slot in SLOTS:
        for part in [p for p in meta['parts'] if p.split('_')[0] == slot][::9]:
            alpha, depth = (cells(a) for a in fit.load(g.LIVE / 'assets', meta, part))
            seen = alpha & (depth <= human)
            seen_total[slot] += int(seen.sum()); lost[slot] += int((seen & ~(depth <= ours)).sum())
print('female' if g.FEMALE else 'male  ', '  '.join(f'{s} {100 * lost[s] / seen_total[s]:.1f}%' for s in SLOTS))
