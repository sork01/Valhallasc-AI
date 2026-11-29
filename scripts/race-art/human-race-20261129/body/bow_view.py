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


rows = [('idle', 0, ['weapon_shortbow']), ('idle', 0, ['armor_scout', 'weapon_shortbow']), ('walk', 2, ['weapon_shortbow']),
        ('walk', 6, ['armor_scout', 'weapon_shortbow']), ('attack', 4, ['armor_scout', 'weapon_shortbow'])]
sheet = Image.new('RGB', (8 * 320, len(rows) * 400), (205, 211, 214))
for r, (clip, k, parts) in enumerate(rows):
    for i, facing in enumerate(cc.DIRS):
        img = Image.fromarray(np.ascontiguousarray(shot(clip, facing, k, parts)), 'RGBA').crop((40, 40, 120, 140)).resize((320, 400), Image.Resampling.NEAREST)
        sheet.paste(img, (i * 320, r * 400), img)
        ImageDraw.Draw(sheet).text((i * 320 + 6, r * 400 + 6), f'{clip} {k} {facing}', fill=(0, 0, 0))
sheet.save(sys.argv[1])
