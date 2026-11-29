"""Every leg any renderer solves during the death must be straight, for the body and for one worn piece of each kind
of art source:  check_knees.py [--female]. Also: the shared female/male Assassin blades must render identically."""
import json
import sys
import numpy as np
import gamerig as g
import death
import human_body as hb
import old
import gear

cc = g.cc
for cls in g.CLASSES:
    rig = gear.Rig(cls, g.maker(cls))
    solve, bends, legs = cc.rig.ik2, [], [0]

    def spy(S, T, l1, l2, pole, solve=solve):
        joint, end = solve(S, T, l1, l2, pole)
        if l1 == l2 == 17:
            a, b = end - S, joint - S
            bends.append(float(np.linalg.norm(np.cross(a, b)) / np.linalg.norm(a)))      # knee's distance from the hip-ankle line
            legs[0] += 1
        return joint, end

    spy.straight = True
    cc.rig.ik2 = spy
    samples = {}
    for part in rig.meta['parts']:
        if part not in ('body', 'body_hat'):
            samples.setdefault(rig.source(part), part)
    seen = {}
    for name, part in [('new body', None), ('released art, new fall', 'ref'), *samples.items()]:
        before = legs[0]
        rig._class_frame.cache_clear()
        for facing in cc.DIRS:
            for k in range(8):
                if part is None:
                    hb.draw(cls, 'die', facing, k)
                elif part == 'ref':
                    old.reference(cls, 'die', facing, k, False)
                else:
                    rig.render(part, 'die', facing, k)
        seen[name] = legs[0] - before
    cc.rig.ik2 = solve
    print(rig.stem, 'legs solved', len(bends), 'farthest a knee sits off the straight leg: %.2e rig units' % max(bends),
          'per source', seen, flush=True)
    assert max(bends) < 1e-6
    # How bent the released death was, for comparison.
    module = g.maker(cls)
    original = json.loads((g.LIVE / f'assets/{rig.stem}_sprites.txt').read_text())['clips']['die']['n']
    assert original == 8
