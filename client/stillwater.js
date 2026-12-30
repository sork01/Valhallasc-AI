'use strict';
// Still water without a graphics chip: the same recipe as the shaders in water.js at one moment (t = 41.5), worked out here in plain numbers.
// The browser's stand-in for a graphics chip cost such a machine some 80 MB for as long as new ground was being painted. Everything runs in passes over
// whole arrays that are used again: a helper that hands back one number at a time would leave an object behind for each.
(() => {
  const T = 41.5, S = 256, M = 255, pool = []; let size = 0, used = 0, gx = null, gy = null, cv = null, img = null;
  const arr = () => pool[used] ? pool[used++] : (pool[used++] = new Float32Array(size));
  const ss = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
  function slopes() { const A = Landscape.noiseTable; gx = new Float32Array(S * S); gy = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = (A[y * S + (x + 2 & M)] - A[y * S + (x - 2 & M)]) * 2.4314, b = (A[(y + 2 & M) * S + x] - A[(y - 2 & M) * S + x]) * 2.4314; gx[y * S + x] = a < -.5 ? -.5 : a > .5 ? .5 : a; gy[y * S + x] = b < -.5 ? -.5 : b > .5 ? .5 : b; } }
  // out[i] += k * table(X * sx + ox, Y * sy + oy): the noise at a scaled place, mixed between its four nearest values
  function add(out, table, n, X, Y, sx, sy, ox, oy, k) {
    sx *= S; sy *= S; ox = ox * S - .5; oy = oy * S - .5;
    for (let i = 0; i < n; i++) { const x = X[i] * sx + ox, y = Y[i] * sy + oy, a = Math.floor(x), b = Math.floor(y), f = x - a, h = y - b, r = (b & M) << 8, q = (b + 1 & M) << 8, c = a & M, d = a + 1 & M; out[i] += k * ((table[r + c] * (1 - f) + table[r + d] * f) * (1 - h) + (table[q + c] * (1 - f) + table[q + d] * f) * h); }
    return out;
  }
  const N = (n, X, Y, sx, sy = sx, ox = 0, oy = 0) => add(arr().fill(0), Landscape.noiseTable, n, X, Y, sx, sy, ox, oy, 1);
  const web = (n, A, B) => { const o = arr(); for (let i = 0; i < n; i++) { let q = 1 - Math.abs(A[i] - B[i]) * 3; if (q < 0) q = 0; o[i] = q * q * q; } return o; };
  function depth(out, C, n, X, Y) {      // how far from the shore, + in the water
    const sd = C.sd, m = C.n; for (let i = 0; i < n; i++) { let x = X[i] * 2 - .5, y = Y[i] * 2 - .5; x = x < 0 ? 0 : x > m - 1.001 ? m - 1.001 : x; y = y < 0 ? 0 : y > m - 1.001 ? m - 1.001 : y; const a = x | 0, b = y | 0, f = x - a, h = y - b, o = b * m + a; out[i] = -.001 * ((sd[o] * (1 - f) + sd[o + 1] * f) * (1 - h) + (sd[o + m] * (1 - f) + sd[o + m + 1] * f) * h); } return out;
  }
  function pond(C, n, SX, SY, X, Y, D, R, G, B, A, TW, TH) {
    const nx = arr().fill(0), ny = arr().fill(0); add(nx, gx, n, X, Y, .11, .11, T * .011, T * .007, 1); add(nx, gx, n, X, Y, .25, .25, -T * .017, T * .012, .8); add(ny, gy, n, X, Y, .11, .11, T * .011, T * .007, 1); add(ny, gy, n, X, Y, .25, .25, -T * .017, T * .012, .8);
    const p1 = N(n, X, Y, .016, .016, T * .006, -T * .004), p2 = N(n, X, Y, .045, .045, -T * .005, T * .006), br = arr(), kx = arr(), ky = arr(), ax = arr(), ay = arr(), wx = arr(), wy = arr(), one = arr().fill(1), h1 = N(n, SX, one, .0105, 0, 0, 3), h2 = N(n, SX, one, .047, 0, 0, 9), paw = arr();
    for (let i = 0; i < n; i++) { const p = ss(.34, .72, p1[i] * .7 + p2[i] * .3), b = (.22 + .78 * p) * .7, sx = SX[i], sy = SY[i]; paw[i] = p; br[i] = b; kx[i] = sx * .00022 + nx[i] * b * .010 + T * .0013; ky[i] = sy * .00052 + ny[i] * b * .010 + T * .0004; ax[i] = sx * .0030 + T * .0032 + nx[i] * .012; ay[i] = sy * .0230 - T * .0040 + ny[i] * .012; }
    for (let i = 0; i < n; i++) { const wob = (nx[i] * br[i] * 26 + Math.sin(SY[i] * .42 + T * 1.1 + SX[i] * .02) * 1.2) * ss(0, .7, D[i]), a = (SX[i] + wob) / TW, b = (SY[i] - 15 - 17 * h1[i] - 9 * h2[i]) / TH; wx[i] = a + b; wy[i] = b - a; }
    const far = depth(arr(), C, n, wx, wy), c1 = N(n, kx, ky, 1), c2 = N(n, kx, ky, 2.1, 2.1, .3, .3), l1 = N(n, ax, ay, 1), l2 = N(n, SX, SY, .0047, .0330, -T * .0027, T * .0030), sp = N(n, SX, SY, .012, .04, T * .020, 0), rm = N(n, X, Y, .7, .7, T * .008, T * .008), bog = !!C.bog, bare = !!C.barren;
    const ice = !!C.ice, dull = ice ? .40 : 1, P = ice ? [.34, .66, .80, .13, .47, .73, .045, .300, .610] : bare ? [.22, .37, .41, .10, .29, .36, .035, .150, .215] : bog ? [.25, .19, .08, .10, .085, .040, .026, .040, .032] : [.33, .33, .19, .13, .25, .20, .050, .150, .165], sr = bog ? .58 : 1, sg = bog ? .62 : 1, sb = bog ? .50 : 1, cm = bog ? .26 : .62, tr = bare ? .17 : .085, tg = bare ? .22 : .150, tb = bare ? .25 : .070, sh = bog ? .9 : bare ? .8 : 1.1, z0 = bog ? .1 : .15, z1 = bog ? 2 : 2.6;
    for (let i = 0; i < n; i++) {
      const d = D[i], q = ss(0, sh, d), v = ss(z0, z1, d), z = ss(.15, 2.6, d), cl = ss(.40, .78, c1[i] * .75 + c2[i] * .25) * cm, fr = (.10 + .36 * z) * .98 * dull; let r = P[0] + (P[3] - P[0]) * q, g = P[1] + (P[4] - P[1]) * q, b = P[2] + (P[5] - P[2]) * q; r += (P[6] - r) * v; g += (P[7] - g) * v; b += (P[8] - b) * v;
      const R1 = (.33 + (.84 - .33) * cl) * sr, G1 = (.545 + (.89 - .545) * cl) * sg, B1 = (.63 + (.86 - .63) * cl) * sb; r += (R1 - r) * fr; g += (G1 - g) * fr; b += (B1 - b) * fr; let a = .42 + .54 * ss(0, 1.1, d);
      const turf = ss(-.14, .10, -far[i]) * ss(-.01, .10, d) * .62; r += (tr - r) * turf; g += (tg - g) * turf; b += (tb - b) * turf; if (turf * .968 > a) a = turf * .968;
      const ln = l1[i] * .5 + l2[i] * .5, off = ss(.15, 1, d) * br[i], rp = ss(.52, .66, ln) * off * .20, dp = 1 - ss(.48, .36, ln) * off * .20; R[i] = (r + R1 * rp) * dp; G[i] = (g + G1 * rp) * dp; B[i] = (b + B1 * rp) * dp; A[i] = a; ax[i] = ln; ay[i] = z;
    }
    for (let i = 0; i < n; i++) { const d = D[i], sk = ss(.655, .70, ax[i]) * paw[i] * ss(.58, .72, sp[i]) * ay[i] * .62, rim = ss(0, .03, d) * ss(.10, .05, d) * ss(.46, .66, rm[i]), k = (1 - .30 * ss(.30, .02, d)) * (bog ? 1 - .20 * ss(.5, 2, d) : 1), m = rim * .20; R[i] = ((R[i] + sk) * (1 - m) + .80 * m) * k; G[i] = ((G[i] + sk * .98) * (1 - m) + .86 * m) * k; B[i] = ((B[i] + sk * .88) * (1 - m) + .78 * m) * k; if (rim * .22 > A[i]) A[i] = rim * .22; }
    if (bog) {
      const r1 = N(n, X, Y, .028, .028, T * .0010, -T * .0007), r2 = N(n, X, Y, .10, .10, -T * .0012, -T * .0004), t1 = N(n, X, Y, 3.7, 3.7, .4, .4), t2 = N(n, X, Y, .3); for (let i = 0; i < n; i++) { kx[i] = X[i] * 1.9 + nx[i] * .02; ky[i] = Y[i] * 1.9 + ny[i] * .02; } const lf = N(n, kx, ky, 1);
      for (let i = 0; i < n; i++) { const d = D[i], near = ss(2.4, .25, d) * .15, cov = ss(.62 - near, .74 - near, r1[i] * .62 + r2[i] * .38); if (cov < .02) continue; const m = ss(.40, .56, cov * 1.15 + (lf[i] - .5) * .95 - .10) * ss(.02, .14, d), q = ss(.25, .75, t1[i] * .65 + lf[i] * .35), k = .86 + .28 * t2[i]; R[i] += ((.17 + .30 * q) * k - R[i]) * m; G[i] += ((.25 + .30 * q) * k - G[i]) * m; B[i] += ((.055 + .115 * q) * k - B[i]) * m; if (m > A[i]) A[i] = m; }
    }
    if (C.ice) {      // the shelf and the floes, as in water.js
      const i1 = N(n, X, Y, .030, .030, 3, 3), i2 = N(n, X, Y, .16), f1 = N(n, X, Y, .075, .075, .4 + T * .0007, .2), f2 = N(n, X, Y, .31), k1 = N(n, X, Y, .060, .060, 20, 20), k2 = N(n, X, Y, .13, .13, 5, 5), q1 = N(n, X, Y, .22, .22, 8, 8), q2 = N(n, X, Y, 1.1);
      for (let i = 0; i < n; i++) { const d = D[i]; if (d < -.05) continue; const off = (i1[i] - .36) * 3.4 + (i2[i] - .5) * .9 - d, on = ss(-.02, .02, off), fl = f1[i] * .72 + f2[i] * .28 - .30 * ss(1.1, 2.6, d), room = ss(.10, .30, -off) * ss(.2, .5, d), floe = ss(.600, .612, fl) * room, ice = Math.max(on, floe), under = Math.max(ss(.22, 0, -off) * (1 - on), ss(.585, .600, fl) * (1 - floe) * room), dk = 1 - .42 * under; R[i] *= dk; G[i] *= dk; B[i] *= dk; if (ice < .01) continue;
        const cr = ss(.020, .004, Math.abs(k1[i] - .5)) * .9 + ss(.016, .003, Math.abs(k2[i] - .5)) * .5, h = ss(.34, .64, q1[i] * .6 + q2[i] * .4), w = Math.min(1, cr * .55 + Math.max(on * ss(.10, .02, off), floe * ss(.630, .612, fl)) * .75), r = .50 + .36 * h, g = .70 + .24 * h, b = .80 + .17 * h, m = ice * .95; R[i] += (r + (.96 - r) * w - R[i]) * m; G[i] += (g + (.99 - g) * w - G[i]) * m; B[i] += (b + (1 - b) * w - B[i]) * m; if (ice * .97 > A[i]) A[i] = ice * .97; }
    }
    for (let i = 0; i < n; i++) A[i] *= ss(-.03, .05, D[i]);
  }
  function sea(C, n, X, Y, D, R, G, B, A) {
    const FX = arr(), FY = arr(), a1 = arr(), a2 = arr(), b1 = arr(), b2 = arr(), t1 = arr(), t2 = arr(); const at = (o, dx, dy) => { for (let i = 0; i < n; i++) { t1[i] = X[i] + dx; t2[i] = Y[i] + dy; } depth(o, C, n, t1, t2); }; at(a1, 1.7, 0); at(a2, -1.7, 0); at(b1, 0, 1.7); at(b2, 0, -1.7);
    for (let i = 0; i < n; i++) { let x = (a2[i] - a1[i]) / 3.4, y = (b2[i] - b1[i]) / 3.4; const l = Math.max(.55, Math.sqrt(x * x + y * y)), d = D[i], q = (d < -1 ? -1 : d > 5 ? 5 : d) / l; FX[i] = X[i] + x * q; FY[i] = Y[i] + y * q; }
    const al = N(n, FX, FY, .011), fine = N(n, X, Y, 1.5), lace = web(n, N(n, X, Y, .150, .150, T * .0020, 0), N(n, X, Y, .163, .163, .3, T * .0024)), lace2 = web(n, N(n, X, Y, .40, .40, .4, .4), N(n, X, Y, .43, .43, 0, -T * .003)), ph0 = a1, id0 = a2, id = b1, ph = b2;
    for (let i = 0; i < n; i++) { const p = T * .150 + al[i] * 3.2, q = Math.floor(p), h = D[i] * .40 + p; ph0[i] = p; id0[i] = q; ph[i] = h; id[i] = Math.floor(h + .25); }
    const by = (I, s, kx, ky, o = 0) => { for (let i = 0; i < n; i++) { t1[i] = FX[i] * s + (I[i] + o) * kx; t2[i] = FY[i] * s + (I[i] + o) * ky; } return N(n, t1, t2, 1); }, hi = by(id0, .034, .37, .61), was = by(id0, .034, .37, .61, -1), f1 = by(id, .040, .23, .47), f2 = by(id, .20, .31, .31), sp = by(id, .024, .41, .17), wd = by(id, .11, .13, .13), th = N(n, FX, FY, .13), gl = N(n, X, Y, .22, .22, 4, 4);
    const nx = arr().fill(0), ny = arr().fill(0); for (const [o, tb] of [[nx, gx], [ny, gy]]) { add(o, tb, n, X, Y, .11, .11, T * .011, T * .007, 1); add(o, tb, n, X, Y, .253, .253, -T * .017, T * .012, .8); add(o, tb, n, X, Y, .561, .561, T * .031, -T * .024, .5); }
    const broad = N(n, X, Y, .0075, .0075, T * .0008, -T * .0005), be = N(n, X, Y, .010, .010, 2, 2), be2 = N(n, X, Y, .045), st = N(n, X, Y, .0095, .0095, T * .002, 5), cp = N(n, X, Y, .070, .055, T * .003, -T * .002), sk = N(n, X, Y, .05, .05, T * .008, 0);
    for (let i = 0; i < n; i++) { t1[i] = X[i] * .62 + nx[i] * .12 + T * .008; t2[i] = Y[i] * .62 + ny[i] * .12 + T * .008; } const ca = N(n, t1, t2, 1); for (let i = 0; i < n; i++) { t1[i] = X[i] * .66 - nx[i] * .10 - T * .010; t2[i] = Y[i] * .66 - ny[i] * .10 - T * .010; } const caus = web(n, ca, N(n, t1, t2, 1)), E = arr(), RE = arr(), LA = arr(), GL = arr(), CY = arr(), SW = arr(), SE = arr();
    for (let i = 0; i < n; i++) {      // the last wave on the sand, and the sand it left wet
      const d = D[i], cy = ph0[i] - id0[i], run = cy < .24 ? 1 - (1 - cy / .24) ** 2.4 : (1 - (cy - .24) / .76) ** 1.35, h = .20 + .78 * ss(.28, .72, hi[i]), w = .20 + .78 * ss(.28, .72, was[i]), re = -.08 + h * run, e = d + re + (fine[i] - .5) * .035, l1 = ss(0, .12, d - .08 + h * (cy > .24 ? 1 : run)) * ss(0, .24, cy) * (1 - .50 * Math.max(0, cy - .24) / .76), l2 = ss(0, .12, d - .08 + w) * .50 * (1 - cy), l = l1 > l2 ? l1 : l2;
      E[i] = e; RE[i] = re; LA[i] = l * .50; GL[i] = ss(.42, 0, -e) * l * (.34 + .22 * gl[i]); CY[i] = cy;
    }
    for (let i = 0; i < n; i++) {      // depth, swell, light on the bed
      const d = D[i], bd = broad[i] - .5, z = ss(.1, 3.2, d), far = ss(3, 11, d + bd * 5), q = ss(0, 1.6, d), bend = T * .62 + (be[i] - .5) * 7 + (be2[i] - .5) * 1.8, op = ss(7, 12, d), sw = Math.sin(d * 1.25 + bend) * (1 - op) + Math.sin(X[i] * .48 + Y[i] * 1.10 + bend) * op, set = ss(.30, .70, st[i]) * ss(1.6, 4.5, d); let r = .50 - .38 * q, g = .75 - .23 * q, b = .66 - .08 * q; r += (.050 - r) * z; g += (.335 - g) * z; b += (.465 - b) * z; r += (.030 - r) * far; g += (.200 - g) * far; b += (.325 - b) * far;
      const m = (1 + bd * .55 * z) * (1 + sw * .21 * (.35 + .65 * set)), up = sw > 0 ? sw : 0, cr = up * up * up * up * up * up * set * .55, ny1 = ny[i] * .085, cs = caus[i] * ss(1.7, .3, d) * .22; R[i] = r * m + ny1 * .55 + .10 * cr + .20 * cs; G[i] = g * m + ny1 * .85 + .20 * cr + .22 * cs; B[i] = b * m + ny1 * .9 + .21 * cr + .14 * cs; A[i] = .26 + .71 * ss(0, 2, d); SW[i] = sw; SE[i] = set;
    }
    const FO = arr();
    for (let i = 0; i < n; i++) {      // breakers: dark face, lit lip, and foam where the wave has spilled
      const d = D[i], f = ph[i] - id[i] + (f1[i] - .5) * .30 + (f2[i] - .5) * .06, s = ss(.24, .54, sp[i]), bg = 1.3 + 2.3 * s, bk = ss(bg + .25, bg - .55, d), hg = ss(4.6, 2.2, d) * ss(-.05, .45, d) * (.45 + .55 * s), fa = ss(-.17, -.015, f) * ss(.012, -.012, f) * hg, lp = ss(-.012, .004, f) * ss(.050, .010, f) * hg * ss(.18, .55, hg) * .75, k = fa * .62, fn = fine[i] - .5; R[i] += (.045 - R[i]) * k + .20 * lp; G[i] += (.37 - G[i]) * k + .34 * lp; B[i] += (.43 - B[i]) * k + .30 * lp; if (fa * .80 > A[i]) A[i] = fa * .80;
      const wi = (.045 + .255 * bk * s) * (.55 + .9 * wd[i]), ro = ss(-.010, .008, f) * ss(wi, wi * .25, f + fn * .13 + (lace[i] - .35) * .07) * bk * (.66 + .34 * s); FO[i] = ro * (.80 + .20 * fine[i]); t1[i] = f > 0 ? bk * Math.pow(1 - Math.min(1, f / .62), .92) * (.48 + .52 * s) : 0;
    }
    for (let i = 0; i < n; i++) {      // and what the wind, the last wave and the sun add
      const d = D[i], e = E[i], tr = t1[i], fn = fine[i] - .5; let fo = FO[i]; if (tr > 0) { const q = ss(1 - tr * .98, 1.28 - tr * .72, lace[i] * .72 + lace2[i] * .34 + fn * .2) * .86; if (q > fo) fo = q; } fo *= ss(-.02, .16, d + RE[i]);
      const cy = CY[i], fresh = ss(0, .10, cy) * (1 - ss(.42, 1, cy)), tk = .036 + .10 * th[i], fr = ss(0, .018, e) * ss(tk * 1.7, tk * .7, e) * (.35 + .65 * fresh) * .96, sh = ss(.95, .05, e) * (.26 + .71 * fresh) * ss(1.7, .6, d), sf = ss(1 - sh, 1.26 - sh * .70, lace[i] * .62 + lace2[i] * .46 + fn * .18) * .84; if (fr > fo) fo = fr; if (sf > fo) fo = sf; FO[i] = fo;
    }
    for (let i = 0; i < n; i++) {
      const d = D[i], e = E[i], cap = ss(.80, .97, SW[i]) * ss(.62, .74, cp[i]) * SE[i] * ss(4, 6.5, d) * ss(.35, .70, lace[i] + fine[i] * .5) * .42, fo = cap > FO[i] ? cap : FO[i], sp1 = ss(.44, .56, nx[i] + ny[i] * .8) * ss(.50, .74, sk[i]) * ss(.9, 2.4, d) * (1 - fo) * .55; let r = R[i] + (.955 - R[i]) * fo + sp1, g = G[i] + (.975 - G[i]) * fo + sp1 * .97, b = B[i] + (.955 - B[i]) * fo + sp1 * .86, a = (A[i] > fo ? A[i] : fo) * (e <= 0 ? 0 : ss(0, .025, e)); const sa = LA[i] * (1 - a), q = GL[i], t = a + sa || 1; R[i] = (r * a + (.30 + .36 * q) * sa) / t; G[i] = (g * a + (.215 + .545 * q) * sa) / t; B[i] = (b * a + (.125 + .675 * q) * sa) / t; A[i] = a + sa;
    }
  }
  // C: the shore field (landscape.js). x, y: the corner in world pixels; w, h: size there; k: pixels of picture for each of them.
  function paint(g, C, x, y, w, h, TW, TH, k, dx, dy) {
    if (!gx) slopes(); const W = Math.max(1, Math.ceil(w * k)), H = Math.max(1, Math.ceil(h * k)), n = W * H; if (n > size) { size = n; pool.length = 0; } if (!cv) cv = document.createElement('canvas'); if (cv.width !== W || cv.height !== H || !img) { cv.width = W; cv.height = H; img = cv.getContext('2d').createImageData(W, H); } else img.data.fill(0); const o = img.data, idx = [new Int32Array(n), new Int32Array(n)], cnt = [0, 0]; used = 0;
    const SX = [arr(), arr()], SY = [arr(), arr()], X = [arr(), arr()], Y = [arr(), arr()], m = C.n;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const sx = x + (i + .5) / k, sy = y + (j + .5) / k, a = sx / TW, b = sy / TH, u = a + b, v = b - a, cx = u * 2 - .5, cy = v * 2 - .5; if (cx < 0 || cy < 0 || cx >= m - 1 || cy >= m - 1) { if (cx < -4 || cy < -4 || cx > m + 4 || cy > m + 4) continue; } const X0 = Math.min(m - 1, Math.max(0, Math.round(cx))), Y0 = Math.min(m - 1, Math.max(0, Math.round(cy))), at = Y0 * m + X0; if (C.sd[at] > 2100) continue; const p = C.pond[at] ? 1 : 0, c = cnt[p]++; idx[p][c] = j * W + i; SX[p][c] = sx; SY[p][c] = sy; X[p][c] = u; Y[p][c] = v; }
    const base = used; for (let p = 0; p < 2; p++) { const q = cnt[p]; if (!q) continue; used = base; const D = depth(arr(), C, q, X[p], Y[p]), R = arr(), G = arr(), B = arr(), A = arr(); if (p) pond(C, q, SX[p], SY[p], X[p], Y[p], D, R, G, B, A, TW, TH); else sea(C, q, X[p], Y[p], D, R, G, B, A); const I = idx[p]; for (let i = 0; i < q; i++) { if (D[i] < -1.2) continue; const t = I[i] * 4; o[t] = R[i] * 255; o[t + 1] = G[i] * 255; o[t + 2] = B[i] * 255; o[t + 3] = A[i] * 255; } }
    cv.getContext('2d').putImageData(img, 0, 0); g.save(); g.beginPath(); g.rect(dx, dy, w, h); g.clip(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(cv, dx, dy, W / k, H / k); g.restore(); clearTimeout(timer); timer = setTimeout(rest, 3000);
  }
  let timer = 0; const rest = () => { pool.length = 0; size = 0; if (cv) cv.width = cv.height = 1; cv = img = null; };
  window.StillWater = { paint };
})();
