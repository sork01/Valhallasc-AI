'use strict';
// The opening cutscene (INTRO-*, docs/intro-cutscene.md): about a minute on the Grey Gull, the ship that lies at Greenmeadow's pier, sailing to land on
// a moving camera, while a narrator tells why the hero was summoned: Eldmarr, the first forge, the broken promise, the nine chains. It plays once for a
// brand-new character (the server sends `cutscene` ['intro']), skippable from an account's second character, and again from Settings > Replay intro.
// The ship, pier and skipper are the game's own drawing (meadowdock.js, City.drawNpc) on a custom camera in the game's 2:1 projection, so the last
// shot (the hero stepping onto the pier, zoom 1) is exactly the game's first view and the scene fades into the world without a cut. The sky tells
// the history: ember glow, sparks, nine chains, a fire ring over a mountain, the sea warming from blue to red. Narration is shown as subtitles and read
// with the owner's seven recorded ElevenLabs narration clips. The hero stands at the bow from the first frame (owner, 2026-11-13); the old magic finds
// them there, and the camera is one continuous move (a spline through `SHOTS`), opening and peaking in a close-up of the hero.
(() => {
  const CS = window.Cutscene, D = window.WORLD_MAP?.dock;
  if (!CS || !D) return;
  const { clamp, ease, lerp, rnd } = CS;
  const TW = 88, TH = 44;                          // the game's tile size in px (field.js)
  const DUR = 62, ARRIVE = 54.5;
  const SHIP = D.ship, LEN = SHIP.y1 - SHIP.y0, MID = (SHIP.y0 + SHIP.y1) / 2;
  let helmsman = null; const SKIPPER = (window.WORLD_MAP.npcs || []).find(n => n.id === 'dock_skipper');
  D.bollards ||= [SHIP.y0 + 1.6, SHIP.y1 - 1.4];
  const deckZ = u => 30 + 26 * (2 * u - 1) ** 4 - 16;   // the ship's deck height above the waterline at fraction u of its length (meadowdock.js)
  // The hero stands well forward: clear of the sail's near end on screen (the hero is painted over the scene, so the sail cannot cover them).
  const HERO_U = .12, PLANK_U = (SHIP.plank - SHIP.y0) / LEN, SKIPPER_U = .86;
  const bob = t => Math.sin(t * .9) * 1.6;              // the swell lifting the hull (meadowdock.js `ship`)

  // ---- the voyage -----------------------------------------------------------------------------------------------------------------------
  // Offsets of the ship from its mooring: it comes in from the south-west and slows to a stop alongside the pier.
  const shipAt = t => { const q = 1 - clamp(t / ARRIVE, 0, 1); return { dx: -22 * q * q, dy: 150 * Math.pow(q, 1.7) }; };

  // Camera keys: [time, zoom, across the ship (tiles), along the ship from its centre (tiles, negative towards the bow), height (px)]. The camera is
  // ONE continuous move: a Hermite spline through the keys (tangents from the neighbouring keys, zoom in log space), so it never stops at a key the way
  // a per-shot ease does. It opens tight on the hero at the bow, cranes back to show the ship under the burning sky, glides down the hull to the
  // skipper, lifts high for the failing chains, sweeps round the bow and pushes in hard on the hero as the magic finds them.
  const HERO_Y = (HERO_U - .5) * LEN, SKIP_Y = (SKIPPER_U - .5) * LEN;
  const SHOTS = [
    [0, 2.3, 0, HERO_Y, 62], [5, 1.7, .5, HERO_Y + .5, 56], [11, .5, -3, -6, 20], [17, .8, 2.6, 3, 30], [23, 1.75, .2, SKIP_Y, 58],
    [29, .6, -1.6, 0, 74], [36, 1.05, 1.6, -5.2, 30], [42, 1.6, .5, HERO_Y - .3, 52], [47.5, 2.6, 0, HERO_Y, 66], [50.5, 2.85, 0, HERO_Y, 68], [53, 1.5, .8, -1.5, 30],
  ].map(s => [s[0], Math.log(s[1]), s[2], s[3], s[4]]);
  const slope = (j, c) => j <= 0 || j >= SHOTS.length - 1 ? 0 : (SHOTS[j + 1][c] - SHOTS[j - 1][c]) / (SHOTS[j + 1][0] - SHOTS[j - 1][0]);
  function camera(t, cx, cy, still) {
    let i = 0; while (i < SHOTS.length - 2 && t > SHOTS[i + 1][0]) i++;
    const a = SHOTS[i], b = SHOTS[i + 1], d = b[0] - a[0], u = clamp((t - a[0]) / d, 0, 1), u2 = u * u, u3 = u2 * u;
    const at = c => (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * d * slope(i, c) + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * d * slope(i + 1, c);
    // A slow drift on top, like a camera on another boat riding the same swell (not with reduced motion).
    const sway = still ? 0 : 1 - ease((t - 53) / 3);
    let f = { k: Math.exp(at(1)), x: cx + at(2) + Math.sin(t * .23) * .22 * sway, y: cy + at(3) + Math.cos(t * .17) * .28 * sway, z: at(4) + Math.sin(t * .9 + 1) * 2.2 * sway };
    if (t > 53) {   // the last shot settles on the pier at the game's own zoom
      const e = ease((t - 53) / 6.5), last = { k: 1, x: D.start.x, y: D.start.y, z: 0 };
      f = { k: lerp(f.k, last.k, e), x: lerp(f.x, last.x, e), y: lerp(f.y, last.y, e), z: lerp(f.z, last.z, e) };
    }
    return f;
  }
  // Where the hero stands (world x, y and height in px) and what they do: at the bow looking ahead for the whole voyage, lifted a little by the
  // summoning light, then aft along the deck to the gangplank and down it to the pier start.
  // The hero's place on the ship's own frame (the ship's drift is not walking): the deck, then the gangplank down to the pier.
  const rel = t => {
    const aft = ease((t - 53.2) / 3), u = lerp(HERO_U, PLANK_U, aft), gang = ease((t - 56.2) / 2.8);
    return [lerp(SHIP.x, D.start.x, gang), lerp(SHIP.y0 + u * LEN, D.start.y, gang)];
  };
  // How fast the hero actually walks (tiles/s along the ground) and in which direction: from the path itself, so the legs follow the ground covered.
  // The walk eases in and out, and at either end the speed falls to nothing: there the hero stands (idle) instead of treading on the spot.
  const WALK_MIN = .35, EPS = .04;
  function stride(t) {
    const [x0, y0] = rel(t - EPS), [x1, y1] = rel(t + EPS), d = Math.hypot(x1 - x0, y1 - y0), speed = d / (2 * EPS);
    return { speed, dir: d > 1e-9 ? [(x1 - x0) / d, (y1 - y0) / d] : null };
  }
  function heroAt(t, ship) {
    const aft = ease((t - 53.2) / 3), u = lerp(HERO_U, PLANK_U, aft), gang = ease((t - 56.2) / 2.8);
    const lift = bump(t, 47.2, 48.8, 50.4, 52) * 9, swell = bob(t) * (1 - gang);
    const move = stride(t), walking = t > 53.2 && t < 59 && move.speed >= WALK_MIN && move.dir;
    // Facing: ahead for the voyage, then the way the walk goes (aft along the deck, then down the plank).
    const [pxn, pyn] = rel(56.2), plank = Math.hypot(D.start.x - pxn, D.start.y - pyn) || 1;
    const face = t < 53.2 ? [0, -1] : t < 56.2 ? [0, 1] : [(D.start.x - pxn) / plank, (D.start.y - pyn) / plank];
    return {
      x: lerp(ship.x, D.start.x, gang), y: lerp(ship.y0 + u * LEN, D.start.y, gang), z: lerp(deckZ(u) + 2, 7, gang) + swell + lift,
      walk: walking ? move.dir : null, speed: walking ? move.speed : 0, face: walking ? move.dir : face,
    };
  }
  function projector(w, h, f, fix) {
    const ox = (f.x - f.y) * TW / 2, oy = (f.x + f.y) * TH / 2;
    return (x, y, z = 0) => [((x - y) * TW / 2 - ox) * f.k + w / 2 + fix[0], ((x + y) * TH / 2 - oy) * f.k + h / 2 - (z - f.z) * f.k + fix[1]];
  }

  // ---- the story in the sky ------------------------------------------------------------------------------------------------------------
  const keyed = (t, pts) => { for (let i = 0; i < pts.length - 1; i++) if (t <= pts[i + 1][0]) return lerp(pts[i][1], pts[i + 1][1], ease((t - pts[i][0]) / (pts[i + 1][0] - pts[i][0]))); return pts[pts.length - 1][1]; };
  const bump = (t, a, b, c, d) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));
  const WARM = [[0, 0], [3, 0], [8, .35], [14, .55], [22, .5], [24, .6], [34, .62], [44, .5], [48, .12], [52, 0], [62, 0]];
  const SPARKS = [[0, .1], [10, .35], [24, .8], [34, .9], [44, .4], [50, .05], [62, 0]];
  const mixc = (a, b, v) => `rgb(${a.map((c, i) => Math.round(lerp(c, b[i], v))).join(',')})`;

  let planned = -1;
  const speedAt = t => { const a = shipAt(t - .1), b = shipAt(t + .1); return Math.hypot(b.dx - a.dx, b.dy - a.dy) / .2; };
  // The nine chains: when each is forged, how hot it runs, how long ago it snapped.
  const chainsAt = t => { const out = []; for (let i = 0; i < 9; i++) { const born = 14.5 + i * .35, dies = 26.5 + i * .9, a = ease((t - born) / 1.5); if (a > .01 && t < dies + 2.4) out.push({ i, a, heat: ease((t - (dies - 3.4)) / 3.2), fall: Math.max(0, t - dies) }); } return out; };

  // ---- the narration (English here, Swedish by hand in scripts/sv-translations.txt) --------------------------------------------------
  const LINES = [
    [1.0, 'Before the first harvest, a forge was lit beneath the roots of the world. Its keeper, Eldmarr the Ember-Lord, kept the great roots alive through the long winter.', 11.4],
    [12.5, 'The gods raised their hall upon his fire and promised him a seat at their table. They never gave it. They bound him in stone with nine chains.', 10.9],
    [24, 'But a fire cannot be chained forever. For a hundred years it has risen, and the roots that hold up the sky have begun to burn.', 9.4],
    [34.5, 'No god may raise a hand against him, for all are bound by oath. So the old magic reached beyond the edge of the world, for someone who owed it nothing.', 11.7],
    [46.8, 'And it found you.', 2],
    [51, 'You did not ask for this. But the Grey Gull is nearing land, and the world is waiting.', 6.7],
    [58, 'Welcome to Veyrheim, hero.', 3.5],
  ];

  // ---- the scene -------------------------------------------------------------------------------------------------------------------------
  CS.register('intro', {
    dur: DUR, captions: LINES, music: 'assets/music_intro.mp3?v=saga-1.15.4',
    narration: LINES.map((_, i) => `assets/intro-narration-${i + 1}.mp3`), noZoom: true, fadeIn: 1.2, fadeOut: 2.2,
    sounds: [[0, 'sea_bed'], [2.5, 'creak'], [9, 'creak'], [12, 'ember'], [19, 'creak'], [28, 'creak'], [46.8, 'chord'], [53, 'creak'], [57, 'thud']],
    shoes: () => false,
    draw(c) {
      const { g, w, h, el: t, hx, hy } = c;
      const off = shipAt(t), ship = { x: SHIP.x + off.dx, y0: SHIP.y0 + off.dy, y1: SHIP.y1 + off.dy };
      const f = camera(t, ship.x, MID + off.dy, c.still);
      // Near the end the projection is nudged so the pier start lands exactly on the hero's real screen position: the fade into the world is then seamless.
      const raw = projector(w, h, f, [0, 0]), at = raw(D.start.x, D.start.y, 0), e = ease((t - 53) / 6.5);
      const P = projector(w, h, f, [(hx - at[0]) * e, (hy - at[1]) * e]);
      const warm = keyed(t, WARM), V = window.Vision, S = { w, h, t, warm, forge: bump(t, 3, 6.5, 33, 37.5), erupt: bump(t, 20, 27, 33, 37), hall: bump(t, 12.2, 15.4, 32.5, 36), roots: bump(t, 23.6, 27, 36.5, 41), chains: chainsAt(t) };
      V?.prepare(t < 1.5 ? 12 : 6); if (Math.floor(t) !== planned) { planned = Math.floor(t); const views = []; for (let q = Math.max(t + 1, 38); q <= DUR; q += 2) { const o = shipAt(q); views.push(camera(q, SHIP.x + o.dx, MID + o.dy, c.still)); } Field.vistaSoon?.(w, h, views); }
      // The real sea and Greenmeadow's own shore, from this scene's camera. The firelight lies on the water as on everything else.
      const nx = (hx - at[0]) * e, ny = (hy - at[1]) * e, world = window.Field?.vista?.(g, w, h, f, nx, ny, t);
      if (world) g.restore(); else { g.fillStyle = 'hsl(200, 46%, 22%)'; g.fillRect(0, 0, w, h); }
      if (warm > .01) { g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = mixc([255, 255, 255], [226, 118, 96], Math.min(1, warm * 1.35)); g.fillRect(0, 0, w, h); g.restore(); }
      V?.wake(g, P, f, ship, t, speedAt(t));
      V?.far(g, S);
      const d2 = { ...D, ship: { ...SHIP, x: ship.x, y0: ship.y0, y1: ship.y1 } };
      if (t > 30) window.MeadowDock.pier(g, D, P, t);
      window.MeadowDock.ship(g, d2, P, t);
      if (off.dy < 1.2) window.MeadowDock.moor(g, d2, P);
      // Skipper Halvard at the steering oar, all the way.
      if (SKIPPER) {
        const [sx, sy] = P(ship.x + .2, ship.y0 + SKIPPER_U * LEN, deckZ(SKIPPER_U) + 3 + bob(t)), npc = helmsman ||= { ...SKIPPER, x: -999, y: -999, key: false, offers: [], buys: null, moving: false, fx: 0, fy: 1 };      // one and the same person from picture to picture
        window.NpcArt?.readyFor?.([npc]);
        g.save(); g.translate(sx, sy); g.scale(f.k, f.k); try { window.City?.drawNpc(g, npc, 0, 0, t, false, false); } catch { /* art still loading */ } g.restore();
      }
      // The hero on the deck from the first frame, and the summoning that finds them there.
      const H = heroAt(t, ship), [px, py] = P(H.x, H.y, H.z), [rx, ry] = P(H.x, H.y, deckZ(HERO_U) + 2 + bob(t));
      if (world && t > 40) { g.save(); g.scale(f.k, f.k); Field.vistaThings(g, world, t); g.restore(); }      // the trees and houses on the shore
      V?.summon(g, w, h, t, rx, ry, f.k, bump(t, 46.6, 48.4, 51, 52.8), ease((t - 46.6) / 2.2));
      V?.near(g, S, keyed(t, SPARKS));
      if (t > DUR - 2.3) V?.free();
      // A soft vignette for the film look; it lifts as the scene settles into the game's own view.
      const vig = .42 * (1 - e);
      if (vig > .01) { const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .38, w / 2, h / 2, Math.hypot(w, h) * .6); v.addColorStop(0, 'rgba(4,6,14,0)'); v.addColorStop(1, `rgba(4,6,14,${vig})`); g.fillStyle = v; g.fillRect(0, 0, w, h); }
      c.flash = c.still ? 0 : Math.max(0, 1 - Math.abs(t - 48.8) / .22) * .85;
      c.veil = 0;
      // The hero is painted over the finished scene, but the sail stands nearer the camera than anyone forward of the mast: the ship is drawn once
      // more, clipped to the sail's own outline (the same points as meadowdock.js `ship`), so the sail covers what it should.
      const over = G => {
        const um = .47, hz = 30 + 26 * (2 * um - 1) ** 4 + bob(t), sw = SHIP.beam / 2 * 1.35, sway = Math.sin(t * .7) * 3;
        G.beginPath();
        for (let i = 0; i <= 8; i++) { const [x, y] = P(ship.x - sw + 2 * sw * i / 8, ship.y0 + um * LEN, hz + 205); i ? G.lineTo(x, y) : G.moveTo(x, y); }
        for (let i = 8; i >= 0; i--) { const q = i / 8, belly = Math.sin(q * Math.PI) * 9, [x, y] = P(ship.x - sw + 2 * sw * q, ship.y0 + (um + .012) * LEN, hz + 70); G.lineTo(x + belly * .4 + sway, y + belly); }
        G.closePath(); G.clip(); window.MeadowDock.ship(G, d2, P, t);
      };
      return { abs: { x: px, y: py, k: f.k }, alpha: ease(t / 1.2), walk: H.walk, speed: H.speed, face: H.face, over };
    },
  });

  // For tests: the camera and the hero's place at any time of the scene.
  window.IntroScene = { heroU: HERO_U, camera: t => { const o = shipAt(t); return camera(t, SHIP.x + o.dx, MID + o.dy, true); }, heroAt: t => { const o = shipAt(t); return heroAt(t, { x: SHIP.x + o.dx, y0: SHIP.y0 + o.dy }); }, dur: DUR };

  // ---- Settings > Replay intro --------------------------------------------------------------------------------------------------------
  const button = document.getElementById('set-replay-intro');
  if (button) button.addEventListener('click', () => {
    if (!window.Online?.connected) return;
    document.getElementById('set-back')?.click();
    setTimeout(() => CS.play(['intro'], { skippable: true }), 250);
  });
})();
