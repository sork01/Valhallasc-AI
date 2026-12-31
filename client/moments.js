'use strict';
// Moments: small painted things that show only in special situations: the fields an enchantment leaves on the ground, the stars of a stun,
// the arrow to the next quest, and what stands beside the giant in the Empty Seat's memories. Each picture is painted once and kept.
window.Moments = (() => {
  const TAU = Math.PI * 2, K = 3, kept = new Map(), calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, now = () => calm() ? 0 : performance.now() / 1000;
  const rng = n => () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // A picture w by h with its own origin at (x, y).
  function art(key, w, h, x, y, paint) {
    let p = kept.get(key); if (p) return p; const c = document.createElement('canvas'); c.width = w * K; c.height = h * K; const g = c.getContext('2d'); g.scale(K, K); g.translate(x, y); g.lineCap = g.lineJoin = 'round'; paint(g, rng(key.length * 97 + key.charCodeAt(0)));
    kept.set(key, p = { c: window.Flora?.settle?.(c) || c, w, h, x, y }); return p;
  }
  const put = (g, p, x, y, s = 1, turn = 0) => { if (turn) { g.save(); g.translate(x, y); g.rotate(turn); g.drawImage(p.c, -p.x * s, -p.y * s, p.w * s, p.h * s); g.restore(); } else g.drawImage(p.c, x - p.x * s, y - p.y * s, p.w * s, p.h * s); };
  const light = (g, x, y, rx, ry, c, a) => { const q = g.globalCompositeOperation, was = g.globalAlpha; g.globalCompositeOperation = 'lighter'; g.globalAlpha = was * a; g.drawImage(Craft.puff(c), x - rx, y - ry, rx * 2, ry * 2); g.globalCompositeOperation = q; g.globalAlpha = was; };
  const grad = (g, x0, y0, x1, y1, ...cs) => { const q = g.createLinearGradient(x0, y0, x1, y1); cs.forEach((c, i) => q.addColorStop(i / (cs.length - 1), c)); return q; };
  const shade = (g, x, y, rx, ry, a) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(16,14,26,${a})`); q.addColorStop(.6, `rgba(16,14,26,${a * .6})`); q.addColorStop(1, 'rgba(16,14,26,0)'); g.save(); g.translate(x, y); g.scale(rx, ry); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };

  // ---------- the heartwood grove: a wreath of young growth ----------
  function leaf(g, x, y, a, l, c0, c1) {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = grad(g, 0, 0, l, 0, c0, c1); g.strokeStyle = 'rgba(24,52,30,.75)'; g.lineWidth = .7; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * .25, -l * .34, l * .7, -l * .28, l, 0); g.bezierCurveTo(l * .7, l * .22, l * .25, l * .26, 0, 0); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(236,255,200,.55)'; g.lineWidth = .6; g.beginPath(); g.moveTo(l * .1, -.2); g.quadraticCurveTo(l * .5, -l * .05, l * .9, 0); g.stroke(); g.restore();
  }
  const sprig = v => art('grove' + v, 44, 46, 22, 38, (g, _) => {
    const r = rng(31 + v * 17); shade(g, 2, 1, 17, 6, .42); const n = 5 + v % 3;
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i - (n - 1) / 2) * .46 + (r() - .5) * .2, l = 15 + r() * 10 - Math.abs(i - (n - 1) / 2) * 2, m = r(); leaf(g, (r() - .5) * 5, (r() - .5) * 2, a, l, m < .5 ? '#2f6b3a' : '#3f7d3c', m < .5 ? '#8fce6c' : '#b6dd76'); }
    if (v % 3 === 0) for (let i = 0; i < 2 + v % 2; i++) { const x = (r() - .5) * 18, y = -13 - r() * 12; for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + r(); g.fillStyle = k % 2 ? '#fff3dc' : '#ffe1ea'; g.strokeStyle = 'rgba(120,70,80,.55)'; g.lineWidth = .5; g.beginPath(); g.ellipse(x + Math.cos(a) * 2.5, y + Math.sin(a) * 2.1, 2, 1.5, a, 0, TAU); g.fill(); g.stroke(); } g.fillStyle = '#f2b640'; g.beginPath(); g.arc(x, y, 1.2, 0, TAU); g.fill(); }
    if (v === 2) { g.strokeStyle = '#5d9a48'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(1, 0); g.bezierCurveTo(4, -16, 0, -28, 8, -31); g.bezierCurveTo(14, -32, 13, -25, 9, -26); g.stroke(); }
  });
  function grove(g, x, y, rx, ry, t) {
    light(g, x, y, rx * 1.12, ry * 1.12, [96, 190, 92], .34 + .05 * Math.sin(t * 1.3)); Craft.ring(g, x, y, rx, ry, '#a7e791', .62);
    const n = Math.max(8, Math.round(rx / 9)), list = Array.from({ length: n }, (_, i) => { const a = i / n * TAU + Math.sin(i * 12.9) * .07; return [Math.cos(a), Math.sin(a), i]; }).sort((a, b) => a[1] - b[1]);
    for (const [c, s, i] of list) put(g, sprig(i * 5 % 7), x + c * rx * (.985 + Math.sin(i * 7.3) * .02), y + s * ry * (.985 + Math.sin(i * 7.3) * .02), .82 + .26 * Math.abs(Math.sin(i * 3.7)), Math.sin(t * 1.1 + i * 1.7) * .035);
    for (let i = 0; i < 9; i++) { const k = (t * (.14 + i % 3 * .03) + i * .618) % 1, a = i * 2.4, q = .25 + i % 4 * .2; light(g, x + Math.cos(a) * rx * q + Math.sin(t + i) * 6, y + Math.sin(a) * ry * q - k * 46, 5, 5, [214, 255, 150], Math.sin(k * Math.PI) * .9); }
  }

  // ---------- the moonstep decoy: a hooded echo made of moonlight ----------
  const echo = () => art('moonstep', 64, 104, 32, 94, g => {
    const body = () => { g.beginPath(); g.moveTo(-19, -1); g.bezierCurveTo(-17, -22, -17, -42, -12, -55); g.bezierCurveTo(-16, -66, -11, -83, 1, -86); g.bezierCurveTo(12, -84, 15, -68, 12, -56); g.bezierCurveTo(17, -42, 17, -20, 20, -2); g.bezierCurveTo(12, 3, 8, -3, 3, 2); g.bezierCurveTo(-3, 5, -7, -2, -12, 2); g.closePath(); };
    body(); g.fillStyle = grad(g, 0, -86, 0, 4, 'rgba(236,226,255,.95)', 'rgba(186,162,240,.82)', 'rgba(126,104,206,.55)', 'rgba(110,96,200,0)'); g.fill(); g.save(); body(); g.clip();
    g.fillStyle = 'rgba(52,38,104,.62)'; g.beginPath(); g.ellipse(2, -67, 7.5, 10.5, .06, 0, TAU); g.fill();
    for (const [a, b, c, w, o] of [[-11, -50, -14, 3, .30], [-4, -46, -5, 4, .22], [5, -47, 8, 3, .28], [11, -44, 15, 3, .20]]) { g.strokeStyle = `rgba(60,42,120,${o})`; g.lineWidth = w; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + c) / 2 - 1, -24, c, 2); g.stroke(); }
    g.strokeStyle = 'rgba(255,252,255,.75)'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-18, -4); g.bezierCurveTo(-16, -24, -16, -42, -11, -55); g.bezierCurveTo(-15, -66, -10, -82, 1, -85); g.stroke(); g.restore();
    for (const x of [-1, 5]) { const q = g.createRadialGradient(x, -67, 0, x, -67, 3.4); q.addColorStop(0, '#ffffff'); q.addColorStop(.4, 'rgba(214,228,255,.9)'); q.addColorStop(1, 'rgba(170,190,255,0)'); g.fillStyle = q; g.fillRect(x - 4, -71, 8, 8); }
    g.strokeStyle = 'rgba(244,236,255,.9)'; g.lineWidth = 1.2; g.beginPath(); g.arc(1, -51, 3.4, .5, 4.6); g.stroke();
  });
  function moonstep(g, x, y, rx, ry, t) {
    light(g, x, y, rx * 1.05, ry * 1.05, [150, 120, 216], .30); Craft.ring(g, x, y, rx, ry, '#c9a8ee', .72); light(g, x, y - 2, 46, 20, [206, 190, 255], .55);
    g.save(); g.globalAlpha = .80 + .12 * Math.sin(t * 1.7); put(g, echo(), x, y + Math.sin(t * 1.3) * 2 - 2, 1, Math.sin(t * .8) * .025); g.restore();
    for (let i = 0; i < 7; i++) { const k = (t * .2 + i * .37) % 1, a = i * 2.1; light(g, x + Math.cos(a) * 26, y - 6 - k * 74, 4, 4, [226, 216, 255], Math.sin(k * Math.PI)); }
  }

  // ---------- the lightning rod: forged iron, copper coil, driven into broken ground ----------
  const rod = () => art('rod', 56, 116, 28, 104, (g, r) => {
    shade(g, 3, 1, 24, 9, .5); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, x = Math.cos(a) * (12 + r() * 5), y = Math.sin(a) * (5 + r() * 2), s = 3 + r() * 3.4; g.fillStyle = grad(g, x - s, y - s, x + s, y + s, '#a9acba', '#5c5f70'); g.strokeStyle = '#2b2c3a'; g.lineWidth = .8; g.beginPath(); g.moveTo(x - s, y); g.lineTo(x - s * .5, y - s * .8); g.lineTo(x + s * .5, y - s * .7); g.lineTo(x + s, y + s * .1); g.lineTo(x + s * .3, y + s * .55); g.lineTo(x - s * .6, y + s * .5); g.closePath(); g.fill(); g.stroke(); }
    const bar = (w0, w1, y0, y1) => { g.beginPath(); g.moveTo(-w0, y0); g.lineTo(w0, y0); g.lineTo(w1, y1); g.lineTo(-w1, y1); g.closePath(); g.fillStyle = grad(g, -w0, 0, w0, 0, '#2f3342', '#8f97ad', '#d8deea', '#5a6074', '#242836'); g.fill(); g.strokeStyle = '#191b26'; g.lineWidth = 1; g.stroke(); };
    bar(3.4, 2.2, 0, -84); bar(5, 4.4, -2, -9); bar(4.6, 4.2, -56, -61); for (let i = 0; i < 9; i++) { const y = -28 - i * 3; g.strokeStyle = '#3f2112'; g.lineWidth = 3.4; g.beginPath(); g.ellipse(0, y, 6, 2.2, -.12, -.2, Math.PI + .2); g.stroke(); g.strokeStyle = i % 2 ? '#d98a4c' : '#c67a40'; g.lineWidth = 2.2; g.stroke(); g.strokeStyle = 'rgba(255,226,180,.85)'; g.lineWidth = .8; g.beginPath(); g.ellipse(0, y - .3, 6, 2.2, -.12, .9, 1.7); g.stroke(); }
    for (const s of [-1, 1]) { g.strokeStyle = '#191b26'; g.lineWidth = 3.6; g.beginPath(); g.moveTo(0, -70); g.quadraticCurveTo(s * 13, -72, s * 13, -87); g.stroke(); g.strokeStyle = '#a7afc3'; g.lineWidth = 1.8; g.stroke(); }
    const b = g.createRadialGradient(-2, -90, .5, 0, -87, 7); b.addColorStop(0, '#fff2d8'); b.addColorStop(.4, '#e79a58'); b.addColorStop(1, '#8a4522'); g.fillStyle = b; g.strokeStyle = '#33190d'; g.lineWidth = 1; g.beginPath(); g.arc(0, -87, 6, 0, TAU); g.fill(); g.stroke();
  });
  // One bolt from a to b, new every time its number changes.
  function bolt(g, x0, y0, x1, y1, n, w, a) {
    const r = rng(n), N = 7, P = [[x0, y0]], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1; for (let i = 1; i < N; i++) { const o = (r() - .5) * L * .26; P.push([x0 + dx * i / N - dy / L * o, y0 + dy * i / N + dx / L * o]); } P.push([x1, y1]);
    g.save(); g.lineCap = g.lineJoin = 'round'; g.globalAlpha *= a; for (const [c, k] of [['rgba(96,160,255,.28)', 5], ['rgba(150,208,255,.65)', 2.4], ['#f6fbff', 1]]) { g.strokeStyle = c; g.lineWidth = w * k; g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); } g.restore();
  }
  function lightning(g, x, y, rx, ry, t) {
    light(g, x, y, rx * 1.05, ry * 1.05, [84, 140, 210], .30); Craft.ring(g, x, y, rx, ry, '#b6dcff', .78); put(g, rod(), x, y); light(g, x, y - 87, 24, 24, [150, 205, 255], .7 + .2 * Math.sin(t * 9));
    for (let i = 0; i < 3; i++) { const u = t * (1.5 + i * .23) + i * .4, n = Math.floor(u), k = u - n; if (k > .32) continue; const a = rng(n * 13 + i)() * TAU; bolt(g, x, y - 87, x + Math.cos(a) * rx * .97, y + Math.sin(a) * ry * .97, n * 31 + i * 7 + Math.floor(k * 12), 1.1, 1 - k / .32); }
  }
  function spark(g, x, y, rx, ry, t) {
    light(g, x, y, rx * 1.5, ry * 1.5, [140, 120, 230], .45); Craft.ring(g, x, y, Math.max(rx, 14), Math.max(ry, 7), '#c9a8ee', .9);
    for (let i = 0; i < 3; i++) { const a = t * 1.6 + i * TAU / 3, b = a + .9; bolt(g, x + Math.cos(a) * rx, y + Math.sin(a) * ry, x + Math.cos(b) * rx, y + Math.sin(b) * ry - 6, Math.floor(t * 11) + i * 17, .8, .85); }
  }
  function field(g, kind, x, y, rx, ry) { const t = now(); (kind === 'heartwood_grove' ? grove : kind === 'moonstep' ? moonstep : kind === 'passing_spark' ? spark : lightning)(g, x, y, rx, ry, t); }

  // ---------- the stars of a stun ----------
  const star = () => art('star', 34, 34, 17, 17, g => {
    const q = g.createRadialGradient(0, 0, 2, 0, 0, 16); q.addColorStop(0, 'rgba(255,214,110,.75)'); q.addColorStop(1, 'rgba(255,190,70,0)'); g.fillStyle = q; g.fillRect(-17, -17, 34, 34);
    const P = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4.3 : 9.6; return [Math.cos(a) * r, Math.sin(a) * r]; }), path = () => { g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
    path(); g.strokeStyle = '#6b3a12'; g.lineWidth = 3.2; g.stroke(); g.fillStyle = '#ffd766'; g.fill();
    P.forEach((p, i) => { const n = P[(i + 1) % 10]; g.fillStyle = (p[0] + n[0]) - (p[1] + n[1]) * -1 > 0 ? 'rgba(196,112,30,.46)' : 'rgba(255,250,214,.60)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(p[0], p[1]); g.lineTo(n[0], n[1]); g.closePath(); if (i % 2 === 0) g.fill(); }); g.fillStyle = 'rgba(255,255,244,.9)'; g.beginPath(); g.ellipse(-2, -3.4, 1.7, 1, -.6, 0, TAU); g.fill();
  });
  // Round the head at (0, y): the far ones small and pale, each with a short trail.
  function stars(g, y, t) {
    const turn = calm() ? 0 : t * 2.8, list = Array.from({ length: 4 }, (_, i) => turn + i * TAU / 4).sort((a, b) => Math.sin(a) - Math.sin(b));
    for (const a of list) { const d = .5 + .5 * Math.sin(a), at = b => [Math.cos(b) * 34, y + Math.sin(b) * 10]; for (let k = 1; k < 9; k++) { const [x, q] = at(a - k * .085); light(g, x, q, 5.5 - k * .4, 4.5 - k * .35, [255, 206, 104], .52 * (1 - k / 9) * (.5 + d * .5)); } const [x, q] = at(a); g.save(); g.globalAlpha *= .62 + d * .38; put(g, star(), x, q, .72 + d * .32, Math.sin(a * 2) * .3); g.restore(); }
  }

  // ---------- the arrow to the next quest: a cut green stone, pointing along +x ----------
  const pointer = () => art('pointer', 68, 60, 36, 30, g => {
    const q = g.createRadialGradient(0, 0, 4, 0, 0, 29); q.addColorStop(0, 'rgba(120,255,190,.50)'); q.addColorStop(1, 'rgba(90,240,170,0)'); g.fillStyle = q; g.fillRect(-36, -30, 68, 60);
    const face = (c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach((v, i) => i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1])); g.closePath(); g.fill(); }, tip = [25, 0], up = [-13, -17], dn = [-13, 17], notch = [-5, 0], r = [6, 0];
    g.beginPath(); for (const p of [tip, up, notch, dn]) g.lineTo(p[0], p[1]); g.closePath(); g.strokeStyle = '#12382b'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#e8c87a'; g.lineWidth = 2.4; g.stroke();
    face(grad(g, -13, -17, 20, 0, '#d8ffe9', '#6fe0a8'), tip, up, r); face('#a9f5cd', up, notch, r); face(grad(g, -13, 17, 20, 0, '#1f7a58', '#3cb583'), tip, dn, r); face('#2c9169', dn, notch, r);
    g.strokeStyle = 'rgba(240,255,248,.9)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-3, 0); g.lineTo(22, 0); g.stroke(); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(-6, -10, 3.4, 1, .42, 0, TAU); g.fill();
  });
  function arrow(g) { const t = now(), p = .5 + .5 * Math.sin(t * 3.4); g.scale(1.22, 1.22); for (let i = 2; i > 0; i--) light(g, -14 - i * 9 + p * 3, 0, 9 - i * 2, 6 - i, [120, 255, 190], .5 / i); put(g, pointer(), p * 5, 0);
    g.fillStyle = '#a6ffcf'; g.beginPath(); g.moveTo(-12.5 + p * 5, -16.2); g.lineTo(-5.2 + p * 5, -.6); g.lineTo(5.4 + p * 5, -.6); g.closePath(); g.fill(); }      // its brightest facet, in the one colour the arrow is known by

  // ---------- the Empty Seat's memories: what stands beside the giant ----------
  const plank = (g, x, y, w, h, c, r) => { g.fillStyle = grad(g, 0, y, 0, y + h, c[0], c[1]); g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(30,16,20,.8)'; g.lineWidth = 1.1; g.strokeRect(x, y, w, h); for (let i = 0; i < w * h / 60; i++) { const u = x + r() * w * .8, v = y + r() * h; g.strokeStyle = r() < .5 ? 'rgba(40,20,18,.25)' : 'rgba(255,230,190,.20)'; g.lineWidth = .6; g.beginPath(); g.moveTo(u, v); g.lineTo(u + 6 + r() * 14, v); g.stroke(); } };
  const table = () => art('table', 230, 124, 104, 84, (g, r) => {
    const chair = (x, y, s, empty) => { g.save(); g.translate(x, y); g.scale(s, s); shade(g, 1, 1, 17, 5, .4); const c = empty ? ['#e2b87c', '#9a6a44'] : ['#9a7364', '#5f4240']; plank(g, -11, -44, 22, 27, c, r); for (const k of [-7, 0, 7]) { g.fillStyle = 'rgba(38,20,24,.55)'; g.fillRect(k - 1.3, -39, 2.6, 17); } for (const k of [-10, 8]) plank(g, k, -16, 2.6, 17, c, r); plank(g, -12, -19, 24, 5, c, r); g.restore(); };
    for (let i = 0; i < 5; i++) chair(-66 + i * 29, -8, .72); shade(g, 0, 26, 92, 12, .5);
    for (const x of [-74, 62]) plank(g, x, 4, 9, 26, ['#7a564a', '#3f2a2c'], r); g.beginPath(); g.moveTo(-84, -10); g.lineTo(74, -10); g.lineTo(84, 4); g.lineTo(-94, 4); g.closePath(); g.fillStyle = grad(g, 0, -10, 0, 4, '#c79a78', '#a8765c'); g.fill(); g.strokeStyle = '#3a2426'; g.lineWidth = 1.2; g.stroke(); plank(g, -94, 4, 178, 6, ['#8d6150', '#5c3d39'], r);
    g.beginPath(); g.moveTo(-30, -10); g.lineTo(22, -10); g.lineTo(26, 4); g.lineTo(23, 15); g.lineTo(13, 9); g.lineTo(2, 17); g.lineTo(-10, 9); g.lineTo(-22, 16); g.lineTo(-35, 4); g.closePath(); g.fillStyle = grad(g, 0, -10, 0, 16, '#f1e6d2', '#bfae9e'); g.fill(); g.strokeStyle = 'rgba(70,50,56,.7)'; g.lineWidth = 1; g.stroke();
    for (let i = 0; i < 9; i++) { const x = -76 + i * 18.5, y = -4 + (i % 2) * 2.4; g.fillStyle = 'rgba(40,22,26,.35)'; g.beginPath(); g.ellipse(x + 1, y + 1.4, 6.4, 2.5, 0, 0, TAU); g.fill(); g.fillStyle = '#e9e4dc'; g.strokeStyle = '#5b4a50'; g.lineWidth = .8; g.beginPath(); g.ellipse(x, y, 6, 2.3, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = i % 3 ? '#b8663c' : '#7f9a50'; g.beginPath(); g.ellipse(x, y - .9, 3.2, 1.5, 0, 0, TAU); g.fill(); if (i % 2) { g.fillStyle = grad(g, x + 6, 0, x + 10, 0, '#f0cf86', '#9a6a30'); g.fillRect(x + 6.4, y - 7, 3.6, 6); } }
    chair(103, 22, 1.05, true);
  });
  const hearth = () => art('hearth', 170, 90, 85, 54, (g, r) => {
    for (let i = 0; i < 9; i++) { const a = Math.PI * (.02 + i / 8 * .96), l = 46 + r() * 30, x = Math.cos(a) * l, y = Math.sin(a) * l * .42 + 6; for (const [c, w] of [['rgba(28,20,22,.75)', 7], ['#6d5140', 4.6], ['#a88462', 1.6]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(Math.cos(a) * 18, Math.sin(a) * 8 + 2); g.quadraticCurveTo(x * .6 + (i % 2 ? 7 : -7), y * .4 + 9, x, y); g.stroke(); } }
    shade(g, 0, 6, 46, 19, .6); g.fillStyle = '#2a1c1c'; g.beginPath(); g.ellipse(0, 3, 27, 12, 0, 0, TAU); g.fill();
    for (let i = 0; i < 15; i++) { const a = i / 15 * TAU - 1.6, x = Math.cos(a) * 30, y = Math.sin(a) * 13 + 3, s = 6 + r() * 2.6; g.fillStyle = grad(g, x - s, y - s, x + s, y + s, '#c2bcc4', '#5e5866'); g.strokeStyle = '#2a2631'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - s, y + 1); g.quadraticCurveTo(x - s * .9, y - s * .9, x, y - s); g.quadraticCurveTo(x + s, y - s * .7, x + s, y + 1); g.quadraticCurveTo(x + s * .5, y + s * .6, x, y + s * .55); g.quadraticCurveTo(x - s * .7, y + s * .6, x - s, y + 1); g.fill(); g.stroke(); }
    for (const [a, l] of [[.35, 20], [2.75, 20], [1.5, 13]]) { g.save(); g.translate(0, 2); g.rotate(a - Math.PI / 2 + 1.57); g.fillStyle = '#4a2d20'; g.strokeStyle = '#1d1210'; g.lineWidth = 1; g.beginPath(); g.roundRect(-l, -3, l * 2, 6, 3); g.fill(); g.stroke(); g.restore(); }
  });
  const link = v => art('link' + v, 20, 14, 10, 7, g => { g.lineWidth = 4.6; g.strokeStyle = '#1b2430'; const p = () => { g.beginPath(); v ? (g.moveTo(-6, 0), g.lineTo(6, 0)) : g.ellipse(0, 0, 6.6, 3.7, 0, 0, TAU); g.stroke(); }; p(); g.lineWidth = 2.8; g.strokeStyle = grad(g, 0, -5, 0, 5, '#d9e6ea', '#7f95a2', '#445564'); p(); });
  function chain(g, x0, y0, x1, y1, sag) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 9.4), at = u => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag]; for (let i = 0; i <= n; i++) { const u = i / n, [x, y] = at(u), [a, b] = at(Math.min(1, u + .01)), [c, d] = at(Math.max(0, u - .01)); put(g, link(i % 2), x, y, 1, Math.atan2(b - d, a - c) || .0001); } }
  const peg = () => art('peg', 30, 34, 15, 24, g => { shade(g, 1, 1, 14, 6, .5); g.fillStyle = grad(g, -5, 0, 6, 0, '#a3aab8', '#4a5264'); g.strokeStyle = '#1c2230'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-5, 2); g.lineTo(-3.6, -18); g.lineTo(3.6, -18); g.lineTo(5, 2); g.quadraticCurveTo(0, 5, -5, 2); g.fill(); g.stroke(); g.strokeStyle = '#1c2230'; g.lineWidth = 4; g.beginPath(); g.arc(0, -13, 4.6, 0, TAU); g.stroke(); g.strokeStyle = '#b9c6d2'; g.lineWidth = 2; g.stroke(); });
  const chains = (g, front) => { const t = now(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .2, x = Math.cos(a) * 138, y = 4 + Math.sin(a) * 46; if (Math.sin(a) >= 0 === front) { put(g, peg(), x, y); chain(g, Math.cos(a) * 26, -88, x, y - 13, 20 + Math.sin(t * 1.4 + i) * 3); } } };
  // Behind the giant: the chains that lead away from the viewer. In front of him: the rest, so that he sits at the table and stands at the hearth.
  function memory(g, visual) { if (visual === 'chains') chains(g, false); }
  function memoryFront(g, visual) {
    const t = now();
    if (visual === 'chains') chains(g, true);
    else if (visual === 'table') { put(g, table(), 0, 26); light(g, 107, 22, 40, 34, [255, 208, 130], .45 + .1 * Math.sin(t * 1.6)); }
    else { put(g, hearth(), 0, 22); for (let i = 0; i < 9; i++) { const k = (t * (.8 + i % 3 * .16) + i * .31) % 1, x = (i - 4) * 4.2 * (1 - k * .6) + Math.sin(t * 5 + i * 2) * 2.5; light(g, x, 22 - k * 38, 12 * (1 - k * .62), 16 * (1 - k * .5), k < .35 ? [255, 214, 120] : [255, 138, 52], (1 - k) * .72); } light(g, 0, 22, 92, 44, [255, 150, 70], .42 + .06 * Math.sin(t * 7)); }
  }

  // ---------- a grand level and a rebirth: a shaft of light without an edge, and soft rays ----------
  // Pictures of light alone, painted pixel by pixel so that nothing in them has a rim.
  function glowArt(key, w, h, at) {
    let c = kept.get(key); if (c) return c; c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), d = g.createImageData(w, h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const [r, q, b, a] = at((x + .5) / w, (y + .5) / h); d.data[i] = r; d.data[i + 1] = q; d.data[i + 2] = b; d.data[i + 3] = a * 255; }
    g.putImageData(d, 0, 0); kept.set(key, c); return c;
  }
  const bell = (x, w) => Math.exp(-x * x / (w * w)), rim = v => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
  const shaft = rgb => glowArt('shaft' + rgb, 128, 160, (u, v) => { const x = Math.abs(u - .5) * 2, spread = 1 + .5 * bell(1 - v, .16), core = bell(x, .11 * spread), mid = bell(x, .28 * spread), a = (core * .95 + mid * .50 + bell(x, .52) * .16) * rim(v * 1.5) * rim((1 - v) * 9) * rim((1 - x) * 4); return [...rgb.split(',').map(q => +q + (255 - q) * Math.min(1, core * 1.05)), Math.min(1, a)]; });
  const streak = () => glowArt('streak', 12, 96, (u, v) => { const x = Math.abs(u - .5) * 2; return [255, 250, 228, bell(x, .38) * rim((1 - x) * 3) * rim(v * 1.6) * rim((1 - v) * 6)]; });
  const beam = rgb => glowArt('beam' + rgb, 160, 64, (u, v) => { const x = Math.abs(v - .5) * 2, w = .10 + u * .62; return [...rgb.split(',').map(q => +q + (255 - q) * .35 * (1 - u)), bell(x, w) * rim((1 - x) * 3) * (1 - u) ** 1.35 * rim(u * 7) * .85]; });
  // rise 0..1: how far up it has shot; wide: its width; fade 0..1.
  function pillar(g, x, y, rgb, rise, wide, fade, t) {
    const T = calm() ? 1 : t, top = 1000 * rise; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = fade; const W = wide * 3.1; g.drawImage(shaft(rgb), x - W / 2, y - top, W, top + 14);
    for (let i = 0; i < 9; i++) { const k = (T * (.9 + i % 4 * .23) + i * .37) % 1, o = Math.sin(i * 5.1) * wide * .62, h = 90 + i % 3 * 50; g.globalAlpha = fade * Math.sin(k * Math.PI) * .75; g.drawImage(streak(), x + o - 3, y - k * top * .62 - h, 6, h); }
    g.globalAlpha = fade; const c = rgb.split(',').map(Number); light(g, x, y, 190, 84, c, .72); light(g, x, y, 92, 38, [255, 250, 230], .85);
    for (let i = 0; i < 14; i++) { const k = (T * (.45 + i % 5 * .07) + i * .618) % 1, a = i * 2.4; light(g, x + Math.cos(a) * (28 + k * 70), y + Math.sin(a) * (12 + k * 26) - k * 120, 5, 5, i % 3 ? c : [255, 255, 240], Math.sin(k * Math.PI)); } g.restore();
  }
  function rays(g, x, y, rgb, reach, spin, fade) {      // many, uneven, some broad and faint and some narrow and bright, two sets turning against each other
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.scale(1, .62);
    for (let i = 0; i < 26; i++) { const r = rng(i * 53 + 5), broad = i % 2, a = (i + r() * .9) / 26 * TAU + spin * (broad ? .5 : -.35), l = reach * (.45 + r() * .55), w = l * (broad ? .34 + r() * .22 : .09 + r() * .08); g.save(); g.rotate(a); g.globalAlpha = fade * (broad ? .30 : .52) * (.55 + .45 * Math.sin(spin * 5 + i * 2.2)); g.drawImage(beam(rgb), 0, -w / 2, l, w); g.restore(); }
    g.restore(); light(g, x, y, 120, 96, [255, 236, 170], fade * .5);
  }
  return { field, stars, arrow, memory, memoryFront, pillar, rays };
})();
