'use strict';
// Dressed people as 3D figures: a body, a head of hair and every worn piece are small files (assets/folk3d/), painted and joined into one model
// for each look. Drawn in place of a character's sprite when Settings > Video > Character style says so (figures3d.js does the light and the drawing).
(() => {
  const F3 = window.Figures3D; if (!F3) return;
  const { sin, cos, PI, max, min, abs, hypot, round, floor, atan2 } = Math, TAU = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  const DIR = 'assets/folk3d/', SLOTS = ['armor', 'pants', 'gloves', 'shoulders', 'head', 'necklace', 'accessory', 'weapon', 'cloak', 'wings'], ANY = new Set(['pants', 'necklace', 'accessory', 'cloak', 'wings']);
  const PLAIN = { skin: '#f0bd98', hair: '#8c8c8c', iris: '#4a7fb0', pants: '#4a4a55', shirt: '#a79c88', boots: '#5b4030' }, EYES = { mage: '#7a62c8', warrior: '#b87a2a', assassin: '#5a6ec0', priest: '#4a8ad0', hunter: '#3f9a5a' };
  const SHIRT = { warrior: '#565a6e', mage: '#8f8aa8', assassin: '#3b3a48', priest: '#b8ab92', hunter: '#6f6a4c' };      // what shows of the plain clothes under the gear
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), ROLE = ['', 'skin', 'hair', 'iris', 'pants', 'shirt', 'boots'];
  // ---- the files ----------------------------------------------------------------------------------------------------------------------------------
  const files = new Map();
  async function unpack(buf) { const b = new Uint8Array(buf); return b[0] === 31 && b[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buf; }
  function decode(buf, legs) {      // legs: trousers, whose cloth bends at the knee; a skirt or a coat over them hangs free
    const hl = new DataView(buf).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), b = new Uint8Array(buf), { nv, ni } = m; let o = 4 + hl;
    const nums = n => { const lo = b.subarray(o, o + n), hi = b.subarray(o + n, o + 2 * n), r = new Int32Array(n); o += 2 * n; for (let i = 0; i < n; i++) { const z = lo[i] | hi[i] << 8; r[i] = z & 1 ? -(z + 1 >> 1) : z >> 1; } return r; }, bytes = n => { const r = b.subarray(o, o + n); o += n; return r; };
    m.P = new Float32Array(nv * 3); for (let k = 0; k < 3; k++) { const d = nums(nv); let v = 0; for (let i = 0; i < nv; i++) { v += d[i]; m.P[i * 3 + k] = v / 8191 * 4; } }
    m.N = [0, 1, 2].map(() => bytes(nv)); m.C = [0, 1, 2].map(() => bytes(nv)); m.K = bytes(nv); m.A = bytes(nv); m.J = [0, 1, 2, 3].map(() => bytes(nv)); const t = nums(ni); m.I = new Uint32Array(ni); for (let i = 0, l = 0; i < ni; i += 3) { l += t[i]; m.I[i] = l; m.I[i + 1] = l + t[i + 1]; m.I[i + 2] = l + t[i + 2]; } bend(m, legs); return m;
  }
  // Every layer over a knee or an elbow bends by the same rule, or the cloth under a pad comes out through it when the leg is lifted. What lies hidden there keeps a little inside and is never pitch dark.
  function bend(m, legs) {
    const [A, B, W] = m.J, ease = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, P = m.P, top = new Map(), cell = i => { const x = Math.abs(P[i * 3]) - .102, z = P[i * 3 + 2] - .012, y = P[i * 3 + 1]; return y < .33 || y > .57 ? null : [Math.sign(P[i * 3]), Math.round(Math.atan2(x, z) * 2.2), Math.round((y - .45) * 28)]; }, far = i => Math.hypot(Math.abs(P[i * 3]) - .102, P[i * 3 + 2] - .012); let pads = 0;
    if (m.ramps) for (let i = 0; i < m.nv; i++) { const j = A[i], c = j >= 12 && j <= 17 && cell(i); if (!c) continue; const r = far(i), k = c.join(), q = top.get(k); if (!q || r > q[0]) top.set(k, [r, m.C[0][i]]); }
    const under = i => { const c = cell(i), q = c && top.get(c.join()); return q && q[1] !== m.C[0][i] && far(i) < q[0] - .002; }, sunk = m.ramps ? Uint8Array.from({ length: m.nv }, (_, i) => A[i] >= 12 && A[i] <= 17 && under(i) ? 1 : 0) : null;
    for (let i = 0; i < m.nv; i++) {
      const j = A[i], A0 = j, B0 = B[i], leg = j === 12 || j === 13 || j === 15 || j === 16, arm = j === 6 || j === 7 || j === 9 || j === 10; if (!leg && !arm) continue; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], down = leg ? .45 - y : (Math.abs(x) - .318) * .406 - (y - 1.052) * .914; if (Math.abs(down) > .13 || leg && (far(i) > .118 || !legs && Math.max(A0, B0) - Math.min(A0, B0) === 1 && Math.min(A0, B0) % 3 === 0)) continue;
      const low = j === 13 || j === 16 || j === 7 || j === 10 ? j : j + 1; A[i] = low; B[i] = low - 1; W[i] = Math.round(ease(-.075, .075, down) * 255);      // a pad bound to the shin and the foot would tip out like a bucket
      const near = ease(.13, .09, Math.abs(down)), pad = leg && (A0 === 13 || A0 === 16) && B0 !== A0 - 1, dark = m.A[i] < 84, out = (dark || sunk?.[i] ? -.018 : pad ? (m.A[i] < 126 ? -.008 : .005) : leg ? -.006 : 0) * near; for (let k = 0; k < 3; k++) P[i * 3 + k] += (m.N[k][i] << 24 >> 24) / 126 * out; if (dark) m.A[i] = 84 + (m.A[i] >> 2);
      if (pad) pads++;
    }
    m.knees = pads > 12;
    if (m.ramps && !legs) { let n = 0, hem = 9; for (let i = 0; i < m.nv; i++) { const j = A[i], y = P[i * 3 + 1]; if ((j === 12 || j === 13 || j === 15 || j === 16) && y < .60 && P[i * 3 + 2] > .07 && Math.abs(P[i * 3]) < .03) { n++; hem = Math.min(hem, y); } } if (n > 5) { m.hem = hem; for (let i = 0; i < m.nv; i++) { const j = A[i], y = P[i * 3 + 1]; if (y > .95 || y < hem - .03 || y < .56 && far(i) < .1 || j < 12 && B[i] < 12 || j > 17 || B[i] > 17) continue; const q = (Math.atan2(P[i * 3], P[i * 3 + 2]) / (Math.PI / 2) + 4) % 4, k = Math.floor(q) % 4, v = q - Math.floor(q), s = Math.max(0, Math.min(1, k % 2 ? v / .65 : (v - .35) / .65)); A[i] = 22 + k; B[i] = 22 + (k + 1) % 4; W[i] = Math.round((1 - s * s * (3 - 2 * s)) * 255); } } }      // cloth hanging in front between the knees: a skirt
  }
  let asks = 0; const KEEP = 320;      // gear pieces kept opened; the one asked for longest ago goes first (the finished figures have copies of their own)
  function want(name) { let f = files.get(name); if (f) { f.seen = ++asks; return f; } if (files.size >= KEEP) { let old = null, at = asks - 64; for (const [k, q] of files) if (q.state && q.seen < at && !k.startsWith('body_')) { at = q.seen; old = k; } if (old) files.delete(old); } f = { state: 0, seen: ++asks }; files.set(name, f); const v = window.Folk3D.version; fetch(DIR + name + '.bin' + (v ? '?v=' + v : '')).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(unpack).then(b => { f.d = decode(b, /_pants_|^body_/.test(name)); f.state = 1; }).catch(() => { f.state = -1; }); return f; }
  // ---- mounts (mounts/build.mjs): every corner for every step; coat colours of the reborn tints as on the sprites ----------------------------------------
  const steeds = new Map(), TONES = [.5, .78, 1, 1.18];
  function steed(id, tint) {
    const key = 'steed ' + id + ' ' + (tint || 0); if (F3.models.has(key)) return steeds.get(id).d; let s = steeds.get(id); if (!s) { steeds.set(id, s = {}); const v = window.Folk3D.version; fetch('assets/mounts3d/' + id + '.bin' + (v ? '?v=' + v : '')).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(unpack).then(buf => {
      const hl = new DataView(buf).getUint32(0, true), d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), b = new Uint8Array(buf), { nv, ni } = d; let o = 4 + hl; const nums = n => { const lo = b.subarray(o, o + n), hi = b.subarray(o + n, o + 2 * n), r = new Int32Array(n); o += 2 * n; for (let i = 0; i < n; i++) { const z = lo[i] | hi[i] << 8; r[i] = z & 1 ? -(z + 1 >> 1) : z >> 1; } return r; }, bytes = n => { const r = b.subarray(o, o + n); o += n; return r; };
      d.move = []; for (let f = 0; f < d.frames; f++) { const M = new Int16Array(nv * 3), q = d.move[f - 1]; for (let k = 0; k < 3; k++) { const v = nums(nv); let run = 0; for (let i = 0; i < nv; i++) M[i * 3 + k] = q ? q[i * 3 + k] + v[i] : run += v[i]; } d.move.push(M); } d.slot = bytes(nv); d.tone = bytes(nv); d.ao = bytes(nv); d.mat = bytes(nv); const t = nums(ni); d.I = new Uint32Array(ni); for (let i = 0, l = 0; i < ni; i += 3) { l += t[i]; d.I[i] = l; d.I[i + 1] = l + t[i + 1]; d.I[i + 2] = l + t[i + 2]; } s.d = d; }).catch(() => { s.none = true; }); }
    if (s.none) return undefined; const d = s.d; if (!d) return null; const to = tint && window.Rebirth?.tintColor(tint), ramps = d.ramps.map((r, i) => i === d.coat && to ? TONES.map(k => hex(to).map(v => min(255, v * k))) : r.map(hex)), col = new Uint8Array(d.nv * 4); for (let i = 0; i < d.nv; i++) { const r = ramps[d.slot[i]], t = clamp(d.tone[i] / 75, 0, 3), j = min(2, t | 0), f = t - j; for (let k = 0; k < 3; k++) col[i * 4 + k] = lerp(r[j][k], r[j + 1][k], f); col[i * 4 + 3] = d.ao[i]; } F3.addSteed(key, { ...d, col }); return d;
  }
  // ---- joining ------------------------------------------------------------------------------------------------------------------------------------
  // Her build: narrower shoulders and waist, wider hips, slimmer limbs; clothes and armour follow because every corner is moved the same way.
  function her(p, i) { const x = p[i], y = p[i + 1], z = p[i + 2], s = Math.sign(x), a = abs(x); if (y > 1.36) return; const arm = a > .20 ? 1 : 0, sh = clamp((y - 1.02) / .22, 0, 1), waist = Math.exp(-(((y - 1.02) / .10) ** 2)), hip = Math.exp(-(((y - .84) / .10) ** 2)); if (y > .70 && a < .235) p[i] = s * a * (1 - .075 * sh - .115 * waist + .055 * hip); else if (a >= .235 && y > .55) p[i] = s * (a - .0175); if (a < .22 && y > .92) p[i + 2] = z * (1 - .10 * waist) + (z > 0 ? .020 * Math.exp(-(((y - 1.205) / .062) ** 2)) * Math.exp(-(((a - .062) / .060) ** 2)) : 0); }
  // Round each side independently. The softened absolute value gives the
  // centre seam a smooth tangent, so the two highlights stay distinct.
  function chestProfile(x, y, cloth) {
    const h = y - 1.169, t = abs(h) / (h > 0 ? .154 : .118);
    const offset = Math.sqrt(x * x + .014 ** 2) - .074;
    const dx = offset / (offset < 0 ? .092 : .103);
    const r2 = dx * dx + t * t;
    const cap = r2 >= 1 ? 0 : (1 - r2) ** 2 * (1 + 1.40 * r2);
    // Cloth bridges part of the gap and hangs lower towards the waist.
    const across = 1 - ease((abs(x) - .054) / .123);
    const drape = h < 0 ? ease((y - .92) / .249) : 1 - ease(t);
    const bridge = cloth ? .32 + .28 * ease(-h / .118) : .09;
    const spread = .122 * lerp(cap, drape * across, bridge);
    if (!cloth || y > 1.17 || y < .96) return spread;
    // Shallow diagonal folds where the tunic pulls towards each side seam.
    const u = y - .987 - .58 * hypot(x, .015);
    const folds = .007 * sin(100 * u) * ease(u / .035) * (1 - ease((u - .023) / .048));
    return spread + folds * across;
  }
  function fitChest(p, i, out, o, cloth) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    if (z <= 0 || y <= .92 || y >= 1.33 || abs(x) >= .177) return;
    const height = chestProfile(x, y, cloth);
    if (!height) return;
    const front = min(1, z / .09), gain = ease(front);
    p[i + 2] += gain * height;

    // Sample the same profile for the normal so highlights follow the folds.
    const e = .001, scale = gain / (2 * e);
    const dx = scale * (chestProfile(x + e, y, cloth) - chestProfile(x - e, y, cloth));
    const dy = scale * (chestProfile(x, y + e, cloth) - chestProfile(x, y - e, cloth));
    const dz = height * 6 * front * (1 - front) / .09;
    const nz = (out[o + 10] << 24 >> 24) / (1 + dz);
    const nx = (out[o + 8] << 24 >> 24) - dx * nz, ny = (out[o + 9] << 24 >> 24) - dy * nz;
    const k = 126 / (hypot(nx, ny, nz) || 1);
    out[o + 8] = round(nx * k); out[o + 9] = round(ny * k); out[o + 10] = round(nz * k);
  }
  // plain clothes give way a little under what is worn over them
  const IN = { shirt: .012, sleeves: .010, trousers: .012, boots: .005 }, cover = l => { const n = Array(24).fill(0); for (const d of l) for (let i = 0; i < d.nv; i++) n[d.J[0][i]]++; return n.map(v => v > 60); };
  const caped = d => d._cape ??= (() => { const I = []; for (let i = 0; i < d.ni; i += 3) if (![0, 1, 2].every(k => d.J[0][d.I[i + k]] >= 18 && d.J[0][d.I[i + k]] < 22)) I.push(d.I[i], d.I[i + 1], d.I[i + 2]); return I.length === d.ni ? d : { ...d, I: Uint32Array.from(I), ni: I.length }; })();      // armour without its own cape, for under a cloak
  // New gear keeps its own colours; only the corners marked as cloth, lacquer and stones (class byte 200) follow the tint of the item: turned in OKLab, so that no colour comes out darker or paler than another.
  const DYED = 200, lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, gam = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
  function dyer({ hue = 0, saturate = 1, brightness = 1 }, from) {
    const a = (hue - from) * PI / 180, c = cos(a), s = sin(a), up = brightness ** .6, seen = new Map();
    return (r, g, b) => { const key = r << 16 | g << 8 | b; let q = seen.get(key); if (q) return q; const [R, G, B] = [r, g, b].map(v => lin(v / 255)), l = Math.cbrt(.4122214708 * R + .5363325363 * G + .0514459929 * B), m = Math.cbrt(.2119034982 * R + .6806995451 * G + .1073969566 * B), n = Math.cbrt(.0883024619 * R + .2817188376 * G + .6299787005 * B);
      const L = min(1, (.2104542553 * l + .7936177850 * m - .0040720468 * n) * up), x = 1.9779984951 * l - 2.4285922050 * m + .4505937099 * n, y = .0259040371 * l + .7827717662 * m - .8086757660 * n; let k = saturate; for (let i = 0; i < 12; i++, k *= .88) { const A = (x * c - y * s) * k, Q = (x * s + y * c) * k, e = (L + .3963377774 * A + .2158037573 * Q) ** 3, f = (L - .1055613458 * A - .0638541728 * Q) ** 3, h = (L - .0894841775 * A - 1.2914855480 * Q) ** 3; q = [4.0767416621 * e - 3.3077115913 * f + .2309699292 * h, -1.2684380046 * e + 2.6097574011 * f - .3413193965 * h, -.0041960863 * e - .7034186147 * f + 1.7076147010 * h]; if (min(...q) > -.004 && max(...q) < 1.004) break; }
      q = q.map(v => round(clamp(gam(clamp(v, 0, 1)), 0, 1) * 255)); seen.set(key, q); return q; };
  }
  function join(parts, look) {
    let nv = 0, ni = 0; for (const p of parts) { nv += p.d.nv; ni += p.d.ni; } const buf = new ArrayBuffer(8 + nv * 20 + ni * 4), dv = new DataView(buf), out = new Uint8Array(buf); dv.setUint32(0, nv, true); dv.setUint32(4, ni, true); let o = 8, base = 0, q = 8 + nv * 20;
    const mult = ROLE.map(r => { if (!r) return [1, 1, 1]; const a = hex(PLAIN[r]), b = hex(look.colours[r] || PLAIN[r]); return b.map((v, k) => v / a[k]); });
    for (const { d, paint, tint, arm } of parts) { const dye = tint && d.dye !== undefined ? dyer(tint, d.dye) : null;
      // Held objects use the chest bone too. Keep them rigid as the clothes move underneath.
      const fitted = look.her && !look.child;
      const tray = fitted && d.part?.startsWith('tray_');
      const bib = fitted && d.part?.startsWith('apron_');
      const inset = !d.ramps && look.cover && IN[d.part], ramps = d.ramps?.map(r => r.map(c => paint ? paint(...hex(c)) : hex(c))), under = look.knees && look.knees !== d, slim = look.hem && !d.hem && (d.part === 'trousers' || (d.ramps || d.gear) && d !== look.over), P = look.her || inset || under || slim ? d.P.slice() : d.P; if (slim) for (let i = 0; i < d.nv; i++) { const j = d.J[0][i], y = d.P[i * 3 + 1]; if (j === 12 || j === 13 || j === 15 || j === 16) { const q = 1 - .34 * clamp((y - look.hem - .015) / .06, 0, 1) * clamp((.80 - y) / .1, 0, 1), c = d.P[i * 3] < 0 ? -.102 : .102; P[i * 3] = c + (P[i * 3] - c) * q; P[i * 3 + 2] = .012 + (P[i * 3 + 2] - .012) * q; } } if (under) for (let i = 0; i < d.nv; i++) { const j = d.J[0][i], y = d.P[i * 3 + 1]; if (j >= 12 && j <= 17 && y > .13 && y < .56) for (let k = 0; k < 3; k++) P[i * 3 + k] -= (d.N[k][i] << 24 >> 24) / 126 * .016; } if (inset) for (let i = 0; i < d.nv; i++) if (look.cover[d.J[0][i]]) for (let k = 0; k < 3; k++) { const n = d.N[k][i]; P[i * 3 + k] -= (n > 127 ? n - 256 : n) / 126 * inset; }
      for (let i = 0; i < d.nv; i++, o += 20) {
        out[o + 8] = d.N[0][i]; out[o + 9] = d.N[1][i]; out[o + 10] = d.N[2][i];
        if (look.her) {
          her(P, i * 3);
          const bone = d.J[0][i];
          if (tray) P[i * 3 + 2] += .045;
          else if (fitted && (bone === 2 || bone === 3)) {
            fitChest(P, i * 3, out, o, !look.over && !look.rigid);
            if (bib && P[i * 3 + 2] > 0) P[i * 3 + 2] += .012 * ease((P[i * 3 + 1] - .94) / .12);
          }
        }
        for (let k = 0; k < 3; k++) dv.setInt16(o + k * 2, round(clamp(P[i * 3 + k] / 4, -1, 1) * 32767), true);
        if (ramps) { const r = ramps[d.C[0][i]] || ramps[0], t = clamp(d.C[1][i] / 75, 0, 3), j = min(2, t | 0), f = t - j; for (let k = 0; k < 3; k++) out[o + 12 + k] = lerp(r[j][k], r[j + 1][k], f); } else if (d.K[i] === DYED) { const q = dye ? dye(d.C[0][i], d.C[1][i], d.C[2][i]) : [d.C[0][i], d.C[1][i], d.C[2][i]]; out[o + 12] = q[0]; out[o + 13] = q[1]; out[o + 14] = q[2]; } else { const m = mult[d.K[i]]; for (let k = 0; k < 3; k++) out[o + 12 + k] = min(255, d.C[k][i] * m[k]); }
        out[o + 15] = d.A[i]; out[o + 16] = d.J[0][i]; out[o + 17] = d.J[1][i]; out[o + 18] = d.J[2][i]; out[o + 19] = d.J[3][i] | (arm?.includes(d.J[0][i]) ? 16 : 0);
      }
      for (let i = 0; i < d.ni; i++, q += 4) dv.setUint32(q, d.I[i] + base, true); base += d.nv;
    }
    return buf;
  }
  // What a dressed character is made of. `worn` = { slot: art }, `paint(slot)` = how the shared piece is recoloured.
  // The dungeon sets have a cloak of their own (any_cloak_set_*); the drawn figures share a few recoloured ones, so the item's own name tells which.
  const SET = { undervault: ['regearvault', '88,255,220'], nornroot: ['fatewoven', '255,120,90'], skybridge: ['regearspan', '150,235,255'], longship: ['regearkeel', '90,240,215'], cathedral_cloister: ['regearcloister', '255,236,160'], cathedral_reliquary: ['regearreliquary', '255,150,170'], cathedral_nave: ['regearnave', '255,180,80'], moonwell: ['regearmoonwell', '205,190,255'], eye_below: ['regeareye', '150,130,255'], elder_hollow: ['regearelder', '205,245,120'], thousandfold: ['regearpavilion', '255,150,110'], rain_crown: ['regearrain', '130,230,240'], seed_vault: ['regearseed', '190,255,120'], sunken_astrolabe: ['regearastro', '255,220,140'], thunderheart_gate: ['regearthunder', '255,235,110'], blooming_labyrinth: ['regearbloom', '255,150,205'], solar_crucible: ['regearsolar', '255,170,60'], amber_archive: ['regearamber', '255,190,80'], silent_solstice: ['regearsolstice', '190,225,255'], chained_forge: ['regearchainforged', '255,110,40'], blackhour: ['regearnull', '140,150,255'] };
  const SHINE = new Map(Object.values(SET)), cloaked = new WeakMap();
  // What the figure wears: the drawn figure's list, with the set's own cloak, and from four pieces of one set its wings, fixed to the back so that they turn with the wearer.
  const setCloak = (v = '') => { const s = SET[v === 'chainforged_cloak' ? 'chained_forge' : v.replace(/^cloak_/, '')]; return s ? 'set_' + s[0] : null; };      // an item's name -> its own cloak model
  // Items of one level share a drawing on the sprites. Their names do not: the plain line (Crimson, Apprentice, Iron Sword ...) and the fine one (Azure, Runic, Royal Sword ..., file name + n) have a model each, and so has every legendary family, every smithing piece and every level of cloak.
  const FINE = /^(azure|runic|dawn|warden|moon|royal|crystal|sunmace|wardenbow|moonfang)_/, ownArt = (slot, v = '', art) => {
    const o = /^orange_(\d+)$/.exec(v); if (o) return 'orange_' + floor((o[1] - 1) / 5); if (v.startsWith('smith_gear_')) return v; const c = slot === 'cloak' && /^cloak_l(\d+)_(\w+)/.exec(v); if (c) return 'l' + c[1] + (c[2] === 'common' ? '' : 'n');
    return /^regearl\d+$/.test(art) && (ANY.has(slot) ? /_(green|blue|purple)/ : FINE).test(v) ? art + 'n' : art;
  };
  function dressed(sprite) {
    const e = sprite.equipment; let w = cloaked.get(e); if (w) return w; const own = setCloak(sprite.worn?.cloak), n = {}; w = { ...e }; for (const s of SLOTS) if (w[s] && w[s] !== 'none') w[s] = ownArt(s, sprite.worn?.[s], w[s]); if (own && e.cloak && e.cloak !== 'none') w.cloak = own;
    const arts = new Set(Object.values(w).map(a => String(a).replace(/^set_/, '')));
    for (const s in w) { const k = [w[s], e[s]].map(a => String(a).replace(/^set_/, '')).find(a => SHINE.has(a)); if (k) n[k] = (n[k] || 0) + 1; } const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];      // the smith's masterpieces share a set's light, not its wings
    if (top) { light.set(w, [SHINE.get(top[0]), top[1]]); if (top[1] >= 4 && arts.has(top[0])) w.wings = top[0]; } cloaked.set(e, w); return w;
  }
  // The set's light on the ground round the wearer's feet, stronger with every piece.
  const light = new WeakMap(), pools = new Map(); function pool(g, worn, t) {
    const L = light.get(worn); if (!L) return; const [rgb, n] = L; let c = pools.get(rgb); if (!c) { c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'), v = rgb.split(',').map(Number), lo = min(...v), deep = v.map(n => round(clamp(255 - (255 - n) * 1.25 - (n === max(...v) ? 0 : (n - lo) * .10 + lo * .22), 0, 255))).join(), ring = (col, S) => { const G = q.createRadialGradient(64, 64, 6, 64, 64, 63); for (const [at, a] of S) G.addColorStop(at, `rgba(${col},${a})`); q.fillStyle = G; q.fillRect(0, 0, 128, 128); };
      ring(deep, [[0, .62], [.45, .44], [.70, .34], [.80, .10], [1, 0]]); ring(rgb, [[0, .22], [.4, .06], [.70, .16], [.77, .05], [.84, 0], [1, 0]]); pools.set(rgb, c); }
    g.save(); g.globalAlpha *= Math.min(1, .25 + n * .09) * (.84 + .16 * sin(t * 1.7)); g.imageSmoothingEnabled = true; g.drawImage(c, -41, -20.5, 82, 41); g.globalCompositeOperation = 'lighter'; g.globalAlpha *= .30; g.drawImage(c, -41, -20.5, 82, 41);      // the colour itself first, then its light: light alone turns orange and pink grey on green grass
    g.restore();
  }
  // A cut is shared across sets. Keep the original gear intact for other
  // characters and fall back to it if either optional file is unavailable.
  let fits;
  function fitFor(name, armor) {
    if (!fits) {
      fits = { loading: true };
      fetch(DIR + 'fits.json?v=' + window.Folk3D.version)
        .then(r => r.ok ? r.json() : {}).then(data => { fits = data; })
        .catch(() => { fits = {}; });
    }
    if (fits.loading) return null;
    const fit = fits[name];
    if (!fit || armor.nv !== fit.nv || armor.ni !== fit.ni) return false;
    const top = want('fit_' + fit.cut);
    if (!top.state) return null;
    if (!top.d) return false;
    return armor._fit ??= separate(armor, top.d, fit);
  }
  function separate(armor, top, { ranges, palette }) {
    // Drop unused corners too, so the former chest does not affect bounds
    // or the renderer’s skinning work. End offsets are exclusive.
    const remap = new Int32Array(armor.nv).fill(-1), corners = [], indices = [];
    for (let r = 0; r < ranges.length; r += 2) {
      for (let i = ranges[r]; i < ranges[r + 1]; i++) {
        const j = armor.I[i];
        if (remap[j] < 0) remap[j] = corners.push(j) - 1;
        indices.push(remap[j]);
      }
    }
    const take = a => Uint8Array.from(corners, i => a[i]);
    const P = new Float32Array(3 * corners.length);
    corners.forEach((v, i) => P.set(armor.P.subarray(3 * v, 3 * v + 3), 3 * i));
    const lower = { ...armor, _cape: undefined, nv: corners.length, ni: indices.length,
      I: Uint32Array.from(indices), P, N: armor.N.map(take), C: armor.C.map(take),
      K: take(armor.K), A: take(armor.A), J: armor.J.map(take) };

    return { lower, upper: paintTop(top, palette, armor.dye) };
  }
  function paintTop(top, palette, dye) {
    // Packed swatches start at 201. Leave skin (1) to the player palette.
    const colors = palette.map(([rgb]) => hex(rgb));
    const C = top.C.map(a => a.slice()), K = top.K.slice();
    for (let i = 0; i < top.nv; i++) {
      if (K[i] < 201) continue;
      const s = K[i] - 201;
      for (let k = 0; k < 3; k++) C[k][i] = min(255, round(colors[s][k] * C[k][i] / 160));
      K[i] = palette[s][1] ? DYED : 0;
    }
    return { ...top, C, K, dye };
  }
  // The chosen hairstyle (client/hairstyles.js), or the class's own; and what is seen of it under a helmet, a hat or a hood.
  const HATTED = { s3_m: 's3_m_hat', s5_m: 's5_m_hat', s1_f: 's1_f_hat', s2_f: 'hat_f', s5_f: 's5_f_hat' };
  function hairFor(cls, look, f) {
    const n = look.hairStyle | 0, own = n > 0 && n < 6 ? `s${n}_${f}` : '';
    return own ? { hair: 'body_hair_' + own, hat: 'body_hair_' + (HATTED[own] || 'hat') } : { hair: `body_hair_${cls}_${f}`, hat: f === 'f' ? 'body_hair_hat_f' : 'body_hair_hat' };
  }
  // The chosen face, or the plain one; its beard is a piece of its own, left out under whatever covers the mouth (a mask, a closed helmet).
  const faceOf = look => { const n = look.faceStyle | 0; return n > 0 && n < 6 ? n : 0; }, BEARDED = new Set([2, 4, 5]), masks = new WeakMap();
  const faceFor = (look, f) => faceOf(look) ? `body_face${faceOf(look)}_${f}` : 'body_head_' + f, beardFor = (look, f) => f === 'm' && BEARDED.has(faceOf(look)) ? `body_face${faceOf(look)}_m_beard` : null;
  // 0: the mouth is free, 1: only its middle is (a helmet with cheek plates: a narrow beard hangs out), 2: covered.
  function coversMouth(d) {
    let n = masks.get(d); if (n === undefined) { let side = 0, mid = 0; for (let i = 0; i < d.nv; i++) if (d.P[i * 3 + 1] > 1.43 && d.P[i * 3 + 1] < 1.50 && d.P[i * 3 + 2] > .09) { const x = Math.abs(d.P[i * 3]); if (x < .05) side++; if (x < .018) mid++; } masks.set(d, n = side < 4 ? 0 : mid ? 2 : 1); } return n;
  }
  const shirtFor = fitted => fitted ? 'body_shirt_f' : 'body_shirt';
  function recipe(cls, look, worn) {
    const f = look.gender === 'female' ? 'f' : 'm', L = [faceFor(look, f)], gear = SLOTS.filter(s => worn[s] && worn[s] !== 'none').map(s => [s, `${ANY.has(s) ? 'any' : cls}_${s}_${worn[s]}`]);
    if (f === 'f' && cls === 'warrior' && worn.armor === 'crimson') {
      gear.find(([slot]) => slot === 'armor')[1] += '_f';
    }
    if (look.race && look.race !== 'human') L.push('body_race_' + look.race); L.push('body_trousers', 'body_sleeves', shirtFor(f === 'f'), 'body_boots', 'body_hands'); return { body: L, beard: beardFor(look, f), ...hairFor(cls, look, f), gear };
  }
  const built = new Map(), RIGHT = 8, LEFT = 11, GRIP = [.446, .752, .040]; let turnNo = 0;
  function model(key, cls, look, worn, paintOf, colours) {      // the name of the finished model, or null while a piece is still on its way
    const b = built.get(key); if (b) { b.seen = ++turnNo; return b.name; } const r = recipe(cls, look, worn), top = look.race === 'mothkin' || look.race === 'tidekin' ? 'body_race_' + look.race + '_top' : null, parts = [...r.body, ...(r.beard ? [r.beard, r.beard + '_slit'] : []), r.hair, r.hat, ...(top ? [top] : []), ...r.gear.map(g => g[1])].map(want); if (parts.some(p => !p.state)) return null; if (parts.slice(0, 8).some(p => p.state < 0)) return undefined;
    // Keep the ordinary shirt and sleeves as a fallback if the armour failed to load.
    const armor = r.gear.find(([slot]) => slot === 'armor');
    const base = armor && want(armor[1]).d;
    const fit = look.gender === 'female' && base && !base.upperBody ? fitFor(armor[1], base) : false;
    if (fit === null) return null;
    const over = fit ? fit.lower : base;
    const body = base?.upperBody || fit
      ? r.body.filter(n => n !== 'body_sleeves' && n !== 'body_shirt_f') : r.body;
    const list = body.map(n => ({ d: want(n).d })), helm = r.gear.find(g => g[0] === 'head'), kind = helm && want(helm[1]).d?.kind; list.push({ d: want(kind && kind !== 'band' ? r.hat : r.hair).d }); if (r.beard) { const shut = Math.max(0, ...r.gear.map(([slot, n]) => (slot === 'head' || slot === 'armor') && want(n).d ? coversMouth(want(n).d) : 0)), q = shut < 2 && want(shut ? r.beard + '_slit' : r.beard).d; if (q) list.push({ d: q }); } if (top && !(kind && kind !== 'band')) list.push({ d: want(top).d });
    for (const [slot, n] of r.gear) {
      const d = slot === 'armor' ? over : want(n).d;
      if (!d) continue;
      const paint = paintOf(slot);
      const cloak = slot === 'armor' && r.gear.some(g => g[0] === 'cloak' && want(g[1]).d);
      list.push({ d: cloak ? caped(d) : d, ...paint });
      if (slot === 'armor' && fit) list.push({ d: fit.upper, ...paint });
    }
    const w = r.gear.find(g => g[0] === 'weapon'), arm = w && want(w[1]).d; if (arm) list.find(p => p.d === arm).arm = cls === 'warrior' ? [RIGHT] : [RIGHT, LEFT]; const lines = arm ? blades(arm, cls) : [];
    const held = [8, 11, 7, 10].map(b => slab(list.filter(p => p.d === arm).map(p => p.d), b)).filter(Boolean);
    const name = 'folk ' + key; F3.add(name, join(list, { hem: over?.hem, over, knees: over?.knees ? over : undefined, her: look.gender === 'female', colours, cover: cover(r.gear.filter(g => /armor|pants|shoulders/.test(g[0])).map(g => want(g[1]).d).filter(Boolean)) })); built.set(key, { name, lines, held, seen: ++turnNo }); if (built.size > 40) { const [k, e] = [...built].sort((a, c) => a[1].seen - c[1].seen)[0]; if (e.seen < turnNo - 400 || built.size > 160) { F3.drop?.(e.name); built.delete(k); } }      // never one that is still on the screen: a crowd of fifty would be made again in every frame
    return name;
  }
  // What is held by bone `b` as a flat slab: its middle, and the direction it is thinnest in. A fallen hero's weapons come to rest on that side.
  function slab(ds, b) {
    const c = [0, 0, 0], C = [0, 0, 0, 0, 0, 0]; let n = 0; for (const pass of [0, 1]) { for (const d of ds) for (let i = 0; i < d.nv; i++) if (d.J[0][i] === b) { const x = d.P[i * 3], y = d.P[i * 3 + 1], z = d.P[i * 3 + 2]; if (!pass) { c[0] += x; c[1] += y; c[2] += z; n++; } else { const u = x - c[0], v = y - c[1], w = z - c[2]; C[0] += u * u; C[1] += v * v; C[2] += w * w; C[3] += u * v; C[4] += u * w; C[5] += v * w; } } if (n < 12) return null; if (!pass) for (const q of [0, 1, 2]) c[q] /= n; }
    const T = C[0] + C[1] + C[2]; let v = [.61, .53, .59]; for (let q = 0; q < 400; q++) { v = [(T - C[0]) * v[0] - C[3] * v[1] - C[4] * v[2], -C[3] * v[0] + (T - C[1]) * v[1] - C[5] * v[2], -C[4] * v[0] - C[5] * v[1] + (T - C[2]) * v[2]]; const l = hypot(...v) || 1; v = v.map(e => e / l); } return { b, c, n: v };
  }
  function settle(bones, held, k) {      // k: 0 as held, 1 flat on the ground
    for (const { b, c, n } of held) {
      const m = bones[b], o = F3.M.at(m, c), t = F3.M.at(m, c.map((v, i) => v + n[i])); let d = t.map((v, i) => v - o[i]); const l = hypot(...d); d = d.map(v => v / l * (t[1] < o[1] ? -1 : 1)); const s = hypot(d[0], d[2]), a = Math.atan2(s, d[1]) * k; if (s > 1e-4) { const x = -d[2] / s, z = d[0] / s, C = cos(a), S = sin(a), q = 1 - C, R = [x * x * q + C, z * S, x * z * q, 0, -z * S, C, x * S, 0, x * z * q, -x * S, z * z * q + C, 0, 0, 0, 0, 1]; bones[b] = F3.M.mul(F3.M.mul(F3.M.move(o[0], lerp(o[1], .05, k), o[2]), R), F3.M.mul(F3.M.move(-o[0], -o[1], -o[2]), m)); }
    }
  }
  // ---- how they stand, walk and fight -----------------------------------------------------------------------------------------------------------
  const REST = F3.REST, BASE = F3.MOVES, mixP = F3.mixP, path = (K, u) => { let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++; const a = K[i], b = K[i + 1]; return mixP({ ...REST, ...a[1] }, { ...REST, ...b[1] }, ease((u - a[0]) / (b[0] - a[0]))); };
  const IDLE = {
    warrior: (P, t, b) => ({ ...P, aL: [-.34 - b * .015, .10, -.20], fL: [-1.12, -.80, 0], hL: [0, 0, 0] }),      // the shield in front of him, where it can be seen
    mage: (P, t, b, s) => ({ ...P, aL: [-.42 - b * .012, .52, -.39], fL: [-1.02 + b * .01, -.10, 0], hL: [-.10, 0, 0], aR: [.10 + b * .02, .1, .20], fR: [-.62 + b * .02, .30, 0], hR: [0, 0, 0], feet: [[-.02, 0, 0, -.22], [.05, 0, 0, .20]] }),
    assassin: (P, t, b) => ({ ...P, y: -.075 + b * .005, pel: [.10, .26, 0], spine: [.10, -.05, 0], chest: [.10 + b * .012, -.06, 0], head: [-.24, -.14 + sin(t * .37) * .12, 0], aR: [.05, -.10, .30], fR: [-1.35 + b * .02, .25, 0], hR: [.35, 0, .1], aL: [-.35, .20, -.26], fL: [-1.30 - b * .02, -.35, 0], hL: [.45, 0, 0], feet: [[-.20, 0, .06, -.42], [.15, 0, 0, .22]] }),
    priest: (P, t, b) => ({ ...P, aR: [.02 + b * .012, .08, .18], fR: [-.55, .10, 0], hR: [.60, 0, 0], aL: [-.38 - b * .02, .22, -.12], fL: [-1.32 + b * .03, -.45, 0], hL: [-.25, 0, 0], feet: [[-.02, 0, 0, -.20], [.05, 0, 0, .20]] }),
    hunter: (P, t, b) => ({ ...P, pel: [0, -.22, 0], head: [-.05, .20 + sin(t * .37) * .16, 0], aL: [-.30 - b * .01, .10, -.22], fL: [-.62, -.05, 0], hL: [-.40, 0, 0], aR: [.08 + b * .015, .1, .20], fR: [-.70, .25, 0], hR: [0, 0, 0], feet: [[-.10, 0, 0, -.36], [.08, 0, 0, .10]] }),
  };
  const RUN = {
    mage: (P, c) => ({ ...P, aL: [-.55 - sin(c) * .16, .50, -.38], fL: [-1.05, -.1, 0], hL: [.02, 0, 0], aR: [.12 + sin(c) * .52, 0, .22], fR: [-1.0 - sin(c) * .25, .2, 0], hR: [0, 0, 0] }),
    assassin: (P, c) => ({ ...P, pel: [.24, P.pel[1], P.pel[2]], spine: [.14, P.spine[1], P.spine[2]], head: [-.36, P.head[1], 0], aR: [.62 + sin(c) * .22, -.15, .30], fR: [-.55, .1, 0], hR: [.10, 0, 0], aL: [.55 - sin(c) * .22, .15, -.30], fL: [-.55, -.1, 0], hL: [.10, 0, 0] }),
    priest: (P, c) => ({ ...P, aL: [-.12 - sin(c) * .50, .1, -.20], fL: [-1.1 + sin(c) * .2, -.2, 0] }),
    hunter: (P, c) => ({ ...P, aL: [-.18 - sin(c) * .30, .10, -.26], fL: [-.75, -.05, 0], hL: [-.35, 0, 0], hR: [0, 0, 0] }),
  };
  const HIT = {
    // the staff is raised in the left hand, power gathers, and the free hand throws it forward
    mage: u => path([[0, { aL: [-.42, .52, -.39], fL: [-1.02, -.1, 0], hL: [-.1, 0, 0] }], [.34, { y: -.04, z: -.03, pel: [-.04, -.34, 0], spine: [-.06, -.14, 0], chest: [-.12, -.22, .03], head: [.02, .56, 0], aL: [-1.05, .30, -.20], fL: [-.62, -.1, 0], hL: [.12, 0, 0], aR: [.55, -.30, .55], fR: [-1.75, .2, 0], hR: [-.4, 0, 0], feet: [[-.18, 0, .05, -.35], [.10, 0, 0, .15]], cape: [.05, .02, 0, 0] }], [.52, { y: -.09, z: .10, pel: [.08, .30, 0], spine: [.10, .16, 0], chest: [.12, .26, -.03], head: [-.12, -.46, 0], aL: [-.75, .10, -.42], fL: [-.75, -.1, 0], hL: [-.05, 0, 0], aR: [-1.52, .10, .10], fR: [-.12, 0, 0], hR: [-.75, 0, 0], feet: [[-.28, .02, .5, -.3], [.20, 0, 0, .05]], cape: [.34, .22, .16, .12] }], [.72, { y: -.08, z: .10, pel: [.07, .26, 0], spine: [.09, .14, 0], chest: [.10, .24, -.03], head: [-.10, -.42, 0], aL: [-.75, .10, -.40], fL: [-.75, -.1, 0], hL: [-.05, 0, 0], aR: [-1.40, .10, .12], fR: [-.22, 0, 0], hR: [-.65, 0, 0], feet: [[-.28, .02, .5, -.3], [.20, 0, 0, .05]], cape: [.24, .2, .2, .2] }], [1, { aL: [-.42, .52, -.39], fL: [-1.02, -.1, 0], hL: [-.1, 0, 0], aR: [.1, .1, .2], fR: [-.62, .3, 0], hR: [0, 0, 0], feet: [[-.02, 0, 0, -.22], [.05, 0, 0, .2]] }]], u),
    // two cuts: the right hand across, then the left from the other side
    assassin: u => { const S = { y: -.09, pel: [.10, .20, 0], feet: [[-.20, 0, .06, -.42], [.15, 0, 0, .22]] }; return path([[0, { ...S, aR: [.05, -.1, .3], fR: [-1.35, .25, 0], hR: [.35, 0, 0], aL: [-.35, .2, -.26], fL: [-1.3, -.35, 0], hL: [.45, 0, 0] }], [.16, { ...S, y: -.12, pel: [.06, -.34, 0], spine: [.02, -.22, 0], chest: [.02, -.36, 0], head: [-.10, .72, 0], aR: [-.75, -.90, .62], fR: [-1.15, 0, 0], hR: [.20, 0, 0], aL: [-.55, .30, -.30], fL: [-1.45, -.3, 0], hL: [.3, 0, 0] }], [.36, { ...S, y: -.17, z: .16, pel: [.16, .42, 0], spine: [.14, .26, 0], chest: [.14, .40, 0], head: [-.26, -.74, 0], aR: [-1.35, .62, .05], fR: [-.25, 0, 0], hR: [.20, 0, 0], aL: [.15, .60, -.62], fL: [-1.35, 0, 0], hL: [.2, 0, 0], feet: [[-.34, .03, .6, -.35], [.26, 0, 0, .05]], cape: [.40, .22, .14, .1] }], [.56, { ...S, y: -.17, z: .20, pel: [.16, -.30, 0], spine: [.14, -.20, 0], chest: [.16, -.36, 0], head: [-.26, .64, 0], aR: [.35, .30, .55], fR: [-1.0, 0, 0], hR: [.2, 0, 0], aL: [-1.35, -.60, -.05], fL: [-.25, 0, 0], hL: [.20, 0, 0], feet: [[-.32, .02, .5, -.35], [.28, 0, 0, .05]], cape: [.36, .24, .18, .14] }], [1, { ...S, aR: [.05, -.1, .3], fR: [-1.35, .25, 0], hR: [.35, 0, 0], aL: [-.35, .2, -.26], fL: [-1.3, -.35, 0], hL: [.45, 0, 0] }]], u); },
    // side on: the bow arm goes out, the string hand comes back to the cheek, and the arrow leaves
    hunter: u => { const D = { y: -.05, pel: [.02, -.85, 0], spine: [0, -.18, 0], chest: [-.02, -.22, 0], head: [-.04, 1.16, 0], aL: [-1.50, 1.12, 0], fL: [-.10, 0, 0], hL: [.02, 0, 0], feet: [[-.24, 0, 0, -1.05], [.18, 0, 0, -.55]] }; return path([[0, { pel: [0, -.22, 0], head: [-.05, .2, 0], aL: [-.3, .1, -.22], fL: [-.62, -.05, 0], hL: [-.4, 0, 0], aR: [.08, .1, .2], fR: [-.7, .25, 0], feet: [[-.10, 0, 0, -.36], [.08, 0, 0, .1]] }], [.22, { ...D, aR: [-1.30, .80, -.20], fR: [-.55, 0, 0] }], [.46, { ...D, aR: [-1.25, -.55, .55], fR: [-2.25, 0, 0], chest: [-.05, -.30, 0], head: [-.04, 1.24, 0] }], [.54, { ...D, aR: [-1.10, -.95, .75], fR: [-1.95, 0, 0], chest: [-.06, -.36, 0], head: [-.04, 1.30, 0], aL: [-1.46, 1.18, 0], cape: [.12, .06, .04, .04] }], [.74, { ...D, aR: [-.95, -.95, .80], fR: [-1.75, 0, 0], chest: [-.05, -.32, 0], head: [-.04, 1.26, 0] }], [1, { pel: [0, -.22, 0], head: [-.05, .2, 0], aL: [-.3, .1, -.22], fL: [-.62, -.05, 0], hL: [-.4, 0, 0], aR: [.08, .1, .2], fR: [-.7, .25, 0], feet: [[-.10, 0, 0, -.36], [.08, 0, 0, .1]] }]], u); },
    priest: u => path([[0, { aL: [-.38, .22, -.12], fL: [-1.32, -.45, 0] }], [.30, { y: -.03, z: -.04, pel: [-.06, -.26, 0], spine: [-.10, -.14, .04], chest: [-.14, -.24, .04], head: [.04, .50, 0], aR: [-2.70, -.15, .30], fR: [-1.10, 0, 0], hR: [-.30, 0, 0], aL: [-1.10, .30, -.15], fL: [-.80, -.2, 0], hL: [-.4, 0, 0], feet: [[-.22, 0, .1, -.35], [.14, .03, -.1, .1]] }], [.50, { y: -.14, z: .13, pel: [.14, .18, 0], spine: [.20, .12, -.02], chest: [.24, .20, -.03], head: [-.24, -.34, 0], aR: [-1.05, .15, .06], fR: [-.22, 0, 0], hR: [.62, 0, 0], aL: [.10, .2, -.50], fL: [-1.2, 0, 0], feet: [[-.34, .03, .6, -.3], [.25, 0, 0, .05]], cape: [.42, .24, .16, .12] }], [.68, { y: -.13, z: .13, pel: [.14, .20, 0], spine: [.20, .12, -.02], chest: [.22, .20, -.03], head: [-.22, -.34, 0], aR: [-.82, .18, .06], fR: [-.28, 0, 0], hR: [.72, 0, 0], aL: [.10, .2, -.50], fL: [-1.2, 0, 0], feet: [[-.34, .03, .6, -.3], [.25, 0, 0, .05]], cape: [.28, .22, .2, .2] }], [1, { aR: [.02, .08, .18], fR: [-.55, .1, 0], hR: [.6, 0, 0], aL: [-.38, .22, -.12], fL: [-1.32, -.45, 0] }]], u),
    warrior: u => BASE.slash(u),
  };
  function pose(cls, move, u) {
    if (move === 'idle') return IDLE[cls](BASE.idle(u), u, sin(u * 1.9), sin(u * .62)); if (move === 'run') { const P = BASE.run(u); return RUN[cls] ? RUN[cls](P, u * TAU) : P; }
    if (move === 'hit') return HIT[cls](u); if (move === 'hurt') { const k = sin(clamp(u, 0, 1) * PI), H = BASE.hurt(.5), I = pose(cls, 'idle', 0); return mixP(I, { ...H, hL: I.hL, hR: I.hR }, k); } return BASE.die(u);
  }
  // in the saddle: hips on it, knees round the barrel, hands at the reins (the weapon stays in its hand)
  const RIDE = { gryphon: [1.15, .62, 1.30, .10], raptor: [1.10, .52, 1.45, .10], seahorse: [1.20, .50, 1.35, .10], rocket: [1.30, .42, 1.10, .20], lizard: [1.20, .66, 1.35, .10] };
  function riding(cls, t, run, mount) { const I = pose(cls, 'idle', t), b = sin(t * 1.9), s = run ? sin(t * 9) * .03 : 0; return { ...I, x: 0, z: -.03, pel: [.04 + s, 0, 0], spine: [.05 + b * .008 + (run ? .10 : 0), 0, 0], chest: [.04 + b * .012 - s, 0, 0], neck: [0, 0, 0], head: [-.10 - (run ? .08 : 0), sin(t * .37) * .12, 0], ...(cls === 'mage' || cls === 'hunter' ? {} : { aL: [-.72, .18, -.10], fL: [-.80, -.35, 0], hL: [0, 0, 0] }), ...(cls === 'warrior' || cls === 'assassin' || cls === 'priest' ? {} : { aR: [-.68, -.18, .12], fR: [-.85, .35, 0], hR: [0, 0, 0] }), ride: RIDE[mount] || [1.12, .60, 1.40, .10], cape: run ? [.55, .20, .16, .12] : [.30, .10, .02, 0], fallen: 0 }; }
  // ---- on the screen ------------------------------------------------------------------------------------------------------------------------------
  const TILE = .97, STRIDE = 2.4, TIME = { warrior: .42, mage: .56, assassin: .4, priest: .4, hunter: .4 }, acts = new WeakMap(), PX = F3.PX;
  const CLASS = s => s.look?.class && TIME[s.look.class] ? s.look.class : null;
  // Carried by the wind, falling, sinking and swimming up: the crossings (cutscene.js) say which, `k` how much of it.
  const AIR = {
    rise: t => ({ y: 0, z: 0, pel: [.10, sin(t * 1.3) * .10, sin(t * 1.9) * .05], spine: [-.10, 0, 0], chest: [-.16, 0, 0], neck: [0, 0, 0], head: [-.34, sin(t * 1.1) * .10, 0], aR: [.30 + sin(t * 3.1) * .10, 0, -.62 - sin(t * 2.3) * .10], fR: [-.34, 0, 0], hR: [.1, 0, 0], aL: [.30 + sin(t * 2.7 + 1) * .10, 0, .62 + sin(t * 2.1) * .10], fL: [-.34, 0, 0], hL: [.1, 0, 0], feet: [[-.24 + sin(t * 3) * .04, .10, 1.0, -.06], [-.06 + sin(t * 3 + 2) * .04, .03, .85, .06]], cape: [.35, .25, .2, .15] }),
    fall: t => ({ y: 0, z: 0, pel: [.16, sin(t * 1.7) * .08, sin(t * 2.3) * .07], spine: [.06, 0, 0], chest: [-.06, 0, 0], neck: [0, 0, 0], head: [-.05, sin(t * 1.4) * .14, 0], aR: [-.35 + sin(t * 9) * .10, 0, -1.42 - sin(t * 7.3) * .12], fR: [-.55 + sin(t * 8.1) * .14, 0, 0], hR: [0, 0, 0], aL: [-.35 + sin(t * 8.4 + 1) * .10, 0, 1.42 + sin(t * 7.9) * .12], fL: [-.55 + sin(t * 7.7) * .14, 0, 0], hL: [0, 0, 0], feet: [[-.20 + sin(t * 6) * .05, .24, .85, -.22], [.16 + sin(t * 6 + 2) * .05, .15, .35, .22]], cape: [1.5, .5, .3, .2] }),
    sink: t => ({ y: 0, z: 0, pel: [.02, sin(t * .9) * .10, sin(t * 1.2) * .05], spine: [.03, 0, 0], chest: [.02, 0, 0], neck: [0, 0, 0], head: [.16, sin(t * .7) * .12, 0], aR: [-.18, 0, -.80 - sin(t * 1.6) * .16], fR: [-.42 + sin(t * 1.6 - .8) * .16, 0, 0], hR: [.25, 0, .1], aL: [-.18, 0, .80 + sin(t * 1.6) * .16], fL: [-.42 + sin(t * 1.6 - .8) * .16, 0, 0], hL: [.25, 0, -.1], feet: [[-.05 + sin(t * 1.3) * .03, .03, .30, -.12], [.06 + sin(t * 1.3 + 2) * .03, .05, .22, .12]], cape: [.9, .5, .3, .2] }),
    swim: t => ({ y: 0, z: 0, pel: [.14, sin(t * 2.6) * .16, 0], spine: [-.04, sin(t * 2.6) * .08, 0], chest: [-.08, 0, 0], neck: [0, 0, 0], head: [-.46, 0, 0], aR: [-1.55 - sin(t * 2.6) * 1.15, 0, -.10], fR: [-.40, 0, 0], hR: [0, 0, 0], aL: [-1.55 + sin(t * 2.6) * 1.15, 0, .10], fL: [-.40, 0, 0], hL: [0, 0, 0], feet: [[-.10 + sin(t * 7) * .17, .08, .95, -.05], [-.10 - sin(t * 7) * .17, .08, .95, .05]], cape: [.35, .3, .2, .1] }),
  };
  // ---- the dance ----------------------------------------------------------------------------------------------------------------------------------
  // Four figures of four beats, at the 120 a minute the drawn dances kept. Weight goes down ON the beat and up between; hips lead, the chest answers half a beat later, the head last.
  const FIGURE = {      // (an arm goes OUT with a negative third angle on the right, a positive one on the left)
    sway(b) { const s = sin(b * PI), late = sin((b - .3) * PI), dip = cos(b * TAU), clap = max(0, cos(b * PI)) ** 6; return { y: -.055 - dip * .022, pel: [.02, s * .16, s * .20], spine: [.03, -s * .10, -s * .14], chest: [.02, -late * .20, -late * .12], neck: [0, 0, late * .06], head: [-.06 + dip * .05, late * .22, late * .10], aR: [-.55 - clap * .35, -.45 + clap * .75, -.28 + clap * .30], fR: [-1.45, clap * .35, 0], hR: [0, 0, 0], aL: [-.55 - clap * .35, .45 - clap * .75, .28 - clap * .30], fL: [-1.45, -clap * .35, 0], hL: [0, 0, 0], feet: [[.03, max(0, s) * .10, max(0, s) * .55, .18], [.03, max(0, -s) * .10, max(0, -s) * .55, -.18]], cape: [.08, .04 - s * .06, s * .12, late * .14] }; },
    wave(b) { const s = sin(b * PI), late = sin((b - .35) * PI), dip = cos(b * TAU); return { y: -.045 - dip * .030, pel: [0, s * .10, -s * .16], spine: [-.03, s * .05, s * .12], chest: [-.07, s * .10, s * .12], neck: [.02, 0, 0], head: [.06 + dip * .05, -s * .18, -late * .12], aR: [-3.0, 0, .05 + s * .28], fR: [-.35 - late * .20, 0, 0], hR: [.1, 0, late * .30], aL: [-3.0, 0, -.05 + s * .28], fL: [-.35 + late * .20, 0, 0], hL: [.1, 0, late * .30], feet: [[-.02 + max(0, -s) * .10, max(0, -s) * .09, max(0, -s) * .35, .26], [-.02 + max(0, s) * .10, max(0, s) * .09, max(0, s) * .35, -.26]], cape: [.12, .06, s * .10, late * .12] }; },
    kick(b) { const s = sin(b * PI), up = v => ease(max(0, v) * 1.15), a = up(s), c = up(-s), hop = abs(s); return { y: -.050 + hop * .045, pel: [-.06 * hop, s * .16, 0], spine: [-.03, -s * .08, 0], chest: [-.05, -s * .16, 0], neck: [0, 0, 0], head: [.02, s * .14, 0], aR: [.35, .95, -.62], fR: [-1.75, 0, 0], hR: [.2, 0, 0], aL: [.35, -.95, .62], fL: [-1.75, 0, 0], hL: [.2, 0, 0], feet: [[lerp(-.02, .42, a), a * .30, lerp(0, -.55, a), .10], [lerp(-.02, .42, c), c * .30, lerp(0, -.55, c), -.10]], cape: [.10 + hop * .16, .10 + hop * .10, -s * .06, 0] }; },
    spin(b) { const u = clamp((b - .35) / 2.3, 0, 1), k = sin(u * PI) ** .6, land = clamp((b - 2.65) / .35, 0, 1), dip = b < .35 ? sin(clamp(b / .35, 0, 1) * PI) : sin(land * PI), s = sin(b * TAU), up = ease((b - 2.5) / .5); return { turn: TAU * ease(u), y: -.03 - dip * .075 + k * .03, pel: [0, k * .14, 0], spine: [-.02, k * .12, 0], chest: [-.05, k * .18, 0], neck: [0, 0, 0], head: [.04 + up * .06, k * .30, 0], aR: [-up * 3.0, 0, -.10 - k * .85 + up * .05], fR: [-.45 + k * .30, 0, 0], hR: [0, 0, 0], aL: [-.10, up * .3, .10 + k * .85 + up * .35], fL: [-.45 + k * .30 - up * .9, 0, 0], hL: [0, 0, 0], feet: [[k * .05, k * (.05 + max(0, s) * .04), k * .55, .12], [-k * .05, k * (.05 + max(0, -s) * .04), k * .55, -.12]], cape: [.06 + k * .42, .06 + k * .30, k * .20, k * .24] }; },      // (and lands with one fist in the air)
  };
  const ORDER = [['sway', 'wave', 'sway', 'spin'], ['kick', 'sway', 'kick', 'wave'], ['wave', 'spin', 'wave', 'kick'], ['sway', 'kick', 'spin', 'wave'], ['kick', 'spin', 'sway', 'wave'], ['wave', 'sway', 'spin', 'kick']], steps = new Map();
  function dancing(T, look) {      // the last half beat of a figure already is the next one
    const who = (look.race || 'human') + look.gender; if (!steps.has(who)) { let h = 0; for (const c of look.race || 'human') h = h * 31 + c.charCodeAt(0) >>> 0; steps.set(who, ORDER[(h + (look.gender === 'female' ? 0 : 1) * 1) % ORDER.length]); }
    const list = steps.get(who), b = T * 2, n = floor(b / 4), u = b - n * 4, P = { ...F3.REST, ...FIGURE[list[n % 4]](u) }; if (u <= 3.5) return P; const N = { ...F3.REST, ...FIGURE[list[(n + 1) % 4]](u - 4) }, Q = F3.mixP(P, N, ease((u - 3.5) * 2)); Q.turn = 0; return Q;
  }
  dancing.figures = FIGURE;
  function draw(sprite, g, h, t, scale, dance) {      // g stands at the feet, already scaled by `scale` as for the sprite
    if (!F3.on) return false; const cls = CLASS(sprite); if (!cls) return false; const look = sprite.look, worn = dressed(sprite), C = sprite.constructor;
    let a = acts.get(sprite); if (!a) acts.set(sprite, a = { t, x: h.x, y: h.y, yaw: null, phase: 0, was: '', since: t, sway: 0, vs: 0 });
    if (a.worn !== worn || a.lookAt !== look) { a.worn = worn; a.lookAt = look; const race = look.race || 'human', skin = C.skinPalette(look), colours = { shirt: SHIRT[cls], skin: skin[look.skin || 0] || skin[0], hair: C.HAIR[look.hairColor || 0] || C.HAIR[0], iris: EYES[cls] }; a.key = [cls, look.gender, race, look.hairStyle | 0, look.faceStyle | 0, colours.skin, colours.hair, ...SLOTS.map(s => worn[s] + '~' + (sprite.worn?.[s] || ''))].join('|'); a.colours = colours; }
    const colourOf = slot => ({ paint: sprite.tintLut?.get(`${slot}_${sprite.equipment[slot]}`)?.paint, tint: C.resolveGear?.(slot, sprite.worn?.[slot])?.tint });
    const fallen = (h.dead || h.isCorpse) && worn.wings && (a.fallen?.from === worn ? a.fallen : a.fallen = { from: worn, worn: { ...worn, wings: '' } });      // the wings are gone once the wearer falls
    const bare = fallen || dance && worn.weapon && (a.bare?.from === worn ? a.bare : a.bare = { from: worn, worn: { ...worn, weapon: '' } });      // weapons are put away for a dance (until that model is in, they are not)
    let name = bare ? model(a.key + (fallen ? '|fallen' : '|dance'), cls, look, bare.worn, colourOf, a.colours) : null; if (!name) name = model(a.key, cls, look, worn, colourOf, a.colours) || (F3.models.has(a.name) ? a.name : null); sprite.noModel = name === undefined; if (!name) return name === null && !apartNow && F3.hold(a); a.name = name;
    const gnome = look.race === 'gnome', dt = clamp(t - a.t, 0, .1); a.t = t; let step = h.x === undefined ? 0 : hypot(h.x - a.x, h.y - a.y); a.x = h.x; a.y = h.y; if (!(step < 2)) step = 0;
    const to = F3.yawOf(h.fx ?? 1, h.fy ?? 1), old = a.yaw ?? to; a.yaw = F3.turnTo(old, to, a.yaw === null ? 1 : 1 - Math.exp(-dt * 16)); if (dt) { let d = a.yaw - old; a.vs += (-a.sway * 90 - a.vs * 11 - d / dt * 1.6) * dt; a.sway = clamp(a.sway + a.vs * dt, -.35, .35); } a.phase += step * TILE / STRIDE;
    let move = 'idle', P, yaw = a.yaw; if (h.dead && !h.ghost || h.isCorpse) { move = 'die'; P = pose(cls, 'die', h.isCorpse ? 1 : clamp((h.deadT || 0) / 1.1, 0, 1)); } else if (dance) { move = 'dance'; P = dancing(h.danceT, look); yaw += P.turn || 0; } else if (h.atkT > 0) { move = 'hit'; P = pose(cls, 'hit', clamp(h.atkT / TIME[cls], 0, 1)); if (h.moving) { const R = BASE.run(a.phase); P = { ...P, feet: R.feet, y: R.y, z: 0, cape: R.cape }; } } else if (h.hurtT > 0) { move = 'hurt'; P = pose(cls, 'hurt', 1 - h.hurtT / .25); } else if (h.moving) { move = 'run'; if (h.x === undefined) a.phase = (h.walk || 0) / 8; else if (h.striding) a.phase = h.walk / 11 * 5.2 * TILE / STRIDE; P = pose(cls, 'run', a.phase); } else P = pose(cls, 'idle', t);
    const air = h.air && AIR[h.air.kind] ? h.air : null; if (air) { move = air.kind; P = mixP(P, AIR[air.kind](t), air.k); }
    let mount = null; if (h.mounted && !h.dead) { const d = steed(h.mount, h.mountTint); if (!d) { if (apartNow || !F3.hold(a.ride ||= {})) return false; } else { const run = !!h.moving, n = run ? d.frames - d.idle : d.idle, u = run ? (h.x === undefined ? (h.walk || 0) / 8 : a.phase * .62) : t * .5, q = ((u % 1) + 1) % 1 * n, i = floor(q), at = k => (run ? d.idle : 0) + k % n; mount = { name: 'steed ' + h.mount + ' ' + (h.mountTint || 0), a: at(i), b: at(i + 1), mix: q - i }; move = 'ride'; P = riding(cls, t, run, h.mount); P.y = (d.raise + lerp(d.bob[mount.a], d.bob[mount.b], mount.mix)) / (P.scale || 1) - .107; } }
    if (a.was !== move) { a.from = a.last; a.was = move; a.since = t; } const k = a.from ? ease((t - a.since) / (move === 'hit' ? .07 : .15)) : 1; if (k < 1) P = mixP(a.from, P, k); P = { ...P, sway: a.sway, big: BIG[look.gender === 'female' ? 1 : 0] * (gnome ? 1.17 : 1), ...(gnome ? { scale: .75 } : {}) }; a.last = P;
    if (mount && gnome) P.y = P.y / .75 + .02; const theme = window.WeaponEnchantArt?.theme(h.weaponEnchant), lit = theme && !h.dead && !h.isCorpse, bones = F3.people(P), fell = move === 'die' ? ease(((h.isCorpse ? 1 : clamp((h.deadT || 0) / 1.1, 0, 1)) - .40) / .28) : 0, T = g.getTransform(), z = hypot(T.a, T.b) || 1, size = TALL / 1.3, px = PX * size * z, r = (fell && settle(bones, built.get(a.key)?.held || [], fell), F3.picture)(name, bones, { who: a, first: h === window.Field?.hero, yaw, px, t, glow: lit ? [...theme.rgb.map(v => (v / 255) ** 2.2), .75 + .25 * sin(t * 5)] : [0, 0, 0, 0], ...(mount ? { reach: 3.1, base: .62, mid: 1.2, steed: mount } : { reach: REACH[cls] || 2, base: .50 }), flash: h.dead && h.ghost ? [.70, .88, 1, .58] : [1, .9, .85, h.hurtT > .17 ? .45 : 0], ...(h.dead && h.ghost ? { shadow: 0 } : {}), ...(air ? { shadow: .40 * clamp(1 - air.k * 4, 0, 1) } : {}) }); if (!r) return !apartNow && F3.hold(a); const u = 1 / z, smooth = g.imageSmoothingEnabled; g.imageSmoothingEnabled = true; if (!h.dead && !h.isCorpse && !apartNow) pool(g, worn, t); if (lit) magic(g, h.weaponEnchant, theme, built.get(a.key)?.lines || [], bones, yaw, PX * size, t, true); F3.lay(g, r, u); if (lit) magic(g, h.weaponEnchant, theme, built.get(a.key)?.lines || [], bones, yaw, PX * size, t); g.imageSmoothingEnabled = smooth; return true;
  }
  // ---- enchanted weapons ------------------------------------------------------------------------------------------------------------------------------
  // The line of each weapon from the grip to its tip, per hand, and five effects that follow it: what lies behind the figure is drawn before it, the rest after it.
  function blades(d, cls) {
    const out = []; for (const b of cls === 'warrior' ? [RIGHT] : [RIGHT, LEFT]) { const V = []; for (let i = 0; i < d.nv; i += 2) if (d.J[0][i] === b) V.push([d.P[i * 3], d.P[i * 3 + 1], d.P[i * 3 + 2]]); if (V.length < 20) continue;
      const m = [0, 1, 2].map(k => V.reduce((s, v) => s + v[k], 0) / V.length); let a = [.3, .8, .5]; for (let n = 0; n < 24; n++) { const q = [0, 0, 0]; for (const v of V) { const e = (v[0] - m[0]) * a[0] + (v[1] - m[1]) * a[1] + (v[2] - m[2]) * a[2]; for (let k = 0; k < 3; k++) q[k] += (v[k] - m[k]) * e; } const l = hypot(...q) || 1; a = q.map(x => x / l); }
      const s = V.map(v => (v[0] - m[0]) * a[0] + (v[1] - m[1]) * a[1] + (v[2] - m[2]) * a[2]), lo = min(...s), hi = max(...s), N = 7, bins = Array.from({ length: N }, () => [0, 0, 0, 0]); V.forEach((v, i) => { const q = bins[min(N - 1, floor((s[i] - lo) / (hi - lo + 1e-6) * N))]; for (let k = 0; k < 3; k++) q[k] += v[k]; q[3]++; });
      const P = bins.filter(q => q[3]).map(q => q.slice(0, 3).map(x => x / q[3])); P[0] = P[0].map((x, k) => x - a[k] * (hi - lo) / 16); P[P.length - 1] = P[P.length - 1].map((x, k) => x + a[k] * (hi - lo) / 16); const h = [(b === RIGHT ? -1 : 1) * GRIP[0], GRIP[1], GRIP[2]], far = p => hypot(...p.map((x, k) => x - h[k])); if (far(P[0]) > far(P[P.length - 1])) P.reverse(); out.push({ b, P, L: hi - lo }); }
    return out;
  }
  const spots = new Map(); function spot(r, g, b, core = 0) { const k = [r, g, b, core].join(); let c = spots.get(k); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), G = q.createRadialGradient(32, 32, 0, 32, 32, 32), at = (o, a, w = 0) => G.addColorStop(o, `rgba(${[r, g, b].map(v => round(lerp(v, 255, w))).join()},${a})`); if (core) { at(0, 1, .95); at(.14, .95, .75); at(.30, .45, .2); at(.60, .12); } else { at(0, .62); at(.35, .30); at(.68, .08); } at(1, 0); q.fillStyle = G; q.fillRect(0, 0, 64, 64); spots.set(k, c); return c; }
  const dot = (g, c, x, y, r, a = 1, sx = 1, turn = 0) => { if (a <= .01) return; g.globalAlpha = min(1, a); if (sx === 1) { g.drawImage(c, x - r, y - r, r * 2, r * 2); return; } g.save(); g.translate(x, y); g.rotate(turn); g.drawImage(c, -r * sx, -r, r * 2 * sx, r * 2); g.restore(); };
  const chance = n => { const s = sin(n * 127.1 + 11.7) * 43758.5453; return s - floor(s); }, glint = (g, x, y, r, a, col) => { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); for (let i = 0; i < 8; i++) { const q = i * PI / 4, e = i % 2 ? r * .13 : i % 4 ? r * .55 : r; g.lineTo(x + sin(q) * e, y - cos(q) * e); } g.fill(); };
  const face = (g, P, col) => { g.fillStyle = col; g.beginPath(); for (const p of P) g.lineTo(p[0], p[1]); g.closePath(); g.fill(); };
  // each: back(g, W, m, t) behind the figure, front(...) before it. W.at(u) = a place on the weapon (0 the grip, 1 the tip), W.n = sideways, W.d = along; m = one metre in the picture
  const MAGIC = {
    double_tap: {      // two quick runners of light chase each other along the blade and flash at the tip
      front(g, W, m, t, k) { g.globalCompositeOperation = 'lighter'; const c = spot(255, 190, 40, 1), T = t * 1.05 + k * .37; for (let j = 0; j < 2; j++) { const p = (((T - j * .17) % 1) + 1) % 1, head = clamp(p / .52, 0, 1) ** 1.25 * 1.02, off = (j ? -1 : 1) * .040 * sin(head * PI); if (p < .62) for (let i = 0; i < 16; i++) { const u = head - i * .026 * W.s; if (u < 0) break; const [x, y] = W.at(u), f = 1 - i / 16; dot(g, c, x + W.n[0] * off * m, y + W.n[1] * off * m, m * (.018 + .046 * f * f), f * clamp((.62 - p) / .1, 0, 1), 1.7, W.a); }
          const q = (p - .50) / .34; if (q > 0 && q < 1) { const [x, y] = W.at(1), e = sin(q * PI); dot(g, c, x, y, m * .15 * e, .75 * e); glint(g, x, y, m * (.10 + .16 * e), e * .95, '#fff6cf'); if (j) { g.globalAlpha = (1 - q) * .6; g.strokeStyle = '#ffd76a'; g.lineWidth = m * .014 * (1 - q) + .1; g.beginPath(); g.arc(x, y, m * (.05 + .20 * q), 0, PI * 2); g.stroke(); } } } } },
    shieldbreaker: {      // red-hot splinters break away from the blade and tumble off, embers rise
      front(g, W, m, t, k) { const c = spot(255, 52, 40, 1); for (let i = 0; i < 7; i++) { const v = t * .80 + i * .143 + k * .31, n = floor(v), p = v - n, r = chance(n * 9.1 + i * 3.7), s = r > .5 ? 1 : -1, [x0, y0] = W.at(.25 + .75 * chance(n * 5.3 + i)), e = 1 - (1 - p) ** 2.2, far = (.05 + .26 * e) * m, x = x0 + W.n[0] * s * far + W.d[0] * e * m * .10, y = y0 + W.n[1] * s * far + W.d[1] * e * m * .10 - m * .06 * e + m * .13 * p * p, a = clamp(p / .08, 0, 1) * clamp((1 - p) / .45, 0, 1), q = W.a + r * 6 + p * s * 5, L = m * (.085 + .055 * r) * (1 - .35 * p), w = L * .30;
          g.globalCompositeOperation = 'lighter'; dot(g, c, x, y, L * 1.5, a * .62); g.globalCompositeOperation = 'source-over'; g.globalAlpha = a; const C = cos(q), S = sin(q), P = (u, z) => [x + C * u - S * z, y + S * u + C * z]; face(g, [P(L, 0), P(-L * .15, w), P(-L * .8, 0)], '#c3121c'); face(g, [P(L, 0), P(-L * .15, -w), P(-L * .8, 0)], '#ff6a4a'); face(g, [P(L * .7, 0), P(-L * .1, -w * .35), P(-L * .5, 0), P(-L * .1, w * .25)], '#ffe3c4'); }
        g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 7; i++) { const v = t * .6 + i * .143, n = floor(v), p = v - n, [x, y] = W.at(chance(n * 2.3 + i * 7)); dot(g, c, x + sin(p * 7 + i) * m * .03, y - p * m * .30, m * .017, sin(p * PI) * .9); } } },
    lightning_rod: {      // arcs jump between places on the weapon, a few times a second, with a white core and blue light round it
      front(g, W, m, t, k) { g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; const tick = floor(t * 13) + k * 31; const z0 = clamp(W.L / .8, .45, 1); for (let j = 0; j < (W.L > .6 ? 3 : 2); j++) { const q = floor((tick + j * 2) / 3) * 3.3 + j * 17; if (chance(q + 5) < .22) continue; const a = chance(q) * .55, b = min(1, a + .30 + chance(q + 1) * .45), A = W.at(a), e = j === 2 ? W.at(a).map((v, i) => v + (W.n[i] * (chance(q + 2) > .5 ? 1 : -1) * .22 + W.d[i] * .16) * m) : W.at(b), N = 7, P = []; for (let i = 0; i <= N; i++) { const u = i / N, w = j === 2 ? [lerp(A[0], e[0], u), lerp(A[1], e[1], u)] : W.at(lerp(a, b, u)), z = i && i < N ? (chance(q * 1.7 + i * 2.9 + tick) - .5) * .15 * z0 * m + (j < 2 ? sin(u * PI) * .05 * m * (j ? 1 : -1) : 0) : 0; P.push([w[0] + W.n[0] * z, w[1] + W.n[1] * z]); }
          const f = .65 + .35 * chance(tick * 1.3 + j); for (const [w, c, o] of [[.072, '#1c6dff', .22], [.030, '#4fc0ff', .60], [.011, '#f2fcff', 1]]) { g.lineWidth = w * m * (.55 + .45 * z0); g.strokeStyle = c; g.globalAlpha = o * f; g.beginPath(); for (const p of P) g.lineTo(p[0], p[1]); g.stroke(); } const c = spot(70, 170, 255, 1); dot(g, c, ...P[0], m * .045 * z0, f); dot(g, c, ...P[N], m * .065 * z0, f); }
        const c = spot(120, 210, 255, 1); for (let i = 0; i < 5; i++) { const v = t * 1.9 + i * .2, n = floor(v), p = v - n, [x, y] = W.at(chance(n * 3.1 + i * 5)), s = chance(n + i * 9) * 6.3; dot(g, c, x + cos(s) * m * .22 * p, y + sin(s) * m * .22 * p + m * .10 * p * p, m * .016, 1 - p); } } },
    prism_echo: {      // cut crystals circle the weapon, each with a paler echo behind it
      both(g, W, m, t, k, back) { const n = W.L > .75 ? 7 : 5; for (let i = 0; i < n; i++) for (const e of [.30, 0]) { const a = t * 1.45 + i * PI * 2 / n * 2 + k * 2 - e * 1.3, z = sin(a); if (z < 0 !== back) continue; const u = .22 + .74 * (i + .5) / n, [X, Y] = W.at(u), r = .165 + .025 * sin(i * 5), x = X + W.n[0] * cos(a) * r * m, y = Y + W.n[1] * cos(a) * r * m + z * m * .06, L = m * (.080 + .018 * (i % 3)) * W.z * (1 + .22 * z) * (e ? .85 : 1), q = .25 * sin(t * 1.1 + i * 2), h = [['#d9fbff', '#58cdf2', '#2479c2'], ['#ffe6fd', '#f07be6', '#9a37ae'], ['#efe6ff', '#a98aff', '#5a3cc4']][i % 3], C = cos(q), S = sin(q), P = (v, w) => [x + C * v + S * w, y - S * v + C * w], w = L * (.30 + .26 * abs(cos(a * 1.5 + i))), fade = e ? .38 : 1;
          g.globalCompositeOperation = 'lighter'; dot(g, spot(...[[90, 200, 255], [255, 110, 235], [150, 110, 255]][i % 3]), x, y, L * 1.8, .70 * fade); g.globalCompositeOperation = 'source-over'; g.globalAlpha = fade * (back ? .85 : 1); face(g, [P(0, -L), P(-w, -L * .2), P(0, L)], h[1]); face(g, [P(0, -L), P(w, -L * .2), P(0, L)], h[2]); face(g, [P(0, -L), P(-w, -L * .2), P(-w * .1, -L * .02), P(w * .35, -L * .25)], h[0]); if (!e && !back) { g.globalCompositeOperation = 'lighter'; const s = max(0, sin(t * 2.3 + i * 2.1)) ** 8; if (s > .05) glint(g, x - w * .3, y - L * .4, L * 1.5 * s, s, '#ffffff'); } } } },
    cairnstrike: {      // stones with glowing cracks float round the weapon, grit trickles down
      both(g, W, m, t, k, back) { const n = W.L > .75 ? 6 : 5; for (let i = 0; i < n; i++) { const a = t * .95 + i * 2.4 + k, z = sin(a); if (z < 0 !== back) continue; const [X, Y] = W.at(.20 + .76 * (i + .5) / n), r = .175 + .03 * sin(i * 3.1), x = X + W.n[0] * cos(a) * r * m, y = Y + W.n[1] * cos(a) * r * m + z * m * .05 + sin(t * 2.2 + i * 1.9) * m * .012, R = m * (.050 + .024 * chance(i * 3.3)) * W.z * (1 + .2 * z), turn = t * .5 * (i % 2 ? 1 : -1) + i, P = Array.from({ length: 7 }, (_, j) => { const q = turn + j * PI * 2 / 7, l = R * (.78 + .34 * chance(i * 7 + j * 1.3)); return [x + cos(q) * l, y + sin(q) * l * .9]; }), c = [x - R * .12, y - R * .22];
          g.globalCompositeOperation = 'lighter'; dot(g, spot(255, 130, 40), x, y, R * 2.2, .70); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; face(g, P.map(p => [x + (p[0] - x) * 1.16, y + (p[1] - y) * 1.16]), '#2a1a12'); for (let j = 0; j < 7; j++) { const A = P[j], B = P[(j + 1) % 7], l = clamp(.5 - ((A[1] + B[1]) / 2 - y) / R * .42 - ((A[0] + B[0]) / 2 - x) / R * .22, 0, 1); face(g, [c, A, B], `rgb(${[[70, 47, 36], [203, 166, 132]].reduce((q, w) => q.map((v, e) => round(lerp(v, w[e], l)))).join()})`); }
          g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.globalAlpha = .75 + .25 * sin(t * 4 + i); for (const [w, col] of [[.30, '#c2400a'], [.12, '#ffd27a']]) { g.strokeStyle = col; g.lineWidth = R * w; g.beginPath(); g.moveTo(...P[1].map((v, e) => lerp([x, y][e], v, .8))); g.lineTo(...c); g.lineTo(...P[4].map((v, e) => lerp([x, y][e], v, .7))); g.stroke(); } }
        if (back) return; g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 9; i++) { const v = t * 1.1 + i * .111, q = floor(v), p = v - q, [x, y] = W.at(.15 + .85 * chance(q * 4.7 + i)), s = m * (.009 + .011 * chance(i)); g.globalAlpha = clamp((1 - p) * 2.4, 0, 1); g.fillStyle = i % 3 ? '#8a5d3f' : '#ffb35c'; const X = x + (chance(q + i * 2) - .5) * m * .12, Y = y + m * .36 * p * p; g.fillRect(X - s, Y - s, s * 2, s * 2); } } },
  };
  function magic(g, id, theme, lines, bones, yaw, m, t, back = false) {
    const fx = MAGIC[id] || MAGIC.double_tap, c = cos(yaw), s = sin(yaw), C = cos(PI / 6), S = sin(PI / 6), still = matchMedia('(prefers-reduced-motion: reduce)').matches; g.save();
    lines.forEach((l, k) => { const Q = l.P.map(p => { const [x, y, z] = F3.M.at(bones[l.b], p), X = x * c + z * s, Z = -x * s + z * c; return [X * m, -(y * C - Z * S) * m]; }), at = u => { const q = clamp(u, 0, 1) * (Q.length - 1), i = min(Q.length - 2, floor(q)), f = q - i; return [lerp(Q[i][0], Q[i + 1][0], f), lerp(Q[i][1], Q[i + 1][1], f)]; }, A = Q[0], B = Q[Q.length - 1], dx = B[0] - A[0], dy = B[1] - A[1], h = hypot(dx, dy), d = h > m * .06 ? [dx / h, dy / h] : [0, -1], W = { at, d, n: [-d[1], d[0]], a: atan2(d[1], d[0]), L: l.L, s: clamp(.8 / l.L, .6, 2), z: clamp(l.L / .7, .72, 1) };
      if (back) { const o = spot(...theme.rgb), n = l.L > .75 ? 9 : 6, p = .84 + .16 * sin(t * 2.6 + k); for (const [mode, r, a] of [['source-over', .22, .36], ['lighter', .28, .42]]) { g.globalCompositeOperation = mode; for (let i = 0; i < n; i++) { const [x, y] = at((i + .5) / n); dot(g, o, x, y, r * m * (.92 + .10 * sin(t * 1.9 + i * 1.3)), a * p); } } }
      if (!still) { if (fx.both) fx.both(g, W, m, t, k, back); else if (!back) fx.front(g, W, m, t, k); } }); g.restore();
  }
  const BIG = [1.24, 1.25], TALL = 1.10, REACH = { mage: 2.1, warrior: 2.0, assassin: 1.9, priest: 2.0, hunter: 2.0 };
  // the same figure drawn elsewhere (a portrait) without disturbing how it is moving in the world
  let apartNow = false; function apart(sprite, fn) { const was = acts.get(sprite); acts.delete(sprite); apartNow = true; try { return F3.alone(fn); } finally { apartNow = false; if (was) acts.set(sprite, was); else acts.delete(sprite); } }
  function bust(sprite, S) {      // head and shoulders on a square canvas, or null while the model is still coming in
    if (!F3.on || !CLASS(sprite)) return null; const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), z = S / 56, up = sprite.look.race === 'gnome' ? 74 : 101; g.translate(S / 2, S / 2 + up * z); g.scale(z * 1.3, z * 1.3); return apart(sprite, () => draw(sprite, g, { fx: 1, fy: .62 }, 1.2, 1.3)) ? c : null;
  }
  function hairdo(C, look, S, near) {      // the same for a hairstyle in the picker: a bare head, and room for what stands up from it; `near`: only the face
    if (!F3.on || !TIME[look.class]) return null; const sprite = { constructor: C, look, equipment: {}, worn: {} }, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), z = S / (near ? 34 : 53), up = look.race === 'gnome' ? (near ? 64 : 74) : near ? 87 : 101; g.translate(S / 2, S / 2 + up * z); g.scale(z * 1.3, z * 1.3);
    return apart(sprite, () => draw(sprite, g, { fx: 1, fy: .62 }, 1.2, 1.3)) ? c : null;
  }
  // ---- townspeople: who they are comes from people.json (one short list of pieces and colours each, made from their own drawings' descriptions) ---------
  const FIX = { wood: ['#33221a', '#5e4030', '#8c6344', '#bd9268'], gold: ['#6e4a12', '#a87820', '#deb045', '#fff0b0'], steel: ['#3a4452', '#66727f', '#a4b0bc', '#eef4fa'], leather: ['#2c1d16', '#4e3426', '#7a5438', '#a87e58'], paper: ['#9a8a6c', '#cbbc9c', '#efe5cb', '#fffbf0'], fur: ['#7c7468', '#aaa294', '#d8d0c2', '#f8f4ea'], red: ['#5a1a18', '#8e2c26', '#c44638', '#f08c76'], green: ['#23401e', '#3a662c', '#5f9446', '#a4cc7c'], coal: ['#15161c', '#2a2c36', '#454856', '#747888'], blue: ['#1c3060', '#2e4e8e', '#5078c0', '#98b6ec'], bread: ['#5e3c1c', '#8f6430', '#c4934e', '#eccb8c'], shirt: ['#8c806a', '#bcb098', '#e6dcc6', '#fffaee'], plume: ['#7a7e8c', '#b4b8c6', '#e8ebf4', '#ffffff'] };
  let cast = null; const crowd = new Map(), souls = new WeakMap(), IRIS = ['#5a7ca8', '#6a5038', '#4f7a52', '#7a6a9a', '#8a6a34', '#4a4a56'], sum = s => { let h = 7; for (const c of s) h = h * 31 + c.charCodeAt(0) >>> 0; return h; };
  function casting() { if (!cast) { cast = {}; const v = window.Folk3D.version; fetch(DIR + 'people.json' + (v ? '?v=' + v : '')).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(j => { cast = j; }).catch(() => { cast = { people: {} }; }); } return cast.people; }
  // Match cuts to the garment and what is worn over it. Only explicitly
  // adult female designs can use a top that replaces the shirt and sleeves.
  function townCut(d) {
    if (!d.f || d.child !== 0) return;
    const has = n => d.p.includes(n);
    const apron = has('apron_short') || has('apron_long');
    switch (d.p.find(n => n.startsWith('coat_'))) {
      case 'coat_armor': return has('over_tabard') ? 'vanguard' : 'scallop';
      case 'coat_gown': return has('neck_fur') || has('neck_mantle') ? 'star' : 'crescent';
      case 'coat_robe': return has('hat_veil') || apron ? 'dawn' : 'star';
      case 'coat_dress': return apron ? 'petal' : 'crescent';
      case 'coat_vest': return has('back_quiver') ? 'twin' : 'duelist';
      case 'coat_long': return has('back_cape') ? 'shadow' : 'ranger';
      case 'coat_tunic':
        if (has('over_tabard')) return 'vanguard';
        if (has('back_quiver') || has('chest_strap')) return 'ranger';
        return apron ? 'duelist' : 'leaf';
    }
  }
  // The shared tops include a lining for player belts. Town skirts already
  // fill that space. Omit the low accent disc without changing player indices.
  const townTops = new WeakMap();
  function townTop(top) {
    if (townTops.has(top)) return townTops.get(top);
    const keep = [];
    const lining = i => top.K[i] === 202 && top.P[3 * i + 1] < .99;
    for (let i = 0; i < top.ni; i += 3) {
      const a = top.I[i], b = top.I[i + 1], c = top.I[i + 2];
      if (!lining(a) || !lining(b) || !lining(c)) keep.push(a, b, c);
    }
    const result = { ...top, ni: keep.length, I: Uint32Array.from(keep) };
    townTops.set(top, result);
    return result;
  }
  const townLayer = n => /^(coat_|apron_|over_tabard$)/.test(n);
  function townParts(d, cut) {
    const fitted = d.f && !d.child;
    const piece = n => {
      if (cut && (n === 'neck_mantle' || n === 'over_cloak')) return 'p_' + n + '_open';
      const suffix = cut ? '_waist' : '_f';
      return 'p_' + n + (fitted && townLayer(n) ? suffix : '');
    };
    const names = ['body_kind_' + (d.f ? 'f' : 'm'),
      ...(cut ? ['fit_' + cut] : ['body_sleeves', shirtFor(fitted)]), 'body_hands',
      ...(d.tail ? [] : ['body_trousers', 'body_boots']),
      ...(d.top ? ['body_hair_' + (d.top === 'part' ? 'neat' : d.top)] : []), ...d.p.map(piece)];
    return names.map(want);
  }
  function person(design, own) {      // the model of one design (recoloured for `own` = { skin, hair, cloth }), null while pieces are on their way, undefined when there is none
    const who = casting(); if (!who) return null; const d = who[design]; if (!d) return undefined; const key = 'soul ' + design + (own ? '|' + own.skin + own.hair + own.cloth : ''), b = crowd.get(key); if (b) { b.seen = ++turnNo; return b; }
    let cut = townCut(d), parts = townParts(d, cut);
    // Fall back to the entire old outfit if a fitted layer is unavailable.
    if (cut && parts.some(p => p.state < 0)) {
      cut = null;
      parts = townParts(d);
    }
    if (parts.some(p => !p.state)) return null;
    if (parts[0].state < 0) return undefined;
    const R = {}; for (const k in d.r) R[k] = cast.ramps[d.r[k]]; const shades = (c, l) => l.map(q => '#' + hex(c).map(v => min(255, round(q < 1 ? v * q : v + (255 - v) * (q - 1))).toString(16).padStart(2, '0')).join('')); if (own?.skin) R.skin = shades(own.skin, [.62, .82, 1, 1.25]); if (own?.hair) R.hair = shades(own.hair, [.5, .75, 1, 1.3]); if (own?.cloth) R.cloth = shades(own.cloth, [.45, .7, 1, 1.45]);
    const colours = { skin: R.skin[2], hair: R.hair[2], iris: IRIS[sum(design) % IRIS.length], pants: d.pants, shirt: d.sh, boots: d.boots };
    const list = parts.filter(p => p.d).map(p => ({ d: p.d }));
    if (cut) {
      const primary = d.p.includes('coat_armor') ? 'armor' : 'cloth';
      const palette = [primary, 'sash', 'trim', 'accent'].map(k => [(R[k] || R.cloth)[2], false]);
      const torso = list.find(q => q.d.upperBody);
      torso.d = paintTop(townTop(torso.d), palette);
    }
    const covers = list.filter(l => /^(coat|over)/.test(l.d.part)).map(l => l.d);
    const filled = list.map(({ d: q }) => q.ramps && typeof q.ramps[0] === 'string' ? { d: { ...q, ramps: q.ramps.map(n => R[n] || FIX[n] || R.cloth) } } : { d: q }), name = 'folk ' + key; F3.add(name, join(filled, { her: !!d.f, child: d.child, rigid: !!cut || d.p.includes('coat_armor'), colours, cover: cover(covers) })); const o = { name, d, seen: ++turnNo }; crowd.set(key, o);
    if (crowd.size > 90) { const [k, e] = [...crowd].sort((a, c) => a[1].seen - c[1].seen)[0]; F3.drop?.(e.name); crowd.delete(k); } return o;
  }
  const HOLD = {
    '': (P, b) => ({ ...P, aR: [.04 + b * .012, .06, .13], fR: [-.24, .10, 0], hR: [0, 0, 0], aL: [.02 - b * .012, -.06, -.13], fL: [-.28, -.10, 0], hL: [0, 0, 0] }),
    pole: (P, b) => ({ ...P, aL: [-.32 - b * .010, .10, -.12], fL: [-1.16 + b * .01, -.05, 0], hL: [-.06, 0, 0], aR: [.04 + b * .012, .06, .13], fR: [-.24, .10, 0], hR: [0, 0, 0] }),
    tool: (P, b) => ({ ...P, aR: [-.10 - b * .012, -.08, .12], fR: [-1.32 + b * .014, .08, 0], hR: [-.12, 0, 0], aL: [.02 - b * .012, -.06, -.13], fL: [-.28, -.10, 0], hL: [0, 0, 0] }),
    tray: (P, b, reach = 0) => ({ ...P, chest: [.02, 0, 0], spine: [.02, 0, 0], aR: [-.30 - reach, .16, .05], fR: [-1.06 + reach, .62, 0], hR: [-.20, 0, 0], aL: [-.30 - reach, -.16, -.05], fL: [-1.06 + reach, -.62, 0], hL: [-.20, 0, 0] }),
  };
  const GUARD = { L: P => ({ ...P, aL: [-.22, -.10, -.30], fL: [-1.05, -1.05, 0], hL: [0, 0, 0] }), R: P => ({ ...P, aR: [-.22, .10, .30], fR: [-1.05, 1.05, 0], hR: [0, 0, 0] }) }, guard = (d, P) => d.p.includes('arm_shieldL') ? GUARD.L(P) : d.p.includes('arm_shieldR') ? GUARD.R(P) : P;      // the shield held in front
  const gait = d => (d.p.some(q => /^coat_(dress|gown|robe)/.test(q)) ? .52 : 1);      // in a long skirt the steps are short and quick
  function stance(d, t, move, u, talk) {
    const b = sin(t * 1.7), hold = HOLD[d.hold] || HOLD[''];
    const h = (P, breath) => hold(P, breath, d.f && !d.child ? .20 : 0); if (move === 'walk') { const P = BASE.run(u), c = u * TAU, w = gait(d), arm = .34 * lerp(.45, 1, w), W = { ...P, y: P.y * .45, z: 0, pel: P.pel.map(v => v * .4), spine: P.spine.map(v => v * .4), chest: P.chest.map(v => v * .4), head: [-.03, 0, 0], feet: P.feet.map(f => [f[0] * .62 * w, f[1] * .42 * w, f[2] * .5 * w, f[3]]), cape: P.cape.map(v => v * .5) }, Q = h(W, 0); if (d.hold !== 'tray') { if (d.hold !== 'tool') Q.aR = [Q.aR[0] + sin(c) * arm, Q.aR[1], Q.aR[2]]; if (d.hold !== 'pole') Q.aL = [Q.aL[0] - sin(c) * arm, Q.aL[1], Q.aL[2]]; } return guard(d, Q); }
    const s = sin(t * .53), I = BASE.idle(t), P = h({ ...I, pel: [0, s * .03, .012 * s], spine: [.015 + b * .008, 0, 0], chest: [.01 + b * .014, 0, 0], head: [-.05 - b * .01, sin(t * .31) * .20, sin(t * .43) * .03], feet: [[-.02, 0, 0, -.20], [.03, 0, 0, .20]] }, b);
    if (talk) { P.head = [-.05 + sin(t * 5.1) * .045, sin(t * 1.3) * .10, sin(t * 2.3) * .05]; if (d.hold !== 'tray') { const g = .5 + .5 * sin(t * 2.6), q = d.hold === 'pole' ? 'R' : 'L', m = q === 'R' ? 1 : -1; P['a' + q] = [-.30 - g * .20, m * .05, m * .22]; P['f' + q] = [-1.05 - g * .45, m * -.15, 0]; P['h' + q] = [-.3, 0, m * .25 * g]; } }
    return guard(d, P);
  }
  function npc(g, n, t, talk, portrait, design, own) {      // g stands at the feet
    if (!F3.on || n.look?.species && n.look.model) return false; const m = person(design, own); if (!m) return m === null && !portrait && F3.hold(n); const d = m.d; let a = souls.get(n); if (!a) souls.set(n, a = { t, x: n.x, y: n.y, v: 0, yaw: null, phase: sum(n.id || design) % 100 / 100, k: 0 });
    const dt = clamp(t - a.t, 0, .1); if (!portrait) { a.t = t; let step = hypot(n.x - a.x, n.y - a.y); const dx = n.x - a.x, dy = n.y - a.y; a.x = n.x; a.y = n.y; if (step > 2) step = 0; if (dt) a.v += (step / dt - a.v) * (1 - Math.exp(-dt * 8)); const H = window.Field?.hero, near = H && hypot(H.x - n.x, H.y - n.y) < 3.2, to = step > .002 ? F3.yawOf(dx, dy) : H && (talk || near) ? F3.yawOf(H.x - n.x, H.y - n.y) : a.v > .15 ? a.yaw : (sum(n.id || design) % 7 - 3) * .16; const old = a.yaw ?? to; a.yaw = F3.turnTo(old, to ?? 0, a.yaw === null ? 1 : 1 - Math.exp(-dt * 7)); a.phase += step * TILE / (1.35 * gait(d) * (d.child ? .74 : 1)); a.k = clamp(a.k + (a.v > .15 ? dt : -dt) * 6, 0, 1); }
    const at = t + (sum(n.id || design) % 100) * .37, k = portrait ? 0 : ease(a.k); let P = k < 1 ? stance(d, at, 'idle', 0, talk) : null; if (k > 0) { const W = stance(d, at, 'walk', a.phase); P = P ? mixP(P, W, k) : W; } P = { ...P, big: BIG[d.f] * (d.child ? 1.14 : 1), ...(d.child ? { scale: .74 } : {}) }; let up = 0, yaw = portrait ? .22 : a.yaw;
    if (d.tail) { up = .16 + .05 * sin(at * 1.7); P.pel = [P.pel[0] + k * .35, P.pel[1], .05 * sin(at * 1.7)]; const w = at * (k > .5 ? 6 : 2.1), A = .10 + k * .16; P.tail = [A * sin(w), A * 1.6 * sin(w - .9)]; }
    // someone standing about is drawn anew some fourteen times a second, not every frame; the picture goes along when the view moves
    const T = g.getTransform(), z = hypot(T.a, T.b) || 1, size = TALL, lift = up * PX * size, calm = !portrait && !talk && k === 0 && abs(a.yaw - (a.seen ?? 9)) < .004; if (!portrait) a.seen = a.yaw; const lay = r => { const smooth = g.imageSmoothingEnabled; g.imageSmoothingEnabled = true; F3.lay(g, r, 1 / z, lift); g.imageSmoothingEnabled = smooth; return true; };
    const same = calm && F3.still(a, PX * size * z); if (same) return lay(same);
    const bones = F3.people(P); if (d.tail) { const M = F3.M; for (const [i, j] of [[15, 0], [16, 1]]) { const c = i === 15 ? [0, .72, .03] : [.03, .34, -.02]; const r = M.rot(P.tail[j] * .5, 0, P.tail[j]); bones[i] = M.mul(bones[i === 15 ? 1 : 15], F3.about(c, r)); } }
    const r = F3.picture(m.name, bones, { who: portrait ? null : a, calm, yaw, px: PX * size * z, t, reach: /^pole|wings/.test(d.p.join(' ')) || d.hold === 'pole' || d.p.includes('back_wings') ? 2.15 : 1.7, base: .50, flash: [0, 0, 0, 0] }); if (!r) return !portrait && F3.hold(n); a.drawn = { bone: bones[5], yaw, lift, k: PX * size, child: d.child };
    return lay(r);
  }
  // Where the head of someone just drawn is, for the seasons' hats and bows (the same socket the sprites give).
  function head(n) {
    const d = souls.get(n)?.drawn; if (!d || !F3.on) return null; const c = Math.cos(d.yaw), s = sin(d.yaw), at = p => { const [x, y, z] = F3.M.at(d.bone, p); return [(x * c + z * s) * d.k, -(y * .866 - (z * c - x * s) * .5) * d.k - d.lift]; };
    const crown = at([0, 1.775, -.02]), brow = at([0, 1.625, .135]), neck = at([0, 1.355, .10]), w = d.child ? .86 : 1; return { x: crown[0], y: crown[1], width: 17 * w, hair: 16 * w, collar: neck[1], top: crown[0], brow: brow[1], mirrored: sin(d.yaw) < 0 };
  }
  window.Folk3D = { ownArt, setCloak, dancing, settle, heldBy: key => built.get(key)?.held || [], head,  npc: F3.arriving(npc), person, stance, crowd, draw, bust, hairdo, get on() { return F3.on; }, want, files, model, recipe, pose, riding, steed, decode, version: 'd70ab934ee' };
})();
