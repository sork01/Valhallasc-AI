"""<stem>_mothkin_die.txt for one gender from ../die-report: die_manifest.py [--female]
Lists every worn part's death atlas with its bounds, and the head poses of the new fall (as headgear_poses.py does)."""
import base64
import json
from pathlib import Path
import gamerig as g
import headgear_poses  # noqa: E402
import sprite_bounds  # noqa: E402
import make_progression_gear  # noqa: F401  (gear_shapes comes with it)
import gear_shapes as shape

ROOT = Path(__file__).resolve().parent.parent
for cls in g.CLASSES:
    g.maker(cls)      # installs the new death
    stem = g.STEMS[cls]
    meta = json.loads((g.LIVE / f'assets/{stem}_sprites.txt').read_text())
    die_only = {'frame': meta['frame'], 'clips': {'die': {**meta['clips']['die'], 'row0': 0}}}
    rows = {}
    for line in (ROOT / 'die-report' / f'{stem}.jsonl').read_text().splitlines():
        row = json.loads(line)
        data = sprite_bounds.part_bounds(ROOT / 'valhalla' / 'assets' / row['png'], die_only)      # x, y, width, height
        rows[row['part']] = {'png': row['png'], 'depth': row['depth'], 'bounds': base64.b64encode(data).decode()}
    missing = [p for p in meta['parts'] if p not in ('body', 'body_hat') and p not in rows]
    assert not missing, (stem, len(missing), missing[:8])
    heads = {}
    for direction, facing in enumerate(meta['dirs']):
        for frame in range(meta['clips']['die']['n']):
            _, ink, p, _, xf, _, _ = shape.pose(cls, 'female' if g.FEMALE else 'male', 'die', facing, frame)
            head = g.cc.head_frame(ink, xf, g.cc.rig.psi_for(facing), p, turn=headgear_poses.TURNS[cls])
            origin = head['H'](0, 0)
            right = head['H'](1, 0) - origin
            heads[f'die/{direction}/{frame}'] = [round(float(v), 5) for v in (*origin, *right, head['front'], head['side'])]
    target = ROOT / 'valhalla' / 'assets' / f'{stem}_mothkin_die.txt'
    target.write_text(json.dumps({'version': 1, 'headFrames': heads, 'parts': rows}, separators=(',', ':')) + '\n')
    print(stem, len(rows), 'parts')
