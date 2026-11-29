"""The Hunter's bow no longer passes through the bow arm.

In the released poses the elbow sticks out past the bow hand, so the arm has to cross the bow, and the string runs
just behind the grip where the forearm comes in. At rest the elbow now bends back, the hand is held a little farther
out and forward, and the bow is turned in the grip so that its string angles away from the body: the arm stays on
one side of the bow. While shooting, the bow turns back to face the target. Every renderer reads these from the
pose, so sleeves, gloves, rings and all bow designs follow. The death is untouched (the bow is dropped).
Measured with bow_clear.py.
"""
import math

HAND = (-7, 6, 0)                 # added to the bow hand at rest (body space)
POLE = (-.35, -1, -.4)            # where the bow arm's elbow bends at rest
RELEASED_POLE = (-1, -.2, -.3)
TURN = 65                         # degrees the bow is turned in the grip at rest
# How much of the rest pose each frame has: 1 at rest, 0 while drawing and loosing.
WEIGHT = {'idle': [1] * 6, 'walk': [1] * 8, 'hurt': [1] * 4, 'attack': [1, .6, 0, 0, 0, .35, .75, 1]}
# The turn follows the rest pose, except while the arm rises and just after the shot, where the string would catch it.
EXTRA_TURN = {('attack', 1): 58, ('attack', 4): 45, ('attack', 5): 60}


def turn_of(clip, k):
    return EXTRA_TURN.get((clip, k), TURN * WEIGHT[clip][k])


def _arm(cc):
    if getattr(cc.skeleton, 'bow_arm', False):
        return
    solve = cc.skeleton

    def skeleton(p, *args, **kwargs):
        R, xf, joints = solve(p, *args, **kwargs)
        pole = p.get('bow_pole')
        if pole is not None:
            V = cc.V
            shoulder = V(-cc.SHOULDER_X, 0, cc.SHOULDER)
            elbow, hand = cc.rig.ik2(shoulder, V(*p['handL']), 13.5, 13.5, cc.unit(V(*pole)))
            lift = joints['L']['shoulder'] - xf(shoulder)      # the ground correction, if the pose had one
            joints['L']['elbow'], joints['L']['hand'] = xf(elbow) + lift, xf(hand) + lift
        return R, xf, joints

    skeleton.bow_arm = True
    cc.skeleton = skeleton


# OFF (owner, 2026-11-29: no changes that need lots of equipment redrawn). Re-posing the arm would mean redrawing every
# Hunter item, and the other races' Hunter bodies, so the released arm pose is used. Kept in case that changes.
ENABLED = False


def install(module):
    if not ENABLED or module.__name__ != 'make_hunter_cel_sprites':
        return module
    import cel_common as cc
    _arm(cc)
    for clip, weights in WEIGHT.items():
        fps, n, original = module.CLIPS[clip]
        if getattr(original, 'bow_fixed', False):
            continue
        assert n == len(weights), clip

        def pose(k, original=original, weights=weights, clip=clip):
            out = original(k)
            w = weights[k]
            if w:
                out['handL'] = tuple(v + w * d for v, d in zip(out['handL'], HAND))
                out['bow_pole'] = tuple(a + (b - a) * w for a, b in zip(RELEASED_POLE, POLE))
            if turn_of(clip, k) and not out.get('draw'):
                turn = math.radians(turn_of(clip, k))
                out['aim'] = (math.sin(turn), math.cos(turn), 0)
            return out

        pose.bow_fixed = True
        module.CLIPS[clip] = (fps, n, pose)
    return module


def changed(cls, clip, k):
    """Frames whose pose differs from the released game."""
    return ENABLED and cls == 'hunter' and clip in WEIGHT and (WEIGHT[clip][k] > 0 or turn_of(clip, k) > 0)
