"""How much of every worn piece stays visible over the new body compared with the released one (frames outside the
death clip, whose pose is unchanged; the death is covered by the depth rule counted in the body export).
Depth comparison only; the compositor's hair tie rules are not modelled.  fit.py <stem> | fit.py --merge"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
HERE = Path(__file__).resolve().parent
LIVE = Path('/home/serveperry/webserver/www/Valhalla/current/assets')
ART = HERE / 'valhalla' / 'art'
PARTS = HERE / 'fit-parts'
STEMS = [c + g for g in ('', '_f') for c in ('assassin', 'mage', 'hunter', 'warrior_layered', 'priest')]

def load(folder, png, depth, stop):
    alpha = np.asarray(Image.open(folder / png).convert('RGBA'))[:stop, :, 3] > 0
    d = np.asarray(Image.open(folder / depth).convert('RGB'))[:stop]
    z = d[..., 0].astype(np.uint16) * 256 + d[..., 1]
    z[~alpha] = 65535
    return alpha, z

if sys.argv[1] == '--merge':
    rows = [r for stem in STEMS for r in json.loads((PARTS / f'{stem}.json').read_text())]
    slots = {}
    for r in rows:
        s = slots.setdefault(r['slot'], {'parts': 0, 'released': 0, 'hidden': 0, 'gained': 0, 'worstHiddenShare': 0, 'worst': ''})
        s['parts'] += 1
        for key in ('released', 'hidden', 'gained'):
            s[key] += r[key]
        share = r['hidden'] / max(1, r['released'])
        if share > s['worstHiddenShare']:
            s['worstHiddenShare'], s['worst'] = share, f"{r['rig']}/{r['part']}"
    for name, s in slots.items():
        n = max(1, s['released'])
        print(f"{name:10} pieces {s['parts']:4}  hidden by the new body {100 * s['hidden'] / n:5.2f}% (worst {100 * s['worstHiddenShare']:.2f}% {s['worst']})  newly shown {100 * s['gained'] / n:5.2f}%")
    (HERE / 'fit-report.json').write_text(json.dumps({'slots': slots, 'parts': rows}))
    print(len(rows), 'worn atlases compared')
else:
    stem = sys.argv[1]
    meta = json.loads((LIVE / f'{stem}_sprites.txt').read_text())
    stop = meta['clips']['die']['row0'] * 160
    old = {n: load(LIVE, meta['parts'][n]['png'], meta['parts'][n]['depth'], stop) for n in ('body', 'body_hat') if n in meta['parts']}
    new = {n: load(ART, f'{stem}_{n}.png', f'{stem}_{n}_depth.png', stop) for n in ('body', 'body_hat')}
    rows = []
    for part, info in meta['parts'].items():
        if part.startswith('body'):
            continue
        slot = part.split('_')[0]
        alpha, depth = load(LIVE, info['png'], info['depth'], stop)
        hat = slot == 'head'
        was = alpha & (depth <= old.get('body_hat' if hat else 'body', old['body'])[1])
        now = alpha & (depth <= new['body_hat' if hat else 'body'][1])
        rows.append({'rig': stem, 'part': part, 'slot': slot, 'released': int(was.sum()), 'hidden': int((was & ~now).sum()), 'gained': int((now & ~was).sum())})
    PARTS.mkdir(exist_ok=True)
    (PARTS / f'{stem}.json').write_text(json.dumps(rows))
    print(stem, len(rows), 'pieces compared', flush=True)
