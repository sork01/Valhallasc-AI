// Native artwork/provenance and regression checks; no service or editor mutations.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), read = p => JSON.parse(fs.readFileSync(path.join(root, p)));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
(async () => {
  const { catalog, run } = await import('../scripts/export_spritemaker_npcs.mjs');
  await run('verify');
  const engine = process.env.SPRITEMAKER_DIR || '/home/serveperry/webserver/www/spritemaker';
  const { renderFrame } = await import(engine + '/shared/engine/renderer.js');
  const meta = read('client/assets/npcp.txt'), old = JSON.parse(execFileSync('git', ['show', '37eab3fe:client/assets/npcp.txt'], { cwd: root }));
  for (const prop of ['sprites', 'designs', 'tops', 'bounds'])
    for (const [key, value] of Object.entries(old[prop])) assert.deepEqual(meta[prop][key], value, 'Unrelated NPC ' + key);
  for (const file of ['world/map.txt', 'client/assets/npc.txt'])
    assert.equal(execFileSync('git', ['hash-object', file], { cwd: root, encoding: 'utf8' }).trim(), execFileSync('git', ['rev-parse', '37eab3fe:' + file], { cwd: root, encoding: 'utf8' }).trim(), file + ' unchanged');
  assert.equal(catalog.entries.length, 141); assert.equal(Object.keys(meta.npcOverrides).length, 188);
  // 26 Greenmeadow, 14 Emberfall Crags, 14 Rimeveil, 16 Gloamfen, 45 Skaldholm and 26 Wyrdwood designs; the Travel Master, Spirit
  // Guide and Fisher also serve the other zones.
  const world = read('world/map.txt'), expected = { 0: 33, 1: 23, 2: 23, 3: 25, 4: 47, 6: 37 };
  for (const [zone, count] of Object.entries(expected)) {
    const people = Number(zone) ? world.zones[zone - 1].npcs : world.npcs;
    assert.equal(people.filter(n => meta.npcOverrides[n.id]).length, count, 'zone ' + zone + ' placements');
    assert.deepEqual(people.filter(n => !meta.npcOverrides[n.id] && !['mailbox', 'stone', 'scenery'].includes(n.art) && !n.id.startsWith('festival_')).map(n => n.id), [], 'zone ' + zone + ' people without a drawing');
  }
  assert(world.zones[6].npcs.some(n => n.id === 'spirit_guide_7_0'));
  assert(!meta.npcOverrides.spirit_guide_7_0, 'other zones keep their procedural Spirit Guide');
  let steady = 0, covered = 0, standing = 0;
  for (const e of catalog.entries) {
    const p = read('scripts/spritemaker-projects/' + e.project + '.json');
    if (e.spirit) continue;
    const script = p.layers.find(l => l.id === 'npc_cel').script;
    const n = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    const walk = Array.from({ length: 8 }, (_, frameIndex) => renderFrame(p, { clipId: 'walk', direction: 'SE', frameIndex }));
    const heads = walk.map(b => sha(b.rgba.subarray(0, 48 * 96 * 4)));
    assert.equal(new Set(heads).size, 1, e.key + ': head height changes, including wrap'); steady += 8;
    assert(new Set(walk.map(b => sha(b.rgba))).size >= 6, e.key + ': static walk');
    if (['gatekeeper', 'travel_master'].includes(e.key)) {
      const b = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex: 0 });
      const pants = new Set(['#292c3d', '#45465c', '#62667e', '#9096aa'].map(c => parseInt(c.slice(1), 16)));
      for (const [a, z] of [[40, 48], [48, 57]]) {
        const centers = [];
        for (let y = 69; y <= 80; y++) {
          const xs = [];
          for (let x = a; x < z; x++) { const i = (y * 96 + x) * 4; if (pants.has((b.rgba[i] << 16) | (b.rgba[i + 1] << 8) | b.rgba[i + 2])) xs.push(x); }
          assert(xs.length, e.key + ': disconnected standing leg'); centers.push(xs.reduce((a, x) => a + x, 0) / xs.length);
        }
        assert(Math.max(...centers) - Math.min(...centers) <= 2, e.key + ': bent standing knee'); standing++;
      }
    }
    if (!['robe', 'dress', 'cloak'].includes(n.coat) && !['merchant', 'fold_trader', 'salt_trader', 'apple_trader'].includes(e.key)) continue;
    for (const direction of ['S', 'SE']) for (const [clipId, c] of Object.entries(catalog.clips)) for (let frameIndex = 0; frameIndex < c.n; frameIndex++) {
      const control = structuredClone(p); control.layers.find(l => l.id === 'npc_cel').script = script.replace('leg(-1,true);leg(1,false);', '');
      assert.notEqual(control.layers.find(l => l.id === 'npc_cel').script, script);
      const actual = renderFrame(p, { clipId, direction, frameIndex }), without = renderFrame(control, { clipId, direction, frameIndex, noCache: true });
      for (let y = 67; y <= 78; y++) for (let x = direction === 'S' ? 43 : 46; x <= 53; x++) {
        const i = (y * 96 + x) * 4;
        assert.deepEqual(actual.rgba.subarray(i, i + 4), without.rgba.subarray(i, i + 4), `${e.key}/${clipId}/${direction}/${frameIndex}: legs over closed garment`);
      }
      covered++;
    }
  }
  console.log(`NPC regressions: ${steady} steady walk heads, ${standing} straight standing legs, ${covered} garment/leg controls; old assignments, world and artwork preserved`);
})().catch(e => { console.error(e); process.exitCode = 1; });
