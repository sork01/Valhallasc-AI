"""Quick check from source: how much of some worn pieces the new body covers compared with the released one, over
every second non-death frame:  fit_sample.py [--female] cls/part ..."""
import collections, json, sys
import numpy as np
import gamerig as g
import human_body as hb
import old, gear

wanted = [a for a in sys.argv[1:] if '/' in a]
WHY = '--why' in sys.argv
for cls in g.CLASSES:
    parts = [w.split('/')[1] for w in wanted if w.split('/')[0] == cls]
    if not parts:
        continue
    rig = gear.Rig(cls, g.maker(cls))
    total = {p: [0, 0] for p in parts}
    why = {p: collections.Counter() for p in parts}
    names = {i: n for n, ids in hb.palette_for(g.maker(cls))[1].items() for i in ids}
    kind_of = lambda index, palette: np.vectorize(lambda i: 'ink' if i == 1 else names.get(i, 'clear'))(index)
    materials = {}
    for clip, info in rig.meta['clips'].items():
        if clip == 'die':
            continue
        for facing in g.cc.DIRS:
            for k in range(0, info['n'], 2):
                bodies = {}
                for part in parts:
                    hat = part.startswith('head_')
                    was_on, was_z = old.released(cls, clip, facing, k, hat and g.FEMALE)[:2]
                    if hat not in bodies:
                        (index, z), palette = hb.render(cls, clip, facing, k, hat, (was_on, was_z))
                        bodies[hat] = np.where(index > 0, gear.encode(index, z).astype(int), 65535)
                        if WHY:      # which layer drew each pixel, by drawing the layers one at a time
                            materials[hat] = kind_of(index, palette)
                    rgba, depth = rig.released(part, clip, facing, k)
                    on = rgba[..., 3] > 0
                    seen = on & (depth <= np.where(was_on, np.round((was_z + 512) * 64), 65535))
                    total[part][0] += int(seen.sum())
                    lost = seen & ~(depth <= bodies[hat])
                    total[part][1] += int(lost.sum())
                    if WHY:
                        why[part].update(materials[hat][lost].tolist())
    for part, (seen, lost) in total.items():
        print(rig.stem, part, 'hidden %.2f%%' % (100 * lost / max(1, seen)), dict(why[part].most_common(5)) if WHY else '', flush=True)
