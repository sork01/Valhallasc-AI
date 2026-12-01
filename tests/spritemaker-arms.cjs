// The near (character's right) shoulder and arm of the humanoid SpriteMaker dungeon enemies.
// The owner rejected 11 models whose near shoulder piece sat at a fixed body point (stationary, over the cheek and chest) and
// whose sword or hammer arm bent its elbow up and forward. Every pinned project renders each living key with a probe that
// reads back the arm the script drew (ARMS: drawn shoulder root `a`, unrolled body root `a0`, elbow `el`, hand `h`, pad `pad`).
//   1. the elbow hangs below the line from shoulder to hand (never up and forward, the chicken wing; level is fine when the
//      hand is straight above the shoulder, where both bends sit at the same height)
//   2. the shoulder piece is centred on the arm's root, so it moves with the arm
//   3. the root rolls part of the way to the hand: it is within 4.8 px of the body point and leaves it by 1.2 px or more
//      in some attack key, and the near shoulder is not the same place in every key
// Controls: MUTATE_ARMS=elbow (old fixed bend sign), roll (shoulder pinned to the body point), pad (piece off the joint).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
const registry = JSON.parse(fs.readFileSync(path.join(root, 'scripts/spritemaker-enemies.json'))).entries;
const KINDS = ['solar_emberling', 'solar_crucible_guard', 'solar_ashwarden', 'solar_heliomancer', 'astro_sentinel', 'astro_warden',
  'bloom_guard', 'bloom_thornkeeper', 'thunder_guard', 'thunder_conductor', 'thunder_bastion', 'amber_sentinel', 'amber_curator',
  'null_hauler', 'null_breaker', 'null_bell', 'null_conductor', 'null_hour', 'solstice_guard', 'solstice_watcher', 'solstice_harbinger'];
const NO_PAD = new Set(['thunder_conductor']); // its shoulder piece is a coil placed from armRoot(), not drawn through padAt()
const CLIPS = [['idle', 6], ['walk', 8], ['attack', 8], ['hurt', 4]];
const MUTATE = process.env.MUTATE_ARMS || '';
const engine = path.resolve(process.env.SPRITEMAKER_DIR || '/home/serveperry/webserver/www/spritemaker', 'shared/engine');
const swap = (script, from, to, kind) => { assert.equal(script.split(from).length, 2, kind + ': mutation anchor ' + from); return script.replace(from, to); };

(async () => {
  const { renderFrame } = await import(pathToFileURL(path.join(engine, 'renderer.js')));
  let frames = 0;
  for (const kind of KINDS) {
    const e = registry.find(x => x.kind === kind);
    assert(e, kind + ' is pinned');
    const p = JSON.parse(fs.readFileSync(path.join(root, 'scripts/spritemaker-projects', e.project + '.json')));
    let script = p.layers[0].script;
    assert(script.includes('const ARMS = {}'), kind + ': the script records its arms');
    if (MUTATE === 'elbow') script = swap(script, ': elbowBelow(a, h, L))', ': ik(a, h, L, L, -1))', kind);
    if (MUTATE === 'roll') script = swap(script, '(o && o.roll !== undefined ? o.roll : 0.2)', '0', kind);
    if (MUTATE === 'pad') script = swap(script, 'r.a[0] + off[0]', 'r.a[0] + 14 + off[0]', kind);
    p.layers[0].script = script + "\nif (typeof ARMS !== 'undefined') throw new Error('ARMS' + JSON.stringify(ARMS));";
    const roots = [], leave = [];
    let seen = 0, padded = 0;
    for (const [clip, n] of CLIPS) for (let f = 0; f < n; f++) {
      let arms = null;
      try { renderFrame(p, { clipId: clip, direction: 'E', frameIndex: f, noCache: true }); } catch (err) {
        assert(err.message.startsWith('ARMS'), kind + ' ' + clip + f + ': ' + err.message.slice(0, 120));
        arms = JSON.parse(err.message.slice(4));
      }
      assert(arms && arms.near, kind + ' ' + clip + f + ': the near arm is drawn in every living key');
      const { a, a0, el, h, pad } = arms.near, tag = kind + ' ' + clip + f;
      seen++;
      assert(el[1] <= (a[1] + h[1]) / 2 + 1.2, `${tag}: elbow (${el.map(Math.round)}) above the shoulder-hand line (${a.map(Math.round)} to ${h.map(Math.round)})`);
      const roll = Math.hypot(a[0] - a0[0], a[1] - a0[1]);
      assert(roll <= 4.8, `${tag}: shoulder rolled ${roll.toFixed(1)} px from the body`);
      if (clip === 'attack') leave.push(roll);
      roots.push(a.map((v, i) => v - a0[i]));
      if (!NO_PAD.has(kind)) {
        assert(pad, tag + ': shoulder piece drawn through padAt()');
        const off = Math.hypot(pad[0] - a[0], pad[1] - a[1]);
        assert(off <= 5.5, `${tag}: shoulder piece ${off.toFixed(1)} px from the arm root`);
        padded++;
      }
    }
    assert.equal(seen, 26, kind + ': every living key probed');
    if (!NO_PAD.has(kind)) assert.equal(padded, 26, kind + ': pad in every key');
    assert(Math.max(...leave) >= 1.2, kind + ': the shoulder never leaves its body point in the attack (' + Math.max(...leave).toFixed(2) + ')');
    const spread = [0, 1].map(i => Math.max(...roots.map(r => r[i])) - Math.min(...roots.map(r => r[i])));
    assert(Math.max(...spread) >= 1.5, kind + ': near shoulder is in the same place in every key (spread ' + spread.map(v => v.toFixed(1)) + ')');
    frames += seen;
  }
  console.log(`spritemaker-arms: ${KINDS.length} enemies, ${frames} living keys, elbow, shoulder piece and shoulder roll ok`);
})().catch(err => { console.error(err.message); process.exit(1); });
