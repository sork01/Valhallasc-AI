"""Which new body material covers the gear pixels that the released body showed:  diagnose.py rig/part ..."""
import json, sys, collections
from pathlib import Path
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
HERE = Path(__file__).resolve().parent
LIVE = Path('/home/serveperry/webserver/www/Valhalla/current/assets')
ART = HERE / 'valhalla' / 'art'
def load(folder, png, depth, stop):
    rgba = np.asarray(Image.open(folder / png).convert('RGBA'))[:stop]
    d = np.asarray(Image.open(folder / depth).convert('RGB'))[:stop]
    z = d[..., 0].astype(np.int32) * 256 + d[..., 1]
    z[rgba[..., 3] == 0] = 65535
    return rgba, z
for arg in sys.argv[1:]:
    stem, part = arg.split('/')
    meta = json.loads((LIVE / f'{stem}_sprites.txt').read_text())
    stop = meta['clips']['die']['row0'] * 160
    ramps = {tuple(bytes.fromhex(c[1:])): name for name, colours in meta['ramps'].items() for c in colours}
    old_rgba, old_z = load(LIVE, meta['parts']['body']['png'], meta['parts']['body']['depth'], stop)
    new_rgba, new_z = load(ART, f'{stem}_body.png', f'{stem}_body_depth.png', stop)
    rgba, z = load(LIVE, meta['parts'][part]['png'], meta['parts'][part]['depth'], stop)
    lost = (rgba[..., 3] > 0) & (z <= old_z) & ~(z <= new_z)
    kinds = collections.Counter()
    for colour in new_rgba[lost]:
        kinds[ramps.get(tuple(int(v) for v in colour[:3]), 'ink' if tuple(colour[:3]) == (24, 24, 42) else 'other')] += 1
    margin = ((new_z[lost] - z[lost]) / -64)
    print(arg, 'lost', int(lost.sum()), 'of which over released body', int((lost & (old_rgba[..., 3] > 0)).sum()),
          'by new material', dict(kinds.most_common()), 'gear behind the new pixel by (units) median %.1f' % (np.median(-margin) if len(margin) else 0))
