'use strict';
// What lies far below the dungeons: drifting mist, soft shapes in the deep, shafts of light, dust. Everything is painted once into small
// pictures and moves slower than the floor, so the halls hang over real depth instead of a flat colour.
(() => {
  const TAU = Math.PI * 2, LOOK = {
    longship:           { ramp: ['#1b4d59', '#103a47', '#08222d'], mist: [120, 196, 190, .20], rays: [168, 226, 206, .20], dust: [190, 236, 224], rise: 11, ring: true },
    eye_below:          { ramp: ['#0a2233', '#0b2a3a', '#061722'], mist: [96, 190, 196, .18], shape: 'eyes', ink: [120, 214, 214, .13], rays: [130, 220, 226, .10], dust: [150, 226, 226], rise: 7, ring: true },
    sunken_astrolabe:   { ramp: ['#12344a', '#102c40', '#081823'], mist: [120, 190, 206, .17], shape: 'rings', ink: [214, 176, 104, .16], rays: [140, 210, 226, .13], dust: [176, 226, 232], rise: 9, ring: true },
    rain_crown:         { ramp: ['#12383c', '#0f2f34', '#08191d'], mist: [130, 206, 190, .22], shape: 'arches', ink: [120, 190, 176, .13], rays: [150, 224, 206, .10], dust: [180, 236, 222], rise: -120 },
    thunderheart_gate:  { ramp: ['#1b2f52', '#142440', '#0a1424'], mist: [136, 170, 224, .30], rays: [150, 190, 255, .08], dust: [180, 214, 255], rise: 5, storm: true },
    skybridge:          { ramp: ['#0a1126', '#12203f', '#1c3557'], mist: [126, 156, 214, .24], aurora: [[120, 236, 214], [150, 140, 255], [255, 140, 190]], stars: 90, dust: [214, 236, 255], rise: 4 },
    silent_solstice:    { ramp: ['#122a3e', '#17364c', '#0b1c2a'], mist: [150, 196, 226, .22], aurora: [[130, 240, 200], [140, 190, 250]], stars: 60, dust: [230, 244, 255], rise: -14 },
    elder_hollow:       { ramp: ['#20291f', '#1c2119', '#0e110c'], mist: [150, 170, 104, .15], shape: 'roots', ink: [126, 88, 54, .34], rays: [226, 222, 150, .10], dust: [214, 232, 130], rise: 6 },
    seed_vault:         { ramp: ['#24301f', '#1f2819', '#10140d'], mist: [190, 184, 110, .15], shape: 'roots', ink: [150, 122, 66, .30], rays: [244, 226, 150, .13], dust: [244, 222, 130], rise: 6 },
    blooming_labyrinth: { ramp: ['#1d3c2c', '#183323', '#0b1a12'], mist: [150, 206, 150, .18], shape: 'roots', ink: [84, 140, 82, .30], rays: [220, 244, 190, .15], dust: [255, 190, 216], rise: -8 },
    nornroot:           { ramp: ['#0c1512', '#0a110f', '#050807'], mist: [110, 160, 130, .12], shape: 'roots', ink: [96, 78, 56, .30], dust: [170, 226, 180], rise: 5 },
    thousandfold:       { ramp: ['#352540', '#2c1f36', '#170f1d'], mist: [214, 150, 190, .17], shape: 'roofs', ink: [206, 140, 170, .15], lamps: [255, 170, 150], dust: [255, 196, 214], rise: -9 },
    solar_crucible:     { ramp: ['#23131a', '#35191a', '#5a2a1c'], mist: [255, 140, 70, .17], shape: 'arches', ink: [255, 150, 80, .10], under: [255, 126, 48, .34], dust: [255, 190, 96], rise: 30 },
    amber_archive:      { ramp: ['#211713', '#1b120f', '#0e0908'], mist: [206, 150, 90, .13], shape: 'shelves', ink: [196, 140, 84, .13], dust: [255, 214, 140], rise: 4 },
    blackhour:          { ramp: ['#14131f', '#1d1729', '#2b1c36'], mist: [150, 110, 190, .20], shape: 'gears', ink: [140, 120, 176, .20], under: [150, 84, 190, .22], dust: [150, 226, 236], rise: 15 },
  };
  LOOK.asterion = { ramp: ['#10133a', '#2c3566', '#6f6592'], mist: [176, 170, 226, .30], stars: 150, aurora: [[126, 176, 255], [214, 160, 255]], dust: [255, 240, 200], rise: 4 };
  LOOK.heartwood = { ramp: ['#241a10', '#33240f', '#1a1108'], mist: [236, 190, 110, .15], shape: 'roots', ink: [150, 104, 56, .30], rays: [255, 220, 140, .12], dust: [255, 224, 140], rise: 5 };
  LOOK.arena = { ramp: ['#221c30', '#1b1626', '#0c0a13'], mist: [190, 130, 110, .13], under: [214, 96, 44, .16], dust: [255, 190, 120], rise: 14 };
  LOOK.sky = { ramp: ['#3f78c0', '#6aa2da', '#9cc6ea'], mist: [255, 255, 255, 0], sea: true, dust: [255, 255, 255], rise: 6 };
  const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const kept = new Map(), once = (k, fn) => { let v = kept.get(k); if (!v) kept.set(k, v = fn()); return v; };
  const rng = s => () => (s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0, ((s ^ (s >>> 13)) >>> 0) / 4294967296);
  const MIST = 192;
  // Cloud that repeats without a seam, seen slightly from above. The tint is part of the picture.
  const mist = (L, seed) => once('m' + L + seed, () => {
    const c = make(MIST, MIST), q = c.getContext('2d'), I = q.createImageData(MIST, MIST), r = rng(seed * 7919 + 13), G = [4, 8, 16, 32].map(n => ({ n, v: Float32Array.from({ length: n * n }, r) }));
    const at = ({ n, v }, x, y) => { x *= n; y *= n; const i = x | 0, j = y | 0, s = f => f * f * (3 - 2 * f), u = s(x - i), w = s(y - j), k = (a, b) => v[(b % n) * n + a % n]; return (k(i, j) * (1 - u) + k(i + 1, j) * u) * (1 - w) + (k(i, j + 1) * (1 - u) + k(i + 1, j + 1) * u) * w; };
    for (let y = 0; y < MIST; y++) for (let x = 0; x < MIST; x++) { const u = x / MIST, v = y / MIST, n = at(G[0], u, v) * .5 + at(G[1], u, v) * .27 + at(G[2], u, v) * .15 + at(G[3], u, v) * .08, t = Math.max(0, Math.min(1, (n - .40) / .34)), o = (y * MIST + x) * 4; I.data[o] = L[0]; I.data[o + 1] = L[1]; I.data[o + 2] = L[2]; I.data[o + 3] = t * t * (3 - 2 * t) * 255; }
    q.putImageData(I, 0, 0); return c;
  });
  // Heaped cloud seen from above, repeating without a seam: the light comes from the upper left, the far side of every heap is blue.
  const billows = seed => once('b' + seed, () => {
    const N = 448, c = make(N, N), q = c.getContext('2d'), I = q.createImageData(N, N), r = rng(seed * 6151 + 3), G = [[3, .40], [6, .26], [12, .16], [24, .10], [48, .08]].map(([n, w]) => ({ n, w, v: Float32Array.from({ length: n * n }, r) })), H = new Float32Array(N * N);
    for (const { n, w, v } of G) for (let y = 0; y < N; y++) { const Y = y / N * n, j = Y | 0, f = Y - j, b = f * f * (3 - 2 * f), j1 = (j + 1) % n * n, j0 = j * n; for (let x = 0; x < N; x++) { const X = x / N * n, i = X | 0, u = X - i, a = u * u * (3 - 2 * u), i1 = (i + 1) % n, t = (v[j0 + i] * (1 - a) + v[j0 + i1] * a) * (1 - b) + (v[j1 + i] * (1 - a) + v[j1 + i1] * a) * b; H[y * N + x] += w * (n > 3 ? 1 - Math.abs(t * 2 - 1) * .8 : t); } }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = H[y * N + x], e = H[((y - 5 + N) % N) * N + (x - 4 + N) % N], a = Math.max(0, Math.min(1, (d - .47) / .13)), l = Math.max(0, Math.min(1, .60 + (d - e) * 7 + (d - .60) * 1.1)), o = (y * N + x) * 4; I.data[o] = 138 + 114 * l; I.data[o + 1] = 172 + 81 * l; I.data[o + 2] = 218 + 37 * l; I.data[o + 3] = a * a * (3 - 2 * a) * 245; }
    q.putImageData(I, 0, 0); return c;
  });
  // One soft shaft: bright in the middle, gone at both sides and at the foot.
  const shaft = L => once('s' + L, () => { const c = make(64, 128), q = c.getContext('2d'), I = q.createImageData(64, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const u = (x - 31.5) / 31.5, o = (y * 64 + x) * 4; I.data[o] = L[0]; I.data[o + 1] = L[1]; I.data[o + 2] = L[2]; I.data[o + 3] = Math.exp(-u * u * 5) * (1 - u * u) * Math.pow(1 - y / 127, 1.4) * 255; } q.putImageData(I, 0, 0); return c; });
  // The far shapes. Painted at a sixth of their size, so they are as soft as things seen through deep haze; they repeat every TW x TH.
  const TW = 1500, TH = 1100, SOFT = 6;
  const shapes = (kind, L) => once('f' + kind + L, () => {
    const c = make(TW / SOFT, TH / SOFT), q = c.getContext('2d'), col = `rgb(${L[0]},${L[1]},${L[2]})`; q.scale(1 / SOFT, 1 / SOFT); q.strokeStyle = q.fillStyle = col; q.lineCap = q.lineJoin = 'round';
    const all = fn => { for (const ox of [-TW, 0, TW]) for (const oy of [-TH, 0, TH]) { q.save(); q.translate(ox, oy); fn(rng(kind.length * 977 + 5)); q.restore(); } };
    const iso = (x, y, fn) => { q.save(); q.translate(x, y); q.scale(1, .56); fn(); q.restore(); };
    if (kind === 'roots') all(r => { for (let i = 0; i < 9; i++) { let x = r() * TW, y = r() * TH, a = r() * TAU, w = 46 + r() * 40; for (let k = 0; k < 26; k++) { const nx = x + Math.cos(a) * 34, ny = y + Math.sin(a) * 20; q.globalAlpha = .35 + .65 * (1 - k / 26); q.lineWidth = w; q.beginPath(); q.moveTo(x, y); q.lineTo(nx, ny); q.stroke(); x = nx; y = ny; a += (r() - .5) * .7; w *= .925; if (k % 6 === 4) { q.lineWidth = w * .5; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + Math.cos(a + 1) * 60, y + Math.sin(a + 1) * 34, x + Math.cos(a + .7) * 130, y + Math.sin(a + .7) * 80); q.stroke(); } } } });
    if (kind === 'gears') all(() => { for (const [x, y, R, n] of [[300, 300, 230, 14], [760, 520, 170, 11], [1180, 260, 260, 16], [470, 860, 200, 12], [1120, 880, 180, 11]]) iso(x, y, () => { q.globalAlpha = .55 + R / 700; const N = n * 2, T = []; for (let i = 0; i < N; i++) { const a = i / N * TAU, u = TAU / N; for (const [f, k] of [[-.30, .86], [-.19, 1], [.19, 1], [.30, .86]]) T.push([Math.cos(a + f * u) * R * k, Math.sin(a + f * u) * R * k]); } q.beginPath(); T.forEach((p, i) => i ? q.lineTo(...p) : q.moveTo(...p)); q.closePath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = [Math.cos(a) * R * .47, Math.sin(a) * R * .47]; q.moveTo(c[0] + R * .17, c[1]); q.arc(c[0], c[1], R * .17, 0, TAU); } q.moveTo(R * .13, 0); q.arc(0, 0, R * .13, 0, TAU); q.fill('evenodd'); }); });
    if (kind === 'rings' || kind === 'eyes') all(() => { for (const [x, y, R] of [[330, 280, 240], [930, 420, 190], [1300, 860, 230], [560, 850, 200]]) iso(x, y, () => { q.globalAlpha = .8; q.lineWidth = 16; if (kind === 'rings') { for (const [k, sq, a] of [[1, 1, 0], [.86, .38, .6], [.86, .42, -.7], [.6, 1, 0]]) { q.beginPath(); q.ellipse(0, 0, R * k, R * k * sq, a, 0, TAU); q.stroke(); } for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; q.beginPath(); q.moveTo(Math.cos(a) * R, Math.sin(a) * R); q.lineTo(Math.cos(a) * R * 1.09, Math.sin(a) * R * 1.09); q.stroke(); } } else { q.lineWidth = 22; q.beginPath(); q.moveTo(-R, 0); q.quadraticCurveTo(0, -R * .95, R, 0); q.quadraticCurveTo(0, R * .95, -R, 0); q.stroke(); q.globalAlpha = .5; q.beginPath(); q.arc(0, 0, R * .36, 0, TAU); q.fill(); q.globalCompositeOperation = 'destination-out'; q.globalAlpha = 1; q.beginPath(); q.ellipse(0, 0, R * .09, R * .3, 0, 0, TAU); q.fill(); } }); });
    if (kind === 'arches') all(r => { for (let i = 0; i < 6; i++) { const x = (i + .5) * TW / 6, y = 330 + (i % 2) * 520, h = 220 + r() * 90; q.globalAlpha = .75; q.lineWidth = 34; q.beginPath(); q.moveTo(x - 92, y); q.lineTo(x - 92, y - h * .6); q.quadraticCurveTo(x - 80, y - h, x, y - h * 1.12); q.quadraticCurveTo(x + 80, y - h, x + 92, y - h * .6); q.lineTo(x + 92, y); q.stroke(); } });
    if (kind === 'roofs') all(r => { for (let i = 0; i < 6; i++) { const x = (i + .5) * TW / 6 + r() * 40, y = 420 + (i % 2) * 540, s = .8 + r() * .5; for (let k = 0; k < 3; k++) { const w = (170 - k * 42) * s, Y = y - k * 92 * s; q.globalAlpha = .8; q.beginPath(); q.moveTo(x - w, Y - 6); q.quadraticCurveTo(x - w * .5, Y - 18, x - w * .42, Y - 52 * s); q.lineTo(x + w * .42, Y - 52 * s); q.quadraticCurveTo(x + w * .5, Y - 18, x + w, Y - 6); q.quadraticCurveTo(x, Y + 8, x - w, Y - 6); q.fill(); q.globalAlpha = .4; q.fillRect(x - w * .5, Y, w, 44 * s); } } });
    if (kind === 'shelves') all(r => { for (let i = 0; i < 7; i++) { const x = i * TW / 7, y = 220 + (i % 3) * 330, W = 190, H = 250; for (let k = 0; k < 5; k++) { q.globalAlpha = .7; q.fillRect(x, y + k * H / 5, W, 9); for (let b = 0; b < 13; b++) { q.globalAlpha = .25 + r() * .5; const h = 22 + r() * 16; q.fillRect(x + 6 + b * 14, y + k * H / 5 + 48 - h, 10, h); } } q.globalAlpha = .8; q.fillRect(x - 8, y, 10, H); q.fillRect(x + W, y, 10, H); } });
    return c;
  });
  const wrap = (v, n) => ((v % n) + n) % n;
  function tiles(g, c, tw, th, dx, dy, w, h) { const p = g.createPattern(c, 'repeat'); p.setTransform(new DOMMatrix([tw / c.width, 0, 0, th / c.height, -wrap(dx, tw), -wrap(dy, th)])); g.fillStyle = p; g.fillRect(0, 0, w, h); }      // one repeating fill: side by side the pieces showed a hair-thin seam
  function draw(g, key, w, h, t, cx = 0, cy = 0) {
    const o = LOOK[key]; if (!o) return false; const calm = !!window.Prefs?.lowGraphics, gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, o.ramp[0]); gr.addColorStop(.5, o.ramp[1]); gr.addColorStop(1, o.ramp[2]); g.fillStyle = gr; g.fillRect(0, 0, w, h); if (calm) return true;
    g.save(); g.imageSmoothingEnabled = true;
    if (o.stars) for (let i = 0; i < o.stars; i++) { const x = wrap(i * 197.31 - cx * .03, w), y = wrap(i * i * 13.7 + i * 91.7 - cy * .03, h), s = .7 + (i * 7 % 10) / 9; g.globalAlpha = (.25 + .5 * ((i * 37 % 11) / 11)) * (.75 + .25 * Math.sin(t * (1 + i % 5 * .3) + i)); g.fillStyle = '#e4f2ff'; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); }
    if (o.shape) { g.globalAlpha = o.ink[3]; tiles(g, shapes(o.shape, o.ink), TW, TH, cx * .16, cy * .16, w, h); }
    const M = mist(o.mist.slice(0, 3), 1); g.globalAlpha = o.mist[3]; tiles(g, M, 1900, 1050, cx * .22 + t * 5, cy * .22, w, h); g.globalAlpha = o.mist[3] * .7; tiles(g, mist(o.mist.slice(0, 3), 2), 1150, 620, cx * .38 - t * 8, cy * .38 + 200, w, h);
    if (o.sea) {      // a sea of cloud under the islands: each deck throws its shadow down and to the right, the nearer decks slide faster
      for (const [seed, tw, th, par, v, a] of [[2, 860, 430, .10, 3, .46], [1, 1300, 660, .20, 6, .94]]) tiles(g, billows(seed), tw, th, cx * par + t * v + seed * 311, cy * par + seed * 173, w, h, g.globalAlpha = a);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = .13; g.drawImage(Craft.puff([255, 236, 190]), -w * .35, -h * .7, w * 1.1, h * 1.5);
    }
    g.globalCompositeOperation = 'lighter';
    if (o.under) { const q = Craft.puff(o.under.slice(0, 3)); g.globalAlpha = o.under[3] * (.9 + .1 * Math.sin(t * .7)); g.drawImage(q, -w * .25, h * .45, w * 1.5, h * 1.1); }
    if (o.rays) { const s = shaft(o.rays.slice(0, 3)); for (let i = 0; i < 9; i++) { const x = wrap(i * 263 - cx * .10 + Math.sin(t * .11 + i * 2) * 26, w + 700) - 420, W = 120 + (i * 53) % 170; g.globalAlpha = o.rays[3] * (.55 + .45 * Math.sin(t * (.17 + i % 3 * .05) + i * 1.9)); g.save(); g.transform(1, 0, .34, 1, x, -20); g.drawImage(s, 0, 0, W, h * (1 + (i % 3) * .14)); g.restore(); } }
    if (o.aurora) { for (let b = 0; b < o.aurora.length; b++) { const s = shaft(o.aurora[b]); for (let i = 0; i < 46; i++) { const u = i / 45, x = u * (w + 240) - 120, y = h * (.42 + b * .13) + Math.sin(u * 5.2 + b * 2.1 + t * .10) * 70 + Math.sin(u * 11 - t * .16 + b) * 24, H = 250 + 90 * Math.sin(u * 7 + b * 3 + t * .13); g.globalAlpha = .085 * (.62 + .38 * Math.sin(u * 13 + t * .3 + b * 4)) * Math.sin(Math.PI * Math.min(1, u * 1.1)); g.save(); g.translate(x, y); g.scale(1, -1); g.drawImage(s, -105, -30, 210, H + 30); g.restore(); } } }
    if (o.lamps) { const q = Craft.puff(o.lamps); for (let i = 0; i < 16; i++) { const x = wrap(i * 331.7 - cx * .2, w + 160) - 80, y = wrap(i * 217.3 - cy * .2 - t * 3, h + 160) - 80, s = 12 + i % 4 * 5; g.globalAlpha = .20 + .06 * Math.sin(t + i * 2); g.drawImage(q, x - s * 2, y - s * 2, s * 4, s * 4); g.globalAlpha *= 1.8; g.drawImage(q, x - s * .6, y - s * .75, s * 1.2, s * 1.5); } }
    if (o.storm) { const k = Math.pow(Math.max(0, Math.sin(t * .9) * Math.sin(t * 2.3 + 1)), 14), q = Craft.puff([170, 200, 255]); if (k > .02) { const x = wrap(Math.floor(t / 3.49) * 617, w), y = wrap(Math.floor(t / 3.49) * 371, h); g.globalAlpha = k * .5; g.drawImage(q, x - 420, y - 240, 840, 480); } }
    g.globalCompositeOperation = o.ring ? 'source-over' : 'lighter';
    const D = Craft.puff(o.dust); for (let i = 0; i < 34; i++) { const deep = .25 + (i % 7) / 14, x = wrap(i * 139.7 - cx * deep + Math.sin(t * .4 + i) * 16, w + 40) - 20, y = wrap(i * 83.3 - cy * deep - t * o.rise * (.6 + deep), h + 40) - 20, s = (2 + i % 4) * (.7 + deep); if (o.ring) { g.globalAlpha = .10 + deep * .28; g.strokeStyle = `rgb(${o.dust})`; g.lineWidth = .9; g.beginPath(); g.arc(x, y, s * .8, 0, TAU); g.stroke(); g.globalAlpha *= 1.3; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x - s * .28, y - s * .3, Math.max(.6, s * .2), 0, TAU); g.fill(); } else { g.globalAlpha = (.24 + deep * .4) * (.7 + .3 * Math.sin(t * 1.3 + i)); g.drawImage(D, x - s, y - s, s * 2, s * (o.rise < -60 ? 9 : 2)); } }
    g.restore(); return true;
  }
  // The rim of an island in the sky. Both are drawn tile by tile into the ground picture; every shape is taken from the place along the
  // edge, so neighbouring tiles continue each other.
  const hash = (a, b, c) => { let n = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const TURF = ['#5c9f82', '#3f7a66', '#86c3a2'], hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), tone = (c, k) => `rgb(${hex(c).map(v => k < 0 ? v * (1 + k) : v + (255 - v) * k).map(Math.round)})`;
  const wave = (s, line, seed) => { const i = Math.floor(s), f = s - i, e = f * f * (3 - 2 * f); return hash(i, line, seed) * (1 - e) + hash(i + 1, line, seed) * e; };
  // The front: one mass of broken stone under the land. Its depth swells and thins along the edge; clefts part it into blocks of unequal width.
  function brink(g, px, py, x, y, dir, C, grass) {
    const at = dir > 0 ? y : x, line = 9, k = dir > 0 ? -.34 : 0, P = f => dir > 0 ? [px + 44 - 44 * f, py + 22 + 22 * f] : [px - 44 + 44 * f, py + 22 + 22 * f];
    const w0 = dir > 0 ? x : y, D = s => 40 + 74 * wave((s + w0 * .5) * .42, line, 3) + 22 * wave(s * 2.1 + w0, line, 5), cut = n => (n + (hash(n, w0 + dir * 50, 7) - .5) * .7) / 2, cuts = [0]; for (let n = at * 2; n <= at * 2 + 2; n++) { const u = cut(n) - at; if (u > .04 && u < .96) cuts.push(u); } cuts.push(1);
    const G = g.createLinearGradient(0, py + 22, 0, py + 150); G.addColorStop(0, tone(C[0], k)); G.addColorStop(.42, tone(C[1], k)); G.addColorStop(1, tone(C[2], k));
    for (let i = 0; i + 1 < cuts.length; i++) {
      const u0 = cuts[i], u1 = cuts[i + 1], a = P(u0), b = P(u1), da = D(at + u0), db = D(at + u1), h = hash(Math.round((at + (u0 + u1) / 2) * 3), w0, 11), m = .3 + h * .4, M = P(u0 + (u1 - u0) * m), dm = Math.max(da, db) * (1.02 + h * .24), poly = Q => { g.beginPath(); Q.forEach((q, n) => n ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.fill(); };
      g.fillStyle = G; poly([[a[0], a[1] - 1], [b[0], b[1] - 1], [b[0], b[1] + db], [(M[0] + b[0]) / 2, (M[1] + b[1]) / 2 + (dm + db) * .5 - 7], [M[0], M[1] + dm], [(a[0] + M[0]) / 2, (a[1] + M[1]) / 2 + (dm + da) * .5 - 9], [a[0], a[1] + da]]);
      // two planes of one block: the near one catches the light, the far one turns from it
      const N = P(u0 + (u1 - u0) * (m * .62)), dn = da * (.55 + h * .3); g.fillStyle = `rgba(255,255,255,${.06 + h * .12})`; poly([a, [M[0], M[1]], [N[0], N[1] + dn], [a[0], a[1] + da * .8]]);
      g.fillStyle = `rgba(16,18,46,${.08 + (1 - h) * .14})`; poly([[M[0], M[1] + dm * .34], b, [b[0], b[1] + db * .97], [M[0], M[1] + dm]]);
      for (let c = 0; c < 2; c++) { const v = .22 + c * .3 + hash(i + c, at, w0) * .2, l = [a[0], a[1] + da * v], q = [M[0], M[1] + dm * (v + .05)], r = [b[0], b[1] + db * (v + (h - .5) * .12)]; g.lineWidth = 1.2; g.strokeStyle = 'rgba(14,16,42,.30)'; g.beginPath(); g.moveTo(...l); g.lineTo(...q); if (hash(c, at, i) < .6) g.lineTo(...r); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(l[0], l[1] + 1.4); g.lineTo(q[0], q[1] + 1.4); g.stroke(); }
      if (u1 < 1) { g.strokeStyle = 'rgba(12,14,38,.5)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(b[0] + (h - .5) * 3, b[1] + db * .5); g.lineTo(b[0], b[1] + db - 2); g.stroke(); }
    }
    if (!grass) { const a = P(0), b = P(1); g.lineCap = 'butt'; for (const [d, w, c] of [[4, 8, tone(C[0], k + .1)], [8.5, 1.4, 'rgba(14,16,42,.38)'], [.8, 1.6, 'rgba(255,255,255,.6)']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1] + d); g.lineTo(b[0], b[1] + d); g.stroke(); } return; }      // a dressed kerb where the edge is paved
    for (let i = 0; i < 7; i++) { const u = (i + hash(at * 7 + i, w0, 19)) / 7, [ex, ey] = P(u), q = 6 + 15 * wave((at + u) * 2.3, w0, 23) * (.5 + hash(at * 3 + i, w0, 24)), s = (hash(i, at, w0) - .5) * 6; g.fillStyle = TURF[i % 3 === 2 ? 1 : 0]; g.beginPath(); g.moveTo(ex - 9, ey - 5); g.quadraticCurveTo(ex - 4 + s, ey + q * .6, ex + s, ey + q); g.quadraticCurveTo(ex + 4 + s * .4, ey + q * .5, ex + 9, ey - 1); g.fill(); }
    g.lineCap = 'round'; for (let i = 0; i < 14; i++) { const [ex, ey] = P((i + hash(at + i, w0, 29)) / 14), q = 5 + hash(at + i, w0, 31) * 10; g.strokeStyle = TURF[i % 3]; g.lineWidth = 1.2; g.beginPath(); g.moveTo(ex, ey - 2); g.quadraticCurveTo(ex + 1, ey + q * .4, ex + (hash(i, w0, at) - .5) * 7, ey + q); g.stroke(); }
  }
  // The back: the same grass running out unevenly past the tile, with blades and a stone or two against the sky.
  function lip(g, px, py, x, y, side) {
    const S = { lit: ['#e2e7f2'], dim: ['', '#7a84a8'], turf: TURF }, base = side < 0 ? y : x, line = side < 0 ? x : y, P = f => [px + side * 44 * f, py + 22 * f], out = f => { const s = (base + f) * 1.7, i = Math.floor(s), t = s - i, e = t * t * (3 - 2 * t); return 2 + 19 * (hash(i, line, 41) * (1 - e) + hash(i + 1, line, 41) * e); };
    const rim = Array.from({ length: 9 }, (_, i) => { const f = i / 8, [a, b] = P(f), o = out(f); return [a + side * -0 + (side < 0 ? -1 : 1) * o * .32, b - o]; });
    g.save(); g.beginPath(); g.moveTo(px - side * 1.5, py + 3); for (const p of rim) g.lineTo(...p); g.lineTo(px + side * 45.5, py + 25); g.closePath(); g.clip();
    g.fillStyle = TURF[0]; g.fillRect(px - 60, py - 24, 120, 52); const m = g.getTransform(), X = px + side * 22 - 34, Y = py - 22, dx = -side * 12, dy = 30; g.drawImage(g.canvas, X * m.a + m.e + dx * m.a, Y * m.d + m.f + dy * m.d, 68 * m.a, 50 * m.d, X, Y, 68, 50); g.restore();
    if (hash(base, line, 43) < .11) { const f = .2 + hash(base, line, 47) * .6, [a, b] = P(f), s = 7 + hash(base, line, 53) * 9, Y0 = b - out(f) + 5; const G = g.createLinearGradient(a - s, Y0 - s * 1.4, a + s, Y0); G.addColorStop(0, S.lit[0]); G.addColorStop(1, S.dim[1]); g.fillStyle = G; g.strokeStyle = 'rgba(30,34,62,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(a - s * 1.2, Y0); g.lineTo(a - s * .8, Y0 - s); g.lineTo(a, Y0 - s * 1.5); g.lineTo(a + s, Y0 - s * .7); g.lineTo(a + s * 1.2, Y0 + 1); g.closePath(); g.fill(); g.stroke(); }
    g.lineCap = 'round'; for (let i = 0; i < 15; i++) { const f = (i + hash(base * 5 + i, line, 59)) / 15, [a, b] = P(f), o = out(f), h = 4 + hash(base * 5 + i, line, 61) * 7, k = (hash(base + i, line, 67) - .4) * 6, x0 = a + (side < 0 ? -1 : 1) * o * .32; g.strokeStyle = S.turf[i % 3]; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x0, b - o + 3); g.quadraticCurveTo(x0 + k * .3, b - o - h * .5, x0 + k, b - o - h); g.stroke(); }
  }
  // One small bank of cloud lying on the grass: vapour, thick at the foot and frayed at the edge, lit from the upper left.
  const bank = v => once('b' + v, () => {
    const W = 148, H = 82, c = make(W, H), q = c.getContext('2d'), I = q.createImageData(W, H), N = (x, y) => { const i = Math.floor(x), j = Math.floor(y), s = f => f * f * (3 - 2 * f), a = s(x - i), b = s(y - j), k = (m, n) => hash(m, n, 71 + v * 7); return (k(i, j) * (1 - a) + k(i + 1, j) * a) * (1 - b) + (k(i, j + 1) * (1 - a) + k(i + 1, j + 1) * a) * b; };
    const D = (x, y) => { const u = (x - W * .5) / (W * .47), y0 = H * .74, z = y < y0 ? (y0 - y) / (H * .60) : (y - y0) / (H * .20); return (1 - Math.hypot(u, z)) * 1.25 + ((N(x / 21, y / 15) * .52 + N(x / 10, y / 8) * .30 + N(x / 5, y / 4) * .18) - .56) * 1.5; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = D(x, y), a = Math.max(0, Math.min(1, (d - .02) / .62)), l = Math.max(0, Math.min(1, .62 + (d - D(x - 5, y - 6)) * 1.5 - Math.max(0, y / H - .62) * .9)), o = (y * W + x) * 4; I.data[o] = 150 + 105 * l; I.data[o + 1] = 172 + 82 * l; I.data[o + 2] = 212 + 43 * l; I.data[o + 3] = a * a * (3 - 2 * a) * 222; }
    q.putImageData(I, 0, 0); return c;
  });
  window.Depths = { draw, LOOK, mist, tiles, brink, lip, bank };
})();
