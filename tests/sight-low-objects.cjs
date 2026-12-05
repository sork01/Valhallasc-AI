// The client's sight check must answer like the server's: low scenery (world/low-objects.txt) is seen over.
// MUTATE=1 makes the client look at every object, and must fail.
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const field = fs.readFileSync(path.join(root, 'client/field.js'), 'utf8');
const server = JSON.parse(fs.readFileSync(path.join(root, 'world/low-objects.txt'), 'utf8'));
const list = field.match(/const LOW_OBJECTS = new Set\((\[.*?\])\);/)[1];
const client = JSON.parse(list.replace(/'/g, '"'));
assert.deepStrictEqual(client, server, 'client and server low lists differ');
let source = field.match(/  function segmentFree\(a, b[\s\S]*?\n  }\n/)[0];
if (process.env.MUTATE) source = source.replace('sight && LOW_OBJECTS.has(o.kind)', 'false');
let objects = [];
const { segmentFree, sightFree } = new Function('LOW_OBJECTS', 'nearObjects',
  `${source}; ${field.match(/const sightFree = .*;/)[0]} return { segmentFree, sightFree };`)(new Set(client), () => objects);
const a = { x: 2, y: 5 }, b = { x: 8, y: 5 };
for (const [kind, seen] of [['rock', true], ['bush', true], ['campfire', true], ['tree', false], ['cairn_boulder', false], ['water', false], ['lava', false], ['void', false]]) {
  objects = [{ kind, x: 5, y: 5, r: .8 }];
  assert.strictEqual(sightFree(a, b), seen, `${kind} sight`);
  assert.strictEqual(segmentFree(a, b), false, `${kind} still stops a walker`);
}
objects = [{ kind: 'wall', x: 5, y: 5, r: 0, width: 1, depth: 3 }];
assert.strictEqual(sightFree(a, b), false, 'wall sight');
for (const use of ['sightFree(point, target)', 'sightFree(here, at)', 'sightFree(own, at)']) assert(field.includes(use), use);
console.log('sight low objects: ok');
