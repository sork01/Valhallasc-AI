// `export` and `verify` draw only new or changed townsfolk sheets. Runs the real exporter on a small scratch copy of three
// catalogue entries, so it draws a handful of sheets and never touches the installed client.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
const read = p => JSON.parse(fs.readFileSync(path.join(root, p)));
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'npc-export-'));
const copy = p => { fs.mkdirSync(path.dirname(path.join(scratch, p)), { recursive: true }); fs.copyFileSync(path.join(root, p), path.join(scratch, p)); };

delete process.env.ALL;
(async () => {
  const catalog = read('scripts/spritemaker-npcs.json');
  catalog.entries = catalog.entries.slice(-3);
  for (const p of ['scripts/export_spritemaker_npcs.mjs', 'client/assets/npcp.txt', 'world/map.txt']) copy(p);
  for (const e of catalog.entries) { copy(`scripts/spritemaker-projects/${e.project}.json`); copy(`client/assets/npcp_${e.design}.png`); }
  fs.writeFileSync(path.join(scratch, 'scripts/spritemaker-npcs.json'), JSON.stringify(catalog));
  const { run } = await import(pathToFileURL(path.join(scratch, 'scripts/export_spritemaker_npcs.mjs')));
  const [a, b, c] = catalog.entries;
  const file = e => path.join(scratch, `client/assets/npcp_${e.design}.png`), manifest = path.join(scratch, 'client/assets/npcp.txt');
  const original = new Map([manifest, ...catalog.entries.map(file)].map(f => [f, fs.readFileSync(f)]));
  const drawn = async () => (await run('export')).filter(v => v.drawn).map(v => v.key);
  const restored = label => { for (const [f, bytes] of original) assert(fs.readFileSync(f).equals(bytes), `${label}: ${path.basename(f)} differs`); };

  const stamps = () => [...original.keys()].map(f => fs.statSync(f).mtimeMs);
  const before = stamps();
  assert.deepEqual(await drawn(), [], 'installed sheets are not drawn again');
  assert.deepEqual(stamps(), before, 'nothing is rewritten when nothing changed');

  fs.rmSync(file(a));
  assert.deepEqual(await drawn(), [a.key], 'only the missing sheet is drawn'); restored('missing sheet');

  fs.writeFileSync(file(b), original.get(file(a)));
  assert.deepEqual(await drawn(), [b.key], 'only the damaged sheet is drawn'); restored('damaged sheet');

  const meta = JSON.parse(original.get(manifest));
  meta.spritemakerProjects[c.design].sourceSha256 = '0'.repeat(64);
  fs.writeFileSync(manifest, JSON.stringify(meta, null, 2) + '\n');
  assert.deepEqual(await drawn(), [c.key], 'only the design whose pinned source changed is drawn'); restored('stale record');

  const bare = JSON.parse(original.get(manifest));
  delete bare.npcOverrides[c.npcIds[0]];
  fs.writeFileSync(manifest, JSON.stringify(bare, null, 2) + '\n');
  assert.deepEqual(await drawn(), [], 'an assignment change draws nothing');
  assert.equal(JSON.parse(fs.readFileSync(manifest)).npcOverrides[c.npcIds[0]], c.design, 'a skipped design still gets its people');

  // A wrong measured height or bounds is noticed from the installed sheet.
  for (const prop of ['tops', 'bounds']) {
    const wrong = JSON.parse(original.get(manifest));
    if (prop === 'tops') wrong.tops[a.design] += 1; else wrong.bounds[a.design][0] += 1;
    fs.writeFileSync(manifest, JSON.stringify(wrong, null, 2) + '\n');
    await assert.rejects(run('verify'), /differs from pinned source/, 'verify refuses wrong ' + prop);
    assert.deepEqual(await drawn(), [a.key], 'export measures wrong ' + prop + ' again'); restored('wrong ' + prop);
  }

  assert.deepEqual((await run('verify')).map(v => v.drawn), [false, false, false], 'verify draws nothing that is installed');
  fs.writeFileSync(file(b), original.get(file(a)));
  await assert.rejects(run('verify'), /differs from pinned source/, 'verify refuses a damaged sheet');
  fs.writeFileSync(file(b), original.get(file(b)));
  process.env.ALL = '1';
  assert.deepEqual((await run('verify')).map(v => v.drawn), [true, true, true], 'ALL=1 draws every design');
  console.log('PASS: export and verify draw only missing, damaged or changed townsfolk sheets; ALL=1 draws all of them');
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => fs.rmSync(scratch, { recursive: true, force: true }));
