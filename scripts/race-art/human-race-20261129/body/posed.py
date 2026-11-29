"""The Hunter's starting gear redrawn in the new arm pose, for every clip but the death (which has its own art):
posed.py [--female]  -> valhalla/posed/<stem>_<part>{,_depth}.png: 8 columns x (8 facings x idle, walk, attack, hurt).
Frames whose pose did not change are checked to be identical to the released atlas."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
import gamerig as g
import bowfix
import gear

OUT = Path(__file__).resolve().parent.parent / 'valhalla' / 'posed'
OUT.mkdir(parents=True, exist_ok=True)
CLIPS = ('idle', 'walk', 'attack', 'hurt')
rig = gear.Rig('hunter', g.maker('hunter'))
for part in ('armor_scout', 'weapon_shortbow'):
    colour = np.zeros((len(CLIPS) * 8 * 160, 1280, 4), np.uint8)
    depth = np.zeros((len(CLIPS) * 8 * 160, 1280, 3), np.uint8); depth[..., :2] = 255
    same, edge = [0, 0], []
    for c, clip in enumerate(CLIPS):
        for d, facing in enumerate(g.cc.DIRS):
            for k in range(rig.meta['clips'][clip]['n']):
                rgba, z = rig.render(part, clip, facing, k)
                on = rgba[..., 3] > 0
                if on[[0, -1], :].any() or on[:, [0, -1]].any():
                    edge.append(f'{clip}/{facing}/{k}')
                box = (slice((c * 8 + d) * 160, (c * 8 + d + 1) * 160), slice(k * 160, (k + 1) * 160))
                colour[box] = np.where(on[..., None], rgba, 0)
                depth[box][..., 0], depth[box][..., 1] = z >> 8, z & 255
                if not bowfix.changed('hunter', clip, k):
                    live = rig.released(part, clip, facing, k)[0]
                    same[0] += 1
                    same[1] += int((np.where(on[..., None], rgba, 0) != np.where(live[..., 3:] > 0, live, 0)).any())
    Image.fromarray(colour, 'RGBA').save(OUT / f'{rig.stem}_{part}.png')
    Image.fromarray(depth, 'RGB').save(OUT / f'{rig.stem}_{part}_depth.png')
    print(rig.stem, part, 'frames touching the edge', edge[:6], len(edge), '; unchanged-pose frames', same[0], 'differing from release', same[1], flush=True)
