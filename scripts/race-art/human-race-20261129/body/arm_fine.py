"""Fine tuning round the found solution, every frame. The smallest change to the Hunter's bow arm that keeps the whole arm clear of every bow: where the elbow bends,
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


everything = [(g_, c_, k) for g_ in ('male', 'female') for c_, frames in KEYS.items() for k in frames]
checks = [(g_, 'idle', 0) for g_ in ('male', 'female')] + [(g_, 'walk', k) for g_ in ('male', 'female') for k in (2, 6)]
rank = []
for option in itertools.product([(-.35, -1, -.4), (-.2, -1, -.4), (-.2, -1, -.1), (-.1, -1, -.4), (-.35, -1, -.1)],
                                (-5, -6, -7), (2, 3, 4, 5), (-2, 0, 2), (0,), (75, 90, 105)):
    worst = [99] * 4
    for k in checks:
        worst = [min(a_, b_) for a_, b_ in zip(worst, clear(k, *option))]
        if min(worst[:3]) < -.05:
            break
    if min(worst[:3]) >= -.05:
        rank.append((min(worst[:3]), option))
rank.sort(key=lambda r: -min(r[0], .35) * 10 + abs(r[1][1]) * .3 + abs(r[1][2]) * .2 + abs(r[1][3]) * .3)
print(len(rank), 'pass the quick frames')
shown = 0
for _, option in rank[:60]:
    values = [clear(k, *option) for k in everything]
    total = [min(v[i] for v in values) for i in range(4)]
    if min(total[:3]) >= -.05:
        bad = sum(v[0] < 0 for v in values)
        print('pole %s hand %d %d %d yaw %d -> arm %+.2f bow/body %+.2f arm/trunk %+.2f floor %.1f' % (option[0], *option[1:4], option[5], *total))
        shown += 1
        if shown == 6:
            break
print(shown, 'clear every frame')
