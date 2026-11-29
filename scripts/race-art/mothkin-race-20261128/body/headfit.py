"""Priest head pieces only: share hidden by the new body (see fit.py)."""
import json
import fit
for stem in ('priest', 'priest_f'):
    meta = json.loads((fit.OURS / f'{stem}_sprites.txt').read_text())
    human = fit.load(fit.LIVE, meta, 'body_hat' if 'body_hat' in meta['parts'] else 'body')[1]
    moth = fit.load(fit.OURS, meta, 'mothkin_body_hat')[1]
    total = lost = 0; worst = (0, '')
    for part in meta['parts']:
        if part.startswith('head_'):
            a, d = fit.load(fit.LIVE, meta, part); seen = a & (d <= human); n = int(seen.sum()); l = int((seen & ~(d <= moth)).sum())
            total += n; lost += l; worst = max(worst, (l / max(1, n), part))
    print(stem, f'hidden {100 * lost / total:.2f}%  worst {worst[1]} {100 * worst[0]:.1f}%')
