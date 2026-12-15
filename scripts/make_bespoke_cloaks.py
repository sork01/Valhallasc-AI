#!/usr/bin/env python3
"""Render and wire all 50 bespoke cloak atlases across all 10 rigs, race death atlases, bounds, and 48x48 icons.

Usage:
  python3 scripts/make_bespoke_cloaks.py --preview     # Render visual showcase sheet of all 50 cloaks in test-results/bespoke-cloaks/
  python3 scripts/make_bespoke_cloaks.py               # Build all 10 rigs (500 worn + 1,000 race-die pairs + 50 icons)
  python3 scripts/make_bespoke_cloaks.py --force       # Re-render even if PNGs exist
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
OUT = ROOT / 'test-results/bespoke-cloaks'
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(ROOT / 'scripts/race-art/human-race-20261129/body'))

import bespoke_cloaks as catalog  # noqa: E402
import bespoke_cloak_shapes as shapes  # noqa: E402
import cel_common as cc  # noqa: E402
import death as human_death  # noqa: E402
import make_bespoke_class_gear as class_pipeline  # noqa: E402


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
        return {**orig_die(k), **class_pipeline.MOTH_POSES[k], 'ground': False}

    stem = shapes.META[cls] + ('_f' if gender == 'female' else '')
    meta = json.loads((ASSETS / f'{stem}_sprites.txt').read_text())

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
        variant = shapes.variant_of(tier)
        part = f'cloak_{variant}'
        prefix = f'{cls}_{"f_" if gender == "female" else ""}bespoke_cloak_{tier + 1:02d}'
        png_path = ASSETS / f'{prefix}.png'
        dep_path = ASSETS / f'{prefix}_depth.png'
        h_png_path = ASSETS / f'{prefix}_human_die.png'
        h_dep_path = ASSETS / f'{prefix}_human_die_depth.png'
        m_png_path = ASSETS / f'{prefix}_mothkin_die.png'
        m_dep_path = ASSETS / f'{prefix}_mothkin_die_depth.png'
        icon_path = ASSETS / f'gear_icon_{shapes.item_id_of(tier)}.png'

        if cls == 'warrior' and gender == 'male' and (force or not icon_path.exists()):
            shapes.render_icon(tier).save(icon_path, compress_level=6)

        if (not force and png_path.exists() and dep_path.exists()
                and h_png_path.exists() and h_dep_path.exists()
                and m_png_path.exists() and m_dep_path.exists()):
            parts_out[part] = {'png': png_path.name, 'depth': dep_path.name}
            continue

        _, _, rgba_pal = shapes.palette_for(tier)

        # 1. Normal 272-frame atlas
        atlas_rgba.fill(0)
        atlas_dep[:, :, :2] = 255
        atlas_dep[:, :, 2] = 0
        b_norm = bytearray()
        for clip_name, row_idx, k, pd in normal_poses:
            idx, depth = shapes.render_with_pose(tier, pd, clip_name, k)
            assert idx.any(), f'Blank frame: {cls}/{gender}/{part}/{clip_name}/row{row_idx}/{k}'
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
            idx, depth = shapes.render_with_pose(tier, pd, 'die', k)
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
            idx, depth = shapes.render_with_pose(tier, pd, 'die', k)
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
            print(f'[{stem}] {tier + 1}/50 cloaks exported ({time.time() - t0:.1f}s)', flush=True)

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


def _composite_cloaked(cls: str, gender: str, tier: int, key: tuple[str, str, int]) -> Image.Image:
    stem = shapes.META[cls] + ('_f' if gender == 'female' else '')
    meta = json.loads((ASSETS / f'{stem}_sprites.txt').read_text())
    clip, facing, k = key
    box = (
        k * 160,
        (meta['clips'][clip]['row0'] + cc.DIRS.index(facing)) * 160,
        (k + 1) * 160,
        (meta['clips'][clip]['row0'] + cc.DIRS.index(facing) + 1) * 160,
    )
    with Image.open(ASSETS / meta['parts']['body']['png']) as im:
        rgba = np.array(im.crop(box).convert('RGBA'))
    with Image.open(ASSETS / meta['parts']['body']['depth']) as im:
        dep = np.array(im.crop(box).convert('RGB')).astype(np.int32)
    z_buf = (dep[:, :, 0] * 256 + dep[:, :, 1]) / 64.0 - 512.0
    z_buf[rgba[:, :, 3] == 0] = np.inf

    # Composite bespoke cloak + starter armor so we verify real depth layering from back & front!
    _, _, rgba_pal = shapes.palette_for(tier)
    pd = shapes.compute_pose(cls, gender, clip, facing, k)
    idx, z = shapes.render_with_pose(tier, pd, clip, k)
    take = (idx > 0) & (z <= z_buf)
    rgba[take] = rgba_pal[idx[take]]
    z_buf[take] = z[take]

    armor_key = next(p for p in meta['parts'] if p.startswith('armor_') and 'regear' not in p and 'bespoke' not in p and 'gm' not in p)
    with Image.open(ASSETS / meta['parts'][armor_key]['png']) as im:
        a_rgba = np.array(im.crop(box).convert('RGBA'))
    with Image.open(ASSETS / meta['parts'][armor_key]['depth']) as im:
        a_dep = np.array(im.crop(box).convert('RGB')).astype(np.int32)
    az = (a_dep[:, :, 0] * 256 + a_dep[:, :, 1]) / 64.0 - 512.0
    a_take = (a_rgba[:, :, 3] > 0) & (az < z_buf)
    rgba[a_take] = a_rgba[a_take]
    return Image.fromarray(rgba, 'RGBA')


def preview():
    OUT.mkdir(parents=True, exist_ok=True)
    font = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
    cols = 5
    rows = 10
    card_w, card_h = 372, 236
    sheet = Image.new('RGB', (32 + cols * card_w, 98 + rows * card_h), '#17232b')
    draw = ImageDraw.Draw(sheet)
    draw.text((24, 18), 'BESPOKE CLOAKS EXPANSION — ALL 50 UNIQUE CLOAKS (LEVELS 1–99)', font=font(26), fill='#ffe29e')
    draw.text((24, 54), '10 cuts x 5 collar/hood/mantle architectures x 7 motifs x 6 clasps x 50 palettes · Back (N), Walk (SE), Front Clasp (S) & 48x48 Icon',
              font=font(15), fill='#b8c9d4')

    rar_col = {'common': '#b6c2c9', 'uncommon': '#6ce07a', 'rare': '#6bb8ff', 'epic': '#d28aff'}
    for tier in range(50):
        c, r = tier % cols, tier // cols
        x0 = 16 + c * card_w
        y0 = 88 + r * card_h
        lv, rar = shapes.TIERS[tier]
        en_name, _ = catalog.CLOAK_NAMES[tier]
        cls = shapes.CLASSES[tier % 5]
        gender = 'female' if (tier % 2) else 'male'

        draw.rounded_rectangle((x0 + 4, y0 + 4, x0 + card_w - 4, y0 + card_h - 4),
                               radius=10, fill='#22333e', outline=rar_col[rar], width=2)
        draw.text((x0 + 12, y0 + 10), f'#{tier + 1:02d} L{lv} [{rar.upper()}]', font=font(13), fill=rar_col[rar])
        draw.text((x0 + 12, y0 + 28), en_name, font=font(13), fill='#f6e6c2')

        back_im = _composite_cloaked(cls, gender, tier, ('idle', 'N', 0)).crop((32, 20, 128, 136)).resize((104, 126), Image.Resampling.NEAREST)
        walk_im = _composite_cloaked(cls, gender, tier, ('walk', 'NW', 2)).crop((32, 20, 128, 136)).resize((104, 126), Image.Resampling.NEAREST)
        front_im = _composite_cloaked(cls, gender, tier, ('idle', 'S', 0)).crop((38, 20, 122, 136)).resize((88, 126), Image.Resampling.NEAREST)
        sheet.paste(back_im, (x0 + 8, y0 + 54), back_im)
        sheet.paste(walk_im, (x0 + 108, y0 + 54), walk_im)
        sheet.paste(front_im, (x0 + 206, y0 + 54), front_im)

        ic = shapes.render_icon(tier).resize((64, 64), Image.Resampling.NEAREST)
        draw.rounded_rectangle((x0 + 294, y0 + 84, x0 + 362, y0 + 152), radius=8, fill='#141f26', outline='#59707d', width=1)
        sheet.paste(ic, (x0 + 296, y0 + 86), ic)
        draw.text((x0 + 298, y0 + 158), f'{cls[:3]}/{gender[0]}', font=font(11), fill='#9ab0bd')

        draw.text((x0 + 40, y0 + 212), 'Back', font=font(11), fill='#8ea5b2')
        draw.text((x0 + 138, y0 + 212), 'Walk NW', font=font(11), fill='#8ea5b2')
        draw.text((x0 + 228, y0 + 212), 'Front', font=font(11), fill='#8ea5b2')
        draw.text((x0 + 314, y0 + 212), 'Icon', font=font(11), fill='#8ea5b2')

    out_path = OUT / 'bespoke_cloaks_50_showcase.png'
    sheet.save(out_path)
    print(out_path, flush=True)


def wire_metadata(results):
    for r in results:
        stem = r['stem']
        sp_path = ASSETS / f'{stem}_sprites.txt'
        meta = json.loads(sp_path.read_text())
        meta['parts'].update(r['parts'])
        meta['lazyParts'] = sorted(set(meta.get('lazyParts', [])) | set(r['parts']))
        for part in r['parts']:
            meta.setdefault('gearSources', {})[part] = 'scripts/bespoke_cloak_shapes.py'
        sp_path.write_text(json.dumps(meta, indent=2) + '\n')

        if r['bounds']:
            bd_path = ASSETS / f'{stem}_bounds.txt'
            if bd_path.exists():
                bd = json.loads(bd_path.read_text())
                bd['parts'].update(r['bounds'])
                bd['parts'] = {k: bd['parts'][k] for k in meta['parts'] if k in bd['parts']}
                bd_path.write_text(json.dumps(bd, separators=(',', ':')) + '\n')

        for tag, key in (('human_die', 'hdie'), ('mothkin_die', 'mdie')):
            if r[key]:
                dp = ASSETS / f'{stem}_{tag}.txt'
                if dp.exists():
                    dm = json.loads(dp.read_text())
                    dm['parts'].update(r[key])
                    dp.write_text(json.dumps(dm, separators=(',', ':')) + '\n')


def build(force=False, workers=3):
    t0 = time.time()
    jobs = [(cls, gender, force) for cls in shapes.CLASSES for gender in ('male', 'female')]
    with ProcessPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(export_rig, jobs))
    wire_metadata(results)
    icons_wired = catalog.append_icons()
    total_rendered = sum(r['rendered'] for r in results)
    print(f'Completed in {time.time() - t0:.1f}s: {total_rendered} rig-cloaks rendered, {icons_wired} bespoke cloak icons wired.', flush=True)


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
