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
  const ids = new WeakMap(), cache = new Map(); const last = new WeakMap(); let left = 6, spent = 0, soft = false, nextId = 1, bytes = 0, read = null; const LIMIT = (navigator.deviceMemory || 8) <= 4 ? 48e6 : 110e6;
  // One finished frame: { c, x, y, w, h } in the source's own pixels, or null when it cannot be painted (then the caller shows the plain picture, smoothed).
  function get(src, sx, sy, sw, sh, k) {
    k = soft && !api.fine ? 2 : k > 3.2 ? 4 : k > 2.3 ? 3 : 2; let id = ids.get(src); if (!id) ids.set(src, id = nextId++); const key = id + ',' + sx + ',' + sy + ',' + sw + ',' + sh + ',' + k; let p = cache.get(key); if (p) { cache.delete(key); cache.set(key, p); last.set(src, p); return p; } if (!start() || gl.isContextLost()) return null; const was = last.get(src); if ((left <= 0 || spent > (soft ? 14 : 5)) && was && was.sw === sw && was.sh === sh && was.row === sy) return was; const t0 = performance.now(); left--;      // too much new in one picture: hold the last pose for a moment
    if (!read) { read = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); } const R = read.canvas; if (R.width < sw || R.height < sh) { R.width = Math.max(R.width, sw); R.height = Math.max(R.height, sh); } read.globalCompositeOperation = 'copy'; read.imageSmoothingEnabled = false; read.save(); read.beginPath(); read.rect(0, 0, sw, sh); read.clip(); read.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh); read.restore(); const D = read.getImageData(0, 0, sw, sh), A = new Uint32Array(D.data.buffer);
    let x0 = sw, y0 = sh, x1 = -1, y1 = -1; for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (A[y * sw + x] >>> 24 > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) p = { c: null, x: 0, y: 0, w: 0, h: 0, bytes: 64 }; else {
      const w = x1 - x0 + 5, h = y1 - y0 + 5, B = new Uint32Array(w * h); for (let y = y0; y <= y1; y++) B.set(A.subarray(y * sw + x0, y * sw + x1 + 1), (h - 1 - (y - y0 + 2)) * w + 2);      // (rows from the bottom up, as WebGL counts them)
      const [W, H] = repaint(new Uint8Array(B.buffer), w, h, k, [x0 - 2, sh - 3 - y1, sh]), c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(gl.canvas, 0, gl.canvas.height - H, W, H, 0, 0, W, H); p = { c, x: x0 - 2, y: y0 - 2, w, h, bytes: W * H * 4 };
    }
    p.sw = sw; p.sh = sh; p.row = sy; last.set(src, p); spent += performance.now() - t0; cache.set(key, p); bytes += p.bytes; for (const [q, o] of cache) { if (bytes <= LIMIT || q === key) break; cache.delete(q); bytes -= o.bytes; if (o.c) o.c.width = o.c.height = 1; } return p;
  }
  // Like g.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh), but painted.
  function draw(g, src, sx, sy, sw, sh, dx, dy, dw, dh) {
    const M = g.getTransform(), k = Math.hypot(M.a, M.b) * Math.abs(dw / sw), p = api.on && (src.naturalWidth || src.width) > 0 ? get(src, sx, sy, sw, sh, k) : null; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; if (!p) { g.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh); return; } if (!p.c) return;
    const u = dw / sw, v = dh / sh; g.drawImage(p.c, dx + p.x * u, dy + p.y * v, p.w * u, p.h * v);
  }
  const api = window.Figures = { on: true, fine: false, get, draw, start, tick() { left = 6; spent = 0; }, get info() { return { frames: cache.size, mb: Math.round(bytes / 1e6), gl: !!gl, dead }; } };
})();
