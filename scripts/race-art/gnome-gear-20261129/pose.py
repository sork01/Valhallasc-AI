"""The Gnome in the HUMAN's pose (prototype): every joint keeps the Human's direction; only lengths and proportions are
the Gnome's. Torso and head use the reviewed barrel fit; arms and legs are the Human's limbs scaled about the shoulder
and hip; the fall is the Human's. Import after setting sys.argv for gender; setup(job) -> (module, fitted)."""
import importlib.util, sys
from pathlib import Path
import numpy as np
E = Path(__file__).resolve().parent.parent; F = E / 'gnome-final-20261129'
sys.path.insert(0, str(E / 'human-race-20261129/body'))
import gamerig as g
cc = g.cc
import death as human_fall                      # the Human's stiff fall
spec = importlib.util.spec_from_file_location('gnome_v2', str(F / 'body/fitted.py')); v = importlib.util.module_from_spec(spec); spec.loader.exec_module(v)
V = v.art.V
ARM, LEG = .78, .45                              # limb length against the Human's
cc.rig.ik2 = v.original_ik2                      # the Human's elbows
v.death = human_fall
LIMBS = []

def human_joints(job, p):
    R, xf, j = cc.skeleton(p)
    if job == 'priest':
        for sx, key in ((-1, 'L'), (1, 'R')):
            elbow, hand = cc.rig.ik2(V(sx * cc.SHOULDER_X, 0, cc.SHOULDER), V(*p['hand' + key]), 13.5, 13.5, cc.unit(V(sx * .3, -.45, -1)))
            lift = j[key]['shoulder'] - xf((sx * cc.SHOULDER_X, 0, cc.SHOULDER)) if p['ground'] else V(0, 0, 0)
            j[key]['elbow'], j[key]['hand'] = xf(elbow) + lift, xf(hand) + lift
    return R, xf, j

def gnome_joints(job, p):
    """-> (human joints, gnome joints) for the pose, in world points. Call after configure()."""
    _, _, h = human_joints(job, p)
    out = {}
    for key in 'LR':
        a = h[key]; shoulder = v.raw_fit(a['shoulder'], v.CURRENT); hip = v.raw_fit(a['hip'], v.CURRENT)
        out[key] = {'shoulder': shoulder, 'hip': hip, 'elbow': shoulder + (a['elbow'] - a['shoulder']) * ARM, 'hand': shoulder + (a['hand'] - a['shoulder']) * ARM,
                    'knee': hip + (a['knee'] - a['hip']) * LEG, 'ankle': hip + (a['ankle'] - a['hip']) * LEG}
    return h, out

def setup(job):
    m = v.prepare(job)
    def configure(clip, k):
        p = {**m.DEFAULT, **m.CLIPS[clip][2](k)}
        R, xf, _ = cc.skeleton(p); old_root = xf((0, 0, 37))
        new_root = V(old_root[0] * 1.5, old_root[1] * .72, 18.14 + (old_root[2] - 37) * .64)
        if clip == 'die' and p['lean'] <= -75:
            new_root[2] = 6 + (old_root[2] - 6) * .64
        v.CURRENT = (R, old_root, new_root, 0.); v.DROPPED = p.get('dropped', False); v.LEGS = None
        h, gn = gnome_joints(job, p)
        LIMBS.clear()
        for key in 'LR':
            for name in ('shoulder', 'elbow', 'hand', 'hip', 'knee', 'ankle'):
                LIMBS.append((h[key][name], gn[key][name]))
        return p, h, gn
    def reshape(point):
        for old, new in LIMBS:
            if np.linalg.norm(point - old) < 1e-7:
                return new.copy()
        if LIMBS:      # the small shapes drawn round a hand or ankle travel with it; everything else is the barrel body
            index = min(range(len(LIMBS)), key=lambda i: np.linalg.norm(point - LIMBS[i][0]))
            if index % 6 in (2, 5) and np.linalg.norm(point - LIMBS[index][0]) < 6.2:
                return LIMBS[index][1] + (point - LIMBS[index][0]) * 1.1
        return v.raw_fit(point, v.CURRENT)
    v.reshape = reshape
    return m, configure
