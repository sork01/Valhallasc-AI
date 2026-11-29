// Review sheets and GIFs of the fall, drawn by the patched game compositor (helmets turned as the game turns them).
// node review.mjs → preview/die-<job>-<gender>-<outfit>.png (rows S..SE, 8 frames) and preview/die-lineup.gif
import fs from 'node:fs';
import {encodePngRgba} from '../../../shared/engine/png.js';
import {encodeAnimatedGif} from '../../../shared/engine/gif.js';
import {loadGame, loadCharacter, composite} from './compositor.mjs';
const game = loadGame({patched: true}), GROUND = [74, 96, 82, 255];
const full = tier => ({head: tier, shoulders: tier, gloves: tier, pants: 'wayfarer', necklace: 'moonstone', accessory: 'amber', cloak: 'travel'});
fs.mkdirSync('preview', {recursive: true});

function paste(out, W, px, left, top, k) {
  for (let y = 0; y < 160 * k; y++) for (let x = 0; x < 160 * k; x++) {
    const s = ((y / k | 0) * 160 + (x / k | 0)) * 4;
    if (px[s + 3]) out.set([px[s], px[s + 1], px[s + 2], 255], ((top + y) * W + left + x) * 4);
  }
}
const canvas = (W, H) => { const out = new Uint8ClampedArray(W * H * 4); for (let p = 0; p < out.length; p += 4) out.set(GROUND, p); return out; };

for (const [job, gender, outfit] of [['Mage', 'female', 'starter'], ['Warrior', 'male', 'full'], ['Priest', 'female', 'full'], ['Hunter', 'male', 'full']]) {
  const first = await loadCharacter(game, job, gender);
  const sprite = outfit === 'full' ? await loadCharacter(game, job, gender, full(first.constructor.TIERS[0])) : first;
  const k = 2, W = 160 * 8 * k, H = 160 * 8 * k, out = canvas(W, H);
  for (let d = 0; d < 8; d++) for (let i = 0; i < 8; i++) paste(out, W, composite(sprite, sprite.traits, {clip: 'die', d, i}), i * 160 * k, d * 160 * k, k);
  fs.writeFileSync(`preview/die-${job}-${gender}-${outfit}.png`.toLowerCase(), encodePngRgba(W, H, out));
  console.log(job, gender, outfit);
}

// One looping GIF: five dressed characters falling, in the facings the fall reads most differently.
const cast = [];
for (const [job, gender] of [['Mage', 'female'], ['Warrior', 'male'], ['Priest', 'female'], ['Hunter', 'male'], ['Assassin', 'female']]) cast.push(await loadCharacter(game, job, gender));
const k = 2, rows = [0, 6, 3], W = 160 * cast.length * k, H = 160 * rows.length * k, frames = [];
for (let i = -3; i < 16; i++) {
  const out = canvas(W, H);
  rows.forEach((d, r) => cast.forEach((sprite, c) => paste(out, W,
    composite(sprite, sprite.traits, i < 0 ? {clip: 'idle', d, i: i + 3} : {clip: 'die', d, i: Math.min(7, i)}), c * 160 * k, r * 160 * k, k)));
  frames.push({rgba: out, width: W, height: H, delayMs: 125});
}
fs.writeFileSync('preview/die-lineup.gif', encodeAnimatedGif(frames));
console.log('gif written');
