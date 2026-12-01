#!/usr/bin/env python3
# Production export/verify now use pinned SpriteMaker projects; the drawings below are historical.
"""The Chained Forge: seven original native PixelFlow enemies.
preview|extents|build|refresh KIND|export|verify.
Preserves unrelated Cathedral kinds and updates legacy borrowed aliases and saved editor changes on export.
"""
import hashlib, json, math, os, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
import make_crag_sprites as old
import kindframe
import lapis_slime_redraw as L
from astral_slime_redraw import (
    Painter as BasePainter, PALETTE, OUTLINE, WHITE, EYE_WHITE,
    BONE, PEARL, AZURE, SLATE, GOLD, TEAL, VIOLET, CRIMSON, GREEN, LEAF, BROWN, OLIVE, PINK, CORAL, AMBER, PURPLE,
)

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'client/assets'
OUT = ROOT / 'test-results/forge-slime'
REGISTRY = ROOT / 'scripts/forge_slime_sources.txt'
MANIFEST = ASSETS / 'cathedral.txt'
PREFIX = 'valhallasc_forge_slime_'
from chained_forge_content import ENEMIES as PACKS
from chained_forge_bosses import ENEMIES as WARDENS
KINDS = [e['kind'] for e in PACKS + WARDENS]
NAMES = {e['kind']: e['name'] for e in PACKS + WARDENS}
ALIASES = {e['kind']: e['artFrom'] for catalog in ('empty-seat-enemies', 'raid_key') for e in json.loads((ROOT / f'world/{catalog}.txt').read_text()) if e.get('artFrom') in KINDS}
OWNED = KINDS + list(ALIASES)
W = H = 96
AX, AY = 48, 90
KIND_FRAMES = {k: (176, 172, 72, 164) for k in KINDS}


SCALE = {k: .82 for k in KINDS}
CLIPS = {'idle': (6, 6), 'walk': (10, 8), 'attack': (12, 8), 'hurt': (10, 4), 'die': (8, 8)}
FLYING = ('cf_caster',)
STRICT = True
BAD = []
LOWEST = {}


def kind_frame(kind):
    fr = kindframe.check_frame(*KIND_FRAMES[kind])
    assert fr[0] * fr[1] * 34 <= 1048576, 'native PixelFlow source exceeds its cell limit'
    return fr


class Painter(BasePainter):
    def __init__(self, kind):
        self.w, self.h, self.ax, self.ay = kind_frame(kind)
        self.S = SCALE[kind]
        self.xscale = dict(cf_brute=1.16,cf_crawler=.87,cf_caster=.98,cf_sentry=1.,cf_kettil=1.05,cf_ysolt=1.15,cf_hallgrim=1.24,cf_sigrun=1.23,cf_dagfinn=1.23,cf_thorbjorg=1.13,cf_ragnhild=1.21,cf_orm=1.15,cf_hildr=1.17,cf_eldmarr=1.17,cf_ingot=1.12)[kind]
        self.yscale = dict(cf_brute=.80,cf_crawler=1.03,cf_caster=1.35,cf_sentry=.92,cf_kettil=.69,cf_ysolt=.83,cf_hallgrim=.77,cf_sigrun=.71,cf_dagfinn=.85,cf_thorbjorg=.93,cf_ragnhild=.83,cf_orm=.84,cf_hildr=.94,cf_eldmarr=.68,cf_ingot=1.16)[kind]
        self.im = Image.new('P', (self.w, self.h), 0)
        self.d = ImageDraw.Draw(self.im)
        self.cx = self.ax
        self.ay = 132 if kind == 'cf_caster' else 115

    def pos(self, x, y):
        return round(self.cx + x * self.S * self.xscale), round(self.ay - y * self.S * self.yscale)

    def ellipse(self, x, y, rx, ry, col):
        super().ellipse(x, y, rx * self.S * self.xscale, ry * self.S * self.yscale, col)

    def line(self, pts, col, width=1):
        super().line(pts, col, max(1, round(width * self.S)))

    def ball(self, x, y, rx, ry, ramp, ang=0.):
        # Clean light bands keep the small faces readable, with no checkerboard dither.
        px, py = self.pos(x, y)
        rx *= self.S * self.xscale
        ry *= self.S * self.yscale
        radius = max(rx, ry)
        c, s = math.cos(ang), math.sin(ang)
        for yy in range(max(0, math.floor(py - radius)), min(self.h, math.ceil(py + radius) + 1)):
            for xx in range(max(0, math.floor(px - radius)), min(self.w, math.ceil(px + radius) + 1)):
                dx, dy = xx - px, yy - py
                u, v = (dx * c - dy * s) / rx, (dx * s + dy * c) / ry
                rr = u * u + v * v
                if rr > 1:
                    continue
                nx, ny = u * c + v * s, -u * s + v * c
                value = max(0, min(.999, .23 + .71 * (-.40 * nx - .54 * ny + .74 * math.sqrt(max(0, 1 - rr)))))
                shade = min(len(ramp) - 1, round(value * (len(ramp) - 1)))
                if rr > .93 and nx + ny > .2:
                    shade = 0
                self.im.putpixel((xx, yy), ramp[shade])


def beats(clip, n):
    w = (.05, .58, 1., .38, 0, 0, 0, 0)[n] if clip == 'attack' else 0
    s = (0, 0, 0, .68, 1., .58, .20, .025)[n] if clip == 'attack' else 0
    d = (0, .08, .22, .40, .60, .78, .92, 1.)[n] if clip == 'die' else 0
    ph = n * math.pi / 4 + .31
    b = (1 - math.cos(n * math.pi / 3 + .3)) * 1.3 if clip == 'idle' else math.sin(ph) * 1.8 if clip == 'walk' else 0
    return w, s, d, ph, b


def setup(kind, clip, n, pivot, angle=0):
    a = Painter(kind)
    w, s, d, ph, b = beats(clip, n)
    r = L.Rig(a, *pivot, angle * d + ((-.10, -.04, .035, .01)[n] if clip == 'hurt' else 0))
    return a, r, w, s, d, ph, b


# Shared material ramps; identities are authored in separate connected rigs.
_base = len(PALETTE)
PALETTE = PALETTE + ['#181a23','#363741','#5e5a65','#928d96','#c5bec4']
assert len(PALETTE) <= 256 and len(set(PALETTE)) == len(PALETTE)
IRON = list(range(_base, _base+5))
_skin = len(PALETTE)
PALETTE += ['#714333','#9a6249','#c38c66','#e7b98b','#ffe0b4']
SKIN_RAMP = list(range(_skin, _skin+5))
FIRE, GLASS, CLOTH, SKIN = AMBER, AZURE, CRIMSON, SKIN_RAMP
import forge_slime_models as models
models.IRON, models.FIRE, models.GLASS, models.CLOTH, models.SKIN = IRON, FIRE, GLASS, CLOTH, SKIN
DRAW = {k: (lambda clip, n, fn=getattr(models, k[3:]): fn(setup, clip, n)) for k in KINDS}


def frame(kind, clip, n):
    kw, kh, kax, kay = kind_frame(kind)
    grid = np.array(DRAW[kind](clip, n).im)
    clipped = bool(grid.any() and (grid[0].any() or grid[-1].any() or grid[:, 0].any() or grid[:, -1].any()))  # BEFORE the roll hides it
    if grid.any():
        LOWEST[kind] = max(LOWEST.get(kind, -999), int(np.nonzero(grid.any(axis=1))[0].max()) - kay)
    if kind in FLYING:
        grid = np.roll(grid, kay - (132 if kind == 'cf_caster' else 115), axis=0)
        # Flyers hover well above the ground while alive and settle onto kay smoothly through death.
        rows = np.nonzero(grid.any(axis=1))[0]
        if rows.size and clip == 'die':
            low = int(rows.max())
            descent = (0, .03, .12, .28, .48, .69, .87, 1.)[n]
            shift = round((kay - low) * descent) if low <= kay else kay - low
            grid = np.roll(grid, shift, axis=0)
    else:
        # Grounded kinds rest their lowest pixel exactly on the anchor row in every living and death frame.
        while grid.any() and int((grid[int(np.nonzero(grid.any(axis=1))[0].max())] != 0).sum()) <= 2:
            grid[int(np.nonzero(grid.any(axis=1))[0].max())] = 0
        rows = np.nonzero(grid.any(axis=1))[0]
        if rows.size and (clip == 'die' or int(rows.max()) != kay):
            grid = np.roll(grid, kay - int(rows.max()), axis=0)
    if clip == 'hurt' and n == 0:
        grid[grid > 0] = EYE_WHITE
    problem = 'drawn past the canvas edge before the ground roll (clipped)' if clipped else None
    low = int(np.nonzero(grid.any(axis=1))[0].max()) if grid.any() else -1
    if not grid.any() or grid[0].any() or grid[-1].any() or grid[:, 0].any() or grid[:, -1].any():
        problem = 'empty or touches the border'
    elif kind in FLYING:
        if clip != 'die' and low > kay - 12:
            problem = f'flying kind should hover well above anchor row {kay} (lowest row {low})'
        elif clip == 'die' and low > kay:
            problem = f'flying death frame {n} sinks below anchor row {kay} (lowest row {low})'
    elif low != kay:
        problem = f'lowest row {low} != anchor row {kay}'
    if problem:
        BAD.append((kind, clip, n, problem))
        assert not STRICT, (kind, clip, n, problem)
    return grid


def rgba(grid, palette=PALETTE):
    return old.rgba(grid, palette)


def frames(kind):
    data = {clip: np.array([frame(kind, clip, n) for n in range(count)]) for clip, (_, count) in CLIPS.items()}
    for clip, grids in data.items():
        distinct = len({g.tobytes() for g in grids})
        assert distinct >= min(4, len(grids)), (kind, clip, 'static animation')
        if clip in ('attack', 'die'):
            assert distinct == 8, (kind, clip, 'eight distinct poses required')
    return data


def registry():
    return json.loads(REGISTRY.read_text()) if REGISTRY.exists() else {}


def save_registry(data):
    REGISTRY.write_text(json.dumps({k: data[k] for k in KINDS if k in data}, indent=2) + '\n')


def api_draw(sid, offset, data):
    for clip, (_, count) in CLIPS.items():
        for n, grid in enumerate(data[clip]):
            old.api('draw', {'sprite_id': sid, 'frame': offset + n, 'ops': [{'op': 'grid', 'rows': grid.tolist(), 'x': 0, 'y': 0, 'layer': 0}]})
        offset += count
    return offset


def build(kinds=None):
    # Maintained source: pinned SpriteMaker projects; the legacy drawings remain for reference.
    from spritemaker_enemy_export import preserve
    preserve()


def refresh():
    # Maintained source: pinned SpriteMaker projects; the legacy drawings remain for reference.
    from spritemaker_enemy_export import preserve
    preserve()


def cel_grid(cel, w=W, h=H):
    if 'rle' in cel:
        runs = cel['rle']
        return np.repeat(np.array(runs[1::2], dtype=np.uint8), runs[0::2]).reshape(h, w)
    return np.array(cel['grid'], dtype=np.uint8)


def atlas_path(kind):
    return ASSETS / f'cathedral_{kind}.png'


def export(kinds=None):
    # Maintained source: pinned SpriteMaker projects. The Cathedral bank is shared, so only the Forge kinds are written, and
    # the Empty Seat shades that borrow Kettil's and Eldmarr's atlases are refreshed afterwards (the Firelord keeps its own art).
    from spritemaker_enemy_export import run
    run('export', 'cathedral', [k for k in (kinds or KINDS) if k in KINDS])
    import boss_add_art_aliases
    boss_add_art_aliases.main()


def verify(kinds=None):
    from spritemaker_enemy_export import run
    run('verify', 'cathedral', [k for k in (kinds or KINDS) if k in KINDS])


def preview():
    OUT.mkdir(parents=True, exist_ok=True)
    cols = [('idle', 0), ('attack', 2), ('attack', 4), ('die', 4), ('die', 7)]
    sheet = Image.new('RGBA', (len(cols) * 192, len(KINDS) * 184), '#212b3d')
    d = ImageDraw.Draw(sheet)
    for r, kind in enumerate(KINDS):
        data = frames(kind)
        for c, (clip, n) in enumerate(cols):
            sheet.alpha_composite(rgba(data[clip][n]), (c * 192, r * 184))
        d.text((8, r * 184 + 170), NAMES[kind], fill='white')
    sheet.save(OUT / 'poses.png')
    print(OUT / 'poses.png')


def extents():
    global STRICT
    STRICT = False
    for kind in KINDS:
        data = frames(kind)
        idle_b = rgba(data['idle'][0]).getbbox()
        print(kind, 'idle', idle_b, 'wxh:', idle_b[2]-idle_b[0], 'x', idle_b[3]-idle_b[1], 'raw lowest vs anchor', LOWEST[kind])
    if BAD:
        print('BAD', BAD)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'preview'
    {'preview': preview, 'extents': extents, 'build': build, 'refresh': refresh, 'export': export, 'verify': verify}[cmd]()
