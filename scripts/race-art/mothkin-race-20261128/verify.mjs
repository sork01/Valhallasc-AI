// Every pose of all ten characters through the patched game compositor: node verify.mjs [report.json]
import fs from 'node:fs';
import {loadGame, loadCharacter, composite, poses, sourceHashes, JOBS, BODIES} from './compositor.mjs';
const before = sourceHashes(), released = loadGame(), patched = loadGame({patched: true});
const T = {mothkinFrames: 0, empty: 0, edgeContact: 0, headgearFrames: 0, headgearEmpty: 0, humanFrames: 0, humanDiffers: 0, otherRaceFrames: 0, otherRaceDiffers: 0,
  fallFrames: 0, fallOnOldArt: 0, fallbackFrames: 0, fallbackDiffers: 0, deathParts: 0, deathPartsBroken: 0, deathArtUnused: 0,
  cloakFrames: 0, cloakPixels: 0, wingNotOverCloak: 0, wingThroughBody: 0};
const same = (a, b) => a.every((v, i) => v === b[i]);
const edge = px => { for (let k = 3; k < px.length; k += 4) if (px[k]) { const n = (k - 3) / 4, x = n % 160, y = n / 160 | 0; if (!x || !y || x === 159 || y === 159) return true; } return false; };
for (const job of JOBS) for (const gender of BODIES) {
  const moth = await loadCharacter(patched, job, gender);
  if (moth.raceBody !== 'mothkin') throw new Error('Patch inactive');
  const tier = moth.constructor.TIERS[0];
  const full = await loadCharacter(patched, job, gender, {head: tier, shoulders: tier, gloves: tier, pants: 'wayfarer', necklace: 'moonstone', accessory: 'amber', cloak: 'travel'});
  // Every worn part's death art decodes through the real loader: 64 frames.
  const stem = (job === 'Warrior' ? 'warrior_layered' : job.toLowerCase()) + (gender === 'female' ? '_f' : '');
  const list = JSON.parse(fs.readFileSync(`valhalla/assets/${stem}_mothkin_die.txt`));
  for (const part of Object.keys(list.parts)) {
    const key = 'mothkin_die/' + part, loaded = !!moth.source.parts[key];
    await moth.source.ensureDie('mothkin', part);
    const frames = moth.source.parts[key] ? Object.values(moth.source.parts[key]) : [];
    T.deathParts++;
    if (frames.length !== 64 || !frames.some(f => f.w)) { T.deathPartsBroken++; console.log('broken death art', stem, part, frames.length); }
    if (!loaded) delete moth.source.parts[key];      // keep memory flat
  }
  // Without one piece's death art the whole figure falls the released way, exactly as the released compositor draws it.
  const old = await loadCharacter(released, job, gender, {race: 'mothkin'});
  const weapon = 'mothkin_die/weapon_' + moth.equipment.weapon, held = moth.source.parts[weapon];
  if (!held) throw new Error('No death art loaded for ' + weapon);
  const marker = {x: 0, y: 0, w: 1, h: 1, pixels: new Uint8ClampedArray([255, 0, 254, 255]), z: new Uint16Array(1)};
  for (const pose of poses(moth.meta)) if (pose.clip === 'die') {
    const fresh = composite(moth, moth.traits, pose), before = composite(old, old.traits, pose); T.fallFrames++;
    if (same(fresh, before)) T.fallOnOldArt++;
    delete moth.source.parts[weapon];
    T.fallbackFrames++; if (!same(composite(moth, moth.traits, pose), before)) T.fallbackDiffers++;
    // A marker in place of the weapon's death art must show up: the fall draws the death art, not the released die rows.
    moth.source.parts[weapon] = new Proxy({}, {get: () => marker});
    const marked = composite(moth, moth.traits, pose); if (!(marked[0] === 255 && marked[1] === 0 && marked[2] === 254)) T.deathArtUnused++;
    moth.source.parts[weapon] = held;
  }
  // The wings are painted on a worn cloak. A marker behind everything, put in place of the wings, must replace exactly the
  // pixels where the cloak shows, in every facing, and nothing at all when no cloak is worn.
  const parts = full.source.parts, wings = parts.mothkin_wings, cloak = parts.cloak_travel;
  const solid = (frame, rgb) => ({...frame, pixels: frame.pixels.map((v, i) => i % 4 === 3 ? v : rgb[i % 4])});
  const behind = {x: 0, y: 0, w: 160, h: 160, pixels: Uint8ClampedArray.from({length: 102400}, (_, i) => [255, 0, 254, 255][i % 4]), z: new Uint16Array(25600).fill(65534)};
  const nothing = {x: 0, y: 0, w: 0, h: 0, pixels: new Uint8ClampedArray(0), z: new Uint16Array(0)};
  const every = frame => new Proxy({}, {get: () => frame});
  const count = (px, rgb, where) => { let n = 0; for (let k = 0; k < px.length; k += 4) if (where[k + 3] && rgb.every((v, j) => px[k + j] === v)) n++; return n; };
  for (const pose of poses(moth.meta)) {
    if (pose.clip !== 'idle' && pose.clip !== 'walk') continue;
    const key = `${pose.clip}/${pose.d}/${pose.i}`, GREEN = [1, 255, 2], PINK = [255, 0, 254];
    parts.mothkin_wings = every(nothing);
    const base = composite(full, full.traits, pose), bare = composite(moth, moth.traits, pose);
    parts.cloak_travel = every(solid(cloak[key], GREEN));
    const shown = count(composite(full, full.traits, pose), GREEN, base);
    parts.cloak_travel = cloak; parts.mothkin_wings = every(behind);
    const painted = count(composite(full, full.traits, pose), PINK, base);
    moth.source.parts.mothkin_wings = every(behind);
    if (count(composite(moth, moth.traits, pose), PINK, bare)) T.wingThroughBody++;
    parts.mothkin_wings = moth.source.parts.mothkin_wings = wings;
    T.cloakFrames++; T.cloakPixels += shown; if (painted !== shown) T.wingNotOverCloak++;
  }
  const pairs = [];
  for (const race of ['human', 'tidekin']) pairs.push([race, await loadCharacter(released, job, gender, {race}), await loadCharacter(patched, job, gender, {race})]);
  for (const pose of poses(moth.meta)) {
    const px = composite(moth, moth.traits, pose); T.mothkinFrames++;
    if (!px.some((v, i) => i % 4 === 3 && v)) T.empty++;
    const worn = composite(full, full.traits, pose); T.headgearFrames++;
    if (!worn.some((v, i) => i % 4 === 3 && v)) T.headgearEmpty++;
    if (edge(px) || edge(worn)) T.edgeContact++;
    for (const [race, a, b] of pairs) {
      const k = race === 'human' ? 'human' : 'otherRace'; T[k + 'Frames']++;
      if (!same(composite(a, a.traits, pose), composite(b, b.traits, pose))) T[k + 'Differs']++;
    }
  }
  console.log(job, gender, 'done', full.equipment.head);
}
const report = {totals: T, gameSources: {before, unchanged: JSON.stringify(before) === JSON.stringify(sourceHashes())}};
console.log(JSON.stringify(T), 'game unchanged', report.gameSources.unchanged);
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(report, null, 2));
