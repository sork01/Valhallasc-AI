"""Front views of the new bodies, no gear, for the owner:
front.py dump out.npy [--female]   (one gender per process)
front.py compose men.npy women.npy outdir"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

if sys.argv[1] == 'dump':
    out = sys.argv[2]
    import gamerig as g
    import human_body as hb
    import old, gear
    frames = []
    for cls in g.CLASSES:
        g.maker(cls)
        (index, z), palette = hb.render(cls, 'idle', 'S', 0, False, old.reference(cls, 'idle', 'S', 0, False))
        pic = gear.rgba_of(palette)[index]; pic[index == 0] = 0
        frames.append(pic)
    np.save(out, np.stack(frames))
else:
    men, women, outdir = np.load(sys.argv[2]), np.load(sys.argv[3]), sys.argv[4]
    names = ['Assassin', 'Mage', 'Hunter', 'Warrior', 'Priest']
    font = ImageFont.load_default(size=34)
    BG = (205, 211, 214)

    def top_of(pic):
        return int(np.nonzero(pic[..., 3].any(1))[0][0])

    def cell(pic, box, k):
        img = Image.fromarray(pic, 'RGBA').crop(box)
        img = img.resize((img.width * k, img.height * k), Image.Resampling.NEAREST)
        base = Image.new('RGB', img.size, BG)
        base.paste(img, (0, 0), img)
        return base

    for who, frames in (('men', men), ('women', women)):
        # heads: three on the first row, two on the second, so each face stays large on a normal screen
        k, w, h = 16, 32, 40
        sheet = Image.new('RGB', (w * k * 3, (h * k + 50) * 2), BG)
        for i, pic in enumerate(frames):
            x, y = (i % 3) * w * k + (w * k // 2 if i >= 3 else 0), (i // 3) * (h * k + 50)
            t = top_of(pic) - 1
            sheet.paste(cell(pic, (80 - w // 2, t, 80 + w // 2, t + h), k), (x, y + 50))
            ImageDraw.Draw(sheet).text((x + 20, y + 10), f'{names[i]} ({who[:-1] if who == "men" else "woman"})'.replace('(me)', '(man)'), fill=(20, 20, 30), font=font)
        sheet.save(f'{outdir}/faces-{who}.png', optimize=True)
        k, box = 9, (50, 6, 110, 128)
        w, h = box[2] - box[0], box[3] - box[1]
        sheet = Image.new('RGB', (w * k * 5, h * k + 50), BG)
        for i, pic in enumerate(frames):
            sheet.paste(cell(pic, box, k), (i * w * k, 50))
            ImageDraw.Draw(sheet).text((i * w * k + 20, 10), names[i], fill=(20, 20, 30), font=font)
        sheet.save(f'{outdir}/front-{who}.png', optimize=True)
