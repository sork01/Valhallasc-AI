"""New Hunter body, starting armour and bow, drawn from source with the fixed arm:  bow_view.py out.png [--female]"""
import sys
import numpy as np
from PIL import Image, ImageDraw
import gamerig as g
import human_body as hb
import old, gear

rig = gear.Rig('hunter', g.maker('hunter'))
cc = g.cc


def shot(clip, facing, k, parts):
    (index, z), palette = hb.render('hunter', clip, facing, k, False, old.reference('hunter', clip, facing, k, False))
    pic = gear.rgba_of(palette)[index]; pic[index == 0] = 0
    best = np.where(index > 0, gear.encode(index, z).astype(int), 1 << 30)
    for part in parts:
        c, d = rig.render(part, clip, facing, k)
        take = (c[..., 3] > 0) & (d.astype(int) <= best)
        pic[take], best[take] = c[take], d[take]
    return pic


sheet = Image.new('RGB', (8 * 320, 4 * 320), (205, 211, 214))
for r, facing in enumerate(('E', 'S', 'W', 'SE')):
    for k in range(8):
        img = Image.fromarray(np.ascontiguousarray(shot('walk', facing, k, ['armor_scout', 'weapon_shortbow'])), 'RGBA').resize((320, 320), Image.Resampling.NEAREST)
        sheet.paste(img, (k * 320, r * 320), img)
        ImageDraw.Draw(sheet).text((k * 320 + 6, r * 320 + 6), f'walk {k} {facing}', fill=(0, 0, 0))
sheet.save(sys.argv[1])
