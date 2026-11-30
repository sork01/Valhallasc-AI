"""The twelve mounts for the sharp renderer (mount_sharp.py).

Every builder takes (clip, k, n) and returns (prims, bob): the shapes of frame k of n in model space (origin on the
ground under the saddle, +y forward, +z up) and how far the saddle rises in that frame, which the client adds to the
rider. Sizes, saddle positions and the seat values in REGISTRY keep the fit of the earlier art. The `run` clip runs
forwards: a planted foot pushes back and a lifted foot travels forwards.
"""
import math

import numpy as np

import mount_models as old
from mount_sharp import Ell, Cone, Blade, Eye, Stroke, Stamp, INK, V, unit, frame_z, ik2

TAU = math.tau
S, C = math.sin, math.cos
LEATHER, GOLD, BLANKET, EYE, WHITE, IRIS, FLAT = old.LEATHER, old.GOLD, old.BLANKET, old.EYE, old.WHITE, old.IRIS, old.FLAT


def lerp(a, b, f):
    return a + (b - a) * f


def bez(p0, p1, p2, p3, n):
    p0, p1, p2, p3 = (np.array(p, float) for p in (p0, p1, p2, p3))
    return [((1 - t) ** 3) * p0 + 3 * ((1 - t) ** 2) * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3 for t in (i / n for i in range(n + 1))]


def tube(points, radii, mat, **style):
    """One continuous limb through the points; radii are given per point or as key radii spread evenly along them."""
    n = len(points)
    if len(radii) != n:
        radii = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(radii)), radii)
    return [Cone(points[i], points[i + 1], radii[i], radii[i + 1], mat, **style) for i in range(n - 1)]


def spike(base, tip, r, mat, **style):
    return Cone(base, tip, r, .22, mat, **style)


def leaf(a, b, w, normal, mat, belly=.4, **style):
    """A pointed flat shape from a to b (feather, lock, leaf, fin), `w` half wide, lying in the plane of `normal`."""
    a, b = np.array(a, float), np.array(b, float)
    axis = b - a
    side = unit(np.cross(np.array(normal, float), axis))
    pts = [a + side * w * .55, a + axis * belly + side * w, a + axis * .76 + side * w * .62, b,
           a + axis * .74 - side * w * .5, a + axis * belly - side * w * .82, a - side * w * .45]
    return Blade(pts, mat, **style)


def step(u, swing, lift, duty=.5):
    """A foot in its stride: planted for `duty` of it, pushing back; then lifted and carried forwards."""
    u %= 1.0
    if u < duty:
        return swing * (1 - 2 * u / duty), 0.0
    v = (u - duty) / (1 - duty)
    return swing * (2 * v * v * (3 - 2 * v) - 1), lift * S(math.pi * v)


def below(z, mat):
    return lambda P: [(mat, P[:, 2] < z)]


def painter(*rules):
    """Paint rules applied in order: each is (material, function of the hit points -> mask)."""
    return lambda P: [(mat, rule(P)) for mat, rule in rules]


def flower(c, petal, heart='gold', big=False, normal=None, tone=3):
    rows = ['..p..', '.ppp.', 'ppypp', '.ppp.', '..p..'] if big else ['.p.', 'pyp', '.p.']
    return Stamp(c, rows, {'p': (petal, tone), 'y': (heart, 3)}, lift=3.4, normal=normal)


def glint(c, mat='gold', lift=3.0):
    return Stamp(c, ['.w.', 'wxw', '.w.'], {'w': (mat, 3), 'x': ('white', 3)}, lift=lift)


def saddle(y, z, width=9.5, length=9.5, trim='gold'):
    """A draped blanket with a gold border, a stitched leather seat with pommel and cantle, and stirrups."""
    out = [Ell((0, y, z), (width + .4, length + .6, 2.7), 'blanket', part='cloth', line=.7),
           Ell((0, y - length * .1, z + 2.1), (width - 2.2, length - 1, 2.5), 'leather', part='seat', line=.6),
           Ell((0, y + length * .74, z + 3.5), (2.6, 1.9, 2.8), 'leather', part='pommel', line=.5),
           Ell((0, y + length * .78, z + 5.9), (1.4, 1.2, 1.3), 'gold', part='knob', line=.5),
           Ell((0, y - length * .84, z + 3.6), (width - 3, 1.7, 3.1), 'leather', part='cantle', line=.5),
           Stroke([(-(width - 3.4), y - length * .84, z + 6.4), (0, y - length * .84, z + 7), (width - 3.4, y - length * .84, z + 6.4)], 'gold', 2)]
    for sx in (-1, 1):
        x = sx * (width + 1.0)
        flap = [(x, y + length * .82, z + .4), (x, y - length * .86, z + .4), (x + sx * .5, y - length * .98, z - 6.4),
                (x + sx * .7, y - length * .45, z - 8.2), (x + sx * .7, y + length * .45, z - 8.2), (x + sx * .5, y + length * .94, z - 6.4)]
        out.append(Blade(flap, 'blanket', normal=(sx, 0, .25), part=f'flap{sx}', line=.5))
        edge = [np.array(p, float) + (sx * .25, 0, 0) for p in flap]
        out.append(Stroke(edge[1:] + [edge[0]], trim, 2, normal=(sx, 0, .2)))
        out += tube([V(sx * (width + 1.7), y + .8, z + .6), V(sx * (width + 2.2), y + 1.4, z - 9)], [.95, .95], 'leather', part=f'strap{sx}', line=.4)
        ring = [(sx * (width + 2.5), y + 1.4 + 1.9 * C(a), z - 10.6 + 1.9 * S(a)) for a in np.linspace(0, TAU, 9)]
        out += tube([np.array(p, float) for p in ring], [.62] * 9, 'gold', part=f'iron{sx}', line=.4)
    return out


def frame_pitch(angle):
    c, s = C(angle), S(angle)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


# ============================================================================= the horse family
HORSE = old.HORSE
QUAD = ((-1, True, 0.0), (1, True, .5), (-1, False, .5), (1, False, 0.0))   # side, front, trot phase


def hoofed_leg(i, sx, front, phase, clip, k, n, z0, thick=1.0, sock=None, hoof='hoof', mat='coat', tuft=None, lift=8.5):
    y = 12.0 if front else -13.0
    hip = V(sx * 6.0, y, 29 + z0)
    dy, dz = step(k / n + phase, 7.2 if front else 6.8, lift if front else lift - 1.2) if clip == 'run' else (0.0, 0.0)
    foot = V(sx * 6.2, y + dy + (.8 if front else -1.0), dz)
    curl = min(1.0, dz / 6.0)                                        # a lifted hoof folds back under the leg
    fetlock = foot + V(0, -1.0 - curl * (1.6 if front else .6), 5.2 + curl * .6)
    knee, fetlock = ik2(hip, fetlock, 12.6, 12.0, V(0, 1 if front else -1, 0))
    foot = fetlock + V(0, 1.0 + curl * (-1.2 if front else .4), -5.2)
    foot[2] = max(foot[2], 0.0)
    part = f'leg{i}'
    paint = below(10.2 + dz, sock) if sock else None
    out = [Cone(hip, knee, (5.2 if front else 5.9) * thick, 2.9 * thick, mat, part=part, line=1.3, paint=paint),
           Cone(knee, fetlock, 2.7 * thick, 2.0 * thick, mat, part=part, line=1.3, paint=paint),
           Cone(fetlock, foot + V(0, .5, 2.9), 2.2 * thick, 2.1 * thick, mat, part=part, line=1.3, paint=paint),
           Ell(knee, (3.1 * thick,) * 3, mat, part=part, line=1.3, paint=paint),
           Cone(foot + V(0, .5, 3.4), foot + V(0, 1.2, 2.2), 2.5 * thick, 3.2 * thick, hoof, part=f'hoof{i}', line=.6),
           Stroke([foot + V(-2.2, 2.6, 4.6), foot + V(0, 4.0, 4.4), foot + V(2.2, 2.6, 4.6)], hoof, 0)]
    if tuft:
        for a in (-1, 0, 1):
            out.append(leaf(fetlock + V(sx * 1.4, a * 1.8, .8), foot + V(sx * 2.6, a * 2.8 - 1.6, 2.6), 1.5, (sx, .2, .2), tuft, part=f'tuft{i}{a}', line=.5))
    return out


def equine_frame(clip, k, n):
    run = clip == 'run'
    ph = TAU * k / n
    z0 = (abs(S(ph)) * 1.8 - .5) if run else S(ph) * .35
    nod = S(ph * 2 + 1) * 1.4 if run else S(ph) * .6
    return run, ph, z0, nod


def horse_body(z0, mat='coat', slim=0.0, paint=None):
    out = [Ell((0, -2, 31.5 + z0), (10.0 - slim, 17.5, 10.9 - slim), mat, part='body', paint=paint),
           Ell((0, 11.5, 32.6 + z0), (10.4 - slim, 9.2, 11.6 - slim), mat, part='body', paint=paint),
           Ell((0, -13, 33.4 + z0), (10.7 - slim, 9.6, 11.5 - slim), mat, part='body', paint=paint)]
    for sx in (-1, 1):
        out += [Ell((sx * (6.4 - slim * .5), -13, 31 + z0), (4.9, 7.4, 8.8 - slim), mat, part='body', paint=paint, bias=.02),
                Ell((sx * (6.4 - slim * .5), 11.5, 31 + z0), (4.6, 6.0, 8.6 - slim), mat, part='body', paint=paint)]
    return out


def horse_head(head, z0, nod, mats, blaze=True, bridle=True, eye='soft', iris='iris', slim=0.0):
    """The neck and the long tapered head. -> (prims, poll, muzzle, neck foot, neck top)."""
    neck_a, neck_b = V(0, 13.5, 36.5 + z0), V(0, 23.0, 51.5 + z0 + nod * .35)
    poll, muzzle = head + V(0, -2.6, 1.6), head + V(0, 8.0, -7.0)
    axis = unit(muzzle - poll)
    up = unit(np.cross(V(1, 0, 0), axis))
    if up[2] < 0:
        up = -up
    length = np.linalg.norm(muzzle - poll)
    rules = []
    if blaze:
        rules.append(('blaze', lambda P: (np.abs(P[:, 0]) < 1.2 + .5 * np.clip(((P - poll) @ axis) / length, 0, 1)) & ((P - poll) @ up > 2.0)))
    rules.append((mats.get('muzzle', 'nose'), lambda P: (P - poll) @ axis > length - .9))
    paint = painter(*rules)
    coat = mats.get('coat', 'coat')
    out = [Cone(neck_a, neck_b, 7.9 - slim, 4.6 - slim * .5, coat, part='body'),
           Cone(poll, muzzle, 5.7 - slim, 3.4 - slim * .4, coat, part='head', line=1.0, paint=paint),
           Ell(lerp(poll, muzzle, .24) - up * 1.1, (4.7 - slim, 5.1, 4.4 - slim * .5), coat, part='head', line=1.0, paint=paint)]
    for sx in (-1, 1):
        eye_at = lerp(poll, muzzle, .30) + V(sx * (4.75 - slim), 0, 0) + up * 1.5
        out.append(Eye(eye_at, (sx, .55, .12), iris=iris, size=2, kind=eye))
        nostril = muzzle + V(sx * (2.7 - slim * .4), 1.2, 0) + up * 1.0
        out.append(Stroke([nostril + up * .9, nostril - up * .6 + axis * .6], coat, 0, normal=(sx, .8, 0), ink=True))
        lip = lambda f, drop: lerp(poll, muzzle, f) + V(sx * (3.5 - slim * .4), 0, 0) - up * drop
        out.append(Stroke([lip(.72, 2.2), lip(.9, 2.5), lip(1.08, 1.7)], coat, 0, normal=(sx, .4, 0)))
    if bridle:
        def ring(f, r, part):
            at = lerp(poll, muzzle, f)
            pts = [at + V(C(a) * r, 0, 0) + up * S(a) * r for a in np.linspace(0, TAU, 13)]
            return tube(pts, [.62] * len(pts), 'leather', part=part, line=.45)
        out += ring(.74, 4.45 - slim * .7, 'noseband')
        for sx in (-1, 1):
            a = poll + V(sx * (5.0 - slim), 1.0, 0) + up * 3.0
            b = lerp(poll, muzzle, .74) + V(sx * (4.5 - slim * .7), 0, 0)
            out += tube([a, lerp(a, b, .5) + V(sx * .5, 0, 0), b], [.55] * 3, 'leather', part=f'cheek{sx}', line=.45)
            out.append(Ell(b + V(sx * .5, 0, -.4), (1.15, 1.15, 1.15), 'gold', part=f'bit{sx}', line=.4))
            rein = bez(b + V(sx * .3, -.4, -1), b + V(sx * 2.6, -9, -9), V(sx * 8, 14, 44 + z0), V(sx * 3.2, 6, 47.5 + z0), 9)
            out += tube(rein, [.5] * len(rein), 'leather', part=f'rein{sx}', line=.45)
    return out, poll, muzzle, neck_a, neck_b


def ears(head, mat, inner='nose', spread=3.4, high=12.0, wide=2.4, part='ear'):
    out = []
    for sx in (-1, 1):
        base = head + V(sx * spread, -3.6, 4.2)
        tip = head + V(sx * (spread + 1.6), -5.6, high)
        out.append(spike(base, tip, wide, mat, part=f'{part}{sx}', line=.7))
        face = V(sx * .2, 1, .1)
        side = V(sx * 1.0, 0, -.25)
        out.append(Blade([base + face * 2.1 + side * .9, lerp(base, tip, .72) + face * .9, base + face * 2.1 - side * .9], inner,
                         normal=face, part=f'{part}in{sx}', line=.3))
    return out


def mane(neck_a, neck_b, head, ph, run, mat='coat2', streak=None, long=1.0, wave=0.0, count=7):
    """A crest of pointed locks down both sides of the neck, and a forelock."""
    out = []
    back = unit(V(0, -.8, .62))
    crest = [lerp(neck_a, neck_b, f) + back * (7.4 - 3.0 * f) for f in np.linspace(.0, 1.06, 6)]
    out += tube(crest, [2.1, 2.9, 2.4], mat, part='mane', line=.8)
    for i in range(count):
        f = i / (count - 1)
        c = lerp(neck_a, neck_b, .02 + f * 1.0) + back * (7.6 - 3.0 * f)
        flow = (4.6 + (2.0 * S(ph * 2 - i * .8) if run else .7 * S(ph - i * .7))) if run else .8 * S(ph - i * .7)
        for sx in (-1, 1):
            drop = (8.4 - 2.2 * f) * long
            tip = c + V(sx * (5.0 + .6 * (i % 2) + wave * S(i * 1.9 + ph)), -3.4 - flow - wave * 1.4 * (1 + S(i * 1.3 + ph)), -drop + (flow * .45 if run else 0))
            colour = streak if (streak and i % 3 == 1) else mat
            out.append(leaf(c + V(sx * 1.5, .6, 1.0), tip, 2.5, (sx, .15, .3), colour, part=f'lock{i % 2}{sx}', line=.55, bias=.10 if i % 2 else -.03))
    for i, (dx, down) in enumerate(((-2.2, 3.6), (.4, 5.0), (2.6, 3.0))):
        a = head + V(dx * .5, -2.6, 7.0)
        out.append(leaf(a, head + V(dx * 1.5 + (S(ph * 2 + i) * .8 if run else 0), 5.2 - abs(dx) * .3, 7.6 - down), 1.9, (dx * .3, .35, 1), mat, part=f'fore{i}', line=.55, bias=.08 * (i % 2)))
    return out


def horse_tail(z0, ph, run, mat='coat2', streak='coat', long=1.0, wave=0.0):
    sway = S(ph * (2 if run else 1)) * (4.6 if run else 2.6)
    lift = 5.0 if run else 0.0
    root = V(0, -20.5, 39.5 + z0)
    pts = bez(root, V(0, -30, 43 + z0 + lift * .5), V(sway * .6, -33 - lift, 30 + z0 + lift), V(sway, -32.5 - lift * 1.6, 18 - 5 * (long - 1) + z0 * .5 + lift * 1.2), 10)
    out = tube(pts, [2.4, 4.6, 4.4, 2.6, .9], mat, part='tail', line=1.0)
    for j, (a, dx, dyy, w) in enumerate(((3, 3.0, -3.4, 2.4), (4, -3.2, -3.0, 2.4), (5, 3.4, .8, 2.0), (6, -2.8, 1.4, 2.0), (6, .4, -4.6, 2.2))):
        base = pts[a]
        end = pts[-1] + V(dx + wave * S(ph + j), dyy, -3.0 + (j % 3) * 1.6)
        colour = streak if (streak and j in (1, 3)) else mat
        out.append(leaf(base, end, w, (1, 0, .2) if dx else (0, 1, .2), colour, part=f'strand{j % 2}', line=.55, bias=.1 if j % 2 else 0))
    out.append(Stroke([p + V(2.6, -2.2, 1.4) for p in pts[2:9]], mat, 3, lift=4))
    out.append(Stroke([p + V(-2.6, -2.2, 1.4) for p in pts[2:9]], mat, 3, lift=4))
    return out


def horse(clip, k, n):
    run, ph, z0, nod = equine_frame(clip, k, n)
    head = V(0, 28.5, 52 + z0 + nod)
    prims = horse_body(z0)
    neck, poll, muzzle, a, b = horse_head(head, z0, nod, {}, blaze=True)
    prims += neck + ears(head, 'coat') + mane(a, b, head, ph, run, streak=None) + horse_tail(z0, ph, run)
    for i, (sx, front, off) in enumerate(QUAD):
        sock = 'blaze' if (front and sx < 0) or (not front and sx > 0) else 'coat2'
        prims += hoofed_leg(i, sx, front, off, clip, k, n, z0, sock=sock)
    prims += saddle(-1.5, 41.8 + z0, 10, 9.5)
    for sx in (-1, 1):                                              # a breast strap with a gold medallion
        strap = bez(V(sx * 10.8, 5, 40 + z0), V(sx * 12.0, 14, 36 + z0), V(sx * 8, 22, 33 + z0), V(0, 22.4, 33 + z0), 8)
        prims += tube(strap, [.8] * len(strap), 'leather', part='breast', line=.45)
    prims.append(Ell((0, 22.8, 32.6 + z0), (2.2, 1.3, 2.3), 'gold', part='medal', line=.5))
    return prims, z0


# ----------------------------------------------------------------------------- nightmare
NIGHTMARE = old.NIGHTMARE


def flame(base, direction, length, width, ph, i, side=(1, 0, 0), part='flame', core=True):
    """A licking tongue of fire: a wavy pointed blade with a bright core inside it."""
    d = unit(np.array(direction, float))
    across = unit(np.cross(np.array(side, float), d))
    w1, w2 = S(ph * 2 + i * 1.7), S(ph * 2 + i * 1.7 + 1.9)

    def shape(scale, off):
        L, W = length * scale, width * scale
        pts = [base + across * W, base + d * L * .34 + across * (W * .85 + w1 * 1.2), base + d * L * .66 + across * (W * .22 + w2 * 1.8),
               base + d * L + across * w1 * 2.4, base + d * L * .62 + across * (-W * .30 + w2 * 1.8), base + d * L * .40 + across * (-W * .95 + w1),
               base - across * W * .8]
        return [p + np.array(side, float) * off for p in pts]
    outer = Blade(shape(1.0, 0), 'flame', part=f'{part}{i % 2}', line=.5, flat=1 if i % 2 else 2)
    out = [outer]
    if core:
        sx = np.array(side, float)
        for off in (.5, -.5):
            out.append(Blade(shape(.62, off), 'flame', part=f'{part}core{i % 2}', line=9.0, flat=3))
    return out


def nightmare(clip, k, n):
    run, ph, z0, nod = equine_frame(clip, k, n)
    head = V(0, 28.5, 52 + z0 + nod)
    prims = horse_body(z0)
    neck, poll, muzzle, a, b = horse_head(head, z0, nod, {'muzzle': 'coat2'}, blaze=False, bridle=True, eye='glow')
    prims += neck + ears(head, 'coat', inner='flame')
    back = unit(V(0, -.8, .62))
    prims += tube([lerp(a, b, f) + back * (6.6 - 2.6 * f) for f in np.linspace(0, 1.02, 5)], [2.0, 2.6, 2.1], 'flame', part='mane', line=.7, flat=1)
    for i in range(8):
        f = i / 7
        c = lerp(a, b, .0 + f * 1.05) + back * (7.4 - 2.8 * f)
        d = V(0, -1.0 - (.5 if run else 0), .82 - (.4 if run else 0))
        for sx in (-1, 1):
            prims += flame(c + V(sx * 1.2, 0, -.4), d + V(sx * .16, 0, 0), 10.5 + 3 * S(ph + i * 2.1) + (2 if run else 0), 2.5, ph, i, side=(1, 0, 0), part=f'fm{sx}', core=sx > 0 or i % 2 == 0)
    prims += flame(head + V(0, -1.4, 6.4), V(0, .35, 1), 8 + 2 * S(ph * 2), 2.2, ph, 9, part='forelock')
    prims += flame(head + V(0, -1.4, 6.4), V(0, .35, 1), 7 + 2 * S(ph * 2), 2.0, ph, 10, side=(0, 1, 0), part='forelock2', core=False)
    sway = S(ph * (2 if run else 1)) * (4 if run else 2.4)
    lift = 5.0 if run else 0.0
    root = V(0, -21, 39 + z0)
    pts = bez(root, V(0, -30, 41 + z0 + lift), V(sway * .6, -33 - lift, 31 + z0 + lift), V(sway, -34 - lift * 1.4, 23 + lift + z0 * .5), 8)
    prims += tube(pts, [2.2, 3.4, 2.6, 1.0], 'flame', part='tail', line=.8, flat=1)
    for j in range(7):
        base = pts[1 + j]
        for side in ((1, 0, 0), (0, 0, 1)):
            prims += flame(base, V((j % 3 - 1) * .5, -.75, -.45 + (.5 if j % 2 else 0) + (.25 if run else 0)), 11 - j * .5 + 2 * S(ph + j), 3.0, ph, j, side=side, part='tf', core=side == (1, 0, 0))
    for i, (sx, front, off) in enumerate(QUAD):
        prims += hoofed_leg(i, sx, front, off, clip, k, n, z0, sock=None, hoof='hoof')
        dy, dz = step(k / n + off, 7.2 if front else 6.8, 8.5 if front else 7.3) if run else (0.0, 0.0)
        at = V(sx * 6.2, (12.0 if front else -13.0) + dy, dz + 5.0)
        for j, ox in enumerate((-1, 1)):
            prims += flame(at + V(sx * 1.4, ox * 1.8, -.4), V(sx * .25, -.55 + ox * .2, .8), 5.5 + 1.5 * S(ph * 2 + i + j), 1.5, ph, i * 2 + j, side=(1, 0, 0), part=f'hf{i}', core=False)
    prims += saddle(-1.5, 41.8 + z0, 10, 9.5)
    axis = unit(muzzle - poll)
    up = unit(np.cross(V(1, 0, 0), axis))
    up = -up if up[2] < 0 else up
    # a chamfron of dark steel down the face with a gold rim, and two swept horns
    face = lambda f, x, h: lerp(poll, muzzle, f) + V(x, 0, 0) + up * h
    plate = [face(-.02, -3.4, 5.6), face(-.02, 3.4, 5.6), face(.38, 3.0, 5.7), face(.74, 1.3, 4.4), face(.74, -1.3, 4.4), face(.38, -3.0, 5.7)]
    prims += [Blade(plate, 'armor', normal=up, part='chamfron', line=.5), Stroke([p + up * .4 for p in plate + [plate[0]]], 'gold', 2),
              Stroke([face(.05, 0, 6.1), face(.7, 0, 4.9)], 'flame', 2)]
    for sx in (-1, 1):
        h = bez(head + V(sx * 2.6, -.6, 6.0), head + V(sx * 4.6, -1.6, 12), head + V(sx * 6.4, -5.6, 14.5), head + V(sx * 6.0, -10, 16.5), 6)
        prims += tube(h, [2.0, 1.4, .25], 'armor', part=f'horn{sx}', line=.7)
        x = sx * 11.6
        pauldron = [(x, 19.6, 38 + z0), (x, 12, 43.5 + z0), (x, 3.6, 40.5 + z0), (x, 6.4, 31 + z0), (x, 11.5, 27.6 + z0), (x, 17.4, 30.4 + z0)]
        prims += [Blade(pauldron, 'armor', normal=(sx, .35, .35), part=f'plate{sx}', line=.5),
                  Stroke([np.array(p, float) + (sx * .3, 0, 0) for p in pauldron + [pauldron[0]]], 'gold', 3, normal=(sx, 0, .2)),
                  Stamp((x + sx * .6, 11.6, 35.6 + z0), ['..f..', '.fyf.', 'fyyyf', '.fyf.', '..f..'], {'f': ('flame', 1), 'y': ('flame', 3)}, normal=(sx, 0, 0))]
        crack = [(sx * 11.2, -8, 38 + z0), (sx * 11.6, -11, 33.5 + z0), (sx * 11.2, -9.6, 30.6 + z0), (sx * 11.2, -13.6, 26.5 + z0)]
        prims += [Stroke(crack, 'flame', 2, normal=(sx, 0, 0), lift=4.5), Stroke([crack[1], (sx * 11.4, -15.4, 33.6 + z0)], 'flame', 1, normal=(sx, 0, 0), lift=4.5)]
    return prims, z0


# ----------------------------------------------------------------------------- deer: reindeer and sunwoven stag
REINDEER = old.REINDEER


def antlers(head, mat, ph, glow=False):
    out = []
    for sx in (-1, 1):
        beam = bez(head + V(sx * 2.8, -2.4, 5.2), head + V(sx * 8.0, -4.2, 11.5), head + V(sx * 9.6, -9.6, 16), head + V(sx * 7.2, -9.2, 24.5), 8)
        out += tube(beam, [1.9, 1.6, 1.2, .3], mat, part=f'beam{sx}', line=.6)
        for at, to in ((2, V(sx * 1.4, 7.8, 5.2)), (4, V(sx * 5.4, 3.0, 6.4)), (6, V(sx * -2.6, 3.8, 6.2))):
            mid = beam[at] + to * .55 + V(0, .4, -1.0)
            out += tube([beam[at], mid, beam[at] + to], [1.25, .95, .22], mat, part=f'tine{sx}{at}', line=.6)
        if glow:
            out.append(glint(beam[-1] + V(0, 0, 1.2), mat))
    return out


def deer(clip, k, n, collar):
    run, ph, z0, nod = equine_frame(clip, k, n)
    head = V(0, 28.0, 52 + z0 + nod)
    rump = lambda P: (P[:, 1] < -18.6) & (P[:, 2] > 29 + z0)
    prims = horse_body(z0, slim=.5, paint=painter(('blaze', rump)))
    prims.append(Ell((0, -2, 24.4 + z0), (7.4, 15.5, 4.8), 'blaze', part='body', bias=-.05))
    neck, poll, muzzle, a, b = horse_head(head, z0, nod, {'muzzle': 'coat2'}, blaze=False, bridle=False, slim=.7)
    prims += neck
    for sx in (-1, 1):                                                   # wide leaf ears, out to the sides
        base = head + V(sx * 4.0, -3.4, 3.6)
        tip = base + V(sx * 8.4, -2.6, 3.0 + (S(ph + sx) * .7 if not run else -1))
        prims += [leaf(base, tip, 2.9, (sx * .12, .72, .68), 'coat', part=f'ear{sx}', line=.6),
                  leaf(base + V(sx * 1.2, .55, .5), lerp(base, tip, .82) + V(0, .55, .5), 1.5, (sx * .12, .72, .68), 'blaze', part=f'earin{sx}', line=.3)]
    # a shaggy chest ruff in pointed cream locks
    for i, (dx, zz, long) in enumerate(((0, 38, 12), (-3.6, 40, 10), (3.6, 40, 10), (-6.4, 42, 8), (6.4, 42, 8))):
        a0 = V(dx * .8, 21.0 - abs(dx) * .35, zz + z0 + 1.5)
        prims.append(leaf(a0, a0 + V(dx * .25, 1.0, -long - (S(ph * 2 + i) if run else 0)), 3.0, (dx * .12, 1, .15), 'blaze', part=f'ruff{i % 2}', line=.55, bias=.05 * (i % 2)))
    flick = S(ph * 2) * 1.6 if run else S(ph) * .8
    prims += [leaf(V(0, -21.5, 39 + z0), V(flick, -28.5, 40 + z0 + (3 if run else 0)), 4.0, (0, -.45, 1), 'coat', part='tail', line=.8),
              leaf(V(0, -22, 37.6 + z0), V(flick, -27.4, 37 + z0 + (3 if run else 0)), 3.0, (0, -1, .2), 'blaze', part='tailunder', line=.5)]
    for i, (sx, front, off) in enumerate(QUAD):
        prims += hoofed_leg(i, sx, front, off, clip, k, n, z0, thick=.86, sock='coat2', lift=9.5)
    prims += saddle(-1.5, 41.4 + z0, 9.8, 9.5)
    # the collar at the foot of the neck
    centre = lerp(a, b, .34)
    axis = unit(b - a)
    u = V(1, 0, 0)
    v = unit(np.cross(axis, u))
    ring = [centre + u * C(t) * 7.4 + v * S(t) * 7.4 for t in np.linspace(0, TAU, 21)]
    prims += tube(ring, [1.05] * len(ring), collar, part='collar', line=.5)
    return prims, z0, (run, ph, z0, nod, head, ring)


def reindeer(clip, k, n):
    prims, z0, (run, ph, z0, nod, head, ring) = deer(clip, k, n, 'blanket')
    prims += antlers(head, 'horn', ph)
    muzzle = head + V(0, 8.0, -7.0)
    nose = muzzle + V(0, 2.5, .5)
    prims += [Ell(nose, (2.9, 2.6, 2.7), 'nose', part='nose', line=.5, flat=2),
              Stamp(nose + V(0, 2.2, 1.0), ['ww', 'wp'], {'w': ('white', 3), 'p': ('nose', 3)}, lift=4)]
    for i, at in enumerate(ring[:-1]):
        if i % 4 == 0:
            prims.append(Stamp(at + V(0, .3, .6), ['rr.', 'rwr', '.rr'], {'r': ('nose', 1), 'w': ('nose', 3)}, lift=2.2))
    lowest = min(ring, key=lambda p: p[2] - p[1] * .4)
    for sx in (-1, 0, 1):
        bell = lowest + V(sx * 3.4, 2.0, -2.2 + abs(sx) * .9 + (S(ph * 2 + sx) * .5 if run else 0))
        prims += [Ell(bell, (1.9, 1.8, 2.0), 'gold', part=f'bell{sx}', line=.4), Stroke([bell + V(-1, 1.8, -.8), bell + V(1, 1.8, -.8)], 'gold', 0, lift=3)]
    return prims, z0


SUNWOVEN = old.SUNWOVEN


def sunwoven(clip, k, n):
    prims, z0, (run, ph, z0, nod, head, ring) = deer(clip, k, n, 'leaf')
    prims += antlers(head, 'horn', ph, glow=True)
    for i, at in enumerate(ring[:-1]):
        if i % 2 == 0:
            out = unit(at - V(0, 18, at[2]))
            prims.append(leaf(at, at + out * 3.4 + V(0, 0, -2.6 + (i % 4)), 1.5, out + V(0, 0, .6), 'leaf', part=f'garland{i % 4}', line=.4))
        if i % 4 == 1:
            prims.append(flower(at + V(0, .4, .8), 'flower', big=True))
    for i in range(7):                                                   # a wreath on the brow
        t = -.35 + i * (math.pi + .7) / 6
        at = head + V(C(t) * 5.4, -2.6 + S(t) * 3.2, 6.0 + S(t) * 1.2)
        prims.append(leaf(at, at + V(C(t) * 3.4, S(t) * 1.6, 1.6), 1.4, (C(t) * .4, S(t) * .4, 1), 'leaf', part=f'wreath{i % 2}', line=.4))
        if i % 2 == 0:
            prims.append(flower(at + V(0, .5, 1.2), 'flower', big=True))
    for sx in (-1, 1):
        vine = bez(V(sx * 11.0, -20, 39 + z0), V(sx * 12.2, -16, 31 + z0), V(sx * 12.2, -11, 31 + z0), V(sx * 11.8, -8, 36 + z0), 9)
        prims += tube(vine, [.55] * len(vine), 'leaf', part=f'vine{sx}', line=.4)
        for j in (1, 3, 6, 8):
            prims.append(leaf(vine[j], vine[j] + V(sx * .6, (-1) ** j * 2.2, -2.8), 1.25, (sx, 0, .3), 'leaf', part=f'vleaf{sx}{j}', line=.4))
        prims.append(flower(vine[4] + V(sx * .8, 0, -.2), 'flower', big=True, normal=(sx, 0, 0)))
        ribbon = [V(sx * 11.2, 7, 36 + z0), V(sx * 12.6, 5 - (3 if run else 0), 28 + z0 + S(ph * 2) * .8), V(sx * 12.2, 2.5 - (6 if run else 0), 23 + z0 + (4 if run else 0))]
        prims += tube(ribbon, [.8, .8, .3], 'blanket', part=f'ribbon{sx}', line=.4)
        prims.append(glint(V(sx * 11.8, -1.5, 37 + z0), 'gold', lift=4.5))
    return prims, z0


# ----------------------------------------------------------------------------- roseheart unicorn
ROSEHEART = old.ROSEHEART


def heart(c, size, right, up, mat, **style):
    c, right, up = np.array(c, float), np.array(right, float), np.array(up, float)
    shape = [(0, -1.0), (-.72, -.30), (-1.0, .22), (-.84, .68), (-.46, .82), (-.14, .66), (0, .40),
             (.14, .66), (.46, .82), (.84, .68), (1.0, .22), (.72, -.30)]
    return Blade([c + right * x * size + up * y * size for x, y in shape], mat, **style)


def roseheart(clip, k, n):
    run, ph, z0, nod = equine_frame(clip, k, n)
    head = V(0, 28.5, 52 + z0 + nod)
    prims = horse_body(z0, slim=.3)
    neck, poll, muzzle, a, b = horse_head(head, z0, nod, {}, blaze=False, bridle=False, eye='soft', slim=.4)
    prims += neck + ears(head, 'coat', inner='coat2') + mane(a, b, head, ph, run, long=1.35, wave=2.0, count=8)
    prims += horse_tail(z0, ph, run, mat='coat2', streak='nose', long=1.4, wave=2.4)
    for i, (sx, front, off) in enumerate(QUAD):
        prims += hoofed_leg(i, sx, front, off, clip, k, n, z0, thick=.92, sock=None, hoof='hoof', tuft='blaze', lift=9.5)
    # the spiral horn
    base, tip = head + V(0, 1.0, 5.4), head + V(0, 6.6, 22.0)
    prims.append(Cone(base, tip, 2.35, .2, 'gold', part='unihorn', line=.6))
    for i in range(6):
        f = .06 + i * .15
        r = 2.35 * (1 - f) + .2
        at = lerp(base, tip, f)
        turn = [at + V(C(t) * r, S(t) * r, (t / TAU) * 1.7) for t in np.linspace(-.4, math.pi + .4, 8)]
        prims.append(Stroke(turn, 'gold', 0, lift=2.6))
    prims.append(glint(tip + V(0, 0, 1.0), 'gold'))
    prims += saddle(-1.5, 41.6 + z0, 9.9, 9.5)
    # a ribbon collar with a golden heart on the breast
    for sx in (-1, 1):
        strap = bez(V(sx * 10.6, 5, 40 + z0), V(sx * 12.0, 14, 36 + z0), V(sx * 8, 22, 33.6 + z0), V(0, 22.4, 33.6 + z0), 8)
        prims += tube(strap, [1.0] * len(strap), 'blanket', part='ribbon', line=.5)
        side = V(sx * 11.5, -13, 34.5 + z0)
        prims += [heart(side, 4.1, (0, 1, 0), (0, 0, 1), 'blanket', normal=(sx, 0, .3), part=f'mark{sx}', line=.5),
                  Stamp(side + V(sx * .6, -1.2, 1.2), ['ww', 'w.'], {'w': ('blanket', 3)}, lift=4.6, normal=(sx, 0, 0))]
    prims += [heart(V(0, 23.4, 31.4 + z0), 4.4, (1, 0, 0), (0, 0, 1), 'gold', normal=(0, 1, .3), part='locket', line=.5),
              heart(V(0, 24.0, 31.4 + z0), 2.5, (1, 0, 0), (0, 0, 1), 'blanket', normal=(0, 1, .3), part='jewel', line=.3),
              Stamp((0, 24.8, 32.4 + z0), ['w'], {'w': ('white', 3)}, lift=4)]
    return prims, z0


# ============================================================================= springtide bunny
SPRINGTIDE = old.SPRINGTIDE


def springtide(clip, k, n):
    ph = TAU * k / n
    run = clip == 'run'
    # the hop: the forepaws lead by an eighth of a stride, so they touch down first and the hind feet push off last
    flight = TAU * (k / n - 5.5 / 8)
    air = max(0.0, C(flight)) if run else 0.0
    bob = air * 4.4 - .4 if run else S(ph) * .35
    hind_dy, hind_dz = step(k / n, 6.5, 7.0) if run else (0.0, 0.0)
    fore_dy, fore_dz = step(k / n + .125, 5.5, 8.5) if run else (0.0, 0.0)
    prims = [Ell((0, -2, 30 + bob), (12.8, 18.5, 12.8), 'coat', part='body'),
             Ell((0, -13.5, 28 + bob), (13.6, 11, 14.2), 'coat', part='body'),
             Ell((0, 12, 31.5 + bob), (10.8, 10, 11.2), 'coat', part='body')]
    # a fluffy chest and a cotton tail made of pointed tufts
    for i, dx in enumerate((-5.4, -2.0, 1.6, 5.2)):
        a = V(dx * .9, 21.0 - abs(dx) * .3, 33 + bob - (i % 2))
        prims.append(leaf(a, a + V(dx * .22, 1.6, -9.5 + abs(dx) * .35), 2.8, (dx * .1, 1, .1), 'coat', part=f'fluff{i % 2}', line=.55, bias=.1))
    tc = V(0, -25.5, 31 + bob + (1.4 if run and air > .4 else 0))
    prims.append(Ell(tc, (5.6, 5.4, 5.6), 'coat', part='tail', line=.7, bias=.1))
    for a in range(9):
        t = TAU * a / 9
        d = V(C(t), -.35, S(t))
        prims.append(spike(tc + d * 3.4, tc + d * 8.0, 2.2, 'coat', part='tail', line=.7, bias=.1))
    for i, sx in enumerate((-1, 1)):
        # each pair moves together; a paw on the ground pushes back and travels forwards only in the air
        hind = V(sx * 10.4, -13 + hind_dy, 2.6 + hind_dz)
        front = V(sx * 7.0, 15 + fore_dy, 2.8 + fore_dz)
        prims += [Ell((sx * 10.0, -12.5, 24 + bob), (6.4, 9.2, 10.8), 'coat', part=f'haunch{sx}', line=1.1),
                  Cone((sx * 10.2, -13.5, 17 + bob), hind + V(0, -1, 2.4), 5.0, 3.0, 'coat', part=f'haunch{sx}', line=1.1),
                  Cone(hind + V(0, -2.6, .6), hind + V(sx * .4, 10.0, .2), 2.9, 3.4, 'coat', part=f'hfoot{sx}', line=.7),
                  Cone((sx * 7.8, 11, 27 + bob), front + V(0, -.6, 1.8), 5.4, 3.5, 'coat', part=f'arm{sx}', line=1.1),
                  Ell(front + V(0, 2.2, .2), (3.7, 5.0, 3.0), 'coat', part=f'paw{sx}', line=.7)]
        for dx in (-1.3, 1.3):
            prims += [Stroke([front + V(dx, 7.0, 1.6), front + V(dx, 6.8, -.8)], 'coat', 0, lift=2.4),
                      Stroke([hind + V(dx, 12.8, 1.8), hind + V(dx, 12.8, -.8)], 'coat', 0, lift=2.4)]
        prims.append(Stamp(hind + V(sx * 2.6, 9.6, 1.0), ['hh', 'hh'], {'h': ('coat2', 2)}, lift=3, normal=(sx, 0, 0)))
    nod = S(flight + 1.1) * 1.4 if run else S(ph) * .45
    head = V(0, 26.5, 43.5 + bob + nod)
    prims += [Ell(head, (10.0, 9.6, 9.6), 'coat', part='head', line=1.0),
              Ell(head + V(-2.7, 8.0, -3.6), (3.9, 3.6, 3.3), 'coat', part='head', line=1.0, bias=.08),
              Ell(head + V(2.7, 8.0, -3.6), (3.9, 3.6, 3.3), 'coat', part='head', line=1.0, bias=.08),
              Blade([head + V(-2.2, 11.9, -.4), head + V(2.2, 11.9, -.4), head + V(0, 12.4, -2.9)], 'nose', normal=(0, 1, .4), part='nose', line=.3),
              Stroke([head + V(0, 12.1, -2.8), head + V(0, 11.8, -4.4), head + V(-1.7, 11.2, -5.4)], 'coat', 0, lift=3),
              Stroke([head + V(0, 11.8, -4.4), head + V(1.7, 11.2, -5.4)], 'coat', 0, lift=3),
              Blade([head + V(-1.5, 11.0, -5.6), head + V(1.5, 11.0, -5.6), head + V(1.3, 10.8, -8.4), head + V(-1.3, 10.8, -8.4)], 'white', normal=(0, 1, 0), part='teeth', line=.3, flat=3),
              Stroke([head + V(0, 11.3, -5.6), head + V(0, 11.1, -8.2)], 'coat', 0, lift=3)]
    for sx in (-1, 1):
        prims.append(Eye(head + V(sx * 7.6, 6.0, 1.6), (sx * .8, .6, .1), size=2, kind='round'))
        prims.append(Stamp(head + V(sx * 8.2, 5.6, -3.4), ['bbb', '.b.'], {'b': ('coat2', 2)}, lift=3.2, normal=(sx * .8, .6, 0)))
        for i, dz in enumerate((-1.6, -3.4, -5.2)):
            prims.append(Stroke([head + V(sx * 5.0, 10.0, -3.6 - i * .7), head + V(sx * 14.5, 8.6, dz - i * .9)], 'coat', 0, lift=5))
        flop = (C(flight - .8) * 4.0 if run else S(ph - .6) * 1.1)      # the ears stream back in flight
        base = head + V(sx * 3.8, -2.6, 7.2)
        mid = base + V(sx * 2.6, -2.8 - flop * .45, 11.0)
        tip = base + V(sx * 4.6, -6.0 - flop, 20.5 - abs(flop) * .35 - (3 if sx > 0 and not run else 0))
        prims += tube([base, mid, tip], [3.0, 3.9, 2.0], 'coat', part=f'ear{sx}', line=.9)
        face = unit(V(sx * .75, .66, .08))
        wide = unit(np.cross(face, tip - base)) * 2.0
        inner = [lerp(base, mid, .45) + face * 4.1, mid + face * 4.7 + wide, lerp(mid, tip, .86) + face * 3.2,
                 mid + face * 4.7 - wide]
        prims.append(Blade(inner, 'coat2', normal=face, part=f'earin{sx}', line=.3))
    prims += saddle(-2, 42 + bob, 11, 10)
    # blossoms along the saddle rim, never over the rider's seat
    for sx in (-1, 1):
        for i in range(4):
            c = V(sx * 12.4, -10.5 + i * 6.2, 42.2 + bob - (1 if i in (0, 3) else 0))
            prims.append(leaf(c, c + V(sx * 2.2, 3.4, -2.4), 1.6, (sx, 0, 1), 'blanket', part=f'sprig{sx}{i}', line=.4))
            prims.append(flower(c + V(sx * .8, 0, .6), ('coat2', 'egg')[i % 2], big=True, tone=(1, 1)[i % 2]))
    # a woven basket of striped eggs on the rear quarter
    centre = V(-15.2, -13.5, 30.5 + bob)
    weave = lambda P: [('gold', (np.floor((P[:, 2] - bob) / 2.2) + np.floor(P[:, 1] / 2.4)) % 2 == 0)]
    prims.append(Ell(centre, (5.4, 6.0, 4.8), 'basket', part='basket', line=.6, paint=weave))
    rim = [centre + V(C(t) * 5.3, S(t) * 5.9, 2.8) for t in np.linspace(0, TAU, 15)]
    prims += tube(rim, [.85] * len(rim), 'basket', part='rim', line=.4)
    for i, (ex, ey, em) in enumerate(((-1.6, -2.8, 'egg'), (1.4, .2, 'flower'), (-1.8, 2.6, 'coat2'), (-1.0, .2, 'blanket'))):
        c = centre + V(ex, ey, 5.2 + (1.2 if i == 3 else 0))
        prims.append(Ell(c, (2.1, 2.1, 2.9), em, part=f'eggs{i}', line=.4, paint=lambda P, z=c[2]: [('white', np.abs(P[:, 2] - z) < .55)]))
    handle = [centre + V(0, C(t) * 5.6, 3.0 + S(t) * 9.0) for t in np.linspace(0, math.pi, 11)]
    prims += tube(handle, [.8] * len(handle), 'basket', part='handle', line=.4)
    return prims, bob


# ============================================================================= raptor
RAPTOR = old.RAPTOR


def raptor(clip, k, n):
    run = clip == 'run'
    ph = TAU * k / n
    z0 = (abs(S(ph)) * 2.6 - .8) if run else S(ph) * .5
    lean = .07 if run else 0
    scutes = lambda P: [('belly', (P[:, 2] < 41.5 + z0 + np.clip(P[:, 1] - 4, 0, 20) * .55) & (np.abs(P[:, 0]) < 7.4))]
    bars = lambda P: ((np.floor((P[:, 1] - np.abs(P[:, 2] - 52 - z0) * .55) / 3.4) % 3 == 0) & (P[:, 2] > 49 + z0))
    skin = painter(('belly', lambda P: scutes(P)[0][1]), ('plume2', bars))
    prims = [Ell((0, -2, 46 + z0), (9.2, 15.5, 10.4), 'skin', frame_pitch(lean), part='body', paint=skin),
             Ell((0, 9.5, 49 + z0), (8.4, 8.6, 9.6), 'skin', part='body', paint=skin),
             Ell((0, -13, 45.4 + z0), (8.4, 8.8, 9.2), 'skin', part='body', paint=skin)]
    for sx in (-1, 1):
        for i, (y, z) in enumerate(((5, 40.6), (-1, 39.4), (-7, 39.8))):
            prims.append(Stroke([(sx * 7.6, y + 2.4, z + z0 + .8), (sx * 8.2, y, z + z0 - .6), (sx * 7.2, y - 2.6, z + z0 + .2)], 'belly', 0, normal=(sx, 0, 0), lift=4))
    nod = S(ph * 2 + 1) * 1.6 if run else S(ph + 1) * .8
    neck_a, neck_m, neck_b = V(0, 12, 52 + z0), V(0, 20.5, 57.5 + z0 + nod * .2), V(0, 20.0, 66 + z0 + nod * .6)
    throat = lambda P: [('belly', (P[:, 1] > 16.5 + (P[:, 2] - 54 - z0) * .18) & (np.abs(P[:, 0]) < 3.4))]
    prims += tube([neck_a, neck_m, neck_b], [6.4, 4.4, 3.9], 'skin', part='body', paint=throat)
    for i in range(4):
        y = 22.4 - abs(i - 1.2) * 1.4
        prims.append(Stroke([(-3, y + 1.6, 55 + i * 3 + z0), (0, y + 2.6, 54.2 + i * 3 + z0), (3, y + 1.6, 55 + i * 3 + z0)], 'belly', 0, normal=(0, 1, 0), lift=4))
    head = V(0, 23, 68.5 + z0 + nod)
    gape = (1.2 + 1.2 * max(0, S(ph * 2))) if run else .5
    snout = head + V(0, 13.2, -1.9)
    prims += [Ell(head, (5.9, 7.4, 6.0), 'skin', part='head', line=1.0),
              Cone(head + V(0, 2.4, -.4), snout, 4.9, 2.6, 'skin', part='head', line=1.0),
              Cone(head + V(0, .8, -4.0), head + V(0, 11.4, -4.8 - gape), 3.2, 1.7, 'belly', part='jaw', line=.5),
              spike(snout + V(0, .8, .8), snout + V(0, 4.0, -3.4), 2.0, 'beak', part='hook', line=.5)]
    for sx in (-1, 1):
        for i in range(4):
            at = head + V(sx * (3.4 - i * .4), 5.0 + i * 2.2, -3.2 - i * .12)
            prims.append(Blade([at + V(0, -.9, .4), at + V(0, .9, .4), at + V(sx * .2, .3, -2.6)], 'white', normal=(sx, .3, 0), part=f'fang{sx}{i}', line=.3, flat=3))
        prims += [Stroke([head + V(sx * 4.4, 2.0, -3.2), head + V(sx * 3.4, 8, -3.4), head + V(sx * 2.4, 13, -3.2)], 'skin', 0, normal=(sx, .2, 0), ink=True, lift=3),
                  Stroke([snout + V(sx * 1.8, .8, 1.4), snout + V(sx * 1.9, 1.8, .6)], 'skin', 0, normal=(sx, .6, .3), ink=True, lift=3),
                  Eye(head + V(sx * 5.4, 2.8, 1.6), (sx, .5, .1), size=2, kind='fierce'),
                  leaf(head + V(sx * 4.4, 4.4, 4.6), head + V(sx * 6.4, -5.5, 6.6), 1.9, (sx * .5, 0, 1), 'plume', part=f'brow{sx}', line=.4)]
    for i, (dy, dz, ln, rise) in enumerate(((0.0, 5.4, 12, 7.0), (-2.6, 5.0, 15, 5.4), (-4.8, 3.6, 14, 2.2), (-5.6, 1.4, 12, -1.4))):
        a = head + V(0, dy, dz)
        flutter = S(ph * 2 - i) * (1.2 if run else .5)
        tip = a + V(0, -ln, rise + flutter - (2 if run else 0))
        prims += [leaf(a, tip, 2.6, (1, 0, .15), 'plume' if i % 2 == 0 else 'plume2', part=f'crest{i}', line=.4),
                  Stroke([a + V(.4, -1, 0), lerp(a, tip, .88) + V(.4, 0, 0)], 'plume' if i % 2 == 0 else 'plume2', 0, lift=3)]
        for sx in (-1, 1):
            prims.append(leaf(a + V(sx * 2.4, -1, -1), lerp(a, tip, .72) + V(sx * 5.0, 0, -2.4), 1.7, (sx, 0, .6), 'plume2' if i % 2 == 0 else 'plume', part=f'frill{sx}{i}', line=.4))
    # small arms with three hooked claws and a feather fringe
    for sx in (-1, 1):
        shoulder = V(sx * 7.8, 11, 47.5 + z0)
        swing = S(ph + (0 if sx > 0 else math.pi)) * (2.2 if run else .6)
        elbow = shoulder + V(sx * 3.4, .4, -5.4)
        wrist = elbow + V(sx * -.2, 6.4, -.6 + swing)
        prims += tube([shoulder, elbow, wrist], [2.9, 1.9, 1.3], 'skin', part=f'arm{sx}', line=.9)
        for j, dx in enumerate((-1.3, 0, 1.3)):
            prims.append(spike(wrist + V(dx, .6, -.2), wrist + V(dx * 1.6, 4.6, -2.8), .95, 'claw', part=f'finger{sx}{j}', line=.4))
        for j in range(3):
            at = lerp(shoulder, elbow, .35 + j * .3)
            prims.append(leaf(at, at + V(sx * 2.0, -7.0 + j, -3.4), 1.7, (sx, 0, .3), 'plume' if j % 2 else 'plume2', part=f'fringe{sx}{j}', line=.4))
    # the long balancing tail with a fan of plumes
    sway = S(ph * (2 if run else 1)) * (3.4 if run else 2.2)
    tail = bez(V(0, -17, 46.5 + z0), V(0, -26, 43 + z0), V(sway * .6, -33, 38.5 + z0), V(sway * 1.4, -41, 40 + z0 + (2.6 if run else 0)), 10)
    rings = lambda P: [('plume2', (np.floor(-P[:, 1] / 3.6) % 3 == 0) & (P[:, 2] > 40 + z0 - (np.clip(-P[:, 1] - 28, 0, 20) * .4)))]
    prims += tube(tail, [6.6, 4.4, 2.8, 1.5], 'skin', part='body', paint=rings)
    end = tail[-1]
    for i, (dx, dz, ln, m) in enumerate(((-5.4, 3.4, 11, 'plume2'), (5.4, 3.4, 11, 'plume2'), (-2.6, 5.4, 13, 'plume'), (2.6, 5.4, 13, 'plume'), (0, 1.0, 15, 'plume2'))):
        a = tail[-2]
        prims.append(leaf(a, end + V(dx + sway * .3, -ln, dz + S(ph * 2 - i) * .6), 2.5, (dx * .06, .1, 1) if i != 4 else (1, 0, .3), m, part=f'fan{i}', line=.4))
    # two strong legs: thigh, shin, a raised ankle, three toes and the sickle claw
    for i, (sx, off) in enumerate(((-1, 0.0), (1, .5))):
        hip = V(sx * 6.4, -3.5, 40 + z0)
        dy, dz = step(k / n + off, 12.0, 11.5) if run else (0.0, 0.0)
        foot = V(sx * 7.0, -1.0 + dy, .9 + dz)
        ankle = foot + V(0, -4.6 - min(dz, 6) * .35, 8.4 - min(dz, 6) * .2)
        knee, ankle = ik2(hip, ankle, 18.0, 17.0, V(0, 1, .15))
        foot = ankle + V(0, 4.6 + min(dz, 6) * .1, -8.4 + min(dz, 6) * .45)
        foot[2] = max(foot[2], .9)
        part = f'leg{i}'
        prims += [Cone(hip, knee, 6.4, 3.0, 'skin', part=part, line=1.2, paint=lambda P, z=z0: [('plume2', (np.floor((P[:, 1] + P[:, 2]) / 4.0) % 4 == 0) & (P[:, 2] > 31 + z))]),
                  Cone(knee, ankle, 3.1, 1.9, 'skin', part=part, line=1.2), Ell(knee, (3.4,) * 3, 'skin', part=part, line=1.2),
                  Cone(ankle, foot + V(0, 0, .8), 2.1, 1.8, 'beak', part=f'shank{i}', line=.6),
                  Stroke([lerp(ankle, foot, f) + V(sx * 1.9, .8, 0) for f in (.2, .5, .8)], 'beak', 0, normal=(sx, 0, 0))]
        for j, dx in enumerate((-2.9, 0, 2.9)):
            end_toe = foot + V(dx * 1.15, 6.2 - abs(dx) * .4, -.1)
            prims += [Cone(foot + V(dx * .35, .8, .3), end_toe, 1.6, 1.05, 'beak', part=f'toe{i}{j}', line=.4),
                      spike(end_toe, end_toe + V(dx * .2, 3.0, -.7), 1.0, 'claw', part=f'nail{i}{j}', line=.3)]
        sickle = [foot + V(sx * -1.6, 1.2, 2.2), foot + V(sx * -2.2, 3.8, 6.2), foot + V(sx * -2.2, 7.0, 4.4)]
        prims += tube(sickle, [1.3, .85, .2], 'claw', part=f'sickle{i}', line=.3)
    prims += saddle(-3.5, 54.8 + z0, 9, 8.5)
    return prims, z0


# ============================================================================= lizard
LIZARD = old.LIZARD


def lizard(clip, k, n):
    run = clip == 'run'
    ph = TAU * k / n
    z0 = (abs(S(ph)) * 1.3 - .3) if run else S(ph) * .3
    wob = S(ph) * 1.8 if run else 0

    def hide(P):
        x = np.abs(P[:, 0])
        belly = P[:, 2] < 24.6 + z0
        wave = np.mod(P[:, 1] + np.abs(P[:, 2] - 31 - z0) * .75, 7.6)
        taper = np.clip((P[:, 2] - 25.5 - z0) / 6.0, 0, 1)
        stripe = (wave < 3.2 * taper) & (x > 3.6)
        spots = (np.mod(P[:, 1] * 1.13 + 2.1, 5.3) < 1.5) & (np.mod(x * 1.31, 4.1) < 1.4) & (P[:, 2] > 33.5 + z0)
        return [('stripe', stripe | spots), ('belly', belly)]

    prims = [Ell((wob * .3, -1, 27.5 + z0), (11.2, 19.5, 8.8), 'hide', part='body', paint=hide),
             Ell((wob * .2, 11, 28.5 + z0), (11, 8.6, 9.2), 'hide', part='body', paint=hide),
             Ell((wob * .4, -14, 27.5 + z0), (11.2, 9.4, 9), 'hide', part='body', paint=hide)]
    for sx in (-1, 1):                                                          # belly plates seen from the side
        for i in range(6):
            y = 9 - i * 4.6
            prims.append(Stroke([(sx * 10.2 + wob * .3, y, 24.6 + z0), (sx * 8.2 + wob * .3, y - .8, 20.8 + z0)], 'belly', 0, normal=(sx, 0, -.1), lift=4))
    for i in range(9):                                                          # a sail of sharp spines down the back
        y = 17 - i * 4.5
        low = 3.0 if i > 6 else 0
        h = (9.6 if i not in (3, 4, 5) else 5.0) - abs(i - 3) * .35
        base = V(wob * .3, y, 34.4 + z0 - low)
        tip = base + V(S(ph * 2 - i * .6) * (.7 if run else .25), -3.2, h)
        prims.append(spike(base, tip, 2.3, 'frill', part=f'spine{i % 2}', line=.5))
        if i < 8 and i not in (2, 3, 4, 5):
            prims.append(Blade([base + V(0, -.6, .4), tip + V(0, .4, -2.2), V(wob * .3, y - 4.5, 36.6 + z0 - low)], 'stripe', normal=(1, 0, .2), part='web', line=.5))
    nod = S(ph * 2 + 1) * 1.1 if run else S(ph) * .5
    head = V(wob * .5, 28.5, 32.5 + z0 + nod)
    snout = head + V(wob * .1, 14.6, -2.0)
    face = lambda P: [('stripe', (np.abs(P[:, 0] - wob * .5) < 1.1) & (P[:, 2] > head[2] + 2.4)), ('belly', P[:, 2] < head[2] - 3.0)]
    prims += [Cone(V(wob * .3, 15, 30.5 + z0), head + V(0, -3, 0), 7.4, 5.6, 'hide', part='body', paint=hide),
              Ell(head, (7.3, 8.2, 6.0), 'hide', part='head', line=1.0, paint=face),
              Cone(head + V(0, 2.4, -.8), snout, 5.4, 2.9, 'hide', part='head', line=1.0, paint=face),
              Cone(head + V(0, .6, -4.2), snout + V(0, -1.4, -2.6), 4.2, 2.1, 'belly', part='jaw', line=.5)]
    for sx in (-1, 1):
        prims += [Stroke([head + V(sx * 6.0, 1.6, -3.4), head + V(sx * 4.4, 9, -3.6), snout + V(sx * 2.4, -.4, -.8), snout + V(sx * .6, 2.4, -.8)], 'hide', 0, normal=(sx, .3, 0), ink=True, lift=3),
                  Stroke([snout + V(sx * 1.6, 1.4, 1.8), snout + V(sx * 1.8, 2.6, 1.0)], 'hide', 0, normal=(sx * .5, 1, .5), ink=True, lift=3),
                  Eye(head + V(sx * 6.6, 3.2, 2.8), (sx, .55, .15), size=2, kind='fierce'),
                  Ell(head + V(sx * 5.6, 2.8, 5.4), (2.6, 3.2, 1.4), 'stripe', part=f'brow{sx}', line=.5)]
        # a fan frill behind the jaw: bright webbing between sharp ribs
        hub = head + V(sx * 6.0, -3.4, -.4)
        tips = [hub + V(sx * x, y, z) for x, y, z in ((2.6, -1.0, 11.5), (5.4, -4.6, 7.8), (6.2, -6.4, 2.0), (5.6, -6.0, -3.8), (3.6, -3.4, -8.4))]
        flare = [hub]
        for j, t in enumerate(tips):
            flare.append(t)
            if j + 1 < len(tips):
                flare.append(lerp(lerp(t, tips[j + 1], .5), hub, .24))
        prims.append(Blade(flare, 'frill', normal=(sx * .55, .8, .2), part=f'ruff{sx}', line=.5))
        for t in tips:
            prims.append(Stroke([hub, lerp(hub, t, .94)], 'stripe', 1, lift=3))
        prims.append(spike(head + V(sx * 3.8, -3.4, 5.0), head + V(sx * 5.8, -10.5, 10.0), 1.9, 'claw', part=f'horn{sx}', line=.5))
    flick = max(0.0, S(ph * 2 + .6))
    if flick > .35:
        a = snout + V(0, 1.4, -2.4)
        mid = a + V(0, 4.4 * flick, -1.0)
        prims += tube([a, mid], [1.0, .75], 'tongue', part='tongue', line=.3)
        for sx in (-1, 1):
            prims += tube([mid, mid + V(sx * 1.8, 2.6 * flick, -.6)], [.7, .2], 'tongue', part='tongue', line=.3)
    sway = S(ph) * (6.5 if run else 3.8)
    tail = bez(V(wob * .4, -19, 28 + z0), V(wob * .4, -28, 26 + z0), V(sway * .5, -35, 15 + z0 * .5), V(sway * 1.5, -47, 11), 12)
    ringed = lambda P: [('stripe', np.mod(-P[:, 1], 7.0) < 2.8), ('belly', (P[:, 2] < 22) & (P[:, 1] > -30))]
    prims += tube(tail, [8.2, 5.4, 3.2, 1.7, .5], 'hide', part='body', paint=ringed)
    for i, j in enumerate((1, 3, 5, 7)):
        r = float(np.interp(j / 12, [0, .25, .5, .75, 1], [8.2, 5.4, 3.2, 1.7, .5]))
        prims.append(spike(tail[j] + V(0, 0, r * .6), tail[j] + V(0, -3.0, r + 3.6 - i * .5), 1.7 - i * .2, 'frill', part=f'tspine{i}', line=.5))
    for i, (sx, front, off) in enumerate(QUAD):
        y = 11.5 if front else -13.5
        hip = V(sx * 7.2, y, 24.5 + z0)
        dy, dz = step(k / n + off, 7.8, 5.4) if run else (0.0, 0.0)
        foot = V(sx * 14.2, y + dy, .8 + dz)
        wrist = foot + V(sx * -.4, -1.4, 3.2)
        knee, wrist = ik2(hip, wrist, 12.8, 12.4, V(sx, -.25 if front else .45, .35))
        foot = wrist + V(sx * .4, 1.4, -3.2)
        foot[2] = max(foot[2], .8)
        part = f'leg{i}'
        prims += [Cone(hip, knee, 5.6, 3.4, 'hide', part=part, line=1.2, paint=lambda P: [('stripe', np.mod(P[:, 2] + P[:, 1] * .4, 6.0) < 1.8)]),
                  Cone(knee, wrist, 3.4, 2.3, 'hide', part=part, line=1.2), Ell(knee, (3.6,) * 3, 'hide', part=part, line=1.2),
                  Cone(wrist, foot + V(0, .6, .8), 2.4, 2.6, 'hide', part=f'foot{i}', line=.6)]
        for j, (dx, fy) in enumerate(((-3.6, 4.2), (-.9, 6.0), (2.0, 5.4), (4.2, 2.8))):
            toe = foot + V(sx * dx * .9, fy, -.1)
            prims += [Cone(foot + V(0, .8, .5), toe, 1.7, 1.15, 'hide', part=f'toe{i}{j}', line=.4),
                      spike(toe, toe + V(sx * dx * .24, 2.8, -.7), .95, 'claw', part=f'nail{i}{j}', line=.3)]
    prims += saddle(-1.5, 35.4 + z0, 10, 9.5)
    return prims, z0


# ============================================================================= sabertooth
SABER = old.SABER


def sabertooth(clip, k, n):
    run = clip == 'run'
    ph = TAU * k / n
    z0 = (S(ph * 2) * 1.5 - .2) if run else S(ph) * .35

    def fur(P):
        top = P[:, 2] - z0
        wave = np.mod(P[:, 1] + np.abs(top - 33) * .62 * np.where(P[:, 1] > -4, 1, -1) + np.sin(top * .9) * .7, 7.4)
        taper = np.clip((top - 24.5) / 9.0, 0, 1)
        return [('stripe', (wave < 3.0 * taper) & (np.abs(P[:, 0]) > 2.2)), ('stripe', (np.abs(P[:, 0]) < 1.4) & (top > 36) & (P[:, 1] < 6)),
                ('fur2', top < 24.2)]

    prims = [Ell((0, -2, 29.5 + z0), (10.2, 19.5, 10.6), 'fur', part='body', paint=fur),
             Ell((0, 11, 31.5 + z0), (11.6, 9.6, 12.2), 'fur', part='body', paint=fur),
             Ell((0, -14.5, 29.2 + z0), (10.8, 9.2, 10.8), 'fur', part='body', paint=fur)]
    for sx in (-1, 1):
        prims += [Ell((sx * 7.0, -13.5, 28 + z0), (5.4, 7.6, 9.2), 'fur', part='body', paint=fur),
                  Ell((sx * 7.4, 11, 30 + z0), (5.2, 6.6, 9.8), 'fur', part='body', paint=fur)]
    nod = S(ph * 2 + .8) * 1.1 if run else S(ph) * .5
    head = V(0, 28.0, 38.5 + z0 + nod)
    prims.append(Cone((0, 13, 36 + z0), head + V(0, -5, -1), 9.4, 7.4, 'fur', part='body', paint=fur))
    # a pointed ruff around the neck and the cheeks
    for i in range(11):
        t = -1.15 + i * (math.pi + 2.3) / 10
        root = head + V(C(t) * 6.6, -4.6, -1.0 + S(t) * 5.8)
        long = 8.6 if S(t) < .35 else 5.6
        tip = root + V(C(t) * long * .85, -4.6, S(t) * long * .8 - (2.6 if S(t) < .35 else 0) + (S(ph * 2 - i) * .6 if run else 0))
        prims.append(leaf(root, tip, 2.9, (C(t) * .25, 1, S(t) * .25), 'fur' if i % 2 else 'fur2', part=f'ruff{i % 2}', line=.5, bias=.05 if i % 2 else .1))
    mask = lambda P: [('stripe', (np.abs(P[:, 0]) < 1.0) & (P[:, 2] > head[2] + 3.6)),
                      ('stripe', (np.abs(np.abs(P[:, 0]) - 3.6) < .8) & (P[:, 2] > head[2] + 4.6))]
    prims += [Ell(head, (8.8, 8.0, 7.8), 'fur', part='head', line=1.0, paint=mask),
              Ell(head + V(0, 6.2, -.4), (3.6, 4.6, 2.9), 'fur', part='head', line=1.0),
              Ell(head + V(-2.6, 8.4, -3.2), (3.3, 3.4, 2.8), 'white', part='muzzle', line=.6),
              Ell(head + V(2.6, 8.4, -3.2), (3.3, 3.4, 2.8), 'white', part='muzzle', line=.6),
              Blade([head + V(-2.5, 11.6, .2), head + V(2.5, 11.6, .2), head + V(0, 12.2, -2.4)], 'nose', normal=(0, 1, .45), part='nosetip', line=.3),
              Ell(head + V(0, 6.0, -6.4), (3.2, 4.2, 1.9), 'fur2', part='jaw', line=.5),
              Stroke([head + V(0, 12.0, -2.4), head + V(0, 11.6, -4.6)], 'fur', 0, lift=3)]
    for sx in (-1, 1):
        # the sabres curve down and a little back
        sabre = [head + V(sx * 2.9, 9.6, -3.6), head + V(sx * 3.3, 11.4, -8.6), head + V(sx * 3.1, 10.2, -14.6)]
        prims += tube(sabre, [1.75, 1.25, .2], 'fang', part=f'sabre{sx}', line=.4)
        base = head + V(sx * 6.4, -2.4, 5.4)
        tip = head + V(sx * 9.4, -4.4, 12.4)
        prims += [spike(base, tip, 3.4, 'fur2', part=f'ear{sx}', line=.7),
                  Blade([base + V(-sx * 1.2, 3.0, -.4), lerp(base, tip, .72) + V(0, 1.4, 0), base + V(sx * 1.8, 2.6, -1.2)], 'nose', normal=(sx * .2, 1, .1), part=f'earin{sx}', line=.3),
                  spike(tip + V(0, 0, -1), tip + V(sx * 1.2, -1.2, 3.6), .8, 'stripe', part=f'tuft{sx}', line=.3),
                  Eye(head + V(sx * 5.4, 6.4, 2.2), (sx * .72, .7, .1), size=2, kind='fierce'),
                  Stroke([head + V(sx * 6.6, 5.0, -.6), head + V(sx * 8.8, 1.0, -2.0)], 'stripe', 1, normal=(sx, .4, 0), lift=3.4),
                  Stroke([head + V(sx * 7.0, 4.0, -2.8), head + V(sx * 8.4, .8, -4.2)], 'stripe', 1, normal=(sx, .4, 0), lift=3.4)]
        for i in range(3):
            dot = head + V(sx * (2.2 + i * 1.2), 11.2 - i * .5, -2.6 - (i % 2) * 1.2)
            prims += [Stroke([dot, dot + V(.1, 0, 0)], 'fur', 0, lift=3.2),
                      Stroke([head + V(sx * 4.4, 10.4, -3.0 - i * .8), head + V(sx * 13.6, 8.0, -2.2 - i * 2.4)], 'fur', 3, lift=4.5)]
    sway = S(ph * (2 if run else 1)) * (5 if run else 3)
    rise = 5.0 if run else 1.5
    tail = bez(V(0, -21, 31.5 + z0), V(0, -30, 31 + z0), V(sway * .5, -35, 24 + z0 + rise), V(sway * 1.5, -43, 26 + z0 + rise * 1.4), 11)
    prims += tube(tail, [4.6, 3.4, 2.7, 2.8], 'fur', part='tail', line=.9, paint=lambda P: [('stripe', np.mod(-P[:, 1], 5.4) < 1.9), ('stripe', P[:, 1] < -40.5)])
    prims.append(spike(tail[-1], tail[-1] + V(sway * .3, -5.6, 1.4), 2.8, 'stripe', part='tailtip', line=.5))
    for i, (sx, front, off) in enumerate(QUAD):
        y = 11.5 if front else -13.5
        hip = V(sx * 6.6, y, 26 + z0)
        dy, dz = step(k / n + off, 8.6 if front else 7.8, 7.0) if run else (0.0, 0.0)
        foot = V(sx * 7.0, y + dy + (1.0 if front else 0), dz)
        wrist = foot + V(0, -1.2 - min(dz, 6) * .2, 4.6)
        knee, wrist = ik2(hip, wrist, 11.6, 11.0, V(0, -1 if front else 1, 0))
        foot = wrist + V(0, 1.2 + min(dz, 6) * .1, -4.6 + min(dz, 6) * .3)
        foot[2] = max(foot[2], 0)
        part = f'leg{i}'
        bands = lambda P, front=front: [('stripe', (np.mod(P[:, 2] - P[:, 1] * .3, 5.6) < 1.7) & (P[:, 2] > 12) & (P[:, 2] < 27)), ('fur2', P[:, 2] < 7)]
        prims += [Cone(hip, knee, 5.4 if front else 5.8, 3.6, 'fur', part=part, line=1.2, paint=bands),
                  Cone(knee, wrist, 3.7, 2.8, 'fur', part=part, line=1.2, paint=bands),
                  Ell(foot + V(0, 1.4, 2.2), (4.3, 5.0, 3.0), 'fur', part=f'paw{i}', line=.7)]
        for j, dx in enumerate((-2.6, 0, 2.6)):
            prims += [Ell(foot + V(dx, 5.0, 1.5), (1.45, 1.9, 1.6), 'fur', part=f'toe{i}{j}', line=.35),
                      spike(foot + V(dx, 6.4, 1.4), foot + V(dx * 1.1, 8.6, .2), .75, 'claw', part=f'nail{i}{j}', line=.3)]
    prims += saddle(-2.5, 39.8 + z0, 10, 9.5)
    return prims, z0


# ============================================================================= gryphon
GRYPHON = old.GRYPHON


def wing(sx, shoulder, spread, flap):
    """One wing in three overlapping rows of pointed feathers, each outlined. `span` runs from the shoulder to the tip and
    `chord` from the leading edge to the trailing one: folded, the wing lies flat along the flank with its tips behind;
    open, it reaches out and up with the feathers trailing."""
    o = min(1.0, max(0.0, (spread - .2) / .75))                      # 0 folded .. 1 wide open
    span = unit(lerp(V(sx * .10, -1.0, -.16), V(sx * C(flap), -.16, S(flap) + .12), o))
    chord = unit(lerp(V(sx * .20, -.12, -1.0), V(sx * .10, -.80, -.62), o))
    chord = unit(chord - span * (chord @ span))
    normal = unit(np.cross(span, chord))
    if normal @ V(sx * (1 - o), 0, .15 + o) < 0:
        normal = -normal
    L = lerp(25.0, 27.0, o)
    at = lambda u, v, h=0.0: shoulder + span * (u * L) + chord * v + normal * h
    prims = []
    for i in range(7):                                               # primaries: long, fanned from the wrist, dark blue tips
        f = i / 6
        a = at(.56 - .05 * f, .4 + 1.5 * f, .15 * i)
        end = at(1.34 - .62 * f ** 1.2, .6 + f * lerp(9.0, 14.5, o), .15 * i)
        mid = lerp(a, end, .56)
        prims += [leaf(a, end, 2.9, normal, 'plume2', belly=.55, part=f'prim{sx}{i}', line=.12),
                  leaf(mid, end + (end - a) * .015, 2.5, normal, 'tip', belly=.45, part=f'prim{sx}{i}', line=9.0),
                  Stroke([a + normal * .6, lerp(a, end, .5) + normal * .6], 'plume2', 3, lift=2.6)]
    for i in range(6):                                               # secondaries
        f = i / 5
        a = at(.06 + .52 * f, 1.2, 1.2 + .1 * i)
        end = at(.22 + .66 * f, lerp(11.4, 14.0, o) - 1.2 * f, 1.2 + .1 * i)
        prims.append(leaf(a, end, 3.2, normal, 'plume2' if i % 2 else 'fur', belly=.62, part=f'sec{sx}{i}', line=.12))
    for i in range(6):                                               # pale coverts over the roots
        f = i / 5
        a = at(-.02 + .58 * f, -.4, 2.4 + .1 * i)
        end = at(.12 + .62 * f, 6.6 - 1.4 * f, 2.4 + .1 * i)
        prims.append(leaf(a, end, 2.7, normal, 'plume', belly=.55, part=f'cov{sx}{i}', line=.12))
    edge = [at(-.04, 0, 2.8), at(.22, -1.4, 3.0), at(.46, -1.3, 3.0), at(.66, .3, 2.6)]
    prims += tube(edge, [2.5, 2.1, 1.7, 1.0], 'plume', part=f'wingarm{sx}', line=.5)
    return prims


def gryphon(clip, k, n):
    run = clip == 'run'
    ph = TAU * k / n
    z0 = S(ph) * 1.7 if run else S(ph) * .3

    def hide(P):
        chest = P[:, 1] - np.abs(np.mod(P[:, 2], 4.4) - 2.2) * 1.2 > 6.0
        return [('plume', chest), ('plume2', P[:, 2] < 24.6 + z0)]

    prims = [Ell((0, -2, 32 + z0), (10, 19, 10.8), 'fur', part='body', paint=hide),
             Ell((0, 12, 34 + z0), (11, 9.4, 12.2), 'fur', part='body', paint=hide),
             Ell((0, -14.5, 31.5 + z0), (10.2, 9, 10.6), 'fur', part='body', paint=hide)]
    for sx in (-1, 1):
        prims.append(Ell((sx * 6.6, -13.5, 30 + z0), (5.0, 7.4, 8.8), 'fur', part='body', paint=hide))
    nod = S(ph * 2 + 1) * 1.3 if run else S(ph + 1) * .6
    neck_a, neck_b = V(0, 15, 40 + z0), V(0, 22.5, 52 + z0 + nod * .3)
    prims.append(Cone(neck_a, neck_b, 8.2, 4.9, 'plume', part='body'))
    head = V(0, 26.5, 56 + z0 + nod)
    # a ruff of layered feathers where the eagle meets the lion
    for row, (zz, yy, rad, long) in enumerate(((42, 17.5, 9.6, 8.0), (47.5, 20.2, 7.4, 6.6))):
        for i in range(9):
            t = math.pi / 2 + (i - 4) * .5
            root = V(C(t) * rad, yy - 3.4 + S(t) * 4.8, zz + z0 + 1.8)
            tip = root + V(C(t) * 3.0, S(t) * 1.8 - 1.0, -long)
            prims.append(leaf(root, tip, 2.7, (C(t), max(S(t), .15), .35), 'plume', part=f'ruff{row}{i % 2}', line=.12, bias=.04 * (i % 2)))
    gape = (1.0 + .8 * max(0, S(ph * 2))) if run else .3
    prims += [Ell(head, (6.7, 7.5, 6.6), 'plume', part='head', line=1.0),
              Ell(head + V(0, 5.2, -.8), (4.5, 4.4, 4.0), 'plume', part='head', line=1.0),
              Cone(head + V(0, 7.6, .8), head + V(0, 13.6, -.2), 3.6, 2.3, 'beak', part='beak', line=.5),
              spike(head + V(0, 13.4, -.2), head + V(0, 14.6, -5.8), 2.3, 'beak', part='beak', line=.5),
              Cone(head + V(0, 6.4, -2.8), head + V(0, 11.8, -3.6 - gape), 2.2, .8, 'talon', part='mandible', line=.4),
              Stroke([head + V(-2.6, 9.0, 2.6), head + V(0, 12.4, 2.6)], 'beak', 3, lift=3.4)]
    for sx in (-1, 1):
        prims += [Stroke([head + V(sx * 3.8, 7.4, -1.8), head + V(sx * 3.0, 10.6, -2.2), head + V(sx * 1.8, 13.2, -2.8)], 'beak', 0, normal=(sx, .4, 0), ink=True, lift=3.2),
                  Stroke([head + V(sx * 2.7, 10.4, 1.4), head + V(sx * 2.5, 11.8, .8)], 'beak', 0, normal=(sx, .5, .4), ink=True, lift=3.2),
                  Eye(head + V(sx * 5.8, 3.8, 1.4), (sx, .6, .08), size=2, kind='fierce'),
                  leaf(head + V(sx * 4.2, 6.2, 3.8), head + V(sx * 7.4, -4.8, 5.2), 1.7, (sx * .6, 0, 1), 'plume2', part=f'brow{sx}', line=.4),
                  Stroke([head + V(sx * 6.2, 1.8, -2.0), head + V(sx * 6.6, -2.4, -3.6)], 'plume', 1, normal=(sx, 0, 0), lift=3.4)]
        for j, (dz, ln, mat) in enumerate(((6.4, 11.5, 'plume2'), (4.2, 10.0, 'plume'), (1.6, 8.0, 'plume'))):
            a = head + V(sx * (3.4 + j * .5), -3.4 - j, dz - 1)
            flutter = S(ph * 2 - j) * (1.0 if run else .3)
            prims.append(leaf(a, a + V(sx * 2.6, -ln * .78, ln * .62 - j * 2.4 + flutter), 1.9, (sx, .1, .25), mat, part=f'tuft{sx}{j}', line=.3))
    # eagle forelegs with scaled talons, lion hind legs with paws
    for i, (sx, front, off) in enumerate(QUAD):
        y = 12.0 if front else -13.5
        hip = V(sx * 6.4, y, 28.5 + z0)
        dy, dz = step(k / n + off, 8.2 if front else 7.6, 7.2) if run else (0.0, 0.0)
        foot = V(sx * 6.8, y + dy + (1.0 if front else 0), dz)
        part = f'leg{i}'
        if front:
            ankle = foot + V(0, -1.2, 7.0 - min(dz, 6) * .2)
            knee, ankle = ik2(hip, ankle, 11.6, 11.0, V(0, -1, 0))
            foot = ankle + V(0, 1.2, -7.0 + min(dz, 6) * .5)
            foot[2] = max(foot[2], 0)
            prims += [Cone(hip, knee, 4.9, 3.4, 'plume', part=part, line=1.2),
                      Cone(knee, ankle, 3.4, 2.5, 'plume', part=part, line=1.2),
                      Cone(ankle, foot + V(0, .6, 1.8), 2.1, 1.9, 'talon', part=f'shank{i}', line=.6)]
            for j in range(3):
                at = lerp(knee, ankle, .45 + j * .2)
                prims.append(leaf(at + V(sx * 1.2, -.8, .8), at + V(sx * 2.2, -3.0, -3.4), 1.6, (sx, -.3, .2), 'plume', part=f'cuff{i}{j}', line=.15))
            for j in range(3):
                at = lerp(ankle, foot + V(0, .6, 1.8), .25 + j * .24)
                prims.append(Stroke([at + V(-1.8, 1.4, .3), at + V(0, 2.2, 0), at + V(1.8, 1.4, .3)], 'talon', 0, lift=2.8))
            for j, (dx, fy) in enumerate(((-3.8, 4.4), (0, 6.2), (3.8, 4.4), (0, -4.2))):
                toe = foot + V(dx, fy + .6, 1.1)
                prims += [Cone(foot + V(dx * .25, .8, 1.9), toe, 1.7, 1.1, 'talon', part=f'toe{i}{j}', line=.35),
                          spike(toe, toe + V(dx * .18, 2.6 if fy > 0 else -2.4, -1.2), .95, 'beak' if j == 3 else 'plume2', part=f'nail{i}{j}', line=.3)]
        else:
            wrist = foot + V(0, -2.0 - min(dz, 6) * .2, 5.2)
            knee, wrist = ik2(hip, wrist, 12.0, 11.4, V(0, 1, 0))
            hock = lerp(knee, wrist, .55) + V(0, -3.0, .8)
            foot = wrist + V(0, 2.0 + min(dz, 6) * .1, -5.2 + min(dz, 6) * .3)
            foot[2] = max(foot[2], 0)
            prims += [Cone(hip, knee, 6.0, 3.8, 'fur', part=part, line=1.2), Cone(knee, hock, 3.8, 2.5, 'fur', part=part, line=1.2),
                      Cone(hock, wrist, 2.5, 2.4, 'fur', part=part, line=1.2),
                      Ell(foot + V(0, 1.2, 2.0), (3.9, 4.6, 2.8), 'fur', part=f'paw{i}', line=.7)]
            for j, dx in enumerate((-2.3, 0, 2.3)):
                prims += [Ell(foot + V(dx, 4.8, 1.4), (1.35, 1.7, 1.5), 'fur', part=f'toe{i}{j}', line=.35),
                          spike(foot + V(dx, 6.0, 1.2), foot + V(dx * 1.1, 7.9, .2), .7, 'plume', part=f'nail{i}{j}', line=.3)]
    sway = S(ph * (2 if run else 1)) * (4.2 if run else 2.6)
    rise = 5.0 if run else 1.5
    tail = bez(V(0, -21.5, 33 + z0), V(0, -31, 33 + z0), V(sway * .5, -35, 25 + z0 + rise), V(sway * 1.4, -43, 28 + z0 + rise * 1.3), 10)
    prims += tube(tail, [3.4, 2.4, 1.7, 1.5], 'fur', part='tail', line=.9)
    end = tail[-1]
    for i, (dx, dz, ln, mat) in enumerate(((-3.4, -1.0, 8, 'plume2'), (3.4, -1.0, 8, 'plume2'), (0, 3.6, 9.5, 'plume2'), (0, -3.2, 8, 'plume2'), (0, .4, 11, 'tip'))):
        prims.append(leaf(tail[-2], end + V(dx + sway * .2, -ln, dz), 2.6, (1, 0, .4) if dx == 0 else (0, .1, 1), mat, part=f'brush{i}', line=.2))
    spread = (.84 + .11 * S(ph - .6)) if run else .2 + .06 * max(0.0, S(ph))
    flap = (.60 + .38 * S(ph - .5)) if run else 0.0
    for sx in (-1, 1):
        prims += wing(sx, V(sx * 10.0, 11, 44.5 + z0), spread, flap)
    prims += saddle(-2.5, 43.5 + z0, 9.6, 9)
    return prims, z0


# ============================================================================= starflight rocket
ROCKET = old.ROCKET


def rocket(clip, k, n):
    run = clip == 'run'
    ph = TAU * k / n
    bob = S(ph) * (.8 if run else .35)
    z = 31 + bob
    plates = lambda P: [('red', (P[:, 2] < z - 4.2) & (P[:, 1] > -17) & (P[:, 1] < 15)),
                        ('gold', np.abs(P[:, 1] - 16.4) < 1.15), ('gold', np.abs(P[:, 1] + 17.2) < 1.15),
                        ('gold', np.abs(P[:, 2] - (z - 3.4)) < .75)]
    prims = [Ell((0, -1, z), (10, 23, 9), 'hull', part='hull', paint=plates),
             Cone((0, 17, z), (0, 29, z), 7.2, 3.0, 'red', part='nose', line=.6),
             spike((0, 29, z), (0, 37, z), 3.0, 'red', part='nose', line=.6),
             Ell((0, 37, z), (1.7, 1.7, 1.7), 'gold', part='tipball', line=.4),
             Ell((0, -23.0, z), (7.2, 1.7, 6.8), 'gold', part='nozzle', line=.5),
             Ell((0, -24.8, z), (4.9, 1.3, 4.6), 'leather', part='throat', line=.5, flat=0)]
    for y in (-12.5, -7.5, 11):
        prims.append(Stroke([(C(t) * 10.05, y, z + S(t) * 9.05) for t in np.linspace(-.2, math.pi + .2, 15)], 'hull', 0, lift=2.4))
    # a glazed canopy ahead of the saddle and a porthole on each flank
    prims += [Ell((0, 12.5, z + 7.4), (5.4, 6.8, 2.9), 'gold', part='canopyrim', line=.5),
              Ell((0, 12.8, z + 8.4), (4.2, 5.4, 2.8), 'window', part='canopy', line=.5),
              Stroke([(-2.6, 15.4, z + 10.4), (-2.9, 11.8, z + 11.2), (-2.2, 9.6, z + 10.8)], 'white', 3, lift=4),
              Stroke([(0, 18.2, z + 8.8), (0, 12.8, z + 11.4), (0, 7.4, z + 9.4)], 'gold', 2, lift=3)]
    for sx in (-1, 1):
        at = V(sx * 9.9, 8.0, z + .8)
        prims += [Ell(at, (1.1, 3.9, 3.9), 'gold', part=f'portrim{sx}', line=.4),
                  Ell(at + V(sx * .8, 0, 0), (.8, 2.7, 2.7), 'window', part=f'port{sx}', line=.4),
                  Stamp(at + V(sx * 1.8, .9, .9), ['ww', 'w.'], {'w': ('window', 3)}, lift=3, normal=(sx, 0, 0)),
                  Stamp((sx * 10.6, -5.0, z - .2), ['..y..', '..y..', 'yyyyy', '.yyy.', '.y.y.'], {'y': ('gold', 3)}, lift=3.5, normal=(sx, 0, 0))]
        for y in (-15.2, -2.0, 14.2, 18.6):
            prims.append(Stamp((sx * (9.2 if abs(y) < 14 else 7.4), y, z + 3.6), ['y'], {'y': ('gold', 3)}, lift=3.5, normal=(sx, 0, .4)))
        # swept side fins with a gold leading edge and a lamp at each tip
        fin = [(sx * 8.6, -5, z - 2.2), (sx * 19.5, -18, z - 4.4), (sx * 21.0, -27, z - 4.6), (sx * 13.0, -22.5, z - 3.6), (sx * 7.0, -21, z - 2.4)]
        prims += [Blade(fin, 'red', normal=(sx * .2, 0, 1), part=f'fin{sx}', line=.5),
                  Stroke([(x, y, zz + .6) for x, y, zz in fin[:3]], 'gold', 3, lift=2.6),
                  Stroke([(sx * 10, -13, z - 2.2), (sx * 18.4, -23.4, z - 3.8)], 'red', 0, lift=2.6),
                  Cone((sx * 20.2, -19, z - 4.4), (sx * 20.8, -28, z - 4.6), 1.7, 1.2, 'gold', part=f'pod{sx}', line=.4),
                  Ell((sx * 20.8, -29.2, z - 4.6), (1.5, 1.2, 1.5), 'flame', part=f'lamp{sx}', line=.3)]
        prims += tube([V(sx * 6, 13, z + 5), V(sx * 7.6, 15, z + 9), V(sx * 8.4, 16.4, z + 10.6)], [1.1, .9, .9], 'gold', part=f'handle{sx}', line=.4)
        prims.append(Ell((sx * 8.5, 16.7, z + 11), (1.5, 1.5, 1.5), 'leather', part=f'grip{sx}', line=.3))
    top = [(0, -11, z + 7.6), (0, -22.5, z + 17.5), (0, -27.5, z + 16.6), (0, -23.6, z + 9), (0, -21.5, z + 4)]
    prims += [Blade(top, 'red', normal=(1, 0, .2), part='tailfin', line=.5), Stroke(top[:3], 'gold', 3, lift=2.6)]
    prims += tube([V(*top[0]), V(*top[1])], [1.0, .55], 'red', part='tailspar', line=.3)
    # the flame: a jagged tongue in two crossed planes with a bright core, and trailing sparks
    length = (16.5 + S(ph * 2) * 3.0) if run else (11 + S(ph * 2) * 1.8)
    origin = V(0, -26, z)
    for i, side in enumerate(((0, 0, 1), (1, 0, 0), (.7, 0, .7), (-.7, 0, .7))):
        prims += flame(origin, V(0, -1, 0), length * (1.0 if i < 2 else .8), 5.4 - (i > 1), ph, i, side=side, part='exhaust', core=i < 2)
    prims += tube([origin, origin + V(0, -length * .5, 0)], [3.6, .6], 'flame', part='hot', line=9.0, flat=3)
    for j in range(5 if run else 2):
        f = ((k / n) * 1.0 + j * .23) % 1.0
        at = origin + V(S(j * 2.4) * (3 + 3 * f), -length - .5 - f * 6, C(j * 1.7) * (2 + 3 * f))
        prims.append(Stamp(at, ['.y.', 'yxy', '.y.'] if j % 2 == 0 else ['y'], {'y': ('flame', 2), 'x': ('flame', 3)}, lift=99))
        prims.append(Ell(at, (.9, .9, .9), 'flame', part=f'spark{j}', line=9, flat=2))
    prims += saddle(-2, 40 + bob, 9.5, 8)
    return prims, bob


# ============================================================================= seahorse
SEAHORSE = old.SEAHORSE


def seahorse(clip, k, n):
    """An upright reef swimmer: ringed belly, tube snout, a spiny crown, rayed fins and a curled tail."""
    ph = TAU * k / n
    moving = clip == 'run'
    bob = S(ph) * (1.2 if moving else .45)
    sway = S(ph) * (.9 if moving else .35)
    P_ = lambda x, y, z: V(x + sway, y, z + bob)

    spine_z = [20, 28, 38, 46, 54, 62]
    spine_y = [-7, -1.5, 1.0, 5.0, 11.0, 17.0]
    front_of = [9.0, 9.8, 12.6, 9.6, 7.4, 6.0]

    def belly(P):
        z = P[:, 2] - bob
        edge = np.interp(z, spine_z, spine_y) + np.interp(z, spine_z, front_of) * .46
        front = (P[:, 1] > edge) & (np.abs(P[:, 0] - sway) < 7.6) & (z > 18) & (z < 60)
        return [('belly', front), ('ridge', front & (np.mod(z + np.abs(P[:, 0] - sway) * .35, 4.4) < 1.15))]

    def rings(P):
        r = np.hypot(P[:, 1] + 23, P[:, 2] - bob - 18)
        return [('ridge', (np.mod(np.arctan2(P[:, 2] - bob - 18, P[:, 1] + 23) * 16 / TAU, 2.0) < .42) & (P[:, 2] - bob < 24) & (r > 4))]

    spots = lambda P: [('ridge', (np.mod(P[:, 1] * 1.37 + P[:, 2] * .31, 6.1) < 1.3) & (np.mod(P[:, 2] * 1.19 - P[:, 1] * .4, 5.7) < 1.3))]
    skin = lambda P: spots(P) + belly(P)
    torso = [P_(0, 18, 62), P_(0, 11, 54), P_(0, 3.5, 45), P_(0, 0, 37), P_(0, -2.5, 28), P_(0, -7, 20.5)]
    prims = tube(torso, [6.6, 8.4, 11.4, 11.6, 8.4, 6.0], 'coat', part='body', paint=skin)
    prims.append(Ell(P_(0, -1, 42), (11.2, 11.6, 14.0), 'coat', part='body', paint=skin))
    curl = [P_(0, -7, 20.5), P_(0, -11, 13.5), P_(0, -17, 8), P_(0, -25, 6.2), P_(0, -32, 10.5), P_(0, -35, 18),
            P_(0, -32, 25), P_(0, -25, 28), P_(0, -19.5, 24.5), P_(0, -19, 18.5), P_(0, -23.5, 15.5), P_(0, -26.5, 18.5)]
    radii = [6.0, 5.0, 4.4, 3.9, 3.5, 3.2, 2.9, 2.6, 2.3, 2.0, 1.6, .8]
    for i in range(len(curl) - 1):
        prims.append(Cone(curl[i], curl[i + 1], radii[i], radii[i + 1], 'coat', part='body' if i < 3 else 'tail' if i < 7 else 'curl', line=.9, paint=rings))
    for i in (1, 2, 3, 4, 5, 6):
        d = unit(curl[i] - P_(0, -23, 18))
        prims.append(spike(curl[i] + d * radii[i] * .6, curl[i] + d * (radii[i] + 3.6), 1.5, 'ridge', part=f'barb{i % 2}', line=.4))
    head = P_(0, 22, 66.5)
    mouth = P_(0, 45.5, 57.4)
    prims += [Ell(head, (8.0, 9.8, 9.0), 'coat', part='head', line=1.0, paint=spots),
              Cone(head + V(0, 6.4, -3.0), P_(0, 41, 58.6), 4.6, 2.7, 'coat', part='snout', line=.7,
                   paint=lambda P: [('belly', P[:, 2] < np.interp(P[:, 1], [27, 41], [61.4, 57.8]) + bob - .6)]),
              Cone(P_(0, 40.5, 58.7), mouth, 2.8, 3.7, 'ridge', part='lips', line=.5),
              Ell(mouth + V(0, 2.6, -.1), (2.2, 1.3, 2.2), 'nose', part='mouth', line=.4, flat=0)]
    for sx in (-1, 1):
        prims += [Stroke([head + V(sx * 3.6, 12.6, -3.0), P_(sx * 3.0, 40, 59.8)], 'coat', 0, normal=(sx, .2, 0), lift=3),
                  Eye(head + V(sx * 7.4, 3.4, 2.0), (sx, .55, .1), size=2, kind='soft'),
                  spike(head + V(sx * 5.6, 3.4, 6.2), head + V(sx * 9.0, .4, 11.4), 1.8, 'ridge', part=f'browspine{sx}', line=.4),
                  Stamp(head + V(sx * 7.0, 6.6, -3.6), ['bbb'], {'b': ('fin', 2)}, lift=3.2, normal=(sx * .8, .6, 0)),
                  leaf(head + V(sx * 6.2, -4.6, -.6), head + V(sx * 12.5 + sx * S(ph * 2) * .8, -10.5, 1.0), 3.6, (sx * .5, .85, .15), 'fin', part=f'gill{sx}', line=.5)]
    # the crown: a fan of spines with fins between them
    crown = [(1.8, 8.0, 8.0), (-1.8, 8.8, 11.0), (-5.4, 7.2, 9.6), (-8.0, 4.0, 6.8)]
    tips = []
    for i, (dy, dz, h) in enumerate(crown):
        base = head + V(0, dy, dz - 1)
        tip = base + V(0, -3.0 - i, h)
        tips.append((base, tip))
        prims.append(spike(base, tip, 2.0, 'ridge', part=f'crown{i % 2}', line=.4))
    for (b0, t0), (b1, t1) in zip(tips, tips[1:]):
        prims.append(Blade([b0, lerp(b0, t0, .82), lerp(b1, t1, .6), b1], 'fin', normal=(1, 0, .2), part='crownweb', line=.4))
    # the back fin: a scalloped sail with rays, rippling as it swims
    wave = lambda j: S(ph * 2 - j * 1.1) * (2.2 if moving else .8)
    roots = [P_(0, -3, 55), P_(0, -10.5, 48), P_(0, -12.5, 40), P_(0, -12, 32), P_(0, -10, 26)]
    outer = [roots[j] + V(wave(j), -10.5 + abs(j - 2) * 1.3, 2.2 - j * .4) for j in range(5)]
    edge = []
    for j in range(5):
        edge.append(outer[j])
        if j < 4:
            edge.append(lerp(lerp(outer[j], outer[j + 1], .5), lerp(roots[j], roots[j + 1], .5), .3))
    prims.append(Blade([roots[0]] + edge + roots[::-1][:-1], 'fin', normal=(1, 0, .15), part='sail', line=.5))
    for j in range(5):
        prims += [Stroke([roots[j], outer[j]], 'ridge', 2, lift=2.6)]
        prims += tube([roots[j], outer[j]], [.9, .45], 'fin', part=f'ray{j % 2}', line=.3)
    # the side fins beat while swimming
    flutter = S(ph) * (5.6 if moving else 1.8)
    for sx in (-1, 1):
        hub = P_(sx * 10.0, -3, 43)
        ends = [hub + V(sx * (10 + flutter * .3), -2.0 - j * 2.2, flutter + 4.6 - j * 4.2) for j in range(4)]
        shape = [hub]
        for j, e in enumerate(ends):
            shape.append(e)
            if j < 3:
                shape.append(lerp(lerp(e, ends[j + 1], .5), hub, .22))
        prims.append(Blade(shape, 'fin', normal=(sx * .3, .35, .9), part=f'pec{sx}', line=.5))
        for e in ends:
            prims.append(Stroke([hub, lerp(hub, e, .93)], 'fin', 3, lift=3))
        prims.append(Ell(hub, (2.0, 2.4, 2.4), 'ridge', part=f'pechub{sx}', line=.4))
    prims += saddle(-2, 54 + bob, width=9.5, length=7)
    return prims, bob


# name -> (builder, materials, flat materials, seat). The seat values are those of the earlier art.
BUILDERS = {'horse': horse, 'raptor': raptor, 'lizard': lizard, 'sabertooth': sabertooth, 'gryphon': gryphon,
            'nightmare': nightmare, 'reindeer': reindeer, 'springtide': springtide, 'sunwoven': sunwoven,
            'roseheart': roseheart, 'rocket': rocket, 'seahorse': seahorse}
REGISTRY = {}
for _name, (_builder, _mats, _flat, _seat) in old.REGISTRY.items():
    mats = dict(_mats)
    mats.setdefault('eye', EYE)
    mats.setdefault('white', WHITE)
    mats.setdefault('iris', IRIS)
    REGISTRY[_name] = (BUILDERS[_name], mats, {'eye': 0, **{k: v for k, v in _flat.items() if k in ('white',)}}, _seat)
