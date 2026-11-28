#!/usr/bin/env node
// Reproduce the installed artwork from pinned, editable SpriteMaker projects.
// No API calls or editor mutations. Validate the whole selection before writing.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const entries = JSON.parse(fs.readFileSync(path.join(root, 'scripts/spritemaker-enemies.json'))).entries;
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const clips = ['idle', 'walk', 'attack', 'hurt', 'die'];
const assets = path.join(root, 'client/assets');

export async function run(command = 'verify', banks = [], kinds = []) {
  assert(['export', 'verify'].includes(command), 'Use export or verify');
  const selected = entries.filter(e => (!banks.length || banks.includes(e.bank)) && (!kinds.length || kinds.includes(e.kind)));
  assert(selected.length, 'No matching SpriteMaker enemies');
  const engine = path.resolve(process.env.SPRITEMAKER_DIR || '/home/serveperry/webserver/www/spritemaker', 'shared/engine');
  const { renderFrame } = await import(pathToFileURL(path.join(engine, 'renderer.js')));
  const { exportSpritesheet } = await import(pathToFileURL(path.join(engine, 'exporter.js')));
  const { decodePng } = await import(pathToFileURL(path.join(engine, 'png.js')));
  const manifests = new Map(), pending = [], report = [];
  for (const e of selected) {
    const bytes = fs.readFileSync(path.join(root, 'scripts/spritemaker-projects', e.project + '.json'));
    assert.equal(sha(bytes), e.projectSha256, e.kind + ': pinned source changed');
    const p = JSON.parse(bytes);
    assert.equal(p.id, e.project); assert.equal(p.updatedAt, e.updatedAt);
    assert.deepEqual([p.canvas.width, p.canvas.height], e.frame);
    assert.deepEqual(p.canvas.anchor, e.anchor);
    assert.deepEqual(p.canvas.directions, ['E']);
    if (e.variant) assert(p.palette.variants[e.variant], 'Missing variant ' + e.variant);
    if (!manifests.has(e.bank)) manifests.set(e.bank, JSON.parse(fs.readFileSync(path.join(assets, e.bank + '.txt'))));
    const meta = manifests.get(e.bank), profile = meta.kindFrames?.[e.kind] || meta;
    assert(meta.kinds.includes(e.kind));
    assert.deepEqual(profile.frame, e.frame, e.kind + ': native frame');
    assert.deepEqual(profile.anchor, e.anchor, e.kind + ': native anchor');
    assert.deepEqual(meta.clips, e.clips, e.kind + ': runtime timing');
    const [w, h] = e.frame, cells = [];
    let top = h;
    for (const [row, name] of clips.entries()) {
      const c = p.clips[row], spec = e.clips[name];
      assert.equal(c.id, name); assert.equal(spec.row, row);
      assert.equal(c.frameCount, spec.n); assert.equal(c.fps, spec.fps);
      if (c.frameDurations) assert(c.frameDurations.every(ms => Math.abs(ms - 1000 / c.fps) <= 1));
      for (let f = 0; f < spec.n; f++) {
        const b = renderFrame(p, { clipId: name, direction: 'E', frameIndex: f, variant: e.variant });
        const bb = b.boundingBox();
        assert(!bb.empty && bb.x > 0 && bb.y > 0 && bb.x + bb.width < w && bb.y + bb.height < h,
          `${e.kind} ${name} ${f}: empty or border-touching cell`);
        if (name === 'idle') top = Math.min(top, bb.y);
        cells.push({ name, row, f, rgba: b.rgba });
      }
    }
    const packed = exportSpritesheet(p, { layout: 'grid', padding: 0, extrude: 0, trim: false, indexed: false, variant: e.variant });
    assert.deepEqual([packed.width, packed.height], [w * 8, h * 5]);
    if (e.atlasSha256) assert.equal(sha(packed.pngBuffer), e.atlasSha256, e.kind + ': renderer differs from reviewed export');
    const image = decodePng(packed.pngBuffer);
    for (const c of cells) {
      const rgba = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) {
        const offset = ((c.row * h + y) * image.width + c.f * w) * 4;
        rgba.set(image.rgba.subarray(offset, offset + w * 4), y * w * 4);
      }
      assert.equal(sha(rgba), sha(c.rgba), `${e.kind} ${c.name} ${c.f}: packed cell`);
    }
    for (const name of clips) for (let f = e.clips[name].n; f < 8; f++) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
        assert.equal(image.rgba[((e.clips[name].row * h + y) * image.width + f * w + x) * 4 + 3], 0, e.kind + ': unused cell');
    }
    meta.tops ||= {}; meta.tops[e.kind] = e.anchor[1] - top;
    // Keep the source map usable by existing alias tools, and record full provenance separately.
    meta.sprites ||= {}; meta.sprites[e.kind] = e.project;
    meta.spritemakerProjects ||= {};
    meta.spritemakerProjects[e.kind] = { id: e.project, updatedAt: e.updatedAt, name: p.name, variant: e.variant };
    if (e.walkCycle) { meta.walkCycles ||= {}; meta.walkCycles[e.kind] = true; }
    if (entries.filter(x => x.bank === e.bank).length === meta.kinds.length) meta.artStyle = 'spritemaker';
    pending.push([path.join(assets, e.atlas), Buffer.from(packed.pngBuffer)]);
    report.push({ kind: e.kind, bank: e.bank, project: e.project, variant: e.variant, frame: e.frame,
      anchor: e.anchor, top: meta.tops[e.kind], atlasSha256: sha(packed.pngBuffer), cells: cells.length });
  }
  for (const [bank, meta] of manifests) pending.push([path.join(assets, bank + '.txt'), Buffer.from(JSON.stringify(meta, null, 2) + '\n')]);
  // A verify must compare metadata as well as pixels; a stale top breaks portraits/health bars.
  if (command === 'verify') for (const [file, bytes] of pending)
    assert(fs.readFileSync(file).equals(bytes), path.relative(root, file) + ': differs from pinned SpriteMaker source');
  else for (const [file, bytes] of pending) {
    fs.writeFileSync(file + '.tmp', bytes); fs.renameSync(file + '.tmp', file);
  }
  console.log(`${command}: ${selected.length} SpriteMaker atlases, ${selected.length * 34} saved-project cells`);
  return report;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const [command = 'verify', ...filters] = process.argv.slice(2);
  run(command, filters.filter(x => !x.startsWith('kind:')), filters.filter(x => x.startsWith('kind:')).map(x => x.slice(5)))
    .catch(e => { console.error(e); process.exitCode = 1; });
}
