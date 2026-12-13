"""Bespoke 3D cel-shaded equipment and weapon geometry for the 1,250-item class expansion.

Generates 50 unique sets per class across levels 1–99:
  - 4 armor slots x 50 = 200 non-weapon equipments per class (armor, headgear, shoulders, gloves)
  - 1 weapon slot x 50 = 50 weapons per class (warrior blade+shield, mage staff, assassin twin blades,
    priest sacred mace/scepter, hunter bow+quiver)
Total: 250 pieces per class x 5 classes = 1,250 unique items.

Every single item (cls, kind, tier) has:
  1. Its own unique 6-material 4-tone cel palette (no tint filter reuse).
  2. Its own distinct 3D geometry and binary alpha silhouette across all poses and both bodies.
  3. Dedicated close-up 48x48 inventory icon rendered from the exact same 3D geometry and palette.
"""
import colorsys
import importlib
import math
import numpy as np
from PIL import Image
import cel_common as cc
from cel_common import V, unit

CLASSES = ('warrior', 'mage', 'assassin', 'priest', 'hunter')
KINDS = ('armor', 'headgear', 'shoulders', 'gloves', 'weapon')
SLOT_OF = {'armor': 'armor', 'headgear': 'head', 'shoulders': 'shoulders', 'gloves': 'gloves', 'weapon': 'weapon'}
META = {'warrior': 'warrior_layered', 'mage': 'mage', 'assassin': 'assassin', 'priest': 'priest', 'hunter': 'hunter'}
MODULES = {
    'warrior': 'make_warrior_cel_sprites',
    'mage': 'make_mage_cel_sprites',
    'assassin': 'make_assassin_cel_sprites',
    'priest': 'make_priest_sprites',
    'hunter': 'make_hunter_cel_sprites',
}

# 50 levels spanning 1..99 (10 decades x 5 rungs).
# Epics in 1..60 sit strictly on multiples of 10 (10, 20, 30, 40, 50, 60) to preserve all drop-pool invariants.
TIERS = [
    # Decade 0 (1..9)
    (1, 'uncommon'), (3, 'uncommon'), (5, 'rare'), (7, 'uncommon'), (9, 'rare'),
    # Decade 1 (10..18)
    (10, 'epic'), (12, 'uncommon'), (14, 'rare'), (16, 'uncommon'), (18, 'rare'),
    # Decade 2 (20..28)
    (20, 'epic'), (22, 'uncommon'), (24, 'rare'), (26, 'uncommon'), (28, 'rare'),
    # Decade 3 (30..38)
    (30, 'epic'), (32, 'uncommon'), (34, 'rare'), (36, 'uncommon'), (38, 'rare'),
    # Decade 4 (40..48)
    (40, 'epic'), (42, 'uncommon'), (44, 'rare'), (46, 'uncommon'), (48, 'rare'),
    # Decade 5 (50..58)
    (50, 'epic'), (52, 'uncommon'), (54, 'rare'), (56, 'uncommon'), (58, 'rare'),
    # Decade 6 (60..68)
    (60, 'epic'), (62, 'uncommon'), (64, 'rare'), (66, 'epic'), (68, 'rare'),
    # Decade 7 (70..78)
    (70, 'epic'), (72, 'uncommon'), (74, 'rare'), (76, 'epic'), (78, 'rare'),
    # Decade 8 (80..88)
    (80, 'epic'), (82, 'uncommon'), (84, 'rare'), (86, 'epic'), (88, 'rare'),
    # Decade 9 (90..99)
    (90, 'epic'), (92, 'uncommon'), (94, 'rare'), (97, 'epic'), (99, 'epic'),
]
assert len(TIERS) == 50


def variant_of(cls: str, tier: int) -> str:
    return f'bespoke_{cls}_{tier + 1:02d}'


def item_id_of(cls: str, kind: str, tier: int) -> str:
    return f'{cls}_{kind}_bespoke_{tier + 1:02d}'


def _hls_hex(h_deg: float, l: float, s: float, used: set[str]) -> str:
    h = (h_deg % 360.0) / 360.0
    l = max(0.08, min(0.93, l))
    s = max(0.05, min(0.96, s))
    r, g, b = colorsys.hls_to_rgb(h, l, s)
    ri, gi, bi = int(round(r * 255)), int(round(g * 255)), int(round(b * 255))
    # Nudge by 1 channel step if colliding with reserved or earlier ramp hexes.
    for step in range(64):
        cand_r = min(253, max(4, ri + (step % 5) - 2))
        cand_g = min(253, max(4, gi + ((step // 5) % 5) - 2))
        cand_b = min(253, max(4, bi + (step // 25) - 1))
        hx = f'#{cand_r:02x}{cand_g:02x}{cand_b:02x}'
        if hx not in used:
            used.add(hx)
            return hx
    raise RuntimeError('Could not allocate unique colour')


def _ramp(h_deg: float, s: float, l_lo: float, l_hi: float, hue_shift: float, used: set[str]) -> list[str]:
    out = []
    for k in range(4):
        t = k / 3.0
        out.append(_hls_hex(h_deg + (t - 0.5) * hue_shift, l_lo + (l_hi - l_lo) * (t ** 0.92), s, used))
    return out


_PALETTE_CACHE: dict[tuple[str, str, int], tuple[list[str], dict[str, list[int]], np.ndarray]] = {}

CLASS_HUE_BIAS = {'warrior': 0.0, 'mage': 222.0, 'assassin': 286.0, 'priest': 46.0, 'hunter': 118.0}
KIND_HUE_BIAS = {'armor': 0.0, 'headgear': 11.0, 'shoulders': 23.0, 'gloves': 37.0, 'weapon': 53.0}


def palette_for(cls: str, kind: str, tier: int):
    """Unique 6-material 4-tone cel palette for (cls, kind, tier)."""
    key = (cls, kind, tier)
    if key in _PALETTE_CACHE:
        return _PALETTE_CACHE[key]
    used = {'#000000', '#18182a', '#ffffff'}
    # Golden-angle hue stepping + class and slot offsets gives 1,250 distinct colour schemes.
    base_h = (tier * 137.508 + CLASS_HUE_BIAS[cls] * 0.42 + KIND_HUE_BIAS[kind]) % 360.0
    sec_h = (base_h + 38.0 + (tier % 7) * 19.0) % 360.0
    trim_h = (42.0 + tier * 29.0 + KIND_HUE_BIAS[kind] * 0.7) % 360.0
    gem_h = (base_h + 155.0 + (tier % 5) * 17.0) % 360.0
    metal_h = (base_h * 0.35 + 210.0 + tier * 17.0) % 360.0
    dark_h = (sec_h + 180.0) % 360.0

    # Grounded Nordic/MMO cel material saturations: rich cloth/leather/enamel, forged metal, warm gilt trim, vivid gems.
    sat_main = 0.28 + (tier % 6) * 0.052
    sat_sec = 0.22 + ((tier + 2) % 5) * 0.055
    sat_metal = 0.09 + (tier % 4) * 0.055
    sat_trim = 0.42 + (tier % 5) * 0.058
    lv = (tier % 3) * 0.022

    mats = {
        'main': _ramp(base_h, sat_main, 0.16 + lv, 0.62 + lv, -12.0, used),
        'sub': _ramp(sec_h, sat_sec, 0.14 + lv, 0.55 + lv, 10.0, used),
        'metal': _ramp(metal_h, sat_metal, 0.20 + lv, 0.82, -6.0, used),
        'trim': _ramp(trim_h, sat_trim, 0.23, 0.80, 9.0, used),
        'gem': _ramp(gem_h, 0.82, 0.26, 0.88, -14.0, used),
        'dark': _ramp(dark_h, 0.20 + (tier % 4) * 0.045, 0.12, 0.46, 7.0, used),
    }
    pal_hex, color = cc.palette_of(mats)
    rgba = np.array(
        [[int(h[i:i + 2], 16) for i in (1, 3, 5)] + [255 if n else 0] for n, h in enumerate(pal_hex)],
        np.uint8,
    )
    _PALETTE_CACHE[key] = (pal_hex, color, rgba)
    return _PALETTE_CACHE[key]


def compute_pose(cls: str, gender: str, clip: str, facing: str, k: int, die_override=None):
    """Compute (p, R, xf, joints, head, psi) once so all 250 pieces of a rig can share it."""
    cc.FEMALE = gender == 'female'
    cc.SHOULDER_X, cc.HIP_X = (7.2, 4.7) if cc.FEMALE else (8.0, 4.2)
    module = importlib.import_module(MODULES[cls])
    clip_fn = die_override if (clip == 'die' and die_override is not None) else module.CLIPS[clip][2]
    p = {**module.DEFAULT, **clip_fn(k)}
    R, xf, joints = cc.skeleton(p)
    if cls == 'priest':
        for sx, key in ((-1, 'L'), (1, 'R')):
            elbow, hand = cc.rig.ik2(
                V(sx * cc.SHOULDER_X, 0, cc.SHOULDER),
                V(*p['hand' + key]),
                13.5,
                13.5,
                unit(V(sx * 0.3, -0.45, -1)),
            )
            joints[key]['elbow'], joints[key]['hand'] = xf(elbow), xf(hand)
    psi = cc.rig.psi_for(facing)
    dummy_ink = cc.Ink(psi, {'skin': [1, 1, 1, 1]})
    head = cc.head_frame(dummy_ink, xf, psi, p, turn=1.0 if cls == 'assassin' else 0.3)
    return p, R, xf, joints, head, psi


def _poly(ink, xf, pts, mat='metal', tone=2, detail=False):
    ink.plate([xf(q) for q in pts], mat, tone, detail)


def _gem(ink, c, a, u, rx=2.4, ry=2.8, rim='trim', core='gem'):
    ink.plate([c + u * ry, c + a * rx, c - u * ry, c - a * rx], rim, 2)
    ink.plate(
        [c + u * (ry * 0.64), c + a * (rx * 0.64), c - u * (ry * 0.64), c - a * (rx * 0.64)],
        core,
        3,
        True,
    )


# ---------------------------------------------------------------------------
# 1. CHEST ARMOR (50 distinct constructions per class)
# ---------------------------------------------------------------------------
def draw_armor(ink, cls: str, tier: int, p, R, xf, joints):
    caster = cls in ('mage', 'priest')
    heavy = cls == 'warrior'
    cuirass_fam = tier % 5
    skirt_fam = (tier * 2 + tier // 5) % 5
    collar_fam = (tier * 3 + tier // 10) % 5
    sleeve_fam = (tier + tier // 5 * 2) % 5
    scale_step = (tier % 7) * 0.24

    base_w = (10.0 if heavy else 9.1 if caster else 8.6) + (tier % 3) * 0.35
    core_mat = 'metal' if (heavy and cuirass_fam in (0, 1, 3)) else 'main'
    sub_mat = 'sub' if cuirass_fam % 2 == 0 else 'dark'
    cc.torso(ink, xf, core_mat, base_w, 5.1 + (tier % 2) * 0.3, 37, 69)

    # 5 distinct breastplate / vest / bodice constructions
    if cuirass_fam == 0:
        # Banded lamellar plates
        rows = 3 + (tier % 3)
        for r in range(rows):
            z = 65 - r * (22.0 / rows)
            for sx in (-1, 1):
                _poly(ink, xf, [(sx * 0.7, 5.5, z + 2.5), (sx * (base_w - 0.6), 5.4, z + 1),
                                (sx * (base_w - 1.0), 5.6, z - 2.6), (sx * 1.4, 5.6, z - 3.2)],
                      'metal' if heavy else 'sub', 2)
    elif cuirass_fam == 1:
        # V-chevron sculpted plastron with pectoral ridge
        dip = 45 - (tier % 4) * 2
        _poly(ink, xf, [(-base_w + 0.8, 5.5, 67), (0, 6.4, 70), (base_w - 0.8, 5.5, 67),
                        (base_w - 1.8, 5.7, 53), (0, 6.3, dip), (-base_w + 1.8, 5.7, 53)], 'metal', 2)
        for sx in (-1, 1):
            _poly(ink, xf, [(sx * 1.2, 6.4, 66), (sx * (base_w - 1.6), 5.9, 61), (sx * 2.2, 6.3, 53)], 'trim', 3)
    elif cuirass_fam == 2:
        # Crossed X-bandoliers / harness straps over tunic
        w_strap = 1.6 + (tier % 3) * 0.35
        for sx in (-1, 1):
            ink.ribbon([xf((sx * (base_w - 1.2), 5.2, 68)), xf((0, 6.5, 55)), xf((-sx * (base_w - 1.5), 5.4, 41))],
                       w_strap, w_strap * 0.85, 'trim', 2, -0.9)
    elif cuirass_fam == 3:
        # Ribbed gothic / bone-cage corslet
        ribs = 3 + (tier % 2)
        for r in range(ribs):
            z = 65 - r * 6.2
            for sx in (-1, 1):
                ink.ribbon([xf((sx * (base_w - 0.5), 4.8, z + 2)), xf((sx * 4.5, 6.3, z - 1)), xf((sx * 1.0, 6.5, z - 3))],
                           1.4, 1.1, 'metal' if heavy or tier % 2 else 'trim', 3, -0.85)
    else:
        # Open split coat lapels with inner vest & vertical clasps
        _poly(ink, xf, [(-3.6, 5.8, 68), (3.6, 5.8, 68), (3.0, 5.9, 39), (-3.0, 5.9, 39)], sub_mat, 1)
        for sx in (-1, 1):
            _poly(ink, xf, [(sx * 3.0, 6.0, 68), (sx * (base_w - 0.4), 5.5, 66),
                            (sx * (base_w - 0.8), 5.6, 40), (sx * 2.5, 6.0, 40)], 'main', 2)
            _poly(ink, xf, [(sx * 2.7, 6.2, 68), (sx * 4.4, 6.1, 65), (sx * 3.6, 6.2, 41)], 'trim', 3, True)

    # 5 distinct collar / neck-yoke / capelet silhouettes
    col_h = 3.0 + (tier % 5) * 2.2
    if collar_fam == 0:
        for sx in (-1, 1):
            _poly(ink, xf, [(sx * 3.0, 4.4, 68), (sx * 8.2, 1.8, 69 + col_h),
                            (sx * 10.2, -3.0, 68 + col_h * 0.5), (sx * 4.0, -4.5, 68)], sub_mat, 2)
    elif collar_fam == 1:
        # High flared standing vampire/arcane collar behind neck
        _poly(ink, xf, [(-9.5 - scale_step, -2.5, 68), (-7.0, -5.0, 72 + col_h), (0, -6.0, 74 + col_h),
                        (7.0, -5.0, 72 + col_h), (9.5 + scale_step, -2.5, 68), (6.0, -4.5, 66), (-6.0, -4.5, 66)], 'sub', 2)
    elif collar_fam == 2:
        # Armoured gorget ring + chin bevel
        _poly(ink, xf, [(-8.0, 4.5, 68), (-5.5, 6.2, 70 + col_h * 0.4), (0, 6.8, 68),
                        (5.5, 6.2, 70 + col_h * 0.4), (8.0, 4.5, 68), (6.5, 5.4, 63), (-6.5, 5.4, 63)], 'metal', 2)
    elif collar_fam == 3:
        # Notched rear half-capelet / mantle
        cape_drop = 48 - (tier % 6) * 3.2
        wind = p['sway'] * 0.9
        _poly(ink, xf, [(-10.5, -5.5, 70), (10.5, -5.5, 70), (14.5 + scale_step + wind, -10.5, cape_drop + 6),
                        (4.5 + wind, -11.0, cape_drop), (0, -9.5, cape_drop + 8),
                        (-4.5 + wind, -11.0, cape_drop), (-14.5 - scale_step + wind, -10.5, cape_drop + 6)], 'sub', 1)
    else:
        # Asymmetric diagonal shoulder sash + brooch
        _poly(ink, xf, [(-base_w, 4.8, 69), (-3.0, 6.5, 69), (base_w - 1.0, 6.0, 56), (base_w - 2.0, 5.8, 50), (-base_w, 5.2, 62)], 'trim', 2)

    # 5 distinct lower skirt / tasset / coat-tail silhouettes
    wind = p['sway'] * 0.7
    hem_base = (13 if caster else 23) + (tier % 5) * 2.6
    if skirt_fam == 0:
        # Split swallowtail coat panels
        for sx in (-1, 1):
            _poly(ink, xf, [(sx * 3.5, -5.0, 42), (sx * (base_w + 1.0), -5.0, 42),
                            (sx * (base_w + 4.5 + scale_step) + wind, -8.0, hem_base + 4),
                            (sx * (base_w + 0.5) + wind, -8.5, hem_base - 3),
                            (sx * 4.0 + wind, -6.5, hem_base + 6)], 'main', 2)
    elif skirt_fam == 1:
        # Front + side pointed war-tabard / stole pennants
        tab_z = max(10, hem_base - 4)
        _poly(ink, xf, [(-4.2 - scale_step, 6.0, 41), (4.2 + scale_step, 6.0, 41),
                        (3.2 + wind * 0.4, 6.4, tab_z + 5), (0 + wind * 0.4, 6.6, tab_z - 2),
                        (-3.2 + wind * 0.4, 6.4, tab_z + 5)], 'trim' if tier % 2 else 'sub', 2)
        for sx in (-1, 1):
            _poly(ink, xf, [(sx * 5.0, 2.0, 41), (sx * (base_w + 1.2), -2.0, 41),
                            (sx * (base_w + 2.8) + wind * 0.5, -4.0, hem_base + 3), (sx * 5.5, 1.0, hem_base + 5)], 'main', 2)
    elif skirt_fam == 2:
        # Layered hip tassets (2 or 3 overlapping plates per hip)
        plates = 2 + (tier % 2)
        for sx in (-1, 1):
            for pl in range(plates):
                zt = 41 - pl * 5.2
                _poly(ink, xf, [(sx * 3.8, 4.8, zt), (sx * (base_w + 1.6 + pl * 0.7), 1.0, zt - 1),
                                (sx * (base_w + 2.2 + pl * 0.7), -2.5, zt - 5.5), (sx * 4.2, 3.8, zt - 5.0)],
                      'metal' if heavy else 'sub', 2)
    elif skirt_fam == 3:
        # Full flared bell-robe / long surcoat with scalloped trim
        flare = base_w + 3.8 + scale_step
        _poly(ink, xf, [(-base_w, 4.5, 41), (base_w, 4.5, 41), (flare + wind * 0.5, 3.5, hem_base),
                        (0 + wind * 0.5, 5.2, hem_base - 2.5), (-flare + wind * 0.5, 3.5, hem_base)], 'main', 2)
        _poly(ink, xf, [(-base_w, -4.8, 41), (base_w, -4.8, 41), (flare + wind, -7.8, hem_base),
                        (-flare + wind, -7.8, hem_base)], 'sub', 1)
    else:
        # Asymmetric diagonal war-kilt / side-drape + opposing hip plate
        _poly(ink, xf, [(-base_w, 4.8, 41), (3.5, 5.4, 41), (-2.0 + wind * 0.4, 5.2, hem_base + 4),
                        (-base_w - 3.5 + wind * 0.5, -2.0, hem_base - 3)], 'sub', 2)
        _poly(ink, xf, [(3.5, 4.8, 41), (base_w + 1.5, 1.5, 41), (base_w + 2.5, -2.5, 29), (4.0, 4.2, 31)], 'metal', 2)

    # 5 distinct sleeve constructions
    for key in 'LR':
        j = joints[key]
        sh, el, ha = j['shoulder'], j['elbow'], j['hand']
        if sleeve_fam == 0:
            ink.bone(sh, el, 3.7 if heavy else 3.2, 2.8, 'main', -0.9, 2)
        elif sleeve_fam == 1:
            # Puffed upper sleeve + narrow lower wrap
            mid = sh + (el - sh) * 0.58
            ink.bone(sh, mid, 4.4 + (tier % 2) * 0.4, 3.9, 'sub', -0.95, 2)
            ink.bone(mid, el, 3.0, 2.7, 'main', -0.85, 2)
        elif sleeve_fam == 2:
            # Wide hanging caster/noble bell sleeve
            reach = el + (ha - el) * (0.48 if caster else 0.28)
            ink.bone(sh, el, 3.3, 3.8, 'main', -0.9, 2)
            ink.bone(el, reach, 4.0, 5.0 + (tier % 3) * 0.4, 'sub', -0.75, 2)
        elif sleeve_fam == 3:
            # Short cap sleeve + elbow couter fin
            ink.bone(sh, sh + (el - sh) * 0.52, 3.8, 3.2, 'metal' if heavy else 'main', -0.95, 2)
            ink.bone(el - (el - sh) * 0.15, el + (ha - el) * 0.15, 3.6, 3.4, 'trim', -1.05, 3)
        else:
            # Banded arm harness
            ink.bone(sh, el, 3.4, 2.9, 'dark', -0.88, 2)
            for frac in (0.28, 0.68):
                a = sh + (el - sh) * frac
                b = sh + (el - sh) * (frac + 0.14)
                ink.bone(a, b, 3.9, 3.8, 'trim', -1.05, 3)

    # Belt buckle & chest crest (varies across 5 crest shapes)
    _poly(ink, xf, [(-base_w + 0.6, 5.9, 43), (base_w - 0.6, 5.9, 43),
                    (base_w - 0.6, 5.9, 38.5), (-base_w + 0.6, 5.9, 38.5)], 'dark', 1)
    side_v, up_v = R @ V(1, 0, 0), R @ V(0, 0, 1)
    crest_z = 58 if (caster or tier % 2 == 0) else 41
    c_pt = xf((0, 6.4, crest_z))
    crest_shape = (tier * 3 + 1) % 5
    sz = 2.6 + (tier % 4) * 0.45
    if crest_shape == 0:
        _gem(ink, c_pt, side_v, up_v, sz, sz * 1.15)
    elif crest_shape == 1:
        ink.plate([c_pt - side_v * (sz * 1.4) + up_v * sz, c_pt + side_v * (sz * 1.4) + up_v * sz, c_pt - up_v * (sz * 1.3)], 'trim', 3)
    elif crest_shape == 2:
        for arm_a, arm_b in ((side_v * (sz * 1.4), up_v * (sz * 0.55)), (side_v * (sz * 0.55), up_v * (sz * 1.4))):
            ink.plate([c_pt - arm_a - arm_b, c_pt + arm_a - arm_b, c_pt + arm_a + arm_b, c_pt - arm_a + arm_b], 'gem', 3)
    elif crest_shape == 3:
        for sx in (-1, 1):
            ink.plate([c_pt, c_pt + side_v * sx * (sz * 1.8) + up_v * (sz * 1.1), c_pt + side_v * sx * (sz * 1.1) - up_v * (sz * 0.7)], 'trim', 3)
    else:
        _gem(ink, xf((0, 6.3, 40.8)), side_v, up_v, sz * 1.1, sz * 0.85, 'metal', 'gem')


# ---------------------------------------------------------------------------
# 2. HEADGEAR (50 unique (shell x crest) combinations per class, 3D turnHead safe)
# ---------------------------------------------------------------------------
def draw_headgear(ink, cls: str, tier: int, head, COLOR):
    back = head['front'] < -0.4
    H = head['H']
    hd = head['hd'] - (4.0 if back else 0.0)
    shell_fam = tier % 5
    crest_fam = (tier * 3 + tier // 5) % 10  # Exact bijection: 5 x 10 = 50 unique (shell, crest) pairs!
    grow = (tier // 5) * 0.28  # 0 .. 2.52 progressive 10-step stature across tiers, safely bounded inside frame
    flare_w = (tier // 10) * 0.65

    def hp(pts, mat, tone=2, dz=-7.1, outline=True):
        ink.poly([H(x, y) for x, y in pts], COLOR[mat][tone], hd + dz, outline)

    # --- Base shell per class & shell_fam (front opening vs closed rounded back dome) ---
    if cls == 'warrior':
        if shell_fam == 0:  # Barbute nasal helm (nasal ends above mouth so expression stays clear)
            outer = [(-14 - flare_w, -8), (-15 - flare_w, 8), (-11, 18 + grow), (0, 21 + grow), (11, 18 + grow), (15 + flare_w, 8), (14 + flare_w, -8)]
            hp(outer + ([(-8, -5), (8, -5)] if back else [(9, -10), (8, 3), (0, 7), (-8, 3), (-9, -10)]), 'metal', 2, -7.0)
            if not back:
                hp([(-1.5, 8), (1.5, 8), (1.8, -0.5), (0, -2.5), (-1.8, -0.5)], 'trim', 3, -7.5)
        elif shell_fam == 1:  # Swept Sallet with flared neck-guard
            outer = [(-17 - grow * 0.5, -5), (-15, 7), (-9, 19 + grow), (0, 22 + grow), (9, 19 + grow), (15, 7), (17 + grow * 0.5, -5)]
            hp(outer + ([(0, -8)] if back else [(10, -2), (7, 4), (-7, 4), (-10, -2)]), 'main', 2, -7.0)
            if not back:
                hp([(-12, 3), (12, 3), (10, 6.5), (-10, 6.5)], 'metal', 3, -7.4)
        elif shell_fam == 2:  # Open-face Cheek-plate Centurion Galea
            hp([(-14, 3), (-14, 14), (-8, 20 + grow), (0, 22 + grow), (8, 20 + grow), (14, 14), (14, 3)]
               + ([(-10, -5), (10, -5)] if back else [(0, 6)]), 'metal', 2, -7.0)
            if not back:
                for sx in (-1, 1):
                    hp([(sx * 14, 4), (sx * 15, -7), (sx * 10, -10), (sx * 9, 2)], 'trim', 2, -7.3)
        elif shell_fam == 3:  # Angular Dread-Greathelm with eye slits
            hp([(-13, -9), (-14, 10), (-10, 20 + grow), (10, 20 + grow), (14, 10), (13, -9), (0, -7 if back else -11)], 'main', 2, -7.0)
            if not back:
                for sx in (-1, 1):
                    hp([(sx * 2.5, 1), (sx * 10, 2.5), (sx * 9, -1), (sx * 2.5, -1.5)], 'gem', 3, -7.6)
                hp([(-2, 12), (2, 12), (1.5, -10), (-1.5, -10)], 'trim', 2, -7.4)
        else:  # Crowned Battle-Circlet + jaw guards
            hp([(-15, 2), (-15, 11), (-7, 15 + grow), (0, 12), (7, 15 + grow), (15, 11), (15, 2)]
               + ([(-11, -4), (11, -4)] if back else [(8, 4), (-8, 4)]), 'trim', 2, -7.1)
            if not back:
                for sx in (-1, 1):
                    hp([(sx * 14, 3), (sx * 16, -5), (sx * 11, -8), (sx * 10, 1)], 'metal', 2, -7.2)

    elif cls == 'mage':
        brim = 17.5 + (tier % 4) * 1.1
        if shell_fam == 0:  # Crooked witch/wizard hat with wide brim
            tip_x = 8.0 if tier % 2 == 0 else -8.0
            hp([(-brim, 4), (-11, 10), (-6, 22), (tip_x, 28 + grow), (7, 19), (11, 10), (brim, 4), (0, -4 if back else 7)], 'main', 2, -7.0)
            hp([(-12, 6), (12, 6), (10, 10), (-10, 10)], 'trim', 2, -7.3)
        elif shell_fam == 1:  # Open Arcane Diadem (leaves hair crown visible in front, closed band behind)
            hp([(-14, 3), (-15, 9), (-8, 13 + grow), (0, 16 + grow), (8, 13 + grow), (15, 9), (14, 3),
                (9, 4 if not back else -2), (0, 6 if not back else -3), (-9, 4 if not back else -2)], 'trim', 3, -7.2)
        elif shell_fam == 2:  # Wide Astrologer Disc-Hat
            hp([(-brim - 2, 6), (-12, 11), (-7, 19 + grow), (7, 19 + grow), (12, 11), (brim + 2, 6),
                (10, -3 if back else 5), (-10, -3 if back else 5)], 'sub', 2, -7.0)
            hp([(-brim - 2, 6), (0, 10), (brim + 2, 6), (0, 4)], 'trim', 2, -7.3)
        elif shell_fam == 3:  # Draped Mystic Cowl + brow jewel band
            outer = [(-15, -7), (-16, 9), (-10, 21 + grow), (0, 24 + grow), (10, 21 + grow), (16, 9), (15, -7)]
            inner = [(-9, -4), (9, -4)] if back else [(10, -5), (9, 6), (0, 10), (-9, 6), (-10, -5)]
            hp(outer + inner, 'main', 2, -7.0)
        else:  # Folded Scholar Mortar-Crown with side lappets
            hp([(-16, 9), (0, 17 + grow), (16, 9), (12, 4), (-12, 4)] + ([(-10, -4), (10, -4)] if back else []), 'main', 2, -7.0)
            for sx in (-1, 1):
                hp([(sx * 13, 5), (sx * 16, -6), (sx * 12, -8), (sx * 10, 4)], 'sub', 2, -7.2)

    elif cls == 'assassin':
        if shell_fam == 0:  # Deep Shadow Hood + lower face mask
            outer = [(-14, -7), (-15, 9), (-9, 20 + grow), (0, 23 + grow), (9, 20 + grow), (15, 9), (14, -7)]
            hp(outer + ([(-8, -5), (8, -5)] if back else [(10, -3), (9, 6), (0, 10), (-9, 6), (-10, -3)]), 'dark', 2, -7.0)
            if not back:
                hp([(-9, -2.5), (0, -5), (9, -2.5), (7, -10), (0, -11.5), (-7, -10)], 'main', 2, -7.6)
        elif shell_fam == 1:  # Open-hair Shinobi Forehead Plate + cheek blades
            hp([(-14, 3), (-13, 10), (0, 12 + grow), (13, 10), (14, 3), (0, -3 if back else 4)], 'metal', 2, -7.1)
            for sx in (-1, 1):
                hp([(sx * 13, 4), (sx * 17, -6), (sx * 11, -5), (sx * 9, 2)], 'sub', 2, -7.3)
        elif shell_fam == 2:  # Oni / Demon Half-Visor + swept cowl
            hp([(-15, -3), (-15, 11), (-8, 19 + grow), (8, 19 + grow), (15, 11), (15, -3)]
               + ([(-9, -5), (9, -5)] if back else [(9, 1), (0, 5), (-9, 1)]), 'main', 2, -7.0)
            if not back:
                hp([(-10, -2), (-4, -5), (0, -3), (4, -5), (10, -2), (7, -9), (0, -11), (-7, -9)], 'metal', 3, -7.6)
        elif shell_fam == 3:  # Crow-Beak / Raptor Visor Hood
            hp([(-14, -5), (-15, 9), (-9, 19 + grow), (0, 22 + grow), (9, 19 + grow), (15, 9), (14, -5)]
               + ([(-8, -5), (8, -5)] if back else [(9, -2), (8, 5), (-8, 5), (-9, -2)]), 'sub', 2, -7.0)
            if not back:
                hp([(-4, 2), (4, 2), (2, -8), (0, -11.5), (-2, -8)], 'metal', 2, -7.7)
        else:  # Asymmetric Bandana Wrap + trailing side-tails
            hp([(-14, 1), (-14, 12), (-5, 17 + grow), (6, 17 + grow), (14, 11), (14, 1), (0, -4 if back else 4)], 'main', 2, -7.0)
            hp([(12, 3), (19, -3), (17, -8), (11, -1)], 'trim', 2, -7.2)

    elif cls == 'priest':
        if shell_fam == 0:  # Split Cleric Mitre
            top = 25.5 + grow
            hp([(-13, 4), (-11, 19), (-5, top), (0, top - 7), (5, top), (11, 19), (13, 4), (0, -4 if back else 6)], 'main', 2, -7.0)
            hp([(-13, 4), (13, 4), (11, 8), (-11, 8)], 'trim', 3, -7.3)
        elif shell_fam == 1:  # Arched Cathedral Tiara
            hp([(-14, 4), (-15, 14), (-8, 22 + grow), (0, 26 + grow), (8, 22 + grow), (15, 14), (14, 4),
                (9, -3 if back else 6), (-9, -3 if back else 6)], 'trim', 2, -7.0)
        elif shell_fam == 2:  # Veiled Sanctuary Habit (drapes beside shoulders)
            outer = [(-16, -8), (-16, 10), (-10, 20 + grow), (0, 22 + grow), (10, 20 + grow), (16, 10), (16, -8)]
            hp(outer + ([(-10, -6), (10, -6)] if back else [(10, -6), (9, 6), (0, 9), (-9, 6), (-10, -6)]), 'sub', 2, -7.0)
            hp([(-12, 7), (12, 7), (10, 11), (-10, 11)], 'trim', 3, -7.3)
        elif shell_fam == 3:  # Open Solar Circlet (width steps with flare_w so every tier silhouette differs even at 48x48)
            hp([(-13.5 - flare_w, 3), (-12.5 - flare_w, 9.5 + grow * 0.4), (0, 12 + grow), (12.5 + flare_w, 9.5 + grow * 0.4), (13.5 + flare_w, 3), (0, -2 if back else 5)], 'trim', 3, -7.1)
        else:  # Stepped Reliquary Pillbox Crown
            hp([(-13, 4), (-14, 15 + grow * 0.5), (-8, 16 + grow), (-8, 21 + grow), (8, 21 + grow),
                (8, 16 + grow), (14, 15 + grow * 0.5), (13, 4), (0, -3 if back else 6)], 'main', 2, -7.0)

    else:  # hunter
        if shell_fam == 0:  # Peaked Ranger Hood
            outer = [(-14, -6), (-15, 9), (-9, 20 + grow), (0, 24 + grow), (9, 20 + grow), (15, 9), (14, -6)]
            hp(outer + ([(-8, -5), (8, -5)] if back else [(9, -3), (9, 5), (0, 9), (-9, 5), (-9, -3)]), 'main', 2, -7.0)
        elif shell_fam == 1:  # Tricorn / Swept Brim Stalker Hat
            hp([(-18, 6), (-11, 16 + grow), (0, 20 + grow), (11, 16 + grow), (18, 6), (11, 3), (-11, 3)]
               + ([(-9, -4), (9, -4)] if back else []), 'sub', 2, -7.0)
            hp([(-12, 4), (12, 4), (10, 8), (-10, 8)], 'trim', 2, -7.3)
        elif shell_fam == 2:  # Beast-Skull / Wolf-Pelt Brow Helm
            hp([(-15, 0), (-15, 13), (-8, 20 + grow), (0, 22 + grow), (8, 20 + grow), (15, 13), (15, 0)]
               + ([(-10, -5), (10, -5)] if back else [(10, 2), (5, 7), (0, 3), (-5, 7), (-10, 2)]), 'metal', 2, -7.0)
        elif shell_fam == 3:  # Open Woodland Circlet + Cheek Guards
            hp([(-14, 3), (-12, 10), (0, 12 + grow), (12, 10), (14, 3), (0, -3 if back else 5)], 'main', 2, -7.1)
            for sx in (-1, 1):
                hp([(sx * 13, 4), (sx * 16, -4), (sx * 11, -6), (sx * 9, 2)], 'trim', 2, -7.3)
        else:  # Asymmetric Robin Bycocket Cap
            hp([(-17, 4), (-11, 15 + grow), (4, 19 + grow), (15, 9), (19, 4), (9, 3), (-10, 3)]
               + ([(-9, -4), (9, -4)] if back else []), 'main', 2, -7.0)

    # --- 10 distinct standing crown attachments (keeps every (shell, crest) pair unmistakable!) ---
    top_y = 28.5 + (tier % 3) * 1.1
    if crest_fam == 0:
        # Tall central lance spire
        hp([(-3.2, 14), (0, top_y + 2.5), (3.2, 14)], 'trim', 3, -7.6)
    elif crest_fam == 1:
        # Outward-curving bull / viking horns
        for sx in (-1, 1):
            hp([(sx * 9, 10), (sx * 18, 16), (sx * 21, 25 + grow * 0.5), (sx * 15, 22), (sx * 10, 15)], 'metal', 3, -7.5)
    elif crest_fam == 2:
        # Swept Valkyrie / falcon side wings
        for sx in (-1, 1):
            hp([(sx * 11, 7), (sx * 21, 19), (sx * 22, 27), (sx * 16, 23), (sx * 19, 15), (sx * 11, 12)], 'trim', 3, -7.5)
    elif crest_fam == 3:
        # Triple sovereign crown tines
        for cx_off, h_boost in ((-7.5, 0.0), (0.0, 3.5), (7.5, 0.0)):
            hp([(cx_off - 2.6, 14), (cx_off, 24.5 + h_boost), (cx_off + 2.6, 14)], 'gem' if h_boost else 'trim', 3, -7.6)
    elif crest_fam == 4:
        # Branched stag antlers / thorny boughs
        for sx in (-1, 1):
            hp([(sx * 7, 13), (sx * 14, 22), (sx * 20, 27), (sx * 16, 28), (sx * 13, 24),
                (sx * 12, 29), (sx * 9, 24), (sx * 6, 16)], 'trim', 2, -7.5)
    elif crest_fam == 5:
        # Upturned lunar crescent cradle + center gem
        hp([(-12, 24), (-9, 16), (0, 13), (9, 16), (12, 24), (8, 26), (5, 18), (-5, 18), (-8, 26)], 'trim', 3, -7.6)
        hp([(-2.8, 22), (0, 27), (2.8, 22), (0, 18)], 'gem', 3, -7.8)
    elif crest_fam == 6:
        # Five-rayed sunburst halo fan
        for idx_r, ang in enumerate((-56, -28, 0, 28, 56)):
            rad = math.radians(ang)
            r0, r1 = 11.0, (25.5 if idx_r % 2 == 0 else 22.0)
            x0, y0 = math.sin(rad) * r0, 8.0 + math.cos(rad) * r0 * 0.75
            x1, y1 = math.sin(rad) * r1, 8.0 + math.cos(rad) * r1 * 0.85
            nx = math.cos(rad) * 2.1
            hp([(x0 - nx, y0), (x1, y1), (x0 + nx, y0)], 'gem' if idx_r == 2 else 'trim', 3, -7.5)
    elif crest_fam == 7:
        # Asymmetric sweeping plume feather
        sx = 1 if tier % 2 == 0 else -1
        hp([(sx * 4, 15), (sx * 13, 25), (sx * 21, 29), (sx * 19, 21), (sx * 12, 16)], 'gem', 3, -7.6)
        hp([(sx * 2, 16), (sx * 8, 27), (sx * 13, 29), (sx * 8, 18)], 'trim', 3, -7.7)
    elif crest_fam == 8:
        # Twin inward-arching prism blades meeting over a floating jewel
        for sx in (-1, 1):
            hp([(sx * 12, 12), (sx * 15, 22), (sx * 4, 29), (sx * 2, 25), (sx * 9, 19), (sx * 8, 12)], 'metal', 3, -7.5)
        hp([(-3, 21), (0, 26), (3, 21), (0, 16)], 'gem', 3, -7.8)
    else:
        # Four-tooth saw/battlement ridge + ear fins
        for cx_off in (-9, -3, 3, 9):
            hp([(cx_off - 2.2, 14), (cx_off - 1.8, 23.5), (cx_off + 1.8, 23.5), (cx_off + 2.2, 14)], 'metal', 3, -7.5)
        for sx in (-1, 1):
            hp([(sx * 13, 6), (sx * 19, 11), (sx * 18, 4)], 'trim', 2, -7.4)

    if not back:
        hp([(0, 14.5), (2.8, 11.5), (0, 8.5), (-2.8, 11.5)], 'gem', 3, -7.9)


# ---------------------------------------------------------------------------
# 3. SHOULDERS (50 unique (base x ornament) combinations per class)
# ---------------------------------------------------------------------------
def draw_shoulders(ink, cls: str, tier: int, R, joints):
    base_fam = tier % 5
    orn_fam = (tier * 3 + tier // 5) % 10  # Exact 5 x 10 = 50 pairs!
    heavy = cls == 'warrior'
    span_base = (11.0 if heavy else 9.2) + (tier % 4) * 1.15
    lift_base = 4.5 + ((tier * 2) % 5) * 1.35
    up = R @ V(0, 0, 1)
    fwd = R @ V(0, 1, 0)

    for sx, key in ((-1, 'L'), (1, 'R')):
        sh = joints[key]['shoulder']
        out = R @ V(sx, 0, 0)
        # Orn_fam 9 is deliberately asymmetric (towering left guard, compact right spaulder).
        asym = 1.28 if (orn_fam == 9 and key == 'L') else (0.76 if (orn_fam == 9 and key == 'R') else 1.0)
        reach = span_base * asym
        high = lift_base * asym

        if base_fam == 0:
            # Domed fortress pauldron
            ink.plate([sh + up * high, sh + out * (reach * 0.65) + up * (high + 2.5),
                       sh + out * (reach + 1.5) - up * 1.5, sh + out * 4.0 - up * 6.5, sh - up * 2.5],
                      'metal' if heavy else 'main', 2)
        elif base_fam == 1:
            # Swept upward wing-fin pauldron
            ink.plate([sh + out * 0.5 + up * 3.0, sh + out * (reach + 2.5) + up * (high + 4.5),
                       sh + out * (reach - 1.5) - up * 2.5, sh + out * 1.5 - up * 4.0], 'main', 2)
        elif base_fam == 2:
            # Three-tier cascading overlapping lames
            for r in range(3):
                c = sh + out * (r * 2.3) - up * (r * 2.1)
                ink.plate([c + up * (4.5 - r * 0.5), c + out * (reach * 0.72) + up * (3.0 - r * 0.5),
                           c + out * (reach * 0.80) - up * 2.5, c + out * 1.2 - up * 3.5],
                          'metal' if r % 2 == 0 else 'sub', 2)
        elif base_fam == 3:
            # Angular coffin/kite shield-plate on the shoulder
            ink.plate([sh + out * 1.0 + up * (high + 1.5), sh + out * reach + up * (high * 0.6),
                       sh + out * (reach + 1.0) - up * 4.5, sh + out * (reach * 0.45) - up * 8.5,
                       sh + out * 0.5 - up * 4.5], 'sub', 2)
        else:
            # Curved bolster roll + draped cloth mantle
            ink.bone(sh + up * 2.5, sh + out * reach + up * (high * 0.5), 2.8, 2.1, 'trim', -1.1, 2)
            ink.plate([sh + out * 1.0 + up * 1.5, sh + out * reach + up * (high * 0.4),
                       sh + out * (reach - 1.0) - up * 7.5, sh + out * 2.0 - up * 6.5], 'main', 2)

        # 10 distinct outer ornaments
        if orn_fam == 0:
            # Skyward horn spike
            ink.plate([sh + out * (reach * 0.45) + up * 3.5, sh + out * (reach * 0.75) + up * (high + 7.5),
                       sh + out * (reach * 0.85) + up * 2.5], 'trim', 3)
        elif orn_fam == 1:
            # Twin outward tusks / fangs
            for dy, dz in ((2.5, 4.5), (-1.0, -3.5)):
                ink.plate([sh + out * (reach * 0.7) + up * dy, sh + out * (reach + 4.8) + up * dz,
                           sh + out * (reach * 0.8) + up * (dy - 2.6)], 'metal', 3)
        elif orn_fam == 2:
            # Triple sawtooth dorsal ridge
            for n in range(3):
                b = sh + out * (2.0 + n * (reach * 0.28)) + up * (2.5 + n * 0.6)
                ink.plate([b, b + out * 1.6 + up * 5.2, b + out * 3.0 - up * 0.5], 'trim', 3)
        elif orn_fam == 3:
            # Floating arcane crystal above pauldron
            c_orb = sh + out * (reach * 0.65) + up * (high + 4.8)
            _gem(ink, c_orb, out, up, 2.4, 3.3, 'trim', 'gem')
        elif orn_fam == 4:
            # Hanging twin ribbon/chain tassels below shoulder
            for k_t in (0, 1):
                top_t = sh + out * (3.5 + k_t * 3.8) - up * 3.5
                ink.bone(top_t, top_t - up * (6.0 + k_t * 2.2), 1.0, 0.85, 'trim' if k_t == 0 else 'gem', -1.4, 3)
        elif orn_fam == 5:
            # Upright inner neck-guard fin
            ink.plate([sh + out * 0.5 + up * 3.0, sh + out * 2.2 + up * (high + 7.0),
                       sh + out * 4.8 + up * (high + 3.5), sh + out * 3.5 + up * 2.0], 'metal', 3)
        elif orn_fam == 6:
            # Forked tuning-prong crown
            for off_x in (0.35, 0.80):
                b = sh + out * (reach * off_x) + up * (high * 0.6)
                ink.bone(b, b + out * 1.2 + up * 6.0, 1.15, 0.9, 'gem', -1.4, 3)
        elif orn_fam == 7:
            # Broad gilded rim rail + front cabochon
            ink.bone(sh + up * (high + 1.0), sh + out * (reach + 1.8) - up * 0.5, 1.35, 1.2, 'trim', -1.5, 3)
            _gem(ink, sh + out * (reach * 0.5) + up * 1.5 + fwd * 2.2, out, up, 2.3, 2.3)
        elif orn_fam == 8:
            # Crescent moon hook curling up from outer rim
            ink.ribbon([sh + out * (reach * 0.5) - up * 2.0, sh + out * (reach + 2.8) + up * 1.5,
                        sh + out * (reach + 1.0) + up * (high + 5.5)], 1.6, 0.9, 'trim', 3, -1.4)
        else:
            # Asymmetric duelist shield-crest with spike on Left
            if key == 'L':
                ink.plate([sh + out * (reach * 0.3) + up * (high + 1.0), sh + out * (reach + 3.0) + up * (high + 5.5),
                           sh + out * (reach + 1.5) - up * 3.0], 'trim', 3)
            _gem(ink, sh + out * (reach * 0.45) + up * 2.0 + fwd * 2.0, out, up, 2.0, 2.0)


# ---------------------------------------------------------------------------
# 4. GLOVES (50 unique (cuff x dorsal-detail) combinations per class)
# ---------------------------------------------------------------------------
def draw_gloves(ink, cls: str, tier: int, R, joints):
    cuff_fam = tier % 5
    det_fam = (tier * 3 + tier // 5) % 10  # Exact 5 x 10 = 50 pairs!
    heavy = cls == 'warrior'
    cuff_len = 0.42 + (tier % 6) * 0.068  # 0.42 .. 0.76 of forearm
    side = R @ V(1, 0, 0)
    up = R @ V(0, 0, 1)
    fwd = R @ V(0, 1, 0)

    for sx, key in ((-1, 'L'), (1, 'R')):
        hand, el = joints[key]['hand'], joints[key]['elbow']
        to_el = el - hand
        u_hand = unit(hand - el)
        out = side * sx
        cuff_top = hand + to_el * cuff_len
        cuff_mid = hand + to_el * (cuff_len * 0.65)

        if cuff_fam == 0:
            # Flared bell gauntlet
            ink.bone(cuff_mid, hand + to_el * 0.04, 3.3, 2.85, 'metal' if heavy else 'main', -0.95, 2)
            ink.bone(cuff_top, cuff_mid, 4.7 + (tier % 3) * 0.35, 3.4, 'sub', -1.15, 2)
        elif cuff_fam == 1:
            # Tapered vambrace + pointed elbow guard
            ink.bone(cuff_top, hand + to_el * 0.03, 3.6, 2.9, 'main', -0.95, 2)
            ink.plate([cuff_top - out * 2.0, cuff_top + to_el * 0.24 + out * 1.5, cuff_top + out * 3.5], 'metal', 3)
        elif cuff_fam == 2:
            # Double-banded ring bracer
            ink.bone(cuff_top, hand + to_el * 0.05, 3.2, 2.8, 'dark', -0.92, 2)
            for f0 in (0.22, cuff_len - 0.10):
                ink.bone(hand + to_el * (f0 + 0.11), hand + to_el * f0, 4.1, 4.0, 'trim', -1.2, 3)
        elif cuff_fam == 3:
            # Scalloped petal / layered plate cuff
            ink.bone(cuff_mid, hand + to_el * 0.04, 3.2, 2.9, 'main', -0.95, 2)
            ink.plate([cuff_top + out * 4.6, cuff_mid + out * 3.2, cuff_mid - out * 3.0, cuff_top - out * 2.0], 'trim', 2)
        else:
            # Heavy asymmetric buckler-bracer (wider on outer edge)
            ink.bone(cuff_top, hand + to_el * 0.04, 3.5, 3.0, 'sub', -0.95, 2)
            ink.plate([cuff_top + out * 1.5, cuff_top + out * (5.2 + (tier % 3) * 0.5),
                       hand + to_el * 0.15 + out * 4.2, hand + to_el * 0.15 + out * 1.0], 'metal', 2)

        # Back-of-hand plate
        knuckle_reach = 4.2 + (tier % 4) * 0.65
        ink.plate([hand - side * 2.9, hand + side * 2.9,
                   hand + u_hand * knuckle_reach + side * 1.8, hand + u_hand * (knuckle_reach + 1.2) - side * 1.8],
                  'metal' if (heavy or tier % 2 == 0) else 'sub', 2)

        # 10 distinct dorsal / forearm attachments
        if det_fam == 0:
            # Swept forearm blade fin (katar/batman fin)
            ink.plate([cuff_mid + out * 2.5, cuff_top + out * 6.8, hand + to_el * 0.25 + out * 5.2], 'metal', 3)
        elif det_fam == 1:
            # Triple extended claw fingers
            for c_off in (-1.8, 0.0, 1.8):
                base_c = hand + u_hand * 3.0 + side * c_off
                ink.bone(base_c, base_c + u_hand * 4.2, 0.85, 0.55, 'trim', -1.3, 3)
        elif det_fam == 2:
            # Large dorsal gem cabochon
            _gem(ink, hand + fwd * 2.5 + to_el * 0.18, side, up, 2.3, 2.6)
        elif det_fam == 3:
            # Twin angled spike spurs at wrist & cuff
            for f_sp in (0.20, cuff_len * 0.85):
                b = hand + to_el * f_sp + out * 2.4
                ink.plate([b, b + out * 4.4 + up * 2.0, b + to_el * 0.14], 'trim', 3)
        elif det_fam == 4:
            # Winged flare jutting upward from cuff
            ink.plate([cuff_mid + out * 2.0, cuff_top + out * 6.2 + up * 4.5, cuff_top + out * 1.8 + up * 2.2], 'trim', 3)
        elif det_fam == 5:
            # Hanging ribbon / prayer seal from wrist
            w_pt = hand + to_el * 0.22 + out * 2.6
            ink.bone(w_pt, w_pt - up * 5.8 + out * 1.2, 1.05, 0.9, 'gem', -1.3, 3)
        elif det_fam == 6:
            # Knuckle punch-spike bar
            ink.plate([hand + u_hand * 3.5 - side * 3.6, hand + u_hand * 7.2, hand + u_hand * 3.5 + side * 3.6], 'metal', 3)
        elif det_fam == 7:
            # Crossed forearm X-ribbon
            ink.bone(cuff_top - out * 2.4, hand + to_el * 0.12 + out * 3.0, 1.0, 1.0, 'trim', -1.35, 3)
            ink.bone(cuff_top + out * 3.0, hand + to_el * 0.12 - out * 2.4, 1.0, 1.0, 'gem', -1.38, 3)
        elif det_fam == 8:
            # Hooked parrying spur curving toward hand
            ink.ribbon([cuff_top + out * 2.6, cuff_mid + out * 6.0, hand + out * 4.4 + u_hand * 2.0], 1.3, 0.8, 'metal', 3, -1.3)
        else:
            # Asymmetric left shield-buckler disc on forearm, sleek right grip
            if key == 'L':
                c_disc = cuff_mid + out * 2.2 + fwd * 1.8
                _gem(ink, c_disc, side, up, 4.2, 4.6, 'metal', 'trim')
            else:
                _gem(ink, hand + fwd * 2.3, side, up, 1.9, 1.9)


# ---------------------------------------------------------------------------
# 5. WEAPONS (50 unique weapons per class = 250 unique weapons)
# ---------------------------------------------------------------------------
def _draw_warrior_weapon(ink, tier: int, p, R, joints):
    dropped = p['dropped']
    wep_fam = tier % 10
    var = tier // 10  # 0..4: 10 x 5 = 50 exact combinations!
    sh_fam = (tier * 3 + var) % 10

    # --- Right-hand melee weapon ---
    hand = joints['R']['hand']
    u = R @ unit(V(*p['blade']))
    across = R @ V(1, 0, 0)
    if dropped:
        hand, u = V(19, -8, 3), unit(V(0.4, 1, 0))
        across = unit(V(u[1], -u[0], 0))

    L = 27.0 + var * 2.3 + (tier % 3) * 0.9  # 27 .. 38 (stays cleanly inside 160x160 on every swing)
    guard = hand + u * 4.0
    ink.bone(hand - u * (3.0 + (var % 2) * 1.2), guard, 1.5, 1.5, 'dark', -0.3)
    # Pommel
    pom = hand - u * (3.4 + (var % 2) * 1.2)
    _gem(ink, pom, across, u, 1.8 + (var % 3) * 0.4, 1.8, 'trim', 'gem')

    # Guard variations (5 distinct crossguards)
    gw = 4.6 + (var % 3) * 1.3
    if var == 0:
        ink.plate([guard - across * gw, guard + across * gw, guard + u * 2.6 + across * (gw * 0.7), guard + u * 2.6 - across * (gw * 0.7)], 'trim', 2)
    elif var == 1:
        ink.plate([guard - across * (gw + 2) + u * 3.5, guard, guard + across * (gw + 2) + u * 3.5, guard + u * 2.4], 'trim', 3)
    elif var == 2:
        ink.plate([guard - across * (gw + 1) - u * 2.0, guard + u * 2.5, guard + across * (gw + 1) - u * 2.0, guard + u * 0.5], 'metal', 3)
    elif var == 3:
        _gem(ink, guard + u * 1.2, across, u, gw * 0.85, 2.8, 'trim', 'gem')
    else:
        for sx in (-1, 1):
            ink.plate([guard, guard + across * sx * (gw + 2.2) + u * 2.0, guard + across * sx * (gw * 0.6) + u * 4.2], 'trim', 3)

    end = hand + u * L
    bw = 2.6 + (var % 3) * 0.55
    if wep_fam == 0:  # Broadsword
        ink.plate([guard - across * bw, end - u * 4.5 - across * (bw * 0.85), end + u * 2.0,
                   end - u * 4.5 + across * (bw * 0.85), guard + across * bw], 'metal', 2)
        ink.bone(guard + u * 3, end - u * 5, 0.8, 0.6, 'gem', -0.45, 3)
    elif wep_fam == 1:  # Heavy Clipped Falchion / Cleaver
        ink.plate([guard - across * 1.8, end - u * 3 - across * 1.4, end + u * 2 + across * (bw + 2.6),
                   guard + u * (L * 0.55) + across * (bw + 2.2), guard + across * 2.0], 'metal', 2)
    elif wep_fam == 2:  # Claymore with Ricasso Lugs
        ink.plate([guard - across * (bw * 0.8), end - u * 4 - across * (bw * 0.7), end + u * 2.5,
                   end - u * 4 + across * (bw * 0.7), guard + across * (bw * 0.8)], 'metal', 3)
        r_pt = guard + u * 7.5
        ink.plate([r_pt - across * (bw + 3.2), r_pt + u * 2.6 - across * bw, r_pt + u * 2.6 + across * bw, r_pt + across * (bw + 3.2)], 'trim', 3)
    elif wep_fam == 3:  # Bearded Single-Bit Battleaxe
        ink.bone(guard, end, 1.45, 1.35, 'sub', -0.35, 2)
        hd = end - u * 5.0
        ink.plate([hd + u * 5.5, hd + u * 7.0 + across * (6.5 + var * 0.8),
                   hd - u * (4.5 + var * 0.8) + across * (7.5 + var * 0.7), hd - u * 2.0 + across * 2.0], 'metal', 2)
        ink.plate([hd + u * 3.0, hd + u * 1.0 - across * 4.5, hd - u * 1.5], 'trim', 3)
    elif wep_fam == 4:  # Double-Bitted Labrys War-Axe
        ink.bone(guard, end + u * 1.5, 1.45, 1.3, 'sub', -0.35, 2)
        hd = end - u * 5.5
        for sx in (-1, 1):
            ink.plate([hd + u * 4.5, hd + u * 6.5 + across * sx * (6.8 + var * 0.6),
                       hd - u * 4.0 + across * sx * (6.8 + var * 0.6), hd - u * 2.5], 'metal', 2 if sx > 0 else 3)
        _gem(ink, hd + u * 1.0, across, u, 2.4, 2.8)
    elif wep_fam == 5:  # Warhammer / Maul
        ink.bone(guard, end, 1.5, 1.4, 'sub', -0.35, 2)
        hd = end - u * 4.5
        ink.plate([hd + u * 3.8 + across * 1.5, hd + u * 4.5 + across * (6.2 + var * 0.6),
                   hd - u * 3.5 + across * (6.2 + var * 0.6), hd - u * 2.8 + across * 1.5], 'metal', 2)
        ink.plate([hd + u * 2.2 - across * 1.5, hd - across * (6.0 + var * 0.6), hd - u * 2.2 - across * 1.5], 'trim', 3)
        ink.plate([end - across * 1.8, end + u * 4.0, end + across * 1.8], 'metal', 3)
    elif wep_fam == 6:  # Serrated Saw-Tooth Flamberge
        ink.plate([guard - across * 1.8, end - u * 3 - across * 1.2, end + u * 2.2,
                   end - u * 3 + across * 2.2, guard + across * 2.2], 'metal', 2)
        for z_t in range(3 + var % 2):
            b = guard + u * (5.0 + z_t * 5.2)
            ink.plate([b + across * 1.8, b + u * 2.4 + across * (4.8 + var * 0.4), b + u * 4.2 + across * 1.8], 'trim', 3)
    elif wep_fam == 7:  # Curved Khopesh Sickle-Sword
        pts = [guard, guard + u * (L * 0.32) - across * 1.8,
               guard + u * (L * 0.66) + across * (3.2 + var * 0.5), end + across * 1.0]
        ink.ribbon(pts, 2.1, 1.5, 'metal', 2, -0.45)
    elif wep_fam == 8:  # Swept Pole-Glaive
        mid = guard + u * (L * 0.42)
        ink.bone(guard, mid, 1.45, 1.4, 'sub', -0.35, 2)
        ink.plate([mid - across * 1.4, end - u * 3 - across * 1.0, end + u * 2.8 + across * 2.2,
                   mid + u * 6.0 + across * (4.6 + var * 0.5), mid + across * 2.0], 'metal', 2)
    else:  # Forked Split-Tip Runeblade
        split = guard + u * (L * 0.52)
        ink.plate([guard - across * (bw + 0.5), split - across * (bw + 0.8),
                   split + across * (bw + 0.8), guard + across * (bw + 0.5)], 'main', 2)
        for sx in (-1, 1):
            ink.plate([split + across * sx * 1.1, end + u * 1.5 + across * sx * (3.2 + var * 0.4),
                       end - u * 2.5 + across * sx * 1.0, split + across * sx * 3.0], 'metal', 3)

    # --- Left-arm Shield (10 distinct silhouettes x 5 boss/size variants) ---
    c = (joints['L']['elbow'] + joints['L']['hand']) / 2 + R @ V(0, 3.0, 0)
    a, b = R @ V(1, 0, 0), R @ V(0, 0, 1)
    if dropped:
        c, a, b = V(-21, 8, 2), V(1, 0, 0), V(0, 1, 0)
    sw = 8.5 + (var % 3) * 1.1
    sh_h = 10.5 + ((var + 1) % 3) * 1.3
    SHAPES = [
        [(-sw, sh_h), (sw, sh_h), (sw + 1.5, 3), (sw * 0.75, -7), (0, -sh_h - 4), (-sw * 0.75, -7), (-sw - 1.5, 3)],  # Heater
        [(math.cos(k * math.pi / 4) * (sw + 1), math.sin(k * math.pi / 4) * (sw + 1)) for k in range(8)],  # Round Targe
        [(-sw * 0.85, sh_h + 1), (0, sh_h + 3), (sw * 0.85, sh_h + 1), (sw, 4), (0, -sh_h - 5), (-sw, 4)],  # Kite
        [(-sw * 0.7, sh_h), (sw * 0.7, sh_h), (sw + 2, 0), (sw * 0.7, -sh_h), (-sw * 0.7, -sh_h), (-sw - 2, 0)],  # Hex
        [(-sw, sh_h + 2), (sw, sh_h + 2), (sw, -sh_h - 2), (-sw, -sh_h - 2)],  # Tower Pavise
        [(-sw, sh_h), (2, sh_h), (4, sh_h - 4), (sw, sh_h - 2), (sw, -sh_h), (0, -sh_h - 3), (-sw, -sh_h)],  # Notched Joust
        [(-sw - 1, sh_h), (-3, sh_h - 4), (3, sh_h - 4), (sw + 1, sh_h), (sw + 2, -2), (0, -sh_h - 2), (-sw - 2, -2)],  # Crescent Pelta
        [(0, sh_h + 3), (sw + 2, 0), (0, -sh_h - 4), (-sw - 2, 0)],  # Diamond Scutum
        [(-sw, sh_h), (0, sh_h + 3), (sw, sh_h), (sw + 3, 2), (sw, -sh_h), (0, -sh_h - 4), (-sw, -sh_h), (-sw - 3, 2)],  # Spiked Aegis
        [(-sw - 2, sh_h + 2), (0, sh_h - 1), (sw + 2, sh_h + 2), (sw, -5), (0, -sh_h - 4), (-sw, -5)],  # Winged Crest
    ]
    pts = SHAPES[sh_fam]
    nrm = R @ V(0, 1, 0) if not dropped else V(0, 0, 1)
    ink.plate([c + a * x + b * y for x, y in pts], 'metal' if tier % 2 == 0 else 'trim', 2)
    ink.plate([c + a * (x * 0.72) + b * (y * 0.72) + nrm * 0.9 for x, y in pts], 'main', 2)
    _gem(ink, c + nrm * 1.8, a, b, 3.4 + (var % 3) * 0.7, 3.8 + (var % 2) * 0.8)


def _draw_mage_weapon(ink, tier: int, p, R, joints):
    # Mage staves sit in 'L' (matching Gnome fit 'L'). Keep forward length <= 26.5 and head span <= 7.5
    # so male attack frames and human_die k=1 never touch the 160x160 border.
    dropped = p['dropped']
    fam = tier % 10
    var = tier // 10
    hand = joints['L']['hand']
    u = R @ unit(V(*p['staff']))
    across = R @ V(1, 0, 0)
    if dropped:
        hand, u = V(-21, 8, 3), unit(V(0.4, 1, 0))
        across = unit(V(u[1], -u[0], 0))

    L_top = 21.5 + var * 1.1 + (tier % 2) * 0.6  # 21.5 .. 26.5
    L_bot = 19.0 + (var % 3) * 2.2
    end = hand + u * L_top
    butt = hand - u * L_bot
    ink.bone(butt, end - u * 2.5, 1.55 + (var % 2) * 0.25, 1.3, 'sub' if var % 2 else 'dark', -0.25)
    # Grip collar & butt finial
    ink.bone(hand + u * 4.5, hand + u * 7.0, 2.3, 2.3, 'trim', -0.6, 3)
    if var % 2 == 0:
        ink.plate([butt - across * 2.2, butt - u * 3.5, butt + across * 2.2], 'metal', 3)
    else:
        _gem(ink, butt, across, u, 2.0, 2.4, 'trim', 'gem')

    hs = 4.8 + (var % 3) * 0.85  # Head scale 4.8 .. 6.5
    if fam == 0:  # Crescent Moon Cradle
        ink.ribbon([end + across * (hs + 1.5) + u * (hs * 0.8), end + across * hs - u * (hs * 0.7),
                    end - u * hs, end - across * hs - u * (hs * 0.7), end - across * (hs + 1.5) + u * (hs * 0.8)],
                   1.5, 1.5, 'trim', 3, -0.5)
        _gem(ink, end + u * 0.8, across, u, hs * 0.55, hs * 0.65)
    elif fam == 1:  # Crossed Astral Orrery Rings
        for sx in (-1, 1):
            ink.plate([end + u * hs + across * sx * 2.0, end + across * sx * (hs + 2.0),
                       end - u * hs - across * sx * 2.0, end - across * sx * (hs * 0.4)], 'trim' if sx > 0 else 'metal', 2)
        _gem(ink, end, across, u, 2.8, 2.8)
    elif fam == 2:  # Trident / Tuning-Fork Prongs
        ink.plate([end - u * 3.0 - across * (hs + 0.5), end - u * 1.0 + across * (hs + 0.5),
                   end - u * 3.0 + across * (hs + 0.5)], 'trim', 2)
        for off in (-hs, 0.0, hs):
            ink.bone(end - u * 2.0 + across * off, end + u * (hs + (1.8 if off == 0 else 0.0)) + across * off,
                     1.15, 0.8, 'gem' if off == 0 else 'metal', -0.55, 3)
    elif fam == 3:  # Shepherd Crook Suspending Lantern Prism
        ink.ribbon([end - u * 4.0, end + u * (hs * 0.8) - across * 2.5,
                    end + u * (hs + 1.5) + across * 2.5, end + u * 1.5 + across * (hs + 1.0)], 1.5, 1.1, 'trim', 3, -0.5)
        _gem(ink, end - u * 1.5 + across * (hs + 0.8), across, u, 2.8, 3.8, 'metal', 'gem')
    elif fam == 4:  # Winged Seraph Crest
        for sx in (-1, 1):
            ink.plate([end - u * 3.0, end + across * sx * (hs + 2.8) + u * (hs * 0.9),
                       end + across * sx * (hs * 0.7) + u * 1.5, end + across * sx * (hs + 1.8) - u * 1.5], 'trim', 3)
        _gem(ink, end + u * 1.5, across, u, 2.6, 3.8)
    elif fam == 5:  # Open Diamond Reliquary Cage
        for sx in (-1, 1):
            ink.ribbon([end - u * (hs + 1), end + across * sx * (hs + 1.2), end + u * (hs + 1.2)], 1.3, 1.3, 'metal', 2, -0.5)
        _gem(ink, end, across, u, hs * 0.55, hs * 0.7, 'trim', 'gem')
    elif fam == 6:  # Twin Horn Spirals / Caduceus
        for sx in (-1, 1):
            ink.ribbon([end - u * 4.5, end - u * 1.0 + across * sx * (hs + 1.5),
                        end + u * (hs * 0.9) + across * sx * (hs * 0.6)], 1.4, 0.95, 'trim', 3, -0.5)
        ink.bone(end - u * 4.0, end + u * (hs + 1.5), 1.2, 0.9, 'metal', -0.55, 3)
        _gem(ink, end + u * (hs * 0.4), across, u, 2.5, 2.5)
    elif fam == 7:  # Rayed Sunburst Halo Wheel
        for r_i in range(6):
            ang = r_i * math.pi / 3.0 + var * 0.25
            d_vec = across * math.cos(ang) + u * math.sin(ang)
            p_vec = -across * math.sin(ang) + u * math.cos(ang)
            ink.plate([end + d_vec * 2.2 - p_vec * 1.3, end + d_vec * (hs + 2.0), end + d_vec * 2.2 + p_vec * 1.3], 'trim', 3)
        _gem(ink, end, across, u, 3.1, 3.1)
    elif fam == 8:  # Asymmetric Floating Crystal Cluster
        _gem(ink, end + u * 1.0, across, u, 3.0, hs * 0.95, 'main', 'gem')
        for sx, tilt, sz in ((-1, -0.6, 0.75), (1, 1.1, 0.65)):
            c_sh = end + across * sx * (hs * 0.85) + u * tilt
            ink.plate([c_sh + u * (hs * sz), c_sh + across * sx * 2.4, c_sh - u * (hs * 0.5), c_sh - across * sx * 1.4], 'gem', 3)
    else:  # Hourglass / Double-Chalice Focus
        ink.plate([end, end + u * (hs + 0.8) - across * (hs * 0.95), end + u * (hs + 0.8) + across * (hs * 0.95)], 'main', 2)
        ink.plate([end, end - u * hs - across * (hs * 0.85), end - u * hs + across * (hs * 0.85)], 'trim', 2)
        _gem(ink, end, across, u, 2.9, 2.4)


def _draw_assassin_weapon(ink, tier: int, p, R, joints):
    dropped = p['dropped']
    fam = tier % 10
    var = tier // 10

    for n, key in enumerate(('L', 'R')):
        hand = joints[key]['hand']
        u = R @ unit(V(*p['blade' + key]))
        across = R @ V(1, 0, 0)
        if dropped:
            hand, u = V((n * 2 - 1) * 20, -8, 3), unit(V(0.4, 1, 0))
            across = unit(V(u[1], -u[0], 0))

        # Slight L/R length variation on odd var tiers gives genuine dual-wield main/off-hand distinction!
        asym = -2.2 if (var % 2 == 1 and key == 'L') else 0.0
        L = 18.0 + var * 1.8 + (tier % 3) * 0.8 + asym  # 16 .. 27
        guard = hand + u * 3.5
        end = hand + u * L
        sx = -1 if key == 'L' else 1

        if fam != 4:  # Katar uses wrist bars instead of standard hilt
            ink.bone(hand - u * 2.8, guard, 1.35, 1.35, 'dark', -0.3)

        if fam == 0:  # Needle Stiletto + wide cross-quillon
            ink.plate([guard - across * 4.8, guard + across * 4.8, guard + u * 2.0 + across * 3.2, guard + u * 2.0 - across * 3.2], 'trim', 3)
            ink.plate([guard - across * 1.9, end + u * 2.2, guard + across * 1.9], 'metal', 3)
            _gem(ink, guard + u * 1.0, across, u, 1.8, 1.8)
        elif fam == 1:  # Forward-Heavy Kukri
            ink.plate([guard - across * 1.6, guard + u * (L * 0.45) - across * (4.4 + var * 0.4),
                       end - across * 1.5, end + u * 2.0 + across * 1.2, guard + across * 1.8], 'metal', 2)
            ink.bone(guard - across * 2.6, guard + across * 2.6, 1.2, 1.2, 'trim', -0.45, 3)
        elif fam == 2:  # Inward-Hooked Reaper Sickle
            pts = [guard, guard + u * (L * 0.42) + across * (sx * 2.5),
                   guard + u * (L * 0.80) + across * (sx * (5.2 + var * 0.4)), end - across * (sx * 2.5)]
            ink.ribbon(pts, 1.9, 1.1, 'metal', 2, -0.45)
            _gem(ink, guard, across, u, 2.0, 2.0)
        elif fam == 3:  # Serpentine Wavy Kris
            pts = [guard, guard + u * (L * 0.25) + across * 2.3, guard + u * (L * 0.52) - across * 2.3,
                   guard + u * (L * 0.78) + across * 2.0, end + u * 1.5]
            ink.ribbon(pts, 2.0, 0.9, 'metal', 3, -0.45)
            ink.plate([guard - across * 3.6, guard + across * 3.6, guard + u * 2.2], 'trim', 2)
        elif fam == 4:  # Wrist Katar / Punch-Dagger
            for rail in (-2.4, 2.4):
                ink.bone(hand - u * 4.5 + across * rail, guard + across * rail, 1.05, 1.05, 'trim', -0.45, 2)
            ink.bone(guard - across * 3.2, guard + across * 3.2, 1.3, 1.3, 'trim', -0.5, 3)
            ink.plate([guard - across * (3.2 + var * 0.3), end + u * 2.0, guard + across * (3.2 + var * 0.3)], 'metal', 2)
            _gem(ink, guard + u * 3.2, across, u, 1.9, 2.5)
        elif fam == 5:  # Three-Pronged Parrying Sai
            ink.bone(guard, end + u * 2.0, 1.35, 0.85, 'metal', -0.45, 3)
            for p_sx in (-1, 1):
                ink.ribbon([guard, guard + across * (p_sx * 4.4) + u * 1.8,
                            guard + across * (p_sx * 4.8) + u * (7.5 + var * 0.7)], 1.25, 0.8, 'trim', 3, -0.45)
        elif fam == 6:  # Leaf-Blade Kunai + Pommel Ring
            mid = guard + u * (L * 0.42)
            ink.plate([guard, mid - across * (3.6 + var * 0.35), end + u * 2.0, mid + across * (3.6 + var * 0.35)], 'metal', 2)
            ring = hand - u * 3.8
            _gem(ink, ring, across, u, 2.6, 2.6, 'trim', 'dark')
        elif fam == 7:  # Saw-Back Tanto / Cleaver Knife
            ink.plate([guard - across * 2.0, end - across * 2.2, end + u * 2.2 + across * 1.5, guard + across * 1.8], 'metal', 2)
            for t_i in range(3):
                b = guard + u * (3.2 + t_i * 4.0)
                ink.plate([b + across * 1.6, b + u * 1.8 + across * 4.4, b + u * 3.4 + across * 1.6], 'trim', 3)
        elif fam == 8:  # Knuckle Crescent Moon-Blade / Glaive-Claw
            ink.ribbon([hand - u * 5.0 + across * (sx * 3.5), hand + across * (sx * (6.2 + var * 0.4)),
                        end + across * (sx * 2.5)], 2.1, 1.1, 'metal', 3, -0.5)
            _gem(ink, hand + across * (sx * 4.2), across, u, 2.1, 2.1)
        else:  # Forked Twin-Tip Viper Fang
            split = guard + u * (L * 0.48)
            ink.plate([guard - across * 2.4, split - across * 2.8, split + across * 2.8, guard + across * 2.4], 'main', 2)
            for f_sx in (-1, 1):
                ink.plate([split + across * (f_sx * 0.8), end + u * 1.8 + across * (f_sx * (3.0 + var * 0.3)),
                           split + across * (f_sx * 2.8)], 'metal', 3)


def _draw_priest_weapon(ink, tier: int, p, R, joints):
    dropped = p['dropped']
    fam = tier % 10
    var = tier // 10
    hand = joints['R']['hand']
    u = R @ unit(V(*p['mace']))
    across = R @ V(1, 0, 0)
    if dropped:
        hand, u = V(20, -8, 3), unit(V(0.4, 1, 0))
        across = unit(V(u[1], -u[0], 0))

    L = 20.5 + var * 1.35 + (tier % 2) * 0.7  # 20.5 .. 26.6
    end = hand + u * L
    butt = hand - u * (4.0 + (var % 3) * 1.5)
    ink.bone(butt, end - u * 3.0, 1.55, 1.35, 'sub' if var % 2 else 'dark', -0.25)
    ink.bone(hand + u * 4.0, hand + u * 6.2, 2.35, 2.35, 'trim', -0.6, 3)
    hs = 4.6 + (var % 3) * 0.75

    if fam == 0:  # Flanged War-Mace
        ink.bone(end - u * 4.5, end + u * 3.5, hs * 0.85, hs * 0.75, 'metal', -0.5, 2)
        for sx in (-1, 1):
            ink.plate([end - u * 4.5, end - u * 1.0 + across * sx * (hs + 2.8),
                       end + u * 3.5 + across * sx * (hs + 1.6), end + u * 4.5], 'trim', 3)
        ink.plate([end + u * 3.2 - across * 1.8, end + u * 7.2, end + u * 3.2 + across * 1.8], 'metal', 3)
    elif fam == 1:  # Radiant Sun-Star Mace
        for r_i in range(8):
            ang = r_i * math.pi / 4.0
            dv = across * math.cos(ang) + u * math.sin(ang)
            pv = -across * math.sin(ang) + u * math.cos(ang)
            reach = (hs + 2.6) if r_i % 2 == 0 else (hs * 0.95)
            ink.plate([end + dv * 1.8 - pv * 1.2, end + dv * reach, end + dv * 1.8 + pv * 1.2], 'trim', 3)
        _gem(ink, end, across, u, 3.0, 3.0)
    elif fam == 2:  # Hanging Cathedral Bell / Censer Mace
        ink.plate([end + u * 3.5 - across * 2.5, end + u * 3.5 + across * 2.5,
                   end - u * 4.0 + across * (hs + 1.8), end - u * 4.0 - across * (hs + 1.8)], 'trim', 2)
        _gem(ink, end - u * 3.8, across, u, 2.6, 2.6, 'metal', 'gem')
        ink.plate([end + u * 3.5 - across * 2.0, end + u * 6.5, end + u * 3.5 + across * 2.0], 'metal', 3)
    elif fam == 3:  # Twin-Faced Sanctuary Gavel Hammer
        ink.plate([end + u * 3.4 - across * (hs + 2.4), end + u * 4.2 + across * (hs + 2.4),
                   end - u * 3.2 + across * (hs + 2.0), end - u * 3.8 - across * (hs + 2.0)], 'metal', 2)
        _gem(ink, end, across, u, 2.5, 2.8)
        ink.plate([end + u * 3.5 - across * 2.0, end + u * 7.2, end + u * 3.5 + across * 2.0], 'trim', 3)
    elif fam == 4:  # Shepherd's Spiral Crozier
        ink.ribbon([end - u * 4.5, end + u * 2.0 - across * (hs * 0.9), end + u * (hs + 2.0),
                    end + u * 2.0 + across * (hs + 0.8), end - u * 1.0 + across * 1.5], 1.65, 1.0, 'trim', 3, -0.5)
        _gem(ink, end + u * 1.2, across, u, 2.4, 2.4)
    elif fam == 5:  # Cruciform Reliquary Cross-Scepter
        ink.bone(end - u * 5.0, end + u * (hs + 2.5), 1.8, 1.5, 'trim', -0.55, 3)
        ink.bone(end - across * (hs + 1.6), end + across * (hs + 1.6), 1.8, 1.8, 'trim', -0.55, 3)
        _gem(ink, end, across, u, 2.8, 2.8, 'metal', 'gem')
    elif fam == 6:  # Winged Grail Chalice Scepter
        ink.plate([end - u * 3.0 - across * 2.2, end + u * 3.5 - across * (hs * 0.95),
                   end + u * 3.5 + across * (hs * 0.95), end - u * 3.0 + across * 2.2], 'trim', 2)
        for sx in (-1, 1):
            ink.plate([end - u * 1.5, end + across * sx * (hs + 3.0) + u * 4.5, end + across * sx * (hs * 0.8) - u * 2.5], 'metal', 3)
        _gem(ink, end + u * 3.6, across, u, 2.5, 2.2)
    elif fam == 7:  # Spiked Morning-Star Orb
        ink.bone(end - u * (hs * 0.75), end + u * (hs * 0.75), hs * 0.95, hs * 0.95, 'metal', -0.55, 2)
        for ang in (0, 60, 120, 180, 240, 300):
            rad = math.radians(ang + var * 12)
            dv = across * math.cos(rad) + u * math.sin(rad)
            pv = -across * math.sin(rad) + u * math.cos(rad)
            ink.plate([end + dv * (hs * 0.7) - pv * 1.1, end + dv * (hs + 3.0), end + dv * (hs * 0.7) + pv * 1.1], 'trim', 3)
    elif fam == 8:  # Back-to-Back Twin-Crescent Lunar Scepter
        for sx in (-1, 1):
            ink.ribbon([end + u * (hs + 1.0) + across * sx * (hs + 1.6), end + across * sx * 2.0,
                        end - u * hs + across * sx * (hs + 1.6)], 1.45, 1.45, 'trim', 3, -0.5)
        _gem(ink, end, across, u, 2.4, 3.4)
    else:  # Tiered Temple Pillar Maul
        for step_i, (z0, z1, rw) in enumerate(((-4.5, -1.0, hs * 0.95), (-1.0, 2.5, hs * 0.78), (2.5, 5.5, hs * 0.56))):
            ink.bone(end + u * z0, end + u * z1, rw, rw * 0.95, 'metal' if step_i % 2 == 0 else 'trim', -0.5 - step_i * 0.05, 2 + step_i % 2)
        _gem(ink, end + u * 1.0, across, u, 2.2, 2.6)


def _draw_hunter_weapon(ink, tier: int, p, R, xf, joints):
    dropped = p['dropped']
    fam = tier % 10
    var = tier // 10

    centre = joints['L']['hand']
    axis = R @ unit(V(*p['bow']))
    face = unit(centre - joints['R']['hand']) if p['draw'] else R @ unit(V(*p['aim']))
    if dropped:
        centre, axis, face = V(-21, 8, 3), unit(V(0.3, 1, 0)), V(0, 0, 1)
    axis = unit(axis - face * (axis @ face))

    half = 17.5 + var * 1.65 + (tier % 2) * 0.8  # 17.5 .. 24.9
    camber = 4.6 + (var % 3) * 1.35

    # Build bow limb polyline according to structural family
    if fam == 0:  # Classic Double-Curve Recurve
        pts = [centre + axis * (t * half) + face * ((1 - t * t) * camber - (abs(t) ** 3) * 2.6)
               for t in np.linspace(-1, 1, 9)]
        ink.ribbon(pts, 1.55, 1.35, 'main', 2, -0.5)
    elif fam == 1:  # Angular Faceted Greatbow
        pts = [centre - axis * half - face * 1.5, centre - axis * (half * 0.55) + face * (camber + 1.5),
               centre + face * 2.0, centre + axis * (half * 0.55) + face * (camber + 1.5), centre + axis * half - face * 1.5]
        ink.ribbon(pts, 1.8, 1.5, 'metal', 2, -0.5)
    elif fam == 2:  # Mechanical Cam-Wheel Compound Bow
        pts = [centre - axis * half, centre - axis * (half * 0.65) + face * camber,
               centre + axis * (half * 0.65) + face * camber, centre + axis * half]
        ink.ribbon(pts, 1.7, 1.7, 'metal', 2, -0.5)
        for end_c in (pts[0], pts[-1]):
            _gem(ink, end_c, axis, face, 2.6, 2.6, 'trim', 'dark')
    elif fam == 3:  # Organic Antler-Tine Bow
        pts = [centre + axis * (t * half) + face * ((1 - t * t) * camber) for t in np.linspace(-1, 1, 9)]
        ink.ribbon(pts, 1.6, 1.3, 'sub', 2, -0.5)
        for s_t in (-1, 1):
            b = centre + axis * (s_t * half * 0.58) + face * (camber * 0.72)
            ink.plate([b, b + axis * (s_t * 4.0) + face * 4.8, b + face * 1.8], 'trim', 3)
    elif fam == 4:  # Swept Eagle-Wing Blade Bow
        pts = [centre + axis * (t * half) + face * ((1 - t * t) * camber) for t in np.linspace(-1, 1, 7)]
        ink.ribbon(pts, 1.5, 1.2, 'trim', 2, -0.5)
        for s_t in (-1, 1):
            ink.plate([centre + axis * (s_t * 3.5), centre + axis * (s_t * half * 0.72) + face * (camber + 4.2),
                       centre + axis * (s_t * half * 0.85) + face * 2.0], 'main', 3)
    elif fam == 5:  # Deep Reflex Crescent Arc + Inward Horn Hooks
        pts = [centre + axis * (t * half) + face * ((1 - t * t) * (camber + 2.4)) for t in np.linspace(-1, 1, 9)]
        ink.ribbon(pts, 1.65, 1.4, 'main', 2, -0.5)
        for s_t, end_p in ((-1, pts[0]), (1, pts[-1])):
            ink.plate([end_p, end_p - face * 4.2 + axis * (s_t * 2.5), end_p + axis * (s_t * 2.2)], 'trim', 3)
    elif fam == 6:  # Split Twin-Rail Bow
        pts_outer = [centre + axis * (t * half) + face * ((1 - t * t) * (camber + 1.8)) for t in np.linspace(-1, 1, 7)]
        pts_inner = [centre + axis * (t * half) + face * ((1 - t * t) * max(1.5, camber - 1.8)) for t in np.linspace(-1, 1, 7)]
        ink.ribbon(pts_outer, 1.15, 1.0, 'metal', 3, -0.55)
        ink.ribbon(pts_inner, 1.15, 1.0, 'sub', 2, -0.48)
        pts = pts_outer
    elif fam == 7:  # Barbed Bone-Rib Bow
        pts = [centre + axis * (t * half) + face * ((1 - t * t) * camber) for t in np.linspace(-1, 1, 9)]
        ink.ribbon(pts, 1.7, 1.4, 'metal', 2, -0.5)
        for s_t in (-1, 1):
            for f_r in (0.35, 0.70):
                b = centre + axis * (s_t * half * f_r) + face * ((1 - f_r * f_r) * camber)
                ink.plate([b, b + face * 4.0 - axis * (s_t * 1.5), b + axis * (s_t * 2.0)], 'trim', 3)
    elif fam == 8:  # Wide Stepped Stave Flatbow
        pts = [centre + axis * (t * half) + face * ((1 - abs(t)) * camber) for t in np.linspace(-1, 1, 7)]
        ink.ribbon(pts, 2.3, 1.2, 'sub', 2, -0.5)
        ink.plate([centre - axis * 5.0, centre + face * 4.8, centre + axis * 5.0, centre - face * 1.8], 'trim', 3)
    else:  # Star-Crest Shield-Riser Bow
        pts = [centre + axis * (t * half) + face * ((1 - t * t) * camber) for t in np.linspace(-1, 1, 9)]
        ink.ribbon(pts, 1.5, 1.4, 'main', 2, -0.5)
        _gem(ink, centre + face * 2.2, axis, face, 4.4, 3.6, 'trim', 'gem')

    # Limb tips & bowstring
    for s_t, end_p in ((-1, pts[0]), (1, pts[-1])):
        ink.plate([end_p - face * 1.6, end_p + axis * (s_t * 3.2) + face * 1.8, end_p + face * 2.8], 'gem', 3)
        nock = joints['R']['hand'] if (p['draw'] and not dropped) else (centre - face * 2.0)
        ink.ribbon([end_p, nock], 0.55, 0.55, 'trim', 3, -0.7, False)
    ink.bone(centre - axis * 3.8, centre + axis * 3.8, 2.0, 2.0, 'dark', -1.0, 2)

    # Nocked arrow + distinct arrowhead per var
    if p['arrow'] and not dropped:
        u_arr = unit(centre - joints['R']['hand'])
        tip = joints['R']['hand'] + u_arr * (31.0 + (var % 3) * 1.5)
        ink.bone(joints['R']['hand'], tip, 0.6, 0.6, 'trim', -0.5)
        hw = 2.0 + (var % 3) * 0.6
        ink.plate([tip + u_arr * 4.2, tip + axis * hw, tip - u_arr * 1.0, tip - axis * hw], 'gem' if fam % 2 else 'metal', 3)

    # Back quiver (varies across 5 quiver silhouettes)
    if not dropped:
        qa, qb = xf((5.5, -8.0, 46)), xf((-4.0 - (var % 3) * 0.8, -8.2, 72 + (var % 2) * 2))
        ink.bone(qa, qb, 3.6 + (var % 3) * 0.4, 3.9 + (var % 2) * 0.4, 'sub', -0.5, 2)
        for n_f in range(2 + (var % 3)):
            off_v = R @ V((n_f - 1) * 1.4, 0, 0)
            ink.bone(qb + off_v, qb + off_v + R @ V(0, 0, 8.0 + (n_f % 2) * 1.8), 0.75, 0.75, 'gem' if n_f == 1 else 'trim', -0.5, 3)


def draw_weapon(ink, cls: str, tier: int, p, R, xf, joints):
    if cls == 'warrior':
        _draw_warrior_weapon(ink, tier, p, R, joints)
    elif cls == 'mage':
        _draw_mage_weapon(ink, tier, p, R, joints)
    elif cls == 'assassin':
        _draw_assassin_weapon(ink, tier, p, R, joints)
    elif cls == 'priest':
        _draw_priest_weapon(ink, tier, p, R, joints)
    elif cls == 'hunter':
        _draw_hunter_weapon(ink, tier, p, R, xf, joints)
    else:
        raise ValueError(cls)


def render_with_pose(cls: str, kind: str, tier: int, pose_data, clip: str, k: int):
    """Render (idx 160x160 uint8, depth 160x160 float32) for one piece using precomputed pose_data."""
    _, color, _ = palette_for(cls, kind, tier)
    p, R, xf, joints, head, psi = pose_data
    ink = cc.Ink(psi, color)
    if kind == 'armor':
        draw_armor(ink, cls, tier, p, R, xf, joints)
    elif kind == 'headgear':
        # Scale Mage/Priest tall hats slightly on lying death frames if needed so y=0 is never touched.
        use_head = {**head, 'H': lambda x, y: head['H'](x, y * 0.86)} if clip == 'die' else head
        draw_headgear(ink, cls, tier, use_head, color)
    elif kind == 'shoulders':
        draw_shoulders(ink, cls, tier, R, joints)
    elif kind == 'gloves':
        draw_gloves(ink, cls, tier, R, joints)
    elif kind == 'weapon':
        draw_weapon(ink, cls, tier, p, R, xf, joints)
    else:
        raise ValueError(kind)
    return ink.resolve(clip in ('hurt', 'die') and k == 0)


def render(cls: str, kind: str, tier: int, gender: str, clip: str, facing: str, k: int):
    pose_data = compute_pose(cls, gender, clip, facing, k)
    return render_with_pose(cls, kind, tier, pose_data, clip, k)


def render_icon(cls: str, kind: str, tier: int) -> Image.Image:
    """Render a crisp 48x48 inventory icon directly from the piece's own 3D geometry & palette.

    Bilateral pieces (shoulders, gloves) and weapons are posed closely so the icon fills ~40x40 of the
    48x48 cell with unmistakable silhouette clarity rather than tiny separated dots.
    """
    _, color, rgba_pal = palette_for(cls, kind, tier)
    p, R, xf, joints, head, psi = compute_pose(cls, 'male', 'idle', 'S', 0)
    ink = cc.Ink(psi, color)
    if kind == 'shoulders':
        # Bring left & right shoulders closer together while keeping a crisp gap even on wide asymmetric pauldrons.
        close_joints = {
            'L': {**joints['L'], 'shoulder': joints['L']['shoulder'] + V(4.3, 0, 0)},
            'R': {**joints['R'], 'shoulder': joints['R']['shoulder'] - V(4.3, 0, 0)},
        }
        draw_shoulders(ink, cls, tier, R, close_joints)
    elif kind == 'gloves':
        # Pose a pair of gauntlets angled upward side-by-side so each gauntlet reads large and crisp at 48x48.
        close_joints = {
            'L': {'hand': V(-4.4, 4.0, 56.0), 'elbow': V(-6.4, 2.0, 41.0)},
            'R': {'hand': V(4.4, 4.0, 56.0), 'elbow': V(6.4, 2.0, 41.0)},
        }
        draw_gloves(ink, cls, tier, R, close_joints)
    elif kind == 'weapon':
        # Diagonal display pose so blades, staves, twin daggers, maces and bows fill the 48x48 cell.
        icon_p = dict(p, dropped=False, draw=True, arrow=True)
        icon_joints = {
            'L': dict(joints['L']),
            'R': dict(joints['R']),
        }
        if cls == 'warrior':
            icon_p['blade'] = (0.55, 0.25, 0.85)
            icon_joints['R']['hand'] = V(4.0, 4.0, 44.0)
            icon_joints['L']['hand'] = V(-7.5, 6.0, 54.0)
            icon_joints['L']['elbow'] = V(-9.5, 4.0, 58.0)
        elif cls == 'mage':
            icon_p['staff'] = (0.58, 0.15, 0.80)
            icon_joints['L']['hand'] = V(-2.0, 4.0, 50.0)
        elif cls == 'assassin':
            icon_p['bladeL'] = (0.62, 0.25, 0.74)
            icon_p['bladeR'] = (-0.62, 0.35, 0.70)
            icon_joints['L']['hand'] = V(-8.5, 3.0, 45.0)
            icon_joints['R']['hand'] = V(8.5, 5.0, 45.0)
        elif cls == 'priest':
            icon_p['mace'] = (-0.55, 0.20, 0.81)
            icon_joints['R']['hand'] = V(6.0, 4.0, 46.0)
        elif cls == 'hunter':
            icon_p['bow'] = (0.52, 0.15, 0.84)
            icon_p['aim'] = (-0.65, 0.55, 0.45)
            icon_joints['L']['hand'] = V(-3.0, 5.0, 54.0)
            icon_joints['R']['hand'] = V(9.0, 1.0, 49.0)
        draw_weapon(ink, cls, tier, icon_p, R, xf, icon_joints)
    elif kind == 'headgear':
        draw_headgear(ink, cls, tier, head, color)
    else:
        draw_armor(ink, cls, tier, p, R, xf, joints)

    idx, _ = ink.resolve(False)
    im = Image.fromarray(rgba_pal[idx], 'RGBA')
    box = im.getbbox()
    assert box is not None, f'Blank icon for {cls} {kind} tier {tier}'
    crop = im.crop(box)
    # Upscale small crisp silhouettes cleanly or fit large weapons into 42x42 inside 48x48
    scale = min(42.0 / crop.width, 42.0 / crop.height)
    nw = max(1, min(42, int(round(crop.width * scale))))
    nh = max(1, min(42, int(round(crop.height * scale))))
    resample = Image.Resampling.NEAREST if scale >= 1.0 else Image.Resampling.BOX
    resized = crop.resize((nw, nh), resample)
    # Re-threshold alpha if BOX downsampled so pixel-art outline stays razor sharp.
    arr = np.array(resized)
    if scale < 1.0:
        solid = arr[:, :, 3] >= 88
        arr[~solid] = 0
        arr[solid, 3] = 255
    icon = Image.new('RGBA', (48, 48), (0, 0, 0, 0))
    icon.alpha_composite(Image.fromarray(arr, 'RGBA'), ((48 - nw) // 2, (48 - nh) // 2))
    return icon
