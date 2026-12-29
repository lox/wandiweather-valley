// Public roadside structures only. Positions are estimates along the road,
// independent of vehicle position and the camera used to view the scene.
import { Place, timber, paint, GALVANISED, chance, log } from '../joinery.js';
import { Solid } from '../solid.js';

import { boards } from './cutting.js';

const back = [0.3, 0.32, 0.31],
  dark = paint(0.036, 0.046, 0.051);
const grey = paint(0.32, 0.34, 0.31);
const wood = timber(0.136, 0.114, 0.079);

function village(p) {
  const { town, blade } = p.site.signs.at;
  const w = town[4],
    h = town[5],
    y = 0.17;
  for (const x of [-1, 1].map((k) => k * (w / 2 + 0.028))) {
    p.box([x - 0.046, Math.min(0, p.ground(x, 0)) - 0.24, -0.05], [x + 0.046, y + h - 0.022, 0.05], dark);
    for (const yy of [y + 0.075, y + h - 0.16])
      p.small.tube(
        [
          [x, yy, 0.05],
          [x, yy, 0.064],
        ],
        0.017,
        grey,
      );
  }
  p.sign('town', 0, y + h / 2, 0.031, { back });
  // The taller, separate Dunphys Hill blade stands beyond the town panel.
  const q = p.on(0.68, 0.3, -0.89, -0.06);
  q.tube(
    [
      [0, q.ground(0, 0) - 0.18, 0],
      [0, 2.36, 0],
    ],
    0.029,
    GALVANISED,
  );
  q.sign('blade', 0, 2.31, 0.043, { back });
  q.small.box([-blade[4] / 2, 2.205, 0.013], [blade[4] / 2, 2.415, 0.035], grey);
}

function painted(p) {
  const { heritage, plaque } = p.site.signs.at;
  const gap = 0.064,
    bottom = 1.44,
    y = bottom + plaque[5] + gap;
  for (const x of [-0.566, 0.566]) {
    p.tube(
      [
        [x, p.ground(x, 0) - 0.32, 0],
        [x, y + heritage[5] - 0.07, 0],
      ],
      0.034,
      GALVANISED,
    );
  }
  for (const [name, base] of [
    ['heritage', y],
    ['plaque', bottom],
  ]) {
    const [, , , , w, h] = p.site.signs.at[name];
    p.box([-w / 2, base, 0.032], [w / 2, base + h, 0.061], timber(0.25, 0.2, 0.117));
    p.sign(name, 0, base + h / 2, 0.065);
    for (const yy of [base + 0.1, base + h - 0.1]) {
      p.small.bar([-0.59, yy, -0.049], [0.59, yy, -0.049], 0.024, 0.038, grey);
    }
  }
}

function traffic(p, name, h) {
  p.tube(
    [
      [0, -0.24, 0],
      [0, h + 0.3, 0],
    ],
    0.034,
    GALVANISED,
  );
  p.sign(name, 0, h, 0.04, { back });
}

// Distribution poles on the low side. Use sagging cable instances, so the
// lines retain the same subpixel filtering as the rest of the valley.
function utility(place, cable) {
  let previous;
  for (const [s, d, h] of [
    [1654, -10.6, 12.9],
    [1736, -8.1, 13.65],
    [1818, -8.6, 10.6],
    [1912, -11, 10.1],
  ]) {
    const p = place({ s, d });
    p.tube(
      [
        [0, -0.5, 0, 0.158],
        [0, h, 0, 0.096],
      ],
      0.12,
      wood,
      10,
    );
    for (const y of [h - 0.38, h - 1.95]) p.box([-1.42, y - 0.05, -0.06], [1.42, y + 0.06, 0.06], wood);
    const ends = [];
    for (const [x, y] of [
      [-1.19, h - 0.35],
      [0, h],
      [1.19, h - 0.35],
      [-1.15, h - 1.91],
      [1.15, h - 1.91],
    ]) {
      p.tube(
        [
          [x, y, 0],
          [x, y + 0.18, 0],
        ],
        0.034,
        grey,
      );
      p.small.tube(
        [
          [x, y + 0.09, 0],
          [x, y + 0.15, 0],
        ],
        0.078,
        dark,
      );
      const end = p.at([x, y + 0.18, 0]);
      if (previous) cable(previous[ends.length], end, 0.85, 0.015);
      ends.push(end);
    }
    if (s === 1736) {
      const q = place({ s: 1728, d: 24 });
      q.tube(
        [
          [0, -0.4, 0, 0.122],
          [0, 9.65, 0, 0.075],
        ],
        0.1,
        wood,
      );
      for (const k of [-1, 1]) cable(p.at([0, h - 1.33 + 0.18 * k, 0]), q.at([0, 9.42 + 0.18 * k, 0]), 0.43, 0.014);
    }
    previous = ends;
  }
}

function roots(site, line) {
  // Fine exposed roots cross the eroded face in short, irregular groups.
  const fine = new Place(site, [0, 0, 0], 0).small;
  for (const s of [1456, 1469, 1472, 1487, 1503, 1538, 1544, 1551, 1555, 1571, 1583]) {
    for (let k = 0; k < 5; k++) {
      const seed = s + k * 19,
        points = [],
        extent = 0.36 + 0.73 * chance(seed);
      for (let i = 0; i <= 8; i++) {
        const t = i / 8,
          d = 5.4 - t * extent;
        const [x, z] = line.at(s + (k - 2) * (0.25 + 0.68 * t) + 0.08 * chance(seed + i), d);
        const y = site.ground(x, z).y;
        points.push([x - (0.11 + 0.06 * chance(seed - i)), y + 0.018, z, (0.022 + 0.062 * chance(seed + 4)) * (1 - 0.92 * t)]);
      }
      fine.tube(points, 0.025, log(0.21, 0.166, 0.125, Math.floor(seed % 255), 0.21), 6);
    }
  }
}

// Broken twigs and chips left by runoff gather in patches at the toe.
function litter(place) {
  for (let i = 0; i < 450; i++) {
    const s = 1433 + 171 * chance(2 * i);
    const t = chance(3 * i + 41);
    const p = place({ s, d: 4.44 - 0.57 * t * t }).small;
    const scale = 0.03 + 0.12 * chance(8 * i + 73) ** 3;
    if (i % 11 === 0) {
      p.tube(
        [
          [-0.05, 0.008, -0.26],
          [0.03, 0.022, 0],
          [0.014, 0.016, 0.23, 0.005],
        ],
        0.014,
        wood,
        4,
      );
    } else {
      const shade = 0.5 + 0.5 * chance(i + 91);
      const c = paint(0.28 * shade, 0.197 * shade, 0.114 * shade);
      p.tube(
        [
          [0, -scale * 0.41, 0, scale],
          [0, scale * 0.44, 0, scale * 0.64],
          [0.014, scale * 0.62, 0, scale * 0.27],
        ],
        scale,
        c,
        5,
      );
    }
  }
}

export function buildCutting(features, manifest, cable, post) {
  const { line } = features.roadside;
  const site = { ground: features.landmarks.ground, coarse: new Solid(), fine: new Solid(), signs: manifest.signs };
  function place({ s, d, turn = 0 }) {
    const [x, z] = line.at(s, d),
      [a, b] = line.at(s - 5),
      [u, v] = line.at(s + 5);
    return new Place(site, [x, site.ground(x, z).y, z], Math.atan2(a - u, v - b) + turn);
  }
  village(place(boards.town));
  painted(place(boards.heritage));
  traffic(place(boards.children), 'children', 1.97);
  for (const [s, d] of [
    [1518.5, 4.27],
    [1520.2, -6.46],
    [1739, 4.15],
    [1740, -6.4],
  ]) {
    const p = place({ s, d });
    traffic(p, 'limit', 2.0 + p.ground(d, 0));
  }
  for (const [s, d] of [
    [1436.5, 4.53],
    [1466, 4.12],
    [1490, 4.05],
    [1581, 4.22],
    [1575, -5.1],
    [1714, 5.22],
    [1714, -5.26],
  ]) {
    post(place({ s, d }).origin, 3, 0.94);
  }
  utility(place, cable);
  roots(site, line);
  litter(place);
  for (const [mesh, reach] of [
    [site.coarse, 1150],
    [site.fine, 120],
  ]) {
    features.landmarks.solids.push({ reach, ...mesh.arrays() });
  }
}
