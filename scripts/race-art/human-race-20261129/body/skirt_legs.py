"""Keeps a Mage's or Priest's trousers behind the near side of the robe. Shared by every race's body renderer.

A robe skirt is a few flat plates, each with one depth, so a thigh or knee only slightly nearer was painted over it.
Only the body's depth changes: trouser pixels inside the projected skirt are moved back to just behind the skirt's near
plates (never nearer than drawn). Colours and worn equipment are untouched, so the bare body looks the same.

    depth = skirt_legs.push(cls, clip, draw, pants_ids, project, depth)

draw()        -> the part's index picture, called with the hit flash switched off (hurt/0 and die/0 are white)
pants_ids     the palette indices of the trouser ramp
project(p)    -> (screen_xy, depth) of the body-local point p = (x, forward, up) in this pose
under         optional (index, depth) of a part of the same character drawn apart from the body (wings, tail)

Not covered: a knee past the robe's outline (nothing there to hide behind) and worn trousers (equipment).
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.spatial import ConvexHull

import cel_common as cc

CLASSES = ('mage', 'priest')
SKIRT = ((41, 8.6, 5.0), (12, 12.8, 8.8))     # (height, half width, half depth): waist ring and lowest hem ring
AXIS, EPS = 26, .25                           # standing: just behind the skirt's middle plane
FALL = ((12, 26, 40), -4.)                    # lying: the farthest of these axis points, set back


def push(cls, clip, draw, pants_ids, project, depth, fall=FALL, under=None):
    if cls not in CLASSES:
        return depth
    resolve = cc.Ink.resolve
    cc.Ink.resolve = lambda ink, flash=False: resolve(ink, False)
    try:
        index = draw()
    finally:
        cc.Ink.resolve = resolve
    opaque = index > 0
    pants = np.isin(index, list(pants_ids))
    legs = pants.copy()
    contour, inner = index == 1, opaque & (index != 1)
    if contour.any() and inner.any():
        _, (iy, ix) = ndi.distance_transform_edt(~inner, return_indices=True)
        legs |= contour & pants[iy, ix]
    corners = np.array([project((sx * w, sy * d, z))[0] for z, w, d in SKIRT for sx in (-1, 1) for sy in (-1, 1)])
    area = Image.new('L', (index.shape[1], index.shape[0]))
    ImageDraw.Draw(area).polygon([tuple(map(float, corners[i])) for i in ConvexHull(corners).vertices], fill=1, outline=1)
    heights, back = fall if clip == 'die' else ((AXIS,), 0.)
    target = max(project((0, back, z))[1] for z in heights) + EPS
    out = depth.copy()
    move = legs & (np.asarray(area) > 0)
    out[move] = np.maximum(out[move], target)
    if under is not None:      # never drop behind the character's own wings or tail where the leg lay in front of them
        part, part_depth = under
        held = move & (part > 0) & (depth < part_depth)
        out[held] = np.minimum(out[held], np.maximum(depth[held], part_depth[held] - 1 / 32))
    return out
