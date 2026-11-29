"""Can every worn part be redrawn from source? Released poses against the live atlases: repro_gear.py out.txt [--female]"""
import json, sys, time
import numpy as np
import gamerig as g
import importlib
import gear

out = sys.argv[1]
only = next((set(json.load(open(a[7:]))) for a in sys.argv if a.startswith('--only=')), None)
keys = [('die', 'S', 7), ('die', 'E', 2), ('die', 'NW', 4), ('idle', 'SE', 0)]
report = {}
for cls in g.CLASSES:
    rig = gear.Rig(cls, importlib.import_module(g.MODULES[cls]))      # released poses: no death.install
    start = time.time()
    for part in rig.meta['parts']:
        if part in ('body', 'body_hat') or (only is not None and f'{rig.stem}/{part}' not in only):
            continue
        try:
            worst = []
            for key in keys:
                colour, depth = rig.render(part, *key)
                live, live_depth = rig.released(part, *key)
                differ = int(((colour != live).any(-1) & ((colour[..., 3] > 0) | (live[..., 3] > 0))).sum())
                opaque = (colour[..., 3] > 0) & (live[..., 3] > 0)
                off = int((np.abs(depth.astype(int) - live_depth.astype(int))[opaque] > 1).sum())
                worst.append((differ, off, int((live[..., 3] > 0).sum())))
            report[f'{rig.stem}/{part}'] = {'source': rig.source(part), 'frames': worst}
        except Exception as error:
            report[f'{rig.stem}/{part}'] = {'source': rig.source(part), 'error': repr(error)[:300]}
    print(rig.stem, round(time.time() - start), 's', flush=True)
    json.dump(report, open(out, 'w'))
