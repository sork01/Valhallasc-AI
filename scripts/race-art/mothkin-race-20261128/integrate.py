"""Merge the three Mothkin parts into copies of the live metadata and bounds files (drop-in, not installed)."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
LIVE = Path('/home/serveperry/webserver/www/Valhalla/current/assets')
OUT = HERE / 'valhalla' / 'assets'
PARTS = ('mothkin_body', 'mothkin_body_hat', 'mothkin_wings')
for cls in ('assassin', 'mage', 'hunter', 'warrior_layered', 'priest'):
    for stem in (cls, cls + '_f'):
        text = (LIVE / f'{stem}_sprites.txt').read_text()
        meta = json.loads(text)
        for part in PARTS:
            meta['parts'][part] = {'png': f'{stem}_{part}.png', 'depth': f'{stem}_{part}_depth.png'}
        meta['lazyParts'] = [*meta.get('lazyParts', []), *PARTS]
        (OUT / f'{stem}_sprites.txt').write_text(json.dumps(meta, separators=(',', ':')) + '\n')
        bounds = json.loads((LIVE / f'{stem}_bounds.txt').read_text())
        extra = json.loads((OUT / f'{stem}_mothkin_bounds.txt').read_text())
        assert bounds['frames'] == extra['frames'], stem
        bounds['parts'].update(extra['parts'])
        (OUT / f'{stem}_bounds.txt').write_text(json.dumps(bounds, separators=(',', ':')) + '\n')
        print(stem, 'merged', len(meta['parts']), 'parts')
