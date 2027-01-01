'use strict';
// Painted ground for the temperate zones: one colour field per chunk instead of a flat diamond per tile, with brushed grass, trodden
// paths and a bank that follows the same smooth shoreline the water shader reads (Landscape.shore). The grid stays in the rules only.
(() => {
  const TAU = Math.PI * 2, NS = 256, { rngf } = window.Flora;
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }, lerp = (a, b, t) => a + (b - a) * t;
  // Periodic value noise, three octaves baked into one table: a lookup is a bilinear read.
  const table = (() => {
    const oct = (n, s) => { const r = rngf(s), a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
    const layers = [[8, .5, oct(8, 11)], [16, .28, oct(16, 23)], [32, .22, oct(32, 37)]], out = new Float32Array(NS * NS);
    for (const [n, w, a] of layers) for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) { const u = x * n / NS, v = y * n / NS, i = u | 0, j = v | 0, f = u - i, h = v - j, F = f * f * (3 - 2 * f), H = h * h * (3 - 2 * h), I = (i + 1) % n, J = (j + 1) % n; out[y * NS + x] += w * lerp(lerp(a[j * n + i], a[j * n + I], F), lerp(a[J * n + i], a[J * n + I], F), H); }
    return out;
  })();
  const noise = (x, y) => { x *= 32; y *= 32; const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, a = (j & 255) * NS, b = ((j + 1) & 255) * NS, c = i & 255, d = (i + 1) & 255; return (table[a + c] * (1 - f) + table[a + d] * f) * (1 - h) + (table[b + c] * (1 - f) + table[b + d] * f) * h; };   // noise(1, _) spans one lattice cell of the coarsest octave

  // ---------- shoreline ----------
  // Signed distance in tiles, + on land, - in water, two samples a tile: coast cells of the outline rounded off, pond discs melted into lakes.
  const SD = 2, shores = new WeakMap(), lately = [];      // the shores of the last five zones: a megabyte each
  function edt(mask, n) {       // squared distance to the nearest set cell (Felzenszwalb), in cells
    const INF = 1e9, d = new Float32Array(n * n), f = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
    for (let i = 0; i < d.length; i++) d[i] = mask[i] ? 0 : INF;
    const run = (off, step) => { for (let i = 0; i < n; i++) f[i] = d[off + i * step]; let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = ((f[q] + q * q) - (f[r] + r * r)) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
      k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[off + q * step] = (q - r) * (q - r) + f[r]; } };
    for (let x = 0; x < n; x++) run(x, n); for (let y = 0; y < n; y++) run(y * n, 1);
    return d;
  }
  // A pier's planks are floor to the rules but sea to the eye: a deck row counts as water while open sea lies on either side of it.
  const overWater = (map, MAP, x, y, d) => { const wet = X => map.edge[y * MAP + X] === 99; return wet(d.x0 - 2) || wet(d.x1 + 2); };
  const gone = (...A) => window.giveBack?.(...A);      // some 20 MB of working numbers for every zone: given back at once
  function shore(map, MAP, objects, dock) {
    let s = shores.get(map); if (s && s.objects === objects) return s;
    const n = MAP * SD, sd = new Float32Array(n * n).fill(12), pond = new Uint8Array(n * n); let sea = false;
    if (map.floor && map.edge) {
      // A cell without a code lies beyond the drawn band: it is whatever the nearest coded cell is.
      const wet = new Uint8Array(MAP * MAP), seen = new Uint8Array(MAP * MAP); let front = [];
      for (let i = 0; i < wet.length; i++) { const X = i % MAP, Y = i / MAP | 0, pier = dock && X >= dock.x0 - 1 && X <= dock.x1 && Y >= dock.y0 && Y <= dock.y1 && overWater(map, MAP, X, Y, dock); if (map.edge[i] === 99 && !map.nbFloor?.[i] || pier) { wet[i] = 1; sea = true; } if (map.floor[i] || map.edge[i] || map.nbFloor?.[i]) { seen[i] = 1; front.push(i); } }
      while (sea && front.length) { const next = []; for (const i of front) { const x = i % MAP, y = (i / MAP) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, k = Y * MAP + X; if (X < 0 || Y < 0 || X >= MAP || Y >= MAP || seen[k]) continue; seen[k] = 1; wet[k] = wet[i]; next.push(k); } } front = next; }
      if (sea) {
        const W = new Uint8Array(n * n), L = new Uint8Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const w = wet[(y >> 1) * MAP + (x >> 1)]; W[y * n + x] = w; L[y * n + x] = 1 - w; }
        const a = edt(W, n), b = edt(L, n); for (let i = 0; i < sd.length; i++) sd[i] = clamp((Math.sqrt(a[i]) - Math.sqrt(b[i])) / SD, -14, 12);
        const tmp = new Float32Array(n * n), R = 2;                                    // two box blurs round the stair-steps off
        for (let p = 0; p < 2; p++) { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let t = 0; for (let k = -R; k <= R; k++) t += sd[y * n + clamp(x + k, 0, n - 1)]; tmp[y * n + x] = t / (2 * R + 1); } for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let t = 0; for (let k = -R; k <= R; k++) t += tmp[clamp(y + k, 0, n - 1) * n + x]; sd[y * n + x] = t / (2 * R + 1); } }
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (sd[i] > -3 && sd[i] < 4) sd[i] += (noise(x / SD * .16 + 3, y / SD * .16) - .5) * .75 + .12; }
        gone(W, L, a, b, tmp);
      }
    }
    const discs = objects.filter(o => o.kind === 'water');
    if (discs.length) {
      const P = new Float32Array(n * n).fill(99), K = 1.5;
      for (const o of discs) { const R = o.r + 6, x0 = clamp(Math.floor((o.x - R) * SD), 0, n - 1), x1 = clamp(Math.ceil((o.x + R) * SD), 0, n - 1), y0 = clamp(Math.floor((o.y - R) * SD), 0, n - 1), y1 = clamp(Math.ceil((o.y + R) * SD), 0, n - 1);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * n + x, d = Math.hypot((x + .5) / SD - o.x, (y + .5) / SD - o.y) - o.r * 1.02, q = P[i], h = Math.max(0, K - Math.abs(q - d)) / K; P[i] = Math.min(q, d) - h * h * K * .22; } }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (P[i] > 20) continue; const open = sd[i], d = P[i] + (noise(x / SD * .3, y / SD * .3 + 5) - .5) * .55 + (noise(x / SD * .015 + 9, y / SD * .015) - .5) * 1.5 + (noise(x / SD * .036 + 2, y / SD * .036 + 6) - .5) * .7 + (open > 0 && open < 1.9 ? smooth(1.9, .9, open) * 3 : 0); if (d < open) sd[i] = d; if (P[i] < 5 && (open > 0 && P[i] < open || !sea)) pond[i] = 1; }      // a pool near the sea ends short of it: a strip of land lies between, and the coast keeps its beach
      // Melted discs know the bank but not the depth: inside, depth is the true distance to the bank.
      const dry = new Uint8Array(n * n); for (let i = 0; i < dry.length; i++) dry[i] = pond[i] && sd[i] < 0 ? 0 : 1; const far = edt(dry, n); for (let i = 0; i < dry.length; i++) if (!dry[i]) { const D = Math.sqrt(far[i]) / SD; sd[i] = -(D < .5 ? Math.min(D, -sd[i]) : D < 1.2 ? lerp(Math.min(D, -sd[i]), D, (D - .5) / .7) : D); }
      gone(P, dry, far);
    }
    // Kept in whole thousandths of a tile (half the room), and not at all where there is no water.
    const any = sea || discs.length > 0, near = any ? new Int16Array(n * n) : null; if (any) for (let i = 0; i < near.length; i++) near[i] = Math.round(clamp(sd[i], -32, 32) * 1000); gone(sd);
    s = { n, sd: near, pond: any ? pond : null, sea, ponds: discs.length > 0, any: sea || discs.length > 0, objects }; shores.set(map, s); lately.push(map); if (lately.length > 5) shores.delete(lately.shift()); return s;
  }
  const sdAt = (s, x, y) => { if (!s.any) return 12; x = clamp(x * SD - .5, 0, s.n - 1.001); y = clamp(y * SD - .5, 0, s.n - 1.001); const i = x | 0, j = y | 0, f = x - i, h = y - j, k = j * s.n + i; return ((s.sd[k] * (1 - f) + s.sd[k + 1] * f) * (1 - h) + (s.sd[k + s.n] * (1 - f) + s.sd[k + s.n + 1] * f) * h) * .001; };
  const pondAt = (s, x, y) => !s.any ? 0 : s.pond[clamp(y * SD | 0, 0, s.n - 1) * s.n + clamp(x * SD | 0, 0, s.n - 1)];

  const lipAt = (x, y) => { const n = smooth(.28, .74, noise(x * .30 + 8, y * .30)); return -.05 + n * n * .86; };      // how far a pond's turf stands back from its water

  // ---------- colours ----------
  const hsl = (h, s, l) => { s /= 100; l /= 100; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4)]; };
  const parse = css => { const m = /hsl\(\s*([\d.e-]+)[ ,]+([\d.]+)%[ ,]+([\d.]+)%/.exec(css); if (m) return hsl(+m[1], +m[2], +m[3]); const h = /^#(..)(..)(..)/.exec(css); return h ? [1, 2, 3].map(i => parseInt(h[i], 16)) : [110, 150, 70]; };
  const TONES = {                 // [dark, light] per ground class; the noise and the zone's own tone walk between the two
    0: [[86, 128, 56], [136, 170, 72]], 1: [[214, 190, 138], [236, 217, 168]], 2: [[112, 80, 54], [146, 108, 72]], 3: [[142, 146, 78], [182, 180, 102]],
    4: [[66, 96, 54], [98, 126, 64]], 5: [[98, 142, 60], [150, 184, 80]], 6: [[128, 118, 100], [160, 150, 128]] };
  const PATH = [[150, 112, 74], [190, 152, 104]];
  // What a zone's own classes are to the painter: 0 grass, 1 sand, 2 tilled rows, 3 dry downs, 4 forest floor, 5 lush, 6 bare ground. A land without
  // tones of its own takes them from the colours the zone always had. `whole`: water, coast and plants are painted here too; `bare`: nothing grows.
  const LANDS = {
    meadow: { whole: true, kinds: [0, 1, 2, 3, 4, 5, 6], tones: TONES, path: PATH, blossoms: true },
    sunward: { common: true, setts: ['#cdbf9f', '#d8cbae', '#c3b594', '#ddd1b5', '#c9ba9a', '#b8aa8b'], joint: '#8f805f', whole: true, kinds: [0, 0, 5, 3, 4, 5, 6, 3, 1, 6], path: [[164, 138, 98], [202, 176, 130]], blossoms: true, tones: { 0: [[90, 134, 54], [142, 176, 72]], 1: [[90, 134, 54], [142, 176, 72]], 2: [[72, 124, 60], [114, 164, 80]], 3: [[170, 156, 70], [206, 192, 98]], 4: [[58, 94, 52], [92, 128, 62]], 5: [[112, 148, 60], [160, 192, 82]], 6: [[132, 152, 138], [168, 182, 164]], 7: [[134, 122, 116], [168, 154, 146]], 8: [[196, 176, 122], [224, 206, 152]], 9: [[120, 94, 64], [154, 124, 86]] } },
    fen: { whole: true, bog: true, kinds: [0, 0, 6, 5, 3, 6, 6, 6, 6], planks: true },
    city: { kinds: [0, 3, 6], scorch: { 1: [[92, 92, 48], [136, 124, 66]], 2: [[40, 32, 32], [66, 52, 46]] }, planks: true, mown: true, setts: ['#9d968c', '#aaa297', '#8f897f', '#b5ac9f', '#a2988b', '#958f88', '#a89a8a'], joint: '#6f6a60' },
    ember: { kinds: [6, 6, 6, 6, 6, 6, 6, 6], bare: true, setts: ['#6b625e', '#746a64', '#625a58', '#7f736b', '#6f6560', '#5a5352', '#786c64'], joint: '#3a3434', moss: 'rgba(214,112,52,.40)' },
    // Kinds past 6: 7 snow, 8 ice, 9 wind-rippled sand. `frosty`: white ground, no turf at the water; `neutral`: grass that is not green; `natural`, `calm`: tones brought in from neon.
    frost: { whole: true, camps: true, frosty: true, calm: .70, kinds: [7, 7, 8, 6, 6, 7, 8, 7], bank: [150, 170, 188], setts: ['#8c99a6', '#97a4b0', '#7f8c9a', '#a3afb9', '#8a96a2', '#76838f', '#9caab5'], joint: '#d7e4ee', moss: 'rgba(240,248,255,.75)' },
    wyrd: { whole: true, camps: true, kinds: [4, 4, 5, 0, 6, 6, 3, 6], setts: ['#7a6856', '#85725e', '#6d5d4e', '#8f7c68', '#776654', '#64564a', '#897761'], joint: '#3f342a' },
    astral: { whole: true, camps: true, natural: true, own: true, kinds: [0, 0, 4, 5, 0, 6, 3, 0, 4, 6], setts: ['#7484a0', '#8090ab', '#687893', '#8d9cb6', '#7888a3', '#5f6e89', '#8594ae'], joint: '#3b465c', moss: 'rgba(150,220,214,.40)' },
    prismwaste: { marks: 'mirror', whole: true, camps: true, bare: true, dry: true, kinds: [9, 9, 9, 6, 9, 9, 6, 6, 9, 8], bank: [176, 150, 132], setts: ['#bda996', '#c8b5a2', '#af9b8a', '#d3c1ae', '#b9a594', '#a59184', '#c4ad9e'], joint: '#77645a', moss: 'rgba(210,150,190,.35)' },
    orrery: { whole: true, camps: true, own: true, neutral: true, dry: true, kinds: [6, 3, 6, 6, 6, 3, 6, 6, 6, 6], bank: [84, 78, 74], setts: ['#69605a', '#736a62', '#5e5651', '#7d736a', '#6a615c', '#544d4a', '#766c64'], joint: '#2b2726', moss: 'rgba(206,160,84,.35)' },
    stormglass: { marks: 'strike', whole: true, camps: true, own: true, neutral: true, dry: true, kinds: [6, 6, 9, 9, 3, 8, 6, 6, 6, 9], bank: [92, 104, 108], setts: ['#5c6a72', '#67757c', '#525f67', '#717f86', '#5e6c74', '#4a565e', '#6b7980'], joint: '#263036', moss: 'rgba(150,210,220,.34)' },
    ribbonwild: { whole: true, camps: true, common: true, blossoms: true, neutral: true, calm: .62, natural: true, kinds: [0, 0, 3, 0, 0, 0, 5, 9, 9, 3], setts: ['#e2c7cb', '#cfd9d6', '#e9dcbc', '#d5cbe0', '#e6d2c4', '#c9dcd0', '#eadfd2'], joint: '#a08f8a' },
    tanglecrown: { whole: true, camps: true, common: true, blossoms: true, natural: true, calm: .82, kinds: [4, 4, 6, 0, 6, 5, 5, 3, 9, 4], setts: ['#a98d68', '#b49873', '#9b805d', '#bfa37e', '#a58964', '#8f7655', '#b3966f'], joint: '#5c4932' },
    worldtree: { whole: true, camps: true, common: true, blossoms: true, natural: true, calm: .80, kinds: [4, 4, 6, 3, 3, 3, 6, 0, 4, 5], setts: ['#ac9168', '#b79c73', '#9f845d', '#c2a77e', '#a88d64', '#937a56', '#b69a6f'], joint: '#5f4d33' },
    lapiserg: { whole: true, camps: true, common: true, natural: true, kinds: [9, 9, 9, 3, 5, 9, 6, 6, 9, 5], dunes: true, bank: [166, 138, 96], setts: ['#d8c39a', '#e1cda6', '#ccb68d', '#e8d6b2', '#d4bf96', '#c1ab84', '#dfcaa2'], joint: '#94794f' },
    frostwake: { whole: true, camps: true, common: true, frosty: true, calm: .78, kinds: [7, 7, 8, 7, 8, 6, 7, 6, 8, 7], bank: [158, 178, 194], setts: ['#9fb2bf', '#abbdc9', '#92a6b4', '#b7c8d2', '#9db0bd', '#889ca9', '#afc1cc'], joint: '#dfeaf2', moss: 'rgba(244,250,255,.8)' },
    cairnspine: { whole: true, camps: true, common: true, frosty: true, kinds: [6, 6, 6, 6, 7, 6, 6, 3, 6, 6], bank: [110, 104, 96], setts: ['#9a9284', '#a59d8f', '#8d8578', '#b0a89a', '#979081', '#827a6e', '#a29a8c'], joint: '#59534a' },
    yearwheel: { whole: true, camps: true, common: true, blossoms: true, natural: true, calm: .86, kinds: [0, 0, 3, 4, 7], setts: ['#c3bca4', '#cdc6ae', '#b7b098', '#d7d0b9', '#c0b9a1', '#aba48d', '#cbc3ab'], joint: '#7d765f' },
    gm_island: { whole: true, common: true, blossoms: true, natural: true, calm: .86, kinds: [0, 7, 7, 4, 3, 0, 0, 6, 9], setts: ['#a3a0a6', '#aeabb0', '#96939b', '#b9b5b8', '#9f9ca3', '#8a8790', '#a9a5aa'], joint: '#5f5c68' },
    emberwake: { whole: true, camps: true, bare: true, dry: true, kinds: [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], bank: [70, 52, 48], setts: ['#5f5552', '#695e5a', '#554c4a', '#736762', '#625854', '#4b4342', '#6d625d'], joint: '#2a2323', moss: 'rgba(222,104,44,.40)' },
    moonspore: { kinds: [0], own: true, setts: ['#6f8683', '#7a918c', '#678079', '#88a098', '#728a84', '#5e7672', '#7f968e'], joint: '#34494a', moss: 'rgba(150,226,170,.42)' },
  };
  function land(theme, look) {      // look(class, tone, dirt): the zone's own flat colour
    const L = LANDS[theme]; if (!L || L.tones || !look) return L; L.tones = {}; for (let k = 0; k < 10; k++) L.tones[k] = [parse(look(k, 0, 0)), parse(look(k, 1, 0))]; L.path = [parse(look(0, 0, 1)), parse(look(0, 1, 1))]; Object.assign(L.tones, L.scorch); if (L.bog) for (const T of Object.values(L.tones)) for (const c of T) if (c[1] > c[0] * 1.25) { const g = c[1]; c[0] = lerp(c[0], g * .74, .66); c[1] = g * .98; c[2] = lerp(c[2], g * .42, .62); } else if (c[0] > c[1]) { c[0] *= .90; c[1] *= .99; c[2] *= .93; }      // (wet peat leans to olive; a bog's green is never emerald)
    if (L.bog) for (const c of L.path) { c[0] *= .88; c[1] *= .97; c[2] *= .92; }      // wet peat, not dry earth
    for (const T of [...Object.values(L.tones), L.path]) for (const c of T) {
      if (L.natural && c[2] > c[0] * 1.25 && c[1] > c[0] * 1.25) { const g = c[1]; c[0] = lerp(c[0], g * .70, .55); c[1] = g * .92; c[2] = lerp(c[2], g * .58, .60); }      // turquoise turf
      if (L.natural && c[1] > c[0] * 1.12 && c[1] > c[2] * 1.06) { const g = c[1]; c[0] = lerp(c[0], g * .76, .66); c[1] = g * .94; c[2] = lerp(c[2], g * .44, .60); }
      if (L.calm) { const y = c[0] * .30 + c[1] * .59 + c[2] * .11; for (let a = 0; a < 3; a++) c[a] = lerp(y, c[a], L.calm); } }
    return L;
  }
  const DRY = { any: false, ponds: false, sea: false };

  // The flat colour of this ground for a neighbour's border tiles, so the two floors mix toward the same green.
  function look(k, tone, dirt, alt, L = LANDS.meadow) { const T = dirt ? L.path : L.tones[k] || L.tones[0], m = clamp(tone * .7 + .15), l = 1 + alt * .010; return css([0, 1, 2].map(a => lerp(T[0][a], T[1][a], m) * l)); }

  // ---------- brushes ----------
  const brushes = new Map();
  function brush(name) {
    let c = brushes.get(name); if (c) return c; const N = 512, r = rngf(name.length * 77), [cv, g] = Flora.canvas(N, N, window.Water?.software ? 1 : 1.5);
    const wrap = (x, y, m, f) => { for (const dx of [0, x < m ? N : x > N - m ? -N : 0]) for (const dy of [0, y < m ? N : y > N - m ? -N : 0]) { f(x + dx, y + dy); if (!dy && !(y < m || y > N - m)) break; } };
    if (name === 'grass') for (let i = 0; i < 13000; i++) {
      const x = r() * N, y = r() * N, len = 3.5 + r() * 6.5, lean = (r() - .36) * 4.6, lit = r(); g.strokeStyle = lit < .5 ? `rgba(38,78,36,${.07 + r() * .11})` : lit < .86 ? `rgba(190,214,110,${.06 + r() * .10})` : `rgba(228,236,150,${.06 + r() * .10})`;
      g.lineWidth = .8 + r() * .8; wrap(x, y, 12, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + lean * .25, Y - len * .6, X + lean, Y - len); g.stroke(); });
    } else if (name === 'blades') for (let i = 0; i < 11000; i++) {      // grass of any colour: only its light and shade
      const x = r() * N, y = r() * N, len = 3.5 + r() * 6.5, lean = (r() - .36) * 4.6; g.strokeStyle = r() < .55 ? `rgba(24,22,40,${.06 + r() * .10})` : `rgba(255,250,236,${.06 + r() * .12})`; g.lineWidth = .8 + r() * .8;
      wrap(x, y, 12, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + lean * .25, Y - len * .6, X + lean, Y - len); g.stroke(); });
    } else if (name === 'snow') { for (let i = 0; i < 900; i++) { const x = r() * N, y = r() * N, w = 2 + r() * r() * 11; g.fillStyle = r() < .5 ? `rgba(112,146,186,${.03 + r() * .05})` : `rgba(255,255,255,${.06 + r() * .12})`; wrap(x, y, 14, (X, Y) => { g.beginPath(); g.ellipse(X, Y, w, w * (.24 + r() * .14), -.2 + r() * .3, 0, TAU); g.fill(); }); }
      for (let i = 0; i < 520; i++) { const x = r() * N, y = r() * N, w = .4 + r() * .7; g.fillStyle = `rgba(255,255,255,${.35 + r() * .6})`; wrap(x, y, 3, (X, Y) => { g.beginPath(); g.arc(X, Y, w, 0, TAU); g.fill(); }); }
    } else if (name === 'grit') { for (let i = 0; i < 2300; i++) { const x = r() * N, y = r() * N, w = .8 + r() * r() * r() * 9; g.fillStyle = r() < .6 ? `rgba(16,14,30,${.08 + r() * .13})` : `rgba(232,232,246,${.05 + r() * .10})`; wrap(x, y, 12, (X, Y) => { g.beginPath(); g.ellipse(X, Y, w, w * (.3 + r() * .2), (r() - .5) * .5, 0, TAU); g.fill(); }); }      // the same without a colour of its own
    } else if (name === 'dirt') { for (let i = 0; i < 2600; i++) { const x = r() * N, y = r() * N, w = 1 + r() * r() * 9; g.fillStyle = r() < .55 ? `rgba(82,54,32,${.06 + r() * .10})` : `rgba(240,212,160,${.06 + r() * .11})`; wrap(x, y, 12, (X, Y) => { g.beginPath(); g.ellipse(X, Y, w, w * (.3 + r() * .2), (r() - .5) * .5, 0, TAU); g.fill(); }); }
    } else for (let i = 0; i < 3000; i++) { const x = r() * N, y = r() * N, w = .6 + r() * 1.1; g.fillStyle = r() < .5 ? `rgba(136,104,60,${.10 + r() * .16})` : `rgba(255,246,214,${.14 + r() * .22})`; wrap(x, y, 4, (X, Y) => { g.beginPath(); g.ellipse(X, Y, w * 1.3, w * .8, 0, 0, TAU); g.fill(); }); }
    brushes.set(name, cv); return cv;
  }

  // ---------- one chunk ----------
  const PATCH = .0075;      // how slowly pebbly ground changes into bare ground, for all that lies loose
  const css = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`, shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  // Paints one chunk. With E.fringe the clip is the land's own cells grown by two, faded out by an uneven mask: laid over the neighbour's ground.
  function chunk(g, G, E) { const it = steps(g, G, E); while (!it.next().done); }
  // Scratch canvases: one set for all chunks (a chunk never leaves anything on them across a yield). The number buffers go by chunk, and back to a small pool.
  let bits = null; const pool = { masks: [], keep: [] };
  const bench = () => { const c = r => { const v = document.createElement('canvas'); return [v, v.getContext('2d', r ? { willReadFrequently: true } : undefined)]; }; return { low: c(1), mask: c(1), layer: c(0), shade: c(0) }; };
  const take = (list, w, h, make) => { let k = list.findIndex(b => b.w === w && b.h === h); if (k < 0) { for (const b of list) gone(...b.all); list.length = 0; return Object.assign(make(), { w, h }); } const b = list.splice(k, 1)[0]; for (const a of b.all) a.fill(0); return b; }, give = (list, b) => { if (list.length < 3) list.push(b); else gone(...b.all); };
  const masksOf = (w, h) => take(pool.masks, w, h, () => { const m = [0, 1, 2].map(() => new ImageData(w, h)); return { m, all: m.map(d => d.data) }; }), keepOf = (w, h) => take(pool.keep, w, h, () => { const img = new ImageData(w, h), info = new Float32Array(w * h * 2); return { img, info, all: [img.data, info] }; });
  function* steps(g, G, E) {
    const B = bits ||= bench(), [low, lowG] = B.low, [mask, maskG] = B.mask, [layer, layerG] = B.layer;
    const { map, MAP, CH, TW, TH, scale } = E, LAND = E.land || LANDS.meadow, KIND = LAND.kinds, ROAD = LAND.path, S = LAND.whole ? Object.assign(shore(map, MAP, E.objects, E.dock), { bog: !!LAND.bog, barren: !!(LAND.frosty || LAND.dry), ice: !!LAND.frosty && KIND.includes(8), bald: !!(LAND.bare || LAND.frosty) }) : DRY, Q = window.Water?.software ? 3 : 2, w = Math.ceil(G.w / Q), h = Math.ceil(G.h / Q);
    // Per-tile inputs with a margin, so the field runs on across the chunk's edge exactly as the next chunk computes it.
    const road = (x, y) => x >= 0 && y >= 0 && x < MAP && y < MAP && map.dirt[y * MAP + x], joins = (x, y) => {      // a road that stops just short of the town goes on until the stones begin
      if (E.paved(x, y)) return [1, 2, 3, 4].some(d => road(x + d, y) || road(x - d, y) || road(x, y + d) || road(x, y - d));
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let d = 1; d < 4; d++) if (E.paved(x + a * d, y + b * d)) { if (road(x - a, y - b) || road(x - a * 2, y - b * 2)) return true; break; } return false; };
    const HARD = KIND.some(k => k > 6), classOf = (x, y) => E.cls ? E.cls(x, y) : map.gk ? map.gk[y * MAP + x] : 0;
    const M = 4, N = CH + 2 * M, snow = HARD ? new Float32Array(N * N) : null, ice = HARD ? new Float32Array(N * N) : null, dune = HARD ? new Float32Array(N * N) : null, col = new Float32Array(N * N * 3), kindOf = new Int16Array(N * N), dirt = new Float32Array(N * N), sand = new Float32Array(N * N), soil = new Float32Array(N * N), field = new Float32Array(N * N);
    // The heavy loops are plain functions called from here: inside a generator the browser makes an object of every number (2 GB of scrap in a walk through five lands).
    (() => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = clamp(G.x0 + i - M, 0, MAP - 1), y = clamp(G.y0 + j - M, 0, MAP - 1), k = y * MAP + x, q = j * N + i; let cls = classOf(x, y), land = !map.floor || map.floor[k];
      let from = null; if (!land) { let best = 99; const R = E.fringe ? 6 : 2; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const X = x + dx, Y = y + dy, d = dx * dx + dy * dy; if (d < best && X >= 0 && Y >= 0 && X < MAP && Y < MAP && map.floor[Y * MAP + X]) { best = d; from = [X, Y]; cls = classOf(X, Y); } } }
      const T = LAND.tones[cls] || LAND.tones[0], kind = KIND[cls] || 0, m = clamp(map.tone[k] * .55 + noise(x * .085, y * .085) * .8 - .2); let c = [0, 1, 2].map(a => lerp(T[0][a], T[1][a], m));
      const nb = land ? E.blend(x, y) : E.fringe && from ? E.blend(from[0], from[1]) : null; if (nb) { const o = parse(nb.css); c = c.map((v, a) => lerp(v, o[a], nb.w * (E.mix || .28))); }      // the neighbour's own floor comes the rest of the way (look), and the turf grows out over it
      kindOf[q] = cls; col[q * 3] = c[0]; col[q * 3 + 1] = c[1]; col[q * 3 + 2] = c[2]; dirt[q] = !LAND.planks && (map.dirt[k] || joins(x, y)) ? 1 : 0; sand[q] = kind === 1 || kind === 9 ? 1 : 0; if (HARD) { snow[q] = kind === 7 ? 1 : 0; ice[q] = kind === 8 ? 1 : 0; dune[q] = kind === 9 ? 1 : 0; } soil[q] = kind === 2 || kind === 6 ? 1 : 0; field[q] = kind === 2 ? 1 : 0;
    } })();
    const soft = new Float32Array(N * N); (() => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let t = 0, k = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = clamp(i + dx, 0, N - 1), Y = clamp(j + dy, 0, N - 1), w = dx && dy ? .7 : dx || dy ? 1 : 1.5; t += dirt[Y * N + X] * w; k += w; } soft[j * N + i] = t / k; } })();
    const near = E.fringe ? new Float32Array(N * N) : null; if (near) (() => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let t = 99; for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) { const x = G.x0 + i - M + dx, y = G.y0 + j - M + dy, z = dx * dx + dy * dy; if (z < t && x >= 0 && y >= 0 && x < MAP && y < MAP && map.floor[y * MAP + x]) t = z; } near[j * N + i] = Math.max(0, 1 - Math.sqrt(t) / 5.5); } })();
    // About 2 MB of numbers for every chunk, thrown away, made slow machines run out of memory: they are used again.
    const keep = keepOf(w, h), masks = masksOf(w, h), { img, info } = keep, [grassM, dirtM, sandM] = masks.m, D = img.data;      // info: path weight and shore distance, read again when tufts are planted
    // The slow noises change little from pixel to pixel: every fourth sample is computed, the ones between are mixed.
    const K = 4, cw = (w / K | 0) + 2, chh = (h / K | 0) + 2, soft4 = new Float32Array(cw * chh * 3); (() => { for (let j = 0; j < chh; j++) for (let i = 0; i < cw; i++) { const X = (i * K + .5) * Q + G.ox, Y = (j * K + .5) * Q + G.oy, wx = X / TW + Y / TH, wy = Y / TH - X / TW, u = wx - G.x0, v = wy - G.y0; if (u < -2 || v < -2 || u > CH + 2 || v > CH + 2) continue; const o = (j * cw + i) * 3; soft4[o] = noise(wx * .17, wy * .17); soft4[o + 1] = noise(wx * .46 + 9, wy * .46 + 4); soft4[o + 2] = (noise(wx * .045 + 1, wy * .045) - .5) * 1.5 + (noise(wx * .19 + 5, wy * .19 + 2) - .5) * .8; } })();
    yield;
    const rows = (from, to) => { for (let py = from; py < to; py++) { const cj = py / K | 0, fj = py / K - cj; for (let px = 0; px < w; px++) {
      const X = (px + .5) * Q + G.ox, Y = (py + .5) * Q + G.oy, wx = X / TW + Y / TH, wy = Y / TH - X / TW, u = wx - G.x0, v = wy - G.y0;
      if (u < -.6 || v < -.6 || u > CH + .6 || v > CH + .6) continue;
      const ci = px / K | 0, fi = px / K - ci, c0 = (cj * cw + ci) * 3, c1 = c0 + cw * 3, wa = (1 - fi) * (1 - fj), wb = fi * (1 - fj), wc = (1 - fi) * fj, wd = fi * fj, n1 = soft4[c0] * wa + soft4[c0 + 3] * wb + soft4[c1] * wc + soft4[c1 + 3] * wd, n2 = soft4[c0 + 1] * wa + soft4[c0 + 4] * wb + soft4[c1 + 1] * wc + soft4[c1 + 4] * wd, nx = (wx * 1.3 + 2) * 32, ny = wy * 1.3 * 32, ni = Math.floor(nx), nj = Math.floor(ny), nf = nx - ni, nh = ny - nj, na = (nj & 255) * NS, nb = ((nj + 1) & 255) * NS, nc = ni & 255, nd = (ni + 1) & 255,
        n3 = (table[na + nc] * (1 - nf) + table[na + nd] * nf) * (1 - nh) + (table[nb + nc] * (1 - nf) + table[nb + nd] * nf) * nh;
      const a = u + (n1 - .5) * 1.1 + (n3 - .5) * .24 - .5 + M, b = v + (n2 - .5) * 1.0 - (n3 - .5) * .24 - .5 + M, i = clamp(a | 0, 0, N - 2), j = clamp(b | 0, 0, N - 2), f = clamp(a - i), t = clamp(b - j), k = j * N + i, w00 = (1 - f) * (1 - t), w10 = f * (1 - t), w01 = (1 - f) * t, w11 = f * t;
      // (written out: a helper called ten times a pixel would hand back every number as an object)
      let r = (col[(k) * 3] * w00 + col[(k + 1) * 3] * w10 + col[(k + N) * 3] * w01 + col[(k + N + 1) * 3] * w11), gg = (col[(k) * 3 + 1] * w00 + col[(k + 1) * 3 + 1] * w10 + col[(k + N) * 3 + 1] * w01 + col[(k + N + 1) * 3 + 1] * w11), bb = (col[(k) * 3 + 2] * w00 + col[(k + 1) * 3 + 2] * w10 + col[(k + N) * 3 + 2] * w01 + col[(k + N + 1) * 3 + 2] * w11); const sa = (sand[k] * w00 + sand[k + 1] * w10 + sand[k + N] * w01 + sand[k + N + 1] * w11);
      // Where two kinds of ground meet, neither fades into the other: the border is ragged, in blades and grains, with a little of each strewn over the line.
      const ka = kindOf[k], kb = kindOf[k + 1], kc = kindOf[k + N], kd = kindOf[k + N + 1]; if (ka !== kb || ka !== kc || ka !== kd) {
        const A = w00 >= w10 && w00 >= w01 && w00 >= w11 ? ka : w10 >= w01 && w10 >= w11 ? kb : w01 >= w11 ? kc : kd; let W = 0, x = 0, y = 0, z = 0, B = 99; if (ka === A) { W += w00; x += col[k * 3] * w00; y += col[k * 3 + 1] * w00; z += col[k * 3 + 2] * w00; } else B = ka; if (kb === A) { const o = (k + 1) * 3; W += w10; x += col[o] * w10; y += col[o + 1] * w10; z += col[o + 2] * w10; } else B = Math.min(B, kb);
        if (kc === A) { const o = (k + N) * 3; W += w01; x += col[o] * w01; y += col[o + 1] * w01; z += col[o + 2] * w01; } else B = Math.min(B, kc); if (kd === A) { const o = (k + N + 1) * 3; W += w11; x += col[o] * w11; y += col[o + 1] * w11; z += col[o + 2] * w11; } else B = Math.min(B, kd);
        if (W < .995) { const grain = (noise(X * .0115, Y * .0030) - .5) * 1.15 + (noise(X * .021 + 7, Y * .0075) - .5) * .70 + (n3 - .5) * .35, t = smooth(.42, .58, W + (A < B ? grain : -grain)), R = 1 - W; const ox = (r - x) / R, oy = (gg - y) / R, oz = (bb - z) / R; r = lerp(ox, x / W, t); gg = lerp(oy, y / W, t); bb = lerp(oz, z / W, t); const e = 1 - .10 * smooth(.5, .12, Math.abs(t - .5)); r *= e; gg *= e; bb *= e; } }
      const patch = soft4[c0 + 2] * wa + soft4[c0 + 5] * wb + soft4[c1 + 2] * wc + soft4[c1 + 5] * wd, warm = 1 + patch * .24 * (1 - sa * .75); r *= warm * (1 + patch * .13); gg *= warm; bb *= 1 - patch * .04;
      const plough = (field[k] * w00 + field[k + 1] * w10 + field[k + N] * w01 + field[k + N + 1] * w11); if (plough > .3) { const f2 = wy * 2 + (n3 - .5) * .18, z = f2 - Math.floor(f2), ridge = Math.sin(z * TAU) * .20 * smooth(.3, .7, plough); r *= 1 + ridge; gg *= 1 + ridge; bb *= 1 + ridge * .9; }
      let white = 0; if (HARD) {
        const sn = (snow[k] * w00 + snow[k + 1] * w10 + snow[k + N] * w01 + snow[k + N + 1] * w11), ic = (ice[k] * w00 + ice[k + 1] * w10 + ice[k + N] * w01 + ice[k + N + 1] * w11), du = (dune[k] * w00 + dune[k + 1] * w10 + dune[k + N] * w01 + dune[k + N + 1] * w11);
        if (sn > .01) {      // drifts, lit from the upper left: their far side is blue, and the wind has combed them
          const h = (x, y) => noise(x * .26 + 3, y * .46 + 1) * 1.5 + noise(x * .8 + 7, y * 1.3) * .34, l = clamp((h(wx + .22, wy + .22) - h(wx - .22, wy - .22)) * .62, -.17, .13) * sn, comb = Math.sin(wx * 2.1 + wy * 7.4 + n2 * 7 + n1 * 9) * .016 * smooth(.42, .7, n2) * sn; r *= 1 + l * 1.12 + comb; gg *= 1 + l * .98 + comb; bb *= 1 + l * .72 + comb * .7; white = sn; }
        if (ic > .01) {      // clear, dark in its depth, clouded in sheets, split by old cracks
          const cloudy = smooth(.42, .72, n1 * .6 + n2 * .4), v1 = Math.abs(noise(wx * .33 + 60, wy * .33 + 8) + (n3 - .5) * .05 - .5), v2 = Math.abs(noise(wx * .9 + 20, wy * .9 + 31) - .5), crack = Math.max(smooth(.013, .003, v1), smooth(.012, .002, v2) * .55 * smooth(.5, .62, n2)), k2 = lerp(.80, 1.10, cloudy); if (LAND.frosty) { const q = ic * .74; r = lerp(r, 146, q); gg = lerp(gg, 176, q); bb = lerp(bb, 194, q); } r = lerp(r, r * k2 * .97, ic); gg = lerp(gg, gg * k2, ic); bb = lerp(bb, bb * lerp(.88, 1.04, cloudy), ic); const w2 = (crack * .62 + smooth(.05, .0, v1) * .12) * ic; r = lerp(r, 238, w2); gg = lerp(gg, 247, w2); bb = lerp(bb, 252, w2); white = Math.max(white, ic * .55); }
        if (du > .01) {      // ripples: gentle on the windward side, steep and shaded behind
          const f2 = wx * 1.15 + wy * 3.1 + n2 * 4.2 + n1 * 5, z = f2 - Math.floor(f2), rip = (z < .7 ? z / .7 : (1 - z) / .3) - .5, h = (x, y) => noise(x * .10 + 5, y * .17 + 2), big = clamp((h(wx + .5, wy + .5) - h(wx - .5, wy - .5)) * (LAND.dunes ? 1.9 : .9), -.16, .12), l = (rip * .085 * smooth(.30, .62, n1 + (n2 - .5) * .4) + big) * du; r *= 1 + l; gg *= 1 + l * 1.04; bb *= 1 + l * .9; } }
      const pw = (soft[k] * w00 + soft[k + 1] * w10 + soft[k + N] * w01 + soft[k + N + 1] * w11) + (n3 - .5) * .22, pe = smooth(.455 - sa * .16, .515 + sa * .14, pw), s = S.any ? sdAt(S, wx, wy) : 12, isPond = S.any && s < 3 && pondAt(S, wx, wy); let grass = 1 - pe, pathW = pe, sandW = sa;
      if (pw > .34) { const e = Math.min(1, (pw - .34) / .115) * .16 * (1 - pe) * (1 - sa * .8); r *= 1 - e; gg *= 1 - e; bb *= 1 - e; }                     // grass thins and darkens on the verge
      if (pe > 0) { const worn = smooth(.55, 1, pw) * .75 + (n1 - .5) * .7, q = clamp(worn), e = 1 - .22 * (1 - smooth(.45, .72, pw)); r = lerp(r, lerp(ROAD[0][0], ROAD[1][0], q) * e, pe); gg = lerp(gg, lerp(ROAD[0][1], ROAD[1][1], q) * e, pe); bb = lerp(bb, lerp(ROAD[0][2], ROAD[1][2], q) * e, pe); }
      if (s < 1.6) {
        if (isPond) {      // trodden damp bank, then the bed: silt, weed, dark
          // turf ends in a lip with its own shade under it, then bare wet mud, then the silt you still see through the shallows
          const lip = lipAt(wx, wy) + (n3 - .5) * .10, bare = smooth(lip + .03, lip - .02, s), cutS = smooth(lip - .14, lip - .02, s) * bare, m = .86 + n2 * .30, BK = LAND.bank || [112, 94, 64]; white *= 1 - bare; if (s > lip && s < lip + .5) { const dry = (lip + .5 - s) * .20; r *= 1 - dry * .7; gg *= 1 - dry; bb *= 1 - dry; }
          r = lerp(r, BK[0] * m, bare); gg = lerp(gg, BK[1] * m, bare); bb = lerp(bb, BK[2] * m, bare); const k2 = 1 - cutS * .46; r *= k2; gg *= k2; bb *= k2; grass *= 1 - bare; pathW *= 1 - bare; pathW = Math.max(pathW, bare * .7);
          if (s < .06) { const d = -s, q = smooth(.05, -.02, s), z = smooth(0, 2.1, d + (n2 - .5) * .7); const BD = LAND.bank ? [0, 1, 2].map(a => BK[a] * lerp(.84, .54, smooth(80, 150, BK[0])) * [.94, 1, 1.03][a]) : [92, 96, 66]; r = lerp(r, lerp(BD[0], 22, z), q); gg = lerp(gg, lerp(BD[1], 66, z), q); bb = lerp(bb, lerp(BD[2], 80, z), q); grass = 0; pathW = 0; }
        } else {           // beach: dry sand, wet sand, shallows over sand, blue water
          const turfEnd = 1.18 + (n1 - .5) * 1.5 + (n2 - .5) * .9 + (n3 - .5) * .7, ragged = (noise(X * .0115, Y * .0030) - .5) * .42 + (noise(X * .021 + 7, Y * .0075) - .5) * .24, beach = smooth(turfEnd + .045, turfEnd - .045, s + ragged), dune = Math.sin((wx * 1.9 + wy * 6.1 + n2 * 5 + n1 * 9)) * .022 * beach * smooth(.55, .95, s) * smooth(.35, .6, n1); r = lerp(r, 226 + n2 * 14, beach); gg = lerp(gg, 205 + n2 * 14, beach); bb = lerp(bb, 154 + n2 * 14, beach); r *= 1 + dune; gg *= 1 + dune; bb *= 1 + dune; grass *= 1 - beach; pathW *= 1 - beach; sandW = Math.max(sandW, beach);
          const wet = smooth(.55, .1, s + (n2 - .5) * .2); r *= 1 - wet * .22; gg *= 1 - wet * .22; bb *= 1 - wet * .16;
          if (s < .1) { const d = -s, q = smooth(.1, -.3, s), z = smooth(0, 4.5, d), y2 = smooth(3, 13, d); r = lerp(r, lerp(lerp(186, 48, z), 22, y2), q); gg = lerp(gg, lerp(lerp(192, 134, z), 60, y2), q); bb = lerp(bb, lerp(lerp(152, 158, z), 82, y2), q); sandW *= 1 - q; grass = 0; }
        }
      }
      const o = (py * w + px) * 4; D[o] = r; D[o + 1] = gg; D[o + 2] = bb; const nr = near ? (near[k] * w00 + near[k + 1] * w10 + near[k + N] * w01 + near[k + N + 1] * w11) : 1, al = near ? smooth(.0, .17, nr - .60 + (n2 - .5) * 1.5 + (n1 - .5) * .7 + (n3 - .5) * .5 - smooth(.34, .04, nr) * 1.2 + smooth(.74, .90, nr) * 1.8) : 1; D[o + 3] = al * 255; const so = (soil[k] * w00 + soil[k + 1] * w10 + soil[k + N] * w01 + soil[k + N + 1] * w11), gA = grass * (1 - sandW) * (1 - so) * (1 - Math.min(1, white * 1.6)); if (LAND.frosty) sandW = Math.max(0, white * (1 - pathW * .6)); grassM.data[o + 3] = gA * al * 255; dirtM.data[o + 3] = Math.max(pathW * (LAND.marks ? .75 : 1), so * grass * (LAND.marks ? .10 + .90 * smooth(.44, .66, noise(wx * PATCH + 33, wy * PATCH + 5)) : 1)) * al * 255; sandM.data[o + 3] = sandW * al * 255; info[(py * w + px) * 2] = pw; info[(py * w + px) * 2 + 1] = s;
    } } };
    for (let py = 0; py < h;) { const to = Math.min(h, py - py % 24 + (py % 24 < 23 ? 23 : 47)); rows(py, to); py = to; if (py < h) yield; }
    yield;
    if (low.width !== w || low.height !== h) { low.width = mask.width = w; low.height = mask.height = h; } lowG.putImageData(img, 0, 0);
    const P = (x, y) => [(x - y) * TW / 2 - G.ox, (x + y) * TH / 2 - G.oy], x1 = Math.min(MAP, G.x0 + CH), y1 = Math.min(MAP, G.y0 + CH), e = 1.2;
    g.save(); g.beginPath(); { const A = P(G.x0, G.y0), B = P(x1, G.y0), C = P(x1, y1), F = P(G.x0, y1); g.moveTo(A[0], A[1] - e); g.lineTo(B[0] + e * 2, B[1]); g.lineTo(C[0], C[1] + e); g.lineTo(F[0] - e * 2, F[1]); g.closePath(); g.clip(); }
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low'; g.drawImage(low, 0, 0, w * Q, h * Q);
    const lw = Math.ceil(G.w * scale), lh = Math.ceil(G.h * scale); if (layer.width !== lw || layer.height !== lh) { layer.width = lw; layer.height = lh; }
    for (const [name, m] of [[LAND.neutral ? 'blades' : 'grass', grassM], [LAND.marks ? 'grit' : 'dirt', dirtM], [LAND.frosty ? 'snow' : 'sand', sandM]]) {
      let any = false; for (let i = 3; i < m.data.length; i += 64) if (m.data[i]) { any = true; break; } if (!any) continue;
      maskG.putImageData(m, 0, 0); const q = layerG, bc = brush(name); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, lw, lh);
      const ox = -(((G.ox % 512) + 512) % 512), oy = -(((G.oy % 512) + 512) % 512); q.setTransform(scale, 0, 0, scale, 0, 0); for (let yy = oy; yy < G.h; yy += 512) for (let xx = ox; xx < G.w; xx += 512) q.drawImage(bc, xx, yy, 512, 512);
      q.globalCompositeOperation = 'destination-in'; q.imageSmoothingEnabled = true; q.drawImage(mask, 0, 0, w * Q, h * Q); g.drawImage(layer, 0, 0, lw / scale, lh / scale); yield;
    }
    give(pool.masks, masks); if (E.still && !E.fringe && S.any) { for (let b = 0; b < 6; b++) { let l = w, r = -1; for (let y = Math.max(0, Math.floor(h * b / 6) - 2); y < Math.min(h, Math.ceil(h * (b + 1) / 6) + 2); y += 2) for (let x = 0; x < w; x += 3) { const i = y * w + x; if (info[i * 2 + 1] < 1.1 && D[i * 4 + 3]) { if (x < l) l = x; if (x > r) r = x; } } if (r >= 0) { yield; E.still(g, S, b / 6, 1 / 6, Math.max(0, l - 4) * Q, Math.min(w, r + 5) * Q); } } }
    g.restore();
    yield 'base'; E.shoreline = S; yield* plant(g, G, E, { D, info, w, h, Q, LAND });
    // The shade of everything that stands here, once: crowns that overlap do not darken the ground twice, and water keeps most of its light.
    if (E.shade && !E.fringe) {
      yield; const k = .5, sw = Math.ceil(G.w * k), sh = Math.ceil(G.h * k); if (B.shade[0].width !== sw || B.shade[0].height !== sh) { B.shade[0].width = sw; B.shade[0].height = sh; }
      const q = B.shade[1]; q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, sw, sh); q.setTransform(k, 0, 0, k, 0, 0); let n = 0; for (const it = E.shade(q, G); ;) { const z = it.next(); if (z.done) { n = z.value; break; } }
      if (n) {
        if (E.still && S.any) { const mk = masksOf(w, h), m = mk.m[0]; if (mask.width !== w || mask.height !== h) { mask.width = low.width = w; mask.height = low.height = h; } let any = false; for (let i = 0; i < w * h; i++) if (info[i * 2 + 1] < 0 && D[i * 4 + 3]) { m.data[i * 4 + 3] = 210; any = true; } if (any) { maskG.putImageData(m, 0, 0); q.globalCompositeOperation = 'destination-out'; q.drawImage(mask, 0, 0, w * Q, h * Q); } give(pool.masks, mk); }
        q.globalCompositeOperation = 'source-in'; q.fillStyle = '#12242c'; q.fillRect(0, 0, G.w, G.h);
        g.save(); g.beginPath(); { const A = P(G.x0, G.y0), B2 = P(x1, G.y0), C = P(x1, y1), F = P(G.x0, y1); g.moveTo(A[0], A[1] - e); g.lineTo(B2[0] + e * 2, B2[1]); g.lineTo(C[0], C[1] + e); g.lineTo(F[0] - e * 2, F[1]); g.closePath(); g.clip(); } g.globalAlpha = .32; g.imageSmoothingEnabled = true; g.drawImage(B.shade[0], 0, 0, sw / k, sh / k); g.restore();
      }
    }
    give(pool.keep, keep); gone(soft4);
  }
  // The town's paving: setts in a running bond, laid in rings round the plaza, worn, with moss in the joints. Every stone comes from its
  // own number, so the two chunks a stone lies across draw the same half of it.
  const STONES = ['#b3aa94', '#bdb39b', '#aba28e', '#c6bca4', '#b8ac92', '#a59e8c', '#c1b497'];
  function pave(g, G, E, cells, city) {
    if (!cells.length) return; const LS = E.land || {}, SETTS = LS.setts || STONES, { TW, TH } = E, P = (x, y) => [(x - y) * TW / 2 - G.ox, (x + y) * TH / 2 - G.oy], cx = city.plaza.x, cy = city.plaza.y, round = !!E.land?.common && !city.square, R = round ? Math.floor(city.radius / .38) * .38 : city.radius;      // round: only the common is stone, and it ends on a whole ring
    const lay = (g, px, py) => { const a = (px + G.ox) / (TW / 2), b = (py + G.oy) / (TH / 2), x = Math.round((a + b) / 2), y = Math.round((b - a) / 2), X = x - G.x0, Y = y - G.y0, n = E.CH - 1, s = .009, w = .045, x0 = x - (X === 0 ? w : s), x1 = x + 1 + (X === n ? w : s), y0 = y - (Y === 0 ? w : s), y1 = y + 1 + (Y === n ? w : s); g.moveTo(...P(x0, y0)); g.lineTo(...P(x1, y0)); g.lineTo(...P(x1, y1)); g.lineTo(...P(x0, y1)); g.closePath(); };      // one tile, reaching a little over the border of its piece of ground: cut exactly there, the grass below showed as a thin line where two pieces meet
    g.save(); g.beginPath(); if (round) { const [X, Y] = P(cx, cy), a = (R + .01) * TW * Math.SQRT1_2; g.ellipse(X, Y, a, a / 2, 0, 0, TAU); } else for (const [px, py] of cells) lay(g, px, py); g.clip();
    // A square laid by hand: toward its edge stones are missing or lie on their own in the ground, and the corners are worn round. `into` = how far inside a place is, in tiles, and how far from a pond.
    const worn = !round && city.x0 !== undefined, into = (x, y) => { if (!worn) return 99; const a = Math.min(x - city.x0, city.x1 - x), b = Math.min(y - city.y0, city.y1 - y); const e = a < 3 && b < 3 ? 3 - Math.hypot(3 - a, 3 - b) : Math.min(a, b), wet = E.shoreline?.any ? sdAt(E.shoreline, x, y) - .55 : 99; return Math.min(e, wet); }, frays = (x, y) => .30 + noise(x * .33 + 31, y * .33 + 7) * 1.25 + (noise(x * 1.3 + 3, y * 1.3 + 90) - .5) * .8, rim = [], gone = [];
    const whole = new Path2D(); for (const [px, py] of cells) { const wx = ((px + G.ox) / (TW / 2) + (py + G.oy) / (TH / 2)) / 2, wy = ((py + G.oy) / (TH / 2) - (px + G.ox) / (TW / 2)) / 2; if (worn && [[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => into(wx + a, wy + b) < 2.3)) continue; lay(whole, px, py); }
    const by = new Map(), lit = [], moss = [], x0 = G.x0 - 1, y0 = G.y0 - 1, x1 = G.x0 + E.CH + 1, y1 = G.y0 + E.CH + 1;
    const stone = (pts, seed) => { const r = rngf(seed), k = r(), q = pts.map(p => P(p[0], p[1])); if (q.every(p => p[0] < -8 || p[0] > G.w + 8) || q.every(p => p[1] < -8 || p[1] > G.h + 8)) return; if (worn) { const mx = (pts[0][0] + pts[2][0]) / 2, my = (pts[0][1] + pts[2][1]) / 2, d = into(mx, my); if (d < 3.8) { if (d < frays(mx, my) + (k - .5) * .5) { if (d > .1 && k > .62) gone.push([(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, seed]); return; } rim.push(q); } } const n = noise(pts[0][0] * .13, pts[0][1] * .13), c = SETTS[clamp((k * .6 + n * .5) * SETTS.length | 0, 0, SETTS.length - 1)]; if (!by.has(c)) by.set(c, []); by.get(c).push(q); if (k > .25) lit.push(q); if (r() < .05 + n * .10) moss.push([q[2][0], q[2][1], 1.5 + r() * 2.6]); };
    // Setts of one width in name only: every joint is shifted by its own amount, rows wander, some stones are split in two and some are long.
    const S = .36, inset = .012, j = r => (r() - .5) * .05, joint = (i, row) => rngf(i * 5233 + row * 40009)(), sag = (x, row) => (noise(x * .34 + row * .11, row * .37 + 5) - .5) * .17;
    if (!round) for (let row = Math.floor(y0 / S); row <= Math.ceil(y1 / S); row++) { const off = (row & 1) * .27 + (joint(9, row) - .5) * .16, at = i => i * .54 + off + (joint(i, row) - .5) * .25; for (let i = Math.floor(x0 / .54) - 1; i <= Math.ceil(x1 / .54); i++) {
      if (joint(i, row + 7777) < .10) continue; const long = joint(i + 1, row + 7777) < .10, a = at(i), z = at(long ? i + 2 : i + 1), b = row * S; if (Math.hypot((a + z) / 2 - cx, b + S / 2 - cy) < R + .1) continue;
      const cut = !long && joint(i, row + 3333) < .13 ? a + (z - a) * (.4 + joint(i, row + 4444) * .2) : 0; for (const [u, v, n] of cut ? [[a, cut, 1], [cut, z, 2]] : [[a, z, 0]]) { const r = rngf(i * 8191 + row * 131071 + n); stone([[u + inset + j(r) * .5, b + sag(u, row) + inset + j(r)], [v - inset + j(r) * .5, b + sag(v, row) + inset + j(r)], [v - inset + j(r) * .5, b + S + sag(v, row + 1) - inset + j(r)], [u + inset + j(r) * .5, b + S + sag(u, row + 1) - inset + j(r)]], i * 7907 + row * 104711 + n); } } }
    if (cx + R > x0 && cx - R < x1 && cy + R > y0 && cy - R < y1) for (let k = 1; k * .38 < (round ? R - .1 : R + .3); k++) { const ra = k * .38, n = Math.max(8, Math.round(TAU * (ra + .19) / .50)), t = k * .37; for (let i = 0; i < n; i++) { const r = rngf(k * 6007 + i * 97), a = (i + t) / n * TAU, b = (i + 1 + t) / n * TAU, e = inset / (ra + .1), at = (rad, ang) => [cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad]; stone([at(ra + inset + j(r), a + e), at(ra + inset + j(r), b - e), at(ra + .38 - inset + j(r), b - e), at(ra + .38 - inset + j(r), a + e)], k * 9001 + i * 31); } }
    const quad = (q, d) => { for (let i = 0; i < 4; i++) { const p = q[(i + 3) % 4], c = q[i], n = q[(i + 1) % 4], t = .20 + ((c[0] * 7.3 + c[1] * 3.1) % 1 + 1) % 1 * .16, x = c[0] + (p[0] - c[0]) * t, y = c[1] + (p[1] - c[1]) * t + d; if (i) g.lineTo(x, y); else g.moveTo(x, y); g.quadraticCurveTo(c[0], c[1] + d, c[0] + (n[0] - c[0]) * t, c[1] + (n[1] - c[1]) * t + d); } g.closePath(); };
    const bed = grow => { const b = new Path2D(whole); for (const q of rim) { const mx = (q[0][0] + q[2][0]) / 2, my = (q[0][1] + q[2][1]) / 2; q.forEach((c, i) => { const dx = c[0] - mx, dy = c[1] - my, l = Math.hypot(dx, dy) || 1, X = c[0] + dx / l * grow, Y = c[1] + dy / l * grow * .7; i ? b.lineTo(X, Y) : b.moveTo(X, Y); }); b.closePath(); } return b; }, laid = bed(2.6);
    if (rim.length) { g.fillStyle = 'rgba(46,38,26,.13)'; for (const w of [9, 6]) g.fill(bed(w), 'nonzero'); }
    g.fillStyle = LS.joint || '#8b856d'; g.fill(laid);
    g.fillStyle = 'rgba(74,68,52,.42)'; g.beginPath(); for (const l of by.values()) for (const q of l) quad(q, 1.5); g.fill();
    for (const [c, l] of by) { g.fillStyle = c; g.beginPath(); for (const q of l) quad(q, 0); g.fill(); }
    g.strokeStyle = 'rgba(255,248,224,.30)'; g.lineWidth = 1; g.beginPath(); for (const q of lit) { const top = q.slice().sort((a, b) => a[1] - b[1])[0], left = q.slice().sort((a, b) => a[0] - b[0])[0]; g.moveTo(left[0] + 3, left[1] - .6); g.lineTo(top[0] - 2, top[1] + 1.8); } g.stroke();
    g.fillStyle = LS.moss || 'rgba(98,122,62,.62)'; g.beginPath(); for (const [x, y, r] of moss) { g.moveTo(x + r, y); g.ellipse(x, y, r, r * .55, 0, 0, TAU); } g.fill();
    for (const o of E.trees || []) { const [X, Y] = P(o.x, o.y), R2 = o.r; if (X < -90 || Y < -60 || X > G.w + 90 || Y > G.h + 60) continue; const r = rngf(o.x * 731 + o.y * 97 | 0), n = Math.round(R2 / 2.7);      // a round bed of earth inside a ring of kerb stones
      g.fillStyle = 'rgba(48,44,34,.45)'; g.beginPath(); g.ellipse(X + 2, Y + 3, R2 + 7, R2 * .5 + 5, 0, 0, TAU); g.fill(); g.fillStyle = '#57432f'; g.beginPath(); g.ellipse(X, Y, R2, R2 * .5, 0, 0, TAU); g.fill();
      for (let i = 0; i < 70; i++) { const a = r() * TAU, q = Math.sqrt(r()) * .9; g.fillStyle = ['rgba(120,92,62,.5)', 'rgba(52,38,26,.5)', 'rgba(96,126,58,.75)'][r() * 3 | 0]; g.beginPath(); g.ellipse(X + Math.cos(a) * q * R2, Y + Math.sin(a) * q * R2 * .5, 1.4 + r() * 2.6, 1 + r() * 1.2, 0, 0, TAU); g.fill(); }
      const ring = []; for (let i = 0; i < n; i++) ring.push((i + r() * .25) / n * TAU); ring.sort((a, b) => Math.sin(a) - Math.sin(b)); for (const a of ring) { const x = X + Math.cos(a) * (R2 + 2), y = Y + Math.sin(a) * (R2 * .5 + 1.5), w = 5.4 + r() * 1.4; g.fillStyle = '#6a6555'; g.beginPath(); g.ellipse(x, y + 1.6, w, 3.7, 0, 0, TAU); g.fill(); g.fillStyle = SETTS[r() * SETTS.length | 0]; g.beginPath(); g.ellipse(x, y - .6, w, 3.4, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,250,230,.28)'; g.beginPath(); g.ellipse(x - 1.2, y - 1.6, w * .55, 1.2, 0, 0, TAU); g.fill(); } }
    if (!LS.bare && !LS.frosty && gone.length) { g.lineCap = 'round'; for (const [x, y, seed] of gone) { const r = rngf(seed + 5); g.strokeStyle = LS.moss || 'rgba(98,122,62,.62)'; g.lineWidth = 1.1; g.beginPath(); for (let i = 0; i < 5; i++) { const a = (i / 4 - .5) * 1.5 + (r() - .5) * .3, h = 5 + r() * 6; g.moveTo(x + a * 3, y); g.quadraticCurveTo(x + a * 4, y - h * .6, x + a * 8, y - h); } g.stroke(); } }      // tufts where a stone is gone
    // trodden lighter toward the middle, damp along the walls
    if (worn) g.clip(laid); const [X, Y] = P(cx, cy), gr = g.createRadialGradient(0, 0, R * 14, 0, 0, R * 100); gr.addColorStop(0, 'rgba(255,240,205,.16)'); gr.addColorStop(.5, 'rgba(255,240,205,.04)'); gr.addColorStop(1, 'rgba(62,72,56,.20)'); g.translate(X, Y); g.scale(1, .5); g.fillStyle = gr; g.fillRect(-4000, -8000, 8000, 16000); g.restore();
  }
  // Tufts, stones and flower drifts: placed by noise, coloured from the ground they stand in.
  const FLOWERS = [['#ffffff', '#f2c94a'], ['#f6d24b', '#e09a24'], ['#8fa8e8', '#5c74c4'], ['#e79ac0', '#b75a8a'], ['#f3efe0', '#c9b98a']];
  // A small stone, painted straight into the ground (a stored picture of each, in every size and colour, made hundreds of canvases). It has the colour of the ground, a shade paler.
  // What a bare land has that is larger than a pebble: flat marks some tiles wide, far apart, never on a path, a yard or a shore. They lie on a grid of their own over the
  // whole zone, so two pieces of ground that share one draw the same. Nothing here blocks a step.
  const C = Math.cos, S = Math.sin, MARKS = {
    // Black sand struck by lightning: a scorched ring, a pool of glass, and the roots of the strike as raised glass veins.
    strike(g, P, x, y, R, r, free) {
      const [X, Y] = P(x, y), U = 62;
      for (let i = 0; i < 7; i++) { const a = r() * TAU, z = r() * R * .42, [bx, by] = P(x + C(a) * z, y + S(a) * z), w = R * U * (.42 + r() * .34), q = g.createRadialGradient(0, 0, 0, 0, 0, w); q.addColorStop(0, 'rgba(5,7,16,.26)'); q.addColorStop(.6, 'rgba(5,7,16,.12)'); q.addColorStop(1, 'rgba(5,7,16,0)'); g.save(); g.translate(bx, by); g.scale(1, .5); g.fillStyle = q; g.fillRect(-w, -w, w * 2, w * 2); g.restore(); }
      const veins = [], grow = (px, py, a, w, left) => { const L = [[px, py]]; let wide = w; while (left > 0 && wide > .5) { a += (r() - .5) * 1.15; const st = .16 + r() * .26; px += C(a) * st; py += S(a) * st; left -= st; if (!free(px, py)) break; L.push([px, py]); if (r() < .24 && wide > 1.2) grow(px, py, a + (r() < .5 ? -1 : 1) * (.5 + r() * .7), wide * .62, left * .6); wide *= .93; } if (L.length > 2) veins.push([L.map(p => P(p[0], p[1])), w]); }, n = 5 + r() * 4 | 0, a0 = r() * TAU;
      for (let i = 0; i < n; i++) grow(x, y, a0 + (i + r() * .7) / n * TAU, 3.2 + r() * 2.2, R * (.55 + r() * .5));
      const lay = (dx, dy, col, m, add) => { g.strokeStyle = col; g.lineCap = g.lineJoin = 'round'; for (const [L, w] of veins) for (let i = 1; i < L.length; i++) { const k = 1 - (i - 1) / L.length * .75, a = L[i - 1], b = L[i], c = L[i + 1] || b, u = i > 1 ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : a, v = L[i + 1] ? [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2] : b; g.lineWidth = Math.max(.5, w * k * m + add); g.beginPath(); g.moveTo(u[0] + dx, u[1] + dy); g.quadraticCurveTo(b[0] + dx, b[1] + dy, v[0] + dx, v[1] + dy); g.stroke(); } };
      lay(1.6, 2, 'rgba(3,5,12,.62)', 1.1, 1.6); lay(0, 0, '#3f6474', 1, .4); lay(-.3, -.5, '#7fb0bd', .62, 0); lay(-.6, -1, 'rgba(226,248,252,.85)', .24, 0);
      const pool = (k, dx, dy) => { g.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU, z = R * .17 * k * (1 + .30 * Math.sin(a * 3 + a0) + .16 * Math.sin(a * 5 + a0 * 2)), [px, py] = P(x + C(a) * z, y + S(a) * z); i ? g.lineTo(px + dx, py + dy) : g.moveTo(px + dx, py + dy); } g.closePath(); };
      pool(1.22, 1.5, 2); g.fillStyle = 'rgba(3,5,12,.6)'; g.fill(); pool(1.1, 0, 0); g.fillStyle = '#6f9caa'; g.fill(); pool(.94, .6, .8); const w = R * U * .17, q = g.createLinearGradient(X - w, Y - w * .5, X + w, Y + w * .5); q.addColorStop(0, '#9fd0da'); q.addColorStop(.35, '#2f5466'); q.addColorStop(.62, '#16283a'); q.addColorStop(1, '#4b7f90'); g.fillStyle = q; g.fill();
      g.strokeStyle = 'rgba(236,252,255,.8)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(X - w * .22, Y - w * .14, w * .42, w * .15, -.25, 3.3, 5.3); g.stroke();
      for (let i = 0; i < 9; i++) { const a = r() * TAU, z = R * (.25 + r() * .7), bx = x + C(a) * z, by = y + S(a) * z; if (!free(bx, by)) continue; const [px, py] = P(bx, by), w = 1.4 + r() * 2.6; g.fillStyle = 'rgba(3,5,12,.5)'; g.beginPath(); g.ellipse(px + 1, py + 1, w * 1.2, w * .7, 0, 0, TAU); g.fill(); g.fillStyle = '#6d9dab'; g.beginPath(); g.ellipse(px, py, w, w * .66, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(236,252,255,.85)'; g.beginPath(); g.ellipse(px - w * .3, py - w * .2, w * .3, w * .2, 0, 0, TAU); g.fill(); }
    },
    // A sheet of mirror broken by one blow: long splinters round the place it was hit, each holding another piece of the sky, the outer ones sunk and thrown wide.
    mirror(g, P, x, y, R, r, free) {
      const n = 8 + r() * 4 | 0, rings = [.10, .34, .66, 1], A = Array.from({ length: n }, (_, i) => (i + r() * .62) / n * TAU), Z = A.map(() => rings.map((z, i) => z * (i ? .80 + r() * .42 : 1))), SKY = [['#a9d8ea', '#e8f6fb'], ['#d9a9d4', '#f7e2f2'], ['#f0c79c', '#fdf0dc'], ['#a7a2df', '#dedcf8'], ['#b4e0d0', '#effaf4'], ['#8fb4dc', '#dcecfa']], flat = r() * 6;
      const at = (i, k) => { const a = A[i % n] + (i >= n ? TAU : 0), z = Z[i % n][k] * R; return [x + C(a) * z, y + S(a) * z]; };
      const Q = []; for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { const v = r(), t = r(), m = r(); if (v < [.04, .12, .34][k]) continue; let q = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)]; if (m < .4) q = t < .5 ? [q[0], q[2], q[3]] : [q[0], q[1], q[2]]; const mx = q.reduce((p, c) => p + c[0], 0) / q.length, my = q.reduce((p, c) => p + c[1], 0) / q.length, out = k === 2 ? .10 + t * .34 : k * .05, l = Math.hypot(mx - x, my - y) || 1, dx = (mx - x) / l * out * R * .5, dy = (my - y) / l * out * R * .5, turn = k === 2 ? (t - .5) * .7 : (t - .5) * .05, cs = C(turn), sn = S(turn), sh = .965 - k * .03;
        q = q.map(([a, b]) => { const u = (a - mx) * sh, w = (b - my) * sh; return [mx + dx + u * cs - w * sn, my + dy + u * sn + w * cs]; }); if (q.every(p => free(p[0], p[1]))) Q.push([q.map(p => P(p[0], p[1])), (flat + v * 2.4 + k * .8) % 6 | 0, m, k]); }
      const path = (q, dx, dy) => { g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0] + dx, p[1] + dy) : g.moveTo(p[0] + dx, p[1] + dy)); g.closePath(); };
      Q.sort((a, b) => a[0][0][1] - b[0][0][1]); for (const [q, c, m, k] of Q) { path(q, 2, 3); g.fillStyle = 'rgba(52,28,44,.30)'; g.fill(); path(q, .4, 1.6); g.fillStyle = '#6d5f7c'; g.fill(); const xs = q.map(p => p[0]), ys = q.map(p => p[1]), l = Math.min(...xs), t = Math.min(...ys), e = Math.max(...xs), b = Math.max(...ys), f = g.createLinearGradient(l, t, e, b), z = .25 + m * .4; f.addColorStop(0, SKY[c][0]); f.addColorStop(z, SKY[c][1]); f.addColorStop(Math.min(.99, z + .06), SKY[c][0]); f.addColorStop(1, SKY[(c + 1) % 6][0]); path(q, 0, 0); g.globalAlpha = k === 2 ? .80 : .92; g.fillStyle = f; g.fill(); g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,.78)'; g.lineWidth = .9; g.stroke(); }
    },
  };
  const markArt = new Map();
  function marks(g, G, E, F, kindAt) {
    const now = performance.now(), drop = k => { Flora.free(markArt.get(k).c); markArt.delete(k); }; for (const [k, p] of markArt) if (now - p.at > 4000) drop(k);      // (kept only while the pieces of ground round it are being painted)
    const draw = MARKS[F.LAND.marks]; if (!draw || E.fringe) return; const { map, MAP, CH, TW, TH } = E, P = (x, y) => [(x - y) * TW / 2 - G.ox, (x + y) * TH / 2 - G.oy], N = 12, reach = 6, sea = E.shoreline, x1 = Math.min(MAP, G.x0 + CH), y1 = Math.min(MAP, G.y0 + CH);
    const free = (x, y) => { const a = Math.floor(x), b = Math.floor(y); return kindAt(a, b) >= 0 && !map.dirt[b * MAP + a] && !E.paved(a, b) && !(sea?.any && sdAt(sea, x, y) < .5); };
    g.save(); g.globalCompositeOperation = 'source-atop'; g.imageSmoothingEnabled = true;      // (only onto the ground just laid, taking its soft edge: with a clip, shadow, side and face each left half their edge and a dotted line crossed every mark)
    for (let j = Math.floor((G.y0 - reach) / N); j * N < y1 + reach; j++) for (let i = Math.floor((G.x0 - reach) / N); i * N < x1 + reach; i++) {
      const r = rngf((i + 40) * 7919 + (j + 40) * 104729 + 3), gone = r(), x = (i + .12 + r() * .76) * N, y = (j + .12 + r() * .76) * N, big = r(), R = big > .82 ? 3.4 + r() * 1.3 : big > .45 ? 1.8 + r() * .9 : .8 + r() * .5;
      if (gone < .24 || x + R * 1.5 < G.x0 || x - R * 1.5 > x1 || y + R * 1.5 < G.y0 || y - R * 1.5 > y1) continue; if (![[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, -.5]].every(([a, b]) => free(x + a * R, y + b * R))) continue;
      const k = F.LAND.marks + i + ',' + j + '@' + E.scale; let p = markArt.get(k);      // painted once, for the up to four pieces of ground it lies on: hundreds of strokes kept in each cost too much memory
      if (!p) { const Z = E.scale || 1, far = F.LAND.marks === 'strike' ? 1.12 : 1.45, w = Math.ceil(R * far * TW * .7072 / 8 + 1) * 16, h = Math.ceil(R * far * TH * .7072 / 8 + 1) * 16, X = Math.round((x - y) * TW / 16) * 8 - w / 2, Y = Math.round((x + y) * TH / 16) * 8 - h / 2, [c, q] = Flora.canvas(w, h, Z); draw(q, (a, b) => [(a - b) * TW / 2 - X, (a + b) * TH / 2 - Y], x, y, R, r, free); Flora.settle(c); markArt.set(k, p = { c, X, Y, w, h }); if (markArt.size > 4) drop(markArt.keys().next().value); }
      else { markArt.delete(k); markArt.set(k, p); }
      p.at = now; g.drawImage(p.c, p.X - G.ox, p.Y - G.oy, p.w, p.h);
    }
    g.restore();
  }
  function pebble(g, x, y, s, v, c) {
    const r = rngf(v * 99991 | 0), Y = (c[0] + c[1] + c[2]) / 3, tone = (k, q) => css([0, 1, 2].map(a => clamp((c[a] * .6 + Y * .4) * k + q, 0, 255))), n = 7, P = [], H = s * (.80 + r() * .45), W = s * (1.05 + r() * .35), path = pts => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); };
    g.fillStyle = 'rgba(14,18,22,.28)'; g.beginPath(); g.ellipse(x + s * .55, y + s * .22, s * 1.5, s * .55, 0, 0, TAU); g.fill();
    for (let i = 0; i < n; i++) { const a = Math.PI * (1 + i / (n - 1)), k = .86 + r() * .28; P.push([x + Math.cos(a) * W * k, y + Math.sin(a) * H * k]); } P.push([x + W * .55, y + s * .34], [x - W * .5, y + s * .32]);
    const top = [x - W * .08 + r() * W * .2, y - H * (.42 + r() * .16)], mid = P[n >> 1]; g.fillStyle = tone(.64, 2); path(P.map(([a, b]) => [x + (a - x) * 1.10, y + (b - y) * 1.10 + .3])); g.fillStyle = tone(.86, 8); path(P); g.fillStyle = tone(1.24, 26); path([P[1], P[2], mid, top]); g.fillStyle = tone(1.05, 16); path([P[0], P[1], top, [x - W * .3, y + s * .2]]); g.fillStyle = tone(.70, 4); path([top, P[n - 2], P[n - 1], [x + W * .55, y + s * .34], [x + W * .1, y + s * .3]]);
  }
  function* plant(g, G, E, F) {
    const { map, MAP, CH, TW, TH } = E, tufts = [[], [], [], []], tall = [], wrack = [], blossoms = [], stones = [], lumps = [], leaves = [];
    const kindAt = (x, y) => x < 0 || y < 0 || x >= MAP || y >= MAP || map.floor && !map.floor[y * MAP + x] ? -1 : E.cls ? E.cls(x, y) : map.gk ? map.gk[y * MAP + x] : 0;
    marks(g, G, E, F, kindAt); yield;
    for (let ty = 0; ty < CH; ty++) for (let tx = 0; tx < CH; tx++) {
      if (!tx && ty % 3 === 2) yield;
      const x = G.x0 + tx, y = G.y0 + ty; if (x >= MAP || y >= MAP || map.floor && !map.floor[y * MAP + x] && !E.fringe || E.fringe && map.floor[y * MAP + x] || E.paved(x, y)) continue; const cls = F.LAND.kinds[E.cls ? E.cls(x, y) : map.gk ? map.gk[y * MAP + x] : 0] || 0, r = rngf(x * 7919 + y * 104729);
      for (const q of E.litter(x, y)) for (let i = 0; i < 9; i++) { const a = r() * TAU, z = Math.sqrt(r()) * 1.9, wx = q.x + .5 + Math.cos(a) * z, wy = q.y + Math.sin(a) * z; if (Math.floor(wx) !== x || Math.floor(wy) !== y) continue; leaves.push([(wx - wy) * TW / 2 - G.ox, (wx + wy) * TH / 2 - G.oy, r() * 3, q.pal[r() * q.pal.length | 0], 2 + r() * 1.6]); }
      if (cls === 4 && F.LAND.blossoms) for (let i = 0; i < 3; i++) { const wx = x + r(), wy = y + r(); leaves.push([(wx - wy) * TW / 2 - G.ox, (wx + wy) * TH / 2 - G.oy, r() * 3, ['#7d6a3a', '#5d5230', '#94803f', '#4c6a34'][r() * 4 | 0], 1.7 + r() * 1.5]); }
      if (cls === 2) { for (let m = Math.ceil(y * 2 - .25); (m + .25) / 2 < y + 1; m++) for (let i = 0; i < 5; i++) { const wx = x + (i + r()) / 5, wy = (m + .25) / 2 + (r() - .5) * .05, px = (wx - wy) * TW / 2 - G.ox, py = (wx + wy) * TH / 2 - G.oy; if (r() < .30 + noise(wx * .12, wy * .12) * .8) tufts[0].push([px, py, 4.5 + r() * 4, [104 + r() * 24, 148 + r() * 20, 66], r()]); else if (r() < .4) stones.push([px + r() * 9, py + 5, 1 + r() * 1.8, .7]); } }      // young crop in rows along the ridges
      { const sea = E.shoreline.any ? sdAt(E.shoreline, x + .5, y + .5) : 12, coast = sea > -.2 && sea < 3 && !pondAt(E.shoreline, x + .5, y + .5); if (coast || cls === 1) for (let i = 0; i < 16; i++) {
        const wx = x + r(), wy = y + r(), px = (wx - wy) * TW / 2 - G.ox, py = (wx + wy) * TH / 2 - G.oy, k = r(), o = (clamp(py / F.Q | 0, 0, F.h - 1) * F.w + clamp(px / F.Q | 0, 0, F.w - 1)), s = F.info[o * 2 + 1], pw = F.info[o * 2]; if (pw > .34) continue; const stand = noise(wx * .22 + 70, wy * .22 + 9);
        if (coast && Math.abs(s - .74 - (noise(wx * .5, wy * .5 + 40) - .5) * .5) < .07) { if (k < .75) wrack.push([px, py, r() * TAU, 2.5 + r() * 5, r()]); }
        else if (s > .95 && stand > (cls === 1 ? .655 : .50) && k < .55 && (cls === 1 || s < 2.1)) tall.push([px, py, 11 + r() * 11, [150 + k * 40, 158 + k * 36, 92], r(), 1]); } }
      // At the border of two grounds each is strewn over the line: tufts of the one grass standing in the other, stones rolled out of the gravel.
      const own = kindAt(x, y); if (own >= 0) { let edge = false; for (let dy = -1; dy <= 1 && !edge; dy++) for (let dx = -1; dx <= 1; dx++) { const k = kindAt(x + dx, y + dy); if (k >= 0 && k !== own) { edge = true; break; } }
        if (edge) for (let i = 0, many = E.land?.frosty ? 7 : 30; i < many; i++) { const wx = x + r(), wy = y + r(), a = r() * TAU, z = .25 + r() * r() * 1.25, qx = wx + Math.cos(a) * z, qy = wy + Math.sin(a) * z, there = kindAt(Math.floor(qx), Math.floor(qy)), k = r(), size = r(); if (there < 0 || E.paved(Math.floor(qx), Math.floor(qy))) continue; const px = (wx - wy) * TW / 2 - G.ox, py = (wx + wy) * TH / 2 - G.oy, sx = (qx - qy) * TW / 2 - G.ox, sy = (qx + qy) * TH / 2 - G.oy, at = (X, Y) => clamp(Y / F.Q | 0, 0, F.h - 1) * F.w + clamp(X / F.Q | 0, 0, F.w - 1), q = at(px, py), o = at(sx, sy); if (F.info[q * 2] > .40 || F.info[q * 2 + 1] < .4 || F.info[o * 2] > .30 || F.info[o * 2 + 1] < .5 || !F.D[o * 4 + 3] || sx < 0 || sy < 0 || sx >= G.w || sy >= G.h) continue;
          const c = [F.D[o * 4], F.D[o * 4 + 1], F.D[o * 4 + 2]], t = F.LAND.kinds[there] || 0; if (F.LAND.bare || t > 6 || t === 1 || t === 2) { if (k < .34) stones.push([px, py, 1.4 + size * size * 4, size, c]); } else if (t === 6) { if (k < .5) stones.push([px, py, 1.6 + size * size * 5, k * 2, c]); } else tufts[k < .5 ? 0 : 1].push([px, py, 5 + size * 6, c, k]); } }
      // Nothing lies evenly strewn: stones gather in heaps with rubble round them, dry grass grows in their lee, and there is open ground between.
      if (own >= 0 && (F.LAND.bare || F.LAND.own || F.LAND.frosty || cls === 6 || cls === 9)) { const q = rngf(x * 5381 + y * 33331 + 9); if (q() < .055 && noise(x * .021 + 50, y * .021 + 8) > .47) { const n = 5 + q() * 9 | 0, big = 5 + q() * 9, cx = x + q(), cy = y + q(), a0 = q() * TAU, at = (wx, wy) => { const px = (wx - wy) * TW / 2 - G.ox, py = (wx + wy) * TH / 2 - G.oy, i = clamp(py / F.Q | 0, 0, F.h - 1) * F.w + clamp(px / F.Q | 0, 0, F.w - 1); return [px, py, i]; };
        for (let i = 0; i < n; i++) { const a = a0 + i * 2.4 + q(), z = i ? .10 + Math.sqrt(q()) * (.35 + i * .06) : 0, [px, py, o] = at(cx + Math.cos(a) * z, cy + Math.sin(a) * z), s = i ? 1.5 + q() * q() * big * .7 : big * .62; if (F.info[o * 2] > .3 || F.info[o * 2 + 1] < .6 || !F.D[o * 4 + 3]) continue; const c = [F.D[o * 4], F.D[o * 4 + 1], F.D[o * 4 + 2]]; if (s > 2.3 && window.Flora) lumps.push([px, py, Math.max(2.6, s), q(), c]); else if (s > 9) stones.push([px, py, s, q(), c]); if (!F.LAND.bare && cls < 7 && q() < .5) tufts[1].push([px + 4 + q() * 6, py + 2, 7 + q() * 7, [Math.min(235, c[0] * 1.12 + 14), Math.min(235, c[1] * 1.10 + 12), c[2] * .84], q()]); } } }
      const lush = noise(x * .21 + 4, y * .21), n = F.LAND.bare || cls === 1 || cls > 6 ? 0 : cls === 2 ? 0 : cls === 6 ? 2 : 2 + lush * lush * 12;
      for (let i = 0; i < n + 9; i++) {
        const wx = x + r(), wy = y + r(), px = (wx - wy) * TW / 2 - G.ox, py = (wx + wy) * TH / 2 - G.oy, q = (clamp(py / F.Q | 0, 0, F.h - 1) * F.w + clamp(px / F.Q | 0, 0, F.w - 1)), pw = F.info[q * 2], s = F.info[q * 2 + 1], k = r(), o = q * 4, c = [F.D[o], F.D[o + 1], F.D[o + 2]];
        if (F.D[o + 3] < (E.fringe ? 90 + k * 150 : 1)) continue;
        const wetEdge = s > .14 && s < .75, verge = pw > .36 && pw < .50 || wetEdge;
        if (F.LAND.bare || cls > 6) { if (k < (cls === 8 || cls === 7 ? .012 : cls === 9 ? .03 : .10) * (.05 + 3.1 * smooth(.50, .72, noise(wx * PATCH + 33, wy * PATCH + 5)))) stones.push([px, py, 1.6 + r() * r() * 6, r(), c]); continue; }
        if (i >= n && !verge) { if (pw > .55 && k < .30 && s > .5) stones.push([px, py, 1.4 + r() * 2.6, r(), F.LAND.marks ? c : undefined]); continue; }
        if (pw > .50 || s < .30 || cls === 1) { if (cls === 1 && s > .5 && k < .05) stones.push([px, py, 1.2 + r() * 2.4, r(), F.LAND.marks ? c : undefined]); continue; }
        if (c[0] > 176 && c[2] > 112 && cls !== 1 && k < .85) continue;      // bare sand between turf and tide
        const size = (verge ? 8 : 4 + lush * 6) * (.7 + r() * .6); tufts[k < .55 ? 0 : 1].push([px, py, size, c, r()]);
        if (!verge && pw < .30 && cls !== 2 && cls !== 6 && s > .6) { const stand = noise(wx * .15 + 60, wy * .15 + 13); if (!F.LAND.mown && stand > (F.LAND.own ? .64 : .575) && k < (stand - .56) * 5) { tall.push([px, py, 10 + r() * 9 + (stand - .57) * 40, c, r(), 0]); continue; } }
        if (F.LAND.blossoms && !verge && cls !== 2 && cls !== 6) { const bloom = noise(wx * .11 + 20, wy * .11 + 7); if (bloom > .60 && r() < (bloom - .58) * 3.4) blossoms.push([px + (r() - .5) * 10, py, size, Math.floor(noise(wx * .045 + 31, wy * .045) * 9.99) % 5, r()]); }
      }
    }
    yield; if (E.shoreline.ponds && !F.LAND.frosty && !F.LAND.bare) for (let ty = 0; ty < CH; ty++) for (let tx = 0; tx < CH; tx++) {      // long grass leaning over the lip, stones in the mud under it
      const x = G.x0 + tx, y = G.y0 + ty; if (x >= MAP || y >= MAP) continue; const s0 = sdAt(E.shoreline, x + .5, y + .5); if (Math.abs(s0) > 1.4 || !pondAt(E.shoreline, x + .5, y + .5)) continue; const r = rngf(x * 5077 + y * 90001 + 5);
      for (let i = 0; i < 44; i++) { const wx = x + r(), wy = y + r(), e = sdAt(E.shoreline, wx, wy) - lipAt(wx, wy), px = (wx - wy) * TW / 2 - G.ox, py = (wx + wy) * TH / 2 - G.oy, k = r(), q = (clamp((py - 9) / F.Q | 0, 0, F.h - 1) * F.w + clamp(px / F.Q | 0, 0, F.w - 1)) * 4;
        if (e > -.03 && e < .15 && k < .34 + noise(wx * .5, wy * .5) * .7 && F.D[q + 3]) tufts[1].push([px, py + 1, 8 + r() * 8, [84 + k * 26, 124 + k * 22, 56], r()]); else if (e > -.36 && e < -.06 && k < .05) stones.push([px, py, 2.4 + r() * r() * 7, r()]); }
    }
    yield; tufts[0].sort((a, b) => a[1] - b[1]); tufts[1].sort((a, b) => a[1] - b[1]);
    for (const [px, py, w, k, own] of stones) { g.fillStyle = own ? 'rgba(10,8,12,.34)' : 'rgba(58,40,26,.32)'; g.beginPath(); g.ellipse(px + 1, py + w * .35, w * 1.15, w * .55, 0, 0, TAU); g.fill(); g.fillStyle = own ? css(shade(own, k < .5 ? 1.34 : .78)) : k < .5 ? '#a99c86' : '#8f836f'; g.beginPath(); g.ellipse(px, py, w, w * .62, k * 3, 0, TAU); g.fill(); g.fillStyle = own ? 'rgba(255,236,214,.20)' : 'rgba(255,248,226,.5)'; g.beginPath(); g.ellipse(px - w * .25, py - w * .22, w * .5, w * .22, 0, 0, TAU); g.fill(); }
    if (lumps.length) { lumps.sort((p, q) => p[1] - q[1]); for (const [px, py, s, v, c] of lumps) pebble(g, px, py, s, v, c); }
    let count = 0; for (const [px, py, h, c, k] of tufts[0].concat(tufts[1])) {
      if (++count % 90 === 0) yield;
      const r = rngf(px * 91 + py * 57 | 0), n = 3 + (k * 4 | 0), fan = h * (.22 + r() * .25), B = []; for (let i = 0; i < n; i++) { const a = (i + r()) / n * 2 - 1; B.push([px + a * 2.1, h * (1.05 - Math.abs(a) * .45) * (.7 + r() * .5), a * fan + (r() - .3) * 2.2, r()]); }
      g.fillStyle = css(shade(c, .70 + .19 * smooth(130, 215, c[0] * .3 + c[1] * .59 + c[2] * .11))); g.beginPath(); for (const q of B) if (q[3] < .55) blade(g, q[0], py + 1, q[1], q[2]); g.fill();
      g.fillStyle = css([Math.min(255, c[0] * 1.16 + 6), Math.min(255, c[1] * 1.13 + 6), c[2] * 1.02]); g.beginPath(); for (const q of B) if (q[3] >= .55) blade(g, q[0], py + 1, q[1] * .92, q[2]); g.fill();
    }
    for (const [px, py, a, z, k] of wrack) { if (k < .12) { g.fillStyle = 'rgba(90,70,40,.35)'; g.beginPath(); g.ellipse(px + 1, py + 1, 2.6, 1.6, a, 0, TAU); g.fill(); g.fillStyle = k < .06 ? '#f6efe0' : '#e8c3ac'; g.beginPath(); g.ellipse(px, py, 2.4, 1.6, a, 0, TAU); g.fill(); continue; } g.strokeStyle = k < .6 ? 'rgba(66,58,34,.72)' : 'rgba(92,96,48,.66)'; g.lineWidth = .9 + k * 1.1; g.beginPath(); g.moveTo(px - Math.cos(a) * z, py - Math.sin(a) * z * .5); g.quadraticCurveTo(px + Math.sin(a) * z * .7, py - Math.cos(a) * z * .4, px + Math.cos(a) * z, py + Math.sin(a) * z * .5); g.stroke(); }
    // The second and third height of the meadow: tussocks with pale tips, some in seed; marram on the dunes.
    yield; tall.sort((a, b) => a[1] - b[1]); for (const [px, py, h, c, k, marram] of tall) {
      if (++count % 40 === 0) yield; const r = rngf(px * 77 + py * 131 | 0), n = 9 + (k * 7 | 0), B = []; for (let i = 0; i < n; i++) { const a = (i + r()) / n * 2 - 1; B.push([px + a * 4.2, h * (1.1 - Math.abs(a) * .5) * (.62 + r() * .5), a * h * (.42 + r() * .25) + (r() - .25) * 3, r()]); }
      g.fillStyle = 'rgba(30,50,26,.22)'; g.beginPath(); g.ellipse(px + 3, py + 1, h * .52, h * .19, 0, 0, TAU); g.fill();
      for (const [lo, hi, m] of [[0, .4, [.62, .68, .72]], [.4, .75, [.98, .99, .92]], [.75, 1.01, marram ? [1.18, 1.16, 1.12] : F.LAND.own ? [1.22, 1.28, 1.18] : [1.42, 1.20, 1.06]]]) { g.fillStyle = css(c.map((v, i) => Math.min(255, v * m[i]))); g.beginPath(); for (const q of B) if (q[3] >= lo && q[3] < hi) blade(g, q[0], py + 1, q[1], q[2]); g.fill(); }
      if (!marram && k > .45) for (let i = 0; i < 3; i++) { const x = px + (r() - .5) * 6, y = py - h * (1.15 + r() * .35), l = (r() - .3) * 7; g.strokeStyle = F.LAND.own ? css(shade(c, 1.5)) : 'rgba(176,164,98,.9)'; g.lineWidth = .9; g.beginPath(); g.moveTo(x, py); g.quadraticCurveTo(x, y + h * .4, x + l, y); g.stroke(); g.fillStyle = F.LAND.own ? (r() < .3 ? '#bdf0b4' : css(shade(c, 1.9))) : r() < .5 ? '#cdb878' : '#b39a5e'; g.beginPath(); g.ellipse(x + l, y, 1.2, 3.1, l * .05, 0, TAU); g.fill(); }
    }
    yield; for (const [px, py, a, col, z] of leaves) { if (F.info[(clamp(py / F.Q | 0, 0, F.h - 1) * F.w + clamp(px / F.Q | 0, 0, F.w - 1)) * 2 + 1] < .32) continue; g.fillStyle = 'rgba(24,36,20,.28)'; g.beginPath(); g.ellipse(px + .8, py + .9, z, z * .5, a, 0, TAU); g.fill(); g.fillStyle = col; g.beginPath(); Flora.leafAt(g, px, py, z * 2.1, a); g.fill(); }
    for (const [px, py, h, kind, k] of blossoms) { const [a, b] = FLOWERS[kind], y = py - h * .8; g.strokeStyle = 'rgba(58,96,42,.9)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px, py); g.lineTo(px + 1, y); g.stroke(); g.fillStyle = 'rgba(40,60,30,.35)'; g.beginPath(); g.ellipse(px + 1.6, y + 1.3, 2.7, 1.9, 0, 0, TAU); g.fill(); g.fillStyle = a; g.beginPath(); for (let p = 0; p < 5; p++) { const t = p / 5 * TAU + k; g.moveTo(px + 1 + Math.cos(t) * 1.7 + 1.2, y + Math.sin(t) * 1.2); g.arc(px + 1 + Math.cos(t) * 1.7, y + Math.sin(t) * 1.2, 1.2, 0, TAU); } g.fill(); g.fillStyle = b; g.beginPath(); g.arc(px + 1, y, .95, 0, TAU); g.fill(); }
  }
  function blade(g, x, y, h, lean) { g.moveTo(x - .8, y); g.quadraticCurveTo(x - .3 + lean * .2, y - h * .6, x + lean, y - h); g.quadraticCurveTo(x + .9 + lean * .2, y - h * .5, x + .9, y); }

  // Reeds in the shallows and lily pads off them, in stands with open bank between, clear of the marked fishing spots.
  const greens = new WeakMap();
  function waterside(S, spots) {
    let w = greens.get(S); if (w) return w; w = { reeds: [], pads: [], stones: [] }; if (S.ponds) for (let j = 2; j < S.n - 2; j++) for (let i = 2; i < S.n - 2; i++) {
      if (!S.pond[j * S.n + i]) continue; const d0 = S.sd[j * S.n + i] * .001; if (d0 > .3 || d0 < -2.6) continue; const r = rngf(i * 7331 + j * 1777), x = (i + r()) / SD, y = (j + r()) / SD, d = sdAt(S, x, y); if (spots?.some(p => Math.hypot(p.x - x, p.y - y) < 3 || p.shore && Math.hypot(p.shore.x - x, p.shore.y - y) < 2.6)) continue;
      if (d < .02 && d > -.34) { const heap = noise(x * .31 + 90, y * .31 + 17); if (heap > .50 && r() < (heap - .47) * 3.2) w.stones.push({ x, y, v: r() * 8 | 0, size: [6, 7, 9, 12, 16][Math.min(4, r() * r() * 7 | 0)], flip: r() < .5 }); }      // stones the water has washed bare, in heaps along the edge
      if (S.bald) continue; const stand = noise(x * .24 + 40, y * .24 + 3); if (d < .04 && d > -.85 + (.62 - stand) * 2 && stand > .545 && r() < .62) w.reeds.push({ x, y, v: r() * 8 | 0, flip: r() < .5 });
      else if (d < -.5 && d > -2.6) for (let e = 0; e < 2; e++) { const X = x + (r() - .5) * .5, Y = y + (r() - .5) * .5, z = noise(X * .19 + 11, Y * .19 + 60); if (z > .60 && r() < (z - .57) * 9) w.pads.push({ x: X, y: Y, r: 5.5 + r() * 7.5, a: r() * TAU, k: r(), n: r() < .11 }); } }
    greens.set(S, w); return w;
  }
  // A stone standing in the shallows: its foot is under water, with a dark wet band and a thin bright ring where the water touches it.
  const PALS = new WeakMap(); function drawShoreStone(g, o, sx, sy, land, t) {
    let own = PALS.get(land); if (!own) { const b = land.bank || [120, 116, 104], m = (k, q) => '#' + b.map(v => Math.max(0, Math.min(255, Math.round((v * .55 + (b[0] + b[1] + b[2]) / 3 * .45) * k + q))).toString(16).padStart(2, '0')).join(''); PALS.set(land, own = { id: 'shore' + b, pal: [m(.36, 4), m(.58, 8), m(.80, 14), m(1.02, 26), m(1.18, 44)] }); }
    const p = Flora.stone(o.size, o.v, own), W = o.size, cut = W * .30, lap = Math.sin(t * 1.3 + o.x * 5) * .5;
    g.save(); g.translate(sx, sy); if (o.flip) g.scale(-1, 1); g.fillStyle = 'rgba(8,26,34,.34)'; g.beginPath(); g.ellipse(W * .25, cut * .8, W * 1.45, W * .55, 0, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.rect(-W * 2, -W * 3, W * 4, W * 3); g.ellipse(0, 0, W * 1.25, cut + lap, 0, 0, Math.PI); g.clip(); g.drawImage(p.c, p.x, p.y, p.w, p.h); const wet = g.createLinearGradient(0, -W * .22, 0, cut); wet.addColorStop(0, 'rgba(10,24,30,0)'); wet.addColorStop(.6, 'rgba(10,24,30,.42)'); g.globalCompositeOperation = 'source-atop'; g.restore();
    g.strokeStyle = 'rgba(214,236,238,.40)'; g.lineWidth = 1; g.beginPath(); g.ellipse(0, 0, W * 1.22, cut + lap + .8, 0, .15, Math.PI - .15); g.stroke(); g.restore();
  }
  function drawPads(g, S, spots, w2s, VW, VH, t, still) {
    for (const p of waterside(S, spots).pads) { const [sx, sy0] = w2s(p.x, p.y); if (sx < -20 || sy0 < -20 || sx > VW + 20 || sy0 > VH + 20) continue; const q = still ? 0 : t, sx2 = sx + Math.sin(q * .5 + p.x * 2) * 1.2, sy = sy0 + Math.sin(q * .8 + p.y * 3 + p.x) * .6, rx = p.r, ry = p.r * .46, a = p.a;
      const pad = (dx, dy, col, m) => { g.fillStyle = col; g.beginPath(); g.moveTo(sx2 + dx, sy + dy); g.ellipse(sx2 + dx, sy + dy, rx * m, ry * m, 0, a + .22, a + TAU - .22); g.closePath(); g.fill(); };
      pad(1.6, 2.2, 'rgba(6,30,40,.38)', 1.06); pad(0, .8, '#2f5a34', 1); pad(0, 0, ['#5d8f45', '#6fa04c', '#4f8143'][p.k * 3 | 0], .97); g.strokeStyle = 'rgba(214,232,150,.42)'; g.lineWidth = .8; g.beginPath(); for (let i = 1; i < 6; i++) { const b = a + i / 6 * TAU; g.moveTo(sx2, sy); g.lineTo(sx2 + Math.cos(b) * rx * .82, sy + Math.sin(b) * ry * .82); } g.stroke();
      if (p.n) { for (const [n, r, col, up] of [[8, 5.4, '#d98fb4', 1.5], [8, 4.6, '#f6d3e2', 2.6], [5, 2.8, '#fff4f6', 4]]) { g.fillStyle = col; g.beginPath(); for (let i = 0; i < n; i++) { const b = i / n * TAU + up; const X = sx2 + Math.cos(b) * r * .6, Y = sy - up + Math.sin(b) * r * .34; g.moveTo(X + 2.4, Y); g.ellipse(X, Y, 2.4, 1.3, b * .5, 0, TAU); } g.fill(); } g.fillStyle = '#f0c14c'; g.beginPath(); g.ellipse(sx2, sy - 4.4, 1.5, 1, 0, 0, TAU); g.fill(); } }
  }

  // How much of the living part this machine can carry: 0 all, 1 coarser water, 2 painted water and no clouds, 3 trees stand still too.
  // Judged from the time between frames, two seconds at a time. It only steps down; a new zone gives one step back, twice at most, so a slow
  // machine does not have to find its level again at every border.
  let tier = 0, last = 0, slow = 0, slower = 0, seen = 0, best = 99, since = 0, chances = 2;
  function pace(now) {
    if (tier < 2 && window.Water?.software) tier = 2;      // no graphics chip: do not make the player wait while it finds out
    const d = now - last; last = now; if (d <= 0 || d > 1000) { since = now; seen = slow = slower = 0; best = 99; return tier; }      // (just started, or back from another tab)
    seen++; best = Math.min(best, d); if (d > 26) slow++; if (d > 40) slower++;
    if (now - since < 2000 || seen < 12) return tier;
    const even30 = best > 30 && best < 36, late = even30 ? slower : slow;      // a screen or a browser that gives 30 even frames a second is not slow
    if (late > seen * .65 && tier < 3) tier++;
    since = now; seen = slow = slower = 0; best = 99; return tier;
  }
  function repace() { if (tier && chances > 0) { chances--; tier--; } since = performance.now(); seen = slow = slower = 0; best = 99; }

  window.Landscape = { gone, steps, pace, repace, get tier() { return tier; }, set tier(v) { tier = v; }, look, pave, waterside, drawShoreStone, drawPads, shore, sdAt, pondAt, chunk, noise, noiseTable: table, land, paints: z => !!LANDS[z?.theme]?.whole && !!z.shapeFloor, grounds: z => !!LANDS[z?.theme] && !!z.shapeFloor, of: t => LANDS[t] };
})();
