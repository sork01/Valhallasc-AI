"""The two blade sets both Assassin bodies share must draw the same death for each:  check_shared.py out.npy [--female]"""
import sys
import numpy as np
import gamerig as g
import gear
rig = gear.Rig('assassin', g.maker('assassin'))
out = []
for part in ('weapon_daggers', 'weapon_moonfang'):
    for facing in g.cc.DIRS:
        for k in range(8):
            colour, depth = rig.render(part, 'die', facing, k)
            out.append(np.dstack([colour.astype(np.int32), np.where(colour[..., 3] > 0, depth.astype(np.int32), 0)]))
np.save(sys.argv[1], np.stack(out))
