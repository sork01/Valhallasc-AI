// The female Crimson cuirass carries its own upper body so the neckline and
// straps follow the same skeleton, skin palette and fit as the other gear.
import { B, T0, armLine, abs, max, smooth, S, rod, cut, both, egg, mirror,
  part, pair, pt, band, laid, jewel, C, mul } from './kit.mjs';

export function crimson(T, original) {
  const lower = original.filter(p => /^(hips|skirt|belt|buckle|tasset)/.test(p.name));
  const bones = [B.chest, B.spine];
  const skin = C('#f0bd98');
  const cleft = (x, y, z) => smooth(.04, .09, z) * smooth(.026, .002, abs(x)) * band(y, 1.17, 1.246, .055);
  const body = S(.025, T0, rod([0, 1.29, -.012], [0, 1.395, -.012], .075, .057));
  const bare = [
    ...part('torso', 1, (x, y, z) => max(.945 - y, body(x, y, z) + .019 * cleft(x, y, z)),
      bones, v => mul(skin, 1 - .20 * cleft(...v)), { res: .006, sharp: 3, w: 2.8 }),
    ...pair('arm', 1, armLine(1), [B.armL, B.foreL], [B.armR, B.foreR], skin, { res: .007, sharp: 7, g: .045 })
  ];
  for (const p of bare) p.skin = true;

  // A scalloped V at the front, rising to the strap anchors. The back is straight.
  const top = (x, z) => 1.232 + smooth(-.035, .06, z) *
    (.018 * smooth(.05, .115, abs(x)) - .084 * smooth(.086, 0, abs(x)));
  const edge = (x, y, z) => max(y - top(x, z), 1.084 - .028 * smooth(.09, 0, abs(x)) * smooth(0, .08, z) - y);
  const shell = (x, y, z) => T0(x, y, z) - .021;
  const hole = mirror(egg([.234, 1.24, -.01], [.059, .091, .099]));
  const plate = cut(both(shell, edge, .007), hole, .009);
  const enamel = pt(T.A, { g: .09, l: [
    [T.c, v => band(-edge(...v), -1, .034, .001)],
    [T.t, v => max(band(-edge(...v), -1, .012), band(hole(...v), -1, .012))]
  ] });
  const strap = (x, y, z) => max(abs(abs(x) - .126) - .018, 1.215 - y);
  return [...lower, ...bare,
    ...part('cuirass', 2, plate, bones, enamel, { res: .0058, sharp: 3, w: 3 }),
    ...part('straps', 3, laid(T0, .011, .008, strap), [B.chest],
      pt(T.c, { l: [[T.t, v => band(abs(abs(v[0]) - .126), .012, .030, .001)]] }), { res: .0055, w: 1.5 }),
    ...jewel(T, 0, 1.132, shell, .019, .025)
  ];
}
