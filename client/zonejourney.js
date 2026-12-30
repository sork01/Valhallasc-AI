'use strict';
// Presentation only: crossings still happen immediately in the authoritative world.
(() => {
  const sea = z => z?.theme === 'deep' || z?.theme === 'nacre';
  const sky = z => z?.theme === 'sky';
  const tr = s => window.Locale?.translate(s) || s;
  let active = null, timer;
  function route(from, to) {
    if (from?.theme === 'skybridge' || to?.theme === 'skybridge') return null;
    if (sky(to) && !sky(from)) return { kind: 'sky', up: true, text: 'Ascending into the sky', detail: 'The clouds fall away beneath you.' };
    if (sea(to) && !sea(from)) return { kind: 'sea', up: false, text: 'Descending to the ocean floor', detail: 'The surface fades far above you.' };
    if (sea(to) && sea(from)) return { kind: 'sea', up: null, text: 'Along the ocean floor', detail: 'Beneath the waves, the seabed continues.' };
    if (sky(from) && !sky(to)) return { kind: 'sky', up: false, text: 'Descending from the sky', detail: 'Leaving the clouds for the land below.' };
    if (sea(from) && !sea(to)) return { kind: 'sea', up: true, text: 'Rising to the surface', detail: 'Leaving the ocean floor behind.' };
    return null;
  }
  const location = z => sky(z) ? 'High in the sky · above the clouds' : sea(z) ? 'Ocean floor · deep beneath the surface' : '';
  function clear() {
    active = null; clearTimeout(timer);
    const notice = document.getElementById('zone-journey'); if (notice) notice.hidden = true;
  }
  function enter(from, to, initial) {
    clear();
    const badge = document.getElementById('zone-altitude'), label = location(to);
    if (badge) { badge.textContent = tr(label); badge.hidden = !label; }
    const trip = route(from, to);
    // Reconnecting to a saved location is not another climb or dive.
    // A crossing cutscene tells the same story, so the plain notice would only repeat it.
    if (initial || !trip || window.Cutscene?.active) return;
    active = { ...trip, at: performance.now() };
    const notice = document.getElementById('zone-journey');
    if (notice) {
      notice.dataset.kind = trip.kind;
      notice.querySelector('b').textContent = (trip.up === null ? '↔  ' : trip.up ? '↑  ' : '↓  ') + tr(trip.text);
      notice.querySelector('span').textContent = tr(trip.detail);
      notice.hidden = false;
    }
    // It stays for 4.6 seconds that can be seen: time the screen stood still while the new place was being painted is given back, up to 6 s.
    let last = performance.now(), lost = 0; const mine = active, watch = now => { if (active !== mine) return; lost += Math.max(0, now - last - 400); last = now; requestAnimationFrame(watch); }; requestAnimationFrame(watch);
    const done = () => { const more = Math.min(6000, lost); lost = -1e9; if (more > 0) timer = setTimeout(clear, more); else clear(); }; timer = setTimeout(done, 4600);
  }
  // Soft cloud banks below the islands give the void a visible floor far below.
  function cloud(g, x, y, r) {      // painted heaps of vapour (depths.js), three to a bank, no two banks alike
    g.beginPath(); g.ellipse(x, y + r * .04, r * 1.1, r * .22, 0, 0, Math.PI * 2);      // the thin haze the heaps stand in
    g.save(); g.translate(x, y + r * .04); g.scale(1, .2); const G = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.1); G.addColorStop(0, 'rgba(236,245,255,.42)'); G.addColorStop(1, 'rgba(236,245,255,0)'); g.fillStyle = G; g.fill(); g.restore();
    const n = Math.abs(Math.round(r * 7)) % 5; for (const [k, dx, dy, w] of [[1, -.46, .05, 1.15], [3, .44, .04, 1.25], [0, 0, 0, 1.7]]) g.drawImage(Depths.bank((n + k) % 5), x + (dx - w / 2) * r, y + dy * r - w * r * .30, w * r, w * r * .42);
  }
  function belowClouds(g, w, h, t, cx, cy, still) {
    g.save();
    for (let layer = 0; layer < 2; layer++) {
      g.globalAlpha = layer ? .8 : .5;
      for (let i = 0; i < 8; i++) {
        const span = w + 650, drift = still ? 0 : t * (5 + layer * 4);
        const x = ((i * 317 + layer * 143 + drift - cx * (.08 + layer * .05)) % span + span) % span - 325;
        const y = h * (.34 + layer * .29) + Math.sin(i * 2.7) * 80 - Math.sin(cy * .0003) * 35;
        cloud(g, x, y, 160 + i % 3 * 34);
      }
    }
    g.restore();
  }
  // Foreground travel moves opposite the traveller: down for climbing, up for diving.
  // Keep the centre clear, use no camera shake/zoom, and suppress motion entirely when requested.
  function draw(g, w, h, still) {
    if (!active || still || active.up === null) return;
    const age = (performance.now() - active.at) / 1000;
    if (age >= 3.4) return;
    const fade = Math.min(1, age * 3) * Math.min(1, (3.4 - age) / 1.1), sign = active.up ? 1 : -1;
    g.save(); g.globalAlpha = fade;
    const wash = g.createLinearGradient(0, 0, 0, h);
    wash.addColorStop(0, active.kind === 'sky' ? 'rgba(198,229,255,.22)' : 'rgba(8,99,139,.26)');
    wash.addColorStop(1, 'rgba(8,30,60,0)'); g.fillStyle = wash; g.fillRect(0, 0, w, h);
    if (active.kind === 'sky') {
            for (let i = 0; i < 10; i++) {
        const x = i % 2 ? w * .94 : w * .06;
        const y = ((i * 173 + sign * age * (190 + i % 3 * 45)) % (h + 300) + h + 300) % (h + 300) - 150;
        cloud(g, x + Math.sin(i * 3) * 90, y, 150 + i % 3 * 35);
      }
    } else {
      // The bright underside of the surface recedes upward during the dive.
      const surface = g.createLinearGradient(0, 0, 0, h * .5);
      surface.addColorStop(0, `rgba(132,238,255,${.36 * Math.max(0, 1 - age / 2.8)})`);
      surface.addColorStop(1, 'rgba(40,159,195,0)'); g.fillStyle = surface; g.fillRect(0, 0, w, h * .5);
      const surfaceY = active.up ? -h * .3 + age * h * .15 : h * .28 - age * h * .28, light = [176, 244, 252], puff = Craft.puff(light);
      g.globalCompositeOperation = 'lighter'; g.save(); g.beginPath(); g.ellipse(w * .5, surfaceY, w * .8, h * .5, 0, 0, Math.PI * 2); g.clip();      // the light around the break in the surface
      g.globalAlpha = fade * .34; g.drawImage(puff, -w * .3, surfaceY - h * .5, w * 1.6, h); g.restore();
      for (const [k, dx, wide] of [[.80, Math.sin(age * .8) * 24, 1.5], [.50, -Math.sin(age * .6 + 1) * 34, 1.9]]) { g.globalAlpha = fade * k; g.drawImage(Depths.ceiling(light), w * (.5 - wide / 2) + dx, surfaceY - h * .17, w * wide, h * .60); }
      g.globalCompositeOperation = 'source-over'; const air = Depths.bubble();
      for (let i = 0; i < 46; i++) {      // small ones in strings, now and then a large one; each wobbles on its way
        const near = (i * 7 % 11) / 11, x = i % 2 ? w - 20 - (i * 47 % (w * .27)) : 20 + (i * 47 % (w * .27)), r = i % 9 === 4 ? 13 + near * 9 : 2.4 + near * 6;
        const y = ((i * 97 + sign * age * (170 + near * 190 + r * 5)) % (h + 80) + h + 80) % (h + 80) - 40, X = x + Math.sin(i * 2.3 + age * (3.4 - near)) * (4 + r * .7), q = 1 + Math.sin(age * 9 + i) * .05;
        g.globalAlpha = fade * (.45 + near * .5); g.strokeStyle = 'rgba(214,248,255,.16)'; g.lineWidth = 1; g.beginPath(); g.arc(X, y, r * .9, 0, Math.PI * 2); g.stroke(); g.drawImage(air, X - r * q, y - r / q, r * 2 * q, r * 2 / q);
      }
    }
    g.restore();
  }
  // Wind and water passages stay anchored to the crossing, without raised fake floor.
  // The mouth of a passage: a ring of cut stones round a shaft whose far wall catches the light. Made once for sky and once for sea.
  const mouths = {};
  function mouth(water) {
    const key = water ? 'sea' : 'sky'; if (mouths[key]) return mouths[key]; const K = 2, W = 220, H = 130, c = document.createElement('canvas'); c.width = W * K; c.height = H * K; const g = c.getContext('2d'); g.scale(K, K); g.translate(W / 2, 62);
    const C = water ? { top: ['#6f9a9c', '#5b8890', '#84aaa6', '#4e7c86'], side: '#23464f', wall: ['#2f6672', '#0c2f40', '#04141f'], trim: '#8feaf0' } : { top: ['#cfd3e4', '#bcc2d8', '#dcdfea', '#aeb6cf'], side: '#6d7596', wall: ['#8f98ba', '#4a5580', '#1c2650'], trim: '#e2bf7c' }, N = 20, hash = i => { const v = Math.sin(i * 91.7 + (water ? 3 : 0)) * 43758.5; return v - Math.floor(v); };
    { g.save(); g.translate(5, 7); g.scale(1, .47); const q = g.createRadialGradient(0, 0, 78, 0, 0, 106); q.addColorStop(0, 'rgba(14,18,40,.50)'); q.addColorStop(1, 'rgba(14,18,40,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 106, 0, Math.PI * 2); g.fill(); g.restore(); }
    // the outer face of the ring, the shaft, and the far wall of the shaft going down into the dark
    g.fillStyle = C.side; g.beginPath(); g.ellipse(0, 7, 91, 42, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = C.wall[2]; g.beginPath(); g.ellipse(0, 0, 73, 33.5, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.beginPath(); g.ellipse(0, 0, 73, 33.5, 0, 0, Math.PI * 2); g.clip(); for (let k = 0; k < 4; k++) { g.fillStyle = k < 2 ? C.wall[k] : C.wall[1]; g.globalAlpha = [1, 1, .5, .0][k]; g.beginPath(); g.ellipse(0, 0, 74, 34.5, 0, 0, Math.PI * 2); g.ellipse(0, [9, 18, 26, 30][k], 73, 33.5, 0, 0, Math.PI * 2, true); if (k === 0) g.fill('evenodd'); else { g.globalAlpha *= .62; g.fill('evenodd'); } } g.globalAlpha = 1; g.strokeStyle = 'rgba(8,14,34,.45)'; g.lineWidth = 1.2; for (let i = 0; i < 15; i++) { const a = Math.PI * (1.06 + i / 14 * .88), x = Math.cos(a) * 73, y = Math.sin(a) * 33.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 13); g.stroke(); } g.restore();
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2 + (hash(i) - .5) * .05, b = (i + 1) / N * Math.PI * 2 + (hash(i + 1) - .5) * .05, e = .012, m = (a + b) / 2, col = C.top[hash(i + 40) * 4 | 0]; g.beginPath(); g.ellipse(0, 0, 90, 41, 0, a + e, b - e); g.ellipse(0, 0, 73.5, 34, 0, b - e, a + e, true); g.closePath(); g.fillStyle = col; g.fill(); const q = g.createLinearGradient(-80, -30, 80, 36); q.addColorStop(0, 'rgba(255,255,255,.30)'); q.addColorStop(.5, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(18,22,56,.28)'); g.fillStyle = q; g.fill(); g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = 1; g.beginPath(); if (Math.sin(m) > 0) g.ellipse(0, 0, 74.5, 34.6, 0, a + e, b - e); else g.ellipse(0, 0, 89, 40.4, 0, a + e, b - e); g.stroke();
      if (Math.sin(a) > .1) { const x = Math.cos(a) * 90.5, y = Math.sin(a) * 41.5; g.strokeStyle = 'rgba(12,16,40,.55)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 7); g.stroke(); } }
    for (const [w, col] of [[4, 'rgba(20,18,40,.55)'], [2.2, C.trim], [.8, 'rgba(255,250,230,.8)']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.ellipse(0, 0, 82, 37.6, 0, 0, Math.PI * 2); g.stroke(); }
    return mouths[key] = { c, w: W, h: H, x: W / 2, y: 62 };
  }
  function approach(g, p, from, to, project, t, still) {
    window.Depths?.warm(to?.theme); const trip = route(from, to); if (!trip || trip.up === null) return false;
    const [sx, sy] = project(p.x, p.y), up = trip.up, water = trip.kind === 'sea' || sea(from);
    const time = still ? 0 : t, height = 200;
    g.save(); g.translate(sx, sy); g.lineCap = 'round'; g.lineJoin = 'round';
    // A grounded ring marks the actual server crossing in both directions.
    { const M = mouth(water); g.drawImage(M.c, -M.x, -M.y, M.w, M.h); }
    if (up) {
      // Only the LOWER end has a tall rising column.
      const glow = g.createLinearGradient(0, 0, 0, -height);
      glow.addColorStop(0, water ? 'rgba(68,202,222,.27)' : 'rgba(177,224,255,.24)');
      glow.addColorStop(1, 'rgba(177,224,255,0)');
      g.fillStyle = glow; g.globalAlpha = .27; for (let k = 0; k < 6; k++) { const w = 66 - k*10, q = w*1.32; g.beginPath(); g.moveTo(-w,2); g.lineTo(-q,-height); g.lineTo(q,-height); g.lineTo(w,2); g.ellipse(0,2,w,w*.45,0,0,Math.PI); g.closePath(); g.fill(); } g.globalAlpha = 1;      // (six beams inside one another: no hard side)
      for (let i = 0; i < 15; i++) {
        const f = (time*.32 + i/15)%1, y = -f*height, r = 40 + f*27, angle = time*2 + i*1.6;
        g.strokeStyle = water ? 'rgba(181,250,255,.7)' : 'rgba(233,248,255,.8)'; g.lineWidth = 2 + i%2;
        g.beginPath(); g.ellipse(0,y,r,r*.35,0,angle,angle+1.6); g.stroke();
        if (water) { g.beginPath(); g.arc(Math.sin(angle)*r,y,3+i%3,0,Math.PI*2); g.stroke(); }
      }
    } else {
      // At the UPPER end the passage sinks into the floor; no upward flight.
      for (let i = 0; i < 8; i++) {
        const f = i/7, r = 56-f*42, y = 7+f*11;
        g.fillStyle = water ? `rgba(10,${70-i*6},${96-i*8},.22)` : `rgba(${43-i*4},${57-i*5},${89-i*7},.24)`;
        g.beginPath(); g.ellipse(0,y,r,r*.42,0,0,Math.PI*2); g.fill();
      }
      for (let i = 0; i < 12; i++) {
        const f = (time*.38+i/12)%1, r = 69*(1-f)+8, angle = time*2+i*2.4;
        const x = Math.cos(angle)*r, y = Math.sin(angle)*r*.42+f*17;
        g.strokeStyle = water ? 'rgba(181,250,255,.8)' : 'rgba(233,248,255,.85)'; g.lineWidth = 2;
        g.beginPath(); g.ellipse(0,f*17,r,r*.42,0,angle,angle+.8); g.stroke();
        if (water) { g.beginPath(); g.arc(x,y,2.5,0,Math.PI*2); g.stroke(); }
      }
    }
    // Animated chevrons make the vertical direction explicit even without text.
    g.strokeStyle = water ? '#c5ffff' : '#f0f8ff'; g.lineWidth = 3.5;
    for (let i = 0; i < (up ? 3 : 2); i++) {
      const f = (time*.5+i/(up?3:2))%1, y = up ? -35-f*135 : -10+f*25;
      g.globalAlpha = still ? .9 : .35+.6*Math.sin(f*Math.PI);
      g.beginPath(); g.moveTo(-8,y+(up?5:-5)); g.lineTo(0,y+(up?-4:4)); g.lineTo(8,y+(up?5:-5)); g.stroke();
    }
    g.globalAlpha = 1;
    g.fillStyle = water ? 'rgba(157,238,250,.12)' : 'rgba(236,248,255,.2)';
    g.save(); g.beginPath(); g.ellipse(0, 0, 73, 33.5, 0, 0, Math.PI*2); if (up) g.rect(-90, -90, 180, 90); g.clip(); g.globalAlpha = water ? .35 : .9; cloud(g,0,up?6:12,64); g.restore();
    g.restore();
    const heading = water ? (up ? 'Rising current' : 'Dive into the depths') : (up ? 'Ride the updraft' : 'Descend through the clouds');
    const label = (up ? '↑  ' : '↓  ') + tr(heading), labelY = sy - (up ? height+32 : 184);      // (above the signpost's board)
    g.save(); g.font = '22px "Jua",sans-serif'; g.textAlign = 'center'; g.lineWidth = 5;
    g.strokeStyle = '#102d46'; g.fillStyle = '#ecfaff';
    g.strokeText(label,sx,labelY); g.fillText(label,sx,labelY);
    g.font = '17px "Jua",sans-serif'; g.strokeText(to.name,sx,labelY+26); g.fillText(to.name,sx,labelY+26);
    g.restore(); return true;
  }
  window.ZoneJourney = { route, location, enter, clear, draw, approach, belowClouds };
})();
