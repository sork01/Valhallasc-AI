'use strict';
// Boss mechanics on the screen (BOSSMECH-CLIENT). The server owns every rule and sends `bossMech` with each snapshot: one entry per
// running fight with its telegraphs (shape, colour, time left), the cast, the break bar, the shield, marked and frozen players and a
// banner (docs/boss-mechanics.md, "The engine"). This module only draws what it is told:
//   - the floor pass: red = hurts, blue = stand here, a dashed pale-gold line = a path about to be used, green = the gap in a wall;
//   - the screen pass: the boss's cast bar with its countdown, a one-line banner, the shield and break counters, a "Stunned" tag;
//   - the death cause on the defeat screen.
// Shapes are projected as polygons, so one routine draws a circle, ring, cone, lane, half-arena or room whatever the camera does.
// No filters and no blur; props and chain links are small pictures made once; reduced motion switches the pulsing and the dash
// crawl off (the shapes, the colours and the countdown stay).
(() => {
  const RED = '#e0453b', BLUE = '#3f9bea', GOLD = '#f1e3b4', GREEN = '#4fc26b', AMBER = '#ffb028';
  const text = s => (window.Locale ? window.Locale.translate(s) : s);
  const fill = (s, a, b) => s.replace('{0}', a).replace('{1}', b);
  const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const now = () => performance.now() / 1000;
  let fights = [], stamp = 0, cause = '';

  const update = list => { fights = Array.isArray(list) ? list : []; stamp = now(); };
  const reset = () => { fights = []; setCause(''); };
  const left = tele => Math.max(0, (tele.left || 0) - (now() - stamp));

  // ---- shapes --------------------------------------------------------------------------------------------------------------
  const arc = (x, y, r, n = 40) => { const out = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } return out; };
  // A half-plane (the dangerous side is where (p - xy) . n > 0) cut to a box, one Sutherland-Hodgman pass.
  function halfPolygon(s, box) {
    const [x0, y0, x1, y1] = box, side = p => (p[0] - s.x) * s.nx + (p[1] - s.y) * s.ny;
    const ring = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], out = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], da = side(a), db = side(b);
      if (da > 0) out.push(a);
      if ((da > 0) !== (db > 0)) { const k = da / (da - db); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
    }
    return out;
  }
  // The polygons of a shape in world units (a ring is two: the outer one and the hole, filled with the even-odd rule).
  function polygons(s, roomAt) {
    switch (s.t) {
      case 'circle': return s.inner > 0 ? [arc(s.x, s.y, s.r), arc(s.x, s.y, s.inner)] : [arc(s.x, s.y, s.r)];
      case 'cone': {
        const pts = [[s.x, s.y]];
        for (let i = 0; i <= 18; i++) { const a = s.dir - s.half + i / 18 * s.half * 2; pts.push([s.x + Math.cos(a) * s.length, s.y + Math.sin(a) * s.length]); }
        return [pts];
      }
      case 'lane': {
        const dx = s.x2 - s.x1, dy = s.y2 - s.y1, len = Math.hypot(dx, dy) || 1, ox = -dy / len * s.half, oy = dx / len * s.half;
        return [[[s.x1 + ox, s.y1 + oy], [s.x2 + ox, s.y2 + oy], [s.x2 - ox, s.y2 - oy], [s.x1 - ox, s.y1 - oy]]];
      }
      case 'half': return [halfPolygon(s, roomAt?.(s.x, s.y) || [s.x - 16, s.y - 16, s.x + 16, s.y + 16])];
      case 'rect': return [[[s.x0, s.y0], [s.x1, s.y0], [s.x1, s.y1], [s.x0, s.y1]]];
      default: return [];
    }
  }
  function path(g, polys, w2s) {
    g.beginPath();
    for (const poly of polys) {
      if (poly.length < 3) continue;
      poly.forEach((p, i) => { const [sx, sy] = w2s(p[0], p[1]); if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
      g.closePath();
    }
  }
  const centre = s => s.t === 'lane' ? [(s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2] : s.t === 'rect' ? [(s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2] : [s.x, s.y];

  // The light of a marking: it burns hardest at its rim and dies away inwards, and a little spills outside.
  function rim(g, polys, w2s, colour, a, k = 1) {
    g.save(); g.setLineDash([]); g.strokeStyle = colour; g.lineJoin = 'round';
    path(g, polys, w2s); g.globalAlpha = .13 * a; g.lineWidth = 13 * k; g.stroke();
    g.clip('evenodd'); for (const [w, q] of [[58, .10], [34, .14], [17, .20], [8, .26]]) { g.globalAlpha = q * a; g.lineWidth = w * k; g.stroke(); }
    g.restore();
  }
  const hot = (g, a, w = 1) => { g.globalAlpha = a; g.lineWidth = w; g.strokeStyle = '#fff4e2'; g.stroke(); };
  // Props the fight puts on the floor, built once from the same turned and cut pieces as the halls.
  const props = new Map();
  function prop(g, name, sx, sy, draw) {
    let c = props.get(name); if (!c) { c = document.createElement('canvas'); c.width = 240; c.height = 280; const q = c.getContext('2d'); q.scale(2, 2); q.translate(60, 110); draw(q, window.Relics, window.Gates.tools); props.set(name, c); }
    g.drawImage(c, sx - 60, sy - 110, 120, 140);
  }
  const PROPS = {
    cover: (g, R, T) => { T.soft(g, 26, .4); T.block(g, 0, 0, .7, .7, 0, 7, '#7f8d9c'); R.at(g, 0, -7, () => R.lathe(g, [[0, 13], [4, 13], [8, 10], [44, 9], [48, 13], [53, 13]], '#8fa2b2', { shine: 1 })); T.gem(g, 0, -68, 8, [170, 226, 255]); T.rune(g, -1, -32, 6, 3, [170, 226, 255]); },
    cracked: (g, R, T) => { T.soft(g, 26, .4); T.block(g, 0, 0, .7, .7, 0, 7, '#8d8274'); R.at(g, 0, -7, () => R.lathe(g, [[0, 13], [4, 13], [8, 10], [44, 9], [48, 13], [53, 13]], '#a08f7c')); T.gem(g, 0, -68, 7, [240, 196, 120]); for (const P of [[[-6, -56], [1, -45], [-4, -36], [4, -24], [-1, -12]], [[4, -24], [8, -17]], [[1, -45], [7, -50]]]) { g.strokeStyle = '#1c1418'; g.lineWidth = 2.4; g.beginPath(); P.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke(); g.strokeStyle = '#ffd896'; g.lineWidth = .8; g.stroke(); } },
    seat: (g, R, T) => { T.soft(g, 24, .4); T.block(g, 0, 0, .74, .74, 0, 12, '#6b646e', 'boards'); T.block(g, 0, -.3, .74, .14, 12, 38, '#7d7480', 'boards'); T.metal(g, [[-17, -21], [0, -12], [17, -21]], 3, '#b58d54'); },
    post: (g, R, T) => { T.soft(g, 20, .4); R.lathe(g, [[0, 12], [4, 12], [7, 7], [26, 6], [29, 10], [34, 10]], '#6f7684', { shine: 1 }); R.link(g, 9, -20, 4, 6, .3, 2.6, '#8a8290'); R.link(g, 13, -13, 4, 6, -.3, 2.6, '#8a8290'); },
    anvil: (g, R, T) => { T.soft(g, 24, .4); R.lathe(g, [[0, 14], [5, 13], [11, 7], [15, 9]], '#5f5a66', { shine: 1 }); T.block(g, 0, 0, .86, .36, 15, 27, '#7b7682', 'boards'); T.metal(g, [[-22, -30], [-11, -29]], 7, '#8b8592'); },
  };
  let linkPic = null;
  const chainLink = (g, x, y, a, dead) => { if (!linkPic) { linkPic = document.createElement('canvas'); linkPic.width = 96; linkPic.height = 40; const q = linkPic.getContext('2d'); q.scale(2, 2); window.Relics.link(q, 12, 10, 7.6, 4.8, 0, 3, '#c99a5e'); window.Relics.link(q, 36, 10, 7.6, 4.8, 0, 3, '#5d5560'); } g.save(); g.translate(x, y); g.rotate(a); g.drawImage(linkPic, dead ? 48 : 0, 0, 48, 40, -12, -10, 24, 20); g.restore(); };

  // ---- the floor pass ------------------------------------------------------------------------------------------------------
  // opts: w2s, roomAt(x, y) -> [x0, y0, x1, y1] | null, pos(characterId) -> {x, y} | null
  function drawFloor(g, t, opts) {
    if (!fights.length) return;
    drawZones(g, t, opts); drawSquares(g, opts.w2s);
  }
  function drawZones(g, t, opts) {
    const { w2s, roomAt, pos } = opts, calm = reduced();
    g.save();
    for (const f of fights) {
      if (f.throne?.arena) {
        const throne=f.throne, [x0,y0,x1,y1]=throne.arena, cx=(x0+x1)/2, cy=(y0+y1)/2;
        // Nine fixed chains tell the story even with reduced motion. Broken links
        // remain as stumps; the forge's colour changes at each health gate.
        const phaseColours=['','#dd7950','#ffb455','#d9ae77','#ff7048'];
        path(g,polygons({t:'rect',x0,y0,x1,y1},null),w2s);
        g.globalAlpha=.06;g.fillStyle=phaseColours[throne.phase];g.fill();rim(g,polygons({t:'rect',x0,y0,x1,y1},null),w2s,phaseColours[throne.phase],.5,1.4);
        for(let i=0;i<9;i++){
          const a=i/9*Math.PI*2, broken=i<throne.broken;
          const start=broken?.77:.28;
          g.globalAlpha=broken?.75:.95;
          for(let k=0;k<(broken?8:30);k++){
            const r=(start+(1-start)*k/(broken?8:30))*12, [sx,sy]=w2s(cx+Math.cos(a)*r,cy+Math.sin(a)*r), [ex,ey]=w2s(cx+Math.cos(a)*(r+.5),cy+Math.sin(a)*(r+.5));
            chainLink(g,sx,sy,Math.atan2(ey-sy,ex-sx),broken);
          }
        }
        g.globalAlpha=1;
      }
      for (const tele of f.tele || []) drawTele(g, tele, t, w2s, roomAt, calm);
      for (const id of f.marked || []) { const p = pos(id); if (p) ring(g, w2s, p.x, p.y, 1.1, RED, t, calm); }
      for (const id of f.frozen || []) { const p = pos(id); if (p) ring(g, w2s, p.x, p.y, 1.2, AMBER, t, calm); }
      const st = f.static;                      // Static: a hero near the limit shows the circle their blast would fill
      if (st) for (const [id, n] of Object.entries(st.charges || {})) { const p = n >= st.warnAt ? pos(id) : null; if (p) ring(g, w2s, p.x, p.y, st.radius || 5, RED, t, calm); }
    }
    g.restore();
  }
  function ring(g, w2s, x, y, r, colour, t, calm) {
    const pulse = calm ? 1 : .75 + .25 * Math.sin(t * 8);
    path(g, [arc(x, y, r, 24)], w2s);
    g.globalAlpha = .85 * pulse; g.lineWidth = 3; g.strokeStyle = colour; g.setLineDash([]); g.stroke();
    g.globalAlpha = .2 * pulse; g.fillStyle = colour; g.fill(); hot(g, .55 * pulse); rim(g, [arc(x, y, r, 24)], w2s, colour, .8 * pulse, .5);
  }
  function drawTele(g, tele, t, w2s, roomAt, calm) {
    const live = left(tele), total = tele.total || 0, p = total > 0 ? Math.min(1, Math.max(0, 1 - live / total)) : 1;
    const polys = (tele.shapes || []).flatMap(s => polygons(s, roomAt));
    if (!polys.length) return;
    g.setLineDash([]); g.lineDashOffset = 0;
    if (tele.tele === 'cover') {                       // a pillar that shelters from a gaze: it cracks, then breaks
      path(g, polys, w2s);
      g.globalAlpha = tele.standing ? .9 : .35; g.lineWidth = 3; g.strokeStyle = tele.standing ? (tele.hits ? '#d9c28a' : '#9fc3e0') : '#6c7480';
      if (!tele.standing) g.setLineDash([6, 6]);
      g.stroke(); g.setLineDash([]);
      if (tele.standing && tele.shapes[0]?.t === 'circle') {
        const s = tele.shapes[0], [bx, by] = w2s(s.x, s.y);
        g.globalAlpha = 1; prop(g, tele.hits ? 'cracked' : 'cover', bx, by, PROPS[tele.hits ? 'cracked' : 'cover']);
      }
      return;
    }
    const colour = tele.color || (tele.tele === 'blue' ? BLUE : tele.tele === 'green gap' ? GREEN : tele.tele === 'dashed line' ? GOLD : RED);
    const echo = !!tele.echo, danger = tele.tele === 'red';
    // A cast fills in as it runs: the body gets denser, and a circle also grows from its centre to its edge.
    const body = echo ? .1 : danger ? (total > 0 ? .21 + .24 * p : .5) : tele.tele === 'blue' ? (tele.lit ? .34 : .2) : tele.tele === 'green gap' ? .38 : .1;
    path(g, polys, w2s);
    g.globalAlpha = body; g.fillStyle = colour; g.fill('evenodd');
    if (danger && !echo && total > 0 && p < 1) {
      const grown = (tele.shapes || []).filter(s => s.t === 'circle').flatMap(s => polygons({ ...s, r: s.inner + (s.r - s.inner) * p }, null));
      if (grown.length) { path(g, grown, w2s); g.globalAlpha = .2 + .15 * p; g.fill('evenodd'); }
    }
    rim(g, polys, w2s, colour, echo ? .4 : danger ? .55 + .45 * p : tele.tele === 'dashed line' ? .5 : .85);
    path(g, polys, w2s);
    const urgent = danger && !echo && total > 0 && live < 1 && !calm ? .5 + .5 * Math.sin(t * 24) : 1;
    g.globalAlpha = (echo ? .45 : .9) * urgent; g.lineWidth = tele.tele === 'dashed line' ? 3 : 2.5; g.strokeStyle = colour;
    if (tele.dashed || echo) { g.setLineDash([12, 8]); g.lineDashOffset = calm ? 0 : -t * 30; }
    g.stroke(); if (!echo) hot(g, .6 * urgent); g.setLineDash([]); g.lineDashOffset = 0;
    if (tele.reversing && tele.reverseLeft > 0) {
      const lane = tele.shapes[0], hub = lane?.t === 'lane' ? { x: lane.x1, y: lane.y1 } : null;
      if (hub) {
        const [sx, sy] = w2s(hub.x, hub.y, 40);
        g.save(); g.globalAlpha = 1; g.strokeStyle = GOLD; g.lineWidth = 3;
        g.beginPath(); g.arc(sx, sy, 13, 0, Math.PI * 2); g.stroke();
        for (let n = 0; n < 8; n++) {
          const a = n * Math.PI / 4;
          g.beginPath(); g.moveTo(sx + 16 * Math.cos(a), sy + 16 * Math.sin(a));
          g.lineTo(sx + 23 * Math.cos(a), sy + 23 * Math.sin(a)); g.stroke();
        }
        g.restore();
      }
    }
    if (tele.tele === 'blue' && tele.progress > 0 && !tele.lit) {   // a brazier being lit: a bright arc round it
      const s = tele.shapes[0], n = Math.max(2, Math.round(40 * tele.progress)), pts = [];
      for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / 40 * Math.PI * 2; pts.push([s.x + Math.cos(a) * s.r, s.y + Math.sin(a) * s.r]); }
      g.beginPath(); pts.forEach((q, i) => { const [sx, sy] = w2s(q[0], q[1]); if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
      g.globalAlpha = 1; g.lineWidth = 5; g.strokeStyle = '#bfe4ff'; g.stroke();
    }
    if (tele.role && !tele.chain && tele.shapes[0]?.t === 'circle') {
      const s = tele.shapes[0], [sx, sy] = w2s(s.x, s.y);
      const name = tele.seat ? 'seat' : tele.capacity && !tele.need ? 'post' : 'anvil';      // a seat has a backrest, a cooling post a ring, an anvil its horn
      g.globalAlpha = 1; if (tele.current) { const q = Craft.puff([255, 226, 150]); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = calm ? .6 : .5 + .2 * Math.sin(t * 5); g.drawImage(q, sx - 44, sy - 50, 88, 70); g.restore(); }
      prop(g, name, sx, sy, PROPS[name]);
    }
    if (tele.arrow && tele.shapes[0]?.t === 'lane') {
      const s = tele.shapes[0], [ax, ay] = w2s(s.x1, s.y1), [bx, by] = w2s(s.x2, s.y2);
      const a = Math.atan2(by - ay, bx - ax);
      g.globalAlpha = 1; g.strokeStyle = GOLD; g.lineWidth = 4;
      g.beginPath(); g.moveTo(bx - Math.cos(a - .6) * 20, by - Math.sin(a - .6) * 20);
      g.lineTo(bx, by); g.lineTo(bx - Math.cos(a + .6) * 20, by - Math.sin(a + .6) * 20); g.stroke();
    }
    if (tele.gaze && live > 0 && !calm) {              // the eye that is about to look: a small pulsing mark at its source
      const s = tele.shapes[0], [sx, sy] = w2s(s.x, s.y, 36);
      const q = Craft.puff([255, 96, 70]), k = .6 + .4 * Math.sin(t * 10); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = k * .8; g.drawImage(q, sx - 34, sy - 26, 68, 52); g.restore(); g.globalAlpha = .7 + .3 * k; g.fillStyle = '#fff0e0'; g.beginPath(); g.moveTo(sx - 13, sy); g.quadraticCurveTo(sx, sy - 11, sx + 13, sy); g.quadraticCurveTo(sx, sy + 11, sx - 13, sy); g.fill(); g.fillStyle = RED; g.beginPath(); g.arc(sx, sy, 5, 0, 7); g.fill(); g.fillStyle = '#1a0608'; g.beginPath(); g.ellipse(sx, sy, 1.5, 4.4, 0, 0, 7); g.fill();
    }
  }

  // Eldmarr is as wide as a square of his own floor. The zone itself lies under everybody; only its countdown stands in front, like a name plate.
  function drawForeground(g, t, { w2s }) {
    if (!fights.length) return;
    g.save(); g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '24px "Jua", sans-serif';
    for (const f of fights) for (const tele of f.tele || []) {
      if (typeof tele.lava !== 'boolean' || !tele.shapes?.length) continue;
      const [x, y] = centre(tele.shapes[0]), [sx, sy] = w2s(x, y), text = tele.lava ? '!' : `${Math.ceil(left(tele))}s`;
      g.lineWidth = 5; g.strokeStyle = 'rgba(37,14,25,.95)'; g.strokeText(text, sx, sy); g.fillStyle = tele.lava ? '#ff8a76' : '#ffe2b8'; g.fillText(text, sx, sy);
    }
    g.restore();
  }
  // The squares of the forge floor that are about to melt, or have: on the ground, under everybody.
  function drawSquares(g, w2s) {
    g.save(); g.lineJoin = 'round'; g.setLineDash([]);
    for (const f of fights) for (const tele of f.tele || []) {
      if (typeof tele.lava !== 'boolean') continue; const polys = (tele.shapes || []).flatMap(s => polygons(s, null)); if (!polys.length) continue;
      path(g, polys, w2s); g.globalAlpha = .14; g.fillStyle = RED; g.fill('evenodd');
      g.globalAlpha = 1; g.lineWidth = 7; g.strokeStyle = '#250e19'; g.stroke(); g.lineWidth = 3; g.strokeStyle = tele.lava ? '#ff6150' : '#ffcc99'; g.stroke();
    }
    g.restore();
  }

  // ---- the screen pass -----------------------------------------------------------------------------------------------------
  // opts: w2s, boss(id) -> {x, y} | null, pos(characterId) -> {x, y} | null
  function drawHud(g, VW, VH, t, opts) {
    if (!fights.length) return;
    const { w2s, boss, pos } = opts, calm = reduced();
    g.save(); g.textAlign = 'center'; g.lineJoin = 'round';
    const label = (s, x, y, size, colour) => { g.font = `${size}px "Jua", sans-serif`; g.lineWidth = 4; g.strokeStyle = 'rgba(8,6,16,.95)'; g.fillStyle = colour; g.strokeText(s, x, y); g.fillText(s, x, y); };
    let y = 168;
    for (const f of fights) {
      const w = Math.min(360, VW - 40), x = (VW - w) / 2;
      const cast = f.cast && f.cast.total > 0 ? f.cast : null;
      if (cast) {
        const live = Math.max(0, cast.left - (now() - stamp)), p = Math.min(1, Math.max(0, 1 - live / cast.total));
        const flash = live < 1 && !calm ? .5 + .5 * Math.sin(t * 24) : 1;
        label(text(cast.name), VW / 2, y, 18, '#ffe2a0');
        g.globalAlpha = 1; g.fillStyle = 'rgba(12,8,20,.85)'; g.fillRect(x - 3, y + 5, w + 6, 16);
        g.fillStyle = '#4a1218'; g.fillRect(x, y + 8, w, 10);
        g.globalAlpha = flash; g.fillStyle = RED; g.fillRect(x, y + 8, w * p, 10);
        g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x, y + 8, w * p, 3);
        g.strokeStyle = '#c8a45a'; g.lineWidth = 2; g.strokeRect(x - 3, y + 5, w + 6, 16);
        label(live.toFixed(1), x + w + 28, y + 19, 15, '#fff4ca');
        y += 36;
      }
      if (f.break && f.break.needed > 0) {
        const b = f.break, k = Math.min(1, b.dealt / b.needed);
        label(text('Deal damage to stop it!'), VW / 2, y, 15, '#ffe2a0');
        g.fillStyle = 'rgba(12,8,20,.85)'; g.fillRect(x - 3, y + 5, w + 6, 16);
        g.fillStyle = '#3d3010'; g.fillRect(x, y + 8, w, 10); g.fillStyle = GOLD; g.fillRect(x, y + 8, w * k, 10);
        g.strokeStyle = '#c8a45a'; g.lineWidth = 2; g.strokeRect(x - 3, y + 5, w + 6, 16);
        y += 34;
      }
      if (f.shield) {
        const s = f.shield;
        label(`${text('Invulnerable')} · ${text(s.name)}`, VW / 2, y, 16, '#9fd8ff');
        label(fill(text('{0} of {1} left'), s.alive, s.adds), VW / 2, y + 20, 15, '#ffffff');
        y += 40;
        const b = boss?.(f.boss);
        if (b) {                                          // a pale bubble round the boss: nothing hurts it now
          const [sx, sy] = w2s(b.x, b.y, 52);
          g.globalAlpha = .55 + (calm ? 0 : .15 * Math.sin(t * 5)); g.lineWidth = 3; g.strokeStyle = '#9fd8ff';
          g.beginPath(); g.ellipse(sx, sy, 62, 74, 0, 0, 7); g.stroke();
          g.globalAlpha = .12; g.fillStyle = '#9fd8ff'; g.fill(); g.globalAlpha = 1;
        }
      }
      if (f.stunned > 0) { const b = boss?.(f.boss); if (b) { const [sx, sy] = w2s(b.x, b.y, 130); label(`${text('Stunned')} ${Math.max(0, f.stunned - (now() - stamp)).toFixed(1)}`, sx, sy, 16, GOLD); } }
      if (f.banner && f.banner !== f.cast?.name) label(text(f.banner), VW / 2, y + 4, 20, '#fff4ca');
      for (const tele of f.tele || []) {
        if (tele.label && tele.shapes?.length) {
          const [x,y] = centre(tele.shapes[0]), [sx,sy] = w2s(x,y,54);
          let words = text(tele.label);
          if (tele.need) words += ` · ${tele.count}/${tele.need}`;
          if (tele.holdTotal) words += ` · ${Number(tele.held).toFixed(1)}/${tele.holdTotal}s`;
          if (tele.fuse != null) words += ` · ${Number(tele.fuse).toFixed(1)}s`;
          label(words,sx,sy,tele.beat ? 22 : 15,tele.reflect ? '#fffaf0' : tele.tele === 'blue' ? '#b9e7ff' : '#ffe2a0');
        }
        if (tele.ingot && tele.shapes?.[0]?.t === 'circle') {
          const s = tele.shapes[0], [sx, sy] = w2s(s.x, s.y, 48);
          label(fill(text('Ingot {0}'), tele.ingot), sx, sy - 18, 18, tele.current ? GOLD : '#b8c7cf');
          label(text(tele.current ? 'Hit this one!' : 'Wait for its number'), sx, sy, 13, tele.current ? '#ffb19b' : '#b8c7cf');
        }
        if (!tele.role || tele.chain) continue;
        const station = tele.shapes?.[0];
        if (station?.t === 'circle') {
          const [sx, sy] = w2s(station.x, station.y), limit = tele.need || tele.capacity;
          const enough = tele.need ? tele.count >= tele.need : tele.count <= tele.capacity;
          label(`#${tele.role}  ${tele.count}/${limit}`, sx, sy - 33, 16, enough ? '#c5edff' : '#ffb19b');
        }
        for (const id of tele.players || []) {
          const p = pos(id);
          if (p) { const [sx, sy] = w2s(p.x, p.y, 112); label(`#${tele.role}`, sx, sy, 17, tele.current ? GOLD : '#b8e5ff'); }
        }
      }
      for (const id of f.marked || []) { const p = pos(id); if (p) { const [sx, sy] = w2s(p.x, p.y, 96); label(text('Marked!'), sx, sy, 15, '#ff8d80'); } }
      for (const id of f.frozen || []) { const p = pos(id); if (p) { const [sx, sy] = w2s(p.x, p.y, 96); label(text('Frozen!'), sx, sy, 15, '#ffd070'); } }
      if(f.throne){
        label(fill(text('Chains broken: {0}/9'),f.throne.broken),VW/2,y+27,15,'#ffe2a0');
        for(const tele of f.tele||[]){
          if(typeof tele.heat!=='number')continue;
          const p=pos(tele.bearer);if(!p)continue;
          const [sx,sy]=w2s(p.x,p.y,132), heat=Math.round(tele.heat*100);
          g.globalAlpha=1;g.fillStyle='#251724';g.fillRect(sx-24,sy-9,48,7);
          g.fillStyle=heat>=80?RED:AMBER;g.fillRect(sx-24,sy-9,48*tele.heat,7);
          label(fill(text('Heat: {0}%'),heat),sx,sy-14,13,heat>=80?'#ffaf85':'#ffe4bc');
          if(tele.heatFuse!=null)label(fill(text('Cool down! {0}s'),left(tele).toFixed(1)),sx,sy-31,14,'#ffaf85');
        }
      }
      const st = f.static;
      if (st) {
        for (const [id, n] of Object.entries(st.charges || {})) {
          const p = n > 0 ? pos(id) : null;
          if (p) { const [sx, sy] = w2s(p.x, p.y, 96); label(fill(text('{0} of {1} sparks'), n, st.limit), sx, sy, 15, n >= st.warnAt ? '#ff8d80' : '#ffe9a0'); }
        }
        for (const id of Object.keys(st.grounded || {})) { const p = pos(id); if (p) { const [sx, sy] = w2s(p.x, p.y, 96); label(text('Grounded'), sx, sy, 15, '#9fd8ff'); } }
      }
    }
    g.restore();
  }

  // ---- the death cause -----------------------------------------------------------------------------------------------------
  function setCause(name) {
    cause = name || '';
    const box = typeof document !== 'undefined' && document.getElementById('dead-cause');
    if (box) { box.textContent = cause ? fill('Killed by {0}', cause, '') : ''; box.hidden = !cause; }
  }
  // A network event: a death with a `cause` names what killed the player.
  function onEvent(event, me) {
    if (event.kind === 'death' && event.actor === me && event.cause) setCause(event.cause);
    if (event.kind === 'respawn' && event.actor === me) setCause('');
  }

  window.BossMech = {
    update, reset, drawFloor, drawForeground, drawHud, onEvent, setCause,
    colors: { red: RED, blue: BLUE, path: GOLD, green: GREEN },   // the four telegraph colours, shared with the boss signs
    get active() { return fights.length > 0; }, get fights() { return fights; }, get cause() { return cause; },
    _polygons: polygons, _left: left,
  };
})();
