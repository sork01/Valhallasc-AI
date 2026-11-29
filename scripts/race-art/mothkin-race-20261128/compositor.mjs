// Runs the released Valhalla character compositor (items.js, magesprite.js, class wrappers) in Node with a minimal
// canvas shim. Reads game files only. Not a browser: PNG decoding is SpriteMaker's, canvas calls are exact copies.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {decodePng} from '../../../shared/engine/png.js';

export const GAME = fs.realpathSync('/home/serveperry/webserver/www/Valhalla/current');
export const JOBS = ['Assassin', 'Mage', 'Hunter', 'Warrior', 'Priest'];
export const BODIES = ['female', 'male'];
export const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
const SCRIPTS = ['items', 'magesprite', 'huntersprite', 'warriorsprite', 'assassinsprite', 'priestsprite'];
export const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
export const sourceHashes = () => Object.fromEntries([...SCRIPTS.map(s => s + '.js'), 'assets/mothkin.png'].map(f => [f, sha(path.join(GAME, f))]));

// traitAtlas: optional replacement for assets/mothkin.png (an RGBA PNG path), used to preview candidate art.
// patched: run valhalla/magesprite.js (see patch.mjs) with the Mothkin atlases and merged metadata in valhalla/assets.
const PREPARED = path.resolve(import.meta.dirname || path.dirname(new URL(import.meta.url).pathname), 'valhalla');
export function loadGame({traitAtlas = null, patched = false} = {}) {
  const context = {console, performance, setTimeout, clearTimeout, atob};
  const read = url => {
    if (url === 'assets/mothkin.png' && traitAtlas) return fs.readFileSync(traitAtlas);
    const prepared = path.resolve(PREPARED, url);
    if (patched && prepared.startsWith(PREPARED + path.sep) && fs.existsSync(prepared)) return fs.readFileSync(prepared);
    const file = path.resolve(GAME, url);
    if (!file.startsWith(GAME + path.sep)) throw new Error('Outside the game: ' + url);
    return fs.existsSync(file) ? fs.readFileSync(file) : null;
  };
  const canvas = () => {
    const c = {width: 0, height: 0, data: null};
    let crop = null;
    c.getContext = () => ({
      set globalCompositeOperation(v) {},
      drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh) {
        if (dx !== 0 || dy !== 0 || sw !== dw || sh !== dh) throw new Error('Unsupported drawImage');
        const data = new Uint8ClampedArray(sw * sh * 4);
        for (let y = 0; y < sh; y++) {
          const from = ((sy + y) * image.width + sx) * 4;
          data.set(image.rgba.subarray(from, from + sw * 4), y * sw * 4);
        }
        crop = {data};
      },
      getImageData: () => crop,
      createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4), width: w, height: h}),
      putImageData(image) { c.data = image.data; },
    });
    return c;
  };
  Object.assign(context, {
    window: context,
    navigator: {vendor: 'node'},
    document: {createElement: canvas},
    MessageChannel: class { constructor() {
      const port1 = {onmessage: null};
      this.port1 = port1; this.port2 = {postMessage: () => setImmediate(() => port1.onmessage?.())};
    } },
    CustomEvent: class {}, dispatchEvent() {},
    fetch: async url => {
      let body = read(url);
      // Load only the layers a look wears: every part but the body is marked lazy. Compositing is unchanged.
      if (body && url.endsWith('_sprites.txt')) {
        const meta = JSON.parse(body); meta.lazyParts = Object.keys(meta.parts).filter(p => p !== 'body');
        body = Buffer.from(JSON.stringify(meta));
      }
      return {ok: !!body, blob: async () => body, json: async () => JSON.parse(body)};
    },
    createImageBitmap: async bytes => ({...decodePng(bytes), close() { this.rgba = null; }}),
  });
  vm.createContext(context);
  for (const s of SCRIPTS) vm.runInContext(fs.readFileSync(path.join(patched && s === 'magesprite' ? PREPARED : GAME, s + '.js'), 'utf8'), context, {filename: s + '.js'});
  return context;
}

export async function loadCharacter(game, job, gender, extra = {}) {
  const look = {class: job.toLowerCase(), gender, race: 'mothkin', hairColor: 0, skin: 0, head: 'none', ...extra};
  const Sprite = game.window[job + 'Sprite'].variant(look), sprite = await Sprite.load(look);
  for (const [slot, id] of Object.entries(sprite.equipment)) if (id !== 'none') await sprite.source.ensure(`${slot}_${id}`);
  if (sprite.raceBody) {
    for (const name of ['body', 'body_hat', 'wings']) await sprite.source.ensure(`${sprite.raceBody}_${name}`);
    for (const [slot, id] of Object.entries(sprite.equipment)) if (id !== 'none') await sprite.source.ensureDie(sprite.raceBody, `${slot}_${id}`);
  }
  sprite.cache.clear();
  return sprite;
}

export function* poses(meta) {
  for (const [clip, info] of Object.entries(meta.clips)) for (let d = 0; d < 8; d++) for (let i = 0; i < info.n; i++) yield {clip, d, i};
}

// Returns the composited pixels with the given trait atlas (null = skin recolour only, no antennae or markings).
export function composite(sprite, traits, {clip, d, i}) {
  sprite.traits = traits; sprite.cache.clear();
  return new Uint8ClampedArray(sprite.frame(clip, d, i)._px);
}
