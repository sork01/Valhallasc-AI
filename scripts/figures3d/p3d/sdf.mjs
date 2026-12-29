// Sculpting with distance fields: solids are functions (x,y,z) -> distance, joined smoothly, then turned into meshes with colour, baked occlusion and bones.
export const { sqrt, sin, cos, abs, min, max, PI, hypot, floor, exp, atan2, pow } = Math;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
export const rnd = i => { const x = sin(i * 127.1 + 311.7) * 43758.5453; return x - floor(x); };
const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const noise = (x, y, z) => { const X = floor(x), Y = floor(y), Z = floor(z), f = x - X, g = y - Y, h = z - Z, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), c = h * h * (3 - 2 * h), L = lerp; return L(L(L(h3(X, Y, Z), h3(X + 1, Y, Z), a), L(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), a), b), L(L(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), a), L(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), a), b), c); };
// solids
export const ball = (c, r) => (x, y, z) => hypot(x - c[0], y - c[1], z - c[2]) - r;
export const egg = (c, r) => { const m = min(...r); return (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = sqrt(a * a + b * b + d * d), g = hypot(a / r[0], b / r[1], d / r[2]); return k < 1e-6 ? -m : k * (k - 1) / g; }; };
export const rod = (a, b, r0, r1 = r0) => { const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], q = X * X + Y * Y + Z * Z || 1e-9; return (x, y, z) => { const t = clamp(((x - a[0]) * X + (y - a[1]) * Y + (z - a[2]) * Z) / q, 0, 1); return hypot(x - a[0] - X * t, y - a[1] - Y * t, z - a[2] - Z * t) - lerp(r0, r1, t); }; };
export const curve = (P, n = 10) => { const o = []; for (let i = 0; i + 1 < P.length; i++) { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, u = t * t, v = u * t; o.push([0, 1, 2].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * v))); } } o.push(P[P.length - 1]); return o; };
export const tube = (P, rf, n = 6) => { const q = curve(P, n), N = q.length - 1, s = q.slice(0, -1).map((a, i) => { const b = q[i + 1]; return [a, b[0] - a[0], b[1] - a[1], b[2] - a[2], 0]; }); for (const e of s) e[4] = e[1] ** 2 + e[2] ** 2 + e[3] ** 2 || 1e-9; const r = typeof rf === 'function' ? rf : u => lerp(rf[0], rf[1], u), R = Float64Array.from({ length: 65 }, (_, i) => r(i / 64)), top = max(...R), lo = [0, 1, 2].map(k => min(...q.map(p => p[k]))), hi = [0, 1, 2].map(k => max(...q.map(p => p[k]))), rr = u => { u *= 64; const i = min(63, u | 0); return R[i] + (R[i + 1] - R[i]) * (u - i); }; return (x, y, z) => { const ex = max(lo[0] - x, 0, x - hi[0]), ey = max(lo[1] - y, 0, y - hi[1]), ez = max(lo[2] - z, 0, z - hi[2]), away = ex * ex + ey * ey + ez * ez; if (away > (top + .05) ** 2) return sqrt(away) - top; let best = 1e9; for (let i = 0; i < N; i++) { const [a, X, Y, Z, Q] = s[i], t = clamp(((x - a[0]) * X + (y - a[1]) * Y + (z - a[2]) * Z) / Q, 0, 1), d = hypot(x - a[0] - X * t, y - a[1] - Y * t, z - a[2] - Z * t) - rr((i + t) / N); if (d < best) best = d; } return best; }; };
export const box = (c, h, r = 0) => (x, y, z) => { const a = abs(x - c[0]) - h[0] + r, b = abs(y - c[1]) - h[1] + r, d = abs(z - c[2]) - h[2] + r; return hypot(max(a, 0), max(b, 0), max(d, 0)) + min(max(a, b, d), 0) - r; };
export const ring = (c, R, r, ax = 1, sq = 1) => (x, y, z) => { const p = [x - c[0], y - c[1], z - c[2]], h = p[ax], a = p[(ax + 1) % 3], b = p[(ax + 2) % 3] / sq; return hypot(hypot(a, b) - R, h) - r; };
export const disc = (c, R, h, r = 0, ax = 2) => (x, y, z) => { const p = [x - c[0], y - c[1], z - c[2]], a = hypot(p[(ax + 1) % 3], p[(ax + 2) % 3]) - R + r, b = abs(p[ax]) - h + r; return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r; };
// joining
export const U = (...f) => (x, y, z) => { let d = 1e9; for (const q of f) { const v = q(x, y, z); if (v < d) d = v; } return d; };
export const sm = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
export const S = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = sm(d, f[i](x, y, z), k); return d; };
export const cut = (a, b, k = .004) => (x, y, z) => -sm(-a(x, y, z), b(x, y, z), k);
export const both = (a, b, k = .004) => (x, y, z) => -sm(-a(x, y, z), -b(x, y, z), k);
export const shell = (f, t) => (x, y, z) => abs(f(x, y, z)) - t;
export const grow = (f, r) => (x, y, z) => f(x, y, z) - (typeof r === 'function' ? r(x, y, z) : r);
export const above = (y0, s = 1) => (x, y) => (y0 - y) * s;      // the half space over y0
export const plane = (n, d) => { const l = hypot(...n); return (x, y, z) => (x * n[0] + y * n[1] + z * n[2]) / l - d; };      // inside: under the plane
export const mirror = f => (x, y, z) => f(abs(x), y, z);
export const turn = (f, c, rx = 0, ry = 0, rz = 0) => { const [a, A, b, B, d, D] = [cos(-rx), sin(-rx), cos(-ry), sin(-ry), cos(-rz), sin(-rz)]; return (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; let u = x * d - y * D, v = x * D + y * d; x = u; y = v; u = x * b + z * B; v = -x * B + z * b; x = u; z = v; u = y * a - z * A; v = y * A + z * a; return f(x + c[0], u + c[1], v + c[2]); }; };
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), mix = (a, b, t) => [0, 1, 2].map(i => lerp(a[i], b[i], clamp(t, 0, 1))), mul = (a, k) => a.map(v => v * k);

// Surface nets: one vertex in every cell the surface crosses, pulled exactly onto it.
export function mesh(f, lo, hi, s) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / s) + 2), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz).fill(9), B = 5, at = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(lo[0] + (i + B / 2) * s, lo[1] + (j + B / 2) * s, lo[2] + (k + B / 2) * s), far = abs(c) > s * B * 1.35 + .012; for (let c2 = k; c2 < min(nz, k + B); c2++) for (let b = j; b < min(ny, j + B); b++) for (let a = i; a < min(nx, i + B); a++) D[at(a, b, c2)] = far ? c : f(lo[0] + a * s, lo[1] + b * s, lo[2] + c2 * s);
  }
  const V = [], I = [], id = new Int32Array(nx * ny * nz).fill(-1), E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const d = []; let neg = 0; for (let c = 0; c < 8; c++) { const v = D[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; d.push(v); if (v < 0) neg++; } if (!neg || neg === 8) continue;
    let x = 0, y = 0, z = 0, m = 0; for (const [a, b] of E) if (d[a] < 0 !== d[b] < 0) { const t = d[a] / (d[a] - d[b]); x += lerp(a & 1, b & 1, t); y += lerp(a >> 1 & 1, b >> 1 & 1, t); z += lerp(a >> 2, b >> 2, t); m++; }
    id[at(i, j, k)] = V.length; V.push([lo[0] + (i + x / m) * s, lo[1] + (j + y / m) * s, lo[2] + (k + z / m) * s]);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = D[at(i, j, k)] < 0; const quad = (p, q, r, t, flip) => { if (p < 0 || q < 0 || r < 0 || t < 0) return; flip ? I.push(p, r, q, p, t, r) : I.push(p, q, r, p, r, t); };
    if (a !== D[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a);
    if (a !== D[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a);
    if (a !== D[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a); }
  return { V, I };
}
export const grad = (f, p, e) => { const [x, y, z] = p, g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l, l / (2 * e)]; };
// parts: { f, lo, hi, res, col: (p, n) => rgb, mat, bones: [ids] } ; bones: [{ at, to, up }]. One part per worker; the occlusion is read from one coarse field of everything.
export const G = .016;
export function part(p, bones) {
  const segs = bones.map(b => rod(b.at, b.to || b.at, 0)), { V, I } = mesh(p.f, p.lo, p.hi, p.res), N = V.length, pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), col = new Float32Array(N * 3), skin = new Uint8Array(N * 4);
  V.forEach((v, i) => {
    for (let k = 0; k < 2; k++) { const d = p.f(...v), g = grad(p.f, v, p.res * .25), s = clamp(d / max(.35, g[3]), -p.res, p.res); v[0] -= g[0] * s; v[1] -= g[1] * s; v[2] -= g[2] * s; }
    const n = grad(p.f, v, p.soft || p.res * .55), ids = p.bones; let b = [ids[0], ids[0]], ww = 1; if (ids.length > 1) { const D = ids.map(j => [max(segs[j](...v), 1e-3), j]).sort((x, y) => x[0] - y[0]), k = p.sharp || 5, w0 = D[0][0] ** -k, w1 = D[1][0] ** -k; b = [D[0][1], D[1][1]]; ww = w0 / (w0 + w1); }
    pos.set(v, i * 3); nor.set(n.slice(0, 3), i * 3); col.set(p.col(v, n), i * 3); skin.set([b[0], b[1], Math.round(ww * 255), p.mat], i * 4);
  });
  const lo = p.lo.map(v => floor((v - .08) / G)), dim = p.hi.map((v, k) => Math.ceil((v + .08) / G) - lo[k] + 1), F = new Float32Array(dim[0] * dim[1] * dim[2]); let o = 0; if (p.occlude !== false) for (let z = 0; z < dim[2]; z++) for (let y = 0; y < dim[1]; y++) for (let x = 0; x < dim[0]; x++) F[o++] = p.f((lo[0] + x) * G, (lo[1] + y) * G, (lo[2] + z) * G);
  return { name: p.name, pos, nor, col, skin, idx: Uint32Array.from(I), lo, dim, F, occ: p.occlude !== false };
}
export function join(name, R) {
  const lo = [0, 1, 2].map(k => min(...R.map(r => r.lo[k]))), hi = [0, 1, 2].map(k => max(...R.map(r => r.lo[k] + r.dim[k]))), D = lo.map((v, k) => hi[k] - v + 1), F = new Float32Array(D[0] * D[1] * D[2]).fill(.3);
  for (const r of R) if (r.occ) { let o = 0; for (let z = 0; z < r.dim[2]; z++) for (let y = 0; y < r.dim[1]; y++) for (let x = 0; x < r.dim[0]; x++) { const i = ((z + r.lo[2] - lo[2]) * D[1] + y + r.lo[1] - lo[1]) * D[0] + x + r.lo[0] - lo[0], v = r.F[o++]; if (v < F[i]) F[i] = v; } }
  const at = (x, y, z) => { x = x / G - lo[0]; y = y / G - lo[1]; z = z / G - lo[2]; if (x < 0 || y < 0 || z < 0 || x >= D[0] - 1 || y >= D[1] - 1 || z >= D[2] - 1) return .3; const X = x | 0, Y = y | 0, Z = z | 0, a = x - X, b = y - Y, c = z - Z, i = (Z * D[1] + Y) * D[0] + X, dy = D[0], dz = D[0] * D[1], q = (j) => (F[j] * (1 - a) + F[j + 1] * a) * (1 - b) + (F[j + dy] * (1 - a) + F[j + dy + 1] * a) * b; return q(i) * (1 - c) + q(i + dz) * c; };
  const N = R.reduce((n, r) => n + r.pos.length / 3, 0), nI = R.reduce((n, r) => n + r.idx.length, 0), buf = Buffer.alloc(8 + N * 20 + nI * 4); buf.writeUInt32LE(N, 0); buf.writeUInt32LE(nI, 4); let o = 8, base = 0;
  for (const r of R) for (let i = 0; i < r.pos.length / 3; i++) {
    const v = r.pos.subarray(i * 3, i * 3 + 3), n = r.nor.subarray(i * 3, i * 3 + 3); let occ = 0, w = 0; for (const q of [.022, .045, .08, .13, .2]) { const d = at(v[0] + n[0] * q, v[1] + n[1] * q, v[2] + n[2] * q), k = 1 / (1 + q * 8); occ += clamp(1 - d / q, 0, 1) * k; w += k; }
    for (let k = 0; k < 3; k++) { buf.writeInt16LE(Math.round(clamp(v[k] / 4, -1, 1) * 32767), o); o += 2; } buf.writeInt16LE(0, o); o += 2; for (let k = 0; k < 3; k++) buf.writeInt8(Math.round(n[k] * 127), o++); buf.writeInt8(0, o++); for (let k = 0; k < 3; k++) buf.writeUInt8(Math.round(clamp(r.col[i * 3 + k], 0, 1) * 255), o++); buf.writeUInt8(Math.round(clamp(1 - occ / w * 1.2, 0, 1) * 255), o++); for (let k = 0; k < 4; k++) buf.writeUInt8(r.skin[i * 4 + k], o++); }
  for (const r of R) { for (const i of r.idx) { buf.writeUInt32LE(i + base, o); o += 4; } base += r.pos.length / 3; } console.log(name, 'total', N, 'vertices', nI / 3, 'triangles', (buf.length / 1024 | 0) + ' KB'); return buf;
}
