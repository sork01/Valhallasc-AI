"""The Mothkin body, drawn from nothing on the game's own joint rig so every worn layer keeps fitting.

render(cls, clip, facing, k, hat) -> ({'body': (index, depth), 'wings': (index, depth)}, palette) for one frame.
Wings are their own layer so that the compositor can lay them over a worn cloak.

The skeleton, limb radii, torso, head transform and depth convention are the ones each class's equipment is drawn
with. Everything that makes the race (head, fur, antennae, ruff, wings, hands, feet) is new. `hat` is the body
worn under headgear: no crest, antennae or mane, so helmets sit as they do on a Human.

Colour rules: skin, fur-on-head ('hair') and brows use the class ramps, so the creator's skin and hair choices
still recolour them. Everything else uses fixed ramps that are not recoloured.
"""
import math
import sys
from pathlib import Path

import numpy as np

import death
import gamerig as g
sys.path.append(str(Path(__file__).resolve().parents[2] / 'human-race-20261129' / 'body'))
import skirt_legs  # noqa: E402

cc = g.cc
V, unit, rig = cc.V, cc.unit, cc.rig

# Fixed Mothkin ramps, dark to light.
MOTH = {
    'fluff': ['#6f5f86', '#a38fb2', '#d6c5da', '#fbf2ee'],    # thorax ruff, cuffs, cheek wings
    'eye': ['#0d0716', '#1e1033', '#3b2160', '#7650ad'],      # compound eyes
    'wing': ['#35243f', '#59415f', '#82617f', '#ad8ca2'],
    'sand': ['#7d5c62', '#b58d82', '#dcbc9e', '#f8e4bf'],     # wing band and eyespot ring
    'ember': ['#45152f', '#80294a', '#c4506a', '#f4a08e'],    # eyespot
    'plume': ['#43304f', '#715780', '#aa8cb2', '#e8d4e8'],    # antennae
}
# The wing on the camera's side in the two rear-quarter views.
CAMERA_SIDE = {'NW': -1, 'NE': 1}
# How far each class turns the head with the body: the value its own headgear is drawn with.
HEAD_TURN = {'mage': .6, 'warrior': .5, 'hunter': .3, 'assassin': 1.0, 'priest': 1.0}


def palette_for(module):
    palette, color = list(module.PALETTE), dict(module.COLOR)
    for name, ramp in MOTH.items():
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
        pivot_low = p['ground']
        before = {key: joints[key]['hand'] for key in 'LR'}
        for sx, key in ((-1, 'L'), (1, 'R')):
            shoulder = V(sx * cc.SHOULDER_X, 0, cc.SHOULDER)
            elbow, hand = rig.ik2(shoulder, V(*p['hand' + key]), 13.5, 13.5, unit(V(sx * .3, -.45, -1)))
            lift = joints[key]['shoulder'] - xf(shoulder) if pivot_low else V(0, 0, 0)
            joints[key]['elbow'], joints[key]['hand'] = xf(elbow) + lift, xf(hand) + lift
    return p, psi, R, xf, joints


def render(cls, clip, facing, k, hat=False):
    module = g.maker(cls)
    palette, C = palette_for(module)
    p, psi, R, xf, joints = pose_of(module, cls, clip, facing, k)
    ink = cc.Ink(psi, C)
    head = cc.head_frame(ink, xf, psi, p, turn=HEAD_TURN[cls])
    sway = float(p.get('sway', 0))
    phase = math.tau * k / module.CLIPS[clip][1]
    body(ink, cls, p, R, xf, joints)
    back = cc.Ink(psi, C)
    wings(back, xf, clip, k, phase, sway, facing)
    on_surface(ink, lambda coat: ruff(coat, xf), lift=5)
    face(ink, head, p)
    fur(ink, head, hat, sway)
    if not hat:
        antennae(ink, head, sway + (math.sin(phase) * 1.2 if clip in ('idle', 'walk') else 0),
                 death.DROOP[k] if clip == 'die' else 0)
        if cc.FEMALE:
            on_surface(ink, lambda coat: mane(coat, xf, sway), lift=6)
    if cls == 'priest':
        priest_marks(ink, head, p, joints, hat)
    flash = clip in ('hurt', 'die') and k == 0
    index, depth = ink.resolve(flash)
    behind = back.resolve(flash)
    if cls in skirt_legs.CLASSES:      # trousers stay behind the near side of the robe (see skirt_legs.py)
        depth = skirt_legs.push(cls, clip, lambda: ink.resolve()[0], C['pants'], lambda point: ink.project(xf(V(*point))), depth, under=behind)
    return {'body': (index, depth), 'wings': behind}, palette


# ---------------------------------------------------------------------------------------------------------------- body
def body(ink, cls, p, R, xf, joints):
    if cls == 'warrior':
        cc.base_body(ink, xf, joints, R, w=1.05 if cc.FEMALE else 1.15, torso_width=8.8, torso_depth=4)
        w = 1.05 if cc.FEMALE else 1.15
    else:
        cc.base_body(ink, xf, joints, R)
        w = 1.
    if cc.FEMALE:
        w *= .92
    for key in 'LR':
        j = joints[key]
        elbow, hand, knee, ankle = j['elbow'], j['hand'], j['knee'], j['ankle']
        # Chitin from mid-forearm to the claws, in the darker skin tone, with a fur cuff above it.
        mid = elbow + (hand - elbow) * .5
        ink.bone(mid, hand, 1.85 * w, 1.55 * w, 'skin', -.05, 1)
        up = R @ V(0, 0, 1)
        ink.bone(hand - up, hand + up * 1.8, 2.2 * w, 1.8 * w, 'skin', -.21, 1)
        along = unit(hand - elbow)
        for off in (-1.3, 0, 1.3):      # three short claws, inside the glove radius
            base = hand + along * .9 + (R @ V(1, 0, 0)) * off * .8 * w
            ink.bone(base, base + along * 1.8, .65, .3, 'eye', .3, 2)
        cuff = elbow + (hand - elbow) * .5
        on_surface(ink, lambda coat: puff(coat, cuff, 2.3 * w, 'fluff', 2, -.1, teeth=6))
        # Chitin feet with two toes, and a fur anklet.
        heel, toe = ankle + V(0, -1, -1.5), ankle + V(0, 4, -2)
        ink.bone(heel, toe, 2 * w, 2.1 * w, 'skin', -.15, 1)
        for off in (-1.1, 1.1):
            ink.bone(toe + V(off, -.4, 0), toe + V(off * 1.5, 1.6, -.4), .85, .4, 'eye', .2, 2)
        on_surface(ink, lambda coat: puff(coat, ankle + (knee - ankle) * .13, 2.4 * w, 'fluff', 2, -.1, teeth=6))


def on_surface(ink, draw, lift=1.5):
    """Soft fur that lies on the body: it takes the depth of the skin or shirt beneath it, so any worn piece that
    covers the body covers the fur too, and it shows wherever the body shows. Fur past the silhouette sits farther."""
    coat = cc.Ink.__new__(cc.Ink)
    coat.turn, coat.color = ink.turn, ink.color
    coat.index, coat.z = np.zeros_like(ink.index), np.full_like(ink.z, np.inf)
    draw(coat)
    fur, under = coat.index > 0, ink.index > 0
    lying = fur & under & (coat.z <= ink.z + lift)
    ink.index[lying] = coat.index[lying]
    outside = fur & ~under
    ink.index[outside] = coat.index[outside]
    ink.z[outside] = coat.z[outside] + 2.5


def disc(centre, radius, teeth, depth_scale=1., turn=0.):
    """A scalloped round tuft in screen space."""
    pts = []
    for i in range(teeth * 2):
        a = turn + i / (teeth * 2) * math.tau
        r = radius * (1. if i % 2 == 0 else .72) * depth_scale
        pts.append(centre + V(math.cos(a), math.sin(a)) * r)
    return pts


def puff(ink, point, radius, mat, tone=2, push=0., teeth=7, light=True):
    xy, depth = ink.project(point)
    d = depth - radius * .7 + push
    ink.poly(disc(xy, radius * cc.PX + .9, teeth, turn=.3), 1, d + 1.6, False)      # one contour behind the cluster
    ink.poly(disc(xy, radius * cc.PX, teeth, turn=.3), ink.color[mat][tone], d, False)
    if light and radius >= 2:
        ink.poly(disc(xy + V(-radius * .28, -radius * .3), radius * .55, 5, turn=.9), ink.color[mat][min(3, tone + 1)], d - .03, False)


def ruff(ink, xf):
    """The fur collar of the thorax: back tufts first, sitting at the neckline above any chest piece."""
    ring = []
    for i in range(11):
        a = i / 11 * math.tau
        front = math.cos(a)
        ring.append((6.0 * math.sin(a), (4.4 if front > 0 else 5.2) * front, 69.6 - .9 * front, 2.4 if front > 0 else 2.9))
    for x, y, z, r in ring:
        puff(ink, xf((x, y, z)), r, 'fluff', 2, .4, teeth=6)


def surface(ink, vertices, mat, tone, bias=0., outline=True):
    """A flat wing panel with interpolated camera depth."""
    projected = [ink.project(v) for v in vertices]
    xy = np.array([q[0] for q in projected])
    depths = np.array([q[1] for q in projected])
    plane = np.linalg.lstsq(np.c_[np.ones(len(xy)), xy], depths, rcond=None)[0]
    slope = plane[1:]
    length = float(np.linalg.norm(slope))
    if length < 1e-6:
        ink.poly(xy, ink.color[mat][tone], float(depths.mean()) + bias, outline)
        return
    axis = slope / length
    along = xy @ axis
    centre = xy.mean(0)
    a = centre + axis * (along.min() - centre @ axis)
    b = centre + axis * (along.max() - centre @ axis)
    ink.poly(xy, ink.color[mat][tone], bias, outline, (a, b, plane[0] + a @ slope, plane[0] + b @ slope))


def wings(ink, xf, clip, k, phase, sway, facing):
    """Two pairs of folded moth wings from between the shoulder blades, spread in a V that leaves the back open."""
    spread = {'idle': .05 + .06 * math.sin(phase), 'walk': .12 + .12 * math.sin(phase * 2),
              'attack': [0, .15, .3, .45, .55, .35, .2, .05][k % 8], 'hurt': [-.1, -.18, -.08, 0][k % 4],
              'die': 0}[clip]
    dying = clip == 'die'
    fan = death.WINGS[k] if dying else 0

    def at(side, point, hinge):
        x, y, z = point
        reach = max(0., min(1., (x - 3) / 16))
        # Swept back away from the shoulders, so the pair still shows from the side. From a rear quarter the camera-side
        # wing would then be seen edge-on, so it opens the other way and shows its face.
        sweep = -.3 if side == CAMERA_SIDE.get(facing) else .42
        back = max(0., x - 3) * sweep + max(0., 62 - z) * .07
        if fan:      # death: each wing swings open about its root, forewing towards the head, hindwing out and down
            angle = fan * math.radians(24 if hinge > 55 else -22)
            dx, dz = (x - 3) * (1 + .8 * fan), (z - hinge) * (1 + .15 * fan)
            x, z = 3 + dx * math.cos(angle) - dz * math.sin(angle), hinge + dx * math.sin(angle) + dz * math.cos(angle)
            back *= 1 - fan
        q = xf((side * (x * (1 + .28 * spread * reach)), y - back - 4.5 * spread * reach, z + 5 * spread * reach + sway * .25 * reach))
        if dying:      # nothing goes through the floor; the spread tips rest a little raised, so they show from the side
            q[2] = max(1.2, q[2] + 7 * fan * max(0., min(1., (x - 9) / 22)))
        return q

    fore = [(2.2, -5.2, 66), (8, -7, 72.5), (15.5, -8.6, 70.5), (20.5, -9.6, 63), (19.6, -9.8, 54), (20.2, -9.8, 49),
            (16.8, -9.6, 48), (16.4, -9.4, 43.5), (12.8, -9, 46), (8.6, -7.8, 51), (4.4, -6.2, 58)]
    hind = [(3.6, -5.6, 56), (9.5, -7.4, 51), (15, -8.8, 40), (15.6, -9, 33), (12.6, -8.8, 33), (13.2, -8.8, 27),
            (10.4, -8.4, 28), (9.6, -8.2, 21.5), (7.2, -7.4, 30), (5, -6.4, 43)]
    for side in (-1, 1):
        put = lambda pts: [at(side, q, 62) for q in pts]
        low = lambda pts: [at(side, q, 52) for q in pts]
        flat = lambda points, pts, mat, tone, bias, outline=True: surface(points, pts, mat, tone, bias, outline)
        flat(ink, low(hind), 'wing', 1, .9)
        flat(ink, low([(6.4, -6.8, 47), (12.8, -8.6, 39), (13.4, -8.8, 35), (10, -8.2, 34), (8, -7.6, 37)]), 'wing', 2, .84, False)
        flat(ink, low([(8.8, -7.8, 36.5), (11.8, -8.5, 35.5), (11, -8.4, 31.5), (8.8, -7.8, 32.5)]), 'sand', 2, .8, False)
        flat(ink, put(fore), 'wing', 2, .35)
        # Dark leading edge, a pale sand band and the eyespot.
        flat(ink, put([(3, -5.4, 66), (8, -7, 71.5), (15.3, -8.6, 69.5), (19.4, -9.5, 63.5), (15, -8.8, 65.5), (8.5, -7.2, 67)]), 'wing', 1, .3, False)
        flat(ink, put([(6.4, -6.8, 55.5), (11, -8.1, 53), (18.6, -9.7, 51), (18.4, -9.7, 54), (11.6, -8.3, 56.5), (7.8, -7.2, 59)]), 'sand', 2, .26, False)
        flat(ink, put([(9, -7.5, 55), (15, -9, 52.6), (18, -9.6, 52), (15, -9, 54)]), 'sand', 3, .24, False)
        for radius, mat, tone, bias in ((4.3, 'sand', 3, .2), (3.0, 'ember', 1, .16), (1.7, 'eye', 1, .12)):
            flat(ink, put([(13.8 + radius * math.cos(i / 10 * math.tau), -8.9, 62.2 + radius * math.sin(i / 10 * math.tau)) for i in range(10)]), mat, tone, bias, radius > 4)
        flat(ink, put([(12.4, -8.9, 63.2), (13.6, -8.9, 63.8), (13.4, -8.9, 62.6)]), 'sand', 3, .08, False)
        for vein in ([(4, -5.7, 64.5), (10, -7.7, 60.5), (9.6, -7.6, 59.6), (4.4, -5.8, 63)],
                     [(5, -6, 59.5), (13, -8.8, 47.5), (12.2, -8.6, 47.4), (4.8, -6, 58.4)]):
            flat(ink, put(vein), 'wing', 1, .22, False)


# ---------------------------------------------------------------------------------------------------------------- head
def face(ink, head, p):
    H, hd, front, side = head['H'], head['hd'], head['front'], head['side']
    C = ink.color
    poly = lambda pts, colour, z, outline=True: ink.poly([H(*q) for q in pts], colour, hd - z, outline)
    narrow = .6 if cc.FEMALE else 0
    shape = [(-8, 7.5), (-9.6, 1.5), (-9 + narrow, -4), (-5.6 + narrow, -8.4), (0, -11.8), (5.6 - narrow, -8.4), (9 - narrow, -4), (9.6, 1.5), (8, 7.5), (0, 10.5)]
    poly(shape, C['skin'][2], 4)
    poly([(4.4, 6), (8.2, 6), (9.2, 1), (8.4 - narrow, -4), (5.2, -8), (0, -11.4), (3.6, -5)], C['skin'][1], 4.05, False)
    if front < -.4:
        return
    for sx in (-1, 1):
        if abs(side) > .85 and sx * side < 0:
            continue
        ex = sx * 4.5 * max(.3, front) + side * 3.4
        ey = -1.4
        narrow_eye = max(.62, 1 - .45 * max(0, -sx * side))      # the far eye foreshortens
        E = lambda dx, dy: (ex + dx * sx * narrow_eye, ey + dy)
        if p.get('eyes') == 'closed':
            poly([E(-3, .9), E(-1, -.9), E(1.4, -.9), E(3.4, 1.3), E(1.2, .5), E(-.8, .5)], 1, 5.8, False)
        else:
            # A large upswept compound eye: ink rim, deep violet, an iris-coloured lower crescent and two glints.
            poly([E(-2.9, -.2), E(-1.8, 2.4), E(.8, 3.2), E(3.9, 3.5), E(3.4, .2), E(1.6, -2.5), E(-1.2, -2.7)], C['eye'][1], 5.3)
            poly([E(-2.3, -.3), E(-.8, -1.2), E(1.2, -1), E(2.9, .4), E(1.4, -2.1), E(-1, -2.2)], C['iris'][2], 5.45, False)
            poly([E(-1.4, 1.9), E(.8, 2.6), E(3.1, 2.8), E(1.4, 1.4)], C['eye'][0], 5.46, False)
            gx = ex - 1.0
            poly([(gx - .8, ey + .5), (gx + .8, ey + .5), (gx + .8, ey + 2.1), (gx - .8, ey + 2.1)], 2, 5.7, False)
            poly([(ex + .8, ey - 1.5), (ex + 1.8, ey - 1.5), (ex + 1.8, ey - .5), (ex + .8, ey - .5)], C['eye'][3], 5.7, False)
        if cc.FEMALE and p.get('eyes') != 'closed':
            poly([E(2.8, 3), E(5.2, 4.6), E(3.6, 1.8)], 1, 5.62, False)
        # Pale wing mark on the cheek: the race's marking.
        M = lambda dx, dy: H(ex + dx * sx * narrow_eye, dy)
        ink.poly([M(-1.2, -4.4), M(3.4, -3.6), M(2.2, -5.2), M(.2, -5.6)], C['fluff'][3], hd - 5.65, False)
        ink.poly([M(.2, -6.2), M(2.2, -6.4), M(1, -7.4)], C['fluff'][2], hd - 5.66, False)
    mx = side * 4.6
    poly([(mx - .9, -7.8), (mx, -8.6), (mx + .9, -7.8), (mx, -8)], C['mouth'][1], 5.6, False)


def turned(head, point, extra=0.):
    """Head-local (right, forward, up) -> screen (u, v) on the head's axis, and the depth offset towards the camera."""
    x, y, z = point
    front, side = head['front'], head['side']
    return (x * front + y * side, z), head['hd'] - 5 - (y * front - x * side) * .55 - extra


def tuft(ink, head, point, radius, tone=2, teeth=6, light=True, spin=.4):
    (u, v), depth = turned(head, point)
    H = head['H']
    ring = lambda cu, cv, r, n, a0: [H(cu + math.cos(a0 + i / (n * 2) * math.tau) * r * (1 if i % 2 == 0 else .74),
                                       cv + math.sin(a0 + i / (n * 2) * math.tau) * r * (1 if i % 2 == 0 else .74)) for i in range(n * 2)]
    # The outline lies behind the whole cluster, so tufts merge into one soft mass with a single contour.
    ink.poly(ring(u, v, radius + .95, teeth, spin), 1, head['hd'] + 2.5, False)
    ink.poly(ring(u, v, radius, teeth, spin), ink.color['hair'][tone], depth, False)
    if light:
        ink.poly(ring(u - radius * .3, v + radius * .34, radius * .42, 4, spin + .5), ink.color['hair'][min(3, tone + 1)], depth - .03, False)


def fur(ink, head, hat, sway):
    """A velvet cap with a scalloped hairline and, bare-headed, soft crest tufts that turn with the head."""
    H, hd, front = head['H'], head['hd'], head['front']
    C = ink.color
    poly = lambda pts, colour, z, outline=True: ink.poly([H(*q) for q in pts], colour, hd - z, outline)
    if front < -.4:
        poly([(-10, 8), (-10.8, 0), (-9, -7), (-6, -6.4), (-4.4, -9.6), (-1.4, -8), (1, -10.6), (3.6, -8), (6, -9.4), (7, -6), (9.4, -6.8), (10.8, 0), (10, 8), (6, 13.4), (0, 15), (-6, 13.4)], C['hair'][2], 5.2)
        poly([(2, 12), (8, 9), (10.2, 0), (9, -5.6), (6, -7), (4, 2)], C['hair'][1], 5.25, False)
        for cu, cv in ((-5, 2), (0, -2.5), (4.5, 3), (-2, 7)):
            poly([(cu - 2.4, cv + 1.6), (cu - .8, cv - .2), (cu, cv + 1), (cu + .8, cv - .2), (cu + 2.4, cv + 1.6), (cu, cv + 2.4)], C['hair'][3 if cv > 1 else 1], 5.3, False)
    cap = [(-10.6, 1), (-11.2, 7), (-8.6, 12.6), (-3.4, 15.6), (3.4, 15.6), (8.6, 12.6), (11.2, 7), (10.6, 1),
           (9.2, 3.8), (7.6, 2.6), (6, 6.2), (3.8, 4.6), (2, 7.4), (0, 4), (-2, 7.4), (-3.8, 4.6), (-6, 6.2), (-7.6, 2.6), (-9.2, 3.8)]
    poly(cap, C['hair'][2], 6)
    poly([(1.5, 14.4), (7.6, 12), (10.2, 6.6), (9.6, 3.6), (7, 6), (5, 10.4)], C['hair'][1], 6.05, False)
    poly([(-7.6, 11.2), (-3, 14.2), (1.4, 13.8), (-1.4, 11.8), (-5, 10)], C['hair'][3], 6.1, False)
    # Fluffy brows, flicking up and out.
    side = head['side']
    if front >= -.4:
        for sx in (-1, 1):
            if abs(side) > .85 and sx * side < 0:
                continue
            ex = sx * 4.5 * max(.3, front) + side * 3.4
            poly([(ex - 1.6 * sx, 3.4), (ex + .6 * sx, 5.2), (ex + 4.2 * sx, 6.4), (ex + 2.6 * sx, 4.2), (ex + .4 * sx, 3.2)], C['brow'][3], 6.2, False)
    if hat:
        for sx in (-1, 1):
            tuft(ink, head, (sx * 9.4, -.6, -2.6), 2.4, 2, light=False)
        return
    crest = [((-6.4, -5, 10.6), 3.8, 1), ((0, -7, 11.8), 4.2, 1), ((6.4, -5, 10.6), 3.8, 1), ((0, -9.4, 5), 4.6, 1),
             ((-7.4, -6, 3.4), 3.8, 1), ((7.4, -6, 3.4), 3.8, 1), ((0, -8.6, -2), 4.0, 1),
             ((-4.8, 0, 14), 3.6, 2), ((4.8, 0, 14), 3.6, 2), ((0, 1, 15.6), 3.8, 2),
             ((-9.4, -.8, 7.6), 3.4, 2), ((9.4, -.8, 7.6), 3.4, 2),
             ((-10.2, -2.8, 1), 2.9, 2), ((10.2, -2.8, 1), 2.9, 2), ((-9.6, -2.6, -3.8), 2.2, 2), ((9.6, -2.6, -3.8), 2.2, 2),
             ((-3.4, 7.4, 10.6), 2.7, 2), ((3.4, 7.4, 10.6), 2.7, 2), ((0, 8, 12), 2.8, 2)]
    if not cc.FEMALE:      # a swept-back tuft instead of the round crown
        crest += [((-2.4, -3, 17), 2.6, 2), ((1.6, -5.4, 16.6), 2.9, 2), ((.2, -9, 13.6), 3.0, 1)]
    for i, (point, radius, tone) in enumerate(crest):
        tuft(ink, head, point, radius, tone, light=i in (0, 2, 3, 7, 9, 10, 16), spin=.35 * i)


def mane(ink, xf, sway):
    """The woman's mane: soft tufts down the nape to the shoulder blades (shorter than a Human's long hair)."""
    for i, (x, y, z, r) in enumerate([(-5, -6.2, 80, 3.8), (5, -6.2, 80, 3.8), (0, -7.4, 78, 4.4), (-3.6, -7.8, 73, 3.8),
                                      (3.6, -7.8, 73, 3.8), (0, -8.8, 68.5, 3.6), (-1.6, -9.2, 63.5, 2.8), (1.4, -9.6, 59.5, 2.2)]):
        puff(ink, xf((x + sway * (80 - z) * .035, y, z)), r, 'hair', 2 if i > 1 else 1, -.3, teeth=7)


def antennae(ink, head, sway, droop=0):
    """Two feathered antennae: an arched shaft with a toothed comb on both sides, lit from above."""
    H, front, side = head['H'], head['front'], head['side']
    C = ink.color
    for sx in (-1, 1):
        hidden = sx * side < -.9
        far = sx * side < -.5
        control = [(3.2, 3.5, 12.5), (4.4, 8.5, 23), (10.2, 3, 29.5), (18.6, -7, 24.5)]
        if hidden:      # in profile the far one reaches forward, so the pair reads as two plumes
            control = [(3.2, 3.5, 12.5), (4.4, 7, 21), (9.5, 11, 26.5), (17.5, 15, 21.5)]
        if droop:      # limp: the plumes splay out and sag towards the face
            limp = [(3.2, 3.5, 12.5), (8, 8, 19), (17, 6, 17.5), (24, 0, 8)]
            control = [tuple(a + (b - a) * droop for a, b in zip(q, r)) for q, r in zip(control, limp)]
        shaft, depth = [], []
        for i in range(25):
            t = i / 24
            m = 1 - t
            x, y, z = [m ** 3 * control[0][a] + 3 * m * m * t * control[1][a] + 3 * m * t * t * control[2][a] + t ** 3 * control[3][a] for a in range(3)]
            uv, d = turned(head, (sx * x + sway * .55 * t * t, y, z + sway * .35 * t * t * sx))
            shaft.append(V(*uv))
            depth.append(d)
        upper, lower = [], []
        for i in range(25):
            t = i / 24
            tangent = unit(shaft[min(i + 1, 24)] - shaft[max(i - 1, 0)])
            normal = V(-tangent[1], tangent[0])
            if normal[1] < -.15 or (abs(normal[1]) <= .15 and normal[0] > 0):
                normal = -normal
            u = max(0, (t - .24) / .76)
            width = min(1, u * 3) * min(1, (1.1 - u) * 1.7) if u > 0 else 0
            tooth = i % 3 == 1
            for out, sign, reach in ((upper, 1, 5.0), (lower, -1, 3.9)):
                w = .55 + width * reach * (1 if tooth else .46)
                out.append(shaft[i] + normal * sign * w + tangent * (1.7 * width if tooth else 0))
        mean = float(np.mean(depth[8:]))
        screen = lambda pts: [H(*q) for q in pts]
        ink.poly(screen(upper + lower[::-1]), C['plume'][1 if hidden else 2], mean)
        ink.poly(screen(upper[6:] + shaft[6:][::-1]), C['plume'][2 if hidden else 3], mean - .03, False)
        for i in range(8, 24, 3):      # barb lines between the teeth
            for edge in (upper, lower):
                a, b = shaft[i - 1], edge[i - 1]
                ink.poly(screen([a, a * .15 + b * .85, a * .15 + b * .85 + V(.7, .3), a + V(.8, .2)]), C['plume'][1], mean - .05, False)
        for i in range(0, 23):
            a, b = shaft[i], shaft[i + 1]
            n = unit(b - a)
            n = V(-n[1], n[0]) * (.7 if i < 7 else .5)
            ink.poly(screen([a + n, b + n, b - n, a - n]), C['plume'][0 if hidden else 1], (depth[i] if i < 7 else mean) - .08, False)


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
    lift = 6.4 if hat else 11.5      # over the fur crest when bare; under any worn head piece, as on a Human
    if front >= -.4:
        ink.poly([H(*q) for q in [(-10.8, 5.6), (-6, 8.4), (0, 9.4), (6, 8.4), (10.8, 5.6), (10.8, 4.2), (6, 7), (0, 8), (-6, 7), (-10.8, 4.2)]], C['gold'][2], hd - lift)
        gx = side * 7.5
        ink.poly([H(gx, 11.2), H(gx + 2.1, 8.8), H(gx, 6.6), H(gx - 2.1, 8.8)], C['glow'][2], hd - lift - .1)
        ink.poly([H(gx, 9.8), H(gx + .8, 8.8), H(gx, 7.8), H(gx - .8, 8.8)], C['glow'][3], hd - lift - .15, False)
