#!/usr/bin/env python3
"""Install the drawn Human, Mothkin, Tidekin and Gnome characters from the SpriteMaker exports into client/assets.

    python3 scripts/install_race_art.py [--exports DIR] [--check]

Only race files are written (bodies, each worn piece's death atlas for the Human and Mothkin falls, and the Gnome's fit
tables); the released class bodies and worn atlases are not touched. The Gnome has no equipment art of its own. The ten <stem>_sprites.txt and _bounds.txt gain the race bodies' entries.
The compositor change that draws them is client/magesprite.js (docs/race-characters.md). --check writes nothing and
fails if an installed file differs from its source.
"""
import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'client' / 'assets'
EXPORTS = Path(sys.argv[sys.argv.index('--exports') + 1] if '--exports' in sys.argv
               else '/home/serveperry/webserver/www/spritemaker/data/exports')
HUMAN = EXPORTS / 'human-race-20261129' / 'valhalla'
GNOME = EXPORTS / 'gnome-gear-20261129' / 'game'      # export_gnome.py
PACKAGES = (EXPORTS / 'mothkin-race-20261128' / 'mothkin-valhalla-prepared.zip',
            EXPORTS / 'tidekin-race-20261129' / 'tidekin-valhalla-prepared.zip')      # Tidekin last: it lists both races
STEMS = [c + g for g in ('', '_f') for c in ('assassin', 'mage', 'hunter', 'warrior_layered', 'priest')]


def wanted():
    """{file name in client/assets: bytes} for everything this install owns."""
    files = {}
    for package in PACKAGES:
        with zipfile.ZipFile(package) as z:
            for name in z.namelist():
                if name.startswith('assets/') and not name.endswith('/'):
                    files[name[len('assets/'):]] = z.read(name)
    for stem in STEMS:
        for part in ('body', 'body_hat'):
            for tail in ('', '_depth'):
                files[f'{stem}_human_{part}{tail}.png'] = (HUMAN / 'art' / f'{stem}_{part}{tail}.png').read_bytes()
        listing = (HUMAN / 'die' / f'{stem}_human_die.txt').read_bytes()
        files[f'{stem}_human_die.txt'] = listing
        for info in json.loads(listing)['parts'].values():
            for key in ('png', 'depth'):
                files[info[key]] = (HUMAN / 'die' / info[key]).read_bytes()
        meta = json.loads(files[f'{stem}_sprites.txt'])
        bounds = json.loads(files[f'{stem}_bounds.txt'])
        export = json.loads((HUMAN / 'art' / f'{stem}_body_export.json').read_text())
        for part in ('body', 'body_hat'):
            name = f'human_{part}'
            meta['parts'][name] = {'png': f'{stem}_{name}.png', 'depth': f'{stem}_{name}_depth.png'}
            meta['lazyParts'] = [*[p for p in meta['lazyParts'] if p != name], name]
            bounds['parts'][name] = export['bounds'][part]
        gnome = json.loads((GNOME / f'{stem}_gnome_bounds.json').read_text())
        files[f'{stem}_gnome_fit.txt'] = (GNOME / f'{stem}_gnome_fit.txt').read_bytes()
        for part in ('body', 'body_hat'):
            name = f'gnome_{part}'
            for tail in ('', '_depth'):
                files[f'{stem}_{name}{tail}.png'] = (GNOME / f'{stem}_{name}{tail}.png').read_bytes()
            meta['parts'][name] = {'png': f'{stem}_{name}.png', 'depth': f'{stem}_{name}_depth.png'}
            meta['lazyParts'] = [*[p for p in meta['lazyParts'] if p != name], name]
            bounds['parts'][name] = gnome[name]
        files[f'{stem}_sprites.txt'] = (json.dumps(meta, separators=(',', ':')) + '\n').encode()
        files[f'{stem}_bounds.txt'] = (json.dumps(bounds, separators=(',', ':')) + '\n').encode()
    return files


def main():
    files = wanted()
    metadata = {f'{stem}_{kind}.txt' for stem in STEMS for kind in ('sprites', 'bounds')}
    if '--check' in sys.argv:
        wrong = [n for n, data in files.items() if not (ASSETS / n).exists() or (n not in metadata and (ASSETS / n).read_bytes() != data)]
        print(len(files), 'race files checked;', len(wrong), 'missing or different', wrong[:5])
        return 1 if wrong else 0
    changed = [n for n, data in files.items() if (ASSETS / n).exists() and (ASSETS / n).read_bytes() != data and n not in metadata]
    assert not changed or '--update' in sys.argv, ('refusing to replace existing art (--update after an intended change)', changed[:5])
    # The metadata may only gain entries: every released part, bound and field stays as it is.
    for name in metadata:
        before, after = json.loads((ASSETS / name).read_text()), json.loads(files[name])
        for key, value in before.items():
            if key == 'parts':
                assert all(after[key].get(k) == v for k, v in value.items()), (name, key)
            elif key == 'lazyParts':
                assert set(value) <= set(after[key]), (name, key)
            else:
                assert after[key] == value, (name, key)
    new = 0
    for name, data in files.items():
        target = ASSETS / name
        new += not target.exists()
        temp = target.with_name(target.name + '.tmp')
        temp.write_bytes(data)
        temp.chmod(0o644)
        temp.replace(target)
    print(len(files), 'files installed,', new, 'new,', round(sum(map(len, files.values())) / 1e6), 'MB')
    return 0


if __name__ == '__main__':
    sys.exit(main())
