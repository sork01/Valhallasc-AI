'use strict';
// Original canvas artwork for the Undervault, the dungeon under Skaldholm: stone walls, pillars, braziers, wall torches,
// sarcophagi, bones, and the two stairways (down in the city, up in the dungeon). Objects register with city.js
// (`City.art[kind] = { box, draw, animate }`); the stairways are drawn by field.js through `VaultArt`. World units are
// tiles; iso() maps them to the 2:1 screen. `Light` lists the light sources the field's darkness pass lights up.
(() => {
  const { iso, poly, line, ellipse, prism, text } = City.kit;
  const RX = 62.225, RY = 31.112;                         // screen radii of a circle of world radius 1
  const rng = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const glow = (g, color, blur, fn) => { g.save(); g.shadowColor = color; g.shadowBlur = blur; fn(); g.restore(); };
  const ring = (g, r, z, fill, stroke, lw = 2) => {      // a world-space circle of radius r at height z
    g.beginPath(); g.ellipse(0, -z, r * RX, r * RY, 0, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  };
  // A stone drum: a cylinder of world radius r from z0 up to z1, lit from the left.
  const drum = (g, r, z0, z1, top, side, edge = '#262a38') => {
    g.beginPath(); g.ellipse(0, -z0, r * RX, r * RY, 0, 0, Math.PI); g.lineTo(-r * RX, -z1); g.ellipse(0, -z1, r * RX, r * RY, 0, Math.PI, 0, true); g.closePath();
    const grd = g.createLinearGradient(-r * RX, 0, r * RX, 0); grd.addColorStop(0, side[0]); grd.addColorStop(.5, side[1]); grd.addColorStop(1, side[2]);
    g.fillStyle = grd; g.fill(); g.strokeStyle = edge; g.lineWidth = 2; g.stroke();
    ring(g, r, z1, top, edge, 2);
  };
  const lerpColor = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;

  // The generated rooms stay authoritative for movement. Their ordered floor rectangles give each
  // chamber a different material without changing a wall, spawn, portal or combat footprint.
  const FLOOR = [
    [35, 24, 43], [31, 15, 34], [211, 17, 39], [31, 15, 34], [36, 27, 43],
    [31, 15, 34], [39, 17, 44], [31, 15, 34], [222, 24, 42], [31, 15, 34],
    [181, 27, 39], [31, 15, 34], [19, 32, 40], [31, 15, 34], [264, 19, 37],
  ];
  const roomAt = (x, y, rooms) => (rooms || []).findIndex(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1);
  const bossRing = (x, y, bosses) => (bosses || []).find(b => {
    const radius = b.kind === 'hollowking' ? 6.5 : b.kind === 'colossus' ? 8.5 : 7.5;
    const d = Math.hypot(x + .5 - b.x, y + .5 - b.y);
    return Math.abs(d - radius) < .55 || ((b.kind === 'colossus' || b.kind === 'hollowking') && Math.abs(d - 3.8) < .55)
      || (b.kind === 'colossus' && Math.abs(d - 5.8) < .55);
  });
  function ground(x, y, tone, alt, rooms, bosses) {
    const i = roomAt(x, y, rooms), [h, s, l] = FLOOR[i] || FLOOR[1];
    if (bossRing(x, y, bosses)) return `hsl(${i === 8 ? 192 : i === 12 ? 24 : 39}, 43%, ${52 + tone * 5 + alt}%)`;
    const center = (bosses || []).find(b => (b.kind === 'colossus' || b.kind === 'hollowking') && Math.hypot(x + .5 - b.x, y + .5 - b.y) < 3.8);
    if (center) return center.kind === 'colossus' ? `hsl(25, 38%, ${46 + tone * 4 + alt}%)` : `hsl(42, 33%, ${45 + tone * 4 + alt}%)`;
    const r = rooms?.[i], edge = r && (x === r[0] || y === r[1] || x === r[2] - 1 || y === r[3] - 1);
    const chequer = ((x + y) & 1) ? 1.5 : -1.5;
    return `hsl(${h + tone * 5}, ${s + tone * 3}%, ${l + tone * 5 + alt + chequer + (edge ? 5 : 0)}%)`;
  }
  function detail(g, px, py, x, y, tw, th, rooms, bosses) {
    const i = roomAt(x, y, rooms), r = rooms?.[i], cx = px, cy = py + th / 2;
    g.strokeStyle = 'rgba(9,14,20,.62)'; g.lineWidth = 1.7;
    g.beginPath(); g.moveTo(px - tw / 2, cy); g.lineTo(px, py); g.lineTo(px + tw / 2, cy); g.stroke();
    g.strokeStyle = 'rgba(231,192,121,.2)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(px - tw / 2 + 3, cy + 3); g.lineTo(px, py + th - 3); g.lineTo(px + tw / 2 - 3, cy + 3); g.stroke();
    if (r && (x === r[0] || y === r[1] || x === r[2] - 1 || y === r[3] - 1)) {
      g.strokeStyle = 'rgba(235,185,93,.48)'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(px - tw * .28, cy); g.lineTo(px, py + th * .23); g.lineTo(px + tw * .28, cy); g.stroke();
    }
    const boss = bossRing(x, y, bosses);
    if (boss) {
      g.strokeStyle = boss.kind === 'choir' ? '#8be5dc' : boss.kind === 'colossus' ? '#ffb86c' : '#e9ca81';
      g.lineWidth = 2.8; g.beginPath(); g.moveTo(cx - 11, cy); g.lineTo(cx, cy - 7); g.lineTo(cx + 11, cy); g.moveTo(cx, cy - 7); g.lineTo(cx, cy + 9); g.stroke();
    }
    const forgeBoss = i === 12 && (bosses || []).find(b => b.kind === 'colossus');
    if (forgeBoss && Math.hypot(x + .5 - forgeBoss.x, y + .5 - forgeBoss.y) < 5.8 && (x + y) % 2 === 0) {
      g.strokeStyle = 'rgba(255,213,133,.72)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx - 15, cy + 5); g.lineTo(cx, cy - 8); g.lineTo(cx + 15, cy + 5); g.stroke();
    }
    if (i === 2 && (x + y) % 4 === 0) { // Barracks: iron grate and rivets.
      g.strokeStyle = 'rgba(170,189,199,.44)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx - 14, cy - 7); g.lineTo(cx + 14, cy + 7); g.moveTo(cx - 14, cy + 7); g.lineTo(cx + 14, cy - 7); g.stroke();
      g.fillStyle = '#aa8550'; g.fillRect(cx - 2, cy - 2, 4, 4);
    } else if (i === 6 && (x * 3 + y) % 5 === 0) { // Ossuary: pale bone mosaics.
      g.fillStyle = 'rgba(227,214,180,.58)'; g.beginPath(); g.ellipse(cx, cy, 10, 3, -.3, 0, 6.283); g.fill();
      g.fillStyle = '#4e514e'; g.fillRect(cx - 2, cy - 2, 4, 3);
    } else if (i === 10 && x % 3 === 0) { // Cistern: narrow channels cross the floor.
      g.strokeStyle = 'rgba(80,218,213,.62)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx - tw * .28, cy - 8); g.lineTo(cx + tw * .28, cy + 8); g.stroke();
    } else if (i === 12 && (x + y) % 3 === 0) { // Forge: toothed gear plates and copper pins.
      g.strokeStyle = 'rgba(255,174,83,.65)'; g.lineWidth = 2.5;
      g.beginPath(); g.arc(cx, cy, 9, 0, 6.283); g.stroke();
      for (let a = 0; a < 4; a++) { const t = a * Math.PI / 2; g.fillStyle = '#d38d4e'; g.fillRect(cx + Math.cos(t) * 11 - 2, cy + Math.sin(t) * 7 - 2, 4, 4); }
    } else if (i === 14 && (x - y) % 4 === 0) { // Throne: gold crown rays on dark basalt.
      g.strokeStyle = 'rgba(241,198,111,.7)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx - 13, cy + 5); g.lineTo(cx - 7, cy - 7); g.lineTo(cx, cy + 1); g.lineTo(cx + 7, cy - 7); g.lineTo(cx + 13, cy + 5); g.stroke();
    } else if ((i === 1 || i === 3 || i === 5 || i === 7 || i === 9 || i === 11 || i === 13) && (x + y) % 2 === 0) {
      g.strokeStyle = 'rgba(240,181,92,.55)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx - 12, cy); g.lineTo(cx, cy + 4); g.lineTo(cx + 12, cy); g.stroke();
    }
  }
  function minimap(x, y, rooms) {
    return ['#9c8667','#776a5a','#778d9a','#776a5a','#c39a5f','#776a5a','#b8ac91','#776a5a',
      '#788ca9','#776a5a','#63a7a5','#776a5a','#b77b54','#776a5a','#ad8c9d'][roomAt(x, y, rooms)] || '#776a5a';
  }

  // ---- walls: a course of ashlar blocks on both visible faces, each block a little lighter or darker --------------------------------
  // `from` and `to` are the face's two ends in tile units relative to the prism's centre, `across` fixes the other coordinate.
  function blocks(g, o, along, across, length, H, base, rand, rows = 5) {
    const rowH = H / rows;
    for (let k = 0; k < rows; k++) {
      let u = (k % 2 ? -.5 : 0) * .9;
      while (u < length) {
        const len = .8 + rand() * .55, a = Math.max(u, 0), b = Math.min(u + len, length);
        if (b > a + .05) {
          const shade = (rand() - .5) * 14, c = base.map(v => Math.max(0, Math.min(255, v + shade))), z0 = k * rowH, z1 = z0 + rowH;
          const P = (t, z) => along === 'x' ? iso(-length / 2 + t, across, z) : iso(across, -length / 2 + t, z);
          poly(g, [P(a, z0), P(b, z0), P(b, z1), P(a, z1)], rgb(c), 'rgba(12,14,24,.7)', 1.4);
        }
        u += len;
      }
    }
  }
  City.art.vaultwall = {
    box: [440, 520, 220, 410],
    draw(g, o) {
      const w = o.width, d = o.depth, H = 92, rand = rng((o.v || 0) * 977 + Math.round(w * 31 + d * 17) + 5);
      const forge = o.y < 39 && o.x > 68 && o.x < 101, royal = o.y < 41 && o.x >= 105;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(8, 8, (w + d) * 24, (w + d) * 11, 0, 0, 6.283); g.fill();
      prism(g, w, d, H, forge ? '#af815b' : royal ? '#a29079' : '#95876f', '#4e5558', '#303a40');
      blocks(g, o, 'x', d / 2, w, H, forge ? [113, 78, 64] : royal ? [91, 81, 98] : [87, 91, 91], rand);
      blocks(g, o, 'y', w / 2, d, H, forge ? [70, 50, 49] : royal ? [60, 55, 70] : [56, 65, 70], rand);
      // Brass load straps and their pins turn the masonry into a buried fortress wall.
      for (const f of [.15, .85]) {
        const a = iso(-w / 2 + f * w, d / 2, 5), b = iso(-w / 2 + f * w, d / 2, H - 4);
        line(g, [a, b], '#b18b55', 4);
        for (const z of [16, H - 16]) { const p = iso(-w / 2 + f * w, d / 2, z); ellipse(g, p[0], p[1], 3.5, 2.2, '#e1c17d', '#4e3e30'); }
      }
      // the cap stones: a lit rim round the top
      const a = iso(-w / 2, -d / 2, H), b = iso(w / 2, -d / 2, H), c = iso(w / 2, d / 2, H), e = iso(-w / 2, d / 2, H);
      g.strokeStyle = 'rgba(221,185,112,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(...e); g.lineTo(...c); g.lineTo(...b); g.stroke();
      g.strokeStyle = 'rgba(22,24,36,.7)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.lineTo(...e); g.closePath(); g.stroke();
      // damp and moss at the foot
      g.fillStyle = 'rgba(62,92,70,.32)';
      for (let i = 0; i < 4 + Math.round(w + d); i++) {
        const t = rand(), onX = rand() < .6, p = onX ? iso(-w / 2 + t * w, d / 2, 2 + rand() * 12) : iso(w / 2, -d / 2 + t * d, 2 + rand() * 12);
        g.beginPath(); g.ellipse(p[0], p[1], 7 + rand() * 9, 3 + rand() * 4, 0, 0, 6.283); g.fill();
      }
      // a crack and, on some pieces, a rune that glows faintly
      g.strokeStyle = 'rgba(10,12,20,.75)'; g.lineWidth = 1.6; g.lineJoin = 'round';
      if (rand() < .4) { const t = rand() * w, p = iso(-w / 2 + t, d / 2, 70); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] + 4, p[1] + 14); g.lineTo(p[0] - 3, p[1] + 26); g.lineTo(p[0] + 5, p[1] + 40); g.stroke(); }
      if ((o.v || 0) === 3 && w >= d) {
        const p = iso(0, d / 2, 46);
        glow(g, '#59d9ff', 8, () => { g.strokeStyle = 'rgba(140,230,255,.75)'; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0] - 8, p[1] + 4); g.lineTo(p[0], p[1] - 10); g.lineTo(p[0] + 8, p[1] + 4); g.moveTo(p[0], p[1] - 10); g.lineTo(p[0], p[1] + 18); g.moveTo(p[0] - 6, p[1] + 5); g.lineTo(p[0] + 6, p[1] + 5); g.stroke(); });
      }
    },
  };

  // ---- pillars --------------------------------------------------------------------------------------------------------------------
  City.art.pillar = {
    box: [200, 330, 100, 280],
    draw(g, o) {
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(8, 8, 70, 28, 0, 0, 6.283); g.fill();
      const stone = o.y < 39 && o.x > 68 ? ['#aa8266', '#805d53', '#473a3e'] : o.y < 41 && o.x >= 105 ? ['#94859c', '#6d617b', '#3f3d54'] : [['#8a92a8', '#6d7590', '#444a62'], ['#7f879d', '#656c86', '#3e4359']][(o.v || 0) % 2];
      drum(g, .88, 0, 12, '#8f97ad', stone);                                        // plinth
      drum(g, .6, 12, 112, '#8a92a8', stone);                                       // shaft
      g.strokeStyle = 'rgba(20,24,38,.5)'; g.lineWidth = 2;                         // fluting
      for (const f of [-.3, 0, .3]) { const x = f * RX * .6 * 2; g.beginPath(); g.moveTo(x, -14); g.lineTo(x * .98, -112); g.stroke(); }
      drum(g, .76, 112, 124, '#9aa2b8', stone);                                     // capital
      drum(g, .9, 124, 134, '#b5a681', stone);
      ring(g, .64, 33, null, '#b68e55', 5); ring(g, .64, 104, null, '#b68e55', 5);
      // a ring of faint runes round the shaft
      glow(g, '#59d9ff', 6, () => { g.strokeStyle = 'rgba(120,220,255,.5)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(0, -62, .6 * RX, .6 * RY, 0, .15, Math.PI - .15); g.stroke(); });
      if ((o.v || 0) === 1) {                                                       // a crack and a broken edge
        g.strokeStyle = 'rgba(14,16,26,.8)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-8, -60); g.lineTo(-2, -72); g.lineTo(-10, -86); g.lineTo(-4, -100); g.stroke();
      }
    },
  };

  // ---- fire: a brazier and a torch stand. The flame is drawn live (`animate`). -------------------------------------------------------
  function flame(g, x, y, s, t, seed) {
    if (window.Landmarks?.flames) return Landmarks.flames(g, x, y, s * .52, t, seed);
    const a = Math.sin(t * 9 + seed) * .12, b = Math.sin(t * 13 + seed * 2) * .1, h = 36 * s * (1 + a);
    g.save(); g.translate(x, y);
    for (const [col, k] of [['rgba(255,110,30,.95)', 1], ['rgba(255,176,60,.95)', .72], ['rgba(255,236,170,.95)', .42]]) {
      g.fillStyle = col; g.beginPath(); g.moveTo(-11 * s * k, 0); g.bezierCurveTo(-13 * s * k, -h * .35 * k, -4 * s * k + b * 8, -h * .72 * k, b * 10 * s, -h * k);
      g.bezierCurveTo(5 * s * k + b * 6, -h * .66 * k, 13 * s * k, -h * .32 * k, 11 * s * k, 0); g.closePath(); g.fill();
    }
    g.restore();
  }
  function lightPool(g, x, y, r, a) {
    g.save(); g.globalCompositeOperation = 'lighter';
    g.translate(x, y); g.scale(1, .55);      // the light fades in the same oval as it is cut, or its long sides show an edge
    const gr = g.createRadialGradient(0, 0, 2, 0, 0, r); gr.addColorStop(0, `rgba(255,170,80,${a})`); gr.addColorStop(.45, `rgba(255,120,40,${a * .35})`); gr.addColorStop(1, 'rgba(255,100,30,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 6.283); g.fill(); g.restore();
  }
  City.art.brazier = {
    box: [200, 260, 100, 200],
    draw(g, o) {
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(6, 6, 44, 17, 0, 0, 6.283); g.fill();
      for (const dx of [-26, 0, 26]) line(g, [[dx * .5, -46], [dx, 0]], '#252833', 6);
      g.fillStyle = '#2d313e'; g.strokeStyle = '#14161e'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(-40, -52); g.lineTo(40, -52); g.lineTo(26, -30); g.lineTo(-26, -30); g.closePath(); g.fill(); g.stroke();
      ellipse(g, 0, -52, 40, 15, '#3a3f50', '#14161e');
      ellipse(g, 0, -53, 32, 11, '#e0561e');
      for (let i = 0; i < 5; i++) ellipse(g, -16 + i * 8, -54 + (i % 2) * 2, 6, 3, i % 2 ? '#ffb040' : '#ff7a28');
    },
    animate(g, o, sx, sy, t) {
      lightPool(g, sx, sy - 40, 150, .22 + .05 * Math.sin(t * 7 + o.x));
      flame(g, sx, sy - 54, 1.15, t, o.x * 3.1 + o.y);
      g.save(); g.globalAlpha = .8; g.fillStyle = '#ffd9a0';
      for (let i = 0; i < 4; i++) { const p = (t * .5 + i / 4 + o.x) % 1; g.globalAlpha = (1 - p) * .8; g.fillRect(sx + Math.sin(i * 5 + t * 2) * 14, sy - 66 - p * 58, 2, 2); }
      g.restore(); g.globalAlpha = 1;
    },
  };
  City.art.torch = {
    box: [120, 220, 60, 170],
    draw(g, o) {
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(4, 4, 22, 9, 0, 0, 6.283); g.fill();
      line(g, [[0, 0], [0, -74]], '#1c1e28', 8); line(g, [[0, 0], [0, -74]], '#4a4e60', 4);
      line(g, [[-10, -4], [10, -4]], '#2d313e', 6);
      g.fillStyle = '#2d313e'; g.strokeStyle = '#14161e'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-11, -80); g.lineTo(11, -80); g.lineTo(7, -68); g.lineTo(-7, -68); g.closePath(); g.fill(); g.stroke();
    },
    animate(g, o, sx, sy, t) {
      lightPool(g, sx, sy - 72, 110, .18 + .04 * Math.sin(t * 8 + o.x * 2));
      flame(g, sx, sy - 80, .8, t, o.x * 2.3 + o.y * 1.7);
    },
  };

  // ---- sarcophagus and bones ------------------------------------------------------------------------------------------------------------
  City.art.sarcophagus = {
    box: [240, 240, 120, 180],
    draw(g, o) {
      const lid = (o.v || 0) % 2 ? ['#8a90a2', '#5f6578', '#474c5d'] : ['#7c8498', '#585e72', '#40455a'];
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(8, 8, 84, 32, 0, 0, 6.283); g.fill();
      prism(g, 1.7, .9, 24, lid[0], lid[1], lid[2]);
      prism(g, 1.5, .72, 10, '#99a0b4', '#6a7088', '#4c5167', 24);
      // a carved figure on the lid, arms crossed, and a rune at its head
      const p = (x, y) => iso(x, y, 34);
      line(g, [p(-.55, 0), p(.55, 0)], 'rgba(30,34,50,.7)', 4); line(g, [p(.2, -.18), p(.2, .18)], 'rgba(30,34,50,.7)', 3);
      ellipse(g, ...p(-.62, 0), 6, 4, 'rgba(30,34,50,.6)');
      if ((o.v || 0) === 2) { g.strokeStyle = 'rgba(14,16,26,.85)'; g.lineWidth = 2; const q = iso(.5, .3, 30); g.beginPath(); g.moveTo(...q); g.lineTo(q[0] + 8, q[1] + 10); g.lineTo(q[0] + 2, q[1] + 22); g.stroke(); }
    },
  };
  City.art.bones = {
    box: [90, 70, 45, 50],
    draw(g, o) {
      const r = rng((o.v || 0) * 53 + 3), bone = '#d6cfb6', dark = '#4a4636';
      const stick = (x0, y0, x1, y1) => { line(g, [[x0, y0], [x1, y1]], dark, 6); line(g, [[x0, y0], [x1, y1]], bone, 3.4); ellipse(g, x0, y0, 3.2, 2.6, bone, dark); ellipse(g, x1, y1, 3.2, 2.6, bone, dark); };
      stick(-20 + r() * 6, 2, 14, -6 + r() * 6); stick(-12, -8, 20, 6 + r() * 4);
      if ((o.v || 0) % 2 === 0) {                                                      // a skull
        ellipse(g, 6, -12, 11, 9, bone, dark); ellipse(g, 6, -3, 7, 4, '#cbc4aa', dark);
        ellipse(g, 2, -13, 2.6, 3, '#1c1a14'); ellipse(g, 10, -13, 2.6, 3, '#1c1a14');
      } else { for (let i = 0; i < 3; i++) { g.strokeStyle = dark; g.lineWidth = 5; g.beginPath(); g.arc(-4 + i * 9, -2, 9, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); g.strokeStyle = bone; g.lineWidth = 2.6; g.stroke(); } }
    },
  };

  // ---- the stairways, drawn by field.js's drawPortal --------------------------------------------------------------------------------------
  // Stairs down (in Skaldholm, beside the Meeting Stone): a stone-rimmed stairwell whose steps run north, away from you, down into
  // a dark tunnel mouth with a blue glow. You step on from the south. It is centred on the portal; the posts around it are collision only.
  // Coursed stone for the stairwell, painted once a shape and kept: these blocks are drawn every frame.
  const kept = new Map();
  function laid(g, w, d, h, top, left, right, z = 0) {
    if (!window.Wilds?.mat || !City.kit.block) return prism(g, w, d, h, top, left, right, z);
    const key = [w, d, h, top].join('|'); let s = kept.get(key);
    if (!s) { const X = (w + d) * 22 + 3, Y = (w + d) * 11 + h + 3, k = 1.5, c = document.createElement('canvas'); c.width = Math.ceil(X * 2 * k); c.height = Math.ceil((Y + (w + d) * 11 + 3) * k); const q = c.getContext('2d'); q.setTransform(k, 0, 0, k, X * k, Y * k); City.kit.block(q, w, d, h, top, left, right, 0, Math.max(6, Math.min(12, h)), 24); s = { c, x: -X, y: -Y, w: c.width / k, h: c.height / k }; kept.set(key, s); }
    g.drawImage(s.c, s.x, s.y - z, s.w, s.h);
  }
  function stairsDown(g, sx, sy, t, title = 'Stairs to the Undervault') {
    g.save(); g.translate(sx, sy);
    const P = (x, y, z = 0) => iso(x, y, z), X0 = -1.7, X1 = 1.7, Y0 = -2.0, Y1 = 1.2;
    const face = (pts, fill, stroke = null) => poly(g, pts, fill, stroke, 1.2);
    // paving round the opening
    face([P(-2.25, -2.6), P(2.25, -2.6), P(2.25, 1.75), P(-2.25, 1.75)], '#a39b88', '#4a4234');
    // the dark pit, the far wall going down into a tunnel mouth, and the west wall's inner face
    face([P(X0, Y0), P(X1, Y0), P(X1, Y1), P(X0, Y1)], '#05060a');
    // Below-ground faces must never escape the visible stairwell aperture.
    g.save(); g.beginPath();
    [P(X0,Y0),P(X1,Y0),P(X1,Y1),P(X0,Y1)].forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
    g.closePath();g.clip();
    const wall = g.createLinearGradient(0, P(0, Y0, 0)[1], 0, P(0, Y0, -60)[1]); wall.addColorStop(0, '#62697c'); wall.addColorStop(1, '#10131c');
    face([P(X0, Y0, 0), P(X1, Y0, 0), P(X1, Y0, -64), P(X0, Y0, -64)], wall, null);
    face([P(X0, Y0, 0), P(X0, Y1, 0), P(X0, Y1, -52), P(X0, Y0, -52)], '#2b3042', null);
    // the courses of the two walls, block by block
    for (let k = 0; k < 6; k++) { const z = -k * 9; for (let i = 0; i < 6; i++) { const w = (X1 - X0) / 5, a = Math.max(X0, X0 + (i - (k % 2 ? .5 : 0)) * w), b = Math.min(X1, a + w - .02), c = 92 - k * 11 + ((i * 7 + k * 5) % 5) * 4; if (b > a) face([P(a, Y0, z), P(b, Y0, z), P(b, Y0, z - 8), P(a, Y0, z - 8)], `rgb(${c},${c + 3},${c + 12})`, 'rgba(8,8,16,.6)'); }
      for (let i = 0; i < 6; i++) { const w = (Y1 - Y0) / 5, a = Math.max(Y0, Y0 + (i - (k % 2 ? .5 : 0)) * w), b = Math.min(Y1, a + w - .02), c = 58 - k * 7 + ((i * 3 + k * 5) % 4) * 4; if (b > a) face([P(X0, a, z), P(X0, b, z), P(X0, b, z - 8), P(X0, a, z - 8)], `rgb(${c},${c + 2},${c + 12})`, 'rgba(6,6,14,.6)'); } }
    glow(g, '#59d9ff', 24 + 8 * Math.sin(t * 1.7), () => { const q = P(0, Y0, -44); g.fillStyle = 'rgba(80,190,255,.32)'; g.beginPath(); g.ellipse(q[0], q[1], 54, 20, 0, 0, 6.283); g.fill(); });
    // the tunnel mouth: a ring of cut stones round the dark, with what burns far below just reaching it
    { const mouth = (w, up) => { const l = P(-w, Y0, -64), r = P(w, Y0, -64), a = P(-w, Y0, -34), b = P(w, Y0, -34), m = P(0, Y0, up); g.beginPath(); g.moveTo(...l); g.lineTo(...a); g.bezierCurveTo(a[0], a[1] - 17, m[0] - 26, m[1] - 9, ...m); g.bezierCurveTo(m[0] + 26, m[1] + 15, b[0], b[1] - 17, ...b); g.lineTo(...r); g.closePath(); };
      mouth(1.36, -3); g.fillStyle = '#8d8b94'; g.fill(); g.strokeStyle = 'rgba(8,8,16,.8)'; g.lineWidth = 1.4; g.stroke(); for (let i = 1; i < 10; i++) { const a = Math.PI * i / 10, x = -Math.cos(a), z = Math.sin(a), p = P(x * 1.1, Y0, -34 + z * 21), q = P(x * 1.36, Y0, -34 + z * 30); line(g, [p, q], 'rgba(12,10,20,.7)', 1.2); }
      mouth(1.1, -12); const d = g.createLinearGradient(0, P(0, Y0, -10)[1], 0, P(0, Y0, -50)[1]); d.addColorStop(0, '#04050a'); d.addColorStop(1, '#16384e'); g.fillStyle = d; g.fill(); g.strokeStyle = 'rgba(0,0,0,.7)'; g.stroke(); }
    // steps, deepest first: each further north and lower, darker the deeper it goes
    const steps = 7, run = (Y1 - Y0) / steps;
    for (let k = steps - 1; k >= 0; k--) {
      const y1 = Y1 - k * run, y0 = y1 - run, z = -k * 6, shade = 1 - k / (steps + .5);
      const tread = lerpColor([30, 34, 48], [176, 172, 184], shade), riser = lerpColor([10, 12, 18], [84, 82, 98], shade);
      face([P(X0, y1, z), P(X1, y1, z), P(X1, y1, z - 6), P(X0, y1, z - 6)], rgb(riser));
      face([P(X0, y0, z), P(X1, y0, z), P(X1, y1, z), P(X0, y1, z)], rgb(tread), 'rgba(8,8,14,.5)');
      if (window.Wilds) { line(g, [P(X0, y1, z), P(X1, y1, z)], `rgba(236,232,240,${.5 * shade})`, 1.6); for (let j = 1; j < 4; j++) { const x = X0 + (X1 - X0) * (j + (k % 2 ? .3 : -.2)) / 4; line(g, [P(x, y0, z), P(x, y1, z), P(x, y1, z - 6)], 'rgba(8,8,14,.38)', 1); } }
    }
    g.restore();
    // Dressed stone border and lit inset treads make the opening read as a descent.
    for (let k=0;k<7;k++) { const y=Y0+(Y1-Y0)*k/7; const a=P(-1.92,y,18),b=P(-1.92,y+.28,18);line(g,[a,b],'#e8dfc9',2); }
    // parapets: north (behind), west and east, and short stubs either side of the way in
    const parapet = (cx, cy, w, d, h = 17) => { g.save(); g.translate(...P(cx, cy)); laid(g, w, d, h, '#bdb5a4', '#948c7a', '#726a5a'); g.restore(); };
    parapet(0, -2.3, 4.9, .6); parapet(-1.98, -.4, .5, 3.4); parapet(1.98, -.4, .5, 3.4);
    // the lantern pillars either side of the way in
    for (const side of [-1, 1]) {
      g.save(); g.translate(...P(side * 1.95, 1.55));
      laid(g, .55, .55, 62, '#bdb5a4', '#948c7a', '#726a5a');
      laid(g, .7, .7, 8, '#c9c1b0', '#9c9482', '#7a7262', 62);
{ const L = g.createLinearGradient(0, -96, 0, -76); L.addColorStop(0, '#ffb14a'); L.addColorStop(.6, '#fff0b8'); L.addColorStop(1, '#ffc066'); g.fillStyle = L; g.fillRect(-7, -95, 14, 18); g.strokeStyle = '#2b2620'; g.lineWidth = 1.8; g.strokeRect(-7, -95, 14, 18); line(g, [[0, -95], [0, -77]], '#2b2620', 1.4); poly(g, [[-10, -94], [10, -94], [4, -103], [-4, -103]], '#4a4236', '#1c1813', 1.2); poly(g, [[-9, -75], [9, -75], [8, -78], [-8, -78]], '#4a4236', '#1c1813', 1); line(g, [[-3, -103], [0, -108], [3, -103]], '#2b2620', 1.6); }
      g.restore();
      glow(g, '#ffb860', 16, () => { const q = P(side * 1.95, 1.55, 87); g.fillStyle = 'rgba(255,200,120,.4)'; g.beginPath(); g.arc(q[0], q[1], 9, 0, 6.283); g.fill(); });
    }
    const label = P(0, -2.6, 36);
    text(g, title, label[0], label[1] - 6, 16, '#a9ecff');
    g.restore();
  }
  // Stairs up (in the dungeon's first hall): steps climbing west into a doorway in the wall, daylight spilling down them.
  function stairsUp(g, sx, sy, t) {
    g.save(); g.translate(sx, sy);
    const P = (x, y, z = 0) => iso(x, y, z);
    Basins.stairs(g, t);
    const label = P(.4, -2.1, 128);
    text(g, 'Stairs up', label[0], label[1], 16, '#ffe9b0');
    g.restore();
  }
  // The magic portal that opens when the Hollow King falls (grows in over a second and a half, then swirls).
  function exitPortal(g, sx, sy, t, age = 9) {
    const k = Math.max(0, Math.min(1, age / 1.6)), e = 1 - (1 - k) * (1 - k);
    g.save(); g.translate(sx, sy);
    const R = 1.5 * e;
    glow(g, '#9cff8f', 26, () => { ring(g, R, 0, 'rgba(20,50,30,.7)', '#b8ffa8', 3); });
    for (let i = 0; i < 4; i++) {
      const a = t * (1.1 + i * .3) + i * 1.9, rr = R * (.35 + i * .2);
      g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${150 + i * 25},255,${170 + i * 20},${.5 - i * .08})`; g.lineWidth = 3;
      g.beginPath(); g.ellipse(0, 0, rr * RX, rr * RY, 0, a, a + 3.4); g.stroke(); g.restore();
    }
    g.save(); g.globalCompositeOperation = 'lighter';
    const col = g.createLinearGradient(0, -190 * e, 0, 0); col.addColorStop(0, 'rgba(160,255,160,0)'); col.addColorStop(1, 'rgba(160,255,170,.45)');
    g.fillStyle = col; g.beginPath(); g.ellipse(0, -90 * e, R * RX * .8, 100 * e, 0, 0, 6.283); g.fill(); g.restore();
    for (let i = 0; i < 10; i++) {                                    // motes rising off the portal
      const s = (t * .3 + i / 10) % 1, a = i * 2.3 + t * .6;
      g.globalAlpha = Math.sin(s * Math.PI) * .8 * e; g.fillStyle = '#d4ffc8';
      g.fillRect(Math.cos(a) * R * RX * .8 * (1 - s * .4) - 1, -s * 150 + Math.sin(a) * R * RY * .8, 2.6, 2.6);
    }
    g.globalAlpha = 1;
    if (e > .6) text(g, 'The Way Out', 0, -166, 17, '#d4ffc8');
    g.restore();
  }
  window.VaultArt = { stairsDown, stairsUp, exitPortal, flame, lightPool, ground, detail, minimap };
})();
