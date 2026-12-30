'use strict';
// Living water: one WebGL2 pass over the screen, blended onto the painted bed (landscape.js). It reads the same shore distance the ground
// was painted from, so depth, bank, foam and wet sand always agree. Without WebGL2, and in Low graphics, the painted bed stays as it is.
(() => {
  const VS = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;
  const FS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D shore, nz, refl; uniform vec2 view, cam, tile; uniform float bog, barren, calm, t, size, day, hasRefl;
float N(vec2 p) { return texture(nz, p).r; }
vec2 G(vec2 p) { return texture(nz, p).gb - .5; }                       // the noise's own slope, baked beside it
float D(vec2 p) { return texture(shore, p / size).r; }
vec2 world(vec2 s) { return vec2(s.x / tile.x + s.y / tile.y, s.y / tile.y - s.x / tile.x); }
float web(vec2 p, vec2 q) { return pow(max(0., 1. - abs(N(p) - N(q)) * 3.), 3.); }      // thin bright cells: torn foam, light on the sea bed

vec4 pondWater(vec2 s, vec2 w, float d) {
  float edge = smoothstep(-.03, .05, d); if (edge <= 0.) return vec4(0.);
  float z = smoothstep(.15, 2.6, d);
  // Peat and weed below, the sky lying on top: a small water is as dark as its bed and as bright as what it mirrors.
  vec3 body = mix(vec3(.33, .33, .19), vec3(.13, .25, .20), smoothstep(.0, 1.1, d)); body = mix(body, vec3(.050, .150, .165), z);
  if (bog > .5) { body = mix(vec3(.25, .19, .08), vec3(.10, .085, .040), smoothstep(.0, .9, d)); body = mix(body, vec3(.026, .040, .032), smoothstep(.1, 2.0, d)); }      // a fen: clear, and brown as tea
  if (barren > .5) body = mix(mix(vec3(.22, .37, .41), vec3(.10, .29, .36), smoothstep(.0, .8, d)), vec3(.035, .150, .215), z);      // among ice or glass: clear and blue, nothing grows in it
  if (barren > 1.5) body = mix(mix(vec3(.34, .66, .80), vec3(.13, .47, .73), smoothstep(.0, .8, d)), vec3(.045, .300, .610), z);      // meltwater on ice: the ice below drinks the red out of the light
  vec2 n = G(w * .11 + vec2(t * .011, t * .007)) + .8 * G(w * .25 + vec2(-t * .017, t * .012));
  // The breeze: everywhere a little, in broad soft-edged paws more. The ripples are level lines, close together far up the screen.
  float paw = smoothstep(.34, .72, N(w * .016 + vec2(t * .006, -t * .004)) * .7 + N(w * .045 + vec2(-t * .005, t * .006)) * .3), breeze = mix(.22, 1., paw) * mix(.7, 1., 1. - calm);
  vec2 lap = n * breeze;
  vec2 k = vec2(s.x * .00022, s.y * .00052) + lap * .010 + vec2(t * .0013, t * .0004);
  float cloud = smoothstep(.40, .78, N(k) * .75 + N(k * 2.1 + .3) * .25), up = mix(1. - uv.y, .5, calm);
  vec3 sky = mix(mix(vec3(.24, .46, .56), vec3(.42, .63, .70), up), vec3(.84, .89, .86), cloud * mix(.62, .26, bog));
  if (bog > .5) sky *= vec3(.58, .62, .50);
  float fres = mix(.10, .46, z) * mix(.84, 1.12, up) * mix(.6, 1., day) * (barren > 1.5 ? .40 : 1.); vec3 col = mix(body, sky * mix(.40, 1., day), fres);
  float a = mix(.42, .96, smoothstep(.0, 1.1, d));
  // What stands on the far bank hangs mirrored from the waterline, smeared downward and cut by the ripples.
  float h = 15. + 17. * N(vec2(s.x * .0105, 3.)) + 9. * N(vec2(s.x * .047, 9.)), wob = (lap.x * 26. + sin(s.y * .42 + t * 1.1 + s.x * .02) * 1.2) * smoothstep(.0, .7, d);
  float turf = smoothstep(-.14, .10, D(world(s + vec2(wob, -h)))) * smoothstep(-.01, .10, d); vec3 bank = (barren > .5 ? vec3(.17, .22, .25) : vec3(.085, .150, .070)) * mix(.45, 1., day);
  col = mix(col, bank, turf * .62); a = max(a, turf * .60);
  if (hasRefl > .5) {
    vec4 r = vec4(0.); float far = smoothstep(.0, 2., d); for (int i = 0; i < 5; i++) { float q = float(i) - 2.; r += texture(refl, uv + vec2(lap.x * .010 + q * lap.y * .006, lap.y * .010 + q * mix(.0012, .0052, far))); } r *= .2;
    float cut = 1. - .45 * smoothstep(.50, .66, N(vec2(s.x * .0032 + t * .003, s.y * .034 - t * .004))) * breeze, ra = r.a * .80 * smoothstep(.0, .12, d) * mix(1., .55, far) * cut; col = mix(col, r.rgb / max(r.a, .001) * .46 + vec3(.0, .025, .035), ra); a = max(a, ra);
  }
  vec2 e1 = vec2(s.x * .0030 + t * .0032, s.y * .0230 - t * .0040) + n * .012, e2 = vec2(s.x * .0047 - t * .0027, s.y * .0330 + t * .0030);
  float line = N(e1) * .5 + N(e2) * .5, off = smoothstep(.15, 1.0, d), rip = smoothstep(.52, .66, line) * breeze * off, dip = smoothstep(.48, .36, line) * breeze * off;
  col += sky * mix(.35, 1., day) * rip * .20; col *= 1. - dip * .20;
  float spark = smoothstep(.655, .70, line) * paw * smoothstep(.58, .72, N(vec2(s.x * .012 + t * .020, s.y * .04))) * z; col += mix(vec3(.55, .72, .95) * .5, vec3(1., .98, .88) * .62, day) * spark;
  float rim = smoothstep(.00, .03, d) * smoothstep(.10, .05, d) * smoothstep(.46, .66, N(w * .7 + t * .008)); col = mix(col, vec3(.80, .86, .78), rim * .20); a = max(a, rim * .22);
  col *= 1. - .30 * smoothstep(.30, .02, d);
  if (bog > .5) col *= mix(1., .80, smoothstep(.5, 2., d));      // open bog water swallows the light
  if (bog > .5) {      // duckweed: rafts of tiny leaves that crowd the bank and drift apart over the deep
    float raft = N(w * .028 + vec2(t * .0010, -t * .0007)) * .62 + N(w * .10 - vec2(t * .0012, t * .0004)) * .38, near = smoothstep(2.4, .25, d), cover = smoothstep(.62 - .15 * near, .74 - .15 * near, raft), leaf = N(w * 1.9 + n * .02), tiny = N(w * 3.7 + .4);
    float m = smoothstep(.40, .56, cover * 1.15 + (leaf - .5) * .95 - .10) * smoothstep(.02, .14, d) * step(.02, cover);
    vec3 weed = mix(vec3(.17, .25, .055), vec3(.47, .55, .17), smoothstep(.25, .75, tiny * .65 + leaf * .35)) * (.86 + .28 * N(w * .3)) * mix(.42, 1., day); col = mix(col, weed, m); a = max(a, m);
  }
  if (barren > 1.5) {      // frost: a shelf of ice grown out from the bank, broken off in a clean edge, and floes adrift beyond it
    float shelf = (N(w * .030 + 3.) - .36) * 3.4 + (N(w * .16) - .5) * .9, off = shelf - d, on = smoothstep(-.02, .02, off), fl = N(w * .075 + vec2(.4 + t * .0007, .2)) * .72 + N(w * .31) * .28 - .30 * smoothstep(1.1, 2.6, d), floe = smoothstep(.600, .612, fl) * smoothstep(.10, .30, -off) * smoothstep(.2, .5, d); float ice = max(on, floe);
    float cr = smoothstep(.020, .004, abs(N(w * .060 + 20.) - .5)) * .9 + smoothstep(.016, .003, abs(N(w * .13 + 5.) - .5)) * .5, frost = N(w * .22 + 8.) * .6 + N(w * 1.1) * .4, rimI = max(on * smoothstep(.10, .02, off), floe * smoothstep(.630, .612, fl));
    vec3 iceC = mix(vec3(.50, .70, .80), vec3(.86, .94, .97), smoothstep(.34, .64, frost)); iceC = mix(iceC, vec3(.96, .99, 1.), min(1., cr * .55 + rimI * .75)) * mix(.88, 1., day);
    float under = max(smoothstep(.22, .0, -off) * (1. - on), smoothstep(.585, .600, fl) * (1. - floe) * smoothstep(.10, .30, -off) * smoothstep(.2, .5, d)); col *= 1. - .42 * under; col = mix(col, iceC, ice * .95); a = max(a, ice * .97);
  }
  return vec4(col * a, a) * edge;
}

vec4 seaWater(vec2 s, vec2 w, float d) {
  // The point of the shore this water is heading for. Whatever belongs to one wave is looked up there, so it keeps its shape on the way in.
  vec2 g = vec2(D(w + vec2(1.7, 0.)) - D(w - vec2(1.7, 0.)), D(w + vec2(0., 1.7)) - D(w - vec2(0., 1.7))) / 3.4; g /= max(.55, length(g)); vec2 foot = w + g * clamp(d, -1., 5.);
  float along = N(foot * .011) * 3.2, beat = t * .150, fine = N(w * 1.5), lace = web(w * .150 + vec2(t * .0020, 0.), w * .163 + vec2(.3, t * .0024)), lace2 = web(w * .40 + .4, w * .43 - vec2(0., t * .003));
  // Swash: the wave that has just arrived runs up in long lobes, quickly, and drains back slowly.
  float ph0 = beat + along, cyc = fract(ph0), id0 = floor(ph0), run = cyc < .24 ? 1. - pow(1. - cyc / .24, 2.4) : pow(1. - (cyc - .24) / .76, 1.35);
  float hi = .20 + .78 * smoothstep(.28, .72, N(foot * .034 + id0 * vec2(.37, .61))), was = .20 + .78 * smoothstep(.28, .72, N(foot * .034 + (id0 - 1.) * vec2(.37, .61)));
  float reach = -.08 + hi * run, e = d + reach + (fine - .5) * .035;
  // Sand the waves have left wet: dark, and glossy enough near the water to hold the sky.
  float left = max(smoothstep(.0, .12, d - .08 + hi * (cyc > .24 ? 1. : run)) * smoothstep(.0, .24, cyc) * (1. - .50 * max(0., cyc - .24) / .76), smoothstep(.0, .12, d - .08 + was) * .50 * (1. - cyc)), gloss = smoothstep(.42, .0, -e) * left;
  vec3 sand = mix(vec3(.30, .215, .125), vec3(.66, .76, .80) * mix(.35, 1., day), gloss * (.34 + .22 * N(w * .22 + 4.))); float sa = left * .50; vec4 c = vec4(sand * sa, sa);
  if (e <= 0.) return c;
  vec2 q = w * .11, n = G(q + vec2(t * .011, t * .007)) + .8 * G(q * 2.3 + vec2(-t * .017, t * .012)) + .5 * G(q * 5.1 + vec2(t * .031, -t * .024));
  float broad = N(w * .0075 + vec2(t * .0008, -t * .0005)) - .5, z = smoothstep(.1, 3.2, d), far = smoothstep(3., 11., d + broad * 5.);
  vec3 body = mix(vec3(.50, .75, .66), vec3(.12, .52, .58), smoothstep(.0, 1.6, d)); body = mix(body, vec3(.050, .335, .465), z); body = mix(body, vec3(.030, .200, .325), far); body *= 1. + broad * .55 * z;
  // Swell: long ridges that turn toward the coast as they near it, light on the side that faces the sky, higher in sets.
  float bend = t * .62 + (N(w * .010 + 2.) - .5) * 7. + (N(w * .045) - .5) * 1.8, open = smoothstep(7., 12., d), sw = mix(sin(d * 1.25 + bend), sin(dot(w, vec2(.48, 1.10)) + bend), open), set = smoothstep(.30, .70, N(w * .0095 + vec2(t * .002, 5.))) * smoothstep(1.6, 4.5, d);
  vec3 col = body * (1. + sw * .21 * mix(.35, 1., set)) + n.y * .085 * vec3(.55, .85, .9) * mix(.5, 1., day);
  col += vec3(.10, .20, .21) * pow(max(0., sw), 6.) * set * .55 * mix(.45, 1., day);
  float caus = web(w * .62 + n * .12 + t * .008, w * .66 - n * .10 - t * .010); col += vec3(.20, .22, .14) * caus * smoothstep(1.7, .3, d) * day * .22;
  float a = mix(.26, .97, smoothstep(.0, 2.0, d));
  // Breakers. q runs from -.25 just ahead of a front to .75 behind it; id names the wave. Ahead lies its dark face, on the front the lit
  // lip, and foam only behind, where the wave has spilled, left lying on the water to thin into lace.
  float ph = d * .40 + ph0, id = floor(ph + .25), f = ph - id + (N(foot * .040 + id * vec2(.23, .47)) - .5) * .30 + (N(foot * .20 + id * .31) - .5) * .06;
  float spill = smoothstep(.24, .54, N(foot * .024 + id * vec2(.41, .17))), begin = 1.3 + 2.3 * spill, broke = smoothstep(begin + .25, begin - .55, d), high = smoothstep(4.6, 2.2, d) * smoothstep(-.05, .45, d) * (.45 + .55 * spill);
  float face = smoothstep(-.17, -.015, f) * smoothstep(.012, -.012, f) * high; col = mix(col, vec3(.045, .37, .43) * mix(.4, 1., day), face * .62); a = max(a, face * .80);
  float lip = smoothstep(-.012, .004, f) * smoothstep(.050, .010, f) * high * smoothstep(.18, .55, high); col += vec3(.20, .34, .30) * lip * .75 * mix(.4, 1., day);
  float wide = mix(.045, .30, broke * spill) * (.55 + .9 * N(foot * .11 + id * .13)), roll = smoothstep(-.010, .008, f) * smoothstep(wide, wide * .25, f + (fine - .5) * .13 + (lace - .35) * .07) * broke * (.66 + .34 * spill);
  float age = clamp(f / .62, 0., 1.), trail = f > .0 ? broke * pow(1. - age, .92) * (.48 + .52 * spill) : 0., foam = max(roll * (.80 + .20 * fine), smoothstep(1. - trail * .98, 1.28 - trail * .72, lace * .72 + lace2 * .34 + (fine - .5) * .2) * .86);
  foam *= smoothstep(-.02, .16, d + reach);
  // The swash carries the same foam up the sand: one bright smooth lip, a torn sheet behind it.
  float fresh = smoothstep(.0, .10, cyc) * (1. - smoothstep(.42, 1., cyc)), thick = .036 + .10 * N(foot * .13), front = smoothstep(.0, .018, e) * smoothstep(thick * 1.7, thick * .7, e) * mix(.35, 1., fresh);
  float sheet = smoothstep(.95, .05, e) * mix(.26, .97, fresh) * smoothstep(1.7, .6, d); foam = max(foam, max(front * .96, smoothstep(1. - sheet, 1.26 - sheet * .70, lace * .62 + lace2 * .46 + (fine - .5) * .18) * .84));
  float cap = smoothstep(.80, .97, sw) * smoothstep(.62, .74, N(w * vec2(.070, .055) + vec2(t * .003, -t * .002))) * set * smoothstep(4., 6.5, d) * smoothstep(.35, .70, lace + fine * .5); foam = max(foam, cap * .42);
  col = mix(col, mix(vec3(.84, .93, 1.), vec3(.955, .975, .955), day), foam); a = max(a, foam);
  float spark = smoothstep(.44, .56, n.x + n.y * .8) * smoothstep(.50, .74, N(w * .05 + vec2(t * .008, 0.))) * smoothstep(.9, 2.4, d) * (1. - foam); col += mix(vec3(.55, .72, .95) * .5, vec3(1., .97, .86) * .55, day) * spark;
  float edge = smoothstep(.0, .025, e); vec4 water = vec4(col * a, a) * edge; return water + c * (1. - water.a);
}

void main() {
  vec2 s = uv * view + cam, w = world(s), sh = texture(shore, w / size).rg; float d = -sh.r;
  if (d < -1.2) discard;
  o = sh.g > .5 ? pondWater(s, w, d) : seaWater(s, w, d);
}`;
  let cv = null, gl = null, prog = null, U = null, failed = false, nzTex, shoreTex, reflTex, software = false, known = false, shoreOf = null, rc = null, rg = null;
  function init() {
    cv = document.createElement('canvas'); gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) return false;
    const who = gl.getExtension('WEBGL_debug_renderer_info'); if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(who ? who.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))) software = !window.__waterAnyway;      // drawn by the processor: the water stands still, and stillwater.js paints it
    if (software) { gl.getExtension('WEBGL_lose_context')?.loseContext(); cv.width = cv.height = 1; gl = cv = null; return true; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error('water shader: ' + gl.getShaderInfoLog(s)); return s; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error('water link: ' + gl.getProgramInfoLog(prog));
    gl.useProgram(prog); U = {}; for (const k of ['shore', 'nz', 'refl', 'view', 'cam', 'tile', 't', 'size', 'day', 'hasRefl', 'calm', 'bog', 'barren']) U[k] = gl.getUniformLocation(prog, k);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const l = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    const T = Landscape.noiseTable, S = 256, px = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const at = (a, c) => T[((c + S) % S) * S + (a + S) % S], i = (y * S + x) * 4; px[i] = at(x, y) * 255; px[i + 1] = Math.max(0, Math.min(255, 127.5 + (at(x + 2, y) - at(x - 2, y)) * 620)); px[i + 2] = Math.max(0, Math.min(255, 127.5 + (at(x, y + 2) - at(x, y - 2)) * 620)); px[i + 3] = 255; }
    const tex = (unit, wrap) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return x; };
    shoreTex = tex(0, gl.CLAMP_TO_EDGE); nzTex = tex(1, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); reflTex = tex(2, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.uniform1i(U.shore, 0); gl.uniform1i(U.nz, 1); gl.uniform1i(U.refl, 2); gl.disable(gl.BLEND);
    const mine = cv; cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (cv !== mine) return; gl = null; cv = null; shoreOf = null; });
    return true;
  }
  function load(S) {
    if (shoreOf === S) return; shoreOf = S; const a = new Float32Array(S.n * S.n * 2); for (let i = 0; i < S.sd.length; i++) { a[i * 2] = S.sd[i] * .001; a[i * 2 + 1] = S.pond[i]; }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shoreTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, S.n, S.n, 0, gl.RG, gl.FLOAT, a); window.giveBack?.(a);
  }
  // The part of the screen with water on it, from a coarse walk over the shore field: a dry view costs nothing, a corner of a pond a corner.
  function wetRect(S, E) {
    const nx = 16, ny = 10; let x0 = 99, y0 = 99, x1 = -1, y1 = -1;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const [x, y] = E.s2w(E.VW * i / nx, E.VH * j / ny); if (Landscape.sdAt(S, x, y) < 1.9) { x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i); y1 = Math.max(y1, j); } }
    if (x1 < 0) return null; x0 = Math.max(0, x0 - 1) / nx * E.VW; y0 = Math.max(0, y0 - 1) / ny * E.VH; return [Math.floor(x0), Math.floor(y0), Math.ceil(Math.min(nx, x1 + 1) / nx * E.VW - x0), Math.ceil(Math.min(ny, y1 + 1) / ny * E.VH - y0)];
  }
  function up() { if (failed) return false; if (software) return true; try { if (!gl && !init()) failed = true; } catch (e) { console.warn(e.message); failed = true; } return !failed; }
  // Does the water move here? False on machines without a graphics chip, and once Landscape.pace has given up on it.
  const moving = (low, tier) => !low && tier < 2 && up() && !software;
  // One still frame over a ground chunk, for screens where the water does not move. x, y: the chunk's corner in world pixels.
  // (from, part: only that horizontal band of it, so a slow machine can spread one chunk over several frames; left, right: where in the band there is any water)
  function still(g, S, x, y, w, h, TW, TH, size, scale, from = 0, part = 1, left = 0, right = w) {
    if (!S.any || !up()) return; const top = Math.floor(h * from), end = Math.min(h, Math.ceil(h * (from + part))); y += top; h = end - top; x += left; w = Math.min(w, right) - left; if (w <= 0) return; if (software) { StillWater.paint(g, S, x, y, w, h, TW, TH, .5, left, top); return; } const k = Math.min(1, scale), W = Math.ceil(w * k), H = Math.ceil(h * k); cv.width = W; cv.height = H; load(S); gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST);
    gl.uniform2f(U.view, w, h); gl.uniform2f(U.cam, x, y); gl.uniform2f(U.tile, TW, TH); gl.uniform1f(U.t, 41.5); gl.uniform1f(U.size, size); gl.uniform1f(U.day, 1); gl.uniform1f(U.hasRefl, 0); gl.uniform1f(U.calm, 1); gl.uniform1f(U.bog, S.bog ? 1 : 0); gl.uniform1f(U.barren, S.ice ? 2 : S.barren ? 1 : 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); g.save(); g.beginPath(); g.rect(left, top, w, h); g.clip(); g.drawImage(cv, left, top, W / k, H / k); g.restore();
  }
  function draw(g, E) {                     // E: { VW, VH, cam: [x, y] of the screen's corner, TW, TH, t, px, S, size, s2w, w2s, day, mirror }
    const S = E.S; if (failed || !S?.any || E.low) return false; const wet = wetRect(S, E); if (!wet) return false;
    if (!up() || software) return false;
    const k = Math.min(1, E.px) * (E.px > 1.25 ? .85 : 1) * (E.tier ? .6 : 1), w = Math.max(2, Math.round(E.VW * k)), h = Math.max(2, Math.round(E.VH * k)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    load(S); gl.viewport(0, 0, w, h); const R = wet.map(v => v * k), ry = Math.max(0, Math.floor(h - R[1] - R[3])); gl.enable(gl.SCISSOR_TEST); let has = 0;
    if (E.mirror?.length) {
      const m = .4, W = Math.ceil(E.VW * m), H = Math.ceil(E.VH * m); if (!rc) { rc = document.createElement('canvas'); rg = rc.getContext('2d'); } if (rc.width !== W || rc.height !== H) { rc.width = W; rc.height = H; }
      rg.setTransform(m, 0, 0, m, 0, 0); rg.clearRect(0, 0, E.VW, E.VH);
      for (const o of E.mirror) { const [sx, sy] = E.w2s(o.x, o.y), f = o.flat; if (sx + f.x > E.VW || sx + f.x + f.w < 0 || sy > E.VH + 40 || sy - f.y < 0) continue; has = 1; rg.save(); rg.translate(sx, sy); rg.scale(o.flip ? -1 : 1, -.82); rg.drawImage(f.c, f.x, f.y, f.w, f.h); rg.restore(); }
      if (has) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, reflTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, rc); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); }
    }
    gl.uniform2f(U.view, E.VW, E.VH); gl.uniform2f(U.cam, E.cam[0], E.cam[1]); gl.uniform2f(U.tile, E.TW, E.TH); gl.uniform1f(U.t, E.t % 5000); gl.uniform1f(U.size, E.size); gl.uniform1f(U.day, E.day); gl.uniform1f(U.hasRefl, has); gl.uniform1f(U.calm, 0); gl.uniform1f(U.bog, S.bog ? 1 : 0); gl.uniform1f(U.barren, S.ice ? 2 : S.barren ? 1 : 0);
    gl.clearColor(0, 0, 0, 0); gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(R[0]), ry, Math.ceil(R[2]) + 1, Math.ceil(R[3]) + 1); gl.drawArrays(gl.TRIANGLES, 0, 3); g.drawImage(cv, 0, 0, E.VW, E.VH); return true;
  }
  window.Water = { draw, still, moving, get canvas() { return cv; }, get software() { if (!known) { up(); known = true; } return software && !failed; }, get ready() { return (!!gl || software) && !failed; }, get failed() { return failed; } };
})();
