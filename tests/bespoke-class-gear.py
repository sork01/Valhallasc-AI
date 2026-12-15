#!/usr/bin/env python3
"""Integrity check for the 1,250 bespoke class equipment & weapon expansion (200 equipments + 50 weapons per class)."""
import hashlib
import json
import os
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'client/assets'
CLASSES = ('warrior', 'mage', 'assassin', 'priest', 'hunter')
KINDS = ('armor', 'headgear', 'shoulders', 'gloves', 'weapon')
STEMS = {'warrior': 'warrior_layered', 'mage': 'mage', 'assassin': 'assassin', 'priest': 'priest', 'hunter': 'hunter'}

items = json.loads((ROOT / 'world/items.txt').read_text())
bespoke = [i for i in items if i.get('class') is not None and (i.get('variant') or '').startswith('bespoke_')]
if os.getenv('MUTATE') == 'count':
    bespoke = bespoke[:-1]
assert len(bespoke) == 1250, f'Expected 1250 bespoke items, got {len(bespoke)}'

# 1. Exact per-class & per-slot counts, levels 1..99, rarities, unique IDs/names/variants
assert len({i['id'] for i in bespoke}) == 1250
assert len({i['name'] for i in bespoke}) == 1250
assert len({(i['kind'], i['variant']) for i in bespoke}) == 1250

for cls in CLASSES:
    cls_items = [i for i in bespoke if i.get('class') == cls]
    weapons = [i for i in cls_items if i['kind'] == 'weapon']
    equips = [i for i in cls_items if i['kind'] != 'weapon']
    assert len(weapons) == 50, (cls, len(weapons))
    assert len(equips) == 200, (cls, len(equips))
    for kind in KINDS:
        slot_items = [i for i in cls_items if i['kind'] == kind]
        assert len(slot_items) == 50, (cls, kind, len(slot_items))
        levels = sorted(i['requiredLevel'] for i in slot_items)
        assert len(set(levels)) == 50 and levels[0] == 1 and levels[-1] == 99, (cls, kind, levels[:3], levels[-3:])
        rarities = {i['rarity'] for i in slot_items}
        assert rarities == {'uncommon', 'rare', 'epic'}, (cls, kind, rarities)
        assert all(not i.get('source') and not i.get('starter') and 'art' not in i and 'tint' not in i for i in slot_items)

# 2. Hand-written Swedish translations present for all 1,250 items
sv = json.loads((ROOT / 'scripts/sv-translations.txt').read_text())
for i in bespoke:
    assert i['name'] in sv and sv[i['name']] and sv[i['name']] != i['name'], f'Missing Swedish for {i["name"]}'

# 3. All 1,250 48x48 inventory icons exist in items.png / items.txt and are 1,250 distinct non-blank pictures
icon_meta = json.loads((ASSETS / 'items.txt').read_text())
at = icon_meta['at']
size = icon_meta['size']
atlas = Image.open(ASSETS / 'items.png').convert('RGBA')
icon_hashes = set()
for i in bespoke:
    assert i['id'] in at, f'Missing icon mapping for {i["id"]}'
    cx, cy = at[i['id']]
    cell = atlas.crop((cx * size, cy * size, (cx + 1) * size, (cy + 1) * size))
    assert cell.getbbox() is not None, f'Blank icon in items.png for {i["id"]}'
    icon_hashes.add(hashlib.sha256(cell.tobytes()).hexdigest())
if os.getenv('MUTATE') == 'icon':
    icon_hashes.pop()
assert len(icon_hashes) == 1250, f'Expected 1250 unique 48x48 icons in items.png, got {len(icon_hashes)}'

# 4. All 10 rigs have worn atlases, depth atlases, bounds, human_die, mothkin_die, and Gnome grips
for cls in CLASSES:
    for suffix in ('', '_f'):
        stem = STEMS[cls] + suffix
        sp = json.loads((ASSETS / f'{stem}_sprites.txt').read_text())
        bd = json.loads((ASSETS / f'{stem}_bounds.txt').read_text())
        hd = json.loads((ASSETS / f'{stem}_human_die.txt').read_text())
        md = json.loads((ASSETS / f'{stem}_mothkin_die.txt').read_text())
        lazy = set(sp.get('lazyParts', []))
        for i in bespoke:
            if i['class'] != cls:
                continue
            slot = 'head' if i['kind'] == 'headgear' else i['kind']
            part = f"{slot}_{i['variant']}"
            assert part in sp['parts'] and part in lazy, (stem, part)
            assert part in bd['parts'], (stem, 'bounds', part)
            assert part in hd['parts'], (stem, 'human_die', part)
            assert part in md['parts'], (stem, 'mothkin_die', part)
            for meta_dict in (sp['parts'][part], hd['parts'][part], md['parts'][part]):
                assert (ASSETS / meta_dict['png']).is_file(), meta_dict['png']
                assert (ASSETS / meta_dict['depth']).is_file(), meta_dict['depth']

        if cls in ('mage', 'priest'):
            gf = json.loads((ASSETS / f'{cls}{suffix}_gnome_fit.txt').read_text())
            expected_hand = 'L' if cls == 'mage' else 'R'
            for tier in range(1, 51):
                assert gf['grip'].get(f'weapon_bespoke_{cls}_{tier:02d}') == expected_hand, (cls, suffix, tier)

print('bespoke class gear: 1,250 items, 1,250 unique icons, 15,000 worn/depth/die atlases, bounds, Gnome grips and Swedish verified')
