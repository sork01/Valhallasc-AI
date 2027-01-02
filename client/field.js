'use strict';
/* The first map: "Greenmeadow Field". A big open isometric meadow (2:1 diamond tiles) with trees,
   bushes, rocks and slimes. Ground is pre-rendered in chunks; trees, bushes and rocks are sprites
   drawn once; heroes and slimes use animated atlases. Warrior, Mage and Assassin equipment is composited
   from independent body, armor and weapon layers; procedural art remains as a loading fallback.
   Coordinates: world units are tiles (x right-down, y left-down). Screen: sx = (x-y)*TW/2, sy = (x+y)*TH/2.
   API: Field.start({canvas, mini, char, opts, onHud, onEvent}); Field.stop(); Field.setPaused(bool); Field.equip(change). */
(() => {
  const TW = 88, TH = 44, CH = 8;                    // tile size (px), chunk size (tiles)
  let MAP = WORLD_MAP.size;                           // map size (tiles) of the zone the hero is in
  const VW = 1600; let VH = 900;                          // virtual viewport in px; the canvas is scaled to fit
  const SPR = 2;                                      // sprite cache resolution
  const OL = '#1c1428';
  // Zone 0 is Greenmeadow with Alderhaven; the server numbers the rest like WORLD_MAP.zones. Each has its own
  // size, obstacles, theme (terrain, sky, sprites) and gates. The server decides which zone the hero is in.
  const ZONES = [{ name: 'Greenmeadow', theme: 'meadow', size: WORLD_MAP.size, spawn: WORLD_MAP.spawn, objects: WORLD_MAP.objects, city: WORLD_MAP.city, npcs: WORLD_MAP.npcs, portals: WORLD_MAP.portals || [], paths: WORLD_MAP.paths || null, crosses: WORLD_MAP.crosses || [], levels: null, exitRoutes:WORLD_MAP.exitRoutes||[], exitArches: WORLD_MAP.exitArches || [], camps: WORLD_MAP.camps || [], places: WORLD_MAP.places || [], dock: WORLD_MAP.dock, groundSpans: WORLD_MAP.groundSpans, regions: WORLD_MAP.regions, shape: WORLD_MAP.shape, shapeFloor: WORLD_MAP.shapeFloor, shapeEdge: WORLD_MAP.shapeEdge },
    ...(WORLD_MAP.zones || []).map(z => ({ theme: 'ember', paths: null, levels: null, portals: [], ...z }))];
  let zone = 0, zdef = ZONES[0], SPAWN = WORLD_MAP.spawn;

  // ---------- small helpers ----------
  const rngf = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const hash2 = (x, y, s) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vnoise = (x, y, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(px - ax - dx * t, py - ay - dy * t); };
  // The distance from each tile's centre to the nearest trail, where that is within TRAIL_REACH (99 or any larger value
  // elsewhere). Each stretch visits only the tiles around it: testing every tile against every stretch took most of a
  // second on entering the world. TRAIL_REACH is the widest a trail's ragged edge gets (see buildMap).
  const TRAIL_REACH = 1.75;
  function trailDistances(paths, size) {
    const near = new Float64Array(size * size).fill(99), first = v => Math.max(0, Math.floor(v - TRAIL_REACH - .5)), last = v => Math.min(size - 1, Math.ceil(v + TRAIL_REACH - .5));
    for (const p of paths) for (let k = 0; k < p.length - 1; k++) {
      const [ax, ay] = p[k], [bx, by] = p[k + 1];
      for (let y = first(Math.min(ay, by)), yEnd = last(Math.max(ay, by)); y <= yEnd; y++) for (let x = first(Math.min(ax, bx)), xEnd = last(Math.max(ax, bx)); x <= xEnd; x++) {
        const i = y * size + x, d = segDist(x + .5, y + .5, ax, ay, bx, by); if (d < near[i]) near[i] = d;
      }
    }
    return near;
  }
  const w2sRaw = (x, y) => [(x - y) * TW / 2, (x + y) * TH / 2];
  const canvasOf = (w, h, scale) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * scale); c.height = Math.ceil(h * scale); const g = c.getContext('2d'); g.scale(scale, scale); return [c, g]; };
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), t = k < 0 ? 0 : 255, p = Math.abs(k); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (t - v) * p).toString(16).padStart(2, '0')).join(''); };

  // ---------- the map ----------
  const yearSeason=(x,y)=>{const c=zdef.yearCentre||[200,200];return x<c[0]?(y<c[1]?3:0):(y<c[1]?2:1);};     // the quarters meet at the zone's own Equinox Crossing (`yearCentre`: the reshaped Yearwheel's is (440, 480))
  function yearGround(x,y,tone,dirt,alt) {
    const s=yearSeason(x,y);
    const grass=[[116,47,42],[89,57,45],[35,54,46],[196,48,85]][s];
    const road=[[42,41,69],[38,57,72],[28,46,60],[191,37,77]][s];
    const [h,sat,light]=dirt?road:grass;
    return `hsl(${h+tone*11},${sat+tone*7}%,${light+tone*10+alt}%)`;
  }
  const PATHS = [
    [[36, 79], [36, 71], [36, 62], [33, 52], [38, 44], [36, 36], [42, 28], [50, 22], [54, 12]],
    [[36, 36], [26, 32], [16, 26], [10, 16]],
  ];
  let map = { dirt: new Uint8Array(0), tone: new Float32Array(0) };
  const FIRES = ['lamp', 'brazier', 'torch', 'campfire', 'hearth', 'forge', 'lantern', 'house', 'inn', 'shop', 'meadow_cottage', 'meadow_mill', 'signal', 'moonobelisk', 'astrolabe'], burns = o => o.kind === 'beacon' ? !!o.great : FIRES.some(k => o.kind.includes(k));      // what gives light at night
  let objects = [], nightLights = [], SHIFT = [0, 0], seamlessUntil = 0, lastGhostDrawn = 0;
  // Enemies and players of a neighbouring zone seen across a seam border (view only), already moved into this zone's frame.
  const ghostSlimes = new Map(), ghostPlayers = new Map();
  let ghostShadowKinds = new Set(), miniRippleOrigin = [0, 0], miniFade = null;
  const MINI_FADE_MS = 1000;
  let farDots = [];
  function buildMap() {
    MAP = zdef.size; SPAWN = zdef.spawn; SHIFT = zdef.shape ? zdef.shape.offset : [0, 0];
    map.dirt = new Uint8Array(MAP * MAP); map.tone = new Float32Array(MAP * MAP);
    map.gk = null; if (zdef.groundSpans) { map.gk = new Uint8Array(MAP * MAP); for (const [gy, a, b, k] of zdef.groundSpans) map.gk.fill(k, gy * MAP + a, gy * MAP + b + 1); }
    const paths = zdef.paths || PATHS, ember = zdef.theme === 'ember', frost = zdef.theme === 'frost', fen = zdef.theme === 'fen', city = zdef.theme === 'city' || zdef.theme === 'asterion', vault = zdef.theme === 'chained_forge' || zdef.theme === 'blackhour' || zdef.theme === 'longship' || zdef.theme === 'skybridge' || zdef.theme === 'nornroot' || zdef.theme === 'vault' || zdef.theme === 'eye_below' || zdef.theme === 'elder_hollow' || zdef.theme === 'thousandfold' || zdef.theme === 'rain_crown' || zdef.theme === 'seed_vault' || zdef.theme === 'sunken_astrolabe' || zdef.theme === 'thunderheart_gate' || SeasonDungeonArt.isTheme(zdef.theme) || CathedralArt.isTheme(zdef.theme), wyrd = zdef.theme === 'wyrd', sky = zdef.theme === 'sky', astral = zdef.theme === 'astral', prism = zdef.theme === 'prismwaste', orrery = zdef.theme === 'orrery', moonspore = zdef.theme === 'moonspore', deep = zdef.theme === 'deep' || zdef.theme === 'nacre';
    const near = trailDistances(paths, MAP);
    for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
      const i = y * MAP + x, cx = x + .5, cy = y + .5;
      map.tone[i] = vnoise(cx * .16, cy * .16, ember ? 11 : frost ? 21 : fen ? 31 : city ? 41 : vault ? 51 : wyrd ? 61 : sky ? 71 : astral ? 91 : prism ? 101 : orrery ? 111 : moonspore ? 121 : zdef.theme === 'stormglass' ? 131 : zdef.theme === 'sunward' ? 141 : zdef.theme === 'ribbonwild' ? 151 : zdef.theme === 'tanglecrown' ? 161 : zdef.theme === 'worldtree' ? 171 : zdef.theme === 'heartwood' ? 181 : zdef.theme === 'lapiserg' ? 191 : zdef.theme === 'frostwake' ? 201 : zdef.theme === 'cairnspine' ? 211 : zdef.theme === 'yearwheel' ? 221 : deep ? 81 : 1) * .65 + vnoise(cx * .55, cy * .55, ember ? 12 : frost ? 22 : fen ? 32 : city ? 42 : vault ? 52 : wyrd ? 62 : sky ? 72 : astral ? 92 : prism ? 102 : orrery ? 112 : moonspore ? 122 : zdef.theme === 'stormglass' ? 132 : zdef.theme === 'sunward' ? 142 : zdef.theme === 'ribbonwild' ? 152 : zdef.theme === 'tanglecrown' ? 162 : zdef.theme === 'worldtree' ? 172 : zdef.theme === 'heartwood' ? 182 : zdef.theme === 'lapiserg' ? 192 : zdef.theme === 'frostwake' ? 202 : zdef.theme === 'cairnspine' ? 212 : zdef.theme === 'yearwheel' ? 222 : deep ? 82 : 2) * .35;
      let d = near[i];
      if (!ember && !frost && !fen && !city && !vault && !wyrd && !sky && !astral && !prism && !orrery && !moonspore && zdef.theme !== 'stormglass' && zdef.theme !== 'sunward' && zdef.theme !== 'ribbonwild' && zdef.theme !== 'tanglecrown' && zdef.theme !== 'worldtree' && zdef.theme !== 'heartwood' && zdef.theme !== 'lapiserg' && zdef.theme !== 'frostwake' && zdef.theme !== 'cairnspine' && zdef.theme !== 'yearwheel' && zdef.theme !== 'emberwake' && !deep) d = Math.min(d, Math.hypot(cx - 36 - SHIFT[0], cy - 36 - SHIFT[1]) - 2.4);
      map.dirt[i] = d < TRAIL_REACH && d < 1.15 + vnoise(cx * .5, cy * .5, 3) * .6 ? 1 : 0;
    }
    Landscape.gone(near);
    if (city || zdef.theme === 'nacre') paintRoads(zdef.roads);
    if (vault) paintRooms(zdef.rooms);
    map.floor = null; map.nbFloor = null;
    if (sky) paintSky(zdef.sky);
    if (zdef.theme === 'longship') paintSky(zdef.longshipFloor);
    if (zdef.theme === 'blackhour') paintSky(zdef.blackhourFloor);
    if (zdef.theme === 'chained_forge') paintSky(zdef.forgeFloor);
    if (zdef.theme === 'moonwell') paintMoonwell(zdef.moonwellFloor);
    if (zdef.shapeFloor) paintShape(zdef.shapeFloor, zdef.shapeEdge);
    paintVault();
    kin(zdef); objects = zdef.objects.map(o => ({ ...o }));
    nightLights = objects.filter(burns);
  }
  // Skaldholm's ground: the zone lists its streets (type 1 cobbles), plazas and squares (2 marble, 3 brick) as rectangles, discs and rings.
  function paintRoads(roads) {
    map.dirt.fill(0);
    for (const r of roads || []) {
      const rect = r.x0 !== undefined, rad = r.r1 ?? r.r, bx0 = rect ? r.x0 : r.x - rad, bx1 = rect ? r.x1 : r.x + rad, by0 = rect ? r.y0 : r.y - rad, by1 = rect ? r.y1 : r.y + rad;
      for (let y = Math.max(0, Math.floor(by0)); y <= Math.min(MAP - 1, Math.floor(by1)); y++) for (let x = Math.max(0, Math.floor(bx0)); x <= Math.min(MAP - 1, Math.floor(bx1)); x++) {
        const cx = x + .5, cy = y + .5; let inside;
        if (rect) inside = cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1;
        else { const d = Math.hypot(cx - r.x, cy - r.y); inside = r.r0 !== undefined ? d >= r.r0 && d <= r.r1 : d <= r.r; }
        if (inside) map.dirt[y * MAP + x] = r.t;
      }
    }
  }
  // paintRoads at one point: the last road that covers it wins (0 = none).
  function roadAt(roads, cx, cy) {
    let t = 0;
    for (const r of roads || []) {
      const d = r.x0 !== undefined ? 0 : Math.hypot(cx - r.x, cy - r.y);
      if (r.x0 !== undefined ? cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1 : r.r0 !== undefined ? d >= r.r0 && d <= r.r1 : d <= r.r) t = r.t;
    }
    return t;
  }
  // The Undervault's floor: the zone lists its rooms and corridors as rectangles; everything else is solid rock, left black.
  function paintRooms(rooms) {
    map.dirt.fill(0);
    for (const [x0, y0, x1, y1] of rooms || []) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) map.dirt[y * MAP + x] = 1;
  }
  // Bifrost Reach: the zone lists its 160 rows as text (' ' void, '#' island, '=' bridge). Only floor is drawn; void shows the sky and the storm below.
  function paintSky(rows) {
    map.floor = new Uint8Array(MAP * MAP); map.dirt.fill(0);
    (rows || []).forEach((row, y) => { for (let x = 0; x < MAP; x++) { const c = row[x]; if (c && c !== ' ') { map.floor[y * MAP + x] = 1; if (c === '=') map.dirt[y * MAP + x] = 1; } } });
  }
  // A zone with the outline of its province on the world atlas (docs/zone-shapes.md): `shapeFloor` rows mark the land
  // ('#'), `shapeEdge` rows say what the outside cells next to it are (b border, c coast, l outer land, g gap).
  const DX4 = [1, -1, 0, 0], DY4 = [0, 0, 1, -1];      // (kept, not written out in the loops: a new list for every tile was 500 MB of scrap over five lands)
  function paintShape(rows, edge) {
    map.floor = new Uint8Array(MAP * MAP); map.edge = new Uint8Array(MAP * MAP); map.edgeDist = new Uint8Array(MAP * MAP); map.edgeCoast = new Uint8Array(MAP * MAP);
    (rows || []).forEach((row, y) => { for (let x = 0; x < MAP; x++) if (row[x] === '#') map.floor[y * MAP + x] = 1; });
    (edge || []).forEach((row, y) => { for (let x = 0; x < MAP; x++) { const c = row[x]; if (c && c !== ' ' && !map.floor[y * MAP + x]) map.edge[y * MAP + x] = c.charCodeAt(0); } });
    // How many tiles each outside cell lies from the land (breadth first from the land cells, up to 14), and whether the shore it faces is coast ('c').
    let front = [];
    for (let i = 0; i < MAP * MAP; i++) if (map.floor[i]) front.push(i);
    for (let d = 1; d <= 14 && front.length; d++) {
      const next = [];
      for (const i of front) { const x = i % MAP, y = (i / MAP) | 0; for (let q = 0; q < 4; q++) { const dx = DX4[q], dy = DY4[q], nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= MAP || ny >= MAP) continue; const k = ny * MAP + nx; if (!map.floor[k] && !map.edgeDist[k]) { map.edgeDist[k] = d; map.edgeCoast[k] = d === 1 ? +(map.edge[k] === 99) : map.edgeCoast[i]; next.push(k); } } }
      front = next;
    }
    if (zdef.theme === 'city' && painted()) {      // The town's map says nothing about some stretches outside its wall, and they gaped black between two neighbours: they take the land that lies nearest.
      let at = []; const given = map.edge.slice(), green = c => ZONES[(zdef.shape?.neighbours || [])[c - 65]]?.theme === 'meadow'; for (const turf of [true, false]) { for (let i = 0; i < MAP * MAP; i++) if (map.edge[i] && !map.floor[i] && (!turf || green(map.edge[i]))) at.push(i);      // (grass first: burnt ground and snow end somewhere, grass goes on)
      while (at.length) { const next = []; for (const i of at) { const x = i % MAP, y = (i / MAP) | 0; for (let q = 0; q < 4; q++) { const dx = DX4[q], dy = DY4[q], nx = x + dx, ny = y + dy, k = ny * MAP + nx; if (nx < 0 || ny < 0 || nx >= MAP || ny >= MAP || map.floor[k] || map.edge[k] || !map.edgeDist[k]) continue; map.edge[k] = map.edge[i]; next.push(k); } } at = next; } }
      map.scree = new Set(); for (let i = 0; i < MAP * MAP; i++) if (map.edge[i] && !given[i]) for (const k of [i + 1, i - 1, i + MAP, i - MAP]) if (given[k] && given[k] !== map.edge[i]) map.scree.add(i);      // where two lands meet out there, loose rock lies along the line
    }
    // Land near a border: how far the ground has to go to meet the neighbour's, and which neighbour (letter code).
    map.blendD = new Uint8Array(MAP * MAP); map.blendNb = new Uint8Array(MAP * MAP); map.blendW = new Float32Array(MAP * MAP);
    front = [];
    for (let i = 0; i < MAP * MAP; i++) if (!map.floor[i] && map.edge[i] >= 65 && map.edge[i] <= 90 && ZONES[(zdef.shape?.neighbours || [])[map.edge[i] - 65]]?.theme !== 'city') {   // (a walled city's ground is not blended into: its wall stands between)
      const x = i % MAP, y = (i / MAP) | 0;
      for (let q = 0; q < 4; q++) { const dx = DX4[q], dy = DY4[q], nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= MAP || ny >= MAP) continue; const k = ny * MAP + nx; if (map.floor[k] && !map.blendD[k]) { map.blendD[k] = 1; map.blendNb[k] = map.edge[i]; front.push(k); } }
    }
    for (let d = 2; d <= BLEND_REACH && front.length; d++) {
      const next = [];
      for (const i of front) { const x = i % MAP, y = (i / MAP) | 0; for (let q = 0; q < 4; q++) { const dx = DX4[q], dy = DY4[q], nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= MAP || ny >= MAP) continue; const k = ny * MAP + nx; if (map.floor[k] && !map.blendD[k]) { map.blendD[k] = d; map.blendNb[k] = map.blendNb[i]; next.push(k); } } }
      front = next;
    }
    if (zdef.theme === 'city' || zdef.theme === 'deep' || zdef.theme === 'nacre') map.blendD.fill(0);   // Skaldholm: a wall, not a seam, lies between it and its neighbours
    for (let i = 0; i < MAP * MAP; i++) if (map.blendD[i]) map.blendW[i] = .6 * (1 - (map.blendD[i] - 1) / BLEND_REACH);
    // A border you cross anywhere (a seam): both zones draw the same mix of their two floors around the line, seen from
    // their own side, so the ground does not change when the server moves you across. s is the signed distance to the
    // line, positive on this side; this side's weight toward the neighbour is .5 at the line, falling to 0 at BLEND_REACH.
    map.seamBy = {}; map.ghosts = []; map.ghostWater = []; map.nbFloor = null;
    const nbs = zdef.shape?.neighbours || [];
    for (const portal of zdef.portals || []) if (portal.seam) {
      const seam = portal.seam, nb = portal.to; map.seamBy[nb] = seam;
      const letter = 65 + nbs.indexOf(nb), pts = seam.points, R = BLEND_REACH;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [a, b] of pts) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
      for (let y = Math.max(0, Math.floor(y0 - R - 2)); y <= Math.min(MAP - 1, Math.ceil(y1 + R + 2)); y++) for (let x = Math.max(0, Math.floor(x0 - R - 2)); x <= Math.min(MAP - 1, Math.ceil(x1 + R + 2)); x++) {
        const i = y * MAP + x, cx = x + .5, cy = y + .5;
        if (!map.floor[i] && map.edge[i] !== letter) continue;
        let best = 1e9, cross = 0;
        for (let k = 0; k < pts.length - 1; k++) { const d = segDist(cx, cy, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]); if (d < best) { best = d; cross = (pts[k + 1][0] - pts[k][0]) * (cy - pts[k][1]) - (pts[k + 1][1] - pts[k][1]) * (cx - pts[k][0]); } }
        const s = cross * seam.side > 0 ? -best : best;
        if (s > R) continue;
        const w = s >= 0 ? .5 * (1 - s / R) : s < -R ? 1 : 1 - .5 * (1 + s / R);
        if (map.blendW[i] <= w || map.blendNb[i] !== letter) { map.blendW[i] = w; map.blendNb[i] = letter; map.blendD[i] = 1; }
      }
      // Beyond the line the neighbour's own chunks paint its floor; the Deep and Nacrehold paint every cell (black water past the
      // outline), so they leave the neighbour's floor cells empty here, or their chunk would cover the neighbour's ground (and the
      // neighbour's chunk ours), and the same world point would look different from the two sides.
      // (Every shaped zone does the same near its seams, within the border band: our edge tiles for ANOTHER border (the Frostwake Shelf's tiles for the Yearwheel wall) lie over the seam neighbour's land
      // at a corner and, drawn on top of its ground, changed its colour the moment you crossed. The cell holds the neighbour's index + 1 and is skipped once that neighbour's context exists.)
      {
        const rows = ZONES[nb]?.shapeFloor || [], sx = Math.round(seam.shift[0]), sy = Math.round(seam.shift[1]), wide = zdef.theme === 'deep' || zdef.theme === 'nacre'; map.nbFloor ||= new Uint8Array(MAP * MAP);
        for (let y = wide ? 0 : Math.max(0, Math.floor(y0 - 20)); y < (wide ? MAP : Math.min(MAP, Math.ceil(y1 + 20))); y++) { const row = rows[y + sy]; if (row) for (let x = wide ? 0 : Math.max(0, Math.floor(x0 - 20)); x < (wide ? MAP : Math.min(MAP, Math.ceil(x1 + 20))); x++) if (!map.floor[y * MAP + x] && row[x + sx] === '#') map.nbFloor[y * MAP + x] = nb + 1; }
      }
      // The neighbour's trees and rocks beyond the line (view only: the walker never reaches them, the server moves it first).
      // A neighbour with a sprite set (meadow, ember, frost, fen) shows those sprites; any other theme (the Moonspore Canopy and later
      // shaped zones) shows what its scenery art draws (`City.art`, an empty ghostSet sends it down that path), so nothing pops in on crossing.
      const nz = ZONES[nb], set = nz && simpleSet(nz.theme); if (!nz || (!set && ['ember', 'frost', 'fen', 'meadow'].includes(nz.theme))) continue;
      const [shx, shy] = seam.shift; kin(nz);
      for (const o of nz.objects || []) {
        const art = City.art[o.kind];
        // Water is drawn by drawWater, not as an object: a meadow pond near a seam must already be there before you cross.
        if (o.kind === 'water' && nz.theme === 'meadow') { const wx = o.x - shx, wy = o.y - shy; if (!(wx >= 0 && wy >= 0 && wx < MAP && wy < MAP && map.floor[(wy | 0) * MAP + (wx | 0)])) (map.ghostWater ||= []).push({ ...o, x: wx, y: wy }); continue; }
        if (set && !WALL_KINDS.has(o.kind) && !((nz.theme === 'meadow' || nz.theme === 'ember' || nz.theme === 'frost' || nz.theme === 'fen') && art && !art.ground) ? !set[o.kind] : !art || art.ground || o.kind === 'void') continue;   // a landmark wall carries on across a seam, whatever the theme
        const gx = o.x - shx, gy = o.y - shy;
        // The neighbour can lie past this zone's own grid (the meadow is south of the Crags' 208 tiles): no grid limit, only the rule that it must not lie on our own land.
        if (gx >= 0 && gy >= 0 && gx < MAP && gy < MAP && map.floor[(gy | 0) * MAP + (gx | 0)]) continue;
        let best = 1e9, cross = 0; for (let k = 0; k < pts.length - 1; k++) { const d = segDist(gx, gy, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]); if (d < best) { best = d; cross = (pts[k + 1][0] - pts[k][0]) * (gy - pts[k][1]) - (pts[k + 1][1] - pts[k][1]) * (gx - pts[k][0]); } }
        if (cross * seam.side > 0 || WALL_KINDS.has(o.kind) && best < 3) map.ghosts.push({ ...o, x: gx, y: gy, ghostSet: set || {}, land: nz.theme, hx: o.x, hy: o.y });   // a wall piece can stand on the line itself
      }
    }
  }
  function paintVault() {
    map.ghosts = map.ghosts || []; map.vregs = vaultRegions();
    // The other side of a vault (Skaldholm's wall), drawn as one world: everything the other zone owns on its side of the wall line, in
    // this zone's frame (its coordinates = ours + shift), so a crossing changes nothing on screen. The ground is drawn in draw() (clipped
    // to the region), the scenery here as ghosts. The city's own wall stands in `strip` and is replaced by the shaped zone's ramparts.
    vaultScenery();
  }
  function vaultScenery() {
    map.vlights = []; map.ghosts = map.ghosts.filter(o => !o.behind);
    for (const R of map.vregs) {
      const T = ZONES[R.to]; if (!T) continue;
      map.ghosts.push(...vaultGhosts(R, [T.objects]));
      for (const o of T.objects || []) {      // the other side's lamps and fires light the night through the opening too
        if (!['lamp', 'brazier', 'torch', 'campfire', 'hearth', 'forge', 'lantern', 'house', 'inn', 'shop', 'meadow_cottage', 'meadow_mill'].some(k => o.kind.includes(k))) continue;
        const gx = o.x - R.shift[0], gy = o.y - R.shift[1]; if (inRegion(R, gx, gy)) map.vlights.push({ ...o, x: gx, y: gy });
      }
    }
  }
  // The other zone's scenery inside the region, in our frame. Seasonal pieces come and go with the event (the server announces them
  // after the zone is built), so `vaultSeason` rebuilds those when the set changes.
  function distToLine(R, x, y) {      // the wall line is the first half of the region polygon
    const P = R.other, n = P.length / 4; let d = 1e9;
    for (let k = 0; k < n - 1; k++) d = Math.min(d, segDist(x, y, P[2 * k], P[2 * k + 1], P[2 * k + 2], P[2 * k + 3]));
    return d;
  }
  const ownWallNear = (x, y) => (zdef.objects || []).some(o => o.layout === 'shape_v1' && WALL_KINDS.has(o.kind) && Math.hypot(o.x - x, o.y - y) < 2.5);
  function vaultGhosts(R, sources) {
    const T = ZONES[R.to], set = ghostSetFor(T.theme), out = []; kin(T);
    for (const src of sources) for (const o of src || []) {
      if (o.kind === 'ew_lava' || o.kind === 'lava' || o.kind === 'water' || o.kind === 'post' || o.kind === 'void' || City.art[o.kind]?.ground) continue;
      const gx = o.x - R.shift[0], gy = o.y - R.shift[1];
      // Skaldholm's own wall is the wall: the shaped zone's ramparts stand exactly on it, so the city's wall is drawn from the other side only where
      // this zone has none of its own (past the ends of its run); and the shaped zone's ramparts are drawn in the city only beyond the city's square.
      const wall = WALL_KINDS.has(o.kind);
      if (wall && T.theme === 'city' ? !(distToLine(R, gx, gy) <= 5 && !ownWallNear(gx, gy)) && !(inRegion(R, gx, gy) && distToLine(R, gx, gy) > 5) : wall && R.hide ? !inPoly(R.other, gx, gy) || inSquare(gx, gy) : !inRegion(R, gx, gy)) continue;
      out.push({ ...o, x: gx, y: gy, ghostSet: set, behind: true, land: T.theme, hx: o.x, hy: o.y });
    }
    const onWall = o => { const x = Math.floor(o.x), y = Math.floor(o.y); if (x < 0 || y < 0 || x >= MAP || y >= MAP || WALL_KINDS.has(o.kind)) return false; const d = map.edgeDist?.[y * MAP + x]; return !!map.floor?.[y * MAP + x] || d > 0 && d < 4; };
    return map.country ? out.filter(o => !map.country.lost(o) && !onWall(o)) : out;
  }
  function vaultSeason(R) {
    const src = [window.Seasonal?.decor(R.to), window.Festival?.objects(R.to), window.Halloween?.objects(R.to), window.Christmas?.objects(R.to), window.Easter?.objects(R.to), window.Solstice?.objects(R.to), window.Valentines?.objects(R.to)];
    const key = src.map(a => (a?.length || 0) + ':' + (a?.[0]?.kind || '')).join('|');
    if (R.seasonKey !== key) { R.seasonKey = key; R.season = vaultGhosts(R, src); }
    return R.season;
  }
  const WALL_KINDS = new Set(['rampart', 'tower', 'wall']);
  // A region never reaches into the city's own walls: the neighbours' borders lean across the city's square, but inside Skaldholm the city is the city.
  const inSquare = (x, y) => zdef.shapeFloor ? x >= 0 && y >= 0 && x < MAP && y < MAP && !!map.floor[(y | 0) * MAP + (x | 0)] : !!zdef.city && x >= zdef.city.x0 - 1.5 && x <= zdef.city.x1 + 1.5 && y >= zdef.city.y0 - 1.5 && y <= zdef.city.y1 + 1.5;   // (the city's own wall stands 1 tile outside its square)
  const pastWall = (R, x, y) => (x - R.arch.x) * R.walk[0] + (y - R.arch.y) * R.walk[1] >= 1.5;      // beyond the straight wall this vault stands in
  const inRegion = (R, x, y) => R.hide && map.country?.of.has(R) ? map.country.owner(x, y) === R : inPoly(R.other, x, y) && (!R.hide || (!inSquare(x, y) && pastWall(R, x, y)));
  // Our own scenery where the other zone owns the ground (Skaldholm outside its wall), and the city's own wall beside the line, is not drawn.
  function ownHidden(o) {
    for (const R of map.vregs) if (R.hide && inPoly(R.other, o.x, o.y) && !inSquare(o.x, o.y) && pastWall(R, o.x, o.y)) return true;
    return false;
  }
  // Point in a polygon given as a flat [x, y, ...] array (with its bounding box cached on the array).
  function inPoly(P, x, y) {
    if (!P) return false;
    if (!P.bb) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < P.length; i += 2) { a = Math.min(a, P[i]); c = Math.max(c, P[i]); b = Math.min(b, P[i + 1]); d = Math.max(d, P[i + 1]); } P.bb = [a, b, c, d]; }
    const bb = P.bb; if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) return false;
    let inside = false;
    for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
      if ((P[i + 1] > y) !== (P[j + 1] > y) && x < (P[j] - P[i]) * (y - P[i + 1]) / (P[j + 1] - P[i + 1]) + P[i]) inside = !inside;
    }
    return inside;
  }
  const ghostSetFor = theme => simpleSet(theme) || (theme === 'city' ? sprites : {});
  // The regions of every vault of this zone: `other` = what the other zone owns (in our frame), `strip` = the city's own wall beside the
  // line, `shift` = the other zone's cell minus ours. A shaped zone stores them for its own frame; the city reads them from each neighbour.
  function vaultRegions() {
    const out = [];
    for (const p of zdef.portals || []) {
      if (!p.vault || !ZONES[p.to]) continue;
      if (zdef.shape?.vaultRegions) {
        for (const r of zdef.shape.vaultRegions) if (r.portal === p.id) out.push({ to: p.to, shift: p.vault, other: r.city, strip: r.strip });
      } else {
        const T = ZONES[p.to], q = (T.portals || []).find(x => x.to === zone && x.vault); if (!q || !T.shape?.vaultRegions) continue;
        const mv = (P) => { const o = P.slice(); for (let i = 0; i < o.length; i += 2) { o[i] += q.vault[0]; o[i + 1] += q.vault[1]; } return o; };
        for (const r of T.shape.vaultRegions) if (r.to === zone) out.push({ to: p.to, shift: p.vault, other: mv(r.land), strip: mv(r.strip), hide: true, walk: p.walk, arch: (zdef.exitArches || []).find(a => a.portal === p.id) });
      }
    }
    return out;
  }
  const BLEND_REACH = 14;
  // Sprites of the zones whose scenery can be drawn from the other side of a seam.
  const simpleSet = theme => theme === 'ember' ? emberSprites : theme === 'frost' ? frostSprites : theme === 'fen' ? fenSprites : theme === 'meadow' ? sprites : null;
  // The noise seeds buildMap gives each theme's ground tone (first, second): groundSample must use the same field as the neighbour's own map.
  const TONE_SEEDS = { ember: [11, 12], frost: [21, 22], fen: [31, 32], city: [41, 42], wyrd: [61, 62], deep: [81, 82], nacre: [81, 82], astral: [91, 92], prismwaste: [101, 102], orrery: [111, 112], moonspore: [121, 122], stormglass: [131, 132], sunward: [141, 142], ribbonwild: [151, 152], tanglecrown: [161, 162], worldtree: [171, 172], heartwood: [181, 182], lapiserg: [191, 192], frostwake: [201, 202], cairnspine: [211, 212], yearwheel: [221, 222] };
  const nbClassCache = new Map();
  // The ground class of zone `nz` at its own cell, from the same spans buildMap reads (0 where it has none).
  function nbClassAt(nz, x, y) {
    if (!nz.groundSpans) return 0;
    let a = nbClassCache.get(nz); if (!a) { const n = nz.size; a = new Uint8Array(n * n); for (const [gy, x0, x1, k] of nz.groundSpans) a.fill(k, gy * n + x0, gy * n + x1 + 1); nbClassCache.set(nz, a); }
    return x >= 0 && y >= 0 && x < nz.size && y < nz.size ? a[y * nz.size + x] : 0;
  }
  // The ground of zone `nz` at its own cell (x, y): the same noise and trail test as buildMap, so a mapped cell looks as it will on arrival.
  function groundSample(nz, x, y) {
    const cx = x + .5, cy = y + .5, [a, b] = TONE_SEEDS[nz.theme] || [1, 2];
    const tone = vnoise(cx * .16, cy * .16, a) * .65 + vnoise(cx * .55, cy * .55, b) * .35;
    if (nz.theme === 'nacre') return { tone, dirt: roadAt(nz.roads, cx, cy) };     // the city's ground is its streets and squares (paintRoads), not trails
    let d = 99; for (const p of nz.paths || PATHS) for (let k = 0; k < p.length - 1; k++) d = Math.min(d, segDist(cx, cy, p[k][0], p[k][1], p[k + 1][0], p[k + 1][1]));
    if (nz.theme === 'meadow') { const o = nz.shape ? nz.shape.offset : [0, 0]; d = Math.min(d, Math.hypot(cx - 36 - o[0], cy - 36 - o[1]) - 2.4); }
    return { tone, dirt: d < 1.15 + vnoise(cx * .5, cy * .5, 3) * .6 ? 1 : 0, k: nbClassAt(nz, x, y) };
  }
  // The exact colour a class-painted zone gives a cell (what buildChunk fills), or null for a theme without class ground.
  function classLook(theme, k, tone, dirt, alt) {
    if (theme === 'meadow' && window.Landscape) return Landscape.look(k, tone, dirt, alt);
    if (theme === 'worldtree') return dirt ? `hsl(${34+tone*8}, 42%, ${46+tone*8+alt}%)` : k ? veyrClassGround(k, tone, alt) : `hsl(${142+tone*18}, 51%, ${33+tone*10+alt}%)`;
    if (theme === 'tanglecrown') return dirt ? `hsl(${34+tone*8}, ${37+tone*7}%, ${44+tone*8+alt}%)` : k ? tangleClassGround(k, tone, alt) : `hsl(${133+tone*19}, ${48+tone*9}%, ${29+tone*11+alt}%)`;
    if (theme === 'lapiserg') return dirt ? `hsl(${34+tone*7}, 47%, ${63+tone*8+alt}%)` : k ? lapisClassGround(k, tone, alt) : `hsl(${35+tone*11}, ${58+tone*8}%, ${57+tone*12+alt}%)`;
    if (theme === 'cairnspine') return dirt ? `hsl(${31+tone*8}, 32%, ${54+tone*7+alt}%)` : k ? cairnClassGround(k, tone, alt) : `hsl(${210+tone*9}, ${9+tone*7}%, ${38+tone*9+alt}%)`;
    if (theme === 'frostwake') return dirt ? `hsl(${197+tone*9}, 43%, ${72+tone*8+alt}%)` : k ? frostwakeClassGround(k, tone, alt) : `hsl(${198+tone*14}, ${23+tone*14}%, ${83+tone*10+alt}%)`;
    if (theme === 'sunward') return dirt ? `hsl(${35 + tone * 9}, 43%, ${58 + tone * 8 + alt}%)` : k ? sunwardClassGround(k, tone, alt) : `hsl(${100 + tone * 22}, ${47 + tone * 10}%, ${34 + tone * 13 + alt}%)`;
    return null;
  }
  // Greenmeadow's ground classes (scripts/greenmeadow_design.py, `groundSpans`): sand, tilled field, downs, forest floor, clover, scarp.
  function meadowGround(k, tone, alt, y) {
    if (k === 1) return `hsl(${44 + tone * 6}, ${50 + tone * 8}%, ${70 + tone * 7 + alt}%)`;
    if (k === 2) return `hsl(${26 + tone * 6}, 36%, ${(y % 3 ? 34 : 28) + tone * 6 + alt}%)`;
    if (k === 3) return `hsl(${72 + tone * 14}, ${32 + tone * 10}%, ${45 + tone * 10 + alt}%)`;
    if (k === 4) return `hsl(${112 + tone * 14}, ${38 + tone * 10}%, ${24 + tone * 9 + alt}%)`;
    if (k === 5) return `hsl(${90 + tone * 14}, ${50 + tone * 10}%, ${41 + tone * 11 + alt}%)`;
    return `hsl(${34 + tone * 10}, ${14 + tone * 8}%, ${39 + tone * 9 + alt}%)`;
  }
  const MEADOW_MINI = ['', '#e2cf9a', '#8a6a48', '#98a460', '#3e6c3e', '#80aa58', '#827868'];
  // The Crags' ground classes (scripts/crags_design.py): pale ash, red scree, ochre terrace, black sand, quarry stone, the cooled crust beside the lava, wet steam rock.
  function emberGround(k, tone, alt) {
    if (k === 1) return `hsl(${28 + tone * 8}, ${10 + tone * 6}%, ${42 + tone * 9 + alt}%)`;
    if (k === 2) return `hsl(${14 + tone * 8}, ${44 + tone * 8}%, ${27 + tone * 8 + alt}%)`;
    if (k === 3) return `hsl(${24 + tone * 7}, ${44 + tone * 8}%, ${33 + tone * 9 + alt}%)`;
    if (k === 4) return `hsl(${255 + tone * 20}, ${7 + tone * 5}%, ${14 + tone * 7 + alt}%)`;
    if (k === 5) return `hsl(${32 + tone * 6}, ${20 + tone * 6}%, ${47 + tone * 9 + alt}%)`;
    if (k === 6) return `hsl(${10 + tone * 8}, ${26 + tone * 8}%, ${19 + tone * 6 + alt}%)`;
    return `hsl(${200 + tone * 12}, ${10 + tone * 6}%, ${36 + tone * 9 + alt}%)`;
  }
  const EMBER_MINI = ['', '#90877c', '#8f4a2a', '#a9703c', '#2a2730', '#a8967a', '#3a2820', '#68727a'];
  // Emberwake Caldera's ground classes (scripts/ember_design.py): ash, cinder, obsidian glass, basalt plates, scorched earth, crater floor, quenched basin, pale ash, black sand, cooled slag.
  const EMBERWAKE_MINI = ['', '#4c4650', '#5a342c', '#2e3552', '#6a6870', '#6b4a34', '#6e2f26', '#52687a', '#8f8a86', '#262628', '#7a3a22'];
  // Rimeveil's ground classes (scripts/rimeveil_design.py): packed snow, blue glacier ice, hoar-frosted stone, dark moraine, bright powder, the wet bank beside the ice rings, old crevassed ice.
  function frostGround(k, tone, alt) {
    if (k === 1) return `hsl(${208 + tone * 8}, ${30 + tone * 8}%, ${79 + tone * 6 + alt * .6}%)`;
    if (k === 2) return `hsl(${200 + tone * 10}, ${58 + tone * 8}%, ${70 + tone * 7 + alt * .6}%)`;
    if (k === 3) return `hsl(${214 + tone * 8}, ${14 + tone * 6}%, ${66 + tone * 7 + alt * .6}%)`;
    if (k === 4) return `hsl(${222 + tone * 10}, ${10 + tone * 6}%, ${44 + tone * 8 + alt * .6}%)`;
    if (k === 5) return `hsl(${204 + tone * 6}, ${44 + tone * 8}%, ${90 + tone * 4 + alt * .4}%)`;
    if (k === 6) return `hsl(${208 + tone * 8}, ${54 + tone * 8}%, ${58 + tone * 7 + alt * .6}%)`;
    return `hsl(${216 + tone * 10}, ${34 + tone * 8}%, ${60 + tone * 7 + alt * .6}%)`;
  }
  // Gloamfen's ground classes (scripts/gloamfen_design.py): peat, blackwater mud, moss, reed bed, brown clay, shingle, bog, the dry culvert's bed.
  function fenGround(k, tone, alt) {
    if (k === 1) return `hsl(${70 + tone * 12}, ${22 + tone * 8}%, ${25 + tone * 7 + alt * .8}%)`;
    if (k === 2) return `hsl(${50 + tone * 10}, ${20 + tone * 8}%, ${16 + tone * 6 + alt * .7}%)`;
    if (k === 3) return `hsl(${104 + tone * 14}, ${36 + tone * 12}%, ${30 + tone * 9 + alt * .8}%)`;
    if (k === 4) return `hsl(${66 + tone * 12}, ${34 + tone * 10}%, ${34 + tone * 8 + alt * .8}%)`;
    if (k === 5) return `hsl(${30 + tone * 8}, ${28 + tone * 8}%, ${34 + tone * 7 + alt * .8}%)`;
    if (k === 6) return `hsl(${44 + tone * 6}, ${24 + tone * 8}%, ${55 + tone * 7 + alt * .8}%)`;
    if (k === 7) return `hsl(${150 + tone * 14}, ${24 + tone * 8}%, ${14 + tone * 6 + alt * .7}%)`;
    return `hsl(${220 + tone * 10}, ${10 + tone * 6}%, ${12 + tone * 5 + alt * .6}%)`;
  }
  const FEN_MINI = ['', '#4e4a30', '#2a2e22', '#4f7a3c', '#6c7a3a', '#7a6544', '#a89a76', '#1e3030', '#22262c'];
  const FROST_MINI = ['', '#d4e0ec', '#9cc8e4', '#aab0b8', '#60646f', '#eef4fa', '#78aad6', '#8ca0be'];
  const MINI_QUIET = new Set(['ice', 'rock', 'bush', 'bones', 'cairn_pebble', 'ew_warmstone', 'tree', 'spire', 'ew_basalt', 'ew_obsidian', 'ew_slag', 'ew_ashtree', 'cairn_boulder']);   // authored Crags: the ground tells the story, dots of every stone only noise
  // The name of the part of an authored zone at a point (`regions`: names and [y, x0, x1, region + 1] runs).
  const regionCells = new WeakMap();
  function regionAt(x, y) {
    const R = zdef.regions, n = zdef.size; if (!R) return null;
    let cells = regionCells.get(R);
    if (!cells) { cells = new Uint8Array(n * n); for (const [ry, a, b, k] of R.spans) cells.fill(k, ry * n + a, ry * n + b + 1); regionCells.set(R, cells); }
    return R.names[cells[(y | 0) * n + (x | 0)] - 1] || null;
  }
  // The ground of another zone's theme, to blend toward it where two provinces meet.
  // The Deep's and Nacrehold's own floors (what deepGround paints), so a seam between them blends the real colours from both sides.
  function deepLook(theme, tone, dirt, alt, yf) {
    if (theme === 'nacre') return dirt === 2 ? `hsl(${174 + tone * 8}, 28%, ${72 + tone * 7}%)` : dirt ? `hsl(${184 + tone * 7}, 25%, ${56 + tone * 8}%)` : `hsl(${182 + tone * 12}, 32%, ${31 + tone * 9}%)`;
    return dirt ? `hsl(${46 + tone * 8}, ${24 + tone * 8}%, ${64 + tone * 8 + alt * .5}%)` : `hsl(${178 + tone * 16}, ${22 + tone * 10}%, ${22 + yf * 16 + tone * 8 + alt * .7}%)`;
  }
  function groundOf(theme, tone, dirt, alt, yf = .5) {
    if (theme === 'deep' || theme === 'nacre') return deepLook(theme, tone, dirt, alt, yf);
    if (theme === 'ember') return dirt ? `hsl(${22 + tone * 8}, ${20 + tone * 8}%, ${30 + tone * 8 + alt}%)` : `hsl(${12 + tone * 14}, ${10 + tone * 8}%, ${15 + tone * 11 + alt}%)`;
    if (theme === 'frost') return dirt ? `hsl(${208 + tone * 8}, ${26 + tone * 8}%, ${66 + tone * 6 + alt}%)` : `hsl(${200 + tone * 12}, ${44 + tone * 10}%, ${84 + tone * 8 + alt * .6}%)`;
    if (theme === 'fen') return dirt ? `hsl(${30 + tone * 6}, ${30 + tone * 6}%, ${27 + tone * 6 + alt}%)` : `hsl(${92 + tone * 16}, ${26 + tone * 12}%, ${21 + tone * 9 + alt * .8}%)`;
    if (theme === 'meadow' && window.Landscape) return Landscape.look(0, tone, dirt, alt);
    if (theme === 'meadow' || !BORDER_LOOK[theme]) return dirt ? `hsl(${30 + tone * 8}, ${38 + tone * 8}%, ${48 + tone * 8 + alt}%)` : `hsl(${100 + tone * 16}, ${46 + tone * 12}%, ${36 + tone * 12 + alt}%)`;
    const [h, sa, l] = BORDER_LOOK[theme]; return `hsl(${h + tone * 6}, ${sa}%, ${Math.min(88, l + (dirt ? 10 : 0) + tone * 8 + alt)}%)`;
  }
  // What lies past a border: the neighbouring province's own look as a wall (hue, saturation, lightness), so a border reads as
  // another zone. Keyed by the neighbour theme.
  const BORDER_LOOK = { ember: [14, 22, 17], frost: [203, 42, 70], fen: [92, 30, 17], city: [28, 12, 38], meadow: [112, 40, 24], wyrd: [32, 40, 30], sky: [255, 30, 70], deep: [190, 45, 26], nacre: [190, 38, 40],
    moonspore: [172, 30, 22], orrery: [235, 20, 24], astral: [160, 34, 24], prism: [32, 30, 46], prismwaste: [32, 30, 46], stormglass: [212, 26, 24], sunward: [100, 44, 34], ribbonwild: [330, 45, 62], tanglecrown: [133, 45, 24],
    worldtree: [142, 50, 28], lapiserg: [35, 55, 58], frostwake: [198, 30, 78], cairnspine: [210, 10, 40], yearwheel: [90, 28, 50], emberwake: [350, 20, 22] };
  function wallBlock(g, px, py, look, lift, tone, h) {
    const [H, S, L] = look, top = L + tone * 6 + h * 5, e = .7, hw = TW / 2 + e;
    g.fillStyle = `hsl(${H},${S}%,${Math.max(4, top - 9)}%)`; g.beginPath(); g.moveTo(px - hw, py + TH / 2 - lift); g.lineTo(px, py + TH - lift); g.lineTo(px, py + TH + e); g.lineTo(px - hw, py + TH / 2 + e); g.closePath(); g.fill();
    g.fillStyle = `hsl(${H},${S}%,${Math.max(3, top - 16)}%)`; g.beginPath(); g.moveTo(px + hw, py + TH / 2 - lift); g.lineTo(px, py + TH - lift); g.lineTo(px, py + TH + e); g.lineTo(px + hw, py + TH / 2 + e); g.closePath(); g.fill();
    g.fillStyle = `hsl(${H},${S}%,${Math.min(90, top)}%)`; g.beginPath(); g.moveTo(px, py - e - lift); g.lineTo(px + hw, py + TH / 2 - lift); g.lineTo(px, py + TH + e - lift); g.lineTo(px - hw, py + TH / 2 - lift); g.closePath(); g.fill();
  }
  // Outside the outline: coast is water; past a border you can cross (a seam) the neighbouring zone's own ground carries on;
  // past a border with only gates, the neighbour's ground behind a low rim; outer land a rocky rim. Beyond the band the backdrop shows.
  const SEA_S = 46, SEA_L = 16, SEA_COLOR = `hsl(200, ${SEA_S}%, ${SEA_L}%)`;   // open water beyond the shallows of a shaped zone
  const backdrop = () => zdef.theme === 'ember' || zdef.theme === 'city' ? '#0c0605' : zdef.theme === 'heartwood' ? '#140d07' : zdef.theme === 'deep' || zdef.theme === 'nacre' ? '#071018' : SEA_COLOR;      // what fills the screen past the last tile
  // The country past a border, painted like ours: the neighbour's own ground in its own colours, boulders where there is no way across,
  // and mist that takes it all into the backdrop before the last tile.
  // The ground beside the last tile runs on outside, two to seven tiles, before the land's common ground takes over: cut off at the tile's edge it stood in teeth.
  const landClass = () => zdef.theme === 'yearwheel' ? seasonClass : zdef.theme === 'gm_island' ? GMIsland.cls : null;      // lands whose kinds of ground follow from the place, not from the map
  const nearClass = () => { const seen = new Map(), own = landClass(), at = (x, y) => own ? own(x, y) : map.gk[y * MAP + x]; return (x, y) => { if (x < 0 || y < 0 || x >= MAP || y >= MAP) return 0; const k = y * MAP + x; if (!map.floor || map.floor[k]) return at(x, y); let v = seen.get(k); if (v !== undefined) return v;
    const R = 2 + Landscape.noise(x * .012 + 4, y * .012 + 9) * 6 | 0; let best = R * R + 1; v = 0; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const X = x + dx, Y = y + dy, d = dx * dx + dy * dy; if (d < best && X >= 0 && Y >= 0 && X < MAP && Y < MAP && map.floor[Y * MAP + X]) { best = d; v = at(X, Y); } } seen.set(k, v); return v; }; };
  function* outland(g, G, cells) {
    const by = new Map(), rim = [], far = [];
    for (const [x, y, i, px, py, own] of cells) {
      if (own || !map.edge?.[i] || map.nbFloor?.[i] && ctxs.has(map.nbFloor[i] - 1)) continue; const code = map.edge[i], c = String.fromCharCode(code), d = map.edgeDist[i]; let theme = zdef.theme, open = false;
      if (c >= 'A' && c <= 'Z') {
        const nb = (zdef.shape?.neighbours || [])[code - 65], seam = map.seamBy?.[nb]; theme = ZONES[nb]?.theme || 'ember'; if (seam && ctxs.has(nb)) continue; if (map.vregs?.some(R => inPoly(R.other, x + .5, y + .5))) open = true;      // (behind a vault the neighbour's ground comes on top, where it has any: this lies under it, without a rim of stones)
        if (seam) stand_in.add(nb); open ||= zdef.portals.some(p => p.seam && p.to === nb);
      } else if (c !== 'l') continue;
      if (!Landscape.of(theme)) theme = Landscape.of(zdef.theme) ? zdef.theme : 'meadow'; if (!by.has(theme)) by.set(theme, []); by.get(theme).push([px, py]);
      if (map.scree?.has(i)) for (let q = 0; q < 3; q++) rim.push([px + (hash2(x, y, 14 + q) - .5) * 60, py + TH / 2 + (hash2(x, y, 24 + q) - .5) * 30, x + q * 31, y, theme]);
      if (!open && d <= 2 && hash2(x, y, 9) < (d === 1 ? .62 : .30)) rim.push([px + (hash2(x, y, 4) - .5) * 26, py + TH / 2 + (hash2(x, y, 5) - .5) * 12, x, y, theme]);
    }
    if (!by.size) return;
    for (const [theme, list] of by) {
      const land = Landscape.land(theme, flatLook(theme)); if (!land?.tones) continue; g.save(); g.beginPath(); for (const [px, py] of list) { g.moveTo(px, py - .8); g.lineTo(px + TW / 2 + 1.6, py + TH / 2); g.lineTo(px, py + TH + .8); g.lineTo(px - TW / 2 - 1.6, py + TH / 2); g.closePath(); } g.clip();
      yield* Landscape.steps(g, G, { map: { tone: map.tone, dirt: NO_ROADS(MAP), floor: null, gk: null, edge: null }, MAP, CH, TW, TH, cls: theme === zdef.theme && (map.gk || landClass()) ? nearClass() : null, scale: chunkScale, objects: [], litter: () => [], still: null, blend: () => null, land: { ...land, whole: false }, mix: 0, shade: null, paved: () => false }); g.restore();
    }
    rim.sort((a, b) => a[1] - b[1]); for (const [px, py, x, y, theme] of rim) { const st = Flora.stone([26, 34, 22, 42][hash2(x, y, 6) * 4 | 0], hash2(x, y, 7) * 6 | 0, theme === 'ember' || theme === 'emberwake' ? 'ash' : theme === 'moonspore' ? 'moon' : undefined); g.fillStyle = 'rgba(16,26,30,.30)'; g.beginPath(); g.ellipse(px + st.w * .16, py, st.w * .52, st.w * .20, 0, 0, 6.283); g.fill(); g.drawImage(st.c, px + st.x, py + st.y, st.w, st.h); }
    // (the mist of the tiles around this chunk reaches into it: without them every chunk's edge showed)
    for (let y = G.y0 - 3; y < G.y0 + CH + 3; y++) for (let x = G.x0 - 3; x < G.x0 + CH + 3; x++) { const inside = x >= 0 && y >= 0 && x < MAP && y < MAP, i = y * MAP + x, c = inside ? map.edge[i] : 0, d = c ? map.edgeDist[i] : 99; if (inside && (map.floor[i] || map.nbFloor?.[i] || c === 99) || d < 6) continue; far.push([(x - y) * TW / 2 - G.ox, (x + y) * TH / 2 - G.oy + TH / 2, Math.min(d, 14)]); }
    if (far.length) { g.save(); g.beginPath(); { const P = (x, y) => [(x - y) * TW / 2 - G.ox, (x + y) * TH / 2 - G.oy], a = P(G.x0, G.y0), b = P(G.x0 + CH, G.y0), c = P(G.x0 + CH, G.y0 + CH), d = P(G.x0, G.y0 + CH); g.moveTo(a[0], a[1] - 1); g.lineTo(b[0] + 2, b[1]); g.lineTo(c[0], c[1] + 1); g.lineTo(d[0] - 2, d[1]); g.closePath(); g.clip(); } const col = backdrop(), [, H, S0, L] = /hsl\(([\d.]+), ([\d.]+)%, ([\d.]+)%\)/.exec(col) || [], tint = a => H ? `hsla(${H},${S0}%,${L}%,${a})` : col + Math.round(a * 255).toString(16).padStart(2, '0');
      for (const [px, py, d] of far) { const a = d > 12 ? 1 : Math.min(1, ((d - 5) / 7) ** 1.6 * .62), q = g.createRadialGradient(0, 0, 4, 0, 0, TW * 1.1); q.addColorStop(0, tint(a)); q.addColorStop(d > 12 ? .62 : .35, tint(a * .8)); q.addColorStop(1, tint(0)); g.save(); g.translate(px, py); g.scale(1, .5); g.fillStyle = q; g.fillRect(-TW * 1.1, -TW * 1.1, TW * 2.2, TW * 2.2); g.restore(); } g.restore(); }
  }
  const noRoads = new Map(), NO_ROADS = n => { if (!noRoads.has(n)) noRoads.set(n, new Uint8Array(n * n)); return noRoads.get(n); };
  function outsideTile(g, px, py, code, x, y, tone, alt, ember, d) {
    const c = String.fromCharCode(code), h = hash2(x, y, 9), e = .7;
    const flat = col => { g.fillStyle = col; g.beginPath(); g.moveTo(px, py - e); g.lineTo(px + TW / 2 + e, py + TH / 2); g.lineTo(px, py + TH + e); g.lineTo(px - TW / 2 - e, py + TH / 2); g.closePath(); g.fill(); };
    if (c === 'c') {
      // The shallows fade into the open sea over the 14-tile band and end exactly on SEA_COLOR, which fills everything beyond
      // (drawSky), so there is no edge of blackness: the water simply goes on.
      const f = Math.max(0, 1 - d / 14);
      flat(`hsl(${200 + tone * 12 * f}, ${SEA_S + (48 - SEA_S + tone * 8) * f}%, ${SEA_L + (26 - SEA_L) * f + (tone * 8 + alt * .6) * f}%)`);
      if (h > .72 && d < 10) { g.strokeStyle = `rgba(190,230,245,${.3 - d * .02})`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(px - 7, py + TH / 2); g.lineTo(px + 7, py + TH / 2 + 2); g.stroke(); }
      return;
    }
    if (c >= 'A' && c <= 'Z') {
      const nb = (zdef.shape?.neighbours || [])[code - 65], theme = ZONES[nb]?.theme || 'ember', seam = map.seamBy?.[nb];
      if (seam && ctxs.has(nb)) return;   // beyond a border you cross, the neighbour's own ground chunks are drawn (drawNeighbourGround)
      if (map.vregs?.some(R => R.to === nb && inPoly(R.other, x + .5, y + .5))) return;   // beyond a vault the other zone's ground is drawn through the opening (its region): our own border tiles and wall blocks would show through as a step that pops when you cross
      if (seam) stand_in.add(nb);           // this chunk holds a generic stand-in for ground that neighbour has not drawn yet: it is re-rendered once the neighbour's context exists
      flat(groundOf(theme, tone, h > .93 && d < 4, alt));
      if (!zdef.portals.some(p => p.seam && p.to === nb)) { if (d <= 2) wallBlock(g, px, py, BORDER_LOOK[theme] || [215, 12, 26], d === 1 ? 14 * (.75 + h * .5) : 7, tone, h); }
      else if (d > 9) { g.fillStyle = `rgba(7,16,13,${(d - 9) * .17})`; g.beginPath(); g.moveTo(px, py - e); g.lineTo(px + TW / 2 + e, py + TH / 2); g.lineTo(px, py + TH + e); g.lineTo(px - TW / 2 - e, py + TH / 2); g.closePath(); g.fill(); }
      return;
    }
    if (c === 'l') { flat(ember ? `hsl(${14 + tone * 6},14%,${12 + h * 6}%)` : `hsl(${35 + tone * 8},18%,${15 + h * 7}%)`); if (d <= 2) wallBlock(g, px, py, ember ? [14, 14, 18] : [35, 18, 22], d === 1 ? 12 * (.75 + h * .5) : 6, tone, h); return; }
    flat('#1a2024');
  }
  function paintMoonwell(rows) {
    map.floor = new Uint8Array(MAP * MAP); map.dirt.fill(0);
    (rows || []).forEach((row,y)=>{for(let x=0;x<MAP;x++)if(row[x]&&row[x]!==' '){
      map.floor[y*MAP+x]=1;map.dirt[y*MAP+x]=row[x]==='='?1:0;
    }});
  }
  const isVoid = (x, y) => !!map.floor && (x < 0 || y < 0 || x >= MAP || y >= MAP || !map.floor[y * MAP + x]);
  // Switch to another zone: new ground, obstacles and minimap. Everything tied to the old zone's coordinates goes.
  // ---------- zone contexts ----------
  // Everything the ground renderer reads about one zone. The hero's zone is current (the module variables); a seam neighbour
  // keeps its own context so its ground can be drawn beside the border and crossing swaps pointers, not a rebuild.
  const ctxs = new Map();
  // Contexts are unloaded: only the hero's zone, its seam and vault neighbours and the last CTX_RECENT zones visited keep one (a zone's
  // arrays, cloned objects and ground canvases are megabytes, and a long session or a Spark flight passes many zones). Anything else
  // is dropped in setZone and built again by ctxFor on return.
  const CTX_RECENT = 2; let ctxNear = new Set(), ctxRecent = [], ctxBuilds = 0, ctxDrops = 0;
  const dropBegun = cc => { if (cc.jobs) { for (const j of cc.jobs.values()) freeChunk(j.ch); cc.jobs.clear(); } };
  function dropCtx(k, cc) { for (const ch of cc.chunks.values()) freeChunk(ch); cc.chunks.clear(); dropBegun(cc); cc.empty.clear(); ctxs.delete(k); ctxDrops++; }
  const snapCtx = () => ({ z: zone, def: zdef, MAP, map, objects, nightLights, SHIFT, SPAWN, chunks });
  function adoptCtx(c) { zone = c.z; zdef = c.def; MAP = c.MAP; map = c.map; objects = c.objects; nightLights = c.nightLights; SHIFT = c.SHIFT; SPAWN = c.SPAWN; chunks = c.chunks; }
  // Neighbours are built one at a time, each a while after the last one was DONE: timers all set at the crossing fall due together on a slow machine, and then there is no picture at all until every one is built.
  let nbQueue = [], nbTimer = 0;
  function nbPump() {
    nbTimer = 0; const to = nbQueue.shift(); if (to === undefined) return;
    if (ZONES[to] && ctxNear.has(to)) { ctxFor(to); loadSceneEnemyArt(ZONES[to].slimes || []); }      // (a flight may have carried the hero on: only what is still a neighbour)
    if (nbQueue.length) nbTimer = setTimeout(nbPump, ctxs.has(nbQueue[0]) ? 0 : window.Water?.software ? 700 : 300);
  }
  function ctxFor(z) {
    let c = ctxs.get(z); if (c) return c;
    c = { z, def: ZONES[z], MAP: ZONES[z].size, map: { dirt: new Uint8Array(0), tone: new Float32Array(0) }, objects: [], nightLights: [], SHIFT: [0, 0], SPAWN: ZONES[z].spawn, chunks: new Map(), empty: new Set(), limit: 40 };
    ctxs.set(z, c); ctxBuilds++;
    const keep = snapCtx(); adoptCtx(c);
    try { buildMap(); c.MAP = MAP; c.objects = objects; c.nightLights = nightLights; c.SHIFT = SHIFT; c.SPAWN = SPAWN; }
    finally { adoptCtx(keep); }
    return c;
  }
  // A ground chunk of a neighbour's context (rendered with that context current), or null when the chunk has no ground to draw.
  // Painted ground is made a few milliseconds a frame here too: WAIT means it has been begun, and a piece of that zone's small map lies there until it is ready.
  const WAIT = {}; let nbUntil = Infinity, nbThen = 0;
  // Without a graphics chip the ground takes seconds to paint. The world is shown at once all the same: what is not ready lies there as a piece of the small map and is painted a little every frame.
  let miniLate = false; const inSteps = () => !!window.Water?.software && painted() && (miniLate || !!miniCache.get(zone)?.base); let waiting = 0;
  function neighbourSteps(c, cx, cy, until) {
    const k = cy * 100 + cx, jobs = c.jobs ||= new Map(), keep = snapCtx(); adoptCtx(c);
    try {
      if (!painted()) return renderChunk(cx, cy); let job = jobs.get(k); if (job && job.ch.baked !== stillWater()) { freeChunk(job.ch); job = null; } if (!job) jobs.set(k, job = landJob(cx, cy));
      while (!job.it.next().done) if (performance.now() > until) return WAIT; jobs.delete(k); job.ch.partial = false; return job.ch;
    } finally { adoptCtx(keep); }
  }
  // The small map draws a marsh's water blue and its banks as pale sand. As a stand-in for the ground it is laid over with the marsh's own brown-green.
  const murky = new WeakMap(), murk = (base, z) => { if (!base || !Landscape.of(ZONES[z].theme)?.bog) return base; let c = murky.get(base); if (!c) { c = document.createElement('canvas'); c.width = base.width; c.height = base.height; const q = c.getContext('2d'); q.drawImage(base, 0, 0); q.globalCompositeOperation = 'multiply'; q.fillStyle = '#7c7c58'; q.fillRect(0, 0, c.width, c.height); q.globalCompositeOperation = 'destination-in'; q.drawImage(base, 0, 0); murky.set(base, c); } return c; };
  function standIn(g, c, cx, cy, ox, oy) {
    const base = murk(miniCache.get(c.z)?.base, c.z), w = Math.min(CH, c.MAP - cx * CH), h = Math.min(CH, c.MAP - cy * CH); g.save(); g.transform(TW / 2, TH / 2, -TW / 2, TH / 2, ox, oy);
    if (!base) { const [H, S, L] = BORDER_LOOK[ZONES[c.z].theme] || [100, 30, 34], F = c.map.floor; g.fillStyle = `hsl(${H}, ${S}%, ${L}%)`; for (let y = cy * CH; y < cy * CH + h; y++) for (let x = cx * CH; x < cx * CH + w; x++) if (!F || F[y * c.MAP + x]) g.fillRect(x, y, 1.02, 1.02); g.restore(); return; }
    const q = base.width / c.MAP; g.imageSmoothingEnabled = true; g.drawImage(base, cx * CH * q, cy * CH * q, w * q, h * q, cx * CH, cy * CH, w, h); g.restore();
  }
  function neighbourChunk(c, cx, cy) {
    const k = cy * 100 + cx; if (c.empty.has(k)) return null;
    let ch = c.chunks.get(k);
    if (ch && staleChunk(ch)) { ch.c.width = 1; ch.c.height = 1; c.chunks.delete(k); ch = null; }
    if (!ch) {
      let any = false; const m = c.map;
      for (let ty = 0; ty < CH && !any; ty++) for (let tx = 0; tx < CH; tx++) { const x = cx * CH + tx, y = cy * CH + ty; if (x < c.MAP && y < c.MAP && (m.floor ? m.floor[y * c.MAP + x] || m.edge[y * c.MAP + x] : true)) { any = true; break; } }
      if (!any) { c.empty.add(k); return null; }
      const softly = miniCache.has(c.z) || inSteps(); if (performance.now() > nbUntil && softly) return WAIT;
      ch = neighbourSteps(c, cx, cy, softly ? nbUntil : Infinity); if (ch === WAIT) return WAIT;
      if (c.chunks.size >= c.limit) { const oldest = c.chunks.keys().next().value, old = c.chunks.get(oldest); old.c.width = 1; old.c.height = 1; c.chunks.delete(oldest); }
    } else c.chunks.delete(k);
    c.chunks.set(k, ch); return ch;
  }
  // The tiles beyond a gate's arch that are floor on both sides.
  function sharedStrip(c, { shift: [shx, shy], arch, walk }) {
    const all = map.shared ||= new Map(); let L = all.get(c.z); if (L) return L; L = []; const n = c.MAP, F = c.map.floor; if (!F || !map.floor) return null;
    for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) { if (!map.floor[y * MAP + x] || (x + .5 - arch.x) * walk[0] + (y + .5 - arch.y) * walk[1] < -1.2) continue; const X = Math.round(x + shx), Y = Math.round(y + shy); if (X >= 0 && Y >= 0 && X < n && Y < n && F[Y * n + X]) L.push([x, y]); } all.set(c.z, L); return L;
  }
  // The neighbour's ground in this zone's frame (its cell = ours + shift), for the part of the screen beyond the border.
  function drawNeighbourGround(g, c, shift, cx, cy, sxo, syo, wanted, later) {
    const [shx, shy] = shift, cs = [s2w(0, 0), s2w(VW, 0), s2w(0, VH), s2w(VW, VH)];
    const x0 = Math.min(...cs.map(q => q[0])) + shx - 2, x1 = Math.max(...cs.map(q => q[0])) + shx + 2, y0 = Math.min(...cs.map(q => q[1])) + shy - 2, y1 = Math.max(...cs.map(q => q[1])) + shy + 2, n = Math.ceil(c.MAP / CH), out = [], late = later || [], need = [];
    for (let by = clamp(Math.floor(y0 / CH), 0, n - 1); by <= clamp(Math.floor(y1 / CH), 0, n - 1); by++) for (let bx = clamp(Math.floor(x0 / CH), 0, n - 1); bx <= clamp(Math.floor(x1 / CH), 0, n - 1); bx++) out.push([bx, by]);
    out.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
    for (const [bx, by] of out) {
      const G = chunkGeom(bx, by), dx = G.ox - (shx - shy) * TW / 2 - cx + VW / 2 + sxo, dy = G.oy - (shx + shy) * TH / 2 - cy + VH / 2 + syo;
      if (dx > VW || dy > VH || dx + G.w < 0 || dy + G.h < 0) continue;
      if (wanted && !wanted(bx, by)) continue;      // a clipped region: never render a chunk nothing of it will show
      if (!g) { need.push([bx, by]); continue; }
      const ch = neighbourChunk(c, bx, by); if (ch === WAIT) { standIn(g, c, bx, by, dx - G.ox, dy - G.oy); c.usedAt = performance.now(); } else if (ch) { drawGroundChunk(g, ch.c, dx, dy, G); if (ch.fringe) late.push([ch.fringe, dx, dy]); c.usedAt = performance.now(); }
    }
    if (!g) return need;      // (without a picture to draw on: which chunks it would take)
    if (!later) for (const f of late) drawFringe(g, ...f);
  }
  // Out there the drawn land stops somewhere: where it would stop at a ruled edge it goes into the mist instead (the edges that already fade by themselves are left alone).
  function mistEdges(g) {
    const L = map.country?.mist; if (!L?.length) return;
    const col = backdrop(); let puff = mistPuffs.get(col); if (!puff) { puff = document.createElement('canvas'); puff.width = 128; puff.height = 64; const q = puff.getContext('2d'); q.scale(1, .5); const G = q.createRadialGradient(64, 64, 2, 64, 64, 64), at = a => /^#/.test(col) ? col + Math.round(a * 255).toString(16).padStart(2, '0') : col.replace('hsl(', 'hsla(').replace(')', `, ${a})`); for (const [t, a] of [[0, .92], [.35, .74], [.7, .22], [1, 0]]) G.addColorStop(t, at(a)); q.fillStyle = G; q.fillRect(0, 0, 128, 128); mistPuffs.set(col, puff); }
    for (const [x, y, a] of L) { const [sx, sy] = w2s(x, y); if (sx < -150 || sy < -75 || sx > VW + 150 || sy > VH + 75) continue; g.globalAlpha = a; g.drawImage(puff, sx - 150, sy - 75, 300, 150); } g.globalAlpha = 1;
  }
  // Between the city's lawn and the foot of its own wall the land outside showed through as a cold strip: trodden earth lies there, with grass leaning in over it.
  const feet = new Map();
  function footOf(side, road, v) {
    const key = side * 100 + road * 10 + v; let F = feet.get(key); if (F) return F; const D = .46, [c, g] = canvasOf(84, 62, SPR), r = rngf(side * 97 + road * 31 + v * 13 + 5), ox = side ? 62 : 24, oy = 22, P = (a, b) => side ? [ox + (-b - a) * TW / 2, oy + (-b + a) * TH / 2] : [ox + (a + b) * TW / 2, oy + (a - b) * TH / 2];      // a along the wall, b out from the lawn to the wall
    const path = (a0, b0, a1, b1) => { g.beginPath(); [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].forEach((q, i) => { const p = P(...q); i ? g.lineTo(...p) : g.moveTo(...p); }); g.closePath(); }, A = P(.5, 0), B = P(.5, D), G = g.createLinearGradient(A[0], A[1], B[0], B[1]); for (const [t, col] of road ? [[0, '#867d6c'], [.6, '#6b6355'], [1, '#4a443b']] : [[0, '#5d6a35'], [.35, '#5a5236'], [1, '#393325']]) G.addColorStop(t, col); path(-.02, -.05, 1.02, D); g.fillStyle = G; g.fill();
    for (let i = 0; i < 26; i++) { const p = P(r(), r() * D), w = .7 + r() * r() * 2.6; g.fillStyle = r() < .5 ? 'rgba(30,26,18,.42)' : 'rgba(190,178,150,.34)'; g.beginPath(); g.ellipse(p[0], p[1], w, w * .55, 0, 0, 6.283); g.fill(); }
    if (!road) for (let i = 0; i < 30; i++) { const near = i < 22, p = P(r() * 1.02 - .01, near ? -.03 + r() * .13 : r() * D * .8), h = near ? 4 + r() * 5 : 3 + r() * 4; g.strokeStyle = ['#4d8a33', '#3c7229', '#68a343', '#5a8f3a'][i & 3]; g.lineWidth = 1.2; g.beginPath(); g.moveTo(p[0], p[1] + 1.5); g.quadraticCurveTo(p[0] + (r() - .5) * 2, p[1] - h * .5, p[0] + (r() - .5) * 5, p[1] - h); g.stroke(); }
    F = { c, w: 84, h: 62, ox, oy }; feet.set(key, F); return F;
  }
  function wallFoot(g) {
    let L = map.foot; if (!L) {      // (only along the long wall lines: the floor also runs a few tiles out through each gate, and there is no wall beside it there)
      const all = [], runs = new Map(), f = (x, y) => x >= 0 && y >= 0 && x < MAP && y < MAP && map.floor[y * MAP + x], gate = (x, y) => (zdef.exitArches || []).some(a => Math.hypot(a.x - x - .5, a.y - y - .5) < 3.6), add = (x, y, side, road, v) => { const k = side ? -1 - x : y; runs.set(k, (runs.get(k) || 0) + 1); all.push([x, y, side, road, v, k]); };
      for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) if (f(x, y)) { const road = map.dirt[y * MAP + x] ? 1 : 0, v = Math.floor(hash2(x, y, 53) * 4); if (!f(x, y - 1)) add(x, y, 0, road, v); if (!f(x - 1, y)) add(x, y, 1, road, v); }
      L = map.foot = all.filter(([x, y, , road, , k]) => runs.get(k) >= 14 && !(road && gate(x, y)));
    }
    for (const [x, y, side, road, v] of L) { const [sx, sy] = w2s(x, y); if (sx < -90 || sy < -70 || sx > VW + 90 || sy > VH + 70) continue; const F = footOf(side, road, v); g.drawImage(F.c, sx - F.ox, sy - F.oy, F.w, F.h); }
  }
  const mistPuffs = new Map();
  // Behind the walls several lands lie side by side, and their drawn borders overlap: each cell shows the one whose land is really nearest (0 our own ground, 1.. a neighbour). Rows of equal extent are joined into one piece.
  function countryOf(R) {
    const all = map.vregs.filter(r => r.hide && ctxs.get(r.to)?.map.edgeDist), key = all.map(r => r.to).join(); if (map.country?.key === key) return map.country.of.get(R); if (!all.length) return null;
    let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9; for (const r of all) for (let i = 0; i < r.other.length; i += 2) { bx0 = Math.min(bx0, r.other[i]); bx1 = Math.max(bx1, r.other[i]); by0 = Math.min(by0, r.other[i + 1]); by1 = Math.max(by1, r.other[i + 1]); } bx0 = Math.floor(bx0); by0 = Math.floor(by0); bx1 = Math.ceil(bx1); by1 = Math.ceil(by1);
    const far = all.map(r => { const m = ctxs.get(r.to).map, N = Math.round(Math.sqrt(m.floor.length)), [sx, sy] = r.shift; return (x, y) => { const X = Math.floor(x + sx), Y = Math.floor(y + sy); if (X < 0 || Y < 0 || X >= N || Y >= N) return 99; const i = Y * N + X; return m.floor[i] ? 0 : !m.edge[i] ? 99 : m.edge[i] === 99 ? .5 : m.edgeDist[i] || 99; }; });
    const of = new Map(all.map(r => [r, []])), open = all.map(() => new Map()), PAD = 6, W = bx1 - bx0 + PAD * 2, H = by1 - by0 + PAD * 2, near = new Uint8Array(W * H).fill(99), whose = new Int8Array(W * H).fill(-1);      // near: how far the shown ground of each cell is from its land
    for (let y = by0; y < by1; y++) { const seen = all.map(() => new Set()); let from = bx0, who = -1; for (let x = bx0; x <= bx1; x++) {
      let w = -1; if (x < bx1) { const k = y * MAP + x, inside = x >= 0 && y >= 0 && x < MAP && y < MAP; let best = inside ? map.floor[k] ? -1 : map.edge[k] ? map.edgeDist[k] || 98 : 98 : 98; for (let q = 0; q < all.length; q++) { const d = far[q](x + .5, y + .5) - (inPoly(all[q].other, x + .5, y + .5) ? .4 : 0); if (d < best) { best = d; w = q; } } near[(y - by0 + PAD) * W + x - bx0 + PAD] = Math.max(0, best); whose[(y - by0 + PAD) * W + x - bx0 + PAD] = w; }
      if (w !== who || x === bx1) { if (who >= 0) { const k = from + ',' + x, p = open[who].get(k); seen[who].add(k); if (p) p[3] = y + 1; else { const q = [from, y, x, y + 1]; open[who].set(k, q); of.get(all[who]).push(q); } } from = x; who = w; }
    } open.forEach((o, q) => { for (const k of [...o.keys()]) if (!seen[q].has(k)) o.delete(k); }); }
    // The mist: from every cell with nothing on it that touches lit ground, five tiles in.
    const depth = new Uint8Array(W * H), mist = []; let edge = []; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (near[i] >= 9 && [i - 1, i + 1, i - W, i + W].some(k => near[k] < 7)) { depth[i] = 1; edge.push(i); } }
    for (let d = 1; d <= 6 && edge.length; d++) { const next = []; for (const i of edge) { const x = i % W + bx0 - PAD, y = (i / W | 0) + by0 - PAD; if ((x + y * 2) % 3 !== 1 || d === 1) mist.push([x + .5 + (hash2(x, y, 3) - .5) * .9, y + .5 + (hash2(x, y, 8) - .5) * .9, d < 3 ? .9 : ((7 - d) / 5) ** 1.6 * .8]); for (const k of [i - 1, i + 1, i - W, i + W]) if (!depth[k] && near[k] < 9) { const X = k % W + bx0 - PAD, Y = (k / W | 0) + by0 - PAD; if (X >= 0 && Y >= 0 && X < MAP && Y < MAP && map.floor[Y * MAP + X]) continue; depth[k] = d + 1; next.push(k); } } edge = next; }
    const lost = o => { const x = Math.floor(o.x) - bx0 + PAD, y = Math.floor(o.y) - by0 + PAD; if (x < 0 || y < 0 || x >= W || y >= H) return false; const i = y * W + x; return near[i] >= 9 || depth[i] > 0 && depth[i] < 4; }; const owner = (x, y) => { const X = Math.floor(x) - bx0 + PAD, Y = Math.floor(y) - by0 + PAD; return X < 0 || Y < 0 || X >= W || Y >= H ? null : all[whose[Y * W + X]] || null; };
    map.country = { key, of, mist, lost, owner }; vaultScenery(); for (const r of all) r.seasonKey = null;      // (the trees and lamps out there follow the same map)
    return of.get(R);
  }
  // A neighbour's creature seen where neither zone has any ground: it would hang in the dark.
  const adrift = (x, y) => { if (!painted() || !map.floor) return false; const X = Math.floor(x), Y = Math.floor(y), i = Y * MAP + X; if (map.country) return map.country.lost({ x, y }); if ((map.vregs || []).some(R => inRegion(R, x, y))) return false; return X < 0 || Y < 0 || X >= MAP || Y >= MAP || !map.floor[i] && !map.nbFloor?.[i] && (!map.edge[i] || map.edge[i] !== 99 && map.edgeDist[i] >= 9); };
  // A chunk drawn before a seam neighbour's context existed holds a generic stand-in for the ground beyond the line. Seen as a neighbour from across the line, such a chunk
  // would paint the stand-in over the real ground, so the ground would change when you cross: a chunk is stale once any zone it stood in for has its context.
  const staleChunk = ch => ch.partial && unfinished(ch) || ch.standIn && ch.standIn.some(nb => ctxs.has(nb)) || ch.baked !== undefined && ch.baked !== stillWater();      // (or its water moves now and did not then, or the other way round)
  function setZone(z, walked) {
    window.Landscape?.repace(); window.Flora?.sweep(); window.Wilds?.sweep(); window.MeadowDock?.sweep(); dropJobs(); calmSince = strolled = 0;
    miniFade = null;
    { const left = ctxs.get(zone); if (left) left.usedAt = performance.now(); }     // the zone you leave is still on screen: keep its ground
    const leftZone = zone;
    zone = ZONES[z] ? z : 0;
    ctxRecent = (leftZone === zone ? ctxRecent : [leftZone, ...ctxRecent]).filter((k, i, a) => k !== zone && a.indexOf(k) === i).slice(0, CTX_RECENT);
    adoptCtx(ctxFor(zone)); if (zdef.theme === 'longship') window.LongshipArt?.outboard(zdef, objects);
    // Neighbours across a seam keep a context too, built now so their ground is ready to draw beside the border and to swap
    // in when you cross; every other zone's ground is released.
    const keepZones = new Set([zone]);
    // At one tile scale the grids are big (up to ~420 tiles): building a neighbour's map arrays is the cost of a frame or more, so the
    // neighbours are built one per timer tick right after the crossing instead of inside it. A neighbour's and a recently left zone's
    // context is kept (only its ground canvases are released), so crossing back and forth rebuilds nothing; the rest are dropped.
    nbQueue = [];
    for (const p of zdef.portals || []) if (p.seam || p.vault) {
      keepZones.add(p.to); if (!nbQueue.includes(p.to)) nbQueue.push(p.to);
    }
    nbQueue.sort((a, b) => ctxs.has(b) - ctxs.has(a)); clearTimeout(nbTimer); nbTimer = setTimeout(nbPump, ctxs.has(nbQueue[0]) ? 0 : walked && window.Water?.software ? 2600 : 150);      // a slow machine first gets the step across behind it: the next borders are not in sight yet
    ctxNear = keepZones;
    const held = new Set([...keepZones, ...ctxRecent]);
    for (const [k, cc] of [...ctxs]) {
      if (!held.has(k)) dropCtx(k, cc);
      else if (!keepZones.has(k)) { for (const ch of cc.chunks.values()) freeChunk(ch); cc.chunks.clear(); cc.empty.clear(); }
    }
    if (leftZone !== zone) City.sweepSprites?.();     // scenery sprites of zones left two stays ago
    window.DayNight?.setZone(zdef);
    window.Weather?.setZone(zdef);
    if (mini) buildMini(walked);
    if (hero) { pendingNpc = null; pendingChest = null; pendingGather = null; cityRoute = []; hero.target = null; hero.pvpTargetId = null; hero.goal = null; }
    floaters = []; parts = []; effects = []; bolts = []; ebolts = []; drops = []; chests = []; signs = []; marker = null; slimes = []; farDots = []; remotePlayers.clear(); guards.clear(); ghostSlimes.clear(); ghostPlayers.clear(); bubbles.clear();
    instanceCleared = false; clearedAt = -99;
  }

  // ---------- sprites (drawn once) ----------
  const sprites = { tree: [], bush: [], rock: [] };
  function outlineUnion(g, circles, col, grow) { g.fillStyle = col; for (const c of circles) { g.beginPath(); g.arc(c.x, c.y, c.r + grow, 0, 6.283); g.fill(); } }
  function makeTree(v) {
    const [c, g] = canvasOf(210, 270, SPR), ax = 105, ay = 258, rng = rngf(100 + v * 17);
    const pal = [['#8bea8f', '#3fae55', '#1f6b3a'], ['#9be27a', '#4aa83a', '#256b2a'], ['#ffd06a', '#e58a2a', '#9a4a18'], ['#a5f0b8', '#38b48a', '#1b6b57']][v % 4];
    // trunk
    const tg = g.createLinearGradient(ax - 16, 0, ax + 16, 0); tg.addColorStop(0, '#6a4326'); tg.addColorStop(.55, '#9a6a3c'); tg.addColorStop(1, '#5a381e');
    g.fillStyle = tg; g.strokeStyle = OL; g.lineWidth = 4; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(ax - 22, ay); g.quadraticCurveTo(ax - 10, ay - 22, ax - 11, ay - 60); g.lineTo(ax - 12, ay - 118); g.lineTo(ax + 12, ay - 118); g.quadraticCurveTo(ax + 10, ay - 60, ax + 12, ay - 24); g.quadraticCurveTo(ax + 16, ay - 8, ax + 24, ay); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(40,20,8,.45)'; g.lineWidth = 2.5; for (let i = 0; i < 4; i++) { const yy = ay - 30 - i * 22; g.beginPath(); g.moveTo(ax - 6 + rng() * 4, yy); g.lineTo(ax - 4 + rng() * 6, yy - 14); g.stroke(); }
    // canopy: overlapping blobs, one shared outline
    const cx = ax, cy = 112, blobs = [{ x: cx - 44, y: cy + 14, r: 40 }, { x: cx + 46, y: cy + 16, r: 40 }, { x: cx, y: cy - 24, r: 52 }, { x: cx - 26, y: cy - 2, r: 46 }, { x: cx + 28, y: cy - 4, r: 46 }, { x: cx, y: cy + 26, r: 38 }];
    outlineUnion(g, blobs, OL, 4);
    for (const b of blobs) { const gr = g.createRadialGradient(b.x - b.r * .3, b.y - b.r * .4, b.r * .1, b.x, b.y, b.r); gr.addColorStop(0, pal[0]); gr.addColorStop(.6, pal[1]); gr.addColorStop(1, pal[2]); g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 6.283); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 4; g.lineCap = 'round';
    for (const b of blobs) { g.beginPath(); g.arc(b.x, b.y, b.r * .72, Math.PI * 1.1, Math.PI * 1.45); g.stroke(); }
    g.fillStyle = 'rgba(20,60,30,.35)'; for (let i = 0; i < 16; i++) { const a = rng() * 6.283, d = 20 + rng() * 45; g.beginPath(); g.ellipse(cx + Math.cos(a) * d, cy + 14 + Math.sin(a) * d * .6, 7, 4, .4, 0, 6.283); g.fill(); }
    if (v % 4 !== 2 && v % 4 !== 3) { g.fillStyle = '#ff5a5a'; g.strokeStyle = OL; g.lineWidth = 2; for (let i = 0; i < 5; i++) { const a = rng() * 6.283, d = 18 + rng() * 40; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + 10 + Math.sin(a) * d * .7, 5, 0, 6.283); g.fill(); g.stroke(); } }
    return { c, ax, ay, w: 210, h: 270 };
  }
  function makeBush(v) {
    const [c, g] = canvasOf(120, 100, SPR), ax = 60, ay = 84, rng = rngf(300 + v * 11);
    const pal = [['#7fe08a', '#3aa650', '#1f6b3a'], ['#95dc6a', '#56aa3a', '#2b6b26'], ['#7fe0c0', '#38a888', '#1c6650'], ['#b0e06a', '#7ab030', '#46701c']][v % 4];
    const blobs = [{ x: ax - 26, y: ay - 16, r: 22 }, { x: ax + 26, y: ay - 16, r: 22 }, { x: ax, y: ay - 28, r: 27 }, { x: ax - 10, y: ay - 8, r: 22 }, { x: ax + 12, y: ay - 8, r: 22 }];
    outlineUnion(g, blobs, OL, 3.5);
    for (const b of blobs) { const gr = g.createRadialGradient(b.x - b.r * .3, b.y - b.r * .4, b.r * .1, b.x, b.y, b.r); gr.addColorStop(0, pal[0]); gr.addColorStop(.65, pal[1]); gr.addColorStop(1, pal[2]); g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 6.283); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.lineCap = 'round'; for (const b of blobs) { g.beginPath(); g.arc(b.x, b.y, b.r * .7, Math.PI * 1.1, Math.PI * 1.45); g.stroke(); }
    const berry = ['#ff4d6d', '#ffd23f', '#ff9ad5', '#ffffff'][v % 4]; g.fillStyle = berry; g.strokeStyle = OL; g.lineWidth = 1.8;
    for (let i = 0; i < 6; i++) { const a = rng() * 6.283, d = 6 + rng() * 26; g.beginPath(); g.arc(ax + Math.cos(a) * d, ay - 18 + Math.sin(a) * d * .5, 3.6, 0, 6.283); g.fill(); g.stroke(); }
    return { c, ax, ay, w: 120, h: 100 };
  }
  function makeRock(v) {
    const [c, g] = canvasOf(90, 70, SPR), ax = 45, ay = 58, rng = rngf(500 + v * 13), s = 1 + v * .12;
    const pts = [[-30, 0], [-34, -14], [-18, -34], [6, -40], [28, -26], [34, -8], [26, 0]].map(([x, y]) => [ax + x * s * (.9 + rng() * .2), ay + y * s * (.9 + rng() * .2)]);
    g.lineJoin = 'round'; g.strokeStyle = OL; g.lineWidth = 4; g.fillStyle = '#9aa3b8';
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#c7cede'; g.beginPath(); g.moveTo(pts[1][0] + 3, pts[1][1] + 2); g.lineTo(pts[2][0], pts[2][1] + 2); g.lineTo(pts[3][0], pts[3][1] + 2); g.lineTo(ax, ay - 20); g.closePath(); g.fill();
    g.fillStyle = '#727b92'; g.beginPath(); g.moveTo(pts[4][0], pts[4][1]); g.lineTo(pts[5][0], pts[5][1]); g.lineTo(pts[6][0], pts[6][1]); g.lineTo(ax + 6, ay - 4); g.closePath(); g.fill();
    g.fillStyle = '#6fc07a'; g.beginPath(); g.ellipse(ax - 12, ay - 3, 10, 4, 0, 0, 6.283); g.fill();     // moss
    return { c, ax, ay, w: 90, h: 70 };
  }
  // Emberfall Crags scenery, drawn once like the meadow's: charred trees, thorn bushes, basalt and obsidian.
  const emberSprites = { tree: [], bush: [], rock: [], spire: [] };
  function makeCharTree(v) {
    const [c, g] = canvasOf(210, 270, SPR), ax = 105, ay = 258, rng = rngf(900 + v * 19);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const limb = (x0, y0, x1, y1, w0, w1) => {
      const n = 12;
      for (const [col, grow] of [[OL, 5], ['#2a1f24', 0]]) {
        for (let i = 0; i < n; i++) {
          const t0 = i / n, t1 = (i + 1) / n, w = lerp(w0, w1, t0) + grow;
          g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(lerp(x0, x1, t0), lerp(y0, y1, t0)); g.lineTo(lerp(x0, x1, t1), lerp(y0, y1, t1)); g.stroke();
        }
      }
      g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = Math.max(1.5, w1 * .35); g.beginPath(); g.moveTo(x0 - w0 * .25, y0); g.lineTo(x1 - w1 * .25, y1); g.stroke();
    };
    const lean = (v % 2 ? 1 : -1) * (6 + v * 3);
    limb(ax - 4, ay, ax + lean * .4, ay - 90, 26, 16);
    limb(ax + lean * .4, ay - 90, ax + lean, ay - 160, 16, 9);
    const forks = [[-1, 70, 52], [1, 100, 62], [-1, 128, 46], [1, 150, 40]];
    forks.forEach(([side, h, len], i) => {
      const bx = ax + lean * (h / 160) * .9, by = ay - h, ex = bx + side * (len + rng() * 14), ey = by - 30 - rng() * 28;
      limb(bx, by, ex, ey, 9, 3.5);
      if (i % 2 === 0) limb(ex, ey, ex + side * (14 + rng() * 10), ey - 22, 3.5, 1.8);
    });
    limb(ax + lean, ay - 160, ax + lean + 10 + rng() * 8, ay - 200, 9, 3);
    // glowing scorch marks and drifting embers
    g.shadowColor = '#ff7a22'; g.shadowBlur = 8;
    g.strokeStyle = '#ff8a2e'; g.lineWidth = 2.2;
    for (let i = 0; i < 4; i++) { const y = ay - 20 - i * 24 - rng() * 8; g.beginPath(); g.moveTo(ax - 7 + lean * (ay - y) / 400, y); g.lineTo(ax - 2 + lean * (ay - y) / 400, y - 7); g.lineTo(ax + 4 + lean * (ay - y) / 400, y - 3); g.stroke(); }
    g.shadowBlur = 0; g.fillStyle = '#ffb347';
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(ax + (rng() - .5) * 90, ay - 80 - rng() * 140, 1.6 + rng() * 1.2, 0, 6.283); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(ax, ay - 2, 30, 8, 0, 0, 6.283); g.fill();
    return { c, ax, ay, w: 210, h: 270 };
  }
  function makeEmberBush(v) {
    const [c, g] = canvasOf(120, 100, SPR), ax = 60, ay = 84, rng = rngf(1300 + v * 7);
    g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * .3 + (rng() - .5) * .2, len = 30 + rng() * 22, ex = ax + Math.cos(a) * len, ey = ay - 6 + Math.sin(a) * len * .8;
      g.strokeStyle = OL; g.lineWidth = 6; g.beginPath(); g.moveTo(ax + (i - 4) * 3, ay); g.quadraticCurveTo(ax + Math.cos(a) * len * .4, ay - len * .5, ex, ey); g.stroke();
      g.strokeStyle = i % 2 ? '#3a2a30' : '#52383a'; g.lineWidth = 3; g.beginPath(); g.moveTo(ax + (i - 4) * 3, ay); g.quadraticCurveTo(ax + Math.cos(a) * len * .4, ay - len * .5, ex, ey); g.stroke();
    }
    g.shadowColor = '#ff7a22'; g.shadowBlur = 8; g.fillStyle = '#ff9a3a'; g.strokeStyle = OL; g.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) { const a = rng() * 6.283, d = 8 + rng() * 28; g.beginPath(); g.arc(ax + Math.cos(a) * d, ay - 22 + Math.sin(a) * d * .5, 3.4, 0, 6.283); g.fill(); g.stroke(); }
    g.shadowBlur = 0;
    return { c, ax, ay, w: 120, h: 100 };
  }
  function makeBasalt(v) {
    const [c, g] = canvasOf(90, 70, SPR), ax = 45, ay = 58, rng = rngf(1700 + v * 13), s = 1 + v * .12;
    const pts = [[-30, 0], [-34, -14], [-18, -34], [6, -40], [28, -26], [34, -8], [26, 0]].map(([x, y]) => [ax + x * s * (.9 + rng() * .2), ay + y * s * (.9 + rng() * .2)]);
    g.lineJoin = 'round'; g.strokeStyle = OL; g.lineWidth = 4; g.fillStyle = '#4a4650';
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#6a6672'; g.beginPath(); g.moveTo(pts[1][0] + 3, pts[1][1] + 2); g.lineTo(pts[2][0], pts[2][1] + 2); g.lineTo(pts[3][0], pts[3][1] + 2); g.lineTo(ax, ay - 20); g.closePath(); g.fill();
    g.fillStyle = '#2f2c35'; g.beginPath(); g.moveTo(pts[4][0], pts[4][1]); g.lineTo(pts[5][0], pts[5][1]); g.lineTo(pts[6][0], pts[6][1]); g.lineTo(ax + 6, ay - 4); g.closePath(); g.fill();
    g.shadowColor = '#ff7a22'; g.shadowBlur = 6; g.strokeStyle = '#ff8a2e'; g.lineWidth = 2; g.beginPath(); g.moveTo(ax - 14, ay - 28); g.lineTo(ax - 6, ay - 16); g.lineTo(ax - 10, ay - 6); g.moveTo(ax + 10, ay - 22); g.lineTo(ax + 16, ay - 10); g.stroke(); g.shadowBlur = 0;
    return { c, ax, ay, w: 90, h: 70 };
  }
  function makeSpire(v) {
    const [c, g] = canvasOf(110, 190, SPR), ax = 55, ay = 176, rng = rngf(2100 + v * 17);
    g.lineJoin = 'round';
    const shard = (x, w, h, lean, shade) => {
      const top = [x + lean, ay - h];
      for (const [dir, col] of [[-1, shade[0]], [1, shade[1]]]) {
        g.fillStyle = col; g.strokeStyle = OL; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x + dir * w, ay); g.lineTo(x + dir * w * .8, ay - h * .55); g.lineTo(top[0], top[1]); g.lineTo(x, ay - h * .5); g.lineTo(x, ay); g.closePath(); g.fill(); g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - w * .55, ay - 6); g.lineTo(top[0] - 1, top[1] + 8); g.stroke();
    };
    const dark = ['#2a2036', '#18101f'], mid = ['#3b2d4b', '#241a31'];
    shard(ax - 22, 15, 80 + v * 6, -6, mid); shard(ax + 22, 14, 70, 8, mid); shard(ax, 24, 140 + v * 9, 4 + (v % 2 ? 6 : -6), dark);
    g.shadowColor = '#ff7a22'; g.shadowBlur = 10; g.strokeStyle = '#ff8a2e'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(ax - 6, ay - 4); g.lineTo(ax - 2, ay - 26); g.lineTo(ax - 8, ay - 44); g.stroke(); g.shadowBlur = 0;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(ax, ay - 1, 30, 8, 0, 0, 6.283); g.fill();
    return { c, ax, ay, w: 110, h: 190 };
  }
  // Rimeveil Glacier scenery, drawn once like the others: snow-laden pines, frosted shrubs, snowy boulders, ice
  // crystals, and 'ice' ridge blocks (the glacier's walls; neighbouring discs overlap into one ridge).
  const frostSprites = { tree: [], bush: [], rock: [], spire: [], ice: [] };
  function makeFrostPine(v) {
    const [c, g] = canvasOf(190, 290, SPR), ax = 95, ay = 278, rng = rngf(3100 + v * 23);
    g.lineJoin = 'round';
    g.fillStyle = OL; g.fillRect(ax - 10, ay - 40, 20, 42); g.fillStyle = '#5b463a'; g.fillRect(ax - 7, ay - 40, 14, 40); g.fillStyle = '#3e2f29'; g.fillRect(ax + 1, ay - 40, 6, 40);
    const tiers = 4 + (v % 2), height = 235 + v * 8;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1), base = ay - 34 - i * (height - 90) / tiers * .8, w = lerp(66, 28, t) + rng() * 5, h = lerp(92, 74, t), apex = [ax + (rng() - .5) * 4, base - h];
      const hem = []; for (let k = 0; k <= 8; k++) hem.push([ax - w + 2 * w * k / 8, base + (k % 2 ? 8 : 0) + rng() * 4]);
      const path = () => { g.beginPath(); g.moveTo(apex[0], apex[1]); hem.forEach(p => g.lineTo(p[0], p[1])); g.closePath(); };
      const gr = g.createLinearGradient(ax - w, 0, ax + w, 0); gr.addColorStop(0, '#37806f'); gr.addColorStop(.55, '#235a52'); gr.addColorStop(1, '#173f42');
      path(); g.fillStyle = gr; g.fill(); g.strokeStyle = OL; g.lineWidth = 3.4; g.stroke();
      g.fillStyle = 'rgba(6,24,36,.3)'; g.beginPath(); g.moveTo(apex[0], apex[1]); g.lineTo(hem[8][0], hem[8][1]); g.lineTo(hem[5][0], hem[5][1] - 2); g.closePath(); g.fill();
      // snow: a cap near the apex and a ragged drift along each skirt
      g.fillStyle = '#f3faff'; g.beginPath(); g.moveTo(apex[0], apex[1] + 1);
      for (let k = 0; k <= 6; k++) g.lineTo(apex[0] + (k - 3) * w * .2, apex[1] + h * .36 + (k % 2 ? 7 : 0) - Math.abs(k - 3) * -3 - (k === 0 || k === 6 ? 10 : 0));
      g.closePath(); g.fill();
      g.fillStyle = '#cfe6f6'; g.beginPath(); g.moveTo(apex[0] + 2, apex[1] + 6); g.lineTo(apex[0] + w * .6, apex[1] + h * .34); g.lineTo(apex[0] + 2, apex[1] + h * .4); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(240,250,255,.9)'; g.lineWidth = 3; g.lineCap = 'round';
      for (let k = 1; k < 8; k += 2) { g.beginPath(); g.moveTo(hem[k][0] - 7, hem[k][1] - 7); g.lineTo(hem[k][0] + 8, hem[k][1] - 5); g.stroke(); }
    }
    g.fillStyle = 'rgba(20,40,70,.28)'; g.beginPath(); g.ellipse(ax, ay - 2, 34, 9, 0, 0, 6.283); g.fill();
    return { c, ax, ay, w: 190, h: 290 };
  }
  function makeFrostBush(v) {
    const [c, g] = canvasOf(120, 100, SPR), ax = 60, ay = 84, rng = rngf(3500 + v * 7);
    g.lineJoin = 'round';
    // One low dome of evergreen with a snow cap, scalloped along its edge, and a few frost berries.
    const w = 38 + v * 2, h = 30 + (v % 2) * 3, cy = ay - h * .55;
    const dome = () => { g.beginPath(); g.moveTo(ax - w, ay - 2); for (let i = 0; i <= 8; i++) { const a = Math.PI + i / 8 * Math.PI; g.lineTo(ax + Math.cos(a) * w + (i % 2 ? 0 : (rng() - .5) * 3), ay - 2 + Math.sin(a) * (h + (i % 2 ? 0 : 4))); } g.lineTo(ax + w, ay - 2); g.quadraticCurveTo(ax, ay + 8, ax - w, ay - 2); g.closePath(); };
    const gr = g.createLinearGradient(ax - w, 0, ax + w, 0); gr.addColorStop(0, '#4a9484'); gr.addColorStop(.5, '#2e6f65'); gr.addColorStop(1, '#1d4a4a');
    dome(); g.fillStyle = gr; g.fill(); g.strokeStyle = OL; g.lineWidth = 3.2; g.stroke();
    g.fillStyle = 'rgba(8,30,40,.25)'; g.beginPath(); g.ellipse(ax + w * .45, cy + 6, w * .5, h * .5, 0, 0, 6.283); g.fill();
    g.strokeStyle = '#2a5a52'; g.lineWidth = 1.6; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const x = ax - w * .8 + rng() * w * 1.6, y = ay - 6 - rng() * h * .7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - .5) * 8, y - 6 - rng() * 4); g.stroke(); }
    g.fillStyle = '#f2f9ff'; g.beginPath(); g.moveTo(ax - w * .7, cy - 2);
    for (let i = 0; i <= 6; i++) g.lineTo(ax - w * .7 + i * w * 1.4 / 6, ay - h - 2 + Math.abs(i - 3) * 5 + (i % 2 ? 5 : 0));
    g.quadraticCurveTo(ax, cy - h * .15, ax - w * .7, cy - 2); g.closePath(); g.fill();
    g.fillStyle = '#9bd8ff'; g.strokeStyle = '#1c3c64'; g.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(ax - w * .55 + rng() * w * 1.1, ay - 12 - rng() * 10, 2.6, 0, 6.283); g.fill(); g.stroke(); }
    return { c, ax, ay, w: 120, h: 100 };
  }
  function makeSnowRock(v) {
    const [c, g] = canvasOf(90, 70, SPR), ax = 45, ay = 58, rng = rngf(3900 + v * 13), s = 1 + v * .12;
    const pts = [[-30, 0], [-34, -14], [-18, -34], [6, -40], [28, -26], [34, -8], [26, 0]].map(([x, y]) => [ax + x * s * (.9 + rng() * .2), ay + y * s * (.9 + rng() * .2)]);
    g.lineJoin = 'round'; g.strokeStyle = OL; g.lineWidth = 4; g.fillStyle = '#6f8196';
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#4b5b72'; g.beginPath(); g.moveTo(pts[4][0], pts[4][1]); g.lineTo(pts[5][0], pts[5][1]); g.lineTo(pts[6][0], pts[6][1]); g.lineTo(ax + 6, ay - 4); g.closePath(); g.fill();
    g.fillStyle = '#f2f9ff'; g.beginPath(); g.moveTo(pts[1][0] + 2, pts[1][1] + 3); g.lineTo(pts[2][0], pts[2][1]); g.lineTo(pts[3][0], pts[3][1]); g.lineTo(pts[4][0] - 2, pts[4][1] + 2); g.lineTo(ax + 6, ay - 28); g.lineTo(ax - 4, ay - 25); g.lineTo(ax - 14, ay - 29); g.closePath(); g.fill();
    return { c, ax, ay, w: 90, h: 70 };
  }
  function makeIceSpire(v) {
    const [c, g] = canvasOf(110, 190, SPR), ax = 55, ay = 176, rng = rngf(4300 + v * 17);
    g.lineJoin = 'round';
    const shard = (x, w, h, lean, shade) => {
      const top = [x + lean, ay - h];
      for (const [dir, col] of [[-1, shade[0]], [1, shade[1]]]) {
        const gr = g.createLinearGradient(0, ay, 0, ay - h); gr.addColorStop(0, col[0]); gr.addColorStop(1, col[1]);
        g.fillStyle = gr; g.strokeStyle = OL; g.lineWidth = 3.2; g.beginPath(); g.moveTo(x + dir * w, ay); g.lineTo(x + dir * w * .8, ay - h * .55); g.lineTo(top[0], top[1]); g.lineTo(x, ay - h * .5); g.lineTo(x, ay); g.closePath(); g.fill(); g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - w * .55, ay - 6); g.lineTo(top[0] - 1, top[1] + 8); g.stroke();
    };
    const light = [['#7fb9e0', '#d9f3ff'], ['#4b86b8', '#9ad0f0']], mid = [['#5c9ccb', '#bfe6fa'], ['#376f9e', '#7fbbe2']];
    shard(ax - 22, 15, 78 + v * 6, -6, mid); shard(ax + 22, 14, 68, 8, mid); shard(ax, 24, 138 + v * 9, 4 + (v % 2 ? 6 : -6), light);
    g.fillStyle = 'rgba(160,230,255,.25)'; g.beginPath(); g.ellipse(ax, ay - 70, 36, 74, 0, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(20,40,70,.3)'; g.beginPath(); g.ellipse(ax, ay - 1, 30, 8, 0, 0, 6.283); g.fill();
    return { c, ax, ay, w: 110, h: 190 };
  }
  function makeIceBlock(v) {
    const [c, g] = canvasOf(190, 170, SPR), ax = 95, ay = 140, rng = rngf(4700 + v * 31);
    g.lineJoin = 'round';
    // a jagged crest above a wide base: left facet light, right facet dark, a snow lip on top
    const peaks = []; const n = 7;
    for (let k = 0; k <= n; k++) { const u = k / n, mid = 1 - Math.abs(u - .5) * 1.5; peaks.push([ax - 78 + 156 * u, ay - 50 - mid * (30 + rng() * 36) - (k % 2 ? 0 : 12 + rng() * 10)]); }
    const outline = () => { g.beginPath(); g.moveTo(ax - 80, ay + 4); g.lineTo(ax - 84, ay - 26); peaks.forEach(p => g.lineTo(p[0], p[1])); g.lineTo(ax + 84, ay - 26); g.lineTo(ax + 80, ay + 4); g.quadraticCurveTo(ax, ay + 40, ax - 80, ay + 4); g.closePath(); };
    const gr = g.createLinearGradient(0, ay - 110, 0, ay + 30); gr.addColorStop(0, '#e9f8ff'); gr.addColorStop(.45, '#8fc7ea'); gr.addColorStop(1, '#3d77a6');
    outline(); g.fillStyle = gr; g.fill(); g.strokeStyle = OL; g.lineWidth = 3.6; g.stroke();
    g.save(); outline(); g.clip();
    g.fillStyle = 'rgba(20,60,110,.34)'; g.beginPath(); g.moveTo(ax + 6, ay - 120); g.lineTo(ax + 96, ay - 40); g.lineTo(ax + 96, ay + 40); g.lineTo(ax - 10, ay + 40); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2.4; g.lineCap = 'round';
    for (let k = 0; k < 4; k++) { const x = ax - 66 + rng() * 120, y = ay - 70 + rng() * 60; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 10 + rng() * 12, y + 16 + rng() * 14); g.stroke(); }
    g.strokeStyle = 'rgba(30,70,120,.5)'; g.lineWidth = 1.6;
    for (let k = 0; k < 3; k++) { const x = ax - 50 + rng() * 100, y = ay - 50 + rng() * 50; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8, y + 12); g.lineTo(x + 3, y + 24); g.stroke(); }
    g.restore();
    g.fillStyle = '#f6fcff'; g.beginPath(); g.moveTo(peaks[0][0] - 3, peaks[0][1] + 6);
    peaks.forEach((p, i) => { g.lineTo(p[0], p[1] + 1); if (i < n) g.lineTo((p[0] + peaks[i + 1][0]) / 2, Math.max(p[1], peaks[i + 1][1]) + 8 + rng() * 5); });
    g.lineTo(peaks[n][0] + 3, peaks[n][1] + 8); g.closePath(); g.fill();
    return { c, ax, ay, w: 190, h: 170 };
  }
  // Gloamfen scenery, drawn once like the others: drowned willows, reed clumps, mossy boulders, broken columns, and
  // 'thicket' ridge blocks (bramble walls; neighbouring discs overlap into one hedge).
  const fenSprites = { tree: [], bush: [], rock: [], spire: [], thicket: [] };
  function makeWillow(v) {
    const [c, g] = canvasOf(210, 270, SPR), ax = 105, ay = 258, rng = rngf(5100 + v * 29);
    g.lineJoin = 'round'; g.lineCap = 'round';
    // a leaning, knotted trunk with two heavy boughs
    const lean = (v % 2 ? 1 : -1) * 10;
    g.fillStyle = OL; g.beginPath(); g.moveTo(ax - 20, ay + 2); g.quadraticCurveTo(ax - 8, ay - 40, ax + lean - 8, ay - 120); g.lineTo(ax + lean + 11, ay - 120); g.quadraticCurveTo(ax + 6, ay - 40, ax + 22, ay + 2); g.closePath(); g.fill();
    const tg = g.createLinearGradient(ax - 18, 0, ax + 22, 0); tg.addColorStop(0, '#4a4034'); tg.addColorStop(.55, '#6b5c48'); tg.addColorStop(1, '#2e271f');
    g.fillStyle = tg; g.beginPath(); g.moveTo(ax - 17, ay); g.quadraticCurveTo(ax - 6, ay - 40, ax + lean - 5, ay - 118); g.lineTo(ax + lean + 8, ay - 118); g.quadraticCurveTo(ax + 5, ay - 40, ax + 19, ay); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(20,14,8,.5)'; g.lineWidth = 2.2; for (let i = 0; i < 5; i++) { const yy = ay - 24 - i * 20; g.beginPath(); g.moveTo(ax - 5 + rng() * 6, yy); g.lineTo(ax - 3 + rng() * 8, yy - 12); g.stroke(); }
    g.fillStyle = '#5f8a4a'; g.beginPath(); g.ellipse(ax - 9, ay - 52, 6, 20, .15, 0, 6.283); g.fill();                 // moss on the shaded side
    // crown: a low, dark dome of leaves with long hanging fronds in front
    const cx = ax + lean, cy = 110, blobs = [{ x: cx - 46, y: cy + 14, r: 34 }, { x: cx + 46, y: cy + 16, r: 34 }, { x: cx, y: cy - 20, r: 46 }, { x: cx - 24, y: cy, r: 40 }, { x: cx + 26, y: cy - 2, r: 40 }];
    outlineUnion(g, blobs, OL, 4);
    for (const b of blobs) { const gr = g.createRadialGradient(b.x - b.r * .3, b.y - b.r * .4, b.r * .1, b.x, b.y, b.r); gr.addColorStop(0, '#7fa85a'); gr.addColorStop(.6, '#456f3e'); gr.addColorStop(1, '#233d2c'); g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 6.283); g.fill(); }
    for (let i = 0; i < 17; i++) {                                                                                       // fronds
      const x = cx - 78 + i * 9.6 + (rng() - .5) * 4, top = cy + 18 + Math.abs(i - 8) * -1.4 + rng() * 8, len = 46 + rng() * 52 - Math.abs(i - 8) * 2;
      g.strokeStyle = OL; g.lineWidth = 5.4; g.beginPath(); g.moveTo(x, top); g.quadraticCurveTo(x + (rng() - .5) * 8, top + len * .6, x + (rng() - .5) * 10, top + len); g.stroke();
      g.strokeStyle = i % 3 ? '#5f8f4a' : '#86b062'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, top); g.quadraticCurveTo(x + (rng() - .5) * 8, top + len * .6, x + (rng() - .5) * 10, top + len); g.stroke();
    }
    g.fillStyle = 'rgba(14,22,40,.32)'; g.beginPath(); g.ellipse(ax, ay - 2, 36, 9, 0, 0, 6.283); g.fill();
    return { c, ax, ay, w: 210, h: 270 };
  }
  function makeReeds(v) {
    const [c, g] = canvasOf(120, 100, SPR), ax = 60, ay = 84, rng = rngf(5500 + v * 7);
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.fillStyle = OL; g.beginPath(); g.ellipse(ax, ay - 1, 30, 9, 0, 0, 6.283); g.fill();
    g.fillStyle = '#4a3c2a'; g.beginPath(); g.ellipse(ax, ay - 2, 27, 7, 0, 0, 6.283); g.fill();
    g.fillStyle = '#6a8a48'; g.beginPath(); g.ellipse(ax - 6, ay - 4, 14, 3.6, 0, 0, 6.283); g.fill();
    const n = 11 + (v % 3);
    for (let i = 0; i < n; i++) {
      const x = ax - 24 + i * (48 / (n - 1)) + (rng() - .5) * 4, h = 34 + rng() * 34 + (i % 3 ? 0 : 8), bend = (rng() - .5) * 22;
      g.strokeStyle = OL; g.lineWidth = 5; g.beginPath(); g.moveTo(x, ay - 3); g.quadraticCurveTo(x + bend * .2, ay - h * .6, x + bend, ay - h); g.stroke();
      g.strokeStyle = i % 2 ? '#7aa04e' : '#a2c068'; g.lineWidth = 2.8; g.beginPath(); g.moveTo(x, ay - 3); g.quadraticCurveTo(x + bend * .2, ay - h * .6, x + bend, ay - h); g.stroke();
      if (i % 3 === 1) {                                                                                                // a cattail
        g.strokeStyle = OL; g.lineWidth = 7.4; g.beginPath(); g.moveTo(x + bend, ay - h - 1); g.lineTo(x + bend + .8, ay - h - 13); g.stroke();
        g.strokeStyle = '#7a4a2c'; g.lineWidth = 4.6; g.beginPath(); g.moveTo(x + bend, ay - h - 1); g.lineTo(x + bend + .8, ay - h - 12); g.stroke();
      }
    }
    return { c, ax, ay, w: 120, h: 100 };
  }
  function makeFenRock(v) {
    const [c, g] = canvasOf(90, 70, SPR), ax = 45, ay = 58, rng = rngf(5900 + v * 13), s = 1 + v * .12;
    const pts = [[-30, 0], [-34, -14], [-18, -34], [6, -40], [28, -26], [34, -8], [26, 0]].map(([x, y]) => [ax + x * s * (.9 + rng() * .2), ay + y * s * (.9 + rng() * .2)]);
    g.lineJoin = 'round'; g.strokeStyle = OL; g.lineWidth = 4; g.fillStyle = '#7d8a78';
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#a6b39c'; g.beginPath(); g.moveTo(pts[1][0] + 3, pts[1][1] + 2); g.lineTo(pts[2][0], pts[2][1] + 2); g.lineTo(pts[3][0], pts[3][1] + 2); g.lineTo(ax, ay - 20); g.closePath(); g.fill();
    g.fillStyle = '#566253'; g.beginPath(); g.moveTo(pts[4][0], pts[4][1]); g.lineTo(pts[5][0], pts[5][1]); g.lineTo(pts[6][0], pts[6][1]); g.lineTo(ax + 6, ay - 4); g.closePath(); g.fill();
    g.fillStyle = '#4f7f3a'; g.beginPath(); g.ellipse(ax - 6, ay - 30 - v, 15, 6, -.2, 0, 6.283); g.fill();                  // a cap of moss
    g.fillStyle = '#7ab04e'; g.beginPath(); g.ellipse(ax - 9, ay - 32 - v, 8, 3, -.2, 0, 6.283); g.fill();
    g.fillStyle = '#6f9a45'; g.beginPath(); g.ellipse(ax + 14, ay - 3, 10, 3.6, 0, 0, 6.283); g.fill();
    return { c, ax, ay, w: 90, h: 70 };
  }
  function makeColumn(v) {
    const [c, g] = canvasOf(110, 190, SPR), ax = 55, ay = 176, rng = rngf(6300 + v * 17);
    g.lineJoin = 'round';
    // a fluted stone column snapped off at an angle, with its capital lying at its foot and moss and ivy on it
    const h = 100 + v * 14, w = 15;
    const body = () => { g.beginPath(); g.moveTo(ax - w, ay); g.lineTo(ax - w + 1, ay - h + 8); g.lineTo(ax - 3, ay - h - 6); g.lineTo(ax + 5, ay - h + 2); g.lineTo(ax + w, ay - h + 14); g.lineTo(ax + w, ay); g.closePath(); };
    const gr = g.createLinearGradient(ax - w, 0, ax + w, 0); gr.addColorStop(0, '#b4b8a6'); gr.addColorStop(.5, '#8a9082'); gr.addColorStop(1, '#565c52');
    body(); g.fillStyle = gr; g.fill(); g.strokeStyle = OL; g.lineWidth = 3.6; g.stroke();
    g.strokeStyle = 'rgba(30,36,28,.4)'; g.lineWidth = 2; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(ax + k * 8, ay - 4); g.lineTo(ax + k * 8, ay - h + 14 - k * 3); g.stroke(); }
    g.fillStyle = '#d0d4c0'; g.beginPath(); g.moveTo(ax - 3, ay - h - 6); g.lineTo(ax + 5, ay - h + 2); g.lineTo(ax + w, ay - h + 14); g.lineTo(ax + 4, ay - h + 12); g.closePath(); g.fill();
    g.fillStyle = '#4f7f3a'; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(ax - w + 4 + rng() * 14, ay - 12 - k * 20 - rng() * 8, 8 + rng() * 5, 5, 0, 0, 6.283); g.fill(); }
    g.strokeStyle = '#3d6a2c'; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(ax + 8, ay - 6); for (let k = 1; k < 7; k++) g.lineTo(ax + 8 + Math.sin(k * 1.6) * 7, ay - 6 - k * 13); g.stroke();
    g.fillStyle = '#9a9e8c'; g.strokeStyle = OL; g.lineWidth = 3; g.beginPath(); g.ellipse(ax + 26, ay - 6, 15, 8, .1, 0, 6.283); g.fill(); g.stroke();
    g.fillStyle = '#7ab04e'; g.beginPath(); g.ellipse(ax + 24, ay - 11, 9, 3, 0, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(14,22,40,.3)'; g.beginPath(); g.ellipse(ax, ay - 1, 28, 8, 0, 0, 6.283); g.fill();
    return { c, ax, ay, w: 110, h: 190 };
  }
  function makeThicket(v) {
    const [c, g] = canvasOf(190, 170, SPR), ax = 95, ay = 140, rng = rngf(6700 + v * 31);
    g.lineJoin = 'round'; g.lineCap = 'round';
    // a bramble hedge: a dark mass with a ragged crest, long arching canes, pale thorns and a few dusky berries
    const peaks = []; const n = 8;
    for (let k = 0; k <= n; k++) { const u = k / n, mid = 1 - Math.abs(u - .5) * 1.4; peaks.push([ax - 80 + 160 * u, ay - 44 - mid * (26 + rng() * 34) - (k % 2 ? 0 : 10 + rng() * 10)]); }
    const outline = () => { g.beginPath(); g.moveTo(ax - 82, ay + 4); g.lineTo(ax - 86, ay - 24); peaks.forEach(p => g.lineTo(p[0], p[1])); g.lineTo(ax + 86, ay - 24); g.lineTo(ax + 82, ay + 4); g.quadraticCurveTo(ax, ay + 34, ax - 82, ay + 4); g.closePath(); };
    const gr = g.createLinearGradient(0, ay - 110, 0, ay + 30); gr.addColorStop(0, '#4a5a3a'); gr.addColorStop(.5, '#2e3b2c'); gr.addColorStop(1, '#171d19');
    outline(); g.fillStyle = gr; g.fill(); g.strokeStyle = OL; g.lineWidth = 3.8; g.stroke();
    g.save(); outline(); g.clip();
    g.fillStyle = 'rgba(8,10,20,.38)'; g.beginPath(); g.moveTo(ax + 6, ay - 120); g.lineTo(ax + 96, ay - 40); g.lineTo(ax + 96, ay + 40); g.lineTo(ax - 10, ay + 40); g.closePath(); g.fill();
    for (let k = 0; k < 14; k++) {                                                                                       // arching canes
      const x = ax - 78 + rng() * 156, y = ay - 10 + rng() * 26, ex = x + (rng() - .5) * 70, ey = y - 36 - rng() * 44;
      g.strokeStyle = '#0d110e'; g.lineWidth = 4.4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + ex) / 2 + 14, (y + ey) / 2 - 20, ex, ey); g.stroke();
      g.strokeStyle = k % 3 ? '#5a4a3a' : '#7a6a52'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + ex) / 2 + 14, (y + ey) / 2 - 20, ex, ey); g.stroke();
    }
    g.fillStyle = '#d8d4b8'; for (let k = 0; k < 22; k++) { const x = ax - 80 + rng() * 160, y = ay - 80 + rng() * 90; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3 + rng() * 3, y - 8 - rng() * 4); g.lineTo(x + 6, y + 1); g.closePath(); g.fill(); }
    g.fillStyle = '#9a4a9a'; g.strokeStyle = '#2a1230'; g.lineWidth = 1.2; for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(ax - 70 + rng() * 140, ay - 60 + rng() * 60, 3.2, 0, 6.283); g.fill(); g.stroke(); }
    g.restore();
    g.fillStyle = '#6f9a45'; g.beginPath(); g.moveTo(peaks[0][0] - 3, peaks[0][1] + 7);                                 // moss along the crest
    peaks.forEach((p, i) => { g.lineTo(p[0], p[1] + 1); if (i < n) g.lineTo((p[0] + peaks[i + 1][0]) / 2, Math.max(p[1], peaks[i + 1][1]) + 6 + rng() * 5); });
    g.lineTo(peaks[n][0] + 3, peaks[n][1] + 8); g.closePath(); g.fill();
    return { c, ax, ay, w: 190, h: 170 };
  }
  // The simple drawn trees and stones are only a fallback now: each is made the first time something asks for it, and then gets the grain and light of the ground.
  function buildSprites() {
    const lazy = (S, kind, make) => { for (let v = 0; v < 4; v++) Object.defineProperty(S[kind], v, { configurable: true, enumerable: true, get() { const s = make(v); if (s?.c && window.Flora && (S === emberSprites || S === fenSprites)) Flora.weather(s.c, SPR, s.ax, s.ay, { x: v * 3 + 4 }); Object.defineProperty(S[kind], v, { value: s, writable: true, configurable: true, enumerable: true }); return s; } }); };
    for (const [S, L] of [[sprites, { tree: makeTree, bush: makeBush, rock: makeRock }], [emberSprites, { tree: makeCharTree, bush: makeEmberBush, rock: makeBasalt, spire: makeSpire }], [frostSprites, { tree: makeFrostPine, bush: makeFrostBush, rock: makeSnowRock, spire: makeIceSpire, ice: makeIceBlock }],
      [fenSprites, { tree: makeWillow, bush: makeReeds, rock: makeFenRock, spire: makeColumn, thicket: makeThicket }]]) for (const [k, f] of Object.entries(L)) lazy(S, k, f);
  }
  const WYRD_NONE = {};                                   // the Wyrdwood's scenery is drawn by client/wyrdart.js through City.art
  const spriteSet = () => zdef.theme === 'chained_forge' || zdef.theme === 'blackhour' || zdef.theme === 'longship' || zdef.theme === 'skybridge' || zdef.theme === 'nornroot' || zdef.theme === 'wyrd' || zdef.theme === 'sky' || zdef.theme === 'deep' || zdef.theme === 'nacre' || zdef.theme === 'astral' || zdef.theme === 'prismwaste' || zdef.theme === 'orrery' || zdef.theme === 'moonspore' || zdef.theme === 'stormglass' || zdef.theme === 'sunward' || zdef.theme === 'ribbonwild' || zdef.theme === 'tanglecrown' || zdef.theme === 'worldtree' || zdef.theme === 'heartwood' || zdef.theme === 'lapiserg' || zdef.theme === 'frostwake' || zdef.theme === 'cairnspine' || zdef.theme === 'yearwheel' || zdef.theme === 'eye_below' || zdef.theme === 'elder_hollow' || zdef.theme === 'thousandfold' || zdef.theme === 'rain_crown' || zdef.theme === 'seed_vault' || zdef.theme === 'sunken_astrolabe' || zdef.theme === 'thunderheart_gate' || SeasonDungeonArt.isTheme(zdef.theme) || CathedralArt.isTheme(zdef.theme) ? WYRD_NONE : zdef.theme === 'ember' ? emberSprites : zdef.theme === 'frost' ? frostSprites : zdef.theme === 'fen' ? fenSprites : sprites;

  // ---------- ground chunks ----------
  // Pixels are given back at once: left for the collector, a few seconds of walking or one jump can hold a hundred megabytes too long.
  let groundFreed = 0;      // pieces of ground given up (the cache test: none, while the hero stands still)
  const freeChunk = ch => { groundFreed++; ch.c.width = ch.c.height = 1; if (ch.fringe) ch.fringe.width = ch.fringe.height = 1; }, dropJobs = () => { for (const j of making.values()) if (!j.ch.partial) freeChunk(j.ch); making.clear(); };
  let chunks = new Map(); const making = new Map(); let chunkScale = 1, chunkCacheLimit = 32;
  function clearGroundChunks() {
    dropJobs(); for (const ch of chunks.values()) freeChunk(ch);
    chunks.clear();
    for (const cc of ctxs.values()) { for (const ch of cc.chunks.values()) freeChunk(ch); cc.chunks.clear(); }
  }
  const CLIFF = 120, PADX = 10, PADTOP = 40;
  function chunkGeom(cx, cy) { const x0 = cx * CH, y0 = cy * CH; return { x0, y0, ox: (x0 - (y0 + CH)) * TW / 2 - TW / 2 - PADX, oy: (x0 + y0) * TH / 2 - PADTOP, w: CH * TW + TW + PADX * 2, h: CH * TH + TH + PADTOP + CLIFF }; }
  function drawGroundChunk(g, c, dx, dy, G) {
    // canvasOf rounds the backing size up. Sample only the painted extent so
    // the padding cannot turn a 1:1 blit into a rescale on every scrolling frame.
    g.drawImage(c, 0, 0, G.w * chunkScale, G.h * chunkScale, dx, dy, G.w, G.h);
  }
  const drawFringe = (g, c, dx, dy) => { const [x, y, w, h] = c.lies; g.drawImage(c, dx + x, dy + y, w, h); };
  let stand_in = new Set();
  // The colour a seam neighbour lends a tile near the shared border, with its weight (null away from borders).
  function borderBlend(x, y) {
    const i = y * MAP + x; if (!map.blendD || !map.blendD[i] || map.blendW[i] <= .01) return null;
    const nb = (zdef.shape?.neighbours || [])[map.blendNb[i] - 65], seam = map.seamBy?.[nb], nz = ZONES[nb]; let nt = map.tone[i], nd = map.dirt[i], nk = 0;
    if (seam) { const ns = groundSample(nz, x + Math.round(seam.shift[0]), y + Math.round(seam.shift[1])); nt = ns.tone; nd = ns.dirt; nk = ns.k; }
    return { w: Math.min(1, map.blendW[i]), css: (seam && classLook(nz.theme, nk, nt, nd, 0)) || groundOf(nz?.theme || 'ember', nt, nd, 0, seam ? (y + Math.round(seam.shift[1])) / (nz?.size || MAP) : y / MAP) };
  }
  const stillWater = () => !window.Water?.moving(!!window.Prefs?.lowGraphics || reducedMotion(), Landscape.tier);
  // Painted ground (landscape.js): it owns this zone's land and its coast; border walls and a neighbour's floor keep their own tiles.
  const REACH = []; for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) if (a * a + b * b < 28) REACH.push([a, b]);
  // Where a town has a stone floor: all of it, or in a village on grass (Sunward Vale, as in City.stoneTile) only the round common.
  const stoneIn = (c, x, y) => Landscape.of(zdef.theme)?.common && !c.square ? Math.hypot(x + .5 - c.plaza.x, y + .5 - c.plaza.y) < c.radius : x + .5 >= c.x0 && x + .5 <= c.x1 && y + .5 >= c.y0 && y + .5 <= c.y1;
  // Which land creeps over the other where two meet: turf over moss, moss over snow, snow over bare ground.
  const GROWS = { meadow: 9, sunward: 9, city: 9, ribbonwild: 8, astral: 8, tanglecrown: 7, veyrroot: 7, wyrd: 7, fen: 6, moonspore: 6, worldtree: 7, heartwood: 6, frost: 4, frostwake: 4, cairnspine: 3, prismwaste: 2, stormglass: 1 };
  const outgrows = (a, b) => { const can = z => !!window.Landscape?.paints(ZONES[z]) || ZONES[z]?.theme === 'city'; if (can(a) !== can(b)) return can(a); const A = GROWS[ZONES[a]?.theme] || 0, B = GROWS[ZONES[b]?.theme] || 0; return A !== B ? A > B : a < b; };
  // Soot, ash flakes and charcoal where the fire of the Crags came into the city (the ground classes 1 and 2 of burntfield.js): over grass and cobbles alike.
  function sootOn(g, cells) {
    const burnt = cells.filter(c => c[5] && map.gk[c[2]]); if (!burnt.length) return; g.save(); g.beginPath(); for (const [, , , px, py, own] of cells) if (own) { g.moveTo(px, py - .8); g.lineTo(px + TW / 2 + 1.6, py + TH / 2); g.lineTo(px, py + TH + .8); g.lineTo(px - TW / 2 - 1.6, py + TH / 2); g.closePath(); } g.clip();
    for (const [x, y, i, px, py] of burnt) for (let k = 0; k < 2; k++) { const deep = map.gk[i] === 2, r = 44 + hash2(x, y, 71 + k) * 46, X = px + (hash2(x, y, 73 + k) - .5) * 70, Y = py + TH / 2 + (hash2(x, y, 75 + k) - .5) * 34, a = (deep ? .20 : .06) * (map.dirt[i] ? 1.3 : 1) * (.6 + hash2(x, y, 77 + k) * .7), q = g.createRadialGradient(0, 0, 2, 0, 0, r); q.addColorStop(0, `rgba(20,15,18,${a})`); q.addColorStop(.55, `rgba(24,18,20,${a * .55})`); q.addColorStop(1, 'rgba(24,18,20,0)'); g.save(); g.translate(X, Y); g.scale(1, .5); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); }
    for (const [x, y, i, px, py] of burnt) for (let k = 0; k < (map.gk[i] === 2 ? 5 : 1); k++) { const X = px + (hash2(x, y, 81 + k) - .5) * 80, Y = py + TH / 2 + (hash2(x, y, 91 + k) - .5) * 38, w = .7 + hash2(x, y, 101 + k) ** 3 * 3.4, c = hash2(x, y, 111 + k); g.fillStyle = c < .6 ? 'rgba(14,11,13,.72)' : c < .92 ? 'rgba(178,170,164,.46)' : 'rgba(196,92,38,.55)'; g.beginPath(); g.ellipse(X, Y, w, w * .55, c * 3, 0, 6.283); g.fill(); }
    g.restore();
  }
  function* landSteps(g, G, ch) { yield* landWork(g, G, ch); Flora.settle(g.canvas); }
  function* landWork(g, G, ch) {
    const mine = i => !map.floor || map.floor[i] || map.edge[i] === 99 && !(map.nbFloor?.[i] && ctxs.has(map.nbFloor[i] - 1)), tile = (q, px, py, e) => { q.moveTo(px, py - e); q.lineTo(px + TW / 2 + e * 2, py + TH / 2); q.lineTo(px, py + TH + e); q.lineTo(px - TW / 2 - e * 2, py + TH / 2); q.closePath(); };
    const cells = []; let all = true; for (let y = G.y0; y < Math.min(MAP, G.y0 + CH); y++) for (let x = G.x0; x < Math.min(MAP, G.x0 + CH); x++) { const i = y * MAP + x, own = !!mine(i); cells.push([x, y, i, (x - y) * TW / 2 - G.ox, (x + y) * TH / 2 - G.oy, own]); if (!own) all = false; }
    const hub = zdef.city || (zone > 0 ? WORLD_MAP.zones[zone - 1] : WORLD_MAP).city; const yards = [hub, ...(zdef.theme === 'ember' || zdef.theme === 'moonspore' || Landscape.of(zdef.theme)?.camps ? zdef.camps || [] : []), zdef.theme === 'gm_island' && GMIsland.arena].filter(Boolean); ch.plain = all && landscaped() && !Landscape.land(zdef.theme).planks && !objects.some(o => (o.kind === 'ew_lava' || o.kind === 'lava') && o.x > G.x0 - (o.r || 1) - 3 && o.x < G.x0 + CH + (o.r || 1) + 3 && o.y > G.y0 - (o.r || 1) - 3 && o.y < G.y0 + CH + (o.r || 1) + 3) && !yards.some(h => cells.some(([x, y]) => x + 1 >= h.x0 && x <= h.x1 && y + 1 >= h.y0 && y <= h.y1));      // plain: can be shown before its last details are in, because nothing large is still missing (lava, laid stone, the zone's own floor). yards: the settlements that stand on laid stone
    let E = null, fringe = null; if (cells.some(c => c[5])) {
      g.save(); if (!all) { g.beginPath(); for (const c of cells) if (c[5]) tile(g, c[3], c[4], .8); g.clip(); }
      yield* Landscape.steps(g, G, E = { map, MAP, CH, TW, TH, cls: landClass(), scale: chunkScale, objects, dock: zdef.dock, litter: litterAt, still: stillWater() ? (q, S, from, part, l, r) => Water.still(q, S, G.ox, G.oy, G.w, G.h, TW, TH, MAP, chunkScale, from, part, l, r) : null, blend: borderBlend, land: Landscape.land(zdef.theme, flatLook(zdef.theme)), mix: landscaped() ? .28 : 1, shade: landscaped() ? shadeInto : null, paved: (x, y) => { if (zdef.theme === 'city') return false; const c = (zone > 0 ? WORLD_MAP.zones[zone - 1] : WORLD_MAP).city; return zdef.theme === 'gm_island' ? GMIsland.cls(x, y) === 7 : !!c && stoneIn(c, x, y); } }); g.restore();
    }
    const before = stand_in; stand_in = new Set(); for (const [x, y, i, px, py, own] of cells) {
      if (map.nbFloor?.[i] && !ctxs.has(map.nbFloor[i] - 1)) stand_in.add(map.nbFloor[i] - 1);      // painted again once that neighbour can show its own floor
      if (own) continue; const past = map.edge?.[i]; if (window.Flora && (past >= 65 && past <= 90 || past === 108)) continue;      // (painted below, by outland)
      if (map.edge?.[i] && !(map.nbFloor?.[i] && ctxs.has(map.nbFloor[i] - 1))) outsideTile(g, px, py, map.edge[i], x, y, map.tone[i], ((x + y) & 1) ? 1.4 : -1.4, false, map.edgeDist[i]);
    }
    if (window.Flora) yield* outland(g, G, cells);
    if (stand_in.size) ch.standIn = [...stand_in]; stand_in = before; yield;
    const setts = zdef.theme !== 'fen' && zdef.theme !== 'city', inTown = (x, y) => setts && yards.some(h => x + .5 >= h.x0 && x + .5 <= h.x1 && y + .5 >= h.y0 && y + .5 <= h.y1);
    if ((!landscaped() || Landscape.land(zdef.theme).planks) && E) { if (zdef.theme === 'city') Landscape.pave(g, G, { ...E, trees: [] }, cells.filter(c => c[5] && map.dirt[c[2]] === 1).map(c => [c[3], c[4]]), { plaza: { x: -99, y: -99 }, radius: 0 }); renderChunk(0, 0, { g, G, paved: inTown }); }      // this zone's own small things lie on the painted ground
    if (zdef.theme === 'city' && map.gk) sootOn(g, cells);
    if (setts) for (const hub of yards) { const town = cells.filter(c => c[5] && (!map.floor || map.floor[c[2]]) && stoneIn(hub, c[0], c[1])); if (town.length) Landscape.pave(g, G, { ...E, trees: objects.filter(o => stoneIn(hub, o.x - .5, o.y - .5) && (o.kind === 'tree' || PLANT[o.kind] && !Flora.isBush(PLANT[o.kind]))).map(o => ({ x: o.x, y: o.y, r: 30 })) }, town.map(c => [c[3], c[4]]), hub); }
    if (landscaped() && zdef.theme === 'emberwake') { EmberwakeArt.shine(g, G, CH, TW, TH, zdef); EmberwakeArt.molten(g, G, CH, TW, TH, zdef); }
    if (window.City && !zdef.players) builtShade(g, G, cells);
    seaRim(g, cells);
    if (!creeps()) return;
    // Along a border you can cross, the grass runs on over the neighbour's floor and thins out there (drawn after that floor, see drawFringes).
    // Only one of two neighbours does this, the same one from either side: when both did, they changed places along the line.
    const over = i => map.nbFloor[i] && outgrows(zone, map.nbFloor[i] - 1);
    if (map.nbFloor && cells.some(([x, y, i]) => over(i) && ctxs.has(map.nbFloor[i] - 1) && REACH.some(([a, b]) => map.floor[(y + b) * MAP + x + a]))) {
      fringe = document.createElement('canvas'); fringe.width = Math.ceil(G.w * chunkScale); fringe.height = Math.ceil(G.h * chunkScale); const f = fringe.getContext('2d'); f.scale(chunkScale, chunkScale);
      f.beginPath(); for (const c of cells) if (over(c[2]) || map.floor[c[2]]) tile(f, c[3], c[4], .8); f.clip(); yield* Landscape.steps(f, G, { map, MAP, CH, TW, TH, cls: landClass(), scale: chunkScale, objects, dock: zdef.dock, litter: litterAt, blend: borderBlend, land: Landscape.land(zdef.theme, flatLook(zdef.theme)), paved: () => false, fringe: true });
      // The seam itself is set aside and laid back after the erasing: without it a hair of the neighbour's floor showed along the whole border, with a dot at every tile corner.
      const hem = document.createElement('canvas'); hem.width = fringe.width; hem.height = fringe.height; { const q = hem.getContext('2d'); q.scale(chunkScale, chunkScale); q.lineWidth = 6; q.lineCap = 'round'; q.beginPath(); for (const [x, y, i, px, py] of cells) { const a = !!map.floor[i]; for (const [dx, dy, ax, ay, bx, by] of [[1, 0, px + TW / 2, py + TH / 2, px, py + TH], [0, 1, px - TW / 2, py + TH / 2, px, py + TH], [-1, 0, px, py, px - TW / 2, py + TH / 2], [0, -1, px, py, px + TW / 2, py + TH / 2]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= MAP || Y >= MAP) continue; const j = Y * MAP + X; if (a !== !!map.floor[j] && over(a ? j : i)) { q.moveTo(ax, ay); q.lineTo(bx, by); } } } q.stroke(); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-in'; q.drawImage(fringe, 0, 0); }
      f.globalCompositeOperation = 'destination-out'; f.globalAlpha = 1; f.fillStyle = f.strokeStyle = '#000'; f.beginPath();      // (a faint fill left from the last brush only half erased the tiles, and the joints stood out as a grid)
      for (const c of cells) if (map.floor[c[2]]) tile(f, c[3], c[4], -1); f.fill();
      // (the joints between two floor tiles go too: left standing, they drew a net of unshaded grass across every shadow near a border)
      f.lineWidth = 3.2; f.beginPath(); for (const [x, y, i, px, py] of cells) if (map.floor[i]) { if (x + 1 < MAP && map.floor[i + 1]) { f.moveTo(px + TW / 2, py + TH / 2); f.lineTo(px, py + TH); } if (y + 1 < MAP && map.floor[i + MAP]) { f.moveTo(px - TW / 2, py + TH / 2); f.lineTo(px, py + TH); } if (x > 0 && map.floor[i - 1]) { f.moveTo(px, py); f.lineTo(px - TW / 2, py + TH / 2); } if (y > 0 && map.floor[i - MAP]) { f.moveTo(px, py); f.lineTo(px + TW / 2, py + TH / 2); } } f.stroke();
      f.globalCompositeOperation = 'source-over'; f.setTransform(1, 0, 0, 1, 0, 0); f.drawImage(hem, 0, 0); hem.width = hem.height = 0;
    }
    if (fringe) { const p = Flora.trim({ c: fringe, x: 0, y: 0, w: fringe.width / chunkScale, h: fringe.height / chunkScale }); if (p.w * p.h < 1) fringe = null; else { fringe = p.c; fringe.lies = [p.x, p.y, p.w, p.h]; } }      // a border crosses a corner of the tile: only that corner is kept
    ch.fringe = fringe;
  }
  // The landscaped zone on this screen: the hero's own, or a neighbour across a border; `shift` turns this zone's places into that one's.
  function landView() {
    if (landscaped()) return { map, MAP, objects, def: zdef, shift: [0, 0] };
    for (const p of zdef.portals || []) if (p.seam) { const c = ctxs.get(p.to); if (c?.def && window.Landscape?.paints(c.def)) return { map: c.map, MAP: c.MAP, objects: c.objects, def: c.def, shift: p.seam.shift }; }
    return null;
  }
  // Which grown plant (flora.js) stands for a scenery object, or null when the kind has its own art.
  const PLANT = { oak_tree: 'oak', birch_tree: 'birch', willow_tree: 'willow', apple_tree: 'apple', hawthorn_bush: 'hawthorn' };
  const landOf = o => o.land || zdef.theme;      // the land a thing stands in: seen across a border it looks as it does at home
  function plantOf(o, set) { if (!window.Flora) return null; const p = PLANT[o.kind] || window.Scenery && scened() && (Scenery.PLANTS[o.kind] || landOf(o) === 'wyrd' && o.kind === 'tree' && 'wyrdoak'); if (p) return p; if (set === fenSprites) { if (o.kind === 'thicket') return 'bramble'; if (o.kind !== 'tree') return null; const k = kindOf(o); return k < .50 ? 'mirewillow' : k < .84 ? 'cypress' : null; } if (set !== sprites && !o.park) return null; return o.kind === 'tree' ? (o.v % 4 === 2 ? 'maple' : 'linden') : o.kind === 'bush' ? 'hazel' : null; }
  // Flowers and stones with their own drawing in flora.js: [kind, size].
  const homeX = o => o.hx ?? o.x, homeY = o => o.hy ?? o.y, kindOf = o => hash2(homeX(o) * 2 | 0, homeY(o) * 2 | 0, 61), WILD = { mooncaps: 'mooncaps', gloomstalk: 'gloomstalk', moonstone: 'moonrock', sporefern: 'sporefern', glowmoss: 'glowmoss', ew_basalt: 'columns', ew_vent: 'vent' }, SCREE = [30, 22, 38, 26, 18, 32];
  function wildOf(o, set) {      // what the painters of wilds.js draw: ['wild', 0, kind], or a sprig or stone in the colours of its land
    if (WILD[o.kind]) return ['wild', 0, WILD[o.kind]]; const k = o.kind, far = window.Scenery && (Scenery.THEMED[landOf(o)]?.[k] || Scenery.MAP[k]); if (far) return far[0] === 'stone' ? ['stone', far[1][kindOf(o) * far[1].length | 0], far[2]] : far;
    if (set === emberSprites) return k === 'tree' ? ['wild', 0, 'charred'] : k === 'bush' ? ['wild', 0, 'scorch'] : k === 'spire' ? ['wild', 0, 'obsidian'] : k === 'rock' ? ['stone', SCREE[kindOf(o) * 6 | 0], 'ash'] : null;
    if (set === fenSprites) { if (k === 'tree') return kindOf(o) >= .84 ? ['wild', 0, 'snag'] : null; if (k === 'spire') return ['wild', 0, 'ruin']; if (k === 'rock') return ['stone', SCREE[kindOf(o) * 6 | 0]]; if (k === 'bush') { const q = kindOf(o); return q < .56 ? ['reeds'] : q < .82 ? ['wild', 0, 'sedge'] : ['wild', 0, 'marshfern']; } }
    return null;
  }
  function growthOf(o, set) { if (!window.Flora) return null; if (window.Wilds && scened()) { const w = wildOf(o, set) || (o.kind === 'bones' ? ['wild', 0, 'bones'] : null); if (w) return w; } if (o.kind === 'wildflowers') return ['flowers']; if (o.kind === 'rock' && set === sprites) return ['stone', 22 + Math.floor(hash2(homeX(o) | 0, homeY(o) | 0, 41) ** 1.6 * 4) * 5 - 4]; if (o.kind === 'cairn_boulder' && (landOf(o) === 'meadow' || set === sprites)) return ['stone', o.r > 1 ? 62 : 46]; if (o.kind === 'cairn_pebble' && landOf(o) === 'ember') return ['stone', 11 + Math.floor(hash2(homeX(o) * 2 | 0, homeY(o) * 2 | 0, 43) * 3) * 5]; return null; }
  // Each plant gets the shape its own kind has least of nearby, once per zone and on the zone's own objects, so it looks the same from both sides of a border.
  const kinned = new WeakSet();
  function kin(def) {
    if (!window.Flora || !def.objects || kinned.has(def.objects)) return; kinned.add(def.objects); const N = Flora.VARIANTS, cells = new Map();
    for (const o of def.objects) {
      if (def.theme === 'city' && (o.kind === 'tree' || o.kind === 'bush')) o.park = true;
      if (!PLANT[o.kind] && !WILD[o.kind] && !window.Scenery?.MAP[o.kind] && !window.Scenery?.PLANTS[o.kind] && !['pine', 'crag', 'tree', 'bush', 'spire', 'thicket', 'bones'].includes(o.kind)) continue; const p = PLANT[o.kind] || (o.kind === 'tree' && o.v % 4 === 2 ? 'maple' : o.kind), cx = Math.floor(o.x / 11), cy = Math.floor(o.y / 11), score = Array.from({ length: N }, (_, i) => hash2(o.x * 3 | 0, o.y * 3 | 0, 17 + i) * .10);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const q of cells.get(p + (cy + j) * 1000 + '.' + (cx + i)) || []) score[q.pv] += 1 / (1 + (q.x - o.x) ** 2 + (q.y - o.y) ** 2) * 10;
      o.pv = score.indexOf(Math.min(...score)); o.pz = .86 + hash2(o.x | 0, o.y | 0, 29) * .32; const k = p + cy * 1000 + '.' + cx; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(o);
    }
  }
  const plantV = o => o.pv ?? Math.floor(hash2(o.x * 3.1 | 0, o.y * 2.7 | 0, 17) * 6), plantSize = o => o.pz ?? .90 + hash2(o.x | 0, o.y | 0, 29) * .24;
  // Trees and bushes that stand near a pond, for its reflection.
  const mirrors = new WeakMap();
  function mirrorOf(S) {
    let m = mirrors.get(S); if (m) return m; m = [];
    if (S.ponds) for (const o of objects) { const p = plantOf(o, spriteSet()); if (!p || !Landscape.pondAt(S, o.x, o.y)) continue; const d = Landscape.sdAt(S, o.x, o.y); if (d < 4) m.push({ x: o.x, y: o.y, get flat() { return Flora.flat(Flora.plant(p, plantV(o))); } }); }
    if (S.ponds) for (const r of Landscape.waterside(S, zdef.fishingSpots).reeds) m.push({ x: r.x, y: r.y, flip: r.flip, get flat() { return Flora.sprig('reeds', r.v); } });
    mirrors.set(S, m); return m;
  }
  // Fallen leaves lie under the trees that turn early: the ground painter asks per tile.
  const litters = new WeakMap();
  function litterAt(x, y) {
    let litterMap = litters.get(objects); if (!litterMap) { litters.set(objects, litterMap = new Map()); for (const o of objects) if (plantOf(o, spriteSet()) === 'maple') for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const k = (Math.floor(o.y) + j) * MAP + Math.floor(o.x) + i; if (!litterMap.has(k)) litterMap.set(k, []); litterMap.get(k).push({ x: o.x, y: o.y, pal: ['#6b4634', '#7d5540', '#5a3a30'] }); } }
    return litterMap.get(y * MAP + x) || [];
  }
  let warmed = null;
  function warmPlants() { if (warmed === objects || !window.Flora) return; warmed = objects; const seen = new Map(), set = spriteSet(); for (const o of objects) { const p = plantOf(o, set); if (p) { const v = plantV(o), k = p + v, d = Math.hypot(o.x - hero.x, o.y - hero.y); if (!seen.has(k) || seen.get(k)[2] > d) seen.set(k, [p, v, d]); } } Flora.warm([...seen.values()].sort((a, b) => a[2] - b[2])); }
  // Shadows of clouds that cross the land with the wind: one soft texture, twice, at different speeds.
  let cloudCv = null;
  function drawCloudShade(g, t) {
    if (!landscaped() || window.Prefs?.lowGraphics || Landscape.tier > 0) return; const day = 1 - (window.DayNight?.nightMix || 0); if (day < .1) return;
    if (!cloudCv) { const S = 256; cloudCv = document.createElement('canvas'); cloudCv.width = cloudCv.height = S; const q = cloudCv.getContext('2d'), d = q.createImageData(S, S), T = Landscape.noiseTable; for (let i = 0; i < S * S; i++) { const X = i % S, Y = i / S | 0, wa = T[((Y + 70) % S) * S + (X + 40) % S] - .5, wb = T[((Y + 150) % S) * S + (X + 90) % S] - .5, v = Math.max(0, Math.min(1, (T[(((Y + wb * 90 | 0) + S) % S) * S + ((X + wa * 90 | 0) + S) % S] * .7 + T[((Y * 2) % S) * S + (X * 2) % S] * .3 - .49) / .20)); d.data[i * 4] = 14; d.data[i * 4 + 1] = 34; d.data[i * 4 + 2] = 58; d.data[i * 4 + 3] = v * v * (3 - 2 * v) * 255; } q.putImageData(d, 0, 0); }
    const [cx, cy] = camS(), W = 8200, H = 4100, u = reducedMotion() ? 0 : t, ox = -(((cx - u * 26) % W) + W) % W, oy = -(((cy - u * 12) % H) + H) % H; g.save(); g.globalAlpha = .17 * day; g.imageSmoothingEnabled = true;
    for (let y = oy; y < VH; y += H) for (let x = ox; x < VW; x += W) if (x + W > 0 && y + H > 0) g.drawImage(cloudCv, x, y, W, H); g.restore();
  }
  const creeps = () => landscaped() || zdef.theme === 'city' && painted();      // whose turf runs on past its border
  const landscaped = () => !!window.Landscape?.paints(zdef), painted = () => !!window.Landscape?.grounds(zdef), scened = () => painted() || !!window.Floors?.has(zdef);      // everything painted, or at least the ground
  // The Yearwheel has a season to each quarter instead of ground classes.
  const seasonClass = (x, y) => yearSeason(x, y) + 1;
  const own = (fn, road, base) => (k, tone, dirt) => dirt ? road(tone) : k ? fn(k, tone, 0) : base(tone), viaClass = theme => (k, tone, dirt) => classLook(theme, k, tone, dirt, 0);
  const LOOKS = {
    frost: own((k, t) => frostGround(k, t, 0), t => groundOf('frost', t, 1, 0), t => groundOf('frost', t, 0, 0)),
    wyrd: own((k, t) => wyrdClassGround(k, t, 0), t => `hsl(${32 + t * 6}, 30%, ${38 + t * 6}%)`, t => `hsl(${26 + t * 10}, ${40 + t * 6}%, ${24 + t * 8}%)`),
    astral: own((k, t) => astralClassGround(k, t, 0), t => `hsl(${43 + t * 9}, 33%, ${34 + t * 9}%)`, t => `hsl(${158 + t * 42}, ${32 + t * 14}%, ${27 + t * 12}%)`),
    prismwaste: own((k, t) => prismClassGround(k, t, 0), t => `hsl(${34 + t * 8}, 38%, ${54 + t * 8}%)`, t => `hsl(${32 + t * 14}, ${27 + t * 12}%, ${43 + t * 13}%)`),
    orrery: own((k, t) => orreryClassGround(k, t, 0), t => `hsl(${34 + t * 7}, 19%, ${43 + t * 8}%)`, t => `hsl(${232 + t * 13}, ${17 + t * 9}%, ${20 + t * 10}%)`),
    stormglass: own((k, t) => stormClassGround(k, t, 0), t => `hsl(${182 + t * 13}, 20%, ${52 + t * 8}%)`, t => `hsl(${212 + t * 15}, ${20 + t * 10}%, ${17 + t * 9}%)`),
    ribbonwild: own((k, t) => ribbonClassGround(k, t, 0), t => `hsl(${43 + t * 8}, 60%, ${70 + t * 5}%)`, t => `hsl(${103 + t * 12}, ${47 + t * 8}%, ${44 + t * 8}%)`),
    gm_island: (k, t, dirt) => GMIsland.look(k, t, dirt),
    yearwheel: (k, t, dirt) => dirt ? `hsl(${40 + t * 8}, 40%, ${62 + t * 8}%)` : [null, `hsl(${104 + t * 11}, ${40 + t * 7}%, ${40 + t * 10}%)`, `hsl(${72 + t * 11}, ${50 + t * 7}%, ${46 + t * 10}%)`, `hsl(${32 + t * 11}, ${50 + t * 7}%, ${42 + t * 10}%)`, `hsl(${200 + t * 8}, ${30 + t * 7}%, ${84 + t * 8}%)`][k || 1] || '#7c9a55',
    emberwake: (k, t, dirt) => EmberwakeArt.ground(0, 0, t, 0, zdef, dirt, k),
    ...Object.fromEntries(['worldtree', 'tanglecrown', 'lapiserg', 'cairnspine', 'frostwake'].map(t => [t, viaClass(t)])),
  };
  // The zone's own flat colour of a ground class, for a land that takes its tones from it.
  const flatLook = theme => (k, tone, dirt) => theme === 'ember' ? (dirt ? `hsl(${22 + tone * 8}, ${20 + tone * 8}%, ${30 + tone * 8}%)` : k ? emberGround(k, tone, 0) : groundOf('ember', tone, 0, 0)) : theme === 'city' ? (dirt ? '#b9ab90' : `hsl(${92 + tone * 14}, ${40 + tone * 4}%, ${35 + tone * 9}%)`) : theme === 'fen' ? (dirt || !k ? groundOf('fen', tone, dirt, 0) : fenGround(k, tone, 0))
    : LOOKS[theme] ? LOOKS[theme](k, tone, dirt) : dirt ? `hsl(${151 + tone * 9}, 18%, ${35 + tone * 9}%)` : `hsl(${177 + tone * 20}, ${25 + tone * 12}%, ${19 + tone * 10}%)`;
  // What people built throws its shade the same way as trees and figures do: from every point as far right as .40 of its height, and .15 down. Houses, stalls
  // and walls by their corners; lamps, signs and statues by their own outline laid on the ground.
  const THROW = [.40, .15], SOLID = { house: [129, 69, .33], chapel: [162, 90, .33], stall: [96, 11, .12], tower: [190, 40, .2], rampart: [92, 0, 0], wall: [58, 0, 0] }, UPRIGHT = /lamp|lantern|torch|brazier|statue|signal|banner|flag|obelisk|signpost|notice|sign$|waymarker|monument|standard/, outlines = new Map();
  function hull(P) { P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = L => { const H = []; for (const p of L) { while (H.length > 1 && (H[H.length - 1][0] - H[H.length - 2][0]) * (p[1] - H[H.length - 2][1]) - (H[H.length - 1][1] - H[H.length - 2][1]) * (p[0] - H[H.length - 2][0]) <= 0) H.pop(); H.push(p); } H.pop(); return H; }; return half(P).concat(half(P.reverse())); }
  function castOf(o) {      // the outline of an upright thing, thrown on the ground: a small black picture, soft at the far end
    const k = o.kind + '|' + (o.v || 0); if (outlines.has(k)) return outlines.get(k); outlines.set(k, null); const box = City.art[o.kind]?.box || [200, 330, 100, 290], [w, h, ox, oy] = box; if (w > 420 || h > 520 || City.art[o.kind]?.live) return null;
    const s = .5, c = document.createElement('canvas'); c.width = Math.ceil((w + h * THROW[0]) * s); c.height = Math.ceil((h * THROW[1] + 24) * s); const q = c.getContext('2d'), a = document.createElement('canvas'); a.width = w; a.height = h; const u = a.getContext('2d'); try { City.drawObject(u, { ...o, label: '' }, ox, oy); } catch { return null; }
    const D = u.getImageData(0, 0, w, h), P = D.data; for (let i = 3; i < P.length; i += 4) { P[i - 3] = P[i - 2] = P[i - 1] = 0; P[i] = P[i] > 150 ? 255 : 0; } u.putImageData(D, 0, 0), window.giveBack?.(D); for (const [dx, dy, al] of [[0, 0, .5], [1.2, 0, .4], [-1.2, 0, .4], [0, .9, .4], [0, -.9, .4]]) { q.globalAlpha = al; q.setTransform(s, 0, -THROW[0] * s, -THROW[1] * s, (oy * THROW[0] + dx) * s, (oy * THROW[1] + 10 + dy) * s); q.drawImage(a, 0, 0, w, oy + 2, 0, 0, w, oy + 2); }
    const r = { c, x: -ox, y: -10, w: c.width / s, h: c.height / s }; outlines.set(k, r); return r;
  }
  const throwsOwn = o => !!SOLID[o.kind] || o.kind === 'meadow_cottage' || UPRIGHT.test(o.kind);
  let castCv = null;
  function builtShade(g, G, cells) {      // laid last, over grass and paving alike
    const near = objects.filter(o => { if (!throwsOwn(o)) return false; const sx = (o.x - o.y) * TW / 2 - G.ox, sy = (o.x + o.y) * TH / 2 - G.oy; return sx > -330 && sy > -190 && sx < G.w + 220 && sy < G.h + 160; }); if (!near.length) return; const k = .75, w = Math.ceil(G.w * k), h = Math.ceil(G.h * k); castCv ||= document.createElement('canvas'); castCv.width = w; castCv.height = h; const q = castCv.getContext('2d'); q.scale(k, k); q.fillStyle = '#000'; let n = 0;
    for (const o of near) if (throwShade(q, G, o, (o.x - o.y) * TW / 2 - G.ox, (o.x + o.y) * TH / 2 - G.oy)) n++; if (n) { q.globalCompositeOperation = 'source-in'; q.fillStyle = '#12242c'; q.fillRect(0, 0, G.w, G.h);
      g.save(); g.beginPath(); for (const [, , , px, py, own] of cells) if (own) { g.moveTo(px, py - .4); g.lineTo(px + TW / 2 + .8, py + TH / 2); g.lineTo(px, py + TH + .4); g.lineTo(px - TW / 2 - .8, py + TH / 2); g.closePath(); } g.clip(); g.imageSmoothingEnabled = true; const e = 1.1; for (const [dx, dy] of [[-e, 0], [e, 0], [0, -e * .7], [0, e * .7]]) { g.globalAlpha = .095; g.drawImage(castCv, dx, dy, w / k, h / k); } g.restore(); }
    castCv.width = castCv.height = 1;
  }
  function throwShade(q, G, o, sx, sy) {
    const S = SOLID[o.kind] || (o.kind === 'meadow_cottage' ? [92, 74, .33] : null); if (S) { let [h, rise, over] = S; if (o.big) { h += 23; rise += 19; } const w = o.width || 1.8, d = o.depth || 1.2, P = [], at = (x, y, z) => P.push([sx + (x - y) * TW / 2 + z * THROW[0], sy + (x + y) * TH / 2 + z * THROW[1]]);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at(a * w / 2, b * d / 2, 0); at(a * (w / 2 + over), b * (d / 2 + over), h); } if (rise) for (const a of [-1, 1]) at(a * (w / 2 + over), 0, h + rise); const H = hull(P); q.beginPath(); H.forEach((p, i) => i ? q.lineTo(...p) : q.moveTo(...p)); q.closePath(); q.fill(); return true; }
    if (!UPRIGHT.test(o.kind) || City.art[o.kind]?.ground) return false; const c = castOf(o); if (!c) return false; q.drawImage(c.c, sx + c.x, sy + c.y, c.w, c.h); return true;
  }
  // The shade of the plants and stones that stand in or near a chunk, into its one shade layer.
  function* shadeInto(q, G) {
    let n = 0; const set = spriteSet(); q.fillStyle = '#000';
    for (const o of objects) { const sx = (o.x - o.y) * TW / 2 - G.ox, sy = (o.x + o.y) * TH / 2 - G.oy; if (sx < -190 || sy < -130 || sx > G.w + 150 || sy > G.h + 110) continue; if (throwsOwn(o)) continue; const p = plantOf(o, set);
      if (p) { const s = Flora.shade(p, plantV(o)), z = plantSize(o); q.drawImage(s.c, sx + s.x * z, sy + s.y * z, s.w * z, s.h * z); if (++n % 6 === 0) yield; }
      else { const w = growthOf(o, set), r = w?.[1]; if (w?.[2] && w[0] === 'wild') { const s = Wilds.get(w[2], plantV(o)).shade, z = plantSize(o); q.drawImage(s.c, sx + s.x * z, sy + s.y * z, s.w * z, s.h * z); if (++n % 6 === 0) yield; } else if (r) { q.beginPath(); q.ellipse(sx + r * .42, sy + r * .20, r * 1.18, r * .46, .10, 0, 6.283); q.fill(); n++; } } }
    return n;
  }
  function drawLivingWater(g, t) {
    waterDrawn = false; const L = landView(); if (!L) return; if (landscaped()) warmPlants(); const low = !!window.Prefs?.lowGraphics, tier = low ? 3 : Landscape.pace(performance.now());
    const S = Landscape.shore(L.map, L.MAP, L.objects, L.def.dock), [cx, cy] = camS(), [ax, ay] = L.shift, n = window.DayNight?.nightMix || 0, there = (x, y) => w2s(x - ax, y - ay);
    waterDrawn = !!window.Water?.draw(g, { VW, VH, cam: [cx - VW / 2 - Math.round(shakeX) + (ax - ay) * TW / 2, cy - VH / 2 - Math.round(shakeY) + (ax + ay) * TH / 2], TW, TH, t, px: dpr * zoom, S, size: L.MAP, s2w: (x, y) => { const p = s2w(x, y); return [p[0] + ax, p[1] + ay]; }, w2s: there, day: 1 - n * .85, low: stillWater(), tier, mirror: landscaped() ? mirrorOf(S) : null });
    if (S.ponds) Landscape.drawPads(g, S, L.def.fishingSpots, there, VW, VH, t, reducedMotion());
  }
  // Every plant's shadow goes into one layer first: where two crowns' shadows meet, the ground does not get twice as dark.
  let shadeCv = null, shadeG = null, waterDrawn = false;
  function drawPlantShadows(g, plants, stones) {
    if (!plants.length && !stones.length) return; const k = .5, w = Math.ceil(VW * k), h = Math.ceil(VH * k); if (!shadeCv) { shadeCv = document.createElement('canvas'); shadeG = shadeCv.getContext('2d'); }
    if (shadeCv.width !== w || shadeCv.height !== h) { shadeCv.width = w; shadeCv.height = h; } shadeG.setTransform(k, 0, 0, k, 0, 0); shadeG.clearRect(0, 0, VW, VH);
    for (const it of plants) { const q = Flora.shade(it.plant, plantV(it.o)), z = plantSize(it.o); shadeG.drawImage(q.c, it.sx + q.x * z, it.sy + q.y * z, q.w * z, q.h * z); }
    shadeG.fillStyle = '#000'; for (const [sx, sy, r, , w] of stones) { if (w) { const s = Wilds.get(w.grown[2], plantV(w.o)).shade, z = plantSize(w.o); shadeG.drawImage(s.c, sx + s.x * z, sy + s.y * z, s.w * z, s.h * z); continue; } shadeG.beginPath(); shadeG.ellipse(sx + r * .42, sy + r * .20, r * 1.18, r * .46, .10, 0, 6.283); shadeG.fill(); }
    if (waterDrawn) { shadeG.save(); shadeG.globalCompositeOperation = 'destination-out'; shadeG.globalAlpha = .82; shadeG.drawImage(Water.canvas, 0, 0, VW, VH); shadeG.restore(); }      // water shows its bed's shade, it does not wear it
    g.save(); g.globalAlpha = .34 - .16 * (window.DayNight?.nightMix || 0); g.drawImage(tintShade(), 0, 0, VW, VH); g.restore();
  }
  function tintShade() { shadeG.save(); shadeG.globalCompositeOperation = 'source-in'; shadeG.fillStyle = '#12242c'; shadeG.fillRect(0, 0, VW, VH); shadeG.restore(); return shadeCv; }
  // Painted ground takes a while, so it is made in steps: a chunk about to come into view gets a few milliseconds a frame, and one that is
  // needed now is finished at once from wherever it had got to.
  function landJob(cx, cy) { const G = chunkGeom(cx, cy), [c, g] = canvasOf(G.w, G.h, chunkScale), ch = { c, G, fringe: null, baked: stillWater(), standIn: null }; return { ch, it: landSteps(g, G, ch) }; }
  let early = false;      // a slow machine may show a chunk before its last details are in
  function landChunk(cx, cy) { const k = zone + '|' + (cy * 100 + cx); let job = making.get(k); making.delete(k); if (!job || job.ch.baked !== stillWater()) job = landJob(cx, cy); let r; while (!(r = job.it.next()).done) if (r.value === 'base' && early && job.ch.plain) { job.at = [cx, cy]; job.ch.partial = true; making.set(k, job); return job.ch; }      // shown with its colours, texture and water; the tufts and the shade follow within a few frames
    job.ch.partial = false; return job.ch; }
  const unfinished = ch => { if (!ch.partial) return false; for (const j of making.values()) if (j.ch === ch) return false; return true; };      // begun, shown, and then dropped by a jump to another place
  let aheadAt = [0, 0], aheadGo = [0, 0], aheadThen = 0, calmSince = 0, strolled = 0;      // (calmSince: nothing new comes into view until the hero moves, so the first moments in a new place are left free)
  function paintAhead() {
    const now = performance.now(), dt = Math.min(200, now - aheadThen); aheadThen = now; calmSince ||= now; const spare = () => (now - calmSince > (window.Water?.software ? 60000 : 20000) || strolled > 1) && window.Flora?.work(performance.now() + Math.max(3, dt * .08), window.Landscape?.tier > 0); if (!painted()) { dropJobs(); spare(); return; }
    const vx = hero.x - aheadAt[0], vy = hero.y - aheadAt[1]; aheadAt = [hero.x, hero.y]; if (Math.hypot(vx, vy) <= 3) strolled += Math.hypot(vx, vy); else { for (const [k, j] of making) if (!j.ch.partial) { freeChunk(j.ch); making.delete(k); } if (!making.size) return; aheadGo = [0, 0]; } const go = Math.hypot(...aheadGo) > .5;
    const f = Math.min(1, dt / 400), sp = 1000 / Math.max(8, dt); aheadGo = [aheadGo[0] + (vx * sp - aheadGo[0]) * f, aheadGo[1] + (vy * sp - aheadGo[1]) * f];
    if (!waiting && !go && window.Water?.software && lively()) return; let until = now + Math.max(4, dt * (go ? .16 : .12)), hurry = false; if (waiting) { hurry = true; until = now + (lively() ? 24 : slowFrame ? 170 : Math.min(260, Math.max(24, dt * .6))); } const M = window.Water?.software ? 30 : go ? 60 : 200, qx = (aheadGo[0] - aheadGo[1]) * TW / 2, qy = (aheadGo[0] + aheadGo[1]) * TH / 2, px = qx * 3, py = qy * 3, [cx, cy] = camS(), l = cx - VW / 2 - M + Math.min(0, px), r = cx + VW / 2 + M + Math.max(0, px), t = cy - VH / 2 - M + Math.min(0, py), b = cy + VH / 2 + M + Math.max(0, py);
    // Ground less than about a second away gets a bigger share of each frame: many slightly longer frames are better than one long stop.
    const soon = G => G.ox < cx + VW / 2 + 40 + Math.max(0, qx * 1.2) && G.oy < cy + VH / 2 + 40 + Math.max(0, qy * 1.2) && G.ox + G.w > cx - VW / 2 - 40 + Math.min(0, qx * 1.2) && G.oy + G.h > cy - VH / 2 - 40 + Math.min(0, qy * 1.2);
    while (performance.now() < until) {
      if (!making.size) {
        const hx = Math.floor(hero.x / CH), hy = Math.floor(hero.y / CH), last = Math.ceil(MAP / CH) - 1; let best = null, bd = 1e9;
        for (let y = Math.max(0, hy - 6); y <= Math.min(last, hy + 6); y++) for (let x = Math.max(0, hx - 6); x <= Math.min(last, hx + 6); x++) { if (chunks.has(y * 100 + x)) continue; const G = chunkGeom(x, y); if (G.ox > r || G.oy > b || G.ox + G.w < l || G.oy + G.h < t) continue; const d = Math.hypot((x + .5) * CH - hero.x - aheadGo[0], (y + .5) * CH - hero.y - aheadGo[1]); if (d < bd) { bd = d; best = [x, y]; } }
        if (!best) { spare(); return; }
        if (chunks.size >= chunkCacheLimit) { const k = chunks.keys().next().value, old = chunks.get(k), O = old.G; if (O.ox < r && O.oy < b && O.ox + O.w > l && O.oy + O.h > t) return; freeChunk(old); chunks.delete(k); }
        making.set(zone + '|' + (best[1] * 100 + best[0]), { ...landJob(...best), at: best });
      }
      const [k, job] = [...making].find(e => e[1].ch.partial) || making.entries().next().value; if (!hurry && (job.ch.partial || go && soon(job.ch.G))) { hurry = true; until = now + Math.max(8, dt * .34); } if (job.ch.baked !== stillWater()) { making.delete(k); continue; } const step = job.it.next(); if (step.value === 'base' && !job.ch.partial && job.ch.plain && inSteps()) { job.ch.partial = true; chunks.set(job.at[1] * 100 + job.at[0], job.ch); } if (step.done) { making.delete(k); const at = job.at[1] * 100 + job.at[0]; if (!job.ch.partial || chunks.get(at) === job.ch) chunks.set(at, job.ch); job.ch.partial = false; }
    }
    if (!hurry) spare();
  }
  // Where a street meets the lawn no edge is ruled: grass has grown in over the outer stones and rounded every corner. The grass is real grass, taken from the lawn next to the place,
  // and lies along a smoothed line; its shade falls on the stones.
  function lawnEdges(g, G) {
    const M = 3, Q = 4, N = (CH + M * 2) * Q, lawnAt = (x, y) => { if (x < 0 || y < 0 || x >= MAP || y >= MAP) return 0; const i = y * MAP + x; return !map.dirt[i] && (!map.floor || map.floor[i]) ? 1 : 0; }, from = new Int8Array(CH * CH * 2); let mixed = false;
    let A = new Float32Array(N * N), B = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) A[y * N + x] = lawnAt(G.x0 - M + (x / Q | 0), G.y0 - M + (y / Q | 0));
    for (let y = 0; y < CH; y++) for (let x = 0; x < CH; x++) { const X = G.x0 + x, Y = G.y0 + y, o = (y * CH + x) * 2; from[o] = 99; if (X >= MAP || Y >= MAP || !map.dirt[Y * MAP + X]) continue; let best = 99; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const d = Math.hypot(a, b); if (d < best && x + a >= 0 && y + b >= 0 && x + a < CH && y + b < CH && lawnAt(X + a, Y + b)) { best = d; from[o] = a; from[o + 1] = b; mixed = true; } } }
    if (!mixed) return; for (let pass = 0; pass < 4; pass++) { const R = 2; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let t = 0; for (let k = -R; k <= R; k++) { const q = Math.max(0, Math.min(N - 1, (pass & 1 ? y : x) + k)); t += pass & 1 ? A[q * N + x] : A[y * N + q]; } B[y * N + x] = t / (R * 2 + 1); } [A, B] = [B, A]; }
    const c = g.canvas, k = chunkScale, W = Math.ceil(G.w * k), H = Math.ceil(G.h * k), I = g.getImageData(0, 0, W, H), D = new Uint32Array(I.data.buffer), S = D.slice(), P = I.data; let any = false;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CH; x++) { const o = (y * CH + x) * 2; if (from[o] === 99) continue; const X = G.x0 + x, Y = G.y0 + y, cx = (X - Y) * TW / 2 - G.ox, cy = (X + Y) * TH / 2 - G.oy, mx = Math.round((from[o] - from[o + 1]) * TW / 2 * k), my = Math.round((from[o] + from[o + 1]) * TH / 2 * k);
      for (let py = Math.max(0, Math.floor((cy - 2) * k)); py < Math.min(H, (cy + TH + 3) * k + 1); py++) for (let px = Math.max(0, Math.floor((cx - TW / 2 - 6) * k)); px < Math.min(W, (cx + TW / 2 + 6) * k + 1); px++) {
        const sx = (px + .5) / k - cx, sy = (py + .5) / k - cy, u = sx / TW + sy / TH, v = sy / TH - sx / TW; if (u < -.075 || v < -.075 || u >= 1.075 || v >= 1.075) continue; const rim = u < -.012 || v < -.012 || u >= 1.012 || v >= 1.012;
        const fx = (x + u + M) * Q - .5, fy = (y + v + M) * Q - .5, ix = fx | 0, iy = fy | 0, a = fx - ix, b = fy - iy, e = iy * N + ix, L = (A[e] * (1 - a) + A[e + 1] * a) * (1 - b) + (A[e + N] * (1 - a) + A[e + N + 1] * a) * b; if (L < (rim ? .5 : .16)) continue;
        const wx = X + u, wy = Y + v, n = L - .40 + (Landscape.noise(wx * 1.7 + 5, wy * 1.7) - .5) * .20 + (Landscape.noise(wx * 9, wy * 9 + 3) - .5) * .13; if (n < (rim ? 0 : -.10)) continue; const q = py * W + px; any = true;
        if (n > 0) { const z = (py + my) * W + px + mx; if (z >= 0 && z < S.length && S[z] >>> 24 === 255 && S[q] >>> 24 === 255) D[q] = S[z]; } else { const f = 1 - .42 * (1 + n / .10) ** 2, w = q * 4; P[w] *= f; P[w + 1] *= f; P[w + 2] *= f; } } }
    if (any) g.putImageData(I, 0, 0); window.giveBack?.(I, S);
  }
  function renderChunk(cx, cy, onto) {      // onto { g, G }: the ground is there already (landscape.js), only its details are drawn
    if (!onto && painted()) return landChunk(cx, cy);
    const G = onto ? onto.G : chunkGeom(cx, cy), [c, g] = onto ? [null, onto.g] : canvasOf(G.w, G.h, chunkScale), planks = onto && Landscape.land(zdef.theme).planks;
    if (!onto) stand_in = new Set();
    const ember = zdef.theme === 'ember', frost = zdef.theme === 'frost', fen = zdef.theme === 'fen', city = zdef.theme === 'city' || zdef.theme === 'asterion', asterion = zdef.theme === 'asterion', vault = zdef.theme === 'chained_forge' || zdef.theme === 'blackhour' || zdef.theme === 'longship' || zdef.theme === 'skybridge' || zdef.theme === 'nornroot' || zdef.theme === 'vault' || zdef.theme === 'eye_below' || zdef.theme === 'elder_hollow' || zdef.theme === 'thousandfold' || zdef.theme === 'rain_crown' || zdef.theme === 'seed_vault' || zdef.theme === 'sunken_astrolabe' || zdef.theme === 'thunderheart_gate' || SeasonDungeonArt.isTheme(zdef.theme) || CathedralArt.isTheme(zdef.theme), wyrd = zdef.theme === 'wyrd', sky = zdef.theme === 'sky', astral = zdef.theme === 'astral', prism = zdef.theme === 'prismwaste', orrery = zdef.theme === 'orrery', moonspore = zdef.theme === 'moonspore', stormglass = zdef.theme === 'stormglass', sunward = zdef.theme === 'sunward', ribbonwild = zdef.theme === 'ribbonwild', tanglecrown = zdef.theme === 'tanglecrown', worldtree = zdef.theme === 'worldtree', heartwood = zdef.theme === 'heartwood', lapis = zdef.theme === 'lapiserg', frostwake = zdef.theme === 'frostwake', cairn = zdef.theme === 'cairnspine', yearwheel = zdef.theme === 'yearwheel', moonwell = zdef.theme === 'moonwell', deep = zdef.theme === 'deep' || zdef.theme === 'nacre';
    const arenas = vault ? (zdef.slimes || []).filter(m => BOSS_KINDS.includes(m.kind)) : [];
    const flat = (x, y, i, tone, dirt, alt) => {      // the plain colour of one tile
      const ribbonHue = [344,44,177,272][Math.floor(((Math.atan2(y-67,x-72)+Math.PI*2+Math.PI/4)%(Math.PI*2))/(Math.PI/2))];
      return zdef.theme === 'gm_island' ? GMIsland.ground(x,y,tone,dirt,alt) : zdef.theme === 'emberwake' ? EmberwakeArt.ground(x,y,tone,alt,zdef,dirt,map.gk?.[i]) : zdef.theme === 'chained_forge' ? ChainedForgeArt.ground(x,y,tone,alt,zdef) : zdef.theme === 'blackhour' ? BlackhourArt.ground(x,y,tone,alt,zdef) : zdef.theme === 'longship' ? LongshipArt.ground(x,y,tone,alt,zdef) : zdef.theme === 'arena' ? (x < 3 || y < 3 || x > 28 || y > 28 ? '#4a3f4e' : (x + y) % 2 ? '#6e6877' : '#777180') : zdef.theme === 'skybridge' ? SkybridgeArt.ground(x,y,tone,alt,zdef) : zdef.theme === 'nornroot' ? NornrootArt.ground(x,y,tone,alt,zdef) : moonwell ? MoonwellArt.ground(x,y,tone,dirt,alt,zdef) : zdef.theme === 'eye_below' ? EyeBelowArt.ground(x,y,tone,alt,zdef) : zdef.theme === 'elder_hollow' ? ElderHollowArt.ground(x,y,tone,alt,zdef) : zdef.theme === 'thousandfold' ? PavilionArt.ground(x,y,tone,alt,zdef) : zdef.theme === 'rain_crown' ? RainCrownArt.ground(x,y,tone,alt,zdef) : zdef.theme === 'seed_vault' ? SeedVaultArt.ground(x,y,tone,alt,zdef) : zdef.theme === 'sunken_astrolabe' ? SunkenArt.ground(x,y,tone,alt,zdef) : zdef.theme === 'thunderheart_gate' ? ThunderArt.ground(x,y,tone,alt,zdef) : SeasonDungeonArt.isTheme(zdef.theme) ? SeasonDungeonArt.ground(zdef.theme,x,y,tone,alt,zdef) : CathedralArt.isTheme(zdef.theme) ? CathedralArt.ground(zdef.theme,x,y,tone,alt,zdef) : zdef.theme === 'vault' ? VaultArt.ground(x,y,tone,alt,zdef.rooms,arenas) : vault ? `hsl(${226 + tone * 10}, ${9 + tone * 5}%, ${19 + tone * 7 + alt * .7}%)` : asterion ? (dirt === 1 ? `hsl(${201 + tone * 14}, 21%, ${51 + tone * 7 + alt}%)` : dirt === 2 ? `hsl(${44 + tone * 9}, 38%, ${73 + tone * 9 + alt}%)` : `hsl(${222 + tone * 17}, ${19 + tone * 10}%, ${28 + tone * 9 + alt}%)`) : city ? (dirt === 1 ? `hsl(${32 + tone * 6}, ${9 + tone * 5}%, ${46 + tone * 7 + alt * .5}%)` : dirt === 2 ? `hsl(${42 + tone * 6}, ${24 + tone * 6}%, ${(x + y) & 1 ? 79 : 75}%)` : dirt === 3 ? `hsl(${14 + tone * 6}, ${34 + tone * 6}%, ${50 + tone * 6 + alt * .5}%)` : `hsl(${96 + tone * 14}, ${46 + tone * 10}%, ${38 + tone * 8 + alt * .8 + (((x + y) >> 1) & 1) * 1.6}%)`)
        : sky ? skyGround(x, y, tone, dirt, alt)
        : orrery ? (dirt ? `hsl(${34 + tone * 7}, 19%, ${43 + tone * 8 + alt}%)` : map.gk?.[i] ? orreryClassGround(map.gk[i], tone, alt) : `hsl(${232 + tone * 13}, ${17 + tone * 9}%, ${20 + tone * 10 + alt}%)`)
        : moonspore ? (dirt ? `hsl(${151 + tone * 9}, 18%, ${35 + tone * 9 + alt}%)` : `hsl(${177 + tone * 20}, ${25 + tone * 12}%, ${19 + tone * 10 + alt}%)`)
        : worldtree ? (dirt ? `hsl(${34+tone*8}, 42%, ${46+tone*8+alt}%)` : map.gk?.[i] ? veyrClassGround(map.gk[i], tone, alt) : `hsl(${142+tone*18}, 51%, ${33+tone*10+alt}%)`)
        : heartwood ? (dirt ? `hsl(${35+tone*6}, 35%, ${45+tone*8+alt}%)` : `hsl(${31+tone*6}, 29%, ${34+tone*8+alt}%)`)
        : lapis ? (dirt ? `hsl(${34+tone*7}, 47%, ${63+tone*8+alt}%)` : map.gk?.[i] ? lapisClassGround(map.gk[i], tone, alt) : `hsl(${35+tone*11}, ${58+tone*8}%, ${57+tone*12+alt}%)`)
        : yearwheel ? yearGround(x,y,tone,dirt,alt)
        : cairn ? (dirt ? `hsl(${31+tone*8}, 32%, ${54+tone*7+alt}%)` : map.gk?.[i] ? cairnClassGround(map.gk[i], tone, alt) : `hsl(${210+tone*9}, ${9+tone*7}%, ${38+tone*9+alt}%)`)
        : frostwake ? (dirt ? `hsl(${197+tone*9}, 43%, ${72+tone*8+alt}%)` : map.gk?.[i] ? frostwakeClassGround(map.gk[i], tone, alt) : `hsl(${198+tone*14}, ${23+tone*14}%, ${83+tone*10+alt}%)`)
        : tanglecrown ? (dirt ? `hsl(${34+tone*8}, ${37+tone*7}%, ${44+tone*8+alt}%)` : map.gk?.[i] ? tangleClassGround(map.gk[i], tone, alt) : `hsl(${133+tone*19}, ${48+tone*9}%, ${29+tone*11+alt}%)`)
        : ribbonwild ? (dirt ? `hsl(${43+tone*8}, 79%, ${73+tone*5+alt}%)` : map.gk?.[i] ? ribbonClassGround(map.gk[i], tone, alt) : (x<49&&y>44&&y<97 ? `hsl(${103+tone*12}, ${47+tone*8}%, ${44+tone*8+alt}%)` : `hsl(${ribbonHue+tone*6}, ${52+tone*9}%, ${62+tone*9+alt}%)`))
        : sunward ? (dirt ? `hsl(${35 + tone * 9}, 43%, ${58 + tone * 8 + alt}%)` : map.gk?.[i] ? sunwardClassGround(map.gk[i], tone, alt) : `hsl(${100 + tone * 22}, ${47 + tone * 10}%, ${34 + tone * 13 + alt}%)`)
        : stormglass ? (dirt ? `hsl(${182 + tone * 13}, 20%, ${52 + tone * 8 + alt}%)` : map.gk?.[i] ? stormClassGround(map.gk[i], tone, alt) : `hsl(${212 + tone * 15}, ${20 + tone * 10}%, ${17 + tone * 9 + alt}%)`)
        : prism ? (dirt ? `hsl(${34 + tone * 8}, 38%, ${54 + tone * 8 + alt}%)` : map.gk?.[i] ? prismClassGround(map.gk[i], tone, alt) : `hsl(${32 + tone * 14}, ${27 + tone * 12}%, ${43 + tone * 13 + alt}%)`)
        : astral ? (dirt ? `hsl(${43 + tone * 9}, 33%, ${34 + tone * 9 + alt}%)` : map.gk?.[i] ? astralClassGround(map.gk[i], tone, alt) : `hsl(${158 + tone * 42}, ${32 + tone * 14}%, ${27 + tone * 12 + alt}%)`)
        : deep ? deepGround(x, y, tone, dirt, alt)
        : wyrd ? wyrdGround(x, y, tone, dirt, alt, map.gk?.[i])
        : fen ? (dirt ? `hsl(${30 + tone * 6}, ${30 + tone * 6}%, ${27 + tone * 6 + alt}%)` : map.gk?.[i] ? fenGround(map.gk[i], tone, alt) : `hsl(${92 + tone * 16}, ${26 + tone * 12}%, ${21 + tone * 9 + alt * .8}%)`)
        : frost ? (dirt ? `hsl(${208 + tone * 8}, ${26 + tone * 8}%, ${66 + tone * 6 + alt}%)` : map.gk?.[i] ? frostGround(map.gk[i], tone, alt) : `hsl(${200 + tone * 12}, ${44 + tone * 10}%, ${84 + tone * 8 + alt * .6}%)`)
        : ember ? (dirt ? (map.gk?.[i] ? `hsl(${30 + tone * 8}, ${30 + tone * 8}%, ${46 + tone * 8 + alt}%)` : `hsl(${22 + tone * 8}, ${20 + tone * 8}%, ${30 + tone * 8 + alt}%)`) : map.gk?.[i] ? emberGround(map.gk[i], tone, alt) : `hsl(${12 + tone * 14}, ${10 + tone * 8}%, ${15 + tone * 11 + alt}%)`)
        : dirt ? `hsl(${30 + tone * 8}, ${38 + tone * 8}%, ${48 + tone * 8 + alt}%)` : map.gk?.[i] ? meadowGround(map.gk[i], tone, alt, y) : `hsl(${100 + tone * 16}, ${46 + tone * 12}%, ${36 + tone * 12 + alt}%)`;
    };
    if (!onto && window.Floors?.has(zdef)) {      // halls, vaults, islands: laid with real material (floors.js)
      const hub = zdef.city || (zone > 0 ? WORLD_MAP.zones[zone - 1] : WORLD_MAP).city, yards = [hub, ...(zdef.camps || [])].filter(Boolean), theirs = i => map.nbFloor?.[i] && (zdef.theme === 'deep' || zdef.theme === 'nacre' || ctxs.has(map.nbFloor[i] - 1));
      const open = (x, y) => { const i = y * MAP + x; return !theirs(i) && (vault ? !!map.dirt[i] : sky || moonwell || map.floor && zdef.theme !== 'deep' && zdef.theme !== 'nacre' ? !!map.floor[i] : true); };
      Floors.paint(g, { G, CH, MAP, map, zdef, open, arenas, objects, flat: (x, y) => { const i = y * MAP + x; return flat(x, y, i, map.tone[i], map.dirt[i], 0); }, town: (x, y) => yards.some(h => x + .5 >= h.x0 && x + .5 <= h.x1 && y + .5 >= h.y0 && y + .5 <= h.y1), paved: (x, y) => zdef.theme === 'nacre' ? !!map.dirt[y * MAP + x] : !!map.dirt[y * MAP + x] && sky || yards.some(h => x + .5 >= h.x0 && x + .5 <= h.x1 && y + .5 >= h.y0 && y + .5 <= h.y1) });
      if (zdef.theme === 'chained_forge') for (let y = G.y0; y < Math.min(MAP, G.y0 + CH); y++) for (let x = G.x0; x < Math.min(MAP, G.x0 + CH); x++) if (open(x, y)) ChainedForgeArt.detail(g, (x - y) * TW / 2 - G.ox, (x + y) * TH / 2 - G.oy, x, y, TW, TH, zdef);
      return { c, G, standIn: null };
    }
    const boards = onto && fen && window.Floors ? [] : null, yards = boards && [zdef.city, ...(zdef.camps || [])].filter(Boolean), square = (x, y) => yards.some(c => x + .5 >= c.x0 && x + .5 <= c.x1 && y + .5 >= c.y0 && y + .5 <= c.y1);      // the marsh town's walkways (floors.js); the bog around them is landscape.js's
    for (let ty = 0; ty < CH; ty++) for (let tx = 0; tx < CH; tx++) {
      const x = G.x0 + tx, y = G.y0 + ty; if (x >= MAP || y >= MAP) continue;
      const i = y * MAP + x, px = (x - y) * TW / 2 - G.ox, py = (x + y) * TH / 2 - G.oy, tone = map.tone[i], dirt = map.dirt[i];
      if (vault && !dirt) continue;                                                  // solid rock: stays black
      if ((sky || moonwell) && !map.floor[i]) continue;                              // open water or sky
      if (map.nbFloor?.[i] && (zdef.theme === 'deep' || zdef.theme === 'nacre' || ctxs.has(map.nbFloor[i] - 1))) continue;   // a seam neighbour's floor: its own chunk draws it
      if (onto && (!map.floor[i] || !dirt && zdef.theme === 'city' || onto.paved(x, y))) continue;
      if (zdef.shapeFloor && !map.floor[i] && zdef.theme !== 'deep' && zdef.theme !== 'nacre') { if (map.edge[i]) outsideTile(g, px, py, map.edge[i], x, y, tone, ((x + y) & 1) ? 1.4 : -1.4, zdef.theme === 'ember', map.edgeDist[i]); continue; }
      if (boards) { if (dirt || square(x, y)) boards.push([x, y, px, py]); continue; }
      const alt = city || onto ? 0 : ((x + y) & 1) ? 1.4 : -1.4, e = .7;
      if (!onto || planks && dirt && !(city && dirt === 1)) {
      g.fillStyle = flat(x, y, i, tone, dirt, alt);
      g.beginPath(); g.moveTo(px, py - e); g.lineTo(px + TW / 2 + e, py + TH / 2); g.lineTo(px, py + TH + e); g.lineTo(px - TW / 2 - e, py + TH / 2); g.closePath(); g.fill();
      if (map.blendD && map.blendD[i] && map.blendW[i] > .01) {   // the ground turns into the neighbour's toward their shared border
        const nb = (zdef.shape?.neighbours || [])[map.blendNb[i] - 65], seam = map.seamBy?.[nb], nz = ZONES[nb];
        let nt = tone, nd = dirt, na = alt, nk = 0;
        if (seam) { const mx = x + Math.round(seam.shift[0]), my = y + Math.round(seam.shift[1]), ns = groundSample(nz, mx, my); nt = ns.tone; nd = ns.dirt; nk = ns.k; na = ((mx + my) & 1) ? 1.4 : -1.4; }
        g.globalAlpha = Math.min(1, map.blendW[i]); g.fillStyle = (seam && classLook(nz.theme, nk, nt, nd, na)) || groundOf(nz?.theme || 'ember', nt, nd, na, seam ? (y + Math.round(seam.shift[1])) / (nz?.size || MAP) : y / MAP); g.fill(); g.globalAlpha = 1;
      }
      }
      if (zdef.theme === 'arena') continue;
      const r = rngf(x * 977 + y * 131 + 7), inTile = () => { const a = r() - .5, b = r() - .5; return [px + (a - b) * TW * .4, py + TH / 2 + (a + b) * TH * .4]; };
      if (yearwheel) {
        const season=yearSeason(x,y), colors=[['#f9b4d2','#77bd8b'],['#ffe4a0','#e3ab56'],['#f0ae63','#ab5a3e'],['#e8f7fa','#a9d7ec']][season];
        if (dirt) {g.strokeStyle=colors[0];g.lineWidth=1.4;g.beginPath();g.moveTo(px-17,py+22);g.lineTo(px,py+14);g.lineTo(px+17,py+22);g.stroke();}
        else if (r()<.42) {const [qx,qy]=inTile();g.fillStyle=colors[0];g.globalAlpha=.48;g.beginPath();g.ellipse(qx,qy,2.5+r()*3,1.5+r()*2,r()*3,0,6.283);g.fill();g.globalAlpha=1;}
      } else if (moonwell) {
        MoonwellArt.detail(g,px,py,x,y,TW,TH,dirt,zdef);
      } else if (zdef.theme === 'skybridge') {
        SkybridgeArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (zdef.theme === 'emberwake') {
        EmberwakeArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (zdef.theme === 'chained_forge') {
        ChainedForgeArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (zdef.theme === 'blackhour') {
        BlackhourArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (zdef.theme === 'longship') {
        LongshipArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (zdef.theme === 'nornroot') {
        NornrootArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (zdef.theme === 'vault') {
        VaultArt.detail(g,px,py,x,y,TW,TH,zdef.rooms,arenas);
      } else if (zdef.theme === 'eye_below') {
        EyeBelowArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (zdef.theme === 'elder_hollow') {
        ElderHollowArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (zdef.theme === 'thousandfold') {
        PavilionArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (zdef.theme === 'rain_crown') {
        RainCrownArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (zdef.theme === 'seed_vault') {
        SeedVaultArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (zdef.theme === 'sunken_astrolabe') {
        SunkenArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (zdef.theme === 'thunderheart_gate') {
        ThunderArt.detail(g,px,py,x,y,TW,TH,zdef);
      } else if (SeasonDungeonArt.isTheme(zdef.theme)) {
        SeasonDungeonArt.detail(g,zdef.theme,px,py,x,y,TW,TH,zdef);
      } else if (CathedralArt.isTheme(zdef.theme)) {
        CathedralArt.detail(g,zdef.theme,px,py,x,y,TW,TH,zdef);
      } else if (vault) {
        g.strokeStyle = 'rgba(4,5,12,.55)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px - TW / 2, py + TH / 2); g.lineTo(px, py); g.lineTo(px + TW / 2, py + TH / 2); g.stroke();   // flagstone seams on the two back edges
        g.strokeStyle = 'rgba(150,160,200,.07)'; g.beginPath(); g.moveTo(px - TW / 2, py + TH / 2 + 1.2); g.lineTo(px, py + TH + 1.2); g.lineTo(px + TW / 2, py + TH / 2 + 1.2); g.stroke();
        if (r() < .3) { const [qx, qy] = inTile(); g.strokeStyle = 'rgba(6,7,14,.7)'; g.lineWidth = 1.3; g.lineCap = 'round'; const a = r() * 6.283, l = 6 + r() * 9; g.beginPath(); g.moveTo(qx, qy); g.lineTo(qx + Math.cos(a) * l, qy + Math.sin(a) * l * .5); g.lineTo(qx + Math.cos(a + .9) * l * 1.4, qy + Math.sin(a + .9) * l * .7); g.stroke(); }
        if (r() < .12) { const [qx, qy] = inTile(); g.fillStyle = 'rgba(56,90,68,.3)'; g.beginPath(); g.ellipse(qx, qy, 5 + r() * 9, 2 + r() * 4, 0, 0, 6.283); g.fill(); }
        else if (r() < .04) { const [qx, qy] = inTile(); g.fillStyle = 'rgba(30,60,80,.55)'; g.beginPath(); g.ellipse(qx, qy, 7 + r() * 6, 3 + r() * 2, 0, 0, 6.283); g.fill(); g.fillStyle = 'rgba(150,200,230,.3)'; g.fillRect(qx - 3, qy - 1, 5, 1); }
        for (const m of arenas) {                                                    // runes inlaid in rings round each boss
          const d = Math.hypot(x + .5 - m.x, y + .5 - m.y), ringA = Math.abs(d - 6.4) < .52, ringB = Math.abs(d - 3.2) < .5;
          if (ringA || ringB) { g.fillStyle = 'rgba(90,150,220,.17)'; g.beginPath(); g.moveTo(px, py); g.lineTo(px + TW / 2, py + TH / 2); g.lineTo(px, py + TH); g.lineTo(px - TW / 2, py + TH / 2); g.closePath(); g.fill();
            g.strokeStyle = 'rgba(120,210,255,.45)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(px - 8, py + TH / 2 + 2); g.lineTo(px, py + TH / 2 - 5); g.lineTo(px + 8, py + TH / 2 + 2); g.moveTo(px, py + TH / 2 - 5); g.lineTo(px, py + TH / 2 + 8); g.stroke(); }
        }
      } else if (asterion) {
        g.strokeStyle=dirt===2?'rgba(119,73,156,.44)':dirt?'rgba(153,236,241,.42)':'rgba(72,91,143,.5)';g.lineWidth=1.3;
        g.beginPath();g.moveTo(px,py);g.lineTo(px+TW/2,py+TH/2);g.lineTo(px,py+TH);g.lineTo(px-TW/2,py+TH/2);g.closePath();g.stroke();
        if(((x*19+y*7)%11)===0){g.fillStyle='rgba(244,226,174,.45)';g.beginPath();g.arc(px,py+TH/2,2.5,0,6.283);g.fill();}
      } else if (city) {
        const at = (u, v) => [px + (u - v) * TW / 2, py + (u + v) * TH / 2];
        if (dirt === 1 && onto) {} else if (dirt === 1) {                              // cobbles: a 3x3 of rounded stones
          for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
            const [qx, qy] = at((a + .5 + (r() - .5) * .2) / 3, (b + .5 + (r() - .5) * .2) / 3), l = 52 + r() * 14 + tone * 5;
            g.fillStyle = `hsl(${30 + r() * 12}, ${8 + r() * 6}%, ${l}%)`; g.beginPath(); g.ellipse(qx, qy, TW / 6.6, TH / 6.6, 0, 0, 6.283); g.fill();
            g.strokeStyle = 'rgba(60,52,40,.35)'; g.lineWidth = .9; g.stroke();
          }
        } else if (onto && window.Floors && (dirt === 2 || dirt === 3)) {              // squares and brick courts: laid whole (floors.js flags)
        } else if (dirt === 2) {                                                       // marble paving: seams and a few inlays
          g.strokeStyle = 'rgba(120,105,80,.38)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px, py); g.lineTo(px + TW / 2, py + TH / 2); g.lineTo(px, py + TH); g.lineTo(px - TW / 2, py + TH / 2); g.closePath(); g.stroke();
          if (((x * 7 + y * 13) % 5) === 0) { g.fillStyle = 'rgba(190,168,120,.55)'; g.beginPath(); g.moveTo(px, py + TH * .3); g.lineTo(px + TW * .2, py + TH / 2); g.lineTo(px, py + TH * .7); g.lineTo(px - TW * .2, py + TH / 2); g.closePath(); g.fill(); }
        } else if (dirt === 3) {                                                       // brick courts: running bond
          g.strokeStyle = 'rgba(70,32,22,.45)'; g.lineWidth = 1;
          for (const f of [.25, .5, .75]) { const [a1, a2] = [at(0, f), at(1, f)]; g.beginPath(); g.moveTo(a1[0], a1[1]); g.lineTo(a2[0], a2[1]); g.stroke(); }
          for (let row = 0; row < 4; row++) for (const f of [row % 2 ? .25 : .5, row % 2 ? .75 : 1]) { const [a1, a2] = [at(f, row / 4), at(f, (row + 1) / 4)]; g.beginPath(); g.moveTo(a1[0], a1[1]); g.lineTo(a2[0], a2[1]); g.stroke(); }
        } else {                                                                       // lawn
          g.lineCap = 'round';
          const tufts = Math.floor(r() * 2.2);
          for (let k = 0; k < tufts; k++) {
            const [qx, qy] = inTile(), h = 4 + r() * 4; g.lineWidth = 1.6;
            g.strokeStyle = `hsl(${102 + tone * 12}, 50%, ${27 + tone * 8}%)`; g.beginPath(); g.moveTo(qx - 2.5, qy + 1); g.lineTo(qx - 4, qy - h); g.moveTo(qx + 2.5, qy + 1); g.lineTo(qx + 4, qy - h * .9); g.stroke();
            g.strokeStyle = `hsl(${98 + tone * 12}, 58%, ${46 + tone * 8}%)`; g.beginPath(); g.moveTo(qx, qy + 1); g.lineTo(qx - .5, qy - h * 1.2); g.stroke();
          }
          if (r() < .055) {
            const [qx, qy] = inTile(), col = ['#ffffff', '#ffe066', '#ff9ad5', '#b9a0ff'][Math.floor(r() * 4)];
            g.strokeStyle = '#2f7a3a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(qx, qy + 2); g.lineTo(qx, qy - 4); g.stroke();
            g.fillStyle = col; for (let p = 0; p < 5; p++) { const a = p / 5 * 6.283; g.beginPath(); g.arc(qx + Math.cos(a) * 2.6, qy - 5 + Math.sin(a) * 2.1, 1.9, 0, 6.283); g.fill(); }
            g.fillStyle = '#f5b82e'; g.beginPath(); g.arc(qx, qy - 5, 1.4, 0, 6.283); g.fill();
          }
        }
        if ((dirt === 1 || dirt === 3) && !onto) {                                     // kerbs where a street meets the lawn (painted ground: lawnEdges)
          const edge = (a, b, c, d2) => { g.strokeStyle = '#6c6250'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d2); g.stroke(); g.strokeStyle = 'rgba(255,248,226,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(a, b + 1.6); g.lineTo(c, d2 + 1.6); g.stroke(); };
          const bare = (nx, ny) => nx >= 0 && ny >= 0 && nx < MAP && ny < MAP && !map.dirt[ny * MAP + nx];
          if (bare(x, y - 1)) edge(px, py, px + TW / 2, py + TH / 2);
          if (bare(x + 1, y)) edge(px + TW / 2, py + TH / 2, px, py + TH);
          if (bare(x, y + 1)) edge(px, py + TH, px - TW / 2, py + TH / 2);
          if (bare(x - 1, y)) edge(px - TW / 2, py + TH / 2, px, py);
        }
      } else if (sky) {
        skyDetail(g, r, inTile, px, py, x, y, tone, dirt);
      } else if (orrery) {
        for (let k = 0; k < (dirt ? 3 : 5); k++) { const [qx,qy]=inTile();g.fillStyle=k%3?'rgba(180,174,190,.28)':'rgba(224,177,105,.4)';g.beginPath();g.ellipse(qx,qy,2+r()*5,1+r()*2,0,0,6.283);g.fill(); }
        if (r()<.08) { const [qx,qy]=inTile();g.strokeStyle='rgba(243,204,144,.55)';g.lineWidth=1.2;g.beginPath();g.arc(qx,qy,4,0,Math.PI*1.6);g.stroke(); }
      } else if (onto && moonspore) {      // spores that have settled: here and there a sprinkling of lights, with a few buttons of fungus among them
        if (!dirt && r() < .11) { const [qx, qy] = inTile(), n = 4 + r() * 9 | 0; for (let k = 0; k < n; k++) { const a = r() * 6.283, d = r() * r() * 26, X = qx + Math.cos(a) * d, Y = qy + Math.sin(a) * d * .5, s = .6 + r() * .9; g.fillStyle = 'rgba(160,255,200,.16)'; g.beginPath(); g.ellipse(X, Y, s * 3.4, s * 2.2, 0, 0, 6.283); g.fill(); g.fillStyle = r() < .5 ? '#d8ffd6' : '#a9ecc4'; g.beginPath(); g.arc(X, Y, s, 0, 6.283); g.fill(); }
          if (r() < .4) for (let k = 0; k < 3; k++) { const X = qx + (r() - .5) * 22, Y = qy + (r() - .5) * 9, h = 3 + r() * 5, w = 2.4 + r() * 2.4; g.strokeStyle = '#a9c0b4'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y - h); g.stroke(); g.fillStyle = '#27504c'; g.beginPath(); g.ellipse(X, Y - h + .7, w + .6, w * .72, 0, Math.PI, 0); g.fill(); g.fillStyle = '#a6dcc0'; g.beginPath(); g.ellipse(X, Y - h, w, w * .72, 0, Math.PI, 0); g.fill(); } }
      } else if (onto && fen && !dirt) {      // standing water in the hollows, brown caps in the grass
        if (r() < .020) { const [qx, qy] = inTile(), w = 11 + r() * 11; for (const [m, c] of [[1.35, 'rgba(38,32,18,.30)'], [1.12, 'rgba(34,30,18,.55)'], [1, '#1d241d']]) { g.fillStyle = c; g.beginPath(); for (let k = 0; k <= 14; k++) { const a = k / 14 * 6.283, q = w * m * (.84 + .16 * Math.sin(a * 3 + x) + .08 * Math.sin(a * 5 + y)); g.lineTo(qx + Math.cos(a) * q, qy + Math.sin(a) * q * .40); } g.closePath(); g.fill(); } g.strokeStyle = 'rgba(160,184,170,.40)'; g.lineWidth = 1; g.beginPath(); g.moveTo(qx - w * .5, qy - w * .10); g.lineTo(qx + w * .12, qy - w * .10); g.moveTo(qx - w * .1, qy + w * .06); g.lineTo(qx + w * .4, qy + w * .06); g.stroke(); }
        else if (r() < .035) { const [qx, qy] = inTile(), n = 3 + r() * 4 | 0; for (let k = 0; k < n; k++) { const X = qx + (r() - .5) * 20, Y = qy + (r() - .5) * 8, h = 3 + r() * 5, w = 2.2 + r() * 2.2; g.strokeStyle = '#d5cba8'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y - h); g.stroke(); g.fillStyle = '#3c2a1a'; g.beginPath(); g.ellipse(X, Y - h + .8, w + .6, w * .72, 0, Math.PI, 0); g.fill(); g.fillStyle = ['#b98a56', '#a06f42', '#cfa572'][r() * 3 | 0]; g.beginPath(); g.ellipse(X, Y - h, w, w * .72, 0, Math.PI, 0); g.fill(); } }
      } else if (onto && ember) {      // (its stones and grit are part of the painted ground)
      } else if (moonspore) {
        for (let k = 0; k < (dirt ? 2 : 4); k++) { const [qx,qy]=inTile();g.fillStyle=k%3?'rgba(142,194,162,.24)':'rgba(208,250,166,.46)';g.beginPath();g.ellipse(qx,qy,2+r()*3,1+r()*2,0,0,6.283);g.fill(); }
        if (r()<.1) { const [qx,qy]=inTile();g.fillStyle='#c4f4af';g.beginPath();g.arc(qx,qy,1.5,0,6.283);g.fill(); }
      } else if (worldtree) {
        if(dirt){g.strokeStyle='rgba(83,58,39,.4)';g.lineWidth=2;g.beginPath();g.moveTo(px-12,py+7);g.lineTo(px+13,py+18);g.stroke();}
        else for(let k=0;k<4;k++){const [qx,qy]=inTile();g.fillStyle=k%2?'rgba(182,226,117,.32)':'rgba(37,121,77,.46)';g.beginPath();g.ellipse(qx,qy,4+r()*4,2+r()*3,r()*6.28,0,6.283);g.fill();}
        if(r()<.13){const [qx,qy]=inTile();g.fillStyle='#f9de8e';g.beginPath();g.arc(qx,qy,2.5,0,6.283);g.fill();}
      } else if (heartwood) {
        const ring=Math.hypot(x+0.5-48,y+0.5-48);g.strokeStyle=ring<33?'rgba(242,200,116,.43)':'rgba(83,51,37,.5)';g.lineWidth=1.5;g.beginPath();g.moveTo(px-13,py+13);g.quadraticCurveTo(px,py+6+ring%5,px+13,py+13);g.stroke();
        if(r()<.15){const [qx,qy]=inTile();g.fillStyle='#f9db8e';g.beginPath();g.arc(qx,qy,2,0,6.283);g.fill();}
      } else if (cairn) {
        for(let k=0;k<(dirt?4:6);k++){const [qx,qy]=inTile();g.fillStyle=dirt?'rgba(230,185,122,.4)':k%2?'rgba(197,191,173,.35)':'rgba(48,61,70,.42)';g.beginPath();g.ellipse(qx,qy,2+r()*4,1+r()*2,r()*6.28,0,6.283);g.fill();}
      } else if (frostwake) {
        for(let k=0;k<(dirt?2:4);k++){const [qx,qy]=inTile();g.fillStyle=dirt?'rgba(126,197,218,.33)':k%2?'rgba(246,255,255,.58)':'rgba(159,211,226,.30)';g.beginPath();g.ellipse(qx,qy,2+r()*5,1+r()*2,0,0,6.283);g.fill();}
        if(!dirt&&r()<.17){const [qx,qy]=inTile();g.strokeStyle='rgba(66,133,166,.32)';g.lineWidth=1;g.beginPath();g.moveTo(qx-8,qy+3);g.lineTo(qx,qy-3);g.lineTo(qx+7,qy+4);g.stroke();}
      } else if (lapis) {
        for(let k=0;k<(dirt?2:4);k++){const [qx,qy]=inTile();g.fillStyle=dirt?'rgba(255,238,193,.38)':k%3?'rgba(173,109,65,.27)':'rgba(248,218,150,.37)';g.beginPath();g.ellipse(qx,qy,3+r()*6,1+r()*2,0,0,6.283);g.fill();}
        if(!dirt&&r()<.22){const [qx,qy]=inTile();g.strokeStyle='rgba(252,225,160,.48)';g.lineWidth=1.3;g.beginPath();g.arc(qx,qy,5+r()*5,0,Math.PI*.9);g.stroke();}
      } else if (tanglecrown) {
        for(let k=0;k<(dirt?3:5);k++){const [qx,qy]=inTile();g.strokeStyle=dirt?'rgba(100,72,43,.3)':'rgba(24,101,66,.55)';g.lineWidth=1.5;g.beginPath();g.moveTo(qx,qy+3);g.lineTo(qx-2-r()*3,qy-4-r()*5);g.stroke();}
        if(!dirt&&r()<.26){const [qx,qy]=inTile();g.fillStyle=r()<.5?'#ff9cca':'#d9dc79';g.beginPath();g.ellipse(qx,qy-3,3+r()*3,2+r()*2,r()*6.28,0,6.283);g.fill();}
      } else if (ribbonwild) {
        for(let k=0;k<(dirt?2:3);k++){
          const [qx,qy]=inTile(),h=(k+Math.floor(r()*4))%4;
          g.fillStyle=['#fff4ba','#ef75a8','#6fd4d3','#b48ee8'][h];
          g.beginPath();g.ellipse(qx,qy,2+r()*2,1+r()*2,k*.7,0,6.283);g.fill();
        }
        if(!dirt&&(map.gk?map.gk[i]===5:x<49&&y>44&&y<97)){for(let k=0;k<3;k++){const [qx,qy]=inTile();g.strokeStyle='rgba(44,116,50,.48)';g.lineWidth=1.4;g.beginPath();g.moveTo(qx,qy+2);g.lineTo(qx+(r()-.5)*6,qy-3-r()*5);g.stroke();}}
        if(!dirt&&r()<.11){const [qx,qy]=inTile();g.fillStyle='#fff0bd';g.beginPath();g.arc(qx,qy,2.3,0,6.283);g.fill();}
      } else if (sunward) {
        for (let k=0;k<(dirt?2:5);k++){const [qx,qy]=inTile(),h=3+r()*5;g.strokeStyle=dirt?'rgba(139,103,62,.27)':'rgba(31,105,37,.52)';g.lineWidth=1.4;g.beginPath();g.moveTo(qx,qy+2);g.lineTo(qx-2-r()*3,qy-h);g.moveTo(qx,qy+2);g.lineTo(qx+2+r()*3,qy-h*.75);g.stroke();}
        if(!dirt&&r()<.15){const [qx,qy]=inTile();g.fillStyle=r()<.5?'#f7ebbd':'#eab6cf';for(let p=0;p<5;p++){const a=p*6.283/5;g.beginPath();g.ellipse(qx+Math.cos(a)*3,qy-4+Math.sin(a)*2,2.2,1.6,0,0,6.283);g.fill();}g.fillStyle='#e6bb51';g.fillRect(qx-1,qy-5,2,2);}
      } else if (stormglass) {
        for (let k=0;k<(dirt?3:5);k++){const [qx,qy]=inTile();g.fillStyle=k%3?'rgba(150,204,212,.3)':'rgba(29,51,72,.55)';g.beginPath();g.ellipse(qx,qy,2+r()*5,1+r()*2,0,0,6.283);g.fill();}
        if(r()<.1){const [qx,qy]=inTile();g.strokeStyle='rgba(215,249,245,.68)';g.lineWidth=1.4;g.beginPath();g.moveTo(qx-6,qy+2);g.lineTo(qx,qy-3);g.lineTo(qx+6,qy+2);g.stroke();}
      } else if (prism) {
        for (let k = 0; k < (dirt ? 3 : 5); k++) { const [qx,qy] = inTile(); g.fillStyle = k%3 ? 'rgba(255,235,203,.42)' : 'rgba(110,91,118,.45)'; g.beginPath(); g.ellipse(qx,qy,2+r()*5,1+r()*2,0,0,6.283); g.fill(); }
        if (r() < .12) { const [qx,qy]=inTile(); g.strokeStyle='rgba(255,255,245,.6)'; g.lineWidth=1.4;g.beginPath();g.moveTo(qx-5,qy+2);g.lineTo(qx,qy-3);g.lineTo(qx+5,qy+2);g.stroke(); }
      } else if (astral) {
        if (dirt) {
          for (let k = 0; k < 4; k++) { const [qx, qy] = inTile(); g.fillStyle = k % 2 ? 'rgba(255,229,162,.26)' : 'rgba(27,42,56,.35)'; g.beginPath(); g.ellipse(qx, qy, 2 + r() * 4, 1 + r() * 2, 0, 0, 6.283); g.fill(); }
          if (r() < .18) { const [qx, qy] = inTile(); g.strokeStyle = 'rgba(171,230,245,.48)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(qx - 5, qy); g.lineTo(qx, qy - 3); g.lineTo(qx + 5, qy); g.stroke(); }
        } else {
          for (let k = 0; k < 3; k++) { const [qx, qy] = inTile(), h = 5 + r() * 8;
            g.strokeStyle = k === 0 ? '#174d49' : k === 1 ? '#62b78a' : '#a4d7ac'; g.lineWidth = k === 0 ? 2.4 : 1.6;
            g.beginPath(); g.moveTo(qx - 2, qy + 1); g.quadraticCurveTo(qx - 4, qy - h * .55, qx - 7, qy - h); g.moveTo(qx + 1, qy + 1); g.quadraticCurveTo(qx + 3, qy - h * .7, qx + 5, qy - h * 1.1); g.stroke();
          }
          if (r() < .12) { const [qx, qy] = inTile(); g.fillStyle = 'rgba(41,100,112,.55)'; g.beginPath(); g.ellipse(qx, qy + 1, 6 + r() * 8, 2 + r() * 2, 0, 0, 6.283); g.fill(); }
          if (r() < .085) { const [qx, qy] = inTile(), petal = ['#d6b5ff','#ffb7d3','#b7f5e4'][Math.floor(r() * 3)];
            g.strokeStyle = '#3d8b72'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(qx, qy); g.lineTo(qx, qy - 6); g.stroke();
            g.fillStyle = petal; for (let p = 0; p < 5; p++) { const a = p * 6.283 / 5; g.beginPath(); g.arc(qx + Math.cos(a) * 3, qy - 7 + Math.sin(a) * 2, 2.3, 0, 6.283); g.fill(); }
            g.fillStyle = '#ffdf8b'; g.fillRect(qx - 1, qy - 8, 2, 2);
          }
          if (r() < .045) { const [qx, qy] = inTile(); g.fillStyle = '#9cead9'; g.shadowColor = '#8ce6ea'; g.shadowBlur = 6; g.fillRect(qx, qy - 3, 2, 2); g.shadowBlur = 0; }
        }
      } else if (deep) {
        deepDetail(g, r, inTile, px, py, x, y, tone, dirt);
      } else if (wyrd) {
        wyrdDetail(g, r, inTile, px, py, x, y, tone, dirt);
      } else if (fen) {
        if (dirt) {                                                                    // boardwalk: planks across the tile
          for (const t of [.25, .5, .75]) { g.strokeStyle = 'rgba(20,12,6,.55)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(px + t * TW / 2, py + t * TH / 2); g.lineTo(px - TW / 2 + t * TW / 2, py + TH / 2 + t * TH / 2); g.stroke();
            g.strokeStyle = 'rgba(255,220,160,.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px + t * TW / 2, py + t * TH / 2 + 1.6); g.lineTo(px - TW / 2 + t * TW / 2, py + TH / 2 + t * TH / 2 + 1.6); g.stroke(); }
          if (r() < .35) { const [qx, qy] = inTile(); g.fillStyle = 'rgba(30,20,12,.7)'; g.fillRect(qx, qy, 1.6, 1.6); }
        } else {
          for (let k = 0; k < 3; k++) { const [qx, qy] = inTile(); g.fillStyle = r() < .55 ? 'rgba(10,30,20,.28)' : 'rgba(150,190,90,.14)'; g.beginPath(); g.ellipse(qx, qy, 1.6 + r() * 4, 1 + r() * 1.6, 0, 0, 6.283); g.fill(); }
          if (r() < .05) {                                                              // a dark puddle with a glint
            const [qx, qy] = inTile(); g.fillStyle = 'rgba(14,34,40,.7)'; g.beginPath(); g.ellipse(qx, qy, 8 + r() * 5, 3.4 + r() * 2, 0, 0, 6.283); g.fill();
            g.fillStyle = 'rgba(170,220,230,.4)'; g.fillRect(qx - 3, qy - 1, 5, 1);
          } else if (r() < .07) { const [qx, qy] = inTile(); g.strokeStyle = '#44682e'; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(qx - 3, qy + 1); g.lineTo(qx - 4.5, qy - 7); g.moveTo(qx, qy + 1); g.lineTo(qx + .5, qy - 9); g.moveTo(qx + 3, qy + 1); g.lineTo(qx + 5, qy - 6); g.stroke(); }
          else if (r() < .03) { const [qx, qy] = inTile(); g.fillStyle = '#e9e2c8'; g.fillRect(qx - 1, qy - 4, 2, 4); g.fillStyle = '#5ee6d0'; g.shadowColor = '#5ee6d0'; g.shadowBlur = 6; g.beginPath(); g.ellipse(qx, qy - 5, 4, 2.6, 0, Math.PI, 0); g.fill(); g.shadowBlur = 0; }
          else if (r() < .03) { const [qx, qy] = inTile(); g.fillStyle = '#b9a8d8'; for (let k2 = 0; k2 < 3; k2++) g.fillRect(qx + k2 * 2 - 2, qy - 3 - (k2 % 2), 1.6, 1.6); }
        }
      } else if (frost) {
        for (let k = 0; k < 3; k++) { const [qx, qy] = inTile(); g.fillStyle = r() < .55 ? 'rgba(90,140,190,.16)' : 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(qx, qy, 1.5 + r() * 3.5, 1 + r() * 1.5, 0, 0, 6.283); g.fill(); }
        if (!dirt && r() < .08) {                                                     // a hairline crack in the ice crust
          const [qx, qy] = inTile(), a = r() * 6.283, l = 8 + r() * 10;
          g.strokeStyle = 'rgba(70,130,190,.55)'; g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath(); g.moveTo(qx, qy); g.lineTo(qx + Math.cos(a) * l, qy + Math.sin(a) * l * .5); g.lineTo(qx + Math.cos(a + .7) * l * 1.5, qy + Math.sin(a + .7) * l * .75); g.stroke();
        } else if (r() < .05) { const [qx, qy] = inTile(); g.fillStyle = '#8fa4bb'; g.strokeStyle = OL; g.lineWidth = 1.2; g.beginPath(); g.ellipse(qx, qy - 2, 3.4, 2.6, 0, 0, 6.283); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(qx, qy - 3.4, 3, 1.4, 0, 0, 6.283); g.fill(); }
        else if (r() < .06) { const [qx, qy] = inTile(); g.fillStyle = '#fff'; g.fillRect(qx - 1, qy - 4, 2, 2); g.fillRect(qx - 3, qy - 3, 6, 1); g.fillRect(qx - .5, qy - 6, 1, 6); }
      } else if (ember) {
        for (let k = 0; k < 3; k++) { const [qx, qy] = inTile(); g.fillStyle = r() < .6 ? 'rgba(0,0,0,.28)' : 'rgba(200,170,150,.16)'; g.beginPath(); g.ellipse(qx, qy, 1.5 + r() * 3, 1 + r() * 1.4, 0, 0, 6.283); g.fill(); }
        if (!dirt && r() < .09) {                                                     // a glowing crack in the basalt
          const [qx, qy] = inTile(), a = r() * 6.283, l = 8 + r() * 9;
          g.strokeStyle = 'rgba(255,110,30,.75)'; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.moveTo(qx, qy); g.lineTo(qx + Math.cos(a) * l, qy + Math.sin(a) * l * .5); g.lineTo(qx + Math.cos(a + .8) * l * 1.5, qy + Math.sin(a + .8) * l * .75); g.stroke();
          g.strokeStyle = 'rgba(255,210,100,.6)'; g.lineWidth = .8; g.beginPath(); g.moveTo(qx, qy); g.lineTo(qx + Math.cos(a) * l, qy + Math.sin(a) * l * .5); g.stroke();
        } else if (r() < .05) { const [qx, qy] = inTile(); g.fillStyle = '#3a363f'; g.strokeStyle = OL; g.lineWidth = 1.4; g.beginPath(); g.ellipse(qx, qy - 2, 4, 3, 0, 0, 6.283); g.fill(); g.stroke(); }
      } else if (dirt) {
        for (let k = 0; k < 3; k++) { const [qx, qy] = inTile(); g.fillStyle = r() < .5 ? 'rgba(120,80,40,.35)' : 'rgba(255,225,170,.28)'; g.beginPath(); g.ellipse(qx, qy, 2 + r() * 3, 1.2 + r() * 1.5, 0, 0, 6.283); g.fill(); }
      } else if (map.gk?.[i] === 1 || map.gk?.[i] === 2 || map.gk?.[i] === 6) {         // sand, tilled earth, bare stony ground: grit, no grass
        const q = map.gk[i], tint = q === 1 ? ['rgba(160,130,80,.3)', 'rgba(255,245,215,.4)'] : q === 2 ? ['rgba(60,40,25,.35)', 'rgba(170,130,90,.3)'] : ['rgba(60,55,50,.35)', 'rgba(190,180,160,.3)'];
        for (let k = 0; k < 3; k++) { const [qx, qy] = inTile(); g.fillStyle = tint[k & 1]; g.beginPath(); g.ellipse(qx, qy, 1.5 + r() * 3, 1 + r() * 1.3, 0, 0, 6.283); g.fill(); }
      } else {
        g.lineCap = 'round';
        const tufts = Math.floor(r() * 2.4);
        for (let k = 0; k < tufts; k++) {
          const [qx, qy] = inTile(), h = 5 + r() * 5; g.lineWidth = 1.8;
          g.strokeStyle = `hsl(${104 + tone * 14}, 52%, ${26 + tone * 8}%)`; g.beginPath(); g.moveTo(qx - 3, qy + 1); g.lineTo(qx - 4.5, qy - h); g.moveTo(qx + 3, qy + 1); g.lineTo(qx + 4.5, qy - h * .9); g.stroke();
          g.strokeStyle = `hsl(${98 + tone * 14}, 60%, ${46 + tone * 8}%)`; g.beginPath(); g.moveTo(qx, qy + 1); g.lineTo(qx - .5, qy - h * 1.25); g.stroke();
        }
        if (r() < .07) {                                                             // flowers
          const [qx, qy] = inTile(), col = ['#ffffff', '#ffe066', '#ff9ad5', '#9ad0ff'][Math.floor(r() * 4)];
          g.strokeStyle = '#2f7a3a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(qx, qy + 2); g.lineTo(qx, qy - 5); g.stroke();
          g.fillStyle = col; for (let p = 0; p < 5; p++) { const a = p / 5 * 6.283; g.beginPath(); g.arc(qx + Math.cos(a) * 3, qy - 6 + Math.sin(a) * 2.4, 2.1, 0, 6.283); g.fill(); }
          g.fillStyle = '#f5b82e'; g.beginPath(); g.arc(qx, qy - 6, 1.6, 0, 6.283); g.fill();
        } else if (r() < .015) { const [qx, qy] = inTile(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(qx, qy - 3, 3, 3.6, 0, 0, 6.283); g.fill(); g.fillStyle = '#e8484e'; g.beginPath(); g.ellipse(qx, qy - 5, 5, 3.4, 0, Math.PI, 0); g.fill(); }
      }
      if (!vault && !moonwell) City.stoneTile(g, px, py, x, y);
      // earth cliff on the two front edges of the island
      const depth = sky ? CLIFF - 40 + hash2(x, y, 9) * 36 : CLIFF - 34 + hash2(x, y, 9) * 26;
      const face = (dir) => {
        const vx = px + dir * TW / 2, vy = py + TH / 2, bx = px, by = py + TH;
        const gr = g.createLinearGradient(0, vy, 0, vy + depth);
        if (city) { gr.addColorStop(0, dir > 0 ? '#cdb48a' : '#b79c74'); gr.addColorStop(1, dir > 0 ? '#7a6044' : '#65503a'); }
        else if (moonwell) { gr.addColorStop(0,dirt?'#def4ea':'#9acfc8');gr.addColorStop(.45,dirt?'#78b6be':'#3b8591');gr.addColorStop(1,'#153d58'); }
        else if (sky) { gr.addColorStop(0, dir > 0 ? '#c3cbe6' : '#a9b3d6'); gr.addColorStop(.45, dir > 0 ? '#7a84ae' : '#6a7399'); gr.addColorStop(1, dir > 0 ? '#2c3156' : '#23284a'); }
        else if (deep) { gr.addColorStop(0, dir > 0 ? '#1a4a5e' : '#143c4e'); gr.addColorStop(1, dir > 0 ? '#06161f' : '#04101a'); }
        else if (wyrd) { gr.addColorStop(0, dir > 0 ? '#6a4a2e' : '#583a22'); gr.addColorStop(1, dir > 0 ? '#2e2016' : '#241a12'); }
        else if (fen) { gr.addColorStop(0, dir > 0 ? '#5a4c38' : '#4a3e2e'); gr.addColorStop(1, dir > 0 ? '#2a2218' : '#201a12'); }
        else if (frost) { gr.addColorStop(0, dir > 0 ? '#a9d3ee' : '#8fbddb'); gr.addColorStop(1, dir > 0 ? '#2f5a82' : '#274b70'); }
        else if (ember) { gr.addColorStop(0, dir > 0 ? '#4a3430' : '#3c2a28'); gr.addColorStop(1, dir > 0 ? '#1e1416' : '#181012'); }
        else { gr.addColorStop(0, dir > 0 ? '#7a5433' : '#684528'); gr.addColorStop(1, dir > 0 ? '#3d2a1c' : '#33221a'); }
        g.fillStyle = gr; g.beginPath(); g.moveTo(vx, vy); g.lineTo(bx, by); g.lineTo(bx, by + depth * (.85 + hash2(x + 3, y, 4) * .3)); g.lineTo(vx, vy + depth); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(vx, vy + depth * k / 4); g.lineTo(bx, by + depth * k / 4 * .9); g.stroke(); }
        g.strokeStyle = moonwell ? (dirt ? '#fff3cf' : '#d4f8ec') : sky ? '#f4fbff' : deep ? '#2a6a7a' : city ? '#5faa44' : wyrd ? '#b8742a' : fen ? '#4f7a36' : frost ? '#eaf7ff' : ember ? '#8a3a1c' : '#3f8a3c'; g.lineWidth = 5; g.beginPath(); g.moveTo(vx, vy + 1); g.lineTo(bx, by + 1); g.stroke();
        if (ember) { g.strokeStyle = 'rgba(255,120,40,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(vx, vy + 3); g.lineTo(bx, by + 3); g.stroke(); }
        g.strokeStyle = OL; g.lineWidth = 2; g.beginPath(); g.moveTo(vx, vy + depth); g.lineTo(bx, by + depth * .9); g.stroke();
      };
      if (sky || moonwell) { if (isVoid(x + 1, y)) face(1); if (isVoid(x, y + 1)) face(-1); }
      else if (!zdef.shapeFloor) { if (!vault && x === MAP - 1) face(1); if (!vault && y === MAP - 1) face(-1); }
    }
    if (onto && zdef.theme === 'city') lawnEdges(g, G);
    if (onto && zdef.theme === 'city' && window.Floors) for (const kind of [2, 3]) { const on = (x, y) => x >= 0 && y >= 0 && x < MAP && y < MAP && map.dirt[y * MAP + x] === kind, cells = []; for (let y = G.y0; y < Math.min(MAP, G.y0 + CH); y++) for (let x = G.x0; x < Math.min(MAP, G.x0 + CH); x++) if (on(x, y)) cells.push([x, y, (x - y) * TW / 2 - G.ox, (x + y) * TH / 2 - G.oy]); Floors.flags(g, G, kind, cells, on); }
    if (boards?.length) Floors.deck(g, boards, (x, y) => x >= 0 && y >= 0 && x < MAP && y < MAP && !!map.floor[y * MAP + x] && (!!map.dirt[y * MAP + x] || square(x, y)) && !onto.paved(x, y));
    if(zdef.theme==='ember') EmberwakeArt.shine(g,G,CH,TW,TH,zdef);
    if(zdef.theme==='emberwake'||zdef.theme==='ember') EmberwakeArt.molten(g,G,CH,TW,TH,zdef);
    return { c, G, standIn: stand_in.size ? [...stand_in] : null };
  }
  function getChunk(cx, cy) {
    const k = cy * 100 + cx; let ch = chunks.get(k);
    if (ch && staleChunk(ch)) { freeChunk(ch); chunks.delete(k); ch = null; }
    if (!ch) {
      early = window.Landscape?.tier > 0 || !!window.Water?.software; try { ch = renderChunk(cx, cy); } finally { early = false; } if (!painted()) window.Flora?.settle(ch.c);
      if (chunks.size >= chunkCacheLimit) {
        const oldest = chunks.keys().next().value, old = chunks.get(oldest);
        freeChunk(old); chunks.delete(oldest);
      }
    }
    else chunks.delete(k);
    chunks.set(k, ch); return ch;
  }

  // ---------- state ----------
  let cv, ctx, mini, mctx, opts, onHud = () => {}, onEvent = () => {};
  let running = false, paused = false, raf = 0, last = 0, zoom = 1, dpr = 1, cssW = 1600, cssH = 900, miniBase = null, miniWater = null, miniTmp = null, miniZoom = 2; const miniNb = new Map();
  let hero, slimes, drops, chests, signs = [], floaters, parts, effects, bolts, marker, cam, shake, keys, pointer, msg, hudT, tAll;
  const BAG_COLORS = ['#a78257','#78996f','#6396b3','#a478b2','#c38a5e','#719ba1','#9b86c3','#be9292','#d3ae68','#dfcde7'];
  const bagColor = item => BAG_COLORS[Math.max(0, Math.min(9, Math.floor((item.requiredLevel || 1) / 10)))];
  let ebolts = [], instanceCleared = false, clearedAt = -99;   // missiles shot by ranged enemies; the dungeon's exit opens when its last boss falls
  let mageSpr = null, spriteGeneration = 0;
  let pendingNpc = null, pendingChest = null, pendingGather = null, cityRoute = [], routeTime = 0;
  // A townsperson picked by clicking: shown in the target frame (portrait, name, level) until something else is picked or the hero walks off.
  let npcTarget = null;
  const npcLevel = n => { const q = window.Quests?.npcLevel?.(n.id), top = zdef.levels?.[1]; return Number.isFinite(top) ? top : Number.isFinite(q) ? q : 99; };
  let blockedAttack = null, autoAttackTarget = null;
  const routeMotion = { x: 0, y: 0, t: 0, v: 5.5 };   // the hero's recent speed over ground, for the route follower's look-ahead
  // Speech bubbles over characters that just chatted: id -> {text, until, lines}.
  const bubbles = new Map();
  let bubblesDrawn = 0, bubblesLast = 0;
  let remotePlayers = new Map(), guards = new Map(), onCharacter = () => {}, inputT = 0, lastLook = '';
  const actorById = id => id === Online.id ? hero : remotePlayers.get(id) || guards.get(id);
  function syncActor(map, data, present, snap) {
    present.add(data.id);
    let actor = map.get(data.id);
    if (!actor) { actor = { ...data, sprite: null, signature: '' }; map.set(data.id, actor); }
    applyActor(actor, data, snap || !!actor.sparkTravel !== !!data.sparkTravel);
    const lookKey = JSON.stringify(data.look);
    if (actor.signature !== lookKey) {
      actor.signature = lookKey; const generation = spriteGeneration;
      if (actor.sprite && actor.sprite.constructor === classSprite(data.look)) actor.sprite.set(data.look);
      else classSprite(data.look).load(data.look, { background: true }).then(sprite => {
        if (generation === spriteGeneration && actor.signature === lookKey) actor.sprite = sprite;
      }).catch(() => say('spriteError'));
    }
  }
  const isMage = () => hero?.look?.class === 'mage';
  const isAssassin = () => hero?.look?.class === 'assassin';
  const isPriest = () => hero?.look?.class === 'priest';
  const isHunter = () => hero?.look?.class === 'hunter';
  const isModular = () => ['warrior', 'mage', 'assassin', 'priest', 'hunter'].includes(hero?.look?.class || 'warrior');
  const characterClass = () => isMage() ? MageSprite : isAssassin() ? AssassinSprite : isPriest() ? PriestSprite : isHunter() ? HunterSprite : WarriorSprite;
  const mageGear = () => MageSprite.equipment(hero.look);
  const equipmentStats = () => {
    if (Number.isFinite(hero.attack) && Number.isFinite(hero.defense)) return { attack: hero.attack, defense: hero.defense };
    if (!isModular()) return { attack: 22 + hero.level * 4, defense: 0 };
    const C = characterClass(), gear = C.equipment(hero.look);
    const usable = i => i && (i.requiredLevel || 1) <= hero.level;   // gear above the hero's level adds nothing
    const item = (kind, variant) => WORLD_ITEMS.find(i => i.class === hero.look.class && i.kind === kind && i.variant === variant);
    const worn = [...Object.values(hero.equipment || {}).map(id => WORLD_ITEMS.find(i => i.id === id)), item('armor', gear.armor), item('weapon', gear.weapon)].filter(usable);
    return { attack: worn.reduce((sum, i) => sum + (i.attack || 0), 0) + (isAssassin() ? 18 : isHunter() ? 19 : isMage() || isPriest() ? 20 : 22) + hero.level * 4, defense: worn.reduce((sum, i) => sum + (i.defense || 0), 0) };
  };

  // Looks only: the server owns health, damage, speed, XP and level. `scale` is the drawn size, `top` the sprite
  // height above the feet in sprite pixels (where the health bar sits).
  const SLIME = {
    gmi_dummy: { name: 'Training Dummy', scale: 1, top: 68, col: ['#dbc68e','#b4584d','#856c49'] },
    green: { name: 'Green Slime', hp: 60, dmg: 8, speed: 1.9, scale: 1, xp: 12, col: ['#a4f59a', '#4fd25f', '#1f8a3c'] },
    blue: { name: 'Blue Slime', hp: 80, dmg: 10, speed: 2.4, scale: 1.05, xp: 16, col: ['#a8e4ff', '#4aa8ff', '#2160b8'] },
    pink: { name: 'Pink Slime', hp: 70, dmg: 9, speed: 2.1, scale: 1, xp: 15, col: ['#ffc4e6', '#ff7bbd', '#c23f86'] },
    yellow: { name: 'Golden Slime', hp: 90, dmg: 11, speed: 2.2, scale: 1.05, xp: 20, col: ['#fff2a0', '#ffd23f', '#c98a10'] },
    big: { name: 'King Slime', elite: true, hp: 600, dmg: 30, speed: 2.2, scale: 1.75, xp: 75, col: ['#c8b5ff', '#8f6bff', '#4a2fb0'] },
    beetle: { name: 'Ironhide Beetle', hp: 240, dmg: 22, speed: 2.8, scale: 1.3, xp: 32, col: ['#8aafbf', '#58758a', '#324658'] },
    wisp: { name: 'Cinder Wisp', scale: .95, top: 66, col: ['#fff4b8', '#ee6a1c', '#b8331f'] },
    spider: { name: 'Magma Spider', scale: 1.05, top: 66, col: ['#7d6f80', '#3d3544', '#27222d'] },
    wraith: { name: 'Ash Wraith', scale: 1, top: 88, col: ['#746b8e', '#383250', '#15121d'] },
    golem: { name: 'Basalt Golem', scale: 1.2, top: 86, col: ['#9a939a', '#544f58', '#24212a'] },
    cinderlord: { name: 'Cinderlord', elite: true, scale: 1.55, top: 90, col: ['#ffe095', '#e96d25', '#392c32'] },
    oldtusker: { name: 'Old Tusker', elite: true, scale: 1.55, top: 90, col: ['#8a6548', '#44291e', '#120a08'] },
    tidecrusher: { name: 'Tidecrusher', elite: true, scale: 1.55, top: 90, col: ['#5cae94', '#e08a3a', '#0c2422'] },
    orchardqueen: { name: 'The Orchard Queen', elite: true, scale: 1.55, top: 90, col: ['#f8d040', '#322c40', '#0c0a12'] },
    slagmaw: { name: 'Slagmaw', elite: true, scale: 1.6, top: 90, col: ['#e0702a', '#3a2a2a', '#120a0a'] },
    ashwing: { name: 'Ashwing', elite: true, scale: 1.6, top: 90, col: ['#8a8078', '#3a2c2c', '#0c0a0a'] },
    hoarhorn: { name: 'Hoarhorn', elite: true, scale: 1.6, top: 90, col: ['#d8e4ee', '#6a7a8a', '#141a22'] },
    whitewail: { name: 'Whitewail', elite: true, scale: 1.6, top: 90, col: ['#eef6fc', '#8aa8c8', '#10161e'] },
    shardback: { name: 'Shardback', elite: true, scale: 1.6, top: 90, col: ['#7ac8ee', '#2a5a8a', '#0c1822'] },
    bellowmaw: { name: 'Bellowmaw', elite: true, scale: 1.6, top: 90, col: ['#a8c860', '#4a5a2a', '#10140a'] },
    rustmarshal: { name: 'Rustmarshal', elite: true, scale: 1.6, top: 90, col: ['#b86a3a', '#4a4a52', '#12100e'] },
    hangedking: { name: 'The Hanged King', elite: true, scale: 1.7, top: 96, col: ['#b8a8c8', '#3a3048', '#100c16'] },
    skoll: { name: 'Sköll, the Gale-Alpha', elite: true, scale: 1.7, top: 90, col: ['#e4f0ff', '#506a98', '#141a2c'] },
    shardking: { name: 'The Shard-King', elite: true, scale: 1.8, top: 96, col: ['#bfe9ff', '#7a68d8', '#161a38'] },
    heimdallr: { name: "Heimdall's Shade", elite: true, scale: 1.7, top: 96, col: ['#cfd8f0', '#4a5a88', '#10142a'] },
    cometmaw: { name: 'Cometmaw', elite: true, scale: 1.8, top: 90, col: ['#bfeaff', '#4a8ab8', '#0c1a30'] },
    eclipsequeen: { name: 'Eclipse Queen', elite: true, scale: 1.4, top: 110, col: ['#d8b8f0', '#5a3a78', '#100a1c'] },
    orbitwarden: { name: 'Orbit Warden', elite: true, scale: 1.5, top: 120, col: ['#ffe2a0', '#8a7a58', '#1a1810'] },
    mainspringwyrm: { name: 'Mainspring Wyrm', elite: true, scale: 1.4, top: 100, col: ['#e8c98a', '#8a6a3a', '#1c1710'] },
    shatterhorn: { name: 'Shatterhorn', elite: true, scale: 1.5, top: 100, col: ['#f6c8e0', '#b8789c', '#2a1028'] },
    whorlshell: { name: 'Whorlshell', elite: true, scale: 1.5, top: 100, col: ['#f2b8e8', '#a86ac0', '#2a1438'] },
    rootcentipede: { name: 'Hollowroot Centipede', elite: true, scale: 1.2, top: 100, col: ['#c8e68a', '#5a7a2a', '#10200a'] },
    avalanchebear: { name: 'Avalanche Bear', elite: true, scale: 1.3, top: 100, col: ['#cfe0f2', '#46566e', '#0a0f18'] },
    harrowox: { name: 'Harrow Ox', elite: true, scale: 1.5, top: 100, col: ['#b8a07a', '#5a4630', '#14100a'] },
    equinoxstag: { name: 'Equinox Stag', elite: true, scale: 1.35, top: 100, col: ['#d49a52', '#5a3820', '#24140a'] },
    cobaltbasilisk: { name: 'Cobalt Basilisk', elite: true, scale: 1.5, top: 100, col: ['#9ad0f0', '#2a5a9a', '#0a1830'] },
    lanternqueen: { name: 'Lantern Queen', elite: true, scale: 1.35, top: 100, col: ['#f6e27a', '#c98a2a', '#2a1a08'] },
    barkcolossus: { name: 'Heartbark Colossus', elite: true, scale: 1.5, top: 100, col: ['#b6965f', '#5f4a2e', '#1e1a10'] },
    ambergolem: { name: 'Amber Sap Golem', elite: true, scale: 1.5, top: 100, col: ['#f2b445', '#b06a1a', '#2e1608'] },
    lamphermit: { name: 'Lamphouse Hermit', elite: true, scale: 1.8, top: 110, col: ['#c8e6f2', '#5a7a92', '#10202c'] },
    stormtusk: { name: 'Stormtusk', elite: true, scale: 2.4, top: 100, col: ['#e4f4ff', '#46627a', '#0c1822'] },
    crab: { name: 'Rime Crab', scale: 1.1, top: 53, col: ['#d8f2ff', '#6fb3dc', '#2d5f8a'] },
    wolf: { name: 'Frostfang Wolf', scale: 1.1, top: 67, col: ['#f2f6fa', '#9fb4c8', '#4a5d74'] },
    yeti: { name: 'Glacier Yeti', scale: 1.2, top: 85, col: ['#f4f8fc', '#b9cbdc', '#5e7690'] },
    wyrm: { name: 'Rime Wyrm', scale: 1.2, top: 88, col: ['#e4fbff', '#6bc6e8', '#256496'] },
    toad: { name: 'Fen Toad', scale: 1.2, top: 46, col: ['#c3e86b', '#62952f', '#27401a'] },
    croc: { name: 'Mire Crocodile', scale: 1.25, top: 32, col: ['#b3c76a', '#5b7433', '#26331f'] },
    knight: { name: 'Drowned Knight', scale: 1.15, top: 87, col: ['#cde8d4', '#6a8d7a', '#2d403c'] },
    hydra: { name: 'Mire Hydra', scale: 1.3, top: 70, col: ['#b0d6a0', '#4b7a74', '#233040'] },
    bloomwarden:{name:'The Bloomwarden',elite:true,scale:1.7,top:88,col:['#ef829d','#509274','#513448']},
    briarheart:{name:'The Briarheart',elite:true,scale:1.7,top:88,col:['#e8c967','#60904e','#65425d']},
    starrocketeer:{name:'The Starfire Rocketeer',elite:true,scale:1.7,top:88,col:['#e8c967','#60904e','#65425d']},
    birchcrown:{name:'The Birchcrown Guardian',elite:true,scale:1.7,top:88,col:['#ef829d','#509274','#513448']},
    grinch:{name:'The Grinch',elite:true,scale:1.7,top:88,col:['#badb73','#cf5d5b','#234937']},
    hollow_rider:{name:'The Hollow Rider',elite:true,scale:1.8,top:88,col:['#ffbd62','#40354f','#151421']},
    gloomroot: { name: 'Gloomroot Colossus', elite: true, scale: 1.8, top: 85, col: ['#8affd8', '#57412a', '#12100c'] },
    thrall: { elite: true, name: 'Vault Thrall', scale: .95, top: 72, col: ['#d8d2bc', '#8a8470', '#2c2a34'] },
    archer: { elite: true, name: 'Bone Archer', scale: .95, top: 76, col: ['#e6dfc4', '#9a9278', '#35303c'] },
    acolyte: { elite: true, name: 'Hollow Acolyte', scale: .95, top: 79, col: ['#c9a8ff', '#6a3fb0', '#1f1236'] },
    gatewarden: { name: 'Hrolf Bonegate', elite: true, boss: true, scale: 1.35, top: 84, col: ['#e2dcc6', '#7a8aa4', '#2a2c3c'] },
    choir: { name: 'Valka, the Hollow Choir', elite: true, boss: true, scale: 1.35, top: 87, col: ['#bdeaff', '#4a78c0', '#161c3a'] },
    colossus: { name: 'Ironwake, the Vault Colossus', elite: true, boss: true, scale: 1.4, top: 89, col: ['#9fe8ff', '#5a6074', '#20222e'] },
    hollowking: { name: 'Haldor, the Hollow King', elite: true, boss: true, scale: 1.4, top: 85, col: ['#c8ffc0', '#4a6a52', '#101a14'] },
    boar: { name: 'Rotfang Boar', scale: 1.3, top: 53, col: ['#b8977a', '#6f5340', '#33261d'] },
    crow: { name: 'Gallowcrow', scale: 1.15, top: 64, col: ['#9a84d6', '#444768', '#0d0c14'] },
    troll: { name: 'Mosshide Troll', scale: 1.5, top: 77, col: ['#98b48a', '#48634e', '#1c2620'] },
    weaver: { name: 'Wyrdweaver', scale: 1.2, top: 74, col: ['#ffd25a', '#5a41a0', '#150f28'] },
    ram: { name: 'Stormram', scale: 1.35, top: 49, col: ['#b8f0ff', '#68799b', '#252c3d'] },
    oakhorn: { name: 'Oakhorn', elite: true, scale: 1.7, top: 77, col: ['#e87a1e', '#975a34', '#2a1810'] },
    hrungnir: { name: 'Hrungnir', elite: true, scale: 1.9, top: 75, col: ['#b8f0ff', '#4a5676', '#1b2030'] },
    galehound: { name: 'Galehound', scale: 1.3, top: 58, col: ['#e4f0ff', '#7088b0', '#2a3550'] },
    prismgolem: { name: 'Prism Golem', scale: 1.6, top: 78, col: ['#d4e0fa', '#7a80c8', '#2a2a5e'] },
    skyray: { name: 'Skyray', scale: 1.55, top: 62, col: ['#8ea6dc', '#3e4c82', '#161c34'] },
    einherjar: { name: 'Hollow Einherjar', scale: 1.3, top: 66, col: ['#a8f0ff', '#6a7486', '#1a1e26'] },
    thunderroc: { name: 'Thunderroc', scale: 1.6, top: 81, col: ['#f6faff', '#a86e34', '#26304c'] },
    draugr: { name: 'Drowned Draugr', scale: 1.4, top: 62, col: ['#9ac8c0', '#456a70', '#14242e'] },
    angler: { name: 'Lantern Angler', scale: 1.3, top: 60, col: ['#9ffff0', '#2f5a78', '#0c1c2e'] },
    moray: { name: 'Gnashing Moray', scale: 1.55, top: 51, col: ['#d8e888', '#5a7a3a', '#1c2a16'] },
    siren: { name: 'Siren', scale: 1.25, top: 73, col: ['#ffb0f0', '#7a4aa0', '#1e1230'] },
    shellback: { name: 'Shellback', scale: 1.95, top: 57, col: ['#b8d8a0', '#4a6a54', '#16241c'] },
    kraken: { name: 'The Kraken', elite: true, scale: 2.5, top: 69, col: ['#c8a0f0', '#5a3a8a', '#150c28'] },
    hvitserk: { name: 'Hvitserk the Drowned', elite: true, scale: 1.8, top: 69, col: ['#8cb4c0', '#1c2c4a', '#0c1426'] },
    ghostmaw: { name: 'Ghostmaw', elite: true, scale: 2.2, top: 51, col: ['#ecf8fc', '#8099a8', '#26323c'] },
    voidmoth: { name: 'Void Moth', scale: 1.25, top: 55, col: ['#c7a8ff', '#5e43a6', '#120d2e'] },
    crystalwyrm: { name: 'Crystalwyrm', scale: 1.45, top: 58, col: ['#6de8ff', '#167caa', '#071b2c'] },
    orbitbeetle: { name: 'Orbit Beetle', scale: 1.55, top: 61, col: ['#f4a43a', '#9b4e20', '#24120a'] },
    eclipsedryad: { name: 'Eclipse Dryad', scale: 1.5, top: 66, col: ['#9ed17a', '#37694d', '#101c18'] },
    meteorgolem: { name: 'Meteor Golem', scale: 1.95, top: 72, col: ['#b39bd1', '#554c70', '#17131f'] },
    miragejackal: { name: 'Mirage Jackal', scale: 1.35, top: 74, col: ['#e7b990','#8c5fa0','#332744'] },
    shardscarab: { name: 'Shard Scarab', scale: 1.55, top: 62, col: ['#99e6dc','#377b8b','#192c3b'] },
    glassharrier: { name: 'Glass Harrier', scale: 1.4, top: 70, col: ['#d5c5ff','#8771bf','#30254d'] },
    prismsentinel: { name: 'Prism Sentinel', scale: 1.85, top: 82, col: ['#d5e9ed','#778ba6','#30344e'] },
    mirrorqueen: { name: 'The Mirror Queen', elite: true, scale: 2.0, top: 85, col: ['#e7b8ff','#814c9d','#2a173f'] },
    sunshard: { name: 'The Sunshard', elite: true, scale: 2.4, top: 87, col: ['#ffd58a','#c0724c','#402828'] },
    bronzemantis: { name: 'Bronze Mantis', scale: 1.45, top: 69, col: ['#c8a66b','#846548','#2b252a'] },
    gearling: { name: 'Gearling', scale: 1.35, top: 64, col: ['#9bc2be','#587886','#202739'] },
    orbitseer: { name: 'Orbit Seer', scale: 1.45, top: 72, col: ['#a3dce4','#53708d','#202c46'] },
    chronoguard: { name: 'Chronoguard', scale: 1.95, top: 84, col: ['#b4a7ba','#665d77','#272536'] },
    pendulummatron: { name: 'The Pendulum Matron', elite: true, scale: 2.15, top: 88, col: ['#e1b5a9','#89617f','#2f213b'] },
    epochengine: { name: 'The Epoch Engine', elite: true, scale: 2.6, top: 90, col: ['#dab47d','#86634f','#282033'] },
    glowcapgrazer: { name: 'Glowcap Grazer', scale: 1.45, top: 69, col: ['#bbffae','#638c71','#203333'] },
    silkwing: { name: 'Silkwing', scale: 1.35, top: 70, col: ['#c7f8ee','#768f9a','#263342'] },
    rootlurker: { name: 'Rootlurker', scale: 1.8, top: 82, col: ['#c9ae83','#705e56','#292c36'] },
    lanternwraith: { name: 'Lantern Wraith', scale: 1.5, top: 80, col: ['#b8ffa5','#66618a','#272d46'] },
    mireheart: { name: 'The Mireheart', elite: true, scale: 2.25, top: 89, col: ['#efb9ba','#536b57','#2b3430'] },
    silverwidow: { name: 'The Silver Widow', elite: true, scale: 2.1, top: 84, col: ['#e9b9ff','#77758d','#2d2d43'] },
    nightbloom: { name: 'The Nightbloom', elite: true, scale: 2.65, top: 91, col: ['#eafca1','#a878a3','#252b43'] },
    dew_moth: { name: 'Dew Moth', scale: 1.45, top: 72, col: ['#a8d5cf','#8276b5','#15263b'] },
    lumen_eel: { name: 'Lumen Eel', scale: 1.55, top: 76, col: ['#9af2d7','#367d91','#15263b'] },
    rootbell: { name: 'Rootbell', scale: 1.75, top: 83, col: ['#f8e8ad','#a8d5cf','#15263b'] },
    tideglass_heron: { name: 'The Tideglass Heron', elite: true, boss: true, scale: 1.9, top: 92, col: ['#a8d5cf','#367d91','#15263b'] },
    hourpetal_stag: { name: 'The Hourpetal Stag', elite: true, boss: true, scale: 2.0, top: 94, col: ['#f8e8ad','#8276b5','#15263b'] },
    moonskein_weaver: { name: 'The Moonskein Weaver', elite: true, boss: true, scale: 2.1, top: 96, col: ['#f0a6be','#8276b5','#15263b'] },
    moonwell_echo: { name: 'The Moonwell Echo', elite: true, boss: true, scale: 2.0, top: 91, col: ['#91f6e2','#7796ae','#1c2141'] },
    saltclaw: { name: 'Saltclaw', scale: 1.5, top: 66, col: ['#d5e6d6','#77aeb3','#15252f'] },
    stormgull: { name: 'Stormgull', scale: 1.45, top: 86, col: ['#f2f1db','#adc8cc','#1c2940'] },
    glassray: { name: 'Glassray', scale: 1.6, top: 73, col: ['#b7eee5','#5fa6b5','#17263d'] },
    breakersentinel: { name: 'Breaker Sentinel', scale: 1.9, top: 91, col: ['#d3d3c4','#8298a0','#192431'] },
    maelstromheart: { name: 'The Maelstrom Heart', elite: true, scale: 2.7, top: 94, col: ['#f3efff','#697fa5','#171b38'] },
    meadowhare: { name: 'Meadow Hare', scale: 1.15, top: 74, col: ['#eed4a1','#c99b69','#342e33'] },
    sunbacksnail: { name: 'Sunback Snail', scale: 1.15, top: 73, col: ['#f2ebbd','#a0b579','#333442'] },
    brushfox: { name: 'Brush Fox', scale: 1.3, top: 73, col: ['#fff0c8','#d57b49','#3d3035'] },
    spadebadger: { name: 'Spadeclaw Badger', scale: 1.4, top: 77, col: ['#e7e1c8','#969b8b','#2d3440'] },
    honeyjaw: { name: 'Old Honeyjaw', elite: true, scale: 1.55, top: 91, col: ['#ffe497','#926c45','#2e2730'] },
    wickerwarden: { name: 'The Wicker Warden', elite: true, scale: 1.7, top: 92, col: ['#fce3a2','#a98454','#312f35'] },
    ribbongecko: { name: 'Ribbon Gecko', scale: 1.15, top: 76, col: ['#31c7bd','#237d9b','#263850'] },
    balloonbeetle: { name: 'Balloon Beetle', scale: 1.25, top: 87, col: ['#e7a2f3','#b277db','#3d3158'] },
    paintedmacaw: { name: 'Painted Macaw', scale: 1.2, top: 88, col: ['#f3d75d','#52bbdf','#303453'] },
    jesterling: { name: 'Jesterling', scale: 1.2, top: 83, col: ['#f4bf78','#d36ab3','#423052'] },
    paradegryphon: { name: 'The Parade Gryphon', elite: true, scale: 1.65, top: 93, col: ['#f7bb72','#bc7cba','#383548'] },
    maskcolossus: { name: 'The Masquerade Colossus', elite: true, scale: 1.65, top: 94, col: ['#f5d48a','#ae94dc','#34324d'] },
    orchidmantis: { name: 'Orchid Mantis', scale: 1.3, top: 91, col: ['#d5ef83','#80c76c','#263d39'] },
    canopyglider: { name: 'Canopy Glider', scale: 1.15, top: 91, col: ['#c9e5a4','#59c0b5','#263d55'] },
    poolcaiman: { name: 'Blackwater Caiman', scale: 1.2, top: 79, col: ['#b9d5a1','#6ea58c','#283f37'] },
    drumgorilla: { name: 'Drum Gorilla', scale: 1.35, top: 92, col: ['#c69a70','#9d6e5d','#3b3540'] },
    jadeanaconda: { name: 'The Jade Anaconda', elite: true, scale: 1.5, top: 94, col: ['#a9e3a6','#4dc098','#253c40'] },
    crownjaguar: { name: 'The Crown Jaguar', elite: true, scale: 1.75, top: 94, col: ['#f1ce73','#ce9852','#343d39'] },
    sapbeetle: { name: 'Sap Beetle', scale: 1.2, top: 91, col: ['#e3ae59','#a6713c','#302f36'] },
    lanternhornet: { name: 'Lantern Hornet', scale: 1.15, top: 91, col: ['#d7cf74','#7da869','#283947'] },
    mosslemur: { name: 'Moss Lemur', scale: 1.2, top: 91, col: ['#c8d68a','#82a872','#263f3b'] },
    barkmimic: { name: 'Bark Mimic', scale: 1.25, top: 93, col: ['#c5a479','#8b7758','#253b40'] },
    sandhopper: { name: 'Sandhopper', scale: 1.8, top: 91, col: ['#edca82','#ca9958','#514039'] },
    dunefennec: { name: 'Dune Fennec', scale: 1.8, top: 91, col: ['#f4d5a3','#d6a278','#493c3b'] },
    glassscorpion: { name: 'Glass Scorpion', scale: 1.85, top: 91, col: ['#c7e7df','#71bed0','#263f52'] },
    sunvulture: { name: 'Sun Vulture', scale: 1.85, top: 91, col: ['#ecd5a1','#c69b76','#4a3947'] },
    dunecolossus: { name: 'The Dune Colossus', elite: true, scale: 3.0, top: 94, col: ['#ecd1a0','#d2a274','#55434d'] },
    mirageroc: { name: 'The Mirage Roc', elite: true, scale: 3.25, top: 94, col: ['#e9dfbb','#8dc3c6','#30485b'] },
    snowhare: { name: 'Snow Hare', scale: 1.3, top: 91, col: ['#f0f8ed','#c8dce4','#33465e'] },
    iceotter: { name: 'Ice Otter', scale: 1.35, top: 91, col: ['#c9ecf0','#86b3c5','#263d57'] },
    frostheron: { name: 'Frost Heron', scale: 1.2, top: 91, col: ['#f5faf5','#b4d7e0','#31435d'] },
    glaciercrab: { name: 'Glacier Crab', scale: 1.25, top: 91, col: ['#b7e6ec','#66b4d0','#213b60'] },
    bellmammoth: { name: 'The Bell Mammoth', elite: true, scale: 1.8, top: 94, col: ['#e7efeb','#afc8d5','#34445f'] },
    auroramanta: { name: 'The Aurora Manta', elite: true, scale: 1.8, top: 94, col: ['#acf1cf','#68bcb8','#243c61'] },
    crevasseleviathan: { name: 'The Crevasse Leviathan', elite: true, scale: 1.9, top: 94, col: ['#8dd2dc','#498eb2','#132d55'] },
    screeferret: { name: 'Scree Ferret', scale: 1.2, top: 91, col: ['#d2c0a0','#9d8c73','#312d3d'] },
    stoneibex: { name: 'Stone Ibex', scale: 1.3, top: 91, col: ['#dbcaa5','#978d75','#2c3339'] },
    slateraven: { name: 'Slate Raven', scale: 1.25, top: 91, col: ['#a8adbb','#657488','#1e2936'] },
    ridgeadder: { name: 'Ridge Adder', scale: 1.25, top: 91, col: ['#d0bd80','#8ca085','#2b3034'] },
    cairnbehemoth: { name: 'The Cairn Behemoth', elite: true, scale: 1.7, top: 94, col: ['#b8aa8d','#828178','#292c36'] },
    whitebarktitan: { name: 'The Whitebark Titan', elite: true, scale: 1.75, top: 94, col: ['#e5dfc8','#aaa79a','#32343a'] },
    stormcondor: { name: 'The Storm Condor', elite: true, scale: 1.65, top: 94, col: ['#c8c4af','#7b8b8c','#232c43'] },
  };
  for (const [kind,name,col,elite] of [
    ['brooknewt','Brook Newt','#7ac6ae'],['sundarter','Sun Darter','#f6ce60'],['acornmimic','Acorn Mimic','#c17b48'],['snowstoat','Snow Stoat','#d6f3f6'],
    ['bloomtortoise','Bloom Tortoise','#9bd579',true],['petalchimera','Petal Chimera','#ec91c2',true],['rainseraph','Rain Seraph','#8dd9dc',true],
    ['glasslion','Glass Lion','#ffc06d',true],['sunwheel','Sunwheel','#ffe67d',true],['firephoenix','Fire Phoenix','#f18c58',true],
    ['lanternowl','Lantern Owl','#e5a76e',true],['harvestreaper','Harvest Reaper','#ac6c4b',true],['ambermantis','Amber Mantis','#f2b861',true],
    ['rimesaber','Rime Saber','#a4d9ed',true],['snowgiant','Snow Giant','#d8eff7',true],['longnightwyrm','Longnight Wyrm','#9abbd9',true]
  ]) SLIME[kind]={name,elite,scale:{brooknewt:1.1,sundarter:1.05,acornmimic:1.05,snowstoat:.95,bloomtortoise:1.8,petalchimera:1.85,rainseraph:1.7,glasslion:1.45,sunwheel:1.8,firephoenix:1.7,lanternowl:1.75,harvestreaper:1.7,ambermantis:1.65,rimesaber:1.5,snowgiant:1.65,longnightwyrm:1.4}[kind],top:91,col:[col,col,'#2b424b']};
  const CATHEDRAL_KINDS = CATHEDRAL_ENEMIES.map(e => e.kind);
  for (const e of CATHEDRAL_ENEMIES) SLIME[e.kind] = { name:e.name, elite:e.elite !== false, boss:e.boss, scale:e.kind.startsWith('cf_') ? (e.add ? 1.25 : e.raidPack ? 1.95 : e.kind === 'cf_eldmarr' ? 3.2 : 2.6) : e.kind.startsWith('null_') ? (e.boss ? 2.6 : 1.9) : e.stats[3] * .72, top:82, col:[e.color,e.color,'#152431'] };
  if (window.Locale?.language === 'sv') for (const d of Object.values(SLIME)) d.name = Locale.translate(d.name); // nameplates, log lines and the boss bar read these
  const MEADOW_ELITES = ['oldtusker', 'tidecrusher', 'orchardqueen'];
  const CRAGS_ELITES = ['slagmaw', 'ashwing'], RIME_ELITES = ['hoarhorn', 'whitewail', 'shardback'], FEN_ELITES = ['bellowmaw', 'rustmarshal'], WYRD_ELITES = ['hangedking'], BIFROST_ELITES = ['skoll', 'shardking', 'heimdallr'], ASTRAL_ELITES = ['cometmaw', 'eclipsequeen', 'orbitwarden'], ORRERY_ELITES = ['mainspringwyrm'], PRISM_ELITES = ['shatterhorn'], STORM_ELITES = ['lamphermit', 'stormtusk'], RIBBON_ELITES = ['whorlshell'], TANGLE_ELITES = ['rootcentipede'], LAPIS_ELITES = ['cobaltbasilisk'], VEYR_ELITES = ['lanternqueen', 'barkcolossus', 'ambergolem'], CAIRN_ELITES = ['avalanchebear'], SUNWARD_ELITES = ['harrowox'], YEAR_ELITES = ['equinoxstag'];
  const CRAG_KINDS = ['wisp', 'spider', 'wraith', 'golem', 'cinderlord'], RIME_KINDS = ['crab', 'wolf', 'yeti', 'wyrm'], FEN_KINDS = ['toad', 'croc', 'knight', 'hydra', 'gloomroot'];
  const WYRD_KINDS = ['boar', 'crow', 'troll', 'weaver', 'ram', 'oakhorn', 'hrungnir'], SKY_KINDS = ['galehound', 'prismgolem', 'skyray', 'einherjar', 'thunderroc'], DEEP_KINDS = ['draugr', 'angler', 'moray', 'siren', 'shellback', 'kraken', 'hvitserk', 'ghostmaw'], ASTRAL_KINDS = ['voidmoth', 'crystalwyrm', 'orbitbeetle', 'eclipsedryad', 'meteorgolem'], PRISM_KINDS = ['miragejackal','shardscarab','glassharrier','prismsentinel','mirrorqueen','sunshard'], ORRERY_KINDS = ['bronzemantis','gearling','orbitseer','chronoguard','pendulummatron','epochengine'];
  const MOONSPORE_KINDS = ['glowcapgrazer','silkwing','rootlurker','lanternwraith','mireheart','silverwidow','nightbloom'];
  const STORMGLASS_KINDS = ['saltclaw','stormgull','glassray','breakersentinel','maelstromheart'];
  const SUNWARD_KINDS = ['meadowhare','sunbacksnail','brushfox','spadebadger','honeyjaw','wickerwarden'];
  const RIBBONWILD_KINDS = ['ribbongecko','balloonbeetle','paintedmacaw','jesterling','paradegryphon','maskcolossus'];
  const TANGLECROWN_KINDS = ['orchidmantis','canopyglider','poolcaiman','drumgorilla','jadeanaconda','crownjaguar'];
  const WORLDHEART_KINDS = ['sapbeetle','lanternhornet','mosslemur','barkmimic'];
  const LAPIS_KINDS = ['sandhopper','dunefennec','glassscorpion','sunvulture','dunecolossus','mirageroc'];
  const YEAR_KINDS = ['brooknewt','sundarter','acornmimic','snowstoat','bloomtortoise','petalchimera','rainseraph','glasslion','sunwheel','firephoenix','lanternowl','harvestreaper','ambermantis','rimesaber','snowgiant','longnightwyrm'];
  const CAIRN_KINDS = ['screeferret','stoneibex','slateraven','ridgeadder','cairnbehemoth','whitebarktitan','stormcondor'];
  const FROSTWAKE_KINDS = ['snowhare','iceotter','frostheron','glaciercrab','bellmammoth','auroramanta','crevasseleviathan'];
  // The old per-zone villager frames (PixelFlow era) stay in the bank manifests for history, but every person is drawn by NpcArt now: never load them.
  const OLD_VILLAGER_KINDS = new Set(['sun_miller','sun_keeper','sun_travel','ribbon_host','ribbon_keeper','ribbon_travel','tangle_warden','tangle_scholar','tangle_travel','heart_matriarch','heart_archivist','heart_oracle','heart_travel','lapis_keeper','lapis_cartographer','lapis_warden','lapis_seer','lapis_travel','frostwake_captain','frostwake_surveyor','frostwake_bellkeeper','frostwake_skywatcher','frostwake_ribkeeper','frostwake_travel','cairn_warden','cairn_surveyor','cairn_stonesinger','cairn_grovekeeper','cairn_windseer','cairn_travel',...['sp','su','au','wi'].flatMap(k=>['year_'+k+'_keeper','year_'+k+'_travel'])]);
  const withoutVillagers = meta => ({ ...meta, kinds: meta.kinds.filter(k => !OLD_VILLAGER_KINDS.has(k)) });
  const MOONWELL_KINDS = ['dew_moth','lumen_eel','rootbell','tideglass_heron','hourpetal_stag','moonskein_weaver'];
  if(SLIME.ember_firelord) SLIME.ember_firelord.scale=1.5;
  for (const e of CATHEDRAL_ENEMIES.filter(e => e.kind.startsWith('es_foe_'))) SLIME[e.kind].scale = e.artFrom === 'cf_eldmarr' ? 0.65 : 0.45;
  // The Chained Forge: the sharper drawings are about twice as tall as the old ones, so every kind draws below the old
  // 1.95 / 2.6 / 3.2 rule and keeps about its old size on screen. The Empty Seat shades that borrow Kettil's and Eldmarr's
  // atlases (0.45 and 0.65 above, were 1.1 and 1.65) follow the same ratio.
  for (const [kind, scale] of Object.entries({ cf_brute: 0.8, cf_crawler: 1.1, cf_caster: 1.3, cf_sentry: 0.9, cf_ingot: 0.65, cf_kettil: 1.05, cf_ysolt: 1.25, cf_hallgrim: 1.1, cf_sigrun: 1.1, cf_dagfinn: 1.1, cf_thorbjorg: 1.2, cf_ragnhild: 0.95, cf_orm: 1.1, cf_hildr: 1.2, cf_eldmarr: 1.35 })) SLIME[kind].scale = scale;
  // The Eye Below bosses draw below stats x .72: their sharper art keeps the Unblinking Eye on screen (owner).
  for (const [kind, scale] of Object.entries({ eye_lenswarden: 1.25, eye_undertide: 1.25, eye_unblinking: 1.35 })) SLIME[kind].scale = scale;
  // The Elder Hollow bosses too: the Heart of the Elder fits the view below the 2.02 its stats would give (owner).
  for (const [kind, scale] of Object.entries({ elder_gatekeeper: 1.25, elder_matron: 1.25, elder_heart: 1.5 })) SLIME[kind].scale = scale;
  // The Seed Vault's sharper art draws smaller than stats x .72 where it would leave the view (owner).
  for (const [kind, scale] of Object.entries({ seed_rootguard: 1, seed_warden: 1.2, seed_germinator: 1.2, seed_worldseed: 1.25, seed_treant: 1.05 })) SLIME[kind].scale = scale;
  // Temple of the Rain Crown: its sharper bosses and the Monsoon Guard draw below that rule too, so they fit the view (owner).
  for (const [kind, scale] of Object.entries({ rain_crown_guard: 1, rain_crown_gatekeeper: 1.35, rain_crown_sibyl: 1.2, rain_crown_sovereign: 1.3 })) SLIME[kind].scale = scale;
  // The Sunken Astrolabe too: its sharper art draws below stats x .72 so the Axis fits the view (owner). The Gearling keeps the rule.
  for (const [kind, scale] of Object.entries({ astro_starling: .95, astro_sentinel: 1.05, astro_warden: 1.2, astro_navigator: 1.3, astro_axis: 1.35 })) SLIME[kind].scale = scale;
  // The Blooming Labyrinth: its sharper art draws below stats x .72 so the Heart fits the view (owner).
  for (const [kind, scale] of Object.entries({ bloom_spore: .8, bloom_moth: .85, bloom_guard: 1.05, bloom_thornkeeper: 1.35, bloom_mirror: 1.25, bloom_heart: 1.35 })) SLIME[kind].scale = scale;
  // The Solar Crucible: its sharper art draws below stats x .72 so the Heart and the Cinder fit the view together (owner).
  for (const [kind, scale] of Object.entries({ solar_emberling: .85, solar_sunmoth: .95, solar_crucible_guard: 1.15, solar_ashwarden: 1.3, solar_heliomancer: 1.3, solar_heart: 1.4, solar_cinder: 1.35 })) SLIME[kind].scale = scale;
  // The Thunderheart Gate: its sharper bosses and the Slatebound Guard draw below that rule too, so they fit the view (owner).
  for (const [kind, scale] of Object.entries({ thunder_guard: 1, thunder_conductor: 1.35, thunder_bastion: 1.35, thunder_heart: 1.55 })) SLIME[kind].scale = scale;
  // The Black Hour Foundry: the sharper drawings are about twice as tall as the old ones, so every kind draws below the
  // null_ 1.9 / 2.6 rule and keeps about its old size on screen.
  for (const [kind, scale] of Object.entries({ null_hauler: 1.0, null_breaker: 1.0, null_coil: 0.9, null_bell: 1.3, null_conductor: 1.2, null_hour: 1.3 })) SLIME[kind].scale = scale;
  // The Amber Archive: its sharper art draws below stats x .72 so the Last Memory and the Curator fit the view (owner).
  for (const [kind, scale] of Object.entries({ amber_page: .8, amber_moth: .85, amber_sentinel: 1.1, amber_curator: 1.25, amber_chronicle: 1.6, amber_memory: 1.4, amber_cocoon: .95 })) SLIME[kind].scale = scale;
  // The Silent Solstice: its sharper art draws below stats x .72 so every kind fits the view (owner).
  for (const [kind, scale] of Object.entries({ solstice_flurry: 0.62, solstice_owl: 0.75, solstice_guard: 0.9, solstice_watcher: 1.15, solstice_harbinger: 1.15, solstice_heart: 1.35 })) SLIME[kind].scale = scale;
  // The Pavilion's bosses and Silkguard draw below stats x .72, so their sharper art stays on screen (owner).
  for (const [kind, scale] of Object.entries({ pavilion_silkguard: 1, pavilion_mirror: 1.25, pavilion_weaver: 1.25, pavilion_sovereign: 1.35 })) SLIME[kind].scale = scale;
  // The Lapis Erg enemies and the six festival bosses are drawn sharper and larger; these scales keep them near their old size on screen.
  for (const [kind, scale] of Object.entries({ sandhopper: 0.9, dunefennec: 1.2, glassscorpion: 1.2, sunvulture: 1.25, dunecolossus: 1.5, mirageroc: 1.4, cobaltbasilisk: 1.5, grinch: 0.95, bloomwarden: 0.9, hollow_rider: 1.0, starrocketeer: 0.95, birchcrown: 0.9, briarheart: 1.0 })) SLIME[kind].scale = scale;
  const VAULT_KINDS = ['thrall', 'archer', 'acolyte', 'gatewarden', 'choir', 'colossus', 'hollowking'], BOSS_KINDS = [...VAULT_KINDS.slice(3), 'tideglass_heron','hourpetal_stag','moonskein_weaver','moonwell_echo', ...CATHEDRAL_ENEMIES.filter(e => e.boss).map(e => e.kind)];
  // Grey at five levels below, green at equal level, yellow in between green and red (six above).
  const levelColor = (level, playerLevel = hero?.level || 1) => {
    const d = Math.max(-5, Math.min(6, (level ?? playerLevel) - playerLevel));
    const stops = [[-5, [160, 160, 160]], [0, [74, 214, 109]], [3, [255, 224, 102]], [6, [255, 107, 107]]];
    const end = stops.findIndex(([at]) => at >= d);
    if (!end) return '#a0a0a0';
    const [from, a] = stops[end - 1], [to, b] = stops[end], t = (d - from) / (to - from);
    return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };
  function newHero() {
    return { x: SPAWN.x, y: SPAWN.y, r: .3, hp: 120, maxHp: 120, level: 1, xp: 0, gold: 0, kills: 0, fx: 1, fy: 1, moving: false, walk: 0, atkT: 0, atkCd: 0, atkHit: false, hurtT: 0, lastHurt: -99, dead: false, ghost: false, corpse: null, deadT: 0, target: null, goal: null, vx: 0, vy: 0, roar: 0, dashT: 0, dashCd: 0, dashX: 0, dashY: 0, dashTrail: 0 };
  }
  let corpses = []; const corpseSprites = new Map();
  function reset() {
    pendingNpc = null; pendingChest = null; pendingGather = null; cityRoute = [];
    window.Quests?.reset(); window.WorldMap?.reset(); window.GatheringMap?.reset(); explored = [];
    hero = newHero(); drops = []; chests = []; signs = []; corpses = []; corpseSprites.clear(); floaters = []; parts = []; effects = []; bolts = []; marker = null; shake = 0; msg = null; hudT = 0; tAll = 0;
    touchDirection = [0, 0]; keys = new Set(); pointer = { down: false, x: 0, y: 0 };
    cam = { x: hero.x, y: hero.y };
    slimes = []; emitHud(true);
  }
  const hubs = () => [zdef.city, ...(zdef.camps || [])].filter(Boolean);
  const hubAt = (x, y) => hubs().find(c => x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1);
  const campNear = () => hubs().reduce((a, c) => !a || Math.hypot(hero.x - c.plaza.x, hero.y - c.plaza.y) < Math.hypot(hero.x - a.plaza.x, hero.y - a.plaza.y) ? c : a, null);
  const areaName = () => zone > 0 && !zdef.regions ? zdef.name : zdef.regionsFirst ? regionAt(hero.x, hero.y) ?? hubAt(hero.x, hero.y)?.name ?? zdef.name : hubAt(hero.x, hero.y)?.name ?? regionAt(hero.x, hero.y) ?? zdef.name;   // `regionsFirst`: a city whose districts are its regions (Heartwood)
  function emitHud(force) {
    // Server fight state selects the raid finale; proximity and a selected target do not.
    const raidFinalFight = !!zdef.raid && (window.BossMech?.fights || []).some(f =>
      slimes.some(s => s.id === f.boss && s.kind === zdef.final_boss && !s.dead));
    const ghost = !!(hero.dead && hero.ghost);
    const corpseDist = ghost && hero.corpse && hero.corpse.zone === zone ? Math.hypot(hero.x - hero.corpse.x, hero.y - hero.corpse.y) : null;
    const rival = !ghost ? remotePlayers.get(hero.pvpTargetId) : null;
    onHud({ hp: hero.hp, maxHp: hero.maxHp, class: hero.look?.class, resource: hero.resource, maxResource: hero.maxResource, resourceType: hero.resourceType, xp: hero.xp, xpNeed: hero.xpNeed || 100, maxLevel: !!hero.maxLevel, rested: hero.rested, festivalBuff:hero.festivalBuff, festivalDance:hero.festivalDance, resurrectionSickness: hero.resurrectionSickness || 0, ghost, corpseDist, corpseInRange: corpseDist !== null && corpseDist <= 15, level: hero.level, gold: hero.gold, kills: hero.kills, target: !ghost && !rival && !hero.target && npcTarget && npcTarget.zone === zone && City.npcs.includes(npcTarget.npc) ? { id: npcTarget.npc.id, npc: true, name: npcTarget.npc.name, role: npcTarget.npc.role, art: npcTarget.npc.art, level: npcLevel(npcTarget.npc) } : !ghost && rival && !rival.dead ? { id: rival.id, player: true, name: window.Achievements?.displayName(rival) || rival.look?.name || 'Player', level: rival.level, hp: rival.hp, maxHp: rival.maxHp } : !ghost && hero.target && !hero.target.dead ? { id: hero.target.id, kind: hero.target.kind, elite: !!hero.target.d.elite, name: hero.target.d.name, level: hero.target.level, hp: hero.target.hp, maxHp: hero.target.maxHp } : null, msg, area: areaName(), zone, camp: campNear()?.name, tagline: zdef.tagline, hub: hubAt(hero.x, hero.y)?.name ?? null, levels: zdef.levels, players: zdef.players, buffs: hero.buffs || [], stun: hero.stun || 0, daze: hero.daze || 0, root: hero.root || 0, wound: hero.wound || 0, woundLeft: hero.woundLeft || 0, sparkTravel:hero.sparkTravel, traveling: cityRoute.length > 0 && !pendingNpc, mounted:hero.mounted, mountOwned:hero.mountOwned, mount:hero.mount, inCombat:hero.inCombat, raidFinalFight }); }

  // ---------- coordinates ----------
  const camS = () => { const [x, y] = w2sRaw(cam.x, cam.y); return [Math.round(x), Math.round(y)]; };   // whole pixels: fractional offsets make big blits resample (slow)
  // The on-screen unit direction of a world direction: the ground is isometric, so a world step (fx, fy) is not drawn as (fx, fy).
  function projDir(fx, fy) { const [x, y] = w2sRaw(fx, fy), n = Math.hypot(x, y) || 1; return [x / n, y / n]; }
  function w2s(x, y, z = 0) { const [cx, cy] = camS(), [sx, sy] = w2sRaw(x, y); return [sx - cx + VW / 2 + Math.round(shakeX), sy - cy + VH / 2 + Math.round(shakeY) - z]; }
  function visibleCombatCue(x, y) {
    if (Math.hypot(x-hero.x,y-hero.y) >= 15) return false;
    const [sx,sy] = w2s(x,y);
    return sx >= -40 && sy >= -90 && sx <= VW+40 && sy <= VH+40;
  }
  function s2w(sx, sy) { const [cx, cy] = camS(), rx = sx - VW / 2 + cx, ry = sy - VH / 2 + cy; return [rx / TW + ry / TH, ry / TH - rx / TW]; }
  let shakeX = 0, shakeY = 0;
  function pointerWorld(e) { const r = cv.getBoundingClientRect(); return s2w((e.clientX - r.left) / r.width * VW, (e.clientY - r.top) / r.height * VH); }
  function rememberPointer(e) {
    pointer.clientX = e.clientX; pointer.clientY = e.clientY;
    [pointer.x, pointer.y] = pointerWorld(e);
  }

  // ---------- input ----------
  // Held keys are kept as codes; a code's direction is looked up in the key map each tick, so a rebind takes effect at once.
  let touchDirection = [0, 0];
  const DIRS = { moveUp: [0, -1], moveDown: [0, 1], moveLeft: [-1, 0], moveRight: [1, 0] };
  const heldDirection = code => Keys.actionsFor(code).map(a => DIRS[a]).find(Boolean);
  function onKeyDown(e) {
    if (e.defaultPrevented || !running || paused || hero.sparkTravel || !Online.connected || Keys.typing(e)) return;
    const code = Keys.codeOf(e);
    for (const [action, step] of [['minimapIn', 1], ['minimapOut', -1]]) if (Keys.is(e, action)) { e.preventDefault(); if (!e.repeat) Field.minimapZoom(step); return; }
    for (const action of ['interact', 'talk', 'mount', 'fish']) if (Keys.is(e, action) && !e.repeat) { e.preventDefault(); Field.action(action); return; }
    if (!e.ctrlKey && !e.altKey && !e.metaKey && heldDirection(code)) {
      pendingNpc = null; pendingGather = null; cityRoute = []; keys.add(code);
      if (autoAttackTarget === hero.pvpTargetId) autoAttackTarget = null;
      hero.target = null; hero.goal = null; npcTarget = null; emitHud(); e.preventDefault();
    }
    if (Keys.is(e, 'attack') && !(code === 'Space' && e.target?.tagName === 'BUTTON')) { e.preventDefault(); if (!e.repeat) Field.action('attack'); }
    if (Keys.is(e, 'dash') && isAssassin()) { e.preventDefault(); if (!e.repeat) Field.action('dash'); }
  }
  function onKeyUp(e) { keys.delete(Keys.codeOf(e)); }
  function pickSlime(mx, my, wx, wy) {
    let best = null, depth = -Infinity;
    for (const s of slimes) {
      if (s.dead) continue;
      const [sx, sy] = w2s(s.x, s.y), b = enemyHitbox(s), k = SLIME_K * s.d.scale;
      const left = s.dir < 0 ? -b.x1 : b.x0, right = s.dir < 0 ? -b.x0 : b.x1;
      if (mx < sx + left * k - 9 || mx > sx + right * k + 9 || my < sy + b.y0 * k - 9 || my > sy + b.y1 * k + 9) continue;
      if (s.x + s.y > depth) { best = s; depth = s.x + s.y; }
    }
    if (best) return best;
    let distance = 1.1;
    for (const s of slimes) { if (s.dead) continue; const d = Math.hypot(s.x - wx, s.y - wy) - s.r * .6; if (d < distance) { distance = d; best = s; } }
    return best;
  }
  function pickPortal(mx, my) {
    return zdef.portals.filter(p => (!p.gmOnly || hero?.gm) && (!p.after_clear || instanceCleared) && !p.seam && !p.vault)
      .map(p => { const [x,y] = w2s(p.x,p.y); return { p, x, y }; })
      .filter(({p,x,y}) => window.ExitPaths?.hit(ctx,p,ZONES,w2s,mx,my,zoom) || ((mx-x) / (62.2*Math.max(2.8,p.r)))**2 + ((my-y) / (31.1*Math.max(2.8,p.r)))**2 <= 1
        || (Math.abs(mx-x) < 55 && my > y-100 && my < y))
      .sort((a,b) => Math.hypot(mx-a.x,my-a.y)-Math.hypot(mx-b.x,my-b.y))[0]?.p;
  }
  function visitPortal(portal) {
    Field.clearInput(); hero.target = null; hero.pvpTargetId = null; hero.goal = null;
    cityRoute = routeTo(portal, true, hero, 1.65);
    const side = portal.walk || [0,0];
    const end = { x: clamp(portal.x + side[0]*.8, .7, MAP-.7), y: clamp(portal.y + side[1]*.8, .7, MAP-.7) };
    const last = cityRoute.at(-1) || hero;
    if (segmentFree(last, end, .3)) cityRoute.push(end);
    if (cityRoute.length) { routeTime = tAll; Online.send({type:'move', ...cityRoute[0]}); }
    marker = {x:portal.x,y:portal.y,t:0}; emitHud();
  }
  const SIGN_W = 28, SIGN_TOP = 70;   // the clickable body of a boss sign, in screen pixels
  const gatherOrigin = () => ({ x: hero.nx ?? hero.x, y: hero.ny ?? hero.y });
  const withinGatherReach = (point, target) =>
    Math.hypot(point.x - target.x, point.y - target.y) <= 2.3 && sightFree(point, target);

  function startGathering(target, source, list) {
    hero.target = null;
    hero.goal = null;
    hero.pvpTargetId = null;
    npcTarget = null;
    Field.stopMoving();
    emitHud();
    const origin = gatherOrigin();
    if (withinGatherReach(origin, target)) {
      source.start(target);
      return;
    }
    cityRoute = routeTo(target, true, origin, 2.15, point => withinGatherReach(point, target));
    if (!cityRoute.length) {
      Field.error('That gathering spot is out of reach.');
      return;
    }
    pendingGather = { id: target.id, source, list, until: tAll + Math.max(20, cityRoute.length * .6) };
    routeTime = tAll;
    Online.send({ type:'move', ...cityRoute[0] });
  }

  function followGathering() {
    const { id, source, list, until } = pendingGather;
    const target = source[list].find(entry => entry.id === id);
    if (hero.dead || !target) {
      Field.stopMoving();
    } else if (withinGatherReach(gatherOrigin(), target)) {
      Field.stopMoving();
      source.start(target);
    } else if (!cityRoute.length || tAll >= until) {
      Field.stopMoving();
      Field.error('That gathering spot is out of reach.');
    }
  }
  function onPointerDown(e) {
    window.WorldFeedback?.leave();
    const ghostWalking = !!(hero.dead && hero.ghost);
    if (!running || paused || !Online.connected || (hero.dead && !ghostWalking) || hero.sparkTravel) return;
    pendingNpc = null; pendingChest = null; pendingGather = null; cityRoute = [];
    const r = cv.getBoundingClientRect(), mx=(e.clientX-r.left)/r.width*VW, my=(e.clientY-r.top)/r.height*VH;
    if (!ghostWalking) {
      if (window.RaidKey?.click(mx,my,w2s)) return;
      const vein = window.Blacksmithing?.pick(mx,my,w2s);
      const flower = window.Alchemy?.hit(mx,my,w2s);
      if (flower) { startGathering(flower, window.Alchemy, 'patches'); return; }
      if (vein) { startGathering(vein, window.Blacksmithing, 'veins'); return; }
    }
    const npc = City.npcs.find(n => {
      if (ghostWalking && n.art !== 'spirit_guide') return false;
      if (!hero.dead && n.art === 'spirit_guide') return false;
      const [x,y]=w2s(n.x,n.y); return Math.abs(mx-x)<32 && my>y-City.nameplateTop(n) && my<y+12;
    });
    if (npc) { talkTo(npc); return; }
    if (!ghostWalking) {
      const sign = signs.find(n => { const [x,y]=w2s(n.x,n.y); return Math.abs(mx-x)<=SIGN_W && my>=y-SIGN_TOP && my<=y+10; });
      if (sign) { talkTo(sign); return; }
      const chest = chests.filter(c => c.expiresAt > tAll).sort((a,b) => b.x+b.y-a.x-a.y).find(c => { const [x,y]=w2s(c.x,c.y); return Math.abs(mx-x)<=27*CHEST_SCALE && my>=y-37*CHEST_SCALE && my<=y+7*CHEST_SCALE; });
      if (chest) { openChest(chest); return; }
    }
    const portal = pickPortal(mx, my); if (portal) { visitPortal(portal); return; }
    pointer.down = true; if (Number.isInteger(e.pointerId)) cv.setPointerCapture?.(e.pointerId);
    rememberPointer(e); const { x: wx, y: wy } = pointer;
    const s = ghostWalking ? null : pickSlime(mx, my, wx, wy);
    const rival = !ghostWalking && !s && window.Pvp?.available && [...remotePlayers.values()].filter(p => !p.dead).sort((a,b) => b.x+b.y-a.x-a.y).find(p => { const [x,y]=w2s(p.x,p.y); return Math.abs(mx-x)<34 && my>y-150 && my<y+12; });
    if (s) Field.targetEnemy(s.id);
    else if (rival) { pointer.down = false; Field.targetPlayer(rival.id, true); }
    else { autoAttackTarget = null; hero.pvpTargetId = null; hero.target = null; npcTarget = null; hero.goal = { x: wx, y: wy }; Online.send({ type: 'move', x: wx, y: wy }); marker = { x: clamp(wx, .8, MAP - .8), y: clamp(wy, .8, MAP - .8), t: 0 }; }
    emitHud();
  }
  // A boss sign is read with its own message; every townsperson is spoken to with `interact`.
  const askNpc = npc => Online.send(npc.sign ? {type:'sign_read',sign:npc.id} : {type:'interact',npc:npc.id});
  function talkTo(npc) {
    pendingGather = null;
    keys.clear(); pointer.down = false; hero.target = null; hero.pvpTargetId = null; hero.goal = null; cityRoute = [];
    npcTarget = npc.sign ? null : { npc, zone }; emitHud();
    if (Math.hypot(hero.x-npc.x,hero.y-npc.y) <= 2.5) askNpc(npc);
    else { cityRoute = routeTo(npc, true); pendingNpc = { npc, until: tAll + Math.max(20, cityRoute.length * .6) }; routeTime = 0; }
  }
  // Stop first, so the server's position settles inside its own reach, and ask again until the chest is gone: the
  // client may think it is in reach a moment before the server's copy of the hero is.
  // The walk ends 1.1 tiles from the chest on the hero's side, inside both the client's and the server's reach. The
  // first try is a straight walk (the server slides the hero along walls); a second try, after the first stalled,
  // follows the city route to the chest and then closes in.
  function chestRoute(chest, careful) {
    const route = careful ? routeTo(chest, true, hero, 1.75) : [], dx = hero.x - chest.x, dy = hero.y - chest.y, d = Math.hypot(dx, dy) || 1;
    route.push({ x: chest.x + dx / d * 1.1, y: chest.y + dy / d * 1.1 });
    return route;
  }
  function askForChest(chest) { Online.send({type:'stop'}); Online.send({type:'open_chest',id:chest.id}); }
  function openChest(chest) {
    pendingGather = null;
    keys.clear(); pointer.down = false; hero.target = null; hero.pvpTargetId = null; hero.goal = null; cityRoute = []; emitHud();
    if (Math.hypot(hero.x-chest.x,hero.y-chest.y) <= 1.95) { askForChest(chest); pendingChest = {id:chest.id, until:tAll+4, sentAt:tAll}; }
    else { cityRoute = chestRoute(chest, false); pendingChest = {id:chest.id, until:tAll+Math.max(20,cityRoute.length*.6)}; routeTime = 0; }
  }
  // A small grid route lets the travel button walk around real map obstacles.
  // Obstacles bucketed in 4-tile cells, rebuilt when the zone's objects change, so a route across a 160-tile city tests a handful of objects per step.
  let hashFor = null, hash = null;
  const nearObjects = (x, y) => {
    if (hashFor !== objects) {
      const H = 4, w = Math.ceil(MAP / H) + 1, cells = Array.from({ length: w * w }, () => []);
      for (const o of objects) {
        const hx = (o.width ? o.width / 2 : o.r) + 1, hy = (o.width ? o.depth / 2 : o.r) + 1;
        for (let cy = Math.max(0, Math.floor((o.y - hy) / H)); cy <= Math.min(w - 1, Math.floor((o.y + hy) / H)); cy++) for (let cx = Math.max(0, Math.floor((o.x - hx) / H)); cx <= Math.min(w - 1, Math.floor((o.x + hx) / H)); cx++) cells[cy * w + cx].push(o);
      }
      hash = { cells, w, H }; hashFor = objects;
    }
    const cx = Math.floor(x / hash.H), cy = Math.floor(y / hash.H);
    return cx >= 0 && cy >= 0 && cx < hash.w && cy < hash.w ? hash.cells[cy * hash.w + cx] : objects;
  };
  // Scenery lower than a person's chest: solid to walk into, but seen and shot over. Same list as world/low-objects.txt.
  const LOW_OBJECTS = new Set(['amber_seal', 'anemone', 'astralshrub', 'astro_seal', 'barrels', 'bench', 'blackpebble', 'bloom_seal', 'bones', 'bush', 'cairn_lichen_rock', 'cairn_pebble', 'cairn_stack', 'campfire', 'cf_rally', 'christmasGifts', 'clam', 'cloisterbed', 'cloudpuff', 'cogstone', 'coral', 'deeprock', 'elder_seed', 'epiphyte_garden', 'epoch_crown', 'ew_echo', 'ew_link', 'ew_slag', 'ew_vent', 'ew_warmstone', 'ew_well', 'eye_lens_pillar', 'eye_rune', 'festivalPumpkins', 'festival_bloom', 'flowers', 'frostwake_crevasse', 'frostwake_iceflower', 'frostwake_snowdrift', 'giant_fern', 'glassstone', 'glow_mushroom', 'glowmoss', 'hawthorn_bush', 'haystack', 'lapis_blue_flower', 'lapis_dunegrass', 'moonlily', 'moonmirror', 'moonstone', 'moonwell', 'mosaic_disc', 'nest', 'null_seal', 'orchid_cluster', 'pavilion_seal', 'rain_crown_glyph', 'reliccase', 'rock', 'root_bench', 'saltbrush', 'sarcophagus', 'seafoam', 'seed_glyph', 'skyrock', 'solar_seal', 'solsticeFlowers', 'solstice_seal', 'span_floating_shard', 'sporefern', 'starbloom', 'starstone', 'starwell', 'stone_bridge', 'stormreed', 'thunder_seal', 'timegrass', 'valentineRoses', 'vr_amber_bloom', 'vr_fernbank', 'wildflowers', 'year_bluebell', 'year_leafpile', 'year_snowdrift']);
  const sightFree = (a, b) => segmentFree(a, b, .05, true);
  // True when a body with `margin` clearance can walk the straight line a-b past every object; `sight` looks over low ones.
  function segmentFree(a, b, margin = .3, sight = false) {
    const steps = Math.max(1, Math.ceil(Math.hypot(a.x-b.x,a.y-b.y) / .1));
    for (let i=0;i<=steps;i++) {
      const x=a.x+(b.x-a.x)*i/steps, y=a.y+(b.y-a.y)*i/steps;
      if(nearObjects(x,y).some(o => !(sight && LOW_OBJECTS.has(o.kind)) && (o.width ? Math.abs(x-o.x)<o.width/2+margin-1e-6 && Math.abs(y-o.y)<o.depth/2+margin-1e-6 : Math.hypot(x-o.x,y-o.y)<o.r+margin-1e-6))) return false;
    }
    return true;
  }
  function routeTo(goal, approach = false, origin = hero, approachRange = 2, canReach = null) {
    const free = (x,y) => x>=1 && y>=1 && x<MAP-1 && y<MAP-1 && nearObjects(x,y).every(o => o.width ? Math.abs(x-o.x)>o.width/2+.55 || Math.abs(y-o.y)>o.depth/2+.55 : Math.hypot(x-o.x,y-o.y)>o.r+.55);
    // Loot can leave a player against a tree, with its rounded cell blocked.
    // Connect the real position to a nearby clear cell before searching the grid.
    const sources=[];
    for(let x=Math.floor(origin.x)-3;x<=Math.ceil(origin.x)+3;x++) for(let y=Math.floor(origin.y)-3;y<=Math.ceil(origin.y)+3;y++) {
      if(free(x,y) && segmentFree(origin,{x,y},canReach ? .45 : .3)) sources.push([x,y]);
    }
    sources.sort((a,b)=>Math.hypot(a[0]-origin.x,a[1]-origin.y)-Math.hypot(b[0]-origin.x,b[1]-origin.y));
    if(!sources.length)return [];
    const start=sources[0], key=([x,y])=>y*MAP+x;
    let end=[Math.round(goal.x),Math.round(goal.y)], alternatives;
    if(approach) {
      const candidates=[];
      for(let x=Math.floor(goal.x)-2;x<=Math.ceil(goal.x)+2;x++) for(let y=Math.floor(goal.y)-2;y<=Math.ceil(goal.y)+2;y++) {
        const distance=Math.hypot(x-goal.x,y-goal.y);
        if(distance<=approachRange && free(x,y) && (!canReach || canReach({x,y})))candidates.push({point:[x,y],score:distance+Math.hypot(x-origin.x,y-origin.y)*.1});
      }
      candidates.sort((a,b)=>a.score-b.score);if(!candidates.length)return [];end=candidates[0].point;
      if (canReach) alternatives = new Set(candidates.map(candidate => key(candidate.point)));
    }
    const queue=[start], prev=new Map([[key(start),null]]);
    for(let i=0;i<queue.length;i++) {
      const p=queue[i];
      if (alternatives ? alternatives.has(key(p)) : key(p)===key(end)) { end=p; break; }
      for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]) {const q=[p[0]+dx,p[1]+dy];if(free(...q)&&!prev.has(key(q))&&segmentFree({x:p[0],y:p[1]},{x:q[0],y:q[1]})){prev.set(key(q),p);queue.push(q);}}
    }
    if(!prev.has(key(end)))return [];
    const path=[];for(let p=end;p&&key(p)!==key(start);p=prev.get(key(p)))path.unshift({x:p[0],y:p[1]});
    if(Math.hypot(start[0]-origin.x,start[1]-origin.y)>.32)path.unshift({x:start[0],y:start[1]});
    return pullRoute(path, origin);
  }
  // The grid path has a waypoint on every tile. Keep only the ones a straight, clear walk cannot skip (the same .55 clearance
  // as the grid cells), so a long street is one move and the server is not told a new goal every 0.2 s.
  function pullRoute(path, origin) {
    const out=[];let anchor={x:origin.x,y:origin.y},i=0;
    while(i<path.length) {
      let far=i;
      for(let j=i+1;j<path.length&&j<=i+24;j++) { if(segmentFree(anchor,path[j],.55)) far=j; else break; }
      out.push(path[far]);anchor=path[far];i=far+1;
    }
    return out;
  }
  function onPointerMove(e) { window.WorldFeedback?.pointer(e); if (pointer.down) rememberPointer(e); else if (cv && running && !paused) { const r=cv.getBoundingClientRect(); const x=(e.clientX-r.left)/r.width*VW, y=(e.clientY-r.top)/r.height*VH; cv.style.cursor = pickPortal(x,y) || (!hero.dead && (window.Blacksmithing?.pick(x,y,w2s) || window.Alchemy?.hit(x,y,w2s))) ? 'pointer' : ''; } }
  function onPointerUp() { pointer.down = false; }

  // ---------- combat ----------
  function say(name, data) { onEvent(name, data); }
  // The top of whoever stands at (x, y), in screen px above their feet: a floating number starts there, so a boss gets its numbers
  // over its head and a slime over its own. `kindOf` narrows the monster search to the kind named by a hit event.
  function headAt(x, y, kindOf) {
    let best = null, bd = 1.6;
    for (const s of slimes) { if (s.dead || (kindOf && s.kind !== kindOf)) continue; const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = s; } }
    if (best) return Math.round((tallOf(best) ? tallOf(best)[1] * best.d.scale : enemySource(best) ? (best.d.top ?? (best.kind === 'big' ? 36 : best.kind === 'beetle' ? 40 : 28)) * SLIME_K * best.d.scale : 62 * best.d.scale) + 8);
    return Math.hypot(hero.x - x, hero.y - y) < 1.2 || [...remotePlayers.values()].some(r => Math.hypot(r.x - x, r.y - y) < 1.2) ? 118 : 60;
  }
  // Match the actor draw bounds before clamping a tall actor's number to the top edge.
  function numberAnchorVisible(x, y) {
    const [sx, sy] = w2s(x, y);
    return sx > -100 && sx < VW + 100 && sy > -160 && sy < VH + 160;
  }
  // kind: hit, crit, hurt, heal, miss, pickup, xp, banner (names and notices), level; `head` overrides the start height (px).
  function floater(x, y, text, color, big, kind = big ? 'level' : 'banner', head, category) {
    category ||= { hit: 'damage', crit: 'damage', hurt: 'incoming', heal: 'healing', miss: 'misses', pickup: 'loot', xp: 'xp', level: 'levels', banner: 'notices' }[kind] || 'notices';
    if (window.Prefs?.floatingText?.[category] === false || !numberAnchorVisible(x, y)) return;
    DamageNumbers.spawn(floaters, { x, y, text, color, kind, head: head ?? (['hit', 'crit', 'hurt', 'heal', 'miss'].includes(kind) ? headAt(x, y, kind === 'hit' || kind === 'crit' ? currentHitKind : null) : 60) });
  }
  let currentHitKind = null;
  function burst(x, y, z, n, col, spd = 3, grav = 9) { if (window.Prefs?.lowGraphics) n = Math.ceil(n / 4); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = (.3 + Math.random()) * spd; parts.push({ x, y, z, vx: Math.cos(a) * s * .5, vy: Math.sin(a) * s * .5, vz: 2 + Math.random() * 5, life: .5 + Math.random() * .5, t: 0, col: Array.isArray(col) ? col[Math.floor(Math.random() * col.length)] : col, size: 2 + Math.random() * 3, g: grav }); } }
  function keyboardDirection() {
    let [x, y] = touchDirection;
    for (const code of keys) { const d = heldDirection(code); if (d) { x += d[0]; y += d[1]; } }
    const wx = (x + y) / 2, wy = (y - x) / 2, n = Math.hypot(wx, wy) || 1;
    return [wx / n, wy / n];
  }
  // The aim direction: at the selected enemy, else toward the pointer, else the way the hero already faces.
  function aim() {
    let fx = hero.fx, fy = hero.fy;
    const point = remotePlayers.get(hero.pvpTargetId) || (hero.target && !hero.target.dead ? hero.target : pointer);
    if (point.x || point.y) { const dx = point.x - hero.x, dy = point.y - hero.y, n = Math.hypot(dx, dy); if (n > .3) { fx = dx / n; fy = dy / n; } }
    return [fx, fy];
  }
  function swing() { if (hero.pvpTargetId && remotePlayers.has(hero.pvpTargetId)) { Online.send({ type: 'pvp', command: { op: 'attack', id: hero.pvpTargetId } }); return; } const [fx, fy] = aim(); Online.send({ type: 'attack', fx, fy }); }
  // Learned skills: the server checks level, cooldown and life; the client only names the skill and its aim.
  function castSkill(def) {
    let [fx, fy] = aim();
    if (def.effect.effect === 'dash') { const [dx, dy] = keyboardDirection(); if (dx || dy) { fx = dx; fy = dy; } }
    Online.send({ type: 'skill', id: def.id, fx, fy });
  }
  // The living, awake monster closest to the hero within `range`; `visible` skips those behind a wall.
  function nearestEnemy(range = Infinity, visible = false) {
    const here = { x: hero.nx ?? hero.x, y: hero.ny ?? hero.y };
    let nearest = null, bestDistance = Infinity;
    for (const enemy of slimes) {
      if (enemy.dead || enemy.hp <= 0 || enemy.state === 'waiting') continue;
      const at = { x: enemy.nx ?? enemy.x, y: enemy.ny ?? enemy.y }, distance = Math.hypot(at.x - here.x, at.y - here.y);
      if (distance < bestDistance && distance <= range && (!visible || sightFree(here, at))) { nearest = enemy; bestDistance = distance; }
    }
    return nearest;
  }
  // A damaging ability used with nothing selected picks the nearest monster, so it aims there and autoattack follows.
  // A bolt flies 12 tiles. Moving players keep steering: movement would cancel the autoattack at once.
  const ACQUIRE_RANGE = 12, DAMAGE_EFFECTS = ['cone', 'nova', 'volley', 'strike', 'chain', 'meteor'];
  const dealsDamage = ({ effect, mult }) => effect === 'dash' ? mult > 0 : DAMAGE_EFFECTS.includes(effect);
  function acquireTarget() {
    if (hero.sparkTravel || (hero.target && !hero.target.dead) || remotePlayers.has(hero.pvpTargetId)
      || pointer?.down || keyboardDirection().some(Boolean)) return false;
    const enemy = nearestEnemy(ACQUIRE_RANGE, true);
    if (!enemy) return false;
    Field.clearInput(); marker = null;
    return Field.targetEnemy(enemy.id);
  }
  function shadowstep() { const [dx, dy] = keyboardDirection(); Online.send({ type: 'dash', dx, dy }); }
  const classSprite = look => (look.class === 'mage' ? MageSprite : look.class === 'assassin' ? AssassinSprite : look.class === 'priest' ? PriestSprite : look.class === 'hunter' ? HunterSprite : WarriorSprite).variant(look);
  let curSnapTime;                                                // the server clock of the snapshot being applied (ActorMotion measures velocity on it)
  function applyActor(actor, packet, snap = false) {
    const x = actor.x, y = actor.y, prevNx = actor.nx, prevNy = actor.ny;
    // Snapshot transitions drive one short cue per impact, for the victim and every observer.
    if (packet.stun !== undefined) {
      const wardBefore = mageWardActive(actor), wardAfter = mageWardActive(packet);
      if (snap) actor.stunHitAt = actor.wardHitAt = actor.wardBreakAt = -99;
      else {
        if ((packet.stun > 0 && (!(actor.stun > 0) || packet.stun > actor.stun + .15)) ||
          (packet.daze > 0 && (!(actor.daze > 0) || packet.daze > actor.daze + .15))) actor.stunHitAt = tAll;
        if (!packet.dead && wardBefore && (packet.hp < actor.hp ||
          (packet.absorb < actor.absorb && packet.absorbLeft > 0))) actor.wardHitAt = tAll;
        if (!packet.dead && ((wardBefore && !wardAfter) ||
          (actor.absorb > 0 && !(packet.absorb > 0)))) actor.wardBreakAt = tAll;
      }
    }
    Object.assign(actor, packet); actor.nx = packet.x; actor.ny = packet.y;
    if (!snap && Math.hypot(x - packet.x, y - packet.y) < 4) { actor.x = x; actor.y = y; }
    ActorMotion.track(actor, prevNx, prevNy, packet.x, packet.y, curSnapTime, performance.now() / 1000, snap);
  }
  function keepActorsSeparated() {
    const enemies = new Set(slimes);
    const actors = [hero, ...remotePlayers.values(), ...slimes].filter(actor => !actor.dead && !actor.sparkTravel);
    for (let i = 0; i < actors.length; i++) for (let j = i + 1; j < actors.length; j++) {
      const a = actors[i], b = actors[j];
      if (!enemies.has(a) && !enemies.has(b)) continue;
      const gap = enemies.has(a) && enemies.has(b) ? (a.r || .3) + (b.r || .3) : 1;
      if ((Math.floor(a.x) === Math.floor(b.x) && Math.floor(a.y) === Math.floor(b.y)) || Math.hypot(a.x - b.x, a.y - b.y) < gap - 1e-8) {
        // Interpolation can cross an occupied tile between otherwise valid snapshots.
        // Restore the complete authoritative positions together to preserve enemy spacing.
        for (const actor of actors) { actor.x = actor.nx; actor.y = actor.ny; }
        return;
      }
    }
  }
  // The server's world clock (seconds), as of the last snapshot plus the time since. Walking townspeople are placed from it.
  const clock = { t: 0, at: 0, ok: false };
  const serverNow = () => clock.ok ? clock.t + (performance.now() - clock.at) / 1000 : performance.now() / 1000;
  // Feedback for a selected target that the authoritative actor cannot approach or attack.
  // Combat remains server-owned; this only describes existing obstacle geometry, at snapshot rate.
  function autoAttackFeedback(own) {
    const target = hero.target;
    if (!running || paused || !Online.connected || !target || target.id !== autoAttackTarget || target.dead || own.dead || own.moving
        || own.atkCd > 0 || own.atkT > 0 || own.dashT > 0 || own.stun > 0 || own.frozen
        || own.sparkTravel || window.Cutscene?.active || keyboardDirection().some(Boolean)) {
      blockedAttack = null; return;
    }
    const now = performance.now();
    if (!blockedAttack || blockedAttack.target !== target.id || blockedAttack.zone !== zone) {
      blockedAttack = { target: target.id, zone, since: now, warned: -Infinity };
    }
    if (now - blockedAttack.since < 350) return;
    const at = { x: target.nx ?? target.x, y: target.ny ?? target.y };
    if (sightFree(own, at)) { blockedAttack = null; return; }
    if (now - blockedAttack.warned >= 2000) {
      Field.error('Out of line of sight.'); blockedAttack.warned = now;
    }
  }
  let enchantFields = [];
  function applySnapshot(packet, initial = false) {
    const own = packet.players.find(p => p.id === Online.id); if (!own) return;
    window.DayNight?.sync(packet.worldTime);
    const seasonChanged=window.Seasonal?.update(packet.seasons,own.seasonalClaims);
    window.Halloween?.sync(packet.halloween,own.seasonalRolls,packet.seasons);
    window.Christmas?.sync(packet.christmas,own.seasonalRolls,packet.seasons);
    window.Easter?.sync(packet.easter,own.seasonalRolls,packet.seasons);
    window.Valentines?.sync(packet.valentine,own.seasonalClaims,packet.seasons);
    window.NewYear?.sync(packet.newyear,own.seasonalRolls,packet.seasons);
    window.Solstice?.sync(packet.solstice,own.seasonalRolls,packet.seasons);
    window.Festival?.sync(own.festivalDance,own.festivalBuff,packet.seasons);
    explored = Array.isArray(own.explored) ? own.explored : null;
    if (typeof packet.time === 'number') { clock.t = packet.time; clock.at = performance.now(); clock.ok = true; }
    curSnapTime = typeof packet.time === 'number' ? packet.time : undefined;
    // The server decides the zone (a gate moved us); rebuild the ground and snap everything to the new place.
    const moved = (own.zone || 0) !== zone;
    // Crossing a shared border (a seam) is not a journey: the server moved us by the border's whole-tile shift, so the
    // camera moves by the same amount, there is no banner, and held keys carry on.
    let seamShift = null;
    if (moved && !initial) {
      // A vault in a landmark city's wall (Skaldholm) is crossed like a seam: the camera moves with the hero by the gate's offset.
      const sp = zdef.portals.find(p => (p.seam || p.vault) && p.to === (own.zone || 0)), sh = sp && (sp.seam ? sp.seam.shift : sp.vault);
      if (sp && Math.hypot(own.x - (hero.nx + sh[0]), own.y - (hero.ny + sh[1])) < 3) seamShift = sh;
    }
    if ((moved || initial) && !seamShift) window.ZoneJourney?.enter(zdef, ZONES[own.zone || 0], initial);
    // Across a seam the two sides swap roles: what was drawn as a ghost is now real and the other way round, so nothing
    // blinks out and back in at the crossing.
    const carry = seamShift ? { slimes: slimes.slice(), players: [...remotePlayers.values()], gs: [...ghostSlimes.values()], gp: [...ghostPlayers.values()] } : null;
    // The minimap markers that only the hero's own zone has (quest guidance, far enemy dots, travel sparks) fade out with the zone left and in with the zone entered.
    const fadeOut = seamShift ? { zone, shift: seamShift.slice(), quests: (window.Quests?.mapMarkers(zone) || []).map(q => ({ ...q })), far: farDots.slice(), sparks: (ZONES[zone]?.npcs || []).filter(n => n.travelStop).map(n => ({ x: n.x, y: n.y })) } : null;
    const leapt = !moved && !initial && hero && Math.hypot(own.x - hero.nx, own.y - hero.ny) > 18;      // set down far off in the same zone (Spark Travel): its ground is as new as another zone's
    // Set down somewhere that does not lie beside where you stood: the ground you left cannot be seen from here and goes at once (some 60 MB; walked away from, it stays a few seconds).
    const beside = moved && hero && (zdef.portals || []).some(p => { const s = p.to === (own.zone || 0) && (p.seam?.shift || p.vault); return s && Math.hypot(own.x - hero.nx - s[0], own.y - hero.ny - s[1]) < 18; });
    if (moved) setZone(own.zone || 0, !!seamShift); if (moved && hero && !beside) for (const [k, cc] of ctxs) if (k !== zone && (cc.chunks.size || cc.jobs?.size)) { for (const ch of cc.chunks.values()) freeChunk(ch); cc.chunks.clear(); dropBegun(cc); } if (leapt) dropJobs(); if (moved || leapt) { arrival = { frames: 0, shown: false, done: 0, spent: 0, from: performance.now() }; for (const n of zdef.npcs || []) if (Math.hypot(n.x - own.x, n.y - own.y) < 22) window.NpcArt?.readyFor?.([n]); }      // the faces of the place are fetched while its ground is painted
    if (fadeOut) miniFade = { ...fadeOut, start: performance.now() };
    if (seamShift) {
      const [cxs, cys] = seamShift, mv = a => { a.x += cxs; a.y += cys; if (Number.isFinite(a.nx)) { a.nx += cxs; a.ny += cys; } return a; };
      hero.x += cxs; hero.y += cys; cam.x += cxs; cam.y += cys; seamlessUntil = performance.now() + 2500;
      slimes = carry.gs.map(a => { a.ghost = false; return mv(a); });
      for (const a of carry.gp) { mv(a); remotePlayers.set(a.id, a); }
      for (const a of carry.slimes) { a.ghost = true; ghostSlimes.set(a.id, mv(a)); }
      for (const a of carry.players) ghostPlayers.set(a.id, mv(a));
    }
    const inZone = a => (a.zone || 0) === zone;
    if(SLIME.ember_firelord) SLIME.ember_firelord.name=zdef.crosses?.[0]?.bossName || 'Firelord';
    const selectedTarget = own.danceT != null ? null : hero.target?.id;
    if (own.danceT != null && hero.danceT == null) { Field.clearInput(); hero.goal = null; hero.pvpTargetId = null; }
    const previousCombat = hero.inCombat;
    const wasDead = hero.dead, wasGhost = !!(hero.dead && hero.ghost), wasFallen = !!hero.fallen, oldSets = hero.setCounts || {};
    applyActor(hero, own, initial || (moved && !seamShift) || !!hero.sparkTravel !== !!own.sparkTravel);
    if (!initial && !moved && previousCombat !== undefined && !!previousCombat !== !!own.inCombat) {
      floater(hero.x, hero.y, own.inCombat ? '+Combat' : '-Combat', own.inCombat ? '#ff8b9b' : '#7dff9a', false, 'banner', 118, 'combat');
    }
    hero.raidSupport = own.raidSupport || null;
    if (!initial && !moved) for (const source of new Set([...Object.keys(oldSets), ...Object.keys(own.setCounts || {})])) {
      const before = oldSets[source] || 0, after = own.setCounts?.[source] || 0;
      for (const tier of [2, 4, 6, 8]) if ((before < tier) !== (after < tier))
        say('setTier', { name: source.replaceAll('_', ' '), tier, active: after >= tier });
    }
    window.Weather?.sync(packet.weather, own.x, own.y, !!own.inside);
    if(hero.sparkTravel){City.close();keys.clear();pointer.down=false;cityRoute=[];pendingNpc=null;pendingChest=null;pendingGather=null;hero.target=null;hero.goal=null;}
    window.RaidKey?.sync(packet, own, zone);
    window.EmptySeat?.sync(own, zone);
    window.Fishing?.sync(packet, own, zdef, cue => say('fishingSound', cue));
    window.Blacksmithing?.sync(packet, own, cue => say('smithSound', cue));
    window.Alchemy?.sync(packet, cue => say('alchemySound', cue));
    window.GatheringMap?.sync(packet, own);
    window.Attributes?.update(own);
    window.Mounts?.update(own); window.MountArt?.preload(own.mount);
    window.Rebirth?.update(own);
    window.Achievements?.update(own);
    hero.professions = own.professions;
    hero.learnedRecipes = own.learnedRecipes;
    window.CharacterPane?.updateProfessions?.(own.professions);
    window.Inventory?.update(own.inventory || [], own.equippedLook || own.look, own.equipment || {}, own.bags || [], own.gearInstances || [], own.setCounts || {}, own.transmogs || {});
    window.Quests?.setBells(own.bells || []);
    hero.questGoldPercent = own.questGoldPercent ?? 0;
    window.Quests?.update(own.quests || [], own.abandonedQuests || []);
    if(seasonChanged)window.City?.refresh();
    const isGhost = !!(hero.dead && hero.ghost);
    if (wasDead !== hero.dead) { say(hero.dead ? 'death' : 'respawn'); if (!hero.dead) window.BossMech?.setCause(''); }
    if (wasGhost !== isGhost) say(isGhost ? 'ghost' : 'unghost');
    if (wasFallen !== !!hero.fallen) say(hero.fallen ? 'fallen' : 'rallied');
    if (initial || (moved && !seamShift)) { cam.x = hero.x; cam.y = hero.y; }
    const signature = JSON.stringify(own.look);
    if (signature !== lastLook) {
      lastLook = signature; onCharacter(own.look);
      const generation = spriteGeneration;
      if (mageSpr && mageSpr.constructor === classSprite(own.look)) mageSpr.set(own.look);
      else {
        const release = window.LoadGate?.hold?.('hero sprite');   // the loading screen waits for your own character's sprite
        classSprite(own.look).load(own.look).then(sprite => {
          if (generation === spriteGeneration && lastLook === signature) mageSpr = sprite;
        }).catch(() => say('spriteError')).finally(() => release?.());
      }
    }
    loadSceneEnemyArt(packet.slimes.filter(inZone));
    farDots = packet.far || [];   // enemies the server left out as too far to draw: [x, y, big], minimap only
    const existing = new Map(slimes.map(s => [s.id, s]));
    slimes = packet.slimes.filter(inZone).map(data => {
      const previous = existing.get(data.id);
      const wasDead = previous?.dead, wasWindup = previous?.state === 'windup';
      const actor = previous || { ...data }; applyActor(actor, data, initial || moved);
      actor.d = SLIME[data.kind];
      if (!initial && !moved && previous) {
        const audible = visibleCombatCue(data.x,data.y);
        if (audible && !wasDead && data.dead) say('enemyDeath', { kind:data.kind, x:data.x, y:data.y, elite:!!actor.d?.elite, boss:!!actor.d?.boss, finalBoss:zdef.final_boss === data.kind });
        else if (audible && !data.dead && !wasWindup && data.state === 'windup') say('enemyAttack', { kind:data.kind, x:data.x, y:data.y, elite:!!actor.d?.elite, boss:!!actor.d?.boss });
      }
      return actor;
    });
    hero.target = selectedTarget == null ? null : slimes.find(s => s.id === selectedTarget && !s.dead) || null;
    autoAttackFeedback(own);
    const present = new Set(), presentGuards = new Set();
    for (const player of packet.players) {
      if (player.id === Online.id || !inZone(player)) continue;
      syncActor(remotePlayers, player, present, initial || moved);
    }
    for (const id of remotePlayers.keys()) if (!present.has(id)) remotePlayers.delete(id);
    for (const guard of packet.guards || []) {
      if (!inZone(guard)) continue;
      syncActor(guards, guard, presentGuards, initial || moved);
    }
    for (const id of guards.keys()) if (!presentGuards.has(id)) guards.delete(id);
    // Across a seam: the neighbour's enemies, guards and players near the line, drawn but never targetable.
    const seenSlimes = new Set(), seenPlayers = new Set();
    for (const a of moved && !seamShift ? [] : packet.across || []) {
      const [ax, ay] = a.shift;
      loadSceneEnemyArt(a.slimes);
      for (const data of a.slimes) {
        const moved_ = { ...data, x: data.x - ax, y: data.y - ay }; seenSlimes.add(data.id);
        const prev = ghostSlimes.get(data.id), actor = prev || { ...moved_ };
        applyActor(actor, moved_, !prev); actor.d = SLIME[data.kind]; actor.ghost = true; ghostSlimes.set(data.id, actor);
      }
      for (const data of [...(a.players || []), ...(a.guards || [])]) {
        if (data.id === Online.id) continue;
        syncActor(ghostPlayers, { ...data, x: data.x - ax, y: data.y - ay }, seenPlayers, false);
      }
    }
    for (const id of ghostSlimes.keys()) if (!seenSlimes.has(id)) ghostSlimes.delete(id);
    for (const id of ghostPlayers.keys()) if (!seenPlayers.has(id)) ghostPlayers.delete(id);
    if (hero.pvpTargetId && !remotePlayers.has(hero.pvpTargetId)) hero.pvpTargetId = null;
    bolts = packet.bolts.filter(inZone).map(b => ({ ...b, col: b.color }));
    window.BossMech?.update(packet.bossMech);
    ebolts = (packet.ebolts || []).filter(inZone).map(b => { const old = ebolts.find(o => o.id === b.id); return old && Math.hypot(old.x - b.x, old.y - b.y) < 2.5 ? Object.assign(old, b, { x: old.x + (b.x - old.x) * .5, y: old.y + (b.y - old.y) * .5 }) : { ...b }; });
    if (packet.instance) { if (packet.instance.cleared && !instanceCleared) { clearedAt = performance.now() / 1000; instanceCleared = true; if (mini) buildMini(); } instanceCleared = !!packet.instance.cleared; }
    drops = packet.drops.filter(inZone);
    const seenCorpses = new Set();
    corpses = (packet.corpses || []).filter(inZone).map(c => {
      seenCorpses.add(c.id);
      let entry = corpseSprites.get(c.id);
      if (!entry) { entry = { sprite: null, signature: '' }; corpseSprites.set(c.id, entry); }
      const lookKey = JSON.stringify(c.look || {});
      if (c.look && entry.signature !== lookKey) {
        entry.signature = lookKey; const generation = spriteGeneration;
        if (entry.sprite && entry.sprite.constructor === classSprite(c.look)) entry.sprite.set(c.look);
        else classSprite(c.look).load(c.look, { background: true }).then(sprite => { if (generation === spriteGeneration && entry.signature === lookKey) entry.sprite = sprite; }).catch(() => {});
      }
      return { ...c, dead: true, ghost: false, isCorpse: true, deadT: 99, moving: false, atkT: 0, hurtT: 0, sprite: c.id === Online.id ? mageSpr : entry.sprite };
    });
    for (const cid of corpseSprites.keys()) if (!seenCorpses.has(cid)) corpseSprites.delete(cid);
    enchantFields = packet.enchantFields || [];
    chests = (packet.chests || []).filter(inZone).map(c => ({...c, expiresAt:tAll+c.left}));
    signs = (packet.signs || []).map(s => ({ ...s, sign: true }));   // the boss signs (BOSSMECH-SIGN-ENGINE): read like a townsperson
    if (pendingChest && !chests.some(c => c.id === pendingChest.id)) { pendingChest = null; cityRoute = []; }
    emitHud();
  }
  function networkEvent(event) {
    window.Fishing?.event(event, Online.id, cue => say('fishingSound', cue));
    if (event.kind === 'fish_cast' && event.actor === Online.id) { hero.atkT = .3; hero.goal = null; hero.target = null; hero.pvpTargetId = null; }
    window.BossMech?.onEvent(event, Online.id);
    window.Tutorial?.onEvent(event);
    if (event.kind === 'bossmech') say('bossMech', event);
    if (event.actor === Online.id && !['death', 'respawn', 'swing', 'cast'].includes(event.kind)) say(event.crit && event.kind === 'hit' ? 'crit' : event.kind, event);
    if (event.kind === 'swing' || event.kind === 'cast') {
      const actor = actorById(event.actor);
      if (actor && (event.actor === Online.id || visibleCombatCue(event.x,event.y))) say('combatSwing', { actorId:event.actor, className:actor.look?.class, x:event.x, y:event.y, own:event.actor === Online.id });
    }
    if (event.kind === 'emberSummon') { effects.push({kind:'ring',x:event.x,y:event.y,t:0,life:1,grow:1.5,col:'#ffad59'}); say('enemyAttack',{kind:'cf_eldmarr',boss:true,level:99,x:event.x,y:event.y}); }
    if (event.kind === 'skill') skillFx(event);
    if (event.kind === 'enchantEffect') {
      const color = event.enchant === 'lightning_rod' ? '#b6dcff' : event.enchant === 'passing_spark' ? '#d6a5ff' : '#f1dfb0';
      effects.push({kind:'ring',x:event.x,y:event.y,t:0,life:event.duration,grow:event.radius,col:color,still:reducedMotion()});
    }
    if (event.kind === 'forgeProc') {
      effects.push({ kind: 'ring', x: event.x, y: event.y, t: 0, life: .55, grow: .65, col: '#ff963d', still: reducedMotion() });
      if (event.weapon === 'mage' && event.effect === 'proc') effects.push({ kind: 'forgeOrb', actor: event.actor, x: event.x, y: event.y, t: 0, life: 6 });
      if (event.effect === 'skill' && ['warrior', 'assassin'].includes(event.weapon)) {
        const count = event.weapon === 'assassin' ? 3 : 1;
        for (let n = 0; n < count; n++) {
          const step = event.weapon === 'warrior' ? 2 : -n * 1.5;
          effects.push({kind:'forgeGround', actor:event.actor, x:event.x + event.fx * step, y:event.y + event.fy * step, t:0, life:4});
        }
      }
      if (!reducedMotion()) spark(event.x, event.y, 8, ['#ff963d', '#ffe6a5'], 4, .7, .35);
      if (event.actor !== Online.id && visibleCombatCue(event.x,event.y)) say('forgeProc', event);
    }
    if (event.kind === 'boltImpact') {
      const [core, glow] = SKILL_COL[event.skill] || ['#ffffff', '#9fd0ff'];
      const base = { x: event.x, y: event.y, core, glow, t: 0 };
      if (event.skill === 'fireball') {
        effects.push({ ...base, kind: 'skMageFireImpact', r: event.radius, life: .72 });
        spark(event.x, event.y, 28, [core, glow, '#ffbd51'], 8, 2.2, .6);
      } else if (event.skill === 'twinbolt' || event.skill === 'barrage') {
        effects.push({ ...base, kind: 'skMageBoltImpact', style: event.skill, life: .38 });
        spark(event.x, event.y, event.skill === 'twinbolt' ? 7 : 5, [core, glow], 5, .7, .35);
      } else if (event.skill === 'throwingknives' || event.skill === 'knifering') {
        effects.push({ ...base, kind: 'skAssassinImpact', life: .32 });
        spark(event.x, event.y, 5, [core, glow], 4, .5, .3);
      } else if (['powershot', 'multishot', 'piercingarrow', 'explosivearrow'].includes(event.skill)) {
        effects.push({ ...base, kind: event.skill === 'explosivearrow' ? 'skHunterBlast' : 'skHunterImpact',
          style: event.skill, bolt: event.bolt, r: event.radius || 0, life: event.skill === 'explosivearrow' ? .72 : .42 });
        spark(event.x, event.y, event.skill === 'explosivearrow' ? 22 : 8, [core, glow, '#fff5d9'],
          event.skill === 'explosivearrow' ? 9 : 4, event.skill === 'explosivearrow' ? 2 : .6, .5);
      }
    }
    if (event.kind === 'hit') {
      if (event.enemy && !event.killed && visibleCombatCue(event.x, event.y)) say('enemyHurt', { kind: event.enemy, x: event.x, y: event.y });
      // DamageNumbers.spawn fans a run of hits out over the target's head, so the number sits on the target itself.
      currentHitKind = event.enemy || null; floater(event.x, event.y, DamageNumbers.format(event.value), event.crit ? '#ffe066' : '#fff4e0', event.crit, event.crit ? 'crit' : 'hit'); currentHitKind = null;
      burst(event.x, event.y, 12, 7, ['#fff4e0', '#cfb5fa']);
    }
    if (event.kind === 'hurt') floater(event.x, event.y, '-' + DamageNumbers.format(event.value), '#ff8b9b', false, 'hurt');
    if (event.kind === 'miss' || event.kind === 'dodge') floater(event.x, event.y, event.kind === 'miss' ? 'Miss' : 'Dodge', '#c9c9bd', false, 'miss');
    if (event.kind === 'itemPickup') {
      const item = WORLD_ITEMS.find(i => i.id === event.item), rarity = event.rarity || item?.rarity;
      floater(event.x, event.y, `+${event.quantity} ${event.name}`, item?.kind === 'bag' ? bagColor(item) : ({ common: '#c4c4c4', uncommon: '#4ad66d', rare: '#64b5ff', epic: '#b45cff', legendary: '#ff9a2e', hierloom: '#ffd24a', gm: '#ffd24a' }[rarity] || '#64b5ff'), false, 'pickup');
      if (event.actor === Online.id) {
        say('pickup'); say('rarePickup', event);
        const tier = { uncommon: 1, rare: 2, epic: 3, legendary: 4, hierloom: 5 }[rarity] || 0;
        if (tier) burst(event.x, event.y, 8 + tier * 8, 4 + tier * 5, ['#ffffff', { 1: '#4ad66d', 2: '#64b5ff', 3: '#b45cff', 4: '#ff9a2e', 5: '#ffd24a' }[tier]]);
      }
    }
    if (event.kind === 'shotBlocked') { spark(event.x, event.y, 7, ['#f8e5b5','#d2b990','#fff4d7'], 7, 0.6, 0.45); if (event.actor === Online.id) Field.error('Out of line of sight.'); }
    if (event.kind === 'pickup') floater(event.x, event.y, '+' + Money.short(event.value), '#ffe066', false, 'pickup');
    if ((event.kind === 'slimeDie' || event.kind === 'partyXp') && event.actor === Online.id && event.xp > 0) floater(event.x, event.y, '+' + DamageNumbers.format(event.xp) + ' XP', '#c99eff', false, 'xp');
    if (event.kind === 'portal') { effects.push({ kind: 'ring', x: event.x, y: event.y, t: 0 }); burst(event.x, event.y, 20, 14, ['#ffd9a0', '#ff8a3a', '#7ae8c8']); }
    if (event.kind === 'chestOpen') { if (pendingChest) { pendingChest = null; cityRoute = []; } effects.push({kind:'ring',x:event.x,y:event.y,t:0,life:.65,grow:1.1,col:'#ffe292'}); effects.push({kind:'chestOpen',x:event.x,y:event.y,t:0,life:1.3}); burst(event.x,event.y,24,18,['#ffe292','#fff6cf','#d89543'],4,5); }
    if (event.kind === 'levelup') levelUpFx(event);
    if (event.kind === 'rebirth') rebirthFx(event);
    if (event.kind === 'slam') {
      effects.push({ kind: 'slam', x: event.x, y: event.y, r: event.value, t: 0, life: .7 });
      burst(event.x, event.y, 6, 26, ['#e8dcc0', '#a9a08a', '#ffb060'], 5, 10);
      if (Math.hypot(event.x - hero.x, event.y - hero.y) <= 50) kick(event.value > 4 ? 14 : 9, .45);
    }
    if (event.kind === 'cleared') { clearedAt = performance.now() / 1000; instanceCleared = true; if (mini) buildMini(); burst(event.x, event.y, 20, 40, ['#d4ffc8', '#9cff8f', '#ffffff'], 6, 4); effects.push({ kind: 'ring', x: event.x, y: event.y, t: 0, life: 1.6, grow: 2.4, col: '#9cff8f' }); }
    if ((event.kind === 'consume' || event.kind === 'skill') && event.mana > 0) floater(event.x, event.y, '+' + DamageNumbers.format(event.mana) + ' ' + (event.resourceType || 'mana'), '#85baff', false, 'heal');
    // Food and potions: a potion lands at once with a ring and its number; a meal shows its share every second.
    if (event.kind === 'consume') {
      if (event.alchemy && event.actor === Online.id) say('alchemySound', 'drink');
      spark(event.x, event.y, 14, ['#9dffb4', '#d8ffe0', '#f0d9a0'], 10, 1, .9);
      if (event.value > 0) { effects.push({ kind: 'skAura', x: event.x, y: event.y, core: '#d9ffe0', glow: '#3fd36a', col: '#3fd36a', a: 0, t: 0, life: 1 }); floater(event.x, event.y, '+' + DamageNumbers.format(event.value), '#7dff9a', true, 'heal'); }
    }
    // A party member healed by a priest: their own number and glow, whoever cast it.
    if (event.kind === 'healed' && event.value > 0) floater(event.x, event.y, '+' + DamageNumbers.format(event.value), '#7dff9a', true, 'heal');
    if (event.kind === 'regen') { floater(event.x, event.y, '+' + DamageNumbers.format(event.value), '#7dff9a', false, 'heal'); spark(event.x, event.y, 4, ['#9dffb4', '#d8ffe0'], 6, .6, .6); }
    if (event.kind === 'swing') {
      const actor = actorById(event.actor);
      if (actor) effects.push({ actor: event.actor, kind: actor.look.class === 'assassin' ? 'dualSlash' : 'slash', x: event.x, y: event.y, a: Math.atan2(actor.fy, actor.fx), t: -.12 });
    }
  }
  // ---------- skill effects and the level-up spectacle ----------
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SKILL_BY_ID = Object.fromEntries(WORLD_SKILLS.map(s => [s.id, s]));
  // [bright core, glow] per skill.
  const SKILL_COL = {
    cleave: ['#fff1c2', '#ffb84a'], battlecry: ['#ffe6a0', '#ff7a2e'], shieldwall: ['#d6ecff', '#4a9bff'], whirlwind: ['#e8f6ff', '#6fc7ff'], charge: ['#ffe0b0', '#ff9a3a'],
    groundslam: ['#ffe9c0', '#d9822b'], secondwind: ['#d9ffe0', '#3fd36a'], berserk: ['#ffd0c0', '#ff3b2e'], earthshatter: ['#ffe2b0', '#c9701f'], titanswrath: ['#fff6c8', '#ffb400'],
    twinbolt: ['#f0e4ff', '#a57bff'], arcaneward: ['#e0f0ff', '#7a9bff'], fireball: ['#fff3c0', '#ff6a1a'], barrage: ['#e0f8ff', '#46c8ff'], blink: ['#f6e8ff', '#b46bff'],
    chainlightning: ['#f4fdff', '#6fe0ff'], meteor: ['#fff0c0', '#ff4a12'], lifedrain: ['#ffd6f0', '#d0286e'], arcanestorm: ['#f2e6ff', '#8f5bff'], starfall: ['#fffbe0', '#ffd84a'],
    throwingknives: ['#ffffff', '#b8c6d8'], evasion: ['#e9e4ff', '#8a78d6'], lunge: ['#f4e0ff', '#a050ff'], flurry: ['#ffffff', '#c9b2ff'], shadowveil: ['#e0d8ff', '#6a50c8'],
    cycloneblades: ['#f4ecff', '#b38cff'], assassinate: ['#ffe0e0', '#ff3b5c'], deadlyfocus: ['#fff0c8', '#ffb23a'], knifering: ['#fdf0ff', '#d89cff'], thousandcuts: ['#ffffff', '#ff5ca8'],
    mend: ['#f2fff0', '#58e08a'], smite: ['#ffffff', '#ffd95a'], wardoflight: ['#fffbe8', '#ffd46a'], prayer: ['#f4fff2', '#6fe6a0'], holynova: ['#ffffff', '#ffe27a'],
    blessing: ['#fff4d0', '#ffb84a'], guardianlight: ['#f0fff6', '#3fd88a'], searinglight: ['#ffffff', '#ffb02e'], divinehymn: ['#f6fff4', '#7dffb0'], heavenswrath: ['#ffffff', '#ffd23a'],
    powershot: ['#fff4d0', '#eeb652'], multishot: ['#fff0c5', '#c99554'], rollaway: ['#e9f3dd', '#83ba82'],
    piercingarrow: ['#edfff7', '#71e7b4'], huntersmark: ['#fff0c4', '#eb9b45'], explosivearrow: ['#fff2c8', '#ff762b'],
    rapidfire: ['#f5ffcc', '#b6e94f'], rainofarrows: ['#f0f8de', '#a5cb8b'], eaglesight: ['#f6f9e2', '#83d4dc'],
    arrowstorm: ['#fff4d0', '#ffc66c'],
  };
  // A shaft of light standing on the ground: soft on both sides, round at the foot, gone at the top. Painted once per colour.
  const shafts = new Map();
  function shaft(g, sx, sy, w, h, col, a) {
    let c = shafts.get(col); if (!c) { c = document.createElement('canvas'); c.width = 96; c.height = 256; const x = c.getContext('2d'), n = parseInt(col.slice(1, 7), 16), rgb = [n >> 16, n >> 8 & 255, n & 255], d = x.createImageData(96, 256); for (let j = 0; j < 256; j++) for (let i = 0; i < 96; i++) { const u = (i - 47.5) / 48, v = j / 255, side = Math.pow(Math.max(0, 1 - u * u), 2), foot = v < .84 ? 1 : Math.max(0, 1 - Math.pow((v - .84) / .16, 2) - u * u * .3 * (v - .84) / .16), ray = .86 + .14 * Math.sin(i * .55) * Math.sin(i * .21 + 1), k = side * Math.pow(v, 1.7) * foot * ray, hot = Math.pow(side, 5) * .55, q = (j * 96 + i) * 4; for (let z = 0; z < 3; z++) d.data[q + z] = rgb[z] + (255 - rgb[z]) * hot; d.data[q + 3] = 255 * k; } x.putImageData(d, 0, 0); shafts.set(col, c); }
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.imageSmoothingEnabled = true; g.drawImage(c, sx - w / 2, sy - h + w * .16, w, h); g.restore();
  }
  // A splinter of stone with a lit and a dark face, turning as it flies.
  function splinter(g, x, y, r, turn, light, dark) {
    const P = [[-1, .1], [-.45, -.8], [.35, -1], [1, -.15], [.5, .8], [-.5, .85]].map(([u, v], i) => { const a = Math.atan2(v, u) + turn, d = Math.hypot(u, v) * r * (.8 + (i * 37 % 5) * .08); return [x + Math.cos(a) * d, y + Math.sin(a) * d * .86]; }), m = [x - r * .12, y - r * .2];
    g.lineJoin = 'round'; P.forEach((q, i) => { const n = P[(i + 1) % 6], up = (q[1] + n[1]) / 2 - y, left = (q[0] + n[0]) / 2 - x; g.fillStyle = up + left * .4 < -r * .2 ? light : up > r * .3 ? dark : light; g.beginPath(); g.moveTo(m[0], m[1]); g.lineTo(q[0], q[1]); g.lineTo(n[0], n[1]); g.closePath(); g.fill(); if (!(up + left * .4 < -r * .2) && up <= r * .3) { g.fillStyle = 'rgba(30,18,14,.28)'; g.fill(); } });
    g.strokeStyle = 'rgba(26,16,14,.85)'; g.lineWidth = 1.3; g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.stroke();
  }
  // The warrior's shield of light: a curved heater shield with a riveted rim, a ridge down the middle, a boss and a knot of runes' light. Twice the size, once per colour.
  const wardShields = new Map();
  function wardShield(core, glow) {
    const key = core + glow; let P = wardShields.get(key); if (P) return P;
    const outline = k => new Path2D(`M0 ${-84 * k}C${22 * k} ${-74 * k} ${44 * k} ${-68 * k} ${64 * k} ${-66 * k}C${68 * k} ${-18 * k} ${58 * k} ${40 * k} 0 ${84 * k}C${-58 * k} ${40 * k} ${-68 * k} ${-18 * k} ${-64 * k} ${-66 * k}C${-44 * k} ${-68 * k} ${-22 * k} ${-74 * k} 0 ${-84 * k}Z`), path = outline(1), inner = outline(.84);
    const mk = f => { const c = document.createElement('canvas'); c.width = 360; c.height = 440; const x = c.getContext('2d'); x.scale(2, 2); x.translate(90, 110); f(x); return c; };
    const body = mk(x => {
      x.save(); x.shadowColor = glow; x.shadowBlur = 36; x.fillStyle = 'rgba(28,58,104,.55)'; x.fill(path); x.restore();
      const rim = x.createLinearGradient(-60, -80, 60, 80); rim.addColorStop(0, '#f2f9ff'); rim.addColorStop(.35, '#9cc4ee'); rim.addColorStop(.7, '#4a78b4'); rim.addColorStop(1, '#2c4f86'); x.globalAlpha = .92; x.fillStyle = rim; x.fill(path);
      x.globalCompositeOperation = 'destination-out'; x.globalAlpha = .45; x.fill(inner); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.save(); x.clip(inner);
      const L = x.createLinearGradient(-56, 0, 0, 0); L.addColorStop(0, 'rgba(62,120,196,.62)'); L.addColorStop(1, 'rgba(176,216,252,.66)'); x.fillStyle = L; x.fillRect(-70, -90, 70, 180); const R = x.createLinearGradient(0, 0, 56, 0); R.addColorStop(0, 'rgba(70,124,196,.66)'); R.addColorStop(1, 'rgba(26,60,120,.70)'); x.fillStyle = R; x.fillRect(0, -90, 70, 180);
      for (const y of [-34, 8]) { const q = x.createLinearGradient(0, y - 8, 0, y + 8); q.addColorStop(0, 'rgba(214,236,255,.55)'); q.addColorStop(.5, 'rgba(120,168,222,.45)'); q.addColorStop(1, 'rgba(24,52,100,.5)'); x.fillStyle = q; x.beginPath(); x.moveTo(-70, y - 10); x.quadraticCurveTo(0, y + 2, 70, y - 10); x.lineTo(70, y + 2); x.quadraticCurveTo(0, y + 14, -70, y + 2); x.fill(); } x.restore();
      x.lineJoin = 'round'; x.strokeStyle = 'rgba(16,34,72,.85)'; x.lineWidth = 2.2; x.stroke(path); x.lineWidth = 1.5; x.stroke(inner); x.strokeStyle = 'rgba(244,251,255,.75)'; x.lineWidth = 1.1; x.save(); x.translate(-1, -1.4); x.stroke(outline(.96)); x.restore();
      for (const [px, py] of [[0, -77], [-31, -67], [31, -67], [-59, -58], [59, -58], [-60, -20], [60, -20], [-49, 18], [49, 18], [-27, 50], [27, 50], [0, 74]]) { x.fillStyle = '#1c3560'; x.beginPath(); x.arc(px + .6, py + .8, 3.1, 0, 6.3); x.fill(); x.fillStyle = '#e8f4ff'; x.beginPath(); x.arc(px, py, 2.4, 0, 6.3); x.fill(); }
      const b = x.createRadialGradient(-6, -20, 1, 0, -13, 20); b.addColorStop(0, '#ffffff'); b.addColorStop(.35, '#cfe6ff'); b.addColorStop(.75, '#6b9cd6'); b.addColorStop(1, '#2c4f86'); x.fillStyle = b; x.strokeStyle = 'rgba(16,34,72,.9)'; x.lineWidth = 1.8; x.beginPath(); x.arc(0, -13, 17, 0, 6.3); x.fill(); x.stroke();
    }), light = mk(x => { x.save(); x.shadowColor = glow; x.shadowBlur = 30; x.strokeStyle = glow; x.lineWidth = 3; x.stroke(path); x.restore(); x.strokeStyle = core; x.lineWidth = 1.2; x.stroke(path); x.stroke(inner); const q = x.createRadialGradient(0, -13, 2, 0, -13, 46); q.addColorStop(0, 'rgba(210,234,255,.8)'); q.addColorStop(1, 'rgba(90,150,240,0)'); x.fillStyle = q; x.fillRect(-60, -70, 120, 120); });
    P = { body, glow: light, path }; wardShields.set(key, P); return P;
  }
  const BUFF_COL = { damage: '#ff9a3a', shield: '#59a8ff', haste: '#ffe45a', dodge: '#b9a8ff', crit: '#ff5c7a', regen: '#58d68d' };
  let shakeT = 0, shakeMag = 0;
  function kick(mag, dur) { if (reducedMotion()) return; shakeMag = Math.max(shakeT > 0 ? shakeMag : 0, mag); shakeT = Math.max(shakeT, dur); }
  function spark(x, y, n, cols, up, spread, life) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, s = Math.random() * spread;
      parts.push({ x, y, z: Math.random() * 16, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: up * (.5 + Math.random()), life: life * (.6 + Math.random() * .6), t: 0,
        col: cols[Math.floor(Math.random() * cols.length)], size: 2 + Math.random() * 3.5, g: 4 });
    }
  }
  function jagged(from, to) {
    const out = [from], n = 7, dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    for (let i = 1; i < n; i++) { const k = i / n, o = (Math.random() - .5) * .9; out.push({ x: from.x + dx * k + nx * o, y: from.y + dy * k + ny * o }); }
    out.push(to); return out;
  }
  function skillFx(ev) {
    const def = SKILL_BY_ID[ev.skill]; if (!def) return;
    const [core, glow] = SKILL_COL[ev.skill] || ['#ffffff', '#9fd0ff'], kind = def.effect.effect, own = ev.actor === Online.id, a = Math.atan2(ev.fy, ev.fx);
    floater(ev.x, ev.y, def.name, glow, false, 'banner', undefined, 'skills');
    const base = { actor: ev.actor, x: ev.x, y: ev.y, core, glow, a, t: 0 }, pts = (ev.points || []).map(([x, y]) => ({ x, y }));
    if (kind === 'cone') {
      effects.push({ ...base, kind: ev.skill === 'cleave' ? 'skCleave' : ev.skill === 'earthshatter' ? 'skWarFissure' : ev.skill === 'thousandcuts' ? 'skAssassinFan' : 'skCone', r: def.effect.reach,
        arc: 2 * Math.acos(def.effect.dot), life: ev.skill === 'earthshatter' ? .95 : ev.skill === 'cleave' ? .7 : ev.skill === 'thousandcuts' ? .82 : .42 });
      spark(ev.x + ev.fx * 1.2, ev.y + ev.fy * 1.2, 16, [core, glow], 5, 3, .5); if (own) kick(5, .18);
    }
    else if (kind === 'nova') {
      const r = ev.value, style = ev.skill === 'whirlwind' ? 'warWhirl' : ev.skill === 'groundslam' ? 'warSlam' : ev.skill === 'titanswrath' ? 'warTitan' :
        ev.skill === 'arcanestorm' ? 'mageStorm' : ev.skill === 'cycloneblades' ? 'assassinCyclone' : ev.skill === 'arrowstorm' ? 'arrows' : '';
      if (ev.skill === 'arrowstorm') {
        effects.push({ ...base, kind: 'skHunterStorm', r, life: .8, capstone: !!ev.capstone });
        spark(ev.x, ev.y, 30, [core, glow], 5, r * .55, .65);
        if (own) kick(8, .2);
      } else if (ev.skill === 'holynova' || ev.skill === 'heavenswrath') {
        effects.push({ ...base, kind: 'skPriestNova', r, healR: def.pulse.range, targets: pts, style: ev.skill === 'heavenswrath' ? 'wrath' : 'holy', life: ev.skill === 'heavenswrath' ? 1.25 : .95 });
        spark(ev.x, ev.y, ev.skill === 'heavenswrath' ? 38 : 24, [core, glow], 8, r * .55, .85);
        if (own) kick(ev.skill === 'heavenswrath' ? 10 : 5, .25);
      } else {
      const nova = { ...base, kind: 'skNova', r, style, life: (ev.skill === 'starfall' ? 1.5 : .5) + r * .05 };
      if (['warSlam', 'warTitan'].includes(style)) nova.cracks = Array.from({ length: 9 + Math.round(r) }, (_, i) => ({ a: i * 6.283 / (9 + Math.round(r)) + (Math.random() - .5) * .3, len: .75 + Math.random() * .3, zig: Array.from({ length: 8 }, (_, j) => [(j + 1) / 8, (Math.random() - .5) * .22]) }));
      if (ev.skill === 'starfall') nova.stars = Array.from({ length: 18 }, () => { const an = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r * .9; return { x: ev.x + Math.cos(an) * d, y: ev.y + Math.sin(an) * d, delay: Math.random() * .8 }; });
      effects.push(nova);
      spark(ev.x, ev.y, 14 + Math.round(r * 5), [core, glow], 6, 2 + r * .9, .6 + r * .05);
      if (ev.skill === 'titanswrath') effects.push({ ...base, kind: 'skWarTitanCore', life: 1.1, heal: ev.heal || 0 });
      else if (r >= 4 && ev.skill !== 'starfall') effects.push({ ...base, kind: 'skNova', r: r * .65, life: .5 + r * .05, t: -.12 });
      if (own) kick(Math.min(16, 4 + r * 1.6), .15 + r * .06);
      }
    } else if (kind === 'volley') {
      const mageKind = ev.skill === 'twinbolt' || ev.skill === 'barrage' ? 'skMageVolley' : ev.skill === 'fireball' ? 'skMageFireCast' : null;
      const assassinKind = ev.skill === 'throwingknives' || ev.skill === 'knifering' ? 'skAssassinCast' : null;
      const hunterKind = def.class === 'hunter' ? 'skHunterDraw' : null;
      effects.push({ ...base, kind: mageKind || assassinKind || hunterKind || 'skFlash', style: ev.skill,
        count: ev.value, spread: def.effect.spread, life: mageKind || assassinKind || hunterKind ? .48 : .22 });
      spark(ev.x, ev.y, 8, [core, glow], 3, 2, .4);
      if (ev.value >= 8 && !assassinKind) effects.push({ ...base, kind: 'skNova', r: 1.6, life: .4 });
    }
    else if (kind === 'dash') {
      const dist = ev.value, end = { x: ev.x + ev.fx * dist, y: ev.y + ev.fy * dist };
      if (ev.skill === 'blink') {
        effects.push({ ...base, kind: 'skMageBlink', actor: ev.actor, life: .65 });
        spark(ev.x, ev.y, 14, [core, glow], 8, 1, .65);
      } else if (ev.skill === 'rollaway') {
        effects.push({ ...base, kind: 'skHunterRoll', actor: ev.actor, life: .72 });
        spark(ev.x, ev.y, 12, [core, glow], 3, 1.2, .55);
      } else if (def.effect.mult === 0) {
        effects.push({ ...base, kind: 'skBeam', life: .5 }); effects.push({ ...base, kind: 'skBeam', x: end.x, y: end.y, life: .5, t: -def.effect.time });
        spark(ev.x, ev.y, 18, [core, glow], 9, 1.5, .8); spark(end.x, end.y, 18, [core, glow], 9, 1.5, .8);
      } else { effects.push({ ...base, kind: ev.skill === 'charge' ? 'skWarCharge' : ev.skill === 'lunge' ? 'skAssassinLunge' : 'skDash', actor: ev.actor,
        ex: end.x, ey: end.y, life: .62 }); spark(ev.x, ev.y, 12, [core, glow, '#c8b090'], 3, 3, .5); if (own) kick(4, .2); }
    } else if (kind === 'strike') {
      if (ev.skill === 'lifedrain') for (const p of pts) effects.push({ ...base, kind: 'skMageDrain', from: p, to: { x: ev.x, y: ev.y }, heal: ev.heal || 0, life: .85 });
      else if (ev.skill === 'flurry') pts.forEach((p, i) => effects.push({ ...base, kind: 'skAssassinFlurry', x: p.x, y: p.y, index: i, total: pts.length, life: .29, t: -i * .105 }));
      else if (ev.skill === 'assassinate') pts.forEach(p => effects.push({ ...base, kind: 'skAssassinAssassinate', x: p.x, y: p.y, life: .72 }));
      else if (ev.skill === 'smite' || ev.skill === 'searinglight') pts.forEach(p => effects.push({ ...base, kind: ev.skill === 'smite' ? 'skPriestSmite' : 'skPriestSearing', x: p.x, y: p.y, from: p, to: { x: ev.x, y: ev.y }, heal: ev.heal || 0, life: ev.skill === 'smite' ? .72 : .92 }));
      else pts.forEach((p, i) => effects.push({ ...base, kind: 'skCut', x: p.x, y: p.y, big: pts.length === 1, ang: Math.random() * 3.14, life: .3, t: -i * (pts.length > 4 ? .035 : .06) }));
      if (own && pts.length === 1) kick(6, .2);
    } else if (kind === 'chain') {
      let from = { x: ev.x, y: ev.y };
      pts.forEach((p, i) => { effects.push({ ...base, kind: ev.skill === 'chainlightning' ? 'skMageLightning' : 'skChain', path: jagged(from, p), hop: i, life: .48, t: -i * .08 }); from = p; });
    } else if (kind === 'meteor') {
      const c = pts[0] || { x: ev.x + ev.fx * 4, y: ev.y + ev.fy * 4 };
      if (ev.skill === 'starfall') effects.push({ ...base, kind: 'skNova', x: c.x, y: c.y, r: ev.value, style: 'mageStarfield', life: 1.8,
        stars: Array.from({ length: 28 }, () => { const an = Math.random() * 6.283, d = Math.sqrt(Math.random()) * ev.value * .9; return { x: c.x + Math.cos(an) * d, y: c.y + Math.sin(an) * d, delay: Math.random() * .9 }; }) });
      else if (ev.skill === 'rainofarrows') effects.push({ ...base, kind: 'skHunterRain', x: c.x, y: c.y, r: ev.value, life: 1.15,
        arrows: Array.from({ length: 30 }, (_, i) => { const an = i * 2.39996, d = Math.sqrt((i + .5) / 30) * ev.value * .94;
          return { x: c.x + Math.cos(an) * d, y: c.y + Math.sin(an) * d, delay: .06 + (i % 7) * .045 }; }) });
      else effects.push({ ...base, kind: ev.skill === 'meteor' ? 'skMageMeteor' : 'skMeteor', x: c.x, y: c.y, r: ev.value, life: 1.1 });
      if (ev.skill !== 'rainofarrows') setTimeout(() => { spark(c.x, c.y, 40, [core, glow, '#ffe27a'], 10, 4, 1); if (own) kick(14, .5); }, 380);
    } else if (kind === 'buff') {
      const col = BUFF_COL[def.effect.kind] || glow;
      const warriorBuff = { battlecry: 'skWarCry', shieldwall: 'skWarShield', berserk: 'skWarBerserk' }[ev.skill];
      const assassinBuff = { evasion: 'dodge', shadowveil: 'haste', deadlyfocus: 'crit' }[ev.skill];
      const priestBuff = ev.skill === 'wardoflight' || ev.skill === 'blessing';
      const hunterBuff = def.class === 'hunter';
      effects.push({ ...base, kind: hunterBuff ? 'skHunterBuff' : priestBuff ? 'skPriestBuff' : warriorBuff || (ev.skill === 'arcaneward' ? 'skMageWard' : assassinBuff ? 'skAssassinBuff' : 'skAura'),
        style: hunterBuff || priestBuff ? ev.skill : assassinBuff, targets: pts, r: def.effect.range, col, life: hunterBuff || priestBuff ? 1.2 : warriorBuff || ev.skill === 'arcaneward' || assassinBuff ? 1.15 : 1 });
      spark(ev.x, ev.y, 22, [core, col], 12, 1.2, 1);
    } else if (kind === 'heal') { effects.push({ ...base, kind: ev.skill === 'secondwind' ? 'skWarHeal' : ev.skill === 'guardianlight' ? 'skPriestSanctuary' : 'skAura', col: glow, life: 1.15 }); spark(ev.x, ev.y, 26, [core, glow], 12, 1.2, 1.1); }
    else if (kind === 'mend') {
      effects.push({ ...base, kind: ev.skill === 'mend' ? 'skPriestMend' : ev.skill === 'prayer' ? 'skPriestPrayer' : 'skPriestHymn',
        targets: pts, r: def.effect.range, life: ev.skill === 'divinehymn' ? 1.8 : ev.skill === 'prayer' ? 1.15 : .85 });
      spark(ev.x, ev.y, ev.skill === 'divinehymn' ? 26 : 12, [core, glow], 8, 1.1, .8);
    }
    if (ev.capstone) {
      const capstoneAt = ev.skill === 'starfall' ? pts[0] || base : base;
      if (ev.skill === 'thousandcuts') effects.push({ ...base, kind: 'skAssassinFan', r: def.effect.reach,
        arc: 2 * Math.acos(def.effect.dot), life: .82, t: -.12, core: '#ffe2f0', glow: '#b553bd' });
      else if (ev.skill === 'heavenswrath') effects.push({ ...base, kind: 'skPriestCrown', r: def.effect.radius, life: 1.3 });
      else if (ev.skill === 'arrowstorm') { /* the full-radius storm already carries the capstone */ }
      else effects.push({ ...base, x: capstoneAt.x, y: capstoneAt.y, kind: 'skNova', r: 2.8, style: def.class === 'warrior' ? 'cracks' : 'spiral',
        cracks: Array.from({ length: 14 }, (_, i) => ({ a: i * 6.283 / 14, len: 1, zig: Array.from({ length: 8 }, (_, j) => [(j + 1) / 8, 0]) })), life: 1.1 });
      spark(ev.x, ev.y, 48, [core, glow, '#ffffff'], 9, 3.8, 1.1);
      if (own) kick(12, .45);
    }
    // Whoever else the skill reached (healed or blessed party members) gets their own glow and sparks.
    if (kind === 'mend' || kind === 'buff' || def.pulse) for (const p of pts) {
      if (def.class !== 'priest') effects.push({ ...base, actor: null, kind: 'skAura', x: p.x, y: p.y, col: BUFF_COL[def.effect.kind] || glow, life: 1 });
      spark(p.x, p.y, 12, [core, glow], 8, .8, .8);
    }
    if (ev.heal > 0) { floater(ev.x, ev.y, '+' + DamageNumbers.format(ev.heal), '#7dff9a', true, 'heal'); if (kind !== 'heal') spark(ev.x, ev.y, 12, ['#9dffb4', '#d8ffe0'], 10, 1, .9); }
    if (ev.setDouble) {
      effects.push({ ...base, kind: 'skNova', r: 2.2, life: .65, style: 'spiral' });
      spark(ev.x, ev.y, 22, ['#ffffff', '#f6c867'], 7, 2, .7);
    }
    if (ev.setSignature) {
      const sources = Object.keys(WORLD_SET_BONUSES.signatures), index = sources.indexOf(ev.setSignature);
      const hue = index < 0 ? 45 : index * 360 / sources.length;
      const h = hue / 60, chroma = .54, x = chroma * (1 - Math.abs(h % 2 - 1)), base =
        h < 1 ? [chroma, x, 0] : h < 2 ? [x, chroma, 0] : h < 3 ? [0, chroma, x] :
        h < 4 ? [0, x, chroma] : h < 5 ? [x, 0, chroma] : [chroma, 0, x];
      const col = '#' + base.map(v => Math.round((v + .43) * 255).toString(16).padStart(2, '0')).join('');
      effects.push({ ...base, kind: 'skAura', col, life: 1.2 });
      spark(ev.x, ev.y, 30, [col, '#ffffff'], 10, 2.6, 1);
      floater(ev.x, ev.y, WORLD_SET_BONUSES.signatures[ev.setSignature]?.name || 'Set bonus', col, true, 'banner', undefined, 'skills');
    }
  }
  // Canvas-built stand-in mount, only for an actor whose mount art has not loaded (or in test mode): the horse body in the
  // selected mount's coat colour.
  const MOUNT_COATS = { horse: '#70422b', raptor: '#4f7a3a', lizard: '#8a9a3c', sabertooth: '#b98a45', gryphon: '#cdb98a' };
  // A modular sprite seats its own rider in the mount's atlas art (client/mountart.js, MageSprite.draw); the canvas horse
  // below is the fallback while that art loads and in test mode.
  const seatedInArt = (actor, sprite) => !!(actor.mounted && !actor.dead && sprite?.frame && window.MountArt?.ready(actor.mount));
  function drawMount(g, actor) {
    if (!actor.mounted || actor.dead) return;
    const stride = actor.moving ? Math.sin(actor.walk * 2) * 7 : 0;
    g.save();
    g.fillStyle = 'rgba(9, 11, 15, .28)'; g.beginPath(); g.ellipse(0, 1, 42, 11, 0, 0, 6.283); g.fill();
    g.strokeStyle = '#3b2219'; g.lineWidth = 9; g.lineCap = 'round';
    for (const [x, phase] of [[-24, 1],[-12,-1],[17,-1],[29,1]]) { g.beginPath(); g.moveTo(x,-23); g.lineTo(x+phase*stride*.45,-1); g.stroke(); }
    g.fillStyle = window.Rebirth?.tintColor(actor.mountTint) || MOUNT_COATS[actor.mount] || MOUNT_COATS.horse; g.beginPath(); g.ellipse(0,-34,38,22,-.08,0,6.283); g.fill();
    g.beginPath(); g.moveTo(23,-43); g.lineTo(37,-68); g.lineTo(51,-64); g.lineTo(49,-39); g.closePath(); g.fill();
    g.fillStyle = '#4d2c20'; g.beginPath(); g.moveTo(35,-64); g.lineTo(35,-79); g.lineTo(42,-68); g.moveTo(46,-63); g.lineTo(50,-77); g.lineTo(54,-63); g.fill();
    g.strokeStyle = '#3b2219'; g.lineWidth = 5; g.beginPath(); g.moveTo(-32,-39); g.quadraticCurveTo(-54,-62,-46,-77); g.stroke();
    g.fillStyle = '#261a16'; g.beginPath(); g.arc(45,-56,2,0,6.283); g.fill();
    g.fillStyle = '#c9a16a'; g.fillRect(-19,-53,34,8);
    g.restore();
  }
  // A grand level-up: a pillar of light, rays, rings and a fountain of sparks on everyone's screen; the player's own
  // client adds a screen shake, and game.js adds the flash, fanfare and banner.
  function levelUpFx(ev) {
    const own = ev.actor === Online.id, golds = ['#ffe066', '#fff4c0', '#ffffff', '#ffb347', '#7fe9ff'];
    effects.push({ kind: 'luPillar', x: ev.x, y: ev.y, t: 0, life: 2.4 });
    effects.push({ kind: 'luRays', x: ev.x, y: ev.y, t: 0, life: 1.8 });
    ['#ffe066', '#ffffff', '#7fe9ff', '#ffb347'].forEach((col, i) => effects.push({ kind: 'ring', x: ev.x, y: ev.y, col, t: -i * .16, life: 1.2 + i * .1, grow: 1 + i * .35 }));
    spark(ev.x, ev.y, 90, golds, 24, 1.4, 2); spark(ev.x, ev.y, 50, golds, 8, 4.5, 1.5);
    floater(ev.x, ev.y, 'LEVEL UP!', '#ffe066', true);
    floater(ev.x, ev.y, `Level ${ev.level}`, '#ffffff', true, 'level', 108);
    if (own) kick(13, .8);
  }
  // A rebirth: a pillar and rings in the tier's colour, a fountain of sparks and a floating word; the player's own client
  // adds a screen shake (game.js adds the banner and the fanfare).
  function rebirthFx(ev) {
    const tier = Math.round(ev.value) || 1, rgb = window.Rebirth.rgb(tier), col = window.Rebirth.color(tier), own = ev.actor === Online.id;
    effects.push({ kind: 'rbPillar', x: ev.x, y: ev.y, t: 0, life: 2.6, rgb });
    [col, '#ffffff', col].forEach((c, i) => effects.push({ kind: 'ring', x: ev.x, y: ev.y, col: c, t: -i * .2, life: 1.3 + i * .15, grow: 1 + i * .4 }));
    spark(ev.x, ev.y, 70, [col, '#ffffff'], 20, 1.4, 2);
    floater(ev.x, ev.y, 'REBORN!', col, true);
    floater(ev.x, ev.y, window.Rebirth.title(tier), '#ffffff', true, 'level', 108);
    if (own) kick(11, .7);
  }
  function drawLevelFx(g, e) {
    const [sx, sy] = w2s(e.x, e.y), p = e.t / e.life;
    if (e.kind === 'rbPillar') Moments.pillar(g, sx, sy, String(e.rgb), Math.min(1, e.t / .3), 70 * (1 - p * .3) * (.96 + .04 * Math.sin(e.t * 9)), p < .5 ? 1 : 1 - (p - .5) / .5, e.t);
    else if (e.kind === 'luPillar') Moments.pillar(g, sx, sy, '255,206,92', Math.min(1, e.t / .22), 84 * (1 - p * .35) * (.95 + .05 * Math.sin(e.t * 9)), p < .55 ? 1 : 1 - (p - .55) / .45, e.t);
    else if (e.kind === 'luRays') Moments.rays(g, sx, sy - 46, '255,204,90', 120 + 700 * Math.min(1, e.t / .5), e.t * .5, (1 - p) * .85);
  }
  // Strokes are drawn as [width, colour, alpha, additive]: a dark outline keeps them readable on bright grass, additive
  // glow gives the light, and an opaque core carries the colour.
  const OUTLINE = '#1e0c32';
  function layers(g, list, fade, shrink, draw) {
    for (const [w, col, al, add] of list) { g.globalCompositeOperation = add ? 'lighter' : 'source-over'; g.globalAlpha = al * fade; g.strokeStyle = col; g.lineWidth = w * (1 - shrink); draw(); g.stroke(); }
    g.globalCompositeOperation = 'source-over';
  }
  function groundSkillFx(e) {
    return e.kind === 'skNova' || e.kind === 'skCleave' || e.kind === 'skWarFissure' || e.kind === 'skWarCharge' ||
      e.kind === 'skMageFireCast' || e.kind === 'skMageFireImpact' || e.kind === 'skMageMeteor' || e.kind === 'skMageBlink' ||
      e.kind === 'skAssassinLunge' || e.kind === 'skAssassinFan' || e.kind === 'skPriestBuff' ||
      e.kind === 'skPriestNova' || e.kind === 'skPriestHymn' || e.kind === 'skPriestSanctuary' ||
      ['skHunterRoll', 'skHunterBlast', 'skHunterRain', 'skHunterStorm'].includes(e.kind);
  }
  function drawStarfall(g, e, layer) {
    for (const st of e.stars) {         // stars fall above actors; the nova beneath them stays on the floor
      const q = (e.t - st.delay) / .3; if (q < 0 || q > 1.6) continue;
      const [qx, qy] = w2s(st.x, st.y), fall = Math.min(1, q);
      if (q <= 1 && layer === 'air') { const hx = qx + 140 * (1 - fall), hy = qy - 420 * (1 - fall) - 4; layers(g, [[12, OUTLINE, .3, 0], [8, e.glow, .6, 1], [3.5, '#ffffff', 1, 0]], 1, 0, () => { g.beginPath(); g.moveTo(hx + 70, hy - 210); g.lineTo(hx, hy); }); g.fillStyle = '#ffffff'; g.globalAlpha = 1; g.beginPath(); g.arc(hx, hy, 7, 0, 6.283); g.fill(); }
      else if (q > 1 && layer === 'floor') { const f2 = 1 - (q - 1) / .6; g.globalAlpha = f2; g.fillStyle = e.core; g.beginPath(); g.ellipse(qx, qy, 36 * (2 - f2), 17 * (2 - f2), 0, 0, 6.283); g.fill(); g.globalCompositeOperation = 'lighter'; g.fillStyle = e.glow; g.beginPath(); g.ellipse(qx, qy, 52 * (2 - f2), 24 * (2 - f2), 0, 0, 6.283); g.fill(); g.globalCompositeOperation = 'source-over'; }
    }
  }
  function drawAssassinKnife(g, x, y, dx, dy, scale = 1, color = '#e6d9ff') {
    const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, px = -uy, py = ux;
    g.save(); g.lineJoin = 'round';
    g.fillStyle = '#1d142c'; g.strokeStyle = '#1d142c'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x + ux * 28 * scale, y + uy * 28 * scale);
    g.lineTo(x - ux * 9 * scale + px * 7 * scale, y - uy * 9 * scale + py * 7 * scale);
    g.lineTo(x - ux * 18 * scale + px * 4 * scale, y - uy * 18 * scale + py * 4 * scale);
    g.lineTo(x - ux * 18 * scale - px * 4 * scale, y - uy * 18 * scale - py * 4 * scale);
    g.lineTo(x - ux * 9 * scale - px * 7 * scale, y - uy * 9 * scale - py * 7 * scale); g.closePath(); g.stroke();
    g.fillStyle = color; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x - ux * 8 * scale, y - uy * 8 * scale); g.lineTo(x + ux * 21 * scale, y + uy * 21 * scale); g.stroke();
    g.strokeStyle = '#af87dd'; g.lineWidth = 4; g.beginPath();
    g.moveTo(x - ux * 12 * scale + px * 10 * scale, y - uy * 12 * scale + py * 10 * scale);
    g.lineTo(x - ux * 12 * scale - px * 10 * scale, y - uy * 12 * scale - py * 10 * scale); g.stroke(); g.restore();
  }
  function drawHunterArrow(g, x, y, dx, dy, scale = 1, color = '#f3d492') {
    const n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n, px = -uy, py = ux;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#342519'; g.lineWidth = 5 * scale; g.beginPath();
    g.moveTo(x - ux * 30 * scale, y - uy * 30 * scale); g.lineTo(x + ux * 17 * scale, y + uy * 17 * scale); g.stroke();
    g.strokeStyle = color; g.lineWidth = 2.5 * scale; g.stroke();
    g.fillStyle = '#fff6d8'; g.strokeStyle = '#342519'; g.lineWidth = 2 * scale;
    g.beginPath(); g.moveTo(x + ux * 30 * scale, y + uy * 30 * scale);
    g.lineTo(x + ux * 13 * scale + px * 7 * scale, y + uy * 13 * scale + py * 7 * scale);
    g.lineTo(x + ux * 17 * scale, y + uy * 17 * scale);
    g.lineTo(x + ux * 13 * scale - px * 7 * scale, y + uy * 13 * scale - py * 7 * scale); g.closePath(); g.fill(); g.stroke();
    for (const side of [-1, 1]) { g.fillStyle = color; g.beginPath();
      g.moveTo(x - ux * 19 * scale, y - uy * 19 * scale);
      g.lineTo(x - ux * 32 * scale + px * side * 10 * scale, y - uy * 32 * scale + py * side * 10 * scale);
      g.lineTo(x - ux * 31 * scale, y - uy * 31 * scale); g.closePath(); g.fill(); }
    g.restore();
  }
  // Clip at the elevated attack plane, so ground depth decides which half
  // passes behind the body. No extra canvases or ground-cache invalidations.
  function clipFxHalf(g, y, back) {
    g.beginPath(); g.rect(-10000, back ? -10000 : y, 20000, back ? y + 10000 : 20000); g.clip();
  }
  const MELEE_HEIGHT = { slash: 26, dualSlash: 53, skCleave: 35, skCone: 26,
    skAssassinFan: 38, skAssassinCast: 48, skAssassinLunge: 24, skMageVolley: 48,
    skAura: 60, skMageWard: 72, skAssassinBuff: 56, skHunterBuff: 83 };
  const meleeHeight = e => MELEE_HEIGHT[e.kind];
  const fxOrigin = e => actorById(e.actor) || e;
  function drawMeleeFx(g, e, back) { Craft.soft(g, () => meleeFx(g, e, back), true); }
  function meleeFx(g, e, back) {
    if (e.t < 0) return;
    // The old fixed hero atlas contains its own painted rune slash. Modular
    // weapons and remote actors need the separate cue; heroSpr is not global eligibility.
    if ((e.kind === 'slash' || e.kind === 'dualSlash') && e.actor === Online.id && !isModular() && !warSpr && heroSpr) return;
    const origin = fxOrigin(e), [, sy] = w2s(origin.x, origin.y, meleeHeight(e));
    g.save(); clipFxHalf(g, sy, back);
    if (e.kind === 'slash') {
      const p = e.t / .32, a0 = e.a - 1.25, a1 = a0 + 2.5 * Math.min(1, p * 1.8);
      g.save(); g.lineCap = 'round';
      for (const [w, col, al] of [[16, '#59d9ff', .3], [8, '#bff6ff', .7], [3, '#ffffff', 1]]) {
        g.globalAlpha = al * (1 - p); g.strokeStyle = col; g.lineWidth = w * (1 - p * .5); g.beginPath();
        for (let i = 0; i <= 14; i++) { const a = lerp(a0, a1, i / 14), [sx, sy] = w2s(e.x + Math.cos(a) * 1.5, e.y + Math.sin(a) * 1.5, 26); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); }
        g.stroke();
      }
      g.restore();
    } else if (e.kind === 'dualSlash') {
      const fade = Math.max(0, 1 - e.t / .3);
      for (const side of [-1, 1]) {
        const [ax, ay] = w2s(e.x + Math.cos(e.a - side * .5) * .5, e.y + Math.sin(e.a - side * .5) * .5, side < 0 ? 45 : 62);
        const [bx, by] = w2s(e.x + Math.cos(e.a + side * .6) * 1.4, e.y + Math.sin(e.a + side * .6) * 1.4, side < 0 ? 62 : 45);
        g.save(); g.globalAlpha = fade; g.strokeStyle = '#cfb5fa'; g.lineWidth = 6 * fade; g.lineCap = 'round'; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
        g.strokeStyle = '#fff1ff'; g.lineWidth = 2; g.stroke(); g.restore();
      }
    } else drawSkillFx(g, e, 'air');
    g.restore();
  }
  function drawSkillFx(g, e, layer = 'air') {
    if (e.t < 0) return;
    if (layer === 'floor' && !groundSkillFx(e)) return;
    if (layer === 'air' && groundSkillFx(e) && !['skCleave', 'skMageFireImpact', 'skMageMeteor', 'skMageBlink', 'skAssassinLunge', 'skAssassinFan', 'skPriestBuff', 'skPriestNova', 'skPriestHymn', 'skPriestSanctuary', 'skHunterRoll', 'skHunterBlast', 'skHunterRain', 'skHunterStorm'].includes(e.kind) && !e.stars) return;
    const p = e.t / e.life, fade = 1 - p, [sx, sy] = w2s(e.x, e.y), U = 62.2, V = 31.1;       // pixels per world unit along the ellipse's axes
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    if (layer === 'air' && e.kind === 'skNova') { drawStarfall(g, e, 'air'); g.restore(); return; }
    if (e.kind === 'skNova') {
      const k = 1 - Math.pow(1 - Math.min(1, p * 1.6), 3), rx = U * e.r * k, ry = V * e.r * k, style = e.style;
      g.globalAlpha = fade * .3; g.fillStyle = e.glow; g.beginPath(); g.ellipse(sx, sy, rx, ry, 0, 0, 6.283); g.fill();
      const gr = g.createRadialGradient(sx, sy, 2, sx, sy, Math.max(4, rx)); gr.addColorStop(0, e.glow + '00'); gr.addColorStop(.7, e.glow + '44'); gr.addColorStop(1, e.glow + 'aa');
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = fade; g.fillStyle = gr; g.beginPath(); g.ellipse(sx, sy, rx, ry, 0, 0, 6.283); g.fill(); g.globalCompositeOperation = 'source-over';
      const ring = () => { g.beginPath(); g.ellipse(sx, sy, rx, ry, 0, 0, 6.283); };
      layers(g, [[22, OUTLINE, .3, 0], [16, e.glow, .5, 1], [8, e.core, .95, 0], [3, '#ffffff', 1, 0]], fade, p * .5, ring);
      if (style === 'warWhirl') {
        // Three steel blades circle the full damage radius, not merely the caster's feet.
        for (let blade = 0; blade < 3; blade++) {
          const end = e.t * 13 + blade * 2.094;
          layers(g, [[24, OUTLINE, .32, 0], [16, e.glow, .6, 1], [8, e.core, 1, 0], [3, '#ffffff', 1, 0]], fade, 0, () => {
            g.beginPath();
            for (let i = 0; i <= 13; i++) {
              const an = end - .95 + i * .95 / 13;
              const [x, y] = w2s(e.x + Math.cos(an) * e.r * k, e.y + Math.sin(an) * e.r * k, 33);
              i ? g.lineTo(x, y) : g.moveTo(x, y);
            }
          });
          const [tx, ty] = w2s(e.x + Math.cos(end) * e.r * k, e.y + Math.sin(end) * e.r * k, 33);
          g.globalAlpha = fade; g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(tx, ty - 10); g.lineTo(tx + 10, ty); g.lineTo(tx, ty + 10); g.lineTo(tx - 10, ty); g.fill();
        }
      } else if (style === 'mageStorm') {
        // Eight orbiting storm arms live on the floor plane and show the full five-unit hit area.
        for (let arm = 0; arm < 8; arm++) layers(g, [[15, OUTLINE, .3, 0], [9, e.glow, .55, 1], [3, e.core, 1, 0]], fade, 0, () => {
          g.beginPath();
          for (let i = 0; i <= 18; i++) {
            const f = .2 + i * .044, an = arm * .785 + e.t * 4 + f * 1.15;
            const x = sx + Math.cos(an) * rx * f, y = sy + Math.sin(an) * ry * f;
            i ? g.lineTo(x, y) : g.moveTo(x, y);
          }
        });
        for (let i = 0; i < 12; i++) {
          const an = i * 6.283 / 12 + e.t * 2, x = sx + Math.cos(an) * rx * .82, y = sy + Math.sin(an) * ry * .82;
          g.globalAlpha = fade * .9; g.fillStyle = i % 2 ? e.core : '#ffffff'; g.beginPath(); g.arc(x, y, 4, 0, 6.283); g.fill();
        }
      } else if (style === 'mageStarfield') {
        // A constellation map marks the whole distant field; falling stars are drawn in the air pass.
        for (let i = 0; i < 20; i++) {
          const an = i * 2.39996, f = Math.sqrt((i + .5) / 20) * .88;
          const x = sx + Math.cos(an) * rx * f, y = sy + Math.sin(an) * ry * f;
          g.globalAlpha = fade * .8; g.fillStyle = i % 3 ? e.core : '#ffffff';
          g.beginPath(); g.arc(x, y, i % 4 === 0 ? 4 : 2.5, 0, 6.283); g.fill();
          if (i % 3 === 0) { g.strokeStyle = e.glow; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 11, y); g.lineTo(x + 11, y); g.moveTo(x, y - 7); g.lineTo(x, y + 7); g.stroke(); }
        }
      } else if (style === 'assassinCyclone') {
        // The full hit radius stays on the ground plane, with six separate steel daggers.
        for (let blade = 0; blade < 6; blade++) {
          const an = blade * Math.PI / 3 + e.t * 13, r = e.r * Math.max(.15, k);
          const [x, y] = w2s(e.x + Math.cos(an) * r, e.y + Math.sin(an) * r, 6);
          const vx = -Math.sin(an), vy = Math.cos(an) * .52;
          layers(g, [[9, OUTLINE, .65, 0], [5, e.glow, .9, 1], [2.5, '#ffffff', 1, 0]], fade, 0, () => {
            g.beginPath(); g.moveTo(x - vx * 25, y - vy * 25); g.lineTo(x + vx * 25, y + vy * 25);
          });
          g.globalAlpha = fade; g.fillStyle = '#f5efff'; g.beginPath();
          g.moveTo(x + vx * 30, y + vy * 30); g.lineTo(x + vy * 7, y - vx * 7);
          g.lineTo(x - vx * 8, y - vy * 8); g.lineTo(x - vy * 7, y + vx * 7); g.closePath(); g.fill();
        }
      } else if (style === 'spiral') {
        for (let arm = 0; arm < 4; arm++) layers(g, [[10, OUTLINE, .3, 0], [6, e.core, .9, 0], [2.5, '#ffffff', 1, 0]], fade, 0, () => {
          g.beginPath(); const a0 = e.t * 11 + arm * 1.571;
          for (let i = 0; i <= 14; i++) { const an = a0 + i * .09, f = k * (.35 + i * .045); i ? g.lineTo(sx + Math.cos(an) * rx * f, sy + Math.sin(an) * ry * f) : g.moveTo(sx + Math.cos(an) * rx * f, sy + Math.sin(an) * ry * f); }
        });
      } else if (style === 'cracks' || style === 'warSlam' || style === 'warTitan') {
        layers(g, [[9, '#2a1408', .8, 0], [4, e.glow, .95, 1], [1.8, '#ffffff', 1, 0]], Math.min(1, fade * 1.6), 0, () => {
          g.beginPath(); for (const c of e.cracks) { const len = Math.min(1, k * 1.1) * c.len; let px = sx, py = sy; g.moveTo(px, py); for (const [f, o] of c.zig) { if (f > len) break; const an = c.a + o; px = sx + Math.cos(an) * rx * f, py = sy + Math.sin(an) * ry * f; g.lineTo(px, py); } }
        });
        if (style === 'warSlam') {
          // Broken stone lifts just inside the impact edge; the ring remains the true radius.
          for (let i = 0; i < 14; i++) {
            const an = i * 6.283 / 14, [x, y] = w2s(e.x + Math.cos(an) * e.r * k * .84, e.y + Math.sin(an) * e.r * k * .84, 4 + 36 * Math.sin(Math.PI * p));
            const size = (6 + i * 7 % 4 * 2.6) * (1 - p * .5), lift = Math.sin(Math.PI * Math.min(1, p * (1.05 + i % 3 * .12))), [gx, gy] = w2s(e.x + Math.cos(an) * e.r * k * .84, e.y + Math.sin(an) * e.r * k * .84);
            g.globalAlpha = fade * .34; g.drawImage(Craft.puff([176, 148, 116]), gx - 26 - 14 * p, gy - 20 - 22 * p, 52 + 28 * p, 34 + 26 * p); g.globalAlpha = Math.min(1, fade * 1.3); splinter(g, x + (i % 3 - 1) * 5, y - lift * (i * 11 % 5) * 5, size, i * 1.7 + (reducedMotion() ? 0 : e.t * (i % 2 ? 9 : -7)), ['#c9ad86', '#b3a294', '#a98c6b'][i % 3], ['#6f5a49', '#625a58', '#5a4637'][i % 3]);
          }
        } else if (style === 'warTitan') {
          // A second engraved circumference makes the capstone visibly larger than Ground Slam.
          layers(g, [[8, '#412709', .7, 0], [4, '#ffe27b', .95, 0], [1.5, '#ffffff', 1, 0]], fade, 0, () => {
            g.beginPath(); g.ellipse(sx, sy, rx * .75, ry * .75, 0, 0, 6.283);
          });
          for (let i = 0; i < 16; i++) {
            const an = i * 6.283 / 16, x = sx + Math.cos(an) * rx * .75, y = sy + Math.sin(an) * ry * .75;
            g.save(); g.translate(x, y); g.rotate(an); g.globalAlpha = fade;
            g.strokeStyle = '#fff6c8'; g.lineWidth = 3; g.beginPath(); g.moveTo(-8, -8); g.lineTo(0, 0); g.lineTo(8, -8); g.stroke(); g.restore();
          }
        }
      } else if (style === 'arrows') {
        g.globalAlpha = fade; g.strokeStyle = e.core; g.fillStyle = e.core; g.lineWidth = 3;
        for (let i = 0; i < 24; i++) { const an = i * 6.283 / 24, x = sx + Math.cos(an) * rx * k, y = sy + Math.sin(an) * ry * k;
          g.beginPath(); g.moveTo(x - Math.cos(an) * 24, y - Math.sin(an) * 24); g.lineTo(x, y); g.stroke();
          g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.cos(an - .4) * 13, y - Math.sin(an - .4) * 13); g.lineTo(x - Math.cos(an + .4) * 13, y - Math.sin(an + .4) * 13); g.closePath(); g.fill(); }
      } else {
        g.globalAlpha = fade * .7; g.strokeStyle = e.core; g.lineWidth = 2;
        for (let i = 0; i < 18; i++) { const an = i * 6.283 / 18 + e.a, r0 = .55 * k, r1 = k * 1.08; g.beginPath(); g.moveTo(sx + Math.cos(an) * rx * r0, sy + Math.sin(an) * ry * r0); g.lineTo(sx + Math.cos(an) * rx * r1, sy + Math.sin(an) * ry * r1); g.stroke(); }
      }
      if (e.stars) drawStarfall(g, e, 'floor');
    } else if (e.kind === 'skPriestMend' || e.kind === 'skPriestPrayer' || e.kind === 'skPriestHymn') {
      const targets = e.targets || [], hymn = e.kind === 'skPriestHymn', prayer = e.kind === 'skPriestPrayer';
      const origin = w2s(e.x, e.y, 65), reach = Math.min(1, e.t / (hymn ? .55 : .28));
      if (layer === 'floor') {
        // The hymn's broad reach belongs on the ground; only actual healed players receive light above it.
        const ring = Math.min(1, p * 2) * e.r;
        layers(g, [[8, OUTLINE, .27, 0], [4, e.glow, .43, 1], [1.5, e.core, .75, 0]], fade, 0, () => {
          g.beginPath(); g.ellipse(sx, sy, U * ring, V * ring, 0, 0, 6.283);
        });
      } else {
        const [ox, oy] = origin;
        if (prayer || hymn) {
          for (let i = 0; i < (hymn ? 12 : 6); i++) {
            const an = i * 6.283 / (hymn ? 12 : 6) + e.t * (hymn ? .7 : 1.8), rr = 30 + (hymn ? 30 : 13) * Math.sin(Math.PI * Math.min(1, p));
            g.globalAlpha = fade * .72; g.fillStyle = i % 2 ? e.core : e.glow;
            g.beginPath(); g.arc(ox + Math.cos(an) * rr, oy + Math.sin(an) * rr * .55 - 13 * p, hymn ? 4 : 3, 0, 6.283); g.fill();
          }
        }
        targets.forEach((target, i) => {
          const [tx, ty] = w2s(target.x, target.y, 65), same = Math.hypot(tx - ox, ty - oy) < 6;
          if (!same) layers(g, [[prayer || hymn ? 17 : 18, OUTLINE, .45, 0], [prayer || hymn ? 10 : 11, e.glow, .75, 1], [prayer || hymn ? 4 : 5, e.core, 1, 0]], fade, 0, () => {
            g.beginPath(); g.moveTo(ox, oy - 8); g.quadraticCurveTo((ox + tx) / 2, Math.min(oy, ty) - (hymn ? 100 : prayer ? 67 : 43), ox + (tx - ox) * reach, oy + (ty - oy) * reach - 8);
          });
          const q = Math.max(0, (e.t - i * (hymn ? .1 : .05)) / (hymn ? .7 : .42));
          if (q <= 1) {
            layers(g, [[9, OUTLINE, .25, 0], [5, e.glow, .72, 1], [2, e.core, 1, 0]], (1 - q) * fade, 0, () => {
              g.beginPath(); g.ellipse(tx, ty + 45 * (1 - q), 23 + q * (hymn ? 37 : 20), 11 + q * (hymn ? 16 : 9), 0, 0, 6.283);
            });
            if (hymn) {
              const gr = g.createLinearGradient(tx, ty - 126, tx, ty + 28);
              gr.addColorStop(0, e.glow + '00'); gr.addColorStop(1, e.core + '77');
              g.globalAlpha = (1 - q) * .28; g.fillStyle = gr; g.fillRect(tx - 25, ty - 126, 50, 154);
            }
            if (prayer || hymn) layers(g, [[7, OUTLINE, .35, 0], [3.5, e.core, 1, 0]], fade * (1 - q * .5), 0, () => {
              g.beginPath(); g.moveTo(tx - 13, ty); g.lineTo(tx + 13, ty);
              g.moveTo(tx, ty - 13); g.lineTo(tx, ty + 13);
            });
          }
        });
        if (!targets.length) { g.globalAlpha = fade * .5; g.strokeStyle = e.glow; g.lineWidth = 3;
          g.beginPath(); g.arc(ox, oy, 20 + p * 18, 0, 6.283); g.stroke(); }
      }
    } else if (e.kind === 'skPriestSmite' || e.kind === 'skPriestSearing') {
      const searing = e.kind === 'skPriestSearing', [x, y] = w2s(e.x, e.y, 48), land = Math.min(1, e.t / .19);
      const top = y - (searing ? 290 : 360), head = top + (y - top) * land;
      layers(g, [[searing ? 28 : 23, OUTLINE, .38, 0], [searing ? 19 : 15, e.glow, .7, 1], [searing ? 8 : 6, e.core, 1, 0], [2.5, '#ffffff', 1, 0]], fade, 0, () => {
        g.beginPath(); g.moveTo(x + (searing ? 38 : -29) * (1 - land), top); g.lineTo(x, head);
      });
      if (e.t >= .14) {
        const q = (e.t - .14) / (e.life - .14);
        for (let i = 0; i < (searing ? 10 : 8); i++) {
          const an = i * 6.283 / (searing ? 10 : 8), r = 12 + q * (searing ? 75 : 57);
          layers(g, [[7, e.glow, .6, 1], [2.5, e.core, 1, 0]], (1 - q) * fade, 0, () => {
            g.beginPath(); g.moveTo(x + Math.cos(an) * r * .45, y + Math.sin(an) * r * .45);
            g.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r);
          });
        }
      }
      if (searing && e.heal > 0) {
        const [tx, ty] = w2s(e.to.x, e.to.y, 62), travel = Math.min(1, Math.max(0, (e.t - .18) / .34));
        if (travel > 0) layers(g, [[17, OUTLINE, .35, 0], [11, '#57db9b', .72, 1], [4, '#d8ffe4', 1, 0]], fade, 0, () => {
          g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + tx) / 2, Math.min(y, ty) - 78, x + (tx - x) * travel, y + (ty - y) * travel);
        });
      }
    } else if (e.kind === 'skPriestBuff') {
      const ward = e.style === 'wardoflight', color = ward ? '#93dfff' : '#ffcc6d', r = e.r * Math.min(1, p * 2.3);
      if (layer === 'floor') {
        g.globalAlpha = fade * .1; g.fillStyle = color; g.beginPath(); g.ellipse(sx, sy, U * r, V * r, 0, 0, 6.283); g.fill();
        layers(g, [[10, OUTLINE, .28, 0], [6, color, .67, 1], [2.5, e.core, .95, 0]], fade, p * .35, () => {
          g.beginPath(); g.ellipse(sx, sy, U * r, V * r, 0, 0, 6.283);
        });
      } else {
        const all = [{ x: e.x, y: e.y }, ...(e.targets || [])];
        for (const target of all) {
          const [x, y] = w2s(target.x, target.y, 64), grow = Math.min(1, p * 3);
          if (target !== all[0]) layers(g, [[8, color, .4, 1], [2.5, e.core, .9, 0]], fade, 0, () => {
            g.beginPath(); g.moveTo(sx, sy - 68); g.lineTo(x, y);
          });
          layers(g, [[12, OUTLINE, .4, 0], [7, color, .75, 1], [2.5, e.core, 1, 0]], fade, 0, () => {
            g.beginPath();
            if (ward) { g.moveTo(x, y - 48 * grow); g.lineTo(x + 34 * grow, y - 26 * grow); g.lineTo(x + 26 * grow, y + 17 * grow); g.lineTo(x, y + 39 * grow); g.lineTo(x - 26 * grow, y + 17 * grow); g.lineTo(x - 34 * grow, y - 26 * grow); g.closePath(); }
            else { for (let i = 0; i <= 8; i++) { const an = i * 6.283 / 8; const xx = x + Math.cos(an) * 44 * grow, yy = y + Math.sin(an) * 44 * grow; i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.moveTo(x - 18, y); g.lineTo(x + 18, y); g.moveTo(x, y - 18); g.lineTo(x, y + 18); }
          });
        }
      }
    } else if (e.kind === 'skPriestNova') {
      const grow = 1 - Math.pow(1 - Math.min(1, p * 2.5), 3);
      if (layer === 'floor') {
        for (const [r, color, delay] of [[e.r, '#ffcb65', 0], [e.healR, '#8dffc9', .12]]) {
          const q = Math.max(0, Math.min(1, (e.t - delay) / (e.life - delay)));
          if (e.t < delay) continue;
          const k = 1 - Math.pow(1 - Math.min(1, q * 2.5), 3), f = 1 - q;
          g.globalAlpha = f * (r === e.r ? .2 : .12); g.fillStyle = color;
          g.beginPath(); g.ellipse(sx, sy, U * r * k, V * r * k, 0, 0, 6.283); g.fill();
          layers(g, [[14, OUTLINE, .3, 0], [8, color, .7, 1], [3, '#ffffff', .95, 0]], f, q * .4, () => {
            g.beginPath(); g.ellipse(sx, sy, U * r * k, V * r * k, 0, 0, 6.283);
          });
        }
      } else {
        const n = e.style === 'wrath' ? 14 : 9;
        for (let i = 0; i < n; i++) {
          const an = i * 6.283 / n, r = e.r * (.5 + (i % 3) * .22) * grow;
          const [x, y] = w2s(e.x + Math.cos(an) * r, e.y + Math.sin(an) * r, 32);
          const h = (e.style === 'wrath' ? 150 : 95) * Math.sin(Math.PI * Math.min(1, p));
          layers(g, [[11, e.glow, .27, 1], [4, e.core, .76, 0]], fade * .65, 0, () => {
            g.beginPath(); g.moveTo(x, y - h); g.lineTo(x, y - 5);
          });
        }
        for (const target of e.targets || []) {
          const [x, y] = w2s(target.x, target.y, 46);
          layers(g, [[12, '#327e63', .3, 0], [7, '#8dffc9', .7, 1], [2.5, '#ffffff', 1, 0]], fade, 0, () => {
            g.beginPath(); g.arc(x, y, 19 + p * 28, 0, 6.283);
          });
        }
      }
    } else if (e.kind === 'skPriestSanctuary') {
      if (layer === 'floor') {
        const r = 1.1 * Math.min(1, p * 3);
        layers(g, [[10, OUTLINE, .25, 0], [6, e.glow, .7, 1], [2, '#ffffff', 1, 0]], fade, 0, () => {
          g.beginPath(); g.ellipse(sx, sy, U * r, V * r, 0, 0, 6.283);
        });
        for (let i = 0; i < 8; i++) { const an = i * .785;
          g.globalAlpha = fade * .6; g.strokeStyle = e.glow; g.lineWidth = 3; g.beginPath();
          g.moveTo(sx + Math.cos(an) * 25, sy + Math.sin(an) * 12);
          g.lineTo(sx + Math.cos(an) * 58, sy + Math.sin(an) * 29); g.stroke(); }
      } else {
        const [x, y] = w2s(e.x, e.y, 69), h = 200 * Math.min(1, p * 2);
        const gr = g.createLinearGradient(x, y - h, x, y + 40); gr.addColorStop(0, e.glow + '00'); gr.addColorStop(1, e.core + 'aa');
        g.globalAlpha = fade * .43; g.fillStyle = gr; g.beginPath(); g.moveTo(x - 23, y - h); g.lineTo(x + 23, y - h); g.lineTo(x + 65, y + 35); g.lineTo(x - 65, y + 35); g.closePath(); g.fill();
        layers(g, [[12, OUTLINE, .3, 0], [7, e.glow, .65, 1], [2, '#ffffff', 1, 0]], fade, 0, () => {
          g.beginPath(); g.arc(x, y - 58, 38 + p * 15, 0, 6.283);
        });
      }
    } else if (e.kind === 'skPriestCrown') {
      const [x, y] = w2s(e.x, e.y, 115);
      for (let i = 0; i < 12; i++) { const an = i * 6.283 / 12, len = 50 + Math.sin(Math.PI * p) * 96;
        layers(g, [[10, OUTLINE, .3, 0], [6, e.glow, .55, 1], [2, '#ffffff', .9, 0]], fade, 0, () => {
          g.beginPath(); g.moveTo(x + Math.cos(an) * 27, y + Math.sin(an) * 18);
          g.lineTo(x + Math.cos(an) * len, y + Math.sin(an) * len * .55);
        });
      }
    } else if (e.kind === 'skHunterDraw') {
      const [x, y] = w2s(e.x, e.y, 58), [dx, dy] = projDir(Math.cos(e.a), Math.sin(e.a));
      const side = [-dy, dx], pull = 22 * (1 - Math.min(1, p * 3));
      layers(g, [[11, OUTLINE, .5, 0], [6, e.glow, .7, 1], [2.5, e.core, 1, 0]], fade, 0, () => {
        g.beginPath(); g.moveTo(x + dx * 28 + side[0] * 25, y + dy * 28 + side[1] * 25);
        g.quadraticCurveTo(x + dx * (65 - pull), y + dy * (65 - pull), x + dx * 28 - side[0] * 25, y + dy * 28 - side[1] * 25);
      });
      const count = e.count || 1;
      for (let i = 0; i < count; i++) {
        const an = e.a + (i - (count - 1) / 2) * e.spread / Math.max(1, count - 1);
        const [ux, uy] = projDir(Math.cos(an), Math.sin(an)), ax = x + ux * (42 + p * 48), ay = y + uy * (42 + p * 48);
        g.globalAlpha = fade; drawHunterArrow(g, ax, ay, ux, uy,
          e.style === 'powershot' ? 1.15 : .8, e.core);
      }
    } else if (e.kind === 'skHunterImpact') {
      const [x, y] = w2s(e.x, e.y, 43), power = e.style === 'powershot', pierce = e.style === 'piercingarrow';
      layers(g, [[power ? 19 : 12, OUTLINE, .4, 0], [power ? 12 : 7, e.glow, .7, 1], [3, e.core, 1, 0]], fade, 0, () => {
        g.beginPath(); g.arc(x, y, (power ? 23 : 14) + p * (power ? 52 : 29), 0, 6.283);
        for (let i = 0; i < (pierce ? 4 : 8); i++) { const an = i * 6.283 / (pierce ? 4 : 8);
          g.moveTo(x + Math.cos(an) * (17 + p * 20), y + Math.sin(an) * (17 + p * 20));
          g.lineTo(x + Math.cos(an) * (36 + p * 48), y + Math.sin(an) * (36 + p * 48)); }
      });
      if (pierce) { g.globalAlpha = fade; drawHunterArrow(g, x + p * 72, y, 1, 0, .75, e.core); }
    } else if (e.kind === 'skHunterBlast') {
      const grow = 1 - Math.pow(1 - Math.min(1, p * 2.5), 3), rx = U * e.r * grow, ry = V * e.r * grow;
      if (layer === 'floor') {
        g.globalAlpha = fade * .32; g.fillStyle = e.glow; g.beginPath(); g.ellipse(sx, sy, rx, ry, 0, 0, 6.283); g.fill();
        layers(g, [[17, '#542817', .55, 0], [9, e.glow, .85, 1], [3, e.core, 1, 0]], fade, 0, () => {
          g.beginPath(); g.ellipse(sx, sy, rx, ry, 0, 0, 6.283); });
      } else { const [x, y] = w2s(e.x, e.y, 42);
        for (let i = 0; i < 12; i++) { const an = i * 2.39996, d = 17 + p * 115;
          g.globalAlpha = fade * .8; g.fillStyle = i % 3 ? e.glow : '#fff6c8'; g.beginPath();
          g.arc(x + Math.cos(an) * d, y + Math.sin(an) * d * .65 - 30 * (1 - p), 4 + i % 3 * 2, 0, 6.283); g.fill(); }
      }
    } else if (e.kind === 'skHunterRoll') {
      const who = actorById(e.actor);
      const [bx, by] = w2s(e.x, e.y, 4), [tx, ty] = who ? w2s(who.x, who.y, 4) : [bx, by];
      if (layer === 'floor') {
        layers(g, [[22, '#233223', .32, 0], [10, e.glow, .38, 1], [3, e.core, .72, 0]], fade, 0, () => {
          g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); });
        for (let i = 0; i < 5; i++) { const f = (i + 1) / 6;
          g.globalAlpha = fade * (1 - f) * .55; g.fillStyle = e.glow; g.beginPath();
          g.ellipse(bx + (tx - bx) * f, by + (ty - by) * f, 23 - i * 2, 8 - i, 0, 0, 6.283); g.fill(); }
      } else if (who) { const [x, y] = w2s(who.x, who.y, 58);
        layers(g, [[8, OUTLINE, .35, 0], [4, e.glow, .7, 1], [2, e.core, .9, 0]], fade, 0, () => {
          g.beginPath(); g.arc(x, y, 36, -2.2 + p * 8, .9 + p * 8); });
      }
    } else if (e.kind === 'skHunterRain') {
      if (layer === 'floor') {
        g.globalAlpha = fade * .14; g.fillStyle = e.glow; g.beginPath(); g.ellipse(sx, sy, U * e.r, V * e.r, 0, 0, 6.283); g.fill();
        layers(g, [[10, OUTLINE, .4, 0], [5, e.glow, .8, 1], [2, e.core, 1, 0]], fade, 0, () => {
          g.beginPath(); g.ellipse(sx, sy, U * e.r, V * e.r, 0, 0, 6.283);
          g.moveTo(sx - 25, sy); g.lineTo(sx + 25, sy); g.moveTo(sx, sy - 13); g.lineTo(sx, sy + 13); });
        for (const ar of e.arrows) { const q = (e.t - ar.delay) / .33;
          if (q < 1 || q > 1.65) continue; const [x, y] = w2s(ar.x, ar.y);
          g.globalAlpha = (1.65 - q) * .55; g.fillStyle = e.core; g.beginPath(); g.ellipse(x, y, 10 + (q - 1) * 12, 5 + (q - 1) * 6, 0, 0, 6.283); g.fill(); }
      } else for (const ar of e.arrows) { const q = (e.t - ar.delay) / .33; if (q < 0 || q > 1) continue;
        const [x, y] = w2s(ar.x, ar.y, 42), fall = 1 - q;
        layers(g, [[8, OUTLINE, .35, 0], [4, e.glow, .5, 1]], 1, 0, () => {
          g.beginPath(); g.moveTo(x + 85 * fall, y - 230 * fall - 80); g.lineTo(x, y - 230 * fall); });
        drawHunterArrow(g, x, y - 230 * fall, -.35, 1, .65, e.core);
      }
    } else if (e.kind === 'skHunterStorm') {
      const reach = e.r * (1 - Math.pow(1 - Math.min(1, p * 2.5), 3));
      if (layer === 'floor') {
        g.globalAlpha = fade * .12; g.fillStyle = e.glow; g.beginPath(); g.ellipse(sx, sy, U * reach, V * reach, 0, 0, 6.283); g.fill();
        layers(g, [[15, OUTLINE, .3, 0], [8, e.glow, .65, 1], [3, e.core, .9, 0]], fade, 0, () => {
          g.beginPath(); g.ellipse(sx, sy, U * reach, V * reach, 0, 0, 6.283); });
      } else for (let i = 0; i < (e.capstone ? 48 : 36); i++) {
        const an = i * 2.39996, fraction = .38 + (i % 5) * .14;
        const dist = reach * fraction, xw = e.x + Math.cos(an) * dist, yw = e.y + Math.sin(an) * dist;
        const [x, y] = w2s(xw, yw, 30 + i % 4 * 8);
        g.globalAlpha = fade * (.6 + .4 * fraction);
        { const [ux, uy] = projDir(Math.cos(an), Math.sin(an)); drawHunterArrow(g, x, y, ux, uy, i % 3 ? .56 : .7, i % 4 ? e.core : '#fff9dd'); }
      }
    } else if (e.kind === 'skHunterBuff') {
      const [x, y] = w2s(e.x, e.y, 83), size = 30 + p * 30;
      if (e.style === 'huntersmark') {
        layers(g, [[10, OUTLINE, .45, 0], [5, e.glow, .8, 1], [2, e.core, 1, 0]], fade, 0, () => {
          g.beginPath(); g.arc(x, y, size, 0, 6.283);
          for (const an of [0, 1.571, 3.142, 4.713]) { g.moveTo(x + Math.cos(an) * (size + 7), y + Math.sin(an) * (size + 7));
            g.lineTo(x + Math.cos(an) * (size + 24), y + Math.sin(an) * (size + 24)); } });
      } else if (e.style === 'rapidfire') {
        for (let i = 0; i < 5; i++) { const yy = y - 64 + i * 29;
          layers(g, [[10, OUTLINE, .4, 0], [5, e.glow, .75, 1], [2, e.core, 1, 0]], fade, 0, () => {
            g.beginPath(); g.moveTo(x - 68 - p * 60, yy); g.lineTo(x + 20 + p * 60, yy);
            g.lineTo(x + p * 60, yy - 11); g.moveTo(x + 20 + p * 60, yy); g.lineTo(x + p * 60, yy + 11); }); }
      } else {
        layers(g, [[11, OUTLINE, .42, 0], [6, e.glow, .78, 1], [2.5, e.core, 1, 0]], fade, 0, () => {
          g.beginPath(); g.moveTo(x - size * 1.5, y); g.quadraticCurveTo(x, y - size, x + size * 1.5, y);
          g.quadraticCurveTo(x, y + size, x - size * 1.5, y); g.moveTo(x + 12, y); g.arc(x, y, 12, 0, 6.283); });
      }
    } else if (e.kind === 'skAssassinCast') {
      const n = e.count || 3, ring = e.spread >= 6.27, reach = .5 + Math.min(1, p * 2.5) * 1.2;
      for (let i = 0; i < n; i++) {
        const an = e.a + (ring ? i * 6.283 / n : (i - (n - 1) / 2) * e.spread / Math.max(1, n - 1));
        const dx = Math.cos(an), dy = Math.sin(an), [x, y] = w2s(e.x + dx * reach, e.y + dy * reach, 48), [ux, uy] = projDir(dx, dy);
        layers(g, [[5, e.glow, .55, 1], [2, e.core, .9, 0]], fade, 0, () => {
          g.beginPath(); g.moveTo(sx + ux * 19, sy - 48 + uy * 19); g.lineTo(x, y);
        });
        g.globalAlpha = fade; drawAssassinKnife(g, x, y, ux, uy, ring ? .67 : .8, e.core);
      }
    } else if (e.kind === 'skAssassinImpact') {
      const [x, y] = w2s(e.x, e.y, 43);
      for (let i = 0; i < 5; i++) {
        const an = i * 2.399, d = 10 + p * 29;
        layers(g, [[7, e.glow, .65, 1], [2.5, e.core, 1, 0]], fade, 0, () => {
          g.beginPath(); g.moveTo(x + Math.cos(an) * d * .35, y + Math.sin(an) * d * .35);
          g.lineTo(x + Math.cos(an) * d, y + Math.sin(an) * d);
        });
      }
    } else if (e.kind === 'skAssassinLunge') {
      const who = actorById(e.actor);
      const [bx, by] = w2s(e.x, e.y, 5), [tx, ty] = who ? w2s(who.x, who.y, 5) : [bx, by];
      const moved = Math.hypot(tx - bx, ty - by) > 6;
      if (layer === 'floor') {
        layers(g, [[18, '#251438', .52, 0], [9, e.glow, .46, 1], [3, e.core, .85, 0]], fade, 0, () => {
          g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty);
        });
        for (let i = 0; i < 4; i++) {
          const f = (i + .5) / 4, x = bx + (tx - bx) * f, y = by + (ty - by) * f;
          g.globalAlpha = fade * .65; g.fillStyle = e.glow; g.beginPath(); g.ellipse(x, y, 12, 5, 0, 0, 6.283); g.fill();
        }
      } else if (moved) {
        const [x, y] = w2s(who.x, who.y, 48), dx = Math.cos(e.a), dy = Math.sin(e.a) * .55;
        layers(g, [[17, OUTLINE, .5, 0], [10, e.glow, .7, 1], [4, '#ffffff', 1, 0]], fade, 0, () => {
          g.beginPath(); g.moveTo(x - dx * 44 + dy * 20, y - dy * 44 - dx * 20);
          g.lineTo(x + dx * 44 - dy * 20, y + dy * 44 + dx * 20);
        });
      }
    } else if (e.kind === 'skAssassinFlurry') {
      const [x, y] = w2s(e.x, e.y, 47), an = e.index * 1.571 + .55, dx = Math.cos(an), dy = Math.sin(an), len = 52;
      layers(g, [[17, OUTLINE, .5, 0], [10, e.glow, .75, 1], [4, '#ffffff', 1, 0]], fade, 0, () => {
        g.beginPath(); g.moveTo(x - dx * len, y - dy * len); g.lineTo(x + dx * len, y + dy * len);
      });
      g.globalAlpha = fade; g.fillStyle = e.core; g.font = '20px "Jua", sans-serif'; g.textAlign = 'center';
      g.fillText(String(e.index + 1), x + Math.cos(an + 1.571) * 58, y + Math.sin(an + 1.571) * 58);
    } else if (e.kind === 'skAssassinAssassinate') {
      const [x, y] = w2s(e.x, e.y, 45), charge = Math.min(1, e.t / .23), blow = Math.max(0, (e.t - .22) / .5);
      if (e.t < .23) {
        layers(g, [[8, OUTLINE, .5, 0], [4, e.glow, .9, 1], [2, e.core, 1, 0]], charge, 0, () => {
          g.beginPath(); g.arc(x, y, 67 - charge * 37, 0, 6.283);
          for (let i = 0; i < 4; i++) { const an = i * 1.571; g.moveTo(x + Math.cos(an) * 42, y + Math.sin(an) * 42); g.lineTo(x + Math.cos(an) * 23, y + Math.sin(an) * 23); }
        });
      } else {
        layers(g, [[32, OUTLINE, .6, 0], [21, e.glow, .7, 1], [9, e.core, 1, 0], [3, '#ffffff', 1, 0]], 1 - blow, 0, () => {
          g.beginPath(); g.moveTo(x - 96, y + 60); g.lineTo(x + 96, y - 60);
        });
        g.globalAlpha = (1 - blow) * .45; g.fillStyle = e.glow; g.beginPath(); g.arc(x, y, 25 + blow * 55, 0, 6.283); g.fill();
      }
    } else if (e.kind === 'skAssassinBuff') {
      const [x, y] = w2s(e.x, e.y, 56), rise = Math.min(1, p * 2.4);
      if (e.style === 'dodge') {
        for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
          const ox = side * (27 + i * 16 + rise * 12), oy = -i * 25;
          layers(g, [[8, OUTLINE, .45, 0], [4, e.glow, .9, 1], [2, e.core, 1, 0]], fade, 0, () => {
            g.beginPath(); g.moveTo(x + ox - side * 10, y + oy - 10); g.lineTo(x + ox, y + oy);
            g.lineTo(x + ox - side * 10, y + oy + 10);
          });
        }
      } else if (e.style === 'haste') {
        for (let i = 0; i < 5; i++) {
          const ox = (i - 2) * 22, top = 54 + rise * (25 + i % 2 * 20);
          layers(g, [[12, OUTLINE, .45, 0], [6, e.glow, .7, 1], [2, e.core, 1, 0]], fade, 0, () => {
            g.beginPath(); g.moveTo(x + ox - 15, y + 48); g.quadraticCurveTo(x + ox + 20, y - top * .5, x + ox, y - top);
          });
        }
      } else {
        layers(g, [[13, OUTLINE, .45, 0], [7, e.glow, .7, 1], [2, e.core, 1, 0]], fade, 0, () => {
          g.beginPath(); g.arc(x, y, 45 - rise * 19, 0, 6.283);
          g.moveTo(x - 58, y); g.lineTo(x - 22, y); g.moveTo(x + 22, y); g.lineTo(x + 58, y);
          g.moveTo(x, y - 58); g.lineTo(x, y - 22); g.moveTo(x, y + 22); g.lineTo(x, y + 58);
        });
      }
    } else if (e.kind === 'skAssassinFan') {
      const start = e.a - e.arc / 2, [ox, oy] = w2s(e.x, e.y, 5);
      if (layer === 'floor') {
        g.globalAlpha = fade * .17; g.fillStyle = e.glow; g.beginPath(); g.moveTo(ox, oy);
        for (let i = 0; i <= 24; i++) { const an = start + e.arc * i / 24, [x, y] = w2s(e.x + Math.cos(an) * e.r, e.y + Math.sin(an) * e.r, 5); g.lineTo(x, y); }
        g.closePath(); g.fill();
        layers(g, [[4, e.glow, .7, 1], [1.5, e.core, .9, 0]], fade, 0, () => {
          g.beginPath(); for (let i = 0; i <= 24; i++) { const an = start + e.arc * i / 24, [x, y] = w2s(e.x + Math.cos(an) * e.r, e.y + Math.sin(an) * e.r, 5); i ? g.lineTo(x, y) : g.moveTo(x, y); }
        });
      } else {
        for (let i = 0; i < 15; i++) {
          const delay = i * .027, q = (e.t - delay) / .43; if (q < 0 || q > 1) continue;
          const an = start + e.arc * (i + .5) / 15, r = e.r * Math.min(1, q * 1.25);
          const [x, y] = w2s(e.x + Math.cos(an) * r, e.y + Math.sin(an) * r, 38);
          const [bx, by] = w2s(e.x + Math.cos(an) * Math.max(0, r - .65), e.y + Math.sin(an) * Math.max(0, r - .65), 38);
          layers(g, [[11, OUTLINE, .45, 0], [6, e.glow, .62, 1], [2.5, e.core, 1, 0]], (1 - q) * fade, 0, () => { g.beginPath(); g.moveTo(bx, by); g.lineTo(x, y); });
          g.globalAlpha = (1 - q) * fade; drawAssassinKnife(g, x, y, Math.cos(an), Math.sin(an) * .55, .65, i % 2 ? '#efe4ff' : '#ffb7dc');
        }
      }
    } else if (e.kind === 'skMageVolley') {
      const n = e.count || 2, spread = e.spread || .28, reach = 48 + Math.min(1, p * 3) * 90;
      for (let i = 0; i < n; i++) {
        const an = e.a + (i - (n - 1) / 2) * spread / Math.max(1, n - 1), dx = Math.cos(an), dy = Math.sin(an);
        const [x, y] = w2s(e.x + dx * reach / 62, e.y + dy * reach / 62, 48), [ux, uy] = projDir(dx, dy);
        layers(g, [[15, OUTLINE, .35, 0], [10, e.glow, .6, 1], [4, e.core, 1, 0]], fade, 0, () => {
          g.beginPath(); g.moveTo(x - ux * 34, y - uy * 34); g.lineTo(x + ux * 14, y + uy * 14);
        });
        g.globalAlpha = fade; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, n === 2 ? 5 : 3.5, 0, 6.283); g.fill();
      }
    } else if (e.kind === 'skMageFireCast') {
      const [x, y] = w2s(e.x, e.y, 68), r = 20 + 16 * Math.sin(Math.min(1, p * 2) * Math.PI);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = fade;
      const fire = g.createRadialGradient(x, y, 2, x, y, r * 2); fire.addColorStop(0, '#ffffff'); fire.addColorStop(.3, e.core); fire.addColorStop(.7, e.glow + 'bb'); fire.addColorStop(1, e.glow + '00');
      g.fillStyle = fire; g.beginPath(); g.arc(x, y, r * 2, 0, 6.283); g.fill();
      for (let i = 0; i < 6; i++) {
        const an = i * 1.047 + e.t * 6; g.fillStyle = i % 2 ? e.core : '#ffffff'; g.globalAlpha = fade * .8;
        g.beginPath(); g.arc(x + Math.cos(an) * r, y + Math.sin(an) * r * .6, 3, 0, 6.283); g.fill();
      }
    } else if (e.kind === 'skMageBoltImpact') {
      const r = (e.style === 'twinbolt' ? 28 : 21) * (1 - p * .35);
      for (let i = 0; i < 6; i++) {
        const an = i * 1.047 + .2, [x, y] = w2s(e.x, e.y, 40);
        layers(g, [[8, e.glow, .55, 1], [3, e.core, 1, 0]], fade, 0, () => { g.beginPath(); g.moveTo(x + Math.cos(an) * 6, y + Math.sin(an) * 6); g.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r); });
      }
    } else if (e.kind === 'skMageWard') {
      const calm = reducedMotion(), [x, y] = w2s(e.x, e.y);
      g.save(); g.translate(x, y); g.globalAlpha = fade * .65;
      const grow = calm ? 1 : .8 + p * .3;
      g.translate(0, -72); g.scale(grow, grow); g.translate(0, 72);
      g.drawImage(mageWardArt().mist, -112, -220, 224, 320); g.restore();
    } else if (e.kind === 'skMageBlink') {
      const who = actorById(e.actor), to = who || { x: e.x, y: e.y };
      const [bx, by] = w2s(e.x, e.y, 6), [tx, ty] = w2s(to.x, to.y, 6), moved = Math.hypot(tx - bx, ty - by) > 8;
      if (layer === 'floor') {
        for (const [x, y, scale] of [[bx, by, 1], ...(moved ? [[tx, ty, 1.2]] : [])]) {
          layers(g, [[8, OUTLINE, .28, 0], [5, e.glow, .7, 1], [2, e.core, 1, 0]], fade, p * .45, () => { g.beginPath(); g.ellipse(x, y, 25 * scale + p * 10, 12 * scale + p * 5, 0, 0, 6.283); });
        }
      } else if (moved) {
        layers(g, [[16, e.glow, .25, 1], [4, e.core, .8, 0]], fade, 0, () => { g.beginPath(); g.moveTo(bx, by - 48); g.lineTo(tx, ty - 48); });
        for (const [x, y] of [[bx, by], [tx, ty]]) {
          g.globalAlpha = fade * .65; g.strokeStyle = e.core; g.lineWidth = 2;
          g.beginPath(); g.moveTo(x - 12, y - 88); g.lineTo(x, y - 105); g.lineTo(x + 12, y - 88); g.stroke();
        }
      }
    } else if (e.kind === 'skMageLightning') {
      const pts = e.path.map(q => w2s(q.x, q.y, 58)), strength = Math.min(1, Math.max(0, e.t / .06)) * fade;
      layers(g, [[24, OUTLINE, .3, 0], [16, e.glow, .6, 1], [7, e.core, 1, 0], [2.5, '#ffffff', 1, 0]], strength, p * .3, () => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); });
      for (let i = 2; i < pts.length - 1; i += 2) {
        const [x, y] = pts[i], side = i % 4 ? 1 : -1;
        layers(g, [[4, e.glow, .7, 1], [1.5, '#ffffff', 1, 0]], strength, 0, () => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + side * 25, y - 18); g.lineTo(x + side * 38, y - 9); });
      }
    } else if (e.kind === 'skMageDrain') {
      const [ax, ay] = w2s(e.from.x, e.from.y, 64), [bx, by] = w2s(e.to.x, e.to.y, 64);
      layers(g, [[20, OUTLINE, .28, 0], [12, e.glow, .52, 1], [4, e.core, .9, 0]], fade, 0, () => { g.beginPath(); g.moveTo(ax, ay); g.bezierCurveTo(ax, ay - 65, bx, by - 65, bx, by); });
      for (let i = 0; i < 7; i++) {
        const q = (e.t * 2.4 + i / 7) % 1, x = (1 - q) ** 3 * ax + 3 * (1 - q) ** 2 * q * ax + 3 * (1 - q) * q ** 2 * bx + q ** 3 * bx;
        const y = (1 - q) ** 3 * ay + 3 * (1 - q) ** 2 * q * (ay - 65) + 3 * (1 - q) * q ** 2 * (by - 65) + q ** 3 * by;
        g.globalAlpha = fade * .9; g.fillStyle = i % 2 ? e.core : '#ffffff'; g.beginPath(); g.arc(x, y, 4 + i % 3, 0, 6.283); g.fill();
      }
      if (e.heal > 0) { g.strokeStyle = '#8effa8'; g.lineWidth = 3; g.globalAlpha = fade; g.beginPath(); g.arc(bx, by, 19 + p * 22, 0, 6.283); g.stroke(); }
    } else if (e.kind === 'skCleave') {
      // A broad blade swing follows the actual server cone. The subdued sector shows reach;
      // the moving, layered steel edge carries the attack without covering its targets.
      const start = e.a - e.arc / 2, sweep = Math.min(1, Math.max(0, (e.t - .045) / .27));
      const eased = 1 - Math.pow(1 - sweep, 3), tip = start + e.arc * eased;
      const [ox, oy] = w2s(e.x, e.y, 5), sectorFade = Math.min(1, e.t / .08) * Math.max(0, 1 - p);
      if (layer === 'floor') {
        g.globalAlpha = sectorFade * .28; g.fillStyle = e.glow; g.beginPath(); g.moveTo(ox, oy);
        for (let i = 0; i <= 28; i++) {
          const an = start + e.arc * i / 28, [x, y] = w2s(e.x + Math.cos(an) * e.r, e.y + Math.sin(an) * e.r, 5);
          g.lineTo(x, y);
        }
        g.closePath(); g.fill();
        g.globalAlpha = sectorFade * .65; g.strokeStyle = e.glow; g.lineWidth = 2;
        for (const an of [start, start + e.arc]) {
          const [x, y] = w2s(e.x + Math.cos(an) * e.r, e.y + Math.sin(an) * e.r, 5);
          g.beginPath(); g.moveTo(ox, oy); g.lineTo(x, y); g.stroke();
        }
      }
      if (layer === 'air' && sweep > 0 && e.t < .52) {
        const bladeFade = Math.min(1, sweep * 5) * Math.max(0, 1 - Math.max(0, e.t - .31) / .21);
        for (const [radius, width, delay] of [[1, 0, 0], [.76, .9, .14]]) {
          const end = start + e.arc * Math.max(0, eased - delay), trail = end - start;
          layers(g, [[32 - width * 9, OUTLINE, .46, 0], [23 - width * 7, e.glow, .62, 1],
            [12 - width * 4, e.core, .95, 0], [4, '#ffffff', 1, 0]], bladeFade, 0, () => {
            g.beginPath();
            for (let i = 0; i <= 20; i++) {
              const an = end - trail + trail * i / 20;
              const [x, y] = w2s(e.x + Math.cos(an) * e.r * radius, e.y + Math.sin(an) * e.r * radius, 35);
              i ? g.lineTo(x, y) : g.moveTo(x, y);
            }
          });
        }
        const [tx, ty] = w2s(e.x + Math.cos(tip) * e.r, e.y + Math.sin(tip) * e.r, 35);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = bladeFade;
        const flare = g.createRadialGradient(tx, ty, 2, tx, ty, 35);
        flare.addColorStop(0, '#ffffff'); flare.addColorStop(.35, e.core); flare.addColorStop(1, e.glow + '00');
        g.fillStyle = flare; g.beginPath(); g.arc(tx, ty, 35, 0, 6.283); g.fill();
      }
    } else if (e.kind === 'skWarFissure') {
      const grow = 1 - Math.pow(1 - Math.min(1, e.t / .32), 3);
      const [ox, oy] = w2s(e.x, e.y, 4);
      g.globalAlpha = fade * .16; g.fillStyle = e.glow; g.beginPath(); g.moveTo(ox, oy);
      for (let i = 0; i <= 24; i++) {
        const an = e.a - e.arc / 2 + e.arc * i / 24;
        const [x, y] = w2s(e.x + Math.cos(an) * e.r * grow, e.y + Math.sin(an) * e.r * grow, 4);
        g.lineTo(x, y);
      }
      g.closePath(); g.fill();
      const point = (dist, side = 0) => w2s(e.x + Math.cos(e.a) * dist - Math.sin(e.a) * side,
        e.y + Math.sin(e.a) * dist + Math.cos(e.a) * side, 5);
      layers(g, [[30, '#26140b', .82, 0], [18, '#754019', .8, 0], [9, e.glow, .8, 1], [3, e.core, 1, 0]], fade, 0, () => {
        g.beginPath();
        for (let i = 0; i <= 17; i++) {
          const dist = e.r * grow * i / 17, side = Math.sin(i * 2.6) * .09 * (i / 17), [x, y] = point(dist, side);
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
      });
      for (const [f, side] of [[.35, -1], [.55, 1], [.72, -1], [.84, 1]]) {
        if (f > grow) continue;
        const [bx, by] = point(e.r * f), [tx, ty] = point(e.r * Math.min(grow, f + .16), side * e.r * .26 * f);
        layers(g, [[10, '#26140b', .7, 0], [4, e.glow, .9, 1], [1.5, e.core, 1, 0]], fade, 0, () => {
          g.beginPath(); g.moveTo(bx, by); g.lineTo((bx + tx) / 2 + side * 8, (by + ty) / 2 - 9); g.lineTo(tx, ty);
        });
      }
    } else if (e.kind === 'skWarCharge') {
      const who = actorById(e.actor);
      const [bx, by] = w2s(e.x, e.y, 18), [tx, ty] = who ? w2s(who.x, who.y, 18) : [bx, by];
      const len = Math.hypot(tx - bx, ty - by);
      if (len > 7) {
        layers(g, [[28, '#39200e', .4, 0], [19, e.glow, .42, 1], [7, e.core, .9, 0], [2, '#ffffff', 1, 0]], fade, 0, () => {
          g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty);
        });
        const dx = (tx - bx) / len, dy = (ty - by) / len;
        for (let d = 30; d < len - 10; d += 36) {
          const x = bx + dx * d, y = by + dy * d;
          g.globalAlpha = fade * .8; g.strokeStyle = e.core; g.lineWidth = 3;
          g.beginPath(); g.moveTo(x - dx * 12 - dy * 10, y - dy * 12 + dx * 10); g.lineTo(x, y);
          g.lineTo(x - dx * 12 + dy * 10, y - dy * 12 - dx * 10); g.stroke();
        }
      }
      g.globalAlpha = fade; g.strokeStyle = e.core; g.lineWidth = 5;
      g.beginPath(); g.ellipse(tx, ty, 24 + Math.min(35, len * .12), 12 + Math.min(17, len * .06), 0, 0, 6.283); g.stroke();
      const [ax, ay] = w2s(e.x + Math.cos(e.a), e.y + Math.sin(e.a), 18);
      const dirLen = Math.hypot(ax - bx, ay - by) || 1, dx = (ax - bx) / dirLen, dy = (ay - by) / dirLen;
      // the wave of pressed air in front of the shoulder: three curved strokes that open backwards, and dust thrown to the sides
      g.globalCompositeOperation = 'lighter'; for (let n = 0; n < 3; n++) { const f = 40 - n * 15, wide = 34 + n * 9; layers(g, [[11 - n * 3, e.glow, .55, 1], [4 - n, e.core, .95, 0]], fade * (1 - n * .22), 0, () => { g.beginPath(); for (let q = -8; q <= 8; q++) { const u = q / 8, back = f - u * u * (38 + n * 8), side = u * wide, x = tx + dx * back - dy * side, y = ty + dy * back + dx * side * .72 - 14; q > -8 ? g.lineTo(x, y) : g.moveTo(x, y); } }); }
      g.globalCompositeOperation = 'source-over'; for (let n = 0; n < 8; n++) { const side = n % 2 ? 1 : -1, d = 12 + n * 7 + e.t * 70, r = 9 + n % 3 * 4 + e.t * 20; g.globalAlpha = fade * .38; g.drawImage(Craft.puff([186, 160, 128]), tx - dx * d - dy * side * (12 + n * 3) - r, ty + 14 - dy * d + dx * side * (8 + n * 2) - r * .8, r * 2, r * 1.5); }
    } else if (e.kind === 'skWarCry') {
      const [hx, hy] = w2s(e.x, e.y, 75);
      for (let i = 0; i < 3; i++) {
        const q = (e.t - i * .16) / .72; if (q < 0 || q > 1) continue;
        const rx = 38 + q * 240, ry = 20 + q * 115;
        layers(g, [[14, '#402415', .32, 0], [9, e.glow, .65, 1], [3, e.core, .95, 0]], 1 - q, 0, () => {
          g.beginPath(); g.ellipse(hx, hy, rx, ry, 0, -.95, .95);
        });
      }
      for (let i = -2; i <= 2; i++) {
        const an = e.a + i * .23, length = 34 + Math.min(1, e.t * 3) * 90;
        layers(g, [[7, e.glow, .55, 1], [2.5, e.core, 1, 0]], fade, 0, () => {
          g.beginPath(); g.moveTo(hx + Math.cos(an) * 25, hy + Math.sin(an) * 13);
          g.lineTo(hx + Math.cos(an) * length, hy + Math.sin(an) * length * .48);
        });
      }
    } else if (e.kind === 'skWarShield') {
      // A raised shield of light: painted once, set down with a small bounce, a gleam running over it, sparks where the rim meets the ground.
      const k = Math.min(1, e.t / .23), rise = 1 - Math.pow(1 - k, 3), [cx, cy] = w2s(e.x, e.y, 59 * rise), P = wardShield(e.core, e.glow), z = (.72 + .28 * rise) * (1 + .05 * Math.sin(Math.min(1, e.t / .4) * Math.PI));
      g.save(); g.translate(cx, cy); g.scale(z, z); g.globalAlpha = fade * .92; g.drawImage(P.body, -90, -110, 180, 220); g.globalCompositeOperation = 'lighter'; g.globalAlpha = fade * .55; g.drawImage(P.glow, -90, -110, 180, 220);
      const u = (e.t - .12) / .42; if (u > 0 && u < 1 && !reducedMotion()) { g.clip(P.path); const x = -110 + u * 220, q = g.createLinearGradient(x - 34, -20, x + 34, 20); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.5, 'rgba(255,255,255,.42)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.globalAlpha = fade; g.fillStyle = q; g.fillRect(-90, -110, 180, 220); } g.restore();
      if (!reducedMotion()) { g.save(); g.globalCompositeOperation = 'lighter'; const [fx, fy] = w2s(e.x, e.y); for (let n = 0; n < 12; n++) { const a = n * 2.4 + .3, d = 26 + 46 * Math.min(1, e.t / .5) * (.6 + (n * .37) % .4), y = 24 * Math.sin(Math.min(1, e.t / .55) * Math.PI) * (.4 + (n * .61) % .6); g.globalAlpha = fade * .8; g.drawImage(Craft.puff([168, 214, 255]), fx + Math.cos(a) * d - 4, fy + Math.sin(a) * d * .45 - y - 4, 8, 8); } g.restore(); }
    } else if (e.kind === 'skWarBerserk') {
      // Fury: tongues of red fire that climb from the ground round the body, lean with the turn and break off at the tip.
      const [cx, cy] = w2s(e.x, e.y), T = reducedMotion() ? .3 : e.t, up = Math.min(1, e.t / .16), hot = [255, 214, 150], red = [255, 62, 34], dark = [150, 14, 24];
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = fade * .55 * up; g.drawImage(Craft.puff(red), cx - 78, cy - 36, 156, 72); g.globalAlpha = fade * .30 * up; g.drawImage(Craft.puff(red), cx - 62, cy - 128, 124, 150); g.restore();
      const tongue = (bx, by, w, h, lean, c0, c1, a) => { const q = g.createLinearGradient(0, by, 0, by - h); q.addColorStop(0, `rgba(${c1},0)`); q.addColorStop(.16, `rgba(${c1},${a})`); q.addColorStop(.55, `rgba(${c0},${a * .8})`); q.addColorStop(1, `rgba(${c0},0)`); g.fillStyle = q; g.beginPath(); g.moveTo(bx - w * .5, by); g.bezierCurveTo(bx - w * 1.1, by - h * .30, bx - w * .1 + lean * .5, by - h * .52, bx + lean, by - h); g.bezierCurveTo(bx + w * .5 + lean * .7, by - h * .62, bx + w * .15 + lean * .2, by - h * .46, bx + w * .55, by - h * .24); g.bezierCurveTo(bx + w * .8, by - h * .1, bx + w * .6, by, bx - w * .5, by); g.fill(); };
      g.save(); for (let i = 0; i < 14; i++) { const an = i * .4488 + T * 1.9, front = Math.sin(an), bx = cx + Math.cos(an) * 34, by = cy + front * 15 + 5, h = (46 + (i * 37 % 40)) * up * (.82 + .18 * Math.sin(T * 13 + i * 2.1)), w = 15 + i * 7 % 8, lean = -Math.sin(an) * 9 + 5 * Math.sin(T * 9 + i); g.globalCompositeOperation = 'source-over'; g.globalAlpha = fade * .55; tongue(bx, by, w * 1.25, h * 1.1, lean, dark, dark, .7); g.globalCompositeOperation = 'lighter'; g.globalAlpha = fade * (front > 0 ? .85 : .6); tongue(bx, by, w, h, lean, red, [255, 120, 48], .85); tongue(bx, by - 1, w * .5, h * .55, lean * .4, [255, 150, 60], hot, .8); }
      if (!reducedMotion()) for (let n = 0; n < 16; n++) { const u = (e.t * 1.5 + n * .381) % 1, a = n * 2.4; g.globalAlpha = fade * Math.sin(u * Math.PI) * .9; const r = 3 + n % 3; g.drawImage(Craft.puff([255, 176, 92]), cx + Math.cos(a) * (28 + 14 * u) + Math.sin(e.t * 7 + n) * 4 - r, cy + Math.sin(a) * 12 - 22 - u * 104 - r, r * 2, r * 2); }
      g.restore();
    } else if (e.kind === 'skWarHeal') {
      // Second wind: a breath of green light. Ribbons of air wind up round the body, leaves ride on them, and the chest glows.
      const [cx, cy] = w2s(e.x, e.y), T = reducedMotion() ? .4 : e.t, rise = 1 - Math.pow(1 - Math.min(1, e.t / .42), 2), P = q => [cx + Math.cos(q.a) * q.r, cy - q.h + Math.sin(q.a) * q.r * .42];
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = fade * .5; g.drawImage(Craft.puff([70, 220, 130]), cx - 84, cy - 38, 168, 76); g.globalAlpha = fade * (.45 + .12 * Math.sin(e.t * 9)); g.drawImage(Craft.puff([196, 255, 206]), cx - 34, cy - 78, 68, 68); g.globalAlpha = fade * .32; g.drawImage(Craft.puff([60, 210, 130]), cx - 60, cy - 150, 120, 170);
      g.lineCap = 'round'; for (let b = 0; b < 3; b++) { let was = null; for (let i = 0; i <= 34; i++) { const k = i / 34, now = P({ a: b * 2.094 + T * 5 + k * 5.4, r: 46 - 20 * k, h: k * 132 * rise }); if (was) { const w = Math.sin(k * Math.PI), front = Math.sin(b * 2.094 + T * 5 + k * 5.4) > 0; g.globalAlpha = fade * w * (front ? .30 : .12); g.strokeStyle = e.glow; g.lineWidth = 11 * w + 1; g.beginPath(); g.moveTo(was[0], was[1]); g.lineTo(now[0], now[1]); g.stroke(); g.globalAlpha = fade * w * (front ? .95 : .35); g.strokeStyle = e.core; g.lineWidth = 3 * w + .4; g.beginPath(); g.moveTo(was[0], was[1]); g.lineTo(now[0], now[1]); g.stroke(); } was = now; } }
      g.globalCompositeOperation = 'source-over'; for (let n = 0; n < 13; n++) { const u = Math.min(1, Math.max(0, e.t * 1.25 - n * .035)), k = (u + n * .29) % 1, [x, y] = P({ a: n * 2.4 + T * 4.4 + k * 3, r: 50 - 18 * k, h: k * 138 * rise }); g.save(); g.translate(x, y); g.rotate(n + T * 5); g.scale(1, .55 + .4 * Math.sin(T * 8 + n)); g.globalAlpha = fade * Math.sin(k * Math.PI); g.fillStyle = ['#4fbf62', '#8fe08a', '#2f8f52'][n % 3]; g.strokeStyle = 'rgba(12,60,34,.8)'; g.lineWidth = .8; g.beginPath(); g.moveTo(-6, 0); g.quadraticCurveTo(0, -5, 6.5, 0); g.quadraticCurveTo(0, 5, -6, 0); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-5, 0); g.lineTo(5, 0); g.stroke(); g.restore(); }
      g.restore();
    } else if (e.kind === 'skWarTitanCore') {
      const [cx, cy] = w2s(e.x, e.y), rise = Math.min(1, e.t / .27), height = 275 * rise;
      shaft(g, cx, cy + 14, 190, height, e.glow, fade * .8); shaft(g, cx, cy + 8, 84, height * .86, e.core, fade * .55);
      if (e.heal > 0) {
        g.globalAlpha = fade; g.strokeStyle = '#8dffb1'; g.lineWidth = 7;
        g.beginPath(); g.ellipse(cx, cy - 50, 30 + e.t * 36, 18 + e.t * 22, 0, 0, 6.283); g.stroke();
      }
    } else if (e.kind === 'skCone') {
      const sweep = Math.min(1, p * 2.2), arc = e.arc || 3.8, a0 = e.a - arc / 2, a1 = a0 + arc * sweep;
      for (const [rr, list] of [[1, [[34, OUTLINE, .3, 0], [24, e.glow, .5, 1], [12, e.core, .95, 0], [4, '#ffffff', 1, 0]]], [.7, [[16, OUTLINE, .25, 0], [8, e.glow, .6, 1], [3, '#ffffff', .9, 0]]]]) layers(g, list, fade, p * .5, () => {
        g.beginPath(); for (let i = 0; i <= 18; i++) { const an = a0 + (a1 - a0) * i / 18, [qx, qy] = w2s(e.x + Math.cos(an) * e.r * rr, e.y + Math.sin(an) * e.r * rr, 26); i ? g.lineTo(qx, qy) : g.moveTo(qx, qy); }
      });
    } else if (e.kind === 'skFlash') {
      const gr = g.createRadialGradient(sx, sy - 40, 1, sx, sy - 40, 54); gr.addColorStop(0, e.core); gr.addColorStop(.4, e.glow + 'cc'); gr.addColorStop(1, e.glow + '00');
      g.globalAlpha = fade; g.fillStyle = gr; g.beginPath(); g.arc(sx, sy - 40, 54, 0, 6.283); g.fill();
    } else if (e.kind === 'skBeam') {
      const rise = Math.min(1, p * 4), w = 56 * (1 - p), top = 360 * rise; shaft(g, sx, sy + 6, w * 2.1, top, e.glow, fade); shaft(g, sx, sy + 4, w * .8, top * .84, '#ffffff', fade * .8);
      g.strokeStyle = e.core; g.lineWidth = 4; g.globalAlpha = fade; g.beginPath(); g.ellipse(sx, sy, 20 + p * 70, 10 + p * 35, 0, 0, 6.283); g.stroke();
    } else if (e.kind === 'skDash') {
      const [ex, ey] = w2s(e.ex, e.ey, 24), [bx, by] = w2s(e.x, e.y, 24), head = Math.min(1, p * 5), tx = bx + (ex - bx) * head, ty = by + (ey - by) * head;
      layers(g, [[30, OUTLINE, .25, 0], [24, e.glow, .5, 1], [11, e.core, .95, 0], [4, '#ffffff', 1, 0]], fade, p * .6, () => { g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); });
      layers(g, [[3, '#ffffff', .8, 0]], fade, 0, () => { g.beginPath(); for (let i = -2; i <= 2; i++) { if (!i) continue; g.moveTo(bx, by + i * 10); g.lineTo(bx + (tx - bx) * .8, by + (ty - by) * .8 + i * 10); } });
    } else if (e.kind === 'skCut') {
      const k = Math.min(1, p * 3), len = e.big ? 84 : 52, [cx, cy] = w2s(e.x, e.y, 30), c = Math.cos(e.ang), s2 = Math.sin(e.ang);
      layers(g, [[e.big ? 18 : 12, OUTLINE, .35, 0], [e.big ? 12 : 8, e.glow, .7, 1], [e.big ? 6 : 4, '#ffffff', 1, 0]], fade, 0, () => { g.beginPath(); g.moveTo(cx - c * len * (1 - k * .2), cy - s2 * len * (1 - k * .2)); g.lineTo(cx + c * len * k, cy + s2 * len * k); });
      if (e.big) layers(g, [[10, OUTLINE, .3, 0], [6, e.core, 1, 0], [3, '#ffffff', 1, 0]], fade, 0, () => { g.beginPath(); g.moveTo(cx - s2 * len * k, cy + c * len * k); g.lineTo(cx + s2 * len * k, cy - c * len * k); });
    } else if (e.kind === 'skChain') {
      const pts = e.path.map(q => w2s(q.x, q.y, 28)), flick = Math.floor(e.t * 40) % 2 ? .75 : 1;
      layers(g, [[20, OUTLINE, .3, 0], [14, e.glow, .5, 1], [6, e.core, .95, 0], [2.5, '#ffffff', 1, 0]], fade * flick, 0, () => { g.beginPath(); pts.forEach(([qx, qy], i) => i ? g.lineTo(qx, qy) : g.moveTo(qx, qy)); });
      const [hx, hy] = pts[pts.length - 1]; g.globalAlpha = fade; g.fillStyle = e.core; g.beginPath(); g.arc(hx, hy, 12 * fade + 3, 0, 6.283); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(hx, hy, 5 * fade + 1, 0, 6.283); g.fill();
    } else if (e.kind === 'skMageFireImpact') {
      const grow = 1 - Math.pow(1 - Math.min(1, p * 2.3), 3), rx = U * e.r * grow, ry = V * e.r * grow;
      if (layer === 'floor') {
        g.globalAlpha = fade * .25; g.fillStyle = e.glow; g.beginPath(); g.ellipse(sx, sy, rx, ry, 0, 0, 6.283); g.fill();
        layers(g, [[17, '#5b220f', .55, 0], [10, e.glow, .8, 1], [4, e.core, 1, 0]], fade, p * .4, () => { g.beginPath(); g.ellipse(sx, sy, rx, ry, 0, 0, 6.283); });
      } else {
        for (let i = 0; i < 10; i++) {
          const an = i * 6.283 / 10, x = sx + Math.cos(an) * rx * .72, y = sy + Math.sin(an) * ry * .72;
          const h = (26 + i % 3 * 14) * (1 - p * .6);
          g.globalAlpha = fade * .75; g.fillStyle = i % 3 ? e.glow : e.core;
          g.beginPath(); g.moveTo(x - 7, y); g.quadraticCurveTo(x + 10, y - h * .5, x, y - h); g.quadraticCurveTo(x - 11, y - h * .4, x + 7, y); g.closePath(); g.fill();
        }
      }
    } else if (e.kind === 'skMageMeteor') {
      const warning = Math.min(1, e.t / .3), impact = Math.max(0, (e.t - .36) / .74), rx = U * e.r, ry = V * e.r;
      if (layer === 'floor') {
        layers(g, [[10, OUTLINE, .32, 0], [5, e.glow, .7, 1], [2, e.core, .95, 0]], fade, 0, () => { g.beginPath(); g.ellipse(sx, sy, rx, ry, 0, 0, 6.283); });
        if (e.t < .36) {
          g.globalAlpha = .12 + warning * .18; g.fillStyle = e.glow; g.beginPath(); g.ellipse(sx, sy, rx, ry, 0, 0, 6.283); g.fill();
          for (let i = 0; i < 8; i++) { const an = i * .785; g.strokeStyle = e.core; g.lineWidth = 3; g.globalAlpha = warning * .75;
            g.beginPath(); g.moveTo(sx + Math.cos(an) * rx * .7, sy + Math.sin(an) * ry * .7); g.lineTo(sx + Math.cos(an) * rx * .9, sy + Math.sin(an) * ry * .9); g.stroke(); }
        } else {
          const k = 1 - Math.pow(1 - Math.min(1, impact * 2), 3);
          g.globalAlpha = (1 - impact) * .3; g.fillStyle = '#492419'; g.beginPath(); g.ellipse(sx, sy, rx * k, ry * k, 0, 0, 6.283); g.fill();
          layers(g, [[20, '#552511', .42, 0], [11, e.glow, .7, 1], [4, e.core, 1, 0]], 1 - impact, 0, () => { g.beginPath(); g.ellipse(sx, sy, rx * k, ry * k, 0, 0, 6.283); });
        }
      } else if (e.t < .36) {
        const fall = warning, mx = sx + 220 * (1 - fall), my = sy - 520 * (1 - fall) - 34;
        layers(g, [[36, e.glow, .3, 1], [19, e.core, .75, 0], [7, '#ffffff', .9, 0]], 1, 0, () => { g.beginPath(); g.moveTo(mx + 110 * (1 - fall), my - 180 * (1 - fall)); g.lineTo(mx, my); });
        g.globalAlpha = 1; g.fillStyle = '#fff4cc'; g.beginPath(); g.arc(mx, my, 20, 0, 6.283); g.fill();
      } else {
        g.globalAlpha = (1 - impact) * .8; g.fillStyle = e.core;
        for (let i = 0; i < 11; i++) { const an = i * 2.399, d = 22 + impact * (44 + i % 4 * 19), x = sx + Math.cos(an) * d, y = sy + Math.sin(an) * d * .55 - (1 - impact) * (30 + i % 3 * 11);
          g.beginPath(); g.arc(x, y, 4 + i % 3 * 2, 0, 6.283); g.fill(); }
      }
    } else if (e.kind === 'skMeteor') {
      const fall = Math.min(1, e.t / .38), x0 = sx + 260, y0 = sy - 700;
      if (e.t < .38) {
        const mx = x0 + (sx - x0) * fall, my = y0 + (sy - y0) * fall;
        layers(g, [[44, OUTLINE, .25, 0], [34, e.glow, .5, 1], [18, e.core, .95, 0]], 1, 0, () => { g.beginPath(); g.moveTo(mx + 140 * (1 - fall) + 40, my - 150 * (1 - fall) - 60); g.lineTo(mx, my); });
        g.globalAlpha = 1; g.fillStyle = e.glow; g.beginPath(); g.arc(mx, my, 32, 0, 6.283); g.fill(); g.fillStyle = e.core; g.beginPath(); g.arc(mx, my, 24, 0, 6.283); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(mx, my, 14, 0, 6.283); g.fill();
        layers(g, [[6, OUTLINE, .3 * fall, 0], [3, e.glow, .8 * fall, 1]], 1, 0, () => { g.beginPath(); g.ellipse(sx, sy, U * e.r, V * e.r, 0, 0, 6.283); });      // the warning circle
      } else {
        const q = (e.t - .38) / (e.life - .38), k = 1 - Math.pow(1 - Math.min(1, q * 1.8), 3), rx = U * e.r * k, ry = V * e.r * k, f = 1 - q;
        g.globalAlpha = f * .35; g.fillStyle = '#2a1408'; g.beginPath(); g.ellipse(sx, sy, rx * 1.05, ry * 1.05, 0, 0, 6.283); g.fill();
        const gr = g.createRadialGradient(sx, sy, 4, sx, sy, Math.max(6, rx)); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.35, e.core); gr.addColorStop(.75, e.glow + 'aa'); gr.addColorStop(1, e.glow + '00');
        g.globalAlpha = f; g.fillStyle = gr; g.beginPath(); g.ellipse(sx, sy, rx, ry, 0, 0, 6.283); g.fill();
        layers(g, [[14 * f + 3, OUTLINE, .3, 0], [8 * f + 1, e.core, 1, 0]], f, 0, () => { g.beginPath(); g.ellipse(sx, sy, rx * 1.1, ry * 1.1, 0, 0, 6.283); });
        shaft(g, sx, sy + 8, 150 * f + 24, 290 * k, e.glow, f * .8); shaft(g, sx, sy + 5, 60 * f + 10, 240 * k, e.core, f * .6);
      }
    } else if (e.kind === 'skAura') {
      const rise = 1 - Math.pow(1 - Math.min(1, p * 1.5), 2);
      for (let i = 0; i < 3; i++) { const q = clamp(p * 1.4 - i * .18, 0, 1); if (q <= 0 || q >= 1) continue; layers(g, [[8 * (1 - q) + 3, OUTLINE, .3, 0], [5 * (1 - q) + 1, i ? e.core : e.col, .95, 0]], 1 - q, 0, () => { g.beginPath(); g.ellipse(sx, sy - q * 110, 38 + q * 14, 18 + q * 7, 0, 0, 6.283); }); }
      shaft(g, sx, sy + 8, 104, 150 * rise, e.col, fade * .75);
    }
    g.restore();
  }
  function drawGroundSlam(g, e) {
    const p = e.t / e.life, [sx, sy] = w2s(e.x, e.y), R = Math.max(.2, p) * e.r;
    g.save(); g.globalAlpha = (1 - p) * .9; g.strokeStyle = '#ffd9a0'; g.lineWidth = 7 * (1 - p) + 2; g.beginPath(); g.ellipse(sx, sy, R * 62.225, R * 31.112, 0, 0, 6.283); g.stroke();
    g.globalAlpha = (1 - p) * .25; g.fillStyle = '#e8d0a0'; g.beginPath(); g.ellipse(sx, sy, R * 62.225, R * 31.112, 0, 0, 6.283); g.fill(); g.restore();
  }
  // A glowing ring at the feet of anyone with an active buff, flickering when it is about to end.
  function drawBuffRings(g, who, t) { if (who.buffs?.length && !who.dead) Craft.soft(g, () => buffRings(g, who, t), true); }
  function buffRings(g, who, t) {
    if (!who.buffs?.length || who.dead) return;
    const [sx, sy] = w2s(who.x, who.y);
    who.buffs.forEach((b, i) => {
      const col = BUFF_COL[b.kind] || '#ffffff', pulse = .55 + .25 * Math.sin(t * 4 + i * 1.7), ending = b.left < 1.5 && Math.floor(t * 8) % 2;
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = ending ? .2 : pulse * .75; g.strokeStyle = col; g.lineWidth = 3;
      g.beginPath(); g.ellipse(sx, sy, 34 + i * 8, 16 + i * 4, 0, 0, 6.283); g.stroke();
      g.globalAlpha = (ending ? .08 : .2) * pulse; g.fillStyle = col; g.fill(); g.restore();
      if (b.id === 'battlecry' || b.id === 'shieldwall' || b.id === 'berserk') {
        g.save(); g.globalCompositeOperation = 'lighter';
        const tint = b.id === 'shieldwall' ? '#a8d8ff' : b.id === 'berserk' ? '#ff665a' : '#ffd087';
        const spin = b.id === 'berserk' ? t * 2.4 : 0;
        for (let n = 0; n < 4; n++) {
          const an = n * 1.571 + spin, x = sx + Math.cos(an) * 46, y = sy + Math.sin(an) * 22;
          g.globalAlpha = (ending ? .2 : .5) * pulse; g.strokeStyle = tint; g.lineWidth = 3;
          g.beginPath();
          if (b.id === 'shieldwall') { g.moveTo(x, y - 10); g.quadraticCurveTo(x + 5, y - 7, x + 9, y - 7); g.quadraticCurveTo(x + 9, y + 4, x, y + 10); g.quadraticCurveTo(x - 9, y + 4, x - 9, y - 7); g.quadraticCurveTo(x - 5, y - 7, x, y - 10); g.closePath(); }
          else if (b.id === 'battlecry') { g.moveTo(x - 10, y + 6); g.lineTo(x, y - 8); g.lineTo(x + 10, y + 6); }
          else { g.moveTo(x - 7, y + 8); g.lineTo(x, y - 13); g.lineTo(x + 7, y + 8); }
          g.stroke();
        }
        g.restore();
      }
      if (b.id === 'evasion' || b.id === 'shadowveil' || b.id === 'deadlyfocus') {
        g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = (ending ? .18 : .52) * pulse;
        g.strokeStyle = b.id === 'evasion' ? '#b9a8ff' : b.id === 'shadowveil' ? '#7356c1' : '#ffbd68';
        g.lineWidth = 2.5;
        if (b.id === 'evasion') {
          for (const side of [-1, 1]) { const x = sx + side * (43 + Math.sin(t * 5) * 4);
            g.beginPath(); g.moveTo(x - side * 9, sy - 15); g.lineTo(x, sy);
            g.lineTo(x - side * 9, sy + 15); g.stroke(); }
        } else if (b.id === 'shadowveil') {
          for (let n = 0; n < 3; n++) {
            const x = sx - 39 - n * 11 - (t * 16 % 11), y = sy + (n - 1) * 8;
            g.beginPath(); g.moveTo(x + 16, y - 8); g.quadraticCurveTo(x - 4, y, x + 16, y + 8); g.stroke();
          }
        } else {
          g.beginPath(); g.arc(sx, sy, 24, 0, 6.283);
          for (const an of [0, 1.571, 3.142, 4.713]) {
            g.moveTo(sx + Math.cos(an) * 29, sy + Math.sin(an) * 29);
            g.lineTo(sx + Math.cos(an) * 37, sy + Math.sin(an) * 37);
          }
          g.stroke();
        }
        g.restore();
      }
    });
  }
  function mageWardActive(who) {
    return who.look?.class === 'mage' && !who.dead &&
      (who.absorb > 0 || who.buffs?.some(b => b.id === 'arcaneward' && b.left > 0));
  }
  // Faceted ice and soft frost, inspired by the owner's 1159378-ice-barrier.jpg reference.
  // Rasterize the paths/gradients once; an active ward costs six small image blits per frame.
  let wardIceArt = null;
  const WARD_ICE = [
    [-2.58, .8, -.16], [-1.6, .86, .14], [-.48, .76, -.2], [.72, .55, -.3], [2.48, .56, .28],
  ];
  function mageWardArt() {
    if (wardIceArt) return wardIceArt;
    const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; return c; };
    const crystal = flash => {
      const c = canvas(96, 128), a = c.getContext('2d'); a.scale(2, 2); a.translate(48, 32);
      const face = (col, points) => { a.fillStyle = flash ? '#f0fcff' : col; a.beginPath();
        points.forEach(([x, y], i) => i ? a.lineTo(x, y) : a.moveTo(x, y)); a.closePath(); a.fill(); };
      // Three long icicles underneath a broad, broken ice cap. Cool dark faces keep them readable on grass.
      face('#3677b0', [[-25,-5],[-7,4],[-21,53]]);
      face('#a3dfff', [[-25,-5],[-16,7],[-21,53]]);
      face('#528fc7', [[-7,2],[14,8],[2,35]]);
      face('#d1efff', [[-7,2],[2,9],[2,35]]);
      face('#3472a7', [[12,5],[30,3],[17,56]]);
      face('#91caff', [[12,5],[21,15],[17,56]]);
      face('#c5eaff', [[-27,-8],[-9,-20],[-4,-5]]);
      face('#7fb7e3', [[-9,-20],[21,-11],[-4,-5]]);
      face('#eefbff', [[-27,-8],[-4,-5],[-21,4]]);
      face('#b5e6ff', [[-4,-5],[21,-11],[30,5]]);
      face('#6098c7', [[-21,4],[-4,-5],[8,11]]);
      face('#e3f8ff', [[-4,-5],[30,5],[8,11]]);
      a.strokeStyle = '#ecfaff'; a.globalAlpha = .75; a.lineWidth = .9;
      a.beginPath(); a.moveTo(-27,-8); a.lineTo(-9,-20); a.lineTo(21,-11); a.lineTo(30,5); a.stroke();
      return c;
    };
    const mist = canvas(224, 320), a = mist.getContext('2d'); a.scale(2, 2); a.translate(112, 148);
    a.save(); a.scale(92, 119);
    const frost = a.createRadialGradient(0, 0, .58, 0, 0, 1.15);
    frost.addColorStop(0, '#8bd8ff00'); frost.addColorStop(.32, '#65baff13');
    frost.addColorStop(.6, '#88d5ff37'); frost.addColorStop(1, '#65baff00');
    a.fillStyle = frost; a.fillRect(-1.2, -1.2, 2.4, 2.4); a.restore();
    // A faint, continuous oval holds the barrier together between the scattered ice chunks.
    // Soft bands are baked into the same mist image, so this adds no per-frame work.
    for (const [width, color] of [[14, '#85d2ff12'], [5, '#a4e3ff20'], [1.4, '#d6f3ff38']]) {
      a.strokeStyle = color; a.lineWidth = width;
      a.beginPath(); a.ellipse(0, 0, 81, 112, 0, 0, Math.PI * 2); a.stroke();
    }
    // Uneven wisps soften the silhouette without a solid bubble or an animated filter.
    for (let i = 0; i < 15; i++) {
      const angle = i * Math.PI * 2 / 15, x = Math.cos(angle) * 78, y = Math.sin(angle) * 100;
      a.save(); a.translate(x, y); a.rotate(angle + Math.PI / 2); a.scale(12 + i % 3 * 3, 28 + i % 4 * 5);
      const glow = a.createRadialGradient(0, 0, 0, 0, 0, 1);
      glow.addColorStop(0, '#90d9ff27'); glow.addColorStop(1, '#74c6ff00');
      a.fillStyle = glow; a.fillRect(-1, -1, 2, 2); a.restore();
    }
    wardIceArt = { ice: crystal(false), flash: crystal(true), mist };
    return wardIceArt;
  }
  function drawMageWardShell(g, who, t, back = false) {
    if (who.dead || who.look?.class !== 'mage') return;
    const active = mageWardActive(who), broken = tAll - (who.wardBreakAt ?? -99);
    if (!active && broken >= .55) return;
    const calm = reducedMotion(), hit = Math.max(0, 1 - (tAll - (who.wardHitAt ?? -99)) / .28);
    const soak = clamp((who.absorb || 0) / Math.max(1, who.maxHp * (SKILL_BY_ID.arcaneward.absorb || .07)), 0, 1);
    const art = mageWardArt(), turn = calm ? 0 : t * .12;
    g.save();
    if (active) {
      if (back) { g.globalAlpha = .75 + hit * .25; g.drawImage(art.mist, -112, -220, 224, 320); }
      for (const [angle, size, tilt] of WARD_ICE) {
        const phase = angle + turn, x = Math.cos(phase) * 72, y = -75 + Math.sin(phase) * 83;
        if ((Math.sin(phase) < 0) !== back) continue;
        const bob = calm ? 0 : Math.sin(t * 1.6 + angle * 3) * 2;
        g.save(); g.translate(x, y + bob); g.rotate(tilt + (calm ? 0 : Math.sin(t + angle) * .06));
        g.scale(size, size); g.globalAlpha = .74 + soak * .22;
        g.drawImage(art.ice, -48, -32, 96, 128);
        if (hit > 0) { g.globalAlpha = hit * .85; g.drawImage(art.flash, -48, -32, 96, 128); }
        g.restore();
      }
    }
    if (broken >= 0 && broken < .55) {
      const p = calm ? .35 : broken / .55;
      g.globalAlpha = 1 - broken / .55;
      for (const [angle, size, tilt] of WARD_ICE) {
        const phase = angle + turn;
        if ((Math.sin(phase) < 0) !== back) continue;
        g.save(); g.translate(Math.cos(phase) * (80 + p * 38), -75 + Math.sin(phase) * (92 + p * 38));
        g.rotate(tilt + p * Math.sin(angle) * 1.5); g.scale(size * .55, size * .55);
        g.drawImage(art.ice, -48, -32, 96, 128); g.restore();
      }
    }
    g.restore();
  }
  function drawMageWardSoak(g, who) {
    const soak = clamp(who.absorb / Math.max(1, who.maxHp * (SKILL_BY_ID.arcaneward.absorb || .07)), 0, 1);
    g.fillStyle = '#111a35'; g.fillRect(-31, 19, 62, 9); g.fillStyle = '#91dbff'; g.fillRect(-29, 21, 58 * soak, 5);
    g.font = '13px "Jua", sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#111a35'; g.fillStyle = '#dcf6ff';
    const label = window.Locale?.translate(`Ward: ${Math.ceil(who.absorb)}`) || `Ward: ${Math.ceil(who.absorb)}`;
    g.strokeText(label, 0, 43); g.fillText(label, 0, 43);
  }
  function drawEmberWardSoak(g, who) {
    const soak=clamp(who.emberWard/Math.max(1,who.maxHp*.03),0,1),y=who.absorb>0?54:19;
    g.fillStyle='#381c17';g.fillRect(-31,y,62,9);g.fillStyle='#ff9745';g.fillRect(-29,y+2,58*soak,5);
    g.font='13px "Jua", sans-serif';g.textAlign='center';g.lineWidth=3;g.strokeStyle='#381c17';g.fillStyle='#ffe5b5';
    const label=window.Locale?.translate(`Ember ward: ${Math.ceil(who.emberWard)}`)||`Ember ward: ${Math.ceil(who.emberWard)}`;
    g.strokeText(label,0,y+24);g.fillText(label,0,y+24);
  }
  // Lead shoes (server flag `leadShoes`, LEAD-SHOES): an overlay on the feet of a hero under water, drawn over the rig for every
  // class and body. They are not an item, so they follow the walk cycle only roughly: each boot lifts a little on its own stride.
  function drawLeadShoes(g, who, t) {
    const shod = who === hero && window.Cutscene?.active ? window.Cutscene.shoes() : who.leadShoes;   // a cutscene decides when they go on and come off
    if (!shod || who.dead || who.sparkTravel || who.mounted) return;
    const stride = who.moving ? Math.sin((who.walk || 0) * 2) : 0;
    g.save(); g.lineJoin = 'round'; g.lineWidth = 2;
    for (const side of [-1, 1]) {
      const lift = stride * side > 0 ? stride * side * 3 : 0, x = side * 8 + (who.moving ? stride * side * 3 : 0), y = 3 - lift;
      const grad = g.createLinearGradient(0, y - 8, 0, y + 3);
      grad.addColorStop(0, '#9aa6b8'); grad.addColorStop(.55, '#5d6778'); grad.addColorStop(1, '#3a4150');
      g.fillStyle = grad; g.strokeStyle = '#1f2430';
      g.beginPath(); g.moveTo(x - 7, y + 3); g.lineTo(x - 7, y - 6); g.quadraticCurveTo(x - 6, y - 9, x - 2, y - 9);
      g.lineTo(x + 2, y - 9); g.quadraticCurveTo(x + 5, y - 8, x + 8, y - 4); g.quadraticCurveTo(x + 11, y, x + 8, y + 3); g.closePath();
      g.fill(); g.stroke();
      g.fillStyle = '#2b313e'; g.fillRect(x - 7, y, 15, 3); // the thick sole
      g.fillStyle = '#c8d1de'; g.fillRect(x - 5, y - 7, 5, 2); // upper-left glint
    }
    g.restore();
  }
  function drawPlayerStun(g, who, t) {
    if (who.dead || !(who.stun > 0 || who.daze > 0)) return;
    const calm = reducedMotion(); g.save(); Moments.stars(g, -154, t);
    const hit = tAll - (who.stunHitAt ?? -99);
    if (hit >= 0 && hit < .3) {
      const r = calm ? 47 : 38 + hit * 80;
      g.globalAlpha = 1 - hit / .3; g.strokeStyle = '#fff8d3'; g.lineWidth = 3;
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4;
        g.beginPath(); g.moveTo(Math.cos(a) * r, -154 + Math.sin(a) * r * .5); g.lineTo(Math.cos(a) * (r + 12), -154 + Math.sin(a) * (r + 12) * .5); g.stroke(); }
    }
    g.restore();
  }
  function drawPriestBuffShell(g, who, t, back = false) {
    if (who.dead || !who.buffs?.length) return;
    g.save(); clipFxHalf(g, -72, back);
    const ending = id => who.buffs.find(b => b.id === id)?.left < 1.5 && Math.floor(t * 8) % 2;
    if (who.buffs.some(b => b.id === 'wardoflight')) {
      const pulse = .5 + .13 * Math.sin(t * 4);
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = ending('wardoflight') ? .16 : pulse;
      g.strokeStyle = '#a7e6ff'; g.lineWidth = 2.7; g.beginPath();
      g.moveTo(0, -137); g.lineTo(42, -113); g.lineTo(45, -39); g.lineTo(0, 4);
      g.lineTo(-45, -39); g.lineTo(-42, -113); g.closePath(); g.stroke();
      g.globalAlpha *= .18; g.fillStyle = '#a7e6ff'; g.fill(); g.restore();
    }
    if (who.buffs.some(b => b.id === 'blessing')) {
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = ending('blessing') ? .13 : .44 + .1 * Math.sin(t * 3);
      g.strokeStyle = '#ffcf6b'; g.lineWidth = 2.4;
      for (const side of [-1, 1]) for (let n = 0; n < 2; n++) {
        const x = side * (42 + n * 13), y = -83 + n * 27;
        g.beginPath(); g.moveTo(x - side * 8, y + 7); g.lineTo(x, y - 9); g.lineTo(x + side * 8, y + 7); g.stroke();
      }
      g.restore();
    }
    g.restore();
  }
  function drawHunterBuffShell(g, who, t, back = false) {
    if (who.look?.class !== 'hunter' || who.dead || !who.buffs?.length) return;
    g.save(); clipFxHalf(g, -83, back);
    for (const b of who.buffs) {
      if (!['huntersmark', 'rapidfire', 'eaglesight'].includes(b.id)) continue;
      const pulse = .45 + .14 * Math.sin(t * 4), ending = b.left < 1.5 && Math.floor(t * 8) % 2;
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = ending ? .14 : pulse;
      g.strokeStyle = b.id === 'huntersmark' ? '#ffbf67' : b.id === 'rapidfire' ? '#d7f889' : '#a8eef2';
      g.lineWidth = 2.5;
      if (b.id === 'huntersmark') {
        g.beginPath(); g.arc(0, -83, 57, 0, 6.283);
        for (const an of [0, 1.571, 3.142, 4.713]) { g.moveTo(Math.cos(an) * 68, -83 + Math.sin(an) * 68);
          g.lineTo(Math.cos(an) * 82, -83 + Math.sin(an) * 82); } g.stroke();
      } else if (b.id === 'rapidfire') {
        for (let i = 0; i < 3; i++) { const y = -117 + i * 37, x = -51 - (t * 33 % 21);
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + 35, y); g.lineTo(x + 24, y - 8);
          g.moveTo(x + 35, y); g.lineTo(x + 24, y + 8); g.stroke(); }
      } else {
        g.beginPath(); g.moveTo(-53, -92); g.quadraticCurveTo(0, -134, 53, -92);
        g.quadraticCurveTo(0, -50, -53, -92); g.moveTo(12, -92); g.arc(0, -92, 12, 0, 6.283); g.stroke();
      }
      g.restore();
    }
    g.restore();
  }
  function interpolate(actor, dt) {
    if (Number.isFinite(actor.danceT)) actor.danceT += dt;
    // Drawn on the line between the last two snapshots (see actormotion.js), not chasing the newest one: that surged at every 10 Hz snapshot.
    ActorMotion.step(actor, dt, performance.now() / 1000, actor === hero);
    // Mounted gaits were authored for 2× travel; 160% travel uses 80% of that cadence.
    if (actor.moving) actor.walk += dt * (actor.mounted ? 8.8 : 11);
    if (actor.atkT > 0) actor.atkT += dt;
    if (actor.dead) actor.deadT += dt;
    if (actor.hurtT > 0) actor.hurtT = Math.max(0, actor.hurtT - dt);
  }
  function update(dt, textDt = dt) {
    tAll += dt;
    window.Skillbar?.update();
    if (Online.connected) {
      window.Blacksmithing?.updateMining();
      inputT -= dt;
      if (inputT <= 0) {
        const [dx, dy] = paused || hero.sparkTravel ? [0, 0] : keyboardDirection();
        const heldMouse = !paused && (!hero.dead || hero.ghost) && !hero.sparkTravel && pointer.down && !hero.target && !hero.pvpTargetId;
        inputT = dx || dy || heldMouse ? .05 : .25;
        Online.send({ type: 'input', dx, dy });
        if (heldMouse) {
          // Reproject the stationary screen cursor through the current camera, even without a pointermove event.
          [pointer.x, pointer.y] = pointerWorld(pointer);
          Online.send({ type: 'move', x: pointer.x, y: pointer.y });
        }
      }
      if (!paused && pendingNpc) {
        const {npc,until}=pendingNpc;
        const canTalk = (!hero.dead && npc.art !== 'spirit_guide') || (hero.ghost && npc.art === 'spirit_guide');
        if(!canTalk || tAll>until) {const gaveUp=canTalk;pendingNpc=null;cityRoute=[];Online.send({type:'stop'});if(gaveUp)window.Announce?.show('That person is out of reach.','error');}
        else if(Math.hypot(hero.x-npc.x,hero.y-npc.y)<=2.5) {pendingNpc=null;cityRoute=[];askNpc(npc);}
        else if(npc.route && tAll-routeTime>.35) {                       // a walker has moved on: take a fresh route to where it is now
          const end=cityRoute[cityRoute.length-1];
          if(!end || Math.hypot(end.x-npc.x,end.y-npc.y)>2.2) {cityRoute=routeTo(npc,true);routeTime=tAll;}
        }
      }
      if (!paused && pendingChest) {
        const chest = chests.find(c => c.id === pendingChest.id && c.expiresAt > tAll);
        if (hero.dead || tAll > pendingChest.until || !chest) { pendingChest = null; cityRoute = []; Online.send({type:'stop'}); }
        else if (Math.hypot(hero.x-chest.x,hero.y-chest.y) <= 1.95) {
          cityRoute = [];
          if (pendingChest.sentAt === undefined) pendingChest.until = Math.max(pendingChest.until, tAll + 4);
          if (pendingChest.sentAt === undefined || tAll - pendingChest.sentAt > .6) { pendingChest.sentAt = tAll; askForChest(chest); }
        }
        else if (!cityRoute.length && tAll - (pendingChest.routedAt ?? -9) > .5) {
          // Out of reach again (the hero drifted, or the first request was early): walk back to it.
          cityRoute = chestRoute(chest, pendingChest.routedAt !== undefined); pendingChest.routedAt = tAll; routeTime = 0;
          pendingChest.until = Math.max(pendingChest.until, tAll + 8);
        }
      }
      if (!paused && pendingGather) followGathering();
      if(!paused && cityRoute.length) {
        if(hero.dead && !hero.ghost)cityRoute=[];
        else {
          // Judge progress by where the server has the hero: the drawn sprite eases toward it and trails by about speed/14 tiles, so
          // waiting for the sprite made the server stand still at every waypoint until the sprite caught up. The next waypoint goes
          // out speed x .45 s early (snapshots are up to .1 s old, plus a slow frame and the trip back), so the server never runs
          // dry, but only when the straight line to it clears the objects. At a hard corner that line is blocked until the hero stands on the
          // corner, and the server then stood still for the trip to the client and back, so the last .15 s of the leg goes out regardless
          // (the server slides the hero along the object).
          const sx=Number.isFinite(hero.nx)?hero.nx:hero.x, sy=Number.isFinite(hero.ny)?hero.ny:hero.y, m=routeMotion;
          if(tAll-m.t>=.25){const moved=Math.hypot(sx-m.x,sy-m.y);if(moved>0)m.v=clamp(moved/(tAll-m.t),3,30);m.x=sx;m.y=sy;m.t=tAll;}
          const ahead=clamp(m.v*.45,.9,6);let advanced=false;
          // A gathering route must reach the safe side of a corner before aiming for the next leg.
          while(cityRoute.length>1&&Math.hypot(sx-cityRoute[0].x,sy-cityRoute[0].y)<ahead&&(segmentFree({x:sx,y:sy},cityRoute[1],.45)||(!pendingGather&&Math.hypot(sx-cityRoute[0].x,sy-cityRoute[0].y)<m.v*.15))){cityRoute.shift();advanced=true;}
          if(cityRoute.length===1&&(Math.hypot(sx-cityRoute[0].x,sy-cityRoute[0].y)<.32||Math.hypot(hero.x-cityRoute[0].x,hero.y-cityRoute[0].y)<.32)){cityRoute.shift();advanced=true;}
          if(cityRoute.length&&(advanced||tAll-routeTime>.35)){Online.send({type:'move',...cityRoute[0]});routeTime=tAll;}
        }
      }
      interpolate(hero, dt); for (const remote of remotePlayers.values()) interpolate(remote, dt);
      for (const g of guards.values()) interpolate(g, dt);
      for (const slime of slimes) { interpolate(slime, dt); if (slime.dead) slime.dieT += dt; }
      for (const remote of ghostPlayers.values()) interpolate(remote, dt);
      for (const slime of ghostSlimes.values()) { interpolate(slime, dt); if (slime.dead) slime.dieT += dt; }
      keepActorsSeparated();
    }
    for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vz -= p.g * dt; p.z = Math.max(0, p.z + p.vz * dt * 6); }
    parts = parts.filter(p => p.t < p.life);
    floaters = DamageNumbers.step(floaters, textDt);
    const aged = Math.max(dt, Math.min(textDt, .12)); for (const e of effects) e.t += aged; effects = effects.filter(e => e.t < (e.life ?? (e.kind === 'ring' ? .9 : .32)));      // on a slow machine too the bow and its arrows, which fly by the clock, stay together
    if (marker) { marker.t += dt; if (marker.t > 1.2) marker = null; }
    // A teleport or a zone change moves the hero far from the camera: jump there instead of gliding across the map.
    if (Math.hypot(hero.x - cam.x, hero.y - cam.y) > 4) { cam.x = hero.x; cam.y = hero.y; }
    else { const k = 1 - Math.pow(.0006, dt); cam.x += (hero.x - cam.x) * k; cam.y += (hero.y - cam.y) * k; }
    if (shakeT > 0) { shakeT -= dt; const k = shakeMag * Math.min(1, shakeT / .25); shakeX = (Math.random() - .5) * 2 * k; shakeY = (Math.random() - .5) * 2 * k; }
    else { shakeX = shakeY = 0; shakeMag = 0; }
    for (const b of ebolts) { b.x += b.fx * b.speed * dt; b.y += b.fy * b.speed * dt; if (b.size >= .8 && Math.random() < .5) parts.push({ x: b.x, y: b.y, z: 38, vx: (Math.random() - .5) * .6, vy: (Math.random() - .5) * .6, vz: .6, life: .28, t: 0, col: b.color, size: 2 + Math.random() * 2.4, g: 1 }); }
    for (const b of bolts) if (b.size >= 14 && Math.random() < .9) parts.push({ x: b.x, y: b.y, z: 40, vx: (Math.random() - .5), vy: (Math.random() - .5), vz: 1 + Math.random() * 3, life: .35, t: 0, col: b.col, size: 3 + Math.random() * 4, g: 4 });
  }

  // ---------- drawing the actors ----------
  const OPT = () => opts || { hairSwatch: ['#c0501e'], skinSwatch: ['#f0a386'], runeSwatch: ['#59d9ff'] };
  const ARMOR = ['#b8321f', '#2f6fd0', '#2f9a4a'];
  function drawSlime(g, s, t) {
    const d = s.d, R = 30 * d.scale, hopK = clamp(s.hop / 1.6, 0, 1), air = s.hopV > 0 ? 1 : s.hop > 0 ? .4 : 0;
    let sx = 1, sy = 1;
    if (s.state === 'windup') { const k = 1 - s.st / (s.windupTime || .45); sx = 1 + k * .28; sy = 1 - k * .3; }
    else if (air) { sx = 1 - hopK * .14; sy = 1 + hopK * .22; }
    else { const b = Math.sin(t * 3 + s.seed) * .04; sx = 1 + b; sy = 1 - b; }
    const w = R * 1.2 * sx, h = R * 1.05 * sy, z = s.hop * 16;
    g.save(); g.translate(0, -z);
    const path = () => { g.beginPath(); g.moveTo(-w, 0); g.bezierCurveTo(-w * 1.08, -h * .95, -w * .55, -h * 1.5, 0, -h * 1.5); g.bezierCurveTo(w * .55, -h * 1.5, w * 1.08, -h * .95, w, 0); g.bezierCurveTo(w * .62, R * .2, -w * .62, R * .2, -w, 0); g.closePath(); };
    const gr = g.createLinearGradient(0, -h * 1.5, 0, R * .2); gr.addColorStop(0, d.col[0]); gr.addColorStop(.55, d.col[1]); gr.addColorStop(1, d.col[2]);
    path(); g.fillStyle = gr; g.fill();
    g.lineWidth = 3.4; g.strokeStyle = OL; g.lineJoin = 'round'; g.stroke();
    // inner glow, gloss and bubbles
    g.save(); path(); g.clip();
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.ellipse(0, R * .1, w * .9, R * .35, 0, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(-w * .38, -h * 1.05, w * .22, h * .16, -.6, 0, 6.283); g.fill();
    g.beginPath(); g.arc(-w * .12, -h * .92, 2.2 * d.scale, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,255,255,.28)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(w * (.15 + i * .18), -h * (.35 + (i % 2) * .22), 2.6 + i, 0, 6.283); g.fill(); }
    g.restore();
    // face
    const lx = s.dir * .8, ey = -h * .62, blink = s.blink < 0;
    for (const ex of [-w * .36, w * .36]) {
      if (blink) { g.strokeStyle = OL; g.lineWidth = 2.6; g.beginPath(); g.moveTo(ex - 5, ey); g.lineTo(ex + 5, ey); g.stroke(); continue; }
      g.fillStyle = '#fff'; g.strokeStyle = OL; g.lineWidth = 2; g.beginPath(); g.ellipse(ex, ey, 6.2 * d.scale ** .6, 7.6 * d.scale ** .6, 0, 0, 6.283); g.fill(); g.stroke();
      g.fillStyle = OL; g.beginPath(); g.ellipse(ex + lx, ey + 1.2, 3.2, 4.4, 0, 0, 6.283); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + lx - 1, ey - 1.2, 1.3, 0, 6.283); g.fill();
    }
    g.strokeStyle = OL; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath();
    if (s.state === 'windup' || s.state === 'lunge') { g.fillStyle = '#5a1a2a'; g.ellipse(0, -h * .28, 6, 5, 0, 0, 6.283); g.fill(); g.stroke(); }
    else { g.moveTo(-4, -h * .3); g.quadraticCurveTo(0, -h * .18, 4, -h * .3); g.stroke(); }
    g.fillStyle = 'rgba(255,120,150,.5)'; g.beginPath(); g.ellipse(-w * .62, -h * .38, 4.2, 2.6, 0, 0, 6.283); g.ellipse(w * .62, -h * .38, 4.2, 2.6, 0, 0, 6.283); g.fill();
    if (s.flash > 0) { path(); g.fillStyle = `rgba(255,255,255,${Math.min(.85, s.flash * 5)})`; g.fill(); }
    if (s.kind === 'big') {                                        // a little crown for the big ones
      g.fillStyle = '#ffd23f'; g.strokeStyle = OL; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-14, -h * 1.5 + 2); g.lineTo(-16, -h * 1.5 - 14); g.lineTo(-7, -h * 1.5 - 6); g.lineTo(0, -h * 1.5 - 17); g.lineTo(7, -h * 1.5 - 6); g.lineTo(16, -h * 1.5 - 14); g.lineTo(14, -h * 1.5 + 2); g.closePath(); g.fill(); g.stroke();
    }
    g.restore();
  }
  // Word-wraps text into at most four lines of `max` pixels in the context's current font; the last line ends in an ellipsis when cut.
  function wrapBubble(g, text, max) {
    const lines = []; let line = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
      let w = word;
      while (g.measureText(w).width > max) {              // a word wider than the bubble is broken
        let n = w.length; while (n > 1 && g.measureText(w.slice(0, n)).width > max) n--;
        if (line) { lines.push(line); line = ''; }
        lines.push(w.slice(0, n)); w = w.slice(n);
      }
      const next = line ? line + ' ' + w : w;
      if (g.measureText(next).width > max) { lines.push(line); line = w; } else line = next;
    }
    if (line) lines.push(line);
    if (lines.length > 4) { lines.length = 4; lines[3] = lines[3].replace(/.{0,2}$/, '') + '…'; }
    return lines;
  }
  // A white speech bubble whose tail points down at (sx, sy + 8); `left` seconds remain, the last half second fades it.
  function drawBubble(g, b, sx, sy, left) {
    g.save(); g.globalAlpha = Math.min(1, left / .5); g.font = '17px "Jua", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    if (!b.lines) b.lines = wrapBubble(g, b.text, 230);
    const lh = 20, pad = 9, w = Math.max(...b.lines.map(l => g.measureText(l).width)) + pad * 2, h = b.lines.length * lh + pad * 2 - 4, r = 9;
    const x = clamp(sx - w / 2, 6, VW - w - 6), y = sy - h, tx = clamp(sx, x + r + 6, x + w - r - 6);
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, tx + 7, y + h, r);
    g.lineTo(tx + 7, y + h); g.lineTo(tx, y + h + 9); g.lineTo(tx - 7, y + h); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
    g.fillStyle = '#fffdf0'; g.strokeStyle = '#151c35'; g.lineWidth = 2.5; g.fill(); g.stroke();
    b.box = { l: x, r: x + w, t: y - 0, b: y + h, lines: b.lines.length, cut: b.lines[b.lines.length - 1].endsWith('…') && !b.text.endsWith('…') }; bubblesDrawn++;
    g.fillStyle = b.party ? '#1d5a8a' : '#1b1b2e';
    b.lines.forEach((l, i) => g.fillText(l, x + pad, y + pad + 14 + i * lh - 2));
    g.restore();
  }
  function drawHero(g, h, t) {
    const o = OPT(), c = hero.look || {};
    const beard = o.hairSwatch[c.hairColor || 0] || '#c0501e', skin = o.skinSwatch[c.skin || 0] || '#f0a386', rune = o.runeSwatch[c.rune || 0] || '#59d9ff', armor = ARMOR[c.armor || 0] || ARMOR[0];
    const face = ((h.fx - h.fy) >= -0.02) ? 1 : -1;
    const walking = h.moving && (!h.dead || h.ghost), ph = h.walk, bob = walking ? Math.abs(Math.sin(ph)) * 4 : Math.sin(t * 2.2) * 1.2;
    const atk = h.atkT > 0 ? h.atkT / .42 : 0, swingA = atk ? lerp(-2.2, 1.1, clamp(atk * 1.6, 0, 1)) : (walking ? -.95 + Math.sin(ph) * .08 : -.95 + Math.sin(t * 1.6) * .03);
    const lunge = atk ? Math.sin(clamp(atk * 1.4, 0, 1) * Math.PI) * 10 : 0;
    g.save();
    if (h.dead && h.ghost) g.globalAlpha *= .45;
    if ((h.dead && !h.ghost) || h.isCorpse) { const k = h.isCorpse ? 1 : clamp(h.deadT * 2.2, 0, 1); g.rotate(k * 1.45 * face); g.translate(0, k * 4); }
    g.scale(face, 1); g.translate(lunge, 0);
    if (h.hurtT > 0) g.translate(-3, 0);
    const skinD = shade(skin, -.16), beardD = shade(beard, -.28), beardL = shade(beard, .25);
    g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = OL; g.lineWidth = 3.4;
    const step = walking ? Math.sin(ph) * 5 : 0;
    // boots and legs
    for (const [x, off] of [[-10, step], [10, -step]]) {
      g.fillStyle = '#5a3826'; g.beginPath(); g.roundRect(x - 8, -22 - bob * .3, 16, 16, 5); g.fill(); g.stroke();
      g.fillStyle = '#3b2418'; g.beginPath(); g.roundRect(x - 10 + off * .3, -9 + Math.max(0, -off) * .3, 21, 11, 5); g.fill(); g.stroke();
      g.strokeStyle = '#efe6d6'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 8, -21 - bob * .3); g.lineTo(x + 8, -21 - bob * .3); g.stroke(); g.strokeStyle = OL; g.lineWidth = 3.4;
    }
    g.translate(0, -bob);
    // back arm
    g.fillStyle = skin; g.beginPath(); g.arc(-24, -34, 7, 0, 6.283); g.fill(); g.stroke();
    // torso
    g.fillStyle = '#7a4a2e'; g.beginPath(); g.ellipse(0, -38, 27, 24, 0, 0, 6.283); g.fill(); g.stroke();
    g.fillStyle = '#93745c'; g.beginPath(); g.ellipse(0, -46, 19, 13, 0, 0, 6.283); g.fill();
    g.fillStyle = '#d0d6e0'; for (const rx of [-11, 11]) { g.beginPath(); g.arc(rx, -47, 2, 0, 6.283); g.fill(); }
    g.fillStyle = '#4a2c1c'; g.beginPath(); g.roundRect(-27, -29, 54, 8, 3); g.fill(); g.stroke();
    g.fillStyle = '#f5c542'; g.beginPath(); g.roundRect(-6, -31, 12, 12, 3); g.fill(); g.stroke();
    // head, beard, hair
    g.fillStyle = skin; g.beginPath(); g.arc(0, -66, 20, 0, 6.283); g.fill(); g.stroke();
    g.fillStyle = beard; g.beginPath(); g.moveTo(-19, -66); g.bezierCurveTo(-26, -44, -14, -24, 0, -18); g.bezierCurveTo(14, -24, 26, -44, 19, -66); g.bezierCurveTo(12, -58, -12, -58, -19, -66); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = beardL; g.lineWidth = 2; g.beginPath(); g.moveTo(-8, -54); g.quadraticCurveTo(-11, -38, -5, -26); g.moveTo(8, -54); g.quadraticCurveTo(11, -38, 5, -26); g.stroke();
    g.strokeStyle = OL; g.lineWidth = 3.4;
    for (const bx of [-9, 9]) { g.fillStyle = beardD; g.beginPath(); g.ellipse(bx, -19, 4.5, 6, 0, 0, 6.283); g.fill(); g.stroke(); g.fillStyle = '#9aa3b5'; g.fillRect(bx - 4, -27, 8, 3); }
    g.fillStyle = beard; g.beginPath(); g.moveTo(-3, -60); g.bezierCurveTo(-14, -66, -19, -57, -18, -53); g.bezierCurveTo(-11, -56, -6, -55, -3, -57); g.closePath(); g.moveTo(3, -60); g.bezierCurveTo(14, -66, 19, -57, 18, -53); g.bezierCurveTo(11, -56, 6, -55, 3, -57); g.closePath(); g.fill(); g.stroke();
    if (h.roar > 0 || atk) { g.fillStyle = '#4a1420'; g.beginPath(); g.ellipse(0, -55, 6, 5, 0, 0, 6.283); g.fill(); }
    g.fillStyle = '#f09a7c'; g.beginPath(); g.arc(1, -62, 5.2, 0, 6.283); g.fill(); g.stroke();
    g.fillStyle = OL; for (const ex of [-8, 8]) { g.beginPath(); g.ellipse(ex, -70, 2.4, 3.4, 0, 0, 6.283); g.fill(); }
    g.fillStyle = '#fff'; for (const ex of [-8, 8]) { g.beginPath(); g.arc(ex - .7, -71.2, 1, 0, 6.283); g.fill(); }
    g.strokeStyle = beardD; g.lineWidth = 3.6; g.beginPath(); g.moveTo(-14, -77); g.lineTo(-4, -74); g.moveTo(14, -77); g.lineTo(4, -74); g.stroke();
    g.strokeStyle = OL; g.lineWidth = 3.4; g.fillStyle = beard; g.beginPath(); g.moveTo(-20, -70); g.bezierCurveTo(-24, -92, 24, -92, 20, -70); g.bezierCurveTo(12, -78, -12, -78, -20, -70); g.closePath(); g.fill(); g.stroke();
    // pauldrons
    for (const [x, s] of [[-27, -1], [27, 1]]) {
      g.fillStyle = '#c4ccd9'; g.beginPath(); g.moveTo(x + s * 4, -60); g.lineTo(x + s * 10, -76); g.lineTo(x + s * 14, -58); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = armor; g.beginPath(); g.arc(x, -52, 13, 0, 6.283); g.fill(); g.stroke();
      g.strokeStyle = '#aab3c4'; g.lineWidth = 3; g.beginPath(); g.arc(x, -52, 9.5, 0, 6.283); g.stroke(); g.strokeStyle = OL; g.lineWidth = 3.4;
    }
    // axe arm: pivot at the front shoulder
    g.save(); g.translate(23, -44); g.rotate(swingA);
    g.strokeStyle = OL; g.lineWidth = 8; g.beginPath(); g.moveTo(0, 8); g.lineTo(0, -56); g.stroke();
    g.strokeStyle = '#8a5a34'; g.lineWidth = 4.2; g.beginPath(); g.moveTo(0, 8); g.lineTo(0, -56); g.stroke();
    g.strokeStyle = '#f5c542'; g.lineWidth = 3; g.beginPath(); g.moveTo(-3, -6); g.lineTo(3, -6); g.moveTo(-3, -30); g.lineTo(3, -30); g.stroke();
    g.fillStyle = '#c8d2e6'; g.strokeStyle = OL; g.lineWidth = 3.4;
    g.beginPath(); g.moveTo(0, -48); g.quadraticCurveTo(20, -52, 26, -36); g.quadraticCurveTo(16, -34, 4, -40); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0, -48); g.quadraticCurveTo(-20, -52, -26, -36); g.quadraticCurveTo(-16, -34, -4, -40); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = rune; g.lineWidth = 2.4; g.shadowColor = rune; g.shadowBlur = 8; g.beginPath(); g.moveTo(-15, -45); g.lineTo(-9, -40); g.moveTo(15, -45); g.lineTo(9, -40); g.stroke(); g.shadowBlur = 0;
    g.fillStyle = skin; g.strokeStyle = OL; g.lineWidth = 3.4; g.beginPath(); g.arc(0, -2, 8, 0, 6.283); g.fill(); g.stroke();
    g.restore();
    g.restore();
  }

  // ---------- slimes as sprites (assets/slimes_<kind>.png + slimes.txt, drawn by tools/make_slime_sprites.py) ----------
  let meadowEliteSrc = null, cragsEliteSrc = null, rimeEliteSrc = null, fenEliteSrc = null, wyrdEliteSrc = null, bifrostEliteSrc = null, astralEliteSrc = null, orreryEliteSrc = null, prismEliteSrc = null, stormEliteSrc = null, ribbonEliteSrc = null, tangleEliteSrc = null, lapisEliteSrc = null, veyrEliteSrc = null, cairnEliteSrc = null, sunwardEliteSrc = null, yearEliteSrc = null, slimeSrc = null, beetleSrc = null, cragSrc = null, rimeSrc = null, fenSrc = null, wyrdSrc = null, vaultSrc = null, skySrc = null, deepSrc = null, astralSrc = null, prismSrc = null, orrerySrc = null, moonsporeSrc = null, stormglassSrc = null, sunwardSrc = null, ribbonwildSrc = null, tanglecrownSrc = null, worldheartSrc = null, lapisSrc = null, frostwakeSrc = null, cairnSrc = null, bankSrc = null, yearSrc = null, moonwellSrc = null, moonwellGardenSrc = null, cathedralSrc = null;    // {meta, img: {kind: Image}}
  // Share the renderer's bank selection with loading, including borrowed boss/add art.
  // Loading every zone here used to start hundreds of image requests at login.
  let slimeSpriteConfig = null;
  const enemyArt = new Map();
  const slimeArt = { source: () => slimeSrc, load: () => slimeSpriteConfig && loadSlimeSprites(slimeSpriteConfig) };
  for (const [kinds, source, load] of [
    [['hollow_rider'],()=>window.Halloween?.source,()=>window.Halloween?.load()],
    [['bloomwarden'],()=>window.Easter?.source,()=>window.Easter?.load()],
    [['briarheart'],()=>window.Valentines?.source,()=>window.Valentines?.load()],
    [['starrocketeer'],()=>window.NewYear?.source,()=>window.NewYear?.load()],
    [['birchcrown'],()=>window.Solstice?.source,()=>window.Solstice?.load()],
    [['grinch'],()=>window.Christmas?.source,()=>window.Christmas?.load()],
    [CATHEDRAL_KINDS, () => cathedralSrc, loadCathedralSprites],
    [YEAR_KINDS, () => yearSrc, loadYearSprites],
    [CAIRN_KINDS, () => cairnSrc, loadCairnSprites],
    [FROSTWAKE_KINDS, () => frostwakeSrc, loadFrostwakeSprites],
    [LAPIS_KINDS, () => lapisSrc, loadLapisSprites],
    [MEADOW_ELITES, () => meadowEliteSrc, loadMeadowElites],
    [CRAGS_ELITES, () => cragsEliteSrc, loadCragsElites],
    [RIME_ELITES, () => rimeEliteSrc, loadRimeElites],
    [FEN_ELITES, () => fenEliteSrc, loadFenElites],
    [WYRD_ELITES, () => wyrdEliteSrc, loadWyrdElites],
    [BIFROST_ELITES, () => bifrostEliteSrc, loadBifrostElites],
    [ASTRAL_ELITES, () => astralEliteSrc, loadAstralElites],
    [ORRERY_ELITES, () => orreryEliteSrc, loadOrreryElites],
    [PRISM_ELITES, () => prismEliteSrc, loadPrismElites],
    [RIBBON_ELITES, () => ribbonEliteSrc, loadRibbonElites],
    [TANGLE_ELITES, () => tangleEliteSrc, loadTangleElites],
    [LAPIS_ELITES, () => lapisEliteSrc, loadLapisElites],
    [VEYR_ELITES, () => veyrEliteSrc, loadVeyrElites],
    [CAIRN_ELITES, () => cairnEliteSrc, loadCairnElites],
    [SUNWARD_ELITES, () => sunwardEliteSrc, loadSunwardElites],
    [YEAR_ELITES, () => yearEliteSrc, loadYearElites],
    [STORM_ELITES, () => stormEliteSrc, loadStormElites],
    [WORLDHEART_KINDS, () => worldheartSrc, loadWorldheartSprites],
    [TANGLECROWN_KINDS, () => tanglecrownSrc, loadTanglecrownSprites],
    [RIBBONWILD_KINDS, () => ribbonwildSrc, loadRibbonwildSprites],
    [SUNWARD_KINDS, () => sunwardSrc, loadSunwardSprites],
    [STORMGLASS_KINDS, () => stormglassSrc, loadStormglassSprites],
    [['moonwell_echo'], () => moonwellSrc, loadMoonwellSprites],
    [MOONWELL_KINDS, () => moonwellGardenSrc, loadMoonwellGardenSprites],
    [['beetle'], () => beetleSrc, loadBeetleSprites],
    [CRAG_KINDS, () => cragSrc, loadCragSprites],
    [RIME_KINDS, () => rimeSrc, loadRimeSprites],
    [FEN_KINDS, () => fenSrc, loadFenSprites],
    [WYRD_KINDS, () => wyrdSrc, loadWyrdSprites],
    [SKY_KINDS, () => skySrc, loadSkySprites],
    [DEEP_KINDS, () => deepSrc, loadDeepSprites],
    [ASTRAL_KINDS, () => astralSrc, loadAstralSprites],
    [PRISM_KINDS, () => prismSrc, loadPrismSprites],
    [ORRERY_KINDS, () => orrerySrc, loadOrrerySprites],
    [MOONSPORE_KINDS, () => moonsporeSrc, loadMoonsporeSprites],
    [VAULT_KINDS, () => vaultSrc, loadVaultSprites],
  ]) {
    const bank = { source, load };
    for (const kind of kinds) if (!enemyArt.has(kind)) enemyArt.set(kind, bank);
  }
  const enemySource = s => {
    const source = (enemyArt.get(s.kind) || slimeArt).source();
    return source?.img[s.kind] ? source : null;
  };
  const enemyArtPending = new Set(), enemyArtRetry = new Map();
  function loadSceneEnemyArt(enemies) {
    const banks = new Map();
    const add = kind => {
      const bank = enemyArt.get(kind) || slimeArt;
      if (!banks.has(bank)) banks.set(bank, new Set());
      banks.get(bank).add(kind);
    };
    // Dormant story and raid helpers are present in snapshots but never drawn.
    for (const enemy of enemies) if (enemy.state !== 'waiting' && enemy.kind !== 'gmi_dummy') add(enemy.kind);
    // These older NPC drawings remain fallbacks while the dedicated NPC art loads.
    for (const npc of City.npcs) {
      const prefix = npc.art?.split('_')[0];
      const kind = { sun: SUNWARD_KINDS[0], ribbon: RIBBONWILD_KINDS[0], tangle: TANGLECROWN_KINDS[0],
        heart: WORLDHEART_KINDS[0], lapis: LAPIS_KINDS[0], frostwake: FROSTWAKE_KINDS[0],
        cairn: CAIRN_KINDS[0], year: YEAR_KINDS[0] }[prefix];
      if (kind) add(kind);
    }
    const applyTops = (bank, kinds) => {
      const tops = bank.source()?.meta.tops;
      for (const kind of kinds) if (tops?.[kind] && SLIME[kind]) SLIME[kind].top = tops[kind];
    };
    for (const [bank, kinds] of banks) {
      applyTops(bank, kinds);
      if ([...kinds].every(kind => bank.source()?.img[kind]) || enemyArtPending.has(bank) || performance.now() < (enemyArtRetry.get(bank) || 0)) continue;
      enemyArtPending.add(bank);
      Promise.resolve().then(() => bank.load([...kinds])).finally(() => {
        enemyArtPending.delete(bank);
        applyTops(bank, kinds);
        if ([...kinds].some(kind => !bank.source()?.img[kind])) enemyArtRetry.set(bank, performance.now() + 5000);
      });
    }
  }
  const SLIME_K = 2.1, DIE_SHOW = 1.7;                      // sprite pixel -> screen px; seconds a dead slime stays on screen
  const enemyBounds = new WeakMap();
  // Per-kind frame size (docs/kind-frames.md). A manifest may carry kindFrames {kind: {frame: [w, h], anchor: [x, y]}};
  // every other kind keeps the zone-wide meta.frame/meta.anchor. Cached per manifest and kind: nothing allocates per frame.
  const KIND_FRAME_MIN = 32, KIND_FRAME_MAX = 192, kindFrameCache = new WeakMap();
  const ART_FROM = new Map(CATHEDRAL_ENEMIES.filter(e => e.artFrom).map(e => [e.kind, e.artFrom]));   // a kind that borrows another kind's atlas also borrows its frame
  function frameOf(src, kind) {
    let cache = kindFrameCache.get(src.meta);
    if (!cache) kindFrameCache.set(src.meta, cache = new Map());
    let f = cache.get(kind);
    if (f) return f;
    const m = src.meta, own = m.kindFrames?.[kind] || m.kindFrames?.[ART_FROM.get(kind)];
    let [w, h] = m.frame, [ax, ay] = m.anchor, owned = false;
    if (own) {
      const [ow, oh] = own.frame || [], [oax, oay] = own.anchor || [], img = src.img?.[kind];
      const sane = Number.isInteger(ow) && Number.isInteger(oh) && ow >= KIND_FRAME_MIN && oh >= KIND_FRAME_MIN && ow <= KIND_FRAME_MAX && oh <= KIND_FRAME_MAX
        && Number.isInteger(oax) && Number.isInteger(oay) && oax >= 0 && oax < ow && oay >= 0 && oay < oh;
      const sized = !img || !img.naturalWidth || (img.naturalWidth === 8 * ow && img.naturalHeight === 5 * oh);
      if (sane && sized) { [w, h, ax, ay, owned] = [ow, oh, oax, oay, true]; }
      else console.warn('kindFrames rejected', kind, own, 'using the zone-wide frame');
    }
    f = { w, h, ax, ay, own: owned, shadow: owned ? w / m.frame[0] : 1 };     // a kind drawn k times wider than the zone's frame gets k times the shadow
    if (!own || src.img?.[kind]?.naturalWidth) cache.set(kind, f);     // an unloaded atlas cannot be size-checked yet: ask again next time
    return f;
  }
  // Cull margin and shadow follow a kind's OWN frame; every other kind keeps the old fixed values exactly.
  // With models on, a sculpted creature says itself how wide and tall it stands (screen pixels at scale 1).
  const tallOf = s => window.Figures3D?.on && window.Creatures3D?.has(ART_FROM.get(s.kind) || s.kind) ? window.Creatures3D.extent(ART_FROM.get(s.kind) || s.kind) : null;
  const enemyCullMargin = s => { const T = tallOf(s); if (T) return Math.max(100, Math.ceil(Math.max(T[1], T[0]) * 1.3 * s.d.scale)); const src = enemySource(s), f = src && frameOf(src, s.kind); return f?.own ? Math.max(100, Math.ceil(f.h * SLIME_K * s.d.scale)) : 100; };
  const enemyShadowK = s => { const src = enemySource(s); return src ? frameOf(src, s.kind).shadow : 1; };
  function enemyHitbox(s) {
    const T = tallOf(s); if (T) return { x0: -T[0] * .8 / SLIME_K, x1: T[0] * .8 / SLIME_K, y0: -T[1] / SLIME_K, y1: 6 };
    const src = enemySource(s), img = src?.img[s.kind];
    if (!img) return { x0: -16, x1: 16, y0: -(s.d.top || 28), y1: 5 };
    let b = enemyBounds.get(img);
    if (b) return b;
    const { w: fw, h: fh, ax, ay } = frameOf(src, s.kind), row = src.meta.clips.idle.row;
    const c = document.createElement('canvas'); c.width = fw; c.height = fh;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, row * fh, fw, fh, 0, 0, fw, fh);
    const pixels = g.getImageData(0, 0, fw, fh).data;
    let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (pixels[(y * fw + x) * 4 + 3] > 16) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
    }
    b = x1 < 0 ? { x0: -16, x1: 16, y0: -28, y1: 5 } : { x0: x0 - ax, x1: x1 - ax, y0: y0 - ay, y1: y1 - ay };
    enemyBounds.set(img, b);
    return b;
  }
  function drawTargetPortrait(target, canvas) {
    if (target.npc) { const n = City.npcs.find(n => n.id === target.id); return n ? City.portraitTo(n, canvas) : false; }
    if (target.player) {
      const g=canvas.getContext('2d'), remote=remotePlayers.get(target.id); g.clearRect(0,0,96,96);
      if (remote?.sprite) {
        const sprite = remote.sprite, model = window.Folk3D?.bust(sprite, 96); if (model) { g.drawImage(model, 0, 0); return true; }
        const frame = sprite.frame('idle', 0, 0); // direction 0 faces the camera
        g.imageSmoothingEnabled = false;
        const head = frame._head;      // a Gnome's head sits much lower than the class portrait window
        Figures.draw(g, frame, ...(head ? [Math.round(head[0]) - 24, Math.round(head[1]) - 27, 48, 48] : sprite.meta.portrait || [56, 18, 48, 48]), 0, 0, 96, 96);
        return !window.Figures3D?.on;      // with models on, ask again until the model is in
      }
      g.fillStyle='#352c49'; g.fillRect(0,0,96,96); g.fillStyle='#f8e0a4'; g.font='50px "Jua", sans-serif'; g.textAlign='center'; g.fillText(target.name.slice(0,1).toUpperCase(),48,65); return false;
    }
    const g = canvas.getContext('2d'), s = { kind: target.kind, d: SLIME[target.kind] }, src = enemySource(s), img = src?.img[target.kind];
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (target.kind === 'gmi_dummy') {
      g.save(); g.translate(canvas.width / 2, canvas.height - 5);
      const k = Math.min(canvas.width / 90, canvas.height / 140); g.scale(k, k);
      GMIsland.dummy(g, { hurtT: 0 }, 0); g.restore(); return true;
    }
    if (window.Figures3D?.face(g, target.kind, s.d, ART_FROM.get(target.kind) || target.kind, canvas.width)) return true;
    if (!img) {
      g.fillStyle = s.d?.col?.[1] || '#be8a88';
      g.beginPath(); g.arc(48, 50, 28, 0, Math.PI * 2); g.fill();
      return false;
    }
    const b = enemyHitbox(s), { w: fw, h: fh, ax, ay } = frameOf(src, target.kind);
    const x = Math.max(0, Math.floor(b.x0 + ax)), y = Math.max(0, Math.floor(b.y0 + ay));
    const w = Math.min(fw - x, Math.ceil(b.x1 - b.x0)), h = Math.min(fh - y, Math.ceil(b.y1 - b.y0));
    if (w > 0 && h > 0) {
      const scale = Math.min(78 / w, 78 / h), dw = w * scale, dh = h * scale;
      g.imageSmoothingEnabled = false;
      Figures.draw(g, img, x, src.meta.clips.idle.row * fh + y, w, h, (96 - dw) / 2, (96 - dh) / 2, dw, dh);
    }
    return !window.Figures3D?.coming(target.kind, ART_FROM.get(target.kind) || target.kind);
  }
  // Test mode (window.__valhallaTestSprites): one small coloured block per enemy kind instead of the atlas PNGs. The clip
  // table is the real one's shape (same names, frame counts and rates), so every animation state still finds its frame.
  const stubEnemies = (kinds, colours) => {
    const clips = { idle: { fps: 6, n: 6, row: 0 }, walk: { fps: 10, n: 8, row: 1 }, attack: { fps: 12, n: 8, row: 2 }, hurt: { fps: 10, n: 4, row: 3 }, die: { fps: 8, n: 8, row: 4 } };
    const meta = { frame: [12, 12], anchor: [6, 11], kinds, clips }, img = {};
    for (const k of kinds) {
      const c = document.createElement('canvas'); c.width = 8 * 12; c.height = 5 * 12; const g = c.getContext('2d');
      g.fillStyle = colours[k] || '#c33';
      for (let row = 0; row < 5; row++) for (let n = 0; n < 8; n++) g.fillRect(n * 12 + 2, row * 12 + 3, 8, 8);
      img[k] = c;
    }
    return { meta, img };
  };
  const stubOn = () => window.__valhallaTestSprites === true;
  function loadSlimeSprites(cfg) {
    if (slimeSrc) return;
    if (stubOn()) { slimeSrc = stubEnemies(['green', 'blue', 'pink', 'yellow', 'big'], { green: '#4c4', blue: '#48f', pink: '#f6a', yellow: '#ee3', big: '#a5f' }); return; }
    return fetch(cfg.json).then(r => r.json()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = cfg.png.replace('%k', k); })))
      .then(imgs => { const img = {}; meta.kinds.forEach((k, n) => img[k] = imgs[n]); slimeSrc = { meta, img }; for (const k of meta.kinds) if (meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { slimeSrc = null; });
  }
  function loadBeetleSprites() {
    if (beetleSrc) return;
    if (stubOn()) { beetleSrc = stubEnemies(['beetle'], { beetle: '#963' }); return; }
    return fetch('assets/ironhide.txt').then(r => r.json()).then(meta => new Promise((resolve, reject) => {
      const img = new Image(); img.onload = () => resolve({ meta, img: { beetle: img } });
      img.onerror = reject; img.src = 'assets/ironhide.png';
    })).then(src => { beetleSrc = src; if (src.meta.tops?.beetle) SLIME.beetle.top = src.meta.tops.beetle; }).catch(() => { beetleSrc = null; });
  }
  // Emberfall Crags monsters: one atlas per kind (assets/crags_<kind>.png, scripts/make_crag_sprites.py), the
  // same five clips and frame meanings as the Ironhide Beetle.
  function loadCragSprites() {
    if (cragSrc) return;
    if (stubOn()) { cragSrc = stubEnemies(CRAG_KINDS, { wisp: '#6ef', spider: '#555', wraith: '#a6f', golem: '#e83', cinderlord: '#fa4' }); return; }
    return fetch('assets/crags.txt').then(r => r.json()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/crags_${k}.png`; })))
      .then(imgs => { const img = {}; meta.kinds.forEach((k, n) => img[k] = imgs[n]); cragSrc = { meta, img }; for (const k of meta.kinds) if (meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { cragSrc = null; });
  }
  // Gloamfen monsters: assets/fen_<kind>.png (scripts/make_fen_sprites.py), the same clips again.
  function loadFenSprites() {
    if (fenSrc) return;
    if (stubOn()) { fenSrc = stubEnemies(FEN_KINDS, { toad: '#7c4', croc: '#5a3', knight: '#8ca', hydra: '#a6c', gloomroot: '#4fa' }); return; }
    return fetch('assets/fen.txt').then(r => r.json()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/fen_${k}.png`; })))
      .then(imgs => { const img = {}; meta.kinds.forEach((k, n) => img[k] = imgs[n]); fenSrc = { meta, img }; for (const k of meta.kinds) if (meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { fenSrc = null; });
  }
  // Undervault monsters: assets/vault_<kind>.png (scripts/make_vault_sprites.py), the same clips again. Until an atlas loads
  // (or when none exists) enemySource is null and the procedural slime body is drawn.
  function loadVaultSprites() {
    if (vaultSrc) return;
    if (stubOn()) { vaultSrc = stubEnemies(VAULT_KINDS, { thrall: '#cba', archer: '#dc8', acolyte: '#a7f', gatewarden: '#fd8', choir: '#8df', colossus: '#9cf', hollowking: '#9f8' }); return; }
    return fetch('assets/vault.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/vault_${k}.png`; })))
      .then(imgs => { const img = {}; meta.kinds.forEach((k, n) => img[k] = imgs[n]); vaultSrc = { meta, img }; for (const k of meta.kinds) if (meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { vaultSrc = null; });
  }
  // Wyrdwood monsters: assets/wyrd_<kind>.png (scripts/make_wyrd_sprites.py), the same clips again.
  function loadWyrdSprites() {
    if (wyrdSrc) return;
    if (stubOn()) { wyrdSrc = stubEnemies(WYRD_KINDS, { boar: '#a64', crow: '#446', troll: '#6a5', weaver: '#a6e', ram: '#9cf', oakhorn: '#e83', hrungnir: '#8af' }); return; }
    return fetch('assets/wyrd.txt').then(r => r.json()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/wyrd_${k}.png`; })))
      .then(imgs => { const img = {}; meta.kinds.forEach((k, n) => img[k] = imgs[n]); wyrdSrc = { meta, img }; for (const k of meta.kinds) if (meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { wyrdSrc = null; });
  }
  // Bifrost Reach monsters: assets/sky_<kind>.png (scripts/make_sky_sprites.py), the same clips again.
  function loadSkySprites() {
    if (skySrc) return;
    if (stubOn()) { skySrc = stubEnemies(SKY_KINDS, { galehound: '#9bd', prismgolem: '#a9f', skyray: '#58c', einherjar: '#8cd', thunderroc: '#fc6' }); return; }
    return fetch('assets/sky.txt').then(r => r.json()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/sky_${k}.png`; })))
      .then(imgs => { const img = {}; meta.kinds.forEach((k, n) => img[k] = imgs[n]); skySrc = { meta, img }; for (const k of meta.kinds) if (meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { skySrc = null; });
  }
  // Ran's Deep monsters: assets/deep_<kind>.png (scripts/make_deep_sprites.py), the same clips again.
  function loadDeepSprites() {
    if (deepSrc) return;
    if (stubOn()) { deepSrc = stubEnemies(DEEP_KINDS, { draugr: '#6aa', angler: '#7fe', moray: '#bd5', siren: '#e8d', shellback: '#7a8', kraken: '#a7e', hvitserk: '#cb4', ghostmaw: '#dff' }); return; }
    return fetch('assets/deep.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/deep_${k}.png`; })))
      .then(imgs => { const img = {}; meta.kinds.forEach((k, n) => img[k] = imgs[n]); deepSrc = { meta, img }; for (const k of meta.kinds) if (meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { deepSrc = null; });
  }
  function loadAstralSprites() {
    if (astralSrc) return;
    if (stubOn()) { astralSrc = stubEnemies(ASTRAL_KINDS, { voidmoth: '#a8f', crystalwyrm: '#6ef', orbitbeetle: '#fa4', eclipsedryad: '#8d6', meteorgolem: '#b9f' }); return; }
    return fetch('assets/astral.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/astral_${k}.png`; })))
      .then(imgs => { const img = {}; meta.kinds.forEach((k, n) => img[k] = imgs[n]); astralSrc = { meta, img }; for (const k of meta.kinds) if (meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { astralSrc = null; });
  }
  function loadPrismSprites() {
    if (prismSrc) return;
    if (stubOn()) { prismSrc = stubEnemies(PRISM_KINDS, {miragejackal:'#c9a',shardscarab:'#7dc',glassharrier:'#a9e',prismsentinel:'#ace',mirrorqueen:'#d8f',sunshard:'#fc9'}); return; }
    return fetch('assets/prism.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/prism_${k}.png`; })))
      .then(imgs => { const img = {}; meta.kinds.forEach((k, n) => img[k] = imgs[n]); prismSrc = { meta, img }; for (const k of meta.kinds) if (meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { prismSrc = null; });
  }
  function loadOrrerySprites() {
    if (orrerySrc) return;
    if (stubOn()) { orrerySrc = stubEnemies(ORRERY_KINDS, {bronzemantis:'#ca6',gearling:'#9cb',orbitseer:'#ade',chronoguard:'#bac',pendulummatron:'#eaa',epochengine:'#db8'}); return; }
    return fetch('assets/orrery.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/orrery_${k}.png`; })))
      .then(imgs => { const img = {}; meta.kinds.forEach((k, n) => img[k] = imgs[n]); orrerySrc = { meta, img }; for (const k of meta.kinds) if (meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { orrerySrc = null; });
  }
  function loadMoonsporeSprites() {
    if (moonsporeSrc) return;
    if (stubOn()) { moonsporeSrc = stubEnemies(MOONSPORE_KINDS, {glowcapgrazer:'#bfa',silkwing:'#cfe',rootlurker:'#ca8',lanternwraith:'#bfa',mireheart:'#eba',silverwidow:'#ebf',nightbloom:'#efa'}); return; }
    return fetch('assets/moonspore.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/moonspore_${k}.png`; })))
      .then(imgs => { const img = {}; meta.kinds.forEach((k, n) => img[k] = imgs[n]); moonsporeSrc = { meta, img }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { moonsporeSrc = null; });
  }
  function loadStormglassSprites() {
    if (stormglassSrc) return;
    if (stubOn()) { stormglassSrc=stubEnemies(STORMGLASS_KINDS,{saltclaw:'#9dc',stormgull:'#eff',glassray:'#8ef',breakersentinel:'#cca',maelstromheart:'#c9f'}); return; }
    return fetch('assets/stormglass.txt').then(r=>r.ok?r.json():Promise.reject()).then(meta=>Promise.all(meta.kinds.map(k=>new Promise((res,rej)=>{
      const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=`assets/stormglass_${k}.png`;
    }))).then(imgs=>{stormglassSrc={meta,img:Object.fromEntries(meta.kinds.map((k,n)=>[k,imgs[n]]))}; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k];})).catch(()=>{stormglassSrc=null;});
  }
  function loadSunwardSprites() {
    if (sunwardSrc) return;
    const kinds=SUNWARD_KINDS;
    if (stubOn()) { sunwardSrc=stubEnemies(kinds,{meadowhare:'#ca9',sunbacksnail:'#ac9',brushfox:'#d85',spadebadger:'#aab',honeyjaw:'#b86',wickerwarden:'#db9'}); return; }
    return fetch('assets/sunward.txt').then(r=>r.ok?r.json():Promise.reject()).then(withoutVillagers).then(meta=>Promise.all(meta.kinds.map(k=>new Promise((res,rej)=>{
      const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=`assets/sunward_${k}.png`;
    }))).then(imgs=>{sunwardSrc={meta,img:Object.fromEntries(meta.kinds.map((k,n)=>[k,imgs[n]]))}; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k];})).catch(()=>{sunwardSrc=null;});
  }
  function loadRibbonwildSprites() {
    if (ribbonwildSrc) return;
    const kinds=RIBBONWILD_KINDS;
    if (stubOn()) { ribbonwildSrc=stubEnemies(kinds,{ribbongecko:'#3cc',balloonbeetle:'#b7d',paintedmacaw:'#5bd',jesterling:'#e8a',paradegryphon:'#d9b',maskcolossus:'#ad9'}); return; }
    return fetch('assets/ribbonwild.txt').then(r=>r.ok?r.json():Promise.reject()).then(withoutVillagers).then(meta=>Promise.all(meta.kinds.map(k=>new Promise((res,rej)=>{
      const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=`assets/ribbonwild_${k}.png`;
    }))).then(imgs=>{ribbonwildSrc={meta,img:Object.fromEntries(meta.kinds.map((k,n)=>[k,imgs[n]]))}; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k];})).catch(()=>{ribbonwildSrc=null;});
  }
  function loadTanglecrownSprites() {
    if (tanglecrownSrc) return;
    const kinds=TANGLECROWN_KINDS;
    if (stubOn()) { tanglecrownSrc=stubEnemies(kinds,{orchidmantis:'#ae8',canopyglider:'#7cb',poolcaiman:'#7a9',drumgorilla:'#a87',jadeanaconda:'#4b9',crownjaguar:'#da7'}); return; }
    return fetch('assets/tanglecrown.txt').then(r=>r.ok?r.json():Promise.reject()).then(withoutVillagers).then(meta=>Promise.all(meta.kinds.map(k=>new Promise((res,rej)=>{
      const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=`assets/tanglecrown_${k}.png`;
    }))).then(imgs=>{tanglecrownSrc={meta,img:Object.fromEntries(meta.kinds.map((k,n)=>[k,imgs[n]]))}; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k];})).catch(()=>{tanglecrownSrc=null;});
  }
  function loadWorldheartSprites() {
    if (worldheartSrc) return;
    const kinds=WORLDHEART_KINDS;
    if (stubOn()) { worldheartSrc=stubEnemies(kinds,{sapbeetle:'#da9',lanternhornet:'#dd9',mosslemur:'#ad9',barkmimic:'#b98'}); return; }
    return fetch('assets/worldheart.txt').then(r=>r.ok?r.json():Promise.reject()).then(withoutVillagers).then(meta=>Promise.all(meta.kinds.map(k=>new Promise((res,rej)=>{
      const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=`assets/worldheart_${k}.png`;
    }))).then(imgs=>{worldheartSrc={meta,img:Object.fromEntries(meta.kinds.map((k,n)=>[k,imgs[n]]))}; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k];})).catch(()=>{worldheartSrc=null;});
  }
  function loadRimeElites() {
    if (rimeEliteSrc) return;
    if (stubOn()) { rimeEliteSrc = stubEnemies(RIME_ELITES, { hoarhorn: '#cde', whitewail: '#eef', shardback: '#6be' }); return; }
    return fetch('assets/rimeelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/rimeelites_${k}.png`;
    }))).then(imgs => { rimeEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { rimeEliteSrc = null; });
  }
  function loadFenElites() {
    if (fenEliteSrc) return;
    if (stubOn()) { fenEliteSrc = stubEnemies(FEN_ELITES, { bellowmaw: '#8b4', rustmarshal: '#a63' }); return; }
    return fetch('assets/fenelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/fenelites_${k}.png`;
    }))).then(imgs => { fenEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { fenEliteSrc = null; });
  }
  function loadBifrostElites() {
    if (bifrostEliteSrc) return;
    if (stubOn()) { bifrostEliteSrc = stubEnemies(BIFROST_ELITES, { skoll: '#8ab', shardking: '#a8f', heimdallr: '#9cf' }); return; }
    return fetch('assets/bifrostelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/bifrostelites_${k}.png`;
    }))).then(imgs => { bifrostEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { bifrostEliteSrc = null; });
  }
  function loadAstralElites() {
    if (astralEliteSrc) return;
    if (stubOn()) { astralEliteSrc = stubEnemies(ASTRAL_ELITES, { cometmaw: '#8cf', eclipsequeen: '#a6c', orbitwarden: '#fd8' }); return; }
    return fetch('assets/astralelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/astralelites_${k}.png`;
    }))).then(imgs => { astralEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { astralEliteSrc = null; });
  }
  function loadOrreryElites() {
    if (orreryEliteSrc) return;
    if (stubOn()) { orreryEliteSrc = stubEnemies(ORRERY_ELITES, { mainspringwyrm: '#da8' }); return; }
    return fetch('assets/orreryelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/orreryelites_${k}.png`;
    }))).then(imgs => { orreryEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { orreryEliteSrc = null; });
  }
  function loadVeyrElites() {
    if (veyrEliteSrc) return;
    if (stubOn()) { veyrEliteSrc = stubEnemies(VEYR_ELITES, { lanternqueen: '#ec6', barkcolossus: '#a85', ambergolem: '#e94' }); return; }
    return fetch('assets/veyrelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/veyrelites_${k}.png`;
    }))).then(imgs => { veyrEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { veyrEliteSrc = null; });
  }
  function loadCairnElites() {
    if (cairnEliteSrc) return;
    if (stubOn()) { cairnEliteSrc = stubEnemies(CAIRN_ELITES, { avalanchebear: '#9bd' }); return; }
    return fetch('assets/cairnelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/cairnelites_${k}.png`;
    }))).then(imgs => { cairnEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { cairnEliteSrc = null; });
  }
  function loadSunwardElites() {
    if (sunwardEliteSrc) return;
    if (stubOn()) { sunwardEliteSrc = stubEnemies(SUNWARD_ELITES, { harrowox: '#a96' }); return; }
    return fetch('assets/sunwardelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/sunwardelites_${k}.png`;
    }))).then(imgs => { sunwardEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { sunwardEliteSrc = null; });
  }
  function loadYearElites() {
    if (yearEliteSrc) return;
    if (stubOn()) { yearEliteSrc = stubEnemies(YEAR_ELITES, { equinoxstag: '#d94' }); return; }
    return fetch('assets/yearwheelelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/yearwheelelites_${k}.png?v=sm1`;
    }))).then(imgs => { yearEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { yearEliteSrc = null; });
  }
  function loadLapisElites() {
    if (lapisEliteSrc) return;
    if (stubOn()) { lapisEliteSrc = stubEnemies(LAPIS_ELITES, { cobaltbasilisk: '#69c' }); return; }
    return fetch('assets/lapiselites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/lapiselites_${k}.png`;
    }))).then(imgs => { lapisEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { lapisEliteSrc = null; });
  }
  function loadTangleElites() {
    if (tangleEliteSrc) return;
    if (stubOn()) { tangleEliteSrc = stubEnemies(TANGLE_ELITES, { rootcentipede: '#9c4' }); return; }
    return fetch('assets/tangleelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/tangleelites_${k}.png`;
    }))).then(imgs => { tangleEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { tangleEliteSrc = null; });
  }
  function loadRibbonElites() {
    if (ribbonEliteSrc) return;
    if (stubOn()) { ribbonEliteSrc = stubEnemies(RIBBON_ELITES, { whorlshell: '#e9c' }); return; }
    return fetch('assets/ribbonelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/ribbonelites_${k}.png`;
    }))).then(imgs => { ribbonEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { ribbonEliteSrc = null; });
  }
  function loadPrismElites() {
    if (prismEliteSrc) return;
    if (stubOn()) { prismEliteSrc = stubEnemies(PRISM_ELITES, { shatterhorn: '#e9b' }); return; }
    return fetch('assets/prismelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/prismelites_${k}.png`;
    }))).then(imgs => { prismEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { prismEliteSrc = null; });
  }
  function loadStormElites() {
    if (stormEliteSrc) return;
    if (stubOn()) { stormEliteSrc = stubEnemies(STORM_ELITES, { lamphermit: '#9cd', stormtusk: '#cde' }); return; }
    return fetch('assets/stormelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/stormelites_${k}.png`;
    }))).then(imgs => { stormEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { stormEliteSrc = null; });
  }
  function loadWyrdElites() {
    if (wyrdEliteSrc) return;
    if (stubOn()) { wyrdEliteSrc = stubEnemies(WYRD_ELITES, { hangedking: '#b9c' }); return; }
    return fetch('assets/wyrdelites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/wyrdelites_${k}.png`;
    }))).then(imgs => { wyrdEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { wyrdEliteSrc = null; });
  }
  function loadCragsElites() {
    if (cragsEliteSrc) return;
    if (stubOn()) { cragsEliteSrc = stubEnemies(CRAGS_ELITES, { slagmaw: '#e72', ashwing: '#887' }); return; }
    return fetch('assets/cragselites.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/cragselites_${k}.png`;
    }))).then(imgs => { cragsEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { cragsEliteSrc = null; });
  }
  function loadMeadowElites() {
    if (meadowEliteSrc) return;
    if (stubOn()) { meadowEliteSrc = stubEnemies(MEADOW_ELITES, { oldtusker: '#864', tidecrusher: '#5a9', orchardqueen: '#ec3' }); return; }
    return fetch('assets/greenmeadow.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/greenmeadow_${k}.png`;
    }))).then(imgs => { meadowEliteSrc = { meta, img: Object.fromEntries(meta.kinds.map((k, n) => [k, imgs[n]])) }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { meadowEliteSrc = null; });
  }
  function loadLapisSprites() {
    if (lapisSrc) return;
    const kinds=LAPIS_KINDS;
    if (stubOn()) { lapisSrc=stubEnemies(kinds,{sandhopper:'#db9',dunefennec:'#eaa',glassscorpion:'#7bc',sunvulture:'#ca9',dunecolossus:'#da9',mirageroc:'#8bd'}); return; }
    return fetch('assets/lapis.txt').then(r=>r.ok?r.json():Promise.reject()).then(withoutVillagers).then(meta=>Promise.all(meta.kinds.map(k=>new Promise((res,rej)=>{
      const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=`assets/lapis_${k}.png`;
    }))).then(imgs=>{lapisSrc={meta,img:Object.fromEntries(meta.kinds.map((k,n)=>[k,imgs[n]]))}; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k];})).catch(()=>{lapisSrc=null;});
  }
  function loadFrostwakeSprites() {
    if (frostwakeSrc) return;
    const kinds=FROSTWAKE_KINDS;
    if (stubOn()) { frostwakeSrc=stubEnemies(kinds,{snowhare:'#eef',iceotter:'#9ce',frostheron:'#def',glaciercrab:'#7bd',bellmammoth:'#cdf',auroramanta:'#8dc',crevasseleviathan:'#7ae'}); return; }
    return fetch('assets/frostwake.txt').then(r=>r.ok?r.json():Promise.reject()).then(withoutVillagers).then(meta=>Promise.all(meta.kinds.map(k=>new Promise((res,rej)=>{
      const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=`assets/frostwake_${k}.png`;
    }))).then(imgs=>{frostwakeSrc={meta,img:Object.fromEntries(meta.kinds.map((k,n)=>[k,imgs[n]]))}; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k];})).catch(()=>{frostwakeSrc=null;});
  }
  function loadCairnSprites() {
    if (cairnSrc) return;
    const kinds=CAIRN_KINDS;
    if (stubOn()) { cairnSrc=stubEnemies(kinds,{screeferret:'#cba',stoneibex:'#ba9',slateraven:'#789',ridgeadder:'#9a8',cairnbehemoth:'#b9a',whitebarktitan:'#edc',stormcondor:'#8bb'}); return; }
    return fetch('assets/cairn.txt').then(r=>r.ok?r.json():Promise.reject()).then(withoutVillagers).then(meta=>Promise.all(meta.kinds.map(k=>new Promise((res,rej)=>{
      const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=`assets/cairn_${k}.png`;
    }))).then(imgs=>{cairnSrc={meta,img:Object.fromEntries(meta.kinds.map((k,n)=>[k,imgs[n]]))}; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k];})).catch(()=>{cairnSrc=null;});
  }
  // The treasure chest (CHEST-ART): closed (6 frames, a glint), opening (6) and opened (2) in one 64x64 atlas. Without it
  // (it failed to load) drawChest keeps its vector chest. It is one small file, so the tests' stub sprites do not replace it.
  let chestSrc = null;
  function loadChestSprites() {
    if (chestSrc) return;
    return fetch('assets/chest.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res({ meta, img: i }); i.onerror = rej; i.src = 'assets/chest.png';
    })).then(src => { chestSrc = src; }).catch(() => { chestSrc = null; });
  }
  // CHEST-BIGGER: the chest is drawn this much larger than its 64x64 atlas (and vector fallback), scaled about its feet, so it is
  // easy to spot. The click box, shadow, countdown label and cull margin below all follow it.
  const CHEST_SCALE = 1.75;
  // One frame of the chest atlas with its feet on (sx, sy).
  function drawChestFrame(g, row, n, sx, sy) {
    const [w, h] = chestSrc.meta.frame, [ax, ay] = chestSrc.meta.anchor, k = CHEST_SCALE;
    g.save(); Figures.draw(g, chestSrc.img, n * w, row * h, w, h, Math.round(sx - ax * k), Math.round(sy - ay * k), Math.round(w * k), Math.round(h * k)); const dark = window.DayNight?.nightMix || 0; if (dark > .05) { g.globalCompositeOperation = 'lighter'; g.globalAlpha *= .20 * dark; Figures.draw(g, chestSrc.img, n * w, row * h, w, h, Math.round(sx - ax * k), Math.round(sy - ay * k), Math.round(w * k), Math.round(h * k)); } g.restore();      // its gold still catches what light there is at night
  }
  const BANK_KINDS=['bank_alderhaven','bank_skaldholm','bank_nacrehold','bank_astralhollow','bank_asterion'];
  function loadBankSprites() {
    if (bankSrc) return;
    if (stubOn()) { bankSrc=stubEnemies(BANK_KINDS,{}); return; }
    return fetch('assets/bank.txt').then(r=>r.ok?r.json():Promise.reject()).then(meta=>Promise.all(meta.kinds.map(k=>new Promise((res,rej)=>{
      const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=`assets/${k}.png`;
    }))).then(imgs=>{bankSrc={meta,img:Object.fromEntries(meta.kinds.map((k,n)=>[k,imgs[n]]))};})).catch(()=>{bankSrc=null;});
  }
  function loadYearSprites() {
    if (yearSrc) return;
    const kinds=YEAR_KINDS;
    if(stubOn()){yearSrc=stubEnemies(kinds,{});return;}
    return fetch('assets/yearwheel.txt').then(r=>r.ok?r.json():Promise.reject()).then(withoutVillagers).then(meta=>Promise.all(meta.kinds.map(k=>new Promise((res,rej)=>{
      const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=`assets/yearwheel_${k}.png?v=sm1`;
    }))).then(imgs=>{yearSrc={meta,img:Object.fromEntries(meta.kinds.map((k,n)=>[k,imgs[n]]))}; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k];})).catch(()=>{yearSrc=null;});
  }
  function loadMoonwellSprites() {
    if (moonwellSrc) return;
    if (stubOn()) { moonwellSrc = stubEnemies(['moonwell_echo'], {moonwell_echo:'#9fe'}); return; }
    return fetch('assets/moonwell.txt').then(r => r.ok ? r.json() : Promise.reject()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/moonwell_echo.png`; })))
      .then(imgs => { moonwellSrc = { meta, img: {moonwell_echo: imgs[0]} }; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { moonwellSrc = null; });
  }
  function loadMoonwellGardenSprites() {
    if (moonwellGardenSrc) return;
    if (stubOn()) { moonwellGardenSrc = stubEnemies(MOONWELL_KINDS,{dew_moth:'#bde',lumen_eel:'#9ed',rootbell:'#fda',tideglass_heron:'#ade',hourpetal_stag:'#fdb',moonskein_weaver:'#eac'}); return; }
    return fetch('assets/moonwell_garden.txt').then(r=>r.ok?r.json():Promise.reject()).then(meta=>Promise.all(meta.kinds.map(k=>new Promise((res,rej)=>{
      const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=`assets/moonwell_${k}.png`;
    }))).then(imgs=>{const img={};meta.kinds.forEach((k,n)=>img[k]=imgs[n]);moonwellGardenSrc={meta,img}; for (const k of meta.kinds) if (SLIME[k] && meta.tops?.[k]) SLIME[k].top = meta.tops[k];})).catch(()=>{moonwellGardenSrc=null;});
  }
  // Rimeveil Glacier monsters: assets/rime_<kind>.png (scripts/make_rime_sprites.py), the same clips as the Crags.
  function loadRimeSprites() {
    if (rimeSrc) return;
    if (stubOn()) { rimeSrc = stubEnemies(RIME_KINDS, { crab: '#6bd', wolf: '#cde', yeti: '#fff', wyrm: '#4ae' }); return; }
    return fetch('assets/rime.txt').then(r => r.json()).then(meta => Promise.all(meta.kinds.map(k => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `assets/rime_${k}.png`; })))
      .then(imgs => { const img = {}; meta.kinds.forEach((k, n) => img[k] = imgs[n]); rimeSrc = { meta, img }; for (const k of meta.kinds) if (meta.tops?.[k]) SLIME[k].top = meta.tops[k]; })).catch(() => { rimeSrc = null; });
  }
  let cathedralMeta = null;
  function loadCathedralSprites(kinds) {
    if (stubOn()) {
      cathedralSrc ||= stubEnemies(CATHEDRAL_KINDS, Object.fromEntries(CATHEDRAL_ENEMIES.map(e => [e.kind, e.color])));
      return;
    }
    // This shared bank also contains story foes and raid helpers: one such actor
    // must not download all the unrelated dungeon and raid monsters.
    cathedralMeta ||= fetch('assets/cathedral.txt').then(r => r.ok ? r.json() : Promise.reject()).catch(() => { cathedralMeta = null; return null; });
    return cathedralMeta.then(meta => {
      if (!meta) return;
      cathedralSrc ||= { meta, img: {} };
      return Promise.all(kinds.filter(kind => meta.kinds.includes(kind) && !cathedralSrc.img[kind]).map(kind => new Promise((resolve, reject) => {
        const artKind = CATHEDRAL_ENEMIES.find(e => e.kind === kind)?.artFrom || kind;
        const image = new Image();
        image.onload = () => {
          cathedralSrc.img[kind] = image;
          if (meta.tops?.[kind]) SLIME[kind].top = meta.tops[kind];
          resolve();
        };
        image.onerror = reject; image.src = `assets/${meta.atlases?.[kind] || ('cathedral_' + artKind + '.png')}`;
      })));
    }).catch(() => {});
  }
  function slimeFrame(s, t) {                               // -> [clip, frame index]; priority: dying, hurt, attack, airborne/landing, idle
    const meta = enemySource(s).meta, C = meta.clips;
    if (s.dead) return ['die', Math.min(C.die.n - 1, Math.floor(s.dieT * C.die.fps))];
    if (s.hurtT > 0) return ['hurt', Math.min(C.hurt.n - 1, Math.floor((.4 - s.hurtT) * C.hurt.fps))];
    if (s.state === 'windup') return ['attack', clamp(Math.floor((1 - s.st / (s.windupTime || .45)) * 3), 0, 2)];
    if (s.state === 'lunge') return ['attack', 3 + Math.min(2, Math.floor((1 - s.st / .3) * 3))];
    if (s.recT > 0) return ['attack', 6 + Math.min(1, Math.floor((1 - s.recT / .22) * 2))];
    if (meta.walkCycles?.[s.kind]) {
      // Authored walk loops play in the same order as SpriteMaker. The legacy
      // hop clock is a movement cue here; it must not skip between three keys.
      if (s.hop > 0 || s.hopV > 0) return ['walk', Math.floor(t * C.walk.fps + s.seed) % C.walk.n];
    } else {
      if (s.hop > 0 || s.hopV > 0) return ['walk', s.hopV > 0 ? (s.hop < .25 ? 2 : 3) : 4];
      if (s.landT > 0) return ['walk', 5 + Math.min(2, Math.floor((1 - s.landT / .25) * 3))];
    }
    if (s.blink < 0) return ['idle', 3];
    return ['idle', [0, 1, 2, 1, 0, 5][Math.floor(t * C.idle.fps + s.seed) % 6]];
  }
  function drawSlimeSprite(g, s, t) {
    const src = enemySource(s), m = src.meta, { w: fw, h: fh, ax, ay } = frameOf(src, s.kind), [clip, n] = slimeFrame(s, t), c = m.clips[clip], K = SLIME_K * s.d.scale;
    g.save();
    if (s.dead) g.globalAlpha = clamp((DIE_SHOW - s.dieT) / .5, 0, 1);
    g.imageSmoothingEnabled = false; g.scale(s.dir < 0 ? -K : K, K);
    const sheet = s.kind === 'ember_firelord' ? window.RaidKey.tint(src.img[s.kind], zdef.crosses?.[0]?.color || '#ed9152') : src.img[s.kind];
    if (s.kind.startsWith('es_foe_')) { g.globalAlpha *= .7; g.filter = 'hue-rotate(155deg) saturate(.6)'; }
    Figures.draw(g, sheet, n * fw, c.row * fh, fw, fh, -ax, -ay, fw, fh);
    g.restore();
  }

  // ---------- the hero as a sprite (assets/hero_sprites.*, cut by tools/make_hero_sprites.py) ----------
  let heroSrc = null, heroSpr = null;                       // heroSrc: {img, meta}; heroSpr: recoloured copy for the current character
  function yiq(r, g, b, a) { const y = .299 * r + .587 * g + .114 * b, i = .596 * r - .274 * g - .322 * b, q = .211 * r - .523 * g + .312 * b, c = Math.cos(a), s = Math.sin(a), i2 = i * c - q * s, q2 = i * s + q * c; return [y + .956 * i2 + .621 * q2, y - .272 * i2 - .647 * q2, y - 1.106 * i2 + 1.703 * q2]; }
  function recolorSheet(img, look) {                        // cape follows the armour choice, the slash follows the rune colour
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const o = opts || {}, ah = (o.armorHues || [0])[look.armor || 0] || 0, rh = (o.runeHues || [0])[look.rune || 0] || 0;
    if (!ah && !rh) return c;
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      if (!p[i + 3]) continue; const r = p[i], gg = p[i + 1], b = p[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = (mx - mn) / (mx || 1);
      let ang = 0;
      if (ah && r > gg * 1.6 && r > b * 1.6 && r > 90 && sat > .4) ang = ah;
      else if (rh && gg > 150 && b > 170 && r < gg - 25 && sat > .28) ang = rh;
      if (!ang) continue;
      const n = yiq(r / 255, gg / 255, b / 255, ang); p[i] = clamp(n[0] * 255, 0, 255); p[i + 1] = clamp(n[1] * 255, 0, 255); p[i + 2] = clamp(n[2] * 255, 0, 255);
    }
    g.putImageData(d, 0, 0); return c;
  }
  function loadHeroSprites(cfg, look, done) {
    const apply = () => { heroSpr = { sheet: recolorSheet(heroSrc.img, look || {}), meta: heroSrc.meta }; if (done) done(heroSrc.meta); };
    if (heroSrc) { apply(); return; }
    Promise.all([new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = cfg.png; }), fetch(cfg.json).then(r => r.json())])
      .then(([img, meta]) => { heroSrc = { img, meta }; apply(); }).catch(() => { heroSpr = null; });
  }
  function drawHeroSprite(g, h, t) {
    const m = heroSpr.meta, K = .7, dxs = h.fx - h.fy, dys = h.fx + h.fy, south = dys >= 0, right = dxs >= 0;
    const atk = h.atkT > 0 ? h.atkT / .42 : 0, walking = h.moving && (!h.dead || h.ghost);
    let frames, flip = false;
    if (atk) { frames = south ? m.clips.atkSE : m.clips.atkN; flip = !right; }
    else { frames = south ? (right ? m.clips.walkSE : m.clips.walkSW) : m.clips.walkN; flip = !south && !right; }
    const idx = atk ? Math.min(frames.length - 1, Math.floor(atk * frames.length)) : walking ? Math.floor(h.walk * .8) % frames.length : 0;
    const f = m.frames[frames[idx]], bob = walking || atk ? 0 : Math.sin(t * 2.2) * 1.2;
    g.save();
    if (h.dead && h.ghost) g.globalAlpha *= .45;
    if ((h.dead && !h.ghost) || h.isCorpse) { const k = h.isCorpse ? 1 : clamp(h.deadT * 2.2, 0, 1); g.rotate(k * 1.35 * (right ? 1 : -1)); g.translate(0, k * 6); }
    g.scale(flip ? -K : K, K); g.translate(0, bob / K);
    Figures.draw(g, heroSpr.sheet, f.x, f.y, f.w, f.h, -f.ax, -f.ay, f.w, f.h);
    g.restore();
  }

  // ---------- the Warrior as an 8-direction sprite (assets/warrior_sprites.*, rendered by tools/make_warrior_sprites.py) ----------
  // Atlas: row = clips[c].row0 + dir, column = frame; dir order S SW W NW N NE E SE (screen directions); frames are 160x160 with the feet at meta.anchor.
  let warSrc = null, warSpr = null;                         // warSrc: {img, meta}; warSpr: {sheet, meta} recoloured for the current character
  const WAR_K = 1.5;                                        // sprite pixel -> screen px
  const lumOf = c => .299 * c[0] + .587 * c[1] + .114 * c[2];
  function recolorWarrior(img, meta, look) {                // creation choices recolour the atlas by exact ramp colours (hair/brow, skin, red armour, rune glow)
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const o = opts || {}, R = meta.ramps || {}, ah = (o.armorHues || [0])[look.armor || 0] || 0, rh = (o.runeHues || [0])[look.rune || 0] || 0;
    const hair = (o.hairColors || [])[look.hairColor || 0], skin = (o.skinColors || [])[look.skin || 0];
    const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)), word = c3 => (0xff000000 | (c3[2] << 16) | (c3[1] << 8) | c3[0]) >>> 0;
    const map = new Map(), put = (from, to) => map.set(word(hex(from)), word(to.map(v => clamp(Math.round(v), 0, 255))));
    const tint = (name, target) => { const ramp = R[name]; if (!ramp || !target) return; const t3 = hex(target), base = lumOf(hex(ramp[2])); for (const col of ramp) { const k = lumOf(hex(col)) / base, f = k < 1 ? k : 1 + (k - 1) * .35; put(col, t3.map(v => v * f)); } };   // highlights are damped so light hair keeps its shading
    const turn = (name, a) => { const ramp = R[name]; if (!ramp || !a) return; for (const col of ramp) { const [r, gg, b] = hex(col); put(col, yiq(r / 255, gg / 255, b / 255, a).map(v => v * 255)); } };
    tint('hair', hair); tint('brow', hair); tint('skin', skin); turn('red', ah); turn('rune', rh);
    if (!map.size) return c;
    const d = g.getImageData(0, 0, c.width, c.height), w = new Uint32Array(d.data.buffer);
    for (let i = 0; i < w.length; i++) { if (w[i] === 0) continue; const r = map.get(w[i]); if (r !== undefined) w[i] = r; }
    g.putImageData(d, 0, 0); return c;
  }
  function loadWarriorSprites(cfg, look) {
    const apply = () => { warSpr = { sheet: recolorWarrior(warSrc.img, warSrc.meta, look || {}), meta: warSrc.meta }; };
    if (warSrc) { apply(); return; }
    Promise.all([new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = cfg.png; }), fetch(cfg.json).then(r => r.json())])
      .then(([img, meta]) => { warSrc = { img, meta }; if (!isModular()) apply(); }).catch(() => { warSpr = null; });
  }
  function warFrame(h, t) {                                 // -> [clip, frame index]; priority: dead, hurt, attack, walk, idle
    const C = warSpr.meta.clips;
    if ((h.dead && !h.ghost) || h.isCorpse) return ['die', h.isCorpse ? C.die.n - 1 : Math.min(C.die.n - 1, Math.floor(h.deadT * C.die.fps))];
    if (h.hurtT > 0) return ['hurt', clamp(Math.floor((1 - h.hurtT / .25) * C.hurt.n), 0, C.hurt.n - 1)];
    if (h.atkT > 0) return ['attack', Math.min(C.attack.n - 1, Math.floor(h.atkT / .42 * C.attack.n))];
    if (h.moving) return ['walk', Math.floor(h.walk * 1.1) % C.walk.n];
    return ['idle', Math.floor(t * C.idle.fps) % C.idle.n];
  }
  function drawWarriorSprite(g, h, t) {
    const m = warSpr.meta, [fw, fh] = m.frame, [ax, ay] = m.anchor, [clip, i] = warFrame(h, t), c = m.clips[clip];
    const gx = (h.fx - h.fy) / Math.SQRT2, gy = (h.fx + h.fy) / Math.SQRT2, dir = ((Math.round(-Math.atan2(gx, gy) / (Math.PI / 4)) % 8) + 8) % 8;   // 0 = facing the camera
    g.save();
    if (h.dead && h.ghost) g.globalAlpha *= .45;
    g.imageSmoothingEnabled = false; g.scale(WAR_K, WAR_K);
    Figures.draw(g, warSpr.sheet, i * fw, (c.row0 + dir) * fh, fw, fh, -ax, -ay, fw, fh);
    g.restore();
  }

  // Names in a crowd make room for each other: the target's name and the nearest ones keep their place, the others glide up a line at a time.
  const foeLabel = s => `Lv ${s.level ?? '?'} ${s.d.name || s.kind}${s.d.elite ? ' · Elite' : ''}`, foeWidth = new Map();
  function spreadNames(g, plates) {
    const L = plates.filter(p => p.s && (hero.target === p.s || Math.hypot(hero.x - p.s.x, hero.y - p.s.y) < 7)); if (!L.length) return;
    L.sort((a, b) => (b.s === hero.target) - (a.s === hero.target) || b.sy - a.sy || a.sx - b.sx); const put = []; g.save(); g.font = '16px "Jua", sans-serif';
    for (const p of L) { const t = foeLabel(p.s); let w = foeWidth.get(t); if (!w) { if (foeWidth.size > 400) foeWidth.clear(); foeWidth.set(t, w = g.measureText(t).width + 8); }
      const y = p.sy + p.barY - 8; let up = 0; for (let n = 0; n < 7; n++) { const hit = put.find(q => Math.abs(q[0] - p.sx) < (q[2] + w) / 2 && Math.abs(q[1] - (y - up)) < 17); if (!hit) break; up = y - hit[1] + 17.5; }
      put.push([p.sx, y - up, w]); const was = p.s.nameUp ?? up; p.s.nameUp = Math.abs(up - was) < .5 ? up : was + (up - was) * .18; }
    g.restore();
  }
  // Over the city (screen space): drifting blossom petals and the odd pigeon crossing the sky.
  function drawBlossom(g, t) {
    for (let i = 0; i < 34; i++) {
      const x = ((i * 173.1 + Math.sin(t * .6 + i) * 40 + t * (14 + i % 5 * 4)) % VW + VW) % VW, y = (i * 59.3 + t * (18 + (i % 4) * 7)) % VH;
      g.globalAlpha = .55 + (i % 3) * .15; g.fillStyle = i % 4 ? '#ffd0dc' : '#fff0d0';
      g.save(); g.translate(x, y); g.rotate(t * (.8 + i % 3 * .4) + i); g.beginPath(); g.ellipse(0, 0, 3.4, 1.8, 0, 0, 6.283); g.fill(); g.restore();
    }
    g.globalAlpha = 1; if ((window.DayNight?.nightMix || 0) < .35) for (let i = 0; i < 6; i++) {      // pigeons over the roofs, seen from above (asleep at night): a loose flock, each beating its wings in its own time and gliding between
      const T = t * .034 + (i > 3 ? .52 : 0), u = ((T + (i % 4) * .021) % 1 + 1) % 1, run = Math.floor(T + (i % 4) * .021), y0 = 130 + hash2(run, i > 3 ? 7 : 3, 91) * 470, at = v => [-90 + v * (VW + 180), y0 + (i % 4) * 27 - (i % 2) * 13 + Math.sin(v * 5 + i * .4 + run) * 46 - v * 60], [x, y] = at(u), [nx, ny] = at(u + .004);
      const glide = Math.sin(t * .9 + i * 1.7) > .55, beat = glide ? .25 : Math.sin(t * 13 + i * 2.1), s = 1 + (i % 3) * .08; pigeon(g, x + 46, y + 96, Math.atan2(ny - y, nx - x), beat, s, i, true); pigeon(g, x, y, Math.atan2(ny - y, nx - x), beat, s, i, false);
    }
  }
  function pigeon(g, x, y, a, beat, s, i, shadow) {
    const C = [['#8d96a8', '#5d6578', '#c9ced8'], ['#a7adb9', '#6b7182', '#dfe2e8'], ['#7b7f90', '#4a4e60', '#b4b9c6']][i % 3], span = 12.5 * (.62 + .38 * Math.abs(beat)), up = -beat * 5; g.save(); g.translate(x, y); g.scale(s, s * (shadow ? .6 : 1)); g.rotate(a); if (shadow) { g.globalAlpha = .16; g.fillStyle = '#1a2230'; }
    const wing = e => { g.beginPath(); g.moveTo(3.4, e * 1.6); g.quadraticCurveTo(4.6, e * span * .55 + up * .5, .6, e * span + up); g.quadraticCurveTo(-3.6, e * span * .82 + up, -4.6, e * span * .45 + up * .4); g.quadraticCurveTo(-4.4, e * 3, -2.8, e * 1.6); g.closePath(); };
    for (const e of [-1, 1]) { if (!shadow) g.fillStyle = e < 0 ? C[0] : C[1]; wing(e); g.fill(); if (!shadow) { g.strokeStyle = 'rgba(38,40,54,.7)'; g.lineWidth = .8; g.stroke(); g.strokeStyle = 'rgba(40,42,58,.75)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-1.6, e * 3); g.quadraticCurveTo(-1.8, e * span * .5 + up * .4, -1, e * span * .8 + up * .8); g.stroke(); } }
    if (!shadow) g.fillStyle = C[2]; g.beginPath(); g.moveTo(-5, -1.6); g.lineTo(-11, -3.4); g.lineTo(-11.6, 0); g.lineTo(-11, 3.4); g.lineTo(-5, 1.6); g.closePath(); g.fill(); if (!shadow) { const q = g.createLinearGradient(0, -3, 0, 3); q.addColorStop(0, C[2]); q.addColorStop(1, C[1]); g.fillStyle = q; } g.beginPath(); g.ellipse(0, 0, 7, 2.9, 0, 0, 6.283); g.fill(); if (!shadow) { g.strokeStyle = 'rgba(38,40,54,.6)'; g.lineWidth = .7; g.stroke(); g.fillStyle = '#4d6a66'; } g.beginPath(); g.ellipse(6.6, 0, 2.5, 2, 0, 0, 6.283); g.fill(); if (!shadow) { g.fillStyle = '#d8b48a'; g.fillRect(8.8, -.5, 1.8, 1); }
    g.restore();
  }
  // Fireflies drifting over the fen (screen space): slow wandering dots that pulse yellow-green.
  function drawFireflies(g, t) {
    for (let i = 0; i < 42; i++) {
      const x = ((i * 151.3 + Math.sin(t * .31 + i * 1.7) * 60 + t * 3) % VW + VW) % VW, y = (i * 97.7 + Math.cos(t * .27 + i) * 46) % VH;
      const a = Math.max(0, Math.sin(t * (.9 + (i % 5) * .23) + i * 2.3)); if (a < .08) continue;
      g.globalAlpha = a * .85; g.fillStyle = '#e6ff70'; g.shadowColor = '#d6f05a'; g.shadowBlur = 9; g.fillRect(x, y, 2.4, 2.4);
    }
    g.shadowBlur = 0; g.globalAlpha = 1;
  }
  // The mere: water discs are ground decals (and obstacles, kind 'water'), drawn in whole-lake passes so overlapping
  // discs merge into one lake: muddy rim, algae edge, black-teal depths, then moving ripples, lily pads and glints.
  function drawWater(g, t, ghost) {
    const rows = [];
    for (const o of ghost ? map.ghostWater : objects) if (o.kind === 'water') { const [sx, sy] = w2s(o.x, o.y); if (sx > -300 && sx < VW + 300 && sy > -170 && sy < VH + 170) rows.push([o, sx, sy]); }
    if (!rows.length) return; if (!ghost && window.Basins?.has(zdef.theme)) { for (const [o, sx, sy] of rows) Basins.pool(g, zdef.theme, o, sx, sy, t); return; }      // built pools (basins.js)
    const ex = o => o.r * TW * .7071, ey = o => o.r * TH * .7071;
    const pass = (grow, fill) => { for (const [o, sx, sy] of rows) { g.fillStyle = typeof fill === 'function' ? fill(o) : fill; g.beginPath(); g.ellipse(sx, sy + (grow < 0 ? 1 : 0), ex(o) * grow, ey(o) * grow, 0, 0, 6.283); g.fill(); } };
    const shimmer = o => .5 + .5 * Math.sin(t * .8 + o.x * .45 + o.y * .33);
    const river = !ghost && zdef.theme === 'wyrd', frost = !ghost && zdef.theme === 'frost', meadow = ghost || zone === 0 || zdef.theme === 'sunward';
    const hue = !ghost ? window.FISHING_WATERS?.[zone]?.hue : undefined;
    pass(1.36, hue != null ? `hsl(${hue}, 23%, 24%)` : meadow ? '#a1ad65' : frost ? '#e8f3fb' : river ? '#3c2c1c' : '#2c2a1c');
    pass(1.2, hue != null ? `hsl(${hue}, 39%, 43%)` : meadow ? '#74a57b' : frost ? '#a9d2ec' : river ? '#6a7a3a' : '#3c5a30');
    pass(1.04, o => hue != null ? `hsl(${hue + shimmer(o) * 6}, 58%, 48%)` : meadow ? `hsl(${192 + shimmer(o) * 7}, 58%, ${46 + shimmer(o) * 5}%)` : frost ? `hsl(${204 + shimmer(o) * 8}, 66%, ${48 + shimmer(o) * 6}%)` : river ? `hsl(${200 + shimmer(o) * 8}, 46%, ${30 + shimmer(o) * 5}%)` : `hsl(${176 + shimmer(o) * 8}, 34%, ${14 + shimmer(o) * 3}%)`);
    pass(.8, o => hue != null ? `hsl(${hue + shimmer(o) * 6}, 61%, 30%)` : meadow ? `hsl(${199 + shimmer(o) * 7}, 60%, ${36 + shimmer(o) * 5}%)` : frost ? `hsl(${213 + shimmer(o) * 8}, 74%, ${30 + shimmer(o) * 5}%)` : river ? `hsl(${206 + shimmer(o) * 10}, 52%, ${24 + shimmer(o) * 5}%)` : `hsl(${184 + shimmer(o) * 10}, 40%, ${10 + shimmer(o) * 3}%)`);
    for (const [o, sx, sy] of rows) {
      const k = (o.x * 7 + o.y * 13) | 0;
      if (k % 3 === 0 && !frost) {                                                  // an expanding ripple ring
        const ph = (t * .35 + (k % 7) * .13) % 1; g.strokeStyle = `rgba(150,210,210,${.38 * (1 - ph)})`; g.lineWidth = 1.4; g.beginPath(); g.ellipse(sx + Math.sin(k) * 10, sy + Math.cos(k) * 4, 6 + ph * 26, 2.6 + ph * 11, 0, 0, 6.283); g.stroke();
      }
      if (meadow || hue != null) {
        const gl = .35 + .22 * Math.sin(t * 1.3 + k);
        g.strokeStyle = `rgba(235,255,255,${gl})`; g.lineWidth = 1.5; g.beginPath();
        g.moveTo(sx - ex(o) * .4, sy - ey(o) * .1); g.lineTo(sx + ex(o) * .12, sy - ey(o) * .1); g.stroke();
        continue;
      }
      if (frost) {                                                                  // meltwater under the ice: a slow pale floe, a hairline crack, a glint
        if (k % 3 === 1) { const ph = (t * .12 + (k % 9) * .11) % 1; g.fillStyle = `rgba(238,248,255,${.55 * Math.sin(ph * Math.PI)})`; g.beginPath(); g.ellipse(sx - ex(o) * .6 + ph * ex(o) * 1.2, sy + Math.sin(k) * ey(o) * .3, 5, 1.8, 0, 0, 6.283); g.fill(); }
        if (k % 4 === 2) { g.strokeStyle = 'rgba(225,242,252,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(sx - ex(o) * .5, sy + ey(o) * .2); g.lineTo(sx - ex(o) * .1, sy - ey(o) * .15); g.lineTo(sx + ex(o) * .3, sy + ey(o) * .1); g.stroke(); }
        if (k % 7 === 2) { const gl = Math.max(0, Math.sin(t * 1.4 + k)); g.fillStyle = `rgba(235,248,255,${gl * .6})`; g.fillRect(sx - 4, sy - 2, 8, 1.4); }
        continue;
      }
      if (river) {                                                                  // the current: a pale streak sliding east, and a drifting autumn leaf
        if (k % 3 === 1) { const ph = (t * .25 + (k % 9) * .11) % 1; g.strokeStyle = `rgba(210,235,245,${.4 * Math.sin(ph * Math.PI)})`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(sx - 12 + ph * 24, sy - 1); g.lineTo(sx + 2 + ph * 24, sy - 1); g.stroke(); }
        if (k % 4 === 2) { const ph = (t * .08 + (k % 11) * .09) % 1; g.fillStyle = ['#c0481e', '#e8802a', '#eab833'][k % 3]; g.beginPath(); g.ellipse(sx - ex(o) + ph * ex(o) * 2, sy + Math.sin(ph * 9 + k) * 2, 3.4, 1.8, ph * 3, 0, 6.283); g.fill(); }
        continue;
      }
      if (k % 5 === 1) {                                                            // a lily pad, now and then with a bloom
        const lx = sx + Math.cos(k * 2) * ex(o) * .5, ly = sy + Math.sin(k * 3) * ey(o) * .5;
        g.fillStyle = '#35602c'; g.strokeStyle = '#142a14'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(lx, ly, 10, 4.2, 0, 0.3, 6.0); g.lineTo(lx, ly); g.closePath(); g.fill(); g.stroke();
        if (k % 4 === 1) { g.fillStyle = '#f0a8d0'; g.beginPath(); g.ellipse(lx + 2, ly - 2, 3, 2, 0, 0, 6.283); g.fill(); }
      }
      if (k % 7 === 2) { const gl = Math.max(0, Math.sin(t * 1.6 + k)); g.fillStyle = `rgba(210,240,250,${gl * .55})`; g.fillRect(sx - 4, sy - 2, 8, 1.4); }
    }
  }
  // ---------- Bifrost Reach: floating islands over a storm, rainbow-shard bridges ----------
  const RAINBOW = ['#ff5a7a', '#ffb050', '#fff070', '#60e0a0', '#50b8ff', '#b070ff'];
  function skyGround(x, y, tone, dirt, alt) {
    if (dirt) {                                                                       // a bridge: pale glass catching every colour of the spectrum
      const hue = (x * 17 + y * 29) % 360;
      return `hsl(${hue}, 78%, ${74 + tone * 8 + alt * .4}%)`;
    }
    return `hsl(${157 + tone * 14}, ${31 + tone * 8}%, ${46 + tone * 11 + alt}%)`;  // windswept turquoise grass, paled by the height
  }
  function skyDetail(g, r, inTile, px, py, x, y, tone, dirt) {
    if (dirt) {
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px - TW / 2 + 8, py + TH / 2); g.lineTo(px, py + 5); g.lineTo(px + TW / 2 - 8, py + TH / 2); g.stroke();
      if (r() < .4) { const [qx, qy] = inTile(); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(qx - 1, qy - 1, 2, 2); }
      g.strokeStyle = 'rgba(80,90,160,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px, py + 2); g.lineTo(px, py + TH - 2); g.stroke();
      return;
    }
    g.lineCap = 'round';
    for (let k = 0; k < 2; k++) {                                                      // a few combed tufts and a wisp of low cloud
      const [qx, qy] = inTile();
      if (r() < .5) { const h = 4 + r() * 5; g.lineWidth = 1.6; g.strokeStyle = `hsl(${150 + tone * 20}, 50%, ${34 + tone * 8}%)`; g.beginPath(); g.moveTo(qx - 2, qy + 1); g.lineTo(qx - 5, qy - h); g.moveTo(qx + 2, qy + 1); g.lineTo(qx + 4, qy - h * .9); g.stroke(); }
      else if (r() < .35) { g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(qx, qy, 6 + r() * 8, 2 + r() * 2, 0, 0, 6.283); g.fill(); }
    }
    if (r() < .06) { const [qx, qy] = inTile(), col = ['#ffffff', '#ffd0f0', '#c8e4ff', '#fff0a0'][Math.floor(r() * 4)]; g.strokeStyle = '#3a8a6a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(qx, qy + 2); g.lineTo(qx, qy - 4); g.stroke(); g.fillStyle = col; for (let p = 0; p < 5; p++) { const a = p / 5 * 6.283; g.beginPath(); g.arc(qx + Math.cos(a) * 2.8, qy - 5 + Math.sin(a) * 2.2, 1.8, 0, 6.283); g.fill(); } g.fillStyle = '#f5b82e'; g.beginPath(); g.arc(qx, qy - 5, 1.3, 0, 6.283); g.fill(); }
  }
  // Wisps of cloud drifting past in front, and sparks of bridge-glass.
  function drawSkyWeather(g, t) {
    g.save();
    const wisp = Craft.puff([236, 243, 255]); for (let i = 0; i < 7; i++) {      // thin cloud blowing past: soft tufts strung out along the wind, no two strings alike
      const sc = 1 + (i % 3) * .5, W = 210 * sc, x = ((i * 313 + t * (38 + (i % 3) * 14)) % (VW + W * 4) + VW + W * 4) % (VW + W * 4) - W * 2, y = (i * 137 + 40 + Math.sin(t * .2 + i) * 20) % VH;
      for (let k = 0; k < 7; k++) { const q = hash2(i, k, 71), u = (k - 3) / 3, w = W * (.45 + q * .5) * (1.1 - Math.abs(u) * .5), h = w * (.16 + hash2(k, i, 72) * .12); g.globalAlpha = .13 * (1 - Math.abs(u) * .6) * (.6 + q * .4); g.drawImage(wisp, x + u * W - w / 2 + Math.sin(t * .3 + k * 2 + i) * 8, y + (hash2(i, k, 73) - .5) * 26 * sc - h / 2, w, h); }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) { const a = Math.max(0, Math.sin(t * 1.7 + i * 2.3)); if (a < .2) continue; const x = (i * 211.7 + Math.sin(t * .3 + i) * 30) % VW, y = (i * 97.3 + t * 12) % VH; g.fillStyle = `hsla(${(i * 47 + t * 30) % 360}, 100%, 80%, ${a * .6})`; g.fillRect(x, y, 2, 2); }
    g.restore();
  }
  // Active hold objectives show the same boundary the server checks. Bifrost's wardstones also show idle and completed circles.
  // A band of light lies in a groove in the ground exactly on that boundary, with runes inside it that catch light one by one as the time counts.
  const WARD_RUNES = ['M-4 9V-9L5-4L-4 1', 'M0 9V-9M-6-3L0-9L6-3', 'M-5 9V-9L5 0L-5 0', 'M-5 9V-9M5 9V-9M-5-3L5 3', 'M0 9V-9M-5-4L5 4', 'M4-9L-4 0L4 9', 'M-5 9V-9L0-3L5-9V9', 'M0 9V-9L6-4M0-2L6 3', 'M0-9L6 0L0 9L-6 0Z', 'M-5 9L5-9M-5-9L5 9'], wardWobble = Array.from({ length: 180 }, (_, i) => .80 + .13 * Math.sin(i * .2094) + .07 * Math.sin(i * .5585 + 1));
  let wardPaths = null;
  function wardBand(g, R, half, from, to) {
    const n = Math.max(2, Math.ceil(180 * (to - from))), at = (i, side) => { const u = from + (to - from) * i / n, a = u * 6.2832 - 1.5708, r = R + side * half * wardWobble[Math.floor(u * 180 + .001) % 180]; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); };
    g.beginPath(); for (let i = 0; i <= n; i++) at(i, 1); for (let i = n; i >= 0; i--) at(i, -1); g.closePath(); g.fill();
  }
  // At night the lit part of a ring shines: DayNight lifts the dark along it and lays a glow there.
  function wardBands() {
    const out = []; for (const place of zdef.places || []) {
      if (!place.holdRadius || place.ring) continue; const h = window.Quests?.hold?.(place.id); if (h?.state !== 'active' && !(zdef.theme === 'sky' && h?.state === 'done')) continue;
      const [x, y] = w2s(place.x, place.y), rx = place.holdRadius * TW / Math.SQRT2, ry = place.holdRadius * TH / Math.SQRT2; if (x + rx < -60 || x - rx > VW + 60 || y + ry < -60 || y - ry > VH + 60) continue;
      out.push({ x, y, rx, ry, f: h.state === 'done' ? 1 : clamp(h.have / h.need, 0, 1) });
    } return out;
  }
  function drawWardRings(g, t) {
    for (const place of zdef.places || []) {
      if (!place.holdRadius || place.ring) continue;  // Empty Seat draws its own stone circles.
      const radius = place.holdRadius, rx = radius * TW / Math.SQRT2, ry = radius * TH / Math.SQRT2;
      const [sx, sy] = w2s(place.x, place.y);
      if (sx + rx * 1.06 + 10 < 0 || sx - rx * 1.06 - 10 > VW || sy + ry * 1.06 + 50 < 0 || sy - ry * 1.06 - 10 > VH) continue;
      const h = window.Quests?.hold?.(place.id) || { state: 'none', have: 0, need: 1 };
      if (h.state !== 'active' && !(zdef.theme === 'sky' && objects.some(o => o.kind === 'wardstone' && o.place === place.id))) continue;
      const active = h.state === 'active', done = h.state === 'done', inside = Math.hypot(hero.x - place.x, hero.y - place.y) <= radius;
      const col = done ? '255,200,56' : active ? (inside ? '255,166,48' : '255,190,96') : '96,186,240', f = done ? 1 : active ? clamp(h.have / h.need, 0, 1) : 0, pulse = .5 + .5 * Math.sin(t * 1.8);
      g.save(); g.translate(sx, sy); g.save(); g.scale(1, ry / rx);
      const fill = g.createRadialGradient(0, 0, rx * .3, 0, 0, rx); fill.addColorStop(0, `rgba(${col},0)`); fill.addColorStop(.8, `rgba(${col},${active && inside ? .09 + pulse * .04 : .04})`); fill.addColorStop(1, `rgba(${col},${active || done ? .24 : .13})`);
      g.fillStyle = fill; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill();
      g.lineWidth = 15; g.strokeStyle = `rgba(${col},${active || done ? .15 : .09})`; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.stroke();
      g.fillStyle = 'rgba(38,26,18,.42)'; g.save(); g.translate(0, -2.4); wardBand(g, rx, 5.4, 0, 1); g.restore();                                    // the groove the light lies in
      g.fillStyle = `rgba(${col},${active ? .5 : done ? .95 : .62})`; wardBand(g, rx, 4.2, 0, 1);
      if (active && f > 0) { g.fillStyle = `rgba(${col},.98)`; wardBand(g, rx, 5.4, 0, f); }
      if (done || f > 0) { g.fillStyle = `rgba(255,244,206,${.55 + pulse * .3})`; wardBand(g, rx + 3.6, 1.3, 0, f); }
      g.lineWidth = 1.5; g.strokeStyle = `rgba(${col},.5)`; g.beginPath(); g.arc(0, 0, rx * .84, 0, 6.2832); g.stroke();
      wardPaths ||= WARD_RUNES.map(d => new Path2D(d)); const n = Math.round(radius * 4), size = radius > 6 ? 1.25 : 1; g.lineJoin = g.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const u = (i + .5) / n, lit = done || (active && u <= f), next = active && !lit && u - 1 / n <= f, rune = wardPaths[(i * 7 + Math.floor(place.x)) % wardPaths.length];
        g.save(); g.rotate(u * 6.2832); g.translate(0, -rx * .92); g.scale(size, size);
        g.save(); g.translate(0, -1.6); g.lineWidth = 3.2; g.strokeStyle = 'rgba(38,26,18,.40)'; g.stroke(rune); g.restore();
        if (lit) { g.lineWidth = 6.5; g.strokeStyle = `rgba(${col},.30)`; g.stroke(rune); }
        g.lineWidth = lit ? 2.6 : 2; g.strokeStyle = lit ? `rgba(255,236,172,${.86 + .12 * Math.sin(t * 2 + i)})` : `rgba(${col},${next ? .45 + pulse * .45 : active ? .42 : .55 + .2 * Math.sin(t * .9 + i * .8)})`; g.stroke(rune); g.restore();
      }
      g.restore();
      if (active && f > 0) {   // where the light has come to
        const a = f * 6.2832 - 1.5708, x = Math.cos(a) * rx, y = Math.sin(a) * ry, r = 15 + pulse * 4, s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, 'rgba(255,250,226,.95)'); s.addColorStop(.3, `rgba(${col},.6)`); s.addColorStop(1, `rgba(${col},0)`); g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
      }
      if (active || done) for (let i = 0; i < 16; i++) {   // sparks that rise from the lit part
        const u = (i * .618 + .07) % 1; if (u > f) continue; const k = (t * (.22 + i % 5 * .03) + i * .37) % 1, a = u * 6.2832 - 1.5708; g.fillStyle = `rgba(${i % 3 ? col : '255,240,200'},${Math.sin(k * 3.1416) * .8})`; g.beginPath(); g.arc(Math.cos(a) * rx + Math.sin(t + i * 2) * 5, Math.sin(a) * ry - k * 34, 1.7 - k * .8, 0, 6.2832); g.fill();
      }
      if (active && inside) { g.font = '700 22px "Jua", sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#2a2040'; const text = `${h.have} / ${h.need} s`; g.strokeText(text, 0, ry + 34); g.fillStyle = '#fff2c8'; g.fillText(text, 0, ry + 34); }
      g.restore();
    }
  }
  // ---------- Ran's Deep: sea-floor sand, a dark sea beyond the outer wall, light shafts, bubbles and the tidebells' ground circles ----------
  const beyondDeepWall = (x, y) => { if (zdef.shapeFloor) return !map.floor[y * MAP + x]; const b = zdef.bounds; return !!b && (x + .5 < b.x0 || x + .5 > b.x1 || y + .5 < b.y0 || y + .5 > b.y1); };
  function deepGround(x, y, tone, dirt, alt) {
    if (beyondDeepWall(x, y)) return `hsl(208, 55%, ${5 + tone * 3}%)`;                   // black water outside the outer wall (a shaped Nacrehold too: its outline is the edge of the city)
    if (zdef.theme === 'nacre') return dirt === 2 ? `hsl(${174 + tone * 8}, 28%, ${72 + tone * 7}%)` : dirt ? `hsl(${184 + tone * 7}, 25%, ${56 + tone * 8}%)` : `hsl(${182 + tone * 12}, 32%, ${31 + tone * 9}%)`;
    if (dirt) return `hsl(${46 + tone * 8}, ${24 + tone * 8}%, ${64 + tone * 8 + alt * .5}%)`;   // the trail: pale shell-sand
    return `hsl(${178 + tone * 16}, ${22 + tone * 10}%, ${22 + (y / MAP) * 16 + tone * 8 + alt * .7}%)`;   // teal-grey sand, deeper (darker) towards the north
  }
  function deepDetail(g, r, inTile, px, py, x, y, tone, dirt) {
    if (beyondDeepWall(x, y)) return;
    g.lineCap = 'round';
    if (r() < .55) {                                                                  // a ripple in the sand: two short curved strokes
      const [qx, qy] = inTile(), l = 9 + r() * 9;
      g.strokeStyle = dirt ? 'rgba(110,90,50,.2)' : 'rgba(0,28,44,.28)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(qx - l, qy + 1); g.quadraticCurveTo(qx, qy - 3, qx + l, qy + 1); g.stroke();
      g.strokeStyle = 'rgba(210,245,255,.12)'; g.lineWidth = 1; g.beginPath(); g.moveTo(qx - l, qy - .5); g.quadraticCurveTo(qx, qy - 4.5, qx + l, qy - .5); g.stroke();
    }
    const q = r();
    if (q < .07) { const [qx, qy] = inTile(); g.fillStyle = ['#f4e8d8', '#f0c8c0', '#e8e0f4'][Math.floor(r() * 3)]; g.strokeStyle = 'rgba(20,40,50,.6)'; g.lineWidth = 1; g.beginPath(); g.ellipse(qx, qy - 1, 3.4, 2.2, r() * 3, 0, 6.283); g.fill(); g.stroke(); }   // a shell
    else if (q < .13) { const [qx, qy] = inTile(); g.fillStyle = 'rgba(60,76,92,.9)'; g.beginPath(); g.ellipse(qx, qy - 1, 2.6 + r() * 2, 1.8, 0, 0, 6.283); g.fill(); g.fillStyle = 'rgba(190,210,220,.4)'; g.fillRect(qx - 1.4, qy - 2.4, 2.2, .9); }   // a pebble
    else if (q < .2) { const [qx, qy] = inTile(), h = 5 + r() * 6; g.strokeStyle = `hsl(${140 + r() * 30}, 45%, ${28 + tone * 10}%)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(qx - 2, qy + 1); g.quadraticCurveTo(qx - 5, qy - h * .5, qx - 3, qy - h); g.moveTo(qx + 1, qy + 1); g.quadraticCurveTo(qx + 4, qy - h * .6, qx + 2, qy - h * 1.1); g.stroke(); }   // seaweed
    else if (q < .215) { const [qx, qy] = inTile(); g.fillStyle = '#e88a5a'; g.strokeStyle = 'rgba(60,20,10,.7)'; g.lineWidth = 1; g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * .628 - 1.57, rr = k % 2 ? 2.2 : 6; g.lineTo(qx + Math.cos(a) * rr * 1.1, qy + Math.sin(a) * rr * .55); } g.closePath(); g.fill(); g.stroke(); }   // a starfish
    else if (q < .225) { const [qx, qy] = inTile(); g.strokeStyle = '#d8d0b8'; g.lineWidth = 2; g.beginPath(); g.moveTo(qx - 5, qy); g.lineTo(qx + 5, qy - 2); g.stroke(); g.fillStyle = '#d8d0b8'; g.beginPath(); g.arc(qx - 5, qy, 1.8, 0, 6.283); g.arc(qx + 5, qy - 2, 1.8, 0, 6.283); g.fill(); }   // a bone
  }
  // Beyond the walls there is only deep water: a gradient, shafts of light from the surface and drifting marine snow.
  // The camera the sea's light and drifting particles move with: Nacrehold uses the Deep's frame (its cells = ours + the seam shift),
  // so shafts, caustics and snow stand still when you cross the seam and the same point looks the same from both sides.
  function deepCam() {
    const [cx, cy] = camS(), p = zdef.theme === 'nacre' && (zdef.portals || []).find(q => q.seam && ZONES[q.to]?.theme === 'deep');
    if (!p) return [cx, cy];
    const [sx, sy] = w2sRaw(p.seam.shift[0], p.seam.shift[1]); return [cx + sx, cy + sy];
  }
  // Marine snow, rising bubbles, slow shafts of light and a few shoals of fish, over everything; a darker rim and a green-blue tint.
  function drawDeepWeather(g, t) {
    const [cx, cy] = deepCam();
    g.save();
    g.fillStyle = 'rgba(6,74,104,.17)'; g.fillRect(0, 0, VW, VH);
    window.Depths?.motes(g, { dust: [214, 244, 250], ring: true, rise: 26 }, VW, VH, t, cx, cy, 24, .7); window.Depths?.motes(g, { dust: [190, 225, 230], rise: -8 }, VW, VH, t, cx + 400, cy, 44, .5); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;      // bubbles and marine snow
    for (let s = 0; s < 3; s++) {                                                                  // shoals: a handful of small fish crossing in a loose bunch
      const dir = s % 2 ? -1 : 1, base = ((t * (22 + s * 7) * dir + s * 700 - cx * .3 * dir) % (VW + 600) + VW + 600) % (VW + 600) - 300, y0 = VH * (.18 + s * .26) + Math.sin(t * .2 + s) * 20;
      g.fillStyle = 'rgba(12,40,58,.55)';
      for (let k = 0; k < 7; k++) { const x = base + dir * (k % 3) * 14 - dir * Math.floor(k / 3) * 9, y = y0 + (k - 3) * 6 + Math.sin(t * 2 + k) * 2, tail = Math.sin(t * 9 + k) * 2; g.beginPath(); g.moveTo(x + dir * 7, y); g.quadraticCurveTo(x, y - 3.2, x - dir * 6, y + tail * .4); g.quadraticCurveTo(x, y + 3.2, x + dir * 7, y); g.fill(); g.beginPath(); g.moveTo(x - dir * 5, y); g.lineTo(x - dir * 9, y - 3 + tail); g.lineTo(x - dir * 9, y + 3 + tail); g.closePath(); g.fill(); }
    }
    const v = g.createRadialGradient(VW / 2, VH / 2, VH * .35, VW / 2, VH / 2, VH * .95); v.addColorStop(0, 'rgba(2,16,30,0)'); v.addColorStop(1, 'rgba(2,16,30,.55)');   // a darker rim
    g.fillStyle = v; g.fillRect(0, 0, VW, VH);
    g.restore();
  }
  // A tidebell's circle on the ground (as wide as the place the server checks): dim blue when you have no use for it, amber while a
  // chime quest of yours waits for it, bright blue with a shrinking arc and the seconds left while it rings, gold once the chain has rung.
  function drawChimeRings(g, t) {
    for (const o of objects) {
      if (o.kind !== 'tidebell') continue;
      const place = (zdef.places || []).find(p => p.id === o.place); if (!place) continue;
      const [sx, sy] = w2s(place.x, place.y); if (sx < -300 || sx > VW + 300 || sy < -200 || sy > VH + 200) continue;
      const c = window.Quests?.chime?.(o.place) || { state: 'none' }, inside = Math.hypot(hero.x - place.x, hero.y - place.y) <= place.r;
      const rx = place.r * TW * .7071, ry = place.r * TH * .7071, col = c.state === 'done' ? '255,215,110' : c.state === 'ringing' ? '120,232,255' : c.state === 'waiting' ? '255,190,110' : '100,190,230';
      g.save(); g.translate(sx, sy);
      const fill = g.createRadialGradient(0, 0, 4, 0, 0, rx); fill.addColorStop(0, `rgba(${col},${c.state === 'ringing' ? .3 : c.state === 'waiting' && inside ? .24 : .1})`); fill.addColorStop(1, `rgba(${col},.02)`);
      g.fillStyle = fill; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 6.283); g.fill();
      const live = c.state === 'waiting' || c.state === 'ringing' || c.state === 'done';
      const tint = '#' + col.split(',').map(v => (+v).toString(16).padStart(2, '0')).join(''); Craft.ring(g, 0, 0, rx, ry, tint, (live ? .95 : .6) + .2 * Math.sin(t * 2.2), true); if (live) Craft.ring(g, 0, 0, rx * .78, ry * .78, tint, .8);
      if (c.state === 'ringing') {
        const f = clamp((c.left || 0) / (c.burn || 1), 0, 1);
        g.lineWidth = 6; g.lineCap = 'round'; g.strokeStyle = `rgba(${col},.95)`; g.shadowColor = `rgb(${col})`; g.shadowBlur = 12; g.beginPath(); g.ellipse(0, 0, rx * 1.05, ry * 1.05, 0, -Math.PI / 2, -Math.PI / 2 + 6.283 * f); g.stroke(); g.shadowBlur = 0;
        g.font = '700 22px "Jua", sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#06283a'; const text = `${Math.ceil(c.left || 0)} s · ${c.have} / ${c.need} ringing`; g.strokeText(text, 0, ry + 34); g.fillStyle = '#d8f8ff'; g.fillText(text, 0, ry + 34);
      }
      g.restore();
    }
  }
  // Astralhollow's ground classes (scripts/astral_design.py): lantern meadow, orchard loam, glass grit, hollow moss, the scorched crater floor, comet frost, dusk heath, eclipse shade, fallstone scree.
  const ASTRAL_MINI = ['', '#9ec07a', '#2d5a40', '#8fd0d6', '#5a5f9c', '#4a3a52', '#a9cfe6', '#6a4e82', '#1c3a2c', '#8a8e98'];
  function astralClassGround(k, tone, alt) {
    if (k === 1) return `hsl(${95 + tone * 20}, ${38 + tone * 8}%, ${36 + tone * 10 + alt}%)`;
    if (k === 2) return `hsl(${120 + tone * 16}, ${30 + tone * 8}%, ${22 + tone * 8 + alt}%)`;
    if (k === 3) return `hsl(${180 + tone * 14}, ${34 + tone * 10}%, ${50 + tone * 10 + alt}%)`;
    if (k === 4) return `hsl(${235 + tone * 20}, ${26 + tone * 8}%, ${30 + tone * 9 + alt}%)`;
    if (k === 5) return `hsl(${285 + tone * 14}, ${12 + tone * 6}%, ${17 + tone * 7 + alt}%)`;
    if (k === 6) return `hsl(${200 + tone * 12}, ${34 + tone * 8}%, ${62 + tone * 8 + alt}%)`;
    if (k === 7) return `hsl(${275 + tone * 16}, ${24 + tone * 8}%, ${30 + tone * 8 + alt}%)`;
    if (k === 8) return `hsl(${150 + tone * 20}, ${28 + tone * 8}%, ${12 + tone * 6 + alt * .7}%)`;
    return `hsl(${215 + tone * 14}, ${8 + tone * 6}%, ${40 + tone * 8 + alt}%)`;
  }
  // The Orrery's ground classes (scripts/orrery_design.py): brass meadow, dust verge, gearyard slate, ring floor, the Axis's brass floor, obsidian glass, valley slate, heath, the burnt ground round the Ember Grave Cross.
  const ORRERY_MINI = ['', '#6a5d3c', '#5a4a40', '#505a70', '#463c68', '#8f7550', '#1e1432', '#3c5a78', '#503c64', '#50283a'];
  function orreryClassGround(k, tone, alt) {
    if (k === 1) return `hsl(${42 + tone * 10}, ${22 + tone * 8}%, ${26 + tone * 9 + alt}%)`;
    if (k === 2) return `hsl(${18 + tone * 10}, ${15 + tone * 7}%, ${23 + tone * 8 + alt}%)`;
    if (k === 3) return `hsl(${215 + tone * 12}, ${14 + tone * 6}%, ${30 + tone * 8 + alt}%)`;
    if (k === 4) return `hsl(${250 + tone * 14}, ${20 + tone * 8}%, ${23 + tone * 8 + alt}%)`;
    if (k === 5) return `hsl(${38 + tone * 8}, ${26 + tone * 8}%, ${34 + tone * 9 + alt}%)`;
    if (k === 6) return `hsl(${262 + tone * 14}, ${28 + tone * 8}%, ${11 + tone * 6 + alt * .7}%)`;
    if (k === 7) return `hsl(${200 + tone * 12}, ${22 + tone * 8}%, ${24 + tone * 8 + alt}%)`;
    if (k === 8) return `hsl(${275 + tone * 14}, ${15 + tone * 6}%, ${21 + tone * 7 + alt}%)`;
    return `hsl(${335 + tone * 10}, ${14 + tone * 6}%, ${16 + tone * 6 + alt}%)`;
  }
  // The Prismwaste's ground classes (scripts/prism_design.py): rose desert, salt flats, ridge glass, the Mirror Court's deep rose, the Broken Crown's pale gold, watch slate, cairn scree, sunspire quartz, brine, the burnt ground round the Ember Grave Cross.
  const PRISM_MINI = ['', '#a07068', '#c8b8a0', '#8a6c8c', '#98506e', '#d0b878', '#646e8c', '#7e6c64', '#b884b8', '#6c98a8', '#783840'];
  function prismClassGround(k, tone, alt) {
    if (k === 1) return `hsl(${356 + tone * 14}, ${17 + tone * 7}%, ${51 + tone * 10 + alt}%)`;
    if (k === 2) return `hsl(${36 + tone * 12}, ${26 + tone * 8}%, ${67 + tone * 8 + alt}%)`;
    if (k === 3) return `hsl(${312 + tone * 14}, ${9 + tone * 5}%, ${49 + tone * 8 + alt}%)`;
    if (k === 4) return `hsl(${342 + tone * 12}, ${20 + tone * 7}%, ${42 + tone * 9 + alt}%)`;
    if (k === 5) return `hsl(${42 + tone * 8}, ${46 + tone * 8}%, ${66 + tone * 8 + alt}%)`;
    if (k === 6) return `hsl(${224 + tone * 12}, ${18 + tone * 6}%, ${30 + tone * 7 + alt}%)`;
    if (k === 7) return `hsl(${24 + tone * 10}, ${12 + tone * 6}%, ${44 + tone * 8 + alt}%)`;
    if (k === 8) return `hsl(${316 + tone * 14}, ${16 + tone * 7}%, ${58 + tone * 9 + alt}%)`;
    if (k === 9) return `hsl(${196 + tone * 10}, ${23 + tone * 7}%, ${52 + tone * 8 + alt}%)`;
    return `hsl(${352 + tone * 10}, ${20 + tone * 6}%, ${26 + tone * 6 + alt}%)`;
  }
  // The Stormglass Flats' ground classes (scripts/storm_design.py): black sand, pale salt crust, dark dunes, brine-seep teal, fused glass, the compass floor, the Eye Basin's deep indigo, sea-wall grey, cold-rim ice, the storm-scorched ground.
  // The Veyrroot's ground classes (scripts/veyrroot_design.py): deep canopy moss, loam, golden leaf litter, pale pollen glade, amber sap, root bark, bright fern, deep shade, teal moss.
  const VEYR_MINI = ['', '#2e7a52', '#8a6a42', '#c9a84a', '#e0cf92', '#e0a23a', '#7a5a3c', '#5fb45c', '#1f5640', '#3aa89a'];
  function veyrClassGround(k, tone, alt) {
    if (k === 1) return `hsl(${146 + tone * 14}, ${46 + tone * 8}%, ${32 + tone * 10 + alt}%)`;
    if (k === 2) return `hsl(${32 + tone * 8}, ${38 + tone * 6}%, ${40 + tone * 8 + alt}%)`;
    if (k === 3) return `hsl(${44 + tone * 8}, ${52 + tone * 7}%, ${48 + tone * 9 + alt}%)`;
    if (k === 4) return `hsl(${44 + tone * 6}, ${50 + tone * 7}%, ${68 + tone * 8 + alt}%)`;
    if (k === 5) return `hsl(${36 + tone * 6}, ${74 + tone * 7}%, ${50 + tone * 8 + alt}%)`;
    if (k === 6) return `hsl(${28 + tone * 6}, ${36 + tone * 6}%, ${34 + tone * 7 + alt}%)`;
    if (k === 7) return `hsl(${104 + tone * 12}, ${46 + tone * 8}%, ${42 + tone * 9 + alt}%)`;
    if (k === 8) return `hsl(${158 + tone * 10}, ${42 + tone * 6}%, ${21 + tone * 7 + alt}%)`;
    return `hsl(${172 + tone * 10}, ${44 + tone * 7}%, ${38 + tone * 9 + alt}%)`;
  }
  // The Lapis Erg's ground classes (scripts/lapis_design.py): ochre sand, deep gold dune, palm-shade sand, damp oasis shore, blue salt crust, brass slab, red rock, pale coast, smoky glass sand.
  const LAPIS_MINI = ['', '#e0b46a', '#d99a44', '#9fae6a', '#7cc4bd', '#cfe0ee', '#9c6a3c', '#a05c42', '#ecdcb4', '#3e7c78'];
  function lapisClassGround(k, tone, alt) {
    if (k === 1) return `hsl(${35 + tone * 11}, ${58 + tone * 8}%, ${57 + tone * 12 + alt}%)`;
    if (k === 2) return `hsl(${29 + tone * 8}, ${68 + tone * 7}%, ${52 + tone * 10 + alt}%)`;
    if (k === 3) return `hsl(${78 + tone * 12}, ${34 + tone * 8}%, ${50 + tone * 9 + alt}%)`;
    if (k === 4) return `hsl(${176 + tone * 8}, ${34 + tone * 6}%, ${53 + tone * 8 + alt}%)`;
    if (k === 5) return `hsl(${200 + tone * 8}, ${28 + tone * 8}%, ${78 + tone * 7 + alt}%)`;
    if (k === 6) return `hsl(${36 + tone * 6}, ${46 + tone * 6}%, ${42 + tone * 7 + alt}%)`;
    if (k === 7) return `hsl(${15 + tone * 8}, ${44 + tone * 6}%, ${42 + tone * 8 + alt}%)`;
    if (k === 8) return `hsl(${42 + tone * 6}, ${40 + tone * 6}%, ${76 + tone * 6 + alt}%)`;
    return `hsl(${172 + tone * 8}, ${36 + tone * 6}%, ${30 + tone * 8 + alt}%)`;
  }
  // Cairnspine's ground classes (scripts/cairn_design.py): blue slate, ochre terrace dust, grey scree, snow, pale ash floor under the white trees, dark shale, lichen slate, pale stone, black basalt.
  const CAIRN_MINI = ['', '#6b7788', '#b78a58', '#8e97a4', '#dbe7f2', '#aea78d', '#454e60', '#7b8a6a', '#c5b393', '#2c2e3e'];
  function cairnClassGround(k, tone, alt) {
    if (k === 1) return `hsl(${210 + tone * 9}, ${9 + tone * 7}%, ${38 + tone * 9 + alt}%)`;
    if (k === 2) return `hsl(${31 + tone * 8}, ${34 + tone * 6}%, ${52 + tone * 8 + alt}%)`;
    if (k === 3) return `hsl(${215 + tone * 6}, ${6 + tone * 5}%, ${52 + tone * 9 + alt}%)`;
    if (k === 4) return `hsl(${205 + tone * 6}, ${22 + tone * 8}%, ${82 + tone * 7 + alt}%)`;
    if (k === 5) return `hsl(${48 + tone * 8}, ${12 + tone * 6}%, ${62 + tone * 8 + alt}%)`;
    if (k === 6) return `hsl(${222 + tone * 7}, ${10 + tone * 6}%, ${28 + tone * 7 + alt}%)`;
    if (k === 7) return `hsl(${88 + tone * 14}, ${16 + tone * 8}%, ${44 + tone * 8 + alt}%)`;
    if (k === 8) return `hsl(${38 + tone * 6}, ${24 + tone * 6}%, ${70 + tone * 7 + alt}%)`;
    return `hsl(${240 + tone * 8}, ${8 + tone * 5}%, ${20 + tone * 6 + alt}%)`;
  }
  // The Frostwake Shelf's ground classes (scripts/frostwake_design.py): powder snow, blue ice, wind-packed crust, deep glacier ice, moraine, aurora-tinted frost, dark slate, the pale blue glacier, shore ice.
  const FROSTWAKE_MINI = ['', '#e9f2f6', '#a6cfe2', '#bcc6d2', '#5f9dc2', '#8d95a4', '#bde6d6', '#6d788b', '#b8dbee', '#dce6ec'];
  function frostwakeClassGround(k, tone, alt) {
    if (k === 1) return `hsl(${198 + tone * 14}, ${23 + tone * 14}%, ${83 + tone * 10 + alt}%)`;
    if (k === 2) return `hsl(${196 + tone * 8}, ${48 + tone * 8}%, ${72 + tone * 8 + alt}%)`;
    if (k === 3) return `hsl(${210 + tone * 8}, ${14 + tone * 8}%, ${76 + tone * 8 + alt}%)`;
    if (k === 4) return `hsl(${204 + tone * 8}, ${52 + tone * 8}%, ${58 + tone * 8 + alt}%)`;
    if (k === 5) return `hsl(${215 + tone * 8}, ${8 + tone * 6}%, ${58 + tone * 8 + alt}%)`;
    if (k === 6) return `hsl(${160 + tone * 14}, ${34 + tone * 8}%, ${78 + tone * 8 + alt}%)`;
    if (k === 7) return `hsl(${218 + tone * 8}, ${12 + tone * 6}%, ${46 + tone * 8 + alt}%)`;
    if (k === 8) return `hsl(${200 + tone * 6}, ${60 + tone * 8}%, ${80 + tone * 6 + alt}%)`;
    return `hsl(${190 + tone * 8}, ${22 + tone * 8}%, ${88 + tone * 6 + alt}%)`;
  }
  // Sunward Vale's ground classes (scripts/sunward_design.py): meadow grass, clover, golden leas, oak moss, orchard turf, river silt, hawthorn heath, stubble, root loam.
  const SUNWARD_MINI = ['', '#6fa24a', '#5fae6c', '#d7c457', '#3c7a46', '#a5c565', '#a4b7ad', '#8f7390', '#cfb36a', '#8a6a4c'];
  function sunwardClassGround(k, tone, alt) {
    if (k === 1) return `hsl(${100 + tone * 22}, ${47 + tone * 10}%, ${34 + tone * 13 + alt}%)`;
    if (k === 2) return `hsl(${128 + tone * 14}, ${44 + tone * 8}%, ${37 + tone * 12 + alt}%)`;
    if (k === 3) return `hsl(${54 + tone * 12}, ${58 + tone * 10}%, ${46 + tone * 11 + alt}%)`;
    if (k === 4) return `hsl(${122 + tone * 14}, ${36 + tone * 8}%, ${25 + tone * 11 + alt}%)`;
    if (k === 5) return `hsl(${84 + tone * 14}, ${46 + tone * 9}%, ${44 + tone * 11 + alt}%)`;
    if (k === 6) return `hsl(${160 + tone * 14}, ${16 + tone * 8}%, ${58 + tone * 10 + alt}%)`;
    if (k === 7) return `hsl(${300 + tone * 14}, ${12 + tone * 8}%, ${46 + tone * 9 + alt}%)`;
    if (k === 8) return `hsl(${44 + tone * 10}, ${42 + tone * 8}%, ${56 + tone * 10 + alt}%)`;
    return `hsl(${28 + tone * 10}, ${34 + tone * 8}%, ${38 + tone * 9 + alt}%)`;
  }
  // The Tanglecrown's ground classes (scripts/tangle_design.py): deep canopy floor, root loam, bright moss, blackwater mud, jade stone, orchid bloom, leaf litter, coast clay, fern floor.
  const TANGLE_MINI = ['', '#2c6b46', '#8a5b3a', '#74b04a', '#2b5560', '#9fd8c0', '#9a5a8e', '#b99a4a', '#d6bd86', '#3f9a78'];
  function tangleClassGround(k, tone, alt) {
    if (k === 1) return `hsl(${133 + tone * 19}, ${48 + tone * 9}%, ${29 + tone * 11 + alt}%)`;
    if (k === 2) return `hsl(${24 + tone * 8}, ${38 + tone * 8}%, ${31 + tone * 8 + alt}%)`;
    if (k === 3) return `hsl(${96 + tone * 14}, ${52 + tone * 8}%, ${36 + tone * 10 + alt}%)`;
    if (k === 4) return `hsl(${182 + tone * 8}, ${32 + tone * 6}%, ${20 + tone * 7 + alt}%)`;
    if (k === 5) return `hsl(${160 + tone * 8}, ${30 + tone * 6}%, ${52 + tone * 7 + alt}%)`;
    if (k === 6) return `hsl(${312 + tone * 10}, ${28 + tone * 7}%, ${38 + tone * 8 + alt}%)`;
    if (k === 7) return `hsl(${42 + tone * 8}, ${42 + tone * 7}%, ${37 + tone * 8 + alt}%)`;
    if (k === 8) return `hsl(${34 + tone * 6}, ${40 + tone * 6}%, ${58 + tone * 7 + alt}%)`;
    return `hsl(${158 + tone * 10}, ${46 + tone * 8}%, ${33 + tone * 9 + alt}%)`;
  }
  // The Ribbonwild's ground classes (scripts/ribbon_design.py): the four colour courts (rose, gold, teal, violet), Jubilee's green, confetti drift, silk sand, pavilion marble, marigold terraces, mossy banks.
  const RIBBON_MINI = ['', '#e68aa6', '#efcf7a', '#7acdd2', '#b095dc', '#6e9c5c', '#f0d2e2', '#e8d8a8', '#f4efe2', '#eaa65c', '#78c4a4'];
  function ribbonClassGround(k, tone, alt) {
    if (k === 1) return `hsl(${344 + tone * 6}, ${52 + tone * 9}%, ${64 + tone * 9 + alt}%)`;
    if (k === 2) return `hsl(${44 + tone * 6}, ${62 + tone * 9}%, ${66 + tone * 8 + alt}%)`;
    if (k === 3) return `hsl(${177 + tone * 6}, ${46 + tone * 9}%, ${62 + tone * 9 + alt}%)`;
    if (k === 4) return `hsl(${272 + tone * 6}, ${44 + tone * 9}%, ${68 + tone * 8 + alt}%)`;
    if (k === 5) return `hsl(${103 + tone * 12}, ${47 + tone * 8}%, ${44 + tone * 8 + alt}%)`;
    if (k === 6) return `hsl(${335 + tone * 8}, ${38 + tone * 8}%, ${80 + tone * 6 + alt}%)`;
    if (k === 7) return `hsl(${42 + tone * 6}, ${54 + tone * 8}%, ${74 + tone * 6 + alt}%)`;
    if (k === 8) return `hsl(${46 + tone * 5}, ${30 + tone * 6}%, ${86 + tone * 5 + alt}%)`;
    if (k === 9) return `hsl(${31 + tone * 6}, ${78 + tone * 8}%, ${66 + tone * 7 + alt}%)`;
    return `hsl(${152 + tone * 8}, ${38 + tone * 8}%, ${60 + tone * 7 + alt}%)`;
  }
  const STORM_MINI = ['', '#26364a', '#7c98a2', '#2e2a30', '#2f5a58', '#3d6a92', '#6a6e9a', '#2c2860', '#585c5a', '#8aa8c0', '#7a3c34'];
  function stormClassGround(k, tone, alt) {
    if (k === 1) return `hsl(${212 + tone * 15}, ${20 + tone * 10}%, ${17 + tone * 9 + alt}%)`;
    if (k === 2) return `hsl(${192 + tone * 10}, ${16 + tone * 8}%, ${40 + tone * 9 + alt}%)`;
    if (k === 3) return `hsl(${262 + tone * 12}, ${10 + tone * 6}%, ${13 + tone * 6 + alt}%)`;
    if (k === 4) return `hsl(${170 + tone * 12}, ${24 + tone * 8}%, ${23 + tone * 7 + alt}%)`;
    if (k === 5) return `hsl(${208 + tone * 10}, ${34 + tone * 10}%, ${28 + tone * 8 + alt}%)`;
    if (k === 6) return `hsl(${236 + tone * 10}, ${20 + tone * 8}%, ${38 + tone * 8 + alt}%)`;
    if (k === 7) return `hsl(${246 + tone * 12}, ${42 + tone * 10}%, ${18 + tone * 7 + alt}%)`;
    if (k === 8) return `hsl(${170 + tone * 10}, ${6 + tone * 4}%, ${30 + tone * 7 + alt}%)`;
    if (k === 9) return `hsl(${200 + tone * 8}, ${28 + tone * 8}%, ${50 + tone * 8 + alt}%)`;
    return `hsl(${10 + tone * 10}, ${30 + tone * 8}%, ${22 + tone * 6 + alt}%)`;
  }
  // ---------- the Wyrdwood: ground, river bridge, storm sky and weather ----------
  const moorK = y => clamp(((zdef.shape ? 224 : 104) - y) / 10, 0, 1);              // 0 in the south forest, 1 north of the river (the shaped Wyrdwood's river runs at y 226)
  // The Wyrdwood's ground classes (scripts/wyrdwood_design.py): autumn leaf litter, moss, heath, scree, wet bank mud, golden bracken, the burnt ground round the Ember Grave Cross.
  const WYRD_MINI = ['', '#8a5a2e', '#5a7a3a', '#7a6a82', '#8a8a84', '#4a5238', '#c8a84a', '#3a2a26'];
  function wyrdClassGround(k, tone, alt) {
    if (k === 1) return `hsl(${24 + tone * 10}, ${52 + tone * 6}%, ${30 + tone * 8 + alt}%)`;
    if (k === 2) return `hsl(${88 + tone * 14}, ${34 + tone * 8}%, ${25 + tone * 8 + alt}%)`;
    if (k === 3) return `hsl(${285 + tone * 14}, ${14 + tone * 6}%, ${36 + tone * 8 + alt}%)`;
    if (k === 4) return `hsl(${30 + tone * 6}, ${8 + tone * 6}%, ${42 + tone * 8 + alt}%)`;
    if (k === 5) return `hsl(${40 + tone * 8}, ${22 + tone * 6}%, ${19 + tone * 6 + alt * .8}%)`;
    if (k === 6) return `hsl(${44 + tone * 8}, ${62 + tone * 8}%, ${38 + tone * 9 + alt}%)`;
    return `hsl(${14 + tone * 8}, ${30 + tone * 6}%, ${14 + tone * 6 + alt * .7}%)`;
  }
  function wyrdGround(x, y, tone, dirt, alt, k) {
    if (k && !dirt) return wyrdClassGround(k, tone, alt);
    const m = moorK(y + .5);
    if (dirt) return `hsl(${lerp(32, 40, m) + tone * 6}, ${lerp(34, 10, m)}%, ${lerp(38, 46, m) + tone * 6 + alt}%)`;
    return `hsl(${lerp(26, 88, m) + tone * 10}, ${lerp(40, 22, m) + tone * 6}%, ${lerp(24, 27, m) + tone * 8 + alt * .7}%)`;
  }
  function wyrdDetail(g, r, inTile, px, py, x, y, tone, dirt) {
    const m = moorK(y + .5);
    g.lineCap = 'round';
    if (dirt) { for (let k = 0; k < 3; k++) { const [qx, qy] = inTile(); g.fillStyle = r() < .5 ? 'rgba(70,44,20,.35)' : 'rgba(255,225,170,.2)'; g.beginPath(); g.ellipse(qx, qy, 2 + r() * 3, 1.2 + r() * 1.5, 0, 0, 6.283); g.fill(); } return; }
    if (m < .5) {                                                                   // forest floor: fallen leaves, moss, the odd toadstool
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) { const [qx, qy] = inTile(); g.fillStyle = ['#b8421e', '#e2761f', '#e8b02a', '#8a3a1a', '#c8892a'][Math.floor(r() * 5)]; g.beginPath(); g.ellipse(qx, qy, 2.4 + r() * 1.8, 1.2 + r(), r() * 3, 0, 6.283); g.fill(); }
      if (r() < .05) { const [qx, qy] = inTile(); g.fillStyle = '#e8e0c8'; g.fillRect(qx - 1, qy - 4, 2, 4); g.fillStyle = '#c42a38'; g.beginPath(); g.ellipse(qx, qy - 5, 4, 2.6, 0, Math.PI, 0); g.fill(); g.fillStyle = '#f7f0dc'; g.fillRect(qx - 1, qy - 6, 1.4, 1.4); }
      else if (r() < .09) { const [qx, qy] = inTile(); g.fillStyle = 'rgba(58,96,38,.4)'; g.beginPath(); g.ellipse(qx, qy, 5 + r() * 7, 2 + r() * 2.4, 0, 0, 6.283); g.fill(); }
      else if (r() < .07) { const [qx, qy] = inTile(), h = 4 + r() * 4; g.strokeStyle = '#8a7a34'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(qx - 2, qy + 1); g.lineTo(qx - 3.5, qy - h); g.moveTo(qx + 2, qy + 1); g.lineTo(qx + 3.5, qy - h * .9); g.stroke(); }
    } else {                                                                        // moor: heather, tussocks, small stones
      if (r() < .3) { const [qx, qy] = inTile(), h = 4 + r() * 4; g.strokeStyle = `hsl(${74 + tone * 14}, 24%, ${30 + tone * 8}%)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(qx - 2.5, qy + 1); g.lineTo(qx - 4, qy - h); g.moveTo(qx + 2.5, qy + 1); g.lineTo(qx + 4, qy - h * .9); g.moveTo(qx, qy + 1); g.lineTo(qx, qy - h * 1.2); g.stroke(); }
      if (r() < .16) { const [qx, qy] = inTile(); g.fillStyle = r() < .5 ? '#8a5ab0' : '#b080d0'; for (let k = 0; k < 3; k++) g.fillRect(qx + k * 2 - 2, qy - 2 - (k % 2), 1.7, 1.7); }
      if (r() < .05) { const [qx, qy] = inTile(); g.fillStyle = '#7f8590'; g.strokeStyle = OL; g.lineWidth = 1.1; g.beginPath(); g.ellipse(qx, qy - 2, 3.4, 2.5, 0, 0, 6.283); g.fill(); g.stroke(); g.fillStyle = '#a9afb8'; g.fillRect(qx - 2, qy - 3.4, 2.4, 1); }
      else if (r() < .02) { const [qx, qy] = inTile(); g.fillStyle = 'rgba(60,82,110,.55)'; g.beginPath(); g.ellipse(qx, qy, 8 + r() * 5, 3.2 + r() * 2, 0, 0, 6.283); g.fill(); g.fillStyle = 'rgba(190,215,235,.35)'; g.fillRect(qx - 3, qy - 1, 5, 1); }
    }
  }
  // The Troll Bridge over the gap in the river (the zone lists `bridges`; the server only has the gap). Deck and piles lie on the floor, the railing
  // stands in the back-to-front list. Painted by Floors.span.
  const bridgeOf = b => Floors.span(b, landscaped() ? (x, y) => Landscape.sdAt(Landscape.shore(map, MAP, objects, zdef.dock), x, y) < -.2 : null);
  function drawBridges(g) { for (const b of zdef.bridges || []) { const S = bridgeOf(b), [x, y] = w2s(b.x0, b.y0); g.drawImage(S.c, x + S.x, y + S.y, S.w, S.h); } }
  const lightningAt = t => { const k = Math.floor(t / 7.3), ph = t - k * 7.3; return { k, ph, flash: ph < .12 ? 1 - ph / .12 : ph > .3 && ph < .4 ? .55 * (1 - (ph - .3) / .1) : 0 }; };
  const stormLevel = () => zdef.shape ? clamp((226 - hero.y) / 130, 0, 1) : clamp((100 - hero.y) / 55, 0, 1);       // 0 in the forest, 1 on the heights (the shaped zone climbs from the river to the summit)
  // Rain: every drop falls at its own place, a new one each time, near ones long and quick, far ones short and faint; where they land a ring opens.
  function downpour(g, t, st) {
    g.save(); g.lineCap = 'round'; for (let L = 0; L < 3; L++) { const n = [90, 70, 34][L] * st, len = [11, 19, 34][L], sp = [620, 880, 1250][L]; g.strokeStyle = `rgba(200,216,238,${[.20, .28, .30][L] * st})`; g.lineWidth = [.8, 1.1, 1.6][L]; g.beginPath(); for (let i = 0; i < n; i++) { const f = t * sp * (.9 + hash2(i, L, 81) * .2) / (VH + 80) + hash2(i, L, 82), c = Math.floor(f), y = (f - c) * (VH + 80) - 40, x = hash2(i + L * 200, c % 997, 83) * (VW + 160) - 40 - (f - c) * VH * .2, l = len * (.7 + hash2(i, c % 991, 84) * .6); g.moveTo(x, y); g.lineTo(x - l * .2, y + l); } g.stroke(); }
    g.lineWidth = 1; for (let i = 0; i < 46 * st; i++) { const f = t * 2.2 + hash2(i, 3, 85), c = Math.floor(f), u = f - c, x = hash2(i, c % 983, 86) * VW, y = hash2(i, c % 977, 87) * VH, r = 2 + u * 7; g.strokeStyle = `rgba(214,228,246,${(1 - u) * .34 * st})`; g.beginPath(); g.ellipse(x, y, r, r * .5, 0, 0, 6.283); g.stroke(); } g.restore();
  }
  function drawWyrdWeather(g, t) {
    const st = stormLevel();
    g.save();
    for (let i = 0; i < 44; i++) {                                    // falling leaves, fewer in the storm
      if (i / 44 > 1 - st * .7) continue;
      const sp = 22 + (i % 5) * 7, x = ((i * 151.7 + Math.sin(t * .8 + i) * 40 + t * 26) % (VW + 80) + VW + 80) % (VW + 80) - 40, y = (i * 67.3 + t * sp) % (VH + 40) - 20, a = t * 1.3 + i;
      g.globalAlpha = .75; g.fillStyle = ['#c0481e', '#e8802a', '#eab833', '#9a3a1a'][i % 4];
      g.beginPath(); g.ellipse(x, y, 4.2, 2.1, a, 0, 6.283); g.fill();
    }
    g.globalAlpha = 1;
    if (st > .08) {                                                   // rain on the heights
      downpour(g, t, st);
    }
    const L = lightningAt(t);
    if (L.flash > 0) { g.fillStyle = `rgba(215,232,255,${L.flash * (.1 + .3 * st)})`; g.fillRect(0, 0, VW, VH); }
    g.restore();
  }
  // Snow falling over the world (screen space) on the glacier.
  function drawSnowfall(g, t) {
    g.fillStyle = '#f4fbff';
    for (let i = 0; i < 70; i++) {
      const sp = 26 + (i % 5) * 9, x = ((i * 137.3 + Math.sin(t * .7 + i) * 22 + t * 11) % VW + VW) % VW, y = (i * 61.7 + t * sp) % VH, s = 1.4 + (i % 3) * .8;
      g.globalAlpha = .45 + (i % 4) * .13; g.fillRect(x, y, s, s);
    }
    g.globalAlpha = 1;
  }
  // Where the sea does not move: one painted piece of open sea, laid side by side. (left, top: the corner in world pixels.)
  let seaTile = null, seaBlot = null, seaJob = null;
  const seaCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  function* seaSteps() {      // painted a little too large; what sticks out on one side is faded over the other side, so the piece meets itself without a line
    const tw = 1024, th = 512, a = 224, b = 112, n = 80, open = { n, sd: new Int16Array(n * n).fill(-14000), pond: new Uint8Array(n * n), any: true, sea: true }, [big, o] = seaCanvas(tw + a, th + b), [side, q] = seaCanvas(a, th + b);
    o.fillStyle = SEA_COLOR; o.fillRect(0, 0, tw + a, th + b); for (let k = 0; k < 13; k++) { Water.still(o, open, -(tw + a) / 2, 7 * TH, tw + a, th + b, TW, TH, n / 2, 1, k / 13, 1 / 13); yield; }
    const over = (sx, sy, w, h, x1, y1) => { side.width = w; side.height = h; q.drawImage(big, sx, sy, w, h, 0, 0, w, h); const f = q.createLinearGradient(0, 0, x1, y1); f.addColorStop(0, '#000'); f.addColorStop(.5, 'rgba(0,0,0,.5)'); f.addColorStop(1, 'rgba(0,0,0,0)'); q.globalCompositeOperation = 'destination-in'; q.fillStyle = f; q.fillRect(0, 0, w, h); };
    over(tw, 0, a, th + b, a, 0); o.drawImage(side, 0, 0); over(0, th, tw, b, 0, b); o.drawImage(side, 0, 0);
    const [c, r] = seaCanvas(tw, th); r.drawImage(big, 0, 0); seaTile = c; big.width = side.width = 1;
  }
  function seaPiece(g, left, top, W, H) {
    if (!seaTile) { seaJob ||= seaSteps(); const t0 = performance.now(); while (!seaTile && !seaJob.next().done && performance.now() - t0 < 30); if (!seaTile) return; seaJob = null; }
    const tw = seaTile.width, th = seaTile.height; for (let y = -(((top % th) + th) % th); y < H; y += th) for (let x = -(((left % tw) + tw) % tw); x < W; x += tw) g.drawImage(seaTile, x, y);
  }
  // The ground's own sea thins out over its last tiles, so that it passes into that piece without a line.
  function seaRim(g, cells) {
    if (!painted() || backdrop() !== SEA_COLOR || !stillWater() || !map.edge || !cells.length) return; const [x0, y0, , px, py] = cells[0], R = 3.6, inside = (x, y) => x >= 0 && y >= 0 && x < MAP && y < MAP, wet = (x, y) => { const i = y * MAP + x; return inside(x, y) && map.edge[i] === 99 && !map.nbFloor?.[i]; }, none = (x, y) => { const i = y * MAP + x; return !inside(x, y) || !map.floor[i] && !map.edge[i] && !map.nbFloor?.[i]; };
    let ax = 1e9, ay = 1e9, bx = -1e9, by = -1e9; for (const c of cells) { ax = Math.min(ax, c[0]); bx = Math.max(bx, c[0]); ay = Math.min(ay, c[1]); by = Math.max(by, c[1]); }
    if (!seaBlot) { const [c, q] = seaCanvas(64, 64), f = q.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(0,0,0,.62)'); f.addColorStop(.35, 'rgba(0,0,0,.42)'); f.addColorStop(.7, 'rgba(0,0,0,.12)'); f.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = f; q.fillRect(0, 0, 64, 64); seaBlot = c; }
    g.save(); g.globalCompositeOperation = 'destination-out'; const w = R * TW * 1.414, h = R * TH * 1.414;
    for (let y = ay - 4; y <= by + 4; y++) for (let x = ax - 4; x <= bx + 4; x++) if (none(x, y) && (wet(x + 1, y) || wet(x - 1, y) || wet(x, y + 1) || wet(x, y - 1))) g.drawImage(seaBlot, px + (x - x0 - y + y0) * TW / 2 - w / 2, py + (x - x0 + y - y0 + 1) * TH / 2 - h / 2, w, h);
    g.restore();
  }
  // Does the view reach the open sea, past the shallows that are part of the ground?
  function seaInView(S, left, top) {
    for (let j = 0; j <= 6; j++) for (let i = 0; i <= 8; i++) { const a = (left + VW * i / 8) / TW, b = (top + VH * j / 6) / TH, x = a + b, y = b - a; if (x < 0 || y < 0 || x >= MAP || y >= MAP || Landscape.sdAt(S, x, y) < -9) return true; } return false;
  }
  function drawSky(g, t) {
    if (zdef.shapeFloor && zdef.theme !== 'heartwood') { g.fillStyle = backdrop(); g.fillRect(0, 0, VW, VH); if (painted() && backdrop() === SEA_COLOR && stillWater()) { const S = Landscape.shore(map, MAP, objects, zdef.dock), [cx, cy] = camS(), left = cx - VW / 2, top = cy - VH / 2; if (S.sea && seaInView(S, left, top)) seaPiece(g, left, top, VW, VH); } return; }   // beyond the drawn shallows (and the grid) lies open sea
    if (window.Depths?.LOOK[zdef.theme]) { const [cx, cy] = camS(); Depths.draw(g, zdef.theme, VW, VH, t, cx, cy); return; }
    if (zdef.theme === 'emberwake') { EmberwakeArt.background(g,VW,VH,t); return; }
    if (zdef.theme === 'chained_forge') { const [cx,cy]=camS(); ChainedForgeArt.background(g,VW,VH,t,zdef,cx,cy,TW,TH); return; }
    if (zdef.theme === 'blackhour') { BlackhourArt.background(g,VW,VH,t); return; }
    if (zdef.theme === 'longship') { LongshipArt.background(g,VW,VH,t); return; }
    if (zdef.theme === 'skybridge') { SkybridgeArt.backdrop(g, VW, VH, t); return; }
    if (DungeonVisual.styles[zdef.theme]) { DungeonVisual.backdrop(g,zdef.theme,VW,VH,t); return; }
    if (window.Depths && (zdef.theme === 'vault' || CathedralArt.isTheme(zdef.theme)) && Depths.draw(g, zdef.theme, VW, VH, t, ...camS())) return;
    if (zdef.theme === 'nornroot' || zdef.theme === 'vault' || CathedralArt.isTheme(zdef.theme)) { g.fillStyle = '#03040a'; g.fillRect(0, 0, VW, VH); return; }
    if (zdef.theme === 'moonwell') {
      if (window.Depths?.draw(g, 'moonwell', VW, VH, t, ...camS())) return;
      const water=g.createLinearGradient(0,0,0,VH);water.addColorStop(0,'#0e2945');water.addColorStop(.56,'#194f68');water.addColorStop(1,'#235e70');g.fillStyle=water;g.fillRect(0,0,VW,VH);
      const [cx,cy]=camS();
      for(let layer=0;layer<2;layer++)for(let i=0;i<10;i++){
        const x=((i*317+layer*163-cx*(layer?.22:.09))%(VW+400)+VW+400)%(VW+400)-200;
        const y=((i*193+layer*307-cy*(layer?.16:.05))%(VH+300)+VH+300)%(VH+300)-150;
        g.fillStyle=layer?'rgba(173,244,225,.07)':'rgba(205,229,243,.05)';g.beginPath();g.ellipse(x,y,190-layer*45,37-layer*8,-.25,0,6.283);g.fill();
      }
      const glow=g.createRadialGradient(VW*.72,VH*.25,10,VW*.72,VH*.25,340);glow.addColorStop(0,'rgba(248,232,173,.36)');glow.addColorStop(1,'rgba(248,232,173,0)');g.fillStyle=glow;g.fillRect(0,0,VW,VH);
      g.fillStyle='#f8e8ad';g.shadowColor='#f8e8ad';g.shadowBlur=40;g.beginPath();g.arc(VW*.72,VH*.25,49,0,6.283);g.fill();g.shadowBlur=0;
      for(let i=0;i<12;i++) {
        const y=VH*.37+i*VH*.047,x=VW*.72+Math.sin(t*.7+i*1.8)*16;
        g.fillStyle=`rgba(242,244,209,${.16-i*.009})`;
        g.beginPath();g.ellipse(x,y,16+i*3,2.5+(i%3),0,0,6.283);g.fill();
      }
      for(let i=0;i<28;i++){const x=((i*257-cx*.13)%(VW+50)+VW+50)%(VW+50),y=((i*149-cy*.08)%(VH+50)+VH+50)%(VH+50);g.fillStyle=`rgba(231,251,237,${.25+.15*Math.sin(t*1.3+i)})`;g.beginPath();g.arc(x,y,1.5+i%3,0,6.283);g.fill();}
      return;
    }
    g.fillStyle = backdrop(); g.fillRect(0, 0, VW, VH);
  }
  function visibleChunks() {
    const cs = [s2w(0, 0), s2w(VW, 0), s2w(0, VH), s2w(VW, VH)], x0 = Math.min(...cs.map(c => c[0])) - 2, x1 = Math.max(...cs.map(c => c[0])) + 2, y0 = Math.min(...cs.map(c => c[1])) - 2, y1 = Math.max(...cs.map(c => c[1])) + 2;
    const out = [], n = Math.ceil(MAP / CH);
    for (let cy = clamp(Math.floor(y0 / CH), 0, n - 1); cy <= clamp(Math.floor(y1 / CH), 0, n - 1); cy++) for (let cx = clamp(Math.floor(x0 / CH), 0, n - 1); cx <= clamp(Math.floor(x1 / CH), 0, n - 1); cx++) out.push([cx, cy]);
    return out.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
  }
  // A boss sign (BOSSMECH-SIGN-ENGINE): a wooden board on a post with a gold "!" that glints, so it is noticed. The
  // words are not here; the server sends them when the sign is read. The picture is made in relics.js.
  function drawSign(g, sign, sx, sy, near) {
    const glint = reducedMotion() ? .5 : .5 + .5 * Math.sin(tAll * 3 + sign.x);
    Relics.notice(g, sx, sy, glint); g.save(); g.translate(sx, sy); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (near) { g.font = '13px "Jua", sans-serif'; g.lineWidth = 3; g.strokeStyle = '#281d20'; g.fillStyle = '#fff1c8'; g.strokeText('F · Read', 0, -96); g.fillText('F · Read', 0, -96); }
    g.restore();
  }
  function drawChest(g, chest, sx, sy) {
    const left = Math.max(0, Math.ceil(chest.expiresAt - tAll));
    if (chestSrc) {
      drawChestFrame(g, 0, reducedMotion() ? 0 : Math.floor(tAll * 6 + chest.x * 7) % 6, sx, sy);
      g.save(); g.translate(sx, sy); g.font = '13px "Jua", sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#281d20'; g.fillStyle = left <= 30 ? '#ff9a83' : '#fff1c8';
      const text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2,'0')}`, ty = Math.round(-40 * CHEST_SCALE); g.strokeText(text,0,ty); g.fillText(text,0,ty); g.restore();
      return;
    }
    g.save(); g.translate(sx, sy); g.save(); g.scale(CHEST_SCALE, CHEST_SCALE); Plates.chest(g); g.restore();
    g.font = '13px "Jua", sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#281d20'; g.fillStyle = left <= 30 ? '#ff9a83' : '#fff1c8';
    const label = `${Math.floor(left / 60)}:${String(left % 60).padStart(2,'0')}`, ly = Math.round(-40 * CHEST_SCALE); g.strokeText(label,0,ly); g.fillText(label,0,ly); g.restore();
  }
  // A gate: two stone posts, a lintel and a swirling plane between them. The server owns the actual move.
  function drawPortal(g, p, sx, sy, t) {
    if (p.vault) return;   // a vault is the city's own arch seen from this side: a doorway you walk through, never a portal marker
    if (!['stairs_down','stairs_up'].includes(p.look)) Craft.ring(g, sx, sy, 62.2 * Math.max(p.r, 2.8), 31.1 * Math.max(p.r, 2.8), '#d9f6be', reducedMotion() ? .8 : .72 + .18 * Math.sin(t * 2), true);
    if (p.walk) { ExitPaths.gate(g,p,zdef,ZONES[p.to],w2s,t,reducedMotion()); return; }
    const made = { skybridge: () => SkybridgeArt, emberwake: () => EmberwakeArt, chained_forge: () => ChainedForgeArt, blackhour: () => BlackhourArt, longship: () => LongshipArt, nornroot: () => NornrootArt, eye_below: () => EyeBelowArt, elder_hollow: () => ElderHollowArt, thousandfold: () => PavilionArt, rain_crown: () => RainCrownArt, seed_vault: () => SeedVaultArt, sunken_astrolabe: () => SunkenArt, thunderheart_gate: () => ThunderArt }[p.look] || (SeasonDungeonArt.isTheme(p.look) ? () => SeasonDungeonArt : p.look === 'cathedral' ? () => CathedralArt : null);
    if (window.Gates && Gates.small(g, p.look === 'cathedral' ? (ZONES[p.to] || zdef).theme : p.look, p.name || ZONES[p.to]?.name || '', sx, sy, t)) return;      // cut stone, in that dungeon's own colours (gates.js)
    if (made) return Craft.portal(g, p.look + '|' + p.to + '|' + zone, sx, sy, t, (q, x, y, at) => made().portal(q, p, x, y, at, ...(p.look === 'cathedral' ? [ZONES[p.to] || zdef] : SeasonDungeonArt.isTheme(p.look) ? [p.look] : [])));
    if (p.look === 'stairs_down') { const d = ZONES[p.to]; return VaultArt.stairsDown(g, sx, sy, t, d?.min_level ? `Stairs to ${d.name} · Lv ${d.min_level}+` : 'Stairs down'); }
    if (p.look === 'stairs_up') return VaultArt.stairsUp(g, sx, sy, t);
    if (p.look === 'exit') return VaultArt.exitPortal(g, sx, sy, t, t - clearedAt);
    if (p.look === 'maelstrom') { const d = ZONES[p.to]; return DeepArt.maelstrom(g, sx, sy, t, d?.levels ? `${d.name} · Lv ${d.levels[0]}–${d.levels[1]}` : d?.name || 'The Maelstrom', zdef.theme === 'deep'); }
    const dest = ZONES[p.to] || ZONES[0], warm = dest.theme === 'ember', cold = dest.theme === 'frost', bog = dest.theme === 'fen', gold = dest.theme === 'city', leaf = dest.theme === 'wyrd', dsky = dest.theme === 'sky', astral = dest.theme === 'astral', prism = dest.theme === 'prismwaste', orrery = dest.theme === 'orrery', moonspore = dest.theme === 'moonspore';
    const hue = dest.theme === 'worldtree' ? 116 : dest.theme === 'heartwood' ? 43 : dest.theme === 'lapiserg' ? 39 : dest.theme === 'frostwake' ? 184 : dest.theme === 'cairnspine' ? 42 : dest.theme === 'tanglecrown' ? 143 : dest.theme === 'ribbonwild' ? 327 : dest.theme === 'sunward' ? 103 : dest.theme === 'stormglass' ? 183 : moonspore ? 145 : orrery ? 42 : prism ? 32 : astral ? 268 : dsky ? 215 : warm ? 18 : cold ? 195 : bog ? 88 : gold ? 44 : leaf ? 28 : 165, half = 1.5;
    const stone = dsky ? '#9aa6d0' : warm ? '#5c4a54' : cold ? '#8fa3bc' : bog ? '#76866a' : leaf ? '#8a7350' : gold ? '#c9bfa2' : '#8f949f', name = [dsky, warm, cold, bog, leaf, gold].indexOf(true);
    const post = u => { const px = sx + u * TW / 2, py = sy + u * TH / 2; Craft.gatePost(g, name, px, py, stone); g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `hsla(${hue + 12}, 100%, 66%, ${.55 + .2 * Math.sin(t * 2 + u)})`; for (const w of [5, 1.8]) { g.globalAlpha = w > 2 ? .35 : 1; g.lineWidth = w; g.beginPath(); g.moveTo(px - 9, py - 34); g.lineTo(px - 9, py - 62); g.lineTo(px - 4, py - 74); g.moveTo(px + 8, py - 34); g.lineTo(px + 8, py - 58); g.lineTo(px + 12, py - 66); g.stroke(); } g.restore(); };
    post(-half); Craft.plane(g, sx, sy, half - .2, hue, t); post(half);
    g.save(); g.shadowColor = `hsl(${hue}, 100%, 60%)`; g.shadowBlur = 8; g.font = '15px "Jua", sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = OL; g.fillStyle = `hsl(${hue + 20}, 100%, 85%)`;
    const label = dest.levels ? `${dest.name} · Lv ${dest.levels[0]}–${dest.levels[1]}` : dest.name;
    g.strokeText(label, sx, sy - 142); g.fillText(label, sx, sy - 142); g.restore();
  }
  function shadow(g, x, y, rx, ry, a = .28) { const [sx, sy] = w2s(x, y), shift = window.DayNight?.shadowOffset || 0, q = g.globalAlpha; g.globalAlpha = q * Math.min(1, a * 1.7); g.drawImage(Craft.puff([18, 20, 26]), sx + shift - rx * 1.4, sy + shift * .25 - ry * 1.4, rx * 2.8, ry * 2.8); g.globalAlpha = q; }      // soft at the rim
  const LOOT_PILLARS = {
    uncommon: { color: '#4ad66d', core: '#d5ffe0', tier: 1 },
    rare: { color: '#4aa3ff', core: '#dceeff', tier: 2 },
    epic: { color: '#b45cff', core: '#f1dcff', tier: 3 },
    legendary: { color: '#ff9a2e', core: '#fff0c8', tier: 4 },
    hierloom: { color: '#ffd24a', core: '#fff9d4', tier: 5 },
  };
  function drawLootPillar(g, ...a) { Craft.soft(g, () => lootPillar(g, ...a), true); }
  function lootPillar(g, drop, item, sx, sy, t) {
    const rarity = drop.gear?.rarity || item?.rarity, style = LOOT_PILLARS[rarity];
    if (!drop.item || !style) return;
    const { color, core, tier } = style, height = 54 + tier * 18, width = 10 + tier * 3;
    const seed = Number(drop.id || 0) * 0.37, pulse = 1 + Math.sin(t * 3 + seed) * .08;
    g.save(); g.translate(sx + 12, sy); g.globalCompositeOperation = 'lighter';
    // A narrow, tapered shaft gives the motes a visible column without covering the drop or nearby actors.
    const beam = g.createLinearGradient(0, -height, 0, 5);
    beam.addColorStop(0, `${color}00`); beam.addColorStop(.35, `${color}17`);
    beam.addColorStop(1, `${color}55`);
    g.fillStyle = beam; g.beginPath(); g.moveTo(-width * .35, -height);
    g.lineTo(width * pulse, 2); g.quadraticCurveTo(0, 8, -width * pulse, 2);
    g.closePath(); g.fill();
    g.strokeStyle = color; g.lineWidth = 1.5; g.globalAlpha = .48;
    g.beginPath(); g.ellipse(0, 1, width * 1.3 * pulse, 5 * pulse, 0, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 1;
    const count = 7 + tier * 5;
    for (let i = 0; i < count; i++) {
      const phase = (t * (.38 + tier * .035) + i * .618034 + seed * .17) % 1;
      const angle = i * 2.39996 + t * (1 + tier * .12) + seed;
      const drift = (5 + tier * 2.5) * (.45 + phase * .7);
      const x = Math.sin(angle) * drift, y = -5 - phase * height;
      const fade = Math.sin(Math.PI * phase) * (.48 + tier * .09);
      g.globalAlpha = fade; g.fillStyle = i % 4 === 0 ? core : color;
      const size = (i % 5 === 0 ? 2.5 : 1.2) + tier * .22;
      if (i % 5 === 0) {
        g.beginPath(); g.moveTo(x, y - size * 1.7); g.lineTo(x + size * .65, y);
        g.lineTo(x, y + size * 1.7); g.lineTo(x - size * .65, y); g.closePath(); g.fill();
      } else { g.beginPath(); g.arc(x, y, size, 0, Math.PI * 2); g.fill(); }
    }
    g.restore();
  }
  function drawCorpseArrow(g) {
    if (!hero.dead || !hero.ghost || !hero.corpse || hero.corpse.zone !== zone || hero.sparkTravel) return;
    if (Math.hypot(hero.corpse.x - hero.x, hero.corpse.y - hero.y) < 1.2) return;
    const [sx, sy] = w2s(hero.x, hero.y), [tx, ty] = w2s(hero.corpse.x, hero.corpse.y);
    const angle = Math.atan2(ty - sy, tx - sx), ux = Math.cos(angle), uy = Math.sin(angle);
    const distance = 82 + Math.max(0, -uy) * 90;
    Plates.arrow(g, sx + ux * distance, sy + uy * distance, angle, tAll);
  }
  function drawGhostFog(g, t) {
    g.save();
    const gr = g.createLinearGradient(0, 0, 0, VH);
    gr.addColorStop(0, 'rgba(195, 204, 214, .22)');
    gr.addColorStop(.5, 'rgba(170, 180, 190, .13)');
    gr.addColorStop(1, 'rgba(205, 212, 220, .28)');
    g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
    const veil = g.createRadialGradient(VW / 2, VH / 2, VH * .18, VW / 2, VH / 2, Math.max(VW, VH) * .68);
    veil.addColorStop(0, 'rgba(210, 218, 226, .04)');
    veil.addColorStop(.7, 'rgba(180, 190, 200, .18)');
    veil.addColorStop(1, 'rgba(24, 28, 34, .34)');
    g.fillStyle = veil; g.fillRect(0, 0, VW, VH);
    const drift = reducedMotion() ? 0 : t;
    for (let i = 0; i < 8; i++) {
      const px = ((i * 383 + drift * (10 + (i % 3) * 4)) % (VW + 560) + VW + 560) % (VW + 560) - 280;
      const py = ((i * 157 + Math.sin(drift * .25 + i) * 18) % VH + VH) % VH;
      const rx = 170 + (i % 4) * 35, ry = 34 + (i % 3) * 10;
      g.fillStyle = 'rgba(218, 224, 232, .12)';
      g.beginPath(); g.ellipse(px, py, rx, ry, 0, 0, 6.283); g.fill();
    }
    g.restore();
  }
  function drawQuestArrow(g) {
    if (!window.Prefs?.questArrow || hero.dead || hero.sparkTravel) return;
    const target = window.Quests?.navigationTarget(zone, hero.x, hero.y);
    if (!target || Math.hypot(target.x-hero.x, target.y-hero.y) < 1.75) return;
    const [sx, sy] = w2s(hero.x, hero.y), [tx, ty] = w2s(target.x, target.y);
    const angle = Math.atan2(ty-sy, tx-sx), ux = Math.cos(angle), uy = Math.sin(angle);
    // Keep an uphill pointer clear of the character's head as well as their feet.
    const distance = 80 + Math.max(0, -uy)*90;
    g.save(); g.translate(sx+ux*distance, sy+uy*distance); g.rotate(angle);
    Moments.arrow(g); g.restore();
  }
  // The hero as the world draws them, at the origin: shells, aura, mount, the rig, lead shoes, stun. The crossing cutscenes paint the same.
  function paintHeroBody(g, t) {
    drawMageWardShell(g, hero, t, true); drawPriestBuffShell(g, hero, t, true); drawHunterBuffShell(g, hero, t, true); if (hero.gm && hero.hidden) g.globalAlpha = .35; if (hero.sparkTravel) Spark.draw(g,hero,t); else { if (!hero.dead) window.Rebirth?.drawAura(g, hero.reborn?.tier, hero.mounted ? 1.25 : 1); const seated = isModular() && seatedInArt(hero, mageSpr); if(!seated)drawMount(g,hero); if(hero.mounted&&!seated)g.translate(0,-23); if (isModular()) {
        if (mageSpr) mageSpr.draw(g, hero, t);
        else { g.fillStyle = '#8acfff'; g.font = '24px "Jua", sans-serif'; g.textAlign = 'center'; g.fillText('✦', 0, -40); }
      } else { if (!warSpr && hero.hurtT > 0 && Math.floor(hero.hurtT * 40) % 2) g.globalAlpha = .6; if (warSpr) drawWarriorSprite(g, hero, t); else if (heroSpr) drawHeroSprite(g, hero, t); else { g.scale(1.3, 1.3); drawHero(g, hero, t); } } } drawMageWardShell(g, hero, t); drawPriestBuffShell(g, hero, t); drawHunterBuffShell(g, hero, t); drawLeadShoes(g, hero, t); drawPlayerStun(g, hero, t); if (hero.gm && hero.hidden) { g.globalAlpha = .8; g.strokeStyle = '#ffd24a'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, 1, 26, 11, 0, 0, Math.PI * 2); g.stroke(); }
  }
  let ghostCv = null, ghostG = null;
  function drawFishing(g, ground = false) { window.Fishing?.drawFishing(g, w2s, VW, VH, ground, reducedMotion() || !!window.Prefs?.lowGraphics); }
  // Arriving somewhere new: everything on the screen has to be painted first. A quick machine does that inside the first frame. A slow one gets
  // it in slices behind the zone's backdrop, which then fades, so that the game never stands still.
  let arrival = null;
  function settle() {
    const now = performance.now(), slow = !!window.Water?.software, until = now + (window.Cutscene?.active ? 24 : slow ? 220 : arrival.frames ? 34 : 110), late = () => { const n = performance.now(); if (n <= until) return false; arrival.spent += n - now; return true; }, press = c => { if (slow) c?.getContext('2d').getImageData(0, 0, 1, 1); };      // (press: without a graphics chip the painting is put off until it is looked at, and would come all at once)
    arrival.frames++; if (arrival.spent > (inSteps() ? 1500 : 5000) || now - arrival.from > (inSteps() ? 2200 : 9000)) { arrival.done = now; return true; }
    if (painted() && !inSteps()) for (const [cx, cy] of visibleChunks()) {
      const at = cy * 100 + cx, k = zone + '|' + at; if (chunks.has(at)) continue; const G = chunkGeom(cx, cy), [sx, sy] = camS(); if (G.ox > sx + VW / 2 || G.oy > sy + VH / 2 || G.ox + G.w < sx - VW / 2 || G.oy + G.h < sy - VH / 2) continue; let job = making.get(k); if (!job) making.set(k, job = { ...landJob(cx, cy), at: [cx, cy] });
      for (let q; !(q = job.it.next()).done;) { if (slow && q.value === 'base' && job.ch.plain) { job.ch.partial = true; break; } if (late()) return false; }
      if (!job.ch.partial) making.delete(k); while (chunks.size >= chunkCacheLimit) { const old = chunks.keys().next().value; freeChunk(chunks.get(old)); chunks.delete(old); } chunks.set(at, job.ch); press(job.ch.c); if (late()) return false;
    }
    // The neighbours' ground in view belongs to the picture as well: painted in the first frame after this, it stopped a slow machine for seconds.
    if (!inSteps()) { const [cx, cy] = camS(), nb = []; for (const p of zdef.portals) if (p.seam) nb.push([p.to, p.seam.shift, null]); for (const R of map.vregs || []) nb.push([R.to, R.shift, (bx, by) => [[0, 0], [CH, 0], [0, CH], [CH, CH], [CH / 2, CH / 2]].some(([a, b]) => inPoly(R.other, bx * CH - R.shift[0] + a, by * CH - R.shift[1] + b))]);
      for (const [to, shift, wanted] of nb) { const c = ctxs.get(to); if (!c) continue; for (const [bx, by] of drawNeighbourGround(null, c, shift, cx, cy, 0, 0, wanted)) { nbUntil = until; const had = c.chunks.has(by * 100 + bx), k = by * 100 + bx; if (had || c.empty.has(k)) continue; let any = false; for (let y = by * CH; y < by * CH + CH && !any; y++) for (let x = bx * CH; x < bx * CH + CH; x++) if (x < c.MAP && y < c.MAP && (c.map.floor ? c.map.floor[y * c.MAP + x] || c.map.edge[y * c.MAP + x] : true)) { any = true; break; } if (!any) { c.empty.add(k); continue; }
        if (c.chunks.size >= c.limit) break; const ch = neighbourSteps(c, bx, by, until); c.usedAt = performance.now(); if (ch === WAIT) { late(); return false; } c.chunks.set(k, ch); press(ch.c); if (late()) return false; } } }
    const set = spriteSet(); for (const o of objects) {
      const [sx, sy] = w2s(o.x, o.y); if (sx < -160 || sy < -40 || sx > VW + 160 || sy > VH + 260) continue; const p = plantOf(o, set), w = p ? null : growthOf(o, set);
      if (p) Flora.plant(p, plantV(o)); else if (w) { if (w[0] === 'wild') Wilds.get(w[2], plantV(o)); } else if (!set[o.kind] && o.kind !== 'void' && o.kind !== 'water') { const c = City.prepare(o); if (c) press(c); }
      if (late()) return false;
    }
    arrival.done = performance.now(); return true;
  }
  function veil() {      // the last of it, over the finished picture
    if (!arrival?.done) return; const a = arrival.shown && !window.Cutscene?.active ? 1 - (performance.now() - arrival.done) / 280 : 0; if (a <= 0) { arrival = null; return; }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a; ctx.fillStyle = backdrop(); ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore();
  }
  // The world from any camera, for the opening (intro.js): sea, shore, trees and houses, without the people. A point (x, y, z) lands where the scene's
  // own camera puts it: f = { x, y, z: height in px, k: zoom }, (fx, fy) a last nudge in screen px. Ground that is not painted yet is made one chunk a
  // frame, the nearest first; until then the sea lies there.
  let vistaAt = 0, vistaKeep = 0;
  function vistaChunks(W, H, left, topY, S) {      // the pieces of ground in a view: painted ones, and those still to be made (the nearest first)
    const back = (sx, sy) => { const rx = sx + left, ry = sy + topY; return [rx / TW + ry / TH, ry / TH - rx / TW]; }, cs = [back(0, 0), back(W, 0), back(0, H), back(W, H)], lo = q => Math.max(0, Math.floor(Math.min(...cs.map(c => c[q])) / CH) - 1), hi = q => Math.min(Math.ceil(MAP / CH) - 1, Math.ceil(Math.max(...cs.map(c => c[q])) / CH) + 1), have = [], want = [];
    for (let by = lo(1); by <= hi(1); by++) for (let bx = lo(0); bx <= hi(0); bx++) {
      const G = chunkGeom(bx, by), dx = G.ox - left, dy = G.oy - topY; if (dx > W || dy > H || dx + G.w < 0 || dy + G.h < 0) continue;
      if (S.any && [[0, 0], [CH, 0], [0, CH], [CH, CH], [CH / 2, CH / 2]].every(([a, b]) => Landscape.sdAt(S, bx * CH + a, by * CH + b) < -7)) continue;      // open sea
      const ch = chunks.get(by * 100 + bx); if (ch && !staleChunk(ch)) have.push([ch, dx, dy, G]); else want.push([Math.hypot(dx + G.w / 2 - W / 2, dy + G.h / 2 - H / 2), bx, by]);
    }
    return [have, want.sort((a, b) => a[0] - b[0])];
  }
  // A few milliseconds of painting on the ground a view needs, now or soon.
  let vistaLater = [];
  function vistaWork(want, ms) {
    if (arrival) return; const until = performance.now() + ms;
    for (const [, x, y] of want) {
      const at = y * 100 + x, k = zone + '|' + at, old = chunks.get(at); if (old && !staleChunk(old)) continue; let job = making.get(k); if (!job || job.ch.baked !== stillWater()) making.set(k, job = { ...landJob(x, y), at: [x, y] });
      for (let r; ;) { r = job.it.next(); if (r.done) { making.delete(k); job.ch.partial = false; if (old && old !== job.ch) freeChunk(old); chunkCacheLimit = Math.max(chunkCacheLimit, chunks.size + 1); chunks.set(at, job.ch); break; } if (performance.now() >= until) return; }
      if (performance.now() >= until) return;
    }
  }
  // Where the camera will be: its ground is made while there is time.
  function vistaSoon(w, h, views) { if (!painted()) return; const S = Landscape.shore(map, MAP, objects, zdef.dock), seen = new Set(); vistaLater = []; for (const f of views) { const W = w / f.k, H = h / f.k; for (const q of vistaChunks(W, H, (f.x - f.y) * TW / 2 - W / 2, (f.x + f.y) * TH / 2 - f.z - H / 2, S)[1]) { const at = q[2] * 100 + q[1]; if (!seen.has(at)) { seen.add(at); vistaLater.push(q); } } } }
  function vista(g, w, h, f, fx, fy, t, day = 1) {
    if (!painted()) return false; const k = f.k, W = w / k, H = h / k, ox = (f.x - f.y) * TW / 2, oy = (f.x + f.y) * TH / 2 - f.z, left = ox - W / 2 - fx / k, topY = oy - H / 2 - fy / k, S = Landscape.shore(map, MAP, objects, zdef.dock);
    const at = (x, y) => [(x - y) * TW / 2 - left, (x + y) * TH / 2 - topY], back = (sx, sy) => { const rx = sx + left, ry = sy + topY; return [rx / TW + ry / TH, ry / TH - rx / TW]; };
    g.save(); g.scale(k, k); g.fillStyle = SEA_COLOR; g.fillRect(0, 0, W, H); const moving = !stillWater() && Water.moving(!!window.Prefs?.lowGraphics || reducedMotion(), 0);
    if (!moving && S.any) {      // where the sea does not move: one painted piece of it, mirrored so that it goes on without a seam
      seaPiece(g, left, topY, W, H);
    }
    const [have, want] = vistaChunks(W, H, left, topY, S); for (const [ch, dx, dy, G] of have) { drawGroundChunk(g, ch.c, dx, dy, G); if (ch.fringe) drawFringe(g, ch.fringe, dx, dy); }
    vistaKeep = Math.max(vistaKeep * .99, have.length + want.length + 24); vistaAt = performance.now(); vistaWork(want.length ? want : vistaLater, want.length ? 9 : 4);
    if (moving) Water.draw(g, { VW: W, VH: H, cam: [left, topY], TW, TH, t, px: dpr * zoom * k, S, size: MAP, s2w: back, w2s: at, day, low: false, tier: 0, mirror: null });
    return { at, W, H, left, topY };
  }
  // The shore's trees and houses, back to front; `V` is what vista returned (its transform is still set on g: vistaEnd takes it off).
  function vistaThings(g, V, t) {
    const set = spriteSet(), list = [], calm = reducedMotion() || !!window.Prefs?.lowGraphics;
    for (const o of objects) { if (o.kind === 'ew_lava' || o.kind === 'lava' || o.kind === 'water' || o.kind === 'post' || o.kind === 'void' || City.art[o.kind]?.ground) continue; const [sx, sy] = V.at(o.x, o.y), m = Math.max(200, City.art[o.kind]?.box?.[3] || 0); if (sx < -m || sx > V.W + m || sy < -40 || sy > V.H + m * 1.6) continue; const plant = plantOf(o, set); list.push([o.x + o.y, o, sx, sy - (o.z || 0), plant, plant ? null : growthOf(o, set)]); }
    list.sort((a, b) => a[0] - b[0]);
    for (const [, o, sx, sy, plant, grown] of list) {
      if (plant) Flora.draw(g, plant, plantV(o), o, sx, sy, t, { size: plantSize(o), fade: 1, still: calm, whole: true });
      else if (grown?.[0] === 'wild') Wilds.draw(g, grown[2], plantV(o), o, sx, sy, t, { size: plantSize(o), fade: 1, still: calm });
      else if (grown?.[0] === 'shorestone') Landscape.drawShoreStone(g, o, sx, sy, grown[1] || {}, calm ? 0 : t);
      else if (grown?.[0] === 'stone') Flora.drawStone(g, grown[1], plantV(o) + (o.v || 0) % 2 * 4, sx, sy + 3, true);
      else if (grown) Flora.drawSprig(g, grown[0], grown[0] === 'reeds' ? o.v : Math.floor(hash2(o.x * 5 | 0, o.y * 3 | 0, 7) * 12), o, sx, sy, t, calm, o.flip ?? hash2(o.x * 2 | 0, o.y * 7 | 0, 5) < .5);
      else if (!set[o.kind]) { City.drawObject(g, o, sx, sy, 1); City.animateObject(g, o, sx, sy, t); }
    }
  }
  // The solid figures of whoever lives near by are fetched before they come into view, nearest first and two at a time: nobody should be met as a name without a body.
  // (Drawing on the processor, every figure built is a stop of its own: only what is all but in view, one at a time.)
  let fetchAt = 0; const AHEAD = 44, aheadOf = new WeakMap();
  function fetchAhead() {
    const F = window.Figures3D, now = performance.now(), slow = !!window.Water?.software; if (!F?.on || now - fetchAt < (slow ? 2500 : 500) || arrival) return; fetchAt = now;
    let kinds = aheadOf.get(zdef); if (!kinds) { kinds = new Map(); for (const s of zdef.slimes || []) { if (s.kind === 'gmi_dummy') continue; let l = kinds.get(s.kind); if (!l) kinds.set(s.kind, l = []); l.push(s.x, s.y); } aheadOf.set(zdef, kinds); }
    const near = []; for (const [kind, l] of kinds) { if (window.Bosses3D?.due(kind) === false) continue; let d = 1e9; for (let i = 0; i < l.length; i += 2) { const q = Math.hypot(l[i] - hero.x, l[i + 1] - hero.y); if (q < d) d = q; } if (d < (slow ? 16 : AHEAD)) near.push([d, kind]); }
    near.sort((a, b) => a[0] - b[0]); let busy = 0; for (const [, kind] of near) if (F.coming(kind, ART_FROM.get(kind) || kind) && ++busy >= (slow ? 1 : 2)) return;
    const who = (zdef.npcs || []).filter(n => Math.hypot(n.x - hero.x, n.y - hero.y) < (slow ? 12 : 32)).sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y)); for (const n of who) if (window.NpcArt?.fetchModel?.(n) === false) return;
  }
  function draw(t) {
    Figures.tick();
    window.Figures3D?.frame?.(); fetchAhead();
    if (arrival && !arrival.done && !settle()) { arrival.shown = true; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = backdrop(); ctx.fillRect(0, 0, cv.width, cv.height); if (window.Cutscene?.active) { const q = dpr * zoom; ctx.setTransform(q, 0, 0, q, 0, 0); const [x, y] = w2s(hero.x, hero.y); window.Cutscene.draw(ctx, VW, VH, t, paintHeroBody, x, y, hero, reducedMotion()); } return; }      // (a scene plays on while the place behind it is made)
    const k = dpr * zoom;
    if (window.Cutscene?.covers) { ctx.setTransform(k, 0, 0, k, 0, 0); const [x, y] = w2s(hero.x, hero.y); window.Cutscene.draw(ctx, VW, VH, t, paintHeroBody, x, y, hero, reducedMotion()); return; }      // a scene hides the whole world: nothing under it is worth drawing
    const ghostMode = !!(hero.dead && hero.ghost);
    let g = ctx;
    if (ghostMode) {
      if (!ghostCv) { ghostCv = document.createElement('canvas'); ghostG = ghostCv.getContext('2d'); }
      if (ghostCv.width !== cv.width || ghostCv.height !== cv.height) { ghostCv.width = cv.width; ghostCv.height = cv.height; }
      g = ghostG;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, ghostCv.width, ghostCv.height);
    }
    g.setTransform(k, 0, 0, k, 0, 0);
    g.save();
    Craft.soft(g, () => drawSky(g, t));
    // ground
    const [cx, cy] = camS();
    g.imageSmoothingEnabled = Math.abs(chunkScale - dpr * zoom) > .01;      // a 1:1 blit needs no filtering
    const sxo = Math.round(shakeX), syo = Math.round(shakeY);
    // Keep the entire viewport's working set. A taller tablet viewport needs
    // more than 31 chunks; evicting visible chunks recreated canvases every frame.
    const groundChunks = visibleChunks(); { const now = performance.now(), dt = Math.min(200, now - nbThen); nbThen = now; nbUntil = now + Math.max(10, dt * .34); }
    chunkCacheLimit = Math.max(32, groundChunks.length); if (painted()) chunkCacheLimit = Math.min(chunkCacheLimit, groundChunks.length + (window.Water?.software ? 4 : 8)); if (performance.now() - vistaAt < 1500) chunkCacheLimit = Math.max(chunkCacheLimit, groundChunks.length + vistaKeep);
    const steps = inSteps(); waiting = 0;
    for (const [chx, chy] of groundChunks) {
      const G = chunkGeom(chx, chy), dx = G.ox - cx + VW / 2 + sxo, dy = G.oy - cy + VH / 2 + syo;
      if (dx > VW || dy > VH || dx + G.w < 0 || dy + G.h < 0) continue;      // the world box of the screen is much bigger than the screen itself
      if (steps && !chunks.has(chy * 100 + chx)) { standIn(g, { z: zone, MAP, map }, chx, chy, dx - G.ox, dy - G.oy); waiting++; continue; }
      drawGroundChunk(g, getChunk(chx, chy).c, dx, dy, G);
    }
    if (waiting) nbUntil = 0;      // our own ground first, then the neighbours'
    const late = []; for (const p of zdef.portals) if (p.seam) { const nc = ctxs.get(p.to); if (nc) drawNeighbourGround(g, nc, p.seam.shift, cx, cy, sxo, syo, null, late); }
    for (const f of late) drawFringe(g, ...f);      // (only now: two neighbours can also meet each other, and the second one's floor covered what the first had let grow over it)
    const grown = [], country = [];
    for (const R of map.vregs || []) {      // what the other zone owns beyond the wall line: its ground, clipped to that region (never over our own land)
      const nc = ctxs.get(R.to); if (!nc) continue;
      g.save();
      const lands = R.hide && R.arch && zdef.shapeFloor && painted() ? countryOf(R) : null;
      if (R.hide && R.arch && !lands) {      // only beyond the straight wall this vault stands in, never over the city
        const [wx, wy] = R.walk, ax = R.arch.x - wx * 1.2, ay = R.arch.y - wy * 1.2, far = 2000; g.beginPath();      // (the zone's land ends at the wall line, 1.2 tiles this side of the arch)
       
        [[-wy * far, wx * far], [wy * far, -wx * far], [wy * far + wx * far, -wx * far + wy * far], [-wy * far + wx * far, wx * far + wy * far]].forEach(([dx, dy], i) => { const [sx, sy] = w2s(ax + dx, ay + dy); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); }); g.closePath(); g.clip();
      }
      if (!lands) { g.beginPath(); for (let i = 0; i < R.other.length; i += 2) { const [sx, sy] = w2s(R.other[i], R.other[i + 1]); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); } g.closePath(); g.clip(); }
      if (R.hide && !zdef.shapeFloor) { g.fillStyle = ZONES[R.to].theme === 'ember' ? '#0c0605' : SEA_COLOR; g.fillRect(0, 0, VW, VH); }   // our own ground there is not theirs: open water where they have none
      if (lands) { { g.beginPath(); for (const [x0, y0, x1, y1] of lands) { const a = w2s(x0, y0 - .02), b = w2s(x1, y0 - .02), c = w2s(x1, y1 + .02), d = w2s(x0, y1 + .02); if (Math.max(b[0], c[0]) < 0 || Math.min(a[0], d[0]) > VW || c[1] < 0 || a[1] > VH) continue; g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); } g.clip(); } }
      drawNeighbourGround(g, nc, R.shift, cx, cy, sxo, syo, (bx, by) => {
        const x0 = bx * CH - R.shift[0], y0 = by * CH - R.shift[1];
        if (lands) return lands.some(([a, b, c, d]) => a < x0 + CH && c > x0 && b < y0 + CH && d > y0);
        return [[0, 0], [CH, 0], [0, CH], [CH, CH], [CH / 2, CH / 2]].some(([a, b]) => (inPoly(R.other, x0 + a, y0 + b)) && (!R.hide || !R.arch || (x0 + a - R.arch.x) * R.walk[0] + (y0 + b - R.arch.y) * R.walk[1] >= -CH));
      }, lands ? grown : null); if (lands) country.push(...lands); g.restore();
    }
    // The last tiles in a city gate belong to both sides. The land outside is drawn there, as it is when you come from outside: the road runs up to the arch, and the city's floor ends under it.
    if (zdef.theme === 'city' && painted()) for (const R of map.vregs || []) if (R.arch) {
      const nc = ctxs.get(R.to), strip = nc && sharedStrip(nc, R); if (!strip?.length) continue; let any = false; g.save(); g.beginPath();
      for (const [x, y] of strip) { const [sx, sy] = w2s(x, y); if (sx < -TW || sx > VW + TW || sy < -TH * 2 || sy > VH + TH) continue; any = true; g.moveTo(sx, sy - .8); g.lineTo(sx + TW / 2 + 1.6, sy + TH / 2); g.lineTo(sx, sy + TH + .8); g.lineTo(sx - TW / 2 - 1.6, sy + TH / 2); g.closePath(); }
      if (any) { g.clip(); drawNeighbourGround(g, nc, R.shift, cx, cy, sxo, syo, (bx, by) => strip.some(([x, y]) => { const X = x + R.shift[0], Y = y + R.shift[1]; return X >= bx * CH && X < bx * CH + CH && Y >= by * CH && Y < by * CH + CH; })); } g.restore();
    }
    if (grown.length) {      // where two of the lands out there meet, one's growth runs on over the other's floor: laid down when both are drawn, and never over our own
      g.save(); g.beginPath(); for (const [x0, y0, x1, y1] of country) { const a = w2s(x0, y0 - .02), b = w2s(x1, y0 - .02), c = w2s(x1, y1 + .02), d = w2s(x0, y1 + .02); if (Math.max(b[0], c[0]) < 0 || Math.min(a[0], d[0]) > VW || c[1] < 0 || a[1] > VH) continue; g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); } g.clip(); for (const f of grown) drawFringe(g, ...f); g.restore();
    }
    if (creeps()) for (const [chx, chy] of groundChunks) { const ch = chunks.get(chy * 100 + chx); if (ch?.fringe) drawFringe(g, ch.fringe, ch.G.ox - cx + VW / 2 + sxo, ch.G.oy - cy + VH / 2 + syo); }
    if (zdef.theme === 'city' && map.floor && painted()) wallFoot(g);
    if (painted()) mistEdges(g);      // the mist last, over every land out there
    // A neighbour's ground canvases are released a few seconds after the last one was drawn (walked away from that border): they are the
    // biggest thing the client holds, and they come back chunk by chunk as they reach the screen.
    { const now = performance.now(); for (const [k, cc] of ctxs) if (k !== zone && (cc.chunks.size || cc.jobs?.size) && now - (cc.usedAt || 0) > 4000) { for (const ch of cc.chunks.values()) freeChunk(ch); cc.chunks.clear(); dropBegun(cc); } }
    g.imageSmoothingEnabled = true;
    drawLivingWater(g, t);
    if (zdef.theme === 'emberwake' || zdef.theme === 'chained_forge' || zdef.theme === 'ember') {
      EmberwakeArt.moltenMotion(g,VW,VH,t,zdef,cx-sxo,cy-syo,TW,TH,reducedMotion());
    }
    City.drawPlaza(g, w2s);
    window.Halloween?.drawFloor(g,zone,w2s);
    window.Christmas?.drawFloor(g,zone,w2s);
    window.Easter?.drawFloor(g,zone,w2s);
    window.Valentines?.drawFloor(g,zone,w2s);
    window.NewYear?.drawFloor(g,zone,w2s);
    window.Solstice?.drawFloor(g,zone,w2s);
    // Flat authored terrain belongs below actors, irrespective of its anchor depth.
    for (const o of objects) if (City.art[o.kind]?.ground) {
      const [sx, sy] = w2s(o.x, o.y), box = City.art[o.kind].box;
      if (sx + box[0] - box[2] < 0 || sx - box[2] > VW || sy + box[1] - box[3] < 0 || sy - box[3] > VH) continue;
      City.drawObject(g, o, sx, sy);
      City.animateObject(g, o, sx, sy, t);
    }
    if (zdef.dock) window.MeadowDock?.draw(g, zdef, w2s, t, landscaped() ? (x, y) => Landscape.sdAt(Landscape.shore(map, MAP, objects, zdef.dock), x, y) < -.2 : null);      // Greenmeadow's landing pier and its ship (meadowdock.js)
    if (zone === 0 && !landscaped() || zdef.theme === 'fen' && !landscaped() || !landscaped() && zdef.theme === 'wyrd' || zdef.theme === 'sunward' && !landscaped() || !landscaped() && zdef.theme === 'frost' || !landscaped() && window.FISHING_WATERS?.[zone]?.ponds) drawWater(g, t);
    if (map.ghostWater?.length && !(L => L && L.def !== zdef)(landView())) drawWater(g, t, true);      // (a landscaped neighbour's ponds are painted in its ground)
    window.Enchanting?.drawFields(g, enchantFields, w2s, TW, TH, VW, VH);
    drawFishing(g, true);      // rich markers must be above the painted water, below people
    if (zdef.bridges) drawBridges(g);
    drawWardRings(g, t);
    if (zdef.theme === 'deep') drawChimeRings(g, t);
    window.EmptySeat?.drawFloor(g, w2s);
    window.BossMech?.drawFloor(g, t, bossMechView());
    // ground decals: splats, target marker, slash, shadows
    for (const who of [hero, ...remotePlayers.values(), ...guards.values()]) drawBuffRings(g, who, t);
    for (const e of effects) if (e.kind === 'splat') { const [sx, sy] = w2s(e.x, e.y), a = clamp(1 - (e.t - 3) / 3, 0, 1) * .5; g.fillStyle = e.col; g.globalAlpha = a; g.beginPath(); g.ellipse(sx, sy, 26 * e.s, 12 * e.s, 0, 0, 6.283); g.fill(); g.globalAlpha = 1; }
    for (const e of effects) {
      if (e.kind === 'slam') Craft.soft(g, () => drawGroundSlam(g, e), true);
      else if (e.kind === 'forgeGround') {      // the burning patch the forge weapon leaves: a pool of embers on the floor
        const [sx, sy] = w2s(e.x, e.y), a = Math.min(1, (e.life - e.t) * 2), beat = reducedMotion() ? .8 : .8 + .2 * Math.sin(e.t * 9); g.save(); g.globalAlpha = .55 * a; g.drawImage(Craft.puff([58, 16, 10]), sx - 78, sy - 37, 156, 74);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = .8 * a * beat; g.drawImage(Craft.puff([255, 92, 26]), sx - 74, sy - 34, 148, 68); g.globalAlpha = .7 * a * beat; g.drawImage(Craft.puff([255, 206, 110]), sx - 34, sy - 15, 68, 30);
        if (!reducedMotion()) for (let n = 0; n < 7; n++) { const u = (e.t * .9 + n * .37) % 1, x = Math.sin(n * 2.4) * 44; g.globalAlpha = Math.sin(u * Math.PI) * a * .9; g.drawImage(Craft.puff([255, 190, 96]), sx + x - 3, sy + Math.cos(n * 2.4) * 18 - u * 38 - 3, 6, 6); } g.restore();
      }
      else if (groundSkillFx(e)) Craft.soft(g, () => drawSkillFx(g, e, 'floor'), true);
    }
    // Selection belongs to the floor, below every body and foreground object: so do the click marker, the ring round your own body and a duel's ring.
    if (marker) { const [sx, sy] = w2s(marker.x, marker.y); Plates.mark(g, sx, sy, marker.t); }
    if (hero.dead) for (const body of corpses) if (body.id === Online.id) { const [sx, sy] = w2s(body.x, body.y); Plates.rest(g, sx, sy, t); }
    { const foe = hero.pvpTargetId && remotePlayers.get(hero.pvpTargetId); if (foe && !foe.dead) { const [sx, sy] = w2s(foe.x, foe.y); for (const k of [1, .6]) Craft.ring(g, sx, sy + 2, 30, 12, '#ffe066', k); } }
    if (hero.target && !hero.target.dead) {
      const target = hero.target, [sx, sy] = w2s(target.x, target.y);
      Craft.ring(g, sx, sy + 2, 32 * target.d.scale, 13 * target.d.scale, '#ffe066', 1); Craft.ring(g, sx, sy + 2, 32 * target.d.scale, 13 * target.d.scale, '#ffe066', .6);
    }
    // build the depth-sorted list of everything standing on the ground
    const list = [], onScreen = (sx, sy, m) => sx > -m && sx < VW + m && sy > -m * 1.6 && sy < VH + m * 1.6;
    const set = spriteSet(), plants = [], stones = [];
    const L = landView(); if (L) { const S = Landscape.shore(L.map, L.MAP, L.objects, L.def.dock), [ax, ay] = L.shift; if (S.ponds) { const W = Landscape.waterside(S, L.def.fishingSpots); for (const r of W.reeds) { const [sx, sy] = w2s(r.x - ax, r.y - ay); if (onScreen(sx, sy, 60)) list.push({ d: r.x - ax + r.y - ay, o: r, sx, sy, grown: ['reeds'] }); } for (const r of W.stones) { const [sx, sy] = w2s(r.x - ax, r.y - ay); if (onScreen(sx, sy, 40)) list.push({ d: r.x - ax + r.y - ay, o: r, sx, sy, grown: ['shorestone', Landscape.land(L.def.theme)] }); } } }
    for (const source of [objects,window.Seasonal?.decor(zone)||[],window.Festival?.objects(zone)||[],window.Halloween?.objects(zone)||[],window.Christmas?.objects(zone)||[],window.Easter?.objects(zone)||[],window.Solstice?.objects(zone)||[],window.Valentines?.objects(zone)||[]]) for (const o of source) {
      if (o.kind === 'ew_lava' || o.kind === 'lava' || o.kind === 'water' || o.kind === 'post' || o.kind === 'void') continue;
      if (City.art[o.kind]?.ground) continue;
      if (ownHidden(o)) continue;
      const [sx, sy] = w2s(o.x, o.y,o.z||0);
      if (onScreen(sx, sy, Math.max(200, City.art[o.kind]?.box?.[3] || 0, (City.signHeight?.(o)||0)+25))) { const plant = plantOf(o, set), grown = plant ? null : growthOf(o, set); if (grown) { const it = { d: o.x + o.y, o, sx, sy, grown }; list.push(it); if (grown[0] === 'wild') stones.push([sx, sy, 0, 0, it]); else if (grown[1]) stones.push([sx, sy, grown[1]]); continue; } list.push({ d: o.x + o.y + (City.art[o.kind]?.depthOffset || 0) + (o.ahead || 0), o, sx, sy, plant }); if (plant) plants.push(list[list.length - 1]); else if (o.kind === 'tree' || o.kind === 'pine') shadow(g, o.x, o.y, 46, 17, .22); else if (o.kind === 'bush') shadow(g, o.x, o.y, 30, 10, .22); else if (set[o.kind] || (zdef.theme === 'wyrd' && ['rock', 'spire', 'crag', 'elderash', 'ribcage', 'gallows'].includes(o.kind))) shadow(g, o.x, o.y, 26, 9, .25); }
    }
    ghostShadowKinds = new Set();
    for (const o of map.ghosts || []) {
      const [sx, sy] = w2s(o.x, o.y); if (!onScreen(sx, sy, Math.max(220, City.art[o.kind]?.box?.[3] || 0))) continue;
      const plant = plantOf(o, o.ghostSet), grown = plant ? null : growthOf(o, o.ghostSet); if (grown) { const it = { d: o.x + o.y, o, sx, sy, grown }; list.push(it); if (grown[0] === 'wild') stones.push([sx, sy, 0, 1, it]); else if (grown[1]) stones.push([sx, sy, grown[1], 1]); continue; } list.push({ d: o.x + o.y + (City.art[o.kind]?.depthOffset || 0), o, sx, sy, plant }); if (plant) { plants.push(list[list.length - 1]); continue; }
      const big = o.kind === 'tree' || o.kind === 'pine', small = o.kind === 'bush', generic = Object.keys(o.ghostSet).length > 0;   // the same shadows as the zone's own scenery: art-drawn kinds (empty ghostSet) paint their own, or none (flowers)
      if (big || small || generic) { ghostShadowKinds.add(o.kind); if (big) shadow(g, o.x, o.y, 46, 17, .22); else if (small) shadow(g, o.x, o.y, 30, 10, .22); else shadow(g, o.x, o.y, 26, 9, .25); }
    }
    if (!landscaped()) drawPlantShadows(g, plants.filter(p => !p.o.ghostSet), stones.filter(s => !s[3]));      // (a painted land's ground holds its own shade)
    for (const portal of zdef.portals) { if (portal.gmOnly && !hero?.gm || portal.seam || portal.vault || portal.after_clear && !instanceCleared) continue; const [sx, sy] = w2s(portal.x, portal.y); if (onScreen(sx, sy, 220)) list.push({ d: portal.x + portal.y + (portal.look ? .3 : 0), portal, sx, sy }); }
    for (const cross of window.RaidKey?.crosses || []) { const [sx,sy]=w2s(cross.x,cross.y); if(onScreen(sx,sy,160)) list.push({d:cross.x+cross.y,cross,sx,sy}); }
    const escorted = id => { for (const r of remotePlayers.values()) if (r.escort && r.escort.npc === id && r.escort.owner === Online.id) return true; return false; };   // a stranded person walks with their rescuer
    for (const n of City.npcs) { if ((n.escort && escorted(n.id)) || (n.art === 'spirit_guide' && !hero.dead)) continue; const [sx,sy]=w2s(n.x,n.y); if(onScreen(sx,sy,150)) list.push({d:n.x+n.y,npc:n,sx,sy}); }
    for (const s of ghostSlimes.size ? [...slimes, ...[...ghostSlimes.values()].filter(q => !adrift(q.x, q.y))] : slimes) if (!s.dead || (enemySource(s) && s.dieT < DIE_SHOW)) { const [sx, sy] = w2s(s.x, s.y); if (onScreen(sx, sy, enemyCullMargin(s))) { const sk = enemyShadowK(s); shadow(g, s.x, s.y, 28 * sk * s.d.scale * (1 - s.hop * .12), 11 * sk * s.d.scale, s.dead ? .3 * clamp(1 - (s.dieT - .5) / .6, 0, 1) : .3); list.push({ d: s.x + s.y, s, sx, sy }); } }
    for (const chest of chests) if (chest.expiresAt > tAll) { const [sx, sy] = w2s(chest.x, chest.y); if (onScreen(sx, sy, Math.round(70 * CHEST_SCALE))) { shadow(g,chest.x,chest.y,27 * CHEST_SCALE,9 * CHEST_SCALE,.35); list.push({d:chest.x+chest.y,chest,sx,sy}); } }
    for (const sign of signs) { const [sx, sy] = w2s(sign.x, sign.y); if (onScreen(sx, sy, 90)) { shadow(g, sign.x, sign.y, 22, 8, .3); list.push({ d: sign.x + sign.y, sign, sx, sy }); } }
    for (const d of drops) { const [sx, sy] = w2s(d.x, d.y); if (onScreen(sx, sy, 165)) list.push({ d: d.x + d.y, drop: d, sx, sy }); }
    for (const vein of window.Blacksmithing?.veins || []) {
      const [sx, sy] = w2s(vein.x, vein.y);
      if (onScreen(sx, sy, 100)) list.push({ d: vein.x + vein.y, vein, sx, sy });
    }
    for (const patch of window.Alchemy?.patches || []) {
      const [sx, sy] = w2s(patch.x, patch.y);
      if (onScreen(sx, sy, 60)) list.push({ d: patch.x + patch.y, patch, sx, sy });
    }
    { const [sx, sy] = w2s(hero.x, hero.y); shadow(g, hero.x, hero.y, 30, 12, hero.ghost ? .15 : .32); list.push({ d: hero.sparkTravel ? Infinity : hero.x + hero.y + .001, hero, sx, sy }); }
    for (const body of corpses) {
      const [sx, sy] = w2s(body.x, body.y);
      if (onScreen(sx, sy, 160)) { shadow(g, body.x, body.y, 28, 10, .25); list.push({ d: body.x + body.y, body, sx, sy }); }
    }
    for (const remote of [...remotePlayers.values(), ...guards.values(), ...ghostPlayers.values()]) {
      const [sx, sy] = w2s(remote.x, remote.y);
      if (onScreen(sx, sy, 160)) { shadow(g, remote.x, remote.y, 30, 12, .28); list.push({ d: remote.sparkTravel ? Infinity : remote.x + remote.y + .001, remote, sx, sy }); }
    }
    for (const e of effects) if (meleeHeight(e) != null && e.t >= 0) {
      const origin = fxOrigin(e), [sx, sy] = w2s(origin.x, origin.y); if (!onScreen(sx, sy, 450)) continue;
      list.push({ d: origin.x + origin.y - .002, fx: e, back: true }, { d: origin.x + origin.y + .002, fx: e, back: false });
    }
    for (const e of effects) if (e.kind === 'forgeOrb') { const a = actorById(e.actor), phase = reducedMotion() ? .8 : e.t * 3, dx = Math.cos(phase) * .8, dy = Math.sin(phase) * .8; if (!a || a.dead || !a.signatureWeapon || dx + dy >= 0) continue; const [sx, sy] = w2s(a.x + dx, a.y + dy, 75); if (onScreen(sx, sy, 60)) list.push({ d: a.x + a.y + dx + dy, orb: e, phase, sx, sy }); }
    for (const arch of zdef.exitArches || []) { const [sx,sy]=w2s(arch.x,arch.y); if(onScreen(sx,sy,480))list.push({d:arch.x+arch.y,arch,sx,sy}); }
    for (const b of zdef.bridges || []) { const [sx, sy] = w2s(b.x0, b.y0); for (const rail of bridgeOf(b).rails) if (sx + rail.x < VW && sx + rail.x + rail.w > 0 && sy + rail.y < VH && sy + rail.y + rail.h > 0) list.push({ d: rail.d, rail, sx, sy }); }
    if (window.EmptySeat) list.push(...EmptySeat.ringItems(w2s, onScreen));      // the Empty Seat's standing-stone rings (emptyseat.js)
    for (const R of map.vregs || []) {
      for (const o of vaultSeason(R)) { const [sx, sy] = w2s(o.x, o.y); if (onScreen(sx, sy, Math.max(220, City.art[o.kind]?.box?.[3] || 0))) list.push({ d: o.x + o.y + (City.art[o.kind]?.depthOffset || 0), o, sx, sy }); }
      for (const n of City.npcsOf(R.to)) { if (n.art === 'spirit_guide' && !hero.dead) continue; const gx = n.x - R.shift[0], gy = n.y - R.shift[1]; if (!inRegion(R, gx, gy)) continue; const [sx, sy] = w2s(gx, gy); if (onScreen(sx, sy, 150)) list.push({ d: gx + gy, npc: { ...n, x: gx, y: gy }, sx, sy, ghostNpc: true }); }
    }
    lastGhostDrawn = 0; for (const it of list) if (it.o && it.o.ghostSet) lastGhostDrawn++;
    list.sort((a, b) => a.d - b.d);
    const [hsx, hsy] = w2s(hero.x, hero.y), hd = hero.x + hero.y, plates = [];
    for (const it of list) {
      if (it.arch) { ExitPaths.arch(g,it.arch,w2s); continue; }
      if (it.rail) { const r = it.rail; g.drawImage(r.c, it.sx + r.x, it.sy + r.y, r.w, r.h); continue; }
      if (it.stone) { EmptySeat.drawStone(g, it); continue; }
      if (it.fx) { drawMeleeFx(g, it.fx, it.back); continue; }
      if (it.vein) { Blacksmithing.drawVein(g, it.vein, it.sx, it.sy); continue; }
      if (it.orb) { Plates.orb(g, it.sx, it.sy, it.phase / 3, Math.min(1, (it.orb.life - it.orb.t) * 3)); continue; }
      if (it.patch) { Alchemy.drawPatch(g, it.patch, it.sx, it.sy); continue; }
      if (it.o) {
        const o = it.o;
        if (it.grown) {
          const [kind, size] = it.grown, calm = reducedMotion() || !!window.Prefs?.lowGraphics;
          if (kind === 'wild') { const p = Wilds.get(it.grown[2], plantV(o)), z = plantSize(o), over = p.tall && it.d > hd && hsx > it.sx + (p.x + p.w * .22) * z && hsx < it.sx + (p.x + p.w * .78) * z && hsy > it.sy + (p.y + 10) * z && hsy - 110 < it.sy - 20; Wilds.draw(g, it.grown[2], plantV(o), o, it.sx, it.sy, t, { size: z, fade: over ? .45 : 1, still: calm || window.Landscape?.tier > 2 }); if (o.kind === 'ew_vent') City.animateObject(g, o, it.sx, it.sy, t); continue; }
          if (kind === 'shorestone') Landscape.drawShoreStone(g, o, it.sx, it.sy, size || {}, calm ? 0 : t); else
          if (kind === 'stone') Flora.drawStone(g, size, plantV(o) + (o.v || 0) % 2 * 4, it.sx, it.sy + 3, o.kind !== 'cairn_pebble' && (!it.grown[2] || it.grown[2].id === 'v') && !(map.gk && [1, 2, 6].includes(map.gk[(o.y | 0) * MAP + (o.x | 0)])), it.grown[2]?.pal ? it.grown[2] : o.kind === 'cairn_pebble' || it.grown[2] === 'ash');
          else Flora.drawSprig(g, kind, kind === 'reeds' ? o.v : Math.floor(hash2(o.x * 5 | 0, o.y * 3 | 0, 7) * 12), o, it.sx, it.sy, t, calm, o.flip ?? hash2(o.x * 2 | 0, o.y * 7 | 0, 5) < .5); continue;
        }
        if (it.plant) {
          const f = Flora.plant(it.plant, plantV(o)), z = plantSize(o), b = f.box, tall = !f.S.bush, over = tall && it.d > hd && hsx > it.sx + b[0] * z && hsx < it.sx + b[2] * z && hsy > it.sy + b[1] * z && hsy - 110 < it.sy + b[3] * z - 20;
          Flora.draw(g, it.plant, plantV(o), o, it.sx, it.sy, t, { size: z, fade: over ? .45 : 1, still: reducedMotion() || !!window.Prefs?.lowGraphics || window.Landscape?.tier > 2, whole: window.Landscape?.tier > 0 }); continue;
        }
        const oset = o.ghostSet || set;
        if (!oset[o.kind]) {
          const cover=['house','chapel','gate','tent','tower','rampart','meetingstone','grandfountain','vaultwall','pillar','cathedralwall','cathedralcolumn','tree','pine','elderash','ribcage','gallows','skypine','prism','column','spirelight','pylon','hallgate','wardstone','windcairn','nacrehouse','nacrecathedral','nacrepalace','nacrearchive','nacreinn','nacrefountain','reefwall','tidebell','sunkencolumn','shiprib','coral','vent','clockwall','blackspire','hourpillar','stillpoint','epoch_crown'].includes(o.kind) && it.d>hd && Math.abs(it.sx-hsx)<150 && hsy>it.sy-300 && hsy<it.sy+65;
          const box=City.art[o.kind]?.box;
          const palmCover=City.art[o.kind]?.occludes && it.d>hd && hsx>it.sx-box[2] && hsx<it.sx+box[0]-box[2] && hsy>it.sy-box[3] && hsy-90<it.sy+box[1]-box[3];
          City.drawObject(g,o,it.sx,it.sy,cover || palmCover ? .5 : 1);
          City.animateObject(g,o,it.sx,it.sy,t);
          if(o.kind==='fountain') { for(let i=0;i<7;i++){const phase=(t*.7+i*.17)%1;g.globalAlpha=Math.sin(phase*Math.PI)*.7;g.fillStyle='#e0ffff';g.beginPath();g.ellipse(it.sx+Math.sin(i*4)*45,it.sy-9-phase*24,2,3,0,0,Math.PI*2);g.fill();}g.globalAlpha=1;}
          continue;
        }
        const spr = oset[o.kind][o.v % 4];
        // trees in front of the hero fade so he never disappears behind a canopy
        const cover = ['tree', 'pine'].includes(o.kind) && it.d > hd && hsx > it.sx - spr.ax && hsx < it.sx + spr.w - spr.ax && hsy > it.sy - spr.ay && hsy - 110 < it.sy + spr.h - spr.ay;
        if (cover) g.globalAlpha = .45;
        g.drawImage(spr.c, it.sx - spr.ax, it.sy - spr.ay + (o.kind === 'rock' ? 4 : 0), spr.w, spr.h); g.globalAlpha = 1;
      } else if (it.portal) { drawPortal(g, it.portal, it.sx, it.sy, t);
      } else if (it.npc) { const ghostNpc = !!(hero.dead && hero.ghost), near = !it.ghostNpc && (!hero.dead || (ghostNpc && it.npc.art === 'spirit_guide')) && Math.hypot(hero.x-it.npc.x,hero.y-it.npc.y)<2.8; City.drawNpc(g,it.npc,it.sx,it.sy,t,near,false,true); plates.push({npc:it.npc,sx:it.sx,sy:it.sy,near});
      } else if (it.cross) { window.RaidKey?.draw(g,it.cross,it.sx,it.sy);
      } else if (it.chest) { drawChest(g,it.chest,it.sx,it.sy);
      } else if (it.sign) { drawSign(g,it.sign,it.sx,it.sy,Math.hypot(hero.x-it.sign.x,hero.y-it.sign.y)<2.8);
      } else if (it.s) {
        const s = it.s, src = enemySource(s); g.save(); g.translate(it.sx, it.sy); if (s.kind === 'gmi_dummy') GMIsland.dummy(g, s, t); else if (window.Figures3D?.foe(g, s, t, ART_FROM.get(s.kind) || s.kind)) {} else if (src) drawSlimeSprite(g, s, t); else drawSlime(g, s, t); g.restore();
        if (!s.dead && (s.hp < s.maxHp || hero.target === s || Math.hypot(hero.x - s.x, hero.y - s.y) < 7)) {
          const tall = tallOf(s), barY = s.kind === 'gmi_dummy' ? -145 : tall ? -tall[1] * s.d.scale - 6 : src ? -(s.d.top ?? (s.kind === 'big' ? 36 : s.kind === 'beetle' ? 40 : 28)) * SLIME_K * s.d.scale : -62 * s.d.scale - s.hop * 16;
          plates.push({ s, sx: it.sx, sy: it.sy, barY });
        }
      } else if (it.drop) {
        const d = it.drop, item = WORLD_ITEMS.find(i => i.id === d.item);
        drawLootPillar(g, d, item, it.sx, it.sy, t);
        g.save(); g.translate(it.sx + (d.item ? 12 : -8), it.sy); Loot.draw(g, d, item, item?.kind === 'bag' ? bagColor(item) : null, reducedMotion() ? 0 : t); g.restore();
        if (d.gear && hero && Math.hypot(hero.x-d.x, hero.y-d.y) < 8) plates.push({ drop: d, item, sx: it.sx, sy: it.sy });
      } else if (it.remote) {
        const remote = it.remote; g.save(); g.translate(it.sx, it.sy);
        drawMageWardShell(g, remote, t, true); drawPriestBuffShell(g, remote, t, true); drawHunterBuffShell(g, remote, t, true);
        if (!remote.sparkTravel && !remote.dead) window.Rebirth?.drawAura(g, remote.reborn?.tier, remote.mounted ? 1.25 : 1);
        if (remote.sparkTravel) Spark.draw(g,remote,t);
        else if (remote.sprite) { const seated = seatedInArt(remote, remote.sprite); if(!seated)drawMount(g,remote); if(remote.mounted&&!seated)g.translate(0,-23); remote.sprite.draw(g, remote, t); if(remote.mounted&&!seated)g.translate(0,23); }
        else Plates.shade(g);
        drawMageWardShell(g, remote, t); drawPriestBuffShell(g, remote, t); drawHunterBuffShell(g, remote, t); drawLeadShoes(g, remote, t); drawPlayerStun(g, remote, t);
        g.restore();
        plates.push({ remote, sx: it.sx, sy: it.sy });
      } else if (it.body) {
        const body = it.body; g.save(); g.translate(it.sx, it.sy);
        if (isModular() && body.sprite) body.sprite.draw(g, body, t);
        else if (body.id === Online.id && warSpr) drawWarriorSprite(g, body, t);
        else if (body.id === Online.id && heroSpr) drawHeroSprite(g, body, t);
        else Plates.shade(g, true);
        g.restore();
        if (body.id === Online.id) plates.push({ body, sx: it.sx, sy: it.sy });
      } else if (it.hero) { if (!window.Cutscene?.alone) { g.save(); g.translate(it.sx, it.sy); paintHeroBody(g, t); g.restore(); } }
    }
    drawCloudShade(g, t);
    // Light is applied after the world and before UI plates, attacks, loot labels and other combat feedback.
    const nightFocus = { hero: [hsx, hsy], target: hero.target && !hero.target.dead ? w2s(hero.target.x, hero.target.y) : null };
    const across = map.ghosts?.length ? (map.ghostLights?.of === map.ghosts && map.ghostLights.n === map.ghosts.length ? map.ghostLights : (map.ghostLights = Object.assign(map.ghosts.filter(burns), { of: map.ghosts, n: map.ghosts.length }))) : null;      // lamps beyond the border shine too
    const own = map.vlights?.length ? nightLights.filter(o => !ownHidden(o)).concat(map.vlights) : nightLights;
    const bossLamps = window.Figures3D?.on && window.Bosses3D?.lights() || []; window.DayNight?.draw(g, VW, VH, bossLamps.concat(across?.length ? own.concat(across) : own, window.Seasonal?.lights(zone) || []), w2s, nightFocus, wardBands().concat(enchantFields.filter(f => f.radius > 1).map(f => { const [x, y] = w2s(f.x, f.y); return { x, y, rx: f.radius * TW / Math.SQRT2, ry: f.radius * TH / Math.SQRT2, f: 1, c: f.enchant === 'heartwood_grove' ? [120, 214, 110] : f.enchant === 'moonstep' ? [168, 146, 240] : [120, 178, 255] }; }).filter(b => b.x > -b.rx && b.x < VW + b.rx && b.y > -b.ry && b.y < VH + b.ry)));
    { const n = (window.DayNight?.nightMix || 0) * (window.DayNight?.outdoorBlend ?? 1); if (n > .05) window.EmberwakeArt?.nightShine(g, VW, VH, zdef, ...camS(), n); }
    window.Wilds?.night(g);
    spreadNames(g, plates);
    for (const p of plates) {
      if (p.npc) { City.drawNpcPlate(g, p.npc, p.sx, p.sy, p.near); continue; }
      if (p.s) {
        const s = p.s; g.save(); g.translate(p.sx, p.sy);
        if (s.hp < s.maxHp) { const w = 52 * s.d.scale ** .7; Plates.bar(g, s, -w / 2, p.barY - 1, w, 5.5, s.hp / s.maxHp, s.d.elite || s.d.boss ? 'elite' : 'foe'); }
        if (hero.target === s || Math.hypot(hero.x - s.x, hero.y - s.y) < 7) {
          const label = foeLabel(s), y = p.barY - 8 - (s.nameUp || 0);
          g.font = '16px "Jua", sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = OL; g.fillStyle = levelColor(s.level);
          g.strokeText(label, 0, y); g.fillText(label, 0, y);
        }
        g.restore(); continue;
      }
      if (p.drop) {
        const d = p.drop, gear = d.gear, a = Object.fromEntries(Object.keys(gear.bonusStats || {}).map(k => [k, (gear.bonusStats?.[k] || 0) + (gear.rolledStats?.[k] || 0)]));
        const label = `${gear.rarity === 'epic' ? 'Epic · ' : ''}${p.item?.name || 'Gear'} · ${gear.attack} ATK · ${gear.defense} DEF · ${a.stamina || 0} STA · ${a.accuracy || 0} ACC · ${a.dexterity || 0} DEX`;
        Plates.label(g, label, p.sx + 12, p.sy - d.z - 24, 13, gear.rarity === 'epic' ? '#cf94ff' : '#ffc27a'); continue;
      }
      if (p.remote) {
        const remote = p.remote; g.save(); g.translate(p.sx, p.sy);
        g.font = '18px "Jua", sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#151c35'; g.fillStyle = remote.pvpFlag || remote.gauntlet ? '#ff9b9b' : remote.guard ? '#9fd8ff' : remote.escort ? '#ffd24a' : window.Social?.isPartyMember(remote.id) ? '#9dffb2' : window.Rebirth?.color(remote.reborn?.tier || 0) || '#fff4ca';
        const nameText = (remote.gauntlet ? remote.look.name + ' · Opponent' : remote.escort ? remote.look.name + ' · Escort' : remote.guard ? `${remote.look.name} · Lv ${remote.level ?? ''}` : (window.Achievements?.displayName(remote) || remote.look.name) + (remote.pvpFlag ? ' · PvP' : '')) + (remote.dead && remote.ghost ? ' · Ghost' : '');
        g.strokeText(nameText, 0, -128); g.fillText(nameText, 0, -128);
        if (remote.reborn?.tier) { const label = window.Rebirth.title(remote.reborn.tier); g.font = '13px "Jua", sans-serif'; g.fillStyle = window.Rebirth.color(remote.reborn.tier); g.lineWidth = 3; g.strokeText(label, 0, -144); g.fillText(label, 0, -144); }
        Plates.bar(g, remote, -26, -117, 52, 5.5, remote.hp / remote.maxHp, remote.escort ? 'escort' : remote.guard ? 'guard' : 'friend');
        g.restore(); continue;
      }
      if (p.body) {
        Plates.wisps(g, p.sx, p.sy, t); Plates.label(g, 'Your Corpse', p.sx, p.sy - 56, 15, '#d8f0ff');
      }
    }
    // Keep the soak readout legible even when another actor stands in front of the warded fighter.
    for (const who of [hero, ...remotePlayers.values()]) {
      if (who.dead || (!(who.absorb > 0) && !(who.emberWard > 0))) continue;
      const [sx, sy] = w2s(who.x, who.y); if (!onScreen(sx, sy, 160)) continue;
      g.save(); g.translate(sx, sy);
      if(who.absorb>0&&who.look?.class==='mage')drawMageWardSoak(g, who);
      if(who.emberWard>0)drawEmberWardSoak(g,who);
      g.restore();
    }
    // speech bubbles go over everything, so a tree or a roof never hides what somebody said
    bubblesLast = bubblesDrawn; bubblesDrawn = 0;
    if (bubbles.size) {
      const now = performance.now();
      for (const [id, b] of bubbles) {
        if (b.until <= now) { bubbles.delete(id); continue; }
        if (String(id).startsWith('npc:')) {      // a townsperson speaking (the dock's skipper greeting a new arrival)
          const n = City.npcs.find(n => n.id === id.slice(4)); if (!n) continue;
          const [bx, by] = w2s(n.x, n.y); if (bx > -200 && bx < VW + 200 && by > -50 && by < VH + 250) drawBubble(g, b, bx, by - City.nameplateTop(n) - 18, (b.until - now) / 1000);
          continue;
        }
        const who = actorById(id); if (!who || who.dead) continue;
        const [bx, by] = w2s(who.x, who.y); if (bx > -200 && bx < VW + 200 && by > -50 && by < VH + 250) drawBubble(g, b, bx, by - (who === hero ? 138 : 152), (b.until - now) / 1000);
      }
    }
    window.Weather?.draw(g, VW, VH, t, { x: cx, y: cy });
    window.EmptySeat?.drawVision(g, w2s, VW, VH);
    window.Seasonal?.glow(g,zone,w2s);
    for (const R of map.vregs || []) window.Seasonal?.glow(g,R.to,(x,y,z)=>w2s(x-R.shift[0],y-R.shift[1],z));
    for (const e of effects) if (e.kind === 'slash' || e.kind === 'dualSlash') continue; else if (e.kind === 'shadow' && mageSpr && isAssassin()) {
      const [sx, sy] = w2s(e.x, e.y), [ax, ay] = mageSpr.meta.anchor;
      g.save(); g.globalAlpha = Math.max(0, .35 * (1 - e.t / .32)); g.imageSmoothingEnabled = false;
      const ghost = mageSpr.frame('walk', e.dir, e.frame);
      g.translate(sx, sy); g.scale(1.3, 1.3); g.scale(...(ghost._scale || mageSpr.bodyScale));
      g.drawImage(ghost, -ax, -ay); g.restore();
    } else if (e.kind === 'chestOpen') {
      if (!chestSrc) continue;
      const [sx, sy] = w2s(e.x, e.y), fade = Math.min(1, (e.life - e.t) / .4);   // the lid swings back, the pile shimmers, then it is gone
      g.save(); g.globalAlpha = fade; g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(sx, sy, 27 * CHEST_SCALE, 9 * CHEST_SCALE, 0, 0, 6.283); g.fill();
      if (e.t < .5) drawChestFrame(g, 1, Math.min(5, Math.floor(e.t * 12)), sx, sy); else drawChestFrame(g, 2, Math.floor((e.t - .5) * 4) % 2, sx, sy);
      g.restore();
    } else if (e.kind === 'forgeOrb') {
      const actor = actorById(e.actor);
      if (!actor || actor.dead || !actor.signatureWeapon) continue;
      const phase = reducedMotion() ? .8 : e.t * 3;
      const [sx, sy] = w2s(actor.x + Math.cos(phase) * .8, actor.y + Math.sin(phase) * .8, 75);
      if (Math.cos(phase) + Math.sin(phase) >= 0) Plates.orb(g, sx, sy, phase / 3, Math.min(1, (e.life - e.t) * 3));      // (behind its bearer it is drawn with the bodies)
    } else if (e.kind === 'ring') Craft.soft(g, () => {
      if (e.t < 0) return;
      const p = e.still ? .25 : e.t / (e.life ?? .9), [sx, sy] = w2s(e.x, e.y), m = e.grow || 1;
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - p; g.strokeStyle = e.col || '#ffe066'; g.lineWidth = 6 * (1 - p) + 1; g.beginPath(); g.ellipse(sx, sy, 30 + p * 120 * m, 14 + p * 56 * m, 0, 0, 6.283); g.stroke(); g.restore();
    }, true);
    for (const e of effects) if (e.kind === 'luPillar' || e.kind === 'luRays' || e.kind === 'rbPillar') drawLevelFx(g, e); else if (e.kind.startsWith('sk') && meleeHeight(e) == null) Craft.soft(g, () => drawSkillFx(g, e), true);
    Craft.soft(g, () => {
    for (const b of bolts) {
      const [sx, sy] = w2s(b.x, b.y, 42), [tx, ty] = w2s(b.x - b.fx * .45, b.y - b.fy * .45, 42), [ux, uy] = projDir(b.fx, b.fy);
      const w = b.size || 9;
      if (['powershot', 'multishot', 'piercingarrow', 'explosivearrow'].includes(b.skill)) {
        const power = b.skill === 'powershot', pierce = b.skill === 'piercingarrow', explosive = b.skill === 'explosivearrow';
        const color = explosive ? '#ff8a3a' : pierce ? '#8cf0bb' : power ? '#ffd27a' : '#e8c27a';
        g.save(); g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
        g.strokeStyle = color; g.globalAlpha = explosive ? .75 : .5; g.lineWidth = power ? 15 : pierce ? 12 : 9;
        g.beginPath(); g.moveTo(tx - ux * (power ? 62 : 34), ty - uy * (power ? 62 : 34)); g.lineTo(sx, sy); g.stroke();
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        drawHunterArrow(g, sx, sy, ux, uy, power ? 1.35 : explosive ? 1.15 : pierce ? 1.05 : .85, color);
        if (explosive) { g.fillStyle = '#fff2bd'; g.beginPath(); g.arc(sx - ux * 27, sy - uy * 27, 5, 0, 6.283); g.fill(); }
        g.restore(); continue;
      }
      if (b.skill === 'throwingknives' || b.skill === 'knifering') {
        g.save(); g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
        g.strokeStyle = b.skill === 'knifering' ? '#d89cff' : '#c9d5e5'; g.globalAlpha = .65; g.lineWidth = 8;
        g.beginPath(); g.moveTo(tx - ux * 30, ty - uy * 30); g.lineTo(sx, sy); g.stroke();
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        drawAssassinKnife(g, sx, sy, ux, uy, .85, b.skill === 'knifering' ? '#f3d8ff' : '#dfe6ee');
        g.restore(); continue;
      }
      if (b.skill === 'twinbolt' || b.skill === 'barrage' || b.skill === 'fireball') {
        g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
        if (b.skill === 'fireball') {
          const r = 17 + Math.sin(t * 24 + b.id) * 2, fire = g.createRadialGradient(sx, sy, 2, sx, sy, r * 2.8);
          fire.addColorStop(0, '#ffffff'); fire.addColorStop(.25, '#fff3c0'); fire.addColorStop(.55, '#ff6a1a'); fire.addColorStop(1, '#ff6a1a00');
          g.globalCompositeOperation = 'lighter'; g.fillStyle = fire; g.beginPath(); g.arc(sx, sy, r * 2.8, 0, 6.283); g.fill();
          g.strokeStyle = '#ff8a3a'; g.globalAlpha = .7; g.lineWidth = 25; g.beginPath(); g.moveTo(tx - ux * 18, ty - uy * 18); g.lineTo(sx, sy); g.stroke();
          g.fillStyle = '#fff8d9'; g.globalAlpha = 1; g.beginPath(); g.arc(sx, sy, r * .65, 0, 6.283); g.fill();
        } else {
          const cyan = b.skill === 'barrage', col = cyan ? '#46c8ff' : '#a57bff';
          g.strokeStyle = col; g.globalCompositeOperation = 'lighter'; g.globalAlpha = .5; g.lineWidth = cyan ? 16 : 21;
          g.beginPath(); g.moveTo(tx, ty); g.lineTo(sx, sy); g.stroke();
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#ffffff'; g.strokeStyle = col; g.lineWidth = 3;
          g.beginPath(); g.moveTo(sx + ux * 19, sy + uy * 19); g.lineTo(sx - uy * 7, sy + ux * 7);
          g.lineTo(sx - ux * 18, sy - uy * 18); g.lineTo(sx + uy * 7, sy - ux * 7); g.closePath(); g.fill(); g.stroke();
        }
        g.restore(); continue;
      }
      g.save(); g.strokeStyle = b.col; g.lineWidth = w; g.lineCap = 'round'; g.globalAlpha = .65;
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(sx, sy); g.stroke();
      if (w >= 14) { g.globalAlpha = .35; g.fillStyle = b.col; g.beginPath(); g.arc(sx, sy, w * 1.2, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1; g.fillStyle = '#f3fcff'; g.beginPath(); g.arc(sx, sy, Math.max(3, w * .55), 0, Math.PI * 2); g.fill(); g.restore();
    }
    for (const b of ebolts) {                                          // missiles of ranged enemies: an arrow is a thin shaft, a spell a glowing orb with a tail
      const [sx, sy] = w2s(b.x, b.y, 38), [tx, ty] = w2s(b.x - b.fx * (b.kind === 'archer' ? .9 : .55), b.y - b.fy * (b.kind === 'archer' ? .9 : .55), 38);
      g.save(); g.lineCap = 'round';
      if (b.kind === 'archer') { g.strokeStyle = '#2a2018'; g.lineWidth = 5; g.beginPath(); g.moveTo(tx, ty); g.lineTo(sx, sy); g.stroke(); g.strokeStyle = b.color; g.lineWidth = 2.6; g.stroke(); g.fillStyle = '#e8e8f0'; g.beginPath(); g.arc(sx, sy, 3.2, 0, 6.283); g.fill(); }
      else {
        const R = 8 + b.size * 6;
        g.globalCompositeOperation = 'lighter'; g.strokeStyle = b.color; g.globalAlpha = .55; g.lineWidth = R * 1.1; g.beginPath(); g.moveTo(tx, ty); g.lineTo(sx, sy); g.stroke();
        const gr = g.createRadialGradient(sx, sy, 1, sx, sy, R * 2); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.3, b.color); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = .95; g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, R * 2, 0, 6.283); g.fill();
      }
      g.restore();
    }
    }, true);
    for (const p of parts) { const [sx, sy] = w2s(p.x, p.y, p.z); g.globalAlpha = 1 - p.t / p.life; g.fillStyle = p.col; g.beginPath(); g.arc(sx, sy, p.size, 0, 6.283); g.fill(); } g.globalAlpha = 1;
    { const reduced = reducedMotion();                                   // numbers: pop, eased climb with a sideways arc, hold, late fade (DamageNumbers.pose)
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
      for (const f of floaters) {
        if (!numberAnchorVisible(f.x, f.y)) continue;
        const p = DamageNumbers.pose(f, reduced); if (!p.visible) continue;
        const [sx, sy] = w2s(f.x, f.y, f.head + p.dz), size = Math.round(DamageNumbers.KINDS[f.kind].size * p.scale);
        g.globalAlpha = p.alpha; g.font = `${size}px "Lilita One", "Jua", Impact, sans-serif`; g.lineWidth = Math.max(3, size / 5); g.strokeStyle = 'rgba(20,10,30,.9)';
        const ty = Math.max(size + 4, sy);                              // a giant's head can be above the screen: keep its number readable
        g.strokeText(f.text, sx + p.dx, ty); g.fillStyle = f.color; g.fillText(f.text, sx + p.dx, ty);
      } g.globalAlpha = 1; }
    if (zdef.theme === 'frost') Craft.soft(g, () => drawSnowfall(g, t));
    if (zdef.theme === 'fen') Craft.soft(g, () => drawFireflies(g, t));
    if (zdef.theme === 'wyrd') Craft.soft(g, () => drawWyrdWeather(g, t));
    if (zdef.theme === 'sky') Craft.soft(g, () => drawSkyWeather(g, t));
    if (zdef.theme === 'deep' || zdef.theme === 'nacre') { window.Depths?.sealight(g, [176, 240, 244], VW, VH, t, ...deepCam()); Craft.soft(g, () => drawDeepWeather(g, t)); }
    if (zdef.theme === 'city') drawBlossom(g, t);
    if (zdef.theme === 'skybridge') SkybridgeArt.weather(g,t,VW,VH);
    if (zdef.theme === 'eye_below') EyeBelowArt.weather(g,t,VW,VH);
    if (zdef.theme === 'elder_hollow') ElderHollowArt.weather(g,t,VW,VH);
    if (zdef.theme === 'thousandfold') PavilionArt.weather(g,t,VW,VH);
    if (zdef.theme === 'rain_crown') RainCrownArt.weather(g,t,VW,VH);
    if (zdef.theme === 'seed_vault') SeedVaultArt.weather(g,t,VW,VH);
    if (zdef.theme === 'sunken_astrolabe') SunkenArt.weather(g,t,VW,VH);
    if (zdef.theme === 'thunderheart_gate') ThunderArt.weather(g,t,VW,VH);
    if (SeasonDungeonArt.isTheme(zdef.theme)) SeasonDungeonArt.weather(g,zdef.theme,t,VW,VH);
    if (CathedralArt.isTheme(zdef.theme)) CathedralArt.weather(g,zdef.theme,t,VW,VH,...camS());
    if (zdef.theme === 'chained_forge' || zdef.theme === 'blackhour' || zdef.theme === 'longship' || zdef.theme === 'skybridge' || zdef.theme === 'nornroot' || zdef.theme === 'vault' || zdef.theme === 'eye_below' || zdef.theme === 'elder_hollow' || zdef.theme === 'thousandfold' || zdef.theme === 'rain_crown' || zdef.theme === 'seed_vault' || zdef.theme === 'sunken_astrolabe' || zdef.theme === 'thunderheart_gate' || SeasonDungeonArt.isTheme(zdef.theme) || CathedralArt.isTheme(zdef.theme)) { drawDarkness(g, t); drawBossBar(g); }
    if (zdef.theme === 'moonwell') drawBossBar(g);
    window.NewYear?.drawFireworks(g,zone,hero,t,VW,VH,reducedMotion());
    drawFishing(g);
    window.Blacksmithing?.drawMiners(g, w2s, VW, VH, reducedMotion() || !!window.Prefs?.lowGraphics);
    window.BossMech?.drawForeground(g, t, bossMechView());
    window.BossMech?.drawHud(g, VW, VH, t, bossMechView());
    window.Halloween?.drawLabel(g,zone,w2s);
    window.Christmas?.drawLabel(g,zone,w2s);
    window.Easter?.drawLabel(g,zone,w2s);
    window.Valentines?.drawLabel(g,zone,w2s);
    window.NewYear?.drawLabel(g,zone,w2s);
    window.Solstice?.drawLabel(g,zone,w2s);
    window.ExitPaths?.labels(g,zdef,ZONES,w2s,hero,zoom);
    window.ZoneJourney?.draw(g, VW, VH, reducedMotion());
    if (ghostMode) drawGhostFog(g, t);
    g.restore();
    if (ghostMode) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.filter = 'grayscale(100%) contrast(1.06) brightness(0.88)';
      ctx.drawImage(ghostCv, 0, 0);
      ctx.restore();
      ctx.setTransform(k, 0, 0, k, 0, 0);
    }
    drawCorpseArrow(ctx);
    drawQuestArrow(ctx);
    drawMini();
    window.WorldFeedback?.draw({ canvas: cv, hero, project: w2s, width: VW, height: VH, drops, blocked: paused || pointer.down || hero.dead || !!hero.sparkTravel });
    // A crossing cutscene (client/cutscene.js) covers the whole canvas, HUD pieces drawn above included, and paints the hero itself.
    if (window.Cutscene?.active) { const [csx, csy] = w2s(hero.x, hero.y); window.Cutscene.draw(ctx, VW, VH, t, paintHeroBody, csx, csy, hero, reducedMotion()); }
  }
  // What the boss-mechanics drawing needs from the field: the projection, the room a point is in, and where a character or boss stands.
  const bossMechView = () => ({
    w2s,
    roomAt: (x, y) => (zdef.rooms || []).find(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1) || null,
    pos: id => id === Online.id ? hero : remotePlayers.get(id) || null,
    boss: id => slimes.find(s => s.id === id) || null,
  });
  // ---------- the Undervault's darkness and its boss bar ----------
  // The vault has no sky: a dark veil covers the screen and every light cuts a pool out of it (the hero, torches, braziers, the
  // stairs and the exit, missiles in flight).
  let darkCv = null, darkG = null;
  function drawDarkness(g, t) {
    if (!darkCv) { darkCv = document.createElement('canvas'); darkG = darkCv.getContext('2d'); }
    if (darkCv.width !== VW || darkCv.height !== Math.round(VH)) { darkCv.width = VW; darkCv.height = Math.round(VH); }
    const d = darkG; d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, VW, VH); d.fillStyle = zdef.theme === 'chained_forge' ? 'rgba(28,9,15,.15)' : zdef.theme === 'blackhour' ? 'rgba(18,11,30,.24)' : zdef.theme === 'longship' ? 'rgba(5,25,30,.24)' : zdef.theme === 'skybridge' ? 'rgba(9,16,34,.36)' : zdef.theme === 'nornroot' ? 'rgba(9,22,18,.26)' : zdef.theme === 'eye_below' ? 'rgba(2,15,28,.65)' : zdef.theme === 'elder_hollow' ? 'rgba(12,24,12,.30)' : zdef.theme === 'thousandfold' ? 'rgba(24,11,31,.32)' : zdef.theme === 'rain_crown' ? 'rgba(4,28,26,.49)' : zdef.theme === 'seed_vault' ? 'rgba(19,28,8,.34)' : zdef.theme === 'sunken_astrolabe' ? 'rgba(8,24,32,.49)' : zdef.theme === 'thunderheart_gate' ? 'rgba(7,19,38,.50)' : zdef.theme === 'blooming_labyrinth' ? 'rgba(14,27,17,.29)' : zdef.theme === 'solar_crucible' ? 'rgba(39,17,9,.43)' : zdef.theme === 'cathedral_left' ? 'rgba(4,24,29,.49)' : zdef.theme === 'cathedral_right' ? 'rgba(24,9,24,.51)' : zdef.theme === 'cathedral_main' ? 'rgba(8,10,30,.54)' : CathedralArt.isTheme(zdef.theme) ? 'rgba(3,9,24,.56)' : zdef.theme === 'vault' ? 'rgba(7,12,20,.63)' : 'rgba(3,4,10,.84)'; d.fillRect(0, 0, VW, VH);
    d.globalCompositeOperation = 'destination-out';
    const pool = (x, y, r, a) => {
      if (x < -r * 1.1 || x > VW + r * 1.1 || y < -r || y > VH + r) return;
      // the light itself is flattened, so it has faded to nothing where it ends (a round one cut to an oval stopped dead above and below)
      const gr = d.createRadialGradient(0, 0, r * .05, 0, 0, r); for (const [at, k] of [[0, 1], [.2, .92], [.4, .7], [.6, .4], [.8, .13], [1, 0]]) gr.addColorStop(at, `rgba(0,0,0,${a * k})`);
      d.save(); d.translate(x, y); d.scale(1.1, .74); d.fillStyle = gr; d.beginPath(); d.arc(0, 0, r, 0, 6.283); d.fill(); d.restore();
    };
    const [hx, hy] = w2s(hero.x, hero.y); pool(hx, hy - 36, 540, .97);
    for (const o of objects) {
      if (o.kind !== 'null_lamp' && o.kind !== 'null_furnace' && o.kind !== 'keel_lamp' && o.kind !== 'brazier' && o.kind !== 'torch' && o.kind !== 'cathedrallamp' && o.kind !== 'eye_lamp' && o.kind !== 'eye_lens' && o.kind !== 'elder_lantern' && o.kind !== 'elder_crown' && o.kind !== 'elder_seed' && o.kind !== 'pavilion_lantern' && o.kind !== 'rain_brazier' && o.kind !== 'seed_lamp' && o.kind !== 'astro_lamp' && o.kind !== 'thunder_pylon' && o.kind !== 'amber_lantern' && o.kind !== 'solstice_lantern' && o.kind !== 'bloom_lamp' && o.kind !== 'bloom_altar' && o.kind !== 'solar_brazier' && o.kind !== 'solar_forge' && o.kind !== 'span_brazier' && o.kind !== 'span_prism' && o.kind !== 'span_arch') continue;
      const [sx, sy] = w2s(o.x, o.y), fl = .9 + .1 * Math.sin(t * 7 + o.x * 3);
      pool(sx, sy - 56, (o.kind === 'brazier' ? 320 : 230) * fl, .9);
    }
    for (const p of zdef.portals) { if (p.gmOnly && !hero?.gm || p.walk || p.seam || p.vault || p.after_clear && !instanceCleared) continue; const [sx, sy] = w2s(p.x, p.y); pool(sx, sy - 30, p.look === 'exit' ? 340 : 300, .95); }
    for (const s of slimes) { if (s.dead) continue; const [sx, sy] = w2s(s.x, s.y); pool(sx, sy - 40, s.d?.boss ? 330 : 170, s.d?.boss ? .92 : .8); }   // enemies are always seen, wherever they stand
    for (const b of ebolts) { const [sx, sy] = w2s(b.x, b.y, 38); pool(sx, sy, 120 + b.size * 60, .75); }
    for (const b of bolts) { const [sx, sy] = w2s(b.x, b.y, 42); pool(sx, sy, 110, .6); }
    for (const e of effects) if (e.kind === 'slam') { const [sx, sy] = w2s(e.x, e.y); pool(sx, sy, 200 + e.r * 40, .7 * (1 - e.t / e.life)); }
    g.drawImage(darkCv, 0, 0, VW, VH);
  }
  // A boss in sight shows its name and health across the top of the screen.
  function drawBossBar(g) {
    let boss = null, best = 1e9;
    for (const s of slimes) if (s.d?.boss && !s.dead) { const d = Math.hypot(s.x - hero.x, s.y - hero.y); if ((d < 16 || s.state === 'chase' || s.state === 'windup' || s.state === 'lunge') && d < best) { best = d; boss = s; } }
    if (!boss) return;
    const w = 520, x = (VW - w) / 2, y = 128, f = clamp(boss.hp / boss.maxHp, 0, 1);
    g.save(); g.textAlign = 'center'; g.font = '20px "Jua", sans-serif'; g.lineWidth = 4; g.strokeStyle = 'rgba(8,6,16,.95)'; g.fillStyle = '#ffe2a0';
    const label = `${boss.d.name} · Lv ${boss.level ?? '?'}`; g.strokeText(label, VW / 2, y); g.fillText(label, VW / 2, y);
    Plates.boss(g, boss, x, y + 9, w, 14, f);
    g.lineWidth = 3; g.strokeStyle = 'rgba(20,6,10,.85)'; g.fillStyle = '#fff4ca'; g.font = '13px "Jua", sans-serif'; { const n = `${Math.min(Math.ceil(boss.hp), Math.round(boss.maxHp)).toLocaleString('en')} / ${Math.round(boss.maxHp).toLocaleString('en')}`; g.strokeText(n, VW / 2, y + 20.5); g.fillText(n, VW / 2, y + 20.5); }
    g.restore();
  }
  // ---------- fog of war ----------
  // Every zone is FOG x FOG cells; the server (Character::explore) marks the cell the hero stands in and sends the masks
  // with each snapshot (bit row * FOG + column, one mask per zone). The minimap and the world map show only those cells.
  // `explored` is null when a server sends no masks, which means no fog; [] until the first snapshot means all fog.
  const FOG = 3, fogMasks = new Map();
  let explored = [];
  const fogCell = (zi, x, y) => { const f = v => Math.min(FOG - 1, Math.max(0, Math.floor(v / ZONES[zi].size * FOG))); return f(y) * FOG + f(x); };
  const seen = (zi, x, y) => !explored || (((explored[zi] || 0) >> fogCell(zi, x, y)) & 1) === 1;
  // Draws the fog of zone `zi` over the w x h area of g. Fog is drawn as mist: pale cloud with fractal noise for body, thinning to
  // wisps where it meets explored ground. The mask is built once per bit pattern (CLOUD pixels a side) and stretched with smoothing.
  const CLOUD = FOG * 64; let cloudNoise = null;
  function noiseField(seed) {
    const h = (ix, iy) => { let n = (ix * 374761393 + iy * 668265263 + seed * 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
    const sm = t => t * t * (3 - 2 * t), out = new Float32Array(CLOUD * CLOUD);
    for (let y = 0; y < CLOUD; y++) for (let x = 0; x < CLOUD; x++) {
      let v = 0, amp = .5, tot = 0;
      for (let o = 0, f = 6; o < 5; o++, f *= 2, amp *= .5) {
        const px = x / CLOUD * f, py = y / CLOUD * f, ix = Math.floor(px), iy = Math.floor(py), fx = sm(px - ix), fy = sm(py - iy);
        const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
        v += amp * (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy); tot += amp;
      }
      out[y * CLOUD + x] = v / tot;
    }
    return out;
  }
  function paintFog(g, w, h, zi) {
    if (!explored) return;
    const bits = explored[zi] || 0; let mask = fogMasks.get(bits);
    if (!mask) {
      if (!cloudNoise) cloudNoise = [noiseField(1), noiseField(7)];
      const [shape, body] = cloudNoise, N = CLOUD, cell = N / FOG, [c, mg] = canvasOf(N, N, 1), img = mg.createImageData(N, N);
      const fogged = (cx, cy) => (bits >> (Math.min(FOG - 1, Math.max(0, cy)) * FOG + Math.min(FOG - 1, Math.max(0, cx)))) & 1 ? 0 : 1;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const gx = x / cell - .5, gy = y / cell - .5, cx = Math.floor(gx), cy = Math.floor(gy), tx = gx - cx, ty = gy - cy;
        const a = fogged(cx, cy), b = fogged(cx + 1, cy), cc = fogged(cx, cy + 1), d = fogged(cx + 1, cy + 1);
        const cover = a + (b - a) * tx + (cc - a) * ty + (a - b - cc + d) * tx * ty;               // 1 deep in fog, 0 on explored ground
        const n = shape[y * N + x], t = Math.min(1, Math.max(0, (cover + (n - .5) * .9 - .3) / .4));
        const alpha = t * t * (3 - 2 * t), m = body[y * N + x], shade = .55 + m * .9;                // cloud body: lighter puffs, bluer hollows
        const i = (y * N + x) * 4;
        img.data[i] = Math.min(255, 150 + shade * 62); img.data[i + 1] = Math.min(255, 164 + shade * 56); img.data[i + 2] = Math.min(255, 186 + shade * 46);
        img.data[i + 3] = Math.round(alpha * (238 + m * 17));
      }
      mg.putImageData(img, 0, 0); mask = c; fogMasks.set(bits, mask);
    }
    g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(mask, 0, 0, w, h); g.restore();
  }
  // The colours of a zone's own kinds of ground (scree, marsh, blossom, ash …) on the maps, by the number in its groundSpans.
  const CITY_MINI = ['', '#6d6638', '#3b3230'];      // singed grass, scorched earth (burntfield.js)
  const groundPalette = theme => ({ city: CITY_MINI, emberwake: EMBERWAKE_MINI, ember: EMBER_MINI, frost: FROST_MINI, fen: FEN_MINI, wyrd: WYRD_MINI, astral: ASTRAL_MINI, orrery: ORRERY_MINI, prismwaste: PRISM_MINI, stormglass: STORM_MINI, sunward: SUNWARD_MINI, ribbonwild: RIBBON_MINI, tanglecrown: TANGLE_MINI, worldtree: VEYR_MINI, lapiserg: LAPIS_MINI, cairnspine: CAIRN_MINI, frostwake: FROSTWAKE_MINI })[theme] || MEADOW_MINI;
  function* miniLand() {      // stops every so often (yield): a neighbour's small map is painted a little at a time

    const U = miniUnits(), [c, g] = canvasOf(U, U, 4), k = U / MAP, ember = zdef.theme === 'ember', frost = zdef.theme === 'frost', fen = zdef.theme === 'fen', city = zdef.theme === 'city' || zdef.theme === 'asterion', vault = zdef.theme === 'chained_forge' || zdef.theme === 'blackhour' || zdef.theme === 'longship' || zdef.theme === 'skybridge' || zdef.theme === 'nornroot' || zdef.theme === 'vault' || zdef.theme === 'eye_below' || zdef.theme === 'elder_hollow' || zdef.theme === 'thousandfold' || zdef.theme === 'rain_crown' || zdef.theme === 'seed_vault' || zdef.theme === 'sunken_astrolabe' || zdef.theme === 'thunderheart_gate' || SeasonDungeonArt.isTheme(zdef.theme) || CathedralArt.isTheme(zdef.theme), wyrd = zdef.theme === 'wyrd', sky = zdef.theme === 'sky', astral = zdef.theme === 'astral', prism = zdef.theme === 'prismwaste', orrery = zdef.theme === 'orrery', moonspore = zdef.theme === 'moonspore', stormglass = zdef.theme === 'stormglass', sunward = zdef.theme === 'sunward', ribbonwild = zdef.theme === 'ribbonwild', tanglecrown = zdef.theme === 'tanglecrown', worldtree = zdef.theme === 'worldtree', heartwood = zdef.theme === 'heartwood', lapis = zdef.theme === 'lapiserg', frostwake = zdef.theme === 'frostwake', cairn = zdef.theme === 'cairnspine', yearwheel = zdef.theme === 'yearwheel', moonwell = zdef.theme === 'moonwell', deep = zdef.theme === 'deep' || zdef.theme === 'nacre';
    g.fillStyle = zdef.theme === 'emberwake' ? '#49414d' : zdef.theme === 'chained_forge' ? '#6b302b' : zdef.theme === 'blackhour' ? '#181522' : zdef.theme === 'longship' ? '#123b46' : zdef.theme === 'skybridge' ? '#19223b' : zdef.theme === 'nornroot' ? '#273c32' : moonwell ? '#153d58' : CathedralArt.isTheme(zdef.theme) ? '#080e20' : deep ? '#0b3550' : sky ? (bigSky() ? '#4f88dc' : '#1a1838') : worldtree ? '#2d8866' : heartwood ? '#795b41' : frostwake ? '#c9e4ee' : cairn ? '#656b71' : lapis ? '#d5ac6c' : tanglecrown ? '#287a5b' : ribbonwild ? '#e58fb4' : sunward ? '#5baa49' : stormglass ? '#263b51' : zdef.theme === 'elder_hollow' ? '#192b1f' : zdef.theme === 'thousandfold' ? '#40264d' : zdef.theme === 'rain_crown' ? '#1c5251' : zdef.theme === 'seed_vault' ? '#415532' : zdef.theme === 'sunken_astrolabe' ? '#244653' : zdef.theme === 'thunderheart_gate' ? '#263e62' : zdef.theme === 'blooming_labyrinth' ? '#274531' : zdef.theme === 'solar_crucible' ? '#65402d' : moonspore ? '#1c4244' : orrery ? '#37394e' : prism ? '#ad887e' : astral ? '#39776f' : vault ? '#07080e' : city ? '#6a9440' : wyrd ? '#6a5430' : fen ? '#2f4a2c' : frost ? '#dce8f2' : ember ? '#6b4a34' : '#6a9440'; g.fillRect(0, 0, U, U);   // the whole canvas: a shaped zone's is bigger than 144 units, and the strip the fill missed was black on the minimap
    if(zdef.gmOnly)for (let y = 0; (y & 7 || (yield), y < MAP); y++)for(let x=0;x<MAP;x++){g.fillStyle=GMIsland.ground(x,y,0,map.dirt[y*MAP+x],0);g.fillRect(x*k,y*k,k+.1,k+.1);}
    if (yearwheel) { const yc=zdef.yearCentre||[200,200], qx=yc[0]*k, qy=yc[1]*k; for(const [x,y,w,h,col] of [[0,0,qx,qy,'#d7edf5'],[qx,0,U-qx,qy,'#bd7951'],[0,qy,qx,U-qy,'#73bc77'],[qx,qy,U-qx,U-qy,'#dbb45a']]) {g.fillStyle=col;g.fillRect(x,y,w,h);} }
    if (ribbonwild && !map.gk) for (let y = 0; (y & 7 || (yield), y < MAP); y++)for(let x=0;x<MAP;x++){const hue=[344,44,177,272][Math.floor(((Math.atan2(y-67,x-72)+Math.PI*2+Math.PI/4)%(Math.PI*2))/(Math.PI/2))];g.fillStyle=`hsl(${hue},57%,68%)`;g.fillRect(x*k,y*k,k+.5,k+.5);}
    if (map.gk) for (let y = 0; (y & 7 || (yield), y < MAP); y++) for (let x = 0; x < MAP; x++) { const q = map.gk[y * MAP + x]; if (q) { g.fillStyle = groundPalette(zdef.theme)[q]; g.fillRect(x * k, y * k, k + .5, k + .5); } }
    if (sky || moonwell) { for (let y = 0; (y & 7 || (yield), y < MAP); y++) for (let x = 0; x < MAP; x++) if (map.floor[y * MAP + x]) { g.fillStyle = moonwell ? MoonwellArt.minimap(x,y,map.dirt[y*MAP+x],zdef) : map.dirt[y * MAP + x] ? '#f0c8f4' : '#8ad4b8'; g.fillRect(x * k, y * k, k + .5, k + .5); } }
    else for (let y = 0; (y & 7 || (yield), y < MAP); y++) for (let x = 0; x < MAP; x++) if (map.dirt[y * MAP + x]) { g.fillStyle = zdef.theme === 'emberwake' ? '#ae8a6e' : zdef.theme === 'chained_forge' ? '#bca69e' : zdef.theme === 'blackhour' ? '#82758d' : zdef.theme === 'longship' ? '#c5a475' : zdef.theme === 'skybridge' ? '#8dd8f2' : zdef.theme === 'nornroot' ? '#c29b59' : DungeonVisual.styles[zdef.theme] ? DungeonVisual.minimap(zdef.theme,x,y,zdef) : CathedralArt.isTheme(zdef.theme) ? CathedralArt.style(zdef.theme).left : yearwheel ? ['#e8c498','#e9bd7d','#bf8c6b','#b8d9e9'][yearSeason(x,y)] : deep ? '#c8c29a' : zdef.theme === 'elder_hollow' ? '#597251' : zdef.theme === 'thousandfold' ? '#ae779d' : zdef.theme === 'rain_crown' ? '#6aa895' : zdef.theme === 'seed_vault' ? '#b6a676' : zdef.theme === 'sunken_astrolabe' ? '#c0ac79' : zdef.theme === 'thunderheart_gate' ? '#b6d4e6' : zdef.theme === 'blooming_labyrinth' ? '#e2b7cf' : zdef.theme === 'solar_crucible' ? '#e8ba77' : zdef.theme === 'amber_archive' ? '#eac286' : zdef.theme === 'silent_solstice' ? '#b8d5e8' : zdef.theme === 'vault' ? VaultArt.minimap(x,y,zdef.rooms) : vault ? '#3a3f55' : city ? (map.dirt[y * MAP + x] === 2 ? '#ece2c8' : map.dirt[y * MAP + x] === 3 ? '#b8765a' : '#b6a98c') : worldtree ? '#c19a60' : heartwood ? '#b58a5b' : frostwake ? '#8fc6d8' : cairn ? '#b49a75' : lapis ? '#efd49b' : tanglecrown ? '#b99a62' : ribbonwild ? '#ffe2a2' : sunward ? '#d8bd83' : stormglass ? '#9ebdc1' : moonspore ? '#a5c4a8' : orrery ? '#ad907b' : prism ? '#ead7a8' : astral ? '#d7bc84' : wyrd ? '#b89860' : fen ? '#8a6a40' : frost ? '#9fb7cc' : ember ? '#a08468' : '#b48d5e'; g.fillRect(x * k, y * k, k + .5, k + .5); }
    if (wyrd) { const rv = zdef.shape ? 226 / MAP : .5625, gr = g.createLinearGradient(0, 0, 0, U); gr.addColorStop(0, 'rgba(120,128,92,.95)'); gr.addColorStop(rv - .14, 'rgba(120,128,92,.9)'); gr.addColorStop(rv, 'rgba(120,128,92,0)'); g.fillStyle = gr; g.fillRect(0, 0, U, U); for (let y = 0; (y & 7 || (yield), y < MAP); y++) for (let x = 0; x < MAP; x++) if (map.dirt[y * MAP + x]) { g.fillStyle = '#c4b290'; if (y < MAP * (zdef.shape ? 226 / MAP : .5)) g.fillRect(x * k, y * k, k + .5, k + .5); } }
    if (zdef.city && !city && zdef.theme !== 'nacre') for (const c of [zdef.city, ...(zdef.camps || [])]) {
      g.fillStyle=yearwheel ? ['#a1d9a1','#ecc583','#d59468','#b7d9e8'][yearSeason(c.plaza.x,c.plaza.y)] : deep ? '#4a7a82' : sky ? '#cdd2f2' : worldtree ? '#77b475' : heartwood ? '#b18b5f' : frostwake ? '#aad9e7' : cairn ? '#bdab8e' : lapis ? '#e6bb78' : tanglecrown ? '#6dab70' : ribbonwild ? '#e9a8c7' : sunward ? '#76ad56' : stormglass ? '#55798a' : moonspore ? '#719b83' : orrery ? '#a58a77' : prism ? '#c5a58d' : astral ? '#8fa9b2' : wyrd ? '#8a6a44' : fen ? '#6a5238' : frost ? '#8fa6bd' : ember ? '#88705d' : '#d8cbb0'; g.fillRect(c.x0*k,c.y0*k,(c.x1-c.x0)*k,(c.y1-c.y0)*k);
      g.fillStyle=wyrd ? '#ffd9a0' : fen ? '#ffe08a' : frost ? '#ffd27a' : ember ? '#ffb65c' : '#68bcc6'; g.beginPath();g.arc(c.plaza.x*k,c.plaza.y*k,3,0,Math.PI*2);g.fill();
    }
    const late = [];      // what stands on the ground: drawn when the ground is painted
    let count = 0; for (const o of objects) {
      if (!(++count & 63)) yield;
      if (o.kind === 'post' || o.kind === 'void') continue;
      if (o.fishingWater) { g.fillStyle = '#65cce8'; g.beginPath(); g.arc(o.x * k, o.y * k, Math.max(2.5, o.r * k), 0, Math.PI * 2); g.fill(); continue; }
      if (o.kind === 'ew_lava') {g.fillStyle='#ed864a';g.beginPath();g.arc(o.x*k,o.y*k,o.r*k,0,Math.PI*2);g.fill();continue;}
      if (moonwell) {g.fillStyle=o.kind==='moonmirror'?'#f8e8ad':o.kind==='moonlily'?'#c6e4d6':'#9af2d7';late.push([o, g.fillStyle, .7]); continue;}
      if (orrery) { g.fillStyle = o.kind === 'clockwall' ? '#c8aa80' : o.kind === 'blackspire' ? '#778399' : o.kind === 'stillpoint' ? '#d3b683' : '#9b8693'; late.push([o, g.fillStyle, .7]); continue; }
      if (moonspore) { g.fillStyle = o.kind === 'mooncaps' ? '#c4f4af' : o.kind === 'gloomstalk' ? '#426e62' : o.kind === 'lamphouse' ? '#9ac3a7' : '#83bfa1'; late.push([o, g.fillStyle, .7]); continue; }
      if (zdef.theme === 'stormglass') {g.fillStyle=o.kind==='eye_arch'?'#d5f6f2':o.kind==='meetingstone'?'#59d9ff':o.kind==='stormlamp'?'#9fe8ee':'#729ba6';late.push([o, g.fillStyle, .7]); continue;}
      if (worldtree) {g.fillStyle=o.kind==='worldheart_trunk'?'#d5ae6e':o.kind==='hollow_arch'?'#e3d296':o.kind==='hanging_pod'?'#93cc83':'#5db979';late.push([o, g.fillStyle, 1]); continue;}
      if (heartwood) {g.fillStyle=o.kind==='heartwood_vault'?'#ffe09f':o.kind==='heartwood_core'?'#a4e5a5':'#c59a68';late.push([o, g.fillStyle, 1]); continue;}
      if (yearwheel) {g.fillStyle=o.kind.includes('gate')?'#ffe9b7':o.kind.includes('lodge')?'#f3e2b0':o.kind.includes('pool')?'#80dedc':['#87bf8d','#f4bb65','#d77d53','#a8dce9'][yearSeason(o.x,o.y)];late.push([o, g.fillStyle, 1]); continue;}
      if (cairn) {g.fillStyle=o.kind==='cairn_thunder_gate'?'#e7c180':o.kind==='cairn_dead_tree'?'#d8d3c5':o.kind==='cairn_boulder'?'#4a5661':'#a39785';late.push([o, g.fillStyle, 1]); continue;}
      if (frostwake) {g.fillStyle=o.kind==='frostwake_crevasse'?'#27769f':o.kind==='frostwake_frozen_pool'?'#68b7d0':o.kind==='frostwake_snow_pine'?'#438496':o.kind==='frostwake_obelisk'?'#9af1d3':o.kind==='frostwake_peak'?'#7e8da3':o.kind==='frostwake_lodge'?'#8f6f4f':o.kind==='rampart'||o.kind==='tower'?'#f4fbff':'#c6e8ef';late.push([o, g.fillStyle, 1]); continue;}
      if (lapis) {g.fillStyle=o.kind==='lapis_astrolabe'?'#e9d2a3':o.kind==='lapis_oasis'?'#56c2c5':o.kind==='lapis_date_palm'?'#6a9c6d':'#d8ae79';late.push([o, g.fillStyle, 1]); continue;}
      if (tanglecrown) {g.fillStyle=o.kind==='rain_crown_temple'?'#f1d78b':o.kind==='jungle_water'||o.kind==='jade_pool'?'#59bac0':o.kind==='kapok_tree'||o.kind==='strangler_fig'?'#255d4b':o.kind==='banyan_lodge'?'#c4ab77':'#70b77c';late.push([o, g.fillStyle, .9]); continue;}
      if (ribbonwild) {if(map.gk&&(o.kind==='festival_bloom'||o.kind==='pinwheel'||o.kind==='ribbon_pole'||o.kind==='confetti_lantern'||o.kind==='rw_blossom_tree'||o.kind==='mosaic_disc'))continue;g.fillStyle=o.kind==='grand_pavilion_gate'?'#fff0b5':o.kind==='silk_pavilion'?'#f6d166':o.kind==='fan_topiary'?'#52bfc9':o.kind==='parade_standard'||o.kind==='mask_dais'?'#e670a0':'#edb7cc';late.push([o, g.fillStyle, .9]); continue;}
      if (sunward) {if(o.kind==='water'){g.fillStyle='#73bad0';g.beginPath();g.arc(o.x*k,o.y*k,Math.max(1.3,o.r*k),0,6.283);g.fill();continue;}g.fillStyle=o.kind==='elder_hollow_gate'?'#ffe28a':o.kind==='meetingstone'?'#59d9ff':o.kind.includes('tree')?'#316e35':o.kind==='vale_cottage'||o.kind==='watermill'||o.kind==='meadow_cottage'||o.kind==='meadow_mill'?'#f0d7a2':o.kind==='rampart'||o.kind==='tower'?'#f3ead0':'#8cac56';late.push([o, g.fillStyle, .8]); continue;}
      if (prism) { g.fillStyle = o.kind === 'mirrorwall' ? '#e8d9ef' : o.kind === 'sunspire' ? '#ffe3ae' : o.kind === 'shade_tent' ? '#a5798f' : '#a9909a'; late.push([o, g.fillStyle, .7]); continue; }
      if (astral) { g.fillStyle = o.kind === 'crystal' || o.kind === 'obelisk' ? '#a4e9e3' : o.kind === 'astraltree' ? '#244f64' : o.kind === 'starstone' ? '#637994' : o.kind === 'astrolamp' ? '#ffe2a0' : o.kind === 'starbloom' ? '#d8afe9' : '#5eaa91'; late.push([o, g.fillStyle, .55]); continue; }
      if (vault) { if (o.kind === 'eye_lamp' || o.kind === 'eye_lens' || o.kind === 'eye_rune') { g.fillStyle = '#9de9dc'; g.fillRect(o.x*k-1,o.y*k-1,2,2); } if (o.kind === 'elder_lantern' || o.kind === 'elder_crown' || o.kind === 'elder_seed') { g.fillStyle = '#d9e9a6'; g.fillRect(o.x*k-1,o.y*k-1,2,2); } if (o.kind === 'brazier' || o.kind === 'cathedrallamp') { g.fillStyle = '#ff9a3a'; g.fillRect(o.x * k - 1, o.y * k - 1, 2, 2); } continue; }
      if (deep && zdef.theme !== 'nacre') {                                                                   // coral walls as footprints, bells as gold dots, the rest as specks
        if (o.kind === 'reefwall') { g.fillStyle = '#d86a78'; g.fillRect((o.x - o.width / 2) * k, (o.y - o.depth / 2) * k, Math.max(1, o.width * k), Math.max(1, o.depth * k)); }
        else if (o.kind === 'tidebell') { g.fillStyle = '#ffd36a'; g.beginPath(); g.arc(o.x * k, o.y * k, 2, 0, 6.283); g.fill(); }
        else if (o.width) { g.fillStyle = o.color || '#8a7a62'; g.fillRect((o.x - o.width / 2) * k, (o.y - o.depth / 2) * k, Math.max(1, o.width * k), Math.max(1, o.depth * k)); }
        else if (o.kind === 'kelp' || o.kind === 'coral' || o.kind === 'anemone') { g.fillStyle = o.kind === 'kelp' ? '#2a8a5a' : '#e0708a'; g.fillRect(o.x * k - .5, o.y * k - .5, 1.2, 1.2); }
        continue;
      }
      if (zdef.shapeFloor && (o.kind === 'rampart' || o.kind === 'tower')) { g.fillStyle = o.kind === 'tower' ? '#4a7a9a' : '#e6dfc9'; late.push([o, g.fillStyle, 1]); continue; }   // Skaldholm's wall along a border
      if ((city || zdef.theme === 'nacre') && o.width) {                                                          // buildings and walls as footprints
        g.fillStyle = o.kind === 'rampart' ? '#6f7078' : o.kind === 'tower' ? '#3f6a8a' : o.kind === 'stall' ? '#e0a040' : o.kind === 'house' || o.kind === 'chapel' || o.kind === 'nacrehouse' || o.kind === 'nacrestall' ? o.color : '#8a7a62';
        late.push([o, g.fillStyle, 1]); continue;
      }
      if ((city || zdef.theme === 'nacre') && (o.kind === 'grandfountain' || o.kind === 'nacrefountain' || o.kind === 'meetingstone' || o.kind === 'fountain')) { g.fillStyle = o.kind === 'meetingstone' ? '#59d9ff' : '#58a8d8'; g.beginPath(); g.arc(o.x * k, o.y * k, Math.max(2, o.r * k), 0, 6.283); g.fill(); continue; }
      if ((ember || frost || fen || zdef.theme === 'emberwake') && map.gk && (MINI_QUIET.has(o.kind) || fen && (o.kind === 'thicket' || o.kind === 'lamp'))) continue;
      if (o.kind === 'rime_peak') { g.fillStyle = '#f4f8fc'; g.strokeStyle = '#6f8aa8'; g.lineWidth = .6; g.beginPath(); g.moveTo(o.x * k, (o.y - o.r * 1.5) * k); g.lineTo((o.x + o.r) * k, o.y * k); g.lineTo((o.x - o.r) * k, o.y * k); g.closePath(); g.fill(); g.stroke(); continue; }
      if (o.kind === 'crag_peak') { g.fillStyle = '#d8d2cc'; g.beginPath(); g.moveTo(o.x * k, (o.y - o.r * 1.5) * k); g.lineTo((o.x + o.r) * k, o.y * k); g.lineTo((o.x - o.r) * k, o.y * k); g.fill(); continue; }
      g.fillStyle = o.kind === 'lava' ? '#ff6a2a' : o.kind === 'ice' ? '#4f93c8' : o.kind === 'water' ? (zone === 0 ? '#4fa9c8' : wyrd ? '#2f6f9a' : frost ? '#2f77c0' : '#244f5c') : o.kind === 'crag' ? '#4a4a58' : o.kind === 'pine' ? '#1f4a3a' : o.kind === 'beacon' ? '#ff9a2e' : o.kind === 'gallows' || o.kind === 'ribcage' ? '#d8d0b8' : o.kind === 'elderash' ? '#8a5a2a' : o.kind === 'thicket' ? '#6a2f58' : o.kind === 'tree' ? (wyrd ? '#a8451e' : fen ? '#1b4a2a' : frost ? '#1f5a52' : ember ? '#150f13' : '#2f6334') : o.kind === 'spire' ? (wyrd ? '#d8d8c8' : fen ? '#b8c0b0' : frost ? '#8ccdf0' : '#4b3b5e') : o.kind === 'rock' ? (wyrd ? '#7a7a80' : fen ? '#6b7a68' : frost ? '#7f93aa' : ember ? '#6a6672' : '#8a93a8') : (fen ? '#3f6a35' : frost ? '#3a7a70' : ember ? '#5a3a30' : '#4c7d38');
      if (/^(lava|water|ice|thicket)$/.test(o.kind)) { g.beginPath(); g.arc(o.x * k, o.y * k, o.kind === 'lava' ? 2.2 : o.kind === 'water' ? 1.6 : o.kind === 'ice' || o.kind === 'thicket' ? 1.7 : o.kind === 'tree' ? 2.1 : 1.2, 0, 6.283); g.fill(); } else late.push([o, o.width ? o.color || (MapInk.styleOf(o.kind) === 'house' ? '#a8684a' : '#9a948c') : g.fillStyle, o.kind === 'tree' ? 2.1 : 1.25]);
    }
    if (!window.Prefs?.lowGraphics) yield* MapInk.steps(c, c.width / MAP, 7 + zone, zdef.players ? { warp: .25, relief: .7 } : { warp: .5 });      // the same hand as the zone map (mapink.js)
    late.sort((a, b) => a[0].y - b[0].y); for (const [o, colour, r] of late) if (++count & 31 || (yield), true) MapInk.mark(g, o.kind, o.x * k, o.y * k, o.width ? k : r * .92, colour, o.width ? Math.max(1.2, o.width * k) : 0, o.width ? Math.max(1.2, o.depth * k) : 0);
    for (const p of zdef.portals) { if (p.gmOnly && !hero?.gm || p.seam || p.vault || p.after_clear && !instanceCleared) continue; if (p.walk) { g.strokeStyle='#f1d89b';g.lineWidth=2;g.beginPath();g.moveTo((p.x-p.walk[0]*2)*k,(p.y-p.walk[1]*2)*k);g.lineTo((p.x+p.walk[0]*2)*k,(p.y+p.walk[1]*2)*k);g.stroke();continue; } g.strokeStyle = ZONES[p.to]?.theme === 'ember' ? '#ff8a3a' : ZONES[p.to]?.theme === 'frost' ? '#8fd8ff' : ZONES[p.to]?.theme === 'fen' ? '#b8e060' : ZONES[p.to]?.theme === 'wyrd' ? '#e0963a' : ZONES[p.to]?.theme === 'sky' ? '#9fc4ff' : ['deep','nacre'].includes(ZONES[p.to]?.theme) ? '#4fe0e8' : ZONES[p.to]?.theme === 'city' ? '#ffd36a' : '#7ae8c8'; g.lineWidth = 2; g.beginPath(); g.arc(p.x * k, p.y * k, 4, 0, 6.283); g.stroke(); }
    if (bigSky() && zdef.shape.outline) {                   // Bifrost: the sky shows between the islands, inside the outline only; beyond it the sea (or a neighbour) shows
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.rect(0, 0, U, U);
      zdef.shape.outline.forEach(([ox, oy], n) => { if (n) g.lineTo(ox * k, oy * k); else g.moveTo(ox * k, oy * k); }); g.closePath(); g.fill('evenodd');
      g.globalCompositeOperation = 'source-over';
    } else if (zdef.shapeFloor || bigSky()) {                // only the land is drawn: outside the outline the minimap shows the water (or a neighbour)
      g.globalCompositeOperation = 'destination-out';
      // Along a border with another province the cut keeps two tiles of this zone's own ground: the two edges are soft after the downscale, and with nothing under them the dark sea showed through as a black line (no such line exists on the real map).
      const ed = map.edgeDist, ec = map.edgeCoast;
      for (let y = 0; (y & 7 || (yield), y < MAP); y++) for (let x = 0; x < MAP; x++) { const i = y * MAP + x; if (map.floor[i] || (ed && ed[i] && ed[i] <= 2 && ec && !ec[i])) continue; g.fillRect(x * k - .25, y * k - .25, k + .5, k + .5); }
      g.globalCompositeOperation = 'source-over';
    }
    return c;
  }
  const atOnce = it => { let r; do r = it.next(); while (!r.done); return r.value; }, renderMini = () => atOnce(miniLand());
  // The minimap is centred on the hero and zoomable (1 = the whole zone, the widest view, up to 4 times closer). Layers, back to
  // front: water (the coast's shallows), each seam neighbour's land (docs/zone-shapes.md: the Crags show Greenmeadow beyond the
  // border), then this zone's land. Each layer carries its own fog of war.
  const MINI_ZOOMS = 4;
  // Tiles across the minimap at zoom 1. Shaped zones share one tile scale and can be crossed seamlessly, so they share one span too (their grids differ: 240, 208): a span that followed the grid made the map jump on every crossing. Other zones keep showing the whole grid.
  const MINI_SHAPED_SPAN = 240;
  const bigSky = () => zdef.theme === 'sky' && !!zdef.shape;   // Bifrost Reach on the pilot: a 376 grid of islands, no outline floor
  const miniSpan = () => zdef.shapeFloor || bigSky() ? MINI_SHAPED_SPAN : MAP;
  // The minimap canvas of a shaped zone keeps 2.4 pixels per tile whatever the grid (units are 4 px; 144 units for the old 240 grid).
  const miniUnits = () => zdef.shapeFloor || bigSky() ? Math.max(144, Math.round(MAP * .6)) : 144;
  const miniCache = new Map();   // zone -> its rendered land and shallows (a crossing back and forth renders nothing)
  // MINIMAP-WORLD: the shaped k = 1 zones share one frame, the atlas (a zone's tile (x, y) lies at atlas (x, y) + shape.T), so the minimap draws every
  // such zone that reaches into its view, whether or not a seam joins it to yours. Nothing is swapped at a crossing: the zones were already there.
  // Heartwood (no atlas place) and the Yearwheel (2.8 tiles per atlas pixel) do not fit that frame and keep a view of their own.
  const worldZone = z => { const sh = ZONES[z] && ZONES[z].shape; return !!sh && sh.k === 1 && !!sh.T && sh.rule !== 'authored'; };
  let worldList = null;
  const worldZones = () => worldList || (worldList = ZONES.map((_, z) => z).filter(worldZone));
  const MINI_CACHE_SOFT = 8, MINI_CACHE_HARD = 14;
  let miniReach = new Set(), miniQueue = [], miniTimer = 0;
  function releaseMini(e) { for (const c of [e.base, e.water]) if (c) { c.width = 1; c.height = 1; } }
  function trimMini() {                       // drop the least recently used zones nothing in reach needs; never the hero's own
    while (miniCache.size > MINI_CACHE_SOFT) {
      let drop = null;
      for (const [z, e] of miniCache) if (z !== zone && (!miniReach.has(z) || miniCache.size > MINI_CACHE_HARD) && (!drop || e.at < miniCache.get(drop).at)) drop = z;
      if (drop === null) break;
      releaseMini(miniCache.get(drop)); miniCache.delete(drop);
    }
  }
  // A zone's context for drawing its minimap only: kept out of `ctxs`, so it does not count as a seam neighbour (staleChunk, nbFloor and the chunk release read that map).
  function miniCtx(z) {
    const had = ctxs.get(z); if (had) return had;
    const c = { z, def: ZONES[z], MAP: ZONES[z].size, map: { dirt: new Uint8Array(0), tone: new Float32Array(0) }, objects: [], nightLights: [], SHIFT: [0, 0], SPAWN: ZONES[z].spawn, chunks: new Map(), empty: new Set(), limit: 40 };
    const keep = snapCtx(); adoptCtx(c);
    try { buildMap(); c.MAP = MAP; c.objects = objects; c.nightLights = nightLights; c.SHIFT = SHIFT; c.SPAWN = SPAWN; } finally { adoptCtx(keep); }
    return c;
  }
  function* miniSteps(c) {                  // land and shallows of the zone context `c`, which is in place only while a step runs
    const settle = c => window.Flora && c instanceof HTMLCanvasElement ? Flora.settle(c) : c, land = miniLand(); let r;
    const inside = f => { const keep = snapCtx(); adoptCtx(c); try { return f(); } finally { adoptCtx(keep); } };
    while (!(r = inside(() => land.next())).done) yield;
    const base = settle(r.value); yield; const water = settle(inside(renderShallows)); return { base, water, size: c.MAP, at: performance.now() };
  }
  const miniRenderOf = c => atOnce(miniSteps(c));
  // One zone at a time and a few milliseconds of it per tick, so a far neighbour's small map never holds up a frame. It used to be painted whole: over a second on a slow machine, soon after logging in.
  function miniWant(z) {
    if (miniCache.has(z) || miniJob?.z === z || miniQueue.includes(z)) return;
    miniQueue.push(z); if (!miniTimer) miniTimer = setTimeout(miniPump, 60);
  }
  let miniHeld = 0;      // a small map takes a slow machine a third of a second: not in the middle of a fight, but not put off for ever either
  function miniPump() {
    miniTimer = 0; if (!miniLate && (arrival && !arrival.done || window.Water?.software && performance.now() < seamlessUntil || waiting && inSteps() || window.Water?.software && lively() && (miniHeld ||= performance.now()) > performance.now() - 15000)) { miniTimer = setTimeout(miniPump, 250); return; } miniHeld = 0;      // what the hero stands in comes first
    if (miniJob && (!worldZone(zone) || miniCache.has(miniJob.z) || miniJob.near && ctxs.get(miniJob.z) !== miniJob.c)) endMini(miniJob.near && !miniCache.has(miniJob.z));
    if (!miniJob) {
      const z = miniQueue.shift(); if (z === undefined) return;
      if (!miniCache.has(z) && worldZone(z) && worldZone(zone)) { const c = ctxNear.has(z) ? ctxFor(z) : miniCtx(z); miniJob = { z, c, near: ctxs.get(z) === c, it: miniSteps(c) }; }
    } else {
      const t0 = performance.now(), end = t0 + Math.min(160, Math.max(8, (t0 - miniLast) * .7)); let r;      // a short turn where frames are quick, a longer one where they are slow: always less than the frame it follows
      do r = miniJob.it.next(); while (!r.done && performance.now() < end);
      if (r.done) { miniCache.set(miniJob.z, r.value); if (miniLate && miniJob.z === zone) { miniLate = false; miniBase = r.value.base; miniWater = r.value.water; } endMini(); trimMini(); }
    }
    miniLast = performance.now(); if (miniJob || miniQueue.length) miniTimer = setTimeout(miniPump, miniJob ? 12 : miniQueue.length > 1 ? 60 : 120);
  }
  let miniJob = null, miniLast = 0;
  function endMini(again) { const { z, c, near } = miniJob; miniJob = null; if (!near && ctxs.get(z) !== c) Landscape.gone(...Object.values(c.map).filter(a => ArrayBuffer.isView(a))); if (again) miniQueue.push(z); }
  function buildMini(walked) {
    miniLate = false;
    if (worldZone(zone)) {
      // Walked over a border before its small map was ready: it comes in when it is painted (first in line), never all at once in the step across. The land left behind stays on the map.
      if (walked && !miniCache.has(zone)) { miniLate = true; miniBase = miniWater = null; miniQueue = miniQueue.filter(z => z !== zone); if (miniJob?.z !== zone) miniQueue.unshift(zone); clearTimeout(miniTimer); miniTimer = setTimeout(miniPump, 12); return; }
      if (!miniCache.has(zone)) { const begun = miniJob?.z === zone ? atOnce(miniJob.it) : null; miniCache.set(zone, begun || miniRenderOf(snapCtx())); if (begun) endMini(); }
      const e = miniCache.get(zone); e.at = performance.now(); miniBase = e.base; miniWater = e.water; return;
    }
    for (const [z, e] of miniCache) if (worldZone(z)) { releaseMini(e); miniCache.delete(z); }   // inside a place that is not on the atlas: free the world's canvases
    miniQueue = [];
    const hit = zdef.shapeFloor && miniCache.get(zone);
    if (hit) { miniBase = hit.base; miniWater = hit.water; return; }
    miniBase = renderMini(); miniWater = renderShallows();
    if (zdef.shapeFloor) miniCache.set(zone, { base: miniBase, water: miniWater });
  }
  // Shallows and a foam line along the COAST of the zone whose state is adopted (null for a zone without an outline). Past any other edge lies land: another province, drawn plain.
  const MINI_PAD = 16;       // tiles of shallows drawn beyond the grid: a coast that runs along the edge of the grid (the north and east of the atlas) gets the same 14 tiles as one with room to spare
  function renderShallows() {
    if (!zdef.shapeFloor || zdef.theme === 'deep' || zdef.theme === 'nacre') return null;   // the Deep lies under the sea: no shallows or foam round it
    const PAD = MINI_PAD, P = MAP + 2 * PAD, U = miniUnits(), k = U / MAP, [c, g] = canvasOf(U + 2 * PAD * k, U + 2 * PAD * k, 4);
    c.pad = PAD; g.translate(PAD * k, PAD * k);
    // Distance from the land, in a copy of the grid with PAD tiles of margin; a margin cell next to land counts as coast, a grid cell as the shape's edge letter says (99 = sea).
    const dist = new Uint8Array(P * P), coast = new Uint8Array(P * P), land = new Uint8Array(P * P); let front = [];
    for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) if (map.floor[y * MAP + x]) { const i = (y + PAD) * P + x + PAD; land[i] = 1; front.push(i); }
    for (let d = 1; d <= 14 && front.length; d++) {
      const next = [];
      for (const i of front) {
        const px = i % P, py = (i / P) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = px + dx, ny = py + dy; if (nx < 0 || ny < 0 || nx >= P || ny >= P) continue;
          const j = ny * P + nx; if (land[j] || dist[j]) continue;
          dist[j] = d; const gx = nx - PAD, gy = ny - PAD;
          coast[j] = d === 1 ? (gx >= 0 && gy >= 0 && gx < MAP && gy < MAP ? +(map.edge[gy * MAP + gx] === 99) : 1) : coast[i];
          next.push(j);
        }
      }
      front = next;
    }
    for (let py = 0; py < P; py++) for (let px = 0; px < P; px++) {                // lighter and greener near the shore, a foam line at the edge
      const i = py * P + px, d = dist[i]; if (!d || !coast[i]) continue;           // only a coast has shallows; a border with another province is that province's own ground
      g.fillStyle = d === 1 ? 'rgba(214,244,250,.8)' : `rgba(70,184,200,${.62 * (1 - (d - 2) / 14)})`; g.fillRect((px - PAD) * k, (py - PAD) * k, k + .5, k + .5);
    }
    return c;
  }
  // The touch buttons grey out at the ends of the zoom range.
  function miniZoomButtons() {
    const a = document.getElementById('mini-zoom-in'), b = document.getElementById('mini-zoom-out');
    if (a) a.disabled = miniZoom >= MINI_ZOOMS; if (b) b.disabled = miniZoom <= 1;
  }
  // The tile box of a zone's real land (its grid is far bigger than its outline): reach tests use it, so a zone whose land is nowhere near the view costs nothing.
  const landBoxes = new Map();
  function landBox(z) {
    let b = landBoxes.get(z); if (b) return b;
    const f = ZONES[z].shapeFloor;
    if (Array.isArray(f)) {
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let y = 0; y < f.length; y++) { const r = f[y]; if (!r) continue; for (let x = 0; x < r.length; x++) if (r[x] && r[x] !== ' ') { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      b = x1 < 0 ? [0, 0, 0, 0] : [x0, y0, x1 + 1, y1 + 1];
    } else b = [0, 0, ZONES[z].size, ZONES[z].size];
    landBoxes.set(z, b); return b;
  }
  const travelStopLists = new Map();   // zone -> its Spark masters (a list built once, not every frame)
  const travelStops = z => { let l = travelStopLists.get(z); if (!l) { l = (ZONES[z].npcs || []).filter(n => n.travelStop); travelStopLists.set(z, l); } return l; };
  // The world zones whose land can reach the view (V tiles across at (vx, vy), in the hero's frame), with the offset of each zone's origin in this frame.
  // Zones within a margin of the view are queued, nearest first, so their canvases are ready before they scroll in.
  function miniNear(vx, vy, V) {
    const T0 = zdef.shape.T, m = V * .6, out = [], want = []; miniReach = new Set([zone]);
    for (const z of worldZones()) {
      const T = ZONES[z].shape.T, size = ZONES[z].size, ox = T[0] - T0[0], oy = T[1] - T0[1], [bx0, by0, bx1, by1] = landBox(z), x0 = ox + bx0, y0 = oy + by0, x1 = ox + bx1, y1 = oy + by1;
      if (z !== zone && (x0 > vx + V + m || y0 > vy + V + m || x1 < vx - m || y1 < vy - m)) continue;
      miniReach.add(z);
      const e = miniCache.get(z) || null; if (e) e.at = performance.now(); else want.push([Math.hypot(Math.max(x0 - hero.x, 0, hero.x - x1), Math.max(y0 - hero.y, 0, hero.y - y1)), z]);      // how far to its nearest edge: the land the hero is about to step into comes first
      if (z === zone || !(x0 > vx + V || y0 > vy + V || x1 < vx || y1 < vy)) out.push({ z, ox, oy, size, e });
    }
    want.sort((a, b) => a[0] - b[0]); miniQueue.length = 0; for (const [, z] of want) miniWant(z);
    return out;
  }
  function drawMini() {
    if (!mctx || !miniBase && !miniLate) return;
    const W = mini.width, V = miniSpan() / miniZoom, s = W / V, vx = hero.x - V / 2, vy = hero.y - V / 2;
    if (!miniTmp || miniTmp.width !== W) { miniTmp = document.createElement('canvas'); miniTmp.width = miniTmp.height = W; }
    const tg = miniTmp.getContext('2d');
    mctx.save(); mctx.imageSmoothingEnabled = true; mctx.imageSmoothingQuality = 'high';
    // One sea for every zone of the atlas frame, the game's own open-water colour, so a crossing changes nothing; a coast still shows its shallows and foam.
    const wmode = worldZone(zone);
    mctx.fillStyle = zdef.shapeFloor || wmode ? (zdef.theme === 'deep' || zdef.theme === 'nacre' ? '#071018' : SEA_COLOR) : '#080c0b'; mctx.fillRect(0, 0, W, W);
    if (zdef.shapeFloor || wmode) miniRippleOrigin = [vx + (zdef.shape?.T?.[0] || 0), vy + (zdef.shape?.T?.[1] || 0)];
    // One layer: its canvas covers `tiles` tiles at (ox, oy) in this zone's frame; fog (zone zi) only paints where the layer has land.
    const layer = (canvas, tiles, ox, oy, zi) => {
      const dx = (ox - vx) * s, dy = (oy - vy) * s, dw = tiles * s;
      if (dx > W || dy > W || dx + dw < 0 || dy + dw < 0) return;
      tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, W, W); tg.drawImage(canvas, dx, dy, dw, dw);
      if (zi !== null) { tg.globalCompositeOperation = 'source-atop'; tg.save(); tg.translate(dx, dy); paintFog(tg, dw, dw, zi); tg.restore(); tg.globalCompositeOperation = 'source-over'; }
      mctx.drawImage(miniTmp, 0, 0);
    };
    // All water first (every world zone in view: shallows and foam), then the land layers on top, so a coast carries on across a border.
    const seams = zdef.portals.filter(p => p.seam), near = wmode ? miniNear(vx, vy, V) : [];
    if (wmode) {
      for (const n of near) if (n.e && n.e.water) { const pd = n.e.water.pad || 0; layer(n.e.water, n.size + 2 * pd, n.ox - pd, n.oy - pd, null); }
      for (const n of near) if (n.z !== zone && n.e) layer(n.e.base, n.size, n.ox, n.oy, n.z);
    } else if (miniWater) { const pd = miniWater.pad || 0; layer(miniWater, MAP + 2 * pd, -pd, -pd, null); }
    if (miniBase) layer(miniBase, MAP, 0, 0, zone);
    mctx.restore();
    mctx.save(); mctx.translate(-vx * s, -vy * s);
    // The NPCs of every other world zone in view, and what the neighbours across a seam show: the view-only enemies and players already moved into this frame.
    for (const w of near) {
      if (w.z === zone) continue;
      for (const n of ZONES[w.z].npcs || []) if (!n.travelStop && (n.art !== 'spirit_guide' || hero.dead) && seen(w.z, n.x, n.y)) { mctx.fillStyle = '#f5d477'; mctx.fillRect((n.x + w.ox) * s - 1, (n.y + w.oy) * s - 1, 2, 2); }
    }
    for (const p of seams) {
      const [shx, shy] = p.seam.shift;
      for (const g of ghostPlayers.values()) if (seen(p.to, g.x + shx, g.y + shy)) { mctx.fillStyle = '#b3dfff'; mctx.beginPath(); mctx.arc(g.x * s, g.y * s, 2.5, 0, 6.283); mctx.fill(); }
      for (const g of ghostSlimes.values()) if (!g.dead && seen(p.to, g.x + shx, g.y + shy)) { mctx.fillStyle = g.kind === 'big' ? '#c8b5ff' : '#ff6b8a'; mctx.beginPath(); mctx.arc(g.x * s, g.y * s, 2, 0, 6.283); mctx.fill(); }
    }
    // After a seam crossing, what belongs to one zone only fades: the left zone's markers out, the entered zone's in (MINI_FADE_MS).
    let inA = 1, outA = 0;
    if (miniFade) { const t = (performance.now() - miniFade.start) / MINI_FADE_MS; if (t >= 1) miniFade = null; else { inA = Math.max(0, t); outA = 1 - inA; } }
    const farLayer = (dots, zi, dx, dy, a) => { mctx.globalAlpha = a; for (const [fx, fy, big] of dots) if (seen(zi, fx, fy)) { mctx.fillStyle = big ? '#c8b5ff' : '#ff6b8a'; mctx.beginPath(); mctx.arc((fx + dx) * s, (fy + dy) * s, 2, 0, 6.283); mctx.fill(); } mctx.globalAlpha = 1; };
    // Travel masters are navigation landmarks: their spark remains visible even through unexplored mist.
    const sparkLayer = (list, dx, dy, a) => {
      mctx.globalAlpha = a;
      for (const n of list) {
        const x = (n.x + dx) * s, y = (n.y + dy) * s;
        mctx.fillStyle = '#bdffec'; mctx.strokeStyle = '#10242e'; mctx.lineWidth = 1.5;
        mctx.beginPath(); mctx.moveTo(x, y - 5); mctx.lineTo(x + 1.5, y - 1.5); mctx.lineTo(x + 5, y); mctx.lineTo(x + 1.5, y + 1.5);
        mctx.lineTo(x, y + 5); mctx.lineTo(x - 1.5, y + 1.5); mctx.lineTo(x - 5, y); mctx.lineTo(x - 1.5, y - 1.5); mctx.closePath(); mctx.fill(); mctx.stroke();
      }
      mctx.globalAlpha = 1;
    };
    for (const n of City.npcs) { if (n.travelStop || (n.art === 'spirit_guide' && !hero.dead) || !seen(zone, n.x, n.y)) continue; mctx.fillStyle='#f5d477';mctx.fillRect(n.x*s-1,n.y*s-1,2,2); }
    const mA = wmode ? 1 : inA;       // a world zone's sparks and quest marks never fade at a border: every zone in view shows its own
    sparkLayer(City.npcs.filter(n => n.travelStop), 0, 0, mA);
    for (const w of near) if (w.z !== zone) sparkLayer(travelStops(w.z), w.ox, w.oy, 1);
    for (const remote of remotePlayers.values()) {
      if (!seen(zone, remote.x, remote.y)) continue; mctx.fillStyle = window.Social?.isPartyMember(remote.id) ? '#7dff9b' : '#b3dfff'; mctx.beginPath(); mctx.arc(remote.x * s, remote.y * s, 2.5, 0, 6.283); mctx.fill(); }
    for (const sl of slimes) if (!sl.dead && seen(zone, sl.x, sl.y)) { mctx.fillStyle = sl.kind === 'big' ? '#c8b5ff' : '#ff6b8a'; mctx.beginPath(); mctx.arc(sl.x * s, sl.y * s, 2, 0, 6.283); mctx.fill(); }
    farLayer(farDots, zone, 0, 0, inA);
    if (miniFade) { const [fx, fy] = miniFade.shift; farLayer(miniFade.far, miniFade.zone, fx, fy, outA); if (!wmode) sparkLayer(miniFade.sparks, fx, fy, outA); }
    window.GatheringMap?.draw(mctx, s, vx, vy, W);
    // Quest guidance stays above fog and actors, and changes independently of the cached ground.
    const questLayer = (list, dx, dy, a, pin = true) => {
      mctx.save(); mctx.globalAlpha = a; mctx.textAlign = 'center'; mctx.textBaseline = 'middle'; mctx.lineJoin = 'round';
      for (const q of list) {
        const qx = q.x + dx, qy = q.y + dy;
        if (!pin && (qx < vx || qx > vx + V || qy < vy || qy > vy + V)) continue;     // another zone's marks only where they are in view; the hero's own zone pins to the edge as a guide
        const x = Math.max(vx * s + 7, Math.min(vx * s + W - 7, qx * s)), y = Math.max(vy * s + 8, Math.min(vy * s + W - 8, qy * s));
        mctx.strokeStyle = '#101827'; mctx.fillStyle = q.color; mctx.lineWidth = 3;
        if (q.state === 'tracked') {
          // An outer diamond remains distinct when the tracked destination is also a quest giver.
          mctx.beginPath(); mctx.moveTo(x, y - 8); mctx.lineTo(x + 7, y); mctx.lineTo(x, y + 8); mctx.lineTo(x - 7, y); mctx.closePath(); mctx.stroke();
          mctx.strokeStyle = q.color; mctx.lineWidth = 1.5; mctx.stroke();
        } else {
          mctx.font = '15px "Jua", sans-serif'; mctx.strokeText(q.symbol, x, y); mctx.fillText(q.symbol, x, y);
        }
      }
      mctx.restore();
    };
    questLayer(window.Quests?.mapMarkers(zone) || [], 0, 0, mA);
    for (const w of near) if (w.z !== zone) questLayer(window.Quests?.mapMarkers(w.z) || [], w.ox, w.oy, 1, false);
    if (miniFade && !wmode) questLayer(miniFade.quests, miniFade.shift[0], miniFade.shift[1], outA);
    if (hero.corpse) {
      const c = hero.corpse, nb = c.zone === zone ? { ox: 0, oy: 0 } : near.find(w => w.z === c.zone);
      if (nb) {
        const cx = (c.x + nb.ox) * s, cy = (c.y + nb.oy) * s;
        const px = Math.max(vx * s + 8, Math.min(vx * s + W - 8, cx)), py = Math.max(vy * s + 8, Math.min(vy * s + W - 8, cy));
        mctx.save(); mctx.fillStyle = '#8cf0ff'; mctx.strokeStyle = '#0e2238'; mctx.lineWidth = 2.5;
        mctx.beginPath(); mctx.moveTo(px, py - 6); mctx.lineTo(px + 6, py); mctx.lineTo(px, py + 6); mctx.lineTo(px - 6, py); mctx.closePath();
        mctx.stroke(); mctx.fill(); mctx.restore();
      }
    }
    mctx.fillStyle = '#fff'; mctx.strokeStyle = '#1c1428'; mctx.lineWidth = 1.5; mctx.beginPath(); mctx.arc(hero.x * s, hero.y * s, 3.6, 0, 6.283); mctx.fill(); mctx.stroke();
    mctx.restore();
  }

  // ---------- lifecycle ----------
  function resize() {
    if (!cv) return;
    dpr = Math.min(window.devicePixelRatio || 1, window.Prefs?.lowGraphics ? 1 : 2); cssW = cv.clientWidth || 1600; cssH = cv.clientHeight || 900; zoom = cssW / VW;
    VH = cssH / zoom;
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    const cs = Math.min(1.5, dpr * zoom); if (Math.abs(cs - chunkScale) > .05) { chunkScale = cs; clearGroundChunks(); }
  }
  let lastPaint = 0;
  // Settings > Video > Show FPS: painted frames per second, rewritten twice a second.
  let fpsFrames = 0, fpsSince = 0;
  function countFrame(now) {
    const box = document.getElementById('fps-counter'), on = !!window.Prefs?.showFps;
    if (!box) return;
    if (box.hidden === on) { box.hidden = !on; fpsSince = 0; box.lastElementChild.textContent = '–'; }
    if (!on) return;
    // A gap (a hidden tab, a stopped game) starts a new measurement instead of reading as a slow frame.
    if (!fpsSince || now - fpsSince > 2000) { fpsSince = now; fpsFrames = 0; return; }
    fpsFrames++;
    if (now - fpsSince < 500) return;
    const text = String(Math.round(fpsFrames * 1000 / (now - fpsSince)));
    if (box.lastElementChild.textContent !== text) box.lastElementChild.textContent = text;
    fpsSince = now; fpsFrames = 0;
  }
  // A spell, a blow or a shot is on the screen: it must be seen, whatever is still being painted.
  const lively = () => !!window.Cutscene?.active || effects.length > 0 || bolts.length > 0 || ebolts.length > 0;
  let rest = 0, slowFrame = false, paintedAt = [0, 0];      // slowFrame: a full frame takes over a tenth of a second (no graphics chip, one weak core)
  function loop(now) {
    if (!running) return; raf = requestAnimationFrame(loop);
    if (!last) last = now;                                  // the first frame's timestamp can precede start()
    const elapsed = Math.max(0, (now - last) / 1000), dt = clamp(elapsed, 0, .05); last = now;
    update(dt, elapsed);
    City.update(serverNow());
    const real = Math.min(elapsed, 3);      // fades keep to the clock, however few frames there are
    window.DayNight?.tick(real);
    window.Weather?.tick(real, hero.x, hero.y, !!hero.inside);
    if (!document.hidden && (!window.Prefs?.lowGraphics || now - lastPaint >= 1000 / 30 - .5)) {
      // While the ground is being filled in, such a machine paints ground and shows the result now and then: drawing the same view over and over took more time than the painting.
      if (waiting && slowFrame && inSteps() && !lively() && (!arrival || arrival.done) && now - lastPaint < 700 && Math.hypot(hero.x - paintedAt[0], hero.y - paintedAt[1]) < .05) { paintAhead(); return breathe(); }
      slowFrame = elapsed > .12 && !!window.Water?.software; paintedAt = [hero.x, hero.y]; lastPaint = now; draw(now / 1000); veil(); if (!arrival || arrival.done) paintAhead(); else aheadAt = [hero.x, hero.y]; countFrame(now); if (slowFrame && !window.Cutscene?.active) breathe((waiting || arrival && !arrival.done) && !lively() ? 45 : Math.min(45, elapsed * 120));
    }
  }
  // Frames laid end to end leave the browser no time for what the server sends, and the game falls further and further behind: a short gap after each slow one.
  function breathe(ms = 45) { cancelAnimationFrame(raf); clearTimeout(rest); rest = setTimeout(() => { if (running) raf = requestAnimationFrame(loop); }, ms); }
  const cancelHeldInput = () => {
    const held = touchDirection.some(Boolean) || keys?.size || pointer?.down;
    Field.clearInput(); if (held && Online.connected) Online.send({ type: 'input', dx: 0, dy: 0 });
  };
  addEventListener('blur', cancelHeldInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelHeldInput(); });
  const Field = {
    start(o) {
      blockedAttack = null; autoAttackTarget = null;
      window.WorldFeedback?.reset();
      cv = o.canvas; ctx = cv.getContext('2d'); mini = o.mini; mctx = mini ? mini.getContext('2d') : null; opts = o.opts; onHud = o.onHud || onHud; onEvent = o.onEvent || onEvent;
      if (!sprites.tree.length) buildSprites();
      window.ZoneJourney?.clear();
      setZone(0); reset(); slimes = []; remotePlayers.clear(); guards.clear(); lastLook = ''; onCharacter = o.onCharacter || (() => {}); hero.look = { ...(o.char || {}) }; resize();
      ++spriteGeneration; mageSpr = null; warSpr = null; heroSpr = null;
      if (o.sprites) loadHeroSprites(o.sprites, o.char, o.onSprites);
      if (o.warriorSprites && !isModular()) loadWarriorSprites(o.warriorSprites, o.char);
      miniZoom = Math.max(1, Math.min(MINI_ZOOMS, Math.round(+window.Prefs?.minimapZoom || 2)));
      miniZoomButtons();
      slimeSpriteConfig = o.slimeSprites || null;
      loadBankSprites(); loadChestSprites();
      if (!Field._bound) {
        Field._bound = true;
        addEventListener('keydown', onKeyDown); addEventListener('keyup', onKeyUp); addEventListener('resize', resize); addEventListener('prefs-change', resize);
        for (const [id, step] of [['mini-zoom-in', 1], ['mini-zoom-out', -1]]) document.getElementById(id)?.addEventListener('click', () => Field.minimapZoom(step));
        if (mini) mini.addEventListener('wheel', e => { e.preventDefault(); Field.minimapZoom(e.deltaY < 0 ? 1 : -1); }, { passive: false });
        cv.addEventListener('pointerdown', onPointerDown); cv.addEventListener('pointermove', onPointerMove); cv.addEventListener('pointerleave', () => window.WorldFeedback?.leave()); addEventListener('pointerup', onPointerUp);
        cv.addEventListener('pointercancel', onPointerUp); cv.addEventListener('lostpointercapture', onPointerUp);
        cv.addEventListener('contextmenu', e => e.preventDefault());
      }
      Online.start({ look: hero.look,
        onWelcome: packet => applySnapshot(packet.snapshot, true),
        onSnapshot: packet => applySnapshot(packet), onEvent: networkEvent,
        onDisconnect: () => { Field.clearInput(); hero.moving = false; },
      });
      running = true; paused = false; last = 0; clearTimeout(rest); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    },
    // A crossing cutscene starts: let go of everything the hero was doing, so nothing carries on underneath it.
    cutsceneBegin() { City.close(false); keys.clear(); pointer.down = false; cityRoute = []; pendingNpc = null; pendingChest = null; pendingGather = null; hero.target = null; hero.pvpTargetId = null; hero.goal = null; emitHud(); },
    stop() { window.WorldFeedback?.reset(); window.ZoneJourney?.clear(); window.Cutscene?.reset(); window.Inventory?.hideTooltip(); window.Skillbar?.close(false); window.Quests?.close(false); City.close(false); Online.stop(); running = false; spriteGeneration++; remotePlayers.clear(); guards.clear(); cancelAnimationFrame(raf); },
    setTouchDirection(x, y) {
      if (!running || paused || !Online.connected || (hero.dead && !hero.ghost) || hero.sparkTravel) { x = 0; y = 0; }
      if ((x || y) && !touchDirection.some(Boolean)) {
        pendingNpc = null; pendingChest = null; pendingGather = null; cityRoute = []; pointer.down = false;
        autoAttackTarget = null; hero.target = null; hero.pvpTargetId = null; hero.goal = null; emitHud();
      }
      const wasMoving = touchDirection.some(Boolean);
      const n = Math.hypot(x, y) || 1; touchDirection = [x / n, y / n];
      if (wasMoving !== touchDirection.some(Boolean)) inputT = 0;
    },
    tapAt(clientX, clientY) { onPointerDown({ clientX, clientY, pointerType: 'touch' }); pointer.down = false; },
    startNearestAutoattack() {
      if (!Field.canAct || hero.sparkTravel) return false;
      const nearest = nearestEnemy();
      if (!nearest) return false;
      Field.clearInput();
      marker = null;
      return Field.targetEnemy(nearest.id);
    },
    // Minimap zoom: 1 is the whole zone, 4 is four times closer. Saved in Prefs.
    minimapZoom(step) {
      const z = Math.max(1, Math.min(MINI_ZOOMS, miniZoom + (step || 0)));
      if (z !== miniZoom) { miniZoom = z; window.Prefs?.set({ minimapZoom: z }); }
      miniZoomButtons(); return miniZoom;
    },
    action(action, autoAim = false) {
      if (action === 'talk' && running && !paused && Online.connected && !hero.sparkTravel && (!hero.dead || hero.ghost)) {
        const list = hero.dead && hero.ghost ? City.npcs.filter(n => n.art === 'spirit_guide') : [...City.npcs.filter(n => n.art !== 'spirit_guide'), ...signs];
        const npc = list.filter(n => Math.hypot(n.x-hero.x,n.y-hero.y)<2.8).sort((a,b)=>Math.hypot(a.x-hero.x,a.y-hero.y)-Math.hypot(b.x-hero.x,b.y-hero.y))[0];
        if (npc) talkTo(npc); return !!npc;
      }
      if (!Field.canAct || hero.sparkTravel) return false;
      if (action === 'fish') return !!window.Fishing?.press(autoAim);
      if (action === 'mine') {
        const smithing = window.Blacksmithing, vein = smithing?.nearbyVein;
        if (!vein || smithing.isMining) return false;
        startGathering(vein, smithing, 'veins');
        return true;
      }
      if (action === 'attack') return Field.useSkill('attack');
      if (action === 'dash') return isAssassin() && Field.useSkill('shadowstep');
      if (action === 'mount') { Field.toggleMount(); return true; }
      if (action === 'interact') return !!window.RaidKey?.interact();
      return false;
    },
    clearInput() { autoAttackTarget = null; blockedAttack = null; touchDirection = [0, 0]; inputT = 0; window.TouchControls?.resetStick(); pendingNpc=null; pendingChest=null; pendingGather=null; cityRoute=[]; keys?.clear(); if (pointer) pointer.down = false; },
    // Windows and chat halt held movement while keeping a selected autoattack target.
    stopMoving() {
      const id = autoAttackTarget, keepAttack = id !== null && (hero.target?.id === id || hero.pvpTargetId === id) && !hero.dead;
      Field.clearInput();
      if (keepAttack) { autoAttackTarget = id; Online.send({ type: 'input', dx: 0, dy: 0 }); } else Online.send({ type: 'stop' });
    },
    setPaused(p) { paused = p; Field.stopMoving(); },
    visitNpc(id) {
      const npc = City.npcs.find(n => n.id === id);
      if (paused || !Online.connected || (hero.dead ? !(hero.ghost && npc?.art === 'spirit_guide') : npc?.art === 'spirit_guide')) return;
      if (npc) talkTo(npc);
    },
    visitCity() {
      if(paused || !Online.connected || hero.dead)return;
      if (!zdef.city) return;
      Field.clearInput(); pendingNpc=null; hero.target=null; hero.goal=null;
      cityRoute=routeTo(zone === 0 ? {x:36+SHIFT[0],y:79+SHIFT[1]} : campNear()?.entry || zdef.spawn);routeTime=0;
    },
    toggleMount() {
      if (!running || paused || !Online.connected || hero.dead || hero.sparkTravel || !hero.mountOwned) return;
      Online.send({ type: 'mount', mounted: !hero.mounted });
    },
    equip(change) {
      if (!isModular()) return;
      const prefix = hero.look.class;
      const armor = change[prefix + 'Armor'], weapon = change[prefix + 'Weapon'];
      Online.send({ type: 'equip', ...(armor !== undefined ? { armor } : {}), ...(weapon !== undefined ? { weapon } : {}) });
    },
    useSkill(id) {
      if (!running || paused || !Online.connected || hero.dead) return false;
      if (id === 'attack' && hero.atkCd <= 0 && hero.dashT <= 0) { swing(); return true; }
      if (id === 'shadowstep' && isAssassin() && hero.dashCd <= 0 && hero.dashT <= 0 && hero.resource >= 20) { shadowstep(); return true; }
      const def = SKILL_BY_ID[id];
      if (def && def.class === hero.look.class && hero.level >= def.level && !(hero.skillCd?.[id] > 0) && hero.dashT <= 0 && hero.resource >= (window.Skillbar?.price(def) ?? def.cost)) { if (dealsDamage(def.effect)) acquireTarget(); castSkill(def); return true; }
      return false;
    },
    get canAct() { return running && !paused && Online.connected && !hero.dead; },
    // The server checks ownership, health, the meal and the potion cooldown; this only sends the request.
    useItem(id, bagSlot) {
      if (!running || !Online.connected || hero.dead) return false;
      return Online.send({ type: 'use_item', item: id, bag_slot: bagSlot });
    },
    floatHero(text, color = '#ffe066', category = 'notices') { if (running && !hero.dead) floater(hero.x, hero.y, text, color, false, 'banner', 118, category); },
    error(text) { if (running) window.WorldFeedback?.error(text); },
    equipSlot(slot, item) {
      if (!running || !Online.connected || hero.dead) return false;
      return Online.send({ type: 'equip', slots: { [slot]: item } });
    },
    get remotePlayers() { return [...remotePlayers.values()]; },
    get guards() { return [...guards.values()]; },
    targetEnemy(id) {
      const target = slimes.find(s => s.id === id && !s.dead);
      if (!running || paused || !Online.connected || hero.dead || !target) return false;
      autoAttackTarget = id; hero.pvpTargetId = null; hero.target = target; hero.goal = null; npcTarget = null;
      Online.send({ type: 'target', id }); emitHud(); return true;
    },
    targetPlayer(id, attack = false) {
      const target = remotePlayers.get(id);
      if (!target) return false;
      if (attack && Field.canAct && target.hp > 1 && window.Pvp?.canAutoattack(id)) {
        Field.clearInput();
        if (Online.send({ type: 'pvp', command: { op: 'arena_target', id } })) autoAttackTarget = id;
      } else if (autoAttackTarget != null && autoAttackTarget === hero.pvpTargetId && id !== hero.pvpTargetId) {
        autoAttackTarget = null;
        Online.send({ type: 'stop' });
      }
      npcTarget = null; hero.pvpTargetId = id; hero.target = null; hero.goal = null;
      emitHud(); return true;
    },
    // Shows `text` in a speech bubble over the character `id` for a few seconds (longer for longer messages).
    bubble(id, text, party = false) {
      text = String(text || '').trim(); if (!id || !text) return;
      bubbles.set(id, { text, party, lines: null, until: performance.now() + 3500 + Math.min(text.length, 120) * 45 });
    },
    // Test hooks: the live bubble text and box for a character, and how many bubbles the last frame drew.
    bubbleText(id) { const b = bubbles.get(id); return b && b.until > performance.now() ? b.text : null; },
    bubbleBox(id) { return bubbles.get(id)?.box || null; },
    bubbleDrawn() { return bubblesLast; },
    enemyName(kind) { return SLIME[kind]?.name || null; },
    frameOf,
    enemyLevelColor: levelColor,
    drawTargetPortrait,
    // The class sprite for any look, loaded like a remote player's (the inspect window draws it).
    loadSprite: look => classSprite(look).load(look, { background: true }),
    get equipmentStats() { return equipmentStats(); },
    get warriorSprites() { return !isMage() && !isAssassin() && !isPriest() && !isHunter() ? mageSpr : null; },
    get mageSprites() { return isMage() ? mageSpr : null; },
    get assassinSprites() { return isAssassin() ? mageSpr : null; },
    get priestSprites() { return isPriest() ? mageSpr : null; },
    get hunterSprites() { return isHunter() ? mageSpr : null; },
    get hero() { return hero; }, get corpses() { return corpses; }, get signs() { return signs; }, get slimes() { return slimes; }, get drops() { return drops; }, get meadowPaths() { return PATHS; },
    get explored() { return explored; }, fog: { grid: FOG, seen, paint: paintFog, cell: fogCell },
    needCathedral(kinds) { return loadCathedralSprites(kinds); },
    get beetleSprites() { return beetleSrc; }, get cragSprites() { return cragSrc; }, get rimeSprites() { return rimeSrc; }, get fenSprites() { return fenSrc; }, get wyrdSprites() { return wyrdSrc; }, get skySprites() { return skySrc; }, get deepSprites() { return deepSrc; }, get astralSprites() { return astralSrc; }, get prismSprites() { return prismSrc; }, get orrerySprites() { return orrerySrc; }, get moonsporeSprites() { return moonsporeSrc; }, get stormglassSprites() { return stormglassSrc; }, get sunwardSprites() { return sunwardSrc; }, get ribbonwildSprites() { return ribbonwildSrc; }, get tanglecrownSprites() { return tanglecrownSrc; }, get worldheartSprites() { return worldheartSrc; }, get lapisSprites() { return lapisSrc; }, get frostwakeSprites() { return frostwakeSrc; }, get cairnSprites() { return cairnSrc; }, get bankSprites() { return bankSrc; }, get yearSprites() { return yearSrc; }, get moonwellSprites() { return moonwellSrc; }, get moonwellGardenSprites() { return moonwellGardenSrc; }, get cathedralSprites() { return cathedralSrc; }, get vaultSprites() { return vaultSrc; },
    get instanceCleared() { return instanceCleared; },
    get inInstance() { return !!(zdef.copies > 0 || zdef.raid); },
    get zone() { return zone; }, get zoneName() { return zdef.name; }, get areaName() { return areaName(); }, get seamless() { return performance.now() < seamlessUntil; }, get exitArches() { return zdef.exitArches || []; }, get vaultView() { return (map.vregs || []).length ? (map.ghosts || []).length : 0; }, get vaultRegions() { return map.vregs || []; }, get ghostNpcIds() { return (map.vregs || []).flatMap(R => City.npcsOf(R.to).filter(n => inRegion(R, n.x - R.shift[0], n.y - R.shift[1])).map(n => n.id)); }, get wallGhosts() { return (map.ghosts || []).filter(o => o.kind === 'rampart' || o.kind === 'tower').map(o => [o.kind, +o.x.toFixed(1), +o.y.toFixed(1)]); }, get cityIntrusion() { const c = zdef.city; if (!c || !(map.vregs || []).some(r => r.hide)) return null; const inside = zdef.shapeFloor ? o => inSquare(o.x, o.y) : o => o.x >= c.x0 - 1.5 && o.x <= c.x1 + 1.5 && o.y >= c.y0 - 1.5 && o.y <= c.y1 + 1.5; return { hidden: objects.filter(o => inside(o) && ownHidden(o)).length, ghosts: (map.ghosts || []).filter(inside).length, season: (map.vregs || []).reduce((n, R) => n + vaultSeason(R).filter(inside).length, 0) }; }, screenOf(x, y) { const [sx, sy] = w2s(x, y); return [sx / VW, sy / VH]; },
    sceneAround(x, y, r) {      // every scenery object this frame draws near a point, in this frame's coordinates (own, ghosts, seasonal): what must match across a vault
      const skip = o => o.kind === 'ew_lava' || o.kind === 'lava' || o.kind === 'water' || o.kind === 'post' || o.kind === 'void' || City.art[o.kind]?.ground, out = [];
      for (const source of [objects, window.Seasonal?.decor(zone) || [], window.Halloween?.objects(zone) || []]) for (const o of source) if (!skip(o) && !ownHidden(o)) out.push([o.kind, o.x, o.y]);
      for (const o of map.ghosts || []) out.push([o.kind, o.x, o.y]);
      for (const R of map.vregs || []) for (const o of vaultSeason(R)) out.push([o.kind, o.x, o.y]);
      return out.filter(o => Math.hypot(o[1] - x, o[2] - y) < r);
    }, get miniZones() { return [...miniCache.keys()].sort((a, b) => a - b); }, get ctxInfo() { return { zones: [...ctxs.keys()].sort((a, b) => a - b), near: [...ctxNear].sort((a, b) => a - b), recent: [...ctxRecent], builds: ctxBuilds, drops: ctxDrops, chunks: Object.fromEntries([...ctxs].map(([k, c]) => [k, c.chunks.size])) }; }, get vaultZones() { return (map.vregs || []).map(r => r.to); }, get ghostWater() { return (map.ghostWater || []).length; }, get ghostKinds() { const c = {}; for (const o of map.ghosts || []) c[o.kind] = (c[o.kind] || 0) + 1; return c; }, get miniFade() { return miniFade ? { left: miniFade.zone, quests: miniFade.quests.length, far: miniFade.far.length, sparks: miniFade.sparks.length, t: (performance.now() - miniFade.start) / MINI_FADE_MS } : null; }, get miniRippleOrigin() { return miniRippleOrigin; }, groundPalette, get miniTiles() { return miniSpan() / miniZoom; }, get ghosts() { return { walls: (map.ghosts || []).filter(o => WALL_KINDS.has(o.kind)).map(o => [o.x, o.y]), slimes: ghostSlimes.size, players: ghostPlayers.size, objects: (map.ghosts || []).length, kinds: [...new Set((map.ghosts || []).map(o => o.kind))], shadowed: [...ghostShadowKinds], drawn: lastGhostDrawn }; }, get ghostObjects() { return map.ghosts || []; }, get seamBlend() {
      for (const p of zdef.portals || []) if (p.seam) {
        let d = 1e9; for (let k = 0; k < p.seam.points.length - 1; k++) d = Math.min(d, segDist(hero.x, hero.y, p.seam.points[k][0], p.seam.points[k][1], p.seam.points[k + 1][0], p.seam.points[k + 1][1]));
        const w = .5 * (1 - d / BLEND_REACH); if (w > 0) return { theme: ZONES[p.to]?.theme, w };
      }
      for (const R of map.vregs || []) {      // a vault mixes the two zones' light the same way (the line is the first half of the region polygon)
        const P = R.other, n = P.length / 4; let d = 1e9; for (let k = 0; k < n - 1; k++) d = Math.min(d, segDist(hero.x, hero.y, P[2 * k], P[2 * k + 1], P[2 * k + 2], P[2 * k + 3]));
        const w = .5 * (1 - d / BLEND_REACH); if (w > 0) return { theme: ZONES[R.to]?.theme, w };
      }
      return null;
    }, get arriving() { return !!arrival || waiting > 0; }, get zoneTheme() { return zdef.theme; }, get yearCentre() { return zdef.yearCentre || null; }, place: id => (zdef.places || []).find(p => p.id === id) || null,
    vista, vistaThings, vistaSoon,
    _debug: { get groundFreed() { return groundFreed; }, get floaters() { return floaters; }, get chests() { return chests; }, get chestSprites() { return chestSrc; }, get drops() { return drops; }, get pendingChest() { return pendingChest; }, get cityRoute() { return cityRoute; }, expirePendingNpc() { if (pendingNpc) pendingNpc.until = -1; return !!pendingNpc; }, get effects() { return effects; }, get bolts() { return bolts; }, get ebolts() { return ebolts; }, get cleared() { return instanceCleared; }, event: networkEvent, get objects() { return objects; }, get zones() { return ZONES; }, w2s, s2w, routeTo, pickPortal, visitPortal, drawLootPillar, drawFrame(t) { arrival = null; draw(t); }, drawPlayerStun, drawMageWardShell, enemyFrame: s => slimeFrame(s, tAll), enemyHitbox, drawSlimeSprite, enemyCullMargin, enemyShadowK, enemySource },
  };
  window.Field = Field;
})();
