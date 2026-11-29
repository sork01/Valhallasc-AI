"""fit.py for one rig at a time (low memory): python3 fit_part.py <rig> ; python3 fit_part.py --merge"""
import json, sys
from pathlib import Path
import fit

PARTS = Path(__file__).resolve().parent.parent / 'parts'
STEMS = [c + g for c in ('assassin', 'mage', 'hunter', 'warrior_layered', 'priest') for g in ('', '_f')]
if sys.argv[1] != '--merge':
    (PARTS / f'fit-{sys.argv[1]}.json').write_text(json.dumps(fit.rig(sys.argv[1])))
else:
    rows = [r for stem in STEMS for r in json.loads((PARTS / f'fit-{stem}.json').read_text())]
    for label, chosen in (('all', rows), ('female', [r for r in rows if r['rig'].endswith('_f')]), ('male', [r for r in rows if not r['rig'].endswith('_f')])):
        slots = {}
        for r in chosen:
            s = slots.setdefault(r['slot'], {'parts': 0, 'human': 0, 'body': 0, 'tail': 0, 'gained': 0})
            s['parts'] += 1
            for key in ('human', 'body', 'tail', 'gained'):
                s[key] += r[key]
        print(label)
        for name, s in slots.items():
            n = max(1, s['human'])
            print(f"  {name:10} parts {s['parts']:4}  hidden by body {100 * s['body'] / n:5.1f}%  by tail {100 * s['tail'] / n:5.1f}%  newly shown {100 * s['gained'] / n:5.1f}%")
        if label == 'all':
            (PARTS.parent / 'fit-report.json').write_text(json.dumps({'slots': slots, 'parts': rows}))
    print(len(rows), 'parts')
