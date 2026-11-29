// Preview page: every character animating, old art against the remodelled body in several outfits.
import fs from 'node:fs';
import {encodePngRgba} from '../../../shared/engine/png.js';
import {loadGame, loadCharacter, composite, poses, JOBS, BODIES} from './compositor.mjs';
const released = loadGame(), patched = loadGame({patched: true});
fs.mkdirSync('preview', {recursive: true});
const clips = {}, rows = {};
const full = (job, tier) => ({head: tier, shoulders: tier, gloves: tier, pants: 'wayfarer', necklace: 'moonstone', accessory: 'amber', cloak: 'travel'});
const bare = job => ({[job.toLowerCase() + 'Armor']: 'none', [job.toLowerCase() + 'Weapon']: 'none'});
const still = {};
for (const job of JOBS) for (const gender of BODIES) {
  const first = await loadCharacter(patched, job, gender), tier = first.constructor.TIERS[0];
  const variants = {
    old: await loadCharacter(released, job, gender),
    bare: await loadCharacter(patched, job, gender, bare(job)),
    starter: first,
    full: await loadCharacter(patched, job, gender, full(job, tier)),
  };
  let row = 0;
  for (const [clip, c] of Object.entries(first.meta.clips)) { clips[clip] = {row, n: c.n, fps: c.fps}; row += 8; }
  for (const [name, sprite] of Object.entries(variants)) {
    const sheet = new Uint8ClampedArray(1280 * 160 * row * 4);
    for (const pose of poses(sprite.meta)) {
      const px = composite(sprite, sprite.traits, pose), top = (clips[pose.clip].row + pose.d) * 160;
      for (let y = 0; y < 160; y++) sheet.set(px.subarray(y * 640, y * 640 + 640), ((top + y) * 1280 + pose.i * 160) * 4);
      if (pose.clip === 'idle' && pose.i === 0) still[`${job}/${gender}/${name}/${pose.d}`] = px;
    }
    fs.writeFileSync(`preview/${job}-${gender}-${name}.png`.toLowerCase(), encodePngRgba(1280, 160 * row, sheet));
  }
  console.log(job, gender, 'sheets written');
}
// Lineups: women above men, old art above new, front three-quarter and back.
for (const [file, d, variant] of [['lineup-front.png', 7, 'starter'], ['lineup-back.png', 4, 'starter'], ['lineup-full-gear.png', 7, 'full'], ['lineup-bare.png', 7, 'bare']]) {
  const w = 100, h = 130, k = 4, list = variant === 'bare' ? [variant] : ['old', variant];
  const W = w * 5 * k, H = h * 2 * list.length * k, out = new Uint8ClampedArray(W * H * 4);
  for (let p = 0; p < out.length; p += 4) out.set([74, 96, 82, 255], p);
  BODIES.forEach((gender, g) => list.forEach((name, v) => JOBS.forEach((job, j) => {
    const px = still[`${job}/${gender}/${name === 'old' ? 'old' : name}/${d}`], top = (g * list.length + v) * h * k;
    for (let y = 0; y < h * k; y++) for (let x = 0; x < w * k; x++) {
      const s = ((8 + (y / k | 0)) * 160 + 30 + (x / k | 0)) * 4;
      if (px[s + 3]) out.set([px[s], px[s + 1], px[s + 2], 255], ((top + y) * W + j * w * k + x) * 4);
    }
  })));
  fs.writeFileSync(`preview/${file}`, encodePngRgba(W, H, out));
}
fs.writeFileSync('index.html', `<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tidekin, remodelled</title>
<style>
body{margin:0;background:#10262c;color:#e6f5ef;font:15px/1.5 system-ui,sans-serif}
header{position:sticky;top:0;background:#10262c;padding:12px 16px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;border-bottom:1px solid #2c525a}
h1{font-size:18px;margin:0 12px 0 0}
label{display:flex;gap:6px;align-items:center}
select,button{font:16px system-ui;background:#1d3f47;color:inherit;border:1px solid #4a8a8c;border-radius:6px;padding:6px 8px}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px;padding:16px}
figure{margin:0;background:#4a6052;border-radius:8px;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated}
figcaption{background:#17333a;padding:6px 10px}
p{padding:0 16px 24px;max-width:70ch}
a{color:#9fe0cc}
</style>
<header><h1>Tidekin, remodelled</h1>
<label>Outfit <select id="outfit"><option value="starter">Starting gear</option><option value="full">Full set, helmet and cloak</option><option value="bare">No gear</option><option value="old">Current live art</option></select></label>
<label>Animation <select id="clip">${Object.keys(clips).map(c => `<option${c === 'walk' ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
<label>Facing <select id="dir"></select></label>
<button id="turn" aria-pressed="false">Turn around</button>
</header>
<main></main>
<p>Frames come from the game's own compositor with a prepared patch. Nothing here is installed in the game. Still lineups: <a href="preview/lineup-front.png">front, old above new</a> · <a href="preview/lineup-back.png">back</a> · <a href="preview/lineup-full-gear.png">full gear</a> · <a href="preview/lineup-bare.png">no gear</a></p>
<script>
const CLIPS = ${JSON.stringify(clips)}, JOBS = ${JSON.stringify(JOBS)}, BODIES = ${JSON.stringify(BODIES)};
const FACING = ['Front','Front left','Left','Back left','Back','Back right','Right','Front right'];
const $ = id => document.getElementById(id), main = document.querySelector('main'), images = new Map(), cards = [];
FACING.forEach((name, d) => $('dir').add(new Option(name, d, d === 7, d === 7)));
for (const job of JOBS) for (const body of BODIES) {
  const figure = document.createElement('figure'), canvas = document.createElement('canvas'), caption = document.createElement('figcaption');
  canvas.width = 160; canvas.height = 160; caption.textContent = job + ', ' + body; figure.append(canvas, caption); main.append(figure);
  cards.push({key: (job + '-' + body).toLowerCase(), g: canvas.getContext('2d')});
}
const image = name => { if (!images.has(name)) { const i = new Image(); i.src = 'preview/' + name + '.png'; images.set(name, i); } return images.get(name); };
let start = performance.now(), turning = false;
for (const id of ['outfit', 'clip', 'dir']) $(id).onchange = () => { start = performance.now(); };
$('turn').onclick = () => { turning = !turning; $('turn').setAttribute('aria-pressed', turning); };
let drawn = '';
function frame(now) {
  const clip = $('clip').value, C = CLIPS[clip], t = (now - start) / 1000, step = Math.floor(t * C.fps);
  const once = !['idle', 'walk'].includes(clip);
  const i = once ? Math.min(C.n - 1, step % (C.n + C.fps)) : step % C.n;      // one-shot clips hold, then replay
  const d = turning ? Math.floor(now / 600) % 8 : +$('dir').value;
  const key = [$('outfit').value, clip, d, i].join();
  const ready = cards.every(c => image(c.key + '-' + $('outfit').value).complete);
  if (key !== drawn && ready) {
    drawn = key;
    for (const c of cards) { c.g.clearRect(0, 0, 160, 160); c.g.drawImage(image(c.key + '-' + $('outfit').value), i * 160, (C.row + d) * 160, 160, 160, 0, 0, 160, 160); }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
</script>
`);
console.log('page written');
