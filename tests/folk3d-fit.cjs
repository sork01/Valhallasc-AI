// Run with node tests/folk3d-fit.cjs. Capture the packed model at the WebGL boundary.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { gunzipSync } = require('node:zlib');
const client = path.join(__dirname, '../client');
const cast = require('../client/assets/folk3d/people.json').people;
const loaded = new Set();
const fetch = async url => {
  const file = path.join(client, url.split('?')[0]);
  const data = fs.readFileSync(file);
  loaded.add(path.basename(file, '.bin'));
  return { ok: true, json: () => JSON.parse(data), arrayBuffer: () =>
    Uint8Array.from(data[0] === 31 ? gunzipSync(data) : data).buffer };
};
let mesh;
const window = { Figures3D: { arriving: fn => fn, add: (_, buf) => { mesh = Buffer.from(buf); } } };
vm.runInNewContext(fs.readFileSync(path.join(client, 'folk3d.js'), 'utf8'), { window, fetch, TextDecoder });
const folk = window.Folk3D;

async function build(name, get) {
  mesh = null;
  for (let attempt = 0; attempt < 4 && !mesh; attempt++) {
    get();
    await new Promise(resolve => setImmediate(resolve));
  }
  assert(mesh, name);
  for (const [part, file] of folk.files) assert.equal(file.state, 1, part);
  // Positions are signed 16-bit values over four metres. Only inspect the
  // front of the chest, excluding the head and hands.
  let front = 0;
  for (let i = 8; i < 8 + 20 * mesh.readUInt32LE(0); i += 20) {
    if (mesh[i + 16] !== 3 || Math.abs(mesh.readInt16LE(i)) > 700) continue;
    const y = mesh.readInt16LE(i + 2) * 4 / 32767;
    if (y > 1.14 && y < 1.20) front = Math.max(front, mesh.readInt16LE(i + 4) * 4 / 32767);
  }
  return front;
}

(async () => {
  for (const cls of ['warrior', 'mage', 'hunter', 'priest', 'assassin']) {
    for (const race of ['human', 'gnome', 'mothkin', 'tidekin']) {
      for (const gender of ['female', 'male']) {
        const key = [cls, race, gender].join('/');
        const front = await build(key, () => folk.model(key, cls, { race, gender }, {}, () => null, {}));
        assert.equal(front > .21, gender === 'female', key);
      }
    }
  }
  const child = Object.keys(cast).find(k => cast[k].child && cast[k].f && cast[k].hold !== 'tray');
  assert(child);
  assert(await build(child, () => folk.person(child)) < .21);
  assert(loaded.has('p_' + cast[child].p.find(n => n.startsWith('coat_'))));
  for (const part of ['coat_tunic', 'coat_dress', 'coat_armor', 'coat_robe', 'coat_gown',
    'coat_long', 'coat_vest', 'apron_long', 'apron_short', 'over_tabard']) {
    const id = Object.keys(cast).find(k => cast[k].p.includes(part) && cast[k].f &&
      !cast[k].child && !folk.crowd.has('soul ' + k));
    assert(id, part);
    const front = await build(id, () => folk.person(id));
    assert(loaded.has('p_' + part + '_f'), part);
    assert(front > .21, id);
  }
  console.log('Player fits and NPC clothing passed.');
})().catch(err => { console.error(err); process.exitCode = 1; });
