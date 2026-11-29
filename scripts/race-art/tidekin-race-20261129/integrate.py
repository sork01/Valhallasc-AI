"""Merge both rebuilt races' parts into copies of the live metadata and bounds files (drop-in, not installed).
The result contains the Mothkin parts too, so it can be installed over the Mothkin package without undoing it."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
LIVE = Path('/home/serveperry/webserver/www/Valhalla/current/assets')
OUT = HERE / 'valhalla' / 'assets'
MOTH = HERE.parent / 'mothkin-race-20261128' / 'valhalla' / 'assets'
PARTS = ('mothkin_body', 'mothkin_body_hat', 'mothkin_wings', 'tidekin_body', 'tidekin_body_hat', 'tidekin_tail')
for cls in ('assassin', 'mage', 'hunter', 'warrior_layered', 'priest'):
    for stem in (cls, cls + '_f'):
        text = (LIVE / f'{stem}_sprites.txt').read_text()
        meta = json.loads(text)
        for part in PARTS:
            meta['parts'][part] = {'png': f'{stem}_{part}.png', 'depth': f'{stem}_{part}_depth.png'}
        meta['lazyParts'] = [*meta.get('lazyParts', []), *PARTS]
        (OUT / f'{stem}_sprites.txt').write_text(json.dumps(meta, separators=(',', ':')) + '\n')
        bounds = json.loads((LIVE / f'{stem}_bounds.txt').read_text())
        for source in (MOTH / f'{stem}_mothkin_bounds.txt', OUT / f'{stem}_tidekin_bounds.txt'):
            extra = json.loads(source.read_text())
            assert bounds['frames'] == extra['frames'], stem
            bounds['parts'].update(extra['parts'])
        (OUT / f'{stem}_bounds.txt').write_text(json.dumps(bounds, separators=(',', ':')) + '\n')
        print(stem, 'merged', len(meta['parts']), 'parts')
