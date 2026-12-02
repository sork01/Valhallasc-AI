// Both the editor poses and the actual game selector must form a repeating walk.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const registry = JSON.parse(fs.readFileSync(path.join(root, 'scripts/spritemaker-enemies.json'))).entries;
const cycles = registry.filter(e => e.walkCycle);
assert.equal(cycles.length, 295, 'Every imported non-slime has a continuous locomotion loop');
const field = process.env.MUTATE_SPRITEMAKER_WALK ? execFileSync('git', ['show', '1bc47793:client/field.js'], { cwd: root, encoding: 'utf8' }) : fs.readFileSync(path.join(root, 'client/field.js'), 'utf8');
const start = field.indexOf('  function slimeFrame('), end = field.indexOf('\n  function drawSlimeSprite', start);
assert(start > 0 && end > start);
const code = field.slice(start, end);
const base = { seed: 0, dead: false, hurtT: 0, state: 'idle', st: 0, recT: 0, hop: 0, hopV: 0, landT: 0, blink: 1 };
for (const e of registry) {
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'client/assets', e.bank + '.txt')));
  const select = new Function('enemySource', 'clamp', code + '; return slimeFrame;')(() => ({ meta }), (v, a, b) => Math.max(a, Math.min(b, v)));
  const actor = { ...base, kind: e.kind };
  if (e.walkCycle) {
    assert.equal(meta.walkCycles[e.kind], true);
    for (let i = 0; i < 64; i++) {
      // Rising, falling and launch snapshots must not reset/skip the authored loop.
      const hops = [{ hop: 0, hopV: 4 }, { hop: .15, hopV: 2 }, { hop: .3, hopV: 0 }, { hop: .15, hopV: -2 }];
      assert.deepEqual(select({ ...actor, ...hops[i % 4] }, (i + .1) / meta.clips.walk.fps), ['walk', i % 8], e.kind + ': consecutive cyclic keys');
    }
    assert.equal(select({ ...actor, landT: .1 }, 0)[0], 'idle', e.kind + ': no legacy landing pose inserted');
    const p = JSON.parse(fs.readFileSync(path.join(root, 'scripts/spritemaker-projects', e.project + '.json')));
    let script = p.layers[0].script;
    if (process.env.MUTATE_WALK_POSES === e.kind) script = JSON.parse(execFileSync('git', ['show', '1bc47793:scripts/spritemaker-projects/' + e.project + '.json'], { cwd: root, encoding: 'utf8' })).layers[0].script;
    if (script.includes('const POSES =')) {
      const a = script.indexOf('const P = '), b = script.indexOf('Object.assign(P, POSES[C][F]);', a);
      // Some models build their walk keys with helpers declared above the poses; evaluate with the project's own definitions.
      const helpers = ['const frac', 'function step8'].map(head => script.split('\n').find(line => line.startsWith(head))).filter(Boolean);
      const { P, POSES } = new Function([...helpers, script.slice(a, b)].join('\n') + '; return {P, POSES};')();
      assert.equal(POSES.walk.length, 8);
      for (const key of ['dx', 'dy', 'tilt']) if (key in P) {
        const values = POSES.walk.map(pose => pose[key] ?? P[key]);
        const range = Math.max(...values) - Math.min(...values);
        assert(range <= (key === 'dy' ? 2.3 : .01), e.kind + ': stable body ' + key + ' (range ' + range + ')');
        for (let f = 0; f < 8; f++) assert(Math.abs(values[f] - values[(f + 1) % 8]) <= 1.11, e.kind + ': seamless body including 7→0');
      }
      // Planted soles advance backwards; returning soles lift. At least one foot supports a biped.
      if ('nl' in P && 'fl' in P && e.kind !== 'ashwing') for (let f = 0; f < 8; f++) {
        const pose = POSES.walk[f];
        assert(pose.nl[1] === 0 || pose.fl[1] === 0, e.kind + ': no airborne walking key');
        for (const foot of ['nl', 'fl']) {
          const next = POSES.walk[(f + 1) % 8][foot], now = pose[foot];
          if (now[1] === 0 && next[1] === 0) assert(next[0] < now[0], e.kind + ': planted foot travels back');
        }
      }
    }
  } else {
    assert(!meta.walkCycles?.[e.kind]);
    assert.deepEqual(select({ ...actor, hop: .1, hopV: 2 }, 0), ['walk', 2]);
    assert.deepEqual(select({ ...actor, hop: .3, hopV: 1 }, 0), ['walk', 3]);
    assert.deepEqual(select({ ...actor, hop: .2, hopV: -2 }, 0), ['walk', 4]);
  }
  assert.equal(select({ ...actor, dead: true, dieT: .2, hurtT: .1, state: 'lunge', hop: .2 }, 0)[0], 'die');
  assert.equal(select({ ...actor, hurtT: .2, state: 'lunge', hop: .2 }, 0)[0], 'hurt');
  assert.equal(select({ ...actor, state: 'lunge', st: .2, hop: .2 }, 0)[0], 'attack');
}
console.log('PASS: 295 editor walk cycles, 18,880 sequential game walk keys, stable bodies/grounded steps; slime hops and combat priority preserved');
