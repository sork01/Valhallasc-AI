"""New heads from every facing that shows a face, then the fallen head:  angles.py out.png [--female]"""
import sys
import numpy as np
from PIL import Image, ImageDraw
import gamerig as g
import human_body as hb
import old, gear

SHOTS = [('idle', f, 0) for f in ('S', 'SE', 'SW', 'E', 'W')] + [('idle', 'SE', 4), ('walk', 'E', 3), ('die', 'SE', 7), ('die', 'E', 2), ('die', 'S', 7)]
rows = []
for cls in g.CLASSES:
    g.maker(cls)
    row = Image.new('RGB', (len(SHOTS) * 240, 240), (205, 211, 214))
    for i, (clip, facing, k) in enumerate(SHOTS):
        (index, z), palette = hb.render(cls, clip, facing, k, False, old.reference(cls, clip, facing, k, False))
        pic = gear.rgba_of(palette)[index]; pic[index == 0] = 0
        # centre the crop on the head
        p, psi, R, xf, joints = hb.pose_of(g.maker(cls), cls, clip, facing, k)
        c = g.cc.Ink(psi, g.cc.palette_of(g.maker(cls).MATS)[1]).project(xf((0, 0, 87)))[0]
        x, y = int(c[0]) - 20, int(c[1]) - 20
        img = Image.fromarray(pic, 'RGBA').crop((x, y, x + 40, y + 40)).resize((240, 240), Image.Resampling.NEAREST)
        row.paste(img, (i * 240, 0), img)
        ImageDraw.Draw(row).text((i * 240 + 4, 4), f'{cls} {clip} {facing} {k}', fill=(0, 0, 0))
    rows.append(row)
sheet = Image.new('RGB', (rows[0].width, 240 * len(rows)))
for i, row in enumerate(rows):
    sheet.paste(row, (0, i * 240))
sheet.save(sys.argv[1])
