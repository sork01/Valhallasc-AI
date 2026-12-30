'use strict';
// Mountains: a height field worn by water, seen from the game's own angle. Ridges run out from the summit, gullies run down the slopes between them,
// snow lies where it is flat, high or sheltered, and the volcano has a real crater. Three shapes of each kind, painted once.
(() => {
  const { min, max, abs, sqrt, exp, sin, cos, floor, PI, hypot, atan2 } = Math, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const hash = n => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); }, N = (x, y) => Landscape.noise(x, y);
  const KINDS = {
    rime: { lit: [150, 164, 184], dark: [52, 64, 90], band: [104, 114, 138], ice: 1, low: .10, foot: [214, 228, 242], tall: 1 },
    horn: { lit: [146, 166, 190], dark: [44, 60, 92], band: [92, 112, 146], ice: 1, low: .10, foot: [212, 228, 244], tall: 1.26, size: [2.9, 3.2, 3.6] },      // Frostwake's needles: smaller at the foot, steeper
    crag: { lit: [205, 150, 104], dark: [66, 40, 40], band: [136, 78, 62], ice: 0, low: 9, foot: [112, 84, 66], tall: .94 },
    cone: { lit: [116, 106, 112], dark: [30, 27, 36], band: [92, 62, 60], ice: 0, low: 9, foot: [74, 66, 68], tall: .86, crater: 1 },
  };
  function field(K, v, seed, nx, ny) {      // heights over the disc [-1,1]², 0..1
    const H = new Float32Array(nx * ny), top = K.crater ? [(v - 1) * .02, -.02] : [(v - 1) * .10, -.10 + v * .03], ways = 5 + v % 2, turn = hash(seed) * 6.28;
    const base = (x, y) => {      // the bare form: a summit, ridges out from it, lesser tops on the ridges
      const far = smooth(.05, .55, hypot(x - top[0], y - top[1])) * .30, wx = x + (N(x * 1.6 + seed, y * 1.6) - .5) * far, wy = y + (N(x * 1.6, y * 1.6 + seed + 9) - .5) * far, dx = wx - top[0], dy = wy - top[1], r = hypot(dx, dy), a = atan2(dy, dx) + (N(r * 2.6 + seed, 3) - .5) * 1.3, w = a / 6.2832 * ways + turn, i = floor(w), f = w - i, d = min(f, 1 - f) * 2, own = hash((f < .5 ? i : i + 1) % ways * 7.3 + seed), edge = smooth(1.0, .80, hypot(x, y));
      if (K.crater) { let h = max(0, 1 - r / .98) ** 1.42 * 1.12; const rim = .80 + (N(a * 1.4 + 7, seed) - .5) * .07 - .10 * smooth(-.1, .9, cos(a - 1.45)); const soft = rim - h; if (soft < 0) h = max(rim - .15, rim + soft * 1.7); return h * edge + (1 - d) * .035 * smooth(0, .4, r) * edge * (1 - r); }
      const cone = max(0, 1 - r / (.84 + own * .16)), sharp = cone ** 1.34; let h = sharp * (1 - .46 * d ** .8 * smooth(0, .30, r)) + .07 * (1 - abs(N(x * 3.1 + seed, y * 3.1) * 2 - 1)) ** 2 * smooth(0, .5, r) * cone * 2; h += max(0, own - .25) * .20 * exp(-(((r - .34 - own * .10) / .10) ** 2)) * (1 - d) ** 2.2; return h * edge;
    };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = base(i / (nx - 1) * 2 - 1, j / (ny - 1) * 2 - 1);
    // Water: waves across the slope, finer each time, bent by the gullies already cut
    const O = H.slice(), sx = 2 / (nx - 1), sy = 2 / (ny - 1); let G = H; for (let oct = 0, F = 4.6, A = .058; oct < 4; oct++, F *= 1.9, A *= .46) {
      const D = new Float32Array(nx * ny); for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
        const k = j * nx + i, gx = (G[k + 1] - G[k - 1]) / (2 * sx), gy = (G[k + nx] - G[k - nx]) / (2 * sy), l = hypot(gx, gy); if (l < .05 || O[k] <= 0) continue; const px = -gy / l, py = gx / l, X = (i * sx - 1) * F, Y = (j * sy - 1) * F, ix = floor(X), iy = floor(Y); let s = 0, W = 0;
        for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const n = (ix + p) * 37 + (iy + q) * 91 + oct * 13 + seed * 3, ox = X - ix - p - .5 + (hash(n) - .5) * .8, oy = Y - iy - q - .5 + (hash(n + 5) - .5) * .8, w = exp(-(ox * ox + oy * oy) * 2.2); s += cos((ox * px + oy * py) * 6.2832 * .95 + hash(n + 9) * .6) * w; W += w; }
        D[k] = s / W * A * smooth(.05, .8, l) * smooth(0, .12, O[k]) * (K.crater ? .62 : 1) * smooth(1.02, .55, O[k]);
      }
      const M = new Float32Array(nx * ny); for (let k = 0; k < M.length; k++) M[k] = G[k] + D[k]; G = M;
    }
    return G;
  }
  const at = (H, nx, ny, x, y) => { x = clamp((x + 1) / 2 * (nx - 1), 0, nx - 1.001); y = clamp((y + 1) / 2 * (ny - 1), 0, ny - 1.001); const i = floor(x), j = floor(y), u = x - i, w = y - j, k = j * nx + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - w) + (H[k + nx] * (1 - u) + H[k + nx + 1] * u) * w; };
  function blur(A, nx, ny, r) { const B = new Float32Array(A.length), C = new Float32Array(A.length), n = 2 * r + 1; for (let j = 0; j < ny; j++) { let s = 0; for (let i = -r; i <= r; i++) s += A[j * nx + clamp(i, 0, nx - 1)]; for (let i = 0; i < nx; i++) { B[j * nx + i] = s / n; s += A[j * nx + min(nx - 1, i + r + 1)] - A[j * nx + max(0, i - r)]; } } for (let i = 0; i < nx; i++) { let s = 0; for (let j = -r; j <= r; j++) s += B[clamp(j, 0, ny - 1) * nx + i]; for (let j = 0; j < ny; j++) { C[j * nx + i] = s / n; s += B[min(ny - 1, j + r + 1) * nx + i] - B[max(0, j - r) * nx + i]; } } return C; }
  const LX = -.74, LY = .60, LZ = -.06;      // the sun: high on the left, so shade falls to the right
  function picture(kind, v, W, D, tall, q) {      // W, D: half width and half depth of the foot in pixels; tall: height in pixels; q: pixels per pixel
    const K = KINDS[kind], seed = { rime: 11, crag: 43, cone: 71, horn: 127 }[kind] + v * 17, nx = 300, ny = 220, raw = field(K, v, seed, nx, ny), calm = blur(raw, nx, ny, 1), H = raw.map((h, i) => h * .25 + calm[i] * .75), soft = blur(H, nx, ny, 5), wide = blur(H, nx, ny, 16), up = tall / .866 / W, sun = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x0 = i / (nx - 1) * 2 - 1, y0 = j / (ny - 1) * 2 - 1; let open = 1; for (let s = 1; s < 22; s++) { const d = s * .034 * (1 + s * .03), x = x0 + LX * d, y = y0 + LZ * d; if (x < -1) break; const over = at(H, nx, ny, x, y) - H[k] - LY / up * d; open = min(open, 1 - over * 16 / (1 + s * .12)); if (open <= 0) break; } sun[k] = clamp(open); }
    const w = Math.ceil((W + 24) * 2 * q), h = Math.ceil((tall * 1.10 + D + 30) * q), cx = w / 2, foot = h - (D + 14) * q, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), I = g.createImageData(w, h), P = I.data, rows = Math.ceil(D * 2 * q * 1.0), deep = new Float32Array(w * h).fill(9);
    let hot = null, fire = null; if (K.crater) {      // lava finds its way down from the lowest place of the rim
      hot = new Float32Array(nx * ny); for (const [a0, len, wd] of [[1.15 - v * .25, 190, 2.5], [2.45 + v * .2, 130, 2.0], [1.95, 60 + v * 20, 1.7]]) { let x = (v - 1) * .02 + cos(a0) * .25, y = -.02 + sin(a0) * .25, vx = cos(a0), vy = sin(a0); for (let s = 0; s < len; s++) { const e = .012, gx = at(H, nx, ny, x + e, y) - at(H, nx, ny, x - e, y), gy = at(H, nx, ny, x, y + e) - at(H, nx, ny, x, y - e), l = hypot(gx, gy) || 1, out = hypot(x, y) || 1, w = (N(s * .055, a0 * 9 + v) - .5) * 1.1; vx = vx * .74 - gx / l * .16 + (x / out - y / out * w) * .10; vy = vy * .74 - gy / l * .16 + (y / out + x / out * w) * .10; const m = hypot(vx, vy) || 1; x += vx / m * .0044; y += vy / m * .0044; const R = wd * (1.1 - s / len * .55) * (1 + .3 * sin(s * .21)), ci = (x + 1) / 2 * (nx - 1), cj = (y + 1) / 2 * (ny - 1); for (let q2 = -5; q2 <= 5; q2++) for (let p = -5; p <= 5; p++) { const ii = floor(ci) + p, jj = floor(cj) + q2; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const d = hypot(ii - ci, (jj - cj) * 1.36), z = clamp(1.4 - d / R) * (1 - s / len * .35); if (z > hot[jj * nx + ii]) hot[jj * nx + ii] = z; } } }
    }
    for (let px = 0; px < w; px++) {      // each column from the near edge back: whatever stands higher shows above what is before it
      const x = (px + .5 - cx) / (W * q); if (abs(x) >= 1) continue; let lastY = -1; const reach = sqrt(1 - x * x);
      for (let r = 0; r <= rows; r++) {
        const y = reach - r / rows * 2 * reach, hh = at(H, nx, ny, x, y), sy = foot + y * D * q - hh * tall * q; const to = Math.ceil(sy); if (lastY < 0) { lastY = min(h, to); continue; } if (to >= lastY) continue; const from = min(lastY, h); lastY = max(0, to);
        const e = 1.6 / nx, gx = (at(H, nx, ny, x + e * 2, y) - at(H, nx, ny, x - e * 2, y)) / (4 * e), gy = (at(H, nx, ny, x, y + e * 2) - at(H, nx, ny, x, y - e * 2)) / (4 * e), k0 = at(soft, nx, ny, x, y) - hh, k1 = at(wide, nx, ny, x, y) - hh, lit0 = at(sun, nx, ny, x, y), lava = hot ? at(hot, nx, ny, x, y) : 0, R = hypot(x, y), inner = K.crater && hypot(x - (v - 1) * .02, y + .02) < .235 && y < .12;
        for (let py = lastY; py < from; py++) {
          const o = (py * w + px) * 4, X = px / q, Y = py / q, g1 = N(X * .055 + seed, Y * .055), g2 = N(X * .17, Y * .17 + seed), g3 = N(X * .50 + 9, Y * .50), bed = N(X * .012 + seed, hh * 13 + X * .004 + g1 * .8), crack = abs(N((X + Y * .5) * .045 + seed * 2, (Y - X * .35) * .06 + g1 * 1.2) * 2 - 1);
          const bx = -(gx + (g2 - .5) * 1.5 + (g3 - .5) * .9) * up, bz = -(gy + (g1 - .5) * 1.3 + (N(X * .19 + 50, Y * .19) - .5) * 1.0) * up, l = sqrt(bx * bx + 1 + bz * bz), nl = (bx * LX + LY + bz * LZ) / l, flat = 1 / l, face = clamp(bz / l * .5 + .5);
          const ao = clamp(1 - k0 * 11, .38, 1.12) * clamp(1 - k1 * 2.6, .55, 1.1), day = smooth(-.12, .80, nl) * lerp(.20, 1, lit0), t = clamp((day * .86 + face * .13 + .05) * ao), scree = smooth(.42, .12, hh) * smooth(.42, .62, flat + (g1 - .5) * .3);
          let a = K.lit, b = K.dark, m = K.band, R0 = lerp(b[0], a[0], t), G0 = lerp(b[1], a[1], t), B0 = lerp(b[2], a[2], t); const s = smooth(.44, .60, bed) * .40 * (1 - scree); R0 = lerp(R0, m[0] * (.42 + t * .9), s); G0 = lerp(G0, m[1] * (.42 + t * .9), s); B0 = lerp(B0, m[2] * (.42 + t * .9), s);
          const grain = 1 + (g3 - .5) * .22 + (g2 - .5) * .20, cut = 1 - smooth(.055, .0, crack) * .34 * (1 - scree) * smooth(.40, .62, g1); R0 *= grain * cut; G0 *= grain * cut; B0 *= grain * cut;
          if (K.ice) { const want = hh * .85 + flat * 1.25 + clamp(k0 * 8, -.22, .30) + (g1 - .5) * .36 + (g2 - .5) * .14 - .93 + smooth(.25, .75, hh) * .34, lay = smooth(-.02, .06, want) + smooth(.12, .0, hh) * smooth(.42, .56, g1 + flat * .3); if (lay > 0) { const y2 = min(1, lay), u = clamp((smooth(-.10, .66, nl) * lerp(.25, 1, lit0) * .82 + face * .16 + .08) * clamp(1 - k0 * 5, .7, 1.05)); R0 = lerp(R0, lerp(126, 254, u) + (g3 - .5) * 9, y2); G0 = lerp(G0, lerp(156, 251, u) + (g3 - .5) * 9, y2); B0 = lerp(B0, lerp(206, 248, u) + (g3 - .5) * 7, y2); } }
          const F = K.foot, low = smooth(.13, .01, hh + (g1 - .5) * .10); R0 = lerp(R0, F[0] * (.66 + t * .5), low * .8); G0 = lerp(G0, F[1] * (.66 + t * .5), low * .8); B0 = lerp(B0, F[2] * (.66 + t * .5), low * .8);
          if (inner) { const z = clamp(smooth(.745, .640, hh) * (.75 + g2 * .5)); R0 = lerp(R0, 255, z); G0 = lerp(G0, lerp(90, 205, z * z), z); B0 = lerp(B0, lerp(24, 96, z * z), z); }
          if (lava > .05) { const crust = smooth(.42, .62, N(X * .13, Y * .13 + 4)), z = smooth(.10, .55, lava); R0 = lerp(R0, lerp(255, 120, crust * .7), z); G0 = lerp(G0, lerp(lerp(96, 206, smooth(.6, 1.2, lava)), 34, crust * .8), z); B0 = lerp(B0, lerp(lerp(22, 92, smooth(.7, 1.3, lava)), 22, crust * .8), z); }
          P[o] = R0; P[o + 1] = G0; P[o + 2] = B0; P[o + 3] = 255 * smooth(1.0, .945, R + (g1 - .5) * .13 + (g3 - .5) * .05);
        }
      }
    }
    g.putImageData(I, 0, 0); const [G, g2] = (() => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; })();
    // the light that lava throws on the rock beside it
    if (hot) { g2.filter = `blur(${7 * q}px)`; const T = fire = document.createElement('canvas'); T.width = w; T.height = h; const t = T.getContext('2d'), J = t.createImageData(w, h); for (let i = 0; i < P.length; i += 4) if (P[i] > 225 && P[i + 2] < 120 && P[i + 1] < 215 && P[i + 3] > 200) { J.data[i] = 255; J.data[i + 1] = P[i + 1]; J.data[i + 2] = P[i + 2]; J.data[i + 3] = 255; } t.putImageData(J, 0, 0); g2.drawImage(T, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .62; g.drawImage(G, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    return { c, x: cx / q, y: foot / q, q, glow: hot && G, hot: hot && fire };
  }
  const SIZE = [4.6, 5.2, 6.1];
  function paint(g, kind, o, q = 1.5) {
    const v = min(o?.v || 0, 2), size = (KINDS[kind].size || SIZE)[v], W = size * 62.2, D = size * 31.1, tall = size * 96 * KINDS[kind].tall, p = picture(kind, v, W, D, tall, q);
    const G = g.createRadialGradient(0, 0, .3, 0, 0, 1); G.addColorStop(0, 'rgba(10,14,28,.42)'); G.addColorStop(.72, 'rgba(10,14,28,.30)'); G.addColorStop(1, 'rgba(10,14,28,0)'); g.save(); g.translate(W * .07, D * .08); g.scale(W * 1.02, D * 1.06); g.fillStyle = G; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(p.c, -p.x, -p.y, p.c.width / p.q, p.c.height / p.q);
    // rocks that came down, lying round the foot
    const r = i => hash(i * 3.7 + v * 31 + kind.length * 7), L = []; let n = 0;      // they lie where a gully let them out: a few fans, big ones furthest down, and long stretches with none
    for (let f = 0; f < 5; f++) { const a = .15 + (f + r(f + 200) * .8) / 5 * 2.9, m = 3 + floor(r(f + 210) * 6), far = r(f + 220); for (let j = 0; j < m; j++, n++) { const t = r(n), big = r(n + 40) ** 2, k = .90 + t * (.10 + far * .16) + big * .05, w = (r(n + 80) + r(n + 120) - 1) * (.10 + t * .16); L.push([cos(a + w) * W * k, sin(a + w) * D * k, 5 + big * (18 + far * 12) + r(n + 160) * 4, n]); } }
    for (const [x, y, z, i] of L.sort((a, b) => a[1] - b[1])) if (y > -D * .35) Flora.drawStone(g, z, i % 6, x, y, false, KINDS[kind].ice ? Scenery.THEMED.frost.rock[2] : 'ash');
    return p;
  }
  // { file name: picture } of all nine, and the fire of the volcanoes by itself (black, laid over the night)
  window.bakePeaks = async only => { const out = {}, blob = c => new Promise(r => c.toBlob(b => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); }, 'image/webp', .86)), q = 1.5, W = 840, H = 780, X = 420, Y = 560;
    for (const kind in KINDS) if (!only || kind === only) for (let v = 0; v < 3; v++) { const c = document.createElement('canvas'); c.width = W * q; c.height = H * q; const g = c.getContext('2d'); g.scale(q, q); g.translate(X, Y); const p = paint(g, kind, { v }, q); out[kind + v] = await blob(c); if (p.hot) { const f = document.createElement('canvas'); f.width = W / 2; f.height = H / 2; const t = f.getContext('2d'); t.scale(.5, .5); t.translate(X, Y); t.drawImage(p.glow, -p.x, -p.y, p.c.width / p.q, p.c.height / p.q); t.globalCompositeOperation = 'lighter'; t.drawImage(p.hot, -p.x, -p.y, p.c.width / p.q, p.c.height / p.q); out[kind + v + '_fire'] = await blob(f); } } return JSON.stringify(out); };
  window.PeakPainter = { paint };
})();
