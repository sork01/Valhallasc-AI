"""One renderer for every worn part of one rig, from the release's own art sources (read-only, no caches written).

parts = gear.Rig(cls)          # gender comes from --female, like the class scripts
parts.render(part, clip, facing, k) -> (rgba 160x160x4, depth uint16 as stored in the atlas)
Call death.install() on the class modules first to draw the new fall; without it the released poses are drawn.
"""
import importlib
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image

import gamerig as g
import refit

cc = g.cc
GENDER = 'female' if g.FEMALE else 'male'
import make_progression_gear as progression  # noqa: E402

MANIFEST = json.loads((g.GAME / 'world/gear-art.txt').read_text())


def rgba_of(palette):
    return np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] + [0 if n == 0 else 255] for n, c in enumerate(palette)], np.uint8)


def encode(idx, depth):
    out = np.full((160, 160), 65535, np.uint16)
    opaque = idx > 0
    out[opaque] = np.clip(np.round((depth[opaque] + 512) * 64), 0, 65534).astype(np.uint16)
    return out


class Rig:
    def __init__(self, cls, module):
        self.cls, self.module = cls, module
        self.stem = g.STEMS[cls]
        self.meta = json.loads((g.LIVE / f'assets/{self.stem}_sprites.txt').read_text())
        self._atlas = {}

    @lru_cache(maxsize=4)
    def _class_frame(self, clip, facing, k):
        return self.module.render_frame(clip, facing, k)

    def source(self, part):
        png = self.meta['parts'][part]['png']
        if '_progression_' in png:
            if part in (REFIT_SHOULDERS if part.startswith('shoulders_') else REFIT_HEADS) and not (self.cls == 'assassin' and part == 'head_regearl45'):
                return 'refit'
            return 'progression'
        if '_nornroot_' in png:
            return 'nornroot'
        if part.startswith('cloak_'):
            return 'cloak'
        if self.cls == 'assassin' and (part in ('weapon_daggers', 'weapon_moonfang') or (not g.FEMALE and part in ('armor_shadow', 'armor_moon'))):
            return 'legacy'
        return 'class'

    def task(self, part):
        slot, variant = part.split('_', 1)
        kind = {'head': 'headgear'}.get(slot, slot)
        found = [job for job, record in MANIFEST.items()
                 if record.get('variant') == variant and record.get('kind') == kind
                 and (self.cls in record.get('classes', {}))]
        assert len(found) == 1, (self.stem, part, found)
        return progression.task_for(found[0])

    def render(self, part, clip, facing, k):
        source = self.source(part)
        slot = part.split('_', 1)[0]
        if source == 'legacy':      # the male Assassin's outfits and both bodies' first blades come from the old project
            import make_assassin_cel_sprites as assassin
            idx, depth = assassin.old.render_frame(clip, facing, k)[part]
            palette = assassin.old.PALETTE
        elif source == 'refit':
            idx, depth = refit_frame(self, part, (clip, facing, k))
            palette = progression.shape.PALETTE
        elif source == 'progression':
            task = self.task(part)
            progression.activate(task)
            idx, depth = progression_frame(task, self.cls, GENDER, (clip, facing, k))
            palette = progression.PALETTE_HEX
        elif source == 'nornroot':
            import nornroot_gear_shapes as nornroot
            idx, depth = nornroot.render(self.cls, GENDER, clip, facing, k, slot)
            palette = nornroot.PALETTE
        elif source == 'cloak':
            import cloak_shapes
            idx, depth = cloak_shapes.render(self.cls, GENDER, part.split('_', 1)[1], clip, facing, k)
            palette = cloak_shapes.PALETTE
        else:
            idx, depth = self._class_frame(clip, facing, k)[part]
            palette = self.module.PALETTE
        return rgba_of(palette)[idx], encode(idx, depth)

    def released(self, part, clip, facing, k):
        if part not in self._atlas:
            info = self.meta['parts'][part]
            self._atlas = {part: (np.asarray(Image.open(g.LIVE / 'assets' / info['png']).convert('RGBA')),
                                  np.asarray(Image.open(g.LIVE / 'assets' / info['depth']).convert('RGB')).astype(np.uint16))}
        colour, depth = self._atlas[part]
        y, x = (self.meta['clips'][clip]['row0'] + cc.DIRS.index(facing)) * 160, k * 160
        z = depth[y:y + 160, x:x + 160]
        return colour[y:y + 160, x:x + 160], (z[..., 0] << 8) | z[..., 1]


def progression_frame(task, cls, gender, key):
    """The dispatch of make_progression_gear.frames(), one frame, without its cache."""
    p, group, kind = progression, task['group'], task['kind']
    for name, module in (('chainforged', 'chainforged_shapes'), ('cfpack', 'raid_pack_gear_shapes'), ('null', 'null_gear_shapes'),
                         ('keel', 'keel_gear_shapes')):
        if group == name:
            return getattr(p, module).render(cls, name, kind, gender, *key)
    if group in ('vault', 'moonwell'):
        return p.dungeon_gear_shapes.render(cls, group, kind, gender, *key)
    if group in ('eye', 'elder'):
        return p.instance_gear_shapes.render(cls, group, kind, gender, *key)
    if group in p.late_instance_gear_shapes.STYLES:
        return p.late_instance_gear_shapes.render(cls, group, kind, gender, *key)
    if cls == 'mage' and kind in ('headgear', 'weapon') and p.shape.DESIGNS[group]['index'] >= 9:
        draw = p.gear_shapes_high.render_mage_head if kind == 'headgear' else p.gear_shapes_high.render_mage_staff
        return draw(group, gender, *key)
    return p.shape.render(cls, group, kind, gender, *key)


# Released pieces whose source was never committed; refit.py redraws their released pixels.
REFIT_TIERS = ('regearl45', 'regearl50', 'regearcloister', 'regearreliquary', 'regearnave')
REFIT_SHOULDERS = tuple('shoulders_' + t for t in REFIT_TIERS)
REFIT_HEADS = tuple('head_' + t for t in REFIT_TIERS)


def refit_frame(rig, part, key):
    shape = progression.shape
    clip = key[0]
    module, ink, p, R, xf, joints, head = shape.pose(rig.cls, GENDER, *key)
    if part.startswith('head_'):
        refit.headgear(shape)(ink, rig.cls, shape.DESIGNS[rig.task(part)['group']], head)
    else:
        fits = json.loads(Path(__file__).with_name('refit.json').read_text())
        # Outside the Assassin one released drawing serves all five tiers.
        name = f'{rig.stem}/{part}' if rig.cls == 'assassin' else f'{rig.stem}/shoulders_regearl50'
        refit.shoulders(ink, rig.cls, R, joints, fits[name]['shapes'])
    return ink.resolve(clip in ('hurt', 'die') and key[2] == 0)
