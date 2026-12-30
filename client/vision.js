'use strict';
// The painted sky of the opening (intro.js): what the old magic shows over the sea while the narrator tells the story. Fire-lit cloud, the first forge
// in its mountain, the gods' hall, nine chains and the burning roots of the world. The still parts are painted once, a little per frame, from the same
// noise the ground uses; light, smoke, sparks and flames are laid over them every frame.
(() => {
  const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, v) => a + (b - a) * v, ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }, smooth = (a, b, v) => ease((v - a) / (b - a));
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const N = (x, y) => window.Landscape ? Landscape.noise(x, y) : rnd(Math.floor(x) + Math.floor(y) * 57);
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const W = 1600, H = 900, PX = .222, PY = .275, HX = .80, HY = .34;      // the scene's size, the crater, the hall's threshold
  const L = {}; let job = null, done = false;

  // Per-pixel painting, a band of rows at a time so that no frame waits for it.
  function* paint(w, h, f) { const [c, g] = canvas(w, h), im = g.createImageData(w, h), d = im.data, o = [0, 0, 0, 0]; for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) { f(x, y, o); const i = (y * w + x) * 4; d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; d[i + 3] = o[3] * 255; } if (y % 10 === 9) yield; } g.putImageData(im, 0, 0), window.giveBack?.(im); return c; }
  const billow = (x, y) => { const wx = N(x * .6 + 40, y * .6) * 9, wy = N(x * .6, y * .6 + 70) * 6, a = N(x + wx, y + wy), b = 1 - Math.abs(N(x * 2.1 + wy, y * 2.1 + 13) * 2 - 1); return a * .72 + b * .28; };

  function* build() {
    // Cloud lit from below: the light of the forge on the left, of the hall on the right. It thins out raggedly where the sea begins.
    const heap = (x, y) => { let v = 0, a = .5, X = x + (N(x * .8 + 20, y * .8) - .5) * 1.1, Y = y + (N(x * .8, y * .8 + 50) - .5) * .8; for (let o = 0; o < 5; o++) { const n = N(X, Y); v += a * (o ? 1 - Math.abs(n * 2 - 1) * .9 : n * 1.1); X = X * 2.07 + 17.3; Y = Y * 2.07 + 9.1; a *= .48; } return v; };      // round heads of cloud, not streaks
    L.sky = yield* paint(640, 272, (x, y, o) => {
      const u = x / 640, v = y / 400, far = 1 + v * 1.5, X = (u - .5) * 6.2 * far + 7, Y = v * 12.5 * (.55 + v) + 3, fx = u - PX, fy = v - PY, hx = u - HX, hy = v - HY + .08, df = Math.hypot(fx * 1.75, fy * 1.1), dh = Math.hypot(hx * 1.9, hy * 1.2), n = heap(X, Y);
      const gx = heap(X + .16, Y) - n, gy = heap(X, Y + .16) - n, sF = (fx * gx + fy * gy) / (df + .05), sH = (hx * gx + hy * gy) / (dh + .05), fire = Math.exp(-df * df * 22), gold = Math.exp(-dh * dh * 17), body = smooth(.40, .86, n), hollow = smooth(.62, .40, n), up = clamp(gy * 2.2 + .35, 0, 1);
      let r = lerp(34, 92, body) - up * 14 + v * 30, g = lerp(16, 42, body) - up * 5 + v * 8, b = lerp(32, 58, body) + up * 4; const cool = smooth(.17, .245, u + (n - .6) * .10); r = lerp(r, lerp(41, 50, body) - up * 4 + v * 4, cool); g = lerp(g, lerp(48, 74, body) + v * 4, cool); b = lerp(b, lerp(88, 120, body) + up * 6, cool); const f = fire * (.42 + clamp(sF * 3.4, -.3, 1.1) * body + hollow * .28), q = gold * (.40 + clamp(sH * 3.4, -.3, 1.1) * body + hollow * .35);
      r += f * 215 + q * 178; g += f * 84 + q * 134; b += f * 22 + q * 62; o[0] = r; o[1] = g; o[2] = b; o[3] = smooth(.66, .36, v + (n - .6) * .30);
    }); yield;
    L.drift = yield* paint(720, 150, (x, y, o) => {      // a nearer bank of cloud that slides past (its two ends match)
      const k = x / 720, m = smooth(.78, 1, k), Y = y * .021 + 31, at = q => heap(q * .0105 + 90, Y), n = m > 0 ? lerp(at(x), at(x - 720), m) : at(x), b = heap(x * .0105 + 90, Y + .14), v = y / 150, l = clamp((b - n) * 3 + .4, 0, 1); o[0] = 40 + l * 36; o[1] = 42 + l * 48; o[2] = 72 + l * 52; o[3] = smooth(.56, .92, n + .16 * Math.sin(v * Math.PI)) * smooth(0, .35, v) * smooth(1, .55, v) * .72;
    }); yield;
    // The mountain: gullies run down from the rim, their left flanks catching the sky, everything near the top glowing with what is inside.
    const mw = 760, mh = 420, cx = 330, top = 62, foot = 372, prof = x => { const s = x < cx ? -1 : 1, d = Math.abs(x - cx) / (s < 0 ? 318 : 402), rough = (N(x * .05, 5) - .5) * 26 * Math.min(1, d * 6) + (N(x * .17, 9) - .5) * 9; if (Math.abs(x - cx) < 34) return top + 12 - Math.abs(x - cx) * .24 + (N(x * .22, 3) - .5) * 9; return d >= 1 ? foot + 40 : foot - (foot - top) * Math.pow(1 - d, 1.62) * (1 + .05 * Math.sin(d * 9)) + rough; };
    const line = Float32Array.from({ length: mw }, (_, x) => prof(x)), farLine = Float32Array.from({ length: mw }, (_, x) => foot - 128 * Math.exp(-(((x - 560) / 128) ** 2)) - 84 * Math.exp(-(((x - 690) / 74) ** 2)) - 74 * Math.exp(-(((x - 96) / 90) ** 2)) + (N(x * .06, 21) - .5) * 26);
    L.mount = yield* paint(mw, mh, (x, y, o) => {
      const haze = smooth(foot + 14, foot - 118, y + (N(x * .03, y * .05) - .5) * 60), a = clamp(y - line[x] + .5, 0, 1);
      if (a > 0) {
        const dy = y - top + 26, ang = (x - cx) / dy, q = dy * .012, R = z => { const m = N(z * 7.5 + 3, q * 1.7) * .62 + (1 - Math.abs(N(z * 17 + 40, q * 3.2 + 8) * 2 - 1)) * .38; return m; }, r0 = R(ang), sl = (R(ang + .022) - r0) * 9, grit = N(x * .33, y * .33) - .5, near = Math.exp(-((x - cx) ** 2 / 15000 + (y - top) ** 2 / 9000)), lit = clamp(.42 - sl * 1.35 + grit * .5, 0, 1.3);
        const w = smooth(60, 300, y - top); o[0] = lerp(48, 40, w) + lit * lerp(76, 44, w) + near * (110 + lit * 130); o[1] = lerp(27, 26, w) + lit * lerp(42, 32, w) + near * (28 + lit * 66); o[2] = lerp(29, 33, w) + lit * lerp(40, 38, w) + near * (6 + lit * 18);
        const h = (1 - haze) * .8; o[0] = lerp(o[0], 118, h); o[1] = lerp(o[1], 58, h); o[2] = lerp(o[2], 52, h); o[3] = a * haze * smooth(0, 70, x) * smooth(mw, mw - 90, x); return;
      }
      const b = clamp(y - farLine[x] + .5, 0, 1); if (b <= 0) { o[3] = 0; return; } const s = (N(x * .10 + y * .05, y * .06 + 60) - .5) * 26; o[0] = 86 + s; o[1] = 42 + s * .6; o[2] = 46 + s * .6; o[3] = b * haze * .72 * smooth(0, 70, x) * smooth(mw, mw - 130, x);
    }); yield;
    {      // the lava, in the gullies: drawn as light on a layer of its own, so that it can breathe
      const [c, g] = canvas(mw, mh); g.lineCap = g.lineJoin = 'round'; const runs = []; const run = (x, y, ang, len, w, seed, d) => { const P = [[x, y]]; let a = ang; for (let k = 1; k <= 22; k++) { a = lerp(a, ang, .25) + (rnd(seed + k) - .5) * .55; x += Math.sin(a) * len / 22; y = Math.max(y + Math.cos(a) * len / 22, line[clamp(x | 0, 0, mw - 1)] + 3); P.push([x, y]); if (d < 2 && (k === 7 || k === 13) && rnd(seed + k * 7) > .35) run(x, y, a + (rnd(seed + k * 3) > .5 ? .42 : -.42), len * .42, w * .55, seed + k * 11, d + 1); } runs.push([P, w]); };
      [[-20, -.72, 215, 3], [-9, -.30, 292, 5], [3, .10, 205, 6], [15, .52, 318, 4.6], [24, .80, 190, 2.6]].forEach(([dx, a, len, w], i) => run(cx + dx, line[cx + dx] + 2, a, len, w, 31 + i * 97, 0)); yield;
      for (const [col, k, blur] of [['rgba(255,70,16,.34)', 4.6, 16], ['rgba(255,92,22,.75)', 1.9, 6], ['#ff9a34', 1, 0], ['#ffe9a4', .42, 0]]) { g.strokeStyle = col; g.shadowColor = '#ff5a14'; g.shadowBlur = blur; for (const [P, w] of runs) for (let i = 1; i < P.length; i++) { const f = 1 - i / P.length * .82; g.globalAlpha = Math.min(1, f * 1.25); g.lineWidth = Math.max(.5, w * k * f * (.8 + .4 * rnd(i * 3 + w))); g.beginPath(); g.moveTo(...P[i - 1]); g.lineTo(...P[i]); g.stroke(); } yield; }
      g.globalAlpha = 1; g.shadowBlur = 0; g.globalCompositeOperation = 'destination-in'; const G = g.createLinearGradient(0, foot - 90, 0, foot + 6); G.addColorStop(0, '#000'); G.addColorStop(1, 'transparent'); g.fillStyle = G; g.fillRect(0, 0, mw, mh); L.lava = c;
    }
    L.m = { x: cx, y: top + 6, w: mw, h: mh, foot };
    // Smoke, as four rolling heaps, each cold and fire-lit.
    L.smoke = []; for (let i = 0; i < 5; i++) for (const hot of [0, 1]) { L.smoke.push(yield* paint(128, 128, (x, y, o) => { const X = (x - 64) / 64, Y = (y - 64) / 64, r = Math.hypot(X, Y), q = i * 13.7, n = heap(X * 1.25 + q, Y * 1.25 + q * .7), gx = heap(X * 1.25 + q + .13, Y * 1.25 + q * .7) - n, gy = heap(X * 1.25 + q, Y * 1.25 + q * .7 + .13) - n, ball = Math.sqrt(Math.max(0, 1 - r * r)), sky = clamp(.42 - Y * .42 - X * .2 + (gy + gx * .5) * 1.7, 0, 1), low = clamp(.05 + Y * .75 + X * -.1 - gy * 2.1, 0, 1) * (.35 + ball * .65); if (hot) { o[0] = 255; o[1] = 96 + low * 70; o[2] = 26 + low * 30; } else { o[0] = 30 + sky * 74; o[1] = 22 + sky * 56; o[2] = 30 + sky * 58; } const a = smooth(.98, .50, r + (.62 - n) * .85); o[3] = hot ? a * low * .95 : a * .9; })); yield; }
    // One tongue of flame, and a soft glow; everything that burns is made of these.
    L.flame = []; for (let i = 0; i < 4; i++) { L.flame.push(yield* paint(64, 110, (x, y, o) => { const v = 1 - y / 110, u = (x - 32) / 32 + (N(y * .05 + i * 9, i * 5) - .5) * 1.3 * v, w = .74 * Math.pow(1 - v, .62) * smooth(-.02, .16, v), e = 1 - Math.abs(u) / Math.max(.02, w) - (N(x * .10 + i * 30, y * .055) - .5) * 1.4 * v, a = smooth(0, .55, e), c = smooth(.1, 1, e) * (1 - v * .8); o[0] = 255; o[1] = 84 + c * 150; o[2] = 18 + c * c * 130; o[3] = a * smooth(1, .55, v) * .9; })); yield; }
    L.glow = yield* paint(64, 64, (x, y, o) => { const r = Math.hypot(x - 31.5, y - 31.5) / 32, a = Math.max(0, 1 - r); o[0] = 255; o[1] = 255; o[2] = 255; o[3] = a * a * a * (3 - 2 * a) * .5 + a * a * .5; });
    L.foam = []; for (let i = 0; i < 5; i++) { L.foam.push(yield* paint(128, 128, (x, y, o) => { const X = (x - 64) / 64, Y = (y - 64) / 64, r = Math.hypot(X, Y), wx = N(x * .05 + i * 9, y * .05) * 2.4, n = N(x * .035 + i * 20 + wx, y * .035), web = Math.max(1 - Math.abs(N(x * .052 + wx + i * 50, y * .052 + i * 8) * 2 - 1) * 2.6, .72 - Math.abs(N(x * .11 + i * 31, y * .11 + wx) * 2 - 1) * 2.2); const a = smooth(.25, .95, web + n * .45 - .12) * smooth(1, .25, r + (n - .5) * .8); o[0] = 226 + a * 26; o[1] = 242 + a * 12; o[2] = 244 + a * 10; o[3] = a; })); yield; }
    hall(); yield; L.shelf = yield* paint(380, 130, (x, y, o) => {      // the cloud the hall stands on: heads of cumulus, white-gold where the door lights them
      const u = (x - 190) / 190, v = y / 130, X = u * 3.1 + 4, Y = v * 2.3 + 60, n = heap(X, Y), l = heap(X - u * .25, Y - .16) - n, topEdge = .22 + (N(x * .045, 3) - .5) * .16 + u * u * .22, low = .74 - u * u * .40 + (n - .6) * .45, lit = clamp(.45 - l * 2.4, 0, 1) * Math.exp(-u * u * 2.2), up = clamp(1 - (v - topEdge) * 1.9, 0, 1);
      o[0] = 92 + lit * 140 * up + up * 40; o[1] = 66 + lit * 122 * up + up * 40; o[2] = 88 + lit * 48 * up + up * 36; o[3] = Math.min(1, smooth(topEdge - .07, topEdge + .05, v + (n - .45) * .3) * smooth(low + .22, low - .10, v) * smooth(1.02, .66, Math.abs(u) + (.5 - n) * .3) * 1.25);
    }); yield; links(); yield; yield* roots(); done = true;
  }

  // ---- the gods' hall: a stave hall on a shelf of cloud, light pouring from its open door past a seat nobody was given -------------------
  function hall() {
    const [c, g] = canvas(620, 520), X = 310, fl = 372, P = (pts, f, s, w = 1) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = w; g.stroke(); } };
    let G = g.createRadialGradient(X, fl - 60, 10, X, fl - 60, 290); G.addColorStop(0, 'rgba(255,226,150,.62)'); G.addColorStop(.45, 'rgba(255,196,110,.20)'); G.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = G; g.fillRect(0, 0, 620, 520);
    const tier = (hw, y, h, over, tone) => {      // one storey: wall staves, then the shingled roof above it with its lit ridge
      const wall = g.createLinearGradient(X - hw, 0, X + hw, 0); wall.addColorStop(0, '#2e1d1c'); wall.addColorStop(.5, tone); wall.addColorStop(1, '#2a1a1c'); g.fillStyle = wall; g.fillRect(X - hw, y - h, hw * 2, h); for (let i = -hw + 5; i < hw; i += 9) { g.fillStyle = 'rgba(16,8,10,.5)'; g.fillRect(X + i, y - h, 1.6, h); g.fillStyle = 'rgba(255,208,130,.16)'; g.fillRect(X + i + 2, y - h, 1.2, h); }
      const rh = h * .9 + hw * .30, a = [X - hw - over, y - h + 9], b = [X + hw + over, y - h + 9], p = [X, y - h - rh], bend = q => [lerp(a[0], p[0], q), lerp(a[1], p[1], q) + Math.sin(q * Math.PI) * rh * .13]; const L1 = [], R1 = []; for (let i = 0; i <= 12; i++) { const m = bend(i / 12); L1.push(m); R1.unshift([X * 2 - m[0], m[1]]); } const roof = g.createLinearGradient(0, p[1], 0, a[1]); roof.addColorStop(0, '#7b5430'); roof.addColorStop(.5, '#4a2f25'); roof.addColorStop(1, '#2c1b1b'); P([...L1, ...R1], roof);
      g.save(); g.beginPath(); [...L1, ...R1].forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.clip(); for (let r = 0, yy = p[1]; yy < a[1] + 4; yy += 7, r++) for (let x = X - hw - over; x < X + hw + over; x += 11) { const xx = x + (r & 1) * 5.5, t = rnd(r * 91 + x); g.fillStyle = t > .5 ? `rgba(255,206,130,${(t - .5) * .34})` : `rgba(10,4,8,${(.5 - t) * .5})`; g.fillRect(xx, yy, 10, 6); g.fillStyle = 'rgba(12,6,8,.4)'; g.fillRect(xx, yy + 5.6, 10, 1.4); } g.restore();
      g.strokeStyle = 'rgba(255,214,134,.85)'; g.lineWidth = 2; g.beginPath(); L1.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke(); g.strokeStyle = 'rgba(255,196,110,.5)'; g.beginPath(); R1.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke();
      for (const s of [-1, 1]) { const q = [X + s * (hw + over), a[1]], z = 5 + hw * .055; g.strokeStyle = '#c08a48'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(q[0] - s * 5, q[1] - 2); g.bezierCurveTo(q[0] + s * z, q[1] - 2, q[0] + s * z * 1.8, q[1] - z * 1.2, q[0] + s * z * 1.1, q[1] - z * 2.3); g.quadraticCurveTo(q[0] + s * z * .5, q[1] - z * 2.6, q[0] + s * z * 1.9, q[1] - z * 2.9); g.stroke(); }      // the dragon heads on the gables
      return p;
    };
    tier(150, fl, 66, 26, '#5b3a2a'); tier(98, fl - 118, 34, 20, '#6a442e'); const tip = tier(52, fl - 206, 26, 15, '#7a5134'); g.strokeStyle = '#e8b868'; g.lineWidth = 3; g.beginPath(); g.moveTo(tip[0], tip[1] + 2); g.lineTo(tip[0], tip[1] - 26); g.stroke();
    for (const [y, xs] of [[fl - 34, [-126, -100, -74, 74, 100, 126]], [fl - 136, [-72, -44, 44, 72]]]) for (const x of xs) { g.fillStyle = '#ffdf96'; g.shadowColor = '#ffb850'; g.shadowBlur = 12; g.beginPath(); g.moveTo(X + x - 5, y + 11); g.lineTo(X + x - 5, y - 6); g.quadraticCurveTo(X + x, y - 14, X + x + 5, y - 6); g.lineTo(X + x + 5, y + 11); g.fill(); g.shadowBlur = 0; }
    { const dw = 42, dh = 82; g.shadowColor = '#ffc668'; g.shadowBlur = 34; const D = g.createLinearGradient(0, fl - dh, 0, fl); D.addColorStop(0, '#ffe7ac'); D.addColorStop(1, '#fffbe8'); g.fillStyle = D; g.beginPath(); g.moveTo(X - dw, fl); g.lineTo(X - dw, fl - dh * .6); g.quadraticCurveTo(X - dw, fl - dh, X, fl - dh * 1.12); g.quadraticCurveTo(X + dw, fl - dh, X + dw, fl - dh * .6); g.lineTo(X + dw, fl); g.fill(); g.fill(); g.shadowBlur = 0; g.strokeStyle = '#8a5c30'; g.lineWidth = 6; g.stroke(); g.strokeStyle = '#e8b868'; g.lineWidth = 1.6; g.stroke(); }
    { const y = fl + 2; g.fillStyle = '#23161c'; g.beginPath(); g.moveTo(X - 17, y); g.lineTo(X - 17, y - 27); g.lineTo(X - 15, y - 62); g.quadraticCurveTo(X - 9, y - 72, X, y - 79); g.quadraticCurveTo(X + 9, y - 72, X + 15, y - 62); g.lineTo(X + 17, y - 27); g.lineTo(X + 17, y); g.lineTo(X + 11, y); g.lineTo(X + 11, y - 12); g.lineTo(X - 11, y - 12); g.lineTo(X - 11, y); g.closePath(); g.fill(); for (const s of [-1, 1]) { g.fillRect(X + s * 20 - 4, y - 36, 8, 36); g.beginPath(); g.arc(X + s * 20, y - 38, 5, 0, TAU); g.fill(); g.beginPath(); g.arc(X + s * 14, y - 66, 4, 0, TAU); g.fill(); } g.strokeStyle = 'rgba(255,232,170,.9)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(X - 15, y - 62); g.quadraticCurveTo(X - 9, y - 72, X, y - 79); g.quadraticCurveTo(X + 9, y - 72, X + 15, y - 62); g.stroke(); g.fillStyle = '#3a2430'; g.fillRect(X - 15, y - 27, 30, 6); }      // the empty seat
    L.hall = c; L.h = { x: X, y: fl };
    const [b, q] = canvas(420, 420); q.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { const k = i / 8 * 2 - 1, wd = 9 + rnd(i + 7) * 20, x0 = 210 + k * 30, x1 = 210 + k * 176; const Q = q.createLinearGradient(0, 0, 0, 420); Q.addColorStop(0, 'rgba(255,232,170,0)'); Q.addColorStop(.35, `rgba(255,226,156,${.05 + rnd(i) * .09})`); Q.addColorStop(1, 'rgba(255,214,140,0)'); for (let s = 0; s < 5; s++) { q.fillStyle = Q; const e = wd * (1 - s * .19); q.beginPath(); q.moveTo(x0 - e * .2, 0); q.lineTo(x0 + e * .2, 0); q.lineTo(x1 + e, 420); q.lineTo(x1 - e, 420); q.fill(); } } L.beam = b;
  }

  // ---- forged links, seen flat and on edge, cold and glowing --------------------------------------------------------------------------------
  function links() {
    L.link = {}; for (const [name, edge] of [['flat', 0], ['edge', 1]]) for (const hot of [0, 1]) {
      const [c, g] = canvas(64, 40); g.translate(32, 20); g.lineCap = 'round';
      const ring = (w, col, dx = 0, dy = 0) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); if (edge) { g.moveTo(-23 + dx, dy); g.lineTo(23 + dx, dy); } else g.ellipse(dx, dy, 21, 11.5, 0, 0, TAU); g.stroke(); };
      if (hot) { g.shadowColor = '#ff6a1c'; g.shadowBlur = 9; ring(8, '#c8380c'); g.shadowBlur = 0; ring(6, '#ff7a24'); ring(3, '#ffc65e', 0, -.6); ring(1.2, '#fff2bc', 0, -.9); }
      else { ring(9, '#14131a'); ring(7, '#3d404c'); ring(4.6, '#5f6674', -.4, -.9); ring(1.5, 'rgba(226,232,244,.85)', -.8, -2.2); g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${i & 1 ? '120,66,36' : '20,18,24'},.3)`; g.fillRect(-30 + rnd(i) * 60, -15 + rnd(i + 40) * 30, 1.5 + rnd(i + 9) * 3, 1.4); } }
      L.link[name + hot] = c;
    }
  }

  // ---- the roots that hold up the sky -------------------------------------------------------------------------------------------------------------
  function* roots() {
    L.roots = []; for (let i = 0; i < 6; i++) {
      const w = 420, h = 470, [c, g] = canvas(w, h), [e, eg] = canvas(w, h), fire = []; g.lineCap = g.lineJoin = eg.lineCap = 'round';
      const grow = (x, y, ang, len, wd, seed, d) => {
        const n = Math.max(6, Math.round(len / 11)), P = [], twist = rnd(seed) * 9; let a = ang; for (let k = 0; k <= n; k++) { P.push([x, y, a, wd * Math.pow(1 - k / n, .72) + .6]); a = lerp(a, ang * .6, .08) + (N(k * .35 + seed, d * 9) - .5) * .62; x += Math.sin(a) * len / n; y += Math.cos(a) * len / n; }
        const at = (k, s) => { const [px, py, pa, pw] = P[k]; return [px + Math.cos(pa) * s * pw * .5, py - Math.sin(pa) * s * pw * .5]; };
        for (let k = 0; k < n; k++) { g.strokeStyle = '#120b0c'; g.lineWidth = P[k][3] + 2.4; g.beginPath(); g.moveTo(P[k][0], P[k][1]); g.lineTo(P[k + 1][0], P[k + 1][1]); g.stroke(); }
        const F = Math.max(3, Math.min(19, Math.round(wd / 2.4))); for (let f = 0; f < F; f++) { const s0 = F < 2 ? 0 : f / (F - 1) * 2 - 1; for (let k = 0; k < n; k++) { const wob = q => clamp(s0 + Math.sin(q * .55 + twist + f * .3) * .16 + (N(q * .5 + f * 7, seed) - .5) * .30, -.98, .98), p = at(k, wob(k)), q = at(k + 1, wob(k + 1)), sh = clamp(.52 - s0 * .42 + (rnd(f * 13 + k + seed) - .5) * .34, .05, 1), warm = .5 + .5 * s0; g.strokeStyle = `rgb(${22 + sh * 62 + warm * 34},${14 + sh * 38 + warm * 9},${16 + sh * 30})`; g.lineWidth = Math.max(.7, P[k][3] / F * 1.5); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); if (f % 3 === 0 && wd > 7) { g.strokeStyle = 'rgba(10,5,8,.55)'; g.lineWidth = .9; g.beginPath(); g.moveTo(p[0] + 1, p[1]); g.lineTo(q[0] + 1, q[1]); g.stroke(); } } }
        for (let k = 2; k < n; k++) if (wd > 9 && rnd(seed + k * 5) > .52) { const s = N(k * .4 + seed, 77) * 1.6 - .8, p = at(k - 1, s), q = at(k, N((k + 1) * .4 + seed, 77) * 1.6 - .8), bw = Math.max(.7, P[k][3] * .055); for (const [col, m, bl] of [['rgba(255,80,18,.5)', 3.4, 9], ['#ff8a2c', 1.4, 0], ['#ffe6a0', .6, 0]]) { eg.strokeStyle = col; eg.shadowColor = '#ff5a14'; eg.shadowBlur = bl; eg.lineWidth = bw * m; eg.beginPath(); eg.moveTo(...p); eg.lineTo(...q); eg.stroke(); } eg.shadowBlur = 0; }
        for (let k = d ? 2 : 3; k <= n; k++) if (rnd(seed * 3 + k) > (d ? .74 : .82)) { const p = at(Math.min(k, n), rnd(seed + k) * 1.4 - .7); fire.push([p[0], p[1], .62 + Math.min(1, P[Math.min(k, n)][3] / 26) * 1.0, rnd(seed + k * 9)]); }
        if (d < 3) for (let k = 3; k < n - 1; k++) if (rnd(seed + k * 17) > [.86, .86, .90][d]) { const s = rnd(seed + k * 19) > .5 ? 1 : -1, p = at(k, s * .5), l = len * (1 - k / n) * (.5 + rnd(seed + k) * .5) + 14; grow(p[0], p[1], P[k][2] + s * (.35 + rnd(seed + k * 23) * .6), l * 1.15, P[k][3] * (.42 + rnd(seed + k * 29) * .26), seed + k * 41, d + 1); }
      };
      grow(210, -26, (rnd(i * 5 + 2) - .5) * .5, 300 + rnd(i * 7) * 130, 60 + rnd(i * 3 + 1) * 30, 100 + i * 211, 0); yield; L.roots.push({ c, e, fire, w, h }); }
  }

  // A few milliseconds of painting per frame while the scene begins; whatever is asked for before that is simply not there yet.
  function prepare(ms = 7) { if (done) return true; job ||= build(); const until = performance.now() + ms; let n = 0; do { if (job.next().done) { job = null; done = true; return true; } } while (performance.now() < until && ++n < 4000); return false; }
  function finishAll() { job ||= build(); if (!done) for (const _ of job); job = null; done = true; }
  const free = () => { for (const k of Object.keys(L)) delete L[k]; job = null; done = false; };

  const glow = (g, x, y, r, col, a) => { if (!L.glow || a <= .004) return; const c = tint(col); g.globalAlpha = Math.min(1, a); g.drawImage(c, x - r, y - r, r * 2, r * 2); };
  const tints = new Map(); function tint(col) { let c = tints.get(col); if (c && c.from === L.glow) return c; let q; [c, q] = canvas(64, 64); q.drawImage(L.glow, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, 64, 64); c.from = L.glow; tints.set(col, c); return c; }

  // S: { w, h, t, warm, forge, erupt, hall, roots, chains: [{ a, heat, fall, i }] }, everything 0..1
  function far(g, S) {
    const { w, h, t } = S, k = h / 900, X = u => u * w, sc = Math.max(k, w / 1600 * .72), show = Math.max(S.forge, S.hall * .8, S.roots * .8, S.warm * 1.2); g.save(); g.imageSmoothingEnabled = true; if (S.now === undefined) S.now = t;
    if (L.sky && show > .01) { g.globalAlpha = Math.min(1, show); g.drawImage(L.sky, 0, 0, w, h * .68); if (L.drift) { const W2 = w * 1.15, o = (t * 5 * sc) % W2; g.globalAlpha *= .8; for (const x of [-o, W2 - o]) g.drawImage(L.drift, x, h * .12, W2, h * .36); } }
    if (L.hall && L.beam && L.shelf && S.hall > .01) {
      const s = sc * .86, x = X(HX) - L.h.x * s, y = h * HY - L.h.y * s; g.globalAlpha = S.hall; g.drawImage(L.hall, x, y, 620 * s, 520 * s); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { g.globalAlpha = S.hall * (.42 + .22 * Math.sin(t * .5 + i * 2.1)); const q = 1 + i * .22, bw = 420 * s * q; g.drawImage(L.beam, X(HX) - bw / 2 + Math.sin(t * .21 + i) * 14 * s, h * HY - 40 * s, bw, 470 * s); g.save(); g.translate(X(HX), h * HY - 120 * s); g.scale(1, -1); g.globalAlpha *= .8; g.drawImage(L.beam, -bw / 2, 0, bw, 420 * s); g.restore(); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = S.hall; g.drawImage(L.shelf, X(HX) - 350 * s + Math.sin(t * .13) * 5 * s, h * HY - 44 * s, 700 * s, 236 * s); g.globalCompositeOperation = 'lighter';
      glow(g, X(HX), h * HY - 44 * s, 210 * s, '#ffd98c', S.hall * (.34 + .05 * Math.sin(t * 1.3))); g.globalCompositeOperation = 'source-over';
    }
    if (L.mount && L.lava && L.glow && S.forge > .01) {
      const m = L.m, s = sc * 1.18, x = X(PX) - m.x * s, y = h * PY - m.y * s, cx = X(PX), cy = h * PY, pulse = .72 + .16 * Math.sin(t * 1.7) + .10 * Math.sin(t * 4.3 + 1);
      g.globalCompositeOperation = 'lighter'; glow(g, cx, cy, (196 + S.erupt * 100) * s, '#ff6a20', S.forge * (.5 + S.erupt * .35) * pulse); g.globalCompositeOperation = 'source-over';
      if (L.smoke?.length === 10) for (let i = 0; i < 34; i++) { const u = 1 - (t * (.021 + S.erupt * .006) + i * .618034) % 1, up = 1 - u, id = i * 7.3 + Math.floor(t * (.021 + S.erupt * .006) + i * .618034) * 3.1, lean = up * up * 330 + up * 40 + Math.sin(t * .16 + id) * 20 * up, sx = cx + (lean + (rnd(id) - .5) * (16 + 120 * up)) * s, sy = cy - (2 + Math.pow(up, .86) * 380) * s, r = (20 + Math.pow(up, .8) * 118 * (.75 + rnd(id + 5) * .5)) * s, a = S.forge * smooth(0, .05, up) * Math.pow(1 - up, .7), hot = Math.pow(1 - up, 2) * (.8 + S.erupt * .2) + S.erupt * .12, q = (i % 5) * 2; g.save(); g.translate(sx, sy); g.rotate((rnd(id + 2) - .5) * 1.1 + t * .03 * (i & 1 ? 1 : -1)); g.globalAlpha = a * .92; g.drawImage(L.smoke[q], -r, -r, r * 2, r * 2); g.globalAlpha = a * hot; g.drawImage(L.smoke[q + 1], -r, -r, r * 2, r * 2); g.restore(); }
      g.globalAlpha = S.forge; g.drawImage(L.mount, x, y, m.w * s, m.h * s); g.globalCompositeOperation = 'lighter'; g.globalAlpha = S.forge * Math.min(1, pulse * (.74 + S.erupt * .4)); g.drawImage(L.lava, x, y, m.w * s, m.h * s); if (S.erupt > .05) { g.globalAlpha = S.forge * S.erupt * .55 * pulse; g.drawImage(L.lava, x, y, m.w * s, m.h * s); }
      glow(g, cx, cy + 2 * s, 74 * s, '#ffb050', S.forge * .85 * pulse); glow(g, cx, cy, 34 * s, '#fff0b8', S.forge * .9 * pulse);
      for (let i = 0; i < 64; i++) {      // the fountain in the crater: drops thrown up, falling back in arcs
        const life = 1.1 + rnd(i * 3) * 1.2, u = (t / life + rnd(i)) % 1, n = Math.floor(t / life + rnd(i)), q = i * 13 + n * 7, vx = (rnd(q) - .5) * (54 + S.erupt * 70), vy = 74 + rnd(q + 1) * (70 + S.erupt * 130), T = u * life, px = cx + vx * T * s, py = cy - (vy * T - 78 * T * T) * s; if (py > cy + 34 * s) continue; const dx = vx * .05 * s, dy = -(vy - 156 * T) * .05 * s; g.globalAlpha = S.forge * (1 - u * .75) * .95; g.strokeStyle = u < .3 ? '#ffeeb0' : u < .65 ? '#ffac40' : '#f0561a'; g.lineWidth = (2.6 - u * 1.4) * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(px - dx, py - dy); g.lineTo(px, py); g.stroke(); }
      for (let i = 0; i < 60; i++) { const v = (i + rnd(i) * .8) / 60, y2 = lerp(cy + (m.foot - m.y - 2) * s, cy + (m.foot - m.y + 230) * s, v * v * .6 + v * .4), blink = .5 + .5 * Math.sin(t * (1.1 + rnd(i + 4) * 1.4) + i * 2.4), wd = (18 + v * 60) * s * (.5 + rnd(i + 2) * .8), x2 = cx + (rnd(i * 5) - .5) * (60 + v * 170) * s + Math.sin(t * .8 + i) * 5 * s; g.globalAlpha = S.forge * blink * (.42 * (1 - v) + .06); g.drawImage(tint('#ff7a30'), x2 - wd, y2 - (2.6 + v * 4) * s, wd * 2, (5.2 + v * 8) * s); }      // its light, broken up on the sea
      g.globalCompositeOperation = 'source-over';
    }
    if (L.link) for (const c of S.chains) chain(g, S, c, sc);
    if (L.roots && S.roots > .01) L.roots.forEach((R, i) => {
      const s = sc * (1.12 + rnd(i * 4) * .3) * (i % 2 ? 1 : .86), x = X(.06 + i * .176) + (rnd(i + 3) - .5) * 40 * sc, y = -(1 - ease(S.roots)) * 260 * sc - 30 * s, sway = Math.sin(t * .35 + i * 1.7) * .012, fl = .74 + .26 * Math.sin(t * 2.7 + i * 2.2);
      g.save(); g.translate(x, y); g.rotate(sway); if (i % 2) g.scale(-1, 1); g.scale(s, s); g.globalAlpha = Math.min(1, S.roots * 1.2); g.drawImage(R.c, -210, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = S.roots * fl; g.drawImage(R.e, -210, 0);
      if (L.flame?.length === 4) for (const [fx, fy, z, p] of R.fire) { const T = t * (1.1 + p * .7) + p * 7, u = T % 1, q = Math.floor(T + p * 11) % 4, a = Math.sin(u * Math.PI) * S.roots, fw = 30 * z * (1 - u * .35), fh = 74 * z * (.55 + u * .75); g.globalAlpha = a * .8; g.drawImage(L.flame[q], fx - 210 - fw / 2 + Math.sin(T * 5) * 2, fy - fh + 6 - u * 9, fw, fh); }
      g.restore(); });
    g.restore();
  }

  function chain(g, S, c, sc) {      // from the crater's rim to the foot of the hall, hanging in its own weight
    const { w, h, t } = S, o = c.i - 4, x0 = PX * w + (22 + o * 5) * sc, y0 = h * PY + (8 + (o + 4) * 13) * sc, x1 = HX * w + (o * 30 - 20) * sc, y1 = h * HY + (12 + (o + 4) * 3) * sc, sag = ((o + 4) * 40 - 6) * sc + Math.sin(t * .9 + c.i) * 4 * sc, cut = .28 + rnd(c.i + 60) * .44, LEN = Math.hypot(x1 - x0, y1 - y0) + sag * .9, size = sc * (.76 + c.i * .045), step = 33 * size, n = Math.round(LEN / step);
    const at = u => [lerp(x0, x1, u), lerp(y0, y1, u) + 4 * u * (1 - u) * sag]; g.save();
    for (let k = 0; k < n; k++) {
      const born = smooth(k / n - .12, k / n + .02, c.a * 1.14); if (born <= 0) continue; const u = (k + .5) / n; let [x, y] = at(u); const [xa, ya] = at(u - .01), [xb, yb] = at(u + .01); let ang = Math.atan2(yb - ya, xb - xa), a = born;
      if (c.fall > 0) { const left = u < cut, end = left ? 0 : 1, far = Math.abs(u - end) / Math.abs(cut - end), T = c.fall, hang = end ? Math.PI / 2 : Math.PI / 2, d = Math.abs(u - end) * n * step, sw = ease(T / 1.5) * (.55 + far * .45) * (1 + .10 * Math.sin(T * 5 + far * 2) * Math.exp(-T)), base = end ? [x1, y1] : [x0, y0], ax = base[0] + (end ? -1 : 1) * d * Math.cos(sw * hang) * .92, ay = base[1] + d * Math.sin(sw * hang) * .92; const m = ease(T / .5); x = lerp(x, ax, m); y = lerp(y, ay, m) + T * T * 40 * sc * far; ang = lerp(ang, end ? -hang * sw + Math.PI : hang * sw, m); a *= 1 - smooth(1.2, 2.3, T); }
      a *= smooth(0, .05, u); const nm = k & 1 ? 'edge' : 'flat', lw = 64 * size, lh = 40 * size, heat = clamp(c.heat * 1.5 - Math.abs(u - cut) * 1.6 * (1 - c.heat * .8), 0, 1); g.save(); g.translate(x, y); g.rotate(ang); g.globalAlpha = a; g.drawImage(L.link[nm + 0], -lw / 2, -lh / 2, lw, lh); if (heat > .02) { g.globalAlpha = a * heat; g.drawImage(L.link[nm + 1], -lw / 2, -lh / 2, lw, lh); } g.restore();
    }
    const [bx, by] = at(cut); g.globalCompositeOperation = 'lighter'; if (c.heat > .3 && c.fall <= 0) glow(g, bx, by, 60 * sc * c.heat, '#ff7a28', (c.heat - .3) * .8);
    if (c.fall > 0 && c.fall < 1.3) { const f = c.fall; glow(g, bx, by, (60 + f * 190) * sc, '#ffcf80', Math.pow(1 - f / 1.3, 3)); g.lineCap = 'round'; for (let k = 0; k < 34; k++) { const q = k + c.i * 41, an = rnd(q) * TAU, v = 60 + rnd(q + 5) * 210, X = bx + Math.cos(an) * v * f * sc, Y = by + (Math.sin(an) * v * f + 190 * f * f) * sc, dx = Math.cos(an) * v * .035 * sc, dy = (Math.sin(an) * v + 380 * f) * .035 * sc; g.globalAlpha = Math.pow(1 - f / 1.3, 1.2); g.strokeStyle = k % 3 ? '#ffb24a' : '#fff2c0'; g.lineWidth = (1 + rnd(q + 8) * 1.8) * sc; g.beginPath(); g.moveTo(X - dx, Y - dy); g.lineTo(X, Y); g.stroke(); } }
    g.restore();
  }

  // In front of the ship: embers on the wind and the glow at the edges of the picture.
  function near(g, S, amount) {
    const { w, h, t, warm } = S, sc = Math.max(h / 900, w / 1600 * .72); g.save();
    if (warm > .01) { g.globalCompositeOperation = 'soft-light'; const G = g.createRadialGradient(PX * w, PY * h, 40, w * .45, h * .5, Math.hypot(w, h) * .62); G.addColorStop(0, `rgba(255,150,70,${.55 * warm})`); G.addColorStop(.15, `rgba(255,110,60,${.12 * warm})`); G.addColorStop(.26, `rgba(50,58,124,${.14 * warm})`); G.addColorStop(1, `rgba(24,22,58,${.45 * warm})`); g.fillStyle = G; g.fillRect(0, 0, w, h); }
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    if (amount > .01) for (let i = 0; i < 96; i++) { const z = .35 + rnd(i + 20) ** 2 * 1.5, u = (t * (.035 + rnd(i) * .05) * (.7 + z * .5) + rnd(i + 9)) % 1, sway = Math.sin(t * (.7 + rnd(i + 2)) + i * 2.1) * 26 * z, x = ((rnd(i + 3) * 1.3 - .15 + u * .18) * w + sway), y = h * (1.05 - u * 1.18), fl = .55 + .45 * Math.sin(t * (5 + rnd(i) * 7) + i), a = amount * Math.sin(u * Math.PI) * fl; if (i > 40 + amount * 60) break; glow(g, x, y, 11 * z * sc, '#ff7a26', a * .75); g.globalAlpha = Math.min(1, a * 1.1); g.strokeStyle = i % 4 ? '#ffc264' : '#fff0bc'; g.lineWidth = 1.7 * z * sc; const vx = Math.cos(t * (.7 + rnd(i + 2)) + i * 2.1) * 2.4 * z + 1.6, vy = -4.4 * z; g.beginPath(); g.moveTo(x - vx * sc, y - vy * sc); g.lineTo(x, y); g.stroke(); }
    g.restore();
  }

  // ---- the summoning: runes light up in a ring on the deck and a shaft of light comes down through it ------------------------------------------
  const RUNES = ['M0-6V6M0-5L4-2L0 1', 'M-3 6V-6L3 6V-6', 'M0-6V6M0-6L4-2M0-6L-4-2', 'M-3 6V-6L3-2V6', 'M-3-6V6M-3-6L3 0L-3 6', 'M0-6V6M-4-3L4 3', 'M-4-6L4 6M4-6L-4 6', 'M0-6V6M0-6L4-3M0-2L4 1', 'M3-6L-3 0L3 6', 'M-3-6V6M3-6V6M-3-2L3 2', 'M0-6L4 0L0 6L-4 0Z', 'M0-6V6M0-1L4-5M0-1L-4-5'].map(d => typeof Path2D === 'undefined' ? null : new Path2D(d));
  function summon(g, w, h, t, sx, sy, k, a, open) {
    if (a < .01 || !L.glow) return; const r = lerp(14, 74, open) * k, F = .5; g.save(); g.globalCompositeOperation = 'lighter';
    glow(g, sx, sy, 0, '#ffd98c', 0); g.save(); g.translate(sx, sy); g.scale(1, F); glow(g, 0, 0, r * 2.1, '#ffcf80', a * .55); g.restore();
    for (let i = 0; i < 15; i++) { const p = i / 14 * 2 - 1, x = sx + p * r * .86 + Math.sin(t * .6 + i * 2.2) * r * .05, wd = r * (.07 + rnd(i) * .16), base = sy + Math.sqrt(Math.max(0, 1 - p * p)) * r * F * (i & 1 ? .8 : -.8), al = a * (.030 + .034 * Math.sin(t * 1.4 + i * 1.9) + .05 * rnd(i + 9)) * (1.3 - Math.abs(p) * .8); const G = g.createLinearGradient(0, sy - h * 1.05, 0, base); G.addColorStop(0, 'rgba(255,222,150,0)'); G.addColorStop(.5, `rgba(255,214,138,${al})`); G.addColorStop(.88, `rgba(255,228,168,${al * 1.9})`); G.addColorStop(1, 'rgba(255,228,168,0)'); g.globalAlpha = 1; g.fillStyle = G; for (const q of [1, .66, .36]) { g.beginPath(); g.moveTo(x - wd * q * .6 - p * r * .2, sy - h * 1.05); g.lineTo(x + wd * q * .6 - p * r * .2, sy - h * 1.05); g.lineTo(x + wd * q, base); g.lineTo(x - wd * q, base); g.fill(); } }
    const turn = t * .32; g.save(); g.translate(sx, sy); g.scale(1, F); g.rotate(turn); for (const [q, lw, al] of [[1.18, 1.1, .9], [1.14, 5, .22], [.84, 1.1, .75], [.80, 4, .16], [.42, .8, .5]]) { g.globalAlpha = a * al; g.strokeStyle = '#ffe2a0'; g.lineWidth = lw * k; g.beginPath(); g.arc(0, 0, r * q, 0, TAU); g.stroke(); }
    for (let i = 0; i < 6; i++) { g.globalAlpha = a * .4; g.lineWidth = .9 * k; const q = i / 6 * TAU, z = q + TAU / 3; g.beginPath(); g.moveTo(Math.cos(q) * r * .84, Math.sin(q) * r * .84); g.lineTo(Math.cos(z) * r * .84, Math.sin(z) * r * .84); g.stroke(); }
    for (let i = 0; i < 24; i++) { const q = i / 24 * TAU, on = clamp(open * 30 - i, 0, 1), P = RUNES[i % 12]; if (!P || on <= 0) continue; g.save(); g.rotate(q); g.translate(0, -r * .99); g.scale(k * .98, k * .98); for (const [col, lw, al] of [['#ff9c3c', 3.6, .35], ['#fff0c0', 1.25, 1]]) { g.globalAlpha = a * on * al * (.75 + .25 * Math.sin(t * 3 + i * 2)); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(P); } g.restore(); } g.restore();
    for (let i = 0; i < 46; i++) { const u = (t * (.16 + rnd(i) * .22) + rnd(i + 5)) % 1, an = rnd(i + 11) * TAU + u * 1.6, q = r * (.25 + rnd(i + 3) * .9) * (1 - u * .3), x = sx + Math.cos(an) * q, y = sy + Math.sin(an) * q * F - u * h * .52; glow(g, x, y, (3 + rnd(i + 8) * 5) * k, '#ffdf9a', a * Math.sin(u * Math.PI) * .95); }
    g.restore();
  }

  // Foam where the hull has been: each patch belongs to a place on the sea, so the ship leaves it behind.
  function wake(g, P, f, ship, t, v) {
    if (!L.foam || L.foam.length < 5) return; const speed = clamp(v / 3, 0, 1); if (speed < .02) return;
    // Everything lies flat on the sea: a patch is drawn in the sea's own slant, along the course.
    const [ax, ay] = P(0, 0, 0), [bx, by] = P(1, 0, 0), [cx, cy] = P(0, 1, 0), ux = bx - ax, uy = by - ay, vx = cx - ax, vy = cy - ay, put = (x, y, w, l, a, i, turn = 0, im = L.foam[((i % 5) + 5) % 5]) => { if (a < .01) return; const [sx, sy] = P(x, y, 0); if (sx < -200 || sy < -200) return; g.save(); g.transform(ux, uy, vx, vy, sx, sy); if (turn) g.rotate(turn); g.globalAlpha = Math.min(1, a); g.drawImage(im, -w / 2, -l / 2, w, l); g.restore(); };
    g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; const first = Math.ceil(ship.y1 / .5); for (let j = first; j < first + 60; j++) {
      const back = j * .5 - ship.y1, age = back / 29; if (age >= 1) break; const q = rnd(j * 3.7), r = rnd(j * 5.1 + 2), swell = .8 + .2 * Math.sin(t * 1.1 + j * .7), a = speed * Math.pow(1 - age, 1.4) * swell;
      if (j % 2) put(ship.x, j * .5, 2.0 + back * .10, 4.2, a * .34 * smooth(-.4, 1.4, back), 0, 0, tint('#7fc6cc'));      // the water she has turned over: a smooth, paler lane
      put(ship.x + (q - .5) * (.5 + back * .03), j * .5, 1.25 + back * .075 + q * .5, 1.9 + r * 1.3, a * (.30 + .42 * Math.exp(-back * .28)) * smooth(-.2, .7, back + .4), j, (q - .5) * .5);      // lace on it, opening into holes as it ages
      for (const s of [-1, 1]) { const k = rnd(j * 7.7 + s); if (k > .72) continue; put(ship.x + s * (.62 + back * .21) + (k - .4) * .22, j * .5 + (k - .5) * .7, .34 + back * .030 + k * .3, 1.5 + back * .07 + k, a * (.30 + k * .5), j * 3 + s, -s * (.50 + k * .25)); }      // the two arms of the V: short crests, each laid across the last
    }
    for (const s of [-1, 1]) for (let j = 0; j < 12; j++) { const T = t * .5 * (.4 + speed) + j / 12, u = T % 1, id = Math.floor(T) * 13 + j * 31 + s, L0 = ship.y1 - ship.y0; put(ship.x + s * (.16 + Math.sin(Math.min(1, u * 1.5) * Math.PI / 2) * .92 + rnd(id) * .16), ship.y0 - .1 + u * L0, .34 + u * .3, .9 + rnd(id + 3) * .7, speed * Math.sin(Math.min(1, u * 1.6 + .1) * Math.PI * .8) * (.7 - u * .25), id); }      // and the water she throws aside
    g.restore();
  }

  window.Vision = { prepare, finishAll, free, far, near, summon, wake, get ready() { return done; }, layers: L };
})();
