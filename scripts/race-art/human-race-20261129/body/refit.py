"""The released shoulders of the L45, L50, Cloister, Reliquary and Nave tiers were exported from source that was never
committed. They use the committed construction with other sizes. SHAPES is that construction with every size free;
fit_shoulders.py recovers the sizes that redraw the released pixels (refit.json)."""
import inspect

from cel_common import V

# One entry per drawn piece: kind, then points as (out, up) pairs. A bone also has two radii and a depth push.
SHAPES = {
    'assassin': [('plate', 'leather', 2, [[1, 3], [9, 5], [7, -3], [1, -3]]),
                 ('plate', 'metal', 3, [[3, 2], [12, 2], [8, -2]]),
                 ('bone', 'metal', 2, [[2, 0], [9, 2]], [1.1, .8, -1.3])],
    'warrior': [('plate', 'metal', 2, [[0, 6], [12, 8], [15, -1], [5, -7], [0, -3]]),
                ('plate', 'trim', 3, [[4, 5], [13, 6], [9, 1]])],
    'mage': [('bone', 'cloth', 2, [[1, 2], [11, 8]], [2.2, 1.5, -.8]),
             ('bone', 'gem', 2, [[3, 6], [13, 4]], [1.2, 1.0, -1.1]),
             ('plate', 'trim', 2, [[2, 3], [11, 2], [9, -2]])],
    'priest': [('plate', 'cloth', 2, [[0, 2], [10, 4], [12, -4], [2, -7]]),
               ('bone', 'trim', 2, [[2, 2], [10, 1]], [1.4, 1.1, -1.2]),
               ('bone', 'gem', 2, [[4, 0], [11, 4]], [.9, .9, -1.5])],
    'hunter': [('plate', 'leather', 2, [[0, 4], [11, 7], [8, -4], [2, -3]]),
               ('plate', 'gem', 2, [[4, 3], [13, 1], [9, -2]])],
}


def shoulders(ink, cls, R, joints, shapes):
    for sx, key in ((-1, 'L'), (1, 'R')):
        sh = joints[key]['shoulder']; out, up = R @ V(sx, 0, 0), R @ V(0, 0, 1)
        for kind, mat, tone, points, *rest in shapes:
            if not points:
                continue
            q = [sh + out * a + up * b for a, b in points]
            if kind == 'plate':
                ink.plate(q, mat, tone, tone == 3 or mat in ('gem', 'trim'))
            else:
                r1, r2, push = rest[0]
                ink.bone(q[0], q[1], r1, r2, mat, push, tone)


def headgear(shape):
    """The released helmets of the same tiers: the committed construction without its per-tier signature polygon."""
    source = inspect.getsource(shape.headgear)
    a, b = source.index('    style = ix % 6'), source.index('    # Different crests')
    scope = dict(vars(shape))
    exec(source[:a] + source[b:], scope)
    return scope['headgear']
