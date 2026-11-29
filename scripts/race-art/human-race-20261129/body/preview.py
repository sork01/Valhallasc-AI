"""Quick contact sheets from source: preview.py out.png mode [cls ...] [--female]
mode: turn (8 facings idle, bare then dressed), die (bare and dressed, 4 facings), face (head close-ups), walk"""
import sys
import numpy as np
from PIL import Image, ImageDraw
import gamerig as g
import human_body as hb
import old as ref
import gear

cc = g.cc
out, mode, classes = sys.argv[1], sys.argv[2], sys.argv[3:] or list(g.CLASSES)


def worn(cls, rig):
    sheet = rig.meta['parts']
    first = lambda slot: next((p for p in sheet if p.startswith(slot + '_')), None)
    return [p for p in (first('armor'), first('shoulders'), first('gloves'), first('head'), first('weapon')) if p]


def frame(cls, rig, clip, facing, k, dressed):
    parts = worn(cls, rig) if dressed else []
    hat = any(p.startswith('head_') for p in parts) and (g.FEMALE or True)
    (index, depth), palette = hb.render(cls, clip, facing, k, hat, ref.reference(cls, clip, facing, k, hat and g.FEMALE))
    rgba = gear.rgba_of(palette)[index]
    z = gear.encode(index, depth).astype(int)
    best = np.where(index > 0, z, 1 << 30)
    pic = np.where((index > 0)[..., None], rgba, 0).astype(np.uint8)
    for part in parts:
        c, d = rig.render(part, clip, facing, k)
        take = (c[..., 3] > 0) & (d.astype(int) <= best)
        pic[take], best[take] = c[take], d[take]
    return Image.fromarray(pic, 'RGBA')


def old_bare(cls, clip, facing, k):
    return Image.fromarray(ref.released(cls, clip, facing, k, False)[2].copy(), 'RGBA')


rows = []
for cls in classes:
    rig = gear.Rig(cls, g.maker(cls))
    if mode == 'turn':
        for dressed in (None, False, True):
            row = Image.new('RGBA', (1280, 160), '#487048')
            for i, facing in enumerate(cc.DIRS):
                img = old_bare(cls, 'idle', facing, 0) if dressed is None else frame(cls, rig, 'idle', facing, 0, dressed)
                row.alpha_composite(img, (i * 160, 0))
            ImageDraw.Draw(row).text((3, 3), f"{rig.stem} {'released' if dressed is None else 'new dressed' if dressed else 'new'}", fill='white')
            rows.append(row)
    elif mode == 'face':
        row = Image.new('RGBA', (1280, 160), '#487048')
        for i, (facing, new) in enumerate([('S', 0), ('S', 1), ('SE', 0), ('SE', 1), ('E', 0), ('E', 1), ('NE', 1), ('N', 1)]):
            img = frame(cls, rig, 'idle', facing, 0, False) if new else old_bare(cls, 'idle', facing, 0)
            row.alpha_composite(img.crop((52, 4, 108, 60)).resize((160, 160), Image.Resampling.NEAREST), (i * 160, 0))
        ImageDraw.Draw(row).text((3, 3), rig.stem, fill='white')
        rows.append(row)
    elif mode == 'zoom':
        row = Image.new('RGBA', (1280, 480), '#487048')
        for i, (facing, new) in enumerate([('S', 0), ('S', 1), ('SE', 0), ('SE', 1), ('E', 1), ('NW', 0), ('NW', 1), ('N', 1)]):
            img = frame(cls, rig, 'idle', facing, 0, False) if new else old_bare(cls, 'idle', facing, 0)
            row.alpha_composite(img.crop((53, 4, 107, 124)).resize((216, 480), Image.Resampling.NEAREST).crop((28, 0, 188, 480)), (i * 160, 0))
        ImageDraw.Draw(row).text((3, 3), rig.stem, fill='white')
        rows.append(row)
    elif mode in ('die', 'walk', 'attack'):
        n = rig.meta['clips'][mode]['n']
        for facing in (('S', 'SE', 'E', 'N') if mode == 'die' else ('SE', 'E', 'NW')):
            for dressed in (False, True):
                row = Image.new('RGBA', (160 * 8, 160), '#487048')
                for k in range(n):
                    row.alpha_composite(frame(cls, rig, mode, facing, k, dressed), (k * 160, 0))
                ImageDraw.Draw(row).text((3, 3), f'{rig.stem} {mode} {facing}', fill='white')
                rows.append(row)
sheet = Image.new('RGBA', (1280, 160 * len(rows)))
for i, row in enumerate(rows):
    sheet.paste(row, (0, i * 160))
scale = 2 if mode in ('turn', 'face') else 1
if mode == 'zoom':
    h = 480
    sheet = Image.new('RGBA', (1280, h * len(rows)))
    for i, row in enumerate(rows):
        sheet.paste(row, (0, i * h))
sheet.resize((sheet.width * scale, sheet.height * scale), Image.Resampling.NEAREST).save(out)
