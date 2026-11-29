"""Death contact sheet of the released class art in the new pose: pose_preview.py out.png cls... [--female]"""
import sys
import numpy as np
from PIL import Image, ImageDraw
import gamerig as g

out, classes = sys.argv[1], sys.argv[2:]
rows = []
for cls in classes:
    m = g.maker(cls)
    sheet = m.SHEET
    tier = m.SLOTS['armor'][0] if cls != 'priest' else None
    worn = dict(sheet.default_equip)
    first = lambda slot: next((p for p in sheet.all_parts if p.startswith(slot + '_')), None)
    parts = ['body'] + [p for p in (first('armor'), first('shoulders'), first('gloves'), first('head'), first('weapon')) if p]
    for facing in ('S', 'SE', 'E', 'N', 'W'):
        row = Image.new('RGBA', (160 * 8, 160), '#487048')
        for k in range(8):
            raw = m.render_frame('die', facing, k)
            best = np.full((160, 160), np.inf); pic = np.zeros((160, 160, 4), np.uint8)
            for part in parts:
                if cls == 'assassin' and not g.FEMALE and part in ('body', 'armor_shadow', 'weapon_daggers'):
                    idx, z = m.render_body_frame('die', facing, k) if part == 'body' else m.old.render_frame('die', facing, k)[part]
                    pal = m.old.PALETTE
                    pal = np.array([[int(c[j:j + 2], 16) for j in (1, 3, 5)] + [0 if n == 0 else 255] for n, c in enumerate(pal)], np.uint8)
                    if part == 'body': pal = sheet.pal
                elif part not in raw:
                    continue
                else:
                    (idx, z), pal = raw[part], sheet.pal
                take = (idx > 0) & (z <= best); pic[take] = pal[idx[take]]; best[take] = z[take]
            img = Image.fromarray(pic, 'RGBA'); row.alpha_composite(img, (k * 160, 0))
            edge = pic[[0, -1], :, 3].any() or pic[:, [0, -1], 3].any()
            ImageDraw.Draw(row).text((k * 160 + 3, 3), f'{cls} {facing} {k}' + (' EDGE' if edge else ''), fill='red' if edge else 'white')
        rows.append(row)
s = Image.new('RGBA', (1280, 160 * len(rows)))
for i, r in enumerate(rows):
    s.paste(r, (0, i * 160))
s.save(out)
