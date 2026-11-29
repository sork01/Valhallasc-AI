// Saves the reimagined Mothkin into SpriteMaker: one project per class and body, with body, wings and equipment on
// separate raster layers, rendered through the patched game compositor. Safe to rerun (see projects.json).
import fs from 'node:fs';
import {PixelBuffer} from '../../../shared/engine/canvas.js';
import {encodePngRgba} from '../../../shared/engine/png.js';
import {encodeCelRle} from '../../../shared/engine/schema.js';
import {renderFrame} from '../../../shared/engine/renderer.js';
import {loadGame, loadCharacter, composite, poses, sourceHashes, JOBS, BODIES} from './compositor.mjs';
const FACING = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];   // game atlas row d -> what is seen
const STYLE = 'ref_mx0dx40r_0okmg';
// Drafts from earlier in the same session (antennae only); their ids are reused so no stray projects remain.
const REUSE = {'Assassin female': 'spr_mx0yrpsq_t0dr1', 'Assassin male': 'spr_mx0ys1jq_3adxt', 'Mage female': 'spr_mx0ysf5h_y31d1'};
async function call(op, params = {}) {
  const r = await fetch('http://localhost:7784/api/call', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({op, params})});
  const d = await r.json();
  if (!r.ok || !d.ok) throw new Error(`${op}: HTTP ${r.status} ${JSON.stringify(d).slice(0, 600)}`);
  return d.result;
}
const get = async id => { const r = await call('project.get', {projectId: id}); return r.project || r; };
const file = 'projects-reimagined.json';
const receipt = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {referenceId: 'ref_mx0yrna6_xq1zg', studies: []};
const save = () => fs.writeFileSync(file, JSON.stringify(receipt, null, 2));
const cel = rgba => ({rle: encodeCelRle(rgba, 160, 160)});
const same = (a, b) => a.every((v, i) => v === b[i]);
const game = loadGame({patched: true});
const NOTHING = {x: 0, y: 0, w: 0, h: 0, pixels: new Uint8ClampedArray(0), z: new Uint16Array(0)};
// `--refresh <label>`: re-render the pixels of the saved projects. It stops at a project edited in SpriteMaker since.
const REFRESH = process.argv.includes('--refresh') ? process.argv[process.argv.indexOf('--refresh') + 1] : null;

for (const job of JOBS) for (const gender of BODIES) {
  const saved = receipt.studies.find(s => s.job === job && s.gender === gender);
  if (saved && (!REFRESH || saved.refreshed === REFRESH)) continue;
  const key = `${job} ${gender}`, title = `Mothkin ${job} — ${gender === 'female' ? 'Female' : 'Male'} (Reimagined)`;
  const dressed = await loadCharacter(game, job, gender);
  const bare = await loadCharacter(game, job, gender, {[`${job.toLowerCase()}Armor`]: 'none', [`${job.toLowerCase()}Weapon`]: 'none'});
  if (Object.values(bare.equipment).some(v => v !== 'none')) throw new Error('Bare look still wears ' + JSON.stringify(bare.equipment));
  const meta = dressed.meta, wings = bare.source.parts.mothkin_wings, noWings = new Proxy({}, {get: () => NOTHING});
  const layers = {body: {}, wings: {}, gear: {}}, expected = [];
  for (const pose of poses(meta)) {
    bare.source.parts.mothkin_wings = noWings;
    const body = composite(bare, bare.traits, pose);
    bare.source.parts.mothkin_wings = wings;
    const naked = composite(bare, bare.traits, pose), full = composite(dressed, dressed.traits, pose);
    const delta = (base, next) => { const out = new Uint8ClampedArray(next.length); for (let k = 0; k < next.length; k += 4) if ([0, 1, 2, 3].some(j => base[k + j] !== next[k + j])) { if (!next[k + 3]) throw new Error('A layer would need to erase pixels'); out.set(next.subarray(k, k + 4), k); } return out; };
    const at = `${pose.clip}:${FACING[pose.d]}:${pose.i}`;
    layers.body[at] = cel(body); layers.wings[at] = cel(delta(body, naked)); layers.gear[at] = cel(delta(naked, full));
    expected.push([pose, full]);
  }

  const write = async (id, ids) => {
    for (const [layerId, part] of [['moth_body', 'body'], ['moth_wings', 'wings'], ['equipment', 'gear']]) {
      const cels = Object.fromEntries(Object.entries(layers[part]).map(([at, v]) => { const [clip, ...rest] = at.split(':'); return [[ids[clip], ...rest].join(':'), v]; }));
      await call('layer.update', {projectId: id, layerId, patch: {cels}});
    }
    const project = await get(id);
    for (const [pose, px] of expected) {
      const shown = renderFrame(project, {clipId: ids[pose.clip], direction: FACING[pose.d], frameIndex: pose.i});
      if (!same(shown.rgba, px)) throw new Error(`Saved render differs from the compositor: ${title} ${pose.clip}/${pose.d}/${pose.i}`);
    }
    return project;
  };
  if (saved) {
    const before = await get(saved.projectId);
    if (before.updatedAt !== saved.updatedAt) throw new Error(`${title} was edited in SpriteMaker (${before.updatedAt}); not overwriting`);
    await call('project.checkpoint', {projectId: saved.projectId, label: `Before: ${REFRESH}`});
    await write(saved.projectId, Object.fromEntries(before.clips.map(c => [c.name, c.id])));
    await call('project.checkpoint', {projectId: saved.projectId, label: REFRESH});
    Object.assign(saved, {refreshed: REFRESH, updatedAt: (await get(saved.projectId)).updatedAt}); save();
    console.log(title, 'refreshed,', expected.length, 'frames match the compositor');
    continue;
  }
  let id = REUSE[key];
  if (!id) { const r = await call('project.create', {name: title, width: 160, height: 160, directions: 8, preset: 'valhalla_cel'}); id = r.project?.id || r.projectId || r.id; }
  let p = await get(id);
  for (const layer of p.layers) await call('layer.remove', {projectId: id, layerId: layer.id});
  await call('project.update', {projectId: id, patch: {name: title, tags: ['mothkin', 'race', 'playable', 'valhalla', 'reimagined', job.toLowerCase(), gender], canvas: {width: 160, height: 160, anchor: [80, 119], supersample: 1}}});
  await call('post.configure', {projectId: id, postProcess: {cleanup: {removeOrphans: false, removeJaggies: false}, quantize: {enabled: false}, outline: {mode: 'none'}}});
  p = await get(id);
  for (const [clip, c] of Object.entries(meta.clips)) {
    const loop = ['idle', 'walk'].includes(clip) ? 'forward' : 'once';
    const have = p.clips.find(x => x.name === clip) || (clip === 'idle' ? p.clips[0] : null);
    if (have) await call('clip.update', {projectId: id, clipId: have.id, patch: {name: clip, frameCount: c.n, fps: c.fps, loop, frameDurations: null}});
    else await call('clip.add', {projectId: id, id: clip, name: clip, frameCount: c.n, fps: c.fps, loop});
  }
  p = await get(id);
  for (const extra of p.clips.filter(c => !meta.clips[c.name])) await call('clip.remove', {projectId: id, clipId: extra.id});
  const ids = Object.fromEntries((await get(id)).clips.map(c => [c.name, c.id]));
  await call('project.set_brief', {projectId: id, brief: `Playable Mothkin ${gender} ${job} for Valhalla, reimagined from the ground up (owner request: the entire character, equipment must fit): large compound eyes, pale wing marks on the cheeks, a fur crest, feathered moth antennae, a pale thorax ruff, chitin hands and feet, and folded eyespot wings. Drawn on the class's own joint rig so every worn layer fits. Rendering STYLE reference ${STYLE} (dark contours, hard cel bands); previous live design ${receipt.referenceId}. Native 160×160, foot anchor [80,119], 8 facings (names are what is seen; game rows are S,SW,W,NW,N,NE,E,SE), idle 6 / walk 8 / attack 8 / hurt 4 / die 8; runtime attack timing ${JSON.stringify(meta.attack)}. Layers: body, wings, starting equipment ${JSON.stringify(dressed.equipment)} (hide it to see the bare character). Editable source: data/exports/mothkin-race-20261128/body/mothkin_body.py. Under headgear the game uses a variant without crest and antennae. Saved in SpriteMaker only; not installed.`});
  for (const [layerId, name, z] of [['moth_body', 'Mothkin body', 0], ['moth_wings', 'Wings', 1], ['equipment', 'Equipment — live game art', 2]])
    await call('layer.add', {projectId: id, id: layerId, name, type: 'raster', slot: 'body', zOrder: z});
  const project = await write(id, ids);
  await call('project.checkpoint', {projectId: id, label: 'Mothkin reimagined'});
  receipt.studies.push({projectId: id, job, gender, name: title, frames: expected.length, equipment: dressed.equipment, updatedAt: project.updatedAt}); save();
  console.log(title, id, expected.length, 'frames match the compositor', fs.statSync(`../../projects/${id}.json`).size);
}
receipt.gameSources = sourceHashes(); save();
console.log('done');
