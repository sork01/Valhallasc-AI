import json, sys
import numpy as np
from PIL import Image
import gamerig as g
for cls in g.CLASSES:
    m = g.maker(cls); stem = g.STEMS[cls]
    meta = json.loads((g.LIVE / f'assets/{stem}_sprites.txt').read_text())
    live = np.asarray(Image.open(g.LIVE / 'assets' / meta['parts']['body']['png']).convert('RGBA'))
    bad = []
    for clip, d, k in [('idle', 0, 0), ('walk', 2, 3), ('attack', 5, 4), ('die', 7, 7), ('hurt', 1, 0)]:
        facing = g.cc.DIRS[d]
        idx, z = m.render_body_frame(clip, facing, k) if cls == 'assassin' else m.render_frame(clip, facing, k)['body']
        mine = m.SHEET.pal[idx]; y = (meta['clips'][clip]['row0'] + d) * 160; ref = live[y:y + 160, k * 160:(k + 1) * 160]
        bad.append(int(((mine[..., 3] != ref[..., 3]) | ((mine[..., 3] > 0) & (mine[..., :3] != ref[..., :3]).any(-1))).sum()))
    print(stem, 'differing pixels per sampled frame:', bad, meta['dirs'] == list(g.cc.DIRS), g.cc.DIRS)
