// Adult enemies with a humanoid upper body. Sculpted in different poses and
// sizes, so use each project's own chest centre and width in metres.
// [height, half width, added depth, parts that follow the bodice, front origin]
export const fits = {
  barrow_spinner:     [ .720, .142, .069, 'trunk shawl', -.062],
  choir:              [1.035, .211, .108, 'trunk rag'],
  cf_hildr:           [1.200, .165, .093, 'cuirass sun sung'],
  cf_ragnhild:        [1.140, .135, .081, 'trunk top'],
  cf_thorbjorg:       [ .948, .205, .075, 'trunk rag'],
  cf_ysolt:           [1.080, .175, .084, 'bust hem'],
  ew_bellows:         [ .855, .230, .093, 'trunk apr'],
  keel_captain:       [1.200, .165, .091, 'trunk jabot'],
  null_conductor:     [1.220, .135, .083, 'trunk studs'],
  barrow_threadkeeper:[1.190, .145, .085, 'trunk lace'],
  span_weaver:        [1.170, .115, .066, 'trunk ruff'],
  rain_crown_sibyl:   [1.030, .130, .081, 'trunk'],
  moonskein_weaver:   [1.016, .145, .103, 'trunk'],
  mirrorqueen:        [1.285, .152, .108, 'trunk'],
  coralregent:        [1.160, .145, .084, 'trunk lace'],
  choirmother:        [1.170, .155, .087, 'trunk'],
  pavilion_mirror:    [1.150, .135, .082, 'trunk'],
  eclipsequeen:       [1.330, .158, .092, 'trunk nec'],
  eclipsedryad:       [1.145, .155, .105, 'trunk sap0 sap1'],
  eye_undertide:      [1.090, .135, .078, 'trunk', .020],
  siren:              [1.010, .155, .079, 'trunk prl'],
  choirsinger:        [1.178, .165, .102, 'trunk stole stb'],
  mournsister:        [1.155, .155, .094, 'robe', .020],
  whitewail:          [1.102, .165, .092, 'trunk rib rag', .020],
  rainseraph:         [1.195, .155, .107, 'trunk cui cd'],
  solstice_flurry:    [1.085, .150, .097, 'trunk ic'],
  weaver:             [1.025, .155, .092, 'trunk shw'],
  tidecantor:         [1.115, .155, .093, 'trunk cols pea']
};

const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
export function fitEnemy(kind, rig) {
  const fit = fits[kind];
  if (!fit) return;
  const [height, width, depth, layers, origin = 0] = fit;
  // Two elliptical caps. Round the distance at the centre seam so normals
  // turn continuously across the sternum, including on metallic surfaces.
  const profile = (x, y) => {
    const u = x / width, v = (y - height) / width;
    const dx = (Math.sqrt(u * u + .08 ** 2) - Math.hypot(.43, .08)) / .565;
    const dy = v / (v > 0 ? 1.08 : .89);
    const r2 = dx * dx + dy * dy;
    // A broad crown with a horizontal tangent at the edge of the cap.
    return r2 >= 1 ? 0 : depth * (1 - r2) ** 2 * (1 + r2);
  };
  const front = width * .48;
  const lift = (x, y, z) => profile(x, y) * ease((z - origin) / front);
  for (const name of layers.split(' ')) {
    const part = rig.parts.find(p => p.name === name);
    if (!part?.f.mesh) throw Error('Missing fitted mesh ' + kind + '/' + name);
    const field = part.f;
    // Keep the original surface colours and topology. Transform normals
    // by the inverse transpose of the displacement's Jacobian.
    const meshes = field.mesh(1).map(mesh => {
      const N = mesh.N.slice(), e = .0005;
      const V = mesh.V.map((p, i) => {
        const [x, y, z] = p, d = lift(x, y, z);
        if (!d) return p;
        const dx = (lift(x + e, y, z) - lift(x - e, y, z)) / (2 * e);
        const dy = (lift(x, y + e, z) - lift(x, y - e, z)) / (2 * e);
        const dz = (lift(x, y, z + e) - lift(x, y, z - e)) / (2 * e);
        const [a, b, c] = N[i], nz = c / (1 + dz);
        const n = [a - nz * dx, b - nz * dy, nz], len = Math.hypot(...n) || 1;
        N[i] = n.map(v => v / len);
        return [x, y, z + d];
      });
      return { ...mesh, V, N, bind: mesh.V };
    });
    // Ambient occlusion probes the original signed field. Invert the
    // monotone front fade only inside its short transition interval.
    part.f = (x, y, z) => {
      if (z <= origin) return field(x, y, z);
      const d = profile(x, y);
      if (!d || z >= origin + front + d) return field(x, y, z - d);
      let lo = origin, hi = origin + front;
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) / 2;
        if (mid + d * ease((mid - origin) / front) < z) lo = mid;
        else hi = mid;
      }
      return field(x, y, (lo + hi) / 2);
    };
    part.f.mesh = () => meshes;
    part.hi = [part.hi[0], part.hi[1], part.hi[2] + depth];
  }
}
