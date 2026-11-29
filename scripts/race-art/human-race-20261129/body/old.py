"""The released body in the same pose: the reference the fit rule (human_body.fit_depth) works against.
Unchanged clips come from the released atlases; the new fall is drawn by the released class art."""
from functools import lru_cache
import json
import numpy as np
from PIL import Image
import gamerig as g
import bowfix

cc = g.cc
Image.MAX_IMAGE_PIXELS = None


@lru_cache(maxsize=2)
def atlas(cls, part):
    meta = json.loads((g.LIVE / f'assets/{g.STEMS[cls]}_sprites.txt').read_text())
    if part not in meta['parts']:
        part = 'body'
    info = meta['parts'][part]
    colour = np.asarray(Image.open(g.LIVE / 'assets' / info['png']).convert('RGBA'))
    d = np.asarray(Image.open(g.LIVE / 'assets' / info['depth']).convert('RGB'))
    return meta, colour, d[..., 0].astype(np.int32) * 256 + d[..., 1]


def released(cls, clip, facing, k, hat):
    """-> (opaque, depth in rig units, rgba) of the released body (or body_hat) from the atlas."""
    meta, colour, z = atlas(cls, 'body_hat' if hat else 'body')
    y, x = (meta['clips'][clip]['row0'] + cc.DIRS.index(facing)) * 160, k * 160
    rgba = colour[y:y + 160, x:x + 160]
    return rgba[..., 3] > 0, z[y:y + 160, x:x + 160] / 64 - 512, rgba


def reference(cls, clip, facing, k, hat):
    if clip != 'die' and not bowfix.changed(cls, clip, k):
        return released(cls, clip, facing, k, hat)[:2]
    module = g.maker(cls)
    before = cc.HAT_HAIR
    cc.HAT_HAIR = bool(hat and g.FEMALE)
    try:
        if cls == 'assassin':
            index, z = module.render_body_frame(clip, facing, k)
        else:
            index, z = module.render_frame(clip, facing, k)['body']
    finally:
        cc.HAT_HAIR = before
    return index > 0, z
