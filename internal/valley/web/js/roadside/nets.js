// Identify the orchard blocks by their source polygons, never by array
// position. A new outline or row direction needs a fresh look at the row geometry.
// These are the model's first point and deltas in decimetres east and north.
const east = [-1540, -2926, 187, -66, 1018, -2288, -363, -356, -1276, 296];
const west = [-5669, -2823, 2865, -503, -72, -263, 555, -71, 72, 269, 324, -72, -263, -1418, -3745, 925];
const south = [-3898, -6726, 324, 1259, 1199, -295, -313, -1270];

const youngBlock = [-2130, -15596, 151, 1250, 279, -23, 23, 197, 407, -47, 133, 909, 977, -23, 435, -81, -336, -2424, -87, -99, -175, -75];

// South of Taylors Bridge the first rows are still open under the crowns.
// Limit the change to the narrow roadside end, measured from its west edge.
function youngRows(x, z) {
  const depth = x + 213 - ((1559.6 - z) * 151) / 1250;
  if (depth < 32) return { height: 3.55, ratio: 9 };
}

export function orientOrchards(features) {
  features.orchards = features.orchards.flatMap((o) => {
    const matches = (p, angle) => o.a === angle && o.p.length === p.length && p.every((v, i) => v === o.p[i]);
    if (o.k === 'nut' && matches(youngBlock, -1.7087)) return { ...o, crownAt: youngRows };
    if (o.k !== 'apple' || o.net) return o;
    // On the left we look straight up the alleys between rows. On the
    // right the continuous hem is parallel to the road.
    if (matches(east, 1.393)) return { ...o, a: o.a - Math.PI / 2, net: 'ends' };
    if (matches(south, 1.3291)) return { ...o, net: 'side' };
    if (!matches(west, -0.2285)) return o;
    // Split at the dogleg and carry the boundary parallel to the road.
    // The larger block behind keeps its original direction. Both polygons
    // share the same cut from (-232.1,366.0) to (-253.2,479.6).
    const back = [...o.p.slice(0, 8), -211, -1136, -3401, 840];
    const front = [-2321, -3660, ...o.p.slice(8, 14), -344, 85];
    return [
      { ...o, p: back },
      { ...o, p: front, a: Math.atan2(1418, 263), net: 'side' },
    ];
  });
}

// A section over one row, from hanging hem to ridge and down the other side.
// Apple crowns in the valley model have a nominal 95 cm radius.
const PROFILE = [
  [-0.9, 1.48],
  [-1.09, 2.86],
  [-0.66, 3.69],
  [0, 4.07],
  [0.66, 3.69],
  [1.09, 2.86],
  [0.9, 1.48],
];

function section(x, y, z, across, phase, sag, end) {
  return PROFILE.map(([offset, h]) => {
    const w = offset * (1 + 0.11 * Math.sin(phase + h + offset) - (end ? 0.23 : 0));
    const lift = h < 2 ? 0.12 * Math.sin(phase * 0.47 + offset) + 0.09 * Math.cos(phase * 0.15) : 0;
    return [x + across[0] * w, y + h - sag + lift, z + across[1] * w];
  });
}

function join(m, a, b, start, end, cloth) {
  for (let i = 1; i < a.length; i++) {
    const p = a[i - 1],
      q = a[i],
      r = b[i - 1];
    const [x, y, z] = q.map((v, j) => v - p[j]);
    const [u, v, w] = r.map((n, j) => n - p[j]);
    const normal = [y * w - z * v, z * u - x * w, x * v - y * u];
    const length = Math.hypot(...normal);
    m.face(
      [p, q, b[i], r],
      normal.map((n) => n / length),
      [
        [start, i - 1],
        [start, i],
        [end, i],
        [end, i - 1],
      ],
      cloth,
    );
  }
}

export function buildNets({ features, bank, solids, Solid, skin, MATERIAL, orchardRows, APPLE_ROW }) {
  const bundle = skin(MATERIAL.cloth, [0.24, 0.28, 0.20]);
  const tie = skin(MATERIAL.trim, [0.113, 0.118, 0.088]);
  const post = skin(MATERIAL.timber, [0.2, 0.18, 0.15], { opening: 1 });
  for (const o of features.orchards) {
    if (!o.net) continue;
    const m = new Solid(),
      supports = new Solid(),
      folded = new Solid(),
      across = [Math.sin(o.a), Math.cos(o.a)];
    const rows = [...orchardRows(o, APPLE_ROW)].filter((row) => row.to - row.from >= 12);
    // Limit the inference to visible rows and the front of the long alleys.
    const visible = o.net === 'side' ? rows.slice(-4) : rows;
    for (const { from, to, at } of visible) {
      const seed = Math.abs(Math.round(from * 191 + to * 67)) % 256;
      const cloth = skin(MATERIAL.mesh, [0.285, 0.34, 0.221], { opening: 1, seed });
      // Match the native trellis posts exactly, including partial end bays.
      const bays = Math.max(1, Math.round((to - from - 4) / 9));
      const step = (to - from - 4) / bays;
      const count = o.net === 'side' ? bays : Math.min(bays, 4);
      let previous;
      for (let i = 0; i <= count * 4; i++) {
        const s = (i * step) / 4,
          [x, z] = at(from + 2 + s);
        const { y } = bank(x, z);
        const f = (i % 4) / 4;
        const sag = 4 * f * (1 - f) * (0.23 + 0.115 * Math.sin(seed + s));
        const end = i === 0 || i === bays * 4;
        const ring = section(x, y, z, across, seed + s * 1.74, sag, end);
        if (!f) supports.beam([x, y + 3.24, z], ring[3].slice(), 0.078, 0.078, post);
        // The gathered cloth follows the top wire, without the long loose
        // folds of the summer panels or their overhang at each end post.
        const ridge = [x, y + 4.07 - sag * 0.36, z];
        if (previous) {
          folded.beam(previous.ridge, ridge, 0.115, 0.145, bundle);
          if (i % 2 === 1) folded.beam([x, ridge[1] - 0.088, z], [x, ridge[1] + 0.088, z], 0.136, 0.04, tie);
        }
        if (end) {
          for (let j = 0; j < ring.length; j++) {
            const over = (i === 0 ? -1 : 1) * (0.3 + 0.15 * Math.sin(seed + j));
            ring[j][0] += over * across[1];
            ring[j][2] -= over * across[0];
          }
        }
        if (previous) join(m, previous.ring, ring, s - step / 4, s, cloth);
        if (end) {
          const sign = i === 0 ? -1 : 1;
          m.face(
            ring,
            [sign * across[1], 0, -sign * across[0]],
            PROFILE.map(([u, v]) => [u, -v]),
            cloth,
          );
        }
        previous = { ring, ridge };
      }
    }
    if (!m.n) continue;
    solids.push(
      { reach: 530, ...supports.arrays() },
      { reach: 530, nets: 'spread', ...m.arrays() },
      { reach: 530, nets: 'gathered', ...folded.arrays() },
    );
  }
}
