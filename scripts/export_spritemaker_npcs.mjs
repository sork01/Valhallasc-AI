#!/usr/bin/env node
// Reproduce native NPC sheets from reviewed, pinned SpriteMaker saves.
// Preview RGBA hashes guard the artwork; exports never read mutable editor state.
// Both commands draw only new or changed designs: a sheet that already holds its pinned source and reviewed pixels is
// checked without drawing it again. ALL=1 draws every design (use after a SpriteMaker renderer change).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const catalog = JSON.parse(fs.readFileSync(path.join(root, 'scripts/spritemaker-npcs.json')));
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
export async function run(command = 'verify') {
  assert(['export', 'verify'].includes(command), 'Use export or verify');
  const engine = path.resolve(process.env.SPRITEMAKER_DIR || '/home/serveperry/webserver/www/spritemaker', 'shared/engine');
  const { renderFrame } = await import(pathToFileURL(path.join(engine, 'renderer.js')));
  const { encodePngRgba, decodePng } = await import(pathToFileURL(path.join(engine, 'png.js')));
  const target = path.join(root, 'client/assets/npcp.txt');
  const meta = JSON.parse(fs.readFileSync(target)), world = JSON.parse(fs.readFileSync(path.join(root, 'world/map.txt')));
  assert.deepEqual(meta.frame, catalog.frame); assert.deepEqual(meta.anchor, catalog.anchor);
  assert.equal(meta.scale, catalog.scale);
  for (const [name, c] of Object.entries(catalog.clips))
    for (const prop of ['row', 'n', 'fps']) assert.equal(meta.clips[name][prop], c[prop]);
  // Each person's zone: the top-level list is zone 0, zones[i] is zone i + 1.
  const zoneOf = new Map([world, ...world.zones].flatMap((z, i) => (z.npcs || []).map(n => [n.id, i])));
  const claimed = new Set(), pending = [], report = [], designs = new Set(), keys = new Set();
  // The record of an installed sheet that still matches the pinned source, the reviewed pixels and its measured top
  // and bounds, otherwise nothing.
  const installed = (e, file) => {
    const known = meta.spritemakerProjects?.[e.design];
    if (!known || known.id !== e.project || known.updatedAt !== e.updatedAt || known.sourceSha256 !== e.projectSha256) return null;
    if (!meta.tops[e.design] || !meta.bounds[e.design] || !fs.existsSync(file)) return null;
    const png = fs.readFileSync(file);
    if (sha(png) !== known.atlasSha256) return null;
    const { rgba } = decodePng(png);
    if (sha(rgba) !== e.atlasRgbaSha256) return null;
    let top = 96, left = 96, right = 0, bottom = 0;
    for (let i = 3; i < rgba.length; i += 4) if (rgba[i]) {
      const x = ((i - 3) / 4) % 768 % 96, y = Math.floor((i - 3) / 4 / 768) % 96;
      top = Math.min(top, y); left = Math.min(left, x); right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
    }
    return meta.tops[e.design] === 90 - top && meta.bounds[e.design].join() === [left, top, right, bottom].join() ? known : null;
  };
  for (const e of catalog.entries) {
    assert(!keys.has(e.key) && !designs.has(e.design), e.key + ': duplicate key or design'); keys.add(e.key); designs.add(e.design);
    const bytes = fs.readFileSync(path.join(root, 'scripts/spritemaker-projects', e.project + '.json'));
    assert.equal(sha(bytes), e.projectSha256, e.key + ': source checksum');
    const p = JSON.parse(bytes);
    assert.equal(p.id, e.project); assert.equal(p.updatedAt, e.updatedAt);
    assert.deepEqual([p.canvas.width, p.canvas.height], catalog.frame);
    assert.deepEqual(p.canvas.anchor, catalog.anchor); assert.deepEqual(p.canvas.directions, catalog.directions);
    const file = path.join(root, 'client/assets/npcp_' + e.design + '.png');
    const known = process.env.ALL === '1' ? null : installed(e, file);
    const w = 768, h = 288, rgba = new Uint8Array(w * h * 4); let top = 96, left = 96, right = 0, bottom = 0;
    for (const [name, c] of Object.entries(catalog.clips)) {
      const clip = p.clips.find(v => v.id === name);
      assert(clip); assert.equal(clip.frameCount, c.n); assert.equal(clip.fps, c.fps);
      assert.equal(clip.loop, 'forward'); assert(!clip.frameDurations, e.key + ': custom timing');
      for (let f = 0; !known && f < c.n; f++) {
        const b = renderFrame(p, { clipId: name, direction: c.direction, frameIndex: f, noCache: true });
        const box = b.boundingBox();
        assert(!box.empty && box.x > 0 && box.y > 0 && box.x + box.width < 96 && box.y + box.height <= 91,
          `${e.key}/${name}/${f}: empty or clipped`);
        top = Math.min(top, box.y); left = Math.min(left, box.x);
        right = Math.max(right, box.x + box.width); bottom = Math.max(bottom, box.y + box.height);
        for (let y = 0; y < 96; y++) rgba.set(b.rgba.subarray(y * 384, (y + 1) * 384), ((c.row * 96 + y) * w + f * 96) * 4);
      }
    }
    let atlasSha256 = known?.atlasSha256;
    if (!known) {
      assert.equal(sha(rgba), e.atlasRgbaSha256, e.key + ': differs from reviewed native artwork');
      const png = Buffer.from(encodePngRgba(w, h, rgba));
      assert.equal(sha(decodePng(png).rgba), e.atlasRgbaSha256, e.key + ': packed pixels');
      pending.push([file, png]); atlasSha256 = sha(png);
    }
    for (const id of e.npcIds) {
      assert(zoneOf.has(id) && !claimed.has(id), id + ': missing or duplicated'); claimed.add(id);
      assert((e.zones || [0]).includes(zoneOf.get(id)), `${e.key}: ${id} is in zone ${zoneOf.get(id)}, outside the entry's zones`);
      (meta.npcOverrides ||= {})[id] = e.design;
    }
    meta.sprites[e.design] = e.project;
    meta.designs[e.design] = { general: false, name: e.name, materials: e.materials, ...(e.spirit ? { species: 'spirit' } : {}), ...(e.species ? { species: e.species } : {}), ...(e.swim ? { species: 'merfolk', swim: e.swim } : {}) };
    if (!known) { meta.tops[e.design] = 90 - top; meta.bounds[e.design] = [left, top, right, bottom]; }
    (meta.spritemakerProjects ||= {})[e.design] = { id: e.project, updatedAt: e.updatedAt, sourceSha256: e.projectSha256, atlasSha256 };
    report.push({ key: e.key, project: e.project, atlasSha256, cells: 20, drawn: !known });
  }
  pending.push([target, Buffer.from(JSON.stringify(meta, null, 2) + '\n')]);
  if (command === 'verify') for (const [file, bytes] of pending)
    assert(fs.readFileSync(file).equals(bytes), path.relative(root, file) + ': differs from pinned source');
  else for (const [file, bytes] of pending) {
    if (fs.existsSync(file) && fs.readFileSync(file).equals(bytes)) continue;
    fs.writeFileSync(file + '.tmp', bytes); fs.renameSync(file + '.tmp', file);
  }
  const drawn = report.filter(v => v.drawn).length;
  console.log(`${command}: ${report.length} native NPC atlases (${drawn} drawn, ${report.length - drawn} already installed), ${drawn * 20} cells drawn, ${claimed.size} placements`);
  return report;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) run(process.argv[2]).catch(e => { console.error(e); process.exitCode = 1; });
