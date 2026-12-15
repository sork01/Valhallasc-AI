#!/usr/bin/env python3
"""Integrity check for the 50 bespoke cloaks across levels 1-99 (unique form, shape, colour, icons, 10 rigs, race deaths, Swedish)."""
import hashlib
import json
import os
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'client/assets'
CLASSES = ('warrior', 'mage', 'assassin', 'priest', 'hunter')
STEMS = {'warrior': 'warrior_layered', 'mage': 'mage', 'assassin': 'assassin', 'priest': 'priest', 'hunter': 'hunter'}

items = json.loads((ROOT / 'world/items.txt').read_text())
cloaks = [i for i in items if i.get('kind') == 'cloak' and (i.get('variant') or '').startswith('bespoke_cloak_')]
if os.getenv('MUTATE') == 'count':
    cloaks = cloaks[:-1]
assert len(cloaks) == 50, f'Expected 50 bespoke cloaks, got {len(cloaks)}'

# 1. Exact count, 50 distinct levels 1..99, all 4 ordinary rarities, unique IDs/names/variants
assert len({i['id'] for i in cloaks}) == 50
assert len({i['name'] for i in cloaks}) == 50
assert len({i['variant'] for i in cloaks}) == 50

levels = sorted(i['requiredLevel'] for i in cloaks)
assert len(set(levels)) == 50 and levels[0] == 1 and levels[-1] == 99, (levels[:3], levels[-3:])
rarities = {i['rarity'] for i in cloaks}
assert rarities == {'common', 'uncommon', 'rare', 'epic'}, rarities
for i in cloaks:
    assert i.get('class') is None and not i.get('source') and not i.get('starter')
    assert i['attack'] == 0 and i['defense'] == 0
    assert 'art' not in i and 'tint' not in i
    assert i.get('bonusStats') and all(v > 0 for v in i['bonusStats'].values()), i['id']
    if i['rarity'] in ('common', 'uncommon'):
        assert set(i['bonusStats']) == {'stamina'}, i
    elif i['rarity'] == 'rare':
        assert len(i['bonusStats']) == 1, i
    elif i['rarity'] == 'epic':
        assert len(i['bonusStats']) == 2, i
        if i['requiredLevel'] <= 60:
            assert i['requiredLevel'] % 10 == 0, f'Early epic cloak must sit on multiple of 10: {i["id"]}'

# 2. Hand-written unique Swedish translations present for all 50 cloaks
sv = json.loads((ROOT / 'scripts/sv-translations.txt').read_text())
sv_names = set()
for i in cloaks:
    assert i['name'] in sv and sv[i['name']] and sv[i['name']] != i['name'], f'Missing Swedish for {i["name"]}'
    sv_names.add(sv[i['name']])
assert len(sv_names) == 50, f'Expected 50 unique Swedish cloak names, got {len(sv_names)}'

# 3. All 50 48x48 inventory icons exist in items.png / items.txt with 50 unique pictures AND 50 unique binary silhouettes
icon_meta = json.loads((ASSETS / 'items.txt').read_text())
at = icon_meta['at']
size = icon_meta['size']
atlas = Image.open(ASSETS / 'items.png').convert('RGBA')
icon_hashes = set()
icon_silhouettes = set()
for i in cloaks:
    assert i['id'] in at, f'Missing icon mapping for {i["id"]}'
    cx, cy = at[i['id']]
    cell = atlas.crop((cx * size, cy * size, (cx + 1) * size, (cy + 1) * size))
    arr = np.asarray(cell)
    opaque = int((arr[:, :, 3] > 0).sum())
    assert opaque >= 200, f'Sparse/blank icon in items.png for {i["id"]} ({opaque} px)'
    icon_hashes.add(hashlib.sha256(arr.tobytes()).hexdigest())
    icon_silhouettes.add(hashlib.sha256((arr[:, :, 3] > 0).tobytes()).hexdigest())
if os.getenv('MUTATE') == 'icon':
    icon_hashes.pop()
assert len(icon_hashes) == 50, f'Expected 50 unique 48x48 cloak icons in items.png, got {len(icon_hashes)}'
assert len(icon_silhouettes) == 50, f'Expected 50 unique 48x48 cloak icon silhouettes, got {len(icon_silhouettes)}'

# 4. All 10 rigs have worn atlases, depth atlases, bounds, human_die, mothkin_die, and 50 distinct 3D worn silhouettes
for cls in CLASSES:
    for suffix in ('', '_f'):
        stem = STEMS[cls] + suffix
        sp = json.loads((ASSETS / f'{stem}_sprites.txt').read_text())
        bd = json.loads((ASSETS / f'{stem}_bounds.txt').read_text())
        hd = json.loads((ASSETS / f'{stem}_human_die.txt').read_text())
        md = json.loads((ASSETS / f'{stem}_mothkin_die.txt').read_text())
        lazy = set(sp.get('lazyParts', []))
        back_row_y = (sp['clips']['idle']['row0'] + sp['dirs'].index('N')) * 160
        walk_row_y = (sp['clips']['walk']['row0'] + sp['dirs'].index('SE')) * 160
        worn_silhouettes = set()
        worn_colours = set()
        for i in cloaks:
            part = f"cloak_{i['variant']}"
            assert part in sp['parts'] and part in lazy, (stem, part)
            assert part in bd['parts'], (stem, 'bounds', part)
            assert part in hd['parts'], (stem, 'human_die', part)
            assert part in md['parts'], (stem, 'mothkin_die', part)
            for meta_dict in (sp['parts'][part], hd['parts'][part], md['parts'][part]):
                assert (ASSETS / meta_dict['png']).is_file(), meta_dict['png']
                assert (ASSETS / meta_dict['depth']).is_file(), meta_dict['depth']
            if cls == 'warrior' and suffix == '':
                with Image.open(ASSETS / sp['parts'][part]['png']) as im:
                    f_back = np.asarray(im.crop((0, back_row_y, 160, back_row_y + 160)))
                    f_walk = np.asarray(im.crop((320, walk_row_y, 480, walk_row_y + 160)))
                worn_silhouettes.add(hashlib.sha256((f_back[:, :, 3] > 0).tobytes() + (f_walk[:, :, 3] > 0).tobytes()).hexdigest())
                worn_colours.add(hashlib.sha256(f_back.tobytes()).hexdigest())
        if cls == 'warrior' and suffix == '':
            assert len(worn_silhouettes) == 50, f'Expected 50 unique worn 3D cloak silhouettes, got {len(worn_silhouettes)}'
            assert len(worn_colours) == 50, f'Expected 50 unique worn cloak renderings, got {len(worn_colours)}'

print('bespoke cloaks: 50 items (L1-99, 4 rarities), 50 unique icons & silhouettes, 3,000 worn/depth/die atlases, bounds and Swedish verified')
