// The GM Island Training Dummy is a pinned SpriteMaker save drawn to client/assets/gmi_dummy.png: the installed sheet must equal
// a fresh drawing of the save, hold distinct keys on the floor, and gm-island.js must load it and keep its canvas drawing as the fallback.
// Control: a sheet with one pixel changed (GMI_DUMMY_ASSETS) must fail verify.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), node = process.execPath;
const verify = env => execFileSync(node, [path.join(root, 'scripts/export_gmi_dummy.mjs'), 'verify'], { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
(async () => {
  assert.match(verify({}), /matches its pinned SpriteMaker save/);
  const pin = JSON.parse(fs.readFileSync(path.join(root, 'scripts/spritemaker-gmi-dummy.json'))), meta = JSON.parse(fs.readFileSync(path.join(root, 'client/assets/gmi_dummy.txt')));
  assert.deepEqual(meta.frame, [128, 160]); assert.deepEqual(meta.clips, { idle: { row: 0, n: 6, fps: 6 }, hurt: { row: 1, n: 4, fps: 10 } }); assert.equal(meta.project.id, pin.project);
  const { decodePng } = await import(path.join('/home/serveperry/webserver/www/spritemaker', 'shared/engine/png.js'));
  const { rgba, width, height } = decodePng(fs.readFileSync(path.join(root, 'client/assets/gmi_dummy.png')));
  assert.deepEqual([width, height], [768, 320]);
  const cell = (row, f) => { const out = []; for (let y = 0; y < 160; y++) out.push(Buffer.from(rgba.subarray(((row * 160 + y) * 768 + f * 128) * 4, ((row * 160 + y) * 768 + f * 128 + 128) * 4))); return Buffer.concat(out); };
  for (const [row, n] of [[0, 6], [1, 4]]) {
    const keys = new Set(); for (let f = 0; f < n; f++) {
      const c = cell(row, f); keys.add(c.toString('base64'));
      let bottom = -1; for (let y = 0; y < 160; y++) for (let x = 0; x < 128; x++) if (c[(y * 128 + x) * 4 + 3]) bottom = y;
      assert.equal(bottom, meta.anchor[1], 'the plinth stands on the floor row'); assert(c.some((v, i) => i % 4 === 3 && v), 'drawn');
    }
    assert.equal(keys.size, n, 'distinct keys in clip row ' + row);
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gmi-dummy-')); fs.copyFileSync(path.join(root, 'client/assets/gmi_dummy.txt'), path.join(tmp, 'gmi_dummy.txt'));
  const png = fs.readFileSync(path.join(root, 'client/assets/gmi_dummy.png')); const { encodePngRgba } = await import('/home/serveperry/webserver/www/spritemaker/shared/engine/png.js');
  const bad = Uint8Array.from(rgba); bad[(100 * 768 + 60) * 4 + 3] = bad[(100 * 768 + 60) * 4 + 3] ? 0 : 255; fs.writeFileSync(path.join(tmp, 'gmi_dummy.png'), encodePngRgba(768, 320, bad));
  assert.throws(() => verify({ GMI_DUMMY_ASSETS: tmp }), /differs from the pinned save/); fs.rmSync(tmp, { recursive: true });
  const code = fs.readFileSync(path.join(root, 'client/gm-island.js'), 'utf8');
  assert(code.includes("assets/gmi_dummy.png") && code.includes("assets/gmi_dummy.txt") && code.includes("K.prism(g,1.1,.8,12"), 'sheet loaded; canvas drawing kept as the fallback');
  console.log('PASS: Training Dummy sheet equals its pinned save, two clips of distinct grounded keys, loader and fallback in place, tampered sheet fails');
})().catch(e => { console.error(e); process.exitCode = 1; });
