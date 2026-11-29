"""Every worn piece in the Mothkin death poses: one 8x8 atlas (8 frames x 8 facings, die rows only) per part.

./export_die.py is driven by export_die_all.py, which sets MOTH_GAME to the source version each piece was drawn with:
    export_die.py parts.json [--female]          parts.json = ["<rig>/<part>", ...]
Writes ../valhalla/assets/<released stem>_mothkin_die{,_depth}.png and appends one line per part to
../die-report/<rig>.jsonl. Before trusting a source, the unchanged clips are compared with the released atlas.
"""
import base64, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
import gamerig as g
import gear

sys.path.append(str(g.GAME / 'scripts'))
OUT = Path(__file__).resolve().parent.parent / 'valhalla' / 'assets'
REPORT = OUT.parent.parent / 'die-report'
OUT.mkdir(parents=True, exist_ok=True); REPORT.mkdir(exist_ok=True)
CHECK = [('idle', 'SE', 0), ('walk', 'NW', 5), ('attack', 'S', 4), ('hurt', 'E', 1)]
BATCH = 24


def bounds(colour):
    """The client's sidecar rectangles (x0, y0, x1, y1 per frame, row major)."""
    out = bytearray()
    for row in range(8):
        for k in range(8):
            ys, xs = np.nonzero(colour[row * 160:(row + 1) * 160, k * 160:(k + 1) * 160, 3])
            out += bytes((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1) if len(xs) else (0, 0, 0, 0))
    return base64.b64encode(bytes(out)).decode()


wanted = json.loads(Path(sys.argv[1]).read_text())
for cls in g.CLASSES:
    rig_parts = [p.split('/')[1] for p in wanted if p.split('/')[0] == g.STEMS[cls]]
    if not rig_parts:
        continue
    rig = gear.Rig(cls, g.maker(cls))      # maker() installs the new death
    assert rig.meta['clips']['die']['n'] == 8
    rig_parts.sort(key=lambda p: rig.source(p) not in ('class', 'legacy'))      # class sheets render all parts at once
    for at in range(0, len(rig_parts), BATCH):
        batch = rig_parts[at:at + BATCH]
        off = {p: 0 for p in batch}
        for key in CHECK:
            for part in batch:
                colour, depth = rig.render(part, *key)
                live, live_depth = rig.released(part, *key)
                solid = (colour[..., 3] > 0) & (live[..., 3] > 0)
                wrong = ((colour != live).any(-1) & ((colour[..., 3] > 0) | (live[..., 3] > 0))) | (solid & (np.abs(depth.astype(int) - live_depth) > 1))
                off[part] = max(off[part], int(wrong.sum()))
        colour = {p: np.zeros((1280, 1280, 4), np.uint8) for p in batch}
        depth = {p: np.zeros((1280, 1280, 3), np.uint8) for p in batch}
        for p in batch:
            depth[p][..., :2] = 255
        edge = {p: [] for p in batch}
        for d, facing in enumerate(g.cc.DIRS):
            for k in range(8):
                for part in batch:
                    rgba, z = rig.render(part, 'die', facing, k)
                    opaque = rgba[..., 3] > 0
                    if opaque[[0, -1], :].any() or opaque[:, [0, -1]].any():
                        edge[part].append(f'{facing}/{k}')
                    box = (slice(d * 160, (d + 1) * 160), slice(k * 160, (k + 1) * 160))
                    colour[part][box] = np.where(opaque[..., None], rgba, 0)
                    depth[part][box][..., 0] = z >> 8
                    depth[part][box][..., 1] = z & 255
        with open(REPORT / f'{rig.stem}.jsonl', 'a') as report:
            for part in batch:
                stem = rig.meta['parts'][part]['png'].removesuffix('.png') + '_mothkin_die'
                Image.fromarray(colour[part], 'RGBA').save(OUT / f'{stem}.png', optimize=True)
                Image.fromarray(depth[part], 'RGB').save(OUT / f'{stem}_depth.png', optimize=True)
                report.write(json.dumps({'part': part, 'source': rig.source(part), 'unchangedDiffer': off[part], 'edge': edge[part],
                                         'empty': int((colour[part][..., 3].reshape(8, 160, 8, 160).sum((1, 3)) == 0).sum()),
                                         'png': f'{stem}.png', 'depth': f'{stem}_depth.png', 'bounds': bounds(colour[part])}) + '\n')
            report.flush()
        print(rig.stem, at + len(batch), '/', len(rig_parts), flush=True)
