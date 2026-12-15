#!/usr/bin/env python3
"""Catalog entries and hand-written Swedish names for the 1,250 bespoke class equipment & weapon expansion.

50 tiers across levels 1..99 per class:
  - 4 armor slots x 50 = 200 non-weapon equipments per class (armor, headgear, shoulders, gloves)
  - 1 weapon slot x 50 = 50 weapons per class
Total: 1,250 unique items, each with dedicated worn art (both bodies + race deaths), a dedicated 48x48 icon,
authoritative level/rarity stat budget, and hand-authored Swedish translation following docs/swedish-glossary.md.
"""
import json
from pathlib import Path
import bespoke_class_shapes as shapes
import gear_levels as gear

ROOT = Path(__file__).resolve().parents[1]

# 50 hand-authored Nordic / Valhalla realm epithets across levels 1..99:
# (English prefix, Swedish 'en' prefix, Swedish 'ett' prefix, Swedish plural prefix)
# Every Swedish form is written by hand with natural agreement (see docs/swedish-glossary.md).
TIER_THEMES = [
    # 01-05: Greenmeadow & Alderhaven (L1..9)
    ('Meadowforged', 'Ängssmidd', 'Ängssmitt', 'Ängssmidda'),
    ('Alderbound', 'Albunden', 'Albundet', 'Albundna'),
    ('Saltbreeze', 'Saltbrisens', 'Saltbrisens', 'Saltbrisens'),
    ('Cloverguard', 'Klövervaktens', 'Klövervaktens', 'Klövervaktens'),
    ('Millstone', 'Kvarnstens', 'Kvarnstens', 'Kvarnstens'),
    # 06-10: Emberfall Crags & Rimeveil (L10..18)
    ('Cindercrest', 'Glödkrönt', 'Glödkrönt', 'Glödkrönta'),
    ('Basaltborn', 'Basaltfödd', 'Basaltfött', 'Basaltfödda'),
    ('Scorchiron', 'Brännjärnets', 'Brännjärnets', 'Brännjärnets'),
    ('Rimeveiled', 'Rimbeslöjad', 'Rimbeslöjat', 'Rimbeslöjade'),
    ('Hoarfrost', 'Rimfrostens', 'Rimfrostens', 'Rimfrostens'),
    # 11-15: Gloamfen, Skaldholm & Undervault (L20..28)
    ('Gloamwoven', 'Skymningsvävd', 'Skymningsvävt', 'Skymningsvävda'),
    ('Peatfire', 'Torveldens', 'Torveldens', 'Torveldens'),
    ('Skaldic', 'Skaldisk', 'Skaldiskt', 'Skaldiska'),
    ('Cryptward', 'Kryptvaktens', 'Kryptvaktens', 'Kryptvaktens'),
    ('Wyrdroot', 'Ödesrotens', 'Ödesrotens', 'Ödesrotens'),
    # 16-20: Wyrdwood, Bifrost & Ran's Deep (L30..38)
    ('Briarbound', 'Törnbunden', 'Törnbundet', 'Törnbundna'),
    ('Gallowsbark', 'Galgbarkens', 'Galgbarkens', 'Galgbarkens'),
    ('Skybridge', 'Himmelsbrons', 'Himmelsbrons', 'Himmelsbrons'),
    ('Rainbowforged', 'Regnbågssmidd', 'Regnbågssmitt', 'Regnbågssmidda'),
    ('Brinewrought', 'Saltvattensmidd', 'Saltvattensmitt', 'Saltvattensmidda'),
    # 21-25: Nacrehold, Astralhollow & Prismwaste (L40..48)
    ('Motherpearl', 'Pärlemorens', 'Pärlemorens', 'Pärlemorens'),
    ('Tidecaller', 'Tidvattenkallarens', 'Tidvattenkallarens', 'Tidvattenkallarens'),
    ('Starhollow', 'Stjärndalens', 'Stjärndalens', 'Stjärndalens'),
    ('Voidglass', 'Tomrumsglasets', 'Tomrumsglasets', 'Tomrumsglasets'),
    ('Mirageforged', 'Hägringssmidd', 'Hägringssmitt', 'Hägringssmidda'),
    # 26-30: Obsidian Orrery & Moonspore Canopy (L50..58)
    ('Sunprism', 'Solprismats', 'Solprismats', 'Solprismats'),
    ('Brassgear', 'Mässingshjulets', 'Mässingshjulets', 'Mässingshjulets'),
    ('Pendulum', 'Pendelns', 'Pendelns', 'Pendelns'),
    ('Sporelit', 'Sporbelyst', 'Sporbelyst', 'Sporbelysta'),
    ('Dewlumen', 'Daggljusets', 'Daggljusets', 'Daggljusets'),
    # 31-35: Asterion, Stormglass & Sunward Vale (L60..68)
    ('Silvercourt', 'Silverhovets', 'Silverhovets', 'Silverhovets'),
    ('Stormglass', 'Stormglasets', 'Stormglasets', 'Stormglasets'),
    ('Breakercrest', 'Bränningskrönt', 'Bränningskrönt', 'Bränningskrönta'),
    ('Goldenvale', 'Gulddalens', 'Gulddalens', 'Gulddalens'),
    ('Hearthwheat', 'Härdvetets', 'Härdvetets', 'Härdvetets'),
    # 36-40: Ribbonwild, Tanglecrown & Veyrroot (L70..78)
    ('Silkparade', 'idenparadens', 'Sidenparadens', 'Sidenparadens'),
    ('Festival', 'Festens', 'Festens', 'Festens'),
    ('Tanglebough', 'Snårkronans', 'Snårkronans', 'Snårkronans'),
    ('Orchidfang', 'Orkidégaddens', 'Orkidégaddens', 'Orkidégaddens'),
    ('Heartbark', 'Hjärtbarkens', 'Hjärtbarkens', 'Hjärtbarkens'),
    # 41-45: Lapis Erg & Frostwake Shelf (L80..88)
    ('Ambervein', 'Bärnstensåderns', 'Bärnstensåderns', 'Bärnstensåderns'),
    ('Lapissand', 'Lapissandens', 'Lapissandens', 'Lapissandens'),
    ('Dunesovereign', 'Dynhärskarens', 'Dynhärskarens', 'Dynhärskarens'),
    ('Frostwake', 'Frostvakens', 'Frostvakens', 'Frostvakens'),
    ('Glacierbell', 'Glaciärklockans', 'Glaciärklockans', 'Glaciärklockans'),
    # 46-50: Cairnspine, Yearwheel & Capstone (L90..99)
    ('Cairncrest', 'Röskrönt', 'Röskrönt', 'Röskrönta'),
    ('Avalanche', 'Lavinens', 'Lavinens', 'Lavinens'),
    ('Condorpeak', 'Kondortoppens', 'Kondortoppens', 'Kondortoppens'),
    ('Yearwheel', 'Årshjulets', 'Årshjulets', 'Årshjulets'),
    ('Valhallan', 'Valhallas', 'Valhallas', 'Valhallas'),
]
# Fix typo in index 35 ('Sidenparadens')
TIER_THEMES[35] = ('Silkparade', 'Sidenparadens', 'Sidenparadens', 'Sidenparadens')
assert len(TIER_THEMES) == 50
assert len({t[0] for t in TIER_THEMES}) == 50

# Hand-authored piece nouns matching the exact 3D structural families in bespoke_class_shapes.py!
# Format: (English noun, Swedish noun, grammatical form: 'en' | 'ett' | 'pl')
ARMOR_NOUNS = {
    'warrior': [
        ('Lamellar Hauberk', 'lamellbrynja', 'en'),
        ('Chevron Breastplate', 'vinkelharnesk', 'ett'),
        ('Crossed War-Harness', 'korssele', 'en'),
        ('Ribbed Cuirass', 'ribbharnesk', 'ett'),
        ('Brigandine Surcoat', 'brigantinsurkot', 'en'),
    ],
    'mage': [
        ('Banded Arcanist Robe', 'bandad arkanistdräkt', 'en'),
        ('Chevron Spellcoat', 'vinklad trollrock', 'en'),
        ('Sash-Bound Vestments', 'bandbunden magikerskrud', 'en'),
        ('Ribbed Astral Coat', 'ribbad astralrock', 'en'),
        ('Split Scholar Mantelrobe', 'delad lärdomsdräkt', 'en'),
    ],
    'assassin': [
        ('Lamellar Shadowjerkin', 'skugglamellväst', 'en'),
        ('Chevron Nightvest', 'vinklad nattväst', 'en'),
        ('Bandolier Stalker Coat', 'rembunden smygrock', 'en'),
        ('Ribbed Viper Corslet', 'ribbat huggormslivstycke', 'ett'),
        ('Split Cutthroat Jacket', 'delad lönnmördarjacka', 'en'),
    ],
    'priest': [
        ('Banded Sanctuary Cassock', 'bandad helgedomskaftan', 'en'),
        ('Chevron Cleric Vestments', 'vinklad klerkskrud', 'en'),
        ('Stole-Crossed Robes', 'stolakorsad prästdräkt', 'en'),
        ('Ribbed Choir Chasuble', 'ribbadaz mässhake', 'en'),
        ('Split Prelate Surplice', 'delad prelatkåpa', 'en'),
    ],
    'hunter': [
        ('Lamellar Ranger Jerkin', 'lamellskogsväst', 'en'),
        ('Chevron Tracker Brigandine', 'vinklat spårarharnesk', 'ett'),
        ('Cross-Strapped Huntcoat', 'korsremmad jaktrock', 'en'),
        ('Ribbed Beastscale Hauberk', 'ribbad vilddjursbrynja', 'en'),
        ('Split Pathfinder Coat', 'delad stigfinnarrock', 'en'),
    ],
}
ARMOR_NOUNS['priest'][3] = ('Ribbed Choir Chasuble', 'ribbad körmässhake', 'en')

HEADGEAR_NOUNS = {
    'warrior': [
        ('Barbute Helm', 'barbuthjälm', 'en'),
        ('Sallet Warhelm', 'salletstridshjälm', 'en'),
        ('Centurion Galea', 'centurionhjälm', 'en'),
        ('Dread Greathelm', 'fruktans tunnhjälm', 'en'),
        ('Jaw-Guarded Battlecrown', 'käkskyddad stridskrona', 'en'),
    ],
    'mage': [
        ('Spire Wizard Hat', 'spetsig trollhatt', 'en'),
        ('Arcane Diadem', 'arkaniskt diadem', 'ett'),
        ('Astrologer Brim-Hat', 'astrologhatt', 'en'),
        ('Mystic Cowl', 'mystikerkåpa', 'en'),
        ('Scholar Mortar-Crown', 'lärdomskrona', 'en'),
    ],
    'assassin': [
        ('Masked Shadowhood', 'maskerad skugghuva', 'en'),
        ('Shinobi Browplate', 'shinobipannplåt', 'en'),
        ('Horned Visor-Cowl', 'behornad visirhuva', 'en'),
        ('Raptor Beak-Hood', 'rovfågelshuva', 'en'),
        ('Trailing Bandana-Wrap', 'fladdrande pannbindel', 'en'),
    ],
    'priest': [
        ('Split Bishop Mitre', 'kluven biskopsmitra', 'en'),
        ('Cathedral Arch-Tiara', 'katedraltiara', 'en'),
        ('Sanctuary Veil-Habit', 'helgedomsslöja', 'en'),
        ('Solar Halo-Circlet', 'solgloriekrona', 'en'),
        ('Reliquary Tower-Cap', 'reliktornmössa', 'en'),
    ],
    'hunter': [
        ('Peaked Ranger Hood', 'spetsig jägarhuva', 'en'),
        ('Tricorn Stalker Hat', 'trekantig spårarhatt', 'en'),
        ('Beastcrest Browhelm', 'vilddjurshjälm', 'en'),
        ('Woodland Cheek-Circlet', 'skogspannband', 'ett'),
        ('Bycocket Plume-Cap', 'fjäderprydd jägarmössa', 'en'),
    ],
}

SHOULDERS_NOUNS = {
    'warrior': [
        ('Fortress Pauldrons', 'fästningsaxelplåtar', 'pl'),
        ('Wingfin Spaulders', 'vingfenade axelskydd', 'pl'),
        ('Cascading Plate-Lames', 'trappställda axelskenor', 'pl'),
        ('Kite-Shield Pauldrons', 'långsköldsaxelplåtar', 'pl'),
        ('Bolstered War-Mantle', 'förstärkta krigsaxlar', 'pl'),
    ],
    'mage': [
        ('Domed Spellguards', 'välvda besvärjaraxlar', 'pl'),
        ('Upwing Arcane Mantle', 'uppvingade arkanaxlar', 'pl'),
        ('Tiered Silk Epaulets', 'skiktade sidenepåletter', 'pl'),
        ('Prism-Plate Shoulders', 'prismaplåtsaxlar', 'pl'),
        ('Draped Scholar Mantle', 'draperade lärdomsaxlar', 'pl'),
    ],
    'assassin': [
        ('Curved Nightguards', 'välvda nattskydd', 'pl'),
        ('Swept Blade-Spaulders', 'svepta klingaxlar', 'pl'),
        ('Lapped Leather Lames', 'överlappande läderaxlar', 'pl'),
        ('Coffin-Cut Shoulderguards', 'kantiga lönnmördaraxlar', 'pl'),
        ('Shadow-Cloaked Epaulets', 'skuggsvepta epåletter', 'pl'),
    ],
    'priest': [
        ('Sanctuary Dome-Mantle', 'välvda helgedomsaxlar', 'pl'),
        ('Seraph-Fin Shoulders', 'seraffenade axelskydd', 'pl'),
        ('Threefold Choir Epaulets', 'trefaldiga körepåletter', 'pl'),
        ('Shrine-Shield Mantle', 'altarsköldsaxlar', 'pl'),
        ('Draped Vestment-Pads', 'draperade skrudaxlar', 'pl'),
    ],
    'hunter': [
        ('Tracker Hide-Pauldrons', 'spårarhudaxlar', 'pl'),
        ('Falcon-Wing Spaulders', 'falkvingeaxlar', 'pl'),
        ('Layered Bark-Lames', 'skiktade barkaxlar', 'pl'),
        ('Escutcheon Huntguards', 'vapensköldsjaktskydd', 'pl'),
        ('Draped Woodland Mantle', 'draperade vildmarksaxlar', 'pl'),
    ],
}

GLOVES_NOUNS = {
    'warrior': [
        ('Bell-Cuff Gauntlets', 'klockkragade stridshandskar', 'pl'),
        ('Pointed Vambrace-Grips', 'spetsiga armskenehandskar', 'pl'),
        ('Double-Ring Platefists', 'dubbelringade pansarnävar', 'pl'),
        ('Scalloped War-Gauntlets', 'uddiga krigshandskar', 'pl'),
        ('Buckler-Cuff Crushers', 'bucklarkragade krosshandskar', 'pl'),
    ],
    'mage': [
        ('Flared Spellcuffs', 'utsvängda trollhandskar', 'pl'),
        ('Tapered Rune-Wraps', 'avsmalnande runhandskar', 'pl'),
        ('Twin-Band Silkgloves', 'dubbelbandade sidenhandskar', 'pl'),
        ('Petal-Cuff Weavegrips', 'kronbladskragade vävhandskar', 'pl'),
        ('Warded Caster-Bracers', 'skyddade magikerhandskar', 'pl'),
    ],
    'assassin': [
        ('Flared Cutthroat Grips', 'utsvängda smyghandskar', 'pl'),
        ('Elbow-Spur Nightgloves', 'armbågssporrade natthandskar', 'pl'),
        ('Ring-Strapped Handwraps', 'ringremmade handlindor', 'pl'),
        ('Layered Viper-Gloves', 'skiktade huggormshandskar', 'pl'),
        ('Parry-Cuff Bracergloves', 'parerkragade dolkhandskar', 'pl'),
    ],
    'priest': [
        ('Bell-Sleeve Benediction Gloves', 'klockärmade välsignelsehandskar', 'pl'),
        ('Pointed Cantor Mitts', 'spetsiga kantorshandskar', 'pl'),
        ('Double-Banded Prayer-Gloves', 'dubbelbandade bönehandskar', 'pl'),
        ('Petal-Trimmed Cleric Grips', 'kronbladskantade klerkhandskar', 'pl'),
        ('Shielded Reliquary Gauntlets', 'sköldade relikhandskar', 'pl'),
    ],
    'hunter': [
        ('Flared Archer Gauntlets', 'utsvängda bågskyttehandskar', 'pl'),
        ('Vambrace Bowgrips', 'armskeneförsedda båggrepp', 'pl'),
        ('Twin-Ringed Falconer Gloves', 'dubbelringade falkenerarhandskar', 'pl'),
        ('Scalloped Stalker Grips', 'uddiga spårarhandskar', 'pl'),
        ('Bracer-Guarded Huntgloves', 'armskyddade jakthandskar', 'pl'),
    ],
}

WEAPON_NOUNS = {
    'warrior': [
        ('Broadsword & Shield', 'bredsvärd och sköld', 'ett'),
        ('Falchion & Targe', 'huggsvärd och rundsköld', 'ett'),
        ('Claymore & Kite', 'slagsvärd och långsköld', 'ett'),
        ('Battleaxe & Buckler', 'stridsyxa och bucklare', 'en'),
        ('Labrys & Pavise', 'dubbelyxa och tornsköld', 'en'),
        ('Warhammer & Shield', 'stridshammare och sköld', 'en'),
        ('Flamberge & Pelta', 'flamberge och månsköld', 'en'),
        ('Khopesh & Scutum', 'kopesh och romarsköld', 'en'),
        ('War-Glaive & Aegis', 'stridsglav och egid', 'en'),
        ('Runeblade & Crest-Shield', 'runklinga och vapensköld', 'en'),
    ],
    'mage': [
        ('Moon-Cradle Staff', 'månvaggestav', 'en'),
        ('Orrery Ring-Staff', 'planetariestav', 'en'),
        ('Trident Focus-Rod', 'treuddsstav', 'en'),
        ('Lantern Crook-Staff', 'lyktkräkla', 'en'),
        ('Seraph Wing-Staff', 'serafvingestav', 'en'),
        ('Reliquary Cage-Staff', 'relikburstav', 'en'),
        ('Twin-Horn Caduceus', 'dubbelhornsstav', 'en'),
        ('Sunwheel Halo-Staff', 'solhjulsstav', 'en'),
        ('Crystal Cluster-Staff', 'kristallklungestav', 'en'),
        ('Hourglass Focus-Staff', 'timglasstav', 'en'),
    ],
    'assassin': [
        ('Stiletto Daggers', 'stilettdolkar', 'pl'),
        ('Kukri Blades', 'kukriklingor', 'pl'),
        ('Reaper Sickles', 'skördeskäror', 'pl'),
        ('Serpent Kris-Daggers', 'ormkrisdolkar', 'pl'),
        ('Punch Katars', 'stötkatarer', 'pl'),
        ('Parrying Sais', 'parersaier', 'pl'),
        ('Ring-Pommel Kunai', 'ringkunai', 'pl'),
        ('Saw-Back Knives', 'sågtandsknivar', 'pl'),
        ('Crescent Moon-Claws', 'månklor', 'pl'),
        ('Split-Fang Daggers', 'kluvna huggtandsdolkar', 'pl'),
    ],
    'priest': [
        ('Flanged War-Mace', 'flänsstridsklubba', 'en'),
        ('Sun-Star Mace', 'solstjärneklubba', 'en'),
        ('Sanctuary Bell-Mace', 'helgedomsklockklubba', 'en'),
        ('Judicator Gavel', 'domarhammare', 'en'),
        ('Shepherd Crozier', 'herdekräkla', 'en'),
        ('Reliquary Cross-Scepter', 'relikkorsspira', 'en'),
        ('Winged Grail-Scepter', 'vingad kalkspira', 'en'),
        ('Morning-Star Mace', 'morgonstjärna', 'en'),
        ('Twin-Crescent Scepter', 'dubbelmånspira', 'en'),
        ('Temple-Pillar Maul', 'tempelpelarklubba', 'en'),
    ],
    'hunter': [
        ('Recurve Horn-Bow', 'rekurvhornbåge', 'en'),
        ('Faceted Greatbow', 'fasetterad långbåge', 'en'),
        ('Cam-Wheel Bow', 'kamhjulsbåge', 'en'),
        ('Stag-Antler Bow', 'hjorthornsbåge', 'en'),
        ('Eagle-Wing Bow', 'örnvingebåge', 'en'),
        ('Reflex Crescent-Bow', 'reflexmånbåge', 'en'),
        ('Twin-Rail Bow', 'dubbelskenebåge', 'en'),
        ('Bone-Rib Bow', 'revbensbåge', 'en'),
        ('Stepped Flatbow', 'trappflatbåge', 'en'),
        ('Star-Crest Bow', 'stjärnsköldsbåge', 'en'),
    ],
}

NOUN_TABLES = {
    'armor': ARMOR_NOUNS,
    'headgear': HEADGEAR_NOUNS,
    'shoulders': SHOULDERS_NOUNS,
    'gloves': GLOVES_NOUNS,
    'weapon': WEAPON_NOUNS,
}


def names_for(cls: str, kind: str, tier: int) -> tuple[str, str]:
    en_pref, sv_en, sv_ett, sv_pl = TIER_THEMES[tier]
    table = NOUN_TABLES[kind][cls]
    fam = tier % len(table)
    en_noun, sv_noun, gram = table[fam]
    sv_pref = {'en': sv_en, 'ett': sv_ett, 'pl': sv_pl}[gram]
    en_name = f'{en_pref} {en_noun}'
    sv_name = f'{sv_pref} {sv_noun}'
    assert 'rust' not in en_name.lower() and 'rust' not in sv_name.lower(), en_name
    return en_name, sv_name


def is_bespoke(item: dict) -> bool:
    v = item.get('variant') or ''
    return item.get('class') is not None and v.startswith('bespoke_')


def build_items() -> tuple[list[dict], dict[str, str]]:
    """Build all 1,250 bespoke catalog items and their {english_name: swedish_name} map."""
    items = []
    translations = {}
    seen_ids = set()
    seen_names = set()
    seen_sv = set()

    for tier, (level, rarity) in enumerate(shapes.TIERS):
        factor = 1.0 if level == 1 else (0.16 * level + 0.8)
        sell = round(gear.SELL_BASE[rarity] * factor)
        for cls in shapes.CLASSES:
            variant = shapes.variant_of(cls, tier)
            for kind in shapes.KINDS:
                item_id = shapes.item_id_of(cls, kind, tier)
                en_name, sv_name = names_for(cls, kind, tier)
                assert item_id not in seen_ids, item_id
                assert en_name not in seen_names, en_name
                assert sv_name not in seen_sv, (en_name, sv_name)
                seen_ids.add(item_id)
                seen_names.add(en_name)
                seen_sv.add(sv_name)

                atk, dfn = gear.budget(kind, cls, rarity, level)
                entry = {
                    'id': item_id,
                    'name': en_name,
                    'kind': kind,
                    'rarity': rarity,
                    'requiredLevel': level,
                    'sell': sell,
                    'attack': atk,
                    'defense': dfn,
                    'class': cls,
                    'variant': variant,
                    'starter': False,
                }
                if bonus := gear.bonus_stats(entry):
                    entry['bonusStats'] = bonus
                items.append(gear.ordered(entry))
                translations[en_name] = sv_name

    assert len(items) == 1250
    return items, translations


def apply(out: list[dict]) -> list[dict]:
    """Idempotently replace/append the 1,250 bespoke items inside a catalog item list."""
    cleaned = [i for i in out if not is_bespoke(i)]
    bespoke, _ = build_items()
    cleaned.extend(bespoke)
    return cleaned


def sync_swedish() -> int:
    """Write the 1,250 hand-authored Swedish item names into scripts/sv-translations.txt."""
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
    """Idempotently append all 1,250 bespoke 48x48 icons to client/assets/items.png, items.txt, and client/itemicons.js."""
    import math
    from PIL import Image
    assets = ROOT / 'client/assets'
    meta_path = assets / 'items.txt'
    meta = json.loads(meta_path.read_text())
    bespoke_items, _ = build_items()
    icon_files = [(it['id'], assets / f"gear_icon_{it['id']}.png") for it in bespoke_items]
    if not all(p.exists() for _, p in icon_files):
        return 0
    bespoke_ids = {it['id'] for it in bespoke_items}
    at = {k: v for k, v in meta['at'].items() if k not in bespoke_ids and not k.startswith('cloak_bespoke_')}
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
        # Clear target cell first so re-runs cleanly replace icons in place.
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
    import bespoke_cloaks
    bespoke_cloaks.append_icons()
    return len(icon_files)


if __name__ == '__main__':
    items, trans = build_items()
    print(f'Built {len(items)} bespoke items ({len(trans)} Swedish names)')
