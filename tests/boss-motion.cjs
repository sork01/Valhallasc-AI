// The festival bosses (client/bosses3d.js) through thousands of random fight frames, without a browser: slow frames, odd timings, and one
// enemy object handed on to the next monster, as the game does. Every bone must stay a number: one that is not turns the boss into a white
// cut-out for as long as it lives.
const fs = require('fs'), path = require('path'), assert = require('assert'), at = f => fs.readFileSync(path.join(__dirname, '../client', f), 'utf8');
const w = globalThis; w.window = w; w.addEventListener = () => {}; w.localStorage = { getItem: () => null, setItem() {} }; w.WebGL2RenderingContext = function () {};
w.document = { createElement: () => ({ getContext: () => null }), addEventListener() {}, documentElement: { dataset: {} }, getElementById: () => null, querySelector: () => null };
try { Object.defineProperty(w, 'navigator', { value: { userAgent: '' }, configurable: true }); } catch {}
let bosses = at('bosses3d.js'); const gate = /if \(!want\(s\.kind\)\) return [^;]*;/; assert(gate.test(bosses), 'the loading check in foe() has moved: update this test'); bosses = bosses.replace(gate, '');      // no figure files here
if (process.env.MUTATE_BOSS) bosses = bosses.replace('a.kind !== s.kind || ', '').replace(/ if \(!B\.every\([^\n]*?return F3\.hold\(s\); \}/, '');      // the fault as it was found
(0, eval)(at('figures3d.js')); (0, eval)(bosses); const F3 = w.Figures3D, B = w.Bosses3D, KINDS = Object.keys(B.KIND); assert(KINDS.length === 6);
const bad = v => typeof v === 'number' ? !Number.isFinite(v) : v && typeof v === 'object' ? Object.values(v).some(bad) : false; let drawn = 0, held = 0, seed = 7;
// the light copy of each figure, unpacked as the game does it: where a body ends decides how large its picture must be
const load = fs.readdirSync(path.join(__dirname, '../client/assets/bosses3d')).filter(f => f.endsWith('.bin')).map(async f => { const b = require('zlib').gunzipSync(fs.readFileSync(path.join(__dirname, '../client/assets/bosses3d', f))), n = b.readUInt32LE(0); B.probe(f.slice(0, -4), B.unpack(new Uint8Array(b.subarray(4 + n)))); });
F3.lay = () => true; F3.hold = () => { held++; return true; }; F3.picture = (n, bones, o) => { drawn++; assert(!bad(bones), 'a bone is not a number'); for (const k of ['lamps', 'yaw', 'px', 'flash', 'fire', 'reach', 'base', 'cx', 'sun']) assert(!bad(o[k]), k + ' is not a number'); const S = o.px * o.reach * 2, near = v => Math.abs(v - Math.round(v)) < .01; assert(S < 1600 && near(S) && near(o.cx * o.px) && near(S * o.base / 2), `the picture is not laid on whole dots: ${S} ${o.cx * o.px} ${S * o.base / 2}`); return {}; };
const g = new Proxy({}, { get: (o, k) => k === 'getTransform' ? () => ({ a: 1, b: 0 }) : k === 'createRadialGradient' ? (...a) => { assert(!bad(a) && a[2] >= 0 && a[5] >= 0, 'gradient ' + a); return { addColorStop() {} }; } : k in o ? o[k] : () => 0, set: (o, k, v) => { o[k] = v; return true; } });
const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, pick = l => l[Math.floor(R() * l.length)], faults = new Map();
Promise.all(load).then(() => { assert(load.length === 6);
for (const swap of [false, true]) for (const kind of KINDS) for (let run = 0; run < 12; run++) {
  const s = { kind, x: 10, y: 10, dir: 1, hp: 100, maxHp: 100, state: 'idle', st: 0, hurtT: 0, recT: 0, d: { scale: 1 } }, H = { x: 11, y: 11.5 }; w.Field = { hero: H }; let t = R() * 100;
  for (let i = 0; i < 220; i++) {
    const dt = pick([.016, .033, .1, .6, 0, 3]); t += dt; s.st = Math.max(-1, s.st - dt); s.hurtT = Math.max(0, s.hurtT - dt); s.recT = Math.max(0, s.recT - dt);
    if (R() < .12) { s.state = pick(['idle', 'chase', 'windup', 'lunge']); s.st = R() * 2; } if (R() < .1) s.hurtT = .4; if (R() < .08) s.recT = .22; if (R() < .3) { s.x += (R() - .5) * .6; s.y += (R() - .5) * .6; }
    if (R() < .1) { H.x = s.x + R() * 3 - 1.5; H.y = s.y + R() * 3 - 1.5; } if (R() < .02) { H.x = s.x; H.y = s.y; } if (swap && R() < .03) { s.kind = pick(KINDS); s.dead = false; } if (i > 200 && !s.dead) { s.dead = true; s.dieT = 0; } if (s.dead) s.dieT += dt;
    try { B.foe(g, s, t); } catch (e) { faults.set(`${s.kind}: ${e.message.slice(0, 90)}${swap ? ' (in a used slot)' : ''}`, i); break; }
  }
}
assert(!faults.size, [...faults.keys()].join('\n')); assert.equal(held, 0, 'a broken boss was thrown away ' + held + ' times'); console.log('boss-motion: ok,', drawn, 'frames');
}).catch(e => { console.error(e); process.exit(1); });
