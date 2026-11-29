"""valhalla/manifest.json: every picture apply.py will change, with the released file's checksum."""
import hashlib, json
from pathlib import Path
HERE = Path(__file__).resolve().parent
LIVE = Path('/home/serveperry/webserver/www/Valhalla/current/assets')
files = {}
for cls in ('assassin', 'mage', 'hunter', 'warrior_layered', 'priest'):
    for stem in (cls, cls + '_f'):
        meta = json.loads((LIVE / f'{stem}_sprites.txt').read_text())
        die = json.loads((HERE / 'valhalla' / 'die' / f'{stem}_human_die.txt').read_text())
        worn = {p for p in meta['parts'] if p not in ('body', 'body_hat')}
        assert worn == set(die['parts']), (stem, worn ^ set(die['parts']))
        names = [meta['parts'][p][k] for p in worn for k in ('png', 'depth')]
        names += [f'{stem}_{p}{k}.png' for p in ('body', 'body_hat') for k in ('', '_depth')]
        for name in names:
            path = LIVE / name
            files[name] = {'released': hashlib.sha256(path.read_bytes()).hexdigest() if path.exists() else None}
(HERE / 'valhalla' / 'manifest.json').write_text(json.dumps({'release': LIVE.resolve().parent.name, 'files': files}, separators=(',', ':')) + '\n')
print(len(files), 'pictures listed;', sum(v['released'] is None for v in files.values()), 'are new files')
