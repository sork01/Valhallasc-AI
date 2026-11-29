// (Mothkin copy of the Tidekin saver; use this, not build.mjs --refresh, which goes through the running app.)
// Re-renders one saved project's three layers and writes its file directly, one project per process:
//   node save.mjs <0-9> [--check-only]
// This keeps the running SpriteMaker's memory out of it (it holds whole projects it has served). The file is normalized
// by SpriteMaker's own schema, written compact, and checked frame by frame against the game compositor.
import fs from 'node:fs';
import {encodeCelRle, normalizeProject} from '../../../shared/engine/schema.js';
import {renderFrame} from '../../../shared/engine/renderer.js';
import {loadGame, loadCharacter, composite, poses} from './compositor.mjs';
const receipt = JSON.parse(fs.readFileSync('projects-reimagined.json'));
const study = receipt.studies[+process.argv[2]], checkOnly = process.argv.includes('--check-only');
const file = `../../projects/${study.projectId}.json`;
const FACING = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];
let project = JSON.parse(fs.readFileSync(file));
if (project.updatedAt !== study.updatedAt) throw new Error(`${study.name} was edited in SpriteMaker (${project.updatedAt}); not overwriting`);
const ids = Object.fromEntries(project.clips.map(c => [c.name, c.id])), game = loadGame({patched: true});
const dressed = await loadCharacter(game, study.job, study.gender);
const bare = await loadCharacter(game, study.job, study.gender, {[`${study.job.toLowerCase()}Armor`]: 'none', [`${study.job.toLowerCase()}Weapon`]: 'none'});
if (Object.values(bare.equipment).some(v => v !== 'none')) throw new Error('Bare look still wears ' + JSON.stringify(bare.equipment));
const wings = bare.source.parts.mothkin_wings, NOTHING = {x: 0, y: 0, w: 0, h: 0, pixels: new Uint8ClampedArray(0), z: new Uint16Array(0)};
const noWings = new Proxy({}, {get: () => NOTHING});
const cel = rgba => ({rle: encodeCelRle(rgba, 160, 160)});
const delta = (base, next) => {
  const out = new Uint8ClampedArray(next.length);
  for (let k = 0; k < next.length; k += 4) if (base[k] !== next[k] || base[k + 1] !== next[k + 1] || base[k + 2] !== next[k + 2] || base[k + 3] !== next[k + 3]) {
    if (!next[k + 3]) throw new Error('A layer would need to erase pixels');
    out.set(next.subarray(k, k + 4), k);
  }
  return out;
};
if (!checkOnly) {
  const layers = {moth_body: {}, moth_wings: {}, equipment: {}};
  for (const pose of poses(dressed.meta)) {
    bare.source.parts.mothkin_wings = noWings;
    const body = composite(bare, bare.traits, pose);
    bare.source.parts.mothkin_wings = wings;
    const naked = composite(bare, bare.traits, pose), full = composite(dressed, dressed.traits, pose);
    const at = `${ids[pose.clip]}:${FACING[pose.d]}:${pose.i}`;
    layers.moth_body[at] = cel(body); layers.moth_wings[at] = cel(delta(body, naked)); layers.equipment[at] = cel(delta(naked, full));
  }
  for (const [id, cels] of Object.entries(layers)) {
    const layer = project.layers.find(l => l.id === id);
    if (!layer) throw new Error('Layer missing: ' + id);
    layer.cels = cels;
  }
  project.updatedAt = new Date().toISOString();
  project = normalizeProject(project);
} else project = normalizeProject(project);
let frames = 0;
for (const pose of poses(dressed.meta)) {
  const want = composite(dressed, dressed.traits, pose), got = renderFrame(project, {clipId: ids[pose.clip], direction: FACING[pose.d], frameIndex: pose.i}).rgba;
  if (!want.every((v, i) => v === got[i])) throw new Error(`Render differs from the compositor: ${study.name} ${pose.clip}/${pose.d}/${pose.i}`);
  frames++;
}
if (!checkOnly) {
  // Nothing may have touched the file while this ran.
  if (JSON.parse(fs.readFileSync(file)).updatedAt !== study.updatedAt) throw new Error(`${study.name} changed while rendering; not overwriting`);
  fs.writeFileSync(file + '.tmp', JSON.stringify(project));
  fs.renameSync(file + '.tmp', file);
  Object.assign(study, {updatedAt: project.updatedAt, refreshed: new Date().toISOString().slice(0, 10)});
  fs.writeFileSync('projects-reimagined.json', JSON.stringify(receipt, null, 2));
}
console.log(study.name, checkOnly ? 'checked' : 'saved', frames, 'frames match the compositor');
