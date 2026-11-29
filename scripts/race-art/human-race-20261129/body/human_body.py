"""The Human body, reconstructed from nothing on the game's own joint rig so every worn layer keeps fitting.

render(cls, clip, facing, k, hat) -> (index, depth), palette  for one frame; `hat` is the body worn under headgear
(no tall locks; a woman's long hair is left off, as in the released body_hat).

The skeleton, limb envelope, torso profile, head transform and depth convention are the ones each class's equipment
is drawn with. Everything else is new: a lofted torso, shaped limbs, hands with thumbs, soft boots, new faces with
ears, and hair built from separate locks that turn with the head.

fit_depth() applies the rule that keeps gear in front: where the released body had a pixel, the new one is never
nearer than it was; anything past the released silhouette counts as REACH farther. So a worn pixel that showed over
the old body still shows.

Colour rules: skin and hair use the class ramps, so the creator's choices still recolour them. Garments keep each
class's own cloth and trouser colours. `wrap` (boots, belt, bracers) and `blush` are fixed.
"""
import math

import numpy as np
from scipy import ndimage as ndi

import death  # noqa: F401  (gamerig installs it)
import gamerig as g
import skirt_legs

cc = g.cc
V, unit, rig = cc.V, cc.unit, cc.rig
SS = cc.SS

EXTRA = {
    'wrap': ['#24161a', '#43292a', '#684437', '#957052'],
    'blush': ['#a65c66', '#cf7f82', '#eb9e98', '#fbbdb0'],
}
# How far each class turns the head with the body: the value its own headgear is drawn with.
HEAD_TURN = {'mage': .6, 'warrior': .5, 'hunter': .3, 'assassin': 1.0, 'priest': 1.0}
# A trim colour for the neckline of each class's undershirt, from its own ramps.
TRIM = {'warrior': ('leather', 2), 'mage': ('indigo', 2), 'hunter': ('tan', 2), 'assassin': ('night', 1), 'priest': ('gold', 2)}
REACH = 3.0
REACH_CONTOUR = 20.      # a contour line past the released silhouette gives way to any worn piece
LIGHT = unit(V(-.55, -.6, .58))     # towards the light: screen left, towards the camera, above


def palette_for(module):
    palette, color = list(module.PALETTE), dict(module.COLOR)
    for name, ramp in EXTRA.items():
        assert not set(ramp) & set(palette), (name, 'collides with a class colour')
        color[name] = [len(palette) + i for i in range(4)]
        palette += ramp
    assert len(palette) <= 255
    return palette, color


def pose_of(module, cls, clip, facing, k):
    p = {**module.DEFAULT, **module.CLIPS[clip][2](k)}
    psi = rig.psi_for(facing)
    R, xf, joints = cc.skeleton(p)
    if cls == 'priest':      # the Priest's sleeves use their own elbow pole
        grounded = p['ground']
        for sx, key in ((-1, 'L'), (1, 'R')):
            shoulder = V(sx * cc.SHOULDER_X, 0, cc.SHOULDER)
            elbow, hand = rig.ik2(shoulder, V(*p['hand' + key]), 13.5, 13.5, unit(V(sx * .3, -.45, -1)))
            lift = joints[key]['shoulder'] - xf(shoulder) if grounded else V(0, 0, 0)
            joints[key]['elbow'], joints[key]['hand'] = xf(elbow) + lift, xf(hand) + lift
    return p, psi, R, xf, joints


# ---------------------------------------------------------------------------------------------------- drawing helpers
def blank(like):
    ink = cc.Ink.__new__(cc.Ink)
    ink.turn, ink.color = like.turn, like.color
    ink.index, ink.z = np.zeros_like(like.index), np.full_like(like.z, np.inf)
    return ink


def group(ink, draw, push=0., within=None):
    """Draw several shapes as one soft form: no inner polygon seams, one contour round the union, then depth-merge."""
    part = blank(ink)
    draw(part)
    if within is not None:      # trim to a mask (supersampled) before the contour is drawn
        part.index[~within] = 0
    rows_, cols = np.nonzero(part.index)
    if not len(rows_):
        return
    box = (slice(max(0, rows_.min() - 3), rows_.max() + 4), slice(max(0, cols.min() - 3), cols.max() + 4))
    index, z = part.index[box], part.z[box]
    mask = index > 0
    grown = ndi.binary_dilation(mask)
    edge = grown & ~ndi.binary_erosion(mask)
    _, nearest = ndi.distance_transform_edt(~mask, return_indices=True)
    depth = np.where(mask, z, z[nearest[0], nearest[1]])
    index[edge] = 1
    z = np.where(grown, depth + push, np.inf).astype(np.float32)
    take = (index > 0) & (z <= ink.z[box] + .001)
    ink.index[box][take], ink.z[box][take] = index[take], z[take]


def planar(ink, xy, depths, colour, bias=0., outline=False):
    """A polygon whose depth follows its own plane."""
    xy, depths = np.asarray(xy, float), np.asarray(depths, float)
    plane = np.linalg.lstsq(np.c_[np.ones(len(xy)), xy], depths, rcond=None)[0]
    slope = plane[1:]
    length = float(np.linalg.norm(slope))
    if length < 1e-6 or length > 6:      # edge-on: a plane fit would run away
        ink.poly(xy, colour, float(depths.mean()) + bias, outline)
        return
    axis = slope / length
    along = xy @ axis
    centre = xy.mean(0)
    a = centre + axis * (along.min() - centre @ axis)
    b = centre + axis * (along.max() - centre @ axis)
    ink.poly(xy, colour, bias, outline, (a, b, plane[0] + a @ slope, plane[0] + b @ slope))


def smooth(profile, t):
    ts, rs = zip(*profile)
    return float(np.interp(t, ts, rs))


def limb(ink, a, b, profile, mat, tone=2, push=0., shade=True, t0=0., t1=1., cap=(True, True)):
    """A tapered segment from a to b (world points) between fractions t0 and t1, radius from `profile` [(t, r)].
    The side away from the light takes the darker tone."""
    pa, za = ink.project(a)
    pb, zb = ink.project(b)
    direction = unit(pb - pa)
    side = V(-direction[1], direction[0])
    if side @ V(.8, .6) < 0:      # `side` points away from the light (down and right on screen)
        side = -side
    ts = sorted({t0, t1, *[t for t, _ in profile if t0 < t < t1]})
    at = lambda t: pa + (pb - pa) * t
    rs = [smooth(profile, t) * cc.PX for t in ts]
    dark, light = [at(t) + side * r for t, r in zip(ts, rs)], [at(t) - side * r for t, r in zip(ts, rs)]
    head = [at(ts[0]) - direction * rs[0] * .72] if cap[0] else []
    tail = [at(ts[-1]) + direction * rs[-1] * .55] if cap[1] else []
    if cap[0]:
        head = [at(ts[0]) - direction * rs[0] * .5 - side * rs[0] * .72, head[0], at(ts[0]) - direction * rs[0] * .5 + side * rs[0] * .72]
    if cap[1]:
        tail = [at(ts[-1]) + direction * tail_len(rs[-1]) + side * rs[-1] * .6, tail[0], at(ts[-1]) + direction * tail_len(rs[-1]) - side * rs[-1] * .6]
    depth = -max(r for _, r in profile) * .7 + push
    grad = (pa, pb, za, zb)
    ink.poly(head + dark + tail + light[::-1], ink.color[mat][tone], depth, False, grad)
    if shade and tone > 0:
        inner = [at(t) + side * r * .28 for t, r in zip(ts, rs)]
        ink.poly(inner + dark[::-1], ink.color[mat][tone - 1], depth - .025, False, grad)


def tail_len(r):
    return r * .32


def band(ink, a, b, t, width, radius, mat, tone, push):
    """A narrow ring round a limb at fraction t (cuffs, boot folds, laces)."""
    limb(ink, a, b, [(t, radius), (t + width, radius)], mat, tone, push, False, t, t + width, (False, False))


# ---------------------------------------------------------------------------------------------------------------- torso
def profile(cls):
    """Height -> (half width, front depth, back depth) of the trunk."""
    hw, d = (8.8, 4.) if cls == 'warrior' else (7.8, 3.5)
    if cc.FEMALE:      # exactly the shared female profile, which every chest piece is cut to
        at = lambda f: 38 + 29 * f
        rows = [(38, hw, 1.06, 1.06), (at(.1), hw, 1.06, 1.06), (at(.42), hw * .6, .88, .88), (at(.60), hw * .78, 2.17, 1.02),
                (at(.78), hw * 1.04, 2.5, 1.1), (67, hw * .84, 1., 1.)]
        rows = [(36.5, hw * .86, .95, .98)] + rows
        return [(z, w, d * front, d * back) for z, w, front, back in rows]
    rows = [(36.5, .74, .84, .88), (40.5, .85, .95, 1.), (45, .75, .84, .86), (52, .79, .88, .9), (59, .97, 1.08, 1.),
            (64, 1.01, 1.04, 1.02), (67.2, .86, .78, .84)]
    return [(z, hw * w, d * f, d * b) for z, w, f, b in rows]


def section(rows, z):
    zs = [r[0] for r in rows]
    return [float(np.interp(z, zs, [r[i] for r in rows])) for i in (1, 2, 3)]


def on_trunk(rows, theta, z, lift=0.):
    """A point on the trunk surface; theta 0 is the front, +90 degrees the character's right."""
    w, front, back = section(rows, z)
    s, c = math.sin(theta), math.cos(theta)
    soft = lambda v: math.copysign(abs(v) ** .74, v)
    return V((w + lift) * soft(s), ((front if c >= 0 else back) + lift) * soft(c), z)


def trunk(ink, xf, rows, cls):
    """The undershirt, belt and trouser seat, lofted and cel-shaded."""
    segments = 20
    belt = (43.2, 45.4)
    levels = sorted({r[0] for r in rows} | {belt[0], belt[1], 38.5, 41.8, 48.5, 55.5, 61.5, 65.5})

    def draw(part):
        for lo, hi in zip(levels, levels[1:]):
            middle = (lo + hi) / 2
            mat = 'pants' if middle < belt[0] else 'wrap' if middle < belt[1] else 'cloth'
            for i in range(segments):
                a, b = (i / segments) * math.tau, ((i + 1) / segments) * math.tau
                quad = [xf(on_trunk(rows, a, lo)), xf(on_trunk(rows, b, lo)), xf(on_trunk(rows, b, hi)), xf(on_trunk(rows, a, hi))]
                world = [part.turn @ q for q in quad]
                normal = np.cross(world[2] - world[0], world[3] - world[1])
                outward = part.turn @ (xf((0, 0, middle)))
                if normal @ (sum(world) / 4 - outward) < 0:
                    normal = -normal
                lit = float(unit(normal) @ LIGHT)
                tone = 3 if lit > .9 else 2 if lit > .22 else 1
                if mat == 'wrap':
                    tone = max(1, tone - 1)
                projected = [part.project(q) for q in quad]
                planar(part, [q[0] for q in projected], [q[1] for q in projected], part.color[mat][tone])
        # The seat's lower edge, folds under the ribs and the waistband stitch follow the surface.
        for z, mat, tone, arc, thick in ((belt[1], 'wrap', 0, 180, .75), (belt[0], 'wrap', 0, 180, .75),
                                         (48.6, 'cloth', 1, 46, .8), (38.2, 'pants', 0, 60, .8)):
            for centre in ((0, math.pi) if arc < 180 else (0,)):
                steps = 12 if arc >= 180 else 5
                angles = [centre + math.radians(-arc + 2 * arc * i / steps) for i in range(steps + 1)]
                for a, b in zip(angles, angles[1:]):
                    quad = [xf(on_trunk(rows, a, z, .2)), xf(on_trunk(rows, b, z, .2)),
                            xf(on_trunk(rows, b, z + thick, .2)), xf(on_trunk(rows, a, z + thick, .2))]
                    projected = [part.project(q) for q in quad]
                    planar(part, [q[0] for q in projected], [q[1] for q in projected], part.color[mat][tone], -.05)

    group(ink, draw)


def surface_patch(ink, xf, rows, points, colour, bias=-.12, back=False, outline=False):
    """A shape painted on the trunk: points are (degrees from the front, height). A tall four-point strip is cut
    into short slices, so it follows the chest instead of sinking through it."""
    if len(points) == 4:
        top_a, top_b, low_b, low_a = [np.array(q, float) for q in points]
        slices = int(math.ceil(max(abs(top_a[1] - low_a[1]), abs(top_b[1] - low_b[1])) / 2.2))
        if slices > 1:
            for i in range(slices):
                a, b = i / slices, (i + 1) / slices
                paint(ink, xf, rows, [top_a + (low_a - top_a) * a, top_b + (low_b - top_b) * a,
                                      top_b + (low_b - top_b) * b, top_a + (low_a - top_a) * b], colour, bias, back, outline=False)
            return
    paint(ink, xf, rows, points, colour, bias, back, outline)


def paint(ink, xf, rows, points, colour, bias, back, outline):
    quad = [xf(on_trunk(rows, math.radians(a + (180 if back else 0)), z, .3)) for a, z in points]
    projected = [ink.project(q) for q in quad]
    planar(ink, [q[0] for q in projected], [q[1] for q in projected], colour, bias, outline)


def facing_camera(ink, xf, rows, degrees, z):
    """How squarely that spot of the trunk faces the camera (negative: turned away)."""
    p = ink.turn @ xf(on_trunk(rows, math.radians(degrees), z))
    axis = ink.turn @ xf((0, 0, z))
    n = unit(p - axis)
    return float(n @ unit(V(0, -.866, .5)))


def clothes(ink, cls, xf, rows):
    """Neckline, trim and each class's cut of the undershirt, drawn only where that side of the body can be seen."""
    C = ink.color
    mat, tone = TRIM[cls]
    if facing_camera(ink, xf, rows, 0, 62) > .05:
        if cc.FEMALE:
            neck = [(-27, 67), (-19, 64.4), (-8, 63.2), (8, 63.2), (19, 64.4), (27, 67)]
        elif cls == 'priest':
            neck = [(-20, 67.1), (-12, 65.4), (0, 64.6), (12, 65.4), (20, 67.1)]
        else:
            neck = [(-23, 67.1), (0, 61.2), (23, 67.1)]
        trim = [(a * 1.28, z - .1) for a, z in neck] + [(a * 1.28, z - 1.3) for a, z in reversed(neck)]
        surface_patch(ink, xf, rows, trim, C[mat][tone], -.1)
        surface_patch(ink, xf, rows, neck, C['skin'][2], -.2)
        surface_patch(ink, xf, rows, [(neck[0][0], 67), (neck[-1][0], 67), (neck[-1][0] * .5, 66.1), (neck[0][0] * .5, 66.1)], C['skin'][1], -.24)
        surface_patch(ink, xf, rows, [(-5, 45.3), (5, 45.3), (5, 43.4), (-5, 43.4)], C['wrap'][3], -.2)      # buckle
        if cls == 'mage':      # an indigo placket with two ivory buttons
            top = 61.5 if not cc.FEMALE else 61.8
            surface_patch(ink, xf, rows, [(-3.4, top), (3.4, top), (3.4, 45.6), (-3.4, 45.6)], C['indigo'][2], -.14)
            for z in (57, 51):
                surface_patch(ink, xf, rows, [(-2.2, z + 1.2), (2.2, z + 1.2), (2.2, z), (-2.2, z)], C['ivory'][3], -.22)
        elif cls == 'hunter':      # laced front
            for z in (59.4, 56.4, 53.4):
                surface_patch(ink, xf, rows, [(-9, z + .9), (9, z - .9), (9, z - 1.8), (-9, z)], C['tan'][2], -.1)
                surface_patch(ink, xf, rows, [(-9, z - .9), (9, z + .9), (9, z), (-9, z - 1.8)], C['tan'][1], -.09)
        elif cls == 'assassin':      # a wrapped front
            surface_patch(ink, xf, rows, [(-30, 64), (-21, 65), (34, 47), (25, 46)], C['night'][1], -.15)
            surface_patch(ink, xf, rows, [(-30, 64), (-26, 64.5), (29, 46.5), (25, 46)], C['night'][3], -.18)
        elif cls == 'warrior':      # quilted gambeson stitches
            for a in (-34, 0, 34):
                surface_patch(ink, xf, rows, [(a - 1.6, 58 if a == 0 else 62), (a + 1.6, 58 if a == 0 else 62), (a + 1.6, 46), (a - 1.6, 46)], C['cloth'][1], -.1)
        elif cls == 'priest':      # a cream stole with gold bands and crimson cords
            for a in (-17, 17):
                surface_patch(ink, xf, rows, [(a - 6, 65.2), (a + 6, 65.2), (a * 1.2 + 6, 45.6), (a * 1.2 - 6, 45.6)], C['robe'][2 if a < 0 else 1], -.18)
                surface_patch(ink, xf, rows, [(a * 1.18 - 6, 50.2), (a * 1.18 + 6, 50.2), (a * 1.18 + 6, 48.8), (a * 1.18 - 6, 48.8)], C['gold'][2], -.26)
                surface_patch(ink, xf, rows, [(a * 1.18 - 6, 47.6), (a * 1.18 + 6, 47.6), (a * 1.18 + 6, 46.4), (a * 1.18 - 6, 46.4)], C['stole'][2], -.26)
    if facing_camera(ink, xf, rows, 180, 62) > .05:      # back yoke and spine seam
        surface_patch(ink, xf, rows, [(-62, 63.2), (-22, 61), (22, 61), (62, 63.2), (62, 62.2), (22, 60), (-22, 60), (-62, 62.2)], C['cloth'][1], -.1, True)
        surface_patch(ink, xf, rows, [(-2, 59.5), (2, 59.5), (2, 46), (-2, 46)], C['cloth'][1], -.1, True)


# ---------------------------------------------------------------------------------------------------------------- limbs
def arm(ink, cls, j, R, w):
    shoulder, elbow, hand = j['shoulder'], j['elbow'], j['hand']
    upper = [(0, 2.62 * w), (.2, 2.68 * w), (.5, 2.3 * w), (.8, 1.9 * w), (1, 1.86 * w)]
    lower = [(0, 1.9 * w), (.25, 2.1 * w), (.55, 1.78 * w), (.85, 1.34 * w), (1, 1.28 * w)]
    sleeve = [(0, 2.85 * w), (.3, 2.7 * w), (.56, 2.58 * w)]
    long = cls in ('mage', 'priest')

    def draw(part):
        limb(part, shoulder, elbow, upper, 'skin', 2, 0.)
        limb(part, elbow, hand, lower, 'skin', 2, -.02)
        limb(part, shoulder, elbow, sleeve, 'cloth', 2, -.12, True, 0, .56, (True, False))
        band(part, shoulder, elbow, .50, .08, 2.62 * w, 'cloth', 1, -.2)
        if long:      # a rolled sleeve ends below the elbow
            limb(part, elbow, hand, [(0, 2.15 * w), (.34, 2.2 * w)], 'cloth', 2, -.14, True, 0, .34, (True, False))
            band(part, elbow, hand, .27, .09, 2.3 * w, TRIM[cls][0], TRIM[cls][1], -.24)
        else:         # leather bracer with two laces
            limb(part, elbow, hand, [(.52, 2.0 * w), (.9, 1.6 * w)], 'wrap', 2, -.16, True, .52, .9, (False, False))
            for t in (.57, .80):
                band(part, elbow, hand, t, .055, 2.0 * w - (t - .52) * 1.0 * w, 'wrap', 3 if t < .6 else 0, -.26)

    group(ink, draw)
    palm(ink, j, R, w)


def palm(ink, j, R, w):
    """A closed hand round the grip: heel, knuckles, a thumb wrapping forward and one finger crease."""
    hand = j['hand']
    up, fwd = R @ V(0, 0, 1), R @ V(0, 1, 0)

    def draw(part):
        limb(part, hand - up * 1.15, hand + up * 1.75, [(0, 1.7 * w), (.5, 2.18 * w), (1, 1.68 * w)], 'skin', 2)
        limb(part, hand + up * .15 + fwd * .7, hand + up * 1.5 + fwd * 1.85, [(0, 1.05 * w), (1, .72 * w)], 'skin', 3, -.5, False)

    group(ink, draw, -.2)
    limb(ink, hand + up * .35 - R @ V(1.0, 0, 0), hand + up * .35 + R @ V(1.0, 0, 0), [(0, .42), (1, .42)], 'skin', 1,
         -2.0 * w * .7 - .25 + .42 * .7, False)


def leg(ink, cls, j, w):
    hip, knee, ankle = j['hip'], j['knee'], j['ankle']
    thigh = [(0, 3.28 * w), (.3, 3.12 * w), (.68, 2.68 * w), (1, 2.46 * w)]
    shin = [(0, 2.46 * w), (.26, 2.68 * w), (.62, 2.08 * w), (1, 1.84 * w)]
    boot = [(.56, 2.46 * w), (.74, 2.14 * w), (1, 2.02 * w)]
    heel, instep, toe = ankle + V(0, -1.15, -1.55), ankle + V(0, 1.5, -1.7), ankle + V(0, 4.25, -2.15)

    def draw(part):
        limb(part, hip, knee, thigh, 'pants', 2)
        limb(part, knee, ankle, shin, 'pants', 2, -.02)
        limb(part, knee, ankle, boot, 'wrap', 2, -.14, True, .56, 1, (False, True))
        band(part, knee, ankle, .56, .09, 2.6 * w, 'wrap', 3, -.24)      # turned-down boot top
        band(part, knee, ankle, .65, .035, 2.5 * w, 'wrap', 0, -.26)
        band(part, knee, ankle, .86, .06, 2.22 * w, 'wrap', 0, -.26)     # ankle strap

    group(ink, draw)

    def foot(part):
        limb(part, heel, instep, [(0, 1.88 * w), (1, 2.16 * w)], 'wrap', 2)
        limb(part, instep, toe, [(0, 2.16 * w), (.6, 1.92 * w), (1, 1.46 * w)], 'wrap', 2, -.02)
        limb(part, heel + V(0, 0, -1.05), toe + V(0, 0, -.75), [(0, .72 * w), (1, .62 * w)], 'wrap', 0, -1.0, False)
        limb(part, instep + V(0, 1.3, .75), toe + V(0, -.4, .7), [(0, .72), (1, .55)], 'wrap', 3, -1.4, False)

    group(ink, foot)


def neck(ink, xf, w):
    def draw(part):
        limb(part, xf((0, 0, 66.6)), xf((0, 0, 77)), [(0, 3.35 * w), (.24, 2.5 * w), (1, 2.35 * w)], 'skin', 2)
    group(ink, draw)
    limb(ink, xf((0, .35, 73.8)), xf((0, .35, 77)), [(0, 2.1 * w), (1, 2.2 * w)], 'skin', 1, -.12, False)      # chin shadow


def shoulders_slope(ink, xf, w):
    """The slope from the neck to each shoulder, under the shirt."""
    for sx in (-1, 1):
        group(ink, lambda part, sx=sx: limb(part, xf((sx * 6.2, -.4, 66.2)), xf((sx * 1.9, -.4, 69.6)), [(0, 1.9 * w), (1, 1.35 * w)], 'cloth', 2), .6)


# ---------------------------------------------------------------------------------------------------------------- head
def local(head, point):
    """Head-local (right, forward, up) -> screen point, depth, and how far it is turned towards the camera."""
    x, y, z = point
    front, side = head['front'], head['side']
    horizontal, near = front * x + side * y, -side * x + front * y
    return head['H'](horizontal, z - near * .32), head['hd'] - 3.7 - near * .22 - z * .025, near


def ears(ink, head):
    H = head['H']
    C = ink.color
    for sx in (-1, 1):
        _, depth, near = local(head, (sx * 9.4, -.6, -1.8))
        if near < -3.5:
            continue
        # In front views the ears peep past the cheeks; in side views one ear sits on the middle of the head.
        u = sx * 9.7 * head['front'] - head['side'] * 1.2
        poly = lambda pts, tone, z, outline: ink.poly([H(u + a, -2 + b) for a, b in pts], C['skin'][tone], depth - z, outline)
        poly([(-1.3, 2.0), (.5, 2.8), (1.5, 1.2), (1.1, -1.1), (-.1, -2.3), (-1.3, -1.2)], 2, .5, True)
        poly([(-.5, 1.2), (.6, 1.4), (.5, -.5), (-.4, -1.1)], 1, .55, False)


def face(ink, cls, head, p):
    """The new face. Returns False from behind."""
    H, hd, front, side = head['H'], head['hd'], head['front'], head['side']
    C = ink.color
    poly = lambda pts, colour, z, outline=False: ink.poly([H(*q) for q in pts], colour, hd - z, outline)
    female = cc.FEMALE
    if female:
        shape = [(-8, 7.6), (-9.3, 1.6), (-8.5, -3.8), (-6, -7.8), (-2.7, -10.6), (-.8, -11.7), (.8, -11.7),
                 (2.7, -10.6), (6, -7.8), (8.5, -3.8), (9.3, 1.6), (8, 7.6), (0, 10.4)]
    else:
        shape = [(-8.2, 7.6), (-9.5, 1.6), (-9.1, -4.2), (-7.2, -8), (-3.4, -10.9), (-1.6, -11.5), (1.6, -11.5),
                 (3.4, -10.9), (7.2, -8), (9.1, -4.2), (9.5, 1.6), (8.2, 7.6), (0, 10.4)]
    jaw_width, chin = FACES[cls]['jaw']
    shape = [(x * (jaw_width if y < -3 else 1), y - (chin if y < -9 else 0)) for x, y in shape]
    poly(shape, C['skin'][2], 4, True)
    if front < -.4:
        return False
    nose_side = math.copysign(1, side) if abs(side) > .45 else 0
    if nose_side:      # a small profile nose breaks the round outline
        s = nose_side
        poly([(s * 8.6, -1.2), (s * 10.9, -3.9), (s * 9.9, -4.9), (s * 8.4, -4.8)], C['skin'][2], 4.02, True)
        poly([(s * 8.0, -1.2), (s * 9.4, -2.6), (s * 9.2, -4.6), (s * 8.0, -4.4)], C['skin'][2], 4.04)
    # Shade down the far cheek and jaw.
    shade = [(6.4, 6.8), (8.0, 7.3), (9.2, 1.6), (shape[9][0] - .3, shape[9][1]), (shape[8][0] - .3, shape[8][1] + .2),
             (shape[7][0] - .1, shape[7][1] + .5), (1.8, -10.8), (6, -7.2), (7.9, -3), (8.1, 1.6)]
    poly(shade, C['skin'][1], 4.06)
    features(ink, cls, head, p)
    return True


# The face is placed pixel by pixel, so both eyes are the same drawing. One eye as seen on the right of the screen,
# inner corner first: k lid and lashes, w white, c catchlight, p pupil, i iris, l light low on the iris. The
# catchlight stays on the same side in both eyes; everything else mirrors.
# Each class has its own face:
#   eyes   four columns by four rows
#   brow   the row of each of the four brow pixels, counted from the top of the eye (men's may be two deep)
#   mouth  (column, row) of the dark mouth line, columns -2..1 about the middle; raised ends make a smile
#   jaw    (width of the lower face, how much longer the chin is)
FACES = {
    'warrior': dict(      # steady and determined: level lids, heavy brows drawn down to the nose
        eyes=['....', 'kkkk', 'wcpw', 'wiiw'], brow=(0, -1, -1, -1), heavy=False,
        mouth=((-2, 0), (-1, 0), (0, 0), (1, 0)), jaw=(1.07, 0.)),
    'assassin': dict(     # sharp: lids slanting up to the outer corner, one side of the mouth turned up
        eyes=['...k', 'kkkk', 'wcpw', '.iiw'], brow=(-1, -2, -2, -3), heavy=False,
        mouth=((-2, 0), (-1, 0), (0, 0), (1, -1)), jaw=(.91, .15)),
    'hunter': dict(       # bright and keen: open eyes, lifted brows, a wide grin
        eyes=['.kkk', 'kcpw', 'wiiw', '.ll.'], brow=(-2, -3, -3, -2), heavy=False,
        mouth=((-3, -1), (-2, 0), (-1, 0), (0, 0), (1, 0), (2, -1)), jaw=(.96, 0.)),
    'mage': dict(         # calm and clever: tall eyes under high brows, a small smile
        eyes=['kkk.', 'wcpk', 'wiik', '.ll.'], brow=(-3, -3, -3, -2), heavy=False,
        mouth=((-1, 0), (0, 0), (1, -1)), jaw=(.93, .2)),
    'priest': dict(       # gentle: round eyes, brows lifted in the middle, a soft smile, a rounder jaw
        eyes=['.kk.', 'kcpk', 'wiiw', '.ll.'], brow=(-3, -3, -2, -2), heavy=False,
        mouth=((-2, -1), (-1, 0), (0, 0), (1, -1)), jaw=(1.04, -.5)),
}


def features(ink, cls, head, p):
    H, hd, front, side = head['H'], head['hd'], head['front'], head['side']
    C = ink.color
    female = cc.FEMALE
    up = unit(H(0, 1) - H(0, 0))
    colours = {'k': 1, 'w': C['white'][3], 'c': C['white'][3], 'p': C['iris'][0], 'i': C['iris'][2], 'l': C['iris'][3]}
    brow = C['brow'][0] if cls == 'priest' else C['brow'][1 if female else 0]
    closed = p.get('eyes') == 'closed'
    if abs(up[0]) > .42:      # a rolled (falling or fallen) head: closed lids and a mouth, turned with the head
        for sx in (-1, 1):
            ex = sx * 4.25 * max(.28, front) + side * 3.4
            if abs(side) > .85 and sx * side < 0:
                continue
            ink.poly([H(ex - 2.4, -1.2), H(ex - 1, -2.3), H(ex + 1, -2.3), H(ex + 2.4, -1.2), H(ex + .9, -1.7), H(ex - .9, -1.7)], 1, hd - 5.8, False)
            ink.poly([H(ex - 2.2, 2.6), H(ex + 2.2, 2.9), H(ex + 2.0, 3.6), H(ex - 2.0, 3.4)], brow, hd - 5.8, False)
        mx = side * 4.7
        ink.poly([H(mx - 1.6, -7.4), H(mx + 1.6, -7.4), H(mx + 1.1, -8.4), H(mx - 1.1, -8.4)], C['mouth'][1], hd - 5.6, False)
        return

    def put(x, y, colour, depth=5.8):
        """One final pixel (resolve() samples the middle of each supersampled block)."""
        if 0 <= x < 160 and 0 <= y < 160:
            cell = (slice(y * SS, y * SS + SS), slice(x * SS, x * SS + SS))
            take = ink.z[cell] >= hd - depth
            ink.index[cell][take] = colour
            ink.z[cell][take] = hd - depth

    middle = H(side * 3.4, -1.4)
    mid, top = int(round(float(middle[0]))), int(round(float(middle[1]))) - 2
    spread = max(.3, front)
    gap = int(round(2.0 * spread))      # pixels between the face's middle and each eye's inner edge
    look = FACES[cls]
    art = look['eyes']
    lid_row = next(i for i, line in enumerate(art) if 'kk' in line)
    for sx in (-1, 1):
        if abs(side) > .85 and sx * side < 0:
            continue
        far = sx * side < -.35
        columns = 4 - (1 if far else 0)
        if abs(side) > .85:      # profile: the one eye sits just behind the brow line
            inner = int(round(float(middle[0]) + (2.2 * sx))) - (2 if sx > 0 else -2)
        else:
            inner = mid + gap if sx > 0 else mid - gap - 1
        at = lambda dx: inner + dx * sx
        if not closed:
            for row, line in enumerate(art):
                for dx, ch in enumerate(line):
                    if ch == '.' or dx >= columns:
                        continue
                    x = at(dx)
                    if ch in 'cp' and sx < 0:      # not mirrored: light from the upper left in both eyes
                        x = at(3 - dx)
                    put(x, top + row, colours[ch])
        else:      # lowered lids, curved the same way for every class
            for dx in range(columns):
                put(at(dx), top + (3 if dx in (1, 2) else 2), 1)
        if female:      # the lash flick from the outer end of the lid
            outer = min(columns, 4) - 1
            row = next((i for i, line in enumerate(art) if line[outer] == 'k'), lid_row)
            put(at(outer + 1), top + (2 if closed else max(0, row - 1) if cls != 'warrior' else row), 1)
        for dx in range(columns):
            level = look['brow'][dx]
            if female:      # thinner and a little higher, never touching the lashes
                put(at(dx), top + min(level, lid_row - 2), brow)
            else:
                put(at(dx), top + level, brow)
                if look['heavy'] and dx in (1, 2):
                    put(at(dx), top + level - 1, brow)
        if female and cls != 'hunter':
            for dx in (2, 3):
                put(at(dx), top + 5, C['blush'][2], 5.2)
        if cls == 'hunter':      # a cheek stripe under each eye
            for dx in (1, 2, 3):
                put(at(dx), top + (6 if female else 5), C['feather'][1], 5.65)
    nose = int(round(float(H(side * 5.4, -4.6)[0])))
    low = int(round(float(H(0, -7.9)[1])))
    put(nose if side > .3 else nose - 1 if side < -.3 else mid, low - 3, C['skin'][1], 5.5)
    mouth = int(round(float(H(side * 4.7, -7.9)[0])))
    line = look['mouth']
    ends = {min(dx for dx, _ in line), max(dx for dx, _ in line)}
    for dx, dy in line:
        if abs(side) > .85 and (dx < -2 or dx > 1):
            continue
        if dy < 0:
            colour = C['skin'][0]
        else:
            colour = (C['mouth'][0] if female else C['skin'][0]) if dx in ends else C['mouth'][1 if female else 0]
        put(mouth + dx, low + dy, colour, 5.6)
    if female:      # the lower lip
        put(mouth - 1, low + 1, C['mouth'][2], 5.6)
        put(mouth, low + 1, C['mouth'][2], 5.6)
    if cls == 'mage' and not female:      # the short goatee
        for dx, dy, tone in ((-2, 2, 1), (-1, 2, 2), (0, 2, 2), (1, 2, 1), (-1, 3, 2), (0, 3, 1)):
            put(mouth + dx, low + dy, C['hair'][tone], 5.65)


# ---------------------------------------------------------------------------------------------------------------- hair
def strip(points, widths):
    """The two edges of a tapered ribbon along screen points."""
    left, right = [], []
    for i, (q, w) in enumerate(zip(points, widths)):
        d = unit(points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)])
        s = V(-d[1], d[0])
        left.append(q + s * w)
        right.append(q - s * w)
    return left, right


def lock_shape(ink, xy, depths, widths, tone, shine):
    """One lock: a darker parting line round it, the body colour, and a streak of light along its lit side."""
    grad = (xy[0], xy[-1], depths[0], depths[-1])
    C = ink.color['hair']
    left, right = strip(xy, [w + .62 for w in widths])
    ink.poly(left + right[::-1], C[max(0, tone - 1)], .04, False, grad)
    left, right = strip(xy, widths)
    ink.poly(left + right[::-1], C[tone], 0, False, grad)
    if shine and tone < 3:
        n = len(xy)
        a, b = max(1, n // 7), max(3, n * 3 // 5)
        if left[n // 2][0] + left[n // 2][1] > right[n // 2][0] + right[n // 2][1]:
            left, right = right, left      # the lit edge is the upper left one
        edge = [q * .72 + c * .28 for q, c in zip(left[a:b], xy[a:b])]
        core = [q * .24 + c * .76 for q, c in zip(left[a:b], xy[a:b])]
        ink.poly(edge + core[::-1], C[tone + 1], -.03, False, grad)


def lock(ink, head, root, bend, tip, width, tone=2, bias=0., shine=False, samples=11):
    """A lock of hair from root to tip, curving through `bend` (all head-local)."""
    xy, depths, widths = [], [], []
    bend = (bend[0], min(bend[1], 10.6), bend[2])      # a fringe lies on the brow; further out it reads as a knob in profile
    if root[1] > 5 and tip[1] > 5 and 1.8 < abs(tip[0]) < 9.3:
        tip = (tip[0], tip[1], max(tip[2], 6.6))
    for i in range(samples):
        t = i / (samples - 1)
        q = [(1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c for a, b, c in zip(root, bend, tip)]
        uv, depth, _ = local(head, q)
        xy.append(uv)
        depths.append(depth + bias)
        widths.append(max(.22, width * (1 - t ** 1.7) ** .8))
    lock_shape(ink, xy, depths, widths, tone, shine)


def spline(points, per=7):
    pts = [np.array(q, float) for q in points]
    pts = [pts[0]] + pts + [pts[-1]]
    out = []
    for a, b, c, d in zip(pts, pts[1:], pts[2:], pts[3:]):
        for i in range(per):
            t = i / per
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(pts[-2])
    return out


SLIM = .74


def tress(ink, xf, points, widths, tone=2, push=0., shine=False, slim=None):
    """Long hair in body space: a spline through `points`, half width interpolated along `widths`. Everything is
    narrowed by SLIM: hair wider than the released hair would cover worn gear that used to show."""
    slim = SLIM if slim is None else slim
    points = [np.array((q[0] * slim, q[1], q[2]), float) for q in points]
    widths = [w * slim for w in widths]
    path = spline(points)
    projected = [ink.project(xf(q)) for q in path]
    xy = [q[0] for q in projected]
    depths = [q[1] - 1.3 + push for q in projected]
    n = len(path)
    ws = [float(np.interp(i / (n - 1), np.linspace(0, 1, len(widths)), widths)) * cc.PX for i in range(n)]
    lock_shape(ink, xy, depths, ws, tone, shine)


def cap(ink, head, front_edge, side_edge, back_edge, top, radius=11.15, jag=0., teeth=5, phase=.7, part=-.45):
    """The scalp: a rounded surface from a hairline (front, side and back heights) to the crown."""
    count = 28
    front_edge, side_edge = front_edge + 1.5, side_edge + 3.4
    stations = [(0, 1.0), (.3, 1.035), (.56, .955), (.78, .78), (.92, .52), (1.0, .24)]

    def edge(theta):
        c = math.cos(theta)
        if c >= 0:
            e = side_edge + (front_edge - side_edge) * min(1, c * 1.7) ** .8
        else:
            e = side_edge + (back_edge - side_edge) * (-c) ** .7
        if jag and c > .25:
            e -= jag * abs(math.sin(theta * teeth + phase))
        return e

    def vertex(ring, col):
        theta = col / count * math.tau
        t, scale = stations[ring]
        z = edge(theta) * (1 - t) ** 1.12 + top * (1 - (1 - t) ** 1.12)
        return (radius * scale * math.sin(theta) - 1.0 * t, radius * scale * math.cos(theta) * .83 - .7 * t, z)

    def face_of(corners, tone, bias=0.):
        projected = [local(head, q) for q in corners]
        planar(ink, [q[0] for q in projected], [q[1] for q in projected], ink.color['hair'][tone], -bias)

    last = len(stations) - 1
    for ring in range(last):
        for col in range(count):
            theta = (col + .5) / count * math.tau
            # Light in screen space: from the upper left. The shading stays put while the hair turns under it.
            across = math.sin(theta) * head['front'] + math.cos(theta) * head['side']
            tone = 1 if across > .56 or (ring == 0 and math.cos(theta) < .2) else 2
            face_of([vertex(ring, col), vertex(ring, col + 1), vertex(ring + 1, col + 1), vertex(ring + 1, col)], tone)
    peak = (-1.0, -.7, top + .5)
    for col in range(count):
        face_of([vertex(last, col), vertex(last, col + 1), peak], 2)
    # The broken ring of light round the crown.
    for col in range(count):
        theta = (col + .5) / count * math.tau
        across = math.sin(theta) * head['front'] + math.cos(theta) * head['side']
        if across < .38 and col % 4 != 3:
            low = .30 if col % 2 else .46
            a, b = np.array(vertex(2, col)), np.array(vertex(2, col + 1))
            c, d = np.array(vertex(3, col + 1)), np.array(vertex(3, col))
            face_of([a + (d - a) * low, b + (c - b) * low, b + (c - b) * .86, a + (d - a) * .86], 3, .06)
    # The parting runs from the crown to the brow and travels round with the head.
    for angle, tone, wide in ((part, 1, .07), (part + 2.5, 1, .05), (part - 2.2, 1, .05)):
        a, b = (angle - wide) / math.tau * count, (angle + wide) / math.tau * count
        for ring in (1, 2, 3):
            face_of([vertex(ring, a), vertex(ring, b), vertex(ring + 1, b), vertex(ring + 1, a)], tone, .09)


def back_of_head(ink, head, low=-9.):
    H, hd = head['H'], head['hd']
    C = ink.color['hair']
    ink.poly([H(*q) for q in [(-9.6, 5), (-10.6, 0), (-9.2, -6), (-5, low), (0, low - .8), (5, low), (9.2, -6), (10.6, 0), (9.6, 5), (5, 8.6), (-5, 8.6)]], C[2], hd - 5, False)
    ink.poly([H(*q) for q in [(3, 7.6), (9.4, 4.6), (10.4, 0), (9, -5.6), (5, low + .4), (1, low), (4.6, -3), (5.6, 4)]], C[1], hd - 5.04, False)
    ink.poly([H(*q) for q in [(-8, 3), (-6.4, 5), (-5.4, -3), (-6.6, low + 2.4)]], C[3], hd - 5.06, False)
    ink.poly([H(*q) for q in [(-1.2, 6), (.2, 6), (1.2, low + 1), (.4, low + .6)]], C[1], hd - 5.08, False)


# highest point a lock's bend and tip may reach (head units); only the cropped warrior keeps real spikes
SPIKE = {'warrior_man': (20.0, 20.0)}


def locks(ink, head, table):
    close = lambda q, limit: (q[0], q[1], min(q[2], limit))
    for root, bend, tip, width, tone, shine in table:
        bend, tip = close(bend, SPIKE.get(head.get('style'), (16.2, 15.0))[0]), close(tip, SPIKE.get(head.get('style'), (16.2, 15.0))[1])
        lock(ink, head, root, bend, tip, width, tone, shine=shine)


def mirrored(rows):
    flip = lambda q: (-q[0], q[1], q[2])
    return rows + [(flip(a), flip(b), flip(c), w, t, False) for a, b, c, w, t, _ in rows]


def hair(ink, cls, head, xf, p, hat, dying=False, within=None):
    """Each class's own hairstyle for each body. Long hair is left off under headgear for women, as released."""
    sway = float(p.get('sway', 0))
    female = cc.FEMALE
    if female:
        lie = xf
        if dying:      # a fallen woman's hair lies on the ground; it never goes through it
            def lie(a):
                q = xf(a)
                return V(q[0], q[1], max(1.4, q[2]))
        long_hair(ink, cls, head, lie, sway, hat, within)

    head = {**head, 'style': cls + ('_woman' if female else '_man')}

    def draw(part):
        if female:
            FEMALE_HAIR[cls](part, head, sway, hat)
        else:
            MALE_HAIR[cls](part, head, sway, hat)

    low = None
    if within is not None:      # below the ears the head's own hair is trimmed like the hanging hair
        origin = head['H'](0, 0)
        up = unit(head['H'](0, 1) - origin)
        rows_, cols = np.mgrid[0:within.shape[0], 0:within.shape[1]]
        height = (cols / SS - origin[0]) * up[0] + (rows_ / SS - origin[1]) * up[1]
        low = within | (height > -1.5)
    if head['front'] < -.4:
        group(ink, lambda part: back_of_head(part, head, -8. if cls in ('warrior', 'priest') else -9.6), within=low)
    group(ink, draw, within=low)


def warrior_male(ink, head, sway, hat):
    cap(ink, head, 6.6, -.8, -7.0, 15.4, 11.0, jag=1.4, teeth=6)
    rows = [  # a short, rough crop swept up and back off the brow
        ((-1, 7, 11), (-5, 11, 12), (-8.6, 8, 5.4), 2.5, 2, False), ((1.4, 7, 11), (4, 11, 11), (8.4, 8, 6.6), 2.4, 2, False),
        ((-3, 7.6, 10), (0, 11.4, 9.6), (2.6, 10, 5.2), 2.1, 2, True),
        ((-10, -.2, 5), (-11, -.2, 0), (-9.4, .4, -4.8), 1.5, 1, False), ((10, -.2, 5), (11, -.2, 0), (9.4, .4, -4.8), 1.5, 1, False),
        ((-5, -8, -1), (-6, -9.6, -5), (-5.6, -7.4, -9.4), 2.0, 1, False), ((5, -8, -1), (6, -9.6, -5), (5.6, -7.4, -9.4), 2.0, 1, False),
        ((0, -9, -1), (0, -10.4, -5), (.6, -8, -10), 2.2, 1, False)]
    if not hat:
        rows += [((-4, 2, 13), (-8, 3, 19), (-12.4, 0, 17), 2.4, 2, True), ((-1, 3, 14), (-1, 4, 22), (-5.4, 1, 22.4), 2.6, 2, True),
                 ((2, 2, 14), (6, 3, 21), (2.4, 0, 22.8), 2.5, 2, False), ((4, 0, 13), (10, 1, 19), (10.4, -3, 17), 2.4, 2, False),
                 ((0, -4, 13), (2, -9, 18), (-3, -12, 13), 2.7, 2, False), ((6, -4, 11), (11, -8, 13), (11, -9, 6.6), 2.2, 1, False),
                 ((-6, -4, 11), (-11, -8, 13), (-11.4, -9, 6.6), 2.2, 2, False)]
    locks(ink, head, rows)


def mage_male(ink, head, sway, hat):
    cap(ink, head, 6.8, -1.6, -8.4, 15.6, 11.2, part=-.9)
    rows = [  # long swept-back hair parted high on one side
        ((-4.6, 7.4, 12.6), (3, 12, 12), (8.6, 8.4, 4.4), 3.2, 2, True), ((-4.6, 7.4, 12.6), (-8, 10.6, 10), (-10, 6, .6), 2.5, 2, True),
        ((-2, 6, 13.6), (6, 7, 14.6), (11, 2, 5), 2.4, 2, False),
        ((-10, -1.2, 6), (-12.4, -1.6, -2), (-10.6 - sway * .3, -.6, -9.6), 2.4, 2, False), ((10, -1.2, 6), (12.4, -1.6, -2), (10.6 - sway * .3, -.6, -9.6), 2.4, 1, False),
        ((-6, -7, 4), (-9, -10, -4), (-7.6 - sway * .5, -8.4, -12), 3.0, 2, False), ((6, -7, 4), (9, -10, -4), (7.6 - sway * .5, -8.4, -12), 3.0, 1, False),
        ((0, -8, 5), (0, -11, -4), (-.6 - sway * .6, -9, -13), 3.4, 2, True)]
    if not hat:
        rows += [((-3, 2, 14.6), (2, -2, 19), (7, -8, 12), 3.0, 2, True), ((1, 4, 14.8), (8, 0, 18), (11.6, -5, 9), 2.4, 2, False)]
    locks(ink, head, rows)


def hunter_male(ink, head, sway, hat):
    cap(ink, head, 6.6, -1.0, -7.2, 15.2, 11.0, jag=1.0, teeth=4, part=.6)
    rows = [  # a windswept fringe
        ((3.6, 7.6, 12), (-2, 12, 11), (-8.4, 8.6, 3.4), 3.0, 2, True), ((4.4, 7.6, 12), (1, 12, 10), (-1.4, 10.4, 4.0), 2.1, 2, False),
        ((4, 7.6, 12), (8, 10.4, 9), (8.8, 7.6, 3.0), 2.2, 2, False),
        ((-10, -.4, 6), (-11.6, -.4, 0), (-9.8, .2, -6.4), 1.7, 2, False), ((10, -.4, 6), (11.6, -.4, 0), (9.8, .2, -6.4), 1.7, 1, False),
        ((-5, -8, 0), (-7, -10, -5), (-6, -7.6, -10), 2.2, 1, False), ((5, -8, 0), (7, -10, -5), (6, -7.6, -10), 2.2, 1, False)]
    if not hat:
        rows += [((1, 0, 14.6), (-5, 2, 19), (-10.6, 2, 13.4), 2.2, 2, True), ((2, -2, 14.4), (6, -2, 16.4), (8.6, -6, 12), 2.0, 2, False),
                 ((0, -5, 13), (-3, -10, 15.4), (-7, -11.4, 9), 2.3, 2, False)]
    locks(ink, head, rows)


def assassin_male(ink, head, sway, hat):
    cap(ink, head, 6.4, -2.4, -8.0, 14.2, 11.0, jag=1.8, teeth=5, phase=.2, part=.9)
    rows = [  # a long, sharp fringe that falls across one eye
        ((5, 7.4, 12), (-2, 12.4, 10), (-7.8, 9.8, -.4), 3.0, 2, True), ((5, 7.4, 12), (2, 12.4, 8), (-1, 10.6, 1.6), 1.9, 2, False),
        ((5.4, 7.4, 12), (9.6, 9.6, 8), (8.6, 7.2, -1.4), 2.1, 2, False),
        ((-10, -.6, 7), (-12, -.4, -1), (-9.4, .4, -9.4), 2.0, 2, True), ((10, -.6, 7), (12, -.4, -1), (9.4, .4, -9.4), 2.0, 1, False),
        ((-6, -8, 2), (-10, -10, -3), (-11.6 - sway * .4, -7, -9), 2.6, 2, False), ((6, -8, 2), (10, -10, -3), (11.6 - sway * .4, -7, -9), 2.6, 1, False),
        ((-2, -9, 1), (-4, -11, -6), (-4.6 - sway * .6, -9, -13), 2.3, 1, False), ((2, -9, 1), (4, -11, -6), (3.4 - sway * .6, -9, -13), 2.3, 2, False)]
    if not hat:
        rows += [((-3, 0, 13), (-7, -2, 18.4), (-12, -5, 14), 2.4, 2, True), ((1, -1, 13.4), (2, -5, 20), (-3.4, -9, 17.4), 2.6, 2, False),
                 ((4, -2, 12.4), (8, -6, 14.4), (10, -9, 9), 2.3, 1, False)]
    locks(ink, head, rows)


def priest_male(ink, head, sway, hat):
    cap(ink, head, 7.4, -2.0, -7.6, 14.8, 11.1, part=0.)
    rows = mirrored([  # parted in the middle, soft and curling in at the jaw
        ((-.4, 8, 13), (-6, 12, 11), (-8.8, 8.4, 3.2), 3.0, 2, True), ((-1, 6, 14), (-10, 7, 11), (-11, 3.6, -1), 2.6, 2, False),
        ((-9.6, -1.4, 6), (-12.6, -1.4, -4), (-8.4, 0, -9.4), 2.5, 2, False),
        ((-5, -7.6, 4), (-10.4, -9, -4), (-5.4, -7.4, -10), 3.2, 1, False)])
    rows += [((0, -8.6, 4), (0, -11, -3), (0, -8.4, -10.4), 3.4, 2, False)]
    if not hat:
        rows += [((0, 2, 14.6), (-5, -1, 17.6), (-10.4, -4, 11), 2.4, 2, False), ((0, 2, 14.6), (5, -1, 17.6), (10.4, -4, 11), 2.4, 2, False)]
    locks(ink, head, rows)


def warrior_female(ink, head, sway, hat):
    cap(ink, head, 6.8, -2.0, -7.4, 15.4, 11.15, part=-.7)
    rows = [  # a heavy side-swept fringe over a braid
        ((-5, 7.6, 12.4), (1, 12.4, 11), (8.8, 8.2, 3.2), 3.4, 2, True), ((-5, 7.6, 12.4), (-8.6, 11, 9), (-9.4, 7, -.4), 2.4, 2, False),
        ((-4, 7.8, 12), (-1, 12.2, 8.4), (3.4, 10, 4.2), 1.8, 2, False),
        ((-9.8, -.4, 5), (-11.6, -.2, -5), (-8.8, .6, -13), 2.0, 2, True), ((9.8, -.4, 5), (11.6, -.2, -5), (8.8, .6, -13), 2.0, 1, False),
        ((-5, -7.6, 3), (-9.6, -9.6, -3), (-4.6, -8, -9.6), 3.0, 2, False), ((5, -7.6, 3), (9.6, -9.6, -3), (4.6, -8, -9.6), 3.0, 1, False)]
    if not hat:
        rows += [((-2, 1, 14), (3, -2, 17), (8, -7, 12.4), 3.0, 2, True), ((-3, -1, 14.6), (-8, -4, 17.6), (-11, -7, 10), 2.4, 2, False)]
    locks(ink, head, rows)


def mage_female(ink, head, sway, hat):
    cap(ink, head, 7.0, -3.0, -9.0, 16.0, 11.3, part=-.35)
    rows = [  # a soft parted fringe and waved side locks
        ((-3, 8, 13), (-8, 12, 10), (-9.2, 8, 1.0), 2.9, 2, True), ((-3, 8, 13), (-1, 12.6, 9.6), (-3.2, 10.4, 4.4), 2.1, 2, False),
        ((-2.4, 8, 13.4), (5, 12.4, 12), (9.2, 8, 2.2), 3.4, 2, True), ((-2, 8, 13), (2, 12.4, 9), (4.4, 10, 4.6), 1.9, 2, False),
        ((-10, -1.2, 6), (-13.4, -.8, -4), (-9.4, .2, -10), 2.6, 2, False), ((10, -1.2, 6), (13.4, -.8, -4), (9.4, .2, -10), 2.6, 1, False),
        ((-5.4, -7.6, 3), (-11, -9, -5), (-6.4, -8, -12), 3.3, 2, False), ((5.4, -7.6, 3), (11, -9, -5), (6.4, -8, -12), 3.3, 1, False)]
    if not hat:
        rows += [((-3, 1, 14.4), (-9, -1, 16), (-12, -4, 8.4), 2.8, 2, True), ((-2, 1, 14.4), (6, -1, 16.4), (11.8, -5, 9), 3.0, 2, False)]
    locks(ink, head, rows)


def hunter_female(ink, head, sway, hat):
    cap(ink, head, 6.8, -2.4, -7.8, 15.4, 11.15, part=.55)
    rows = [  # a windswept fringe and a high tail
        ((3.4, 7.8, 12.4), (-2, 12.4, 11.6), (-9, 8.4, 2.0), 3.2, 2, True), ((4, 7.8, 12.4), (0, 12.6, 9), (-2.6, 10.4, 3.8), 1.9, 2, False),
        ((3.8, 7.8, 12.4), (9, 10.6, 9), (9.4, 7.2, .8), 2.4, 2, False),
        ((-9.8, -.4, 5), (-12, -.2, -4), (-9.2, .6, -12), 1.9, 2, True), ((9.8, -.4, 5), (12, -.2, -4), (9.2, .6, -12), 1.9, 1, False),
        ((-5, -7.6, 4), (-9.4, -9.4, -2), (-4.4, -8, -9), 3.0, 2, False), ((5, -7.6, 4), (9.4, -9.4, -2), (4.4, -8, -9), 3.0, 1, False)]
    if not hat:
        rows += [((0, -5, 13.6), (-4, -10, 20), (-2 - sway, -14, 13), 3.4, 2, True), ((1, -5, 13.6), (5, -10, 19), (5 - sway, -13, 9), 2.4, 1, False),
                 ((-1, 0, 14), (-7, 0, 16.4), (-11, -3, 11), 2.0, 2, False)]
    locks(ink, head, rows)


def assassin_female(ink, head, sway, hat):
    cap(ink, head, 6.6, -3.2, -8.4, 14.4, 11.1, jag=1.2, teeth=6, part=.85)
    rows = [  # a sharp fringe cut on a slant, long straight side locks
        ((4.6, 7.4, 12), (-1, 12.4, 10), (-8.4, 9.4, .4), 3.2, 2, True), ((4.6, 7.4, 12), (1, 12.4, 8.4), (-2.4, 10.6, 2.6), 1.9, 2, False),
        ((5, 7.4, 12), (6, 12, 9), (3.6, 10, 3.8), 1.7, 2, False), ((5.4, 7.4, 12), (9.8, 9.8, 7.6), (9, 7.2, -2), 2.2, 2, False),
        ((-9.8, -.4, 6), (-11.4, 0, -5), (-9.2, .6, -14), 2.2, 2, True), ((9.8, -.4, 6), (11.4, 0, -5), (9.2, .6, -14), 2.2, 1, False),
        ((-5.4, -7.8, 3), (-9.8, -9.6, -3), (-6.6, -8, -11), 3.0, 2, False), ((5.4, -7.8, 3), (9.8, -9.6, -3), (6.6, -8, -11), 3.0, 1, False)]
    if not hat:
        rows += [((-3, -1, 12.6), (-8, -4, 15.6), (-12.4, -8, 10.4), 2.4, 2, True), ((1, -2, 12.6), (4, -7, 16.4), (-1, -11, 13), 2.6, 2, False),
                 ((4.4, -2, 12.4), (10, -5, 15.4), (12.4, -8, 8), 2.2, 1, False)]
    locks(ink, head, rows)


def priest_female(ink, head, sway, hat):
    cap(ink, head, 7.6, -3.2, -8.6, 15.2, 11.2, part=0.)
    rows = mirrored([  # parted in the middle, long locks framing the cheeks
        ((-.4, 8, 13.4), (-5.6, 12.4, 12), (-9.2, 8.4, 3.0), 3.1, 2, True), ((-.6, 8, 13), (-3, 12.4, 9.6), (-6.6, 10, 4.6), 1.7, 2, False),
        ((-9.2, -.2, 6), (-12.4, .2, -6), (-8.6, .8, -15), 2.5, 2, False),
        ((-5.4, -7.8, 3), (-10.4, -9.4, -5), (-6.2, -8, -13), 3.3, 1, False)])
    rows += [((0, -8.8, 4), (0, -11.4, -4), (0, -9, -13), 3.6, 2, False)]
    if not hat:
        rows += [((0, 2, 13.8), (-6, -1, 15.8), (-11.4, -5, 8), 2.5, 2, False), ((0, 2, 13.8), (6, -1, 15.8), (11.4, -5, 8), 2.5, 2, False)]
    locks(ink, head, rows)


MALE_HAIR = dict(warrior=warrior_male, mage=mage_male, hunter=hunter_male, assassin=assassin_male, priest=priest_male)
FEMALE_HAIR = dict(warrior=warrior_female, mage=mage_female, hunter=hunter_female, assassin=assassin_female, priest=priest_female)


def long_hair(ink, cls, head, xf, sway, hat, within=None):
    """The hair that hangs down the body. It keeps to the line of the released hair, which cloaks and armour expect."""
    if hat:
        return
    s = sway
    if cls == 'warrior':      # a thick plait to the small of the back, tied with a ribbon
        def plait(part):
            spine = spline([(0, -6, 82), (s * .5, -9.2, 70), (s * 1.4, -10.2, 56), (s * 2.3, -10.8, 42), (s * 2.8, -10.8, 31)], 5)
            for i in range(0, len(spine) - 3, 3):
                a, b = spine[i], spine[min(i + 4, len(spine) - 1)]
                half = 3.8 - 2.2 * i / len(spine)
                lean = 1 if (i // 3) % 2 else -1
                tress(part, xf, [a + V(lean * half * .75, 0, 0), (a + b) / 2, b - V(lean * half * .55, 0, 0)], [half * .35, half, half * .2], 2 if lean > 0 else 1, -.02 * i, lean > 0, 1.)
            tress(part, xf, [spine[-1], spine[-1] + V(s * .4, 0, -5)], [2.3, .3], 2, -1.2, False, 1.)
        group(ink, plait, within=within)
        group(ink, lambda part: limb(part, xf((-2.0 + s * 2.8, -10.9, 31.5)), xf((2.0 + s * 2.8, -10.9, 31.5)), [(0, 1.2), (1, 1.2)], 'plume', 2, -1.0))
    elif cls == 'mage':       # waves to the hips
        def waves(part):
            for x, tone, end, wave, shine in ((-6.2, 1, 27, -2.4, False), (6.2, 1, 27, 2.4, False), (-2.6, 2, 23, 1.8, True), (3.0, 2, 25, -1.8, False)):
                tress(part, xf, [(x * .55, -5.4, 84), (x * 1.25 + wave * .5, -8.4, 68), (x * 1.2 - wave * .6 + s * .6, -9.8, 54),
                                 (x * 1.45 + wave + s, -10.4, 40), (x * .95 + s * 1.5, -11, end)], [2.8, 4.6, 4.0, 3.6, .35], tone, 0 if tone == 1 else -.35, shine)
            tress(part, xf, [(0, -5.8, 82), (-1.8, -9.9, 62), (1.6 + s * .8, -10.6, 46), (-.4 + s * 1.4, -11.2, 33)], [2.6, 3.4, 2.4, .3], 2, -.6, True)
        group(ink, waves, within=within)
    elif cls == 'hunter':     # the high tail, falling to the waist
        def tail(part):
            tress(part, xf, [(0, -6, 91), (s * .4, -11.2, 82), (1.4 + s * 1.2, -12.4, 68), (s * 2.2, -13, 52), (-.6 + s * 2.6, -12, 33)], [2.6, 6.0, 5.2, 3.6, .3], 1)
            tress(part, xf, [(-.6, -6.4, 91), (-2 + s * .4, -11.8, 80), (-2.6 + s * 1.4, -12.8, 66), (-4 + s * 2, -12.4, 48)], [1.8, 3.4, 2.6, .3], 2, -.4, True)
            tress(part, xf, [(.8, -6.4, 91), (3 + s * .4, -11.6, 80), (4.6 + s * 1.6, -12.6, 64), (3.4 + s * 2.4, -12.8, 44)], [1.6, 2.8, 2.2, .3], 2, -.45, False)
        group(ink, tail, within=within)
        group(ink, lambda part: limb(part, xf((-1.9, -6.4, 90.6)), xf((1.9, -6.4, 90.6)), [(0, 1.25), (1, 1.25)], 'feather', 2, -1.4))
    elif cls == 'assassin':   # long straight hair with split ends
        def straight(part):
            for x, tone, end, shine in ((-6.4, 1, 27, False), (6.4, 1, 28, False), (-2.6, 2, 30, True), (2.8, 2, 24, False)):
                tress(part, xf, [(x * .55, -5, 84), (x * 1.15, -8.2, 68), (x * 1.3 + s * .9, -9.8, 48), (x * 1.05 + s * 1.9, -11, end)], [2.7, 4.2, 3.4, .25], tone, 0 if tone == 1 else -.35, shine)
            tress(part, xf, [(0, -5.6, 82), (.4 + s * .5, -9.8, 62), (s * 1.4, -10.8, 40)], [2.4, 3.0, .25], 2, -.6, True)
        group(ink, straight, within=within)
    else:                     # the Priest's very long hair
        def veil(part):
            for x, tone, end, wave, shine in ((-6.6, 1, 24, -1.0, False), (6.6, 1, 24, 1.0, False), (-2.7, 2, 16, .8, True), (2.9, 2, 18, -.8, False)):
                tress(part, xf, [(x * .55, -5.4, 84), (x * 1.2, -8.6, 68), (x * 1.25 + wave + s * .6, -10, 46), (x * 1.0 - wave + s * 1.3, -10.8, 30), (x * .65 + s * 1.6, -11, end)], [2.8, 4.4, 4.0, 3.0, .3], tone, 0 if tone == 1 else -.35, shine)
            tress(part, xf, [(0, -5.8, 82), (0, -9.9, 60), (s * .9, -10.8, 40), (s * 1.5, -11.2, 20)], [2.6, 3.4, 2.8, .3], 2, -.6, True)
        group(ink, veil, within=within)
    # A lock over each shoulder in front of the ear.
    length = {'warrior': 68, 'mage': 56, 'hunter': 63, 'assassin': 60, 'priest': 49}[cls]
    for sx in (-1, 1):
        group(ink, lambda part, sx=sx: tress(part, xf, [(sx * 9.2, -1.4, 86), (sx * 10.3, -.6, 80), (sx * 9.6, .5, (80 + length) / 2), (sx * 9.0 + s * .3, .7, length)],
                                             [1.3, 1.7, 1.35, .2], 2 if sx < 0 else 1, 0, sx < 0, 1.), within=within)


# ------------------------------------------------------------------------------------------------------------ the whole
def priest_marks(ink, head, p, joints, hat):
    """The Priest keeps the sun circlet and the holy light in the free palm."""
    H, hd, front, side = head['H'], head['hd'], head['front'], head['side']
    C = ink.color
    if p['light'] > .05:
        lc, ld = ink.project(joints['L']['hand'] + V(0, 0, 6.5))
        for r, inner, tone, outline, push in ((4.6, .34, 1, True, 6), (3.4, .38, 2, False, 6.2), (1.7, .55, 3, False, 6.4)):
            r *= p['light']
            star = [lc + V(math.sin(i * math.pi / 4), math.cos(i * math.pi / 4)) * r * (1 if i % 2 == 0 else inner * 1.6) for i in range(8)]
            ink.poly(star, C['glow'][tone], ld - push, outline)
    lift = 6.3 if hat else 6.6
    if front >= -.4:
        ink.poly([H(*q) for q in [(-10.8, 5.6), (-6, 8.4), (0, 9.4), (6, 8.4), (10.8, 5.6), (10.8, 4.2), (6, 7), (0, 8), (-6, 7), (-10.8, 4.2)]], C['gold'][2], hd - lift, False)
        gx = side * 7.5
        ink.poly([H(gx, 11.4), H(gx + 2.1, 8.8), H(gx, 6.6), H(gx - 2.1, 8.8)], C['gold'][2], hd - lift - .05, False)
        ink.poly([H(gx, 10.4), H(gx + 1.2, 8.8), H(gx, 7.4), H(gx - 1.2, 8.8)], C['glow'][2], hd - lift - .1, False)
        ink.poly([H(gx, 9.8), H(gx + .6, 8.9), H(gx, 8.1), H(gx - .6, 8.9)], C['glow'][3], hd - lift - .15, False)


MARGIN = 1      # how far (pixels) hanging hair may reach past the released outline


def draw(cls, clip, facing, k, hat=False, old=None):
    """The new art alone, before the fit rule. -> (cc.Ink, palette)"""
    module = g.maker(cls)
    palette, C = palette_for(module)
    p, psi, R, xf, joints = pose_of(module, cls, clip, facing, k)
    ink = cc.Ink(psi, C)
    head = cc.head_frame(ink, xf, psi, p, turn=HEAD_TURN[cls])
    w = 1.13 if cls == 'warrior' and not cc.FEMALE else 1.04 if cls == 'warrior' else 1.
    if cc.FEMALE:
        w *= .93
    rows = profile(cls)
    for key in 'LR':
        leg(ink, cls, joints[key], w)
    trunk(ink, xf, rows, cls)
    clothes(ink, cls, xf, rows)
    neck(ink, xf, w)
    shoulders_slope(ink, xf, w)
    for key in 'LR':
        arm(ink, cls, joints[key], R, w)
    seen = face(ink, cls, head, p)
    if seen:
        ears(ink, head)
    within = None
    if old is not None and cc.FEMALE:
        grown = ndi.binary_dilation(old[0], structure=np.ones((3, 3), bool), iterations=MARGIN) if MARGIN else old[0]
        within = np.repeat(np.repeat(grown, SS, 0), SS, 1)
    hair(ink, cls, head, xf, p, hat, clip == 'die', within)
    if cls == 'priest':
        priest_marks(ink, head, p, joints, hat)
    return ink, palette


def despeckle(index, colour):
    """Turn single stray pixels inside the hair (broken parting lines, lone glints) into their surroundings."""
    hair_ids = set(colour['hair'])
    kinds = np.isin(index, list(hair_ids))
    out = index.copy()
    for _ in range(2):
        source = out.copy()
        for y, x in zip(*np.nonzero(kinds[1:-1, 1:-1])):
            y, x = y + 1, x + 1
            around = [int(source[y - 1, x]), int(source[y + 1, x]), int(source[y, x - 1]), int(source[y, x + 1])]
            if int(source[y, x]) in around:
                continue
            near = [v for v in around if v in hair_ids]
            if len(near) >= 3:
                out[y, x] = max(set(near), key=near.count)
        inner = (source == 1)
        for y, x in zip(*np.nonzero(inner[1:-1, 1:-1])):
            y, x = y + 1, x + 1
            around = [int(source[y - 1, x]), int(source[y + 1, x]), int(source[y, x - 1]), int(source[y, x + 1])]
            if all(v in hair_ids for v in around):
                out[y, x] = max(set(around), key=around.count)
    return out


def fit_depth(index, depth, old_opaque, old_depth):
    """Keep gear in front (see the module text). Depths are in rig units; old_depth only matters where old_opaque."""
    opaque = index > 0
    out = depth.copy()
    over = opaque & old_opaque
    out[over] = np.maximum(depth[over], old_depth[over])
    out[opaque & ~old_opaque] += REACH
    out[(index == 1) & ~old_opaque] += REACH_CONTOUR - REACH
    return out


def render(cls, clip, facing, k, hat=False, old=None):
    """-> (index, depth), palette. `old` = (opaque, depth) of the released body in this pose, for the fit rule."""
    ink, palette = draw(cls, clip, facing, k, hat, old)
    index, depth = ink.resolve(clip in ('hurt', 'die') and k == 0)
    index = despeckle(index, ink.color)
    if old is not None:
        depth = fit_depth(index, depth, *old)
    if cls in skirt_legs.CLASSES:      # trousers stay behind the near side of the robe (see skirt_legs.py)
        xf = pose_of(g.maker(cls), cls, clip, facing, k)[3]
        depth = skirt_legs.push(cls, clip, lambda: despeckle(ink.resolve()[0], ink.color), ink.color['pants'],
                                lambda point: ink.project(xf(V(*point))), depth)
    return (index, depth), palette
