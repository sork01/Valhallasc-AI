'use strict';
// Independent equipment, composited once per pose and cached. Camera depth
// puts a staff behind the gripping hand and robes behind hair in every facing.
(() => {
  const HAIR = ['#ac78c4', '#d8c89b', '#723b2b', '#42364e', '#bc685c', '#689bb1'];
  const SKIN = ['#ffceb0', '#f0c8a6', '#bd825d', '#875640'];
  const ARMOR = { none: { name: 'Simple cloth', defense: 0 }, apprentice: { name: 'Apprentice robes', defense: 2 }, runic: { name: 'Runic vestments', defense: 5 } };
  const WEAPON = { none: { name: 'Empty hands', attack: 0 }, ash: { name: 'Ash staff', attack: 4 }, crystal: { name: 'Crystal staff', attack: 9 } };
  // Figures are painted over when shown (figures.js); a page without that file shows the plain picture.
  const paint = (g, ...a) => window.Figures ? window.Figures.draw(g, ...a) : g.drawImage(...a);
  const sources = new Map();
  const forgeReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  // ---- Loading ------------------------------------------------------------------------------------------------
  // Decoding an atlas is main-thread work, so it is cut into slices of about SLICE_MS that yield to the page, and a
  // load is either foreground (your own character: starts at once) or background (everyone else: one at a time, and
  // only while no foreground load is running, so other players' art never delays yours).
  const SLICE_MS = 6;
  const yielders = [], channel = new MessageChannel();
  channel.port1.onmessage = () => yielders.shift()?.();
  const yieldMain = () => new Promise(resolve => { yielders.push(resolve); channel.port2.postMessage(0); });
  let foreground = 0, backgroundChain = Promise.resolve();
  const foregroundIdle = [];
  const leaveForeground = () => { if (--foreground === 0) for (const wake of foregroundIdle.splice(0)) wake(); };
  const whenForegroundIdle = () => foreground === 0 ? Promise.resolve() : new Promise(resolve => foregroundIdle.push(resolve));
  // A background job parked here must wake when it is promoted: promote() adds the job itself to the foreground count,
  // so waiting for that count to reach zero would wait for the job itself (a permanent stall).
  const whenIdleOrPromoted = job => new Promise(resolve => { job.wake = resolve; whenForegroundIdle().then(resolve); });
  // `work(slicer)` does the decoding. A background job can be promoted when your own character needs the same art.
  // Other players' sheets are 60 MB apiece while they are taken apart: not on top of a new place being painted.
  const placePainted = async () => { for (let n = 0; n < 60 && window.Field?.arriving; n++) await new Promise(r => setTimeout(r, 150)); };
  function createJob(background, work) {
    const job = { background, started: false };
    let slicedAt = performance.now();
    job.slicer = {
      due: () => performance.now() - slicedAt > SLICE_MS,
      yield: async () => { await yieldMain(); if (job.background) await whenIdleOrPromoted(job); slicedAt = performance.now(); },
    };
    job.promise = new Promise((resolve, reject) => {
      job.start = () => {
        if (job.started) return;
        job.started = true; slicedAt = performance.now();
        if (!job.background) foreground++;
        work(job.slicer, job).then(resolve, reject).finally(() => { if (!job.background) leaveForeground(); });
      };
    });
    // Your own character's art (a foreground load) keeps the loading screen up until it is decoded; other players' art loads quietly in the background.
    if (!background) { const release = window.LoadGate?.hold?.('sprite job'); if (release) job.promise.then(release, release); }
    if (background) backgroundChain = backgroundChain.then(whenForegroundIdle).then(placePainted).then(() => { job.start(); return job.promise.catch(() => {}); });
    else job.start();
    return job;
  }
  function promote(job) {
    if (!job.background) return;
    job.background = false;
    if (job.wake) { const wake = job.wake; job.wake = null; wake(); }
    if (job.started) foreground++; else job.start();
  }
  const bitmap = async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Character sprite art could not be loaded: ' + url);
    return createImageBitmap(await response.blob());
  };
  // Scratch canvases: a frame is copied out one rectangle at a time, so no full-atlas readback ever happens.
  const scratch = {};
  const reader = (name, w, h) => {
    const c = scratch[name] || (scratch[name] = document.createElement('canvas'));
    if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
    const g = c.ctx || (c.ctx = c.getContext('2d', { willReadFrequently: true }));
    g.globalCompositeOperation = 'copy';
    if (WEBKIT) return wholeReader(c, g);
    return (image, sx, sy, sw, sh) => { g.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh); return g.getImageData(0, 0, sw, sh).data; };
  };
  // Safari and every iOS browser (WebKit) ignore willReadFrequently: the canvas stays on the GPU and each of the ~10,000
  // small readbacks of a class stalls the pipeline, so "Calling the Priest..." never ended on an iPhone. There the atlas is
  // read back once (about 33 MB, kept only while its part is cut up) and each frame is copied out of that array.
  const WEBKIT = navigator.vendor === 'Apple Computer, Inc.';
  function wholeReader(c, g) {
    let source = null, data = null, iw = 0;
    return (image, sx, sy, sw, sh) => {
      if (source !== image) {
        iw = image.width; const ih = image.height;
        if (c.width < iw || c.height < ih) { c.width = Math.max(c.width, iw); c.height = Math.max(c.height, ih); }
        g.clearRect(0, 0, iw, ih); g.drawImage(image, 0, 0); data = g.getImageData(0, 0, iw, ih).data; source = image;
      }
      const out = new Uint8ClampedArray(sw * sh * 4);
      for (let y = 0; y < sh; y++) { const from = ((sy + y) * iw + sx) * 4; out.set(data.subarray(from, from + sw * 4), y * sw * 4); }
      return out;
    };
  }
  // Slow path for a set without a bounds sidecar (scripts/sprite_bounds.py): find the opaque box of one cell.
  function scanBounds(pixels, fw, fh) {
    const alpha = new Uint32Array(pixels.buffer, pixels.byteOffset, fw * fh);
    let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      if (alpha[y * fw + x] >>> 24 === 0) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return x1 < 0 ? [0, 0, 0, 0] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
  }
  const bytesOf = text => { const raw = atob(text), out = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i); return out; };
  const loadImages = files => Promise.all([bitmap('assets/' + files.png), bitmap('assets/' + files.depth)]);
  const RACE_APPEARANCE = {
    mothkin: { skin: ['#776183', '#676b92', '#906d93', '#54526e'], portraitAbove: 39, body: 'mothkin', over: 'wings', fall: 'mothkin' },
    tidekin: { skin: ['#559d86', '#448c91', '#82ad8d', '#426c70'], portraitAbove: 29, body: 'tidekin', over: 'tail', fall: 'mothkin', tucked: true },
    // `fit`: the body is not on the Human rig, so each worn picture is moved onto it (fitGear). `scale` is only for the
    // attachment figure shown until that body has loaded.
    gnome: { scale: [.76, .67], portraitAbove: 29, body: 'gnome', fall: 'human', fit: true },
  };
  // Humans have their own drawn body and fall too, but none of the racial trait art: kept out of RACE_APPEARANCE so that
  // `loadTraits` never asks for it. A look without a race is Human.
  const HUMAN_APPEARANCE = { body: 'human', fall: 'human' };
  const raceArt = race => !race || race === 'human' ? HUMAN_APPEARANCE : RACE_APPEARANCE[race];
  const NORMAL_BODY_SCALE = [1, 1];
  const RACIAL_ART = Object.keys(RACE_APPEARANCE);
  const TRAIT_CELL = 48, TRAIT_X = 24, TRAIT_Y = 36;
  const TRAIT_REACH = Math.ceil(Math.hypot(TRAIT_X, TRAIT_Y));
  const traitAtlases = new Map();
  function loadTraits(race) {
    if (!traitAtlases.has(race)) traitAtlases.set(race, bitmap('assets/' + race + '.png').then(image => {
      try {
        const read = reader('race', TRAIT_CELL, TRAIT_CELL);
        return Array.from({ length: 8 }, (_, dir) => [0, 1].map(layer =>
          read(image, dir * TRAIT_CELL, layer * TRAIT_CELL, TRAIT_CELL, TRAIT_CELL)));
      } finally { image.close(); }
    }).catch(error => { traitAtlases.delete(race); console.warn(error.message); }));
    return traitAtlases.get(race);
  }
  function paintTraits(pixels, depth, fw, fh, pose, art, skin, showFeatures) {
    const [cx, cy, rx, ry] = pose, [features, markings] = art;
    const headX = Math.floor(cx), headY = Math.floor(cy);
    const headDepth = Math.min(65534, depth[headY * fw + headX] ?? 65534);
    for (let y = Math.max(0, headY - TRAIT_REACH); y < Math.min(fh, headY + TRAIT_REACH + 1); y++) {
      for (let x = Math.max(0, headX - TRAIT_REACH); x < Math.min(fw, headX + TRAIT_REACH + 1); x++) {
        const dx = x + .5 - cx, dy = y + .5 - cy;
        const u = Math.floor(TRAIT_X + dx * rx + dy * ry);
        const v = Math.floor(TRAIT_Y - dx * ry + dy * rx);
        if (u < 0 || v < 0 || u >= TRAIT_CELL || v >= TRAIT_CELL) continue;
        const src = (v * TRAIT_CELL + u) * 4, dst = y * fw + x, k = dst * 4;
        // Fins and antennae sit behind the body silhouette. Markings only cover exposed skin.
        if (showFeatures && features[src + 3] && !pixels[k + 3]) {
          pixels.set(features.subarray(src, src + 4), k);
          depth[dst] = headDepth;
        } else if (markings[src + 3] && pixels[k + 3] &&
          skin.has(pixels[k] * 65536 + pixels[k + 1] * 256 + pixels[k + 2])) {
          pixels.set(markings.subarray(src, src + 4), k);
        }
      }
    }
  }
  // Saved head layers have two drawings per pose: the front (stored for S) and the back (stored for N); the side rows only repeat one of them.
  // A turned head therefore gets a real turn here: the two drawings are wrapped round the head's own axis (HELM-DIRECTIONS-PROPER, 2026-11-13).
  //  - Each row of the hat has a radius about the head axis; inside it the drawing is a shell, and the screen shows the half-turn of it that
  //    faces the camera: part of the front drawing and part of the back one, shifted by the head's yaw.
  //  - Where the near shell is open (a face opening) the far shell shows, pushed behind the head in depth.
  //  - What rises above the smooth outline of the shell (ears, a feather, horns) is a part STANDING on the head, drawn once: it keeps its
  //    place across the head, foreshortened by the yaw, and the one on the far side goes behind the shell.
  // `pose` rows are [head x, head y, right-axis x, right-axis y, front, side] (scripts/headgear_poses.py).
  // The back drawing's half of the near shell sits a little towards the camera, so a turned hood covers the hair behind the face as it does from
  // behind; the front drawing's half keeps its own depth, so the face and fringe show exactly as they do from the front.
  const HEAD_NEAR = 8 * 64, HEAD_FAR = 40 * 64, QUARTER = Math.PI / 2;
  const wrapTurn = a => { while (a > 2) a -= 4; while (a <= -2) a += 4; return a; };
  function headView(frame, pose) {
    const [cx, cy, rx, ry] = pose;
    return {
      frame, has: !!(frame && frame.w && frame.h),
      local: (x, y) => [(x - cx) * rx + (y - cy) * ry, (x - cx) * ry - (y - cy) * rx],
      at(u, v) {      // index of the drawing's pixel at head coordinates (u right on screen, v up), or -1
        const ix = Math.floor(cx + rx * u + ry * v) - frame.x, iy = Math.floor(cy + ry * u - rx * v) - frame.y;
        if (ix < 0 || iy < 0 || ix >= frame.w || iy >= frame.h) return -1;
        const k = iy * frame.w + ix; return frame.pixels[k * 4 + 3] ? k : -1;
      },
    };
  }
  function turnHead(frame, pose, front, frontPose, back, backPose, fw, fh) {
    if (!pose || !frontPose || !backPose) return frame;
    const q = Math.atan2(pose[5], pose[4]) / QUARTER;      // quarter turns: 0 faces the camera, -1 faces screen left, +1 right, 2 away
    if (Math.abs(q) < .2 || Math.abs(q) > 1.8) return frame;
    const F = headView(front, frontPose), B = headView(back, backPose), T = headView(frame, pose);
    if (!F.has || !B.has) return frame;
    // Standing parts: per column of a drawing, whatever rises above the outline's running minimum from the head axis outwards.
    const standing = V => { const f = V.frame, tops = new Map(), mask = new Uint8Array(f.w * f.h), col = [], row = [];
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const k = y * f.w + x; if (!f.pixels[k * 4 + 3]) continue;
        const [u, v] = V.local(f.x + x + .5, f.y + y + .5), c = Math.round(u); col[k] = c; row[k] = v; if (!(tops.get(c) >= v)) tops.set(c, v); }
      const limit = new Map(), edge = Math.max(0, ...[...tops.keys()].map(Math.abs));
      for (const side of [1, -1]) { let cur = tops.get(0) ?? Infinity; for (let c = 0; c <= edge; c++) { const t = tops.get(side * c); if (t !== undefined) cur = Math.min(cur, t); limit.set(side * c, cur); } }
      for (let k = 0; k < mask.length; k++) if (f.pixels[k * 4 + 3] && row[k] > limit.get(col[k]) + 1.5) mask[k] = 1;
      V.stand = mask; };
    standing(F); standing(B);
    // Row extents of the shell in head coordinates h (positive = the hero's left = screen right in the front drawing; the back one is mirrored).
    const rows = new Map(); let vmin = Infinity, vmax = -Infinity, reach = 0, dark = null, darkL = Infinity;
    const scan = (V, sign, isFront) => { const f = V.frame; for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      const k = y * f.w + x; if (!f.pixels[k * 4 + 3]) continue;
      const [u, v0] = V.local(f.x + x + .5, f.y + y + .5), v = Math.round(v0), h = sign * u;
      if (v < vmin) vmin = v; if (v > vmax) vmax = v; if (Math.abs(h) > reach) reach = Math.abs(h);
      if (isFront) { const L = f.pixels[k * 4] * 3 + f.pixels[k * 4 + 1] * 6 + f.pixels[k * 4 + 2]; if (L < darkL) { darkL = L; dark = [f.pixels[k * 4], f.pixels[k * 4 + 1], f.pixels[k * 4 + 2], 255]; } }
      if (V.stand[k]) continue;
      let r = rows.get(v); if (!r) rows.set(v, r = { lo: Infinity, hi: -Infinity });
      if (h < r.lo) r.lo = h; if (h > r.hi) r.hi = h;
    } };
    scan(F, 1, true); scan(B, -1, false);
    if (!rows.size) return frame;
    // A row's shell radius is its reach from the head axis; rows with standing parts only borrow the nearest shell row's.
    let widest = 0; for (const r of rows.values()) widest = Math.max(widest, Math.max(-r.lo, r.hi));
    if (widest < 2) return frame;
    const radius = v => {
      for (let d = 0; d <= vmax - vmin; d++) for (const vv of d ? [v - d, v + d] : [v]) { const r = rows.get(vv); if (r) { const R = Math.max(-r.lo, r.hi); if (R >= 1.5) return R; } }
      return widest;
    };
    const R = new Map(); for (let v = vmin - 1; v <= vmax + 1; v++) R.set(v, radius(v));
    // Output raster: everything can land within `reach` of the head axis.
    const span = Math.ceil(reach) + 2, corners = [[-span, vmin - 2], [span, vmin - 2], [-span, vmax + 2], [span, vmax + 2]].map(([u, v]) => [pose[0] + pose[2] * u + pose[3] * v, pose[1] + pose[3] * u - pose[2] * v]);
    const x0 = Math.max(1, Math.floor(Math.min(...corners.map(c => c[0])))), y0 = Math.max(1, Math.floor(Math.min(...corners.map(c => c[1]))));
    const x1 = Math.min(fw - 1, Math.ceil(Math.max(...corners.map(c => c[0])))), y1 = Math.min(fh - 1, Math.ceil(Math.max(...corners.map(c => c[1]))));
    const w = x1 - x0, h = y1 - y0; if (w <= 0 || h <= 0) return frame;
    const pixels = new Uint8ClampedArray(w * h * 4), z = new Uint16Array(w * h).fill(65535), shell = new Uint8Array(w * h);
    const put = (t, V, k, depth, kind) => { if (depth >= z[t]) return; pixels.set(V.frame.pixels.subarray(k * 4, k * 4 + 4), t * 4); z[t] = Math.max(0, Math.min(65534, depth)); shell[t] = kind; };
    // The shell at surface angle `a` (quarter turns from the face) on row v: the front drawing covers -1..1, the back one the rest. Sampling
    // stops one pixel short of each drawing's side outline, so no outline lands where the two meet.
    // Past the profile (|q| > 1.25) the front drawing shows only the face opening's rim beyond the visible half, so it is never used there.
    // The sliver instead folds the back drawing's outer half over itself (a -> 2 sign(a) - a), which meets the back drawing at a = +-1.
    // The threshold sits in the empty gap between the side poses (|q| <= 1.13) and the back-quarter poses (|q| >= 1.37), so no animation frame switches.
    const backTurn = Math.abs(q) > 1.25;
    const surface = (a, v, Rv) => {
      const inner = Math.max(1, Rv - 1);
      if (Math.abs(a) <= 1 && !backTurn) { const k = F.at(a * inner, v); return k < 0 || F.stand[k] ? null : [F, k]; }
      if (Math.abs(a) <= 1) a = (a >= 0 ? 2 : -2) - a;
      const k = B.at((a > 0 ? a - 2 : a + 2) * inner, v); return k < 0 || B.stand[k] ? null : [B, k];
    };
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
      const [u, v0] = T.local(x0 + dx + .5, y0 + dy + .5), v = Math.round(v0), Rv = R.get(v); if (Rv === undefined) continue;
      const s = u / Rv; if (Math.abs(s) > 1) continue;
      const t = dy * w + dx, near = surface(wrapTurn(s - q), v0, Rv);
      if (near) { put(t, near[0], near[1], near[0].frame.z[near[1]] - (near[0] === B ? HEAD_NEAR : 0), 1); continue; }
      const far = surface(wrapTurn((s < 0 ? -2 - s : 2 - s) - q), v0, Rv);
      if (far) put(t, far[0], far[1], far[0].frame.z[far[1]] + HEAD_FAR, 2);
    }
    // Standing parts, from the drawing that shows them from this side of the head.
    {
      const V = Math.abs(q) <= 1 ? F : B, sign = V === F ? 1 : -1, f = V.frame, sin = Math.sin(q * QUARTER);
      let cos = Math.cos(q * QUARTER); if (Math.abs(cos) < .5) cos = cos < 0 ? -.5 : .5;
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
        const k = y * f.w + x; if (!V.stand[k]) continue;
        const [u, v0] = V.local(f.x + x + .5, f.y + y + .5), hh = sign * u, uo = hh * cos, depth = f.z[k] + hh * sin * 64;
        for (const du of Math.abs(cos) > .8 ? [0] : [-.4, .4]) {
          const px = Math.floor(pose[0] + pose[2] * (uo + du) + pose[3] * v0) - x0, py = Math.floor(pose[1] + pose[3] * (uo + du) - pose[2] * v0) - y0;
          if (px >= 0 && py >= 0 && px < w && py < h) put(py * w + px, V, k, depth, 3);
        }
      }
    }
    // The shell's new side edges get the drawing's own outline colour.
    if (dark) for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
      const t = dy * w + dx; if (shell[t] !== 1) continue;
      if ((dx === 0 || !pixels[(t - 1) * 4 + 3]) || (dx === w - 1 || !pixels[(t + 1) * 4 + 3])) {
        const [u] = T.local(x0 + dx + .5, y0 + dy + .5), Rv = R.get(Math.round(T.local(x0 + dx + .5, y0 + dy + .5)[1]));
        if (Rv && Math.abs(u) > Rv - 1.6) pixels.set(dark, t * 4);
      }
    }
    return { x: x0, y: y0, w, h, pixels, z };
  }
  // Retain only occupied rectangles. `bounds` (4 bytes per frame, the sidecar's) tells which rectangle to copy.
  async function decodePart(meta, bounds, images, slicer, part) {
    const [fw, fh] = meta.frame, [color, depth] = images;
    const readColor = reader('color', fw, fh), readDepth = reader('depth', fw, fh);
    const frames = {};
    let n = 0;
    try {
      for (const [clip, C] of Object.entries(meta.clips)) for (let dir = 0; dir < 8; dir++) for (let i = 0; i < C.n; i++, n++) {
        const bx = i * fw, by = (C.row0 + dir) * fh;
        let box = bounds ? [bounds[n * 4], bounds[n * 4 + 1], bounds[n * 4 + 2], bounds[n * 4 + 3]] : scanBounds(readColor(color, bx, by, fw, fh), fw, fh);
        const [x, y, width, height] = box;
        let pixels, z;
        if (!width || !height) { pixels = new Uint8ClampedArray(0); z = new Uint16Array(0); box = [fw, fh, 0, 0]; }
        else {
          pixels = readColor(color, bx + x, by + y, width, height);
          const d = readDepth(depth, bx + x, by + y, width, height);
          z = new Uint16Array(width * height);
          for (let k = 0; k < z.length; k++) z[k] = d[k * 4] * 256 + d[k * 4 + 1];
          window.giveBack?.(d);
        }
        const key = `${clip}/${dir}/${i}`, frame = { x: box[0], y: box[1], w: box[2], h: box[3], pixels, z };
        frames[key] = frame;
        if (slicer.due()) await slicer.yield();
      }
    } finally { color.close(); depth.close(); }
    // Head layers: every turned pose is rebuilt from that pose's own front (S) and back (N) drawings.
    if (part?.startsWith('head_') && meta.headFrames) {
      const P = meta.headFrames, turned = {};
      for (const key of Object.keys(frames)) {
        const [clip, , i] = key.split('/'), fk = `${clip}/0/${i}`, bk = `${clip}/4/${i}`;
        turned[key] = turnHead(frames[key], P[key], frames[fk], P[fk], frames[bk], P[bk], fw, fh);
        if (slicer.due()) await slicer.yield();
      }
      return turned;
    }
    return frames;
  }
  // Test mode (window.__valhallaTestSprites, set only by the automated tests): every class gets one tiny static figure
  // built in code, so a page loads without decoding the multi-megapixel atlases. Only the small metadata file is read,
  // so ramps, equipment names and clip counts stay the real ones. Each skin/hair/armour/weapon choice still changes pixels.
  const colour = text => { let h = 0; for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return [64 + (h & 127), 64 + ((h >> 7) & 127), 64 + ((h >> 14) & 127)]; };
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  function stubSource(meta) {
    const [ax, ay] = meta.anchor, solid = (x, y, w, h, rows, z) => {
      const pixels = new Uint8ClampedArray(w * h * 4), depth = new Uint16Array(w * h).fill(z);
      for (let i = 0; i < w * h; i++) pixels.set([...rows(Math.floor(i / w)), 255], i * 4);
      return { x, y, w, h, pixels, z: depth };
    };
    const hair = rgb(meta.ramps.hair[2]), skin = rgb(meta.ramps.skin[2]);
    const parts = {};
    for (const part of Object.keys(meta.parts)) {
      if (part === 'body_hat' || /_(body|body_hat|wings|tail)$/.test(part)) continue;      // the stub figure has no hair to hide
      const frame = part === 'body' ? solid(ax - 3, ay - 14, 6, 14, row => row < 4 ? hair : skin, 1000)
        : part.startsWith('cloak_') ? solid(ax - 5, ay - 11, 10, 10, () => colour(part), 1500)
        : part.startsWith('armor_') ? solid(ax - 3, ay - 9, 6, 6, () => colour(part), 500)
        : part.startsWith('head_') ? solid(ax - 3, ay - 17, 6, 3, () => colour(part), 480)
        : part.startsWith('shoulders_') ? solid(ax - 5, ay - 12, 10, 2, () => colour(part), 470)
        : part.startsWith('gloves_') ? solid(ax - 5, ay - 7, 10, 2, () => colour(part), 460)
        : part.startsWith('pants_') ? solid(ax - 4, ay - 8, 8, 4, () => colour(part), 520)
        : part.startsWith('necklace_') ? solid(ax - 2, ay - 12, 4, 1, () => colour(part), 450)
        : part.startsWith('accessory_') ? solid(ax - 6, ay - 7, 2, 1, () => colour(part), 440)
        : solid(ax + 3, ay - 15, 2, 12, () => colour(part), 400);
      parts[part] = new Proxy({}, { get: () => frame });   // the same still figure for every clip, direction and frame
    }
    return { meta, parts, ensure: () => Promise.resolve() };
  }
  // The class-independent pieces (scripts/generic_gear.py) are rarely worn, so their atlases are decoded only when a
  // look asks for them: `source.ensure(part)` starts the load once and resolves when the frames are in `source.parts`.
  const GENERIC = { head: 'ironhide', shoulders: 'ironhide', gloves: 'duelist', pants: 'wayfarer', necklace: 'moonstone', accessory: 'amber', cloak: 'travel' };
  const LAZY = new Set(Object.entries(GENERIC).map(([slot, variant]) => `${slot}_${variant}`));
  async function loadBounds(url, meta) {
    try {
      const response = await fetch(url.replace(/_sprites\.txt$/, '_bounds.txt'));
      if (!response.ok) return {};
      const sidecar = await response.json(), frames = Object.values(meta.clips).reduce((sum, C) => sum + C.n, 0) * 8;
      return sidecar.version === 1 && sidecar.frames === frames ? sidecar.parts : {};
    } catch (error) { return {}; }
  }
  // People are shown as 3D figures: their drawings are not needed unless somebody asks for a frame (client/folk3d.js).
  const solid = () => !!(window.Figures3D?.on && window.Folk3D && window.Figures3D.ok);
  async function loadSource(url, job) {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Character sprite metadata could not be loaded');
    const meta = await response.json(), parts = {}, loading = new Map();
    if (window.__valhallaTestSprites === true) return stubSource(meta);
    if (job.slicer.due()) await job.slicer.yield();
    const sidecar = await loadBounds(url, meta), frames = Object.values(meta.clips).reduce((sum, C) => sum + C.n, 0) * 8;
    if (job.slicer.due()) await job.slicer.yield();
    const boundsOf = part => { const text = sidecar[part]; const bytes = text ? bytesOf(text) : null; return bytes && bytes.length === frames * 4 ? bytes : null; };
    const lazy = new Set([...LAZY, ...(meta.lazyParts || [])]);
    const names = solid() ? [] : Object.keys(meta.parts).filter(part => !lazy.has(part));
    // Your own character's next atlas downloads while this one is copied; background loads stay one atlas at a time.
    let next = null;
    try {
      for (let k = 0; k < names.length; k++) {
        if (job.background && !next) await placePainted();
        const images = await (next || loadImages(meta.parts[names[k]]));
        next = k + 1 < names.length && !job.background ? loadImages(meta.parts[names[k + 1]]) : null;
        parts[names[k]] = await decodePart(meta, boundsOf(names[k]), images, job.slicer, names[k]);
        if (!job.background) window.dispatchEvent(new CustomEvent('spriteprogress', { detail: [k + 1, names.length] }));
      }
    } catch (error) { next?.then(images => images.forEach(image => image.close()), () => {}); throw error; }
    const ensure = (part, background = false) => {
      if (parts[part] || !meta.parts[part]) return Promise.resolve();
      let entry = loading.get(part);
      if (!entry) {
        entry = createJob(background, async slicer => {
          try { parts[part] = await decodePart(meta, boundsOf(part), await loadImages(meta.parts[part]), slicer, part); }
          catch (error) { console.warn('Equipment art could not be loaded', part, error); }
        });
        loading.set(part, entry);
      } else if (!background) promote(entry);
      return entry.promise;
    };
    // A race with its own death: `<stem>_<race>_die.txt` lists a die-only atlas (8 frames x 8 facings) for each worn part, with the
    // head poses of that fall. Frames land in `parts['<race>_die/<part>']`, so other races keep the class's own die rows.
    const dieLists = new Map();
    const dieList = race => {
      if (!dieLists.has(race)) dieLists.set(race, fetch(url.replace(/_sprites\.txt$/, `_${race}_die.txt`)).then(r => r.ok ? r.json() : { parts: {} })
        .catch(error => { dieLists.delete(race); throw error; }));
      return dieLists.get(race);
    };
    const ensureDie = (race, part, background = false) => {
      const key = `${race}_die/${part}`;
      if (parts[key] || !meta.parts[part]) return Promise.resolve();
      let entry = loading.get(key);
      if (!entry) {
        entry = createJob(background, async slicer => {
          try {
            const list = await dieList(race), info = list.parts[part];
            if (!info) return;
            const only = { ...meta, clips: { die: { ...meta.clips.die, row0: 0 } }, headFrames: list.headFrames };
            parts[key] = await decodePart(only, bytesOf(info.bounds), await loadImages(info), slicer, part);
          } catch (error) { console.warn('Death art could not be loaded', key, error); loading.delete(key); }
        });
        loading.set(key, entry);
      } else if (!background) promote(entry);
      return entry.promise;
    };
    const fits = {}, fitJobs = new Map();
    const ensureFit = race => {
      if (fits[race]) return Promise.resolve();
      if (!fitJobs.has(race)) fitJobs.set(race, fetch(url.replace(/_sprites\.txt$/, `_${race}_fit.txt`))
        .then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).then(data => { fits[race] = data; })
        .catch(error => { fitJobs.delete(race); console.warn('Equipment art could not be loaded', race + ' fit', error); }));
      return fitJobs.get(race);
    };
    // Moved pictures are kept per part and pose, shared by everyone wearing the piece.
    const moved = new Map();
    const fitted = (race, id, key, part, frame) => {
      let out = moved.get(id);
      if (!out) {
        if (moved.size >= 1500) moved.delete(moved.keys().next().value);
        moved.set(id, out = fitGear(fits[race], key, part, frame, ...meta.frame));
      }
      return out;
    };
    const traits = new Map();
    for (const race of RACIAL_ART) {
      traits.set(race, await loadTraits(race));
      if (job.slicer.due()) await job.slicer.yield();
    }
    ensureCatalog();
    if (job.slicer.due()) await job.slicer.yield();
    return { meta, parts, ensure, ensureDie, ensureFit, fits, fitted, traits };
  }
  // The catalog names every worn piece by a unique variant. An original piece is drawn as itself; a recolouring (items
  // with `art` and `tint`, built by scripts/gear_levels.py) is its base drawing painted with the tint, which uses the
  // terms of the CSS filters the inventory icon gets: hue-rotate degrees, saturate, brightness.
  const KIND = { armor: 'armor', weapon: 'weapon', head: 'headgear', shoulders: 'shoulders', gloves: 'gloves', pants: 'pants', necklace: 'necklace', accessory: 'accessory', cloak: 'cloak' };
  const SLOT_BY_KIND = Object.fromEntries(Object.entries(KIND).map(([s, k]) => [k, s]));
  const PROGRESSION = ['regearl25', 'regearl30', 'regearl35', 'regearl40', 'regearl45', 'regearl50', 'regearcloister', 'regearreliquary', 'regearnave'];
  let catalog = null, allowedCatalog = null, catalogSize = -1;
  const ensureCatalog = () => {
    const items = window.WORLD_ITEMS || [];
    if (!catalog || catalogSize !== items.length) {
      // Hierloom pieces reuse another piece's worn variant (docs/hierlooms.md) and carry no art of their own, so on a shared
      // kind|variant the entry that has art or a tint is the drawing; a later artless entry must not replace it.
      catalog = new Map();
      allowedCatalog = Object.fromEntries(Object.keys(GENERIC).map(s => [s, new Set(PROGRESSION)]));
      for (const i of items) {
        const s = SLOT_BY_KIND[i.kind];
        if (s && allowedCatalog[s]) {
          if (i.art) allowedCatalog[s].add(i.art);
          if (i.variant && (i.variant.startsWith('bespoke_') || i.source === 'orange_pool' || i.rarity === 'gm')) {
            allowedCatalog[s].add(i.variant);
          }
        }
        if (!i.variant) continue;
        const key = `${i.kind}|${i.variant}`, held = catalog.get(key);
        if (!held || !((held.art || held.tint) && !(i.art || i.tint))) catalog.set(key, i);
      }
      catalogSize = items.length;
    }
    return catalog;
  };
  const gearIndex = ensureCatalog;
  const hasGear = (table, kind, variant) => Object.hasOwn(table, variant) || PROGRESSION.includes(variant) || gearIndex().has(`${kind}|${variant}`);
  const resolve = (slot, variant) => {
    const i = variant && variant !== 'none' ? gearIndex().get(`${KIND[slot]}|${variant}`) : null;
    return { art: i?.art || variant, tint: i?.tint || null };
  };
  const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v;
  // The CSS filter matrices (hue-rotate, then saturate, then brightness), clamped after each step like the filter is.
  function tintMatrix({ hue = 0, saturate = 1, brightness = 1 }) {
    const c = Math.cos(hue * Math.PI / 180), n = Math.sin(hue * Math.PI / 180);
    const H = [[.213 + c * .787 - n * .213, .715 - c * .715 - n * .715, .072 - c * .072 + n * .928], [.213 - c * .213 + n * .143, .715 + c * .285 + n * .14, .072 - c * .072 - n * .283], [.213 - c * .213 - n * .787, .715 - c * .715 + n * .715, .072 + c * .928 + n * .072]];
    const S = [[.213 + .787 * saturate, .715 - .715 * saturate, .072 - .072 * saturate], [.213 - .213 * saturate, .715 + .285 * saturate, .072 - .072 * saturate], [.213 - .213 * saturate, .715 - .715 * saturate, .072 + .928 * saturate]];
    const apply = (M, v) => M.map(row => clamp(row[0] * v[0] + row[1] * v[1] + row[2] * v[2]));
    return (r, g, b) => apply([[brightness, 0, 0], [0, brightness, 0], [0, 0, brightness]], apply(S, apply(H, [r, g, b]))).map(Math.round);
  }
  const equipment = look => ({
    armor: hasGear(ARMOR, 'armor', look?.mageArmor) ? look.mageArmor : 'apprentice',
    weapon: hasGear(WEAPON, 'weapon', look?.mageWeapon) ? look.mageWeapon : 'ash',
  });
  // Head, shoulder and glove pieces use the class's tier, shared gear, or a catalog art layer.
  // A part missing from the class atlas is simply not drawn.
  const FRONT_DIRS = [0, 1, 7], BACK_DIRS = [3, 4, 5], CLOTHES_OVER_HAIR = ['armor', 'pants', 'shoulders', 'gloves', 'necklace', 'accessory'];
  const HAIR_TIE = 400, BACK_HAIR_TIE = 150;
  const hairTie = (dir, part) => FRONT_DIRS.includes(dir) && CLOTHES_OVER_HAIR.some(slot => part.startsWith(slot + '_')) ? HAIR_TIE : 0;
  const hairKeeps = (dir, part) => BACK_DIRS.includes(dir) && part.startsWith('shoulders_');
  // A woman's long hair is baked into her body layer and would hang out of any headgear, so under a worn head piece her body is drawn
  // from `body_hat`: the same body without the long hair (scripts/export_character_body.py --hat-hair). Until the head piece and
  // that atlas have loaded she keeps her ordinary body (no bald flash). Men, and sets without the extra part, always use `body`.
  const bodyPart = (parts, equipment) => parts.body_hat && equipment.head && equipment.head !== 'none' && parts['head_' + equipment.head] ? 'body_hat' : 'body';
  const isBody = part => part === 'body' || part === 'body_hat' || part.endsWith('_body') || part.endsWith('_body_hat');
  // A race with its own body: `<race>_body`, `<race>_body_hat` (under headgear) and the race's `over` layer (wings or tail,
  // painted over a worn cloak), drawn on the class rig. `fall` names the death art worn pieces use; races may share one.
  const raceParts = race => ['body', 'body_hat', raceArt(race).over].filter(Boolean);
  // The Gnome stands in the Human's pose with shorter limbs and a barrel body, so it wears the Human's equipment pictures,
  // moved and scaled region by region (torso, below the waist, each upper arm, forearm, thigh, shin, hand, shoulder and the
  // head). `<stem>_<race>_fit.txt` gives, per pose, the Human's limb segments and each region's affine move (docs/race-characters.md).
  const FIT_SEGMENT = { upperL: 0, foreL: 1, thighL: 2, shinL: 3, upperR: 4, foreR: 5, thighR: 6, shinR: 7 };
  const FIT_REGION = { ...FIT_SEGMENT, torso: 8, lower: 9, head: 10, capL: 11, capR: 12, handL: 13, handR: 14, floor: 15 };
  const FIT_ORDER = Object.keys(FIT_REGION).sort().map(name => FIT_REGION[name]);      // who wins an equal depth
  // Worn pieces ride this many rig units nearer than the plain move, so the broad body never pokes through them.
  const FIT_NEARER = { armor: 4.5, pants: 3, shoulders: 3, gloves: 2, necklace: 4, accessory: 3 };
  const FIT_CRUMB = { necklace: 2, accessory: 2 };      // smallest island kept, in pixels (8 for everything else)
  function fitLabels(fit, pose, part) {
    const slot = part.split('_')[0], R = FIT_REGION, S = FIT_SEGMENT;
    const [capLx, capLy, capRx, capRy, handLx, handLy, handRx, handRy] = pose.p, [wx, wy] = pose.w, [ux, uy] = pose.u;
    const away = (x, y, ax, ay, bx, by) => {
      const dx = bx - ax, dy = by - ay;
      let t = ((x - ax) * dx + (y - ay) * dy) / Math.max(dx * dx + dy * dy, .01); t = t < 0 ? 0 : t > 1 ? 1 : t;
      return Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
    };
    let best = 0, name = -1;
    const limbs = (x, y, list) => {
      best = Infinity; name = -1;
      for (const n of list) { const q = pose.s[n], d = away(x, y, q[0], q[1], q[2], q[3]) / q[4]; if (d < best) { best = d; name = n; } }
    };
    const arms = [S.upperL, S.upperR, S.foreL, S.foreR], shins = [S.shinL, S.shinR], legs = [S.thighL, S.thighR, S.shinL, S.shinR], fores = [S.foreL, S.foreR];
    return (x, y) => {
      const above = (x - wx) * ux + (y - wy) * uy >= 0, base = above ? R.torso : R.lower;
      if (slot === 'head') return R.head;
      if (slot === 'necklace') return R.torso;
      if (slot === 'shoulders') return Math.hypot(x - capLx, y - capLy) <= Math.hypot(x - capRx, y - capRy) ? R.capL : R.capR;
      if (slot === 'gloves') { limbs(x, y, fores); return name; }
      if (slot === 'weapon') {
        if (pose.d) return R.floor;
        const left = Math.hypot(x - handLx, y - handLy), right = Math.hypot(x - handRx, y - handRy);
        if (fit.class === 'assassin') return left <= right ? R.handL : R.handR;
        if (fit.class === 'warrior') {      // the sword in the right hand, the shield on the left forearm
          const q = pose.s[S.foreL];
          return away(x, y, q[0], q[1], q[2], q[3]) < Math.min(13, right) ? S.foreL : R.handR;
        }
        if (fit.class === 'hunter') return left <= 34 || away(x, y, handLx, handLy, handRx, handRy) <= 7 ? R.handL : R.torso;      // bow and arrow; the quiver rides the back
        return fit.grip[part] === 'L' ? R.handL : R.handR;
      }
      if (slot === 'armor') {      // sleeves go with the arms, boots with the shins
        limbs(x, y, arms); if (best < 1) return name;
        limbs(x, y, shins); return best < 1 && !above ? name : base;
      }
      if (slot === 'pants') { limbs(x, y, legs); return best < 1.5 ? name : base; }
      return base;
    };
  }
  // Erases islands of fewer than `limit` pixels (8-connected) and returns the box of what is left.
  function dropCrumbs(pixels, z, fw, fh, limit) {
    const seen = new Uint8Array(fw * fh), island = new Int32Array(fw * fh);
    let left = fw, top = fh, right = 0, bottom = 0;
    for (let start = 0; start < seen.length; start++) {
      if (seen[start] || !pixels[start * 4 + 3]) continue;
      let size = 1; island[0] = start; seen[start] = 1;
      for (let n = 0; n < size; n++) {
        const k = island[n], x = k % fw, y = (k - x) / fw;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const ax = x + dx, ay = y + dy; if (ax < 0 || ay < 0 || ax >= fw || ay >= fh) continue;
          const a = ay * fw + ax; if (!seen[a] && pixels[a * 4 + 3]) { seen[a] = 1; island[size++] = a; }
        }
      }
      for (let n = 0; n < size; n++) {
        const k = island[n];
        if (size < limit) { pixels.fill(0, k * 4, k * 4 + 4); z[k] = 65535; continue; }
        const x = k % fw, y = (k - x) / fw; if (x < left) left = x; if (x >= right) right = x + 1; if (y < top) top = y; if (y >= bottom) bottom = y + 1;
      }
    }
    return [left, top, right, bottom];
  }
  // The Gnome's hips are this many rig units below the Human's (37 against 18.14): MountArt lifts the rider by it.
  const FIT_SEAT = 18.86;
  const FIT_LOOSE = 16;      // in the dressed Gnome, bits this small that touch nothing are leftovers of the move
  function fitGear(fit, key, part, f, fw, fh) {
    const pose = fit.frames[key], slot = part.split('_')[0], nearer = FIT_NEARER[slot] || 0;
    const label = new Int8Array(f.w * f.h).fill(-1), boxes = [];
    const labelOf = fitLabels(fit, pose, part);
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      const k = y * f.w + x; if (!f.pixels[k * 4 + 3]) continue;
      const px = f.x + x, py = f.y + y, region = labelOf(px + .5, py + .5), box = boxes[region];
      label[k] = region;
      if (!box) boxes[region] = [px, py, px + 1, py + 1];
      else { if (px < box[0]) box[0] = px; if (py < box[1]) box[1] = py; if (px >= box[2]) box[2] = px + 1; if (py >= box[3]) box[3] = py + 1; }
    }
    const pixels = new Uint8ClampedArray(fw * fh * 4), z = new Uint16Array(fw * fh).fill(65535);
    for (const region of FIT_ORDER) {
      const box = boxes[region]; if (!box) continue;
      const t = pose.t[region], shift = Math.floor((t[12] - nearer) * 64 + .5);
      let x0 = fw, y0 = fh, x1 = 0, y1 = 0;      // where this region's pixels can land
      for (const [cx, cy] of [[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]]]) {
        const ex = t[6] * cx + t[7] * cy + t[8], ey = t[9] * cx + t[10] * cy + t[11];
        x0 = Math.min(x0, Math.floor(ex) - 2); y0 = Math.min(y0, Math.floor(ey) - 2); x1 = Math.max(x1, Math.ceil(ex) + 2); y1 = Math.max(y1, Math.ceil(ey) + 2);
      }
      for (let y = Math.max(0, y0); y < Math.min(fh, y1); y++) for (let x = Math.max(0, x0); x < Math.min(fw, x1); x++) {
        const X = x + .5, Y = y + .5;
        const sx = Math.floor(t[0] * X + t[1] * Y + t[2]) - f.x, sy = Math.floor(t[3] * X + t[4] * Y + t[5]) - f.y;
        if (sx < 0 || sy < 0 || sx >= f.w || sy >= f.h) continue;
        const from = sy * f.w + sx; if (label[from] !== region) continue;
        const to = y * fw + x, depth = Math.max(0, Math.min(65534, f.z[from] + shift));
        if (depth >= z[to]) continue;
        z[to] = depth; const a = from * 4, b = to * 4;
        pixels[b] = f.pixels[a]; pixels[b + 1] = f.pixels[a + 1]; pixels[b + 2] = f.pixels[a + 2]; pixels[b + 3] = f.pixels[a + 3];
      }
    }
    // Close the one-pixel seams where two regions part, then drop crumbs that touch nothing.
    const solid = new Uint8Array(fw * fh);
    for (let k = 0; k < solid.length; k++) solid[k] = pixels[k * 4 + 3] ? 1 : 0;
    for (let y = 1; y < fh - 1; y++) for (let x = 1; x < fw - 1; x++) {
      const k = y * fw + x; if (solid[k]) continue;
      const from = solid[k - 1] && solid[k + 1] ? k - 1 : solid[k - fw] && solid[k + fw] ? k - fw : -1;
      if (from >= 0) { pixels.copyWithin(k * 4, from * 4, from * 4 + 4); z[k] = z[from]; }
    }
    const [left, top, right, bottom] = dropCrumbs(pixels, z, fw, fh, FIT_CRUMB[slot] || 8);
    if (right <= left) return { x: fw, y: fh, w: 0, h: 0, pixels: new Uint8ClampedArray(0), z: new Uint16Array(0) };
    const w = right - left, h = bottom - top, out = { x: left, y: top, w, h, pixels: new Uint8ClampedArray(w * h * 4), z: new Uint16Array(w * h) };
    for (let y = 0; y < h; y++) {
      const row = (top + y) * fw + left;
      out.pixels.set(pixels.subarray(row * 4, (row + w) * 4), y * w * 4); out.z.set(z.subarray(row, row + w), y * w);
    }
    return out;
  }
  const SLOT_ORDER = ['cloak', 'armor', 'pants', 'shoulders', 'gloves', 'head', 'necklace', 'accessory', 'weapon'];
  // A dungeon set needs a silhouette at field scale, not only a different tint on
  // the same 160px equipment rig. These marks sit behind the animated figure and
  // turn with it in every pose. One piece shows the origin; more pieces make
  // the mark brighter. They are drawn from the equipped server-approved look.
  const DUNGEON_MARKS = {
    regearvault: { name: 'Undervault', dark: '#123840', bright: '#58f5d4' },
    regearcloister: { name: 'Cloister', dark: '#806e39', bright: '#fff1a2' },
    regearreliquary: { name: 'Reliquary', dark: '#681e59', bright: '#ff78c6' },
    regearnave: { name: 'Nave', dark: '#913e16', bright: '#ffbd42' },
    regearmoonwell: { name: 'Moonwell', dark: '#423983', bright: '#ccb6ff' },
    regeareye: { name: 'Eye Below', dark: '#281a43', bright: '#95ebf4' },
    regearelder: { name: 'Elder Hollow', dark: '#29432a', bright: '#d9ef8b' },
    regearpavilion: { name: 'Thousandfold', dark: '#644036', bright: '#fff0cf' },
    regearrain: { name: 'Rain Crown', dark: '#244b71', bright: '#b8f5ff' },
    regearseed: { name: 'Seed Vault', dark: '#235338', bright: '#c0ff83' },
    regearastro: { name: 'Astrolabe', dark: '#544a3a', bright: '#ffe0a0' },
    regearthunder: { name: 'Thunderheart', dark: '#4a2676', bright: '#f9e582' },
    regearbloom: { name: 'Blooming', dark: '#813a69', bright: '#ffe0f1' },
    regearsolar: { name: 'Solar', dark: '#8c3c24', bright: '#fff0a2' },
    regearamber: { name: 'Amber Archive', dark: '#7c542a', bright: '#ffe1a4' },
    regearsolstice: { name: 'Solstice', dark: '#263c6e', bright: '#d9f8ff' },
    regearspan: { name: 'Shattered Span', dark: '#1c2e4a', bright: '#7fe5ff' },
  };
  const DUNGEON_PALETTES = {
    regearvault: ['#071d25', '#164d57', '#36bcb0', '#b7fff0'],
    regearcloister: ['#342d25', '#7e7049', '#d3bf7f', '#fff5c8'],
    regearreliquary: ['#2a193a', '#71396e', '#ca64aa', '#ffe0ef'],
    regearnave: ['#381d1d', '#a64425', '#ee993d', '#fff0aa'],
    regearmoonwell: ['#22284b', '#56569a', '#aaa3db', '#f0e8ff'],
    regeareye: ['#1a1834', '#543775', '#a865ad', '#c6f9f6'],
    regearelder: ['#202d23', '#5b5734', '#8ea75e', '#e2f4a8'],
    regearpavilion: ['#231c20', '#70463c', '#d9c59e', '#fff5da'],
    regearrain: ['#102b43', '#38657e', '#80b5c3', '#e1f7ef'],
    regearseed: ['#183827', '#477248', '#7eba69', '#e7f6a8'],
    regearastro: ['#1e2944', '#715f51', '#d3ac63', '#cdeffc'],
    regearthunder: ['#23183c', '#6a398f', '#b188d5', '#f8e485'],
    regearbloom: ['#341c39', '#9a466e', '#e494b4', '#d5ffe2'],
    regearsolar: ['#3a1b1b', '#ad5432', '#edaa56', '#fff0ab'],
    regearamber: ['#38281b', '#986d39', '#d6aa5c', '#fff0bf'],
    regearsolstice: ['#141f3b', '#38567a', '#89b8d8', '#effbff'],
    regearspan: ['#0d1b2a', '#27496d', '#68d8d6', '#f0f3f4'],
  };
  const dungeonPaint = art => {
    const palette = DUNGEON_PALETTES[art].map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
    return (r, g, b) => {
      const level = Math.min(2.999, Math.max(0, ((r * .25 + g * .65 + b * .1) / 255 - .1) / .82 * 3));
      const index = Math.floor(level), mix = level - index;
      return palette[index].map((channel, k) => Math.round(channel * (1 - mix) + palette[index + 1][k] * mix));
    };
  };
  function dungeonMark(equipment) {
    const counts = {};
    for (const art of Object.values(equipment)) if (DUNGEON_MARKS[art]) counts[art] = (counts[art] || 0) + 1;
    const [theme, count] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || [];
    return theme ? { theme, count } : null;
  }
  function dungeonAura(g, mark, t, dir = 0) {
    const { theme, count } = mark, { dark, bright } = DUNGEON_MARKS[theme];
    const sway = Math.sin(t * 2.3) * 1.5;
    const diamond = (x, y, w, h, fill, stroke = bright) => {
      g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + w, y); g.lineTo(x, y + h); g.lineTo(x - w, y);
      g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = 1.8; g.stroke();
    };
    const blade = (points, fill, stroke = bright) => {
      g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
      g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = 1.7; g.stroke();
    };
    const angle = dir * Math.PI / 4, facing = Math.cos(angle), side = Math.sin(angle);
    // Foreshorten the mark and shift it behind the wearer as they turn.
    // Keep some width edge-on so the dungeon's design remains visible.
    const width = Math.abs(facing) < .32 ? .32 : facing;
    g.save();
    g.transform(width, .4 * side, 0, 1, 14 * side, 7 * (1 - facing));
    g.globalAlpha *= Math.min(.92, .48 + count * .085);
    // The broken circle is a common field-scale cue; each dungeon then has its
    // own large profile so the sets cannot be mistaken for progression gear.
    g.strokeStyle = dark; g.lineWidth = 8;
    g.beginPath(); g.ellipse(0, -62, 36, 49, 0, .2, Math.PI * 1.81); g.stroke();
    g.strokeStyle = bright; g.lineWidth = 2.2; g.stroke();
    if (theme === 'regearvault') {
      for (const side of [-1, 1]) {
        for (let n = 0; n < 3; n++) {
          const y = -88 + n * 20;
          blade([[side * 10, y + 10], [side * (38 + n * 6), y - 10 + sway],
                 [side * (49 + n * 7), y - 17 + sway], [side * (31 + n * 5), y + 7]], dark);
          diamond(side * (43 + n * 6), y - 9 + sway, 3, 5, bright, dark);
        }
      }
      diamond(0, -111 + sway, 9, 14, dark);
    } else if (theme === 'regearcloister') {
      for (const side of [-1, 1]) {
        for (let n = 0; n < 4; n++) {
          const y = -91 + n * 14;
          blade([[side * 13, y + 18], [side * (48 + n * 5), y - 16 + sway],
                 [side * (53 + n * 5), y - 11 + sway], [side * (27 + n * 3), y + 25]], '#dfd9b2');
        }
      }
      g.beginPath(); g.ellipse(0, -122 + sway, 22, 5, 0, 0, Math.PI * 2);
      g.fillStyle = dark; g.fill(); g.strokeStyle = bright; g.lineWidth = 2.5; g.stroke();
    } else if (theme === 'regearreliquary') {
      for (const side of [-1, 1]) {
        blade([[side * 17, -106], [side * 34, -131 + sway], [side * 54, -93],
               [side * 34, -63], [side * 20, -75]], dark);
        diamond(side * 36, -95 + sway, 11, 20, '#a74388');
        diamond(side * 55, -56 - sway, 7, 15, dark);
        diamond(side * 50, -32 + sway, 5, 10, bright, dark);
      }
      diamond(0, -125 + sway, 8, 17, bright, dark);
    } else if (theme === 'regearnave') {
      for (const side of [-1, 1]) {
        for (let n = 0; n < 5; n++) {
          const x = side * (16 + n * 9), y = -93 + n * 10;
          blade([[side * 13, -70], [x, y - 24 + sway], [x + side * 7, y - 7],
                 [x + side * 5, y + 17]], n % 2 ? '#e7762d' : dark);
        }
      }
      for (let n = 0; n < 9; n++) {
        const angle = (n / 9) * Math.PI * 1.55 + Math.PI * .73;
        const x = Math.cos(angle), y = Math.sin(angle);
        blade([[x * 23, -113 + y * 23], [x * 33, -113 + y * 33],
               [x * 26, -113 + y * 26]], bright, dark);
      }
      diamond(0, -113 + sway, 7, 9, bright, dark);
    } else if (theme === 'regearmoonwell') {
      g.beginPath(); g.ellipse(0, -75, 57, 65, -.2, .23, Math.PI * 1.66);
      g.strokeStyle = dark; g.lineWidth = 12; g.stroke();
      g.strokeStyle = bright; g.lineWidth = 3.5; g.stroke();
      for (const side of [-1, 1]) {
        for (let n = 0; n < 3; n++) {
          const x = side * (36 + n * 10), y = -96 + n * 26;
          blade([[side * 17, -75], [x, y - 19 + sway], [x + side * 6, y],
                 [x, y + 18 + sway]], n % 2 ? '#8178bb' : dark);
          diamond(x + side * 3, y + sway, 4, 7, bright, dark);
        }
      }
      diamond(0, -135 + sway, 8, 12, bright, dark);
    } else if (theme === 'regeareye') {
      for (const side of [-1, 1]) {
        for (let n = 0; n < 3; n++) {
          const x = side * (37 + n * 13), y = -113 + n * 25;
          blade([[side * 13, -76], [x, y - 13 + sway], [x + side * 8, y],
                 [x - side * 4, y + 16 + sway]], dark);
        }
      }
      g.beginPath(); g.ellipse(0, -99 + sway, 27, 15, 0, 0, Math.PI * 2);
      g.fillStyle = dark; g.fill(); g.strokeStyle = bright; g.lineWidth = 3; g.stroke();
      diamond(0, -99 + sway, 8, 13, bright, dark);
    } else if (theme === 'regearelder') {
      for (const side of [-1, 1]) {
        blade([[side * 15, -65], [side * 30, -116 + sway], [side * 39, -140 + sway],
               [side * 42, -118], [side * 64, -126], [side * 52, -108],
               [side * 48, -63], [side * 29, -43]], dark);
        for (let n = 0; n < 3; n++) {
          const x = side * (43 + n * 7), y = -112 + n * 24;
          blade([[x - side * 5, y + 10], [x + side * 8, y - 10 + sway],
                 [x + side * 14, y + sway], [x + side * 5, y + 13]], '#729a55');
        }
      }
      diamond(0, -116 + sway, 7, 12, bright, dark);
    } else if (theme === 'regearpavilion') {
      for (const side of [-1, 1]) for (let n = 0; n < 4; n++) {
        const x = side * (26 + n * 13);
        blade([[side * 10, -83], [x, -135 + n * 17 + sway],
               [x + side * 10, -122 + n * 18 + sway], [side * 19, -52]],
              n % 2 ? '#efe3c6' : dark);
      }
      blade([[-18, -122], [0, -145 + sway], [18, -122], [0, -129]], bright, dark);
    } else if (theme === 'regearrain') {
      blade([[-55, -114], [-31, -141 + sway], [0, -126], [31, -141 + sway],
             [55, -114], [37, -103], [-37, -103]], dark);
      for (const side of [-1, 1]) for (let n = 0; n < 4; n++) {
        const x = side * (25 + n * 12);
        blade([[x, -110], [x + side * 4, -62 + n * 9 + sway],
               [x - side * 3, -50 + n * 9], [x - side * 5, -88]], '#5297bd');
        diamond(x, -44 + n * 10 + sway, 3, 7, bright, dark);
      }
    } else if (theme === 'regearseed') {
      for (const side of [-1, 1]) {
        blade([[side * 8, -92], [side * 26, -137 + sway], [side * 55, -127],
               [side * 62, -79], [side * 37, -31], [side * 18, -48]], dark);
        blade([[side * 21, -91], [side * 42, -117], [side * 50, -78],
               [side * 35, -50]], '#69a75d');
      }
      diamond(0, -117 + sway, 11, 17, bright, dark);
    } else if (theme === 'regearastro') {
      for (const radius of [45, 60]) {
        g.beginPath(); g.ellipse(0, -83, radius, radius * .8, -.23, 0, Math.PI * 2);
        g.strokeStyle = radius === 45 ? bright : dark; g.lineWidth = radius === 45 ? 3 : 7; g.stroke();
      }
      for (let n = 0; n < 8; n++) {
        const a = n * Math.PI / 4;
        diamond(Math.cos(a) * 55, -83 + Math.sin(a) * 45,
                n % 2 ? 5 : 7, n % 2 ? 8 : 12, n % 2 ? bright : dark);
      }
    } else if (theme === 'regearthunder') {
      for (const side of [-1, 1]) for (let n = 0; n < 3; n++) {
        const x = side * (21 + n * 13);
        blade([[side * 12, -105], [x, -144 + n * 8 + sway],
               [x - side * 7, -104], [x + side * 10, -111],
               [x - side * 3, -42 + n * 6], [x + side * 2, -86]],
              n === 1 ? bright : dark);
      }
      diamond(0, -129 + sway, 9, 13, bright, dark);
    } else if (theme === 'regearbloom') {
      for (let n = 0; n < 8; n++) {
        const a = n * Math.PI / 4;
        const x = Math.cos(a), y = Math.sin(a);
        blade([[x * 22, -91 + y * 20], [x * 48 - y * 12, -91 + y * 48 + x * 12],
               [x * 67, -91 + y * 60 + sway],
               [x * 48 + y * 12, -91 + y * 48 - x * 12]],
              n % 2 ? '#c875a6' : dark);
      }
      diamond(0, -91 + sway, 12, 17, bright, dark);
    } else if (theme === 'regearsolar') {
      for (let n = 0; n < 12; n++) {
        const a = n * Math.PI / 6;
        const x = Math.cos(a), y = Math.sin(a);
        blade([[x * 30, -89 + y * 26], [x * 68 - y * 8, -89 + y * 63 + x * 8 + sway],
               [x * 68 + y * 8, -89 + y * 63 - x * 8 + sway]],
              n % 2 ? '#ef9c49' : dark);
      }
      g.beginPath(); g.ellipse(0, -89, 31, 31, 0, 0, Math.PI * 2);
      g.fillStyle = dark; g.fill(); g.strokeStyle = bright; g.lineWidth = 3; g.stroke();
    } else if (theme === 'regearamber') {
      for (const side of [-1, 1]) {
        blade([[side * 13, -125], [side * 52, -133 + sway],
               [side * 62, -44], [side * 17, -55]], '#bb8b4b');
        blade([[side * 20, -119], [side * 46, -124 + sway],
               [side * 53, -53], [side * 22, -61]], dark);
        for (let n = 0; n < 4; n++)
          blade([[side * 23, -109 + n * 16], [side * 47, -112 + n * 16],
                 [side * 47, -109 + n * 16], [side * 23, -106 + n * 16]], bright, dark);
      }
      diamond(0, -136 + sway, 8, 10, bright, dark);
    } else if (theme === 'regearsolstice') {
      for (const side of [-1, 1]) {
        blade([[side * 10, -70], [side * 26, -130 + sway],
               [side * 45, -148 + sway], [side * 58, -119],
               [side * 41, -67], [side * 22, -36]], dark);
        for (let n = 0; n < 3; n++)
          diamond(side * (35 + n * 9), -112 + n * 30 + sway,
                  5, 11, n % 2 ? bright : '#8ac2dd');
      }
      diamond(0, -139 + sway, 8, 15, bright, dark);
    } else if (theme === 'regearspan') {
      for (const side of [-1, 1]) {
        for (let n = 0; n < 4; n++) {
          const x = side * (14 + n * 8), y = -95 + n * 12;
          blade([[side * 12, -72], [x, y - 22 + sway], [x + side * 6, y - 6], [x + side * 4, y + 16]], n % 2 ? '#68d8d6' : dark);
          diamond(side * (24 + n * 7), y - 12 + sway, 4, 8, bright, dark);
        }
      }
      diamond(0, -126 + sway, 10, 18, bright, dark);
    }
    g.restore();
  }
  // Catalog art includes the later progression sets; pants, necklace and ring also have shared generic pieces.
  const CLASS_SLOTS = ['head', 'shoulders', 'gloves'];
  const pieces = (C, look) => {
    ensureCatalog();
    return Object.fromEntries(Object.entries(GENERIC).map(([slot, generic]) => {
      const resolved = resolve(slot, look?.[slot]).art;
      const baseAllowed = resolved === generic || (CLASS_SLOTS.includes(slot) && (C.TIERS || []).includes(resolved));
      return [slot, (baseAllowed || allowedCatalog[slot].has(resolved)) ? look[slot] : 'none'];
    }));
  };
  // Orange icons are inventory art. On a character, reuse the class's animated gear layers so the
  // chest, helm, hands and weapon follow every pose and facing at the correct depth.
  const ORANGE_PALETTES = [
    ['#33191b', '#89512f', '#f2a347', '#ffe39a'],
    ['#183424', '#426d38', '#84b95b', '#dbf4a2'],
    ['#182842', '#396f9a', '#83c9e0', '#ecfaff'],
    ['#162536', '#2d6380', '#65b5b6', '#d2fbef'],
    ['#14172d', '#363b70', '#7c88c7', '#e6eaff'],
    ['#44301c', '#bc7931', '#f6c55f', '#fff2b2'],
    ['#391b25', '#8e3537', '#e67842', '#ffe2a2'],
    ['#19263c', '#617895', '#c0d6e5', '#f7fcff'],
    ['#352419', '#987044', '#d7ae68', '#fff0bb'],
    ['#1d3027', '#576c39', '#a2be6d', '#e9f4bd'],
  ];
  const orangeFamily = variant => {
    const match = /^orange_(0[1-9]|[1-4][0-9]|50)$/.exec(variant || '');
    return match ? Math.floor((Number(match[1]) - 1) / 5) : -1;
  };
  const orangeBase = (C, meta, slot) => {
    const choices = slot === 'armor' || slot === 'weapon'
      ? Object.keys(slot === 'armor' ? C.ARMOR : C.WEAPON).filter(name => name !== 'none')
      : C.TIERS || [];
    const candidates = [choices[1], choices[0], GENERIC[slot]];
    return candidates.find(name => name && meta.parts[`${slot}_${name}`]) || 'none';
  };
  const orangePaint = family => {
    const palette = ORANGE_PALETTES[family].map(rgb);
    return (r, g, b) => {
      const light = (r * .25 + g * .65 + b * .1) / 255;
      const scaled = Math.min(2.999, Math.max(0, (light - .1) / .82 * 3));
      const index = Math.floor(scaled), mix = scaled - index;
      return palette[index].map((channel, k) => Math.round(channel * (1 - mix) + palette[index + 1][k] * mix));
    };
  };
  // Beats are held poses of the fitted walk cycle. Only the foot-relative
  // canvas transform interpolates, so hair, race features and gear turn together.
  // Each row is [walk frame, facing offset, x, y, lean in degrees, height scale].
  const RACIAL_DANCES = new Map([
    ['mothkin', {
      female: { step: .16, poses: [
        [0, 0, 0, 0, 0, 1], [1, -1, -3, -3, -8, 1.02], [3, -2, -6, -9, -13, 1.04],
        [3, -2, -8, -12, -10, 1.04], [5, -1, -6, -13, -4, 1.03], [5, 0, -2, -11, 3, 1.02],
        [2, 1, 3, -9, 9, 1.03], [4, 2, 7, -8, 12, 1.03], [4, 3, 8, -9, 7, 1.02],
        [6, 4, 5, -10, 2, 1.04], [6, 6, 2, -6, -3, 1.02], [7, 7, 0, 0, 0, .95],
      ] },
      male: { step: .13, poses: [
        [4, -2, 0, 0, -8, .94], [5, -2, -3, -5, -13, 1.03], [7, -1, -8, -9, -10, 1.05],
        [7, 0, -10, -5, 3, 1.01], [0, 1, -8, 0, 10, .94], [1, 2, -4, -7, 15, 1.04],
        [3, 2, 2, -13, 12, 1.05], [3, 1, 8, -8, -4, 1.02], [4, 0, 10, 0, -8, .94],
        [6, -1, 8, -6, -14, 1.03], [2, -1, 4, -10, -9, 1.05], [6, 0, 1, -4, -2, 1.01],
      ] },
    }],
    ['tidekin', {
      female: { step: .22, poses: [
        [7, -1, 0, -1, -7, 1], [0, -1, -5, -2, -10, 1.02], [1, -2, -10, -4, -8, 1.04],
        [2, -3, -12, -5, -3, 1.05], [3, -4, -10, -3, 4, 1.02], [4, 3, -5, 0, 8, .98],
        [5, 2, 0, 0, 11, .97], [6, 2, 6, -1, 10, .99], [7, 1, 11, -3, 6, 1.03],
        [0, 1, 12, -5, 0, 1.06], [1, 0, 9, -4, -5, 1.04], [2, 0, 5, -2, -8, 1.02],
      ] },
      male: { step: .20, poses: [
        [0, 0, 0, 0, 0, 1], [2, -1, -4, 0, -10, .96], [4, -2, -9, 0, -17, .88],
        [4, -2, -11, 0, -14, .86], [3, -1, -8, 0, -7, .92], [1, 0, -4, -1, 4, .99],
        [5, 0, 0, -2, 9, 1.06], [7, 1, 5, -1, 15, .99], [6, 2, 10, 0, 17, .88],
        [6, 2, 12, 0, 12, .86], [5, 1, 9, 0, 4, .94], [3, 0, 4, -2, -3, 1.02],
      ] },
    }],
    ['gnome', {
      female: { step: .11, poses: [
        [0, 0, 0, 0, 0, 1], [2, -1, -3, 0, -11, .95], [2, -1, -3, 0, -11, .95],
        [4, 0, 0, -2, 3, 1.02], [6, 1, 3, 0, 11, .95], [6, 1, 3, 0, 11, .95],
        [1, 2, 2, -3, 5, 1.05], [3, 4, 0, -4, 0, 1.05], [5, 6, -2, -3, -5, 1.05],
        [7, 0, 0, 0, 0, .93], [1, 0, 1, -2, 4, 1.02], [7, 0, 0, 0, 0, .96],
      ] },
      male: { step: .12, poses: [
        [2, -1, -2, 0, -7, .89], [6, -1, -4, -6, -9, 1.05], [0, -1, -5, 0, -10, .9],
        [6, -1, -3, -6, -5, 1.05], [3, 0, 0, -8, 0, 1.07], [7, 0, 0, 0, 0, .87],
        [4, 1, 2, 0, 7, .89], [0, 1, 4, -6, 9, 1.05], [6, 1, 5, 0, 10, .9],
        [0, 1, 3, -6, 5, 1.05], [7, 0, 0, -8, 0, 1.07], [3, 0, 0, 0, 0, .87],
      ] },
    }],
  ]);
  class MageSprite {
    constructor(source, look = {}, background = false) { this.source = source; this.background = background; this.meta = source.meta; this.cache = new Map(); this.set(look); }
    fetchArt() {
      this.artLater = false;
      for (const slot of SLOT_ORDER) {      // a layer still being decoded appears (and the frames are rebuilt) as soon as it arrives
        const part = slot + '_' + this.equipment[slot];
        if (this.equipment[slot] !== 'none' && !this.source.parts[part]) this.source.ensure?.(part, this.background).then(() => { if (this.source.parts[part]) this.cache.clear(); });
      }
      if (this.raceBody) for (const slot of SLOT_ORDER) {      // death art for what is worn, fetched before it is needed
        if (this.equipment[slot] === 'none') continue;
        const part = slot + '_' + this.equipment[slot], key = this.raceFall + '_die/' + part;
        if (!this.source.parts[key]) this.source.ensureDie?.(this.raceFall, part, this.background).then(() => { if (this.source.parts[key]) this.cache.clear(); });
      }
      // `arriving` settles once the drawn body (and for the Gnome its fit) is in: a portrait painted earlier is repainted then.
      const arriving = [];
      if (!this.source.parts.body) arriving.push(this.source.ensure('body', this.background).then(() => this.cache.clear()));
      const moves = this.raceBody, fits = raceArt(this.look.race)?.fit;
      if (fits && !this.source.fits?.[moves]) arriving.push(this.source.ensureFit?.(moves).then(() => { if (this.source.fits[moves]) this.cache.clear(); }));
      if (this.raceBody) for (const name of raceParts(this.raceBody)) {
        const part = this.raceBody + '_' + name;
        if (this.source.meta.parts[part] && !this.source.parts[part]) arriving.push(this.source.ensure?.(part, this.background).then(() => { if (this.source.parts[part]) this.cache.clear(); }));
      }
      this.arriving = arriving.length ? Promise.all(arriving) : null;
      if (this.equipment.head !== 'none' && this.source.meta.parts.body_hat && !this.source.parts.body_hat) this.source.ensure?.('body_hat', this.background).then(() => { if (this.source.parts.body_hat) this.cache.clear(); });
    }
    set(look) {
      this.look = { ...look }; this.cache.clear();
      // `worn` holds catalog variants; `equipment` holds the pose-matched atlas drawings.
      this.worn = { ...pieces(this.constructor, look), ...this.constructor.equipment(look) };
      this.equipment = {}; this.tintLut = new Map();
      for (const slot of SLOT_ORDER) {
        const family = orangeFamily(this.worn[slot]);
        const { art: catalogArt, tint } = resolve(slot, this.worn[slot]);
        const art = family >= 0 ? orangeBase(this.constructor, this.meta, slot) : catalogArt;
        this.equipment[slot] = art;
        if ((family >= 0 || tint || DUNGEON_PALETTES[art]) && art !== 'none') {
          const key = `${slot}_${art}`;
          const paint = family >= 0 ? orangePaint(family) : DUNGEON_PALETTES[art] ? dungeonPaint(art) : tintMatrix(tint);
          this.tintLut.set(key, { paint, colours: new Map() });
        }
      }
      this.raceBody = raceArt(look.race)?.body;
      this.raceFall = raceArt(look.race)?.fall;
      // As a 3D figure nobody looks at the drawings of what is worn, some tens of megabytes a person: they are fetched when a frame of them is asked for.
      this.arriving = null; this.artLater = window.__valhallaTestSprites !== true && solid(); if (!this.artLater) this.fetchArt();
      this.tint = new Map();
      const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
      this.hairColours = new Set((this.meta.ramps.hair || []).map(c => { const v = hex(c); return v[0] * 65536 + v[1] * 256 + v[2]; }));
      const lum = c => c[0] * .299 + c[1] * .587 + c[2] * .114;
      const hair = this.constructor.HAIR, skin = this.constructor.skinPalette(look);
      this.bodyScale = RACE_APPEARANCE[look.race]?.scale || NORMAL_BODY_SCALE;
      this.traits = this.source.traits?.get(look.race);
      this.skinColours = new Set();
      for (const [role, target] of [['hair', hair[look.hairColor || 0]], ['brow', hair[look.hairColor || 0]], ['skin', skin[look.skin || 0]]]) {
        const ramp = this.meta.ramps[role], to = hex(target || (role === 'skin' ? skin[0] : hair[0]));
        const base = lum(hex(this.meta.ramps[role === 'brow' ? 'hair' : role][2]));
        for (const color of ramp) {
          const from = hex(color), k = lum(from) / base, ratio = k < 1 ? k : 1 + (k - 1) * .35;
          const painted = to.map(v => Math.min(255, Math.round(v * ratio)));
          this.tint.set(from[0] * 65536 + from[1] * 256 + from[2], painted);
          if (this.traits && role === 'skin') this.skinColours.add(painted[0] * 65536 + painted[1] * 256 + painted[2]);
        }
      }
    }
    frame(clip = 'idle', dir = 0, i = 0, seated = false) {
      if (this.artLater && (this.noModel || !solid())) this.fetchArt();
      if (!this.source.parts.body) return this.empty ||= Object.assign(document.createElement('canvas'), { width: this.meta.frame[0], height: this.meta.frame[1], _scale: this.bodyScale });      // on its way: one and the same, for painters keep what they are given
      const C = this.meta.clips[clip]; i = Math.max(0, Math.min(C.n - 1, i)); dir = ((dir % 8) + 8) % 8;
      const tuck = seated && !!RACE_APPEARANCE[this.look.race]?.tucked;
      const key = `${clip}/${dir}/${i}`, stored = tuck ? key + '/seated' : key;
      if (this.cache.has(stored)) return this.cache.get(stored);
      const [fw, fh] = this.meta.frame, canvas = document.createElement('canvas'); canvas.width = fw; canvas.height = fh;
      const g = canvas.getContext('2d'), out = g.createImageData(fw, fh), nearest = new Uint16Array(fw * fh); nearest.fill(65535);
      const forge = this.equipment.weapon === 'regearchainforged' ? new Uint8ClampedArray(out.data.length) : null;
      const weaponPart = 'weapon_' + this.equipment.weapon;
      const weaponMask = this.weaponTheme && this.source.parts[weaponPart] ? new Uint8Array(fw * fh) : null;
      const chosen = [bodyPart(this.source.parts, this.equipment)];
      for (const slot of SLOT_ORDER) if (this.equipment[slot] && this.equipment[slot] !== 'none' && this.source.parts[slot + '_' + this.equipment[slot]]) chosen.push(slot + '_' + this.equipment[slot]);
      // Until all three racial layers have arrived the class body (with the head attachments) is shown. The race falls
      // differently, so its death also waits for the death art of every worn piece: never a new fall under old equipment.
      let race = this.raceBody && raceParts(this.raceBody).every(name => this.source.parts[this.raceBody + '_' + name])
        && (!raceArt(this.raceBody).fit || this.source.fits?.[this.raceBody]) ? this.raceBody : null;
      const fallen = race && this.raceFall + '_die/';
      if (race && clip === 'die' && !chosen.slice(1).every(part => this.source.parts[fallen + part])) race = null;
      const worn = race && clip === 'die' ? new Set(chosen.slice(1)) : null;
      const overPart = race && raceArt(race).over ? race + '_' + raceArt(race).over : null;
      const fit = !!race && !!raceArt(race).fit;
      if (race) {
        const covered = this.equipment.head !== 'none' && this.source.parts['head_' + this.equipment.head];
        chosen[0] = race + (covered ? '_body_hat' : '_body');
        if (overPart && !tuck) chosen.splice(chosen[1]?.startsWith('cloak_') ? 2 : 1, 0, overPart);      // after the cloak, which it lies over
      }
      const cloaked = overPart && chosen.some(part => part.startsWith('cloak_')) ? new Uint8Array(fw * fh) : null;
      const traitPose = !race && this.traits && this.meta.headFrames?.[key];
      // Hair that lies almost flush on a worn piece (a depth tie) flickered through the cloth. In the front views the worn piece
      // wins over hair that is only just nearer (`hairTie`): sleeves, chest and hands. From the back quarters the shoulder piece
      // includes a mantle across the upper back that the hair hangs over, and the walk cycle swung it in and out of the hair: there
      // the hair keeps its place over a shoulder piece that is only just nearer (`hairKeeps`). Hair clearly in front stays.
      const tracked = FRONT_DIRS.includes(dir) || BACK_DIRS.includes(dir), hairAt = tracked ? new Uint8Array(fw * fh) : null;
      for (const part of chosen) {
        const drawn = worn?.has(part) ? fallen + part : part;
        let f = this.source.parts[drawn][key];
        if (fit && !isBody(part)) f = this.source.fitted(race, race + '/' + drawn + '/' + key, key, part, f);
        const tie = isBody(part) || !tracked ? 0 : hairTie(dir, part), keeps = !isBody(part) && tracked && hairKeeps(dir, part);
        const markWeapon = weaponMask && part === weaponPart; // The weapon is last in SLOT_ORDER.
        for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
          const pixel = y * f.w + x, src = pixel * 4, dst = (f.y + y) * fw + f.x + x;
          if (!f.pixels[src + 3]) continue;
          // Wings or a tail are painted on the cloak wherever the cloak is what shows, and take the cloak's depth, so
          // everything worn later meets them exactly as it meets the cloak.
          const overCloak = cloaked !== null && part === overPart && cloaked[dst] === 1;
          if (!overCloak && f.z[pixel] > nearest[dst]) {
            if (!(tie && hairAt[dst] && f.z[pixel] - nearest[dst] < tie)) continue;
          } else if (keeps && hairAt[dst] && nearest[dst] - f.z[pixel] < BACK_HAIR_TIE) continue;
          if (cloaked && part.startsWith('cloak_')) cloaked[dst] = 1;
          if (hairAt) hairAt[dst] = isBody(part) && this.hairColours.has(f.pixels[src] * 65536 + f.pixels[src + 1] * 256 + f.pixels[src + 2]) ? 1 : 0;
          nearest[dst] = overCloak ? Math.min(f.z[pixel], nearest[dst]) : f.z[pixel];
          const packed = f.pixels[src] * 65536 + f.pixels[src + 1] * 256 + f.pixels[src + 2];
          const tint = (isBody(part) || part === overPart) && this.tint.get(packed);      // the tail is skin too
          const lut = this.tintLut.get(part);
          if (lut) {   // a recoloured piece: every colour is painted once and remembered
            let painted = lut.colours.get(packed);
            if (!painted) { painted = [...lut.paint(f.pixels[src], f.pixels[src + 1], f.pixels[src + 2]), 255]; lut.colours.set(packed, painted); }
            out.data.set(painted, dst * 4);
          } else out.data.set(tint ? [...tint, 255] : f.pixels.subarray(src, src + 4), dst * 4);
          if (markWeapon) weaponMask[dst] = 1;
          if (part === 'weapon_regearchainforged' && f.pixels[src] > 150 && f.pixels[src] > f.pixels[src + 2] * 1.4) {
            forge.set([255, 138, 46, 230], dst * 4);
          }
        }
        if (part === 'body' && traitPose)
          paintTraits(out.data, nearest, fw, fh, traitPose, this.traits[dir], this.skinColours, this.equipment.head === 'none');
      }
      if (fit) dropCrumbs(out.data, nearest, fw, fh, FIT_LOOSE);
      g.putImageData(out, 0, 0);
      if (weaponMask) canvas._enchant = window.WeaponEnchantArt.prepare(out, weaponMask, this.weaponTheme);
      if (this.equipment.weapon === 'regearchainforged') {
        const glow = document.createElement('canvas'); glow.width = fw; glow.height = fh;
        glow.getContext('2d').putImageData(new ImageData(forge, fw, fh), 0, 0); canvas._forge = glow;
      }
      canvas._px = out.data; canvas._z = nearest;     // the colours and depths, for MountArt to lay the rider into a mount
      canvas._scale = fit ? NORMAL_BODY_SCALE : this.bodyScale;      // a drawn Gnome body is already Gnome sized
      canvas._head = fit ? this.source.fits[race].portrait : null;
      canvas._seat = fit ? FIT_SEAT : 0;
      if (this.cache.size >= 96) this.cache.delete(this.cache.keys().next().value);
      this.cache.set(stored, canvas); return canvas;
    }
    draw(g, h, t, scale = 1.3) {
      const enchantArt = window.WeaponEnchantArt;
      const theme = enchantArt?.theme(h.weaponEnchant);
      if (theme !== this.weaponTheme) { this.weaponTheme = theme; this.cache.clear(); }
      scale *= this.meta.displayScale || 1;
      const C = this.meta.clips;
      const dying = h.dead && !h.ghost;
      let clip = 'idle', i = Math.floor(t * C.idle.fps) % C.idle.n;
      if (dying || h.isCorpse) { clip = 'die'; i = h.isCorpse ? C.die.n - 1 : Math.floor(h.deadT * C.die.fps); }
      else if (h.hurtT > 0) { clip = 'hurt'; i = Math.floor((1 - h.hurtT / .25) * C.hurt.n); }
      else if (h.atkT > 0) { clip = 'attack'; i = Math.floor(h.atkT / this.meta.attack.duration * C.attack.n); }
      else if (h.moving) { clip = 'walk'; i = Math.floor(h.walk) % C.walk.n; }
      let dir = MageSprite.direction(h.fx, h.fy);
      const dance = MageSprite.dancePose(h, this.look);
      if (dance) { clip = 'walk'; i = dance.frame % C.walk.n; dir = (dir + dance.turn + 8) % 8; }
      const [ax, ay] = this.meta.anchor;
      g.save(); g.imageSmoothingEnabled = false;
      if (h.dead && h.ghost) g.globalAlpha *= .45;
      g.scale(scale, scale);
      // Move the dressed figure as one unit; equipment stays fitted at every step/turn.
      if (dance && !window.Figures3D?.on) { g.translate(dance.x, dance.y); g.rotate(dance.lean); g.scale(1, dance.stretch); }
      const mark = !h.dead && !window.Figures3D?.on && dungeonMark(this.equipment);      // the 3D figures have the set's light on the ground instead
      if (mark) dungeonAura(g, mark, t, dir);
      if (window.Folk3D?.draw(this, g, h, t, scale, dance)) { g.restore(); return; }      // the same person as a 3D figure (Settings > Video > Character style)
      // Its pieces are on their way: nothing yet. The drawings are fetched when the models are switched off, or when the body itself will not load.
      if (this.artLater && (this.noModel || !solid())) this.fetchArt(); if (!this.source.parts.body) { g.restore(); return; }
      if (h.mounted && !h.dead && window.MountArt?.ready(h.mount)) {   // seated on the saddle: the rider's idle frame laid into the mount's frame
        const art = window.MountArt, moving = !!h.moving, mclip = art.clipFor(h.mount, moving), M = art.meta(h.mount), MC = M.clips[mclip];
        const mi = moving ? Math.floor(h.walk) % MC.n : Math.floor(t * MC.fps) % MC.n, ri = moving && this.equipment.cloak !== 'none' ? Math.floor(h.walk) % C.idle.n : moving ? 0 : Math.floor(t * C.idle.fps) % C.idle.n;
        const key = `mount/${h.mount}/${h.mountTint || 0}/${mclip}/${dir}/${mi}/${ri}`;
        let seat = this.cache.get(key);
        if (!seat) { const rider = this.frame('idle', dir, ri, true); seat = art.compose(rider, h.mount, mclip, dir, mi, h.mountTint || 0, rider._scale); if (this.cache.size >= 96) this.cache.delete(this.cache.keys().next().value); this.cache.set(key, seat); }
        g.fillStyle = 'rgba(9, 11, 15, .28)'; g.beginPath(); g.ellipse(0, 1, M.shadow[0], M.shadow[1], 0, 0, 6.283); g.fill();
        paint(g, seat, 0, 0, seat.width, seat.height, -ax, -ay - art.SHIFT, seat.width, seat.height);
        if (seat._enchant) enchantArt.draw(g, seat._enchant, -ax, -ay - art.SHIFT, t, false);
      } else {
        const frame = this.frame(clip, dir, i);
        g.scale(...frame._scale);
        paint(g, frame, 0, 0, frame.width, frame.height, -ax, -ay, frame.width, frame.height);
        if (frame._forge) {
          g.save(); g.globalCompositeOperation = 'screen';
          const still = h.dead || forgeReduced?.matches;
          g.globalAlpha *= still ? .22 : .22 + .14 * Math.sin(t * Math.PI * 5);
          paint(g, frame._forge, 0, 0, frame._forge.width, frame._forge.height, -ax, -ay, frame._forge.width, frame._forge.height); g.restore();
        }
        if (frame._enchant && !h.dead && !h.isCorpse) enchantArt.draw(g, frame._enchant, -ax, -ay, t, clip === 'attack');
      }
      g.restore();
    }
    portrait() {
      const model = window.Folk3D?.bust(this, 128); this.modelled = !!model; if (model) return model.toDataURL();
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      const frame = this.frame();
      const head = frame._head || (this.traits && this.equipment.head === 'none' && this.meta.headFrames?.['idle/0/0']);
      const crop = head ? [Math.round(head[0]) - 31, Math.round(head[1]) - RACE_APPEARANCE[this.look.race].portraitAbove, 62, 62]
        : this.meta.portrait || [56, 18, 48, 48];
      paint(g, frame, ...crop, 0, 0, 128, 128); return c.toDataURL();
    }
    static dancePose(h, look = h.look) {
      if (!Number.isFinite(h.danceT) || h.dead || h.isCorpse || h.hurtT > 0 || h.atkT > 0 || h.moving || h.mounted) return null;
      const female = look?.gender === 'female';
      const dances = RACIAL_DANCES.get(look?.race);
      if (dances) {
        const { step, poses } = female ? dances.female : dances.male;
        const phase = h.danceT / step % poses.length;
        const index = Math.floor(phase), fraction = phase - index;
        const pose = poses[index], next = poses[(index + 1) % poses.length];
        const ease = fraction * fraction * (3 - 2 * fraction);
        const blend = i => pose[i] + (next[i] - pose[i]) * ease;
        return { frame: pose[0], turn: pose[1], x: blend(2), y: blend(3),
          lean: blend(4) * Math.PI / 180, stretch: blend(5) };
      }
      // Four beats per phrase, at 120 BPM. Reversible footwork keeps the dancer in place.
      const beat = h.danceT * 2, phrase = beat % 4, pulse = Math.sin(beat * Math.PI * 2);
      if (female) {
        // Step-touch left/right, a hip sway, then an eight-way twirl on the last beat.
        const sway = Math.sin(beat * Math.PI);
        return { frame: [0, 1, 2, 1, 4, 5, 6, 5][Math.floor(beat * 4) % 8],
          turn: phrase >= 3 ? Math.floor((phrase - 3) * 8) : 0,
          x: sway * 5, y: -Math.abs(pulse) * 1.6, lean: sway * .09,
          stretch: 1 + pulse * .018 };
      }
      // A heel-toe shuffle with alternating shoulder rocks and a spring on each beat.
      const rock = Math.sin(beat * Math.PI);
      return { frame: [0, 2, 4, 2, 4, 6, 0, 6][Math.floor(beat * 4) % 8],
        turn: phrase < 1 ? 1 : phrase >= 2 && phrase < 3 ? -1 : 0,
        x: rock * 3, y: -Math.max(0, pulse) * 5, lean: -rock * .12,
        stretch: 1 - Math.max(0, -pulse) * .055 };
    }
    static direction(fx, fy) { return ((Math.round(-Math.atan2(fx - fy, fx + fy) / (Math.PI / 4)) % 8) + 8) % 8; }
    static skinPalette(look) { return RACE_APPEARANCE[look.race]?.skin || this.SKIN; }
    // `background` is for other players' sprites: they load one at a time, after your own, without blocking the page.
    static async load(look, { background = false } = {}) {
      const url = this.METADATA;
      let job = sources.get(url);
      if (!job) {
        job = createJob(background, (slicer, self) => loadSource(url, self));
        sources.set(url, job);
        job.promise.catch(() => { if (sources.get(url) === job) sources.delete(url); });
      } else if (!background) promote(job);
      return new this(await job.promise, look, background);
    }
  }
  MageSprite.GENERIC = GENERIC; MageSprite.hasGear = hasGear; MageSprite.resolveGear = resolve; MageSprite.tintMatrix = tintMatrix;
  MageSprite.DUNGEON_PALETTES = DUNGEON_PALETTES; MageSprite.dungeonMark = dungeonMark; MageSprite.dungeonAura = dungeonAura;
  MageSprite.HAIR = HAIR; MageSprite.SKIN = SKIN; MageSprite.ARMOR = ARMOR; MageSprite.WEAPON = WEAPON;
  MageSprite.RACES = Object.freeze(['human', ...RACIAL_ART]);
  MageSprite.equipment = equipment; MageSprite.TIERS = ['apprentice', 'runic'];
  MageSprite.METADATA = 'assets/mage_sprites.txt';
  // Every class has a second atlas set for a female character. `Base.Female` is the same class reading
  // `<class>_f_sprites.txt`, and `Base.variant(look)` picks the one that matches look.gender, so the usual check
  // "is this sprite the right class for this look?" (constructor === class) notices a change of gender as well.
  MageSprite.female = (Base, url) => { const Female = class extends Base {}; Female.METADATA = url; Base.Female = Female; return Female; };
  MageSprite.variant = function (look) { return look?.gender === 'female' && Object.hasOwn(this, 'Female') ? this.Female : this; };
  MageSprite.female(MageSprite, 'assets/mage_f_sprites.txt');
  MageSprite.bodyPart = bodyPart;      // which body layer is drawn under the worn head piece (tests/hat-hair-unit.cjs)
  window.MageSprite = MageSprite;
})();
