// The mount projects in SpriteMaker (make_mount_sprites.py build | export call this; one mount per process).
//   node spritemaker_mounts.mjs save <mount> <dumpdir> [--replace]   writes the project from the rendered frames
//   node spritemaker_mounts.mjs render <mount> <out.rgba>            reads the saved project back (editor edits included)
// Project files are written with SpriteMaker's own schema, directly, so the running app never holds a large batch.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const SM = process.env.SPRITEMAKER_DIR || path.join(os.homedir(), 'webserver/www/spritemaker');
const {createDefaultProject, normalizeProject, encodeCelRle} = await import(path.join(SM, 'shared/engine/schema.js'));
const {renderFrame} = await import(path.join(SM, 'shared/engine/renderer.js'));

const here = path.dirname(fileURLToPath(import.meta.url));
const receiptFile = path.join(here, 'spritemaker-mounts.json');
const copies = path.join(here, 'spritemaker-projects');
const live = id => path.join(SM, 'data/projects', `${id}.json`);
const FACING = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];
const CLIPS = [['idle', 4, 4], ['run', 11, 8]];
const SIZE = 160 * 160 * 4;
const order = () => CLIPS.flatMap(([clip, , n]) => FACING.flatMap(facing => Array.from({length: n}, (_, k) => ({clip, facing, k}))));
const receipt = fs.existsSync(receiptFile) ? JSON.parse(fs.readFileSync(receiptFile)) : {};
const [command, mount, target] = process.argv.slice(2);
const known = receipt[mount];

const draw = (project, pose) => renderFrame(project, {clipId: pose.clip, direction: pose.facing, frameIndex: pose.k, noCache: true}).rgba;

if (command === 'save') {
  const info = JSON.parse(fs.readFileSync(path.join(target, 'frames.json')));
  const raw = fs.readFileSync(path.join(target, 'frames.rgba'));
  const poses = order();
  if (raw.length !== poses.length * SIZE) throw new Error('The dump has the wrong size');
  const cels = {};
  poses.forEach((p, i) => { cels[`${p.clip}:${p.facing}:${p.k}`] = {rle: encodeCelRle(new Uint8ClampedArray(raw.subarray(i * SIZE, (i + 1) * SIZE)), 160, 160)}; });
  let project;
  if (known && fs.existsSync(live(known.projectId))) {
    project = JSON.parse(fs.readFileSync(live(known.projectId)));
    if (project.updatedAt !== known.updatedAt && !process.argv.includes('--replace')) throw new Error(`${known.name} was edited in SpriteMaker (${project.updatedAt}); use export to keep the edits, or build --replace`);
  } else {
    project = createDefaultProject({
      ...(known ? {id: known.projectId} : {}), name: `Valhalla Mount — ${info.title}`, tags: ['valhalla', 'mount', mount],
      canvas: {width: 160, height: 160, anchor: [80, 119], supersample: 1, directions: 8},
      layers: [{id: 'mount', name: `${info.title} (rendered by scripts/mount_art.py)`, type: 'raster', slot: 'body', zOrder: 0}],
      clips: CLIPS.map(([name, fps, frameCount]) => ({id: name, name, fps, frameCount, loop: 'forward', boxes: {}})),
      postProcess: {outline: {mode: 'none'}, cleanup: {removeOrphans: false, removeJaggies: false}, quantize: {enabled: false}},
    });
  }
  project.palette.colors = info.palette;
  project.layers.find(l => l.id === 'mount').cels = cels;
  project.brief = `${info.title} mount for Valhalla, redrawn for sharpness (owner request: every mount, sharp sprites). Same contract as the class atlases: 160×160, foot anchor [80,119], eight facings named by what is seen (game rows S,SW,W,NW,N,NE,E,SE), idle 4 at 4 fps and run 8 at 11 fps; the run plays forwards. Hard cel bands, 1 px ink contour, a contour between overlapping parts, eyes and thin details placed on the pixel grid. The game seats the rider pixel by pixel on a depth atlas that comes from the 3D model (scripts/mount_art.py + mount_sharp.py): colour edits made here are kept by make_mount_sprites.py export; added pixels take the nearest depth. Source colours of the coat ramp must stay exact for the rebirth tints.`;
  project.updatedAt = new Date().toISOString();
  project = normalizeProject(project);
  poses.forEach((p, i) => {
    if (!Buffer.from(draw(project, p)).equals(raw.subarray(i * SIZE, (i + 1) * SIZE))) throw new Error(`SpriteMaker draws ${mount} ${p.clip}/${p.facing}/${p.k} differently`);
  });
  const text = JSON.stringify(project);
  fs.writeFileSync(live(project.id) + '.tmp', text);
  fs.renameSync(live(project.id) + '.tmp', live(project.id));
  fs.mkdirSync(copies, {recursive: true});
  fs.writeFileSync(path.join(copies, `${project.id}.json`), text);
  const fresh = fs.existsSync(receiptFile) ? JSON.parse(fs.readFileSync(receiptFile)) : {};
  fresh[mount] = {projectId: project.id, name: project.name, frames: poses.length, updatedAt: project.updatedAt};
  fs.writeFileSync(receiptFile, JSON.stringify(fresh, null, 2) + '\n');
  console.log(`saved ${project.name} ${project.id}: ${poses.length} frames match, ${Math.round(text.length / 1e4) / 100} MB`);
} else if (command === 'render') {
  if (!known) throw new Error(`${mount} has no SpriteMaker project yet: run build first`);
  // The saved project in the app wins (it holds editor edits); the committed copy serves a machine without it.
  const copy = path.join(copies, `${known.projectId}.json`);
  const file = fs.existsSync(live(known.projectId)) ? live(known.projectId) : copy;
  const text = fs.readFileSync(file, 'utf8');
  const project = normalizeProject(JSON.parse(text));
  fs.writeFileSync(target, Buffer.concat(order().map(p => Buffer.from(draw(project, p)))));
  if (file !== copy) fs.writeFileSync(copy, text);
  if (project.updatedAt !== known.updatedAt) {
    known.updatedAt = project.updatedAt;
    fs.writeFileSync(receiptFile, JSON.stringify(receipt, null, 2) + '\n');
  }
  console.log(known.projectId);
} else throw new Error('save <mount> <dumpdir> [--replace] | render <mount> <out.rgba>');
