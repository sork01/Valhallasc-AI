"""Redraw only the Mage weapons' death art after the staff tilt, replacing their lines in die-report.
redo_staff.py [--female]   (of the Mage art only the weapons read the staff direction: make_mage_cel_sprites.py and gear_shapes_high.py)"""
import json, os, subprocess, sys, tempfile
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parent
female = '--female' in sys.argv
rig = 'mage_f' if female else 'mage'
found = json.loads((ROOT / f'gear-sources-{"female" if female else "male"}.json').read_text())['found']
report = ROOT / 'die-report' / f'{rig}.jsonl'
lines = [json.loads(l) for l in report.read_text().splitlines()]
weapons = [f'{rig}/{l["part"]}' for l in lines if l['part'].startswith('weapon_')]
report.write_text(''.join(json.dumps(l) + '\n' for l in lines if not l['part'].startswith('weapon_')))
groups = {}
for part in weapons:
    groups.setdefault(found.get(part, 'HEAD'), []).append(part)
for commit, parts in groups.items():
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as f:
        json.dump(parts, f)
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1', VALHALLA_TOOLS='/media/raid/valhallasc-data/valhalla-tools')
    if commit != 'HEAD':
        env['MOTH_GAME'] = str(ROOT / 'snapshots' / commit)
    subprocess.run([sys.executable, str(HERE / 'export_die.py'), f.name, *(['--female'] if female else [])], env=env, cwd=HERE, check=True)
    os.unlink(f.name)
print(rig, len(weapons), 'weapons redrawn')
