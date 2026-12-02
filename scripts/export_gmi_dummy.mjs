#!/usr/bin/env node
// Reproduce the GM Island Training Dummy sheet from its pinned SpriteMaker save (client/assets/gmi_dummy.png + .txt).
//   node scripts/export_gmi_dummy.mjs pin <project id>   copy the save from SpriteMaker and pin it
//   node scripts/export_gmi_dummy.mjs export             draw the sheet from the pinned save
//   node scripts/export_gmi_dummy.mjs verify             check the installed sheet against the pinned save (draws it once)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const pinFile = path.join(root, 'scripts/spritemaker-gmi-dummy.json');
const CLIPS = { idle: { row: 0, n: 6, fps: 6 }, hurt: { row: 1, n: 4, fps: 10 } };
const spritemaker = process.env.SPRITEMAKER_DIR || '/home/serveperry/webserver/www/spritemaker';
export async function run(command = 'verify', id) {
  if (command === 'pin') {
    const data = fs.readFileSync(path.join(spritemaker, 'data/projects', id + '.json')), project = JSON.parse(data);
    assert.deepEqual([project.canvas.width, project.canvas.height], [128, 160]);
    fs.copyFileSync(path.join(spritemaker, 'data/projects', id + '.json'), path.join(root, 'scripts/spritemaker-projects', id + '.json'));
    fs.writeFileSync(pinFile, JSON.stringify({ project: id, updatedAt: project.updatedAt, projectSha256: sha(data), frame: [128, 160], anchor: project.canvas.anchor, clips: CLIPS }, null, 2) + '\n');
    console.log('pinned', id); return;
  }
  assert(['export', 'verify'].includes(command), 'Use pin, export or verify');
  const pin = JSON.parse(fs.readFileSync(pinFile));
  const data = fs.readFileSync(path.join(root, 'scripts/spritemaker-projects', pin.project + '.json')), project = JSON.parse(data);
  assert.equal(sha(data), pin.projectSha256, 'the pinned save changed');
  const engine = path.join(spritemaker, 'shared/engine');
  const { renderFrame } = await import(pathToFileURL(path.join(engine, 'renderer.js')));
  const { encodePngRgba, decodePng } = await import(pathToFileURL(path.join(engine, 'png.js')));
  const [fw, fh] = pin.frame, W = fw * 6, H = fh * 2, rgba = new Uint8Array(W * H * 4);
  for (const [clipId, c] of Object.entries(CLIPS)) for (let f = 0; f < c.n; f++) {
    const b = renderFrame(project, { clipId, direction: 'S', frameIndex: f, noCache: true });
    assert.deepEqual([b.width, b.height], [fw, fh]);
    for (let y = 0; y < fh; y++) rgba.set(b.rgba.subarray(y * fw * 4, (y + 1) * fw * 4), ((c.row * fh + y) * W + f * fw) * 4);
  }
  const meta = { frame: pin.frame, anchor: pin.anchor, clips: CLIPS, project: { id: pin.project, updatedAt: pin.updatedAt, sourceSha256: pin.projectSha256 }, atlasRgbaSha256: sha(rgba) };
  const assets = process.env.GMI_DUMMY_ASSETS || path.join(root, 'client/assets');
  const png = path.join(assets, 'gmi_dummy.png'), txt = path.join(assets, 'gmi_dummy.txt');
  if (command === 'export') { fs.writeFileSync(png, encodePngRgba(W, H, rgba)); fs.writeFileSync(txt, JSON.stringify(meta, null, 2) + '\n'); console.log('export: Training Dummy sheet', W + 'x' + H, meta.atlasRgbaSha256.slice(0, 12)); return; }
  assert.deepEqual(JSON.parse(fs.readFileSync(txt)), meta, 'the installed metadata differs from the pinned save');
  const installed = decodePng(fs.readFileSync(png));
  assert.equal(sha(installed.rgba), meta.atlasRgbaSha256, 'the installed sheet differs from the pinned save');
  console.log('verify: Training Dummy sheet matches its pinned SpriteMaker save');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await run(process.argv[2], process.argv[3]);
