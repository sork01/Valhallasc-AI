// The female Crimson cuirass carries its own upper body so the neckline and
// straps follow the same skeleton, skin palette and fit as the other gear.
import { B, T0, armLine, abs, max, smooth, S, rod, cut, both, egg, mirror,
  part, pair, pt, band, laid, jewel, C, mul } from './kit.mjs';

// A cut is independent of the set's colours. Heights are in bind space.
// A strap value of 2 pairs the straps. A single strap uses its side (+1 or -1).
export const CUTS = {
  scallop: { mat: 2, base: 1.084, peak: 1.25, dip: .10, width: .020, strap: 2, taper: .008 },
  vanguard: { mat: 2, base: 1.052, peak: 1.264, dip: .101, width: .028, strap: 2, taper: .026, v: true, point: .046 },
  duelist: { mat: 3, base: 1.09, peak: 1.23, dip: .055, width: .028, strap: 1, slant: .036, cross: true },
  leaf: { mat: 3, base: 1.076, peak: 1.258, dip: .086, width: .014, strap: 2, taper: .034, v: true, point: .045 },
  ranger: { mat: 3, base: 1.063, peak: 1.234, dip: .062, width: .029, strap: -1, slant: -.035, cross: true },
  scale: { mat: 2, base: 1.088, peak: 1.242, dip: .076, width: .014, strap: 2, taper: -.012, double: true },
  shadow: { mat: 3, base: 1.102, peak: 1.227, dip: .063, width: .018, strap: 1, slant: .032, cross: true, point: .035 },
  twin: { mat: 3, base: 1.082, peak: 1.248, dip: .097, width: .011, strap: 2, double: true, v: true },
  crescent: { mat: 0, base: 1.067, peak: 1.25, dip: .085, width: .018, strap: 2, taper: .041, point: .051 },
  star: { mat: 0, base: 1.022, peak: 1.264, dip: .111, width: .024, strap: 2, taper: .018, v: true, point: .036 },
  dawn: { mat: 0, base: 1.012, peak: 1.256, dip: .074, width: .031, strap: 2, taper: .016, point: .024 },
  petal: { mat: 0, base: 1.036, peak: 1.262, dip: .089, width: .022, strap: 2, taper: .012, v: true, point: .042 },
};

export function crimson(T, original, cutName) {
  const pattern = CUTS[cutName];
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
  const neck = (x, z) => {
    if (!pattern) return top(x, z);
    const { peak, dip, v, slant = 0 } = pattern;
    const rise = v ? Math.min(1, abs(x) / .109) : smooth(0, .105, abs(x));
    return 1.218 + slant * x / .15 + (peak - dip * (1 - rise) - 1.218) * smooth(-.03, .065, z);
  };
  const edge = (x, y, z) => max(y - neck(x, z), (pattern?.base ?? 1.084) - (pattern?.point ?? .028) * smooth(.09, 0, abs(x)) * smooth(0, .08, z) - y);
  const shell = (x, y, z) => T0(x, y, z) - .021;
  const hole = mirror(egg([.234, 1.24, -.01], [.059, .091, .099]));
  const plate = cut(both(shell, edge, .007), hole, .009);
  const enamel = pt(T.A, { g: .09, l: [
    [T.c, v => band(-edge(...v), -1, .034, .001)],
    [T.t, v => max(band(-edge(...v), -1, .012), band(hole(...v), -1, .012))]
  ] });
  const strap = (x, y, z) => {
    if (!pattern) return max(abs(abs(x) - .126) - .018, 1.215 - y);
    const { taper = 0, double, width, strap } = pattern;
    const d = abs((strap === 2 ? abs(x) : x * strap) - .128 + taper * smooth(1.235, 1.34, y));
    return max((double ? abs(d - .019) : d) - width, neck(x, z) - .010 - y);
  };
  if (pattern) {
    // The packed colour byte selects a swatch; the RGB channels keep grain and lighting.
    const paint = (parts, ...swatches) => parts.map(p => ({ ...p, swatches }));
    const grey = '#a0a0a0';
    const border = v => max(band(-edge(...v), -1, .011), band(hole(...v), -1, .012));
    const accent = ([x, y, z]) => {
      if (pattern.cross) return band(abs(y - 1.155 + Math.sign(pattern.slant) * x * .38), -1, .020);
      if (cutName === 'star') return band(abs(x) - .020 - .38 * abs(y - 1.085), -1, 0);
      if (cutName === 'scale') return band(abs(y - 1.130 - abs(x) * .32), -1, .017);
      if (cutName === 'dawn') return band(abs(abs(x) - .087), -1, .023);
      return band(-edge(x, y, z), -1, .031);
    };
    // Line the inside of the original belt or sash, where the old tunic sat.
    const sash = ['star', 'crescent', 'shadow', 'twin'].includes(cutName);
    const waist = (x, y, z) => sash
      ? Math.hypot(x / 1.16, z) - (pattern.mat === 0 ? .153 : .145)
      : T0(x, y, z) - .030;
    const lining = both(waist, (x, y) => abs(y - .976) - .012, .004);
    const gemY = pattern.peak - pattern.dip - .018;
    const trim = pt(grey, { g: .12, l: [[grey, accent], [grey, border]] });
    const fabric = pt(grey, { l: [[grey, v => band(strap(...v), -.005, 1, .001)]] });
    const [rim, stone] = jewel(T, 0, gemY, shell, .016, pattern.v ? .025 : .019);
    return [...bare,
      ...paint(part('lining', 3, lining, [B.spine, B.pelvis], pt(grey), { res: .008 }), 1),
      ...paint(part('front', pattern.mat, plate, bones, trim, { res: .006, sharp: 3, w: 3 }), 0, 1, 2),
      ...paint(part('straps', 3, laid(T0, .008, .006, strap), [B.chest], fabric, { res: .005, w: 1.6 }), 1, 2),
      ...paint([rim], 2), ...paint([stone], 3)];
  }
  return [...lower, ...bare,
    ...part('cuirass', 2, plate, bones, enamel, { res: .0058, sharp: 3, w: 3 }),
    ...part('straps', 3, laid(T0, .011, .008, strap), [B.chest],
      pt(T.c, { l: [[T.t, v => band(abs(abs(v[0]) - .126), .012, .030, .001)]] }), { res: .0055, w: 1.5 }),
    ...jewel(T, 0, 1.132, shell, .019, .025)
  ];
}

export function fittedTop(name) {
  const grey = '#a0a0a0';
  if (!CUTS[name]) throw Error('Unknown cut ' + name);
  return { parts: crimson({ A: grey, c: grey, t: grey, g: grey }, [], name), head: { upperBody: true } };
}
