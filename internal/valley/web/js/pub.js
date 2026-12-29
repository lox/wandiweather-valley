// The Wandi Pub: a long low house under old iron, with a veranda down the whole of its front,
// its name on a board along the roof, and a deck and a lawn with tables behind.
import {
  DARK, GALVANISED, GUTTER, chance, balustrade, bracket, bunting, chair, cloth, festoon, gable, gutter, iron, lean, paint, pediment, picnic,
  spread, steps, table, timber, walls,
} from './joinery.js';
import { YARD } from './ribbons.js';
import { CONCRETE, MATERIAL, skin } from './solid.js';

const MAROON = paint(0.224, 0.044, 0.039);
const MAROON_BOARDS = skin(MATERIAL.boards, [0.185, 0.044, 0.037], { seed: 30 });
const CREAM = paint(0.62, 0.49, 0.25);
const PALE_BOARDS = skin(MATERIAL.boards, [0.50, 0.42, 0.24], { seed: 74 });
const LACE = paint(0.72, 0.66, 0.50);
const ROOF = iron(0.345, 0.341, 0.32, { seed: 60 });
const SLATE = paint(0.032, 0.043, 0.05);
const DOOR = -4.15;
const JARRAH = timber(0.085, 0.036, 0.022);
const SLAB = timber(0.20, 0.165, 0.125);
const FLAGS = [cloth(0.45, 0.035, 0.045), cloth(0.026, 0.093, 0.28), cloth(0.041, 0.245, 0.129), cloth(0.65, 0.385, 0.036)];

// Metres from the middle of the main outline: south is left as seen from the road.
const [SOUTH, NORTH] = [-16.9, 17.3];
const [EDGE, WALL, BACK] = [4.3, 1.55, -4.1]; // of the veranda, the front wall and the back
const [EAVES, RISE, BEAM] = [3.05, 1.32, 2.26];
// The entry is the fifth of eleven bays. The bays widen to its north.
const post = (k) => k <= 5 ? SOUTH + 2.85 * k : NORTH - (11 - k) * 3.325;

// walls() measures its windows from the wall's midpoint.
const windows = (centre, count) => Array.from({ length: count }, (_, i) => ({
  x: centre - (SOUTH + NORTH) / 2 + (i - (count - 1) / 2) * 1.02, y: 0.82, w: 0.93, h: 1.31, frame: 0.06,
}));
const FRONT = [
  ...windows(-9.9, 1), ...windows(-7.3, 3),
  { x: DOOR - (SOUTH + NORTH) / 2, w: 1.65, h: 2.14, door: 'glazed', leaves: 2 },
  ...windows(-0.9, 3), ...windows(4.65, 2), ...windows(8.52, 2), ...windows(12.65, 2),
];

export function pub(at) {
  const p = at.on(0, 0.12);
  const climb = (p.ground(0, 26) - 0.02) / (26 - EDGE);
  // Gravel out to the road, then what is under the house and the deck, and the path behind.
  p.yard([[-21, EDGE], [-20, 20], [-13, 23], [1, 27], [21, 31.5], [20.5, EDGE]], { y: -0.06 - EDGE * climb, climb: [0, climb], surface: YARD.gravel, soft: 2.5 });
  p.yard([[SOUTH - 0.1, EDGE + 0.2], [NORTH + 0.1, EDGE + 0.2], [NORTH + 0.1, BACK], [SOUTH - 0.1, BACK]], { y: -0.1, surface: YARD.concrete, soft: 0.6, clear: true });
  const behind = p.ground(-8, -8);
  p.yard([[-13.2, BACK], [2.9, BACK], [2.9, -15.3], [-3.5, -15.3], [-3.6, -10.3], [-13.2, -10.3]], { y: behind - 0.05, surface: YARD.dirt, soft: 1.2, clear: true });
  p.yard([[-21, 4], [-17.2, 4], [-17.2, -5], [-13.8, -7], [-13.8, -12], [-4, -11], [-4, -13.2], [-21, -13.5]], { y: behind, surface: YARD.gravel, soft: 1.5 });

  house(p);
  front(p);
  board(p);
  planters(p);
  wing(p, behind);
  deck(p, behind);
  lawn(p);
}

function house(p) {
  const bar = { floor: 0, wide: 5.2, high: 2.7, lit: 235, seed: 41 };
  walls(p.on(0, 0, WALL), {
    x0: SOUTH, x1: NORTH, deep: WALL - BACK, high: EAVES, look: CREAM, dado: { high: 1.1, look: MAROON_BOARDS }, foot: 0.9, trim: MAROON, leaf: MAROON, room: bar, shade: { front: 0.85, back: 0.8 },
    front: FRONT, left: [{ x: 0.3, y: 0.95, w: 0.85, h: 1.15 }],
    back: [{ x: 5.4, w: 1.5, h: 2.08, door: 'glazed', leaves: 2 }, { x: 8.2, y: 0.8, w: 1.1, h: 1.2 }, { x: 9.6, y: 0.8, w: 1.1, h: 1.2 }, { x: 11.9, y: 0.8, w: 1.1, h: 1.2 }, { x: -6, y: 0.9, w: 0.9, h: 1.1 }, { x: -10, y: 0.9, w: 0.9, h: 1.1 }, { x: -14, y: 0.9, w: 0.9, h: 1.1 }],
  });
  const [mid, half] = [(WALL + BACK) / 2, (WALL - BACK) / 2];
  for (const [x, turn] of [[SOUTH, Math.PI / 2], [NORTH, -Math.PI / 2]]) pediment(p.on(x, 0, mid, turn), half, EAVES, RISE, PALE_BOARDS);
  gable(p, { x0: SOUTH, x1: NORTH, z0: BACK, z1: WALL, eaves: EAVES, rise: RISE, look: ROOF, trim: MAROON });
  p.solid(SOUTH, NORTH, BACK, WALL, EAVES + RISE);

  // What stands on the roof: the cooler behind the board, flues and the old chimney.
  p.box([DOOR - 0.6, 4.1, -1.9], [DOOR + 0.6, 5.04, -0.7], skin(MATERIAL.boards, [0.44, 0.40, 0.30]));
  p.box([DOOR - 0.66, 5.04, -1.96], [DOOR + 0.66, 5.11, -0.64], paint(0.5, 0.46, 0.36));
  for (const [x, z, y] of [[0.64, 0.35, 5.25], [6.7, -0.2, 5.1], [-16.1, 0.9, 4.2]]) {
    p.turned(x, z, [[0.1, 3.2], [0.1, y], [0.15, y], [0.15, y + 0.13], [0.02, y + 0.22]], GALVANISED, 10);
    p.small.turned(x, z, [[0.2, y - 1.45], [0.11, y - 1.3]], GUTTER, 10);
  }
  const bricks = skin(MATERIAL.brick, [0.46, 0.41, 0.35], { seed: 80 });
  p.box([-3.95, 0, -5.15], [-2.95, 5.7, -4.45], bricks);
  p.box([-4.02, 5.55, -5.22], [-2.88, 5.75, -4.38], bricks);
  for (const x of [-3.7, -3.2]) p.turned(x, -4.8, [[0.12, 5.75], [0.1, 6.15], [0.13, 6.2]], paint(0.3, 0.13, 0.08), 10);
}

function front(p) {
  // The slab, lit less the further in it goes.
  p.face([[SOUTH - 0.15, 0, EDGE + 0.2], [NORTH + 0.15, 0, EDGE + 0.2], [NORTH + 0.15, 0, WALL], [SOUTH - 0.15, 0, WALL]], CONCRETE, { ao: [0.95, 0.95, 0.6, 0.6] });
  p.face([[SOUTH - 0.15, -0.5, EDGE + 0.2], [NORTH + 0.15, -0.5, EDGE + 0.2], [NORTH + 0.15, 0, EDGE + 0.2], [SOUTH - 0.15, 0, EDGE + 0.2]], CONCRETE);
  p.floor([SOUTH, 0, (WALL + EDGE) / 2], [NORTH, 0, (WALL + EDGE) / 2], (EDGE - WALL) / 2 + 0.1);

  lean(p, { x0: SOUTH - 0.3, x1: NORTH + 0.3, z0: WALL, z1: EDGE + 0.2, y0: 2.82, y1: 2.5, look: ROOF });
  gutter(p, [SOUTH - 0.3, 2.47, EDGE + 0.25], [NORTH + 0.3, 2.47, EDGE + 0.25]);
  p.bar([SOUTH - 0.02, BEAM + 0.08, EDGE - 0.1], [NORTH + 0.02, BEAM + 0.08, EDGE - 0.1], 0.075, 0.17, MAROON);
  const under = p.shaded(0.77);
  // The north end returns all the way to the last post. The south end is open.
  under.box([NORTH - 0.09, 0, WALL], [NORTH, 1.1, EDGE - 0.12], MAROON_BOARDS);
  under.box([NORTH - 0.09, 1.1, WALL], [NORTH, 2.42, EDGE - 0.12], CREAM);
  for (let k = 0; k <= 11; k++) {
    const x = post(k);
    under.box([x - 0.064, 0, EDGE - 0.165], [x + 0.064, BEAM, EDGE - 0.035], MAROON);
    for (const way of [-1, 1]) if (k + way >= 0 && k + way <= 11) bracket(p, x + way * 0.064, BEAM, EDGE - 0.1, way, 0.4, LACE);
    under.small.bar([x, 2.72, WALL], [x, BEAM + 0.05, EDGE - 0.1], 0.06, 0.115, MAROON);
    if (!k) continue;
    const a = post(k - 1);
    if (k !== 5) bunting(p, [a, 2.25, 4.11], [x, 2.25, 4.11], 0.055, FLAGS.map((_, i) => FLAGS[(i + k) % FLAGS.length]), { gap: 0.87, wide: 0.18, long: 0.22 });
    festoon(under, [a, 2.31, 3.85], [x, 2.31, 3.85], 0.23, 0.61, 0.13);
  }
  for (const x of [-12, -2.46, 2.6, 10.34]) under.small.box([x - 0.09, 2.07, WALL + 0.04], [x + 0.09, 2.31, WALL + 0.21], DARK);
  under.small.box([DOOR - 0.68, 0.002, WALL + 0.15], [DOOR + 0.68, 0.02, WALL + 1.0], DARK, 0.5);

  // Mismatched dining sets, some paired beneath the long windows. Keep the
  // whole entrance bay clear for the walkway between the planters.
  const oak = timber(0.30, 0.135, 0.048);
  for (const [i, [x, length]] of [[-15.1, 1.95], [-12.4, 1.72], [-9.9, 1.75], [-7.23, 1.65],
    [-1.52, 1.62], [0.3, 1.73], [4.6, 1.46], [8.45, 1.6], [12.22, 1.81], [15.48, 1.68]].entries()) {
    const top = i % 3 ? SLAB : oak;
    const frame = i % 4 === 0 ? oak : JARRAH;
    const z = 2.72 + 0.23 * chance(i);
    table(under.on(x, 0, z), length, 0.79, 0.77, top, frame);
    for (const v of [-1, 1]) for (const u of [-1, 1]) {
      const q = under.small.on(x + u * length * 0.23, 0, z + v * 0.61, (v > 0 ? Math.PI : 0) + u * 0.13);
      chair(q, frame, top);
      if (i % 3) for (const y of [0.58, 0.69, 0.78]) q.box([-0.17, y, -0.226], [0.17, y + 0.035, -0.205], frame);
    }
    under.small.box([x - 0.057, 0.77, z - 0.04], [x + 0.057, 0.858, z + 0.04], LACE);
  }

  // The timber name hangs between the entry posts. Brewery signs project
  // perpendicular to the facade and read from either end of the veranda.
  p.sign('slab', DOOR, 2.15, EDGE + 0.025, { wide: 1.85, back: [0.2, 0.17, 0.13] });
  for (const x of [DOOR - 0.7, DOOR + 0.7]) p.small.bar([x, 2.34, EDGE], [x, 2.45, EDGE], 0.02, 0.02, DARK);
  for (const [k, name] of [[0, 'pubSouth'], [2, 'pubPale'], [4, 'pubBlue'], [6, 'pubRound'], [9, 'pubBright'], [10, 'pubNorth']]) {
    const x = post(k), z = EDGE + 0.4;
    const width = p.site.signs.at[name][4];
    for (const h of [2.04, 2.23]) p.bar([x, h, EDGE - 0.06], [x, h, z], 0.027, 0.027, DARK);
    for (const side of [-1, 1]) p.on(x, 2.12, z, side * Math.PI / 2).sign(name, 0, 0, 0.056);
    if (k === 6 || k === 9) {
      const r = width * 0.47;
      p.on(x, 2.12, z, Math.PI / 2).plate(spread(0, 2 * Math.PI, 25).slice(0, 24).map((a) => [r * Math.cos(a), r * Math.sin(a)]), -0.05, 0.1, SLATE);
    }
  }
}

// Its name, on a board standing along the front of the roof with stays behind it.
function board(p) {
  const q = p.on(DOOR, 3.1, WALL + 1.12);
  q.sign('pub', 0, 1.05, 0.05, { back: [0.16, 0.13, 0.10] });
  for (const x of [-3.3, -1.1, 1.1, 3.3]) {
    q.bar([x, -0.1, 0.0], [x, 1.3, 0.0], 0.06, 0.06, GUTTER, [0, 0, 1]);
    q.small.bar([x, 1.2, 0], [x, 0.85, -1.6], 0.035, 0.035, GUTTER);
  }

  // The smaller red board stands on a white trestle upslope of the gutter.
  const sign = p.on(-12.46, 4.92, 0.65);
  sign.box([-0.675, -0.655, -0.13], [0.675, 0.655, 0.04], LACE);
  sign.sign('pubRoof', 0, 0, 0.045);
  for (const side of [-1, 1]) {
    sign.bar([side * 0.53, -1.73, 0.41], [side * 0.43, -0.62, 0], 0.052, 0.052, LACE);
    sign.bar([side * 0.53, -1.2, -0.82], [side * 0.43, -0.62, 0], 0.052, 0.052, LACE);
    sign.small.bar([-side * 0.53, -1.58, 0.37], [side * 0.43, -0.64, 0], 0.04, 0.04, LACE);
  }
}

// One continuous walk through the two staggered rows of half-barrels.
// Follow the rise of the gravel and ease south past the old stump.
function planters(p) {
  const chalk = p.on(DOOR - 1.17, 0, 2.95, -0.13);
  chalk.box([-0.329, 0.17, -0.037], [0.329, 1.16, 0.012], JARRAH);
  chalk.sign('chalk1', 0, 0.675, 0.017, { wide: 0.605 });
  for (const k of [-0.31, 0.31]) {
    chalk.bar([k, 0, 0.018], [k, 1.18, 0], 0.046, 0.046, JARRAH);
    chalk.bar([k, 0, -0.5], [k, 1.18, -0.03], 0.046, 0.046, JARRAH);
  }
  const sand = skin(MATERIAL.concrete, [0.54, 0.375, 0.20]);
  const centre = (z) => DOOR - (z - 4.5) * (0.082 + 0.008 * (z - 4.5));
  const half = 0.99;
  const edge = ([x, y, z], side, depth = 0) => [x + half * side, y - depth, z];
  let a = [DOOR, 0, 4.5];
  for (const z of [5.2, 6.7, 8.25, 9.8, 11.4, 13, 14.3]) {
    const x = centre(z);
    const b = [x, p.ground(x, z) + 0.045, z];
    p.face([edge(a, -1), edge(b, -1), edge(b, 1), edge(a, 1)], sand);
    for (const side of [-1, 1]) p.face([edge(a, side), edge(b, side), edge(b, side, 0.12), edge(a, side, 0.12)], sand, { ao: 0.74 });
    p.floor(a, b, half);
    a = b;
  }
  p.face([edge(a, -1), edge(a, -1, 0.12), edge(a, 1, 0.12), edge(a, 1)], sand);
  for (const [i, depth] of [5.93, 7.73, 9.60, 11.51, 13.61].entries()) {
    for (const side of [-1, 1]) {
      const z = depth + side * 0.34;
      barrel(p, centre(z) + side * (1.51 + 0.09 * chance(i + side)), z, i * 15 + side);
    }
  }
  barrel(p, -4.72, 16.33, 84);
  const stump = p.on(-6.26, p.ground(-6.26, 16.69), 16.69);
  stump.turned(0, 0, [[0.56, -0.12], [0.46, 0.14], [0.36, 0.6], [0.38, 0.78]], timber(0.185, 0.154, 0.119), 11);
  stump.tube([[0, 0.77, 0], [0, 0.79, 0]], 0.38, SLAB, 11);

  // Service cabinet and its pair of yellow bollards just inside the south rails.
  const box = p.on(-15.73, p.ground(-15.73, 15.3), 15.3, 0.34);
  box.box([-0.65, -0.24, -0.38], [0.65, 1.64, 0.38], paint(0.215, 0.286, 0.27));
  for (const side of [-1, 1]) {
    box.small.box([0.31 * side - 0.29, 0.19, 0.38], [0.31 * side + 0.29, 1.56, 0.405], paint(0.245, 0.315, 0.31));
    box.tube([[1, -0.16, side * 0.81], [1, 0.98, side * 0.81]], 0.061, paint(0.82, 0.52, 0.065), 8);
  }
}

function barrel(pub, x, z, seed) {
  const p = pub.on(x, pub.ground(x, z), z, chance(seed) * 6.28);
  const hoop = paint(0.32, 0.34, 0.319);
  const oak = timber(0.076, 0.06, 0.049);
  p.turned(0, 0, [[0.331, -0.04], [0.389, 0.2], [0.412, 0.49], [0.38, 0.49], [0.377, 0.432]], oak, 20);
  p.tube([[0, 0.42, 0], [0, 0.444, 0]], 0.377, paint(0.044, 0.03, 0.017), 18);
  for (const [r, y] of [[0.361, 0.05], [0.391, 0.194], [0.409, 0.367]]) {
    p.turned(0, 0, [[r, y], [r + 0.008, y + 0.044]], hoop, 20);
  }
  for (let j = 0; j < 20; j++) {
    const angle = (j * 2 * Math.PI) / 20;
    const point = (r, h) => [r * Math.cos(angle), h, r * Math.sin(angle)];
    p.small.bar(point(0.39, 0.238), point(0.414, 0.49), 0.005, 0.006, DARK);
  }
  // Central box plant with scattered small blossoms at the rim.
  for (let j = 0; j < 13; j++) {
    const a = j * 2.39 + seed, h = 0.64 + 0.36 * chance(j + seed), r = 0.026 + j * 0.015;
    const u = r * Math.cos(a), v = r * Math.sin(a);
    const tint = 0.52 + 0.65 * chance(seed - j);
    const leaf = paint(0.078 * tint, 0.13 * tint, 0.022 * tint);
    p.tube([[0.3 * u, 0.44, 0.3 * v, 0.013], [u, h - 0.137, v, 0.025]], 0.023, JARRAH, 5);
    p.tube([[u, h - 0.192, v, 0.026], [u, h - 0.085, v, 0.102], [u * 1.27, h, v, 0.037]], 0.046, leaf, 5);
    for (let k = 0; k < 4; k++) {
      const dir = 2.4 * k + a, dx = 0.075 * Math.cos(dir), dz = 0.075 * Math.sin(dir);
      p.small.tube([[u, h - 0.13, v, 0.029], [u + dx, h - 0.064, v + dz, 0.056], [u + dx * 1.5, h - 0.026, v + dz * 1.5, 0.01]], 0.022, leaf, 4);
    }
    if (chance(seed + 8) > 0.46 && j < 8) {
      const b = 0.29 * Math.cos(a), c = 0.29 * Math.sin(a);
      const petal = chance(j * 42 + seed) > 0.38 ? LACE : paint(0.79, 0.075, 0.21);
      p.small.tube([[b, 0.435, c, 0.012], [b, 0.515, c, 0.049]], 0.03, leaf, 5);
      p.small.tube([[b, 0.51, c, 0.026], [b, 0.545, c, 0.052], [b, 0.57, c, 0.016]], 0.04, petal, 6);
    }
  }
}

// The kitchen wing running back from the middle.
function wing(p, behind) {
  const q = p.on(-0.35, 0, BACK, Math.PI);
  const long = 11.1;
  walls(q.on(3.15, 0, long / 2, -Math.PI / 2), { x0: -long / 2, x1: long / 2, deep: 6.3, high: 2.85, look: PALE_BOARDS, foot: 0.3 - behind, trim: MAROON, leaf: MAROON, room: { floor: 0, lit: 120, seed: 9 },
    front: [{ x: 3.0, y: 0.95, w: 1.0, h: 1.05 }, { x: 0.4, w: 0.85, h: 2.05, door: 'panelled' }, { x: -2.6, y: 0.95, w: 1.0, h: 1.05 }],
    back: [{ x: -3.0, y: 0.95, w: 1.0, h: 1.05 }, { x: 0.6, y: 0.95, w: 1.4, h: 1.05 }], left: [{ x: -1.2, y: 0.95, w: 0.95, h: 1.1 }], right: [{ x: 1.4, y: 0.95, w: 0.95, h: 1.1 }] });
  const r = q.on(3.15, 0, long / 2, -Math.PI / 2);
  gable(r, { x0: -long / 2, x1: long / 2 + 2, z0: -6.3, z1: 0, eaves: 2.85, rise: 1.3, look: ROOF, trim: MAROON });
  pediment(q.on(0, 0, long), 3.15, 2.85, 1.3, PALE_BOARDS);
  p.solid(-3.5, 2.8, BACK - long, BACK, 4.1);
}

// The deck in the corner behind, under a roof of its own that falls away from the house.
function deck(p, behind) {
  const [a, b, far] = [-13, -3.5, -10.1];
  const y = -0.03;
  p.face([[a, y, BACK], [a, y, far], [b, y, far], [b, y, BACK]].reverse(), timber(0.12, 0.085, 0.06), { ao: [0.4, 0.4, 0.7, 0.7], uv: [[0, 0], [b - a, 0], [b - a, BACK - far], [0, BACK - far]] });
  p.floor([a, y, (BACK + far) / 2], [b, y, (BACK + far) / 2], (BACK - far) / 2);
  const q = p.on(0, 0, BACK, Math.PI); // out from the back wall, with the south to the right
  const roof = iron(0.10, 0.115, 0.12, { seed: 20 });
  lean(q, { x0: -b - 0.05, x1: -a + 0.35, z0: 0, z1: BACK - far + 0.4, y0: 2.86, y1: 2.36, look: roof, rafter: SLATE, under: paint(0.30, 0.31, 0.30) });
  gutter(q, [-b, 2.33, BACK - far + 0.45], [-a + 0.35, 2.33, BACK - far + 0.45], SLATE);
  q.bar([-a + 0.36, 2.78, 0], [-a + 0.36, 2.28, BACK - far + 0.4], 0.04, 0.2, SLATE);
  // Skirts: a painted edge, then rough boards down to the ground.
  const skirt = (u, v) => {
    const l = Math.hypot(v[0] - u[0], v[1] - u[1]);
    const s = p.on(u[0], 0, u[1], Math.atan2(v[1] - u[1], v[0] - u[0]));
    s.box([0, y - 0.24, -0.05], [l, y - 0.005, 0], SLATE);
    s.face([[0, behind - 0.4, -0.08], [l, behind - 0.4, -0.08], [l, y - 0.24, -0.08], [0, y - 0.24, -0.08]], timber(0.13, 0.095, 0.065), { ao: [0.4, 0.4, 0.6, 0.6] });
    return s;
  };
  const west = skirt([b, far], [a, far]);
  const south = skirt([a, far], [a, BACK]);
  const l = b - a;
  for (const x of spread(0.06, l - 0.06, 4)) west.shaded(0.85).box([x - 0.055, 0, -0.17], [x + 0.055, 2.35, -0.06], JARRAH);
  for (const x of [1.75, 3.4]) south.shaded(0.85).box([x - 0.055, 0, -0.17], [x + 0.055, 2.45, -0.06], JARRAH);
  const rails = { post: JARRAH, rail: SLATE, fill: 'rods', high: 1.0, gap: 3.2 };
  balustrade(west, [0, y, -0.11], [l, y, -0.11], rails);
  balustrade(south, [1.75, y, -0.11], [BACK - far, y, -0.11], rails);

  // Steps down at the corner, to a round of concrete.
  const drop = -behind - 0.03;
  const s = south.on(0.92, behind, 0);
  steps(s, -0.75, 0.75, drop, 0, 4, JARRAH, 0.3);
  for (const x of [-0.8, 0.8]) {
    s.bar([x, drop + 0.98, 0.05], [x, 0.98, 1.25], 0.09, 0.05, SLATE);
    s.box([x - 0.05, -0.1, 1.15], [x + 0.05, 1.0, 1.25], JARRAH);
    for (const v of [0.22, 0.4, 0.58, 0.76]) s.small.bar([x, drop + v, 0.05], [x, v, 1.2], 0.014, 0.014, SLATE);
  }
  s.floor([0, 0.05, 1.6], [0, drop, -0.1], 0.75);
  s.turned(0, 2.0, [[1.25, -0.2], [1.25, 0.03], [0.001, 0.035]], CONCRETE, 18);

  const in_ = p.shaded(0.7);
  for (const [x, z, turn] of [[-11.4, -8.4, 0], [-8.6, -8.7, 0], [-5.6, -8.5, 0], [-10.6, -5.9, 0], [-7.4, -6.1, 0]]) {
    const t = in_.on(x, y, z, turn);
    table(t, 1.5, 0.75, 0.75, JARRAH, SLATE);
    for (const [u, w, r] of [[-0.35, 0.7, 0.1], [0.4, 0.72, -0.2], [-0.4, -0.7, Math.PI], [0.35, -0.74, Math.PI + 0.25]]) chair(t.small.on(u, 0, w, r + Math.PI), DARK);
  }
  for (const z of [-5.6, -8.6]) festoon(p, [a + 0.2, 2.45 - (BACK - z) * 0.03, z], [b, 2.5 - (BACK - z) * 0.03, z], 0.12, 0.8, 0.5);
}

// Tables under the trees, and a basket of fire for the winter.
function lawn(p) {
  const old = timber(0.17, 0.125, 0.085);
  for (const [x, z, turn] of [[-17.5, -17, 0.5], [-13.2, -19.5, 0.35], [-9.0, -16.6, 0.45], [-19.5, -22.5, 0.7], [-14.6, -25.4, 0.3], [-8.4, -22.6, 0.55], [-23.6, -18.2, 0.9]]) picnic(p.on(x, p.ground(x, z), z, turn), old);
  const fire = p.on(-16.0, p.ground(-16, -21.5), -21.5, 0.4);
  const rust = iron(0.055, 0.035, 0.026, { seed: 240 });
  for (const s of [-0.34, 0.34]) for (const t of [-0.34, 0.34]) fire.box([s - 0.02, 0, t - 0.02], [s + 0.02, 0.62, t + 0.02], rust);
  for (const y of [0.2, 0.4, 0.58]) for (const [u, v] of [[[-0.36, -0.36], [0.36, -0.36]], [[0.36, -0.36], [0.36, 0.36]], [[0.36, 0.36], [-0.36, 0.36]], [[-0.36, 0.36], [-0.36, -0.36]]]) fire.bar([u[0], y, u[1]], [v[0], y, v[1]], 0.025, 0.05, rust);
  for (const [k, t] of [[-0.12, 0.3], [0.06, -0.4], [0.16, 0.9]]) fire.tube([[-0.3 * Math.cos(t), 0.27 + k * 0.3, k - 0.3 * Math.sin(t)], [0.3 * Math.cos(t), 0.33 + k * 0.3, k + 0.3 * Math.sin(t)]], 0.055, timber(0.05, 0.036, 0.026), 7);
  const log = p.on(-19.4, p.ground(-19.4, -20), -20, 1.0);
  log.tube([[-1.5, 0.2, 0], [0.1, 0.22, 0.05], [1.5, 0.19, 0]], 0.21, SLAB, 10);
}
