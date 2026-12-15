"""Bespoke 3D cel-shaded cloak geometry and palettes for the 50-cloak expansion (levels 1-99).

Every single cloak (tier 0..49, variant bespoke_cloak_01..50, item cloak_bespoke_01..50) has:
  1. A unique (cut_fam, collar_fam) 3D silhouette pair (10 distinct cloth cuts x 5 upper nape/collar/mantle
     constructions = 50 unique 1-of-1 architectural forms), further differentiated by 7 back motifs,
     6 front throat clasps, and distinct length/flare proportions.
  2. A unique hand-curated 6-material 4-tone cel palette (cloth, lining, trim, accent, metal, gem) — no CSS tint reuse.
  3. Full pose-fitted 3D cloth simulation across all 10 class/gender rigs (idle, walk, attack, hurt, die +
     Human stiff-fall and Mothkin/Tidekin flat-fall death atlases), with interpolated camera depth and
     back-facing outer pull so armour never pokes through from behind.
  4. A dedicated 3/4 theatrical 48x48 inventory icon rendered directly from its own 3D geometry and palette.
"""
import colorsys
import importlib
import math
import numpy as np
from PIL import Image, ImageDraw
import cel_common as cc
from cel_common import V, unit

CLASSES = ('warrior', 'mage', 'assassin', 'priest', 'hunter')
META = {'warrior': 'warrior_layered', 'mage': 'mage', 'assassin': 'assassin', 'priest': 'priest', 'hunter': 'hunter'}
MODULES = {
    'warrior': 'make_warrior_cel_sprites',
    'mage': 'make_mage_cel_sprites',
    'assassin': 'make_assassin_cel_sprites',
    'priest': 'make_priest_sprites',
    'hunter': 'make_hunter_cel_sprites',
}

# 50 distinct required levels spanning 1..99 across all four ordinary drop rarities:
# 8 common (gray), 12 uncommon (green), 16 rare (blue), 14 epic (purple).
# All epics in 1..60 sit strictly on multiples of 10 (10, 20, 30, 40, 50, 60) to preserve all drop-pool invariants.
TIERS = [
    # Decade 0 (1..9)
    (1, 'common'), (3, 'uncommon'), (5, 'rare'), (7, 'common'), (9, 'rare'),
    # Decade 1 (10..18)
    (10, 'epic'), (12, 'common'), (14, 'rare'), (16, 'uncommon'), (18, 'rare'),
    # Decade 2 (20..28)
    (20, 'epic'), (22, 'common'), (24, 'rare'), (26, 'uncommon'), (28, 'rare'),
    # Decade 3 (30..38)
    (30, 'epic'), (32, 'common'), (34, 'rare'), (36, 'uncommon'), (38, 'rare'),
    # Decade 4 (40..48)
    (40, 'epic'), (42, 'common'), (44, 'rare'), (46, 'uncommon'), (48, 'rare'),
    # Decade 5 (50..58)
    (50, 'epic'), (52, 'common'), (54, 'rare'), (56, 'uncommon'), (58, 'rare'),
    # Decade 6 (60..68)
    (60, 'epic'), (62, 'common'), (64, 'uncommon'), (66, 'epic'), (68, 'rare'),
    # Decade 7 (70..78)
    (70, 'epic'), (72, 'uncommon'), (74, 'rare'), (76, 'epic'), (78, 'uncommon'),
    # Decade 8 (80..88)
    (80, 'epic'), (82, 'uncommon'), (84, 'rare'), (86, 'epic'), (88, 'uncommon'),
    # Decade 9 (90..99)
    (90, 'epic'), (92, 'uncommon'), (94, 'rare'), (97, 'epic'), (99, 'epic'),
]
assert len(TIERS) == 50
assert len({lv for lv, _ in TIERS}) == 50

# 50 hand-curated colour themes:
# (cloth_h, cloth_s, cloth_l0, cloth_l1, lining_h, trim_h, accent_h, metal_h, metal_s, gem_h)
CLOAK_COLOR_THEMES = [
    # 01-05 (L1..9)
    (28, 0.30, 0.16, 0.54, 18, 42, 95, 35, 0.12, 145),     # 01 Roughspun russet wool & moss stitch
    (118, 0.42, 0.15, 0.56, 38, 46, 84, 42, 0.24, 165),    # 02 Alder-leaf hunter green & brass
    (204, 0.62, 0.18, 0.64, 22, 45, 190, 210, 0.16, 38),   # 03 Saltbreeze cerulean & warm gold
    (215, 0.16, 0.18, 0.52, 30, 28, 200, 215, 0.08, 210),  # 04 Hearth-ash slate wool & iron
    (348, 0.64, 0.17, 0.60, 40, 44, 16, 44, 0.36, 188),    # 05 Clover-rose crimson & gilt bronze
    # 06-10 (L10..18)
    (12, 0.76, 0.14, 0.58, 35, 46, 28, 22, 0.22, 48),      # 06 Cindercrest magma-red & ember gold (epic)
    (24, 0.18, 0.13, 0.46, 14, 34, 40, 200, 0.08, 22),     # 07 Basalt soot-grey & copper
    (332, 0.58, 0.18, 0.62, 255, 42, 350, 38, 0.28, 196),  # 08 Scorch-garnet & sky-topaz
    (192, 0.48, 0.24, 0.76, 224, 205, 176, 208, 0.18, 195),# 09 Rimeveil pale frost-blue & silver
    (226, 0.68, 0.16, 0.62, 188, 200, 48, 214, 0.20, 182), # 10 Hoarfrost midnight cobalt & ice-cyan
    # 11-15 (L20..28)
    (272, 0.66, 0.15, 0.60, 152, 46, 292, 48, 0.42, 156),  # 11 Gloamwoven twilight violet & bog-emerald (epic)
    (78, 0.28, 0.14, 0.48, 32, 40, 102, 34, 0.16, 86),     # 12 Peat-moss olive & bog-iron
    (242, 0.58, 0.18, 0.64, 38, 44, 212, 45, 0.38, 12),    # 13 Skaldic royal indigo & ruby
    (166, 0.52, 0.15, 0.58, 280, 180, 145, 195, 0.14, 168),# 14 Cryptward verdigris & spectral jade
    (138, 0.56, 0.16, 0.60, 320, 42, 98, 40, 0.30, 324),   # 15 Wyrdroot forest-jade & briar-rose
    # 16-20 (L30..38)
    (298, 0.72, 0.16, 0.64, 44, 50, 192, 48, 0.46, 190),   # 16 Bifrost-orchid & rainbow-cyan (epic)
    (36, 0.26, 0.17, 0.52, 18, 32, 65, 30, 0.12, 118),     # 17 Gallowsbark weathered oak & bronze
    (198, 0.76, 0.20, 0.70, 48, 46, 224, 46, 0.38, 52),    # 18 Skybridge azure & sun-gold
    (156, 0.62, 0.17, 0.62, 210, 40, 178, 190, 0.22, 34),  # 19 Brinewrought sea-kelp & coral
    (258, 0.62, 0.17, 0.63, 336, 48, 282, 220, 0.18, 340), # 20 Deep-current amethyst & pearl-pink
    # 21-25 (L40..48)
    (178, 0.58, 0.26, 0.80, 318, 46, 198, 44, 0.34, 322),  # 21 Motherpearl seafoam-nacre & rose-pearl (epic)
    (52, 0.22, 0.20, 0.55, 210, 38, 34, 210, 0.10, 196),   # 22 Drift-linen sand-grey & pewter
    (216, 0.74, 0.14, 0.58, 174, 192, 248, 206, 0.22, 172),# 23 Tidecaller abyssal navy & bioluminescent teal
    (284, 0.74, 0.12, 0.56, 196, 265, 316, 240, 0.24, 186),# 24 Voidglass astral plum & star-cyan
    (38, 0.72, 0.22, 0.70, 214, 48, 18, 44, 0.44, 212),    # 25 Mirageforged desert-saffron & lapis
    # 26-30 (L50..58)
    (44, 0.80, 0.20, 0.74, 354, 50, 24, 46, 0.50, 356),    # 26 Sunprism radiant gold & ruby-sun (epic)
    (20, 0.24, 0.16, 0.50, 42, 38, 28, 36, 0.24, 174),     # 27 Clockwork umber & tarnished brass
    (314, 0.64, 0.17, 0.62, 46, 44, 286, 42, 0.36, 168),   # 28 Pendulum mulberry & emerald
    (132, 0.68, 0.16, 0.64, 276, 158, 96, 170, 0.24, 286), # 29 Sporelit luminous lime-moss & violet
    (186, 0.70, 0.18, 0.68, 86, 164, 208, 198, 0.20, 92),  # 30 Dewlumen cyan-mist & chartreuse
    # 31-35 (L60..68)
    (232, 0.44, 0.24, 0.78, 258, 46, 210, 220, 0.16, 236), # 31 Silvercourt moon-silver & sapphire (epic)
    (196, 0.20, 0.19, 0.54, 218, 204, 180, 210, 0.10, 192),# 32 Storm-shale grey & sea-iron
    (170, 0.64, 0.17, 0.64, 46, 188, 148, 202, 0.22, 54),  # 33 Breakercrest surf-turquoise & lightning-gold
    (356, 0.78, 0.16, 0.62, 46, 48, 22, 46, 0.48, 198),    # 34 Goldenvale cardinal-velvet & sovereign gold (epic)
    (64, 0.58, 0.20, 0.66, 26, 44, 88, 42, 0.38, 14),      # 35 Hearthwheat harvest-chartreuse & russet
    # 36-40 (L70..78)
    (326, 0.78, 0.18, 0.68, 184, 48, 346, 46, 0.46, 180),  # 36 Silkparade festival-magenta & turquoise (epic)
    (14, 0.66, 0.19, 0.64, 52, 44, 342, 40, 0.34, 162),    # 37 Festival vermilion-coral & jade
    (104, 0.62, 0.15, 0.58, 42, 76, 134, 46, 0.32, 332),   # 38 Tanglebough canopy-green & orchid
    (288, 0.76, 0.15, 0.62, 118, 318, 264, 310, 0.26, 114),# 39 Orchidfang venomous purple & jungle-lime (epic)
    (22, 0.52, 0.15, 0.56, 136, 42, 48, 34, 0.28, 140),    # 40 Heartbark mahogany & life-emerald
    # 41-45 (L80..88)
    (34, 0.84, 0.18, 0.68, 222, 48, 16, 46, 0.48, 220),    # 41 Ambervein glowing amber & deep lapis (epic)
    (220, 0.78, 0.16, 0.64, 42, 46, 196, 44, 0.42, 46),    # 42 Lapissand ultramarine & desert-gold
    (264, 0.56, 0.20, 0.66, 38, 48, 238, 46, 0.40, 174),   # 43 Dunesovereign royal-lavender & turquoise
    (194, 0.82, 0.22, 0.76, 286, 172, 216, 204, 0.24, 294),# 44 Frostwake aurora-ice & Borealis-violet (epic)
    (160, 0.50, 0.22, 0.70, 214, 186, 138, 205, 0.16, 218),# 45 Glacierbell pale celadon-ice & cobalt
    # 46-50 (L90..99)
    (250, 0.70, 0.13, 0.58, 50, 48, 206, 216, 0.22, 54),   # 46 Cairncrest thunderhead-indigo & lightning (epic)
    (208, 0.34, 0.26, 0.78, 20, 214, 192, 212, 0.16, 12),  # 47 Avalanche snow-white & blood-garnet
    (6, 0.68, 0.15, 0.58, 208, 42, 28, 36, 0.34, 202),     # 48 Condorpeak high-ridge maroon & sky-sapphire
    (146, 0.72, 0.15, 0.64, 44, 48, 182, 48, 0.48, 46),    # 49 Yearwheel evergreen-emerald & solstice-gold (epic)
    (42, 0.42, 0.28, 0.86, 352, 48, 18, 48, 0.54, 354),    # 50 Valhallan sovereign ivory-gold & crimson (epic)
]
assert len(CLOAK_COLOR_THEMES) == 50

_PALETTE_CACHE: dict[int, tuple[list[str], dict[str, list[int]], np.ndarray]] = {}


def variant_of(tier: int) -> str:
    return f'bespoke_cloak_{tier + 1:02d}'


def item_id_of(tier: int) -> str:
    return f'cloak_bespoke_{tier + 1:02d}'


def _hls_hex(h_deg: float, l: float, s: float, used: set[str]) -> str:
    h = (h_deg % 360.0) / 360.0
    l = max(0.07, min(0.93, l))
    s = max(0.05, min(0.96, s))
    r, g, b = colorsys.hls_to_rgb(h, l, s)
    ri, gi, bi = int(round(r * 255)), int(round(g * 255)), int(round(b * 255))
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


def palette_for(tier: int):
    """Unique 6-material 4-tone cel palette for cloak tier 0..49."""
    if tier in _PALETTE_CACHE:
        return _PALETTE_CACHE[tier]
    used = {'#000000', '#18182a', '#ffffff'}
    ch, cs, cl0, cl1, lh, th, ah, mh, ms, gh = CLOAK_COLOR_THEMES[tier]
    _, rarity = TIERS[tier]
    rar_boost = {'common': -0.04, 'uncommon': 0.0, 'rare': 0.04, 'epic': 0.08}[rarity]
    mats = {
        'cloth': _ramp(ch, max(0.12, min(0.90, cs + rar_boost)), cl0, cl1, -11.0, used),
        'lining': _ramp(lh, max(0.20, min(0.84, cs * 0.85 + 0.12)), 0.15, 0.62 + rar_boost * 0.5, 10.0, used),
        'trim': _ramp(th, max(0.32, min(0.90, 0.48 + rar_boost * 1.5)), 0.22, 0.82, 8.0, used),
        'accent': _ramp(ah, max(0.28, min(0.88, cs * 0.9 + 0.10)), 0.18, 0.70, -9.0, used),
        'metal': _ramp(mh, ms, 0.20, 0.84, -5.0, used),
        'gem': _ramp(gh, 0.84, 0.26, 0.90, -14.0, used),
    }
    pal_hex, color = cc.palette_of(mats)
    rgba = np.array(
        [[int(h[i:i + 2], 16) for i in (1, 3, 5)] + [255 if n else 0] for n, h in enumerate(pal_hex)],
        np.uint8,
    )
    _PALETTE_CACHE[tier] = (pal_hex, color, rgba)
    return _PALETTE_CACHE[tier]


def compute_pose(cls: str, gender: str, clip: str, facing: str, k: int, die_override=None):
    """Compute (module, p, R, xf, joints, head, psi, n_frames) once per frame."""
    cc.FEMALE = gender == 'female'
    cc.SHOULDER_X, cc.HIP_X = (7.2, 4.7) if cc.FEMALE else (8.0, 4.2)
    module = importlib.import_module(MODULES[cls])
    n_frames = module.CLIPS[clip][1]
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
    return module, p, R, xf, joints, head, psi, n_frames


_SQRT3_HALF = math.sqrt(3.0) * 0.5
_GRID_YY, _GRID_XX = (np.mgrid[0:cc.FH * cc.SS, 0:cc.FW * cc.SS] / float(cc.SS)).astype(np.float32)


class _OuterBias:
    __slots__ = ('v', 'extra_near', 'const_off')

    def __init__(self, v: float, extra_near: float, const_off: float = 0.0):
        self.v = v
        self.extra_near = extra_near
        self.const_off = const_off

    def __sub__(self, other: float):
        return _OuterBias(self.v, self.extra_near, self.const_off - float(other))


class _MeshRecorder:
    def __init__(self, length: float):
        self.length = length
        self.front_only = False
        self.polys = []


class _FastCanvas:
    """Reusable zero-allocation 320x320 supersampled cel rasterizer."""
    def __init__(self):
        h, w = cc.FH * cc.SS, cc.FW * cc.SS
        self.index = np.zeros((h, w), np.uint8)
        self.z = np.full((h, w), np.inf, np.float32)
        self.scratch = np.zeros((h, w), np.uint8)
        self.im = Image.frombuffer('L', (w, h), self.scratch, 'raw', 'L', 0, 1)
        self.im.readonly = 0
        self.draw = ImageDraw.Draw(self.im)


_CANVAS = _FastCanvas()
_MESH_CACHE: dict[tuple[int, str, int], '_CompiledMesh'] = {}


class _CompiledMesh:
    """Pre-packed body-local polygon mesh for instant vectorized world+camera projection."""
    def __init__(self, recorder: _MeshRecorder):
        vert_chunks = []
        offsets = []
        colors = []
        outlines = []
        has_outer = []
        outer_axes = []
        outer_scales = []
        const_biases = []
        front_only = []
        cur = 0
        for pts, bias_spec, col_idx, outline, is_front in recorder.polys:
            arr = np.asarray(pts, dtype=np.float64)
            n = len(arr)
            vert_chunks.append(arr)
            offsets.append((cur, cur + n))
            cur += n
            colors.append(int(col_idx))
            outlines.append(bool(outline))
            front_only.append(bool(is_front))
            if isinstance(bias_spec, _OuterBias):
                has_outer.append(True)
                outer_axes.append((0.0, 0.0, 69.0 - (recorder.length + 1.0) * bias_spec.v))
                outer_scales.append(7.2 + 11.2 * bias_spec.v + bias_spec.extra_near)
                const_biases.append(bias_spec.const_off)
            else:
                has_outer.append(False)
                outer_axes.append((0.0, 0.0, 0.0))
                outer_scales.append(0.0)
                const_biases.append(float(bias_spec))
        self.local_verts = np.vstack(vert_chunks)
        self.local_axes = np.asarray(outer_axes, dtype=np.float64)
        self.has_outer = np.asarray(has_outer, dtype=bool)
        self.outer_scales = np.asarray(outer_scales, dtype=np.float64)
        self.const_biases = np.asarray(const_biases, dtype=np.float64)
        self.offsets = offsets
        self.colors = colors
        self.outlines = outlines
        self.front_only = front_only

    def render(self, psi: float, xf, dying: bool, flash: bool):
        origin = np.asarray(xf((0.0, 0.0, 0.0)), dtype=np.float64)
        basis = np.column_stack([
            np.asarray(xf((1.0, 0.0, 0.0)), dtype=np.float64) - origin,
            np.asarray(xf((0.0, 1.0, 0.0)), dtype=np.float64) - origin,
            np.asarray(xf((0.0, 0.0, 1.0)), dtype=np.float64) - origin,
        ])
        world_verts = self.local_verts @ basis.T + origin
        world_axes = self.local_axes @ basis.T + origin
        if dying:
            np.maximum(world_verts[:, 2], 1.5, out=world_verts[:, 2])
            np.maximum(world_axes[:, 2], 1.5, out=world_axes[:, 2])

        turn = cc.rig.rotz(psi)
        fwd_cam = turn @ basis[:, 1]
        chest_away = (not dying) and ((fwd_cam[1] * _SQRT3_HALF - fwd_cam[2] * 0.5) > 0.25)
        tv = world_verts @ turn.T
        sx = cc.AX + tv[:, 0] * cc.PX
        sy = cc.AY - (tv[:, 1] * 0.5 + tv[:, 2] * _SQRT3_HALF) * cc.PX
        sz = tv[:, 1] * _SQRT3_HALF - tv[:, 2] * 0.5

        ta = world_axes @ turn.T
        az = ta[:, 1] * _SQRT3_HALF - ta[:, 2] * 0.5

        cv = _CANVAS
        cv.index.fill(0)
        cv.z.fill(np.inf)
        ss = cc.SS
        fw_ss, fh_ss = cc.FW * ss, cc.FH * ss
        draw = cv.draw
        scratch = cv.scratch
        z_buf = cv.z
        idx_buf = cv.index

        for pi, (i0, i1) in enumerate(self.offsets):
            if chest_away and self.front_only[pi]:
                continue
            px = sx[i0:i1]
            py = sy[i0:i1]
            pz = sz[i0:i1]
            x0 = max(0, int(math.floor(float(px.min()) - 1.5)) * ss)
            y0 = max(0, int(math.floor(float(py.min()) - 1.5)) * ss)
            x1 = min(fw_ss, int(math.ceil(float(px.max()) + 2.0)) * ss)
            y1 = min(fh_ss, int(math.ceil(float(py.max()) + 2.0)) * ss)
            if x0 >= x1 or y0 >= y1:
                continue

            bias = self.const_biases[pi]
            if self.has_outer[pi]:
                centre_w = world_verts[i0:i1].mean(axis=0)
                away = centre_w - world_axes[pi]
                reach = float(math.sqrt(away[0] * away[0] + away[1] * away[1] + away[2] * away[2]))
                if reach >= 1e-6:
                    cz_mean = float(pz.mean())
                    facing = (float(az[pi]) - cz_mean) / reach
                    clamped = max(0.0, min(1.0, facing * 1.65))
                    bias -= self.outer_scales[pi] * clamped

            scratch[y0:y1, x0:x1] = 0
            q = [(float(x) * ss, float(y) * ss) for x, y in zip(px, py)]
            draw.polygon(q, fill=self.colors[pi])
            if self.outlines[pi]:
                draw.line(q + q[:1], fill=1, width=ss, joint='curve')
            sub_idx = scratch[y0:y1, x0:x1]

            # Exact closed-form 2D least-squares plane slope (identical to np.linalg.lstsq without SVD)
            cx = float(px.mean())
            cy = float(py.mean())
            cz = float(pz.mean())
            dx = px - cx
            dy = py - cy
            dz = pz - cz
            sxx = float(dx @ dx)
            syy = float(dy @ dy)
            sxy = float(dx @ dy)
            det = sxx * syy - sxy * sxy
            if det > 1e-10:
                sdxz = float(dx @ dz)
                sdyz = float(dy @ dz)
                gx = (syy * sdxz - sxy * sdyz) / det
                gy = (sxx * sdyz - sxy * sdxz) / det
                gnorm = math.hypot(gx, gy)
            else:
                gx = gy = gnorm = 0.0

            if gnorm < 1e-6:
                dep = np.float32(cz + bias)
                cur_z = z_buf[y0:y1, x0:x1]
                take = (sub_idx > 0) & (dep <= cur_z + np.float32(0.001))
                cur_z[take] = dep
                idx_buf[y0:y1, x0:x1][take] = sub_idx[take]
            else:
                ax_x, ax_y = gx / gnorm, gy / gnorm
                s0 = cz - gx * cx - gy * cy
                along = px * ax_x + py * ax_y
                c_along = cx * ax_x + cy * ax_y
                d_min = float(along.min()) - c_along
                d_max = float(along.max()) - c_along
                a0, a1 = cx + ax_x * d_min, cy + ax_y * d_min
                b0, b1 = cx + ax_x * d_max, cy + ax_y * d_max
                za = np.float32(s0 + a0 * gx + a1 * gy)
                zb = np.float32(s0 + b0 * gx + b1 * gy)
                dv0, dv1 = np.float32(b0 - a0), np.float32(b1 - a1)
                denom = np.float32(max(float(dv0 * dv0 + dv1 * dv1), 0.01))
                xx = _GRID_XX[y0:y1, x0:x1]
                yy = _GRID_YY[y0:y1, x0:x1]
                t = np.clip(((xx - np.float32(a0)) * dv0 + (yy - np.float32(a1)) * dv1) / denom, 0.0, 1.0)
                dep = za + (zb - za) * t + np.float32(bias)
                cur_z = z_buf[y0:y1, x0:x1]
                take = (sub_idx > 0) & (dep <= cur_z + np.float32(0.001))
                cur_z[take] = dep[take]
                idx_buf[y0:y1, x0:x1][take] = sub_idx[take]

        out_idx = idx_buf[ss // 2::ss, ss // 2::ss].copy()
        out_z = z_buf[ss // 2::ss, ss // 2::ss].copy()
        if flash:
            out_idx[(out_idx > 0) & (out_idx != 1)] = 2
        return out_idx, out_z


def _surface(ink, color_map, vertices, material: str, tone: int = 2, bias: float = 0.0, outline: bool = True):
    if isinstance(ink, _MeshRecorder):
        ink.polys.append((vertices, bias, color_map[material][tone], outline, ink.front_only))
        return
    projected = [ink.project(v) for v in vertices]
    xy = np.array([v[0] for v in projected], dtype=np.float64)
    depths = np.array([v[1] for v in projected], dtype=np.float64)
    if len(xy) >= 3:
        slope = np.linalg.lstsq(np.c_[np.ones(len(xy)), xy], depths, rcond=None)[0]
        g = slope[1:]
        norm = float(np.linalg.norm(g))
    else:
        norm = 0.0
    if norm < 1e-6:
        ink.poly(xy, color_map[material][tone], float(depths.mean()) + bias, outline)
        return
    axis = g / norm
    along = xy @ axis
    centre = xy.mean(0)
    a = centre + axis * (along.min() - centre @ axis)
    b = centre + axis * (along.max() - centre @ axis)
    za = slope[0] + a @ g
    zb = slope[0] + b @ g
    ink.poly(xy, color_map[material][tone], bias, outline, (a, b, za, zb))


def cloak_profile(tier: int):
    """Return architectural parameters for cloak tier 0..49.

    cut_fam (0..9) x collar_fam (0..4) gives 50 unique 1-of-1 structural combinations,
    plus motif_fam (0..6), clasp_fam (0..5), and scale_var (0..4).
    """
    cut_fam = tier % 10
    collar_fam = tier // 10
    motif_fam = tier % 7
    clasp_fam = tier % 6
    scale_var = (tier * 3) % 5

    # Base length and width envelopes tuned per cut archetype so silhouettes differ dramatically
    # while remaining safely inside the 160x160 frame across all animations and death poses.
    base_len = (45.0, 42.0, 47.0, 46.0, 44.0, 45.0, 47.0, 43.0, 26.0, 49.5)[cut_fam]
    base_wid = (20.5, 23.0, 20.5, 23.5, 21.5, 22.5, 16.5, 21.5, 23.5, 24.0)[cut_fam]
    length = base_len + (scale_var - 2) * 1.15
    width = base_wid + ((tier * 2) % 5 - 2) * 0.65
    asym_sign = -1.0 if collar_fam % 2 else 1.0
    return cut_fam, collar_fam, motif_fam, clasp_fam, length, width, asym_sign


def _hem_v(cut_fam: int, u: float, asym_sign: float) -> float:
    """Normalized vertical extent v_end(u) in [0.35..1.05] across column u in [-1, 1]."""
    au = abs(u)
    if cut_fam == 0:
        # Swallowtail Split Cape: deep central V-cleft into twin sweeping outer tails
        if au < 0.58:
            return 0.50 + 0.50 * (au / 0.58) ** 0.85
        return 1.00 - 0.16 * ((au - 0.58) / 0.42) ** 1.3
    if cut_fam == 1:
        # Five-Scallop Petal Bell Mantle: 5 rounded petal lobes
        lobe = abs(math.cos(u * 2.5 * math.pi))
        return 0.80 + 0.20 * (lobe ** 0.75)
    if cut_fam == 2:
        # Asymmetric Diagonal Duelist Half-Cape: sweeps diagonally from hip on one side to ankle on the other
        su = u * asym_sign
        return 0.48 + 0.52 * ((su + 1.0) * 0.5) ** 0.92
    if cut_fam == 3:
        # Three-Spire Batwing Gothic Cloak: sharp outer wingtips + longer central spire, scooped arches between
        d_center = au / 0.5
        if au <= 0.5:
            arch = math.sin(d_center * math.pi)
            return 1.04 - 0.12 * d_center - 0.28 * arch
        d_outer = (au - 0.5) / 0.5
        arch = math.sin(d_outer * math.pi)
        return 0.92 + 0.02 * d_outer - 0.26 * arch
    if cut_fam == 4:
        # Triple-Tiered Cascading Greatcloak: full rounded base skirt (upper two tiers drawn separately)
        return 0.94 + 0.06 * math.cos(u * math.pi * 0.5)
    if cut_fam == 5:
        # Seven-Pinion Feathered Cloak: stepped feather tips longest at spine
        return 1.02 - 0.26 * (au ** 1.35)
    if cut_fam == 6:
        # Tapered Obelisk Banner & Twin Streamers: sharp central diamond point (streamers drawn on flanks)
        return max(0.40, 1.04 - 0.62 * au)
    if cut_fam == 7:
        # Crenellated Battlement War-Drape: 5 square-toothed merlons and 4 deep embrasures
        slot = min(8, max(0, int((u + 1.0) * 4.5)))
        return 1.00 if (slot % 2 == 0) else 0.75
    if cut_fam == 8:
        # Short Flared Bolero / Pelerine Ranger Cape: crisp circular flare with slight front-side dip
        return 0.90 + 0.10 * math.cos(u * math.pi * 0.5)
    # cut_fam == 9: Hourglass Cathedral Sunburst Train: dramatic sweeping royal fan
    return 0.78 + 0.25 * (math.cos(u * math.pi * 0.5) ** 0.7)


def _width_mul(cut_fam: int, v: float) -> float:
    """Horizontal flare multiplier along vertical progress v in [0, 1]."""
    if cut_fam == 6:
        # Tapers inward toward central obelisk point
        return 1.0 - 0.44 * (v ** 1.1)
    if cut_fam == 8:
        # Wide conical pelerine flare
        return 1.0 + 0.34 * v
    if cut_fam == 9:
        # Hourglass pinch at upper-mid back, then sweeping royal train flare
        return 1.0 - 0.24 * math.sin(min(1.0, v * 1.45) * math.pi) + 0.30 * (v ** 1.8)
    if cut_fam == 3:
        # Batwing outward sweep
        return 1.0 + 0.18 * (v ** 1.2)
    return 1.0 + 0.06 * v


def _panel_mat_tone(motif_fam: int, u_mid: float, v_local: float, row_is_hem: bool, col_is_edge: bool, base_tone: int):
    """Select (material, tone) for a cloth quad at (u_mid, v_local in 0..1) according to the 7 back motifs."""
    au = abs(u_mid)
    if motif_fam == 0:
        # Broad heraldic border around outer edges and hem
        if row_is_hem or col_is_edge:
            return 'trim', min(3, base_tone + 1)
        return 'cloth', base_tone
    if motif_fam == 1:
        # Bold central vertical heraldic spine band
        if au < 0.18:
            return ('trim' if row_is_hem else 'accent'), min(3, base_tone + 1)
        if row_is_hem:
            return 'trim', base_tone
        return 'cloth', base_tone
    if motif_fam == 2:
        # Double nested V-chevron bands across the back
        chev = v_local - 0.34 * au
        if 0.30 <= chev <= 0.42:
            return 'trim', 3
        if 0.56 <= chev <= 0.68:
            return 'accent', min(3, base_tone + 1)
        return 'cloth', base_tone
    if motif_fam == 3:
        # Radial alternating sunburst vertical gores
        gore = int(round((u_mid + 1.0) * 3.5))
        if row_is_hem:
            return 'trim', 3
        return ('accent' if gore % 2 else 'cloth'), base_tone
    if motif_fam == 4:
        # Rising flame / frost tongues licking upward from the hem
        tongue_h = 0.54 + 0.26 * abs(math.sin(u_mid * 3.0 * math.pi))
        if v_local >= tongue_h:
            return ('trim' if v_local >= tongue_h + 0.18 else 'accent'), min(3, base_tone + 1)
        return 'cloth', base_tone
    if motif_fam == 5:
        # Crossed diagonal saltire X-lattice across the back
        d1 = abs(u_mid - (v_local * 1.5 - 0.75))
        d2 = abs(u_mid + (v_local * 1.5 - 0.75))
        if min(d1, d2) < 0.16:
            return 'trim', 3
        if row_is_hem:
            return 'accent', base_tone
        return 'cloth', base_tone
    # motif_fam == 6: Double horizontal baron bands near lower third
    if 0.60 <= v_local <= 0.70:
        return 'accent', min(3, base_tone + 1)
    if row_is_hem or 0.82 <= v_local <= 0.90:
        return 'trim', 3
    return 'cloth', base_tone


def draw_cloak(ink, color_map, tier: int, xf, clip: str, k: int, n_frames: int, icon_mode: bool = False):
    cut_fam, collar_fam, motif_fam, clasp_fam, length, width, asym_sign = cloak_profile(tier)
    phase = 2.0 * math.pi * k / max(1, n_frames)
    moving = clip == 'walk'
    dying = (clip == 'die') and not icon_mode
    gain = 3.5 if moving else (2.1 if clip == 'attack' else (0.55 if not icon_mode else 0.9))
    if icon_mode:
        phase = 0.65  # Gentle sculptural billow in icon view

    def point(u: float, v: float, radial_push: float = 0.0, extra_sway: float = 1.0):
        lag = math.sin(phase - v * 1.8)
        sway = gain * lag * (v * v) * extra_sway
        wrap_deg = (102.0 if cut_fam == 8 else 96.0) - 10.0 * v
        theta = u * math.radians(wrap_deg)
        pleat_freq = 5.0 if cut_fam == 1 else 3.0
        ripple = math.sin(u * math.pi * pleat_freq) * (0.45 + 0.95 * v)
        w_mul = _width_mul(cut_fam, v)
        rx = (10.6 + (width - 9.5) * v) * w_mul + ripple + radial_push
        ry = (7.6 + 5.5 * v) * (0.92 + 0.12 * w_mul) + ripple * 0.7 + radial_push * 0.85
        drift = -v * v * (3.5 + (5.8 if moving else 0.0))
        z = 69.0 - (length + 1.0) * v + math.cos(phase * 2.0 - v) * v * (0.85 if moving else 0.25)
        q = xf((rx * math.sin(theta) + sway, drift - ry * math.cos(theta), z))
        if dying:
            q[2] = max(1.5, q[2])
        return q

    def outer(points, v: float, extra_near: float = 0.0):
        if isinstance(ink, _MeshRecorder):
            return _OuterBias(v, extra_near)
        if icon_mode:
            return -extra_near
        centre = np.mean(points, axis=0)
        axis = xf((0.0, 0.0, 69.0 - (length + 1.0) * v))
        if dying:
            axis = axis.copy()
            axis[2] = max(1.5, axis[2])
        away = centre - axis
        reach = float(np.linalg.norm(away))
        if reach < 1e-6:
            return -extra_near
        facing = (ink.project(axis)[1] - ink.project(centre)[1]) / reach
        # Pull back-facing panels cleanly outside bespoke/progression back-armour & trousers while leaving front views untouched.
        return -(7.2 + 11.2 * v + extra_near) * max(0.0, min(1.0, facing * 1.65))

    # ---- 1. Main Cloth Body -------------------------------------------------------------------------------------
    if cut_fam == 5:
        # Seven-Pinion Feathered Falcon Cloak: 7 distinct overlapping tapered diamond-tipped pinion blades!
        n_blades = 7
        centers = np.linspace(-0.84, 0.84, n_blades)
        # Draw outer pinions first, center pinion last so central feathers overlap outer ones cleanly.
        order = sorted(range(n_blades), key=lambda i: -abs(centers[i]))
        for bi in order:
            uc = float(centers[bi])
            half_w = 0.175
            vend = _hem_v(5, uc, asym_sign)
            v_steps = [0.0, 0.24 * vend, 0.52 * vend, 0.78 * vend, vend]
            b_tone = 3 if bi == n_blades // 2 else (2 if bi % 2 == 0 else 1)
            b_mat = 'accent' if (motif_fam in (1, 3) and bi % 2 == 1) else 'cloth'
            push = 0.45 * (1.0 - abs(uc))
            for r_idx in range(len(v_steps) - 2):
                v0, v1 = v_steps[r_idx], v_steps[r_idx + 1]
                w0 = half_w * (1.0 - 0.18 * (r_idx / 3.0))
                w1 = half_w * (1.0 - 0.28 * ((r_idx + 1) / 3.0))
                quad = [
                    point(max(-1.0, uc - w0), v0, push),
                    point(min(1.0, uc + w0), v0, push),
                    point(min(1.0, uc + w1), v1, push),
                    point(max(-1.0, uc - w1), v1, push),
                ]
                mat_here, tone_here = _panel_mat_tone(motif_fam, uc, (r_idx + 0.5) / 3.5, False, bi in (0, n_blades - 1), b_tone)
                if b_mat == 'accent' and mat_here == 'cloth':
                    mat_here = 'accent'
                _surface(ink, color_map, quad, mat_here, tone_here, bias=outer(quad, (v0 + v1) * 0.5, 0.25 * (3 - abs(bi - 3))), outline=True)
            # Diamond pinion feather tip
            vt0, vt1 = v_steps[-2], v_steps[-1]
            wt = half_w * 0.76
            tip_tri = [
                point(max(-1.0, uc - wt), vt0, push),
                point(min(1.0, uc + wt), vt0, push),
                point(uc, vt1, push + 0.3),
            ]
            tip_mat = 'trim' if motif_fam in (0, 4, 6) else ('accent' if bi == 3 else b_mat)
            _surface(ink, color_map, tip_tri, tip_mat, min(3, b_tone + 1), bias=outer(tip_tri, (vt0 + vt1) * 0.5, 0.35), outline=True)
    else:
        n_cols = 18 if cut_fam == 7 else 14
        n_rows = 8
        us = np.linspace(-1.0, 1.0, n_cols + 1)
        s_grid = np.linspace(0.0, 1.0, n_rows + 1)
        tones = [1 + ((c * 2 + (c // 3)) % 3) for c in range(n_cols)]
        for col in range(n_cols):
            u0, u1 = float(us[col]), float(us[col + 1])
            u_mid = 0.5 * (u0 + u1)
            if cut_fam == 7:
                # Crisp vertical battlement steps: flat v_end across each merlon/embrasure column
                ve0 = ve1 = _hem_v(7, u_mid, asym_sign)
            elif cut_fam == 6 and abs(u_mid) > 0.66:
                # Obelisk cut leaves outer flank open for the free-hanging twin streamers below!
                continue
            else:
                ve0 = _hem_v(cut_fam, u0, asym_sign)
                ve1 = _hem_v(cut_fam, u1, asym_sign)
            col_edge = (col in (0, n_cols - 1)) or (cut_fam == 6 and abs(u_mid) > 0.50)
            for row in range(n_rows):
                s0, s1 = float(s_grid[row]), float(s_grid[row + 1])
                v00, v10 = s0 * ve0, s0 * ve1
                v11, v01 = s1 * ve1, s1 * ve0
                vm = 0.25 * (v00 + v10 + v11 + v01)
                quad = [point(u0, v00), point(u1, v10), point(u1, v11), point(u0, v01)]
                is_hem = row == n_rows - 1
                mat, tone = _panel_mat_tone(motif_fam, u_mid, 0.5 * (s0 + s1), is_hem, col_edge, tones[col])
                # Show inner lining tint on bottom corners of flared/asymmetric/split cuts
                if is_hem and cut_fam in (0, 2, 8, 9) and col in (1, n_cols - 2) and mat == 'cloth':
                    mat, tone = 'lining', 3
                _surface(ink, color_map, quad, mat, tone, bias=outer(quad, vm), outline=is_hem or col_edge)

        # Cut-specific 3D overlay structures:
        if cut_fam == 4:
            # Triple-Tiered Cascading Greatcloak: add physical mid pelerine (v=0.64) and upper shoulder capelet (v=0.35)!
            for tier_v, push_r, flare_mat in ((0.64, 1.25, 'accent'), (0.36, 2.35, 'trim')):
                t_us = np.linspace(-0.96, 0.96, 11)
                for c2 in range(len(t_us) - 1):
                    tu0, tu1 = float(t_us[c2]), float(t_us[c2 + 1])
                    tv0 = max(0.0, tier_v - 0.24)
                    tv1_a = tier_v + 0.04 * math.cos(tu0 * math.pi)
                    tv1_b = tier_v + 0.04 * math.cos(tu1 * math.pi)
                    q_up = [
                        point(tu0, tv0, push_r * 0.5),
                        point(tu1, tv0, push_r * 0.5),
                        point(tu1, tv1_b, push_r),
                        point(tu0, tv1_a, push_r),
                    ]
                    use_m = flare_mat if c2 in (0, len(t_us) - 2) else 'cloth'
                    _surface(ink, color_map, q_up, use_m, 2 + (c2 % 2), bias=outer(q_up, tier_v, push_r * 0.45), outline=True)

        elif cut_fam == 6:
            # Twin long floating flank streamers beside the tapered central obelisk!
            for side in (-1.0, 1.0):
                st_u0, st_u1 = side * 0.72, side * 0.92
                for r_st in range(5):
                    sv0, sv1 = r_st * 0.20, (r_st + 1) * 0.20
                    q_st = [
                        point(st_u0, sv0, 0.9, extra_sway=1.35),
                        point(st_u1, sv0, 0.9, extra_sway=1.35),
                        point(st_u1 * (1.0 + 0.04 * sv1), sv1, 1.1, extra_sway=1.35),
                        point(st_u0 * (1.0 + 0.04 * sv1), sv1, 1.1, extra_sway=1.35),
                    ]
                    m_st = 'trim' if r_st == 4 else ('lining' if r_st % 2 else 'accent')
                    _surface(ink, color_map, q_st, m_st, 3 if r_st == 4 else 2, bias=outer(q_st, 0.5 * (sv0 + sv1), 0.4), outline=True)

        elif cut_fam == 8:
            # Short Bolero Ranger Cape: 3 hanging weighted travel tassels along the flared lower rim!
            for tu in (-0.68, 0.0, 0.68):
                vh = _hem_v(8, tu, asym_sign)
                p_top = point(tu, vh - 0.04, 0.5)
                p_mid_l = point(tu - 0.055, vh + 0.16, 0.7, extra_sway=1.3)
                p_mid_r = point(tu + 0.055, vh + 0.16, 0.7, extra_sway=1.3)
                p_bot = point(tu, vh + 0.28, 0.8, extra_sway=1.4)
                tas = [p_top, p_mid_r, p_bot, p_mid_l]
                _surface(ink, color_map, tas, 'trim', 3, bias=outer(tas, vh + 0.12, 0.45), outline=True)

    # ---- 2. Dorsal Emblem / Hanging Pendants for Motifs 1, 5, 6 -------------------------------------------------
    if motif_fam in (1, 5):
        vc = 0.36 if cut_fam != 8 else 0.45
        crest = [
            point(0.0, max(0.08, vc - 0.14), 0.8),
            point(0.16, vc, 0.8),
            point(0.0, min(0.88, vc + 0.14), 0.8),
            point(-0.16, vc, 0.8),
        ]
        _surface(ink, color_map, crest, 'gem' if motif_fam == 1 else 'metal', 3, bias=outer(crest, vc, 0.55), outline=True)
    elif motif_fam == 6 and cut_fam != 0:
        for pu in (-0.45, 0.0, 0.45):
            vp = min(0.82, _hem_v(cut_fam, pu, asym_sign) * 0.76)
            drop = [
                point(pu, vp - 0.06, 0.7),
                point(pu + 0.065, vp + 0.02, 0.7),
                point(pu, vp + 0.10, 0.7),
                point(pu - 0.065, vp + 0.02, 0.7),
            ]
            _surface(ink, color_map, drop, 'gem' if pu == 0.0 else 'metal', 3, bias=outer(drop, vp, 0.5), outline=True)

    # ---- 3. Shoulder Yokes (back pad gets outer pull; front collarbone strap culls when chest faces away) --------
    for side in (-1.0, 1.0):
        yoke_w = 11.4 + (0.9 if collar_fam in (2, 3) else 0.0)
        y_mat = 'accent' if collar_fam == 2 else ('trim' if motif_fam == 0 else 'cloth')
        yoke_back = [
            xf((side * 3.8, -7.0, 69.5)),
            xf((side * yoke_w, -5.4, 69.2)),
            xf((side * (yoke_w + 0.4), -0.6, 67.4)),
            xf((side * 4.4, -0.6, 68.9)),
        ]
        _surface(ink, color_map, yoke_back, y_mat, 2, bias=outer(yoke_back, 0.05, 1.5) - 0.45, outline=True)
        if isinstance(ink, _MeshRecorder):
            ink.front_only = True
        yoke_front = [
            xf((side * 4.4, -0.6, 68.9)),
            xf((side * (yoke_w + 0.4), -0.6, 67.4)),
            xf((side * (yoke_w + 0.8), 3.9, 65.2)),
            xf((side * 6.5, 6.5, 64.2)),
            xf((side * 4.9, 4.9, 68.2)),
        ]
        _surface(ink, color_map, yoke_front, y_mat, 2, bias=-0.45, outline=True)
        if isinstance(ink, _MeshRecorder):
            ink.front_only = False

    # ---- 4. Five Distinct Upper Collar / Hood / Mantle Constructions (collar_fam 0..4) --------------------------
    if collar_fam == 0:
        # High Flared Archmage Stand-Collar: 5 curved standing petals behind the nape
        c_angles = np.linspace(-0.85, 0.85, 6)
        c_height = 77.5 + (tier % 3) * 1.1
        for ci in range(5):
            a0, a1 = float(c_angles[ci]) * math.radians(78), float(c_angles[ci + 1]) * math.radians(78)
            r_base, r_top = 7.4, 9.6
            b0 = xf((r_base * math.sin(a0), -r_base * math.cos(a0) - 0.6, 68.8))
            b1 = xf((r_base * math.sin(a1), -r_base * math.cos(a1) - 0.6, 68.8))
            t1 = xf((r_top * math.sin(a1), -r_top * math.cos(a1) - 1.4, c_height - 1.2 * abs(c_angles[ci + 1])))
            t0 = xf((r_top * math.sin(a0), -r_top * math.cos(a0) - 1.4, c_height - 1.2 * abs(c_angles[ci])))
            if dying:
                for pt in (b0, b1, t1, t0):
                    pt[2] = max(1.5, pt[2])
            c_mat = 'trim' if ci in (0, 4) else 'lining'
            c_quad = [b0, b1, t1, t0]
            _surface(ink, color_map, c_quad, c_mat, 3 if ci == 2 else 2, bias=outer(c_quad, 0.08, 1.4) - 0.35, outline=True)

    elif collar_fam == 1:
        # Draped Folded Traveller Cowl-Hood with pointed hood-tail down upper back
        hood_upper = [
            xf((-7.6, -6.5, 73.5)),
            xf((0.0, -10.4, 76.8)),
            xf((7.6, -6.5, 73.5)),
            xf((5.8, -10.8, 65.5)),
            xf((0.0, -13.6, 62.5)),
            xf((-5.8, -10.8, 65.5)),
        ]
        hood_tail = [
            xf((-4.6, -10.8, 64.5)),
            xf((4.6, -10.8, 64.5)),
            xf((0.0, -13.8, 53.5 - (tier % 3) * 1.5)),
        ]
        if dying:
            for pt in hood_upper + hood_tail:
                pt[2] = max(1.5, pt[2])
        _surface(ink, color_map, hood_upper, 'lining', 2, bias=outer(hood_upper, 0.08, 0.35) - 0.3, outline=True)
        _surface(ink, color_map, hood_tail, 'trim', 3, bias=outer(hood_tail, 0.22, 0.45) - 0.3, outline=True)

    elif collar_fam == 2:
        # Segmented Jarl Fur / Scale Shoulder Bolster wrapping across upper back & shoulders
        n_seg = 7
        angs = np.linspace(-1.0, 1.0, n_seg + 1)
        for si in range(n_seg):
            a0, a1 = float(angs[si]) * math.radians(96), float(angs[si + 1]) * math.radians(96)
            am = 0.5 * (a0 + a1)
            p_in0 = xf((8.8 * math.sin(a0), -6.6 * math.cos(a0), 72.8))
            p_in1 = xf((8.8 * math.sin(a1), -6.6 * math.cos(a1), 72.8))
            p_pk = xf((13.2 * math.sin(am), -10.6 * math.cos(am), 69.4))
            p_lo1 = xf((12.0 * math.sin(a1), -9.4 * math.cos(a1), 65.2))
            p_lo0 = xf((12.0 * math.sin(a0), -9.4 * math.cos(a0), 65.2))
            seg = [p_in0, p_in1, p_lo1, p_pk, p_lo0]
            if dying:
                for pt in seg:
                    pt[2] = max(1.5, pt[2])
            _surface(ink, color_map, seg, 'lining' if si % 2 == 0 else 'accent', 3 if si % 2 == 0 else 2,
                     bias=outer(seg, 0.08, 0.45) - 0.35, outline=True)

    elif collar_fam == 3:
        # Swept Heraldic Wing-Epaulets rising outward from both shoulders!
        fin_h = 77.5 + (tier % 3) * 1.2
        fin_out = 15.2 + (tier % 2) * 1.0
        for side in (-1.0, 1.0):
            fin = [
                xf((side * 7.5, -4.5, 69.5)),
                xf((side * 12.2, -3.5, 68.5)),
                xf((side * fin_out, -6.2, fin_h)),
                xf((side * 9.8, -7.2, fin_h - 2.4)),
            ]
            fin_trim = [
                xf((side * 10.6, -4.8, 69.2)),
                xf((side * fin_out, -6.2, fin_h)),
                xf((side * (fin_out - 1.6), -7.0, fin_h - 3.0)),
            ]
            if dying:
                for pt in fin + fin_trim:
                    pt[2] = max(1.5, pt[2])
            _surface(ink, color_map, fin, 'metal', 2, bias=outer(fin, 0.08, 2.2) - 0.5, outline=True)
            _surface(ink, color_map, fin_trim, 'trim', 3, bias=outer(fin_trim, 0.08, 2.3) - 0.55, outline=True)

    else:
        # collar_fam == 4: Sculpted Gilded Dorsal Halo-Arch & Nape Gem Boss
        arch_h = 76.5 + (tier % 3) * 1.0
        for side in (-1.0, 1.0):
            arm = [
                xf((side * 10.8, -5.8, 68.6)),
                xf((side * 12.6, -7.5, 71.8)),
                xf((side * 3.4, -10.6, arch_h)),
                xf((side * 2.2, -9.5, arch_h - 2.6)),
            ]
            if dying:
                for pt in arm:
                    pt[2] = max(1.5, pt[2])
            _surface(ink, color_map, arm, 'metal', 3, bias=outer(arm, 0.05, 0.45) - 0.35, outline=True)
        gem_boss = [
            xf((0.0, -10.8, arch_h + 1.4)),
            xf((2.6, -10.6, arch_h - 1.0)),
            xf((0.0, -10.8, arch_h - 3.4)),
            xf((-2.6, -10.6, arch_h - 1.0)),
        ]
        if dying:
            for pt in gem_boss:
                pt[2] = max(1.5, pt[2])
        _surface(ink, color_map, gem_boss, 'gem', 3, bias=outer(gem_boss, 0.05, 0.6) - 0.4, outline=True)

    # ---- 5. Six Distinct Front Throat Clasps (clasp_fam 0..5) ---------------------------------------------------
    if isinstance(ink, _MeshRecorder):
        ink.front_only = True
    if clasp_fam == 0:
        # Faceted Gem Lozenge Brooch in Metal Bezel
        _surface(ink, color_map, [xf((-3.1, 6.7, 67.0)), xf((0.0, 7.1, 69.6)), xf((3.1, 6.7, 67.0)), xf((0.0, 7.1, 64.4))], 'metal', 2, bias=-0.52)
        _surface(ink, color_map, [xf((-1.8, 6.9, 67.0)), xf((0.0, 7.3, 68.5)), xf((1.8, 6.9, 67.0)), xf((0.0, 7.3, 65.5))], 'gem', 3, bias=-0.58)
    elif clasp_fam == 1:
        # Twin Shoulder Rondels + Draped Golden Chain across Collarbone
        for side in (-1.0, 1.0):
            _surface(ink, color_map, [
                xf((side * 4.2, 6.4, 67.5)), xf((side * 5.8, 6.1, 68.8)),
                xf((side * 7.2, 5.4, 67.2)), xf((side * 5.6, 6.2, 65.8)),
            ], 'metal', 3, bias=-0.55)
        chain_l = [xf((-4.8, 6.5, 66.8)), xf((-1.5, 7.2, 64.8)), xf((-1.5, 7.2, 63.6)), xf((-4.8, 6.5, 65.6))]
        chain_r = [xf((1.5, 7.2, 64.8)), xf((4.8, 6.5, 66.8)), xf((4.8, 6.5, 65.6)), xf((1.5, 7.2, 63.6))]
        _surface(ink, color_map, chain_l, 'trim', 3, bias=-0.54)
        _surface(ink, color_map, chain_r, 'trim', 3, bias=-0.54)
        _surface(ink, color_map, [xf((-1.6, 7.3, 65.4)), xf((1.6, 7.3, 65.4)), xf((0.0, 7.4, 62.8))], 'gem', 3, bias=-0.58)
    elif clasp_fam == 2:
        # Horned Crescent Torc Clasp
        _surface(ink, color_map, [
            xf((-3.8, 6.6, 68.8)), xf((-1.6, 7.0, 66.2)), xf((1.6, 7.0, 66.2)),
            xf((3.8, 6.6, 68.8)), xf((2.4, 6.9, 64.6)), xf((-2.4, 6.9, 64.6)),
        ], 'metal', 3, bias=-0.54)
        _surface(ink, color_map, [xf((-1.3, 7.2, 67.5)), xf((0.0, 7.4, 68.8)), xf((1.3, 7.2, 67.5)), xf((0.0, 7.4, 66.2))], 'gem', 3, bias=-0.60)
    elif clasp_fam == 3:
        # Winged Escutcheon Shield Brooch
        for side in (-1.0, 1.0):
            _surface(ink, color_map, [
                xf((side * 1.4, 7.0, 67.6)), xf((side * 4.5, 6.5, 69.2)),
                xf((side * 3.8, 6.6, 66.0)),
            ], 'trim', 3, bias=-0.53)
        _surface(ink, color_map, [xf((-2.0, 7.1, 68.6)), xf((2.0, 7.1, 68.6)), xf((1.6, 7.1, 65.6)), xf((0.0, 7.2, 64.0)), xf((-1.6, 7.1, 65.6))], 'metal', 3, bias=-0.57)
    elif clasp_fam == 4:
        # Ring-and-Pin Celtic Fibula Brooch
        _surface(ink, color_map, [xf((-3.2, 6.8, 67.2)), xf((0.0, 7.2, 69.8)), xf((3.2, 6.8, 67.2)), xf((0.0, 7.2, 64.6))], 'trim', 3, bias=-0.53)
        _surface(ink, color_map, [xf((-2.6, 7.1, 68.6)), xf((2.8, 7.1, 65.4)), xf((2.0, 7.1, 64.6)), xf((-3.2, 7.1, 67.8))], 'metal', 3, bias=-0.59)
    else:
        # Wide Triple-Stud Gorget Bar
        _surface(ink, color_map, [xf((-4.6, 6.6, 68.0)), xf((4.6, 6.6, 68.0)), xf((4.2, 6.7, 65.6)), xf((-4.2, 6.7, 65.6))], 'metal', 2, bias=-0.54)
        for gx in (-2.6, 0.0, 2.6):
            _surface(ink, color_map, [xf((gx - 0.9, 7.0, 66.8)), xf((gx, 7.2, 67.8)), xf((gx + 0.9, 7.0, 66.8)), xf((gx, 7.2, 65.8))],
                     'gem' if gx == 0.0 else 'trim', 3, bias=-0.60)


def _compiled_mesh(tier: int, clip: str, k: int, n_frames: int) -> _CompiledMesh:
    motion = 'walk' if clip == 'walk' else ('attack' if clip == 'attack' else 'still')
    phase_key = round(1_000_000 * k / max(1, n_frames))
    key = (tier, motion, phase_key)
    mesh = _MESH_CACHE.get(key)
    if mesh is None:
        _, color_map, _ = palette_for(tier)
        _, _, _, _, length, _, _ = cloak_profile(tier)
        rec = _MeshRecorder(length)
        draw_cloak(rec, color_map, tier, lambda a: a, motion, k, n_frames, icon_mode=False)
        mesh = _CompiledMesh(rec)
        _MESH_CACHE[key] = mesh
    return mesh


def render_with_pose(tier: int, pose_data, clip: str, k: int):
    """Render (idx 160x160 uint8, depth 160x160 float32) for cloak `tier` using precomputed pose_data."""
    _, _, _, xf, _, _, psi, n_frames = pose_data
    mesh = _compiled_mesh(tier, clip, k, n_frames)
    return mesh.render(psi, xf, dying=(clip == 'die'), flash=(clip == 'hurt' and k == 0))


def render(cls: str, gender: str, tier: int, clip: str, facing: str, k: int):
    pose_data = compute_pose(cls, gender, clip, facing, k)
    return render_with_pose(tier, pose_data, clip, k)


def render_icon(tier: int) -> Image.Image:
    """Render a crisp 48x48 inventory icon showcasing the cloak's full 3D spread, collar/hood, back motif & hem.

    Uses a heroic slight-turn back camera (psi ~ 2.98 rad, ~8 deg off pure dorsal N=pi) so every cloak displays
    its full unmistakable broad silhouette (both swallowtails, all scallops, batwing spires, feather pinions,
    twin streamers, battlements, bolero tassels, sunburst train, and upper collar/hood/epaulets/arch) at 48x48.
    """
    _, color_map, rgba_pal = palette_for(tier)
    _, _, _, xf, _, _, _, _ = compute_pose('warrior', 'male', 'idle', 'N', 0)
    psi = 2.98 + ((tier % 3) - 1) * 0.04
    ink = cc.Ink(psi, color_map)
    draw_cloak(ink, color_map, tier, xf, 'idle', 1, 6, icon_mode=True)
    idx, _ = ink.resolve(False)
    im = Image.fromarray(rgba_pal[idx], 'RGBA')
    box = im.getbbox()
    assert box is not None, f'Blank cloak icon for tier {tier}'
    crop = im.crop(box)
    scale = min(42.0 / crop.width, 42.0 / crop.height)
    nw = max(1, min(42, int(round(crop.width * scale))))
    nh = max(1, min(42, int(round(crop.height * scale))))
    resample = Image.Resampling.NEAREST if scale >= 1.0 else Image.Resampling.BOX
    resized = crop.resize((nw, nh), resample)
    arr = np.array(resized)
    if scale < 1.0:
        solid = arr[:, :, 3] >= 88
        arr[~solid] = 0
        arr[solid, 3] = 255
    icon = Image.new('RGBA', (48, 48), (0, 0, 0, 0))
    icon.alpha_composite(Image.fromarray(arr, 'RGBA'), ((48 - nw) // 2, (48 - nh) // 2))
    return icon
