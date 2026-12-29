// The roadside tin shed beyond the painted heritage panel. Local +x points
// north along the long wall, +z towards the seal. Dimensions are estimates.
import { DARK, GALVANISED, iron, paint, sheet, timber } from '../joinery.js';

const end = 8.3, side = 2.75, eaves = 3.54, rise = 1.76;
// The fourth iron finish in built.js sets the threshold at which zinc
// gives way to red oxide. Higher values leave more of the metal intact.
const oxidised = (seed, threshold) => ({ seed, lit: 255, span: [4, threshold] });
const post = timber(0.142, 0.107, 0.075);
const red = iron(0.105, 0.037, 0.018, { seed: 201, lit: 240 });
const zinc = iron(0.264, 0.284, 0.243, oxidised(125, 0.71));
const grey = iron(0.17, 0.19, 0.16, oxidised(120, 0.73));

// The older sheets lie on their sides. The iron shader runs its
// corrugations along v, so rotate the texture, keeping distances in metres.
function panel(p, a, b, bottom, top, depth, look, across = false) {
  const uv = [[a, bottom], [b, bottom], [b, top], [a, top]];
  p.face(uv.map(([x, y]) => [x, y, depth]), look, {
    uv: across ? uv.map(([x, y]) => [y, x]) : uv,
    ao: [0.65, 0.65, 0.94, 0.94],
  });
}

function roadWall(p) {
  // Long horizontal runs of oxidised zinc and a narrower, heavily
  // patched length where the sheets meet the double doors.
  for (const [a, b, seed] of [[-end, -1.66, 193], [-1.66, 1.52, 238]]) {
    panel(p, a, b, -0.2, eaves, 0, iron(0.325, 0.303, 0.24, oxidised(seed, 0.619)), true);
  }
  panel(p, -6.88, -1.66, -0.16, 0.67, 0.012, iron(0.289, 0.226, 0.155, oxidised(190, 0.538)), true);
  panel(p, -1.62, 1.51, 0, 0.83, 0.014, iron(0.305, 0.251, 0.159, oxidised(217, 0.47)), true);
  panel(p, -1.62, 1.51, 2.66, 3.37, 0.014, zinc, true);
  p.small.box([-1.7, 0, 0], [-1.64, eaves, 0.045], red);

  // Small cream door in deep shade under the southern eave.
  p.box([-8.05, -0.09, 0], [-6.92, 2.4, 0.09], DARK);
  p.box([-7.97, -0.03, 0.08], [-7, 2.32, 0.12], paint(0.6, 0.576, 0.4));
  p.small.box([-8.1, 2.39, 0], [-6.86, 2.46, 0.26], red);

  // Sliding doors of different ages. The narrower inset panel, overlap
  // at the foot, latch and rail stand proud of the sheets.
  const join = 4.92;
  panel(p, 1.52, join, -0.2, eaves, 0, grey);
  panel(p, join, end, -0.2, eaves, 0, zinc);
  panel(p, 5.34, end, 0.39, 1.28, 0.035, iron(0.266, 0.21, 0.144, oxidised(212, 0.596)));
  panel(p, 3.74, 4.63, 0.1, 1.75, 0.051, zinc);
  p.small.box([1.46, 3.28, 0], [end, 3.4, 0.1], DARK);
  p.small.box([join - 0.05, 0, 0], [join + 0.055, 3.3, 0.05], red);
  p.small.box([3.68, 1.66, 0.04], [5.11, 1.75, 0.11], red);
  p.small.box([4.79, 1.56, 0.11], [5.02, 1.8, 0.15], DARK);
}

function roof(p) {
  // The older, northern end has much more bare metal showing through.
  const edge = side + 0.23, low = eaves - 0.11, high = eaves + rise + 0.04;
  for (const sign of [-1, 1]) {
    const z = sign * edge;
    for (const [a, b, rare] of [[-end - 0.16, 0.87, 0.306], [0.87, end + 0.16, 0.421]]) {
      const x0 = sign > 0 ? a : b, x1 = sign > 0 ? b : a;
      const look = iron(0.328, 0.253, 0.18, oxidised(184, rare));
      sheet(p, [[x0, low, z], [x1, low, z], [x1, high, 0], [x0, high, 0]], look);
    }
    p.bar([-end, low - 0.06, z], [end, low - 0.06, z], 0.045, 0.12, red);
    for (const x of [-end - 0.16, end + 0.16]) p.bar([x, low - 0.045, z], [x, high - 0.045, 0], 0.055, 0.125, red);
  }
  p.tube([[-end - 0.18, high, 0], [end + 0.18, high, 0]], 0.064, GALVANISED, 7);
}

export function tinShed(p) {
  p.solid(-end, end, -side, side, eaves + rise);
  p.yard([[-8.55, -3], [8.55, -3], [8.55, 4.24], [-8.55, 4.24]], { y: 0, clear: true, soft: 1.5 });
  roof(p);
  roadWall(p.on(0, 0, side));
  panel(p.on(0, 0, -side, Math.PI), -end, end, -0.2, eaves, 0, grey, true);
  for (const sign of [-1, 1]) {
    const q = p.on(sign * end, 0, 0, -sign * Math.PI / 2);
    panel(q, -side, side, -0.2, eaves, 0, grey, sign < 0);
    q.face([[-side, eaves, 0], [side, eaves, 0], [0, eaves + rise, 0]], grey, { uv: [[0, -side], [0, side], [rise, 0]] });
    q.box([-side, eaves - 0.04, 0], [side, eaves + 0.05, 0.085], post);
  }
  const north = p.on(end, 0, 0, -Math.PI / 2);
  panel(north, 0.44, 1.88, 2.03, 3.47, 0.044, iron(0.354, 0.299, 0.226, oxidised(161, 0.529)));
  // Show the joints and dips between the upright gable sheets even
  // beyond the range at which individual corrugations can be resolved.
  for (let i = 1; i <= 7; i++) {
    const x = -side + i * 0.762;
    north.box([x, 0, 0], [x + 0.024, 3.47, 0.024], grey, 0.53);
  }
  north.box([-side, 1.96, 0], [side, 2.04, 0.063], post);
  north.small.bar([1.17, 1.88, 0.08], [1.17, 3.51, 0.08], 0.053, 0.05, post);
  // Open timber return and low corrugated screen behind the northern gable.
  for (const [x, top] of [[2.93, 3.17], [5.32, 2.3]]) {
    north.bar([x, north.ground(x, 0) - 0.15, 0], [x, top, 0], 0.12, 0.13, post);
  }
  north.bar([2.55, 3.36, 0], [5.49, 2.08, 0], 0.13, 0.16, post);
  north.bar([2.76, 1.82, 0], [5.4, 1.82, 0], 0.11, 0.09, post);
  panel(north, 3.44, 5.39, -0.42, 1.13, 0.13, zinc, true);
  const south = p.on(-end, 0, 0, Math.PI / 2);
  panel(south, -2.61, -1.67, -0.08, 2.19, 0.05, red);
  south.bar([-side, 2.56, 0], [side, 2.56, 0], 0.11, 0.09, post);
  south.bar([1.52, -0.31, 0.27], [1.52, 1.29, 0.27], 0.15, 0.16, post);
  south.bar([1.52, 1.1, 0.27], [0.29, 0, 0.27], 0.085, 0.08, post);
}
