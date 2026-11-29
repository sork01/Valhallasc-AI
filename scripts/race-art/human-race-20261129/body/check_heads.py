"""My head-pose method must reproduce the released headFrames on every unchanged frame:  check_heads.py [--female]"""
import json
import gamerig as g
import headgear_poses, gear_shapes
for cls in g.CLASSES:
    stem = g.STEMS[cls]; meta = json.loads((g.LIVE / f'assets/{stem}_sprites.txt').read_text())
    worst = 0
    for clip, spec in meta['clips'].items():
        if clip == 'die': continue
        for direction, facing in enumerate(meta['dirs']):
            for frame in range(spec['n']):
                _, ink, p, _, xf, _, _ = gear_shapes.pose(cls, 'female' if g.FEMALE else 'male', clip, facing, frame)
                head = g.cc.head_frame(ink, xf, g.cc.rig.psi_for(facing), p, turn=headgear_poses.TURNS[cls])
                o = head['H'](0, 0); r = head['H'](1, 0) - o
                got = [float(v) for v in (*o, *r, head['front'], head['side'])]
                want = meta['headFrames'][f'{clip}/{direction}/{frame}']
                worst = max(worst, max(abs(a - b) for a, b in zip(got, want)))
    print(stem, 'largest difference from released head poses', round(worst, 5))
