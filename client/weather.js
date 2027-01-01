'use strict';
// Server weather is cosmetic on this client. The map and combat state never depend on this setting.
(() => {
  const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
  const names = {clear:'Clear',rain:'Rain',snow:'Snow',fog:'Fog',thunderstorm:'Thunderstorm',wind:'Wind',sandstorm:'Sandstorm'};
  const icons = {clear:'☀',rain:'☂',snow:'❄',fog:'≋',thunderstorm:'⚡',wind:'➶',sandstorm:'◌'};
  let zone = null, packet = null, own = {x:0,y:0,inside:false};
  let shown = {type:'clear',intensity:'none',inside:true}, previous = shown, fade = 1, fadeTime = 1;
  let packetAt = performance.now(), lastLabel = '';
  let eye = { x: 0, y: 0, at: null, vx: 0, vy: 0 };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const season = (x,y) => { const c = zone?.yearCentre || [200,200]; return x < c[0] ? (y >= c[1] ? 'spring' : 'winter') : (y >= c[1] ? 'summer' : 'autumn'); };
  const choice = () => {
    if (own.inside || !packet || packet.inside) return {type:'clear',intensity:'none',inside:true};
    return zone?.theme === 'yearwheel' && packet.seasons ? {...packet.seasons[season(own.x,own.y)],inside:false} : packet;
  };
  const strength = state => {
    if (!state || state.inside || state.type === 'clear') return 0;
    const age = (state.ageSeconds || 0) + (performance.now() - packetAt) / 1000;
    const left = state.endsInSeconds == null ? 20 : state.endsInSeconds - (performance.now() - packetAt) / 1000;
    return clamp(Math.min(age / 20, left / 20)) * ({light:.42,medium:.7,heavy:1}[state.intensity] || .7) * (window.Prefs?.weather ?? 1);
  };
  function sync(value, x, y, inside = false) {
    packet = value || {type:'clear',intensity:'none',inside:true}; packetAt = performance.now();
    own = {x,y,inside}; choose();
  }
  function setZone(value) { zone = value; eye.at = null; choose(); }
  function choose() {
    const next = choice();
    if (next.type === shown.type && next.intensity === shown.intensity && !!next.inside === !!shown.inside && next.variant === shown.variant) {
      shown = next; return;
    }
    previous = shown; shown = next; fade = 0;
    fadeTime = zone?.theme === 'yearwheel' && !previous.inside && !shown.inside ? 3 : 1;
    updateLabel(true);
  }
  function updateLabel(force = false) {
    const local = value => window.Locale?.translate(value) || value;
    const label = shown.inside ? `⌂ ${local('Indoors')}` : `${icons[shown.type] || '◌'} ${local(names[shown.type] || shown.type)}`;
    if (!force && label === lastLabel) return;
    lastLabel = label;
    const node = document.getElementById('world-weather'); if (!node) return;
    node.textContent = label;
    node.title = shown.inside ? local('Weather is outdoors only') : `${local(names[shown.type] || shown.type)} · ${local(shown.intensity || 'none')} ${local('intensity')}${shown.endsInSeconds == null ? '' : ` · ${Math.ceil(shown.endsInSeconds / 60)} ${local('min remaining')}`}`;
  }
  function tick(dt, x = own.x, y = own.y, inside = own.inside) {
    own = {x,y,inside}; choose(); fade = Math.min(1,fade + dt / fadeTime); updateLabel();
  }
  // Fixed hashes keep particle positions stable across frames without allocations or randomness.
  const hash = n => { const v = Math.sin(n * 127.1 + 53.7) * 43758.5453; return v - Math.floor(v); };
  // Small soft pictures, made once.
  const pics = new Map(), pic = (k, w, h, fn) => { let c = pics.get(k); if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d'), I = q.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b, a] = fn((x + .5) / w, (y + .5) / h), o = (y * w + x) * 4; I.data[o] = r; I.data[o + 1] = g; I.data[o + 2] = b; I.data[o + 3] = Math.max(0, a) * 255; } q.putImageData(I, 0, 0), window.giveBack?.(I); pics.set(k, c); } return c; };
  // Many trails in a few strokes: the whole length faint, the falling end brighter and brighter. Segments lie in D as x, y, dx, dy (from the head back to the tail).
  const D = []; function streaks(g, colour, w, alpha) { g.strokeStyle = colour; g.lineCap = 'butt'; for (const [part, k, m] of [[1, .26, .62], [.58, .36, .8], [.26, .5, 1]]) { g.globalAlpha = alpha * k; g.lineWidth = w * m; g.beginPath(); for (let i = 0; i < D.length; i += 4) { g.moveTo(D[i] + D[i + 2] * part, D[i + 1] + D[i + 3] * part); g.lineTo(D[i], D[i + 1]); } g.stroke(); } D.length = 0; }
  const speck = (L, soft = 1) => pic('s' + L + soft, 24, 24, (u, v) => { const d = Math.hypot(u - .5, v - .5) * 2; return [...L, soft ? Math.pow(Math.max(0, 1 - d), 1.25) : Math.min(1, Math.max(0, (1 - d) * 4))]; });
  const hexRgb = h => { const n = h.length === 4 ? h.slice(1).split('').map(c => c + c) : h.slice(1).match(/../g); return n.map(c => parseInt(c, 16)); };
  const wrap = (v, n) => ((v % n) + n) % n;
  // A leaf or a petal turning over in the wind: seen flat, edge on and flat again.
  function leaf(g, x, y, s, turn, flip, colour, petal) {
    g.save(); g.translate(x, y); g.rotate(turn); g.scale(1, .25 + .75 * Math.abs(flip)); g.fillStyle = colour; g.beginPath();
    if (petal) { g.moveTo(-s, 0); g.bezierCurveTo(-s * .6, -s * .9, s * .8, -s * .9, s, -s * .12); g.quadraticCurveTo(s * .72, 0, s, s * .12); g.bezierCurveTo(s * .8, s * .9, -s * .6, s * .9, -s, 0); }
    else { g.moveTo(-s * 1.25, 0); g.quadraticCurveTo(-s * .1, -s * .95, s * 1.15, 0); g.quadraticCurveTo(-s * .1, s * .95, -s * 1.25, 0); }
    g.fill(); if (flip < 0) { g.fillStyle = 'rgba(30,18,10,.22)'; g.fill(); } g.strokeStyle = petal ? 'rgba(255,255,255,.35)' : 'rgba(40,22,10,.45)'; g.lineWidth = Math.max(.5, s * .13); g.beginPath(); g.moveTo(-s * 1.4, 0); g.lineTo(s * .8, 0); g.stroke(); g.restore();
  }
  function paint(g, width, height, state, opacity, time, view) {
    const a = strength(state) * opacity;
    if (a < .002) return;
    const moving = !reduced(), type = state.type, low = !!window.Prefs?.lowGraphics, T = moving ? time : 0, vx0 = moving ? view.x : 0, vy0 = moving ? view.y : 0;
    const haze = (L, seed, alpha, w, h, dx, dy) => { if (low || !window.Depths) return; g.globalAlpha = alpha * a; Depths.tiles(g, Depths.mist(L, seed), w, h, vx0 + dx, vy0 + dy, width, height); g.globalAlpha = 1; };
    g.save(); g.imageSmoothingEnabled = true;
    if (type === 'rain' || type === 'thunderstorm') {
      g.fillStyle = `rgba(17,37,70,${.12*a})`; g.fillRect(0,0,width,height);
      haze([40, 58, 88], 3, .22, 1900, 980, -T * 34, -T * 9);      // the shade of the clouds, crossing the land
      // Three depths. A drop's trail is relative to the camera: walking into the rain makes it pass faster, walking with it slower.
      const wind = 115;
      for (const [n, sp, len, w, alpha, seed] of low ? [[16, 300, 22, 2, .5, 7]] : [[Math.round(40 + a * 130), 520, 24, 2.2, .62, 7], [Math.round(24 + a * 80), 760, 44, 3, .78, 401], [Math.round(4 + a * 14), 1150, 92, 5.5, .42, 811]]) {
        for (let i = 0; i < n; i++) {
          const speed = sp * (.86 + hash(i * 3 + seed) * .28), x = wrap(hash(i + seed) * width + T * wind * sp / 520 - vx0, width), y = wrap(hash(i + seed + 71) * (height + 90) + T * speed - vy0, height + 90) - 45;
          const vx = wind * sp / 520 - (moving ? view.vx : 0), vy = Math.max(60, speed - (moving ? view.vy : 0)), v = Math.hypot(vx, vy), L = len * Math.min(1.7, v / sp) * (.75 + a * .3);
          D.push(x, y, -vx / v * L, -vy / v * L);
        }
        streaks(g, 'rgb(206,228,250)', w * .5, alpha * a);
      }
      // Where drops land: a ring opening on the ground and a few beads thrown up. Each stays where it fell while the camera moves on.
      const hits = low ? 0 : Math.round(10 + a * 34), rings = [[], [], []], beads = [[], []]; g.lineWidth = 1;
      for (let i = 0; i < hits; i++) { const life = .42 + hash(i + 31) * .2, c = T / life + hash(i + 77), k = Math.floor(c), u = c - k, x = wrap(hash(k * 13 + i * 7.7) * width - vx0, width), y = wrap(hash(k * 29 + i * 3.1) * height - vy0, height), r = 1.5 + u * (5 + a * 4);
        rings[Math.floor(u * 3)].push(x, y, r); if (u < .6) { const q = u / .6; for (const d of [-1, .25, 1]) beads[Math.floor(q * 2)].push(x + d * q * 6, y - Math.sin(q * 3.14) * (6 - Math.abs(d) * 2)); } }
      g.strokeStyle = '#d6e8fb'; g.fillStyle = '#eef7ff';
      rings.forEach((R, b) => { if (!R.length) return; g.globalAlpha = (1 - (b + .5) / 3) * .7 * a; g.beginPath(); for (let i = 0; i < R.length; i += 3) { g.moveTo(R[i] + R[i + 2], R[i + 1]); g.ellipse(R[i], R[i + 1], R[i + 2], R[i + 2] * .48, 0, 0, 6.283); } g.stroke(); });
      beads.forEach((B, b) => { if (!B.length) return; g.globalAlpha = (1 - (b + .5) / 2) * .75 * a; g.beginPath(); for (let i = 0; i < B.length; i += 2) g.rect(B[i] - .8, B[i + 1] - .8, 1.6, 1.6); g.fill(); });
      g.globalAlpha = 1;
    } else if (type === 'snow') {
      g.fillStyle = `rgba(202,228,248,${.055*a})`; g.fillRect(0,0,width,height);
      haze([236, 244, 252], 3, .16, 1700, 860, -T * 46, -T * 14);
      const S = speck([250, 253, 255]);
      for (const [n, r0, r1, sp, wd, alpha, seed, par] of low ? [[12, 2, 3, 30, 14, .8, 11, 1]] : [[Math.round(50 + a * 150), 2, 3.4, 34, 13, .95, 11, 1], [Math.round(24 + a * 70), 3.6, 6, 58, 24, 1, 211, 1.15], [Math.round(3 + a * 12), 10, 19, 112, 52, .42, 511, 1.6]])
        for (let i = 0; i < n; i++) { const h = hash(i + seed + 5), r = r0 + (r1 - r0) * h, x = wrap(hash(i + seed) * (width + 40) + T * wd * (.7 + h * .6) + Math.sin(T * (.7 + h) + i * 1.7) * (8 + r * 2) - vx0 * par, width + 40) - 20, y = wrap(hash(i + seed + 503) * (height + 40) + T * sp * (.75 + h * .5) - vy0 * par, height + 40) - 20; g.globalAlpha = alpha * a * (.7 + .3 * h); g.drawImage(S, x - r, y - r, r * 2, r * 2); }
      g.globalAlpha = 1;
    } else if (type === 'fog') {
      // Banks of mist lying on the ground and drifting over it, a paler horizon, and a veil that leaves the hero and the HUD legible.
      // At night no daylight stands in it: it is dark blue and thin, and in the burnt lands it is smoke with the glow of the ground below.
      const N = window.DayNight?.nightMix || 0, burnt = /ember|forge/.test((window.Field?.zone ? window.WORLD_MAP?.zones[Field.zone - 1]?.theme : '') || ''), tint = (c, night) => c.map((v, i) => Math.round(v + (night[i] - v) * N * .86)), day = c => burnt ? c.map((v, i) => Math.round(v * [.86, .78, .72][i])) : c, dark = burnt ? [74, 52, 50] : [62, 80, 112], C = (c, al) => `rgba(${tint(day(c), dark).join()},${al * a})`, thin = 1 - N * .30;
      const horizon = g.createLinearGradient(0,0,0,height);
      horizon.addColorStop(0,C([166,181,191],.18*thin)); horizon.addColorStop(.65,C([184,193,199],.1*thin)); horizon.addColorStop(1,C([176,189,195],.035*thin));
      g.fillStyle=horizon; g.fillRect(0,0,width,height);
      for (const [part, of] of [[1 - N, day], [N, c => dark.map((v, i) => Math.round(v + (day(c)[i] - v) * .14))]]) if (part > .02) { haze(of([206, 214, 218]), 3, .40 * thin * part, 1500, 760, -T * 9, T * 1.5); haze(of([222, 228, 230]), 4, .30 * thin * part, 900, 430, -T * 17, -T * 2); }
      const veil=g.createRadialGradient(width*.5,height*.58,height*.12,width*.5,height*.58,Math.max(width,height)*.72);
      veil.addColorStop(0,C([206,215,217],0)); veil.addColorStop(1,C([185,195,199],.28*thin));
      g.fillStyle=veil;g.fillRect(0,0,width,height);
    } else if (type === 'wind' || type === 'sandstorm') {
      const sand=type==='sandstorm', variant=state.variant || 'leaves';
      g.fillStyle=sand?`rgba(155,116,62,${.17*a})`:`rgba(119,131,143,${.035*a})`;
      g.fillRect(0,0,width,height);
      const colors={leaves:['#af8237','#d7a649','#865b32','#8c9a3e'],ash:['#aaa49a','#d3c8b5','#6e6a68'],dust:['#d0aa71','#c39a60','#e6c593'],cloud:['#dce4e9','#acbecb','#eeeeee'],stardust:['#e8dcac','#a7c9d9','#fff4c8'],shards:['#9bdbdb','#c5edeb','#7fb9c5'],petals:['#e7a1b1','#f4c4ce','#d98caa'],snow:['#e9f5ff','#bfdbe9','#ffffff']};
      const palette=sand?colors.dust:(colors[variant]||colors.leaves), rgb=palette.map(hexRgb), flat=variant==='leaves'||variant==='petals';
      if (sand) { haze([214, 172, 108], 3, .44, 1500, 520, -T * 210, -T * 16); haze([236, 200, 140], 4, .30, 820, 300, -T * 330, -T * 24); }
      else haze(['ash', 'dust', 'cloud', 'snow'].includes(variant) ? rgb[0] : [236, 240, 236], 3, variant === 'cloud' ? .26 : .11, 1500, 420, -T * 120, -T * 8);
      if (sand) { const n = low ? 14 : Math.round(30 + a * 110); for (let b = 0; b < 3; b++) { for (let i = b; i < n; i += 3) { const h = (b + hash(i + 91)) / 3, v = 420 + h * 520, L = 12 + h * 30, x = wrap(hash(i + 19) * (width + 80) + T * v - vx0, width + 80) - 40, y = wrap(hash(i + 633) * height + Math.sin(T * 1.7 + i) * 14 + T * 26 - vy0, height); D.push(x, y, -L, -L * .08); } streaks(g, 'rgb(255,226,172)', 1.2 + b * .35, (.26 + b * .10) * a); } }
      else { const n = low ? 12 : Math.round(16 + a * (flat ? 30 : 46));
        for (let i = 0; i < n; i++) { const h = hash(i + 91), near = i % 6 === 0, v = (90 + h * 110) * (near ? 1.5 : 1), gust = Math.sin(T * .6 + i) * 30, x = wrap(hash(i + 19) * (width + 60) + T * v + gust - vx0 * (near ? 1.3 : 1), width + 60) - 30, y = wrap(hash(i + 633) * (height + 40) + Math.sin(T * (1.2 + h) + i) * (16 + h * 18) + T * 16 - vy0 * (near ? 1.3 : 1), height + 40) - 20, s = (flat ? 4.6 + h * 3.4 : 2.4 + h * 3) * (near ? 1.7 : 1);
          g.globalAlpha = (flat ? .95 : .75) * (near ? .8 : 1) * a;
          if (flat) leaf(g, x, y, s, T * (1.1 + h * 1.6) * (i % 2 ? 1 : -1) + i, Math.sin(T * (2.2 + h * 2.4) + i * 1.3), palette[i % palette.length], variant === 'petals');
          else if (variant === 'shards') { const f = Math.abs(Math.sin(T * 3 + i)); g.save(); g.translate(x, y); g.rotate(T * .9 + i); g.fillStyle = palette[i % 3]; g.beginPath(); g.moveTo(-s * 1.5, 0); g.lineTo(0, -s * .6 * f - .3); g.lineTo(s * 1.5, 0); g.lineTo(0, s * .6 * f + .3); g.fill(); g.restore(); if (f > .9) g.drawImage(speck([240, 255, 255]), x - 5, y - 5, 10, 10); }
          else { const tw = variant === 'stardust' ? .5 + .5 * Math.sin(T * 4 + i * 2) : 1; g.globalAlpha *= tw; g.drawImage(speck(rgb[i % 3]), x - s * 1.8, y - s * 1.3, s * 3.6, s * 2.6); if (variant === 'stardust') g.drawImage(speck([255, 252, 236]), x - s * .7, y - s * .7, s * 1.4, s * 1.4); } }
        // gusts: long faint strokes of air
        g.lineCap = 'round'; g.strokeStyle = '#ffffff'; g.lineWidth = 1.1; for (let i = 0; i < (low ? 0 : 5); i++) { const c = T * .42 + hash(i + 5), k = Math.floor(c), u = c - k, L = 150 + hash(i + 40) * 160, y = wrap(hash(k * 7 + i * 5.3) * height - vy0, height), x = wrap(hash(k * 3 + i * 9.1) * width - vx0, width) + u * 210; g.globalAlpha = Math.sin(u * Math.PI) * .13 * a; g.beginPath(); g.moveTo(x - L, y); g.bezierCurveTo(x - L * .6, y - 13, x - L * .3, y + 11, x, y - 3); g.stroke(); } }
      g.globalAlpha=1;
    }
    if(type==='thunderstorm') {
      // Deterministic brief flashes, tied to world time rather than random frames.
      const pulse=time%13.7;
      const flash= pulse<.12 ? 1-pulse/.12 : pulse>.22&&pulse<.32 ? (.32-pulse)/.1*.45 : 0;
      if(flash>0){g.fillStyle=`rgba(221,235,255,${.32*a*flash})`;g.fillRect(0,0,width,height);}
    }
    g.restore();
  }
  function draw(g,width,height,time,camera) {
    const x = camera?.x || 0, y = camera?.y || 0, dt = time-eye.at;
    // A gate, resize or long stall must not produce a giant motion-blur streak.
    const continuous = eye.at != null && dt > 0 && dt < .5 && Math.abs(x-eye.x) < width/2 && Math.abs(y-eye.y) < height/2;
    eye = { x, y, at: time, vx: continuous ? (x-eye.x)/dt : 0, vy: continuous ? (y-eye.y)/dt : 0 };
    paint(g,width,height,previous,1-fade,time,eye);
    paint(g,width,height,shown,fade,time,eye);
  }
  window.Weather = {sync,setZone,tick,draw,get state(){return shown;},get blend(){return fade;},season};
})();
