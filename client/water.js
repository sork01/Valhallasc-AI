'use strict';
// Living water: one WebGL2 pass over the screen, blended onto the painted bed (landscape.js). It reads the same shore distance the ground
// was painted from, so depth, bank, foam and wet sand always agree. Without WebGL2, and in Low graphics, the painted bed stays as it is.
(() => {
  const VS = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;
  const FS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D shore, nz, refl; uniform vec2 view, cam, tile; uniform float calm, t, size, day, glow, hasRefl;
float N(vec2 p) { return texture(nz, p).r; }
vec2 G(vec2 p) { return texture(nz, p).gb - .5; }                       // the noise's own slope, baked beside it
void main() {
  vec2 s = uv * view + cam, w = vec2(s.x / tile.x + s.y / tile.y, s.y / tile.y - s.x / tile.x);
  vec2 sh = texture(shore, w / size).rg; float d = -sh.r, pond = smoothstep(.35, .65, sh.g);
  if (d < -1.2) discard;
  vec4 c = vec4(0.);
  // Slopes of three wave trains that cross each other at different speeds; never the same picture twice.
  vec2 q = w * .11, n = G(q * 1.0 + vec2(t * .011, t * .007)) + .8 * G(q * 2.3 + vec2(-t * .017, t * .012)) + .55 * G(q * 5.1 + vec2(t * .031, -t * .024));
  float h = N(q * 1.4 + n * .05 + vec2(t * .009, -t * .006));
  if (pond > .5) {
    float edge = smoothstep(-.03, .05, d); if (edge <= 0.) discard;
    float z = smoothstep(.2, 2.7, d);
    vec3 body = mix(vec3(.30, .35, .23), vec3(.11, .30, .33), smoothstep(.0, 1.3, d)); body = mix(body, vec3(.040, .200, .285), z);
    // A pond is a mirror first: the sky's own soft light, brighter away from the viewer, with slow cloud shapes; the ripples only bend it.
    vec2 lap = n * smoothstep(.35, .75, N(w * .05 + vec2(t * .010, -t * .007)));                 // cat's-paws: patches of breeze, still water between
    vec2 k = vec2(s.x * .00030, s.y * .00075) + lap * .012 + vec2(t * .0016, t * .0004);
    float cloud = smoothstep(.46, .74, N(k) * .72 + N(k * 2.3 + .3) * .28), up = mix(1. - uv.y, .5, calm);
    vec3 sky = mix(mix(vec3(.20, .43, .60), vec3(.36, .60, .72), up), vec3(.86, .91, .90), cloud * .80);
    float fres = mix(.10, .46, z) * mix(.80, 1.15, up) * mix(.6, 1., day); vec3 col = mix(body, sky * mix(.40, 1., day), fres);
    float a = mix(.34, .95, smoothstep(.0, 1.6, d));
    if (hasRefl > .5) { vec4 r = texture(refl, uv + lap * vec2(.007, .016) * smoothstep(0., .8, d) + vec2(sin(s.y * .22 + t * 1.3) * .0009, 0.)); float ra = r.a * .74 * smoothstep(.0, .30, d); col = mix(col, r.rgb / max(r.a, .001) * .50 + vec3(.0, .04, .055), ra); a = max(a, ra); }
    // Ripples: fine level lines that come and go with the breeze.
    vec2 e1 = vec2(s.x * .0030 + t * .0032, s.y * .0230 - t * .0040) + n * .012, e2 = vec2(s.x * .0043 - t * .0027, s.y * .0310 + t * .0030);
    float breeze = smoothstep(.44, .66, N(w * .042 + vec2(t * .012, -t * .006))), line = N(e1) * .5 + N(e2) * .5, rip = smoothstep(.565, .635, line) * breeze * smoothstep(.3, 1.3, d), dip = smoothstep(.44, .36, line) * breeze * smoothstep(.3, 1.3, d);
    col += mix(vec3(.10, .15, .21), vec3(.13, .17, .165), day) * rip; col *= 1. - dip * .16;
    float spark = smoothstep(.66, .70, line) * breeze * smoothstep(.56, .70, N(vec2(s.x * .012 + t * .020, s.y * .04))) * z; col += mix(vec3(.55, .72, .95) * .55, vec3(1., .98, .88) * .8, day) * spark;
    float rim = smoothstep(.00, .04, d) * smoothstep(.13, .06, d) * smoothstep(.42, .62, N(q * 6. + t * .008)); col = mix(col, vec3(.84, .90, .80), rim * .22); a = max(a, rim * .25);
    col *= 1. - .34 * smoothstep(.34, .02, d);
    c = vec4(col * a, a) * edge;
  } else {
    float slow = N(w * .035 + 7.) * 9., beat = t * .52 + slow, reach = .16 + .26 * sin(beat) + .07 * sin(beat * 2.3 + 1.);      // how far the swash has run up the sand
    float lace = N(w * .55 + n * .10 + vec2(0., t * .010)), fine = N(w * 1.5 - n * .06 - t * .014), e = d + reach + (lace - .5) * .34;
    // Sand the last wave left wet: dark, with a sheen where it thins.
    float wet = smoothstep(-.62, -.22, d + (lace - .5) * .3) * (1. - smoothstep(.0, .05, e)); c = vec4(vec3(.20, .15, .09) * .34, .34) * wet;
    if (e > 0.) {
      float z = smoothstep(.1, 3.4, d), far = smoothstep(3., 11., d);
      vec3 body = mix(vec3(.50, .76, .66), vec3(.13, .52, .60), smoothstep(.0, 1.7, d)); body = mix(body, vec3(.055, .33, .48), z); body = mix(body, vec3(.035, .205, .33), far);
      // Long swell runs obliquely to the shore, broken by noise into short crests.
      float sp = dot(w, vec2(.80, .62)) * 2.1 + t * .85 + (N(w * .13 + 2.) - .5) * 7. + (fine - .5) * .9, sw = sin(sp), crest = smoothstep(.80, 1., sw) * smoothstep(.48, .64, N(w * vec2(.10, .17) + vec2(t * .008, 3.)));
      vec3 col = body * (1. + sw * .055 * smoothstep(.5, 3., d)) + n.y * .11 * vec3(.55, .85, .9); col += vec3(.13, .22, .22) * crest * .62 * mix(.45, 1., day);
      float caus = pow(1. - abs(N(w * .62 + n * .12 + t * .008) - N(w * .66 - n * .10 - t * .010)) * 2.4, 9.); col += vec3(.20, .22, .14) * max(0., caus) * smoothstep(1.9, .3, d) * day * .55;
      float a = mix(.30, .97, smoothstep(.0, 2.2, d));
      // Breakers: fronts that steepen and close in on the beach, crisp ahead and dissolving into lace behind.
      float ph = d * .62 + t * .20 + slow * .13 + (N(w * .12) - .5) * .85, f = fract(ph), id = floor(ph), strength = .45 + .55 * fract(sin(id * 12.98) * 43758.5);
      float zone = smoothstep(3.6, 1.6, d) * smoothstep(.0, .35, d), front = smoothstep(.0, .035, f) * smoothstep(.10 + .10 * zone, .045, f), trail = smoothstep(.02, .10, f) * smoothstep(.62, .10, f) * smoothstep(.50, .66, lace * .55 + fine * .45);
      float foam = zone * strength * max(front * smoothstep(.34, .50, fine * .4 + lace * .6), trail * .75);
      // The swash: a white lobed edge and torn lace that thins out behind it.
      float lip = smoothstep(.0, .02, e) * smoothstep(.11, .04, e), sheet = smoothstep(.75, .05, e) * smoothstep(.47, .60, lace * .5 + fine * .5); foam = max(foam, max(lip * .95, sheet * .70));
      float cap = smoothstep(.72, .80, N(w * .21 + vec2(t * .010, -t * .006))) * crest * smoothstep(3., 6., d); foam = max(foam, cap * .42);
      col = mix(col, vec3(.95, .975, .95) * mix(.55, 1., day), foam); a = max(a, foam);
      float spark = smoothstep(.42, .54, n.x + n.y * .8) * smoothstep(.52, .72, h) * smoothstep(.8, 2., d); col += mix(vec3(.55, .72, .95) * .5, vec3(1., .97, .86) * .6, day) * spark;
      float edge = smoothstep(.0, .03, e); vec4 water = vec4(col * a, a) * edge; c = water + c * (1. - water.a);
    }
  }
  o = c;
}`;
  let cv = null, gl = null, prog = null, U = null, failed = false, nzTex, shoreTex, reflTex, software = false, shoreOf = null, rc = null, rg = null;
  function init() {
    cv = document.createElement('canvas'); gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) return false;
    const who = gl.getExtension('WEBGL_debug_renderer_info'); if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(who ? who.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))) software = !window.__waterAnyway;      // drawn by the processor: only good for still water
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error('water shader: ' + gl.getShaderInfoLog(s)); return s; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error('water link: ' + gl.getProgramInfoLog(prog));
    gl.useProgram(prog); U = {}; for (const k of ['shore', 'nz', 'refl', 'view', 'cam', 'tile', 't', 'size', 'day', 'hasRefl', 'calm']) U[k] = gl.getUniformLocation(prog, k);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const l = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    const T = Landscape.noiseTable, S = 256, px = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const at = (a, c) => T[((c + S) % S) * S + (a + S) % S], i = (y * S + x) * 4; px[i] = at(x, y) * 255; px[i + 1] = Math.max(0, Math.min(255, 127.5 + (at(x + 2, y) - at(x - 2, y)) * 620)); px[i + 2] = Math.max(0, Math.min(255, 127.5 + (at(x, y + 2) - at(x, y - 2)) * 620)); px[i + 3] = 255; }
    const tex = (unit, wrap) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return x; };
    shoreTex = tex(0, gl.CLAMP_TO_EDGE); nzTex = tex(1, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); reflTex = tex(2, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.uniform1i(U.shore, 0); gl.uniform1i(U.nz, 1); gl.uniform1i(U.refl, 2); gl.disable(gl.BLEND);
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; cv = null; shoreOf = null; });
    return true;
  }
  function load(S) {
    if (shoreOf === S) return; shoreOf = S; const a = new Float32Array(S.n * S.n * 2); for (let i = 0; i < S.sd.length; i++) { a[i * 2] = S.sd[i]; a[i * 2 + 1] = S.pond[i]; }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shoreTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, S.n, S.n, 0, gl.RG, gl.FLOAT, a);
  }
  // The part of the screen with water on it, from a coarse walk over the shore field: a dry view costs nothing, a corner of a pond a corner.
  function wetRect(S, E) {
    const nx = 16, ny = 10; let x0 = 99, y0 = 99, x1 = -1, y1 = -1;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const [x, y] = E.s2w(E.VW * i / nx, E.VH * j / ny); if (Landscape.sdAt(S, x, y) < 1.9) { x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i); y1 = Math.max(y1, j); } }
    if (x1 < 0) return null; x0 = Math.max(0, x0 - 1) / nx * E.VW; y0 = Math.max(0, y0 - 1) / ny * E.VH; return [Math.floor(x0), Math.floor(y0), Math.ceil(Math.min(nx, x1 + 1) / nx * E.VW - x0), Math.ceil(Math.min(ny, y1 + 1) / ny * E.VH - y0)];
  }
  function up() { if (failed) return false; try { if (!gl && !init()) failed = true; } catch (e) { console.warn(e.message); failed = true; } return !failed; }
  // Does the water move here? False on machines without a graphics chip, and once Landscape.pace has given up on it.
  const moving = (low, tier) => !low && tier < 2 && up() && !software;
  // One still frame over a ground chunk, for screens where the water does not move. x, y: the chunk's corner in world pixels.
  // (from, part: only that horizontal band of it, so a slow machine can spread one chunk over several frames)
  function still(g, S, x, y, w, h, TW, TH, size, scale, from = 0, part = 1) {
    if (!S.any || !up()) return; const top = Math.floor(h * from), end = Math.min(h, Math.ceil(h * (from + part))); y += top; h = end - top; const W = Math.ceil(w * Math.min(1, scale)), H = Math.ceil(h * Math.min(1, scale)); cv.width = W; cv.height = H; load(S); gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST);
    gl.uniform2f(U.view, w, h); gl.uniform2f(U.cam, x, y); gl.uniform2f(U.tile, TW, TH); gl.uniform1f(U.t, 41.5); gl.uniform1f(U.size, size); gl.uniform1f(U.day, 1); gl.uniform1f(U.hasRefl, 0); gl.uniform1f(U.calm, 1); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); g.save(); g.beginPath(); g.rect(0, top, w, h); g.clip(); g.drawImage(cv, 0, top, W / Math.min(1, scale), H / Math.min(1, scale)); g.restore();
  }
  function draw(g, E) {                     // E: { VW, VH, cam: [x, y] of the screen's corner, TW, TH, t, px, S, size, s2w, w2s, day, mirror }
    const S = E.S; if (failed || !S?.any || E.low) return false; const wet = wetRect(S, E); if (!wet) return false;
    if (!up() || software) return false;
    const k = Math.min(1, E.px) * (E.px > 1.25 ? .85 : 1) * (E.tier ? .6 : 1), w = Math.max(2, Math.round(E.VW * k)), h = Math.max(2, Math.round(E.VH * k)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    load(S); gl.viewport(0, 0, w, h); const R = wet.map(v => v * k), ry = Math.max(0, Math.floor(h - R[1] - R[3])); gl.enable(gl.SCISSOR_TEST); let has = 0;
    if (E.mirror?.length) {
      const m = .4, W = Math.ceil(E.VW * m), H = Math.ceil(E.VH * m); if (!rc) { rc = document.createElement('canvas'); rg = rc.getContext('2d'); } if (rc.width !== W || rc.height !== H) { rc.width = W; rc.height = H; }
      rg.setTransform(m, 0, 0, m, 0, 0); rg.clearRect(0, 0, E.VW, E.VH);
      for (const o of E.mirror) { const [sx, sy] = E.w2s(o.x, o.y), f = o.flat; if (sx + f.x > E.VW || sx + f.x + f.w < 0 || sy > E.VH + 40 || sy - f.y < 0) continue; has = 1; rg.save(); rg.translate(sx, sy); rg.scale(1, -.82); rg.drawImage(f.c, f.x, f.y, f.w, f.h); rg.restore(); }
      if (has) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, reflTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, rc); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); }
    }
    gl.uniform2f(U.view, E.VW, E.VH); gl.uniform2f(U.cam, E.cam[0], E.cam[1]); gl.uniform2f(U.tile, E.TW, E.TH); gl.uniform1f(U.t, E.t % 5000); gl.uniform1f(U.size, E.size); gl.uniform1f(U.day, E.day); gl.uniform1f(U.hasRefl, has); gl.uniform1f(U.calm, 0);
    gl.clearColor(0, 0, 0, 0); gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(R[0]), ry, Math.ceil(R[2]) + 1, Math.ceil(R[3]) + 1); gl.drawArrays(gl.TRIANGLES, 0, 3); g.drawImage(cv, 0, 0, E.VW, E.VH); return true;
  }
  window.Water = { draw, still, moving, get canvas() { return cv; }, get ready() { return !!gl && !failed; }, get failed() { return failed; } };
})();
