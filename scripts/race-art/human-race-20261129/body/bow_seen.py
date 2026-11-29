"""Visible bow pixels over the new body in every walk frame and facing, released pose against new variants:
bow_seen.py [--female]  (the starting short bow; the clearance column covers all designs in idle and walk)"""
import numpy as np
import gamerig as g
import bowfix
import human_body as hb
import old, gear
import bow_clear as bc

rig = bc.rig
cc = g.cc


def seen():
    out = {}
    for facing in cc.DIRS:
        for k in range(8):
            (index, z), _ = hb.render('hunter', 'walk', facing, k, False, old.reference('hunter', 'walk', facing, k, False))
            body = np.where(index > 0, gear.encode(index, z).astype(int), 1 << 30)
            bc.drawn.clear(); rig._class_frame.cache_clear()
            colour, depth = rig.render('weapon_shortbow', 'walk', facing, k)
            # only the bow: pixels along the projected strips (the same layer also holds the quiver)
            along = np.zeros((160, 160), bool)
            ink = cc.Ink(cc.rig.psi_for(facing), {})
            for strip in bc.drawn:
                for q, w in bc.samples(*strip):
                    x, y = ink.project(q)[0]
                    along[max(0, int(y) - 1):int(y) + 2, max(0, int(x) - 1):int(x) + 2] = True
            colour = np.where(along[..., None], colour, 0)
            armour, adepth = rig.render('armor_scout', 'walk', facing, k)      # worn: the starting jerkin and its cape
            body = np.where((armour[..., 3] > 0) & (adepth.astype(int) <= body), adepth.astype(int), body)
            out[facing, k] = int(((colour[..., 3] > 0) & (depth.astype(int) <= body)).sum())
    return out


def report(label):
    s = seen()
    by = {f: [s[f, k] for k in range(8)] for f in cc.DIRS}
    clear = [bc.clearance(p, c, k) for p in bc.BOWS for c in ('idle', 'walk') for k in range(0, 8 if c == 'walk' else 6, 2)]
    print(f'{label:34} fewest bow pixels per facing ' + ' '.join(f'{f}:{min(v):3}' for f, v in by.items()) + f'   through arm {sum(v < 0 for v in clear)} deepest {min(clear):+.2f}', flush=True)


released = (0, (0, 0, 0))
bowfix.POLE = bowfix.RELEASED_POLE
bowfix.TURN, bowfix.HAND, extra = 0, (0, 0, 0), dict(bowfix.EXTRA_TURN)
report('released pose')
bowfix.POLE = (-.35, -1, -.4)
for turn, hand in ((90, (-6, 5, 0)), (65, (-7, 6, 0)), (65, (-7, 9, 0)), (75, (-6, 10, 0)), (60, (-8, 10, 0)), (60, (-8, 10, 2))):
    bowfix.TURN, bowfix.HAND = turn, hand
    report(f'turn {turn}, hand {hand}')
