// All twelve mounts through the production compositor (client/mountart.js) with a real rider of all ten class/body rigs:
// every facing and frame keeps the rider's head whole and shows the rider. No browser. HEADS=1 only prints the counts.
// MUTATE=depth (the mount drawn in front of everything) must fail.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), cp = require('node:child_process');
const repo = path.resolve(__dirname, '..'), root = process.env.ART_ROOT || repo;
const meta = JSON.parse(fs.readFileSync(path.join(root, 'client/assets/mounts_sprites.txt')));
const pixels = (file, row0) => new Uint8ClampedArray(cp.execFileSync('python3', ['-c', 'from PIL import Image; import sys; im=Image.open(sys.argv[1]).convert("RGBA"); im=im.crop((0,int(sys.argv[2])*160,im.width,(int(sys.argv[2])+8)*160)) if len(sys.argv)>2 else im; sys.stdout.buffer.write(im.tobytes())', file, ...(row0 === undefined ? [] : [String(row0)])], { maxBuffer: 64 * 1024 * 1024 }));
const RIGS = ['warrior_layered', 'warrior_layered_f', 'mage', 'mage_f', 'assassin', 'assassin_f', 'priest', 'priest_f', 'hunter', 'hunter_f'];
const riders = RIGS.map(rig => {
  const m = JSON.parse(fs.readFileSync(path.join(repo, `client/assets/${rig}_sprites.txt`))), body = m.parts.body;
  const file = path.join(repo, 'client/assets', body.png), rgba = pixels(file, m.clips.idle.row0), depth = pixels(file.replace('.png', '_depth.png'), m.clips.idle.row0);
  return Array.from({ length: 8 }, (_, dir) => {
    const rider = { _px: new Uint8ClampedArray(160 * 160 * 4), _z: new Uint16Array(160 * 160) };
    for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) {
      const src = (dir * 160 * 1280 + y * 1280 + x) * 4, dst = y * 160 + x;
      rider._px.set(rgba.subarray(src, src + 4), dst * 4); rider._z[dst] = depth[src] * 256 + depth[src + 1];
    }
    return rider;
  });
});
const totals = {};
(async () => {
  for (const id of Object.keys(meta.mounts).sort()) {
    const images = new Map();
    for (const file of [meta.mounts[id].png, meta.mounts[id].depth]) images.set('assets/' + file, pixels(path.join(root, 'client/assets', file)));
    class Image { set src(url) { this.data = images.get(url); assert(this.data, url); this.width = 1280; this.height = 2560; queueMicrotask(() => this.onload()); } }
    class Canvas { getContext() { return { drawImage: img => this.data = img.data, getImageData: () => ({ data: this.data }), putImageData: out => this.data = out.data }; } }
    const art = { Image, ImageData: class { constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); } }, document: { createElement: () => new Canvas() }, fetch: async () => ({ json: async () => meta }) };
    art.window = art; vm.createContext(art); vm.runInContext(fs.readFileSync(path.join(root, 'client/mountart.js'), 'utf8'), art);
    art.MountArt.preload(id);
    for (let n = 0; n < 50 && !art.MountArt.ready(id); n++) await new Promise(resolve => setImmediate(resolve));
    assert(art.MountArt.ready(id), id);
    if (process.env.MUTATE === 'depth') { const d = images.get('assets/' + meta.mounts[id].depth); for (let p = 0; p < d.length; p += 4) if (!(d[p] === 255 && d[p + 1] === 255)) { d[p] = 0; d[p + 1] = 0; } }
    const m = meta.mounts[id];
    let covered = 0, total = 0, least = 1e9, worst = '';
    for (let r = 0; r < RIGS.length; r++) for (let dir = 0; dir < 8; dir++) {
      const rider = riders[r][dir], bare = { _px: new Uint8ClampedArray(160 * 160 * 4), _z: new Uint16Array(160 * 160) };
      for (const clip of ['idle', 'run']) for (let i = 0; i < m.clips[clip].n; i++) {
        const out = art.MountArt.compose(rider, id, clip, dir, i, 0).data, animal = art.MountArt.compose(bare, id, clip, dir, i, 0).data;
        let visible = 0; for (let p = 0; p < out.length; p += 4) if (out[p + 3] && (out[p] !== animal[p] || out[p + 1] !== animal[p + 1] || out[p + 2] !== animal[p + 2])) visible++;
        least = Math.min(least, visible);
        const shift = Math.round((m.raise + m.bob[clip][i]) * Math.sqrt(3) / 2 * 1.03);
        let hit = 0;
        for (let y = 0; y < 45; y++) for (let x = 0; x < 160; x++) {
          const at = (y * 160 + x) * 4, oy = y + 64 - shift;
          if (rider._px[at + 3] < 250 || oy < 0 || oy >= 224) continue;
          total++; const dst = (oy * 160 + x) * 4;
          if ([0, 1, 2, 3].some(k => out[dst + k] !== rider._px[at + k])) hit++;
        }
        if (hit) { covered += hit; worst = `${RIGS[r]} ${clip}/${dir}/${i}`; }
      }
    }
    totals[id] = { covered, total, least, worst };
    if (process.env.HEADS) continue;
    assert(total > 1000, `${id}: rider head pixels were checked`);
    assert.equal(covered, 0, `${id}: the mount covers ${covered} protected rider head pixels, e.g. ${worst}`);
    assert(least > 100, `${id}: the rider stays visible (${least})`);
  }
  if (process.env.HEADS) console.log(totals);
  else console.log(`mount-sharp-client: ${Object.keys(totals).length} mounts x ${RIGS.length} rigs x 8 facings x 12 frames keep every rider head whole`);
})().catch(e => { console.error(e.message || e); process.exitCode = 1; });
