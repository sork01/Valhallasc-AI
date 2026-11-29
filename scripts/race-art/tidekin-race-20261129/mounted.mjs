// Tidekin on every mount through the patched compositor and the released MountArt: node mounted.mjs
// → preview/mounted.png (rows: mounts; columns: eight facings), Hunter, female, starting gear.
import fs from 'node:fs';
import vm from 'node:vm';
import {decodePng, encodePngRgba} from '../../../shared/engine/png.js';
import {loadGame, loadCharacter, GAME} from './compositor.mjs';
const game = loadGame({patched: true});
const canvas = () => {
  const c = {width: 0, height: 0, data: null};
  let drawn = null;
  c.getContext = () => ({drawImage(image) { drawn = {data: image.rgba}; }, getImageData: () => drawn,
    createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4), width: w, height: h}), putImageData(image) { c.data = image.data; }});
  return c;
};
const sprite = await loadCharacter(game, 'Hunter', 'female');
// Seated frames, as MageSprite.draw asks for them.
const frames = Array.from({length: 8}, (_, d) => sprite.frame('idle', d, 0, true));
// The tail is left out of every seated frame and stays in the standing one.
const marked = {x: 0, y: 0, w: 160, h: 160, pixels: Uint8ClampedArray.from({length: 102400}, (_, i) => [255, 0, 254, 255][i % 4]), z: new Uint16Array(25600)};
const tail = sprite.source.parts.tidekin_tail, shows = seated => {
  sprite.cache.clear();
  return Array.from({length: 8}, (_, d) => sprite.frame('idle', d, 0, seated)._px).filter(px => px[0] === 255 && px[1] === 0 && px[2] === 254).length;
};
sprite.source.parts.tidekin_tail = new Proxy({}, {get: () => marked});
const seatedWithTail = shows(true), standingWithTail = shows(false);
sprite.source.parts.tidekin_tail = tail; sprite.cache.clear();
if (seatedWithTail !== 0 || standingWithTail !== 8) throw new Error(`Tail tuck wrong: seated ${seatedWithTail}, standing ${standingWithTail}`);
game.document = {createElement: canvas};
game.ImageData = class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } };
game.Image = class { set src(url) { const p = decodePng(fs.readFileSync(GAME + '/' + url)); Object.assign(this, p); setImmediate(() => this.onload()); } };
// The mounts' metadata is not a character set: hand it over as it is.
game.fetch = async url => ({ok: true, json: async () => JSON.parse(fs.readFileSync(GAME + '/' + url))});
vm.runInContext(fs.readFileSync(GAME + '/mountart.js', 'utf8'), game);
const ids = Object.keys(JSON.parse(fs.readFileSync(GAME + '/assets/mounts_sprites.txt')).mounts);
for (const id of ids) for (let n = 0; !game.window.MountArt.ready(id); n++) { if (n > 2000) throw new Error('mount never loaded ' + id); await new Promise(r => setTimeout(r, 5)); }
const CH = 160 + game.window.MountArt.SHIFT, W = 160 * 8 * 3, H = CH * ids.length * 3, out = new Uint8ClampedArray(W * H * 4);
for (let p = 0; p < out.length; p += 4) out.set([74, 96, 82, 255], p);
ids.forEach((id, row) => frames.forEach((frame, d) => {
  const seat = game.window.MountArt.compose(frame, id, 'idle', d, 0, 0, [1, 1]);
  for (let y = 0; y < CH * 3; y++) for (let x = 0; x < 480; x++) {
    const s = ((y / 3 | 0) * 160 + (x / 3 | 0)) * 4;
    if (seat.data[s + 3]) out.set([seat.data[s], seat.data[s + 1], seat.data[s + 2], 255], ((row * CH * 3 + y) * W + d * 480 + x) * 4);
  }
}));
fs.writeFileSync('preview/mounted.png', encodePngRgba(W, H, out));
console.log('mounts', ids.join(', '));
