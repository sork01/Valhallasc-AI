// Saves one reconstructed Human into SpriteMaker: node save.mjs <0-9>   (one project per process)
// The project file is written directly with SpriteMaker's own schema, so the running app never has to hold ten large
// projects. Layers: the new body and the class's starting gear. Frames are drawn by the game's own compositor; the new
// death frames of the gear are put in memory only. No game file is written.
import fs from 'node:fs';
import {decodePng} from '../../../shared/engine/png.js';
import {createDefaultProject, normalizeProject, encodeCelRle} from '../../../shared/engine/schema.js';
import {renderFrame} from '../../../shared/engine/renderer.js';
import {loadGame, loadCharacter, composite, poses, sourceHashes, JOBS, BODIES} from './compositor.mjs';
const FACING = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];      // game atlas row d -> what is seen
const index = +process.argv[2];
const job = JOBS[index >> 1], gender = BODIES[index & 1];
if (!job || !gender) throw new Error('Which one? 0-9');
const stem = (job === 'Warrior' ? 'warrior_layered' : job.toLowerCase()) + (gender === 'female' ? '_f' : '');
const receiptFile = 'projects-human.json';
const receipt = fs.existsSync(receiptFile) ? JSON.parse(fs.readFileSync(receiptFile)) : {studies: []};
const known = receipt.studies.find(s => s.job === job && s.gender === gender);
const title = `Human ${job} — ${gender === 'female' ? 'Female' : 'Male'} (Reconstruction)`;
const before = sourceHashes(), game = loadGame();
const dressed = await loadCharacter(game, job, gender);
const bare = await loadCharacter(game, job, gender, {[`${job.toLowerCase()}Armor`]: 'none', [`${job.toLowerCase()}Weapon`]: 'none'});
if (Object.values(bare.equipment).some(v => v !== 'none')) throw new Error('The bare look still wears ' + JSON.stringify(bare.equipment));
if (dressed.equipment.head !== 'none') throw new Error('A starting head piece would need the fall\'s head poses');

// The art's own colours, as drawn: without this the creator's first hair colour would be painted over it (for the
// Warrior that is a dark grey-purple, not the sprite's brown).
dressed.tint = new Map(); bare.tint = new Map();

// The starting gear's new death frames, replacing the released ones in memory.
const falls = JSON.parse(fs.readFileSync(`valhalla/die/${stem}_human_die.txt`)).parts;
let replaced = 0;
for (const [slot, id] of Object.entries(dressed.equipment)) {
  if (id === 'none') continue;
  const part = `${slot}_${id}`, colour = decodePng(fs.readFileSync(`valhalla/die/${falls[part].png}`)), depth = decodePng(fs.readFileSync(`valhalla/die/${falls[part].depth}`));
  const frames = dressed.source.parts[part];
  for (let d = 0; d < 8; d++) for (let i = 0; i < 8; i++) {
    const at = (x, y) => ((d * 160 + y) * 1280 + i * 160 + x) * 4;
    let x0 = 160, y0 = 160, x1 = -1, y1 = -1;
    for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) if (colour.rgba[at(x, y) + 3]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const w = Math.max(0, x1 - x0 + 1), h = Math.max(0, y1 - y0 + 1), pixels = new Uint8ClampedArray(w * h * 4), z = new Uint16Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const from = at(x0 + x, y0 + y);
      pixels.set(colour.rgba.subarray(from, from + 4), (y * w + x) * 4);
      z[y * w + x] = depth.rgba[from] * 256 + depth.rgba[from + 1];
    }
    frames[`die/${d}/${i}`] = w ? {x: x0, y: y0, w, h, pixels, z} : {x: 160, y: 160, w: 0, h: 0, pixels, z};
    replaced++;
  }
}

// The Hunter's bow arm is posed differently from the release, so its starting gear is redrawn for the other clips too
// (body/posed.py): again replaced in memory only.
let posed = 0;
const REPOSED = false;      // body/bowfix.py is off: the starting gear is the game's own again
if (REPOSED && job === 'Hunter') for (const [slot, id] of Object.entries(dressed.equipment)) {
  if (id === 'none') continue;
  const part = `${slot}_${id}`, colour = decodePng(fs.readFileSync(`valhalla/posed/${stem}_${part}.png`)), depth = decodePng(fs.readFileSync(`valhalla/posed/${stem}_${part}_depth.png`));
  const frames = dressed.source.parts[part];
  ['idle', 'walk', 'attack', 'hurt'].forEach((clip, c) => {
    for (let d = 0; d < 8; d++) for (let i = 0; i < dressed.meta.clips[clip].n; i++) {
      const at = (x, y) => (((c * 8 + d) * 160 + y) * 1280 + i * 160 + x) * 4;
      let x0 = 160, y0 = 160, x1 = -1, y1 = -1;
      for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) if (colour.rgba[at(x, y) + 3]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      const w = Math.max(0, x1 - x0 + 1), h = Math.max(0, y1 - y0 + 1), pixels = new Uint8ClampedArray(w * h * 4), z = new Uint16Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const from = at(x0 + x, y0 + y);
        pixels.set(colour.rgba.subarray(from, from + 4), (y * w + x) * 4);
        z[y * w + x] = depth.rgba[from] * 256 + depth.rgba[from + 1];
      }
      frames[`${clip}/${d}/${i}`] = w ? {x: x0, y: y0, w, h, pixels, z} : {x: 160, y: 160, w: 0, h: 0, pixels, z};
      posed++;
    }
  });
}

const cel = rgba => ({rle: encodeCelRle(rgba, 160, 160)});
const delta = (base, next) => {
  const out = new Uint8ClampedArray(next.length);
  for (let k = 0; k < next.length; k += 4) if (base[k] !== next[k] || base[k + 1] !== next[k + 1] || base[k + 2] !== next[k + 2] || base[k + 3] !== next[k + 3]) {
    if (!next[k + 3]) throw new Error('A layer would need to erase pixels');
    out.set(next.subarray(k, k + 4), k);
  }
  return out;
};
const meta = dressed.meta, layers = {human_body: {}, equipment: {}}, expected = [];
for (const pose of poses(meta)) {
  const naked = composite(bare, bare.traits, pose), full = composite(dressed, dressed.traits, pose);
  const key = `${pose.clip}:${FACING[pose.d]}:${pose.i}`;
  layers.human_body[key] = cel(naked); layers.equipment[key] = cel(delta(naked, full));
  expected.push([pose, full]);
}

const brief = `Playable Human ${gender} ${job} for Valhalla, reconstructed from the ground up (owner request: a full reconstruction, the equipment must still fit, and no bendy knees when dying). New lofted torso, shaped arms and legs, hands with thumbs, soft boots, ears, lock-built hair, and a face of its own for the class, placed pixel by pixel. Same joint rig, canvas and contract as the live game: 160×160, foot anchor [80,119], 8 facings (named by what is seen; game rows are S,SW,W,NW,N,NE,E,SE), idle 6 / walk 8 / attack 8 / hurt 4 / die 8, attack timing ${JSON.stringify(meta.attack)}. The fall is new and stiff-legged: both knees are straight in all eight frames. Layers: Human body, and the starting gear ${JSON.stringify(dressed.equipment)} (hide it to see the bare character). Rendering style: the game's dark contours and hard cel bands; each class keeps its own colours. Editable source: data/exports/human-race-20261129/body/human_body.py (fall: body/death.py). Saved in SpriteMaker only; nothing is installed in the game.`;
let project;
const file = id => `../../projects/${id}.json`;
if (known) {
  const current = JSON.parse(fs.readFileSync(file(known.projectId)));
  if (current.updatedAt !== known.updatedAt) throw new Error(`${title} was edited in SpriteMaker (${current.updatedAt}); not overwriting`);
  project = current;
} else {
  project = createDefaultProject({
    name: title, tags: ['human', 'playable', 'valhalla', 'reconstruction', job.toLowerCase(), gender],
    canvas: {width: 160, height: 160, anchor: [80, 119], supersample: 1, directions: 8},
    layers: [{id: 'human_body', name: 'Human body', type: 'raster', slot: 'body', zOrder: 0},
      {id: 'equipment', name: 'Starting gear (game art, new fall)', type: 'raster', slot: 'body', zOrder: 1}],
    clips: Object.entries(meta.clips).map(([name, c]) => ({id: name, name, fps: c.fps, frameCount: c.n, loop: ['idle', 'walk'].includes(name) ? 'forward' : 'once', boxes: {}})),
    postProcess: {outline: {mode: 'none'}, cleanup: {removeOrphans: false, removeJaggies: false}, quantize: {enabled: false}},
  });
}
for (const [id, cels] of Object.entries(layers)) project.layers.find(l => l.id === id).cels = cels;
project.brief = REPOSED && job === 'Hunter' ? brief.replace('Same joint rig, canvas and contract as the live game', 'Same joint rig, canvas and contract as the live game, except the bow arm: elbow back, hand farther out and the bow turned in the grip so it no longer passes through the arm (body/bowfix.py)') : brief;
project.updatedAt = new Date().toISOString();
project = normalizeProject(project);
const ids = Object.fromEntries(project.clips.map(c => [c.name, c.id]));
for (const [pose, want] of expected) {
  const got = renderFrame(project, {clipId: ids[pose.clip], direction: FACING[pose.d], frameIndex: pose.i}).rgba;
  if (!want.every((v, i) => v === got[i])) throw new Error(`SpriteMaker draws it differently: ${title} ${pose.clip}/${pose.d}/${pose.i}`);
}
if (JSON.stringify(before) !== JSON.stringify(sourceHashes())) throw new Error('A game file changed during the run');
fs.writeFileSync(file(project.id) + '.tmp', JSON.stringify(project));
fs.renameSync(file(project.id) + '.tmp', file(project.id));
const row = {projectId: project.id, job, gender, name: title, frames: expected.length, equipment: dressed.equipment, updatedAt: project.updatedAt};
if (known) Object.assign(known, row); else receipt.studies.push(row);
fs.writeFileSync(receiptFile, JSON.stringify(receipt, null, 2));
console.log(title, project.id, expected.length, 'frames match,', replaced, 'gear fall frames,', posed, 'reposed gear frames,', Math.round(fs.statSync(file(project.id)).size / 1e5) / 10, 'MB');
