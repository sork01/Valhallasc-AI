#!/usr/bin/env python3
"""Give the helpers of the boss mechanics art: an enemy entry with `artFrom` borrows the sprite of another kind.

The helpers (a Bound Singer, a Reliquary Pearl, a Worldseed Seed, a Bloom Treant, Cinder, an Amber Cocoon) are catalog enemies
with `add: true` and `artFrom: <kind>`. Until they get PixelFlow sprites of their own, this adds each to the shared atlas
`client/assets/cathedral.txt` with the sprite id and label height of the kind it borrows from. Run it after any
`make_*_sprites.py export` (which rewrites the atlas), then reload the client. Safe to run twice.
"""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kindframe

ROOT = Path(__file__).resolve().parents[1]
ATLAS = ROOT / 'client/assets/cathedral.txt'
CATALOGS = ['empty-seat-enemies', 'raid_key', 'cathedral', 'seed_vault', 'solar_crucible', 'amber_archive']


def main():
    atlas = json.loads(ATLAS.read_text())
    borrowed = 0
    for name in CATALOGS:
        for enemy in json.loads((ROOT / f'world/{name}.txt').read_text()):
            source = enemy.get('artFrom')
            if not source:
                continue
            # Independently authored SpriteMaker art keeps its own atlas and measured top.
            if enemy['kind'] in atlas.get('spritemakerProjects', {}):
                continue
            assert source in atlas['sprites'], (enemy['kind'], 'borrows from a kind with no sprite', source)
            if enemy['kind'] not in atlas['kinds']:
                atlas['kinds'].append(enemy['kind'])
            atlas['sprites'][enemy['kind']] = atlas['sprites'][source]
            atlas['tops'][enemy['kind']] = atlas['tops'][source]
            kindframe.set_kind_frame(atlas, enemy['kind'], *kindframe.frame_of(atlas, source))      # the alias draws the borrowed atlas, so it needs the borrowed frame size
            borrowed += 1
    ATLAS.write_text(json.dumps(atlas, indent=2, ensure_ascii=False) + '\n')   # same bytes as the SpriteMaker exporter writes
    print(f'{borrowed} helpers borrow art')


if __name__ == '__main__':
    main()
