// A stranded person with an escort quest is drawn as the player they become when the journey starts. The server
// (escort_look_tests.rs) pins every escort's look to tests/fixtures/escort-looks.txt; this builds the same looks on the
// client from each person's own definition and the item catalog, and demands they match field for field.
// MUTATE=level|gender|hair|class must fail (a wrong cloak level, a flipped body, a wrong hair, a wrong class).
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const sandbox = { console }; sandbox.window = sandbox; vm.createContext(sandbox);
for (const f of ['items.js', 'world.js', 'escort-look.js']) vm.runInContext(fs.readFileSync(path.join(root, 'client', f), 'utf8'), sandbox, { filename: f });
const fixture = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/escort-looks.txt'), 'utf8'));
const M = sandbox.WORLD_MAP, people = [];
for (const z of [M, ...M.zones]) for (const n of z.npcs || []) if (n.escort) people.push(n);
const mutate = process.env.MUTATE || '';
const items = sandbox.WORLD_ITEMS;
const dress = n => {
  const copy = { ...n, escort: { ...n.escort } };
  if (mutate === 'level') copy.escort.level += 5;
  if (mutate === 'gender') copy.escort.female = !copy.escort.female;
  if (mutate === 'hair') copy.escort.hairColor = (copy.escort.hairColor + 1) % 8;
  if (mutate === 'class') copy.escort.class = copy.escort.class === 'mage' ? 'priest' : 'mage';
  return copy;
};
let checks = 0;
assert.ok(people.length >= 6, `the six escort people are in the world data (${people.length})`);
assert.deepStrictEqual(people.map(n => n.id).sort(), Object.keys(fixture).sort(), 'every escort person is in the server fixture and the other way round');
for (const n of people) {
  const built = JSON.parse(JSON.stringify(sandbox.EscortLook.lookOf(dress(n), items))), want = fixture[n.id];   // a plain copy: the vm's objects have another prototype
  assert.deepStrictEqual(built, want, `${n.id}: the client look differs from the server's`);
  checks++;
}
// Some of the six really do wear a cloak, so the cloak rule is exercised and not vacuously equal.
assert.ok(Object.values(fixture).some(l => l.cloak !== 'none') && Object.values(fixture).some(l => l.cloak === 'none'), 'both a cloaked and an uncloaked escort exist');
console.log(`escort-look: ${checks} looks match the server fixture${mutate ? ` (MUTATE=${mutate} should have failed)` : ''}`);
