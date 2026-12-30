'use strict';
// The black glass field of the Emberfall Crags under Skaldholm's east wall. Its outline in the world data follows the wall and a few straight lines for
// 130 tiles, so it lay there like a slab. A burnt field has no ruled sides: here its rim wanders, tongues of it reach out, ash has drifted against the
// wall, and older ground shows through where the fire went by. In a few places, and most of all through the east gate, the fire got into the city:
// singed grass (1) and scorched earth (2) there. Only what the ground looks like changes (nothing of the rules reads it), once, before the ground,
// the minimap and the zone map read it.
(() => {
  const z = window.WORLD_MAP?.zones?.[0], town = window.WORLD_MAP?.zones?.[3]; if (!z?.groundSpans || !z.shapeFloor || !z.shapeEdge || !town?.shapeFloor || !town.shape?.T || !z.shape?.T) return;
  const ASH = 1, OCHRE = 3, GLASS = 4, SCORCH = 6, N = z.size, X1 = 104, Y0 = 186, Y1 = Math.min(N, 345), city = String.fromCharCode(65 + (z.shape.neighbours || []).indexOf(4)), down = town.shape.T[1] - z.shape.T[1];
  const h = (x, y, s) => { let q = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); q = Math.imul(q ^ q >>> 13, 1103515245); return ((q ^ q >>> 16) >>> 0) / 4294967296; };
  const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), p = h(i, j, s), q = h(i + 1, j, s), r = h(i, j + 1, s), t = h(i + 1, j + 1, s); return p + (q - p) * a + (r - p) * b + (p - q - r + t) * a * b; };
  const wave = (x, y, s) => noise(x, y, s) * .56 + noise(x * 2.1, y * 2.1, s + 1) * .28 + noise(x * 4.3, y * 4.3, s + 2) * .16;      // 0 … 1, middling .5
  const spansOf = (A, n) => { const S = []; for (let y = 0; y < n; y++) for (let x = 0; x < n;) { const k = A[y * n + x]; let e = x; while (e + 1 < n && A[y * n + e + 1] === k) e++; if (k) S.push([y, x, e, k]); x = e + 1; } return S; };
  // How many tiles the fire reached into the city at row y of the city: deep at the gate, a little here and there under the wall, elsewhere not at all.
  const GATE = 82, reach = y => 22 * Math.exp(-(((y - GATE) / 10) ** 2)) + Math.max(0, (noise(y * .062, 3.5, 57) - .50) * 30) * (y > 14 && y < 168 ? 1 : 0);

  const old = new Uint8Array(N * N), now = new Uint8Array(N * N); for (const [y, a, b, k] of z.groundSpans) old.fill(k, y * N + a, y * N + b + 1); now.set(old);
  const floor = (x, y) => z.shapeFloor[y]?.[x] === '#';
  // how far a tile lies from the city, in tiles (99: far)
  const far = new Uint8Array(N * N).fill(99); let front = []; for (let y = Y0; y < Y1; y++) for (let x = 0; x < X1; x++) if (z.shapeEdge[y]?.[x] === city) { far[y * N + x] = 0; front.push([x, y]); }
  for (let d = 1; front.length && d < 40; d++) { const next = []; for (const [x, y] of front) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < N && Y < N && floor(X, Y) && far[Y * N + X] > d) { far[Y * N + X] = d; next.push([X, Y]); } } front = next; }
  for (let y = Y0; y < Y1; y++) for (let x = 0; x < X1; x++) {
    const i = y * N + x, was = old[i]; if (!floor(x, y) || was !== GLASS && was !== OCHRE && was !== SCORCH) continue;
    const sx = Math.round(x + (wave(x * .055, y * .055, 3) - .5) * 44), sy = Math.round(y + (wave(x * .055 + 40, y * .055, 13) - .5) * 44), at = floor(sx, sy) ? old[sy * N + sx] : was; if (at !== GLASS) { if (was === GLASS) now[i] = at === OCHRE || at === SCORCH ? at : SCORCH; continue; }
    const d = far[i] + (wave(x * .075, y * .075, 23) - .5) * 40 + reach(y - down) * .9, open = wave(x * .085 + 9, y * .085, 33);      // the wall's side: ash, then scorched earth, then the glass; it comes right up to the wall where the fire went on into the city
    now[i] = d < 3 ? ASH : d < 9 ? SCORCH : open > .68 ? SCORCH : GLASS;
  }
  z.groundSpans = spansOf(now, N);

  const n = town.size, C = new Uint8Array(n * n); for (let y = 0; y < n; y++) {
    const row = town.shapeFloor[y] || ''; const wall = row.lastIndexOf('#'); if (wall < 60) continue; const deep = reach(y); if (deep <= 0) continue;
    for (let x = Math.max(0, wall - 44); x <= wall; x++) { if (row[x] !== '#') continue; const l = deep + (wave(x * .16, y * .16, 71) - .5) * 15 - (wall - x); if (l > 0) C[y * n + x] = l > 5.5 ? 2 : 1; }
  }
  if (!town.groundSpans) town.groundSpans = spansOf(C, n);
})();
