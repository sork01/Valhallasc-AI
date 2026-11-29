"""The old and new death side by side, facing east:  death_gif.py out.gif [--female]"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import gamerig as g
import human_body as hb
import old, gear

font = ImageFont.load_default(size=20)
rigs = [gear.Rig(cls, g.maker(cls)) for cls in g.CLASSES]      # maker() installs the new fall
facing, K, T = 'E', 2, 44      # crop: the top T rows of a death frame are always empty
def old_frame(rig, clip, k):
    return old.released(rig.cls, clip, facing, k, False)[2].copy()
def new_frame(rig, clip, k, dressed):
    reference = old.reference(rig.cls, clip, facing, k, False)
    (index, z), palette = hb.render(rig.cls, clip, facing, k, False, reference)
    pic = gear.rgba_of(palette)[index]; pic[index == 0] = 0
    if dressed:
        first = lambda slot: next((p for p in rig.meta['parts'] if p.startswith(slot + '_')), None)
        best = np.where(index > 0, gear.encode(index, z).astype(int), 1 << 30)
        for part in (first('armor'), first('weapon')):
            colour, depth = rig.render(part, clip, facing, k)
            take = (colour[..., 3] > 0) & (depth.astype(int) <= best)
            pic[take], best[take] = colour[take], depth[take]
    return pic
rows = [('Death in the game today', lambda r, c, k: old_frame(r, c, k)), ('NEW death, no gear', lambda r, c, k: new_frame(r, c, k, False)),
        ('NEW death, starting gear', lambda r, c, k: new_frame(r, c, k, True))]
steps = [('idle', 0)] + [('die', k) for k in range(8)]
frames = []
for clip, k in steps:
    sheet = Image.new('RGB', (160 * K * 5, (160 - T) * K * 3), '#3f5c48')
    for r, (label, draw) in enumerate(rows):
        for c, rig in enumerate(rigs):
            # the released atlas holds today's fall; the new one comes from the art source
            img = Image.fromarray(np.ascontiguousarray(draw(rig, clip, k)), 'RGBA').crop((0, T, 160, 160))
            img = img.resize((160 * K, (160 - T) * K), Image.Resampling.NEAREST)
            sheet.paste(img, (c * 160 * K, r * (160 - T) * K), img)
        ImageDraw.Draw(sheet).text((8, r * (160 - T) * K + 6), label, fill='white', font=font)
    frames.append(sheet)
frames[0].save(sys.argv[1], save_all=True, append_images=frames[1:], loop=0,
               duration=[900] + [140] * 7 + [1800])
