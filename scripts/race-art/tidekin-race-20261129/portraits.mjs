// The creator/inspect portrait: MageSprite.portrait()'s crop of idle/0/0 for all ten bare-headed Tidekin → preview/portraits.png
import fs from 'node:fs';
import {encodePngRgba} from '../../../shared/engine/png.js';
import {loadGame, loadCharacter, composite, JOBS, BODIES} from './compositor.mjs';
const game = loadGame({patched: true}), k = 5, out = new Uint8ClampedArray(62 * 5 * k * 62 * 2 * k * 4);
for (let p = 0; p < out.length; p += 4) out.set([74, 96, 82, 255], p);
let cut = 0;
for (const [row, gender] of BODIES.entries()) for (const [col, job] of JOBS.entries()) {
  const s = await loadCharacter(game, job, gender), head = s.meta.headFrames['idle/0/0'];
  const left = Math.round(head[0]) - 31, top = Math.round(head[1]) - 29;      // RACE_APPEARANCE.tidekin.portraitAbove
  const px = composite(s, s.traits, {clip: 'idle', d: 0, i: 0});
  let highest = 160; for (let y = 159; y >= 0; y--) for (let x = left; x < left + 62; x++) if (px[(y * 160 + x) * 4 + 3]) highest = y;
  if (highest < top) { cut++; console.log(job, gender, 'cut by', top - highest); }
  for (let y = 0; y < 62 * k; y++) for (let x = 0; x < 62 * k; x++) {
    const from = ((top + (y / k | 0)) * 160 + left + (x / k | 0)) * 4;
    if (px[from + 3]) out.set(px.subarray(from, from + 4), ((row * 62 * k + y) * 62 * 5 * k + col * 62 * k + x) * 4);
  }
}
fs.writeFileSync('preview/portraits.png', encodePngRgba(62 * 5 * k, 62 * 2 * k, out));
console.log('portraits cut at the top:', cut);
