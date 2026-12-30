'use strict';
// The mountains, painted beforehand by scripts/peaks/paint.js (a height field worn by water): three of each kind, fetched when one comes near.
(() => {
  const W = 840, H = 780, X = 420, Y = 560, files = new Map(), TOP = [[-9, 330], [0, 372], [14, 436]];      // TOP: where a volcano's crater is
  function file(name) { let f = files.get(name); if (f) return f.complete && f.naturalWidth ? f : null; files.set(name, f = new Image()); f.src = `assets/peaks/${name}.webp`; return null; }
  const v = o => Math.min(o.v || 0, 2);
  const make = kind => ({
    box: [W, H, X, Y], occludes: true, draw() {}, near(o) { file(kind + v(o)); if (kind === 'cone') file('cone' + v(o) + '_fire'); },
    live(g, o, sx, sy) { const f = file(kind + v(o)); if (f) g.drawImage(f, sx - X, sy - Y, W, H); },
    ...(kind === 'cone' ? { animate(g, o, sx, sy, t) {      // fire in the crater, and smoke that the wind takes
      const f = file('cone' + v(o) + '_fire'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches || window.Prefs?.lowGraphics; if (f) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = calm ? .05 : .06 + .05 * Math.sin(t * 1.7 + o.x) * Math.sin(t * 2.9 + o.y); g.drawImage(f, sx - X, sy - Y, W, H); g.restore(); window.Wilds?.shine?.({ glow: f, x: -X, y: -Y, w: W, h: H, plain: true }, sx, sy, 1, .72); }
      const [cx, cy] = TOP[v(o)], p = window.Craft?.puff([58, 52, 58]), q = window.Craft?.puff([150, 140, 142]); if (!p) return; const at = calm ? 0 : t; g.save(); for (let i = 0; i < 9; i++) { const u = ((at * .055 + i / 9 + o.x * .13) % 1 + 1) % 1, R = 34 + u * 120, x = sx + cx + Math.sin(i * 2.4 + u * 3) * (10 + u * 26) + u * u * 130, y = sy - cy - u * 250; g.globalAlpha = .50 * Math.min(1, u * 7) * (1 - u) ** 1.3; g.drawImage(p, x - R, y - R * .8, R * 2, R * 1.6); g.globalAlpha *= .5; g.drawImage(q, x - R * .95, y - R * .95, R * 1.4, R * 1.1); } g.restore();
    } } : {}),
  });
  window.Peaks = { file }; if (window.City) { City.art.crag_peak = make('crag'); City.art.rime_peak = make('rime'); City.art.ew_cone = make('cone'); City.art.frostwake_peak = make('horn'); }
})();
