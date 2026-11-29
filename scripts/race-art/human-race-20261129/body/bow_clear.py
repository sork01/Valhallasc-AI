"""How far each bow design cuts into the bow arm, in rig units (negative = the bow passes through the arm).
Every curved strip a bow renderer draws (stave, string, inlay) is recorded in 3D and compared with the upper arm and
the forearm down to the wrist (the last quarter is the hand on the grip):  bow_clear.py [--female]"""
import numpy as np
import gamerig as g
import gear, gear_shapes

cc = g.cc
GENDER = 'female' if g.FEMALE else 'male'
rig = gear.Rig('hunter', g.maker('hunter'))
BOWS = [p for p in rig.meta['parts'] if p.startswith('weapon_')]
CLIPS = ('idle', 'walk', 'attack', 'hurt')
drawn = []
_ribbon = cc.Ink.ribbon


def record(self, points, w0, w1, *a, **k):
    drawn.append((np.array(points, float), w0, w1))
    return _ribbon(self, points, w0, w1, *a, **k)


cc.Ink.ribbon = record


def samples(points, w0, w1):
    n = len(points)
    for i in range(n - 1):
        for t in np.linspace(0, 1, 24):
            f = (i + t) / (n - 1)
            yield points[i] * (1 - t) + points[i + 1] * t, w0 + (w1 - w0) * f


def to_segment(q, a, b):
    t = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(q - (a + (b - a) * t[..., None]), axis=-1)


def clearance(part, clip, k):
    drawn.clear()
    rig._class_frame.cache_clear()
    rig.render(part, clip, 'S', k)
    assert drawn, (part, 'drew no strips')
    joints = gear_shapes.pose('hunter', GENDER, clip, 'S', k)[5]
    j = joints['L']
    pts = np.array([q for strip in drawn for q, _ in samples(*strip)])
    ws = np.array([w for strip in drawn for _, w in samples(*strip)])
    upper = to_segment(pts, j['shoulder'], j['elbow']) - 2.62 - ws * .6
    fore = to_segment(pts, j['elbow'], j['elbow'] + (j['hand'] - j['elbow']) * .75) - 1.95 - ws * .6
    return float(min(upper.min(), fore.min()))


def worst(parts=BOWS, clips=CLIPS, step=1):
    out = {}
    for part in parts:
        for clip in clips:
            for k in range(0, rig.meta['clips'][clip]['n'], step):
                out[(part, clip, k)] = clearance(part, clip, k)
    return out


if __name__ == '__main__':
    result = worst()
    print(len(BOWS), 'bow designs;', GENDER)
    for clip in CLIPS:
        values = {key: v for key, v in result.items() if key[1] == clip}
        bad = [key for key, v in values.items() if v < 0]
        print(f'  {clip:7} frames where a bow passes through the arm: {len(bad):4} of {len(values)};  deepest {min(values.values()):.2f}')
