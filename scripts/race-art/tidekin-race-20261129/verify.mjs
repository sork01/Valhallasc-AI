// Every pose through the patched game compositor, one character per process: node verify.mjs <Job> <female|male> report.json
// (verify_merge.py adds the ten reports up.)
import fs from 'node:fs';
import path from 'node:path';
import {loadGame, loadCharacter, composite, poses, sourceHashes, JOBS, BODIES} from './compositor.mjs';
const MOTH = path.resolve('../mothkin-race-20261128/valhalla');
const before = sourceHashes(), released = loadGame(), patched = loadGame({patched: true});
const mothOnly = loadGame({patched: true, folders: [MOTH]});      // the earlier Mothkin-only patch and package
const T = {tidekinFrames: 0, empty: 0, edgeContact: 0, headgearFrames: 0, headgearEmpty: 0, humanFrames: 0, humanDiffers: 0, gnomeFrames: 0, gnomeDiffers: 0,
  mothkinFrames: 0, mothkinDiffersFromItsOwnPatch: 0, fallFrames: 0, fallOnOldArt: 0, fallbackFrames: 0, fallbackDiffers: 0, deathArtUnused: 0, deathParts: 0, deathPartsMissing: 0,
  cloakFrames: 0, cloakPixels: 0, tailNotOverCloak: 0, tailThroughBody: 0, tailFrames: 0, tailPixels: 0, tailOffSkinChoice: 0, tailSameAcrossSkins: 0};
const same = (a, b) => a.every((v, i) => v === b[i]);
const edge = px => { for (let k = 3; k < px.length; k += 4) if (px[k]) { const n = (k - 3) / 4, x = n % 160, y = n / 160 | 0; if (!x || !y || x === 159 || y === 159) return true; } return false; };
const nothing = {x: 0, y: 0, w: 0, h: 0, pixels: new Uint8ClampedArray(0), z: new Uint16Array(0)};
const every = frame => new Proxy({}, {get: () => frame});
if (!JOBS.includes(process.argv[2]) || !BODIES.includes(process.argv[3])) throw new Error('Which character?');
for (const job of [process.argv[2]]) for (const gender of [process.argv[3]]) {
  const tide = await loadCharacter(patched, job, gender);
  if (tide.raceBody !== 'tidekin' || tide.raceOver === 'wings') throw new Error('Patch inactive');
  const tier = tide.constructor.TIERS[0];
  const outfit = {head: tier, shoulders: tier, gloves: tier, pants: 'wayfarer', necklace: 'moonstone', accessory: 'amber', cloak: 'travel'};
  const full = await loadCharacter(patched, job, gender, outfit);
  // Every worn part of the rig has its death art in the shared list.
  const stem = (job === 'Warrior' ? 'warrior_layered' : job.toLowerCase()) + (gender === 'female' ? '_f' : '');
  const list = JSON.parse(fs.readFileSync(`${MOTH}/assets/${stem}_mothkin_die.txt`));
  for (const part of Object.keys(tide.meta.parts)) {
    if (/^body|_(body|body_hat|wings|tail)$/.test(part)) continue;
    T.deathParts++;
    const info = list.parts[part];
    if (!info || !fs.existsSync(`${MOTH}/assets/${info.png}`) || !fs.existsSync(`${MOTH}/assets/${info.depth}`)) T.deathPartsMissing++;
  }
  // Without one piece's death art the whole figure falls the released way, exactly as the released compositor draws it.
  const old = await loadCharacter(released, job, gender);
  const weapon = 'mothkin_die/weapon_' + tide.equipment.weapon, held = tide.source.parts[weapon];
  if (!held) throw new Error('No death art loaded for ' + weapon);
  const marker = {x: 0, y: 0, w: 1, h: 1, pixels: new Uint8ClampedArray([255, 0, 254, 255]), z: new Uint16Array(1)};
  for (const pose of poses(tide.meta)) if (pose.clip === 'die') {
    const fresh = composite(tide, tide.traits, pose), was = composite(old, old.traits, pose); T.fallFrames++;
    if (same(fresh, was)) T.fallOnOldArt++;
    delete tide.source.parts[weapon];
    T.fallbackFrames++; if (!same(composite(tide, tide.traits, pose), was)) T.fallbackDiffers++;
    tide.source.parts[weapon] = every(marker);
    const marked = composite(tide, tide.traits, pose); if (!(marked[0] === 255 && marked[1] === 0 && marked[2] === 254)) T.deathArtUnused++;
    tide.source.parts[weapon] = held;
  }
  // The tail is painted on a worn cloak: a marker behind everything, put in place of the tail, must replace exactly the pixels
  // where the cloak shows, in every facing, and nothing at all when no cloak is worn.
  const parts = full.source.parts, tail = parts.tidekin_tail, cloak = parts.cloak_travel;
  const solid = (frame, rgb) => ({...frame, pixels: frame.pixels.map((v, i) => i % 4 === 3 ? v : rgb[i % 4])});
  const behind = {x: 0, y: 0, w: 160, h: 160, pixels: Uint8ClampedArray.from({length: 102400}, (_, i) => [255, 0, 254, 255][i % 4]), z: new Uint16Array(25600).fill(65534)};
  const count = (px, rgb, where) => { let n = 0; for (let k = 0; k < px.length; k += 4) if (where[k + 3] && rgb.every((v, j) => px[k + j] === v)) n++; return n; };
  for (const pose of poses(tide.meta)) {
    if (pose.clip !== 'idle' && pose.clip !== 'walk') continue;
    const key = `${pose.clip}/${pose.d}/${pose.i}`, GREEN = [1, 255, 2], PINK = [255, 0, 254];
    parts.tidekin_tail = every(nothing);
    const base = composite(full, full.traits, pose), bare = composite(tide, tide.traits, pose);
    parts.cloak_travel = every(solid(cloak[key], GREEN));
    const shown = count(composite(full, full.traits, pose), GREEN, base);
    parts.cloak_travel = cloak; parts.tidekin_tail = every(behind);
    const painted = count(composite(full, full.traits, pose), PINK, base);
    tide.source.parts.tidekin_tail = every(behind);
    if (count(composite(tide, tide.traits, pose), PINK, bare)) T.tailThroughBody++;
    parts.tidekin_tail = tide.source.parts.tidekin_tail = tail;
    T.cloakFrames++; T.cloakPixels += shown; if (painted !== shown) T.tailNotOverCloak++;
  }
  // The tail takes the creator's skin choice: with only the tail showing, none of the class's source skin colours may remain.
  const raw = new Set(tide.meta.ramps.skin.map(c => c.toLowerCase()));
  const hex = (px, k) => '#' + [0, 1, 2].map(j => px[k + j].toString(16).padStart(2, '0')).join('');
  const skins = [];
  for (const skin of [0, 1, 2, 3]) skins.push(await loadCharacter(patched, job, gender, {skin}));
  for (const clip of ['idle', 'walk', 'attack']) for (let d = 0; d < 8; d++) {
    const pose = {clip, d, i: 0}, shots = skins.map(s => {
      const p = s.source.parts, body = p.tidekin_body, eq = s.equipment, worn = {...eq};
      for (const slot in eq) eq[slot] = 'none';
      p.tidekin_body = every(nothing);
      const px = composite(s, s.traits, pose);
      p.tidekin_body = body; Object.assign(eq, worn);
      return px;
    });
    for (const px of shots) { T.tailFrames++; for (let k = 0; k < px.length; k += 4) if (px[k + 3]) { T.tailPixels++; if (raw.has(hex(px, k))) T.tailOffSkinChoice++; } }
    for (let a = 1; a < 4; a++) if (same(shots[0], shots[a])) T.tailSameAcrossSkins++;
  }
  const pairs = [];
  for (const race of ['human', 'gnome']) pairs.push([race, await loadCharacter(released, job, gender, {race}), await loadCharacter(patched, job, gender, {race})]);
  const moths = [await loadCharacter(patched, job, gender, {race: 'mothkin', ...outfit}), await loadCharacter(mothOnly, job, gender, {race: 'mothkin', ...outfit})];
  for (const pose of poses(tide.meta)) {
    const px = composite(tide, tide.traits, pose); T.tidekinFrames++;
    if (!px.some((v, i) => i % 4 === 3 && v)) T.empty++;
    const worn = composite(full, full.traits, pose); T.headgearFrames++;
    if (!worn.some((v, i) => i % 4 === 3 && v)) T.headgearEmpty++;
    if (edge(px) || edge(worn)) T.edgeContact++;
    for (const [race, a, b] of pairs) { T[race + 'Frames']++; if (!same(composite(a, a.traits, pose), composite(b, b.traits, pose))) T[race + 'Differs']++; }
    T.mothkinFrames++; if (!same(composite(moths[0], moths[0].traits, pose), composite(moths[1], moths[1].traits, pose))) T.mothkinDiffersFromItsOwnPatch++;
  }
  console.log(job, gender, 'done', full.equipment.head);
}
const report = {totals: T, gameSources: {before, unchanged: JSON.stringify(before) === JSON.stringify(sourceHashes())}};
console.log(JSON.stringify(T), 'game unchanged', report.gameSources.unchanged);
fs.writeFileSync(process.argv[4], JSON.stringify(report, null, 2));
