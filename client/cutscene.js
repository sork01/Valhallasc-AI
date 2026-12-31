'use strict';
// Crossing cutscenes (CUTSCENE-*, docs/cutscenes.md). The first time a hero climbs up to Bifrost, comes down from it, dives into the sea or
// comes back up, the server sends {type:'cutscene', scenes:[...]} (world/cutscene.rs decides and remembers). This file plays them: a locked
// scene of about six seconds that covers the canvas, paints the real hero (the same drawing the world uses, with the lead shoes put on and
// taken off by the scene), rushes clouds, wind and bubbles past them, shows captions and plays synthesised sounds. Nothing here is sent to
// the server and nothing is played unless a `cutscene` packet arrives, so the file is inert until then. The hero is already at the arrival
// point; the world is hidden behind the scene and fades back in at the end.
(() => {
  const tr = s => window.Locale?.translate(s) || s;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  const lerp = (a, b, v) => a + (b - a) * v;
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const FADE_IN = .35, FADE_OUT = .6;
  let legPhase = 0;      // the walk cycle of a hero who walks in a scene: the game loop resets `hero.walk` between frames, so the scene keeps its own
  const RUN_SPEED = 5.2;   // tiles/s: the pace at which the game's walk cycle advances 11 per second (field.js `walk += dt * 11`)

  // ---- the four scenes -----------------------------------------------------------------------------------------------------------------
  // Each `draw(c)` paints the backdrop and returns the hero's pose {dx, dy, sx, sy, rot, shoes}; the last moment is the identity pose, so the
  // hero is exactly where the world has them when the scene fades out. c = { g, w, h, el, hx, hy, still }.
  const IDENT = { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0 };
  // Distance travelled when the speed profile v(el) is integrated (the scene is short; a fine fixed step is plenty).
  const travelled = (v, el) => { let s = 0; for (let t = 0; t < el; t += 1 / 40) s += v(t) / 40; return s; };

  // The painting is Crossing's (crossing.js): cumulus, the country from the air, the light under water. `open` is when the real place, which the game
  // has under the scene by then, starts to come up through the haze; the scene ends in it.
  const X = () => window.Crossing;
  const updraft = up => {
    const dur = up ? 6 : 5.6;
    const v = el => up
      ? (el < .9 ? ease(el / .9) : el < 3.7 ? 1 : el < 4.7 ? lerp(1, .06, ease((el - 3.7) / 1)) : .06)
      : (el < .6 ? .2 + ease(el / .6) * .8 : el < 3.6 ? 1 : el < 4.6 ? lerp(1, .5, ease((el - 3.6) / 1)) : .5 * (1 - ease((el - 4.6) / .4)));
    return {
      id: up ? 'sky_up' : 'sky_down', dur, art: 'sky', open: up ? 4.9 : 3.3,
      captions: up ? [[.2, 'The updraft catches you!'], [2.3, 'Faster and faster!'], [4.5, 'Bifrost Reach, high above the clouds.']]
        : [[.2, 'You let go of the sky.'], [2.4, 'The ground rushes up to meet you.'], [4.6, 'A soft landing.']],
      sounds: up ? [[0, 'rush_up']] : [[0, 'rush_down'], [4.55, 'thud']],
      shoes: () => false,
      draw(c) {
        const { g, w, h, el, hx, hy } = c, sp = v(el), s = travelled(v, el) * 620, A = X(); if (!A) return IDENT;
        if (up) {
          // Out of the haze, through the weather, and out on top of it: the sea of cloud drops away below and Bifrost's islands stand in the light.
          const out = ease((el - 3.2) / 1.5); A.air(g, w, h, ease(el / 4.6)); A.bow(g, w, h, out); A.isles(g, w, h, out, el);
          A.banks(g, w, h, s, sp, 1, 1 - ease((el - 3.1) / 1.1)); A.deck(g, w, h, lerp(-h * .55, h * .66, ease((el - 2.75) / 1.95)), el, ease((el - 2.75) / .5)); A.wind(g, w, h, s, sp, 1);
        } else {
          // Off the edge, into the deck, and through it: fields, a river and woods, nearer and nearer, until they are the ground itself.
          const near = clamp((el - 1.0) / 3.5, 0, 1), k = near * near * (.55 + .45 * near); A.air(g, w, h, 1 - ease(el / 2)); if (el > .85) A.country(g, w, h, hx, hy, k, 1 - ease((el - 1.1) / 2.2) * .94);
          if (el < 2.1) A.deck(g, w, h, lerp(h * .62, -h * 1.3, ease((el - .1) / 1.7)), el, 1 - ease((el - 1.0) / .9));
          const close = ease((el - 3.3) / 1.25); A.arrive(g, w, h, c.world, hx, hy, lerp(.42, 1, close * close * .4 + close * .6), ease((el - 3.3) / .7));
          A.banks(g, w, h, s, sp, -1, 1 - ease((el - 2.5) / 1.4)); A.banks(g, w, h, s, sp, -1, (1 - ease((el - 2.2) / 1.0)) * ease(el / .8), true); A.wind(g, w, h, s, sp, -1); A.dust(g, hx, hy + 2, el - 4.55);
        }
        if (up) { A.leaves(g, hx, hy, el, clamp(1 - Math.abs(el - .85) / 1.3, 0, 1)); A.banks(g, w, h, s, sp, 1, ease((el - .4) / .8) * (1 - ease((el - 3) / .9)), true); A.arrive(g, w, h, c.world, hx, hy, lerp(.72, 1, ease((el - 4.9) / .9)), ease((el - 4.9) / .7)); }
        // The flash when the climb breaks out of the cloud or the fall begins.
        c.flash = up ? clamp(1 - Math.abs(el - 3.35) / .5, 0, 1) * .42 : clamp(1 - el / .55, 0, 1) * .5;
        c.shake = c.still ? 0 : up ? (el > .8 && el < 3.6 ? 1.8 : 0) : (el < 3.8 ? 1.2 : clamp((4.9 - el) / .35, 0, 1) * 5 * (el > 4.55 ? 1 : 0));
        // The hero: stretched and tilted at speed, hovering, then settling back.
        if (up) {
          const lift = ease(el / .9) * (1 - ease((el - 4.2) / 1.3));
          return { dx: 0, dy: -34 * lift + Math.sin(el * 3) * 2 * lift, sx: 1 - .04 * lift, sy: 1 + .06 * lift, rot: Math.sin(el * 2.1) * .05 * lift, air: { kind: 'rise', k: lift } };
        }
        const fall = clamp(el / .5, 0, 1) * (1 - ease((el - 3.9) / .7));
        const squash = el > 4.55 ? Math.sin(clamp((el - 4.55) / .5, 0, 1) * Math.PI) * .10 : 0;
        return { dx: 0, dy: -38 * fall, sx: 1 - .035 * fall + squash, sy: 1 + .06 * fall - squash, rot: Math.sin(el * 2.6) * .07 * fall, air: { kind: 'fall', k: fall } };
      },
    };
  };

  const dive = {
    id: 'dive', dur: 6.5, art: 'sea', open: 4.75,
    captions: [[.35, 'Equipping lead shoes'], [2.1, 'You plunge into the sea!'], [3.5, 'Down, down, down...'], [5.55, 'You touch the seabed.']],
    sounds: [[.5, 'clank'], [1.85, 'splash'], [2.0, 'bubbles'], [5.6, 'thud']],
    shoes: el => el > .5,
    draw(c) {
      const { g, w, h, el, hx, hy } = c, A = X(), surfaceY = hy + 64, fall = el - 1.2, splashAt = 1.2 + Math.sqrt(2 * 64 / 560); if (!A) return IDENT;
      const depth = ease((el - 1.9) / 3.4), sink = ease((el - 1.9) / 2.6) * (h + 120), sy0 = surfaceY - sink, under = clamp((el - splashAt) / .5, 0, 1);      // sy0: the surface, once the camera follows the hero down
      A.water(g, w, h, depth, sy0); g.save(); g.beginPath(); g.rect(0, Math.max(0, sy0), w, h); g.clip(); A.far(g, w, h, h * .75 - sink * .62, depth, el); A.shafts(g, w, h, el, .85 * (1 - depth * .72), sy0); A.ceiling(g, w, sy0, el, 1 - depth * .5); A.snow(g, w, h, el, -sink, .4 + depth * .5); g.restore();
      if (sy0 > -30) {
        A.above(g, w, h, sy0, el); if (el < 2.1) { const drop = clamp(fall, 0, 1); A.plank(g, hx, hy + 5 + Math.max(0, fall) * 190 * drop, drop * .9); }
        A.line(g, w, h, sy0, el, el > splashAt ? 16 * Math.exp(-(el - splashAt) * 1.6) : 0); A.splash(g, hx, sy0, el - splashAt, 1.7);
      }
      A.bubbles(g, w, h, el, 46, under * (1 - ease((el - 5.4) / .4))); A.plume(g, hx, hy - 10, el - splashAt, 2.2, 90, 120, 210); A.plume(g, hx, hy - 60, el - 3, 2.6, 16, 18, 120);
      // The sea floor comes up out of the blue, and it is the real one.
      const land = ease((el - 4.75) / .9); A.arrive(g, w, h, c.world, hx, hy, lerp(.70, 1, land), ease((el - 4.75) / .55)); A.dust(g, hx, hy + 2, el - 5.6, '206,214,190');
      c.veil = el > splashAt ? .10 * (1 - ease((el - 4.8) / .6)) : 0;
      c.flash = clamp(1 - Math.abs(el - .5) / .12, 0, 1) * .25 + clamp(1 - Math.abs(el - splashAt) / .16, 0, 1) * .35;
      c.shake = c.still ? 0 : (el > splashAt && el < splashAt + .55 ? 6 * (1 - (el - splashAt) / .55) : 0) + (el > 5.6 && el < 5.95 ? 3.5 * (1 - (el - 5.6) / .35) : 0);
      // Hero: stands, drops with the plank, then sinks swaying, then stands on the sand.
      if (el < splashAt) return { dx: 0, dy: fall > 0 ? Math.min(64, 560 * fall * fall / 2) : 0, sx: 1, sy: 1, rot: fall > 0 ? .16 * clamp(fall / .5, 0, 1) : 0, air: { kind: 'fall', k: ease(fall / .3) } };
      const settle = ease((el - 5.2) / .6), sway = Math.sin(el * 1.8) * (1 - settle);
      const into = ease((el - splashAt) / .5);
      return { dx: sway * 10, dy: lerp(64, 30, into) * (1 - settle) + Math.sin(el * 2.3) * 4 * (1 - settle), sx: 1, sy: 1, rot: .16 * (1 - into) * (1 - settle) + sway * .09, air: { kind: 'sink', k: 1 - settle } };
    },
  };

  const surface = {
    id: 'surface', dur: 6.2, art: 'sea', open: 5.5,
    captions: [[.3, 'Removing lead shoes'], [2.0, 'You float up towards the light.'], [4.85, 'You break the surface!']],
    sounds: [[.4, 'clank'], [.9, 'bubbles'], [4.85, 'splash']],
    shoes: el => el < .6,
    draw(c) {
      const { g, w, h, el, hx, hy } = c, A = X(), rise = ease((el - 1.2) / 3.7), breachAt = 4.85, light = ease((el - 1.2) / 3.4); if (!A) return IDENT;
      const y = lerp(-140, hy + 22, ease((el - 3.7) / 1.15)), way = rise * h * 1.4;   // the surface comes down to meet the hero
      A.water(g, w, h, 1 - light, y); g.save(); g.beginPath(); g.rect(0, Math.max(0, y), w, h); g.clip(); A.far(g, w, h, way * .7, 1 - light, el); A.shafts(g, w, h, el, .25 + light * .7, y); A.ceiling(g, w, y, el, .3 + light * .7); A.snow(g, w, h, el, way, .8 - light * .4); g.restore();
      // The seabed sinks away behind a rising hero; the two shoes lie where they fell.
      const bedTop = hy - 34 + way; A.bed(g, w, h, bedTop, el);
      const fell = clamp((el - .55) / .5, 0, 1); if (fell > 0 && bedTop < h + 40) for (const side of [-1, 1]) A.boot(g, hx + side * (14 + fell * 34), lerp(hy - 6, bedTop + 44, ease(fell)), side * (.3 + fell * 1.1));
      if (el > 3.7 && y > -30) { A.above(g, w, h, y, el); A.line(g, w, h, y, el, el > breachAt ? 14 * Math.exp(-(el - breachAt) * 1.8) : 0); A.splash(g, hx, y, el - breachAt, 1.4); }
      A.bubbles(g, w, h, el, 46, clamp((el - .8) / .6, 0, 1) * (1 - ease((el - 5.0) / .5)), 1.5); A.plume(g, hx, hy - 6, el - .6, 1.6, 40, 60, 190); A.plume(g, hx, hy + 20, el - 1.6, 3.2, 60, 46, 60);
      A.arrive(g, w, h, c.world, hx, hy, 1, ease((el - 5.5) / .6));
      c.veil = .10 * (1 - ease((el - 4.4) / .6));
      c.flash = clamp(1 - Math.abs(el - breachAt) / .15, 0, 1) * .35;
      c.shake = c.still ? 0 : (el > breachAt && el < breachAt + .5 ? 5 * (1 - (el - breachAt) / .5) : 0);
      // Hero: stands with shoes, then floats up (the world scrolls down), then pops out of the surface and settles.
      const float = ease((el - 1.2) / .8) * (1 - ease((el - breachAt) / .9)), pop = el > breachAt ? Math.sin(clamp((el - breachAt) / .9, 0, 1) * Math.PI) * 26 : 0;
      return { dx: Math.sin(el * 1.7) * 9 * float, dy: -22 * float + Math.sin(el * 2.2) * 4 * float - pop, sx: 1, sy: 1, rot: Math.sin(el * 1.7) * .1 * float, air: { kind: 'swim', k: float } };
    },
  };

  const SCENES = { sky_up: updraft(true), sky_down: updraft(false), dive, surface };

  // ---- sounds (synthesised, through the game's effect bus so mute and volume apply) ---------------------------------------------------------
  const sound = (kind, delay) => { try { window.CutsceneAudio?.play(kind, delay); } catch { /* sound is a nicety */ } };

  // ---- the player ---------------------------------------------------------------------------------------------------------------------
  let queue = [], cur = null, curSkip = false, holdStart = null, lastFrame = 0, startAt = 0, box = null, caption = null, skipHint = null, lastCaption = -1, locked = false, shown = 0, shoeState = false, layer = null, view = null;
  // Browser shortcuts (reload, dev tools, zoom) still work; every game key is swallowed before any other handler sees it.
  // A scene the player may skip (the opening, from the second character on) is skipped by holding any key or a finger on it for a second.
  const blockKey = e => {
    if (e.ctrlKey || e.metaKey || /^F\d+$/.test(e.key || '')) return;
    if (curSkip) { if (e.type === 'keydown' && holdStart === null) holdStart = performance.now(); else if (e.type === 'keyup') holdStart = null; }
    e.preventDefault(); e.stopImmediatePropagation();
  };
  // Recorded narration uses the same audio context/effects bus as the scene.
  const hush = () => window.CutsceneAudio?.stopNarration();
  function lock(on) {
    if (on === locked) return; locked = on;
    for (const type of ['keydown', 'keyup', 'keypress']) (on ? addEventListener : removeEventListener)(type, blockKey, true);
    if (on) window.Field?.cutsceneBegin?.();
  }
  function build() {
    if (box) return box;
    const stage = document.getElementById('stage') || document.body;
    box = document.createElement('div'); box.id = 'cutscene'; box.className = 'cutscene'; box.hidden = true; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite');
    box.innerHTML = '<canvas class="cs-view"></canvas><i class="cs-bar cs-top"></i><i class="cs-bar cs-bottom"></i><p class="cs-caption"></p><p class="cs-skip" hidden></p>';
    box.addEventListener('pointerdown', () => { if (curSkip && holdStart === null) holdStart = performance.now(); });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) box.addEventListener(type, () => { holdStart = null; });
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'touchmove', 'wheel']) box.addEventListener(type, e => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
    stage.append(box); caption = box.querySelector('.cs-caption'); skipHint = box.querySelector('.cs-skip'); view = box.querySelector('.cs-view'); return box;
  }
  function begin(id, skippable) {
    hush();
    cur = SCENES[id]; curSkip = !!skippable; holdStart = null; lastFrame = performance.now(); startAt = performance.now(); lastCaption = -1; shown++;
    window.CutsceneAudio?.prepareNarration(cur.narration || []);
    window.CutsceneAudio?.setScore(cur.music || null);
    cur.fired = new Set(); build().hidden = false; box.dataset.scene = id; box.classList.add('on'); caption.textContent = ''; caption.classList.remove('on'); skipHint.hidden = true;
    // The zone change reaches the client before this packet, so the plain "Ascending into the sky" notice may already be up: the scene tells it instead.
    window.ZoneJourney?.clear?.();
    lock(true);
  }
  function finish() {
    cur = null; curSkip = false; holdStart = null; queue = []; lock(false); hush(); window.CutsceneAudio?.setScore(null);
    if (box) { box.classList.remove('on'); box.hidden = true; delete box.dataset.scene; if (caption) caption.textContent = ''; }
  }
  function next() { const e = queue.shift(); if (e) begin(e.id, e.skippable); else finish(); }

  // `opts.skippable` lets the player skip these scenes (the server says so for the opening cutscene of a second character).
  function play(scenes, opts) {
    legPhase = 0;
    const ids = (Array.isArray(scenes) ? scenes : []).filter(id => SCENES[id]);
    if (!ids.length) return;
    const idle = !cur; queue.push(...ids.map(id => ({ id, skippable: !!opts?.skippable })));
    if (idle) next();
  }
  // Further scenes (the opening, client/intro.js) join the table the same way the four crossings are written.
  const register = (id, scene) => { SCENES[id] = { id, ...scene }; };
  function reset() { finish(); }

  function draw(g, w, h, t, paintHero, hx, hy, hero, still) {
    if (!cur) return;
    let el = (performance.now() - startAt) / 1000;
    if (el >= cur.dur) { next(); if (!cur) return; el = (performance.now() - startAt) / 1000; }
    const now = performance.now(), dt = clamp((now - lastFrame) / 1000, 0, .1); lastFrame = now;
    // Holding a key or a finger on a skippable scene for a second ends it (and the rest of the queue).
    if (curSkip) {
      const held = holdStart === null ? 0 : (now - holdStart) / 1000;
      if (held >= 1) { finish(); return; }
      skipHint.hidden = el < 2.5; skipHint.textContent = tr(held > 0 ? 'Skipping...' : 'Hold a key or your finger to skip'); skipHint.style.setProperty('--skip', String(held));
    }
    const S = cur, c = { g, w, h, el, dt, hx, hy, world: S.open && el > S.open ? g.canvas : null, still: !!still, flash: 0, shake: 0 };
    // Captions and sounds fire once, in order.
    for (const [index, [at, text, hold]] of S.captions.entries()) if (el >= at && lastCaption < at) {
      lastCaption = at; caption.textContent = tr(text); caption.style.animationDuration = (hold || 2.6) + 's'; caption.classList.remove('on'); void caption.offsetWidth; caption.classList.add('on');
      if (S.narration?.[index]) window.CutsceneAudio?.narrate(S.narration[index], el - at);
    }
    S.sounds.forEach(([at, kind], i) => { if (el >= at && !S.fired.has(i)) { S.fired.add(i); sound(kind, 0); } });
    const fi = S.fadeIn ?? FADE_IN, fo = S.fadeOut ?? FADE_OUT, fadeIn = ease(el / fi), fadeOut = 1 - ease((el - (S.dur - fo)) / fo), cover = Math.min(fadeIn, fadeOut);
    // The backdrop is painted on its own layer (the helpers set the alpha themselves), so the fades only blend the scene with the world.
    layer ||= document.createElement('canvas');
    const fine = clamp(g.canvas.width / w, .5, 2), lw = Math.round(w * fine), lh = Math.round(h * fine);      // as sharp as the game itself
    if (layer.width !== lw || layer.height !== lh) { layer.width = lw; layer.height = lh; }
    const lg = layer.getContext('2d'); lg.setTransform(fine, 0, 0, fine, 0, 0); lg.globalAlpha = 1; lg.clearRect(0, 0, w, h);
    c.g = lg;
    if (S.art) window.Crossing?.work(el < .5 ? 12 : 6, S.art);
    const pose = S.draw(c) || IDENT;
    g.save(); g.globalAlpha = cover; g.drawImage(layer, 0, 0, w, h); g.restore();
    g.save();
    if (c.shake) g.translate((Math.random() - .5) * c.shake * 2, (Math.random() - .5) * c.shake * 2);
    const mounted = hero.mounted; hero.mounted = false;
    const hold = S.shoes(el), walk = hero.walk, moving = hero.moving, fx = hero.fx, fy = hero.fy;
    if (!pose.hidden) {
      // A close-up: the hero grows about their feet while the scene plays and settles back to life size for the fade-out. A scene that sets
      // `pose.abs` places the hero on its own camera instead (the opening), `pose.walk` makes them walk that way and `pose.face` turns a standing hero.
      const zoom = S.noZoom ? 1 : 1 + .5 * ease(el / .7) * (1 - ease((el - (S.dur - 1.0)) / .8));
      if (pose.abs) g.translate(pose.abs.x, pose.abs.y), g.scale(pose.abs.k, pose.abs.k);
      else g.translate(hx + (pose.dx || 0), hy + (pose.dy || 0)), g.scale(zoom * (pose.sx ?? 1), zoom * (pose.sy ?? 1)), g.translate(0, -45), g.rotate(pose.rot || 0), g.translate(0, 45);
      g.globalAlpha = pose.alpha ?? 1;
      if (pose.walk) { hero.moving = true; hero.fx = pose.walk[0]; hero.fy = pose.walk[1]; legPhase += dt * 11 * (pose.speed == null ? 1 : pose.speed / RUN_SPEED); hero.walk = legPhase; hero.striding = true; }
      else if (pose.abs) { hero.moving = false; if (pose.face) { hero.fx = pose.face[0]; hero.fy = pose.face[1]; } }
      hero.air = pose.air || null; shoeState = hold; try { paintHero(g, t); } finally { hero.air = null; hero.striding = false; hero.mounted = mounted; hero.walk = walk; hero.moving = moving; hero.fx = fx; hero.fy = fy; }
    } else hero.mounted = mounted;
    g.restore();
    // Scenery that stands in front of the hero (the opening's sail) is painted again over them.
    if (pose.over && !pose.hidden) { g.save(); try { pose.over(g); } finally { g.restore(); } }
    if (c.veil > 0) { g.save(); g.globalAlpha = c.veil * cover; g.fillStyle = '#1b6fb0'; g.fillRect(0, 0, w, h); g.restore(); }
    if (c.flash > 0 && !still) { g.save(); g.globalAlpha = clamp(c.flash, 0, 1) * cover; g.fillStyle = '#f4fcff'; g.fillRect(0, 0, w, h); g.restore(); }
    // The finished frame is shown on an opaque canvas inside the overlay, which covers the HUD pieces drawn as page elements.
    if (view) { if (view.width !== g.canvas.width || view.height !== g.canvas.height) { view.width = g.canvas.width; view.height = g.canvas.height; } view.getContext('2d').drawImage(g.canvas, 0, 0); }
  }
  window.Cutscene = {
    play, reset, draw, register, clamp, ease, lerp, rnd,
    get active() { return !!cur; },
    get alone() { return !!cur && cur.art && (performance.now() - startAt) / 1000 < cur.dur - .5; },      // the scene shows the hero; the place that comes up behind leaves them out
    get covers() { if (!cur) return false; const el = (performance.now() - startAt) / 1000; return el > (cur.fadeIn ?? FADE_IN) + .05 && el < Math.min(cur.dur - (cur.fadeOut ?? FADE_OUT), cur.open ?? 1e9) - .05; },      // nothing else is to be seen
    shoes() { return shoeState; },
    // For tests: what is playing and how far along it is.
    get state() { return cur ? { legs: legPhase, scene: cur.id, el: (performance.now() - startAt) / 1000, dur: cur.dur, queued: queue.map(e => e.id), played: shown, skippable: curSkip } : null; },
    scenes: Object.fromEntries(Object.entries(SCENES).map(([k, v]) => [k, v.dur])),
  };
})();
