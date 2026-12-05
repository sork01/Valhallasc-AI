// Treasure announcements are quiet: a small style of their own and a shorter stay than other lines.
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const timers = [], lines = [];
const box = { children: lines, append: line => lines.push(line) };
const window = {};
const document = { getElementById: () => box, createElement: () => ({ dataset: {}, classList: { add() {} }, remove() {} }) };
new Function('window', 'document', 'setTimeout', fs.readFileSync(path.join(root, 'client/announce.js'), 'utf8'))(window, document, (run, ms) => timers.push(ms));
const stay = kind => { timers.length = 0; lines.length = 0; window.Announce.show('x', kind); return timers[0]; };
assert.strictEqual(stay('treasure'), 3000);
for (const kind of ['boss', 'quest', 'info']) assert.strictEqual(stay(kind), 5200, kind);
const rule = fs.readFileSync(path.join(root, 'client/online.css'), 'utf8').match(/\.announce-line\[data-kind="treasure"\] \{([^}]*)\}/);
assert(rule, 'treasure style');
for (const part of ['font-size: max(12px, 1.3cqw)', 'box-shadow: none', 'border: 0', 'animation: none']) assert(rule[1].includes(part), part);
console.log('announce treasure: ok');
