"""Lineups for the owner, one per body:  lineup.py out.png [--female]
Rows: the game today (no gear), new (no gear), new in starting gear, new from the back. Columns: the five classes."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import gamerig as g
import human_body as hb
import old, gear

K, W, H, X, Y = 5, 76, 128, 42, 6      # scale and the crop of each frame
LABELS = ['In the game today', 'NEW, no gear', 'NEW, starting gear', 'NEW, from the back']
sheet = Image.new('RGBA', (170 + W * K * 5, 40 + H * K * 4), '#3f5c48')
draw = ImageDraw.Draw(sheet)
font = ImageFont.load_default(size=22)
for r, label in enumerate(LABELS):
    draw.text((8, 40 + r * H * K + H * K // 2), label.replace(', ', ',\n'), fill='white', font=font)
for c, cls in enumerate(g.CLASSES):
    rig = gear.Rig(cls, g.maker(cls))
    draw.text((170 + c * W * K + 130, 8), cls.title(), fill='white', font=font)
    first = lambda slot: next((p for p in rig.meta['parts'] if p.startswith(slot + '_')), None)
    starter = [p for p in (first('armor'), first('weapon')) if p]
    for r, (facing, parts, new) in enumerate([('S', [], False), ('S', [], True), ('SE', starter, True), ('NW', [], True)]):
        reference = old.released(cls, 'idle', facing, 0, False)
        if new:
            (index, z), palette = hb.render(cls, 'idle', facing, 0, False, reference[:2])
            pic = gear.rgba_of(palette)[index]
            pic[index == 0] = 0
            best = np.where(index > 0, gear.encode(index, z).astype(int), 1 << 30)
            for part in parts:
                colour, depth = rig.render(part, 'idle', facing, 0)
                take = (colour[..., 3] > 0) & (depth.astype(int) <= best)
                pic[take], best[take] = colour[take], depth[take]
        else:
            pic = reference[2]
        img = Image.fromarray(np.ascontiguousarray(pic), 'RGBA').crop((X, Y, X + W, Y + H)).resize((W * K, H * K), Image.Resampling.NEAREST)
        sheet.alpha_composite(img, (170 + c * W * K, 40 + r * H * K))
sheet.convert('RGB').save(sys.argv[1], optimize=True)
