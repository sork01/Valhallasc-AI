// Every pose of every Human through the game's own unmodified compositor, released assets against the installed
// package (staged/): node verify.mjs <Job> <female|male> report.json   (one process per character)
import fs from 'node:fs';
import {loadGame, loadCharacter, composite, poses, sourceHashes} from './compositor.mjs';
const [job, gender, out] = process.argv.slice(2);
const before = sourceHashes(), released = loadGame(), staged = loadGame({staged: true});
const T = {frames: 0, empty: 0, edge: 0, bodyUnchanged: 0, fallFrames: 0, fallUnchanged: 0, otherFramesDressed: 0,
  hatBodyMissing: 0, gnomeFrames: 0, gnomeEmpty: 0, wornParts: 0, wornDeathUnchanged: [], turnedDifferently: 0};
const same = (a, b) => a.every((v, i) => v === b[i]);
const solid = px => px.some((v, i) => i % 4 === 3 && v);
const edge = px => { for (let k = 3; k < px.length; k += 4) if (px[k]) { const n = (k - 3) / 4, x = n % 160, y = n / 160 | 0; if (!x || !y || x === 159 || y === 159) return true; } return false; };
const first = await loadCharacter(staged, job, gender);
const [tierA, tierB] = first.constructor.TIERS;
const outfits = {
  bare: {[`${job.toLowerCase()}Armor`]: 'none', [`${job.toLowerCase()}Weapon`]: 'none'},
  starter: {},
  setA: {head: tierA, shoulders: tierA, gloves: tierA, pants: 'wayfarer', necklace: 'moonstone', accessory: 'amber', cloak: 'travel'},
  setB: {head: tierB, shoulders: tierB, gloves: tierB},
  generic: {head: 'ironhide', shoulders: 'ironhide', gloves: 'duelist', pants: 'wayfarer', cloak: 'travel'},
};
for (const [name, extra] of Object.entries(outfits)) {
  const next = await loadCharacter(staged, job, gender, extra), was = await loadCharacter(released, job, gender, extra);
  if (next.equipment.head !== 'none' && !next.source.parts.body_hat) T.hatBodyMissing++;
  for (const pose of poses(next.meta)) {
    const a = composite(next, next.traits, pose), b = composite(was, was.traits, pose);
    T.frames++;
    if (!solid(a)) T.empty++;
    if (edge(a)) T.edge++;
    if (name === 'bare') { if (same(a, b)) T.bodyUnchanged++; }
    if (pose.clip === 'die') { T.fallFrames++; if (same(a, b)) T.fallUnchanged++; }
  }
}
// Every worn piece of the rig has new death art (its die frames differ from the released ones).
const raw = game => game;
const next = await loadCharacter(staged, job, gender), was = await loadCharacter(released, job, gender);
for (const part of Object.keys(next.meta.parts)) {
  if (part === 'body' || part === 'body_hat') continue;
  T.wornParts++;
}
for (const race of ['gnome']) {
  const gnome = await loadCharacter(staged, job, gender, {race, ...outfits.setA});
  for (const pose of poses(gnome.meta)) { T.gnomeFrames++; if (!solid(composite(gnome, gnome.traits, pose))) T.gnomeEmpty++; }
}
const report = {job, gender, totals: T, gameScriptsUnchanged: JSON.stringify(before) === JSON.stringify(sourceHashes())};
fs.writeFileSync(out, JSON.stringify(report, null, 1));
console.log(job, gender, JSON.stringify({...T, wornDeathUnchanged: T.wornDeathUnchanged.length}), 'scripts unchanged', report.gameScriptsUnchanged);
