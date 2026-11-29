"""The Mothkin death: recoil, buckle, topple backwards, slam flat with the wings fanned out, bounce, lie still.

Replaces the shared die poses in memory only (the game's scripts are never written). Every equipment layer is drawn
from the same pose dict, so gear rendered after install() stays fitted to the new fall.

Pose units are the rig's: hands are body-local, feet are in the character's floor frame (z = 0 is the ground).
`lean` -90 lies on the back; the hips are then at height 37 + root z and the head 50 behind them. The root's forward
shift keeps the lying body centred in the 160x160 frame in every facing.
"""
POSES = [
    # k0 recoil (drawn as the white hit flash): chest thrown back, arms jerked out.
    dict(lean=-12, twist=10, root=(0, 1, -2), handL=(-20, 6, 62), handR=(19, 8, 66), footL=(-5, 3, 4), footR=(6, -3, 4)),
    # k1 knees buckle, arms fly up, wings flare.
    dict(lean=-24, twist=14, root=(0, 4, -9), handL=(-23, 6, 69), handR=(21, 10, 78), footL=(-6, 8, 4), footR=(8, -2, 4)),
    # k2 toppling, one foot leaves the ground.
    dict(lean=-50, twist=10, root=(0, 13, -15), handL=(-27, 9, 72), handR=(24, 12, 76), footL=(-7, 31, 11), footR=(8, 14, 4)),
    # k3 nearly flat in the air, legs kicked up.
    dict(lean=-76, twist=4, root=(0, 24, -22), handL=(-28, 11, 68), handR=(27, 10, 70), footL=(-8, 51, 29), footR=(9, 52, 19)),
    # k4 impact: flat on the back, limbs thrown wide.
    dict(lean=-90, twist=0, root=(0, 31, -31), handL=(-31, -1, 66), handR=(30, -1, 68), footL=(-12, 64, 4), footR=(11, 64, 4)),
    # k5 bounce: shoulders and legs lift once.
    dict(lean=-82, twist=-2, root=(0, 31, -27), handL=(-27, 6, 68), handR=(25, 5, 66), footL=(-11, 62, 14), footR=(10, 63, 10)),
    # k6 settling.
    dict(lean=-90, twist=-5, root=(0, 31, -31), handL=(-28, -1, 74), handR=(26, -1, 54), footL=(-11, 64, 5), footR=(8, 64, 4)),
    # k7 the still corpse (held): one arm up past the head, one fallen by the hip, legs flat.
    dict(lean=-90, twist=-7, root=(0, 31, -31.5), handL=(-27, -2, 77), handR=(23, -2, 47), footL=(-12, 64, 4), footR=(6, 64.5, 4)),
]
# How far the wings are fanned out (0 folded, 1 spread flat) and how far the antennae have gone limp, per frame.
WINGS = [0, .45, .65, .8, 1.0, .85, 1.0, 1.0]
DROOP = [0, 0, 0, 0, .5, .3, .8, 1.0]


def install(module):
    """Swap the class module's die poses, keeping its own extra keys (staff length, holy light, dropped weapon)."""
    fps, n, original = module.CLIPS['die']
    if getattr(original, 'mothkin', False):
        return module
    assert n == len(POSES), (module.__name__, n)

    def die(k):
        return {**original(k), **POSES[k], 'ground': False}

    die.mothkin = True
    module.CLIPS['die'] = (fps, n, die)
    return module
