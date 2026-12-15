#!/usr/bin/env python3
"""Catalog entries, stat budgets, hand-written Swedish names, and icon wiring for the 50 bespoke cloaks (L1-99).

All 50 cloaks are class-neutral (`"class": None`, `kind: "cloak"`, `attack: 0`, `defense: 0`),
spanning 50 distinct required levels from 1 to 99 across all four ordinary drop rarities
(`common`, `uncommon`, `rare`, `epic`), each with its own dedicated 3D worn art (`bespoke_cloak_01..50`)
and dedicated 48x48 inventory icon (`gear_icon_cloak_bespoke_01..50.png`).
"""
import json
from pathlib import Path
import bespoke_cloak_shapes as shapes
import gear_levels as gear

ROOT = Path(__file__).resolve().parents[1]

# 50 hand-authored (English, Swedish) cloak names paired 1-to-1 with each tier's
# level, realm theme, colour palette, cut archetype (0..9), and upper collar construction (0..4).
CLOAK_NAMES = [
    # 01-10: Stand-Collar Series (L1..18)
    ('Russetspun Swallowtail Cloak', 'Rödbrun svalstjärtsmantel'),
    ('Alderleaf Bell-Cloak', 'Albladens klockmantel'),
    ('Saltcrest Duelist Half-Cape', 'Saltkrönt duellanthalvmantel'),
    ('Hearthash Batwing Cloak', 'Härdaskans fladdermusmantel'),
    ('Clovercourt Tiered Greatcloak', 'Klöverhovets skiktade stormantel'),
    ('Cinderwing Pinion Cloak', 'Glödvingens fjädermantel'),
    ('Basaltweave Pennant Cloak', 'Basaltvävd vimpelmantel'),
    ('Scorchwall Battlement Cloak', 'Brännmurens bröstvärnsmantel'),
    ('Rimebreeze Pelerine Cape', 'Rimbrisens pelerinmantel'),
    ('Hoarstar Train-Mantle', 'Rimstjärnans släpmantel'),
    # 11-20: Draped Cowl-Hood Series (L20..38)
    ('Gloamcowl Swallowtail Cloak', 'Skymningshuvans svalstjärtsmantel'),
    ('Peatmoss Scalloped Cloak', 'Torvmossans uddmantel'),
    ('Skaldverse Duelist Half-Cape', 'Skaldeversens duellanthalvmantel'),
    ('Cryptshade Batwing Cloak', 'Kryptskuggans fladdermusmantel'),
    ('Briarhood Tiered Greatcloak', 'Törnhuvans skiktade stormantel'),
    ('Prismplume Pinion Cloak', 'Prismafjäderns vingemantel'),
    ('Barkspun Pennant Cloak', 'Barkspunnen vimpelmantel'),
    ('Cloudspan Battlement Cloak', 'Molnspannets bröstvärnsmantel'),
    ('Kelpdrift Pelerine Cape', 'Tångdriftens pelerinmantel'),
    ('Currentveil Train-Mantle', 'Strömslöjans släpmantel'),
    # 21-30: Jarl Shoulder-Bolster Series (L40..58)
    ('Nacrecrest Swallowtail Cloak', 'Pärlemorkrönt svalstjärtsmantel'),
    ('Driftlinen Scalloped Cloak', 'Drivlinnets uddmantel'),
    ('Trencharc Duelist Half-Cape', 'Djupgravens duellanthalvmantel'),
    ('Starhollow Batwing Cloak', 'Stjärndalens fladdermusmantel'),
    ('Miragepelt Tiered Greatcloak', 'Hägringspälsens skiktade stormantel'),
    ('Solarpinion Plume-Cloak', 'Solfjäderns praktmantel'),
    ('Gearspun Pennant Cloak', 'Kuggspunnen vimpelmantel'),
    ('Chimeguard Battlement Cloak', 'Klockvaktens bröstvärnsmantel'),
    ('Sporeglow Pelerine Cape', 'Sporglödens pelerinmantel'),
    ('Lumenmist Train-Mantle', 'Ljusdimmans släpmantel'),
    # 31-40: Heraldic Wing-Epaulet Series (L60..78)
    ('Mooncourt Swallowtail Cloak', 'Månhovets svalstjärtsmantel'),
    ('Shalegale Scalloped Cloak', 'Skifferblåstens uddmantel'),
    ('Surfrider Duelist Half-Cape', 'Bränningsryttarens duellanthalvmantel'),
    ('Sunsovereign Batwing Cloak', 'Solhärskarens fladdermusmantel'),
    ('Goldensheaf Tiered Greatcloak', 'Guldkärvens skiktade stormantel'),
    ('Carnival Pinion-Plume Cloak', 'Karnevalens fjädervingemantel'),
    ('Bannerdance Pennant Cloak', 'Fanedansens vimpelmantel'),
    ('Boughwall Battlement Cloak', 'Grenvallens bröstvärnsmantel'),
    ('Viperbloom Pelerine Cape', 'Ormblommans pelerinmantel'),
    ('Rootcrown Train-Mantle', 'Rotkronans släpmantel'),
    # 41-50: Gilded Dorsal Halo-Arch Series (L80..99)
    ('Amberhalo Swallowtail Cloak', 'Bärnstensglorians svalstjärtsmantel'),
    ('Lapisdune Scalloped Cloak', 'Lapisdynens uddmantel'),
    ('Sirocco Duelist Half-Cape', 'Ökenvindens duellanthalvmantel'),
    ('Auroraspire Batwing Cloak', 'Norrskensspirans fladdermusmantel'),
    ('Rimebell Tiered Greatcloak', 'Rimklockans skiktade stormantel'),
    ('Stormpinion Plume-Cloak', 'Stormvingens fjädermantel'),
    ('Snowcrest Pennant Cloak', 'Snökrönt vimpelmantel'),
    ('Highcairn Battlement Cloak', 'Högrösets bröstvärnsmantel'),
    ('Yearhalo Pelerine Cape', 'Årsglorians pelerinmantel'),
    ('Allfather Sunburst Mantle', 'Allfaderns solfjädersmantel'),
]
assert len(CLOAK_NAMES) == 50
assert len({en for en, _ in CLOAK_NAMES}) == 50
assert len({sv for _, sv in CLOAK_NAMES}) == 50


def is_bespoke_cloak(item: dict) -> bool:
    v = item.get('variant') or ''
    return item.get('kind') == 'cloak' and v.startswith('bespoke_cloak_')


def build_items() -> tuple[list[dict], dict[str, str]]:
    """Build all 50 bespoke cloak catalog entries and their {english_name: swedish_name} map."""
    items = []
    translations = {}
    for tier, (level, rarity) in enumerate(shapes.TIERS):
        item_id = shapes.item_id_of(tier)
        variant = shapes.variant_of(tier)
        en_name, sv_name = CLOAK_NAMES[tier]
        assert 'rust' not in en_name.lower() and 'rust' not in sv_name.lower(), en_name

        factor = 1.0 if level == 1 else (0.16 * level + 0.8)
        sell = round(gear.SELL_BASE[rarity] * factor)

        entry = {
            'id': item_id,
            'name': en_name,
            'kind': 'cloak',
            'rarity': rarity,
            'requiredLevel': level,
            'sell': sell,
            'attack': 0,
            'defense': 0,
            'class': None,
            'variant': variant,
            'starter': False,
        }
        if rarity in ('common', 'uncommon'):
            tier_idx = 0 if rarity == 'common' else 1
            step = 99 if level == 99 else max(5, (level // 5) * 5)
            amount = 114 if step == 99 else gear.ATTRIBUTE_BONUS[step]
            entry['bonusStats'] = {'stamina': max(1, round(amount / (gear.TIER_STEP ** (2 - tier_idx))))}
        else:
            bonus = gear.bonus_stats(entry)
            if level == 99:
                bonus = {stat: 114 for stat in bonus}
            entry['bonusStats'] = bonus

        items.append(gear.ordered(entry))
        translations[en_name] = sv_name

    assert len(items) == 50
    return items, translations


def apply(out: list[dict]) -> list[dict]:
    """Idempotently replace/append the 50 bespoke cloaks inside a catalog item list."""
    cleaned = [i for i in out if not is_bespoke_cloak(i)]
    cloaks, _ = build_items()
    cleaned.extend(cloaks)
    return cleaned


def sync_swedish() -> int:
    """Write the 50 hand-authored Swedish cloak names into scripts/sv-translations.txt."""
    _, translations = build_items()
    sv_path = ROOT / 'scripts/sv-translations.txt'
    sv = json.loads(sv_path.read_text())
    added = 0
    for en, sv_val in translations.items():
        if sv.get(en) != sv_val:
            sv[en] = sv_val
            added += 1
    sv_path.write_text(json.dumps(sv, indent=2, ensure_ascii=False) + '\n')
    return added


def append_icons() -> int:
    """Idempotently append all 50 bespoke 48x48 cloak icons to client/assets/items.png, items.txt, and client/itemicons.js."""
    import math
    from PIL import Image
    assets = ROOT / 'client/assets'
    meta_path = assets / 'items.txt'
    meta = json.loads(meta_path.read_text())
    cloak_items, _ = build_items()
    icon_files = [(it['id'], assets / f"gear_icon_{it['id']}.png") for it in cloak_items]
    if not all(p.exists() for _, p in icon_files):
        return 0
    cloak_ids = {it['id'] for it in cloak_items}
    at = {k: v for k, v in meta['at'].items() if k not in cloak_ids}
    size = meta['size']
    cols = meta['cols']
    start = max((y * cols + x for x, y in at.values()), default=-1) + 1
    rows = math.ceil((start + len(icon_files)) / cols)
    base_im = Image.open(assets / 'items.png').convert('RGBA')
    crop_h = min(base_im.height, rows * size)
    picture = Image.new('RGBA', (cols * size, rows * size), (0, 0, 0, 0))
    picture.paste(base_im.crop((0, 0, cols * size, crop_h)), (0, 0))
    for n, (item_id, icon_path) in enumerate(icon_files, start):
        cell = [n % cols, n // cols]
        picture.paste((0, 0, 0, 0), (cell[0] * size, cell[1] * size, (cell[0] + 1) * size, (cell[1] + 1) * size))
        icon = Image.open(icon_path).convert('RGBA')
        picture.paste(icon, (cell[0] * size, cell[1] * size))
        at[item_id] = cell
    meta.update(rows=rows, at=at)
    picture.save(assets / 'items.png', compress_level=6)
    meta_path.write_text(json.dumps(meta, indent=1) + '\n')
    (ROOT / 'client/itemicons.js').write_text(
        "'use strict';\nwindow.ITEM_ICONS = "
        + json.dumps(dict(size=size, cols=cols, rows=rows, at=at), separators=(',', ':'))
        + ';\n'
    )
    return len(icon_files)


if __name__ == '__main__':
    items, trans = build_items()
    print(f'Built {len(items)} bespoke cloaks ({len(trans)} Swedish names)')
