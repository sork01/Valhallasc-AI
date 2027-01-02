// Run from the repository root with node tests/creature-fit.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fits, fitEnemy } from '../scripts/figures3d/creatures/fit.mjs';

for (const [kind, [y, w, depth, layers, z = 0]] of Object.entries(fits)) {
  const project = JSON.parse(readFileSync('scripts/figures3d/creatures/3dm/' + kind + '.json'));
  const bytes = gunzipSync(readFileSync('client/assets/creatures3d/' + kind + '.bin'));
  const head = JSON.parse(bytes.toString('utf8', 4, 4 + bytes.readUInt32LE(0)));
  assert.equal(head.kind, kind);
  assert(head.b.length <= 52 && head.nv < 65536 && head.ni % 3 === 0);
  for (const id of layers.split(' ')) assert(project.parts.some(p => p.id === id), kind + '/' + id);

  // Sample both sides, a point within the front fade, and the back and waist.
  const V = [[-.43*w, y, z+w], [.43*w, y, z+w], [0, y, z+.2*w], [0, y, z-w], [0, y-w, z+w],
    [0, y, z+w], [.43*w, y+.14*w, z+w], [.43*w, y+.56*w, z+w]];
  const mesh = { V, N: V.map(() => [0, 0, 1]), I: [[0, 1, 2]] };
  const make = name => ({ name, hi: [w, y+w, z+w], f: Object.assign((x, y, z) => z, { mesh: () => [mesh] }) });
  const rig = { parts: layers.split(' ').map(make) };
  const hand = make('hand');
  rig.parts.push(hand);
  fitEnemy(kind, rig);
  assert.equal(hand.f.mesh()[0], mesh);
  for (const part of rig.parts.slice(0, -1)) {
    const m = part.f.mesh()[0];
    assert.equal(m.bind, V);
    assert.equal(m.I, mesh.I);
    for (const i of [0, 1]) assert(Math.abs(m.V[i][2] - V[i][2] - depth) < 1e-6);
    for (const i of [3, 4]) assert.deepEqual(m.V[i], V[i]);
    const lift = i => m.V[i][2] - V[i][2];
    assert(lift(5) > .3 * depth && lift(5) < .65 * depth, kind + ' centre seam');
    // A round crown falls away more slowly near the peak than a cone.
    assert(depth - lift(6) < (depth - lift(7)) / 8, kind + ' curvature');
    m.V.forEach((v, i) => {
      assert(Math.abs(part.f(...v) - V[i][2]) < .0003, kind);
      assert(Math.abs(Math.hypot(...m.N[i]) - 1) < 1e-6);
    });
  }
}
console.log('Checked fitted enemy surfaces and attachments:', Object.keys(fits).length);
