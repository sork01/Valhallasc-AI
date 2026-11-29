"""The smallest change to the Hunter's bow arm that keeps the whole arm clear of every bow: where the elbow bends,
how far the hand is held out, and a slight outward tip of the bow. Numeric, on both bodies."""
import itertools
import numpy as np
exec(open('body/bow_search.py').read().split('results = []')[0])      # the measured bow strips and poses


def clear(key, pole, dx, dy, dz, tip, yaw):
    p, R, xf, joints = POSES[key]
    gender = key[0]
    shoulder_x = 7.2 if gender == 'female' else 8
    target = V(*p['handL']) + V(dx, dy, dz)
    s = V(-shoulder_x, 0, 66)
    elbow, hand = cc.rig.ik2(s, target, 13.5, 13.5, unit(V(*pole)))
    j = {'shoulder': xf(s), 'elbow': xf(elbow), 'hand': xf(hand)}
    bow = (p['bow'][0] + tip, p['bow'][1], 1)
    aim = (np.sin(np.radians(yaw)), np.cos(np.radians(yaw)), 0)
    c, a, f, o = frame_of(p, R, {'L': j}, bow, aim)
    q = c + np.outer(pts[:, 0], a) + np.outer(pts[:, 1], f) + np.outer(pts[:, 2], o)
    arm = np.minimum(bc.to_segment(q, j['shoulder'], j['elbow']) - 2.62 - ws * .6,
                     bc.to_segment(q, j['elbow'], j['elbow'] + (j['hand'] - j['elbow']) * .75) - 1.95 - ws * .6)
    pivot = V(0, 0, 37)
    local = pivot + (q - xf(pivot)) @ R
    trunk = np.linalg.norm(np.maximum(np.abs(local - V(0, 0, 52.5)) - V(7.8, 3.8, 14.5), 0), axis=1) - ws * .6
    legs = np.min([bc.to_segment(q, joints[s_][u], joints[s_][v]) - r for s_ in 'LR' for u, v, r in (('hip', 'knee', 3.0), ('knee', 'ankle', 2.4))], axis=0) - ws * .6
    # the arm itself must stay out of the trunk too
    limb = np.array([j['shoulder'] + (j['elbow'] - j['shoulder']) * t for t in (.45, .7, 1)] + [j['elbow'] + (j['hand'] - j['elbow']) * t for t in (.3, .6)])
    inside = np.linalg.norm(np.maximum(np.abs(pivot + (limb - xf(pivot)) @ R - V(0, 0, 52.5)) - V(7.8, 3.8, 14.5), 0), axis=1) - 1.2
    return arm.min(), min(trunk.min(), legs.min()), inside.min(), q[:, 2].min()


# None for the pole keeps the released elbow
options = list(itertools.product(
    [(-1, -.2, -.3), (-.6, -1, -.4), (-.2, -1, -.4), (.05, -1, -.4), (.3, -1, -.4)],
    (0, -2, -3, -4, -6), (0, 3), (0, -3, -6), (0, -.12, -.25), (0, 60, 90, 120, 150, 180)))
cost = lambda v: (0 if v[0] == (-1, -.2, -.3) else 3) + abs(v[1]) + abs(v[2]) * .7 + abs(v[3]) * .6 + abs(v[4]) * 12 + abs(v[5]) / 60
options.sort(key=cost)
checks = [(g_, 'idle', 0) for g_ in ('male', 'female')] + [(g_, 'walk', k) for g_ in ('male', 'female') for k in (2, 6)]
everything = [(g_, c_, k) for g_ in ('male', 'female') for c_, frames in KEYS.items() for k in frames]
found, rank = [], []
everything = [(g_, c_, k) for g_ in ('male', 'female') for c_, frames in KEYS.items() for k in frames]
for option in options:
    worst = [99, 99, 99, 99]
    for k in checks:
        v = clear(k, *option)
        worst = [min(a_, b_) for a_, b_ in zip(worst, v)]
        if worst[0] < -.3:
            break
    rank.append((worst, option))
    if worst[0] > .25 and worst[1] > -.3 and worst[2] > -.45:
        values = [clear(k, *option) for k in everything]
        total = [min(v[i] for v in values) for i in range(4)]
        if total[0] > .2 and total[1] > -.6 and total[2] > -.5 and total[3] > 1:
            found.append((total, option))
            pole, dx, dy, dz, tip, yaw = option
            print('pole %s hand %d %d %d tip %.2f yaw %d -> arm %+.2f bow/body %+.2f arm/trunk %+.2f floor %.1f' % (pole, dx, dy, dz, tip, yaw, *total), flush=True)
            if len(found) == 10:
                break
print(len(found), 'solutions, smallest change first')
if not found:
    for w, option in sorted(rank, key=lambda r: min(r[0][0], r[0][1], r[0][2]), reverse=True)[:10]:
        print('near', option, ['%+.2f' % v for v in w])
