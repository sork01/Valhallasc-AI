'use strict';
// Authored quest scenes share authoritative quest counts and timed memory state. The overlay never sends progress.
window.EmptySeat = (() => {
  let hero = null, area = null;
  const tr = s => window.Locale?.translate(s) || s;
  function sites() {
    if (!hero || hero.dead || !area) return [];
    const out = [];
    for (const q of area.quests || []) {
      if (!q.story) continue;
      const p = hero.quests?.find(p => p.id === q.id && !p.claimed);
      if (!p) continue;
      const first = q.objectives.findIndex((o, i) => (p.counts[i] || 0) < o.count);
      q.objectives.forEach((o, i) => {
        if ((p.counts[i] || 0) >= o.count || (['memory', 'echo'].includes(o.kind) && i !== first)) return;
        for (const place of area.places || []) {
          if (o.kind === 'chime' ? place.chain !== o.target : place.id !== o.target) continue;
          out.push({ ...place, kind: o.kind, label: o.label, quest: q.id });
        }
      });
    }
    return out;
  }
  function lines(g, text, width) {
    const out = []; let line = '';
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && g.measureText(next).width > width) { out.push(line); line = word; }
      else line = next;
    }
    if (line) out.push(line);
    return out;
  }
  function scene() { return EMPTY_SEAT_SCENES.find(s => s.id === hero?.storyMemory?.id); }
  function giant(g, x, y, visual) {
    // Memory actors borrow the editable Eldmarr atlas. They are echoes, outside the combat actor list.
    const src = window.Field?.cathedralSprites, img = src?.img.cf_eldmarr;
    g.save(); g.translate(x, y); g.globalAlpha = .5;
    if (img?.complete && img.naturalWidth) {
      const { w, h, ax, ay } = window.Field.frameOf(src, 'cf_eldmarr');
      g.drawImage(img, 0, src.meta.clips.idle.row*h, w, h, -ax*2.6, -ay*2.6, w*2.6, h*2.6);
    } else {
      g.fillStyle = '#f2bd80'; g.beginPath(); g.ellipse(0,-90,43,70,0,0,Math.PI*2);g.fill();
      g.beginPath();g.arc(0,-176,26,0,Math.PI*2);g.fill();
    }
    g.globalAlpha = .85;g.strokeStyle='#b9e8e0';g.lineWidth=3;
    if (visual === 'chains') {
      for(let i=0;i<9;i++) {const a=i*Math.PI*2/9;g.beginPath();g.moveTo(0,-90);g.lineTo(Math.cos(a)*145,-75+Math.sin(a)*50);g.stroke();}
    } else if (visual === 'table') {
      g.fillStyle='#7d5450';g.fillRect(-65,12,130,12);
      for(let i=0;i<10;i++){g.strokeRect(-62+i*13,2,7,11);}
      g.strokeRect(80,-30,30,40);g.strokeRect(80,-70,30,35);
    } else {
      g.strokeStyle='#9ed9b5';
      for(let i=0;i<6;i++){g.beginPath();g.moveTo(0,0);g.quadraticCurveTo((i-2.5)*22,20,(i-2.5)*42,36);g.stroke();}
      g.fillStyle='#ffcf78';g.beginPath();g.ellipse(0,3,26,14,0,0,Math.PI*2);g.fill();
    }
    g.restore();
  }
  // Ring stones: a few small cut stones round a place, laid out from the place's seed so every ring sits a little differently.
  const glow = new Map(), stones = new Map();
  const rings = () => (area?.places || []).filter(p => p.ring && p.id.startsWith('es_'));
  const ringRadius = p => p.holdRadius ?? p.r;
  function stonesOf(p) {
    let out = stones.get(p.id); if (out) return out;
    let seed = (p.ring.seed + 1) >>> 0; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const n = p.ring.stones, turn = rnd() * Math.PI * 2; out = [];
    for (let i = 0; i < n; i++) {
      const a = turn + i * Math.PI * 2 / n + (rnd() - .5) * .2, rad = ringRadius(p) + (rnd() - .5) * .26;
      out.push({ x: p.x + Math.cos(a) * rad, y: p.y + Math.sin(a) * rad, w: 24 + rnd() * 14, h: 16 + rnd() * 16, skew: (rnd() - .5) * 4, tone: rnd(), taper: .6 + rnd() * .24 });
    }
    stones.set(p.id, out); return out;
  }
  function mix(a, b, t) {
    const n = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); if (t <= 0) return a;
    const x = n(a), y = n(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * Math.min(1, t)).toString(16).padStart(2, '0')).join('');
  }
  // The outline of one ring stone, from its own place, so it never changes.
  const roughs = new WeakMap();
  function rough(st) {
    let m = roughs.get(st); if (m) return m; let n = Math.imul((st.x * 97 | 0) + 11, 48271) ^ Math.imul((st.y * 89 | 0) + 7, 69621); const r = () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const hw = st.w / 2, hd = st.w / 4, tw = hw * st.taper, h = st.h * (.94 + r() * .22), k = st.skew + (r() - .5) * 5, L = [[-hw * 1.04, -1], [-hw * (.90 + r() * .12), -h * .34], [-(hw + tw) / 2 * (.90 + r() * .16) + k * .5, -h * .68], [-tw * (.80 + r() * .2) + k, -h * (.90 + r() * .06)]], peak = [k + tw * (r() * .7 - .5), -h * (1.02 + r() * .08)];
    const R = [[tw * (.70 + r() * .3) + k, -h * (.84 + r() * .10)], [(hw + tw) / 2 * (.92 + r() * .16) + k * .5, -h * .56], [hw * (.94 + r() * .12), -h * .24], [hw * 1.02, 0]], foot = [[hw * .56, hd * .84], [-hw * .06, hd * 1.02], [-hw * .64, hd * .78]];
    const ridge = [[k + tw * .22, -h * (.80 + r() * .06)], [k * .5 + hw * (.10 + r() * .16), -h * .44], [hw * (.10 + r() * .14), hd * .98]], cy = -h * (.3 + r() * .35), crack = [[-hw * .55, cy]]; for (let i = 0; i < 3; i++) crack.push([crack[i][0] + hw * (.16 + r() * .24), crack[i][1] + (r() - .35) * h * .16]);
    m = { all: [...L, peak, ...R, ...foot], left: [...L, ...ridge, foot[2]], head: [L[3], peak, R[0], ridge[0]], chip: [R[1], [ridge[1][0] + hw * .2, ridge[1][1] + h * .05], [hw * .55, -h * .30]], crack, spots: [], grass: [] };
    for (let i = 0; i < 20; i++) { const u = r(), y = -h * .92 * u + hd * .3, w = (hw + (tw - hw) * u) * .82; m.spots.push([(r() * 2 - 1) * w + k * u, y, .6 + r() * r() * 2.6, r()]); }
    for (let i = 0; i < 13; i++) { const x = (r() * 2 - 1) * hw * 1.05; m.grass.push([x, hd * Math.sqrt(Math.max(0, 1 - (x / hw / 1.1) ** 2)) + 2, 4 + r() * 6, (r() - .4) * 5, r()]); }
    roughs.set(st, m); return m;
  }
  // The slab, painted once at three times its size: a weathered disc with a worn rim, moss in the joints, and the chair chiselled into it.
  let slabArt = null;
  function slabs() {
    if (slabArt) return slabArt;
    const K = 3, make = () => { const c = document.createElement('canvas'); c.width = 88 * K; c.height = 52 * K; const g = c.getContext('2d'); g.scale(K, K); g.translate(44, 24); return [c, g]; };
    let q = 77; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, rim = Array.from({ length: 40 }, () => 1 - R() * .045), edge = (g, k, dy) => { g.beginPath(); rim.forEach((r, i) => { const a = i / 40 * Math.PI * 2; g.lineTo(Math.cos(a) * 34 * r * k, Math.sin(a) * 17 * r * k + dy); }); g.closePath(); };
    const chair = g => { g.beginPath(); g.moveTo(-9, -5); g.lineTo(2, -9.5); g.lineTo(11, -5); g.lineTo(0, -.5); g.closePath(); g.moveTo(-9, -5); g.lineTo(-9, 4); g.moveTo(0, -.5); g.lineTo(0, 8.5); g.moveTo(11, -5); g.lineTo(11, 4); g.moveTo(-9, -5); g.lineTo(-9, -11.5); g.lineTo(2, -15); g.lineTo(2, -9.5); };
    const [stone, g] = make(), sh = g.createRadialGradient(4, 5, 6, 4, 5, 42); g.save(); g.scale(1, .52); g.fillStyle = sh; sh.addColorStop(0, 'rgba(12,9,18,.6)'); sh.addColorStop(.72, 'rgba(12,9,18,.42)'); sh.addColorStop(1, 'rgba(12,9,18,0)'); g.fillRect(-44, -46, 88, 100); g.restore();
    edge(g, 1, 5); g.fillStyle = '#4c4854'; g.fill(); g.save(); g.clip(); for (let i = 0; i < 26; i++) { const x = -34 + R() * 68; g.fillStyle = R() < .5 ? 'rgba(20,16,28,.30)' : 'rgba(190,186,200,.16)'; g.fillRect(x, 4, 1 + R() * 2, 20); } g.restore();
    edge(g, 1, 0); const top = g.createLinearGradient(-30, -16, 30, 16); top.addColorStop(0, '#b4b0bc'); top.addColorStop(.5, '#918d9a'); top.addColorStop(1, '#75717f'); g.fillStyle = top; g.fill(); g.save(); g.clip();
    for (let i = 0; i < 420; i++) { const x = -34 + R() * 68, y = -17 + R() * 34, r = .4 + R() * R() * 2.6; g.fillStyle = R() < .5 ? `rgba(38,34,48,${.05 + R() * .12})` : `rgba(236,232,240,${.05 + R() * .12})`; g.beginPath(); g.ellipse(x, y, r * 1.5, r * .8, R(), 0, 7); g.fill(); }
    for (let i = 0; i < 34; i++) { const a = R() * Math.PI * 2, d = .82 + R() * .2; g.fillStyle = R() < .5 ? 'rgba(96,118,62,.55)' : 'rgba(132,150,84,.45)'; g.beginPath(); g.ellipse(Math.cos(a) * 34 * d, Math.sin(a) * 17 * d, 1 + R() * 2.6, .6 + R() * 1.3, 0, 0, 7); g.fill(); }
    g.lineWidth = .9; g.strokeStyle = 'rgba(30,26,38,.55)'; g.beginPath(); g.moveTo(20, -15); g.lineTo(17, -9); g.lineTo(21, -4); g.lineTo(18, 1); g.moveTo(-31, 5); g.lineTo(-23, 6); g.lineTo(-19, 11); g.stroke(); g.restore();
    edge(g, .985, .4); g.lineWidth = 1.1; g.strokeStyle = 'rgba(238,234,244,.42)'; g.stroke(); g.save(); g.scale(1, .5); g.lineWidth = 1.6; g.strokeStyle = 'rgba(34,30,44,.60)'; g.beginPath(); g.arc(0, 0, 27.5, 0, 7); g.stroke(); g.lineWidth = .9; g.strokeStyle = 'rgba(240,236,246,.35)'; g.beginPath(); g.arc(0, 1.8, 27.5, 0, 7); g.stroke(); g.restore();
    g.lineJoin = g.lineCap = 'round'; g.translate(-1, 2.4); g.save(); g.translate(.7, 1); g.strokeStyle = 'rgba(240,236,246,.45)'; g.lineWidth = 2; chair(g); g.stroke(); g.restore(); g.strokeStyle = '#322e3a'; g.lineWidth = 2; chair(g); g.stroke();
    const glowing = (core, halo) => { const [c, g] = make(); g.lineJoin = g.lineCap = 'round'; g.save(); g.scale(1, .5); g.shadowColor = halo; g.shadowBlur = 12; g.strokeStyle = core; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 27.5, 0, 7); g.stroke(); g.restore(); g.translate(-1, 2.4); g.shadowColor = halo; g.shadowBlur = 16; g.strokeStyle = core; g.lineWidth = 2; chair(g); g.stroke(); g.stroke(); return c; };
    return slabArt = { stone, gold: glowing('#ffe7ae', '#ffb648'), echo: glowing('#f0d8ff', '#b070f0') };
  }
  return {
    sync(own, zone) {
      hero = own; area = zone ? WORLD_MAP.zones[zone-1] : WORLD_MAP;
      const title = document.getElementById('area-title'); if (title) title.hidden = !!scene();
    },
    sites, scene,
    litOf: id => glow.get(id) ?? 0,      // 0..1: how lit a ring is (1 while the hero stands inside an active site); read by the tests
    ringPlaces: () => rings(),
    // The standing-stone rings are part of the zone: every es_ place carries `ring` (written by scripts/empty_seat.py), and the stones are drawn
    // for the whole campaign, active or not. Each follows the radius of the objective it marks.
    drawFloor(g, project) {
      const live = new Map(sites().map(p => [p.id, p])), calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      for (const p of rings()) {
        const radius = ringRadius(p), site = live.get(p.id), inside = !!site && Math.hypot(hero.x - p.x, hero.y - p.y) <= radius;
        // The glow eases in and out (at once with reduced motion); it is a colour change only, never an animation.
        const lit = glow.get(p.id) ?? 0, next = calm ? +inside : lit + ((inside ? 1 : 0) - lit) * .18;
        glow.set(p.id, Math.abs(next - +inside) < .02 ? +inside : next);
        const [x, y] = project(p.x, p.y), [rx, ry] = project(p.x + radius, p.y), u = Math.abs(rx - x), v = Math.abs(ry - y);
        const l = glow.get(p.id), tint = site?.kind === 'echo' ? '#d49ffa' : '#ffd493';
        g.save();
        if (l > 0) {   // warm light pooled on the ground inside the ring
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = .62 * l; const gu = u * Math.SQRT2 * 1.12, gv = v * Math.SQRT2 * 1.12;
          g.drawImage(Craft.puff(site?.kind === 'echo' ? [168, 110, 216] : [216, 168, 96]), x - gu, y - gv, gu * 2, gv * 2);
          g.globalCompositeOperation = 'source-over';
        }
        // A stone slab at the centre with the empty chair cut into it; the cut fills with light while the hero stands inside.
        const slab = slabs(); g.globalAlpha = 1; g.drawImage(slab.stone, x - 44, y - 24, 88, 52); if (l > 0) { g.globalAlpha = l; g.drawImage(site?.kind === 'echo' ? slab.echo : slab.gold, x - 44, y - 24, 88, 52); g.globalAlpha = 1; }
        if (site) {   // caption and hint only for a site the current chapter asks for
          g.font = '14px "Jua", sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#211c2b'; g.fillStyle = '#ffe5b1';
          g.strokeText(tr(site.name), x, y - 43); g.fillText(tr(site.name), x, y - 43);
          if (inside && !scene()) {
            const hint = site.kind === 'echo' ? 'The echo answers your presence.' : site.kind === 'memory' ? 'Stand still and listen.' : site.kind === 'chime' ? 'Ring all three together.' : 'Keep the circle alive.';
            g.font = '13px "Jua", sans-serif'; g.strokeText(tr(hint), x, y + 35); g.fillText(tr(hint), x, y + 35);
          }
        }
        g.restore();
      }
    },
    // The stones stand in the depth-sorted scenery list, so a hero walks behind the far ones and in front of the near ones.
    ringItems(project, onScreen) {
      const out = [];
      for (const p of rings()) {
        const lit = glow.get(p.id) ?? 0;
        for (const st of stonesOf(p)) {
          const [sx, sy] = project(st.x, st.y);
          if (onScreen(sx, sy, 60)) out.push({ d: st.x + st.y, stone: st, ring: p, lit, sx, sy });
        }
      }
      return out;
    },
    drawStone(g, it) {
      const { stone: st, lit, sx, sy } = it, w = st.w, hw = w / 2, hd = w / 4, h = st.h, gold = '#ffcf78';
      const top = mix(st.tone < .5 ? '#cfccd6' : '#bdbac6', '#ffe39a', .85 * lit), left = mix('#9d9aaa', '#f2b858', .75 * lit), right = mix('#767382', '#c98530', .7 * lit);
      g.save(); g.translate(sx, sy);
      g.fillStyle = 'rgba(12,9,18,.34)'; g.beginPath(); g.ellipse(3, 2, w * .66, w * .27, 0, 0, Math.PI * 2); g.fill();
      if (lit > .02) {   // light spilling onto the ground, towards the ring's centre
        const cx = Math.sign(it.ring.x - st.x) * 1, cy = Math.sign(it.ring.y - st.y) * .5;
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = .4 * lit; g.fillStyle = gold;
        g.beginPath(); g.ellipse((cx - cy) * 7, (cx + cy) * 5, w * .55, w * .22, 0, 0, Math.PI * 2); g.fill();
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      }
      // A rough standing stone: two broken faces that meet in an uneven ridge, a chipped head, weather and lichen, sunk into the grass.
      const m = rough(st), path = pts => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
      g.lineJoin = 'round'; path(m.all); g.strokeStyle = mix('#33323c', '#6a4418', .6 * lit); g.lineWidth = 2; g.stroke(); g.fillStyle = right; g.fill(); path(m.left); g.fillStyle = left; g.fill(); path(m.head); g.fillStyle = top; g.fill();
      path(m.chip); g.fillStyle = mix(left, right, .55); g.fill();
      for (const [x, y, r, k] of m.spots) { g.fillStyle = k < .45 ? 'rgba(30,28,40,.20)' : k < .80 ? 'rgba(255,250,236,.20)' : 'rgba(150,164,96,.55)'; g.beginPath(); g.ellipse(x, y, r * 1.3, r, 0, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = 'rgba(24,20,32,.48)'; g.lineWidth = 1; g.beginPath(); m.crack.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke();
      if (window.Field?.zoneTheme === 'meadow' || !window.Field?.zone) for (const [x, y, h2, l, k] of m.grass) { g.fillStyle = k < .4 ? '#3f6a32' : k < .75 ? '#5d8a3c' : '#7ca448'; g.beginPath(); g.moveTo(x - 1.1, y); g.quadraticCurveTo(x + l * .3, y - h2 * .6, x + l, y - h2); g.quadraticCurveTo(x + l * .4 + 1, y - h2 * .5, x + 1.1, y); g.fill(); }
      g.restore();
    },
    drawVision(g, project, vw, vh) {
      const s=scene();if(!s||!hero||hero.dead)return;
      const place=area?.places?.find(p=>p.id===s.id);if(!place)return;
      if(['hearth','table','chains'].includes(s.visual)) {const [x,y]=project(place.x+7,place.y-7);giant(g,x,y,s.visual);}
      // Width follows the canvas. No controls or movement are captured by a memory.
      const unit=Math.max(1,vw/(document.getElementById('fieldcv')?.clientWidth||vw));
      const w=Math.min(620*unit,vw-24*unit), x=(vw-w)/2, pad=16*unit;
      g.save();g.textAlign='left';g.textBaseline='alphabetic';g.font=`${15*unit}px "Jua", sans-serif`;
      const text=lines(g,tr(s.description),w-2*pad),h=(70+text.length*21)*unit;
      const y=Math.max(10*unit,Math.min(vh*.13,vh-h-20*unit));
      g.fillStyle='rgba(24,19,32,.94)';g.fillRect(x,y,w,h);g.strokeStyle='#d8b27c';g.lineWidth=2*unit;g.strokeRect(x,y,w,h);
      g.fillStyle='#ffe0a6';g.font=`${17*unit}px "Jua", sans-serif`;g.fillText(tr(s.label),x+pad,y+25*unit,w-2*pad);
      g.font=`${15*unit}px "Jua", sans-serif`;g.fillStyle='#f3ebe2';text.forEach((line,i)=>g.fillText(line,x+pad,y+(50+i*21)*unit));
      const progress=Math.min(1,hero.storyMemory.elapsed/s.seconds);g.fillStyle='#6a5262';g.fillRect(x+pad,y+h-16*unit,w-2*pad,4*unit);g.fillStyle='#ffd59d';g.fillRect(x+pad,y+h-16*unit,(w-2*pad)*progress,4*unit);
      g.restore();
    }
  };
})();
