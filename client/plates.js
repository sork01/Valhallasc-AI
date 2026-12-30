'use strict';
// The small things laid over the world: health bars, the click marker, the rings on the ground, loot labels, the ghost's arrow, the forge weapon's orb.
(() => {
  const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, bars = new WeakMap();
  const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`, puff = c => window.Craft.puff(c), calm = () => !!window.Field?.reducedMotion?.() || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TONES = { foe: [[255, 142, 112], [214, 44, 52], [112, 14, 32]], elite: [[255, 176, 96], [214, 74, 30], [106, 24, 14]], friend: [[176, 244, 170], [70, 176, 96], [22, 84, 54]], guard: [[176, 230, 255], [70, 150, 214], [24, 66, 116]], escort: [[255, 232, 150], [226, 164, 52], [124, 74, 18]] };
  const pill = (g, x, y, w, h, r = h / 2) => { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2); g.lineTo(x + r, y + h); g.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); g.closePath(); };
  // A health bar let into a dark metal frame. `who` keeps the pale part that shows what the last blow took.
  function bar(g, who, x, y, w, h, f, tone = 'foe') {
    f = clamp(f, 0, 1); const T = TONES[tone] || TONES.foe, now = performance.now(); let m = who && bars.get(who); if (!m) { m = { f, lag: f, at: now, hit: 0 }; if (who) bars.set(who, m); }
    if (f < m.f - .0005) m.hit = now; m.f = f; const dt = Math.min(.1, (now - m.at) / 1000); m.at = now; if (m.lag < f || calm()) m.lag = f; else if (now - m.hit > 260) m.lag = Math.max(f, m.lag - dt * .9);
    g.save(); g.globalAlpha *= .5; g.fillStyle = '#05040a'; pill(g, x - 2, y - .5, w + 4, h + 4.5); g.fill(); g.globalAlpha /= .5;      // its shadow
    let q = g.createLinearGradient(0, y - 2, 0, y + h + 2); q.addColorStop(0, '#8f8370'); q.addColorStop(.35, '#4a4038'); q.addColorStop(1, '#1d1816'); g.fillStyle = q; pill(g, x - 2, y - 2, w + 4, h + 4); g.fill();
    q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#0b080d'); q.addColorStop(1, '#2a2026'); g.fillStyle = q; pill(g, x, y, w, h); g.fill(); g.clip();
    if (m.lag > f) { g.fillStyle = 'rgba(255,232,190,.82)'; g.fillRect(x + w * f, y, w * (m.lag - f), h); }
    if (f > 0) { const W = Math.max(1.5, w * f); q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, css(T[0])); q.addColorStop(.42, css(T[1])); q.addColorStop(1, css(T[2])); g.fillStyle = q; g.fillRect(x, y, W, h); g.fillStyle = 'rgba(255,255,255,.30)'; g.fillRect(x, y + h * .14, W, Math.max(.8, h * .18)); if (f < 1) { g.fillStyle = css(T[0], .9); g.fillRect(x + W - 1.2, y, 1.2, h); } }
    g.restore();
  }
  // The bar of a boss in sight: a forged frame with pointed ends, marked at every quarter.
  function boss(g, who, x, y, w, h, f) {
    const c = y + h / 2, frame = (o, e) => { g.beginPath(); g.moveTo(x - o, y - o); g.lineTo(x + w + o, y - o); g.lineTo(x + w + o + e, c); g.lineTo(x + w + o, y + h + o); g.lineTo(x - o, y + h + o); g.lineTo(x - o - e, c); g.closePath(); };
    g.save(); g.lineJoin = 'round'; g.globalAlpha = .5; g.fillStyle = '#04030a'; g.translate(0, 3); frame(6, 17); g.fill(); g.translate(0, -3); g.globalAlpha = 1;
    let q = g.createLinearGradient(0, y - 6, 0, y + h + 6); q.addColorStop(0, '#f6dfa4'); q.addColorStop(.3, '#b98d42'); q.addColorStop(.62, '#6d4c20'); q.addColorStop(1, '#2f1e0d'); g.fillStyle = q; frame(5, 15); g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(20,10,6,.9)'; g.stroke(); g.fillStyle = '#120a10'; g.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
    g.restore(); bar(g, who, x + 2, y + 1.5, w - 4, h - 3, f, f > .3 ? 'foe' : 'elite'); g.save(); g.strokeStyle = 'rgba(10,4,8,.55)'; g.lineWidth = 1.5; g.beginPath(); for (const k of [.25, .5, .75]) { g.moveTo(x + w * k, y + 1); g.lineTo(x + w * k, y + h - 1); } g.stroke();
    for (const s of [-1, 1]) { const X = s < 0 ? x - 10.5 : x + w + 10.5; q = g.createRadialGradient(X - 1.4, c - 1.8, .4, X, c, 5); q.addColorStop(0, '#ffe3d6'); q.addColorStop(.35, '#ea4a4a'); q.addColorStop(1, '#5e0d1c'); g.fillStyle = q; g.beginPath(); g.moveTo(X - 5, c); g.lineTo(X, c - 5); g.lineTo(X + 5, c); g.lineTo(X, c + 5); g.closePath(); g.fill(); g.lineWidth = 1; g.strokeStyle = '#2b160a'; g.stroke(); } g.restore();
  }
  // Where you clicked: four blades of light that close on the spot, lying on the ground.
  function mark(g, x, y, t) {
    const u = clamp(t / 1.2, 0, 1), a = (1 - u) ** .8 * Math.min(1, t * 14 + .3), r = calm() ? 15 : 13 + 17 * (1 - Math.min(1, t / .28)) ** 2 + Math.sin(t * 9) * 1.2; if (a <= 0) return;
    g.save(); g.translate(x, y); g.scale(1, .5); g.globalAlpha = .55 * a; g.drawImage(puff([24, 16, 8]), -30, -30, 60, 60); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .6 * a; g.drawImage(puff([255, 206, 104]), -26, -26, 52, 52); g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2); g.globalAlpha = a; g.beginPath(); g.moveTo(r - 5, 0); g.quadraticCurveTo(r + 3, -5.5, r + 13, -8); g.quadraticCurveTo(r + 8, 0, r + 13, 8); g.quadraticCurveTo(r + 3, 5.5, r - 5, 0); g.closePath(); g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = 'rgba(46,28,10,.75)'; g.stroke(); const q = g.createLinearGradient(r - 5, 0, r + 13, 0); q.addColorStop(0, '#fffbe2'); q.addColorStop(1, '#efae3c'); g.fillStyle = q; g.fill(); g.restore(); }
    g.restore();
  }
  // Around your own body while you walk as a ghost: a cold ring on the ground, and wisps that lift from it (drawn by `wisps`, with the body).
  function rest(g, x, y, t) {
    const k = calm() ? 1 : .85 + .15 * Math.sin(t * 2.4); g.save(); g.translate(x, y + 2); g.scale(1, .42); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .5 * k; g.drawImage(puff([110, 190, 255]), -58, -58, 116, 116); g.globalCompositeOperation = 'source-over';
    for (const [w, a, c] of [[9, .22, '120,196,255'], [3.4, .75, '186,230,255'], [1.2, .95, '246,253,255']]) { g.lineWidth = w; g.strokeStyle = `rgba(${c},${a * k})`; g.beginPath(); g.arc(0, 0, 33, 0, TAU); g.stroke(); }
    g.rotate(calm() ? 0 : t * .25); g.lineWidth = 2; g.strokeStyle = `rgba(206,238,255,${.7 * k})`; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = i % 3 ? 38 : 35, R = i % 3 ? 42 : 47; g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.stroke(); } g.restore();
  }
  function wisps(g, x, y, t) { if (calm()) return; g.save(); g.globalCompositeOperation = 'lighter'; const p = puff([150, 214, 255]); for (let i = 0; i < 7; i++) { const u = (t * .32 + i / 7) % 1, r = 3.5 + 3 * (1 - u); g.globalAlpha = Math.sin(u * Math.PI) * .8; g.drawImage(p, x + Math.cos(i * 2.4) * 28 + Math.sin(u * 5 + i) * 6 - r, y + Math.sin(i * 2.4) * 11 - u * 62 - r * 1.5, r * 2, r * 3); } g.restore(); }
  // The ghost's way back to its body: a dart of the same cold light.
  function arrow(g, x, y, angle, t) {
    const push = calm() ? 0 : 3 * Math.sin(t * 4); g.save(); g.translate(x, y); g.rotate(angle); g.translate(push, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .6; g.drawImage(puff([90, 178, 255]), -38, -26, 72, 52); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.beginPath(); g.moveTo(25, 0); g.quadraticCurveTo(8, -6, -7, -16); g.quadraticCurveTo(-1, -7, -3, -4); g.quadraticCurveTo(-14, -3, -26, 0); g.quadraticCurveTo(-14, 3, -3, 4); g.quadraticCurveTo(-1, 7, -7, 16); g.quadraticCurveTo(8, 6, 25, 0); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = 'rgba(8,26,48,.85)'; g.stroke(); let q = g.createLinearGradient(-26, 0, 25, 0); q.addColorStop(0, 'rgba(120,200,255,.35)'); q.addColorStop(.5, '#7fd0ff'); q.addColorStop(1, '#f4fdff'); g.fillStyle = q; g.fill();
    g.globalAlpha = .7; g.beginPath(); g.moveTo(25, 0); g.quadraticCurveTo(8, 5, -7, 15); g.quadraticCurveTo(-1, 7, -3, 0); g.closePath(); g.fillStyle = 'rgba(20,84,150,.55)'; g.fill(); g.restore();
  }
  // Words over the world, on a soft dark ribbon so they read on snow and at night alike.
  function label(g, text, x, y, size, colour) { g.save(); g.font = `${size}px "Jua", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const w = g.measureText(text).width / 2 + 16, q = g.createLinearGradient(x - w, 0, x + w, 0); q.addColorStop(0, 'rgba(14,10,18,0)'); q.addColorStop(.16, 'rgba(14,10,18,.72)'); q.addColorStop(.84, 'rgba(14,10,18,.72)'); q.addColorStop(1, 'rgba(14,10,18,0)'); g.fillStyle = q; g.fillRect(x - w, y - size * .98, w * 2, size * 1.34); g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = 'rgba(18,10,14,.9)'; g.strokeText(text, x, y); g.fillStyle = colour; g.fillText(text, x, y); g.restore(); }
  // A live coal the forge weapon keeps circling its bearer.
  function orb(g, x, y, t, a) {
    const k = calm() ? 1 : .9 + .1 * Math.sin(t * 13); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .75 * a * k; g.drawImage(puff([255, 96, 24]), x - 30, y - 30, 60, 60); g.globalAlpha = .9 * a; g.drawImage(puff([255, 190, 84]), x - 14, y - 14, 28, 28);
    if (!calm()) for (let i = 1; i < 7; i++) { const u = i / 7, b = t * 3 - i * .13, dx = (Math.cos(b) - Math.sin(b) - Math.cos(t * 3) + Math.sin(t * 3)) * 35, dy = (Math.cos(b) + Math.sin(b) - Math.cos(t * 3) - Math.sin(t * 3)) * 17.6, r = 10 * (1 - u) + 2; g.globalAlpha = .55 * a * (1 - u); g.drawImage(puff([255, 120, 36]), x + dx - r, y + dy - r, r * 2, r * 2); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = a; const q = g.createRadialGradient(x - 2, y - 2.6, .5, x, y, 7.5); q.addColorStop(0, '#fffbe0'); q.addColorStop(.35, '#ffd36a'); q.addColorStop(.75, '#f0641c'); q.addColorStop(1, '#8e2408'); g.fillStyle = q; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill(); g.restore();
  }
  // Someone whose picture is still on its way: a figure of soft light, standing or fallen.
  function shade(g, down) { g.save(); g.globalAlpha *= .55; const p = puff([150, 166, 200]); if (down) g.drawImage(p, -30, -19, 60, 26); else { g.drawImage(p, -17, -74, 34, 80); g.drawImage(p, -13, -98, 26, 30); } g.restore(); }
  // The square's stone inlay in Greenmeadow: two rings of worn slabs and a compass star, cut into the paving.
  let inlay = null;
  function plaza(g, x, y, R) {
    if (!inlay || inlay.R !== R) {
      const w = R * 62.225 + 12, c = document.createElement('canvas'); c.width = Math.ceil(w * 2); c.height = Math.ceil(w); const p = c.getContext('2d'), rnd = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }; p.translate(w, w / 2); p.scale(1, .5); p.lineJoin = 'round';
      const ring = (r0, r1, n, z) => { for (let i = 0; i < n; i++) { const d = .10 / n, a = (i + d + (rnd(i, z) - .5) * .12) / n * TAU, b = (i + 1 - d + (rnd(i + 1 === n ? 0 : i + 1, z) - .5) * .12) / n * TAU, L = 168 + rnd(i, z + 3) * 34 | 0, wear = rnd(i, z + 7); p.beginPath(); p.arc(0, 0, r1, a, b); p.arc(0, 0, r0, b, a, true); p.closePath(); p.globalAlpha = .62 + .22 * wear; p.fillStyle = `rgb(${L},${L - 7},${L - 24})`; p.fill(); p.globalAlpha = .42; p.lineWidth = 1.6; p.strokeStyle = '#3c342a'; p.stroke(); p.globalAlpha = .30; p.lineWidth = 1.2; p.strokeStyle = '#fffbe8'; p.beginPath(); p.arc(0, 0, a > Math.PI ? r1 - 1.6 : r0 + 1.6, a + .01, b - .01); p.stroke(); } };
      const E = R * 62.225; ring(E - 17, E - 2, Math.round(R * 11), 1); ring(134, 146, 26, 2);
      for (let i = 0; i < 8; i++) { const long = i % 2 === 0, a = i * Math.PI / 4, l = long ? 126 : 82, m = long ? 34 : 26, A = [Math.cos(a) * l, Math.sin(a) * l]; for (const s of [-1, 1]) { const b = a + s * Math.PI / 8 * (long ? 1 : .9); p.beginPath(); p.moveTo(0, 0); p.lineTo(A[0], A[1]); p.lineTo(Math.cos(b) * m * 1.25, Math.sin(b) * m * 1.25); p.closePath(); const lit = Math.cos(a + s * Math.PI / 2 - Math.PI * 1.25) > 0; p.globalAlpha = .74; p.fillStyle = lit ? (long ? '#d2c8ae' : '#b9a583') : (long ? '#8f8672' : '#7c6a52'); p.fill(); p.globalAlpha = .4; p.lineWidth = 1.4; p.strokeStyle = '#3a3126'; p.stroke(); } }
      p.globalAlpha = .9; p.fillStyle = '#a99d86'; p.beginPath(); p.arc(0, 0, 15, 0, TAU); p.fill(); p.globalAlpha = .5; p.strokeStyle = '#3a3126'; p.stroke();
      p.globalCompositeOperation = 'destination-out'; for (let i = 0; i < R * 60; i++) { const a = rnd(i, 21) * TAU, r = Math.sqrt(rnd(i, 22)) * E, z = 1 + rnd(i, 23) * 4; p.globalAlpha = .25 + rnd(i, 24) * .4; p.beginPath(); p.arc(Math.cos(a) * r, Math.sin(a) * r, z, 0, TAU); p.fill(); }      // chips and wear
      inlay = { R, c, w };
    }
    g.drawImage(inlay.c, x - inlay.w, y - inlay.w / 2);
  }
  const chests = { c: null };
  // The treasure chest while its picture loads: planks, iron straps and a brass lock.
  function chest(g) {
    if (!chests.c) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 112; const p = c.getContext('2d'); p.scale(2, 2); p.translate(32, 42); p.lineJoin = 'round';
      const quad = (P, a, b) => { p.beginPath(); P.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); const q = p.createLinearGradient(P[0][0], Math.min(...P.map(v => v[1])), P[1][0], Math.max(...P.map(v => v[1]))); q.addColorStop(0, a); q.addColorStop(1, b); p.fillStyle = q; p.fill(); p.lineWidth = 1; p.strokeStyle = 'rgba(30,16,8,.8)'; p.stroke(); };
      quad([[-24, -17], [0, -6], [0, 8], [-24, -3]], '#a8703a', '#6a3d1c'); quad([[0, -6], [24, -17], [24, -3], [0, 8]], '#7a4822', '#432411');
      p.beginPath(); p.moveTo(-24, -17); p.quadraticCurveTo(-20, -34, -2, -37); p.lineTo(22, -29); p.quadraticCurveTo(24, -24, 24, -17); p.lineTo(0, -6); p.closePath(); let q = p.createLinearGradient(-20, -36, 14, -8); q.addColorStop(0, '#d49a58'); q.addColorStop(.5, '#9a6030'); q.addColorStop(1, '#5a3216'); p.fillStyle = q; p.fill(); p.strokeStyle = 'rgba(30,16,8,.85)'; p.stroke();
      p.globalAlpha = .35; p.lineWidth = .8; for (const k of [.3, .62]) { p.beginPath(); p.moveTo(-24 + 4 * k, -17 - 16 * k); p.quadraticCurveTo(-10, -17 - 8 * k, 0, -7 - 20 * k); p.lineTo(24, -17 - 12 * k); p.stroke(); } for (const k of [.36, .7]) { p.beginPath(); p.moveTo(-24, -17 + 14 * k); p.lineTo(0, -6 + 14 * k); p.lineTo(24, -17 + 14 * k); p.stroke(); } p.globalAlpha = 1;
      for (const [x, y] of [[-19, -14.6], [-5, -8.3], [5, -8.3], [19, -14.6]]) { q = p.createLinearGradient(x - 2, 0, x + 2, 0); q.addColorStop(0, '#8d8f94'); q.addColorStop(1, '#34363c'); p.strokeStyle = q; p.lineWidth = 3; p.beginPath(); p.moveTo(x, y); p.lineTo(x, y + 13.6); p.stroke(); }
      q = p.createLinearGradient(-4, -12, 4, 0); q.addColorStop(0, '#ffe9a0'); q.addColorStop(1, '#9a6a1e'); p.fillStyle = q; p.beginPath(); p.moveTo(-4.5, -11); p.lineTo(4.5, -11); p.lineTo(4, -2.5); p.lineTo(0, 0); p.lineTo(-4, -2.5); p.closePath(); p.fill(); p.lineWidth = .9; p.strokeStyle = '#4a2c0c'; p.stroke(); p.fillStyle = '#2a1608'; p.beginPath(); p.arc(0, -7.4, 1.4, 0, TAU); p.fill(); p.fillRect(-.6, -7, 1.2, 3.6); chests.c = c;
    }
    g.drawImage(chests.c, -32, -42, 64, 56);
  }
  window.Plates = { bar, boss, mark, rest, wisps, arrow, label, orb, shade, plaza, chest, sweep() { inlay = null; } };
})();
