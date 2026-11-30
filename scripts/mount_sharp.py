"""The sharp mount renderer (make_mount_sprites.py, models in mount_art.py).

Same camera and depth encoding as the class sprites (see mount_toon.py), so client/mountart.js can seat a rider pixel
by pixel. What keeps the sprites sharp:
  * tapered round cones (Tube) make one continuous limb, neck or tail instead of a string of blobs;
  * flat polygons (Blade) give pointed locks, feathers, fins and frills with crisp edges;
  * markings are painted on the surface (Paint), so stripes and socks have hard borders and add no bumps;
  * every body part has an id, and a contour line is inked where a nearer part crosses a farther one;
  * eyes, thin lines and tiny ornaments are placed on the final pixel grid (Eye, Stroke, Stamp), never resampled;
  * hard cel tones, a lit rim on the upper left and no single stray pixels.
Geometry is given in unscaled model units; `scale` enlarges the whole model at render time.
"""
import numpy as np
from scipy import ndimage as ndi

from mount_toon import (AX, AY, PX, FW, FH, COSE, SINE, DIRS, CAM_NEAR, LIGHT, V, unit, rotz, psi_for, frame_z, ik2, Look)

SS = 4
INK, FLASH = 1, 2
VIEW = V(0, COSE, -SINE)                       # ray direction in scene space (away from the camera)


class Prim:
    part, line, paint, bias, flat, smooth = 'body', 1.6, None, 0., None, True

    def style(self, part=None, line=None, paint=None, bias=0., flat=None):
        if part is not None:
            self.part = part
        if line is not None:
            self.line = line
        self.paint, self.bias, self.flat = paint, bias, flat
        return self


class Ell(Prim):
    """Ellipsoid: centre c, radii r along the columns of M."""
    def __init__(self, c, r, mat, M=None, **kw):
        self.c, self.r, self.mat = np.array(c, float), np.array(r, float), mat
        self.M = np.eye(3) if M is None else np.array(M, float)
        self.style(**kw)

    def bounds(self):
        return self.c, float(np.linalg.norm(self.M * self.r, axis=0).max()) * 1.03

    def hit(self, o, d):
        ol = ((o - self.c) @ self.M) / self.r
        dl = (d @ self.M) / self.r
        a, b = dl @ dl, ol @ dl
        disc = b * b - a * ((ol * ol).sum(1) - 1)
        ok = disc > 0
        t = (-b - np.sqrt(np.where(ok, disc, 0))) / a
        n = ((ol + t[:, None] * dl) / self.r) @ self.M.T
        return ok, t, n


class Cone(Prim):
    """A round cone: a sphere of radius ra at a, one of rb at b, and the surface that touches both."""
    def __init__(self, a, b, ra, rb, mat, **kw):
        self.a, self.b, self.ra, self.rb, self.mat = np.array(a, float), np.array(b, float), float(ra), float(rb), mat
        self.style(**kw)

    def bounds(self):
        return (self.a + self.b) / 2, float(np.linalg.norm(self.b - self.a) / 2 + max(self.ra, self.rb)) * 1.03

    def hit(self, o, d):
        ra, rb = self.ra, self.rb
        ba = self.b - self.a
        m0 = ba @ ba
        rr = ra - rb
        d2 = m0 - rr * rr
        if d2 <= 1e-6:                          # one end ball swallows the other
            c, r = (self.a, ra) if ra >= rb else (self.b, rb)
            return Ell(c, (r, r, r), self.mat).hit(o, d)
        oa, ob = o - self.a, o - self.b
        m1, m2, m3 = oa @ ba, d @ ba, oa @ d
        m5, m6, m7 = (oa * oa).sum(1), ob @ d, (ob * ob).sum(1)
        k2 = d2 - m2 * m2
        k1 = d2 * m3 - m1 * m2 + m2 * rr * ra
        k0 = d2 * m5 - m1 * m1 + m1 * rr * ra * 2 - m0 * ra * ra
        h = k1 * k1 - k0 * k2
        k2 = k2 if abs(k2) > 1e-9 else 1e-9
        t = (-np.sqrt(np.maximum(h, 0)) - k1) / k2
        y = m1 - ra * rr + t * m2
        side = (h >= 0) & (y > 0) & (y < d2)
        n_side = d2 * (oa + t[:, None] * d) - ba * y[:, None]
        h1, h2 = m3 * m3 - m5 + ra * ra, m6 * m6 - m7 + rb * rb
        t1 = np.where(h1 > 0, -m3 - np.sqrt(np.maximum(h1, 0)), np.inf)
        t2 = np.where(h2 > 0, -m6 - np.sqrt(np.maximum(h2, 0)), np.inf)
        first = t1 <= t2
        tc = np.where(first, t1, t2)
        cap = np.isfinite(tc)
        tcs = np.where(cap, tc, 0)
        n_cap = np.where(first[:, None], oa + tcs[:, None] * d, ob + tcs[:, None] * d)
        ok = side | ((h >= 0) & cap)
        return ok, np.where(side, t, tcs), np.where(side[:, None], n_side, n_cap)


class Blade(Prim):
    """A flat polygon seen from either side. `normal` (optional) is the shading normal; it is turned towards the camera."""
    smooth = False

    def __init__(self, pts, mat, normal=None, **kw):
        self.pts, self.mat = np.array(pts, float), mat
        n = None
        for i in range(1, len(self.pts) - 1):
            c = np.cross(self.pts[i] - self.pts[0], self.pts[i + 1] - self.pts[0])
            if np.linalg.norm(c) > 1e-6:
                n = unit(c)
                break
        self.plane = V(0, 0, 1) if n is None else n
        self.normal = None if normal is None else unit(np.array(normal, float))
        self.style(**kw)

    def bounds(self):
        c = self.pts.mean(0)
        return c, float(np.linalg.norm(self.pts - c, axis=1).max()) * 1.05 + .5

    def hit(self, o, d):
        den = d @ self.plane
        if abs(den) < .06:
            z = np.zeros(len(o))
            return z > 1, z, np.zeros((len(o), 3))
        t = ((self.pts[0] - o) @ self.plane) / den
        p = o + t[:, None] * d
        drop = int(np.argmax(np.abs(self.plane)))
        keep = [i for i in range(3) if i != drop]
        q, poly = p[:, keep], self.pts[:, keep]
        inside = np.zeros(len(p), bool)
        j = len(poly) - 1
        for i in range(len(poly)):
            (xi, yi), (xj, yj) = poly[i], poly[j]
            if abs(yj - yi) > 1e-9:
                inside ^= ((yi > q[:, 1]) != (yj > q[:, 1])) & (q[:, 0] < (xj - xi) * (q[:, 1] - yi) / (yj - yi) + xi)
            j = i
        n = self.plane if self.normal is None else self.normal
        if n @ d > 0:
            n = -n
        return inside, t, np.broadcast_to(n, (len(o), 3))


class Eye:
    """A pixel-art eye at a point on the head. `normal` points out of the skull; kind: soft | fierce | round | glow."""
    def __init__(self, c, normal, iris='iris', size=1, kind='soft'):
        self.c, self.normal, self.iris, self.size, self.kind = np.array(c, float), unit(np.array(normal, float)), iris, size, kind


class Stroke:
    """A one pixel line through 3D points, drawn where it is not hidden. `normal` hides it when it faces away."""
    def __init__(self, pts, mat, tone=0, normal=None, ink=False, lift=2.2):
        self.pts, self.mat, self.tone, self.ink, self.lift = [np.array(p, float) for p in pts], mat, tone, ink, lift
        self.normal = None if normal is None else unit(np.array(normal, float))


class Stamp:
    """A tiny ornament placed pixel for pixel: rows of characters, each looked up in `keys` -> (material, tone) or INK."""
    def __init__(self, c, rows, keys, lift=3.0, normal=None):
        self.c, self.rows, self.keys, self.lift = np.array(c, float), rows, keys, lift
        self.normal = None if normal is None else unit(np.array(normal, float))


# ----------------------------------------------------------------------------- rendering
def render(prims, psi, look, scale=1.0):
    """-> (index image FHxFW uint8, depth image float32 with inf where empty)."""
    R = rotz(psi)
    Rinv = R.T
    d_c = Rinv @ VIEW
    NX, NY = FW * SS, FH * SS
    k = PX * scale
    xs = ((np.arange(NX) + .5) / SS - AX) / k
    ys = (AY - (np.arange(NY) + .5) / SS) / k
    best_t = np.full((NY, NX), np.inf, np.float32)
    best_m = np.full((NY, NX), -1, np.int16)
    best_p = np.full((NY, NX), -1, np.int16)
    best_n = np.zeros((NY, NX, 3), np.float32)
    best_b = np.zeros((NY, NX), np.float32)
    best_f = np.full((NY, NX), -1, np.int8)
    parts, lines, smooth = {}, [], []
    for p in prims:
        if not isinstance(p, Prim):
            continue
        key = (p.part, p.line, p.smooth)
        if key not in parts:
            parts[key] = len(lines)
            lines.append(p.line)
            smooth.append(p.smooth)
        c, rb = p.bounds()
        cs = R @ c
        u0, v0 = cs[0], cs[1] * SINE + cs[2] * COSE
        x0 = max(0, int(((u0 - rb) * k + AX) * SS) - 1)
        x1 = min(NX, int(((u0 + rb) * k + AX) * SS) + 2)
        y0 = max(0, int((AY - (v0 + rb) * k) * SS) - 1)
        y1 = min(NY, int((AY - (v0 - rb) * k) * SS) + 2)
        if x1 <= x0 or y1 <= y0:
            continue
        ug, vg = np.meshgrid(xs[x0:x1], ys[y0:y1])
        scene = np.stack([ug, vg * SINE, vg * COSE], -1).reshape(-1, 3)
        o = scene @ Rinv.T
        ok, t, n = p.hit(o, d_c)
        sl = (slice(y0, y1), slice(x0, x1))
        shape = (y1 - y0, x1 - x0)
        upd = ok & (t < best_t[sl].reshape(-1))
        if not upd.any():
            continue
        where = np.flatnonzero(upd)
        mats = np.full(len(where), look.index[p.mat], np.int16)
        if p.paint is not None:
            hit = o[where] + t[where, None] * d_c
            for mat, mask in p.paint(hit):
                mats[mask] = look.index[mat]
        nn = n[where] / (np.linalg.norm(n[where], axis=1, keepdims=True) + 1e-9)
        yy, xx = np.unravel_index(where, shape)
        yy, xx = yy + y0, xx + x0
        best_t[yy, xx] = t[where]
        best_m[yy, xx] = mats
        best_p[yy, xx] = parts[key]
        best_n[yy, xx] = nn @ R.T
        best_b[yy, xx] = p.bias
        best_f[yy, xx] = -1 if p.flat is None else p.flat
    idx, depth, partmap = resolve(best_t, best_m, best_p, best_n, best_b, best_f, look, np.array(lines + [9e9]), np.array(smooth + [False]), scale)
    decals(idx, depth, prims, R, look, scale)
    return idx, depth


def resolve(best_t, best_m, best_p, best_n, best_b, best_f, look, lines, smooth, scale):
    cov = best_m >= 0
    # soften the crease where two shapes of one part meet, so a neck and a barrel read as one surface
    normals = best_n.copy()
    for pid in np.unique(best_p[cov]):
        if not smooth[pid]:
            continue
        mask = best_p == pid
        ys, xs = np.nonzero(mask)
        sl = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
        m = mask[sl].astype(np.float32)
        weight = ndi.gaussian_filter(m, 1.5 * SS * .8)
        for a in range(3):
            blurred = ndi.gaussian_filter(best_n[sl][..., a] * m, 1.5 * SS * .8) / np.maximum(weight, 1e-4)
            normals[sl][..., a][mask[sl]] = blurred[mask[sl]]
    normals /= np.linalg.norm(normals, axis=2, keepdims=True) + 1e-9
    diff = np.clip(normals @ LIGHT, 0, 1)
    sky = np.clip(normals[..., 2], 0, 1)
    sh = .27 + .6 * diff + .1 * sky + best_b
    sh = np.where(best_f >= 0, (best_f + .5) / 4, sh)
    for name, tone in look.flat.items():
        sh = np.where(best_m == look.index[name], (tone + .5) / 4, sh)

    def blocks(a):
        return a.reshape(FH, SS, FW, SS).transpose(0, 2, 1, 3).reshape(FH, FW, SS * SS)

    mm, cv, shs, tt, pp = blocks(best_m), blocks(cov), blocks(sh), blocks(best_t), blocks(best_p)
    counts = np.stack([((mm == m) & cv).sum(-1) for m in range(len(look.names))], -1)
    mat = counts.argmax(-1)
    alpha = cv.sum(-1) >= SS * SS * .45
    sel = (mm == mat[..., None]) & cv
    tone = (shs * sel).sum(-1) / np.maximum(sel.sum(-1), 1)
    near = np.where(sel, tt, np.inf)
    pick = near.argmin(-1)[..., None]
    part = np.take_along_axis(pp, pick, -1)[..., 0]
    depth = np.take_along_axis(near, pick, -1)[..., 0] * scale
    part = np.where(alpha, part, -1)
    level = np.digitize(tone, (.40, .575, .81))
    base = (3 + 4 * mat).astype(np.int32)
    flatmat = np.zeros_like(alpha)
    for name in look.flat:
        flatmat |= mat == look.names.index(name)
    # lit rim: the upper-left edge of the silhouette catches the light
    empty_up = ~np.roll(alpha, 1, 0)
    empty_left = ~np.roll(alpha, 1, 1)
    rim = alpha & (empty_up | empty_left) & (level >= 1) & ~flatmat
    level = np.where(rim, np.minimum(level + 1, 3), level)
    idx = np.where(alpha, base + level, 0).astype(np.uint8)
    idx = tidy(idx, mat, alpha, part)
    # contour lines: the farther pixel beside a nearer part takes its material's darkest tone, or ink on a big step
    soft = np.zeros_like(alpha)
    hard = np.zeros_like(alpha)
    safe = np.where(alpha, depth, 0)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        nd, na, np_ = np.roll(safe, (dy, dx), (0, 1)), np.roll(alpha, (dy, dx), (0, 1)), np.roll(part, (dy, dx), (0, 1))
        step = np.where(alpha & na, safe - nd, 0)
        other = alpha & na & (np_ != part)
        soft |= other & (step > lines[np_])
        soft |= alpha & na & (step > 4.6)
        hard |= other & (step > 7.5)
    idx = np.where(soft & ~flatmat, base.astype(np.uint8), idx)
    idx = np.where(hard & ~flatmat, np.uint8(INK), idx)
    ring = ndi.binary_dilation(alpha, structure=ndi.generate_binary_structure(2, 1)) & ~alpha
    idx[ring] = INK
    nearest = ndi.distance_transform_edt(~alpha, return_distances=False, return_indices=True)
    resolved = np.where(alpha, depth, depth[tuple(nearest)])
    return idx, np.where(idx > 0, resolved, np.inf).astype(np.float32), part


def tidy(idx, mat, alpha, part):
    """A lone pixel of one colour inside a patch of another takes the patch's colour."""
    around = np.stack([np.roll(idx, s, (0, 1)) for s in ((0, 1), (0, -1), (1, 0), (-1, 0))])
    lone = alpha & (around != idx).all(0) & (around > 2).all(0)
    out = idx.copy()
    for y, x in zip(*np.nonzero(lone)):
        values, n = np.unique(around[:, y, x], return_counts=True)
        if n.max() >= 3:
            out[y, x] = values[n.argmax()]
    return out


def project(c, R, scale):
    s = R @ c
    return AX + s[0] * PX * scale, AY - (s[1] * SINE + s[2] * COSE) * PX * scale, (s[1] * COSE - s[2] * SINE) * scale


# eye shapes: o lash/ink, w highlight, i iris, k pupil, l light iris
EYES = {
    ('soft', 3): ['.ooo.', 'owkko', 'owkwo', 'owkko', 'owilo', '.ooo.'],
    ('soft', 2): ['.oo.', 'owko', 'owkw', 'owlo', '.oo.'],
    ('soft', 1): ['.o', 'wo', 'ko', 'lo', '.o'],
    ('fierce', 3): ['oo...', 'oooo.', 'owloo', 'olkwo', 'oiklo', '.ooo.'],
    ('fierce', 2): ['oo..', 'oooo', 'owko', 'olkw', '.oo.'],
    ('fierce', 1): ['oo', 'wo', 'ko', '.o'],
    ('round', 3): ['.ooo.', 'owwko', 'owkko', 'okkko', 'okkwo', '.ooo.'],
    ('round', 2): ['.oo.', 'owko', 'okko', 'okwo', '.oo.'],
    ('round', 1): ['.o', 'wo', 'ko', '.o'],
    ('glow', 3): ['oo...', 'oooo.', 'olwlo', 'oilio', '.ooo.'],
    ('glow', 2): ['oo..', 'oooo', 'olwo', '.oo.'],
    ('glow', 1): ['oo', 'wo', '.o'],
}


def tone_index(look, mat, tone):
    return 3 + 4 * look.index[mat] + tone


def put(idx, depth, rows, cx, cy, d, lift, keys, mirror=False):
    h, w = len(rows), len(rows[0])
    x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    for j, row in enumerate(rows):
        for i, ch in enumerate(row[::-1] if mirror else row):
            value = keys.get(ch)
            x, y = x0 + i, y0 + j
            if value is None or not (0 <= x < FW and 0 <= y < FH) or idx[y, x] == 0:
                continue
            if depth[y, x] < d - lift:          # something clearly nearer covers this pixel
                continue
            idx[y, x] = value
            depth[y, x] = min(depth[y, x], d)


def decals(idx, depth, prims, R, look, scale):
    for p in prims:
        if isinstance(p, Stroke):
            if p.normal is not None and (R @ p.normal) @ CAM_NEAR < .12:
                continue
            colour = INK if p.ink else tone_index(look, p.mat, p.tone)
            for a, b in zip(p.pts, p.pts[1:]):
                ax, ay, ad = project(a, R, scale)
                bx, by, bd = project(b, R, scale)
                steps = int(max(abs(bx - ax), abs(by - ay))) + 1
                for i in range(steps + 1):
                    f = i / steps
                    x, y = int(ax + (bx - ax) * f), int(ay + (by - ay) * f)
                    d = ad + (bd - ad) * f
                    if 0 <= x < FW and 0 <= y < FH and idx[y, x] > INK and depth[y, x] >= d - p.lift * scale:
                        idx[y, x] = colour
        elif isinstance(p, Stamp):
            if p.normal is not None and (R @ p.normal) @ CAM_NEAR < .12:
                continue
            x, y, d = project(p.c, R, scale)
            keys = {ch: (INK if v == INK else tone_index(look, *v)) for ch, v in p.keys.items()}
            xi, yi = int(x), int(y)
            if 0 <= xi < FW and 0 <= yi < FH and idx[yi, xi] and depth[yi, xi] >= d - p.lift * scale:
                put(idx, depth, p.rows, x, y, d, p.lift * scale, keys)
        elif isinstance(p, Eye):
            normal = R @ p.normal
            facing = float(normal @ CAM_NEAR)
            if facing < .10:
                continue
            x, y, d = project(p.c, R, scale)
            xi, yi = int(x), int(y)
            if not (0 <= xi < FW and 0 <= yi < FH) or not idx[yi, xi] or depth[yi, xi] < d - 3.4 * scale:
                continue
            width = 3 if facing > .58 else 2 if facing > .32 else 1
            width = max(1, min(width, 3 if p.size > 1 else 2))
            keys = {'o': INK, 'w': FLASH, 'i': tone_index(look, p.iris, 2), 'l': tone_index(look, p.iris, 3),
                    'k': tone_index(look, p.iris, 0) if p.kind == 'glow' else INK}
            if p.kind == 'round':
                keys['k'] = INK
            # the brow slopes down towards the nose: patterns are drawn for the eye on the screen's left
            nose_right = normal[0] < 0
            put(idx, depth, EYES[(p.kind, width)], x, y, d - 1.2 * scale, 3.4 * scale, keys, mirror=not nose_right and abs(normal[0]) > .05)
