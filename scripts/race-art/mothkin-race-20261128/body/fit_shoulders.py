"""Coordinate descent on every size in refit.SHAPES against released frames: fit_shoulders.py [--female]"""
import copy, importlib, json, random, time
from pathlib import Path
import numpy as np
import gamerig as g, gear, refit
import gear_shapes as shape

OUT = Path(__file__).with_name('refit.json')
KEYS = [('idle', 'S', 0), ('idle', 'SE', 0), ('idle', 'E', 0), ('idle', 'NE', 0), ('walk', 'SW', 2)]
LIMIT = int(__import__("os").environ.get("LIMIT", "150"))
done = json.loads(OUT.read_text()) if OUT.exists() else {}
pal = gear.rgba_of(shape.PALETTE)
for cls in g.CLASSES:
    for tier in (['l45', 'l50', 'cloister', 'reliquary', 'nave'] if cls == 'assassin' else ['l50']):
        rig = gear.Rig(cls, importlib.import_module(g.MODULES[cls]))
        name = f'{rig.stem}/shoulders_regear{tier}'
        if name in done and done[name]['differing'] == 0:
            continue
        live = [rig.released('shoulders_regear' + tier, *k)[0] for k in KEYS]
        poses = [shape.pose(cls, gear.GENDER, *k) for k in KEYS]

        def cost(shapes):
            total = 0
            for (module, ink, p, R, xf, joints, head), want in zip(poses, live):
                fresh = shape.cc.Ink(0, shape.COLOR); fresh.turn = ink.turn
                refit.shoulders(fresh, cls, R, joints, shapes)
                col = pal[fresh.resolve()[0]]
                total += int(((col != want).any(-1) & ((col[..., 3] > 0) | (want[..., 3] > 0))).sum())
            return total

        start = time.time()
        rng = random.Random(name)
        previous = done.get(name)
        seed = copy.deepcopy(previous['shapes'] if previous else refit.SHAPES[cls])
        overall, overall_score = seed, cost(seed)
        attempt = 0
        while overall_score and time.time() - start < LIMIT:
            best = copy.deepcopy(overall if attempt % 2 else refit.SHAPES[cls])
            if attempt:      # restart from a shaken copy
                for piece in rng.sample(best, 1 + (attempt % 2)):
                    for point in piece[3]:
                        point[0] += rng.choice((-2, -1, 0, 1, 2)); point[1] += rng.choice((-2, -1, 0, 1, 2))
            attempt += 1
            score = cost(best)
            for step in (3, 2, 1, .5, 1, .5, .25):
                improved = True
                while improved and score and time.time() - start < LIMIT:
                    improved = False
                    for s, piece in enumerate(best):
                        if piece[3]:      # try dropping the whole piece
                            trial = copy.deepcopy(best); trial[s] = (piece[0], piece[1], piece[2], [], *piece[4:])
                            value = cost(trial)
                            if value < score:
                                best, score, improved = trial, value, True
                                continue
                        for p in range(len(best[s][3])):
                            # move one coordinate, or the same coordinate of two neighbouring points (an edge)
                            for axis in (0, 1):
                                for group in ([p], [p, (p + 1) % len(best[s][3])]):
                                    for delta in (step, -step):
                                        trial = copy.deepcopy(best)
                                        for q in group:
                                            trial[s][3][q][axis] += delta
                                        value = cost(trial)
                                        if value < score:
                                            best, score, improved = trial, value, True
                        for s, piece in enumerate(best):      # bone radii
                            if piece[0] == 'bone' and piece[3]:
                                for r in (0, 1):
                                    for delta in (.2, -.2):
                                        trial = copy.deepcopy(best)
                                        radius = list(trial[s][4]); radius[r] += delta
                                        trial[s] = (*piece[:3], trial[s][3], radius)
                                        value = cost(trial)
                                        if value < score:
                                            best, score, improved = trial, value, True
            if score < overall_score:
                overall, overall_score = best, score
        best, score = overall, overall_score
        pixels = sum(int((v[..., 3] > 0).sum()) for v in live)
        done[name] = {'shapes': best, 'differing': score, 'released': pixels}
        OUT.write_text(json.dumps(done, indent=1))
        print(name, score, 'of', pixels, 'px differ', round(time.time() - start), 's', flush=True)
