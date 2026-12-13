#!/usr/bin/env python3
"""Render and wire all 1,250 bespoke class equipment & weapon atlases, race death atlases, bounds, Gnome grips, and icons.

Usage:
  python3 scripts/make_bespoke_class_gear.py --preview     # Render visual showcase sheets in test-results/bespoke-class-gear/
  python3 scripts/make_bespoke_class_gear.py               # Build all 10 rigs (2,500 worn + 5,000 race-die pairs + 1,250 icons)
  python3 scripts/make_bespoke_class_gear.py --force       # Re-render even if PNGs exist
"""
import argparse
import base64
from concurrent.futures import ProcessPoolExecutor
import importlib
import json
from pathlib import Path
import sys
import time

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'client/assets'
OUT = ROOT / 'test-results/bespoke-class-gear'
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(ROOT / 'scripts/race-art/human-race-20261129/body'))

import bespoke_class_gear as catalog  # noqa: E402
import bespoke_class_shapes as shapes  # noqa: E402
import cel_common as cc  # noqa: E402
import death as human_death  # noqa: E402

MOTH_POSES = [
    dict(lean=-12, twist=10, root=(0, 1, -2), handL=(-20, 6, 62), handR=(19, 8, 66), footL=(-5, 3, 4), footR=(6, -3, 4)),
    dict(lean=-24, twist=14, root=(0, 4, -9), handL=(-23, 6, 69), handR=(21, 10, 78), footL=(-6, 8, 4), footR=(8, -2, 4)),
    dict(lean=-50, twist=10, root=(0, 13, -15), handL=(-27, 9, 72), handR=(24, 12, 76), footL=(-7, 31, 11), footR=(8, 14, 4)),
    dict(lean=-76, twist=4, root=(0, 24, -22), handL=(-28, 11, 68), handR=(27, 10, 70), footL=(-8, 51, 29), footR=(9, 52, 19)),
    dict(lean=-90, twist=0, root=(0, 31, -31), handL=(-31, -1, 66), handR=(30, -1, 68), footL=(-12, 64, 4), footR=(11, 64, 4)),
    dict(lean=-82, twist=-2, root=(0, 31, -27), handL=(-27, 6, 68), handR=(25, 5, 66), footL=(-11, 62, 14), footR=(10, 63, 10)),
    dict(lean=-90, twist=-5, root=(0, 31, -31), handL=(-28, -1, 74), handR=(26, -1, 54), footL=(-11, 64, 5), footR=(8, 64, 4)),
    dict(lean=-90, twist=-7, root=(0, 31, -31.5), handL=(-27, -2, 77), handR=(23, -2, 47), footL=(-12, 64, 4), footR=(6, 64.5, 4)),
]


def _frame_box_bytes(idx: np.ndarray) -> bytes:
    ys, xs = np.nonzero(idx)
    if len(xs) == 0:
        return bytes((0, 0, 0, 0))
    x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())
    return bytes((x0, y0, x1 - x0 + 1, y1 - y0 + 1))


def _encode_depth_into(dst: np.ndarray, y0: int, x0: int, idx: np.ndarray, depth: np.ndarray):
    mask = idx > 0
    encoded = np.full((160, 160), 65535, np.uint16)
    encoded[mask] = np.clip(np.round((depth[mask] + 512.0) * 64.0), 0, 65534).astype(np.uint16)
    view = dst[y0:y0 + 160, x0:x0 + 160]
    view[:, :, 0] = (encoded >> 8).astype(np.uint8)
    view[:, :, 1] = (encoded & 255).astype(np.uint8)
    view[:, :, 2] = 0


def export_rig(args):
    cls, gender, force = args
    t0 = time.time()
    human_death._straight_legs(cc)
    module = importlib.import_module(shapes.MODULES[cls])
    orig_die = module.CLIPS['die'][2]

    def h_die_fn(k):
        out = {**orig_die(k), **human_death.pose(cc, k)}
        if k == 1 and 'staff' in module.DEFAULT:
            out['staff'] = (0.02, 0.42, 1)
        return out

    def m_die_fn(k):
        return {**orig_die(k), **MOTH_POSES[k], 'ground': False}

    stem = shapes.META[cls] + ('_f' if gender == 'female' else '')
    meta = json.loads((ASSETS / f'{stem}_sprites.txt').read_text())

    # Precompute all 272 normal poses + 64 human_die + 64 mothkin_die poses ONCE (~1.5 MB RAM).
    normal_poses = []
    for clip_name, clip_meta in meta['clips'].items():
        row0 = clip_meta['row0']
        n_frames = clip_meta['n']
        for di, facing in enumerate(cc.DIRS):
            for k in range(n_frames):
                pd = shapes.compute_pose(cls, gender, clip_name, facing, k)
                normal_poses.append((clip_name, row0 + di, k, pd))

    hdie_poses = []
    mdie_poses = []
    for di, facing in enumerate(cc.DIRS):
        for k in range(8):
            hdie_poses.append((di, k, shapes.compute_pose(cls, gender, 'die', facing, k, die_override=h_die_fn)))
            mdie_poses.append((di, k, shapes.compute_pose(cls, gender, 'die', facing, k, die_override=m_die_fn)))

    # Reusable buffers so peak worker memory stays under ~90 MB.
    atlas_rgba = np.zeros((6400, 1280, 4), np.uint8)
    atlas_dep = np.zeros((6400, 1280, 3), np.uint8)
    die_rgba = np.zeros((1280, 1280, 4), np.uint8)
    die_dep = np.zeros((1280, 1280, 3), np.uint8)

    parts_out = {}
    bounds_out = {}
    hdie_out = {}
    mdie_out = {}
    rendered = 0

    for tier in range(50):
        variant = shapes.variant_of(cls, tier)
        for kind in shapes.KINDS:
            slot = shapes.SLOT_OF[kind]
            part = f'{slot}_{variant}'
            prefix = f'{cls}_{"f_" if gender == "female" else ""}bespoke_{tier + 1:02d}_{slot}'
            png_path = ASSETS / f'{prefix}.png'
            dep_path = ASSETS / f'{prefix}_depth.png'
            h_png_path = ASSETS / f'{prefix}_human_die.png'
            h_dep_path = ASSETS / f'{prefix}_human_die_depth.png'
            m_png_path = ASSETS / f'{prefix}_mothkin_die.png'
            m_dep_path = ASSETS / f'{prefix}_mothkin_die_depth.png'
            icon_path = ASSETS / f'gear_icon_{shapes.item_id_of(cls, kind, tier)}.png'

            if gender == 'male' and (force or not icon_path.exists()):
                shapes.render_icon(cls, kind, tier).save(icon_path, compress_level=6)

            if (not force and png_path.exists() and dep_path.exists()
                    and h_png_path.exists() and h_dep_path.exists()
                    and m_png_path.exists() and m_dep_path.exists()):
                parts_out[part] = {'png': png_path.name, 'depth': dep_path.name}
                continue

            _, _, rgba_pal = shapes.palette_for(cls, kind, tier)

            # 1. Normal 272-frame atlas
            atlas_rgba.fill(0)
            atlas_dep[:, :, :2] = 255
            atlas_dep[:, :, 2] = 0
            b_norm = bytearray()
            for clip_name, row_idx, k, pd in normal_poses:
                idx, depth = shapes.render_with_pose(cls, kind, tier, pd, clip_name, k)
                assert idx.any(), f'Blank frame: {cls}/{gender}/{part}/{clip_name}/{row_idx}/{k}'
                assert not (idx[[0, -1], :].any() or idx[:, [0, -1]].any()), (
                    f'Clipped frame: {cls}/{gender}/{part}/{clip_name}/row{row_idx}/{k}'
                )
                b_norm += _frame_box_bytes(idx)
                y0, x0 = row_idx * 160, k * 160
                atlas_rgba[y0:y0 + 160, x0:x0 + 160] = rgba_pal[idx]
                _encode_depth_into(atlas_dep, y0, x0, idx, depth)

            Image.fromarray(atlas_rgba, 'RGBA').save(png_path, compress_level=3)
            Image.fromarray(atlas_dep, 'RGB').save(dep_path, compress_level=3)
            parts_out[part] = {'png': png_path.name, 'depth': dep_path.name}
            bounds_out[part] = base64.b64encode(bytes(b_norm)).decode()

            # 2. Human stiff-fall 64-frame death atlas
            die_rgba.fill(0)
            die_dep[:, :, :2] = 255
            die_dep[:, :, 2] = 0
            b_hdie = bytearray()
            for di, k, pd in hdie_poses:
                idx, depth = shapes.render_with_pose(cls, kind, tier, pd, 'die', k)
                assert idx.any(), f'Blank human_die: {cls}/{gender}/{part}/{di}/{k}'
                assert not (idx[[0, -1], :].any() or idx[:, [0, -1]].any()), (
                    f'Clipped human_die: {cls}/{gender}/{part}/dir{di}/{k}'
                )
                b_hdie += _frame_box_bytes(idx)
                y0, x0 = di * 160, k * 160
                die_rgba[y0:y0 + 160, x0:x0 + 160] = rgba_pal[idx]
                _encode_depth_into(die_dep, y0, x0, idx, depth)

            Image.fromarray(die_rgba, 'RGBA').save(h_png_path, compress_level=3)
            Image.fromarray(die_dep, 'RGB').save(h_dep_path, compress_level=3)
            hdie_out[part] = {
                'png': h_png_path.name,
                'depth': h_dep_path.name,
                'bounds': base64.b64encode(bytes(b_hdie)).decode(),
            }

            # 3. Mothkin/Tidekin flat-fall 64-frame death atlas
            die_rgba.fill(0)
            die_dep[:, :, :2] = 255
            die_dep[:, :, 2] = 0
            b_mdie = bytearray()
            for di, k, pd in mdie_poses:
                idx, depth = shapes.render_with_pose(cls, kind, tier, pd, 'die', k)
                assert idx.any(), f'Blank mothkin_die: {cls}/{gender}/{part}/{di}/{k}'
                assert not (idx[[0, -1], :].any() or idx[:, [0, -1]].any()), (
                    f'Clipped mothkin_die: {cls}/{gender}/{part}/dir{di}/{k}'
                )
                b_mdie += _frame_box_bytes(idx)
                y0, x0 = di * 160, k * 160
                die_rgba[y0:y0 + 160, x0:x0 + 160] = rgba_pal[idx]
                _encode_depth_into(die_dep, y0, x0, idx, depth)

            Image.fromarray(die_rgba, 'RGBA').save(m_png_path, compress_level=3)
            Image.fromarray(die_dep, 'RGB').save(m_dep_path, compress_level=3)
            mdie_out[part] = {
                'png': m_png_path.name,
                'depth': m_dep_path.name,
                'bounds': base64.b64encode(bytes(b_mdie)).decode(),
            }
            rendered += 1

        if (tier + 1) % 10 == 0:
            print(f'[{stem}] {tier + 1}/50 sets exported ({time.time() - t0:.1f}s)', flush=True)

    return {
        'cls': cls,
        'gender': gender,
        'stem': stem,
        'parts': parts_out,
        'bounds': bounds_out,
        'hdie': hdie_out,
        'mdie': mdie_out,
        'rendered': rendered,
    }


def _composite_dressed(cls: str, gender: str, tier: int, key: tuple[str, str, int]) -> Image.Image:
    stem = shapes.META[cls] + ('_f' if gender == 'female' else '')
    meta = json.loads((ASSETS / f'{stem}_sprites.txt').read_text())
    clip, facing, k = key
    box = (
        k * 160,
        (meta['clips'][clip]['row0'] + cc.DIRS.index(facing)) * 160,
        (k + 1) * 160,
        (meta['clips'][clip]['row0'] + cc.DIRS.index(facing) + 1) * 160,
    )
    body_part = 'body_hat' if 'body_hat' in meta['parts'] else 'body'
    body = meta['parts'][body_part]
    with Image.open(ASSETS / body['png']) as im:
        rgba = np.array(im.crop(box).convert('RGBA'))
    with Image.open(ASSETS / body['depth']) as im:
        dep = np.array(im.crop(box).convert('RGB')).astype(np.int32)
    z_buf = (dep[:, :, 0] * 256 + dep[:, :, 1]) / 64.0 - 512.0
    z_buf[rgba[:, :, 3] == 0] = np.inf

    pd = shapes.compute_pose(cls, gender, clip, facing, k)
    for kind in ('armor', 'shoulders', 'gloves', 'headgear', 'weapon'):
        _, _, rgba_pal = shapes.palette_for(cls, kind, tier)
        idx, z = shapes.render_with_pose(cls, kind, tier, pd, clip, k)
        take = (idx > 0) & (z <= z_buf)
        rgba[take] = rgba_pal[idx[take]]
        z_buf[take] = z[take]
    return Image.fromarray(rgba, 'RGBA')


def preview():
    OUT.mkdir(parents=True, exist_ok=True)
    font = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
    sample_tiers = [0, 6, 17, 28, 37, 49]  # Showcases diverse structural families across L1..L99
    sheet = Image.new('RGB', (280 + len(sample_tiers) * 260, 110 + len(shapes.CLASSES) * 300), '#18242c')
    draw = ImageDraw.Draw(sheet)
    draw.text((24, 18), 'BESPOKE CLASS EQUIPMENT & WEAPONS — 1,250 UNIQUE PIECES (L1–99)', font=font(26), fill='#ffe29e')
    draw.text((24, 56), 'Sample tiers across all 5 classes (male idle/SE + female attack/S): unique form, colour & silhouette',
              font=font(17), fill='#b8c9d4')

    for col, tier in enumerate(sample_tiers):
        lv, rar = shapes.TIERS[tier]
        theme = catalog.TIER_THEMES[tier][0]
        draw.text((285 + col * 260, 84), f'T{tier + 1:02d} L{lv} ({rar}) {theme}', font=font(14), fill='#e5c98b')

    for row, cls in enumerate(shapes.CLASSES):
        y = 112 + row * 295
        draw.rounded_rectangle((16, y, sheet.width - 16, y + 282), radius=12, fill='#23343f', outline='#6a808c', width=2)
        draw.text((30, y + 120), cls.upper(), font=font(22), fill='#ffd88a')
        for col, tier in enumerate(sample_tiers):
            x = 270 + col * 260
            m_im = _composite_dressed(cls, 'male', tier, ('idle', 'SE', 0)).crop((24, 8, 136, 136)).resize((124, 142), Image.Resampling.NEAREST)
            f_im = _composite_dressed(cls, 'female', tier, ('attack', 'S', 4)).crop((16, 4, 144, 136)).resize((128, 132), Image.Resampling.NEAREST)
            sheet.paste(m_im, (x, y + 12), m_im)
            sheet.paste(f_im, (x + 124, y + 18), f_im)
            # Paste the 5 bespoke 48x48 icons underneath the two figures
            for ki, kind in enumerate(shapes.KINDS):
                ic = shapes.render_icon(cls, kind, tier)
                sheet.paste(ic, (x + 6 + ki * 49, y + 222), ic)

    hero_file = OUT / 'bespoke_heroes_and_icons_showcase.png'
    sheet.save(hero_file)
    print(hero_file, flush=True)


def wire_metadata(results):
    for r in results:
        stem = r['stem']
        # 1. _sprites.txt
        sp_path = ASSETS / f'{stem}_sprites.txt'
        meta = json.loads(sp_path.read_text())
        meta['parts'].update(r['parts'])
        meta['lazyParts'] = sorted(set(meta.get('lazyParts', [])) | set(r['parts']))
        for part in r['parts']:
            meta.setdefault('gearSources', {})[part] = 'scripts/bespoke_class_shapes.py'
        sp_path.write_text(json.dumps(meta, indent=2) + '\n')

        # 2. _bounds.txt (keep key order identical to meta['parts'] so sprite_bounds.py --check is byte-identical)
        if r['bounds']:
            bd_path = ASSETS / f'{stem}_bounds.txt'
            if bd_path.exists():
                bd = json.loads(bd_path.read_text())
                bd['parts'].update(r['bounds'])
                bd['parts'] = {k: bd['parts'][k] for k in meta['parts'] if k in bd['parts']}
                bd_path.write_text(json.dumps(bd, separators=(',', ':')) + '\n')

        # 3. _human_die.txt and _mothkin_die.txt
        for tag, key in (('human_die', 'hdie'), ('mothkin_die', 'mdie')):
            if r[key]:
                dp = ASSETS / f'{stem}_{tag}.txt'
                if dp.exists():
                    dm = json.loads(dp.read_text())
                    dm['parts'].update(r[key])
                    dp.write_text(json.dumps(dm, separators=(',', ':')) + '\n')

    # 4. Gnome fit grip tables (Mage staves held in 'L', Priest maces held in 'R')
    for cls, hand in (('mage', 'L'), ('priest', 'R')):
        for suffix in ('', '_f'):
            gf_path = ASSETS / f'{cls}{suffix}_gnome_fit.txt'
            if gf_path.exists():
                gf = json.loads(gf_path.read_text())
                grip = gf.setdefault('grip', {})
                for tier in range(50):
                    grip[f'weapon_{shapes.variant_of(cls, tier)}'] = hand
                gf_path.write_text(json.dumps(gf, separators=(',', ':')) + '\n')


def build(force=False, workers=3):
    t0 = time.time()
    jobs = [(cls, gender, force) for cls in shapes.CLASSES for gender in ('male', 'female')]
    with ProcessPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(export_rig, jobs))
    wire_metadata(results)
    icons_wired = catalog.append_icons()
    total_rendered = sum(r['rendered'] for r in results)
    print(f'Completed in {time.time() - t0:.1f}s: {total_rendered} rig-pieces rendered, {icons_wired} bespoke icons wired.', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--preview', action='store_true')
    parser.add_argument('--force', action='store_true')
    parser.add_argument('--workers', type=int, default=3)
    args = parser.parse_args()
    if args.preview:
        preview()
    else:
        build(force=args.force, workers=args.workers)
