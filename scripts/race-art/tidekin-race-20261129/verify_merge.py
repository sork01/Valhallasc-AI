"""Adds up the per-character reports in parts/ into verify-report.json and fails on any broken expectation."""
import json
from collections import Counter
from pathlib import Path

reports = [json.loads(p.read_text()) for p in sorted(Path('parts').glob('verify-*.json'))]
assert len(reports) == 10, f'{len(reports)} of 10 characters checked'
totals = Counter()
for r in reports:
    totals.update(r['totals'])
    assert r['gameSources']['unchanged'] and r['gameSources']['before'] == reports[0]['gameSources']['before']
totals = {k: totals[k] for k in reports[0]['totals']}
Path('verify-report.json').write_text(json.dumps({'totals': totals, 'gameSources': reports[0]['gameSources']}, indent=2))
bad = ['empty', 'edgeContact', 'headgearEmpty', 'humanDiffers', 'gnomeDiffers', 'mothkinDiffersFromItsOwnPatch', 'fallOnOldArt',
       'fallbackDiffers', 'deathArtUnused', 'deathPartsMissing', 'tailNotOverCloak', 'tailThroughBody', 'tailOffSkinChoice', 'tailSameAcrossSkins']
print(totals)
failed = {k: totals[k] for k in bad if totals[k]}
assert not failed, failed
assert totals['tidekinFrames'] == 2720 and totals['deathParts'] == 3051
print('ALL CHECKS PASS')
