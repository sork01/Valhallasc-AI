"""After apply.py on staged/assets, for every file: all frames outside the eight death rows are byte-for-pixel the
released ones, every worn piece's death rows changed, and the bounds sidecars match the pictures.
check_atlases.py <stem> ... -> prints one JSON line per stem"""
import base64, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
HERE = Path(__file__).resolve().parent
LIVE = Path('/home/serveperry/webserver/www/Valhalla/current/assets')
NEW = HERE / 'staged' / 'assets'
sys.path.insert(0, str(HERE / 'valhalla'))
for stem in sys.argv[1:]:
    meta = json.loads((NEW / f'{stem}_sprites.txt').read_text())
    bounds = json.loads((NEW / f'{stem}_bounds.txt').read_text())
    top = meta['clips']['die']['row0'] * 160
    out = {'stem': stem, 'parts': 0, 'otherFramesChanged': [], 'deathUnchanged': [], 'boundsWrong': [], 'emptyDeathFrames': []}
    for part, info in meta['parts'].items():
        if info['png'].count('mothkin') or part.startswith(('mothkin', 'tidekin')):
            continue
        out['parts'] += 1
        new = np.asarray(Image.open(NEW / info['png']).convert('RGBA'))
        if part not in ('body', 'body_hat'):
            for key, mode in (('png', 'RGBA'), ('depth', 'RGB')):
                old = np.asarray(Image.open(LIVE / info[key]).convert(mode))
                now = new if key == 'png' else np.asarray(Image.open(NEW / info[key]).convert(mode))
                if not np.array_equal(old[:top], now[:top]):
                    out['otherFramesChanged'].append(part)
                if key == 'png' and np.array_equal(old[top:], now[top:]):
                    out['deathUnchanged'].append(part)
        want = bytearray()
        for clip in meta['clips'].values():
            for d in range(8):
                for i in range(clip['n']):
                    ys, xs = np.nonzero(new[(clip['row0'] + d) * 160:(clip['row0'] + d + 1) * 160, i * 160:(i + 1) * 160, 3])
                    want += bytes((int(xs.min()), int(ys.min()), int(xs.max() - xs.min()) + 1, int(ys.max() - ys.min()) + 1) if len(xs) else (0, 0, 0, 0))
        if base64.b64decode(bounds['parts'][part]) != bytes(want):
            out['boundsWrong'].append(part)
    print(json.dumps(out), flush=True)
