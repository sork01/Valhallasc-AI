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

// Inspect the final vertex stream so armour, trim and base layers all count.
function checkContour(name) {
  let left = 0, middle = 0, right = 0;
  for (let i = 8; i < 8 + 20 * mesh.readUInt32LE(0); i += 20) {
    if (mesh[i + 16] !== 3) continue;
    const x = mesh.readInt16LE(i) * 4 / 32767;
    const y = mesh.readInt16LE(i + 2) * 4 / 32767;
    const z = mesh.readInt16LE(i + 4) * 4 / 32767;
    if (y < 1.15 || y > 1.19) continue;
    if (Math.abs(x) < .009) middle = Math.max(middle, z);
    if (x > -.084 && x < -.04) left = Math.max(left, z);
    if (x < .084 && x > .04) right = Math.max(right, z);
  }
  assert(middle > 0 && Math.min(left, right) > middle + .012,
    name + ' expected two distinct peaks, got ' + [left, middle, right]);
}

async function build(name, get) {
  mesh = null;
  for (let attempt = 0; attempt < 8 && !mesh; attempt++) {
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
        if (gender === 'female') checkContour(key);
        assert.equal(front > .21, gender === 'female', key);
      }
    }
  }
  // The cut-down Crimson piece replaces two layers and must carry the
  // correct skin tint and arm bindings, even when worn without gauntlets.
  const crimson = { armor: 'crimson' };
  const armorName = (gender, armor) => folk.recipe('warrior', { gender }, { armor }).gear[0][1];
  assert.equal(armorName('male', 'crimson'), 'warrior_armor_crimson');
  assert.equal(armorName('female', 'azure'), 'warrior_armor_azure');
  assert.equal(armorName('female', 'crimson'), 'warrior_armor_crimson_f');
  const female = { gender: 'female', race: 'human' };
  const equip = skin => folk.model(skin, 'warrior', female, crimson, () => null, { skin });
  await build('Crimson', () => equip('#f0bd98'));
  checkContour('Crimson');
  const armor = folk.files.get('warrior_armor_crimson_f').d;
  assert(armor.upperBody && armor.K.includes(1) && armor.K.includes(200));
  const armBones = new Set();
  for (let i = 0; i < armor.nv; i++) {
    const j = armor.J[0][i];
    if (armor.K[i] !== 1 || ![6, 7, 9, 10].includes(j)) continue;
    armBones.add(j);
    assert.equal(armor.P[3 * i] > 0, j >= 9, 'Arm attached to opposite shoulder');
  }
  assert(armBones.size >= 2);
  const first = mesh;
  await build('Crimson recolor', () => equip('#559d86'));
  const start = 8 + 20 * (mesh.readUInt32LE(0) - armor.nv);
  for (let i = 0; i < armor.nv; i++) {
    const rgb = start + i * 20 + 12;
    const same = first.subarray(rgb, rgb + 3).equals(mesh.subarray(rgb, rgb + 3));
    assert.equal(same, armor.K[i] !== 1, 'Only skin should follow the player palette');
  }
  // Exercise each shared cut and check that switching gender still uses
  // the original geometry after the fitted version has been cached.
  const fits = require('../client/assets/folk3d/fits.json');
  const tested = new Set();
  for (const [name, fit] of Object.entries(fits)) {
    if (tested.has(fit.cut)) continue;
    const [cls, art] = name.split('_armor_');
    const wear = gender => folk.model(name + gender, cls, { ...female, gender },
      { armor: art }, () => null, {});
    await build(name, () => wear('male'));
    const original = mesh;
    await build(name, () => wear('female'));
    checkContour(name);
    const d = folk.files.get(name).d;
    assert.equal(d.nv, fit.nv);
    assert.equal(d.ni, fit.ni);
    const { upper, lower } = d._fit;
    assert(upper.upperBody && upper.K.includes(1) && upper.K.every(k => k <= 200));
    assert(lower.ni > 300 && lower.ni < d.ni && lower.I.every(i => i < lower.nv));
    assert(loaded.has('fit_' + fit.cut));
    await build(name, () => folk.model(name + 'again', cls, { ...female, gender: 'male' },
      { armor: art }, () => null, {}));
    assert(original.equals(mesh), name);
    tested.add(fit.cut);
  }
  assert.equal(tested.size, 12);
  const scout = hue => folk.model('scout' + hue, 'hunter', female, { armor: 'scout' },
    () => hue ? { tint: { hue } } : null, {});
  await build('Scout', () => scout(0));
  const plain = mesh;
  await build('Scout dyed', () => scout(126));
  const { upper } = folk.files.get('hunter_armor_scout').d._fit;
  const offset = 8 + 20 * (mesh.readUInt32LE(0) - upper.nv);
  let dyed = 0;
  for (let i = 0; i < upper.nv; i++) {
    const pos = offset + 20 * i + 12;
    if (plain.subarray(pos, pos + 3).equals(mesh.subarray(pos, pos + 3))) continue;
    assert.equal(upper.K[i], 200);
    dyed++;
  }
  assert(dyed > 100);
  for (const [id, d] of Object.entries(cast)) {
    if (!d.child) continue;
    await build(id, () => folk.person(id));
    const coat = d.p.find(n => n.startsWith('coat_'));
    if (coat) assert(loaded.has('p_' + coat), id);
  }
  assert(![...loaded].some(name => name.endsWith('_waist') || name.endsWith('_open')));
  for (const part of ['coat_tunic', 'coat_dress', 'coat_armor', 'coat_robe', 'coat_gown',
    'coat_long', 'coat_vest', 'apron_long', 'apron_short', 'over_tabard', 'neck_mantle', 'over_cloak']) {
    const id = Object.keys(cast).find(k => cast[k].p.includes(part) && cast[k].f &&
      !cast[k].child && !folk.crowd.has('soul ' + k));
    assert(id, part);
    const front = await build(id, () => folk.person(id));
    const suffix = ['neck_mantle', 'over_cloak'].includes(part) ? '_open' : '_waist';
    assert(loaded.has('p_' + part + suffix), part);
    checkContour(id);
    assert(front > .21, id);
  }
  // An NPC can be recoloured without changing the shared player top.
  const owner = 'spritemaker_meadow_innkeeper';
  const swatches = folk.files.get('fit_petal').d.K.slice();
  const custom = cloth => folk.person(owner, { skin: '#9e7052', hair: '#493428', cloth });
  await build('Innkeeper green', () => custom('#527955'));
  const green = mesh;
  await build('Innkeeper blue', () => custom('#305588'));
  assert(!mesh.equals(green));
  assert.deepEqual(folk.files.get('fit_petal').d.K, swatches);

  // With the top missing, load the former outfit including the apron bib.
  const fallback = { Figures3D: window.Figures3D };
  vm.runInNewContext(fs.readFileSync(path.join(client, 'folk3d.js'), 'utf8'), {
    window: fallback, TextDecoder, fetch: async url => url.includes('fit_petal.bin') ? { ok: false, status: 404 } : fetch(url)
  });
  const town = fallback.Folk3D;
  await build('NPC outfit fallback', () => town.person(owner));
  for (const part of ['body_shirt_f', 'body_sleeves', 'p_coat_dress_f', 'p_apron_long_f']) {
    assert.equal(town.files.get(part)?.state, 1, part);
  }
  console.log('Player fits and NPC clothing passed.');
})().catch(err => { console.error(err); process.exitCode = 1; });
