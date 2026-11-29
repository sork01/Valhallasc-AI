"""All rigs, resumable (parts already in ../die-report are skipped; delete that folder after changing a pose or renderer):
./export_die_all.py [workers]"""
import json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
LIVE = Path('/home/serveperry/webserver/www/Valhalla/current/assets')
CLASSES = ('assassin', 'mage', 'hunter', 'warrior_layered', 'priest')
jobs = []
for gender, flag, suffix in (('male', [], ''), ('female', ['--female'], '_f')):
    found = json.loads((ROOT / f'gear-sources-{gender}.json').read_text())['found']
    for cls in CLASSES:
        rig = cls + suffix
        done_file = ROOT / 'die-report' / f'{rig}.jsonl'
        done = {json.loads(l)['part'] for l in done_file.read_text().splitlines()} if done_file.exists() else set()
        groups = {}
        for part in json.loads((LIVE / f'{rig}_sprites.txt').read_text())['parts']:
            if part not in ('body', 'body_hat') and part not in done:
                groups.setdefault(found.get(f'{rig}/{part}', 'HEAD'), []).append(f'{rig}/{part}')
        jobs += [(rig, commit, parts, flag) for commit, parts in groups.items()]
scratch = Path(tempfile.mkdtemp(prefix='human-die-', dir=os.environ.get('MOTH_TMP')))


def run(job):
    rig, commit, parts, flag = job
    todo = scratch / f'{rig}-{commit}.json'
    todo.write_text(json.dumps(parts))
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1', VALHALLA_TOOLS='/media/raid/valhallasc-data/valhalla-tools')
    if commit != 'HEAD':
        env['MOTH_GAME'] = str(ROOT / 'snapshots' / commit)
    code = subprocess.run([sys.executable, str(HERE / 'export_die.py'), str(todo), *flag], env=env, cwd=HERE).returncode
    print(rig, commit, len(parts), 'exit', code, flush=True)
    return code


with ThreadPoolExecutor(max_workers=int(sys.argv[1]) if len(sys.argv) > 1 else 2) as pool:
    failed = sum(bool(c) for c in pool.map(run, jobs))
print('jobs', len(jobs), 'failed', failed)
sys.exit(bool(failed))
