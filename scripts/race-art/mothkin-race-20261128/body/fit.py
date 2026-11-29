"""How much of every worn piece stays visible on the Mothkin body compared with the Human body of the same rig.
Depth-only comparison of every equipment atlas (the compositor's tie rules are not modelled). The die clip is left out:
the Mothkin falls differently from the Human, with its own gear frames, so the two cannot be compared there."""
import json
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from PIL import Image

LIVE = Path('/home/serveperry/webserver/www/Valhalla/current/assets')
OURS = Path(__file__).resolve().parent.parent / 'valhalla' / 'assets'
Image.MAX_IMAGE_PIXELS = None

def load(folder, meta, part):
    P = meta['parts'][part]
    alpha = np.asarray(Image.open(folder / P['png']).convert('RGBA'))[..., 3] > 0
    d = np.asarray(Image.open(folder / P['depth']).convert('RGB'))
    depth = d[..., 0].astype(np.uint16) * 256 + d[..., 1]
    depth[~alpha] = 65535
    stop = meta['clips']['die']['row0'] * 160
    return alpha[:stop], depth[:stop]

def rig(stem):
    meta = json.loads((OURS / f'{stem}_sprites.txt').read_text())
    bodies = {name: load(LIVE, meta, name) for name in ('body', 'body_hat') if name in meta['parts']}
    ours = {name: load(OURS, meta, f'mothkin_{name}') for name in ('body', 'body_hat', 'wings')}
    rows = []
    for part in meta['parts']:
        if part.startswith(('body', 'mothkin_')):
            continue
        slot = part.split('_')[0]
        alpha, depth = load(LIVE, meta, part)
        head = slot == 'head'
        human = bodies.get('body_hat' if head else 'body', bodies['body'])[1]
        moth = ours['body_hat' if head else 'body'][1]
        wings_alpha, wings = ours['wings']
        seen_human = alpha & (depth <= human)
        seen_body = alpha & (depth <= moth)
        # The wings are painted over a worn cloak.
        seen = seen_body & ~wings_alpha if slot == 'cloak' else seen_body & ~(wings_alpha & (wings < depth))
        total = int(seen_human.sum())
        rows.append({'rig': stem, 'part': part, 'slot': slot, 'human': total,
                     'body': int((seen_human & ~seen_body).sum()), 'wings': int((seen_human & seen_body & ~seen).sum()),
                     'gained': int((seen & ~seen_human).sum())})
    print(stem, len(rows), 'parts', flush=True)
    return rows

if __name__ == '__main__':
    stems = [c + g for c in ('assassin', 'mage', 'hunter', 'warrior_layered', 'priest') for g in ('', '_f')]
    with Pool(2) as pool:
        rows = [r for chunk in pool.map(rig, stems, chunksize=1) for r in chunk]
    slots = {}
    for r in rows:
        s = slots.setdefault(r['slot'], {'parts': 0, 'human': 0, 'body': 0, 'wings': 0, 'gained': 0})
        s['parts'] += 1
        for key in ('human', 'body', 'wings', 'gained'):
            s[key] += r[key]
    for name, s in slots.items():
        n = max(1, s['human'])
        print(f"{name:10} parts {s['parts']:4}  hidden by body {100 * s['body'] / n:5.1f}%  by wings {100 * s['wings'] / n:5.1f}%  newly shown {100 * s['gained'] / n:5.1f}%")
    out = Path(__file__).resolve().parent.parent / 'fit-report.json'
    out.write_text(json.dumps({'slots': slots, 'parts': rows}))
    print(out, len(rows))
