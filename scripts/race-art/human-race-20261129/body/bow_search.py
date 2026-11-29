"""Find a bow angle that clears the bow arm for every design on both bodies. Each design's strips are measured once in
the bow's own coordinates (along the limbs, towards the target, sideways), then turned numerically."""
import math
import numpy as np
import gamerig as g
import gear, gear_shapes
import bow_clear as bc

cc, unit, V = g.cc, g.cc.unit, g.cc.V
rig = bc.rig


def frame_of(p, R, joints, bow=None, aim=None):
    axis = R @ unit(V(*(bow or p['bow'])))
    face = R @ unit(V(*(aim or p['aim'])))
    axis = unit(axis - face * (axis @ face))
    return joints['L']['hand'], axis, face, np.cross(axis, face)


# every design's strips in bow coordinates
_, _, p, R, xf, joints, _ = gear_shapes.pose('hunter', bc.GENDER, 'idle', 'S', 0)
c, a, f, o = frame_of(p, R, joints)
pts, ws, owner = [], [], []
for index, part in enumerate(bc.BOWS):
    bc.drawn.clear(); rig._class_frame.cache_clear(); rig.render(part, 'idle', 'S', 0)
    for strip in bc.drawn:
        for q, w in bc.samples(*strip):
            d = q - c
            pts.append((d @ a, d @ f, d @ o)); ws.append(w); owner.append(index)
pts, ws = np.array(pts), np.array(ws)
print(len(bc.BOWS), 'designs,', len(pts), 'sample points; sideways spread', round(float(np.abs(pts[:, 2]).max()), 2))

KEYS = {'idle': range(6), 'walk': range(8), 'hurt': range(4), 'attack': [0, 1, 5, 6, 7]}      # not the drawn-bow frames
POSES = {}
for gender in ('male', 'female'):
    for clip, frames in KEYS.items():
        for k in frames:
            module, _, p, R, xf, joints, _ = gear_shapes.pose('hunter', gender, clip, 'S', k)
            POSES[gender, clip, k] = (p, R, xf, joints)


def distances(key, bow, aim):
    p, R, xf, joints = POSES[key]
    c, a, f, o = frame_of(p, R, joints, bow, aim)
    q = c + np.outer(pts[:, 0], a) + np.outer(pts[:, 1], f) + np.outer(pts[:, 2], o)
    j = joints['L']
    arm = np.minimum(bc.to_segment(q, j['shoulder'], j['elbow']) - 2.62 - ws * .6,
                     bc.to_segment(q, j['elbow'], j['elbow'] + (j['hand'] - j['elbow']) * .75) - 1.95 - ws * .6)
    legs = np.min([bc.to_segment(q, joints[s][u], joints[s][v]) - r for s in 'LR' for u, v, r in (('hip', 'knee', 3.0), ('knee', 'ankle', 2.4))], axis=0) - ws * .6
    # trunk as a box in body space
    pivot = V(0, 0, 37)
    local = pivot + (q - xf(pivot)) @ R
    out = np.maximum(np.abs(local - V(0, 0, 52.5)) - V(7.8, 3.8, 14.5), 0)
    trunk = np.linalg.norm(out, axis=1) - ws * .6
    return arm.min(), min(legs.min(), trunk.min()), q[:, 2].min()


def turned(clip, k, bx, by, yaw):
    """The new angle for one frame: the clip's own sway is kept on top of it."""
    p = POSES['male', clip, k][0]
    own = p['bow']
    sway_x, sway_y = own[0] - (-.1), own[1] - .3
    return (bx + sway_x * .5, by + sway_y * .5, 1), (math.sin(math.radians(yaw)), math.cos(math.radians(yaw)), 0)


results = []
for yaw in (-60, -45, -30, -15, 0, 15, 30, 45, 60):
    for bx in (-.7, -.5, -.35, -.2, -.1, .05, .2):
        for by in (-.3, 0, .3, .5, .7, .95, 1.25):
            worst_arm, worst_other, floor = 99, 99, 99
            for clip in ('idle', 'walk'):
                for k in KEYS[clip]:
                    bow, aim = turned(clip, k, bx, by, yaw)
                    for gender in ('male', 'female'):
                        arm, other, low = distances((gender, clip, k), bow, aim)
                        worst_arm, worst_other, floor = min(worst_arm, arm), min(worst_other, other), min(floor, low)
                    if worst_arm < -1.5:
                        break
                if worst_arm < -1.5:
                    break
            if worst_arm > -.5:
                change = abs(yaw) / 60 + abs(bx + .1) + abs(by - .3)
                results.append((worst_arm, worst_other, floor, change, yaw, bx, by))
base = [distances((g_, c_, k), None, None) for g_ in ('male', 'female') for c_ in ('idle', 'walk') for k in KEYS[c_]]
print('released angle: arm %.2f, legs/trunk %.2f, lowest point %.1f' % tuple(min(v[i] for v in base) for i in range(3)))
print(len(results), 'angles within 0.5 of clearing the arm (idle + walk, both bodies)')
good = sorted([r for r in results if r[0] > .3 and r[2] > .5], key=lambda r: (-(min(r[1], 0)), r[3]))
good = sorted([r for r in results if r[0] > .3 and r[2] > .5], key=lambda r: (round(-min(r[1], 0), 0), r[3]))
for r in good[:12]:
    print('arm %+.2f legs/trunk %+.2f floor %.1f  change %.2f  yaw %d  tilt x %.2f y %.2f' % r)
if not good:
    for r in sorted(results, key=lambda r: -r[0])[:12]:
        print('(best) arm %+.2f legs/trunk %+.2f floor %.1f change %.2f yaw %d x %.2f y %.2f' % r)
