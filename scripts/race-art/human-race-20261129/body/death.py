"""The Human death: a stiff-legged backward fall. Recoil, tip, topple, flat slam, bounce, lie still.

THE KNEES NEVER BEND. Each leg is given by its direction from the hip (degrees of lift above the floor-touching angle,
and splay), not by a foot position the solver would have to fold the knee to reach. install() also replaces the rig's
two-bone solver for legs with such a far target: the knee is then exactly half way along a straight hip-to-ankle line.
Every renderer (class sheets, progression gear, the old male Assassin art) goes through that one solver, so trousers,
greaves and boots stay straight with the body.

Pose units are the rig's: hands are body-local, the floor is z = 0. `lean` -90 lies on the back; the hips are then
at height HIP z and the head 50 behind them. The hips travel forward while falling so the body stays in the frame.
"""
import math

import numpy as np

HIP = 37
LEG = 33.8              # hip to ankle with the knee straight
ANKLE_Z = 4.            # the ankle joint's height when the heel rests on the floor
FAR = 80.               # a leg target this far away marks a straight leg; no other clip asks for more than 40

#    lean twist roll  hip(y, z)    legs: ((lift, splay) left, (lift, splay) right)   hands (body-local)
FRAMES = [
    # k0 the killing blow (drawn as the white hit flash): chest thrown back, arms jerked out.
    (-11, 10, 0, (-1, 36.2), ((0, 2), (0, 3)), (-20, 6, 60), (19, 8, 64)),
    # k1 rocked onto the heels, arms flung up.
    (-26, 13, 2, (-3, 33.6), ((0, 3), (0, 4)), (-23, 7, 68), (21, 12, 70)),
    # k2 past the point of return, one straight leg leaves the ground.
    (-49, 9, 3, (3, 26.5), ((0, 4), (13, 5)), (-27, 9, 73), (24, 12, 77)),
    # k3 nearly flat, still in the air, both legs swinging up.
    (-74, 4, 1, (18, 16.5), ((9, 6), (19, 8)), (-28, 12, 69), (27, 11, 71)),
    # k4 impact: flat on the back.
    (-90, 0, 0, (31, 6.4), ((0, 8), (1, 10)), (-31, -1, 66), (30, -1, 68)),
    # k5 bounce: shoulders and straight legs lift once.
    (-83, -2, 0, (31, 9.0), ((13, 8), (8, 10)), (-27, 7, 68), (25, 6, 66)),
    # k6 settling.
    (-90, -4, 0, (31, 6.2), ((2, 9), (0, 9)), (-28, -1, 73), (26, -1, 54)),
    # k7 the still body (held): one arm up past the head, one by the hip, legs straight and a little apart.
    (-90, -6, 0, (31, 6.0), ((0, 10), (0, 8)), (-27, -1.5, 76), (23, -1.5, 47)),
]

# The body falls back and a little to one side. Straight back it would point at the camera in the S and N views and
# read as a short standing figure; at 22.5 degrees no facing is closer than that to end-on.
YAW = [0, 5, 12, 18, 22.5, 22.5, 22.5, 22.5]


def _turn(cc, lean, twist, roll):
    rig = cc.rig
    return rig.rotz(rig.rad(twist)) @ rig.roty(rig.rad(roll)) @ rig.rotx(rig.rad(-lean))


def pose(cc, k):
    lean, twist, roll, (hy, hz), legs, left, right = FRAMES[k]
    yaw = math.radians(YAW[k])
    spin = np.array([[math.cos(yaw), -math.sin(yaw), 0], [math.sin(yaw), math.cos(yaw), 0], [0, 0, 1]])
    twist = twist + YAW[k]      # the rig's outermost turn is about the vertical, so this angles the whole fall
    R = _turn(cc, lean, twist, roll)
    root = tuple(float(v) for v in spin @ np.array([0, hy, hz - HIP], float))
    out = dict(lean=lean, twist=twist, roll=roll, root=root, handL=left, handR=right, ground=False)
    for sx, key, (lift, splay) in ((-1, 'L', legs[0]), (1, 'R', legs[1])):
        hip = np.array([0, 0, HIP], float) + R @ np.array([sx * cc.HIP_X, 0, 0], float) + np.array(root, float)
        s = math.radians(splay)
        floor = math.acos(max(-1., min(1., (hip[2] - ANKLE_Z) / (LEG * math.cos(s)))))
        a = floor + math.radians(lift)
        direction = spin @ np.array([sx * math.sin(s), math.cos(s) * math.sin(a), -math.cos(s) * math.cos(a)])
        out['foot' + key] = tuple(float(v) for v in hip + direction * FAR)
    return out


def _straight_legs(cc):
    rig = cc.rig
    if getattr(rig.ik2, 'straight', False):
        return
    solve = rig.ik2

    def ik2(S, T, l1, l2, pole):
        if l1 == l2 == 17:
            v = T - S
            d = float(np.linalg.norm(v))
            if d > FAR - 1:
                return S + v / d * (LEG / 2), S + v / d * LEG
        return solve(S, T, l1, l2, pole)

    ik2.straight = True
    rig.ik2 = ik2


def install(module):
    """Swap the class module's die poses, keeping its own extra keys (staff length, holy light, dropped weapon)."""
    import cel_common as cc
    _straight_legs(cc)
    fps, n, original = module.CLIPS['die']
    if getattr(original, 'stiff', False):
        return module
    assert n == len(FRAMES), (module.__name__, n)

    def die(k):
        out = {**original(k), **pose(cc, k)}      # cc.HIP_X is read now: it differs between the bodies
        if k == 1 and 'staff' in module.DEFAULT:      # the flung-up staff is tipped forward so its head stays in frame
            out['staff'] = (.02, .42, 1)
        return out

    die.stiff = True
    module.CLIPS['die'] = (fps, n, die)
    return module
