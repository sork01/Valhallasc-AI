'use strict';
// The hand of the map maker, shared by the zone maps (worldmap.js) and the minimap (field.js). Both paint what is where as flat colour from the world data;
// finish() then turns that into a painted sheet: ruled edges become natural ones, the land gets relief, borders an ink wash. mark() draws one thing standing on it.
window.MapInk = (() => {
  const N = 256, fields = new Map(), clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  // smooth noise that repeats after N samples, `cells` waves across; kept, so a map costs only its own pixels
  function field(cells, seed) {
    const key = cells + ':' + seed; let f = fields.get(key); if (f) return f;
    let q = seed * 7919 + 13; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, grid = Float32Array.from({ length: cells * cells }, R); f = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gx = x / N * cells, gy = y / N * cells, ix = gx | 0, iy = gy | 0, u = gx - ix, v = gy - iy, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), jx = (ix + 1) % cells, jy = (iy + 1) % cells;
      const p = grid[iy * cells + ix], s = grid[iy * cells + jx], r = grid[jy * cells + ix], t = grid[jy * cells + jx]; f[y * N + x] = p + (s - p) * a + (r - p) * b + (p - s - r + t) * a * b;
    }
    fields.set(key, f); return f;
  }
  // c: the flat map; k: its pixels per tile; seed: any number that belongs to the place
  function* steps(c, k, seed = 1, { warp = .95, relief = 1, ink = 1 } = {}) {
    const W = c.width, H = c.height, g = c.getContext('2d'), src = g.getImageData(0, 0, W, H), S = src.data, out = g.createImageData(W, H), O = out.data;
    const A = field(32, seed % 5 + 1), B = field(32, seed % 5 + 11), C = field(64, 3), D = field(16, seed % 7 + 21), F = field(128, 5), per = N / (32 * 2.6 * k), fine = N / (64 * .75 * k), land = N / (16 * 15 * k), M = N - 1;
    const S32 = new Uint32Array(S.buffer), O32 = new Uint32Array(O.buffer), near = Math.max(2, 2 * k), amp = warp * k, X1 = W - 1.001, Y1 = H - 1.001, col = (f, n) => { const v = new Uint16Array(n); for (let q = 0; q < n; q++) v[q] = ((q * f) | 0) & M; return v; };
    const xa = col(per, W), xb = col(fine, W), ya = col(per, H), yb = col(fine, H);
    for (let y = 0; y < H; y++) {
      if (y % 12 === 11) yield;
      const ra = ya[y] * N, rb = yb[y] * N, rc = ((yb[y] + 38) & M) * N, vy = Math.min(1, y / near, (H - 1 - y) / near);
      for (let x = 0; x < W; x++) {
        const a = ra + xa[x], b = xb[x]; let h = vy; if (x < near) h = Math.min(h, x / near); else if (W - 1 - x < near) h = Math.min(h, (W - 1 - x) / near); h *= amp;   // the outer border stays put, so neighbours still meet
        let sx = x + (A[a] * 2 - 1 + (C[rb + b] - .5) * .7) * h, sy = y + (B[a] * 2 - 1 + (C[rc + b] - .5) * .7) * h; sx = sx < 0 ? 0 : sx > X1 ? X1 : sx; sy = sy < 0 ? 0 : sy > Y1 ? Y1 : sy;
        const ix = sx | 0, iy = sy | 0, r = iy * W + ix, o = y * W + x, c0 = S32[r]; if (c0 === S32[r + 1] && c0 === S32[r + W] && c0 === S32[r + W + 1]) { O32[o] = c0; continue; }   // flat colour: nothing to mix
        const u = sx - ix, v = sy - iy, p = r * 4, q = p + W * 4, i = o * 4, m0 = (1 - u) * (1 - v) * S[p + 3], m1 = u * (1 - v) * S[p + 7], m2 = (1 - u) * v * S[q + 3], m3 = u * v * S[q + 7], m = m0 + m1 + m2 + m3; if (m < 1) continue;
        O[i] = (S[p] * m0 + S[p + 4] * m1 + S[q] * m2 + S[q + 4] * m3) / m; O[i + 1] = (S[p + 1] * m0 + S[p + 5] * m1 + S[q + 1] * m2 + S[q + 5] * m3) / m; O[i + 2] = (S[p + 2] * m0 + S[p + 6] * m1 + S[q + 2] * m2 + S[q + 6] * m3) / m; O[i + 3] = m;
      }
    }
    // what a wide brush would make of it, a small picture: where a pixel differs from that, there is a border
    const f = clamp(1 / (1.15 * k), .05, .6), s = document.createElement('canvas'), w = s.width = Math.max(4, Math.round(W * f)), hh = s.height = Math.max(4, Math.round(H * f)), sg = s.getContext('2d', { willReadFrequently: true }); g.putImageData(out, 0, 0); sg.imageSmoothingQuality = 'high'; sg.drawImage(c, 0, 0, w, hh); const low = sg.getImageData(0, 0, w, hh), L = low.data;
    const step = Math.max(1, Math.round(2.4 * k * land)), xl = col(land, W), xg = col(fine * 1.7, W), xs = new Uint16Array(W), xt = new Float32Array(W); for (let x = 0; x < W; x++) { const q = clamp((x + .5) * w / W - .5, 0, w - 1.001); xs[x] = q | 0; xt[x] = q - xs[x]; }
    for (let y = 0; y < H; y++) {
      if (y % 12 === 11) yield;
      const ly = ((y * land) | 0) & M, l0 = ly * N, l1 = ((ly + step) & M) * N, f0 = ya[y] * N, f1 = ((ya[y] + 3) & M) * N, gr = (((y * fine * 1.7) | 0) & M) * N, q = clamp((y + .5) * hh / H - .5, 0, hh - 1.001), sy = q | 0, v = q - sy, row = sy * w;
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4; if (!O[i + 3]) continue;
        const u = xt[x], p = (row + xs[x]) * 4, d = p + w * 4, w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = (1 - u) * v, w3 = u * v;
        let e = (Math.abs(O[i] - L[p] * w0 - L[p + 4] * w1 - L[d] * w2 - L[d + 4] * w3) + Math.abs(O[i + 1] - L[p + 1] * w0 - L[p + 5] * w1 - L[d + 1] * w2 - L[d + 5] * w3) + Math.abs(O[i + 2] - L[p + 2] * w0 - L[p + 6] * w1 - L[d + 2] * w2 - L[d + 6] * w3)) / 150 - .06; e = e < 0 ? 0 : e > 1 ? 1 : e;
        const lx = xl[x], fx = xa[x], t = 1 - ((D[l1 + ((lx + step) & M)] - D[l0 + lx]) * .62 + (A[f1 + ((fx + 3) & M)] - A[f0 + fx]) * .20 - (F[gr + xg[x]] - .5) * .10) * relief - e * .34 * ink;
        O[i] = O[i] * t + 1; O[i + 1] = O[i + 1] * t; O[i + 2] = O[i + 2] * t - 1;      // (the array clamps)
      }
    }
    g.putImageData(out, 0, 0); window.giveBack?.(src, out, low);      // some 7 MB for every map: given back now, not at the next big clean-up
    s.width = s.height = 1; return c;
  }
  // steps() stops every dozen rows, so a map can be painted a little at a time; finish() does it in one go
  const finish = (...a) => { const it = steps(...a); let r; do r = it.next(); while (!r.done); return r.value; };
  const parts = new Map(), rgb = c => { let v = parts.get(c); if (!v) { const s = /^#([0-9a-f]{6})/i.exec(c), t = /(\d+)\D+(\d+)\D+(\d+)/.exec(c); v = s ? [0, 2, 4].map(i => parseInt(s[1].slice(i, i + 2), 16)) : t ? t.slice(1, 4).map(Number) : [140, 130, 110]; parts.set(c, v); } return v; };
  const tone = (c, f) => { const v = rgb(c); return f > 0 ? `rgb(${v.map(e => Math.round(e + (255 - e) * f))})` : `rgb(${v.map(e => Math.round(e * (1 + f)))})`; };
  const styleOf = kind => /pine|elderash|spruce|cypress/.test(kind) ? 'pine' : /tree|palm|kapok|fig|oak|birch|willow|apple|gloomstalk|thicket|kelp/.test(kind) ? 'tree' : /peak|crag$/.test(kind) ? 'peak' : /rock|boulder|stone|spire|crystal|obelisk|prism|geode/.test(kind) ? 'rock' : /bush|shrub|fern|flower|bloom|brush|reed|lily|coral|anemone|grass|caps|moss/.test(kind) ? 'bush' : /house|chapel|cottage|lodge|tent|pavilion|stall|mill|hall|hut/.test(kind) ? 'house' : 'post';
  // one thing on the map at (x, y), r pixels in radius (or w by d); light falls from the upper left
  function mark(g, kind, x, y, r, colour, w = 0, d = 0) {
    const st = styleOf(kind), disc = (a, b, q, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(a, b, q, 0, 6.283); g.fill(); };
    if (w) {
      const a = x - w / 2, b = y - d / 2; g.fillStyle = 'rgba(16,12,20,.34)'; g.fillRect(a + r * .5, b + r * .5, w, d);
      if (st === 'house') { const wide = w >= d, v = rgb(colour), m = (v[0] + v[1] + v[2]) / 3; colour = `rgb(${v.map(e => Math.max(0, Math.min(255, Math.round(m + (e - m) * 1.35))))})`; g.fillStyle = tone(colour, -.10); g.fillRect(a, b, w, d); g.fillStyle = tone(colour, .05); wide ? g.fillRect(a, b, w, d / 2) : g.fillRect(a, b, w / 2, d); g.strokeStyle = tone(colour, -.5); g.lineWidth = Math.max(.45, r * .14); g.strokeRect(a, b, w, d); g.strokeStyle = tone(colour, -.3); g.beginPath(); wide ? (g.moveTo(a, y), g.lineTo(a + w, y)) : (g.moveTo(x, b), g.lineTo(x, b + d)); g.stroke(); }
      else { g.fillStyle = tone(colour, -.10); g.fillRect(a, b, w, d); g.fillStyle = tone(colour, .22); const e = Math.max(.6, Math.min(w, d) * .3); w >= d ? g.fillRect(a, b, w, e) : g.fillRect(a, b, e, d); }
      return;
    }
    disc(x + r * .42, y + r * .46, r * .96, 'rgba(14,14,20,.26)');
    if (st === 'tree') { disc(x, y, r, tone(colour, -.34)); disc(x - r * .12, y - r * .16, r * .78, colour); disc(x - r * .32, y - r * .38, r * .42, tone(colour, .24)); }
    else if (st === 'pine') { const t = (s, f, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - r * 1.5); g.lineTo(x + r * f, y + r * .8); g.lineTo(x + r * s, y + r * .8); g.closePath(); g.fill(); }; t(-.95, .95, tone(colour, -.30)); t(-.95, 0, tone(colour, .14)); }
    else if (st === 'peak') { const t = (a, b, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - r * 1.5); g.lineTo(x + r * a, y + r * .7); g.lineTo(x + r * b, y + r * .7); g.closePath(); g.fill(); }; t(-1.15, .12, tone(colour, .22)); t(.12, 1.15, tone(colour, -.34)); }
    else if (st === 'rock') { g.fillStyle = tone(colour, -.36); g.beginPath(); for (const [a, b] of [[-1, .3], [-.6, -.7], [.3, -.95], [1, -.1], [.75, .75], [-.4, .85]]) g.lineTo(x + a * r, y + b * r); g.closePath(); g.fill(); g.fillStyle = tone(colour, .20); g.beginPath(); for (const [a, b] of [[-1, .3], [-.6, -.7], [.3, -.95], [.1, -.05]]) g.lineTo(x + a * r, y + b * r); g.closePath(); g.fill(); }
    else if (st === 'bush') { const q = /flower|bloom|lily|caps/.test(kind) ? .7 : 1; disc(x, y, r * .8 * q, tone(colour, -.22)); disc(x - r * .2 * q, y - r * .24 * q, r * .46 * q, tone(colour, .20)); }
    else { disc(x, y, r, tone(colour, -.5)); disc(x, y, r * .72, colour); disc(x - r * .2, y - r * .22, r * .3, tone(colour, .4)); }
  }
  return { finish, steps, mark, tone, rgb, styleOf };
})();
