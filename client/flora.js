'use strict';
// Trees, bushes and flowers of the temperate zones, built once per species and variant from leaf masses on real limbs.
// A crown is a set of lobes; every lobe is its own small canvas, so the wind can move them against each other. The light comes from the
// upper left (like the buildings' walls), shadows fall to the lower right and are drawn for the whole scene in one layer.
(() => {
  const TAU = Math.PI * 2, SCALE = 2;
  const LX = -.52, LY = -.70, LZ = .49;                      // toward the light: left, up, toward the viewer
  const SUNX = .34, SUNY = .15;                              // where a point at height h throws its shadow: h * (SUNX, SUNY)
  const rngf = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const fine = () => window.Water?.software ? Math.min(SCALE, Math.max(1.1, (window.devicePixelRatio || 1) * 1.1)) : SCALE;      // a machine without a graphics chip gets pictures the size it shows them
  // An emptied picture still costs the browser some 50 kB until it gets round to clearing it, and a jump across the world empties hundreds: they are used again instead.
  const spare = [], free = c => { if (!c || c.spare) return; c.width = c.height = 1; if (spare.length < 120) { c.spare = true; spare.push(c); } }, sheet = () => { const c = spare.pop(); if (!c) return document.createElement('canvas'); c.spare = false; return c; };
  // The browser keeps every stroke that made a picture for as long as the picture lives: some 600 kB for a piece of ground. A finished picture is
  // therefore copied once, onto itself: the same pixels, and one stroke.
  const press = document.createElement('canvas'), settle = c => {
    if (!c || c.width < 24 || c.height < 24) return c; const g = c.getContext('2d'), T = g.getTransform(), w = c.width, h = c.height, q = press.getContext('2d'); press.width = w; press.height = h; q.drawImage(c, 0, 0);
    c.width = c.height = 1; c.width = w; c.height = h; g.drawImage(press, 0, 0); g.setTransform(T); press.width = press.height = 1; return c;
  };
  const canvas = (w, h, k = fine()) => { const c = sheet(); c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k)); const g = c.getContext('2d'); g.scale(k, k); return [c, g]; };

  // Palettes run from the deepest shade to the sunlit tip; the hue turns from blue-green to yellow on the way.
  const SPECIES = {
    oak:      { pal: ['#1f3a2b', '#2b4d2f', '#3a6234', '#4d7a39', '#659140', '#83a84b', '#a8c25e'], bark: ['#3b2c22', '#5b4433', '#7d6147', '#a18361'], h: 70, r: 108, lobes: 18, squash: .70, leaf: 6.2, trunk: 24, gap: .28, wild: 1.1,
      forms: [{}, { h: 80, r: 98, squash: .82 }, { h: 80, r: 116, squash: .58, lobes: 20, trunk: 28 }, { h: 74, r: 90, squash: .78, lobes: 15, trunk: 21 }, { h: 66, r: 112, squash: .62, lobes: 15, wild: 1.25 }, { h: 90, r: 102, squash: .74, lobes: 16, trunk: 27, wild: 1.15 }] },
    birch:    { pal: ['#2c4a2e', '#3c6234', '#527d3b', '#6c9743', '#8bb04f', '#abc662', '#cbdb80'], bark: ['#6d6a62', '#a9a596', '#dcd7c6', '#f4f0e2'], h: 180, r: 50, lobes: 21, squash: 1.66, leaf: 4.3, trunk: 11, gap: .46, wild: .5, airy: .62, white: true,
      forms: [{}, { h: 158, r: 44, lobes: 17 }, { h: 198, r: 47, lobes: 22 }, { h: 172, r: 58, lobes: 18, squash: 1.44 }, { h: 144, r: 52, lobes: 17, squash: 1.40 }, { h: 188, r: 53, lobes: 17, airy: .56 }] },
    willow:   { pal: ['#2b4530', '#3d5d35', '#54783c', '#6e9246', '#8caa55', '#aac069', '#c8d587'], bark: ['#372c22', '#574636', '#7a644c', '#9b8465'], h: 78, r: 92, lobes: 15, squash: .76, leaf: 5, trunk: 21, gap: .16, weep: true, wild: .75,
      forms: [{}, { h: 98, r: 80, squash: .98, lobes: 16, trunk: 19 }, { h: 64, r: 104, squash: .60, lobes: 17, trunk: 25 }, { h: 86, r: 72, squash: .86, lobes: 12, trunk: 16 }, { h: 90, r: 98, squash: .68, lobes: 13, trunk: 23, wild: 1.05 }, { h: 70, r: 84, squash: .90, lobes: 12, wild: 1.1 }] },
    apple:    { pal: ['#24402c', '#315532', '#426d38', '#58853f', '#719a48', '#90b056', '#b2c96d'], bark: ['#38291f', '#573f2f', '#785a42', '#98775a'], h: 48, r: 66, lobes: 13, squash: .80, leaf: 5.4, trunk: 13, gap: .26, wild: .95, fruit: ['#b8322c', '#d5503a', '#f08a5c'],
      forms: [{}, { h: 40, r: 75, squash: .64, lobes: 12 }, { h: 56, r: 57, squash: .98, lobes: 11, trunk: 11 }, { h: 45, r: 63, squash: .72, lobes: 9, trunk: 15 }, { h: 53, r: 71, squash: .70, lobes: 13 }, { h: 37, r: 58, squash: .88, lobes: 9 }] },
    linden:   { pal: ['#1d3b2c', '#285032', '#356838', '#46803e', '#5e9746', '#7dae51', '#a2c766'], bark: ['#352a22', '#524034', '#73594a', '#957a65'], h: 56, r: 68, lobes: 15, squash: 1.10, leaf: 5.6, trunk: 14, gap: .25, wild: .85,
      forms: [{}, { h: 64, r: 60, squash: 1.28, lobes: 14 }, { h: 50, r: 76, squash: .92, lobes: 14 }, { h: 58, r: 64, squash: 1.04, lobes: 11, trunk: 12 }, { h: 70, r: 70, squash: 1.06, lobes: 15, trunk: 16 }, { h: 52, r: 62, squash: .98, lobes: 12 }] },
    maple:    { pal: ['#2c1c22', '#43282b', '#5d3735', '#794b40', '#94634d', '#ad7f60', '#c5a17c'], bark: ['#33271f', '#503d30', '#6f5745', '#917660'], h: 58, r: 70, lobes: 15, squash: 1.0, leaf: 5.8, trunk: 14, gap: .26, wild: .9,
      forms: [{}, { h: 66, r: 64, squash: 1.10, lobes: 13 }, { h: 52, r: 78, squash: .84, lobes: 14 }, { h: 60, r: 62, squash: .98, lobes: 11 }, { h: 72, r: 74, squash: .96, lobes: 15, trunk: 16 }, { h: 54, r: 66, squash: .90, lobes: 11 }] },
    hawthorn: { pal: ['#20392a', '#2d4e30', '#3e6536', '#527c3d', '#6b9146', '#87a653', '#a6bd69'], bark: ['#33271e', '#4f3d2f', '#6b5442', '#87705a'], h: 10, r: 38, lobes: 9, squash: .72, leaf: 4.4, trunk: 6, gap: .05, bush: true, blossom: ['#d9cfb9', '#f4efe0', '#ffffff'] },
    // the drowned country's own: a dark weeping willow, a swamp cypress on a buttressed foot with lichen in its boughs, and a bramble brake
    mirewillow: { pal: ['#17291f', '#233d28', '#345431', '#4a6d3a', '#648646', '#829f56', '#a3b96c'], bark: ['#241d17', '#3f342a', '#5e5040', '#807058'], h: 84, r: 90, lobes: 15, squash: .74, leaf: 5, trunk: 23, gap: .16, weep: true, wild: .85, flare: 2.2,
      forms: [{}, { h: 104, r: 78, squash: .94, lobes: 15, trunk: 21 }, { h: 68, r: 102, squash: .60, lobes: 17, trunk: 27 }, { h: 92, r: 70, squash: .86, lobes: 12, trunk: 18 }, { h: 96, r: 96, squash: .68, lobes: 13, trunk: 25, wild: 1.1 }, { h: 74, r: 82, squash: .90, lobes: 12, wild: 1.15 }] },
    cypress:  { pal: ['#1b2c22', '#2a432c', '#3e5d36', '#577641', '#748f4f', '#94a962', '#b4c17c'], bark: ['#2b241e', '#4b3f35', '#6d5e50', '#948471'], h: 150, r: 64, lobes: 13, squash: .62, leaf: 4.2, trunk: 22, gap: .34, wild: 1.15, airy: .74, flare: 3.0, beard: true,
      forms: [{}, { h: 172, r: 58, squash: .74, lobes: 13 }, { h: 132, r: 74, squash: .50, lobes: 12, trunk: 25 }, { h: 160, r: 52, squash: .90, lobes: 11, trunk: 19 }, { h: 144, r: 70, squash: .56, lobes: 11, wild: 1.3 }, { h: 118, r: 60, squash: .66, lobes: 10, trunk: 20 }] },
    bramble:  { pal: ['#1a261d', '#273728', '#384c32', '#4d643c', '#677d49', '#87965a', '#a7ac72'], bark: ['#2a1c1c', '#4a3030', '#6b4844', '#8d6a5c'], h: 10, r: 62, lobes: 13, squash: .62, leaf: 5.4, trunk: 5, gap: .10, wild: 1.1, bush: true, canes: true, fruit: ['#2a1a33', '#4a2c56', '#a98bc0'] },
    hazel:    { pal: ['#213e2a', '#2f5530', '#417036', '#58893e', '#749f49', '#94b558', '#b7cc70'], bark: ['#3a2c20', '#584331', '#775d45', '#96795c'], h: 9, r: 38, lobes: 9, squash: .74, leaf: 5, trunk: 5, gap: .06, bush: true },
  };

  // ---------- one plant ----------
  // A broad tree grows as real ones do: the trunk splits below the crown into a few boughs of unequal length, and every bough carries its own cloud of
  // leaves. Forks show from below, sky and ground between the clouds, and no two outlines are alike.
  function boughs(S, rnd) {
    const lean = (rnd() - .5) * .34 * S.h, big = S.r * S.squash, cy = -S.h - big * .52, cx = lean * 1.35, wild = S.wild || .35, lobes = [], limbs = [], n = Math.max(4, Math.min(6, Math.round(S.lobes / 3.2))), per = Math.max(2, Math.round(S.lobes * .92 / n));
    const crotch = .60 + rnd() * .10, at = t => [lean * t * t, -S.h * t], turn = (rnd() - .5) * .30, order = Array.from({ length: n }, (_, i) => i), missing = rnd() < .5 ? -1 : 1;      // missing: the side the wind has been harder on
    for (const i of order) {
      const u = n === 1 ? 0 : i / (n - 1) * 2 - 1, th = u * 1.50 + turn + (rnd() - .5) * .34, z = (i % 2 ? .46 : -.40) * (1 - Math.abs(u) * .55) + (rnd() - .5) * .16, long = (.94 + (rnd() - .5) * .34 * wild) * (u * missing > .3 ? .84 : 1), X = cx + Math.sin(th) * S.r * .70 * long, Y = cy + big * .16 - Math.cos(th) * big * (z > 0 ? .34 : .66) * long;
      const t = crotch - .05 + (1 - Math.abs(u)) * .10 + rnd() * .05, from = at(t), w = S.trunk * (.70 - Math.abs(u) * .14), mid = [from[0] + (X - from[0]) * (.30 + Math.abs(u) * .22), from[1] + (Y - from[1]) * (.62 - Math.abs(u) * .24)];
      limbs.push({ from, mid, to: [X, Y], w, z: z > 0 ? 1 : -1 });
      for (let k = 0; k < per; k++) {
        const a = k * 2.39996 + rnd() * 1.1 + i, q = k ? .17 + rnd() * .13 : 0, r = S.r * (k ? .205 + rnd() * .10 : .295 + rnd() * .055), lx = X + Math.cos(a) * q * S.r * 1.28, ly = Y + Math.sin(a) * q * S.r * .92 * Math.min(1.15, S.squash + .2);
        lobes.push({ x: lx, y: ly, z: z * S.r * .8 + (k ? (rnd() - .35) * S.r * .22 : 0), r, ry: r * .80 });
        if (k && k < 3) { const b0 = .52 + rnd() * .26, bx = (1 - b0) * (1 - b0) * from[0] + 2 * b0 * (1 - b0) * mid[0] + b0 * b0 * X, by = (1 - b0) * (1 - b0) * from[1] + 2 * b0 * (1 - b0) * mid[1] + b0 * b0 * Y; limbs.push({ from: [bx, by], mid: [(bx + lx) / 2 + (rnd() - .5) * 6, (by + ly) / 2 - 3], to: [lx, ly], w: w * .44, z: z > 0 ? 1 : -1 }); }
      }
    }
    // a little shade behind the middle, high up, so that the crown holds together without closing its underside
    lobes.push({ x: cx, y: cy - big * .16, z: -S.r * .55, r: S.r * .27, ry: S.r * .22 });
    lobes.sort((p, q) => p.z - q.z || q.y - p.y); limbs.sort((p, q) => p.z - q.z); return { lean, lobes, limbs, cy, fork: crotch + .17 };
  }
  function skeleton(S, rnd) {
    if (!S.white && !S.bush) return boughs(S, rnd);
    const lean = (rnd() - .5) * (S.bush ? 0 : S.white ? .12 : .34) * S.h, lobes = [], limbs = [], n = S.lobes, big = S.r * S.squash;
    // The crown is an uneven envelope that starts below the fork; lobes sit under its skin, so limbs show where it opens at the bottom.
    const cy = S.bush ? -big * .62 : S.white ? -S.h * .74 : -S.h - big * .52, cx = lean * 1.35, notch = rnd() * TAU, bias = (rnd() - .5) * .26;
    for (let i = 0; i < n; i++) {
      const v = 1 - 1.72 * ((i + .5) / n), q = Math.sqrt(1 - Math.min(1, v * v)), a = i * 2.39996 + rnd() * .7 + notch, z = Math.sin(a) * q; if (z < -.72) continue;
      const wild = S.wild || .35, side = Math.cos(a) * q, taper = S.white ? (v > 0 ? 1 - v * .52 : 1 + v * .30) : 1, dent = .88 + (.16 + .14 * wild) * Math.sin(a * 2 + notch) + (rnd() - .5) * (.12 + .26 * wild);
      const r = S.r * (S.white ? .27 + rnd() * .17 : S.bush ? .34 - .07 * wild + rnd() * (.13 + .15 * wild) : .31 - .07 * wild + rnd() * (.13 + .15 * wild)) * (v > .7 ? .92 : 1);
      lobes.push({ x: cx + (side * (S.white || S.bush ? .70 : .80) + bias * v) * S.r * taper * dent, y: cy - v * big * .68 * (.92 - .14 * wild + rnd() * (.14 + .34 * wild)), z: z * S.r * .62, r, ry: r * (S.white ? 1.02 : .82) });
    }
    if (!S.white) lobes.push({ x: cx, y: cy + big * .04, z: -S.r * .2, r: S.r * (S.bush ? .52 : .40), ry: S.r * (S.bush ? .46 : .34) * S.squash });      // the shaded heart of the crown
    lobes.sort((p, q) => p.z - q.z || q.y - p.y);
    const forks = S.white ? 0 : 3 + (rnd() * 2 | 0), at = t => [lean * t * t, -S.h * t];
    for (let i = 0; i < forks; i++) { const u = (i + .5) / forks * 2 - 1 + (rnd() - .5) * .3, from = at(.86 + rnd() * .1); limbs.push({ from, mid: [from[0] + u * S.r * .22, from[1] - big * .22], to: [cx + u * S.r * .62, cy + big * (.10 + Math.abs(u) * .12)], w: S.trunk * (.62 - Math.abs(u) * .16), z: i % 2 ? -1 : 1 }); }
    for (const l of lobes) { const t = S.white ? Math.max(.34, Math.min(.96, -l.y / S.h - .10)) : .92, from = at(t), w = S.white ? S.trunk * .30 : S.trunk * .24; if (S.white || l.y > cy - big * .2) limbs.push({ from, mid: [(from[0] + l.x) * .5, (from[1] + l.y) * .5 - (S.white ? 10 : 4)], to: [l.x, l.y + l.ry * .2], w, z: l.z }); }
    return { lean, lobes, limbs, cy };
  }
  const mixHex = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

  function drawTrunk(g, S, K, rnd) {
    const w = S.trunk, H = S.h, lean = K.lean, B = S.bark, flare = S.flare || (S.white ? 1.35 : 1.75);
    const T = K.fork || 1.02;      // (a broad tree's trunk ends in its forks: it narrows away between the boughs)
    const side = (s, k) => { const t = k / 12, y = -t * H * T, bend = lean * (K.fork ? t * T : t) ** 2 + Math.sin(t * 5 + H) * w * .10; const ww = w * (K.fork && t > .70 ? 1 - Math.pow((t - .70) / .30, 1.4) * .86 : 1) * (S.white ? .20 + .80 * (1 - t) : .74 + .26 * (1 - t)) * (1 + (flare - 1) * Math.pow(1 - t, 7)) * .5 * (1 + (rnd() - .5) * .10); return [bend + s * ww, y]; };
    const L = [], R = []; for (let k = 0; k <= 12; k++) { L.push(side(-1, k)); R.push(side(1, k)); }
    for (const l of K.limbs) limb(g, l, B, l.z < 0 ? 0 : 1);
    const toes = [[-.92, 2.5], [-.55, 6.5], [-.2, 3.4], [.16, 8], [.52, 4], [.95, 5.5]].map(([a, b]) => [a * w * flare * .58, b * Math.min(1, w / 13) * (.8 + rnd() * .5)]);
    const body = () => { g.beginPath(); g.moveTo(toes[0][0], toes[0][1]); for (const p of L) g.lineTo(p[0], p[1]); for (const p of R.slice().reverse()) g.lineTo(p[0], p[1]); for (let i = toes.length - 1; i > 0; i--) { const A = toes[i], B2 = toes[i - 1]; g.lineTo(A[0], A[1]); g.quadraticCurveTo((A[0] + B2[0]) / 2, Math.min(A[1], B2[1]) - 3.5, B2[0], B2[1]); } g.closePath(); };
    body(); g.fillStyle = B[S.white ? 2 : 1]; g.strokeStyle = B[0]; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke(); g.fill();
    g.save(); body(); g.clip();
    // Round form: lit left third, shaded right half, both with a ragged border.
    const band = (from, to, col) => { g.fillStyle = col; g.beginPath(); for (let k = 0; k <= 12; k++) { const a = L[k][0], b = R[k][0], x = a + (b - a) * (from + (rnd() - .5) * .12); k ? g.lineTo(x, L[k][1]) : g.moveTo(x, 6); } for (let k = 12; k >= 0; k--) { const a = L[k][0], b = R[k][0]; g.lineTo(a + (b - a) * to + (to >= 1 ? w : 0), L[k][1] + (k ? 0 : 6)); } g.closePath(); g.fill(); };
    if (S.white) { band(.62, 1, B[1]); band(.84, 1, B[0]); band(.10, .40, B[3]);
      for (let i = 0; i < 17; i++) { const y = -6 - rnd() * H * .98, t = -y / H, x = lean * t * t + (rnd() - .5) * w * .9, ww = 2 + rnd() * w * .42; g.fillStyle = i % 4 ? '#4b4a45' : '#33322f'; g.beginPath(); g.ellipse(x, y, ww * .5, .9 + rnd() * 1.3, (rnd() - .5) * .3, 0, TAU); g.fill(); }
      g.fillStyle = '#4b463d'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(-w + rnd() * w * 2, 4); g.lineTo(-w * .5 + rnd() * w, -6 - rnd() * 20); g.lineTo(-w * .5 + rnd() * w + 3, 4); g.fill(); }
    } else {
      band(.56, 1, mixHex(B[0], B[1], .45)); band(.80, 1, B[0]); band(.06, .30, B[2]);
      for (let i = 0; i < w * 2.4; i++) {                      // bark: broken vertical ridges
        const t = rnd(), x = lean * t * t + (rnd() - .5) * w * (1.1 - .3 * t), y = -t * H, len = 5 + rnd() * 13, lit = x < -w * .05;
        g.strokeStyle = rnd() < .5 ? (lit ? B[3] : B[1]) : B[0]; g.globalAlpha = .55; g.lineWidth = .9 + rnd() * .9; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (rnd() - .5) * 4, y - len * .5, x + (rnd() - .5) * 3, y - len); g.stroke();
      } g.globalAlpha = 1;
    }
    if (K.fork) { g.restore(); g.save(); g.globalCompositeOperation = 'source-atop'; const q = g.createLinearGradient(0, K.cy + S.r * S.squash * .10, 0, -H * T * .62); q.addColorStop(0, 'rgba(16,26,24,.74)'); q.addColorStop(.55, 'rgba(16,26,24,.42)'); q.addColorStop(1, 'rgba(16,26,24,0)'); g.fillStyle = q; g.fillRect(-S.r * 2, -H * 1.1 - S.r * 2, S.r * 4, H * 1.1 + S.r * 2); g.restore(); return; }      // boughs lie in the crown's shade
    // The crown's own shade on the upper trunk.
    const sh = g.createLinearGradient(0, -H * 1.02, 0, S.white ? -H * .30 : -H * .30); sh.addColorStop(0, 'rgba(18,28,24,.62)'); sh.addColorStop(1, 'rgba(18,28,24,0)'); g.fillStyle = sh; g.fillRect(-w * 4, -H * 1.1, w * 8, H * .7);
    g.restore();
  }
  function limb(g, l, B, near) {
    const n = 9, P = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; P.push([u * u * l.from[0] + 2 * u * t * l.mid[0] + t * t * l.to[0], u * u * l.from[1] + 2 * u * t * l.mid[1] + t * t * l.to[1], l.w * (1 - t * .72)]); }
    const pass = (dx, dy, k, col) => { g.fillStyle = col; for (let i = 0; i < n; i++) { const [x, y, w] = P[i], [X, Y, W] = P[i + 1], a = Math.atan2(Y - y, X - x) + Math.PI / 2, c = Math.cos(a), s = Math.sin(a); g.beginPath(); g.moveTo(x + dx + c * w * k * .5, y + dy + s * w * k * .5); g.lineTo(X + dx + c * W * k * .5, Y + dy + s * W * k * .5); g.lineTo(X + dx - c * W * k * .5, Y + dy - s * W * k * .5); g.lineTo(x + dx - c * w * k * .5, y + dy - s * w * k * .5); g.closePath(); g.fill(); g.beginPath(); g.arc(X + dx, Y + dy, W * k * .5, 0, TAU); g.fill(); } };
    pass(0, 0, 1.35, B[0]); pass(0, 0, 1, near ? B[1] : mixHex(B[0], B[1], .5)); if (near) pass(-.8, -.8, .4, B[2]);
  }
  // A leaf is a small pointed blade; three shapes keep the texture from reading as dots.
  function leafAt(g, x, y, s, a) { const c = Math.cos(a), n = Math.sin(a), l = s * .5, w = s * .29; g.moveTo(x - c * l, y - n * l); g.quadraticCurveTo(x - n * w * 1.5, y + c * w * 1.5, x + c * l, y + n * l); g.quadraticCurveTo(x + n * w * 1.5, y - c * w * 1.5, x - c * l, y - n * l); }

  // All leaves of a lobe, sorted into tone buckets inside each depth step, so a lobe is a handful of fills instead of thousands.
  function lobeLeaves(S, K, l, rnd) {
    const out = [], R = S.r, n = 9 + Math.round(l.r / 5), crownTop = Math.min(...K.lobes.map(q => q.y - q.ry)), crownBot = Math.max(...K.lobes.map(q => q.y + q.ry));
    const tufts = []; for (let i = 0; i < n; i++) { const z = 1 - 1.15 * ((i + .5) / n), a = i * 2.39996 + rnd() * .8, q = Math.sqrt(Math.max(0, 1 - z * z)); tufts.push({ nx: Math.cos(a) * q, ny: Math.sin(a) * q, nz: z, r: l.r * (.34 + rnd() * .16), k: rnd() }); }
    tufts.sort((p, q) => p.nz - q.nz);
    for (const u of tufts) {
      const ux = l.x + u.nx * l.r * .74, uy = l.y + u.ny * l.ry * .74, uz = l.z + u.nz * l.r * .74, m = Math.round(u.r * u.r * .30 / (S.leaf * S.leaf) * 26 * (S.airy || 1));
      for (let i = 0; i < m; i++) {
        const a = rnd() * TAU, z = rnd() * 1.25 - .25, q = Math.sqrt(Math.max(0, 1 - z * z)), nx = Math.cos(a) * q, ny = Math.sin(a) * q, far = 1 + (rnd() < .08 ? .22 * rnd() : 0);
        const x = ux + nx * u.r * far, y = uy + ny * u.r * .88 * far, zz = uz + z * u.r;
        // Light: the tuft's own roundness, the lobe's, the whole crown's; then shade from lobes above and in front of the light.
        const own = nx * LX + ny * LY + z * LZ, lob = u.nx * LX + u.ny * LY + u.nz * LZ;
        const cx = (x - K.lean) / (R * 1.3), chy = (y - crownTop) / (crownBot - crownTop);
        let v = .40 + own * .26 + lob * .25 - cx * .11 - (chy - .42) * .34;
        for (const o of K.lobes) if (o !== l) { const dx = x + LX * o.r * .9 - o.x, dy = y + LY * o.r * .9 - o.y, dz = zz + LZ * o.r * .9 - o.z, dd = (dx * dx + dy * dy / .75 + dz * dz) / (o.r * o.r); if (dd < 1) v -= .20 * (1 - dd); }
        v += (rnd() - .5) * .13 + (u.k - .5) * .07;
        out.push({ x, y, d: z + u.nz * 1.6, v, a: S.weep ? Math.PI / 2 + (rnd() - .5) * .8 : Math.atan2(ny, nx) + (rnd() - .5) * 1.5, s: S.leaf * (.72 + rnd() * .6) });
      }
    }
    return out;
  }
  function paintLobe(g, S, K, l, rnd) {
    const leaves = lobeLeaves(S, K, l, rnd), P = S.pal, steps = 6;
    // Dark body first (with ragged leaves on its rim), so no gap shows the far side in the middle of a lobe.
    g.fillStyle = P[0]; g.beginPath(); for (const f of leaves) if (f.d < .9) leafAt(g, f.x + .8, f.y + 1.4, f.s * 1.5, f.a); g.fill();
    g.beginPath(); g.ellipse(l.x, l.y + 1, l.r * (.80 - S.gap), l.ry * (.80 - S.gap), 0, 0, TAU); g.fill();
    leaves.sort((p, q) => p.d - q.d);
    for (let s = 0; s < steps; s++) {
      const part = leaves.slice(Math.floor(leaves.length * s / steps), Math.floor(leaves.length * (s + 1) / steps)), by = P.map(() => []);
      for (const f of part) by[Math.max(0, Math.min(P.length - 1, Math.floor(f.v * P.length)))].push(f);
      by.forEach((list, i) => { if (!list.length) return; g.fillStyle = P[i]; g.beginPath(); for (const f of list) leafAt(g, f.x, f.y, f.s, f.a); g.fill(); });
    }
    if (S.weep) strands(g, S, l, rnd); if (S.beard) beard(g, l, rnd); if (S.canes) canes(g, l, rnd);
    const dots = S.fruit || S.blossom; if (dots) {
      const lit = leaves.filter(f => f.d > .5 && f.v > .22), n = S.fruit ? Math.round(l.r / 7) : Math.round(l.r / 2.4);
      for (let i = 0; i < n && lit.length; i++) { const f = lit[Math.floor(rnd() * lit.length)], r = S.fruit ? 3.1 : 1.5 + rnd() * .7; if (S.fruit) { g.fillStyle = P[0]; g.beginPath(); g.arc(f.x + .7, f.y + 1.2, r + .7, 0, TAU); g.fill(); } g.fillStyle = f.v > .42 ? dots[1] : dots[0]; g.beginPath(); g.arc(f.x, f.y, r, 0, TAU); g.fill(); g.fillStyle = dots[2]; g.beginPath(); g.arc(f.x - r * .35, f.y - r * .4, r * .38, 0, TAU); g.fill(); }
    }
  }
  function beard(g, l, rnd) {      // grey lichen hanging in tatters from the underside of a bough
    for (let k = 0; k < 3; k++) { const x0 = l.x + (rnd() - .5) * l.r * 1.5, y0 = l.y + l.ry * (.25 + rnd() * .45), n = 7 + rnd() * 8 | 0, len = 20 + rnd() * 38; for (let i = 0; i < n; i++) { const x = x0 + (rnd() - .5) * 13, q = len * (.35 + rnd() * .75) * (1 - Math.abs(x - x0) / 14); g.strokeStyle = ['#5d6a52', '#7b8867', '#98a37f', '#b3bb97'][rnd() * 4 | 0]; g.lineWidth = .8 + rnd() * .8; g.beginPath(); g.moveTo(x, y0); g.bezierCurveTo(x + (rnd() - .5) * 5, y0 + q * .3, x + (rnd() - .5) * 6, y0 + q * .7, x + (rnd() - .5) * 4, y0 + q); g.stroke(); } }
  }
  function canes(g, l, rnd) {      // long thorny shoots arching out of the brake
    for (let k = 0; k < 3; k++) { const s = rnd() < .5 ? -1 : 1, x = l.x + (rnd() - .5) * l.r, y = l.y + l.ry * .3, X = x + s * (18 + rnd() * 26), Y = y - 4 + rnd() * 20, mx = (x + X) / 2 + s * 4, my = y - 24 - rnd() * 22; for (const [c, w] of [['#2a1718', 2.4], [rnd() < .5 ? '#7d4a44' : '#6a5a3c', 1.3]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, X, Y); g.stroke(); } g.strokeStyle = '#b79a80'; g.lineWidth = .8; g.beginPath(); for (let i = 1; i < 9; i++) { const t = i / 9, u = 1 - t, px = u * u * x + 2 * u * t * mx + t * t * X, py = u * u * y + 2 * u * t * my + t * t * Y; g.moveTo(px, py); g.lineTo(px + (i % 2 ? 2 : -1), py + (i % 2 ? 1.5 : -3)); } g.stroke(); }
  }
  function strands(g, S, l, rnd) {      // a willow's hanging shoots: curtains of thin whips with leaves along them, ending in uneven tongues over the grass
    const n = Math.round(l.r * .80), ph = rnd() * TAU, foot = -16 - l.z * .10 + (l.z < 0 ? -22 : 0);
    for (let i = 0; i < n; i++) {
      const t = (i + rnd()) / n * 2 - 1, x0 = l.x + t * l.r * 1.02, y0 = l.y + Math.sqrt(Math.max(0, 1 - t * t)) * l.ry * (.05 + rnd() * .55), tongue = .5 + .5 * Math.sin(t * 5 + ph), full = Math.max(18, foot - y0), len = Math.min(118, full * (.42 + .46 * tongue + rnd() * .14)), lit = .50 - t * .22 - (l.x / S.r) * .10 + (rnd() - .5) * .30, sway = t * 6 + (rnd() - .5) * 4;
      const at = v => S.pal[Math.max(0, Math.min(5, Math.floor(v * 6.5)))]; g.strokeStyle = at(lit - .16); g.lineWidth = .9; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + sway, y0 + len * .4, x0 + sway * .8, y0 + len); g.stroke();
      for (const half of [0, 1]) { g.fillStyle = at(lit - half * .12); g.beginPath(); for (let k = 3 + half * len * .55; k < (half ? len : len * .55); k += 3.2) { const u = k / len, x = x0 + sway * (u < .5 ? u * 1.7 : .85), side = (k * 7 | 0) % 2 ? 1 : -1; leafAt(g, x + side * 1.5, y0 + k, 5.6 * (1 - u * .45), Math.PI / 2 - side * .45); } g.fill(); }
    }
  }

  const DRY = ['#3d3424', '#5a4c30', '#76643c', '#8f7c4a'], GRASS = ['#35592e', '#466f34', '#5a863b', '#719c43'];
  function blades(g, x, y, n, spread, h, rnd, cols = GRASS) {
    for (let k = 0; k < cols.length; k++) { g.fillStyle = cols[k]; g.beginPath(); for (let i = k; i < n; i += cols.length) { const a = (rnd() - .5) * 2, bx = x + a * spread, hh = h * (.55 + rnd() * .6) * (1 - Math.abs(a) * .35), lean = a * h * .35 + (rnd() - .4) * h * .3, w = .9 + rnd() * .7; g.moveTo(bx - w, y); g.quadraticCurveTo(bx - w * .4 + lean * .25, y - hh * .6, bx + lean, y - hh); g.quadraticCurveTo(bx + w * .9 + lean * .3, y - hh * .5, bx + w, y); } g.fill(); }
  }
  function footGrass(g, w, rnd, cols) { for (let i = 0; i < 6; i++) { const x = (rnd() - .5) * 2.1 * w; blades(g, x, 4 + (1 - Math.min(1, Math.abs(x) / w)) * 5, 5 + rnd() * 5 | 0, 3.5, 5 + rnd() * 6, rnd, cols); } }

  // ---------- small things that bend as one: flowers, reeds ----------
  const PETALS = [['#fdfaf0', '#dcd8cc', '#edc04a'], ['#f7d548', '#d9a52c', '#b9791f'], ['#93a9ec', '#6079c6', '#f2e6a0'], ['#ec9cc2', '#c1688f', '#f8dfe8'], ['#d6433c', '#9e2c2c', '#33241f']];
  function bloom(g, x, y, r, kind, rnd) {
    const [a, b, c] = PETALS[kind]; const n = kind === 4 ? 4 : 6, t0 = rnd() * TAU; for (const [col, dy, k] of [[b, .9, 1.02], [a, 0, 1]]) { g.fillStyle = col; g.beginPath(); for (let i = 0; i < n; i++) { const t = t0 + i / n * TAU, X = x + Math.cos(t) * r * .62, Y = y + dy + Math.sin(t) * r * .42; g.moveTo(X + r * .5 * k, Y); g.ellipse(X, Y, r * (kind === 4 ? .62 : .46) * k, r * (kind === 4 ? .5 : .33) * k, t, 0, TAU); } g.fill(); }
    g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r * .30, r * .24, 0, 0, TAU); g.fill();
  }
  const SPRIGS = {
    flowers: { box: [-44, -44, 88, 60], draw(g, v, rnd) {        // a loose drift: two kinds that grow together, low leaves, heads at every height
      const pair = [[0, 1], [3, 0], [2, 0], [4, 1], [1, 2], [0, 3]][v % 6], S = []; for (let i = 0; i < 13 + v % 4 * 4; i++) { const a = rnd() * TAU, q = Math.pow(rnd(), .85); S.push([Math.cos(a) * q * 36 + (v % 3 - 1) * 5, Math.sin(a) * q * 13, 7 + rnd() * 17 * (1.1 - q * .6), rnd() < .68 ? pair[0] : pair[1]]); }
      S.sort((a, b) => a[1] - b[1]); for (const [x, y, h, k] of S) { blades(g, x, y + 1, 6, 5, 8 + rnd() * 5, rnd, ['#456f35', '#5f9240', '#86b34f']); const lean = (rnd() - .4) * 5; g.strokeStyle = '#4c7a38'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * .2, y - h * .6, x + lean, y - h); g.stroke(); bloom(g, x + lean, y - h, 2 + rnd() * 2.1, k, rnd); }
    } },
    reeds: { box: [-34, -78, 68, 90], draw(g, v, rnd) {
      const cols = ['#3a5630', '#557638', '#789747', '#9db05c'], heads = [0, 2, 0, 1, 3, 0, 1, 2][v % 8], tall = .80 + rnd() * .5, wide = 13 + rnd() * 11; 
      for (let row = 0; row < 3; row++) { const y = -4 + row * 3.5; for (let c = 0; c < 5; c++) { const u = (c + rnd()) / 5 * 2 - 1; blades(g, u * wide * .8, y + (1 - u * u) * 4 - 3 + rnd() * 3, 4, wide * .42, (52 - row * 9 - Math.abs(u) * 14) * tall + rnd() * 7, rnd, row ? cols : cols.slice(0, 2)); }
        if (row === 1) for (let i = 0; i < heads; i++) { const x = (rnd() - .5) * wide * 1.5, h = (46 + rnd() * 22) * tall, l = (rnd() - .4) * 9; g.lineCap = 'round'; for (const [col, lw] of [['#2f4426', 3], ['#a8b066', 1.5]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - h * .6, x + l, y - h - 6); g.stroke(); } g.strokeStyle = '#3f2a1c'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x + l * .90, y - h * .95); g.lineTo(x + l * .72, y - h * .78); g.stroke(); g.strokeStyle = '#7d5735'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x + l * .90 - .8, y - h * .94); g.lineTo(x + l * .72 - .8, y - h * .79); g.stroke(); } }
    } },
  };
  const sprigs = new Map();
  function sprig(kind, v) { const n = kind === 'flowers' ? 12 : 8, k = kind + v % n; let p = sprigs.get(k); if (!p) { const D = SPRIGS[kind], [x, y, w, h] = D.box, [c, g] = canvas(w, h); g.translate(-x, -y); D.draw(g, v % n, rngf(4111 * (v % n + 1) + kind.length)); p = { c, x, y, w, h }; sprigs.set(k, p); } return p; }
  function drawSprig(g, kind, v, o, sx, sy, t, still, flip) {
    const p = sprig(kind, v), bend = still ? 0 : wind(o.x, o.y, t) * (.045 + .035 * Math.sin(t * 2.1 + o.x * 2.3 + o.y * 1.9)) * (kind === 'reeds' ? 1 : 1.3); g.save(); g.transform(flip ? -1 : 1, 0, -bend, 1, sx, sy); g.drawImage(p.c, p.x, p.y, p.w, p.h); g.restore();
  }

  // ---------- stones: a lump cut into planes, lit from the same side, sunk into the turf ----------
  const stones = new Map();
  function stone(size, v, ash = false) {      // ash: the dark, dry stone of a burnt land
    const own = ash?.pal ? ash : null, moon = ash === 'moon', key = size + '|' + v + (own ? own.id : moon ? 'm' : ash ? 'a' : ''); if (moon || own) ash = false;      // or { id, pal }: a stone in its own land's colours
    let p = stones.get(key); if (p) { p.stay = stay; return p; } const rnd = rngf(6151 * (v + 1) + size * 97), W = size, w = W * 2.9, h = W * 2.6, [c, g] = canvas(w, h), warm = v % 3 === 1; g.translate(w / 2, h - W * .62);
    const P = own ? own.pal : moon ? ['#25363c', '#465d63', '#6d878a', '#9bb3b0', '#cbdcd3'] : ash ? (warm ? ['#33282a', '#584540', '#806657', '#a5866f', '#c4a68c'] : ['#2c282c', '#4c454a', '#706669', '#92868a', '#b3a6a3']) : warm ? ['#4d463f', '#6f665a', '#958a78', '#b9ad97', '#d9cfb9'] : ['#434a50', '#646d72', '#879093', '#acb3b1', '#d2d6cf'], n = 9, rim = [], H = W * (.95 + rnd() * .45), wide = 1 + rnd() * .22, skew = (rnd() - .5) * .3;
    for (let i = 0; i < n; i++) { const a = Math.PI + i / (n - 1) * Math.PI, q = .88 + rnd() * .24; rim.push([Math.cos(a) * W * wide * q + Math.sin(a) * -skew * W, Math.sin(a) * H * q]); }
    rim[0][1] = -W * .1; rim[n - 1][1] = -W * .06; const base = [[W * wide * .80, W * .20], [W * .28, W * .40], [-W * .32, W * .38], [-W * wide * .84, W * .16]], all = rim.concat(base), ridge = [[-W * .42 + rnd() * W * .2, -H * .50], [W * .02 + rnd() * W * .2, -H * (.60 + rnd() * .1)], [W * .50, -H * .36]], low = [[-W * .30, W * .02], [W * .22, W * .06]];
    const poly = (pts, col) => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.fillStyle = col; g.fill(); };
    g.save(); g.lineJoin = 'round'; g.strokeStyle = P[0]; g.lineWidth = 2; g.beginPath(); all.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.stroke(); g.fillStyle = P[1]; g.fill(); g.clip();
    const m = n >> 1; poly([rim[0], rim[1], rim[2], ridge[0], low[0], base[3]], P[2]); poly([rim[1], rim[2], rim[3], rim[m], ridge[1], ridge[0]], P[4]); poly([rim[m], rim[m + 1], rim[m + 2], ridge[2], ridge[1]], P[3]); poly([ridge[0], ridge[1], low[1], low[0]], P[2]); poly([ridge[1], ridge[2], low[1]], P[1]); poly([ridge[2], rim[m + 2], rim[n - 1], base[0], base[1], low[1]], mixHex(P[0], P[1], .45)); poly([low[0], low[1], base[1], base[2], base[3]], P[1]);
    for (let i = 0; i < W * 7; i++) { const x = (rnd() - .5) * W * 2.4, y = -H + rnd() * (H + W * .4), q = .5 + rnd() * W * .055; g.fillStyle = rnd() < .5 ? 'rgba(30,34,38,.16)' : 'rgba(255,252,236,.16)'; g.beginPath(); g.ellipse(x, y, q * 1.5, q, rnd() * 3, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(30,32,36,.42)'; g.lineWidth = 1; for (let i = 0; i < 2; i++) { let x = (rnd() - .6) * W, y = -H * (.3 + rnd() * .5); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { x += (rnd() - .3) * W * .3; y += rnd() * W * .26; g.lineTo(x, y); } g.stroke(); }
    const sh = g.createLinearGradient(0, -W * .15, 0, W * .4); sh.addColorStop(0, 'rgba(24,34,28,0)'); sh.addColorStop(1, 'rgba(24,34,28,.5)'); g.fillStyle = sh; g.fillRect(-W * 2, -W * .15, W * 4, W); g.restore();
    p = { c, x: -w / 2, y: -(h - W * .62), w, h, W, H, stay }; stones.set(key, p); settle(c);
    let turf = null; Object.defineProperty(p, 'turf', { get: () => turf || (turf = mossed()) }); const mossed = () => { const [c2, g2] = canvas(w, h); g2.drawImage(c, 0, 0, w, h); g2.translate(w / 2, h - W * .62); if (v % 4 < 2) { g2.globalCompositeOperation = 'source-atop'; const m0 = (rnd() - .5) * .5; for (let i = 0; i < W * (v % 4 ? .9 : 1.9); i++) { const a = rnd(), x = W * (m0 - .60 + a * .9), y = -H * (.58 + rnd() * .36) + Math.abs(a - .45) * H * .35; g2.fillStyle = ['#5d7a3c', '#7b9a49', '#9ab85c'][rnd() * 3 | 0]; g2.beginPath(); g2.ellipse(x, y, 1.2 + rnd() * W * .055, 1 + rnd() * W * .03, 0, 0, TAU); g2.fill(); } g2.globalCompositeOperation = 'source-over'; }      // moss only where it is green around
    for (let i = 0; i < 4 + W / 12; i++) { const x = (rnd() - .5) * W * 1.9; blades(g2, x, W * .42 - Math.abs(x) * .16, 6 + rnd() * 4 | 0, 4.5, 6 + W * .10 + rnd() * 4, rnd); } return settle(c2); }; return p;
  }
  function drawStone(g, size, v, sx, sy, turf, ash) { const p = stone(size, v, ash); g.drawImage(turf ? p.turf : p.c, sx + p.x, sy + p.y, p.w, p.h); }

  // Cuts the empty margin off a finished part: every pixel of it would be blended each frame for nothing.
  let eye = null;
  function trim(p) {
    const Z = 4, W = p.c.width, H = p.c.height, a = Math.ceil(W / Z), b = Math.ceil(H / Z); if (!eye) eye = document.createElement('canvas').getContext('2d', { willReadFrequently: true });      // looked at through a small copy
    if (eye.canvas.width < a || eye.canvas.height < b) { eye.canvas.width = Math.max(a, eye.canvas.width); eye.canvas.height = Math.max(b, eye.canvas.height); } else eye.clearRect(0, 0, a, b); eye.drawImage(p.c, 0, 0, W / Z, H / Z);
    const seen = eye.getImageData(0, 0, a, b).data, D = new Uint32Array(seen.buffer); let x0 = a, y0 = b, x1 = -1, y1 = -1;
    for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) if (D[y * a + x] >>> 24) { if (y < y0) y0 = y; y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x; }
    window.Landscape?.gone(seen); if (x1 < 0) return p; x0 = Math.max(0, (x0 - 1) * Z); y0 = Math.max(0, (y0 - 1) * Z); x1 = Math.min(W, (x1 + 2) * Z) - 1; y1 = Math.min(H, (y1 + 2) * Z) - 1; const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w * h > W * H * .94) { settle(p.c); return p; }
    const c = sheet(); c.width = w; c.height = h; c.getContext('2d').drawImage(p.c, -x0, -y0); const kx = p.w / W, ky = p.h / H; free(p.c); return { ...p, c, x: p.x + x0 * kx, y: p.y + y0 * ky, w: w * kx, h: h * ky };
  }
  const seedOf = (species, v) => 9176 * (v + 1) + species.length * 517 + species.charCodeAt(1), formOf = (species, v) => { const b = SPECIES[species]; return b.forms ? { ...b, ...b.forms[v % b.forms.length] } : b; };
  const shades = new Map();
  function shade(species, v) { const k = species + (v %= VARIANTS); let s = shades.get(k); if (!s) { const S = formOf(species, v); s = shadeOf(S, skeleton(S, rngf(seedOf(species, v))), rngf(977 + v)); shades.set(k, s); } return s; }
  function* build(species, v) {      // in steps, so that a slow machine can spread one tree over several frames
    const S = formOf(species, v), k = fine() * (S.giant ? .75 : 1), rnd = rngf(seedOf(species, v)), K = skeleton(S, rnd), parts = [], drop = S.weep ? 96 : 0, pad = 14;
    const reach = K.lobes.reduce((b, l) => [Math.min(b[0], l.x - l.r * 1.35 - pad), Math.min(b[1], l.y - l.ry * 1.4 - pad), Math.max(b[2], l.x + l.r * 1.35 + pad), Math.max(b[3], l.y + l.ry * 1.35 + pad + drop)], [-S.trunk * 2, -S.h, S.trunk * 2, 10]);
    { const x = Math.floor(reach[0]), y = Math.floor(-S.h * 1.05 - S.r * 1.2), w = Math.ceil(reach[2]) - x, h = 14 - y, [c, g] = canvas(w, h, k); g.translate(-x, -y); if (S.bush) for (const l of K.limbs) limb(g, l, S.bark, 0); else drawTrunk(g, S, K, rnd); if (!S.bush && !S.bald) footGrass(g, S.trunk * 1.25, rnd, S.dry ? DRY : undefined); parts.push({ c, x, y, w, h, sway: 0, px: 0, py: 0, ph: 0 }); } yield;
    const groups = S.bush ? 2 : S.white ? 5 : 4, order = S.white ? K.lobes.slice().sort((p, q) => p.y - q.y) : K.lobes, all = [];
    for (let i = 0; i < groups; i++) { const set = order.slice(Math.floor(order.length * i / groups), Math.floor(order.length * (i + 1) / groups)); if (set.length) all.push(set.sort((p, q) => p.z - q.z)); }
    if (S.white) all.sort((p, q) => p.reduce((t, l) => t + l.z, 0) / p.length - q.reduce((t, l) => t + l.z, 0) / q.length);
    const stem = parts.pop(); let put = false;
    for (const set of all) {
      if (!put && (!S.white || set.reduce((t, l) => t + l.z, 0) / set.length > -2)) { parts.push(stem); put = true; }
      let x = 1e9, y = 1e9, X = -1e9, Y = -1e9; for (const l of set) { x = Math.min(x, l.x - l.r * 1.4 - 6); y = Math.min(y, l.y - l.ry * 1.45 - 6); X = Math.max(X, l.x + l.r * 1.4 + 6); Y = Math.max(Y, Math.min(S.bush ? 14 : 6, l.y + l.ry * 1.45 + 6 + (S.weep ? 124 : 0))); } x = Math.floor(x); y = Math.floor(y); const w = Math.ceil(X - x), h = Math.ceil(Y - y), [c, g] = canvas(w, h, k); g.translate(-x, -y); for (const l of set) paintLobe(g, S, K, l, rnd);
      const my = set.reduce((t, l) => t + l.y, 0) / set.length; parts.push({ c, x, y, w, h, sway: Math.min(1.25, -my / 170), px: 0, py: my, ph: rnd() * TAU }); yield;
    }
    if (!put) parts.push(stem);
    const cut = []; for (const q of parts) { cut.push(trim(q)); yield; }
    return { S, K, parts: cut, box: reach, stay: 0, flat: null };
  }
  // The shadow on the ground: every lobe a leafy ellipse at the place its height throws it, joined to the root by the trunk's own.
  function shadeOf(S, K, rnd) {
    const k = .5, B = [1e9, 1e9, -1e9, -1e9], E = K.lobes.map(l => ({ x: l.x * .92 - l.y * SUNX, y: l.z * .46 - l.y * SUNY, rx: l.r * 1.02, ry: l.r * .54 }));
    for (const e of E) { B[0] = Math.min(B[0], e.x - e.rx - 12); B[1] = Math.min(B[1], e.y - e.ry - 10); B[2] = Math.max(B[2], e.x + e.rx + 12); B[3] = Math.max(B[3], e.y + e.ry + 10); }
    B[0] = Math.min(B[0], -S.trunk * 2); B[1] = Math.min(B[1], -12); const w = B[2] - B[0], h = Math.max(B[3], 12) - B[1], [c, g] = canvas(w, h, k); g.translate(-B[0], -B[1]); g.fillStyle = '#000';
    if (!S.bush) { const t = S.trunk * .66, H = S.h * 1.1; g.beginPath(); g.moveTo(-t, -1); g.lineTo(H * SUNX - t * .7, H * SUNY - 3); g.lineTo(H * SUNX + t * .7, H * SUNY + 4); g.lineTo(t * 1.1, 5); g.closePath(); g.fill(); }
    g.beginPath(); g.ellipse(2, 2, S.bush ? S.r * .95 : S.trunk * 1.25, S.bush ? S.r * .36 : S.trunk * .48, 0, 0, TAU); g.fill();
    for (const e of E) { g.beginPath(); g.ellipse(e.x, e.y, e.rx * .84, e.ry * .84, 0, 0, TAU); g.fill(); g.beginPath(); for (let i = 0; i < e.rx * 1.3; i++) { const a = rnd() * TAU, q = .78 + rnd() * .34; const x = e.x + Math.cos(a) * e.rx * q, y = e.y + Math.sin(a) * e.ry * q; g.moveTo(x + 5, y); g.ellipse(x, y, 2.6 + rnd() * 4, 1.6 + rnd() * 2.2, 0, 0, TAU); } g.fill(); }
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.60)';           // flecks of sun: they gather toward the edge, where the crown is thin
    for (let i = 0; i < S.r * (S.bush ? .15 : 1.5); i++) { const e = E[Math.floor(rnd() * E.length)], a = rnd() * TAU, q = .45 + Math.sqrt(rnd()) * .6, m = .5 + rnd() * rnd() * 2.2; g.beginPath(); g.ellipse(e.x + Math.cos(a) * e.rx * q, e.y + Math.sin(a) * e.ry * q, 2.2 * m, 1.2 * m, (rnd() - .5) * .8, 0, TAU); g.fill(); }
    return { c: settle(c), x: B[0], y: B[1], w, h };
  }

  // ---------- wear for flat-coloured things ----------
  // Painted over a finished picture, inside its own outline only: grain, blotches of weather, light from the upper left, grime toward the ground.
  let grainCv = null;
  function grain() {
    if (grainCv) return grainCv; const N = 384, r = rngf(4242), [c, g] = canvas(N, N, 1), dab = (x, y, f) => { for (const dx of [0, x > N - 40 ? -N : N]) for (const dy of [0, y > N - 40 ? -N : N]) f(x + dx, y + dy); };
    for (let i = 0; i < 60; i++) { const w = 26 + r() * 60, x = r() * N, y = r() * N, dark = r() < .55; dab(x, y, (X, Y) => { const q = g.createRadialGradient(X, Y, 0, X, Y, w); q.addColorStop(0, dark ? 'rgba(58,48,44,.10)' : 'rgba(255,244,214,.11)'); q.addColorStop(1, 'rgba(120,110,100,0)'); g.fillStyle = q; g.fillRect(X - w, Y - w, w * 2, w * 2); }); }
    for (let i = 0; i < 5200; i++) { const x = r() * N, y = r() * N, w = .5 + r() * r() * 2.2; g.fillStyle = r() < .56 ? `rgba(50,40,38,${.05 + r() * .11})` : `rgba(255,248,228,${.06 + r() * .12})`; g.beginPath(); g.ellipse(x, y, w, w * .7, 0, 0, TAU); g.fill(); }
    for (let i = 0; i < 260; i++) { const x = r() * N, y = r() * N, l = 5 + r() * 22; g.strokeStyle = `rgba(56,46,42,${.04 + r() * .09})`; g.lineWidth = .7 + r() * 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 2, y + l); g.stroke(); }      // runs where rain comes down
    return grainCv = c;
  }
  function weather(c, k, ox, oy, o) {
    const g = c.getContext('2d'), W = c.width, H = c.height, n = Math.abs(Math.round((o.x || 0) * 13 + (o.y || 0) * 29 + (o.width || 0) * 71)) % 384; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = .72; const t = grain(), S = 384 * k * .8; for (let y = -n; y < H; y += S) for (let x = -(n * 7 % 384); x < W; x += S) g.drawImage(t, x, y, S, S); g.globalAlpha = 1;
    const long = o.kind === 'rampart' || o.kind === 'wall';      // (a length of wall is one of many in a row: light across each would show every joint)
    let q = long ? g.createLinearGradient(0, H * .1, 0, H * .9) : g.createLinearGradient(W * .22, 0, W * .80, H * .62); q.addColorStop(0, 'rgba(255,238,196,.15)'); q.addColorStop(.45, 'rgba(255,238,196,0)'); q.addColorStop(1, 'rgba(38,46,78,.17)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    // The shade gathers where a wall meets the ground: along the two front edges when the size is known.
    if (o.width && o.depth) for (const s of [-1, 1]) { const len = (s < 0 ? o.width : o.depth) * 44, X = (ox + (o.width - o.depth) * 22 * 1) * k, bx = (ox + (o.width / 2 - o.depth / 2) * 44) * k, by = (oy + (o.width / 2 + o.depth / 2) * 22) * k; g.save(); g.beginPath(); if (s < 0) g.rect(0, 0, bx, H); else g.rect(bx, 0, W - bx, H); g.clip(); g.transform(1, -s * .5, 0, 1, bx, by); q = g.createLinearGradient(0, -46 * k, 0, 4 * k); q.addColorStop(0, 'rgba(44,44,40,0)'); q.addColorStop(.7, 'rgba(44,44,36,.15)'); q.addColorStop(1, 'rgba(36,40,28,.42)'); g.fillStyle = q; g.fillRect(-W, -46 * k, W * 2, 120 * k); g.restore(); }
    g.restore();
  }

  // ---------- cache and drawing ----------
  const VARIANTS = 6, cache = new Map(); let stay = 0;
  const jobs = new Map();      // trees begun but not finished
  function finish(k, species, v, until) {      // works on one tree until the given time (none: to the end)
    let it = jobs.get(k); if (!it) jobs.set(k, it = build(species, v)); let r; while (!(r = it.next()).done) if (until && performance.now() > until) return null; jobs.delete(k); r.value.stay = stay; cache.set(k, r.value); return r.value;
  }
  function plant(species, v) { v %= VARIANTS; const k = species + v, p = cache.get(k) || finish(k, species, v); p.stay = stay; return p; }
  let queue = [];
  function warm(list) { queue = list.filter(([s, v]) => !cache.has(s + v)); }
  function work(until, whole) {      // called once a frame with the time that is left for it; true while there is more to do
    while (queue.length) { const [s, v] = queue[0], k = s + v; if (!cache.has(k) && !finish(k, s, v, until)) return true; shade(s, v); if (whole) flat(cache.get(k)); queue.shift(); if (performance.now() > until) return queue.length > 0; }
    return false;
  }
  function flat(p) { if (p.flat) return p.flat; const [x, y, X, Y] = p.box, w = X - x, top = Math.min(y, ...p.parts.map(q => q.y)), h = Y - top, [c, g] = canvas(w, h); g.translate(-x, -top); for (const q of p.parts) g.drawImage(q.c, q.x, q.y, q.w, q.h); p.flat = trim({ c, x, y: top, w, h }); if (window.Water?.software) { for (const q of p.parts) free(q.c); p.parts = []; } return p.flat; }      // (without a graphics chip only the whole picture is ever used)
  const wind = (x, y, t) => {          // a gust front crosses the land from the north-west; between gusts the air only breathes
    const s = x * .115 + y * .075 - t * .62, gust = Math.max(0, Math.sin(s) * .6 + Math.sin(s * .43 + 1.7) * .5 + Math.sin(y * .05 - t * .13) * .3);
    return .22 + gust * gust * 1.05;
  };
  function draw(g, species, v, o, sx, sy, t, { fade = 1, still = false, size = 1, whole = false } = {}) {
    const p = plant(species, v); if (size !== 1) { g.save(); g.translate(sx, sy); g.scale(size, size); sx = sy = 0; }
    if (still || fade < 1) { const f = flat(p), a = g.globalAlpha; g.globalAlpha = a * fade; g.drawImage(f.c, sx + f.x, sy + f.y, f.w, f.h); g.globalAlpha = a; }
    else if (whole || !p.parts.length) {      // a slow machine: the tree bends as one picture instead of in groups
      const f = flat(p), W = wind(o.x, o.y, t), ph = o.x * 1.7 + o.y * 2.3; g.save(); g.transform(1, 0, -W * (2.4 + 1.6 * Math.sin(t * 1.25 + ph)) / Math.max(90, -f.y), 1, sx, sy); g.drawImage(f.c, f.x, f.y, f.w, f.h); g.restore();
    } else {
      const W = wind(o.x, o.y, t), ph = o.x * 1.7 + o.y * 2.3;
      for (const q of p.parts) {
        if (!q.sway) { g.drawImage(q.c, sx + q.x, sy + q.y, q.w, q.h); continue; }
        const lean = q.sway * W * (2.1 + 1.5 * Math.sin(t * 1.25 + ph)), own = q.sway * W * 1.25 * Math.sin(t * 2.35 + ph + q.ph), dy = q.sway * W * .75 * Math.sin(t * 1.9 + ph * .7 + q.ph * 1.3);
        g.drawImage(q.c, sx + q.x + lean + own, sy + q.y + dy, q.w, q.h);
      }
    }
    if (size !== 1) g.restore();
  }
  function sweep() { stay++;            // called on a zone change: plants the last two zones have not drawn go
    for (const [k, p] of cache) if (p.stay < stay - 1) { for (const q of p.parts) free(q.c); if (p.flat) free(p.flat.c); cache.delete(k); } for (const [k, p] of stones) if (p.stay < stay - 1) { free(p.c); stones.delete(k); } }
  window.Flora = { settle, trim, free, sheet, work, weather, sprig, isBush: s => !!SPECIES[s]?.bush, warm, drawSprig, stone, drawStone, SPECIES, VARIANTS, plant, shade, flat, draw, wind, sweep, SUNX, SUNY, rngf, canvas, leafAt, get info() { let px = 0; for (const p of cache.values()) for (const q of p.parts) px += q.c.width * q.c.height; return { plants: cache.size, mb: Math.round(px * 4 / 1048576) }; } };
})();
