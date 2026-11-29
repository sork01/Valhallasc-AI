"""The Tidekin body, drawn from nothing on the game's own joint rig so every worn layer keeps fitting.

render(cls, clip, facing, k, hat) -> ({'body': (index, depth), 'tail': (index, depth)}, palette) for one frame.
The tail is its own layer so that the compositor can lay it over a worn cloak.

The skeleton, limb radii, torso, head transform and depth convention are the ones each class's equipment is drawn
with. Everything that makes the race (head, eyes, ear fins, crest, tide locks, gills, arm and calf fins, webbed
hands, flipper feet, tail) is new. `hat` is the body worn under headgear: no crest or long locks and smaller ear
fins that always stay behind the head piece.

Colour rules: skin, head locks ('hair') and brows use the class ramps, so the creator's skin and hair choices still
recolour them; eyes use the class iris. Fins, pearls and eye rims use fixed ramps that are not recoloured.

The rig loader and the fall are the Mothkin rebuild's (../../mothkin-race-20261128/body): the same fall means the
worn gear drawn for it fits both races.

Head-local points are (x, forward, up) around the head centre, as `turned` projects them; body points are the rig's.
"""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'mothkin-race-20261128' / 'body'))
import death  # noqa: E402
import gamerig as g  # noqa: E402
from mothkin_body import HEAD_TURN, on_surface, pose_of, surface, turned  # noqa: E402
import skirt_legs  # noqa: E402  (mothkin_body puts its folder on the path)

cc = g.cc
V, unit = cc.V, cc.unit

# Fixed Tidekin ramps, dark to light (the live race's sea-greens, extended).
TIDE = {
    'fin': ['#1f474c', '#337378', '#4fa39b', '#98d5bf'],      # membranes
    'pearl': ['#77a8a2', '#b2d9cb', '#e1f2e3', '#fbfbe9'],    # markings, spine tips, tail underside
    'deep': ['#08161d', '#102a34', '#1d4a54', '#3a7578'],     # eye rims and claws
}
# How much farther anything past the body's silhouette counts, so that worn pieces win where the two overlap.
REACH = 20
# How far the fins and locks have gone limp and the tail has dropped to the floor, per death frame.
DROOP = [0, 0, 0, .15, .5, .4, .85, 1.0]
FLOOR = [0, .12, .35, .7, 1.0, .9, 1.0, 1.0]


def palette_for(module):
    palette, color = list(module.PALETTE), dict(module.COLOR)
    for name, ramp in TIDE.items():
        assert not set(ramp) & set(palette), (name, 'collides with a class colour')
        color[name] = [len(palette) + i for i in range(4)]
        palette += ramp
    assert len(palette) <= 255
    return palette, color


def render(cls, clip, facing, k, hat=False):
    module = g.maker(cls)
    palette, C = palette_for(module)
    p, psi, R, xf, joints = pose_of(module, cls, clip, facing, k)
    ink = cc.Ink(psi, C)
    head = cc.head_frame(ink, xf, psi, p, turn=HEAD_TURN[cls])
    sway = float(p.get('sway', 0))
    phase = math.tau * k / module.CLIPS[clip][1]
    droop = DROOP[k] if clip == 'die' else 0
    if clip in ('idle', 'walk'):
        sway += math.sin(phase) * .6
    body(ink, cls, p, R, xf, joints)
    back = cc.Ink(psi, C)
    tail(back, xf, clip, k, phase)
    on_surface(ink, lambda coat: gills(coat, xf), lift=5)
    if not hat:
        if cc.FEMALE:      # lying on the body, so that anything worn there covers them
            hanging(ink, head, lambda coat: back_locks(coat, xf, sway, droop))
        crest(ink, head, sway, droop)
    face(ink, head, p, cls)
    locks(ink, head, hat, sway, droop)
    def fins(coat):
        for sx in (-1, 1):
            ear_fin(coat, head, sx, hat, sway, droop)
    protruding(ink, fins)
    if cls == 'priest':
        priest_marks(ink, head, p, joints, hat)
    flash = clip in ('hurt', 'die') and k == 0
    index, depth = ink.resolve(flash)
    behind = back.resolve(flash)
    if cls in skirt_legs.CLASSES:      # trousers stay behind the near side of the robe (see skirt_legs.py)
        depth = skirt_legs.push(cls, clip, lambda: ink.resolve()[0], C['pants'], lambda point: ink.project(xf(V(*point))), depth, under=behind)
    return {'body': (index, depth), 'tail': behind}, palette


# ---------------------------------------------------------------------------------------------------------------- body
def mix(a, b, t):
    return a + (b - a) * t


def body(ink, cls, p, R, xf, joints):
    if cls == 'warrior':
        w = 1.05 if cc.FEMALE else 1.15
        cc.base_body(ink, xf, joints, R, w=w, torso_width=8.8, torso_depth=4)
    else:
        cc.base_body(ink, xf, joints, R)
        w = 1.
    if cc.FEMALE:
        w *= .92
    C = ink.color
    for sx, key in ((-1, 'L'), (1, 'R')):
        j = joints[key]
        shoulder, elbow, hand, knee, ankle = j['shoulder'], j['elbow'], j['hand'], j['knee'], j['ankle']
        outer = R @ V(sx, -.5, 0)

        def arm_marks(coat):      # two pearl spots on the upper arm
            for t, r in ((.42, .95), (.72, .65)):
                xy, z = coat.project(mix(shoulder, elbow, t) + outer * .5 * w)
                dot(coat, xy, r, C['pearl'][1], z - 2.6)
        on_surface(ink, arm_marks, lift=3)

        along = unit(hand - elbow)
        # Forearm fin: two rays flaring back from the elbow.
        out = unit(R @ V(sx * 1.0, -.85, .1))
        root = mix(elbow, hand, .66)
        tip1, notch = mix(elbow, hand, .36) + out * 5.2 * w, mix(elbow, hand, .12) + out * 3.0 * w
        tip2, end = elbow + out * 5.0 * w - along * 2.6, elbow + out * 1.0 * w - along * .6

        def arm_fin(coat):
            surface(coat, [root, tip1, notch, tip2, end, mix(elbow, hand, .3)], 'fin', 2, -1.2)
            for tip in (tip1, tip2):
                ray(coat, mix(elbow, hand, .22) + out * 1.2, tip, .45, C['fin'][3], -1.35)
        on_surface(ink, arm_fin, lift=3)

        # Webbed three-fingered hands, inside the reach of a glove.
        across = R @ V(1, 0, 0)
        base = hand + along * .5
        tips = [base + along * (2.9 if off == 0 else 2.4) + across * off * 1.55 * w for off in (-1, 0, 1)]
        web = [base - across * 1.4 * w, tips[0], mix(tips[0], tips[1], .5) - along * .8, tips[1],
               mix(tips[1], tips[2], .5) - along * .8, tips[2], base + across * 1.4 * w]
        surface(ink, web, 'fin', 2, -.3)
        for tip in tips:
            xy, z = ink.project(tip)
            dot(ink, xy, .55, C['pearl'][1], z - .45)

        # Calf fin above the ankle.
        rear = unit(V(sx * .75, -1, 0))

        def calf_fin(coat):
            a, b = mix(ankle, knee, .62), mix(ankle, knee, .38) + rear * 5.0 * w
            c, d = mix(ankle, knee, .22) + rear * 2.6 * w, mix(ankle, knee, .08) + rear * 4.2 * w
            surface(coat, [a, b, c, d, ankle + rear * .6], 'fin', 2, -1.3)
            for tip in (b, d):
                ray(coat, mix(ankle, knee, .24), tip, .5, C['pearl'][1], -1.45)
        on_surface(ink, calf_fin, lift=3.5)

        # Flipper feet: a broad sole fanning into three webbed toes.
        heel, toe = ankle + V(0, -1, -1.5), ankle + V(0, 3.4, -2)
        ink.bone(heel, toe, 1.9 * w, 2.2 * w, 'skin', -.15, 2)
        toes = [toe + V(off * 2.5 * w, 2.8 if off == 0 else 1.9, -.5) for off in (-1, 0, 1)]
        flipper = [toe + V(-2.0 * w, -1.2, .1), toes[0], mix(toes[0], toes[1], .5) + V(0, -1.1, 0), toes[1],
                   mix(toes[1], toes[2], .5) + V(0, -1.1, 0), toes[2], toe + V(2.0 * w, -1.2, .1)]
        surface(ink, flipper, 'fin', 1, -.2)
        for t in toes:
            ray(ink, toe + V(0, -.8, .3), t, .5, C['skin'][3], -.35)


def dot(ink, xy, r, colour, z):
    ink.poly([xy + V(-r, 0), xy + V(0, -r), xy + V(r, 0), xy + V(0, r)], colour, z, False)


def ray(ink, a, b, width, colour, bias):
    """A thin fin ray between two body points."""
    (pa, za), (pb, zb) = ink.project(a), ink.project(b)
    n = unit(pb - pa)
    n = V(-n[1], n[0]) * width
    ink.poly([pa + n, pb + n * .35, pb - n * .35, pa - n], colour, bias, False, (pa, pb, za, zb))


def gills(ink, xf):
    """Two slits on each side of the neck, each with a pale lip."""
    C = ink.color
    for sx in (-1, 1):
        for z in (74.4, 71.2):
            a, b = xf((sx * .9, 2.4, z - .8)), xf((sx * 2.9, .9, z + .5))
            ray(ink, a, b, .6, C['deep'][2], -2.6)
            ray(ink, a + V(0, 0, -1.05), b + V(0, 0, -1.05), .4, C['fin'][3], -2.62)


def bezier(control, n):
    out = []
    for i in range(n):
        t = i / (n - 1)
        m = 1 - t
        out.append(m ** 3 * control[0] + 3 * m * m * t * control[1] + 3 * m * t * t * control[2] + t ** 3 * control[3])
    return out


def tail(ink, xf, clip, k, phase):
    """A long finned tail from the small of the back, curling out to one side, ending in a two-lobed fin."""
    C = ink.color
    swing = {'idle': 2.4 * math.sin(phase), 'walk': 5.0 * math.sin(phase), 'attack': [0, -3, -6, -2, 8, 6, 3, 0][k % 8],
             'hurt': [-5, -7, -3, 0][k % 4], 'die': 0}[clip]
    lift = {'idle': 1.0 * math.cos(phase), 'walk': 1.6 * math.cos(phase * 2), 'attack': [0, 1, 3, 5, 6, 3, 1, 0][k % 8],
            'hurt': [5, 6, 2, 0][k % 4], 'die': 0}[clip]
    control = [xf((0, -3.0, 42)), xf((2 + swing * .2, -17, 35)),
               xf((6 + swing * .7, -25, 8 + lift * .5)), xf((17 + swing, -20 + swing * .5, 19 + lift * 1.4))]
    fall = FLOOR[k] if clip == 'die' else 0
    if fall:      # death: it drops and lies in a loose curve beside the legs
        hip = control[0]
        flat = [hip, V(hip[0] + 15, hip[1] - 1, 2.5), V(hip[0] + 27, hip[1] + 12, 2), V(hip[0] + 21, hip[1] + 25, 2)]
        control = [mix(a, b, fall) for a, b in zip(control, flat)]
    n = 30
    spine = bezier(control, n)
    radius = [3.5 * (1 - i / (n - 1)) ** .85 + 1.05 for i in range(n)]
    for i, q in enumerate(spine):
        q[2] = max(q[2], radius[i] * .8)
    xy, z = zip(*[ink.project(q) for q in spine])
    side = []
    for i in range(n):
        t = unit(xy[min(i + 1, n - 1)] - xy[max(i - 1, 0)])
        s = V(-t[1], t[0])
        if s[1] > .1 or (abs(s[1]) <= .1 and s[0] > 0):      # always the upper edge on screen
            s = -s
        if side and float(s @ side[-1]) < 0 and abs(s[1]) < .6:      # no flipping where the curve runs steeply
            s = -s
        side.append(s)
    r = [v * cc.PX for v in radius]
    # Dorsal membrane along the upper edge, scalloped, with rays.
    height = lambda i: 4.6 * math.sin(math.pi * max(0., min(1., (i - 5) / 19))) ** .7
    for i in range(5, 22, 4):
        j = min(i + 4, n - 1)
        peak = xy[i + 2] + side[i + 2] * (r[i + 2] + height(i + 3))
        sail = [xy[i] + side[i] * r[i] * .3, xy[i] + side[i] * (r[i] + height(i) * .45), peak,
                xy[j] + side[j] * (r[j] + height(j) * .35), xy[j] + side[j] * r[j] * .3]
        ink.poly(sail, C['fin'][2], z[i + 2] + .35)
        ink.poly([xy[i + 1] + side[i + 1] * r[i + 1], peak, xy[i + 2] + side[i + 2] * r[i + 2]], C['fin'][3], z[i + 2] + .3, False)
    # Tail fin: two pointed lobes on rays.
    end, tangent = xy[-1], unit(xy[-1] - xy[-8])
    tip_z = min(z[-7:]) - radius[-6]
    normal = V(-tangent[1], tangent[0])      # square to the fin's own direction, so it never collapses to a line
    if float(normal @ side[-4]) < 0:
        normal = -normal
    at = lambda a, b: end + tangent * a + normal * b
    fin = cc.Ink.__new__(cc.Ink)      # kept apart so that its contour never draws a seam across the tail it grows from
    fin.turn, fin.color = ink.turn, C
    fin.index, fin.z = np.zeros_like(ink.index), np.full_like(ink.z, np.inf)
    fan = [at(-2.8, .9), at(1.5, 5.4), at(9.5, 9.0), at(6.6, 3.6), at(4.4, .4), at(7.4, -3.2), at(8.6, -7.4), at(1.0, -4.2), at(-2.8, -.9)]
    fin.poly(fan, C['fin'][2], tip_z - .2)
    fin.poly([at(-2, .4), at(1.4, 4.2), at(7.4, 7.4), at(4.4, 2.6)], C['fin'][3], tip_z - .24, False)
    fin.poly([at(-2, -.4), at(1.2, -3.2), at(6.8, -6.0), at(3.0, -1.0)], C['fin'][1], tip_z - .24, False)
    for tip in (at(8.6, 8.2), at(6.0, 3.0), at(7.8, -6.6)):
        d = unit(tip - end)
        m = V(-d[1], d[0]) * .42
        fin.poly([end + m, tip, end - m], C['pearl'][1], tip_z - .3, False)
    # The tail itself: one contour behind all segments, then the segments nearest last.
    segments = sorted(range(n - 1), key=lambda i: -(z[i] + z[i + 1]))
    quad = lambda i, grow: [xy[i] + side[i] * (r[i] + grow), xy[i + 1] + side[i + 1] * (r[i + 1] + grow),
                            xy[i + 1] - side[i + 1] * (r[i + 1] + grow), xy[i] - side[i] * (r[i] + grow)]
    ball = lambda i, radius_: [xy[i] + V(math.cos(a * math.tau / 10), math.sin(a * math.tau / 10)) * radius_ for a in range(10)]
    contour, core = (cc.Ink.__new__(cc.Ink) for _ in range(2))
    for layer in (contour, core):
        layer.turn, layer.color = ink.turn, C
        layer.index, layer.z = np.zeros_like(ink.index), np.full_like(ink.z, np.inf)
    for i in segments:
        d = (z[i] + z[i + 1]) / 2 - r[i] * .7
        contour.poly(quad(i, .95), 1, d + 1.1, False)
        contour.poly(ball(i, r[i] + .95), 1, d + 1.1, False)
    for i in segments:
        d = (z[i] + z[i + 1]) / 2 - r[i] * .7
        core.poly(quad(i, 0), C['skin'][2], d, False)
        core.poly(ball(i, r[i]), C['skin'][2], d + .02, False)
        band = [xy[i] - side[i] * r[i] * .2, xy[i + 1] - side[i + 1] * r[i + 1] * .2, xy[i + 1] - side[i + 1] * r[i + 1], xy[i] - side[i] * r[i]]
        core.poly(band, C['pearl'][1] if i % 4 else C['pearl'][0], d - .04, False)
        if 3 < i < 22 and i % 4 == 1:      # darker saddle marks along the back
            core.poly([xy[i] + side[i] * r[i], xy[i + 1] + side[i + 1] * r[i + 1], xy[i + 1] + side[i + 1] * r[i + 1] * .15, xy[i] + side[i] * r[i] * .35],
                      C['skin'][1], d - .05, False)
    solid = core.index > 0
    contour.index[solid], contour.z[solid] = core.index[solid], core.z[solid]
    nearer = (contour.index > 0) & (contour.z <= ink.z + .001)
    ink.index[nearer], ink.z[nearer] = contour.index[nearer], contour.z[nearer]
    nearer = (fin.index > 0) & (fin.z <= ink.z + .001) & ~((fin.index == 1) & solid)
    ink.index[nearer], ink.z[nearer] = fin.index[nearer], fin.z[nearer]


# ---------------------------------------------------------------------------------------------------------------- head
def eye_centre(sx, head):
    return sx * 4.5 * max(.3, head['front']) + head['side'] * 3.4


def face(ink, head, p, cls):
    H, hd, front, side = head['H'], head['hd'], head['front'], head['side']
    C = ink.color
    poly = lambda pts, colour, z, outline=True: ink.poly([H(*q) for q in pts], colour, hd - z, outline)
    if cc.FEMALE:      # wide cheekbones drawn in to a small chin
        shape = [(-7.8, 7.5), (-9.4, 2.4), (-10, -2.2), (-6.4, -6.8), (-2.6, -10.6), (0, -11.8), (2.6, -10.6), (6.4, -6.8), (10, -2.2), (9.4, 2.4), (7.8, 7.5), (0, 10.4)]
    else:              # a squarer jaw
        shape = [(-8.2, 7.5), (-9.6, 2.4), (-10.2, -2.6), (-8, -7), (-3.6, -11), (0, -11.8), (3.6, -11), (8, -7), (10.2, -2.6), (9.6, 2.4), (8.2, 7.5), (0, 10.4)]
    poly(shape, C['skin'][2], 4)
    poly([(4.6, 6), (8.4, 6), (9.6, 0), (9.2, -2.8), (6.4, -6.8), (1.4, -11), (4, -4.5)], C['skin'][1], 4.05, False)
    if front < -.4:
        return
    cx = side * 4.2
    poly([(cx - 3.2, -9.2), (cx, -8.6), (cx + 3.2, -9.2), (cx + 1.2, -10.8), (cx - 1.2, -10.8)], C['skin'][3], 4.1, False)      # pale chin
    for sx in (-1, 1):
        if abs(side) > .85 and sx * side < 0:
            continue
        ex = eye_centre(sx, head)
        ey = -1.2
        narrow = max(.62, 1 - .45 * max(0, -sx * side))      # the far eye foreshortens
        E = lambda dx, dy: (ex + dx * sx * narrow, ey + dy)
        if p.get('eyes') == 'closed':
            poly([E(-3, .8), E(-1, -.8), E(1.4, -.8), E(3.6, 1.4), E(1.2, .5), E(-.8, .5)], 1, 5.8, False)
        else:
            # A big sea-creature eye: dark rim, a large iris, an upright slit pupil and two glints.
            poly([E(-2.9, -.1), E(-2, 2.0), E(.2, 2.9), E(2.9, 2.6), E(3.9, 1.4), E(2.7, -1.5), E(.2, -2.6), E(-2, -1.9)], C['deep'][1], 5.3)
            poly([E(-1.9, 0), E(-1.0, 1.7), E(1.2, 1.9), E(2.5, .7), E(1.8, -1.2), E(.1, -1.9), E(-1.4, -1.2)], C['iris'][2], 5.45, False)
            poly([E(-1.2, -.9), E(.1, -1.7), E(1.6, -.9), E(.2, -.3)], C['iris'][3], 5.5, False)
            px = ex + .35 * sx * narrow
            poly([(px - .45, ey + 1.8), (px + .5, ey + 1.8), (px + .5, ey - .8), (px - .45, ey - .8)], 1, 5.55, False)
            gx = ex - 1.2
            poly([(gx - .6, ey + .6), (gx + .5, ey + .6), (gx + .5, ey + 1.7), (gx - .6, ey + 1.7)], 2, 5.7, False)
        # Upper lid, sweeping into a fin-like flick at the outer corner.
        flick = 1.5 if cc.FEMALE else .6
        poly([E(-3.1, 1.2), E(-1.2, 3.0), E(1.6, 3.4), E(4.0 + flick, 3.0 + flick * .9), E(3.6, 1.6), E(1.4, 2.5), E(-1.4, 2.2)], 1, 5.62, False)
        # Brow ridge in the hair colour.
        poly([E(-2.0, 4.4), E(.8, 5.5), E(4.6, 5.9), E(5.8, 7.0), E(3.0, 4.7), E(0, 4.2)], C['brow'][2 if cc.FEMALE else 1], 5.8, False)
        # Pearl markings curving under the eye along the cheekbone.
        for dx, dy, r, tone in ((1.0, -4.9, .55, 1), (3.9, -4.0, .75, 2)):
            ink.poly([H(*q) for q in diamond(ex + dx * sx * narrow, dy, r)], C['pearl'][tone], hd - 5.65, False)
    nx = side * 4.8
    for off in (-.9, .9):
        if abs(side) > .85 and off * side < 0:
            continue
        poly(diamond(nx + off, -4.9, .6), C['skin'][0], 5.5, False)
    poly([(nx - 1.4, -7.4), (nx, -7.9), (nx + 1.5, -7.3), (nx, -7.5)], C['mouth'][1], 5.6, False)
    if cc.FEMALE:
        poly([(nx - .9, -7.9), (nx + 1.0, -7.8), (nx + .1, -8.8)], C['mouth'][2], 5.65, False)
    if cls != 'priest' and not cc.FEMALE:      # a single brow pearl; the woman's fringe and the circlet cover that spot
        poly(diamond(side * 6.4, 6.6, 1.3), C['pearl'][2], 6.35)


def diamond(u, v, r):
    return [(u - r, v), (u, v + r), (u + r, v), (u, v - r)]


def strand(ink, head, control, w0, w1, tone=2, bead=False, push=0., nearest=None, droop=0.):
    """One thick tapering lock along a head-local curve."""
    H, C = head['H'], ink.color
    if droop:
        control = [(x, y * (1 - .8 * droop) if y < 0 else y, z) for x, y, z in control]
    points = bezier([V(*q) for q in control], 16)
    uv, depth = zip(*[turned(head, tuple(q)) for q in points])
    uv = [V(*q) for q in uv]
    left, right, mid = [], [], []
    for i, q in enumerate(uv):
        t = unit(uv[min(i + 1, 15)] - uv[max(i - 1, 0)])
        s = V(-t[1], t[0])
        w = w0 + (w1 - w0) * (i / 15) ** 1.3
        left.append(q + s * w)
        right.append(q - s * w)
        mid.append((q, s, w))
    z = float(np.mean(depth)) + push
    if nearest is not None:
        z = max(z, head['hd'] - nearest)
    screen = lambda pts: [H(*q) for q in pts]
    ink.poly(screen(left + right[::-1]), C['hair'][tone], z)
    # A shadow along one edge and a wet highlight down the middle.
    ink.poly(screen([q - s * w * .15 for q, s, w in mid[1:13]] + [q - s * w * .72 for q, s, w in mid[1:13]][::-1]), C['hair'][max(0, tone - 1)], z - .03, False)
    ink.poly(screen([q + s * w * .55 for q, s, w in mid[2:9]] + [q + s * w * .12 for q, s, w in mid[2:9]][::-1]), C['hair'][min(3, tone + 1)], z - .04, False)
    if bead:
        q = mid[12][0]
        ink.poly(screen(diamond(q[0], q[1], 1.35)), C['pearl'][2], z - .1)


def hanging(ink, head, draw):
    """Locks that fall from the head onto the body: above the jaw they sit where they are drawn; below it they take the
    depth of the shirt or skin under them, so armour, shoulder pieces and weapons cover them."""
    coat = cc.Ink.__new__(cc.Ink)
    coat.turn, coat.color = ink.turn, ink.color
    coat.index, coat.z = np.zeros_like(ink.index), np.full_like(ink.z, np.inf)
    draw(coat)
    origin = head['H'](0, 0)
    up = head['H'](0, 1) - origin
    yy, xx = np.mgrid[0:ink.index.shape[0], 0:ink.index.shape[1]] / cc.SS
    above = (xx - origin[0]) * up[0] + (yy - origin[1]) * up[1] > -7.5
    drawn, under = coat.index > 0, ink.index > 0
    high = drawn & above & under & (coat.z <= ink.z + .001)
    lying = drawn & ~above & under & (coat.z <= ink.z + 6)
    outside = drawn & ~above & ~under
    spill = drawn & above & ~under
    take = high | lying | outside | spill
    ink.index[take] = coat.index[take]
    ink.z[high] = coat.z[high]
    past = outside | spill      # past the silhouette, wide pauldrons and weapons go over them
    ink.z[past] = coat.z[past] + REACH


def protruding(ink, draw):
    """Fins that stand out from the head: over the head and body they sit where they are drawn; past the silhouette they
    count as farther, so a tall mantle or a raised weapon is not cut into by them."""
    coat = cc.Ink.__new__(cc.Ink)
    coat.turn, coat.color = ink.turn, ink.color
    coat.index, coat.z = np.zeros_like(ink.index), np.full_like(ink.z, np.inf)
    draw(coat)
    drawn, under = coat.index > 0, ink.index > 0
    over = drawn & under & (coat.z <= ink.z + .001)
    past = drawn & ~under
    ink.index[over | past] = coat.index[over | past]
    ink.z[over] = coat.z[over]
    ink.z[past] = coat.z[past] + REACH


def locks(ink, head, hat, sway, droop):
    """The glossy cap, fringe and the thick side locks that stand where a Human has hair."""
    H, hd, front, side = head['H'], head['hd'], head['front'], head['side']
    C = ink.color
    poly = lambda pts, colour, z, outline=True: ink.poly([H(*q) for q in pts], colour, hd - z, outline)
    if front < -.4:
        poly([(-9.8, 8), (-11, 0), (-9.4, -7.4), (-5.4, -5.6), (-3, -10.4), (0, -6.8), (3, -10.4), (5.4, -5.6), (9.4, -7.4), (11, 0), (9.8, 8), (6, 13.4), (0, 15), (-6, 13.4)], C['hair'][2], 5.2)
        poly([(2.4, 12.4), (8.4, 9.4), (10.4, 0), (9, -6), (6, -5), (5.4, 3)], C['hair'][1], 5.25, False)
        # Wave bands across the back of the head.
        for v, tone in ((8.4, 3), (1.6, 1), (-3.4, 1)):
            poly([(-8.6, v - 1.4), (-4.4, v + 1.2), (0, v - .6), (4.4, v + 1.2), (8.6, v - 1.4), (4.4, v - .2), (0, v - 2.0), (-4.4, v - .2)], C['hair'][tone], 5.3, False)
    if cc.FEMALE:      # a side-swept wave of a fringe
        cap = [(-10.4, -.6), (-11.2, 7), (-8.4, 12.4), (-3.4, 15.2), (3.4, 15.2), (8.6, 12.4), (11.2, 7), (10.4, .4),
               (8.8, 4.4), (6.4, 6.4), (3.4, 7.6), (1.4, 5.0), (-2.0, 3.8), (-5.2, 4.8), (-6.4, 2.0), (-8.8, 4.0)]
    else:              # short, with a pointed tide peak
        cap = [(-10.4, 1.6), (-11, 7), (-8.4, 12.2), (-3.4, 15), (3.4, 15), (8.4, 12.2), (11, 7), (10.4, 1.6),
               (9.0, 6.2), (6.4, 8.6), (3.0, 7.8), (0, 3.8), (-3.0, 7.8), (-6.4, 8.6), (-9.0, 6.2)]
    poly(cap, C['hair'][2], 6)
    poly([(1.5, 14), (7.8, 11.8), (10.4, 6.8), (9.8, 4.2), (7.4, 8.0), (4.6, 11)], C['hair'][1], 6.05, False)
    poly([(-8.2, 9.6), (-5.0, 12.8), (.2, 13.8), (-2.4, 11.8), (-5.4, 10.6)], C['hair'][3], 6.1, False)
    poly([(1.6, 11.8), (4.6, 11.0), (6.4, 9.2), (3.6, 9.8)], C['hair'][3], 6.1, False)

    if abs(side) > .35 and front >= -.4:      # from the side the hair wraps the back of the head
        back = lambda u, v: (-side * u, v)
        poly([back(*q) for q in [(0, 13), (6.5, 13), (10.4, 8), (11, 0), (9.4, -6.6), (6.4, -5.2), (7, 1), (4.4, 7)]], C['hair'][2], 5.1)
        poly([back(*q) for q in [(8.4, 7), (10.4, 1), (9.2, -5), (7.8, -3), (8.4, 2)]], C['hair'][1], 5.15, False)
    s = sway * .5

    def falling(coat):
        for sx in (-1, 1):
            far = sx * side > .55
            tone = 1 if far else 2
            if hat:
                strand(coat, head, [(sx * 8.8, -.5, 5), (sx * 11.8, -.5, -1), (sx * 8.8 + s * .3, .5, -9), (sx * 12.6 + s * .3, .5, -6)], 2.0, .6, tone, nearest=5.2)
            elif cc.FEMALE:
                flop = droop * 6
                strand(coat, head, [(sx * 8.6, -4.5, 9), (sx * 14.6, -7, -3), (sx * (9 + flop) + s, -9, -23 + flop), (sx * (17.4 + flop) + s, -8, -16 + flop)], 3.6, .8, 1, push=.6, droop=droop)
                strand(coat, head, [(sx * 9.4, .2, 8.6), (sx * 13.8, -.6, -1), (sx * (8.6 + flop * .6) + s * .8, .6, -17 + flop * .5), (sx * (15.2 + flop * .6) + s * .8, .8, -11 + flop * .5)], 2.7, .65, tone, bead=True, droop=droop)
            else:
                strand(coat, head, [(sx * 7.0, 1.0, 12), (sx * 13.2, -4, 10), (sx * 10.8, -9, 1), (sx * (14.4 + droop * 3) + s, -10, -4 + droop * 2)], 2.8, .6, tone, droop=droop)
        if not hat:
            if cc.FEMALE:
                strand(coat, head, [(1.5, -5, 13), (5, -13, 7), (-6 + s, -12.5, -17), (4 + s * 1.4, -12, -10)], 3.8, .9, 2, bead=True, push=.2, droop=droop)
            else:
                strand(coat, head, [(0, -3, 14), (0, -13, 11), (1, -13.5, 0), (6 + s, -12, -5)], 3.2, .7, 2, push=.2, droop=droop)
    hanging(ink, head, falling)


def back_locks(ink, xf, sway, droop):
    """The woman's long locks down the back, tapering to curled tips."""
    for i, (x, tip, tone) in enumerate(((-5.4, -13.5, 1), (5.4, 14.0, 1), (-.8, -6.0, 2))):
        spread = 1 + droop * .7
        low = 49 - (5 if i == 2 else 0) + droop * 3
        control = [V(x, -6, 85), V(x * 2.0 * spread, -10.5, 72), V(x * .4 * spread - sway * .6, -11, low - 4),
                   V(tip * spread + sway * 1.1, -10.5 - i * .3, low + 5)]
        points = [xf(q) for q in bezier(control, 18)]
        for q in points:
            q[2] = max(q[2], 1.4)      # nothing goes through the floor
        ink.ribbon(points, 3.9 - i * .1, .6, 'hair', tone, -.6)
        xy, z = ink.project(points[11])
        dot(ink, xy, 1.35, ink.color['pearl'][2], z - 3.4)


def crest(ink, head, sway, droop):
    """The head sail: webbed spines in a line from the brow over the crown to the nape."""
    H, C = head['H'], ink.color
    if cc.FEMALE:
        base = [(0, 6.5, 12.5), (0, 2, 15), (0, -3.5, 14.5), (0, -8, 11)]
        tips = [(0, 7.5, 19.5), (0, 0, 23.5), (0, -8.5, 23), (0, -15.5, 17.5)]
    else:
        base = [(0, 8, 11.5), (0, 3, 15), (0, -3, 15), (0, -8, 10.5)]
        tips = [(0, 10.5, 20.5), (0, 3, 26), (0, -6.5, 24.5), (0, -14.5, 18)]
    tips = [(sway * .35 * (i + 1) / 4, y, z) for i, (_, y, z) in enumerate(tips)]
    if droop:      # the sail folds down onto the head
        tips = [(x + droop * 3.5, b[1] + (y - b[1]) * (1 - .85 * droop), b[2] + (z - b[2]) * (1 - .75 * droop))
                for (x, y, z), b in zip(tips, base)]

    def screen(point, x=0.):
        uv, d = turned(head, (point[0] + x, point[1], point[2]))
        return V(*uv), d
    # Seen from straight ahead or behind, a flat sail has no width: it is given a little thickness.
    edge = abs(head['side'])
    wide = 3.4 * (1 - edge)
    lerp = lambda a, b, t: tuple(i + (j - i) * t for i, j in zip(a, b))
    for sgn, tone in ((-1, 1), (1, 2)):
        pts = []
        for i in range(4):
            pts.append(screen(base[i], sgn * wide * .8))
            pts.append(screen(tips[i], sgn * wide * (.25 if i in (1, 2) else .1)))
            if i < 3:
                pts.append(screen(lerp(lerp(base[i + 1], tips[i], .38), tips[i + 1], .12), sgn * wide * .5))
        pts.append(screen(lerp(base[3], tips[3], .1), sgn * wide * .8))
        pts.append(screen((0, -9, 8)))
        z = float(np.mean([d for _, d in pts])) + .3
        ink.poly([H(*q) for q, _ in pts], C['fin'][tone if wide > .8 else 2], z + (.02 if sgn < 0 else 0))
        if wide <= .8:
            break
    for i in range(4):
        (a, _), (b, d) = screen(base[i]), screen(tips[i])
        n = unit(b - a)
        n = V(-n[1], n[0]) * .55
        z = d - .35
        ink.poly([H(*(a + n)), H(*b), H(*(a - n))], C['pearl'][1], z, False)
        web = a + (b - a) * .55
        ink.poly([H(*(a + n * 2.6)), H(*web), H(*(a + n * .6))], C['fin'][3], z + .04, False)


def ear_fin(ink, head, sx, hat, sway, droop):
    """A fan of webbed rays where the ear would be."""
    H, C = head['H'], ink.color
    size = (.76 if hat else 1.12) * (1 - .16 * abs(head['side']))
    root_top, root_low = (8.8, -.6, 4.6), (8.6, 0, -4.2)
    outline = [(16.8, -6.5, 12.8), (14.4, -4.6, 6.6), (20.8, -8.6, 4.8), (14.8, -4.8, .6), (18.4, -7.4, -3.8), (13.0, -3.6, -3.4), (13.4, -4, -8.8)]
    if not cc.FEMALE:      # longer, sharper top ray
        outline[0] = (17.8, -7.5, 14.6)
    centre = (8.8, -.4, .2)
    flap = sway * .25

    def place(q):
        x, y, z = (c + (a - c) * size for a, c in zip(q, centre))
        reach = max(0., (x - 9) / 12)
        y = (y * (1 + .55 * abs(head['side']))) * (1 - .8 * droop)
        uv, d = turned(head, (sx * (x - droop * 2.0 * reach), y, z + flap * reach - droop * 5.0 * reach))
        if hat:      # under a head piece the fin only shows past its edge
            d = max(d, head['hd'] - 4.6)
        return V(*uv), d
    far = sx * head['side'] > .55
    shape = [place(q) for q in [root_top, *outline, root_low]]
    uv = [q for q, _ in shape]
    z = float(np.mean([d for _, d in shape[1:-1]]))
    if not hat and not far:
        z -= 2.4 * abs(head['side'])
    screen = lambda pts: [H(*q) for q in pts]
    ink.poly(screen(uv), C['fin'][1 if far else 2], z)
    base = place(centre)[0]
    tips = [uv[1], uv[3], uv[5], uv[7]]
    for i, tip in enumerate(tips):
        if i < 3:      # lighter skin of the web between the first rays
            ink.poly(screen([base + (tip - base) * .3, base + (tip - base) * .82, uv[2 + i * 2], base + (uv[2 + i * 2] - base) * .45]),
                     C['fin'][2 if far else 3], z - .03, False)
    for tip in tips:
        d = unit(tip - base)
        n = V(-d[1], d[0]) * .55
        quiet = far or abs(head['side']) > .6
        ink.poly(screen([base + n, base + (tip - base) * .97, base - n]), C['pearl'][0 if quiet else 2], z - .06, False)
    ink.poly(screen([uv[0], base + (uv[1] - base) * .28, base + (uv[5] - base) * .24, uv[-1]]), C['skin'][1 if far else 2], z - .08, False)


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
    lift = 6.4 if hat else 9.5
    if front >= -.4:
        ink.poly([H(*q) for q in [(-10.8, 5.6), (-6, 8.4), (0, 9.4), (6, 8.4), (10.8, 5.6), (10.8, 4.2), (6, 7), (0, 8), (-6, 7), (-10.8, 4.2)]], C['gold'][2], hd - lift)
        gx = side * 7.5
        ink.poly([H(gx, 11.2), H(gx + 2.1, 8.8), H(gx, 6.6), H(gx - 2.1, 8.8)], C['glow'][2], hd - lift - .1)
        ink.poly([H(gx, 9.8), H(gx + .8, 8.8), H(gx, 7.8), H(gx - .8, 8.8)], C['glow'][3], hd - lift - .15, False)
