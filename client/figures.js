'use strict';
// The figures: people, monsters, mounts and gear are drawn from small pixel pictures. Each frame is painted over once, when it is first shown:
// contours become smooth, neighbouring tones of one material melt into shading, black outlines turn into a thin dark edge of the colour beside them,
// and the light comes from the upper left as everywhere else. Finished frames are kept (least recently used go first).
(() => {
  const VERT = `#version 300 es
  out vec2 u; void main(){ vec2 p=vec2(gl_VertexID%2,gl_VertexID/2)*2.; u=p; gl_Position=vec4(p*2.-1.,0,1); }`;
  // First pass, twice the size: corners are cut where two neighbours agree, so slanting lines hold together.
  const PASS1 = `#version 300 es
  precision highp float; uniform sampler2D T; uniform ivec2 N; out vec4 o;
  vec4 at(ivec2 p){ return p.x<0||p.y<0||p.x>=N.x||p.y>=N.y?vec4(0):texelFetch(T,p,0); }
  float far(vec4 a,vec4 b){ vec3 d=(a.rgb-b.rgb)*vec3(.55,.75,.40); return a.a<.1&&b.a<.1?0.:length(d)+abs(a.a-b.a)*1.5; }
  bool same(vec4 a,vec4 b){ return far(a,b)<.07; }
  void main(){ ivec2 q=ivec2(gl_FragCoord.xy), p=q/2; vec4 e=at(p); bool r=(q.x&1)==1, d=(q.y&1)==1;
    vec4 h=at(p+ivec2(r?1:-1,0)), v=at(p+ivec2(0,d?1:-1)), h2=at(p+ivec2(r?-1:1,0)), v2=at(p+ivec2(0,d?-1:1)), k=at(p+ivec2(r?1:-1,d?1:-1));
    bool cut=same(h,v)&&!same(h,v2)&&!same(v,h2); float eh=dot(h.rgb,vec3(.3,.59,.11)), ee=dot(e.rgb,vec3(.3,.59,.11)); bool line=h.a>.5&&e.a>.5&&eh<ee-.12; o = cut&&(line||!same(e,k)||same(h,k)) ? h : e; }`;
  // Second pass, the size on the screen: every point asks the pixels round it which material it belongs to, then mixes only within that material.
  const PASS2 = `#version 300 es
  precision highp float; uniform sampler2D T; uniform ivec2 N; uniform float K; uniform vec3 S; in vec2 u; out vec4 o;
  vec4 at(ivec2 p){ return p.x<0||p.y<0||p.x>=N.x||p.y>=N.y?vec4(0):texelFetch(T,p,0); }
  float far(vec4 a,vec4 b){ if(a.a<.1&&b.a<.1) return 0.; vec3 d=(a.rgb-b.rgb)*vec3(.55,.75,.40); return length(d)+abs(a.a-b.a)*1.5; }
  float lum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
  float kin(vec4 a,vec4 b){ float f=far(a,b); if(a.a<.5||b.a<.5) return f; float p=max(a.r,max(a.g,a.b)), q=max(b.r,max(b.g,b.b)); if(p<.2||q<.2) return f; return f*mix(.58,1.,smoothstep(.06,.26,length(a.rgb/p-b.rgb/q))); }
  float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  void main(){ vec2 P=gl_FragCoord.xy/K*2.; ivec2 b=ivec2(floor(P-.5)); if(at(b).a+at(b+1).a+at(b+ivec2(1,0)).a+at(b+ivec2(0,1)).a+at(b+ivec2(-1,-1)).a+at(b+ivec2(2,2)).a+at(b+ivec2(2,-1)).a+at(b+ivec2(-1,2)).a<.05){ o=vec4(0); return; } vec4 c[36]; float w[36],w2[36]; int n=0;
    for(int y=-2;y<=3;y++) for(int x=-2;x<=3;x++){ ivec2 q=b+ivec2(x,y); vec2 d=vec2(q)+.5-P; float r=dot(d,d); c[n]=at(q); bool rim=c[n].a>.5&&lum(c[n].rgb)<.13&&(at(q+ivec2(2,0)).a<.1||at(q-ivec2(2,0)).a<.1||at(q+ivec2(0,2)).a<.1||at(q-ivec2(0,2)).a<.1); float L=lum(c[n].rgb); vec4 l1=at(q+ivec2(3,0)),l2=at(q-ivec2(3,0)),l3=at(q+ivec2(0,3)),l4=at(q-ivec2(0,3)); bool dot1=c[n].a>.5&&L>.3&&((lum(l1.rgb)<L-.18&&lum(l2.rgb)<L-.18)||(lum(l3.rgb)<L-.18&&lum(l4.rgb)<L-.18)), ink=c[n].a>.5&&L<.13; w[n]=exp(-r/1.35)*(rim?.62:ink?.82:dot1?1.45:1.); w2[n]=exp(-r/4.6); n++; }
    float best=-1.,next=0.; int bi=0,ni=0; float sc[16]; int id[16]; int m=0;
    for(int y=1;y<=4;y++) for(int x=1;x<=4;x++){ int j=y*6+x; bool seen=false; for(int i=0;i<m;i++) if(c[id[i]]==c[j]){ seen=true; break; } if(seen) continue; float s=0.; for(int i=0;i<36;i++) s+=w[i]*(1.-smoothstep(.05,.17,kin(c[i],c[j]))); sc[m]=s; id[m]=j; if(s>best){best=s;bi=j;} m++; }
    for(int i=0;i<m;i++) if(sc[i]>next&&far(c[id[i]],c[bi])>.13){ next=sc[i]; ni=id[i]; }
    vec4 A=vec4(0),B=vec4(0),D=vec4(0); float a=0.,bb=0.,dd=0.;
    for(int i=0;i<36;i++){ float fa=1.-smoothstep(.10,.34,kin(c[i],c[bi])), fb=next>0.?1.-smoothstep(.10,.34,kin(c[i],c[ni])):0.; A+=c[i]*w2[i]*fa; a+=w2[i]*fa; B+=c[i]*w2[i]*fb; bb+=w2[i]*fb; if(c[i].a>.5&&lum(c[i].rgb)>.15){ D+=c[i]*w2[i]; dd+=w2[i]; } }
    A/=max(a,1e-4); B/=max(bb,1e-4); if(c[bi].a<.1) A=vec4(0); if(c[ni].a<.1||next<=0.) B=next<=0.?A:vec4(0);
    vec3 edge=dd>0.?D.rgb/dd*.36:vec3(.06); float da=A.a*(1.-smoothstep(.07,.16,lum(A.rgb))), db=B.a*(1.-smoothstep(.07,.16,lum(B.rgb))); A.rgb=mix(A.rgb,edge,da*.8); B.rgb=mix(B.rgb,edge,db*.8);
    float t=clamp(.5+(best-next)/max(best+next,1e-4)*K*.95,0.,1.); vec4 q=mix(vec4(B.rgb*B.a,B.a),vec4(A.rgb*A.a,A.a),t); if(q.a<.004){ o=vec4(0); return; } vec3 col=q.rgb/q.a;
    vec2 g=vec2(0); float open=0.; for(int i=0;i<8;i++){ float an=float(i)*.7854+.39; vec2 d=vec2(cos(an),sin(an)); float s1=at(ivec2(floor(P+d*3.2))).a, s2=at(ivec2(floor(P+d*7.5))).a; g-=d*(s1*.6+s2*.4); open+=1.-s2; }
    float l=dot(g/2.67,vec2(-.60,.80)), v=1.-(P.y+S.y)/S.z; col*=1.+clamp(l,-.9,1.)*.24; col+=max(0.,l)*vec3(.050,.046,.034)*smoothstep(.05,.4,lum(col)); col*=mix(1.05,.90,v); col*=1.+(noise((P+S.xy)*.9)-.5)*.035+(noise((P+S.xy)*2.7)-.5)*.02;
    float y=lum(col); col=mix(vec3(y),col,.93); o=vec4(clamp(col,0.,1.)*q.a,q.a); }`;
  let gl = null, p1, p2, tex, mid, fbo, midW = 0, midH = 0, dead = false;
  function start() {
    if (gl || dead) return !!gl; const c = document.createElement('canvas'); c.width = c.height = 64; c.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; }); c.addEventListener('webglcontextrestored', () => { gl = null; });
    const g = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: false }); if (!g) { dead = true; return false; }
    const make = src => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, src]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error('figures: ' + g.getShaderInfoLog(h)); g.attachShader(p, h); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error('figures: ' + g.getProgramInfoLog(p)); return { p, T: g.getUniformLocation(p, 'T'), N: g.getUniformLocation(p, 'N'), K: g.getUniformLocation(p, 'K'), S: g.getUniformLocation(p, 'S') }; };
    const near = () => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.NEAREST], [g.TEXTURE_MAG_FILTER, g.NEAREST], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); return t; };
    try { const info = g.getExtension('WEBGL_debug_renderer_info'); soft = !!info && /swiftshader|llvmpipe|basic render|software/i.test(g.getParameter(info.UNMASKED_RENDERER_WEBGL)); p1 = make(PASS1); p2 = make(PASS2); } catch (e) { console.warn(e.message); dead = true; return false; } tex = near(); mid = near(); fbo = g.createFramebuffer(); g.bindVertexArray(g.createVertexArray()); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); midW = midH = 0; gl = g; return true;
  }
  // Paint w x h pixels (straight RGBA bytes) at k times their size; the picture is left in gl.canvas, upside up.
  function repaint(data, w, h, k, at) {
    const W = Math.round(w * k), H = Math.round(h * k), g = gl, c = g.canvas; if (c.width < W || c.height < H) { c.width = Math.max(c.width, W); c.height = Math.max(c.height, H); }
    g.disable(g.BLEND); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tex); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, data);
    g.bindTexture(g.TEXTURE_2D, mid); if (midW !== w * 2 || midH !== h * 2) { g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, midW = w * 2, midH = h * 2, 0, g.RGBA, g.UNSIGNED_BYTE, null); }
    g.bindFramebuffer(g.FRAMEBUFFER, fbo); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, mid, 0); g.viewport(0, 0, w * 2, h * 2); g.useProgram(p1.p); g.bindTexture(g.TEXTURE_2D, tex); g.uniform1i(p1.T, 0); g.uniform2i(p1.N, w, h); g.drawArrays(g.TRIANGLES, 0, 3);
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, W, H); g.useProgram(p2.p); g.bindTexture(g.TEXTURE_2D, mid); g.uniform1i(p2.T, 0); g.uniform2i(p2.N, w * 2, h * 2); g.uniform1f(p2.K, k); g.uniform3f(p2.S, at[0] * 2, at[1] * 2, at[2] * 2); g.drawArrays(g.TRIANGLES, 0, 3); return [W, H];
  }
  // The same painter for a machine without a graphics chip: plain arithmetic, twice the size, a lighter mix. (A simulated chip takes hundreds of milliseconds for one figure.)
  let B2 = new Uint32Array(0), lumA, blur1, blur2; const GR = new Float32Array(256); { let x = 77; for (let i = 0; i < 256; i++) { x = x * 1103515245 + 12345 & 0x7fffffff; GR[i] = 1 + ((x >> 8) % 1000 / 1000 - .5) * .045; } }
  const farI = (a, b) => { const aa = a >>> 24, ba = b >>> 24; if (aa < 26 && ba < 26) return 0; const r = ((a & 255) - (b & 255)) * .55, g = ((a >> 8 & 255) - (b >> 8 & 255)) * .75, l = ((a >> 16 & 255) - (b >> 16 & 255)) * .40; return Math.sqrt(r * r + g * g + l * l) + Math.abs(aa - ba) * 1.5; };      // 0..255 per channel
  const lumI = a => (a & 255) * .3 + (a >> 8 & 255) * .59 + (a >> 16 & 255) * .11;
  function plainPaint(A, w, h, foot, tall) {      // A: straight RGBA words from the top row down -> ImageData, 2w x 2h
    const W = w * 2, H = h * 2, n = W * H; if (B2.length < n) { const n0 = n; { const n = Math.max(n0, 90000);  B2 = new Uint32Array(n); lumA = new Float32Array(n); blur1 = new Float32Array(n); blur2 = new Float32Array(n); } } const at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : A[y * w + x], same = (a, b) => a === b || farI(a, b) < 18;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = A[y * w + x], u = at(x, y - 1), d = at(x, y + 1), l = at(x - 1, y), r = at(x + 1, y), i = y * 2 * W + x * 2; if (e === u && e === d && e === l && e === r) { B2[i] = B2[i + 1] = B2[i + W] = B2[i + W + 1] = e; continue; }
      const ee = lumI(e), ea = e >>> 24, one = (H0, V0, H2, V2, K) => { if (!(same(H0, V0) && !same(H0, V2) && !same(V0, H2))) return e; const line = H0 >>> 24 > 127 && ea > 127 && lumI(H0) < ee - 30; return line || !same(e, K) || same(H0, K) ? H0 : e; };
      B2[i] = one(l, u, r, d, at(x - 1, y - 1)); B2[i + 1] = one(r, u, l, d, at(x + 1, y - 1)); B2[i + W] = one(l, d, r, u, at(x - 1, y + 1)); B2[i + W + 1] = one(r, d, l, u, at(x + 1, y + 1)); }
    for (let i = 0; i < n; i++) lumA[i] = lumI(B2[i]);
    // how solid the figure is around each point, for the light on its rounding: a running mean, across and then down
    const R = 5, D = 2 * R + 1; for (let y = 0; y < H; y++) { let t = 0; const o = y * W; for (let x = -R; x < W; x++) { if (x + R < W) t += B2[o + x + R] >>> 24; if (x - R - 1 >= 0) t -= B2[o + x - R - 1] >>> 24; if (x >= 0) blur1[o + x] = t; } } for (let x = 0; x < W; x++) { let t = 0; for (let y = -R; y < H; y++) { if (y + R < H) t += blur1[(y + R) * W + x]; if (y - R - 1 >= 0) t -= blur1[(y - R - 1) * W + x]; if (y >= 0) blur2[y * W + x] = t / (D * D * 255); } }
    const out = new ImageData(W, H), O = out.data, OFF = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1], WT = [.24, .5, .24, .5, .5, .24, .5, .24];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, c = B2[i], ca = c >>> 24; let edge = false; for (let k = 0; k < 8; k++) if (B2[i + OFF[k]] !== c) { edge = true; break; } if (!edge && ca < 8) continue; let r = c & 255, g = c >> 8 & 255, b = c >> 16 & 255, a = ca;
      if (edge) { let sr = r * ca, sg = g * ca, sb = b * ca, sa = ca, sw = 1, aw = ca, aT = 1; for (let k = 0; k < 8; k++) { const q = B2[i + OFF[k]], qa = q >>> 24, w0 = WT[k]; aw += qa * w0; aT += w0; if (qa < 8) continue; const f = ca < 8 ? w0 : w0 * Math.max(0, 1 - farI(c, q) / 92); if (f <= 0) continue; sr += (q & 255) * qa * f; sg += (q >> 8 & 255) * qa * f; sb += (q >> 16 & 255) * qa * f; sa += qa * f; sw += f; } a = aw / aT; a = a < 50 ? a * .7 : Math.min(255, (a - 50) * 1.36 + 35); if (sa > 0) { r = sr / sa; g = sg / sa; b = sb / sa; } if (a < 5) continue; }
      if (lumA[i] < 34 && ca > 120) { let dr = 0, dg = 0, db = 0, dn = 0; for (let v = -3; v <= 3; v += 1) for (let u = -3; u <= 3; u += 1) { if (Math.abs(u) + Math.abs(v) > 4) continue; const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X, q = B2[j]; if (q >>> 24 > 127 && lumA[j] > 38) { dr += q & 255; dg += q >> 8 & 255; db += q >> 16 & 255; dn++; } } const m = dn ? .36 / dn : 0, t = .8 * Math.min(1, (42 - lumA[i]) / 22); if (dn) { r += (dr * m - r) * t; g += (dg * m - g) * t; b += (db * m - b) * t; } else { r += (15 - r) * t; g += (15 - g) * t; b += (17 - b) * t; } }
      const x0 = x > 3 ? i - 4 : i, x1 = x < W - 4 ? i + 4 : i, y0 = y > 3 ? i - 4 * W : i, y1 = y < H - 4 ? i + 4 * W : i; let l = ((blur2[x1] - blur2[x0]) * .60 + (blur2[y1] - blur2[y0]) * .80) * 1.55; l = l < -.9 ? -.9 : l > 1 ? 1 : l; const m = (1 + l * .24) * (1.05 - .15 * (foot + y) / tall) * GR[(x * 7 + y * 57 ^ x * y) & 255], hi = l > 0 ? l * Math.min(1, lumA[i] / 100) : 0, L = (r * .3 + g * .59 + b * .11) * .07, o = i * 4;
      O[o] = (r * .93 + L) * m + hi * 12.7; O[o + 1] = (g * .93 + L) * m + hi * 11.7; O[o + 2] = (b * .93 + L) * m + hi * 8.7; O[o + 3] = a; }
    return out;
  }
  const ids = new WeakMap(), cache = new Map(); const last = new WeakMap(); let left = 6, spent = 0, soft = false, nextId = 1, bytes = 0, read = null; let LIMIT = (navigator.deviceMemory || 8) <= 4 ? 48e6 : 110e6;
  // One finished frame: { c, x, y, w, h } in the source's own pixels, or null when it cannot be painted (then the caller shows the plain picture, smoothed).
  function get(src, sx, sy, sw, sh, k) {
    if (!api.on) return null;
    const plain = !api.fine, slow = !!window.Water?.software; soft = slow || soft; if (plain) LIMIT = slow ? 16e6 : 48e6;      // (the chip's own painter garbled the figures on a real graphics card; it is only used to prepare pictures)
     k = soft && !api.fine ? 2 : k > 3.2 ? 4 : k > 2.3 ? 3 : 2; let id = ids.get(src); if (!id) ids.set(src, id = nextId++); const key = id + ',' + sx + ',' + sy + ',' + sw + ',' + sh + ',' + k; let p = cache.get(key); if (p) { cache.delete(key); cache.set(key, p); last.set(src, p); return p; } if (!plain && (!start() || gl.isContextLost())) return null; const was = last.get(src); if ((left <= 0 || spent > (soft ? 14 : 5)) && was && !was.gone && was.sw === sw && was.sh === sh && was.row === sy) return was; if (plain && spent > 40) return null; const t0 = performance.now(); left--;      // too much new in one picture: hold the last pose for a moment
    if (!read) { read = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); } const R = read.canvas; if (R.width < sw || R.height < sh) { R.width = Math.max(R.width, sw); R.height = Math.max(R.height, sh); } read.globalCompositeOperation = 'copy'; read.imageSmoothingEnabled = false; read.save(); read.beginPath(); read.rect(0, 0, sw, sh); read.clip(); read.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh); read.restore(); const D = read.getImageData(0, 0, sw, sh), A = new Uint32Array(D.data.buffer);
    let x0 = sw, y0 = sh, x1 = -1, y1 = -1; for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (A[y * sw + x] >>> 24 > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) p = { c: null, x: 0, y: 0, w: 0, h: 0, bytes: 64 }; else {
      if (plain) { const w = x1 - x0 + 5, h = y1 - y0 + 5, B = new Uint32Array(w * h); for (let y = y0; y <= y1; y++) B.set(A.subarray(y * sw + x0, y * sw + x1 + 1), (y - y0 + 2) * w + 2); const c = Flora.sheet(); c.width = w * 2; c.height = h * 2; const done = plainPaint(B, w, h, (y0 - 2) * 2, sh * 2); c.getContext('2d').putImageData(done, 0, 0); Landscape.gone(done.data, B); p = { c, x: x0 - 2, y: y0 - 2, w, h, bytes: w * h * 16 }; } else {
      const w = x1 - x0 + 5, h = y1 - y0 + 5, B = new Uint32Array(w * h); for (let y = y0; y <= y1; y++) B.set(A.subarray(y * sw + x0, y * sw + x1 + 1), (h - 1 - (y - y0 + 2)) * w + 2);      // (rows from the bottom up, as WebGL counts them)
      const [W, H] = repaint(new Uint8Array(B.buffer), w, h, k, [x0 - 2, sh - 3 - y1, sh]), c = Flora.sheet(); c.width = W; c.height = H; c.getContext('2d').drawImage(gl.canvas, 0, gl.canvas.height - H, W, H, 0, 0, W, H); p = { c, x: x0 - 2, y: y0 - 2, w, h, bytes: W * H * 4 };
    } }
    Landscape.gone(A); p.sw = sw; p.sh = sh; p.row = sy; last.set(src, p); spent += performance.now() - t0; cache.set(key, p); bytes += p.bytes; for (const [q, o] of cache) { if (bytes <= LIMIT || q === key) break; cache.delete(q); bytes -= o.bytes; if (o.c) { o.gone = true; Flora.free(o.c); } } return p;
  }
  // Like g.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh), but painted.
  function draw(g, src, sx, sy, sw, sh, dx, dy, dw, dh) {
    if (!api.on) { g.imageSmoothingEnabled = false; g.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh); return; }      // (old models: the original sprite, untouched)
    const M = g.getTransform(), k = Math.hypot(M.a, M.b) * Math.abs(dw / sw), p = (src.naturalWidth || src.width) > 0 ? get(src, sx, sy, sw, sh, k) : null; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; if (!p) { g.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh); return; } if (!p.c) return;
    const u = dw / sw, v = dh / sh; g.drawImage(p.c, dx + p.x * u, dy + p.y * v, p.w * u, p.h * v);
  }
  const api = window.Figures = { get on() { return window.Look?.models !== false; }, fine: false, get, draw, start, tick() { left = 6; spent = 0; }, get info() { return { frames: cache.size, mb: Math.round(bytes / 1e6), gl: !!gl, dead }; } };
})();
