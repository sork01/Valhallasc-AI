'use strict';
// Original canvas artwork for Skaldholm's landmarks, registered with city.js: the city wall (rampart, tower), the Grand
// Fountain, the Meeting Stone, banners, statues, a well and barrels. Each entry draws once into a sprite; `animate` adds the
// moving parts (jets, glowing runes) every frame. World units are tiles; iso() maps them to the 2:1 screen.
(() => {
  const { iso, poly, line, ellipse, prism, text, block } = City.kit;
  const RX = 62.225, RY = 31.112;                        // screen radii of a circle of world radius 1
  const ring = (g, r, z, fill, stroke, lw = 2) => {      // a world-space circle of radius r at height z
    g.beginPath(); g.ellipse(0, -z, r * RX, r * RY, 0, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  };
  // Coursed blocks round a drum: they narrow towards its sides as a cylinder's do.
  const curved = (g, r, z0, z1, side) => {
    const H = z1 - z0, rows = Math.max(1, Math.round(H / 13)), n = Math.max(5, Math.round(r * 7)), rnd = Flora.rngf(Math.round(r * 131 + z0 * 7 + z1)), at = (a, z) => [Math.cos(a) * r * RX, Math.sin(a) * r * RY - z];
    for (let j = 0; j < rows; j++) { let a = -rnd() * Math.PI / n; while (a < Math.PI) { const b = a + Math.PI / n * (.75 + rnd() * .5), A = Math.max(0, a) + .006, B = Math.min(Math.PI, b) - .006, lo = z0 + H * j / rows + .7, hi = z0 + H * (j + 1) / rows - .7, P = []; if (B > A) { for (let k = 0; k <= 4; k++) P.push(at(A + (B - A) * k / 4, hi)); for (let k = 4; k >= 0; k--) P.push(at(A + (B - A) * k / 4, lo)); const t = rnd(); poly(g, P, t < .5 ? `rgba(50,46,40,${.05 + (.5 - t) * .30})` : `rgba(255,252,238,${(t - .5) * .30})`, null); line(g, P.slice(0, 5), 'rgba(255,252,238,.38)', 1); line(g, [P[4], ...P.slice(5), P[0]], 'rgba(44,40,36,.42)', 1); if (rnd() < .35) { const p = P[2], q = P[7]; ellipse(g, p[0], (p[1] + q[1]) / 2, 1.6, 1, 'rgba(40,36,30,.3)'); } } a = b; } }
    for (let i = 0; i < r * 22; i++) { const a = rnd() * Math.PI, p = at(a, z0 + rnd() * rnd() * Math.min(H, 9)); ellipse(g, p[0], p[1], 1.5 + rnd() * 3, 1 + rnd() * 1.5, ['rgba(92,112,62,.42)', 'rgba(118,136,78,.36)'][i & 1]); }
  };
  // Still water in a basin: sky towards the back, depth in front, a lit rim and the shadow of the wall.
  // painted water with the wall's shadow in it, and the wet line along the stone
  const basin = (g, r, z, lo = [96, 160, 170], hi = [26, 84, 104]) => { if (window.Basins) Basins.water(g, 0, -z, r * RX, r * RY, lo, hi, 7 + (r | 0)); else ring(g, r, z, '#4d95a2', null); g.lineCap = 'round'; g.strokeStyle = 'rgba(14,38,46,.55)'; g.lineWidth = 2.4; g.beginPath(); g.ellipse(0, -z, r * RX, r * RY, 0, Math.PI, 0); g.stroke(); g.strokeStyle = 'rgba(232,250,252,.55)'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(0, -z, r * RX - 1, r * RY - 1, 0, .12, Math.PI - .12); g.stroke(); };
  // A stone drum: a cylinder of world radius r from z0 up to z1, lit from the left.
  const drum = (g, r, z0, z1, top, side, edge = '#6c716c') => {
    g.beginPath(); g.ellipse(0, -z0, r * RX, r * RY, 0, 0, Math.PI); g.lineTo(-r * RX, -z1); g.ellipse(0, -z1, r * RX, r * RY, 0, Math.PI, 0, true); g.closePath();
    const grd = g.createLinearGradient(-r * RX, 0, r * RX, 0); grd.addColorStop(0, side[0]); grd.addColorStop(.55, side[1]); grd.addColorStop(1, side[2]);
    g.fillStyle = grd; g.fill();
    if (window.Wilds) curved(g, r, z0, z1, side);
    g.strokeStyle = edge; g.lineWidth = window.Wilds ? 1.4 : 2; g.beginPath(); g.ellipse(0, -z0, r * RX, r * RY, 0, 0, Math.PI); g.lineTo(-r * RX, -z1); g.ellipse(0, -z1, r * RX, r * RY, 0, Math.PI, 0, true); g.closePath(); g.stroke();
    ring(g, r, z1, top, edge, window.Wilds ? 1.4 : 2);
    if (window.Wilds && r > .5) {      // the ring of slabs on top, each a shade of its own
      const rnd = Flora.rngf(Math.round(r * 91 + z1)), n = Math.max(8, Math.round(r * 8)), q = Math.max(.0, r - .62); let a = rnd();
      for (let i = 0; i < n; i++, a += 6.2832 / n) { const b = a + 6.2832 / n - .008; g.beginPath(); g.ellipse(0, -z1, r * RX - 1, r * RY - .6, 0, a, b); g.ellipse(0, -z1, q * RX, q * RY, 0, b, a, true); g.closePath(); const t = rnd(); g.fillStyle = t < .5 ? `rgba(60,54,44,${(.5 - t) * .30})` : `rgba(255,252,240,${(t - .5) * .36})`; g.fill(); g.strokeStyle = 'rgba(56,50,40,.34)'; g.lineWidth = 1; g.stroke(); }
    }
  };
  const glow = (g, color, blur, fn) => { g.save(); g.shadowColor = color; g.shadowBlur = blur; fn(); g.restore(); };

  City.drum = { fountain(g) {      // the small town fountain: a basin, a bowl on a baluster, a finial
    ellipse(g, 10, 12, 95, 39, '#3b493430'); drum(g, 1.25, 0, 16, '#dcd4bd', ['#cfc7b0', '#b4ac95', '#837e6a'], '#5f5b4c'); basin(g, 1.03, 14);
    drum(g, .34, 12, 24, '#d6ceb6', ['#cdc5ae', '#b1a992', '#7f7a66'], '#5f5b4c'); drum(g, .22, 24, 64, '#d6ceb6', ['#d8d0b8', '#b7af98', '#827d69'], '#5f5b4c'); drum(g, .58, 64, 71, '#dcd4bd', ['#d8d0b8', '#b7af98', '#827d69'], '#5f5b4c'); basin(g, .46, 70); drum(g, .16, 69, 100, '#d6ceb6', ['#d8d0b8', '#b7af98', '#827d69'], '#5f5b4c'); drum(g, .24, 100, 105, '#e2dac3', ['#d8d0b8', '#b7af98', '#827d69'], '#5f5b4c');
    const G = g.createRadialGradient(-3, -115, 1, 0, -112, 9); G.addColorStop(0, '#f4eedb'); G.addColorStop(1, '#948e79'); ellipse(g, 0, -112, 8, 8, G, '#5f5b4c'); for (const dx of [-25, 25]) for (const k of [0, 3]) line(g, [[dx + k, -66], [dx * 1.28 + k, -36], [dx * 1.5 + k, -12]], '#e2f7f6a0', 1.6);
  } };
  // ---- the city wall ---------------------------------------------------------------------------------------------------
  // The shade a long wall throws on the ground in front of it: a strip exactly as long as the wall, so that neighbouring pieces join without a seam and nothing is cut off by the picture's edge.
  const footShade = (g, w, d, horizontal, reach) => {
    const P = horizontal ? [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, d / 2 + reach], [-w / 2, d / 2 + reach]] : [[w / 2, -d / 2], [w / 2, d / 2], [w / 2 + reach, d / 2], [w / 2 + reach, -d / 2]], q = P.map(p => iso(...p)), sx = q[1][0] - q[0][0], sy = q[1][1] - q[0][1], L = Math.hypot(sx, sy), nx = -sy / L, ny = sx / L, m = (q[3][0] - q[0][0]) * nx + (q[3][1] - q[0][1]) * ny;
    const G = g.createLinearGradient(q[0][0], q[0][1], q[0][0] + nx * m, q[0][1] + ny * m); G.addColorStop(0, 'rgba(18,26,20,.50)'); G.addColorStop(.18, 'rgba(18,26,20,.32)'); G.addColorStop(.6, 'rgba(18,26,20,.13)'); G.addColorStop(1, 'rgba(18,26,20,0)'); g.fillStyle = G; g.beginPath(); for (const p of q) g.lineTo(p[0], p[1]); g.closePath(); g.fill();
  };
  City.art.rampart = {
    box: [480, 560, 240, 420],
    draw(g, o) {
      const w = o.width, d = o.depth, H = 108, horizontal = w >= d, L = horizontal ? w : d;
      footShade(g, w, d, horizontal, horizontal ? 1.15 : 1.5);
      const laid = block(g, w, d, H, '#d9d1ba', '#cbc2a8', '#9d9680');
      // courses of ashlar on both visible faces
      if (!laid) for (let z = 18; z < H; z += 18) {
        line(g, [iso(-w / 2, d / 2, z), iso(w / 2, d / 2, z)], 'rgba(90,84,66,.45)', 1.4);
        line(g, [iso(w / 2, -d / 2, z), iso(w / 2, d / 2, z)], 'rgba(70,66,52,.45)', 1.4);
      }
      if (!laid) for (let k = 0, z = 0; z < H - 6; z += 18, k++) {
        for (let t = (k % 2 ? .6 : 0); t < L; t += 1.2) {
          const a = horizontal ? iso(-w / 2 + t, d / 2, z) : iso(w / 2, -d / 2 + t, z), b = horizontal ? iso(-w / 2 + t, d / 2, z + 18) : iso(w / 2, -d / 2 + t, z + 18);
          line(g, [a, b], 'rgba(90,84,66,.35)', 1.2);
        }
      }
      // merlons along the top, back to front
      const n = Math.floor(L / 1.2);
      for (let i = 0; i < n; i++) {
        const c = -L / 2 + (i + .5) * (L / n);
        g.save(); g.translate(...(horizontal ? iso(c, 0, H) : iso(0, c, H)));
        if (horizontal) block(g, L / n * .55, d, 20, '#eee8d4', '#d9d1b8', '#b0aa92'); else block(g, w, L / n * .55, 20, '#eee8d4', '#d9d1b8', '#b0aa92');
        g.restore();
      }
    },
  };
  City.art.tower = {
    box: [420, 540, 210, 450],
    draw(g, o) {
      const s = o.width, H = 176, roof = o.color && o.color !== '' ? o.color : '#4a7a9a';
      footShade(g, s, s, true, 1.0); footShade(g, s, s, false, 1.3);
      const M = block(g, s, s, H, '#e6dfc9', '#cbc2a8', '#97927d', 0, 17, 34) && Wilds.mat;
      if (!M) for (let z = 20; z < H; z += 20) {
        line(g, [iso(-s / 2, s / 2, z), iso(s / 2, s / 2, z)], 'rgba(90,84,66,.4)', 1.4);
        line(g, [iso(s / 2, -s / 2, z), iso(s / 2, s / 2, z)], 'rgba(70,66,52,.4)', 1.4);
      }
      // arrow slits and a lintel band
      for (const z of [64, 112]) {
        poly(g, [iso(-.2, s / 2 + .01, z + 17), iso(.2, s / 2 + .01, z + 17), iso(.2, s / 2 + .01, z - 17), iso(-.2, s / 2 + .01, z - 17)], '#2f3438', null);
        poly(g, [iso(s / 2 + .01, -.2, z + 17), iso(s / 2 + .01, .2, z + 17), iso(s / 2 + .01, .2, z - 17), iso(s / 2 + .01, -.2, z - 17)], '#232a2e', null);
      }
      prism(g, s + .5, s + .5, 14, '#d8d2bb', '#bfb7a0', '#9b977f', H); if (M) block(g, s + .5, s + .5, 14, '#d0c9b2', '#b9b097', '#8f8a74', H, 14, 24);      // the balcony
      const z0 = H + 14, apex = iso(0, 0, z0 + 84);
      const a = iso(-s / 2 - .2, s / 2 + .2, z0), b = iso(s / 2 + .2, s / 2 + .2, z0), c = iso(s / 2 + .2, -s / 2 - .2, z0);
      poly(g, [a, b, apex], roof, '#2a3440', 2.5);                                            // the roof, two faces
      poly(g, [b, c, apex], shade(roof, -.28), '#2a3440', 2.5);
      if (M) { M.tiles(g, M.face(apex, apex, b, a), roof, 12, 13); M.tiles(g, M.face(apex, apex, c, b), shade(roof, -.28), 12, 13); line(g, [a, b, c], 'rgba(24,26,34,.7)', 2.4); line(g, [apex, b], shade(roof, .22), 5); line(g, [apex, b], 'rgba(24,26,34,.35)', 1.2); }
      else for (let i = 1; i < 5; i++) { const f = i / 5; line(g, [[a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], apex], 'rgba(255,255,255,.14)', 1.4); }
      line(g, [apex, [apex[0], apex[1] - 46]], '#6a5a3c', 3);
      poly(g, [[apex[0], apex[1] - 46], [apex[0] + 36, apex[1] - 38], [apex[0] + 4, apex[1] - 26]], '#e0b03a', '#7a5a14', 2);
    },
  };
  function shade(hex, k) {                                  // darken (k<0) or lighten a #rrggbb colour
    const n = parseInt(hex.slice(1), 16), t = k < 0 ? 0 : 255, p = Math.abs(k);
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (t - v) * p).toString(16).padStart(2, '0')).join('');
  }

  // ---- the Grand Fountain ----------------------------------------------------------------------------------------------
  const FOUNTAIN = { R: 6.3, tiers: [{ r: 3.1, z: 30, w: 2.6 }, { r: 1.7, z: 92, w: 1.45 }], top: 168 };
  City.art.grandfountain = {
    // Include the complete basin and its ground shadow below the world origin.
    box: [920, 780, 460, 540],
    draw(g, o) {
      const R = o.r || FOUNTAIN.R;
      for (let i = 9; i > 0; i--) { g.fillStyle = 'rgba(18,26,30,.045)'; g.beginPath(); g.ellipse(9, 7, (R + i * .10) * RX, (R + i * .11) * RY, 0, 0, 6.283); g.fill(); }      // soft, and fallen to the right like every other shade
      // the great basin: a stone wall, the rim, then water
      drum(g, R, 0, 26, '#e8e1cb', ['#d5ceb8', '#c3bba3', '#8d8873']);
      ring(g, R - .55, 26, '#b9b19a', null);
      ring(g, R - .75, 24, '#5da8b6', null);
      const water = g.createRadialGradient(-50, -34, 10, 0, -24, (R - .75) * RX);
      water.addColorStop(0, '#9ad8de'); water.addColorStop(.6, '#5da8b6'); water.addColorStop(1, '#3f8896');
      ring(g, R - .75, 24, water, null); if (window.Wilds) basin(g, R - .75, 24);
      else for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(0, -24, (R - 1.2 - i * .85) * RX, (R - 1.2 - i * .85) * RY, 0, .1 * i, 2.4 + .1 * i); g.stroke(); }
      // carved panels round the rim
      for (let i = 0; i < 14; i++) {
        const a = i * Math.PI * 2 / 14 + .2, x = Math.cos(a) * R * RX * .98, y = -13 + Math.sin(a) * R * RY * .98;
        if (Math.sin(a) > 0 && !window.Wilds) { g.fillStyle = 'rgba(80,76,60,.25)'; g.fillRect(x - 11, y - 8, 22, 16); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.strokeRect(x - 11, y - 8, 22, 16); }
      }
      // the tiers and the column
      let top = 24;
      for (const t of FOUNTAIN.tiers) {
        drum(g, t.r * .55, top - 2, t.z, '#d4ccb2', ['#cfc8b2', '#b8b09a', '#85806c']);
        drum(g, t.r, t.z, t.z + 12, '#e8e1cb', ['#dad3bd', '#c8c0a8', '#8d8873']);
        ring(g, t.r - .32, t.z + 12, '#5da8b6', null);
        if (window.Wilds) basin(g, t.r - .32, t.z + 11, [120, 184, 192], [44, 112, 130]); else ring(g, t.r - .45, t.z + 11, '#8cd0d8', null);
        top = t.z + 12;
      }
      drum(g, .62, top, FOUNTAIN.top, '#eee8d4', ['#e2dbc4', '#cdc5ac', '#948f78']);
      // a winged guardian in bronze and gold on the top of the column
      if (o.bare) return;      // (relics.js sets its own there)
      g.save(); g.translate(0, -FOUNTAIN.top);
      glow(g, '#ffd36a', 14, () => {
        poly(g, [[-30, -50], [-14, -30], [-20, -62], [-34, -80]], '#e6bb55', '#8a6a1c', 2);
        poly(g, [[30, -50], [14, -30], [20, -62], [34, -80]], '#e6bb55', '#8a6a1c', 2);
        poly(g, [[-7, -32], [7, -32], [10, -2], [-10, -2]], '#cf9d38', '#7a5a14', 2);
        ellipse(g, 0, -42, 8, 9, '#f1cf72', '#7a5a14');
        poly(g, [[-9, -50], [0, -62], [9, -50], [0, -46]], '#d8a840', '#7a5a14', 1.5);
        line(g, [[13, -8], [13, -92]], '#caa046', 3); poly(g, [[9, -92], [13, -104], [17, -92]], '#f6dd88', '#7a5a14', 1.5);
      });
      g.restore();
    },
    // jets arc from the column head over the tiers into the basin; sparkles ride the water
    animate(g, o, sx, sy, t) {
      const R = o.r || FOUNTAIN.R;
      g.save(); g.translate(sx, sy);
      // Falling water: a clear thread, brighter where it bends over, breaking into drops on the way down, and a ring and spray where it lands.
      const jet = (a, r0, r1, z0, z1, peak, w, ph) => {
        const at = s => { const r = r0 + (r1 - r0) * s; return [Math.cos(a) * r * RX, -(z0 + (z1 - z0) * s * s * s + peak * 4 * s * (1 - s)) + Math.sin(a) * r * RY]; }, n = 16; g.lineCap = 'round';
        for (let k = 0; k < n; k++) { const s = k / n, p = at(s), q = at((k + 1) / n), wob = .75 + .25 * Math.sin(t * 13 - k * 1.9 + ph * 40); g.strokeStyle = `rgba(206,234,240,${(.44 - s * .26) * wob})`; g.lineWidth = w * (1 + s * .9); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); if ((k + 1) % 2) { g.strokeStyle = `rgba(255,255,255,${(.72 - s * .5) * wob})`; g.lineWidth = w * .36; g.beginPath(); g.moveTo(p[0] - .5, p[1] - .5); g.lineTo(q[0] - .5, q[1] - .5); g.stroke(); } }
        for (let k = 0; k < 4; k++) { const s = (t * .72 + k / 4 + ph) % 1; if (s < .3) continue; const p = at(s), q = at(Math.min(1, s + .035)), o = Math.sin(k * 5 + ph * 30) * 2.6 * s; g.strokeStyle = `rgba(255,255,255,${.75 * Math.sin(s * Math.PI)})`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(p[0] + o, p[1]); g.lineTo(q[0] + o, q[1]); g.stroke(); }
        const e = at(1); for (let k = 0; k < 2; k++) { const s = (t * .9 + k * .5 + ph) % 1; g.strokeStyle = `rgba(232,248,250,${.5 * (1 - s)})`; g.lineWidth = 1.2; g.beginPath(); g.ellipse(e[0], e[1], 3 + s * 15, 1.5 + s * 7.5, 0, 0, 6.283); g.stroke(); }
        const mist = window.Craft?.puff([226, 244, 248]); if (mist) { g.globalAlpha = .34; g.drawImage(mist, e[0] - 15, e[1] - 13, 30, 19); g.globalAlpha = 1; }
      };
      for (let j = 0; j < 10; j++) jet(j * Math.PI * 2 / 10 + .3, .25, 3.3 + (j % 2) * 1.6, FOUNTAIN.top - 60, 25, 44 + (j % 3) * 6, 2.6, j * .13);
      for (let j = 0; j < 8; j++) jet(j * Math.PI / 4 + .12, 2.95, 3.0 + (R - 3.0) * .42, 42, 25, 9, 3.4, j * .17);
      g.fillStyle = '#e8ffff';
      for (let i = 0; i < 16; i++) {                      // glints on the water
        const a = i * 2.4 + t * .15, rr = (1.2 + (i % 5) * .9);
        g.globalAlpha = Math.max(0, Math.sin(t * 1.7 + i * 1.9)) * .75;
        g.fillRect(Math.cos(a) * rr * RX - 4, -24 + Math.sin(a) * rr * RY, 8, 1.6);
      }
      g.restore(); g.globalAlpha = 1;
    },
  };

  // ---- the Meeting Stone ----------------------------------------------------------------------------------------------
  // After the one in World of Warcraft: a tall weathered monolith in a circle of stone, its runes glowing blue.
  const stoneRunes = (g, color, width, alpha) => {
    g.save(); g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [x, y0] of [[-10, -64], [8, -108], [-12, -150], [6, -192]]) {
      g.beginPath(); g.moveTo(x - 7, y0); g.lineTo(x, y0 - 10); g.lineTo(x + 7, y0); g.moveTo(x, y0 - 10); g.lineTo(x, y0 - 24); g.moveTo(x - 5, y0 - 17); g.lineTo(x + 5, y0 - 17); g.stroke();
    }
    g.restore();
  };
  City.art.meetingstone = {
    box: [600, 640, 300, 470],
    draw(g) {
      { g.save(); g.translate(8, 6); g.scale(1, .5); const q = g.createRadialGradient(0, 0, 150, 0, 0, 282); q.addColorStop(0, 'rgba(16,14,30,.46)'); q.addColorStop(.6, 'rgba(16,14,30,.30)'); q.addColorStop(1, 'rgba(16,14,30,0)'); g.fillStyle = q; g.fillRect(-290, -290, 580, 580); g.restore(); }
      drum(g, 3.5, 0, 10, '#9aa0b0', ['#9ea4b4', '#868c9e', '#5a6073'], '#3e4455');
      drum(g, 3.0, 10, 20, '#aab0c0', ['#a9afbf', '#8f95a8', '#626880'], '#3e4455');
      ring(g, 2.5, 20, '#8b92a6', '#3e4455', 2);
      // runes etched round the top step
      glow(g, '#59d9ff', 9, () => {
        g.strokeStyle = '#7fe6ff'; g.lineWidth = 2; g.lineCap = 'round';
        for (let i = 0; i < 18; i++) {
          const a = i * Math.PI * 2 / 18, x = Math.cos(a) * 2.75 * RX, y = -20 + Math.sin(a) * 2.75 * RY;
          g.beginPath(); g.moveTo(x - 2.5, y - 2); g.lineTo(x + 2.5, y + 2); g.moveTo(x + 2.5, y - 2); g.lineTo(x - 2.5, y + 2 - (i % 3)); g.stroke();
        }
        g.beginPath(); g.ellipse(0, -20, 2.25 * RX, 2.25 * RY, 0, 0, Math.PI * 2); g.stroke();
      });
      // three lesser stones leaning in
      for (const [dx, dy, h, lean, tone] of [[-92, 6, 86, -9, 0], [96, 10, 74, 8, 1], [4, -34, 98, 2, 2]]) {
        g.save(); g.translate(dx, dy - 20);
        poly(g, [[-13, 0], [-9 + lean, -h], [lean, -h - 8], [13, 0]], ['#6f7587', '#656b7d', '#5b6174'][tone], '#33394a', 2);
        poly(g, [[13, 0], [lean, -h - 8], [10 + lean, -h + 4], [20, -4]], '#454b5d', '#33394a', 2);
        window.Wilds?.mat.weather(g, [[-13, 0], [-9 + lean, -h], [lean, -h - 8], [10 + lean, -h + 4], [20, -4]], { grain: 1.6 });
        g.restore();
      }
      // the monolith: a tapering slab with a broken, leaning crown
      g.save(); g.translate(0, -20);
      poly(g, [[-34, 0], [-27, -120], [-24, -224], [-10, -268], [6, -252], [24, -236], [28, -120], [34, 0]], '#6c7386', '#2f3546', 3);
      poly(g, [[34, 0], [28, -120], [24, -236], [6, -252], [14, -150], [40, -6]], '#4a5064', '#2f3546', 3);
      poly(g, [[-34, 0], [-27, -120], [-24, -224], [-17, -150]], '#868ea2', null);                  // lit left edge
      if (window.Wilds) {      // chisel facets, chipped arrises, weather and moss
        const rnd = Flora.rngf(77), M = Wilds.mat; for (let i = 0; i < 26; i++) { const y = -10 - rnd() * 225, x = -24 + rnd() * 44, w = 5 + rnd() * 12, h = 7 + rnd() * 18; poly(g, [[x, y], [x + w * .7, y - h * .3], [x + w, y + h * .5], [x + w * .3, y + h]], i % 2 ? 'rgba(168,178,202,.18)' : 'rgba(26,30,46,.20)', null); }
        M.weather(g, [[-34, 0], [-27, -120], [-24, -224], [-10, -268], [6, -252], [24, -236], [28, -120], [40, -6]], { grain: 1.4, moss: 1.6 }); line(g, [[-26, -130], [-24, -224], [-10, -268], [6, -252]], 'rgba(206,214,232,.6)', 1.6); line(g, [[6, -252], [12, -190], [14, -150], [24, -80], [37, -6]], 'rgba(190,198,220,.35)', 1.4); for (let i = 0; i < 9; i++) { const u = rnd(), y = -230 * u - 8; poly(g, [[-33 + u * 8, y], [-27 + u * 8 + rnd() * 3, y - 4], [-32 + u * 8, y - 9 - rnd() * 5]], '#454b5d', null); }
      }
      g.strokeStyle = 'rgba(30,34,50,.55)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-8, -180); g.lineTo(-14, -150); g.lineTo(-9, -128); g.moveTo(10, -90); g.lineTo(4, -64); g.stroke();
      glow(g, '#59d9ff', 12, () => stoneRunes(g, '#7fe6ff', 3, .85));
      g.fillStyle = 'rgba(120,150,110,.5)'; g.beginPath(); g.ellipse(-22, -8, 14, 6, 0, 0, Math.PI * 2); g.fill();   // moss at the foot
      g.restore();
    },
    animate(g, o, sx, sy, t) {
      g.save(); g.translate(sx, sy - 20);
      const pulse = .5 + .5 * Math.sin(t * 1.6);
      glow(g, '#59d9ff', 16 + pulse * 14, () => stoneRunes(g, '#c8f6ff', 2.4, .35 + .5 * pulse));
      // a ring of light that climbs the stone
      const u = (t * .22) % 1, ry = 8 + 4 * Math.sin(u * 6.28);
      glow(g, '#59d9ff', 12, () => { g.globalAlpha = Math.sin(u * Math.PI) * .8; g.strokeStyle = '#9fe9ff'; g.lineWidth = 2.4; g.beginPath(); g.ellipse(0, -30 - u * 210, 36 - u * 22, ry * .6, 0, 0, Math.PI * 2); g.stroke(); });
      for (let i = 0; i < 12; i++) {                      // motes rising off the dais
        const s = (t * .16 + i / 12) % 1, a = i * 2.1 + t * .4;
        g.globalAlpha = Math.sin(s * Math.PI) * .75; g.fillStyle = '#b8f0ff';
        g.fillRect(Math.cos(a) * (46 + 40 * (i % 3)) * (1 - s * .5) - 1, -s * 250 + Math.sin(a) * 16, 2.4, 2.4);
      }
      g.restore(); g.globalAlpha = 1;
    },
  };

  // ---- small things --------------------------------------------------------------------------------------------------
  City.art.banner = {
    box: [200, 330, 100, 280],
    draw(g, o) {
      const col = o.color || '#9a2f3a';
      ellipse(g, 0, 2, 14, 6, 'rgba(0,0,0,.25)');
      line(g, [[0, 0], [0, -230]], '#6a5a46', 5);
      ellipse(g, 0, -234, 6, 6, '#e0b03a', '#7a5a14');
      poly(g, [[3, -222], [52, -214], [50, -138], [27, -122], [3, -138]], col, '#3a2a30', 2.5);
      line(g, [[9, -208], [44, -202]], '#e8c860', 3); line(g, [[9, -146], [44, -150]], '#e8c860', 3);
      poly(g, [[27, -196], [36, -172], [27, -150], [18, -172]], '#f4e8c8', '#8a7a56', 1.5);
    },
  };
  City.art.statue = {
    box: [200, 330, 100, 280],
    draw(g, o) {
      const kind = (o.v || 0) % 4;
      ellipse(g, 0, 3, 28, 12, 'rgba(0,0,0,.25)');
      prism(g, .9, .9, 30, '#d8d2bb', '#bfb7a0', '#9b977f');
      g.save(); g.translate(0, -34);
      const stone = '#b9b8b0', dark = '#8d8c85';
      poly(g, [[-12, 0], [-10, -52], [10, -52], [12, 0]], stone, '#4e4d48', 2);
      poly(g, [[12, 0], [10, -52], [16, -46], [17, -4]], dark, '#4e4d48', 2);
      ellipse(g, 0, -64, 9, 10, stone, '#4e4d48');
      if (kind === 0) { line(g, [[-17, -16], [-17, -86]], '#7d8187', 4); poly(g, [[-21, -86], [-17, -98], [-13, -86]], '#c9ccd2', '#4e4d48', 1.5); }
      else if (kind === 1) { poly(g, [[-18, -40], [-6, -44], [-6, -30], [-18, -26]], '#8d7a5a', '#4e4d48', 1.5); }
      else if (kind === 2) { g.strokeStyle = '#8d8c85'; g.lineWidth = 3; g.beginPath(); g.arc(-14, -34, 14, -1.2, 1.2); g.stroke(); }
      else { poly(g, [[-14, -78], [-8, -90], [0, -80], [8, -90], [14, -78], [10, -70], [-10, -70]], '#d0a838', '#7a5a14', 1.5); }
      g.restore();
    },
  };
  City.art.well = {
    box: [200, 300, 100, 250],
    draw(g) {
      ellipse(g, 6, 8, 46, 18, 'rgba(30,40,20,.25)');
      drum(g, .95, 0, 26, '#8aa8b0', ['#cdc6ae', '#b5ad95', '#857f69'], '#5e5a4a');
      ring(g, .72, 26, '#1f3a46', null);
      const W = window.Wilds?.mat; if (W) { for (const sx of [-1, 1]) W.beam(g, [sx * 36, -20], [sx * 36, -104], 7, '#6a4a2c'); W.beam(g, [-40, -80], [40, -80], 6, '#7a5836'); for (let i = 0; i < 6; i++) line(g, [[-9 + i * 3.4, -84], [-7 + i * 3.4, -76]], '#d8c8a0', 2.4); line(g, [[4, -76], [4, -60]], '#d8c8a0', 1.6); poly(g, [[-4, -60], [12, -60], [10, -44], [-2, -44]], '#7a5a3c', '#3a2a1c', 1.4); line(g, [[-3.4, -55], [11.4, -55]], '#38322e', 2); W.tiles(g, W.face([0, -134], [0, -134], [52, -98], [-46, -92]), '#a55a46', 8, 11); line(g, [[-46, -92], [52, -98]], '#4a2a22', 2.4); return; }
      for (const sx of [-1, 1]) line(g, [[sx * 36, -22], [sx * 36, -100]], '#6a4a2c', 6);
      line(g, [[-36, -98], [36, -98]], '#6a4a2c', 6);
      poly(g, [[-46, -96], [0, -128], [46, -96], [0, -104]], '#a55a46', '#4a2a22', 2.5);
      line(g, [[0, -98], [0, -62]], '#d8c8a0', 2); poly(g, [[-6, -62], [6, -62], [5, -48], [-5, -48]], '#7a5a3c', '#3a2a1c', 1.5);
    },
  };
  City.art.barrels = {
    box: [200, 220, 100, 160],
    draw(g, o) {
      ellipse(g, 4, 4, 38, 14, 'rgba(0,0,0,.22)');
      const barrel = (x, y, s) => {
        g.save(); g.translate(x, y); g.scale(s, s);
        if (window.Wilds) {      // bowed staves, two iron hoops, a lid set below the rim
          const W = z => 13 + 3.4 * Math.sin(Math.PI * -z / 38), at = (u, z) => [u * W(z), z + Math.sqrt(1 - u * u) * 4.8]; const n = 9; for (let i = 0; i < n; i++) { const a = -Math.cos(i / n * Math.PI), b = -Math.cos((i + 1) / n * Math.PI), m = (a + b) / 2, P = []; for (let k = 0; k <= 6; k++) P.push(at(a, -k * 6.33)); for (let k = 6; k >= 0; k--) P.push(at(b, -k * 6.33)); poly(g, P, Wilds.mix(Wilds.mix('#a87848', '#2c1a10', Math.max(0, m * .55 + .12)), '#ffe2b0', (i * 7 % 4) * .05), 'rgba(40,24,14,.55)', .8); }
          for (const z of [-7, -30]) for (const [c, w, o2] of [['#2b2624', 4.6, 0], ['#7b7470', 1.4, -1]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let k = 0; k <= 12; k++) { const u = -Math.cos(k / 12 * Math.PI), q = at(u, z + o2); k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.stroke(); }
          ellipse(g, 0, -38, 13, 4.9, '#7a5230', '#3a2414'); ellipse(g, 0, -37.2, 10.8, 3.8, '#b98a55'); for (const q of [-5, 0, 5]) line(g, [[q, -40.4], [q, -34]], 'rgba(60,36,20,.45)', .9); g.restore(); return;
        }
        poly(g, [[-13, 0], [-15, -18], [-13, -36], [13, -36], [15, -18], [13, 0]], '#9a6a3c', '#3e2814', 2);
        ellipse(g, 0, -36, 13, 5, '#b8884e', '#3e2814');
        for (const y2 of [-8, -28]) line(g, [[-14, y2], [14, y2]], '#4a3a30', 3);
        g.restore();
      };
      barrel(-12, 0, 1); barrel(14, 4, .9);
      g.save(); g.translate(...iso(.55, -.35)); prism(g, .5, .5, 18, '#c8a46c', '#a98350', '#8a6a3c'); { const M = window.Wilds?.mat; if (M) { M.boards(g, M.face(iso(-.25, .25, 18), iso(.25, .25, 18), iso(.25, .25), iso(-.25, .25)), '#a07a4a', 3); M.boards(g, M.face(iso(.25, .25, 18), iso(.25, -.25, 18), iso(.25, -.25), iso(.25, .25)), '#7c5c38', 3); M.boards(g, M.face(iso(-.25, -.25, 18), iso(.25, -.25, 18), iso(.25, .25, 18), iso(-.25, .25, 18)), '#c09a64', 4); } } g.restore();
    },
  };
})();
