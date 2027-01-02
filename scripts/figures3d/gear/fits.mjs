// Run after packing gear. Retain complete waist and skirt components of each
// compatible mesh, including its original colours, bones and decorations.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { gunzipSync } from 'node:zlib';
import { STOCK } from './stock.mjs';
import { SETS } from './sets.mjs';
import { CUTS } from './crimson.mjs';

const dir = process.argv[2] || 'client/assets/folk3d';
const window = { Figures3D: { arriving: f => f } };
vm.runInNewContext(fs.readFileSync(new URL('../../../client/folk3d.js', import.meta.url), 'utf8'), { window, TextDecoder });

// Indices follow SHAPES. Keep ribbed and lamellar cuirasses, long coats,
// knife belts, continuous stoles, lapels and sashes in one piece.
const styles = {
  warrior: [null, 'scallop', 'duelist', null, 'vanguard'],
  hunter: ['leaf', 'ranger', 'ranger', 'scale', null],
  assassin: ['shadow', 'twin', null, 'scale', 'shadow'],
  mage: ['star', 'crescent', null, 'star', null],
  priest: ['dawn', null, null, null, null]
};
function dungeon(cls, t) {
  switch (cls) {
    case 'warrior':
      if (t.war?.more || ['lamellar', 'lames', 'hammered', 'ribs'].includes(t.war?.chest?.rel || t.rel)) return;
      return ['scallop', 'vanguard', 'scallop'][t.i % 3];
    case 'mage': return !t.mag?.more && ['crescent', 'star', 'crescent', 'star'][t.i % 4];
    case 'priest': return t.i % 3 === 0 && 'petal';
    case 'hunter': return ['leaf', 'ranger', 'scale'][t.i % 3];
    case 'assassin': return ['shadow', 'twin', 'scale'][t.i % 3];
  }
}

function lower({ P, I, nv }) {
  // Colour boundaries split vertices. Weld matching positions before grouping.
  const parent = Uint32Array.from({ length: nv }, (_, i) => i), positions = new Map();
  function root(i) {
    while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  }
  for (let i = 0; i < nv; i++) {
    const key = P.subarray(i * 3, i * 3 + 3).join();
    if (positions.has(key)) parent[i] = positions.get(key);
    else positions.set(key, i);
  }
  for (let i = 0; i < I.length; i += 3) {
    const a = root(I[i]);
    parent[root(I[i + 1])] = parent[root(I[i + 2])] = a;
  }
  const lo = new Float32Array(nv).fill(Infinity), hi = new Float32Array(nv).fill(-Infinity);
  for (let i = 0; i < nv; i++) {
    const k = root(i), y = P[i * 3 + 1];
    lo[k] = Math.min(lo[k], y);
    hi[k] = Math.max(hi[k], y);
  }
  // Sashes reach 1.021 in bind space. Exclude details wholly above the belt.
  const ranges = [];
  let bottom = Infinity, top = -Infinity;
  for (let i = 0; i < I.length; i += 3) {
    const k = root(I[i]);
    if (hi[k] > 1.025 || lo[k] >= .998) continue;
    bottom = Math.min(bottom, lo[k]);
    top = Math.max(top, hi[k]);
    if (ranges.at(-1) === i) ranges[ranges.length - 1] += 3;
    else ranges.push(i, i + 3);
  }
  if (bottom > .82 || top < .96) throw Error('Incomplete lower layer ' + [bottom, top]);
  return ranges;
}

const fits = {};
function add(name, t, cut) {
  if (!cut) return;
  if (!CUTS[cut]) throw Error(cut);
  const bytes = gunzipSync(fs.readFileSync(path.join(dir, name + '.bin')));
  const d = window.Folk3D.decode(Uint8Array.from(bytes).buffer, false);
  const keys = {
    duelist: ['l', 'c'], scallop: ['A', 'c'], vanguard: ['c', 'A'], scale: ['A', 'c'],
    leaf: ['c', 'l'], ranger: ['c', 'l'], shadow: ['D', 'c'], twin: ['D', 'A'],
    dawn: ['c2', 'c'], petal: ['c2', 'c'], star: ['c', 'c2'], crescent: ['c', 'c2']
  };
  const palette = [...keys[cut], 't', 'g'].map(k => {
    if (!/^#[a-f0-9]{6}$/i.test(t[k])) throw Error(name + ' missing ' + k);
    return [t[k], t.dye?.includes(k) ? 1 : 0];
  });
  try {
    fits[name] = { cut, palette, nv: d.nv, ni: d.ni, ranges: lower(d) };
  } catch (e) { throw Error(name + ': ' + e.message); }
}
for (const [name, { T, shape }] of STOCK) {
  if (!name.includes('_armor_') || name === 'warrior_armor_crimson' || typeof shape !== 'number') continue;
  const cls = name.split('_')[0];
  add(name, T, styles[cls][shape]);
}
for (const t of SETS) for (const cls of Object.keys(styles)) {
  add(cls + '_armor_' + t.art, t, dungeon(cls, t));
}
fs.writeFileSync(path.join(dir, 'fits.json'), JSON.stringify(fits) + '\n');
console.log(Object.keys(fits).length, 'fitted outfits');
