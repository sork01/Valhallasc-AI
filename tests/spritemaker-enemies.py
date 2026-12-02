#!/usr/bin/env python3
"""Installed SpriteMaker contracts, legacy routing, shared manifests and alias safety."""
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from unittest.mock import patch
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
entries = json.loads((ROOT / 'scripts/spritemaker-enemies.json').read_text())['entries']
assert len(entries) == 313 and len({e['project'] for e in entries}) == 310
assert len({e['kind'] for e in entries}) == len(entries)
corrected = {e['project'] for e in json.loads(subprocess.check_output(['git', 'show', '795127cb:scripts/spritemaker-enemies.json'], cwd=ROOT))['entries']}
assert len(corrected) == 35
for e in entries:
    raw = (ROOT / 'scripts/spritemaker-projects' / (e['project'] + '.json')).read_bytes()
    assert hashlib.sha256(raw).hexdigest() == e['projectSha256']
    p = json.loads(raw)
    assert p['id'] == e['project'] and p['updatedAt'] == e['updatedAt']
    assert p['canvas']['directions'] == ['E']
    meta = json.loads((ROOT / 'client/assets' / (e['bank'] + '.txt')).read_text())
    old = json.loads(subprocess.check_output(['git', 'show', '83a697bc:client/assets/' + e['bank'] + '.txt'], cwd=ROOT))
    assert (meta['frame'], meta['anchor'], meta['clips'], meta['kinds']) == (old['frame'], old['anchor'], old['clips'], old['kinds'])
    profile = meta.get('kindFrames', {}).get(e['kind'], meta)
    assert profile['frame'] == e['frame'] and profile['anchor'] == e['anchor']
    assert meta['sprites'][e['kind']] == e['project']
    assert meta['spritemakerProjects'][e['kind']]['variant'] == e['variant']
    for key in ('tops', 'sprites', 'kindFrames', 'atlases'):
        changed = {x['kind'] for x in entries if x['bank'] == e['bank']}
        # kinds that draw a pinned kind's atlas (the Empty Seat shades of Kettil and Eldmarr) follow its source and health bar
        changed |= {x['kind'] for name in ('empty-seat-enemies', 'raid_key') for x in json.loads((ROOT / f'world/{name}.txt').read_text()) if x.get('artFrom') in changed}
        assert {k: v for k, v in meta.get(key, {}).items() if k not in changed} == {k: v for k, v in old.get(key, {}).items() if k not in changed}, (e['bank'], key, 'unrelated entries')
    png = ROOT / 'client/assets' / e['atlas']
    assert hashlib.sha256(png.read_bytes()).hexdigest() == e['atlasSha256']
    atlas = Image.open(png).convert('RGBA')
    w, h = e['frame']; assert atlas.size == (8*w, 5*h)
    if e.get('walkCycle'):
        assert meta['walkCycles'][e['kind']] is True
    # Only the first import has an earlier SpriteMaker sheet to compare its non-walk rows with.
    if e.get('walkCycle') and e['project'] in corrected:
        original = Image.open(io.BytesIO(subprocess.check_output(
            ['git', 'show', '795127cb:client/assets/' + e['atlas']], cwd=ROOT))).convert('RGBA')
        for row in (0, 2, 3, 4):
            box = (0, row*h, 8*w, (row+1)*h)
            assert atlas.crop(box).tobytes() == original.crop(box).tobytes(), (e['kind'], 'non-walk artwork changed')
    if e.get('walkCycle'):
        if e['kind'] not in ('wisp', 'wraith', 'ashwing', 'orchardqueen', 'whitewail', 'choir', 'angler', 'siren', 'ghostmaw', 'skyray', 'voidmoth', 'orbitseer', 'barrow_spinner', 'span_caster', 'keel_lantern', 'choirsinger', 'starseraph', 'silkwing', 'lanternwraith', 'ew_glasswing', 'stormgull', 'glassray', 'maelstromheart', 'dew_moth', 'lumen_eel', 'moonwell_echo', 'glassharrier', 'sunshard', 'slateraven', 'stormcondor', 'auroramanta', 'balloonbeetle', 'rainseraph', 'sunwheel', 'firephoenix', 'lanternowl', 'canopyglider', 'lanternhornet', 'lanternqueen', 'eye_drifter', 'eye_unblinking', 'elder_moth', 'seed_mote', 'seed_amberwing', 'rain_crown_droplet', 'rain_crown_sibyl', 'rain_crown_sovereign', 'astro_starling', 'astro_axis', 'bloom_spore', 'bloom_moth', 'bloom_mirror', 'bloom_heart', 'solar_sunmoth', 'solar_heart', 'thunder_spark', 'thunder_ray', 'thunder_heart', 'null_coil', 'null_conductor', 'amber_page', 'amber_moth', 'amber_chronicle', 'amber_memory', 'solstice_flurry', 'solstice_harbinger', 'solstice_heart', 'cf_caster', 'pavilion_inkmoth'):   # three swim; the Skyray, the Void Moth, the Orbit Seer, the Spindle Shade, the Refractor, the Bilge Lantern, the Bound Singer, the Tide Seraph, the Silkwing, the Lantern Wraith, the Glasswing, the Stormgull, the Glassray, the Maelstrom Heart, the Dew Moth, the Lumen Eel, the Moonwell Echo, the Glass Harrier, the Sunshard, the Slate Raven, the Storm Condor, the Aurora Manta, the Balloon Beetle and the Canopy Glider, the Silt Drifter, the Unblinking Eye and the Lantern Moth fly; the Awakened Seedling and the Amberwing Moth too; so do the Rain Seraph, the Sunwheel, the Fire Phoenix and the Lantern Owl; the Fallen Starling and the Axis of the Buried Sky fly; the Glasspetal Spore, the Prismwing Moth, the Petal Mirror and the Heart of the Labyrinth fly; the Sunmoth and the Heart of the Crucible fly; the Living Page, Script Moth, Living Chronicle and Last Memory fly; so does the Inkwing Moth
            for n in range(8):
                bottom = atlas.crop((n*w, h, (n+1)*w, 2*h)).getbbox()[3] - 1
                assert e['anchor'][1] - 1 <= bottom <= e['anchor'][1] + 1, (e['kind'], n, 'airborne or sunken walking key')
    if e['kind'] in ('skyray', 'voidmoth', 'orbitseer', 'barrow_spinner', 'span_caster', 'keel_lantern', 'choirsinger', 'starseraph', 'silkwing', 'lanternwraith', 'ew_glasswing', 'stormgull', 'glassray', 'maelstromheart', 'dew_moth', 'lumen_eel', 'moonwell_echo', 'glassharrier', 'sunshard', 'slateraven', 'stormcondor', 'auroramanta', 'balloonbeetle', 'rainseraph', 'sunwheel', 'firephoenix', 'lanternowl', 'canopyglider', 'lanternhornet', 'lanternqueen', 'eye_drifter', 'eye_unblinking', 'elder_moth', 'seed_mote', 'seed_amberwing', 'rain_crown_droplet', 'rain_crown_sibyl', 'rain_crown_sovereign', 'astro_starling', 'astro_axis', 'bloom_spore', 'bloom_moth', 'bloom_mirror', 'bloom_heart', 'solar_sunmoth', 'solar_heart', 'thunder_spark', 'thunder_ray', 'thunder_heart', 'null_coil', 'null_conductor', 'amber_page', 'amber_moth', 'amber_chronicle', 'amber_memory', 'solstice_flurry', 'solstice_harbinger', 'solstice_heart', 'cf_caster', 'pavilion_inkmoth'):
        for name, spec in meta['clips'].items():
            if name == 'die': continue
            for n in range(spec['n']):
                low = atlas.crop((n*w, spec['row']*h, (n+1)*w, (spec['row']+1)*h)).getbbox()[3] - 1
                assert low <= e['anchor'][1] - 12, (e['kind'], name, n, 'flyer touching the ground')
    top = h
    for name, spec in meta['clips'].items():
        seen = set()
        for n in range(8):
            cell = atlas.crop((n*w, spec['row']*h, (n+1)*w, (spec['row']+1)*h))
            bounds = cell.getbbox()
            if n >= spec['n']:
                assert bounds is None; continue
            assert bounds and 0 < bounds[0] < bounds[2] < w and 0 < bounds[1] < bounds[3] < h
            if name == 'idle': top = min(top, bounds[1])
            seen.add(cell.tobytes())
        if name in ('attack', 'die'):
            # Native Ironhide recovery and King Slime's settled puddle each hold one key.
            expected = 7 if (e['kind'], name) in [('beetle', 'attack'), ('big', 'die')] else 8
            assert len(seen) == expected, (e['kind'], name, len(seen))
    assert meta['tops'][e['kind']] == e['anchor'][1] - top
print('235 pinned atlases: geometry, 7,990 cells, authored attack/death keys, tops and shared metadata pass')

routes = dict(meadow_slime_redraw='ironhide', meadow_elite_redraw='greenmeadow', crags_slime_redraw='crags',
              crags_elite_redraw='cragselites', rime_slime_redraw='rime', rime_elite_redraw='rimeelites',
              fen_slime_redraw='fen', fen_elite_redraw='fenelites', vault_slime_redraw='vault',
              wyrd_slime_redraw='wyrd', wyrd_elite_redraw='wyrdelites', deep_slime_redraw='deep',
              bifrost_slime_redraw='sky', bifrost_elite_redraw='bifrostelites',
              astral_slime_redraw='astral', astral_elite_redraw='astralelites',
              orrery_slime_redraw='orrery', orrery_elite_redraw='orreryelites',
              nornroot_slime_redraw='cathedral', span_slime_redraw='cathedral',
              longship_slime_redraw='cathedral', cloister_slime_redraw='cathedral',
              reliquary_slime_redraw='cathedral', nave_slime_redraw='cathedral',
              moonspore_slime_redraw='moonspore', emberwake_slime_redraw='cathedral',
              stormglass_slime_redraw='stormglass', storm_elite_redraw='stormelites',
              moonwell_slime_redraw='moonwell,moonwell_garden',
              prism_slime_redraw='prism', prism_elite_redraw='prismelites',
              cairn_slime_redraw='cairn', cairn_elite_redraw='cairnelites',
              frostwake_slime_redraw='frostwake',
              sunward_slime_redraw='sunward', sunward_elite_redraw='sunwardelites',
              ribbonwild_slime_redraw='ribbonwild', ribbon_elite_redraw='ribbonelites',
              tanglecrown_slime_redraw='tanglecrown', tangle_elite_redraw='tangleelites',
              eye_slime_redraw='cathedral',
              elder_slime_redraw='cathedral',
              seedvault_slime_redraw='cathedral',
              pavilion_slime_redraw='cathedral',
              lapis_slime_redraw='lapis', lapis_elite_redraw='lapiselites',
              make_worldheart_sprites='worldheart', veyr_elite_redraw='veyrelites',
              yearwheel_slime_redraw='yearwheel', year_elite_redraw='yearwheelelites')
# The historical makers extend a shared 256-colour palette on import; isolate them.
route_check = r"""
import importlib, inspect, sys
from unittest.mock import call, patch
sys.path.insert(0, sys.argv[3])
module = importlib.import_module(sys.argv[1]); bank = sys.argv[2]
# A maker of the shared Cathedral bank must name its own kinds, never export or verify the whole bank.
own = [list(module.KINDS)] if bank == 'cathedral' else []
for command in ('export', 'verify'):
    with patch('spritemaker_enemy_export.run') as run:
        # the Moonwell maker owns two banks: the Echo's manifest and the garden's
        getattr(module, command)(); assert run.call_args_list == [call(command, b, *own) for b in bank.split(',')], run.call_args_list
for command in ('build', 'refresh'):
    with patch('spritemaker_enemy_export.preserve', side_effect=SystemExit('preserved')) as preserve:
        try:
            fn = getattr(module, command)
            required = [p for p in inspect.signature(fn).parameters.values() if p.default is inspect.Parameter.empty]
            fn(*([[]] * len(required)))
        except SystemExit: pass
        else: raise AssertionError('legacy overwrite was allowed')
        preserve.assert_called_once()
"""
for name, bank in routes.items():
    subprocess.run([sys.executable, '-c', route_check, name, bank, str(ROOT / 'scripts')], check=True)
print('Fifty maintained maker routes use SpriteMaker and refuse legacy build/refresh')

# The two Cathedral and two Seed Vault boss helpers and the Solar Crucible's Cinder have their own pinned sheets: the shared helper maker must not rebuild or re-export them.
import boss_helper_art
PINNED_HELPERS = ['choirsinger', 'reliquarypearl', 'seed_sprout', 'seed_treant', 'solar_cinder', 'amber_cocoon']
for command in ('export', 'verify'):
    with patch.object(sys, 'argv', ['boss_helper_art.py', command, *PINNED_HELPERS]), \
            patch('spritemaker_enemy_export.run') as run, patch.object(boss_helper_art, 'by_maker', return_value={}) as legacy:
        boss_helper_art.main()
    run.assert_called_once_with(command, 'cathedral', PINNED_HELPERS)
    assert all(call.args == ([],) for call in legacy.call_args_list), 'a pinned helper reached its old maker'
for command in ('build', 'all'):
    for helper in PINNED_HELPERS:
        with patch.object(sys, 'argv', ['boss_helper_art.py', command, helper]), \
                patch.object(boss_helper_art, 'drop_borrowed') as drop:
            try: boss_helper_art.main()
            except SystemExit: pass
            else: raise AssertionError('a pinned helper could be rebuilt: ' + helper)
        drop.assert_not_called()
print('Pinned Cathedral and Seed Vault boss helpers export from SpriteMaker and refuse a legacy rebuild')

import boss_add_art_aliases as aliases
with tempfile.TemporaryDirectory() as temp:
    root = Path(temp); (root / 'world').mkdir()
    atlas = root / 'cathedral.txt'
    meta = json.loads((ROOT / 'client/assets/cathedral.txt').read_text()); atlas.write_text(json.dumps(meta))
    for catalog in aliases.CATALOGS:
        (root / 'world' / (catalog + '.txt')).write_bytes((ROOT / 'world' / (catalog + '.txt')).read_bytes())
    with patch.object(aliases, 'ROOT', root), patch.object(aliases, 'ATLAS', atlas):
        aliases.main(); once = atlas.read_bytes(); aliases.main(); assert atlas.read_bytes() == once
    after = json.loads(once)
    for key in ('sprites', 'tops', 'kindFrames', 'atlases', 'spritemakerProjects'):
        assert after[key]['ember_firelord'] == meta[key]['ember_firelord'], key
print('Boss helper alias overlay preserves independent Ashwarden art, frame and top; idempotent')
