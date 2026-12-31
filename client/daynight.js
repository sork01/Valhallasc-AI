'use strict';
// One shared server clock for outdoor light. The scene tint is a single canvas fill;
// ground chunks, characters, loot, and combat effects are never repainted for time of day.
(() => {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const indoorThemes = new Set(['vault', 'orrery', 'arena', 'heartwood', 'deep']);
  const isOutdoor = z => !!z && !(z.players > 0 || z.copies > 0 || z.template != null || indoorThemes.has(z.theme));
  const clock = { hour: 12, speed: 0, at: 0, synced: false };
  let zone = null, outdoorBlend = 0, lastLabel = '', lastPaint = 0, glow = null, veil = null, veilG = null;
  const hour = () => (clock.hour + (performance.now() - clock.at) / 1000 * clock.speed) % 24;
  const phase = h => h < 5 || h >= 20 ? 'Night' : h < 7 ? 'Dawn' : h < 18 ? 'Day' : 'Dusk';
  const night = h => h < 5 ? 1 : h < 7 ? (7 - h) / 2 : h < 18 ? 0 : h < 20 ? (h - 18) / 2 : 1;
  const getNightMix = (allowIndoor = false) => clock.synced && (allowIndoor || isOutdoor(zone)) ? night(hour()) : 0;
  const warm = h => Math.max(0, 1 - Math.abs(h - 6) / 1.5, 1 - Math.abs(h - 18.5) / 1.5);
  // [shadow veil RGB, dusk/dawn warmth RGB, cool moonlight multiply RGB]
  const palette = theme => {
    if (theme === 'ember' || theme === 'emberwake' || theme === 'solar_crucible') return ['14,16,36', '235,105,49', '66,54,104'];
    if (theme === 'frost' || theme === 'frostwake' || theme === 'cairnspine') return ['10,22,56', '237,179,108', '52,86,164'];
    if (theme === 'fen' || theme === 'worldtree' || theme === 'tanglecrown' || theme === 'moonspore') return ['7,22,36', '208,145,84', '42,80,112'];
    if (theme === 'lapiserg') return ['16,14,48', '242,139,71', '68,60,152'];
    if (theme === 'yearwheel') return ['14,18,46', '242,161,93', '62,74,148'];
    if (theme === 'wyrd') return ['12,18,40', '224,140,86', '54,68,124'];
    return ['10,17,44', '246,157,98', '56,80,150'];
  };
  function sync(value) {
    if (!value || !Number.isFinite(value.hour) || !Number.isFinite(value.hoursPerSecond)) return;
    clock.hour = ((value.hour % 24) + 24) % 24;
    clock.speed = value.hoursPerSecond;
    clock.at = performance.now(); clock.synced = true;
  }
  function setZone(z) { zone = z; }
  function tick(dt) {
    const target = isOutdoor(zone) ? 1 : 0;
    outdoorBlend += (target - outdoorBlend) * clamp(dt / 1.2);
    if (!clock.synced || performance.now() - lastPaint < 500) return;
    lastPaint = performance.now();
    const h = hour(), label = `${isOutdoor(zone) ? (h < 6 || h >= 18 ? '☾' : '☀') : '⌂'} ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
    if (label === lastLabel) return;
    lastLabel = label;
    const el = document.getElementById('world-clock');
    if (el) { el.textContent = label; const title = `World time · ${phase(h)}${isOutdoor(zone) ? '' : ' · indoor light'} · one day every 20 minutes`; el.title = window.Locale?.translate(title) || title; }
  }
  // Emitter [dx, dy] from each object's ground origin (sx, sy) to its flame, bulb or crystal, measured on the lamps' pictures, and the colour of
  // its light where that is not firelight.
  const LIGHT_ANCHORS = {
    cairn_signal: [0, -286, 255, 196, 110], frostwake_signal: [0, -224, 130, 240, 232],
    lamp: [0, -122], brazier: [0, -60], torch: [0, -88], campfire: [0, -26], pearllamp: [0, -77, 150, 215, 230], cathedrallamp: [0, -90, 140, 235, 215], astrolamp: [0, -145, 130, 210, 255],
    sporelamp: [0, -82, 130, 240, 150], glasslamp: [0, -158, 255, 230, 160], moonobelisk: [0, -240, 130, 214, 244], astrolabe: [0, -196, 244, 218, 150], stormlamp: [0, -115, 130, 215, 245], confetti_lantern: [0, -117, 240, 180, 225], leaf_lantern: [0, -106, 236, 226, 130], heart_lamp: [0, -85, 255, 206, 110],
    frostwake_hearth: [0, -46], frostwake_lantern: [18, -128, 130, 226, 222], year_lantern: [0, -185, 255, 200, 226], eye_lamp: [0, -98, 110, 230, 230], elder_lantern: [0, -95, 200, 240, 130], pavilion_lantern: [0, -95, 255, 170, 205],
    rain_brazier: [0, -106, 110, 235, 205], seed_lamp: [0, -98, 255, 216, 110], astro_lamp: [0, -102, 130, 215, 255], bloom_lamp: [0, -97, 255, 176, 215], solar_brazier: [0, -100], solar_forge: [0, -115], pith_forge: [18, -200],
    amber_lantern: [0, -75, 255, 206, 110], solstice_lantern: [0, -95, 170, 215, 255], norn_lamp: [18, -92, 255, 184, 80], span_brazier: [0, -86, 120, 200, 255], keel_lamp: [22, -90, 120, 240, 225], null_lamp: [34, -112, 110, 225, 245],
    ew_lantern: [30, -112, 255, 144, 74], cf_lantern: [0, -98, 110, 235, 235], lamphouse: [0, -164, 190, 235, 160], aetherhouse: [0, -34], astralhouse: [0, -18], nacrehouse: [0, -36], nacreinn: [0, -24],
  };
  function lightAnchor(light) {
    if (light?.at) return light.at;      // a boss says itself where its lamp burns, and in what colour; its body is already lit by it, so little glow is laid over it (body, below)
    const k = light?.kind;
    if (!k) return [0, -46];
    const art = window.City?.art?.[k];
    if (art?.lightAnchor) return art.lightAnchor(light);
    if (LIGHT_ANCHORS[k]) return LIGHT_ANCHORS[k];
    if (k.includes('campfire')) return [0, -24];
    if (k.includes('brazier')) return [0, -68];
    if (k.includes('torch')) return [0, -88];
    if (k.includes('lamp') || k.includes('lantern')) return [0, -120];
    if (k.includes('cottage') || k.includes('inn') || k.includes('house') || k.includes('shop')) return [0, -36];
    return [0, -46];
  }
  function glowSprite() {
    if (glow) return glow;
    glow = document.createElement('canvas'); glow.width = glow.height = 128;
    const g = glow.getContext('2d'), grad = g.createRadialGradient(64, 64, 3, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,231,145,.65)'); grad.addColorStop(.35, 'rgba(255,173,72,.22)'); grad.addColorStop(1, 'rgba(255,173,72,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    return glow;
  }
  const HOMES = /(?<!lamp)house$|^chapel$|cottage|lodge|_mill$|watchhall/, hollow = [];
  function hole() { if (hollow[0]) return hollow[0]; const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'), G = q.createRadialGradient(64, 64, 4, 64, 64, 64); G.addColorStop(0, 'rgba(0,0,0,1)'); G.addColorStop(.5, 'rgba(0,0,0,.52)'); G.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = G; q.fillRect(0, 0, 128, 128); return hollow[0] = c; }
  // Light along part of a ring on the ground (a ward that is being held): soft puffs that overlap into one even glow, never a line, since it falls on figures too.
  function along(g, { x, y, rx, ry, f }, puff, alpha, r) {
    const n = Math.round(rx * 4.8 / (r * .5) * f); g.globalAlpha = alpha; for (let i = 0; i < n; i++) { const a = (i + .5) / n * f * 6.2832 - 1.5708; g.drawImage(puff, x + Math.cos(a) * rx - r, y + Math.sin(a) * ry - r * .6, 2 * r, 1.2 * r); }
    g.globalAlpha = 1;
  }
  function draw(g, width, height, lights, project, focus, bands = []) {
    const homes = (window.City?.glowing || []).splice(0);
    if (!clock.synced || outdoorBlend < .002) return;
    const h = hour(), n = night(h), w = warm(h), amount = window.Prefs?.night ?? 1;
    // Near a border you can cross, the neighbour's light and glow mix in by the same weight as the ground (.5 at the line), so the
    // light does not snap when the server moves you across.
    const sb = window.Field?.seamBlend, wN = sb ? sb.w : 0, [dark1, warm1, mul1] = palette(zone?.theme), [dark2, warm2, mul2] = sb ? palette(sb.theme) : [dark1, warm1, mul1];
    const mixRgb = (a, b) => a.split(',').map((v, i) => Math.round(+v + (+b.split(',')[i] - +v) * wN)).join(',');
    const darkColor = mixRgb(dark1, dark2), warmColor = mixRgb(warm1, warm2), mulColor = mixRgb(mul1, mul2);
    const nightDepth = n * outdoorBlend * amount;
    const lowGfx = !!window.Prefs?.lowGraphics;
    const visibleLights = [];
    if (!lowGfx && n > .01 && lights?.length) {
      for (const light of lights) {
        if (HOMES.test(light.kind)) continue;      // a house is lit through its windows
        const [ax, ay, r, gr, bl] = lightAnchor(light);
        const [bx, by] = project(light.x, light.y);
        const lx = bx + ax, ly = by + ay;
        const greatBeacon = light.kind === 'beacon' && light.great;
        const far = light.far || 1, cutRadius = greatBeacon ? 320 : 120 * far;
        const glowRadius = greatBeacon ? 240 : 64 * far;
        if (lx > -cutRadius - 20 && lx < width + cutRadius + 20 && ly > -cutRadius - 20 && ly < height + cutRadius + 20) {
          visibleLights.push({ hue: r === undefined ? null : [r, gr, bl], x: lx, y: ly, cutRadius, glowRadius, gx: bx, gy: by, pool: greatBeacon ? 380 : light.kind?.includes('campfire') ? 210 : 170 * far, under: ay < -40 ? .74 : 1, body: light.body ?? (light.at ? .34 : 1) });
          if (visibleLights.length >= 32) break;
        }
      }
    }
    g.save();
    const warmAlpha = .075 * w * outdoorBlend;
    if (warmAlpha > .002) { g.fillStyle = `rgba(${warmColor},${warmAlpha})`; g.fillRect(0, 0, width, height); }
    if (nightDepth > .002) {
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = `rgba(${mulColor},${(.56 * nightDepth).toFixed(4)})`;
      g.fillRect(0, 0, width, height);
      g.globalCompositeOperation = 'source-over';
    }
    if (lowGfx) {
      const darkAlpha = .44 * nightDepth;
      if (darkAlpha > .002) { g.fillStyle = `rgba(${darkColor},${darkAlpha.toFixed(4)})`; g.fillRect(0, 0, width, height); }
      g.restore(); return;
    }
    if (nightDepth > .002) {
      const vw = Math.max(1, Math.round(width * .5)), vh = Math.max(1, Math.round(height * .5));
      if (!veil) { veil = document.createElement('canvas'); veilG = veil.getContext('2d'); }
      if (veil.width !== vw || veil.height !== vh) { veil.width = vw; veil.height = vh; }
      const v = veilG;
      v.globalCompositeOperation = 'source-over';
      v.clearRect(0, 0, vw, vh);
      v.fillStyle = `rgba(${darkColor},${(.44 * nightDepth).toFixed(4)})`;
      v.fillRect(0, 0, vw, vh);
      const vig = v.createRadialGradient(vw * .5, vh * .5, Math.min(vw, vh) * .34, vw * .5, vh * .5, Math.hypot(vw, vh) * .56);
      vig.addColorStop(0, `rgba(${darkColor},0)`);
      vig.addColorStop(1, `rgba(${darkColor},${(.24 * nightDepth).toFixed(4)})`);
      v.fillStyle = vig; v.fillRect(0, 0, vw, vh);
      if (visibleLights.length || homes.length || bands.length || focus?.hero || focus?.target) {
        v.globalCompositeOperation = 'destination-out';
        const cut = (sx, sy, r, peak) => {
          const cx = sx * .5, cy = sy * .5, cr = r * .5;
          const gr = v.createRadialGradient(cx, cy, cr * .08, cx, cy, cr);
          gr.addColorStop(0, `rgba(0,0,0,${peak})`);
          gr.addColorStop(.5, `rgba(0,0,0,${peak * .52})`);
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          v.fillStyle = gr; v.beginPath(); v.arc(cx, cy, cr, 0, Math.PI * 2); v.fill();
        };
        const lightCut = .92 * Math.min(1, n * 1.15);
        const open = (x, y, rx, ry, a) => { v.globalAlpha = a; v.drawImage(hole(), (x - rx) * .5, (y - ry) * .5, rx, ry); };
        for (const { x, y, cutRadius, gx, gy, pool, under, body } of visibleLights) { open(x, y, cutRadius, cutRadius, lightCut * (body < .5 ? .72 : 1)); open(gx, gy, pool, pool * .5, lightCut * .8 * under); }      // round the flame, and the pool it throws on the ground, weaker under a raised fire: its own bowl or post is in the way
        for (const h of homes) { open(h.x, h.y, 64, 64, lightCut * .9 * h.k); open(h.gx, h.gy, 92, 46, lightCut * .7 * h.k); }
        v.globalAlpha = 1; for (const b of bands) { v.save(); v.scale(.5, .5); along(v, b, hole(), lightCut * (b.c ? .22 : .42), 92); v.restore(); }
        if (focus?.hero) cut(focus.hero[0], focus.hero[1] - 34, 195, .36);
        if (focus?.target) cut(focus.target[0], focus.target[1] - 24, 95, .36);
      }
      g.drawImage(veil, 0, 0, width, height);
    }
    // A zone's own night glow (fades in over its lower part; weight k when two zones mix).
    const nightGlow = (theme, k) => {
      if (n <= .2 || k < .01) return;
      if (theme === 'frostwake') {
        const q = Craft.puff([99, 245, 204]); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .13 * n * outdoorBlend * k;      // northern light on the snow: a glow without an edge
        g.drawImage(q, width * .02, -height * .34, width * 1.05, height * .78); g.drawImage(q, width * .42, -height * .22, width * .62, height * .5); g.restore();
      } else if (theme === 'ember' || theme === 'emberwake') {
        const gr = g.createLinearGradient(0, height * .6, 0, height);
        gr.addColorStop(0, 'rgba(255,107,44,0)'); gr.addColorStop(1, `rgba(255,107,44,${.11 * n * outdoorBlend * k})`);
        g.fillStyle = gr; g.fillRect(0, height * .6, width, height * .4);
      } else if (['fen', 'worldtree', 'moonspore'].includes(theme)) {
        g.fillStyle = `rgba(127,255,188,${.34 * n * outdoorBlend * k})`;
        for (let i = 0; i < 8; i++) g.fillRect((i * 179 + 43) % width, height * (.55 + (i % 4) * .09), 3, 3);
      }
    };
    nightGlow(zone?.theme, 1 - wN);
    if (sb) nightGlow(sb.theme, wN);
    // No sun or moon crosses the sky any more (they were hard to read); the time of day is the clock under the minimap.
    const glowAlpha = Math.max(0, n * outdoorBlend * (.58 + .27 * amount));
    if (glowAlpha > .01 && (visibleLights.length || homes.length || bands.length)) {
      const sprite = glowSprite();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = glowAlpha;
      for (const { x, y, glowRadius: r, gx, gy, pool, hue, under, body } of visibleLights) { const q = hue ? Craft.puff(hue) : sprite, k = hue ? .62 : 1; g.globalAlpha = glowAlpha * k * body; g.drawImage(q, x - r, y - r, 2 * r, 2 * r); g.globalAlpha = glowAlpha * .60 * k * under; g.drawImage(q, gx - pool, gy - pool * .5, 2 * pool, pool); }
      for (const h of homes) { g.globalAlpha = glowAlpha * .42 * h.k; g.drawImage(sprite, h.x - 44, h.y - 44, 88, 88); g.globalAlpha = glowAlpha * .48 * h.k; g.drawImage(sprite, h.gx - 92, h.gy - 46, 184, 92); }
      g.globalAlpha = 1; for (const b of bands) { along(g, b, Craft.puff(b.c || [255, 158, 62]), glowAlpha * (b.c ? .09 : .17), 62); along(g, b, Craft.puff(b.c || [255, 190, 96]), glowAlpha * .20, 20); }
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
  }
  window.DayNight = { sync, setZone, tick, draw, isOutdoor, get hour() { return hour(); }, get outdoorBlend() { return outdoorBlend; },
    getNightMix, get nightMix() { return getNightMix(); },
    get shadowOffset() { return isOutdoor(zone) && hour() >= 7 && hour() <= 18 ? (12 - hour()) * 1.4 : 0; } };
})();
