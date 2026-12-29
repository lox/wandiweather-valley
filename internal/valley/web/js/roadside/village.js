// School Road to the Mountain View Hotel. Reconstruct the public streetscape,
// leaving the private buildings, gardens and vehicle movements alone.
import { Place, paint, timber, GALVANISED, DARK, chance } from '../joinery.js';
import { Solid, CONCRETE } from '../solid.js';

import { warnings, speedPairs } from './village-panels.js';

const back = [0.32, 0.34, 0.31],
  cream = paint(0.7, 0.66, 0.51),
  iron = paint(0.23, 0.265, 0.24);
const pole = timber(0.161, 0.137, 0.103);

function traffic(p, name, y, width) {
  const [, , , , w, h] = p.site.signs.at[name];
  p.tube(
    [
      [0, -0.25, 0],
      [0, y + (0.3 * h * width) / w, 0],
    ],
    0.031,
    GALVANISED,
  );
  p.sign(name, 0, y, 0.041, { back, wide: width });
}

// White finger boards have a second readable face, unlike the traffic signs.
function blade(p, name, dir, low) {
  const w = p.site.signs.at[name][4],
    x = dir * (w / 2 + 0.033),
    y = 2.24;
  p.box([-0.043, -0.32, -0.043], [0.043, y + 0.19, 0.043], cream);
  p.sign(name, x, y, 0.026);
  p.on(0, 0, 0, Math.PI).sign(name, -x, y, 0.026);
  p.box([x - w / 2, y - 0.098, -0.022], [x + w / 2, y + 0.098, 0.022], cream);
  if (low) p.sign(low, 0, 1.68, 0.055, { back });
}

function junctions(place, post) {
  for (const [s, d, name] of warnings) {
    const p = place(s, d, -0.08);
    traffic(p, name, (name === 'villageJunction' ? 2.48 : 2.05) + p.ground(d, 0), p.site.signs.at[name][4]);
  }
  // The village reassurance signs are smaller than those on the cutting.
  for (const [s, a, b] of speedPairs) {
    for (const d of [a, b]) {
      const p = place(s, d, d < 0 ? 0.05 : -0.05);
      traffic(p, 'limit', 2.12 + p.ground(d, 0), 0.64);
    }
    if (s !== 2996) post(place(s - 1, a - 0.47).origin, 3, 0.98);
  }
  for (const [s, d, name, turn] of [
    [1882, -5.35, 'schoolRd', -0.16],
    [2115, 6.1, 'clarkesRd', 0.14],
    [2814, -6.8, 'smithyLane', -0.12],
    [2977, 7.15, 'schoolLane', -0.12],
    [3451, -6.9, 'lardisLane', -0.06],
    [3665, 7.1, 'williamsRd', -0.15],
    [4060, 6.65, 'growlersRd', 0.36],
  ])
    blade(place(s, d, turn), name, d > 0 ? -1 : 1, name === 'williamsRd' ? 'villageCamp' : undefined);
  for (const [s, d, turn] of [
    [2784, 8.9, 2],
    [2988.8, 8.1, 1.5],
    [4062, 11.4, 1.1],
  ]) {
    traffic(place(s, d, turn), 'villageGiveWay', 1.91, 0.88);
  }
  // From the forecourt the flag hangs just to the right of the street blade.
  const flag = place(4065, 6.15, 0.42);
  flag.tube(
    [
      [0, -0.28, 0],
      [0, 4.46, 0],
    ],
    0.024,
    GALVANISED,
  );
  flag.sign('villageFlag', 0.59, 2.35, 0.028, { roll: -0.32 });
  flag.on(0, 0, 0, Math.PI).sign('villageFlag', -0.59, 2.35, 0.028, { roll: 0.32 });
}

function transformer(p, y, k) {
  const q = p.on(0.44 * k, y, 0);
  q.box([-0.47, -0.09, -0.19], [0.47, 0, 0.19], iron);
  q.tube(
    [
      [0, 0, 0],
      [0, 0.84, 0],
    ],
    0.315,
    iron,
    12,
  );
  for (const h of [0.02, 0.77, 0.84])
    q.tube(
      [
        [0, h, 0],
        [0, h + 0.04, 0],
      ],
      0.34,
      GALVANISED,
      12,
    );
  for (const x of [-0.17, 0.17])
    q.tube(
      [
        [x, 0.87, 0],
        [x, 1.12, 0],
      ],
      0.055,
      DARK,
    );
  for (let i = 0; i < 12; i++) {
    const fin = q.small.on(0, 0, 0, (i * Math.PI) / 6);
    fin.box([-0.015, 0.108, 0.307], [0.015, 0.714, 0.39], iron);
  }
  q.small.tube(
    [
      [0.17, 1.12, 0],
      [0.25, 1.36, 0],
      [0, 1.52, 0],
      [-0.44 * k, 1.65, 0],
    ],
    0.015,
    DARK,
  );
}

// Approximate cross-arm stations, not a utility survey. Group the spans
// around the visible transformers, with shorter spans through the bends.
// The first pole already stands at the end of the cutting run.
const distribution = [
  [1912, -11, 10.1],
  [1993, -8.1, 11],
  [2061, -8, 10],
  [2120, -7.8, 10.4],
  [2204, -6.6, 10.8],
  [2280, -7.8, 10],
  [2344, -5.25, 10.4],
  [2401, -6, 10.55, true],
  [2451, -6, 10.2],
  [2500, -6.1, 10.7],
  [2551, -6.4, 10.8],
  [2581, -7, 10],
  [2637, -6.5, 10.6],
  [2686, -6.5, 10],
  [2742, -6.3, 10.8],
  [2783, -6.6, 10.4],
  [2827, -6, 10.7],
  [2876, -8.45, 10.85, true],
  [2924, -6.4, 10.5],
  [2984, -6.3, 10.6],
  [3032, -6.3, 10.3],
  [3083, -6.6, 10.4],
  [3167, 7, 10.5],
  [3259, 6.1, 11],
  [3320, -6.4, 10.7],
  [3383, -6.5, 10.3],
  [3429, -7, 10.5],
  [3483, -6.4, 10.4],
  [3541, -6.9, 10],
  [3599, -6.8, 10.1],
  [3647, -7.7, 10.7],
  [3727, -7.8, 11.5],
  [3810, -7.5, 10.5],
  [3888, -6.5, 10.7],
  [3991, 6.2, 10.5, true],
  [4044, 7.35, 11],
];

function utilities(place, cable) {
  let prev;
  for (const [s, d, h, can] of distribution) {
    const p = place(s, d),
      arm = h - 0.38,
      low = h - 1.95;
    if (prev) {
      p.tube(
        [
          [0, -0.52, 0, 0.172],
          [0, h, 0, 0.1],
        ],
        0.1,
        pole,
        9,
      );
      for (const y of [arm, low]) p.box([-1.4, y - 0.058, -0.062], [1.4, y + 0.058, 0.062], pole);
      if (can) {
        const base = low - (s === 2876 ? 3.91 : 2.24);
        transformer(p, base, Math.sign(d));
        for (const k of [-0.17, 0.17]) {
          p.small.tube(
            [
              [0.44 * Math.sign(d) + k, base + 1.12, 0],
              [0.44 * Math.sign(d) + k, base + 1.36, 0.25],
              [1.15 * Math.sign(d), low, 0.09],
            ],
            0.018,
            DARK,
            6,
          );
        }
      }
      for (const k of [-1, 1]) p.small.bar([0, low - 0.7, 0], [0.81 * k, low, 0], 0.04, 0.027, iron);
    }
    const ends = [];
    for (const [x, y] of [
      [-1.19, arm + 0.03],
      [0, h],
      [1.19, arm + 0.03],
      [-1.15, low + 0.04],
      [1.15, low + 0.04],
    ]) {
      const end = p.at([x, y + 0.18, 0]);
      if (prev) {
        p.tube(
          [
            [x, y, 0],
            [x, y + 0.18, 0],
          ],
          0.036,
          iron,
          6,
        );
        p.small.tube(
          [
            [x, y + 0.075, 0],
            [x, y + 0.142, 0],
          ],
          0.073,
          DARK,
        );
        const start = prev[ends.length];
        const length = Math.hypot(end[0] - start[0], end[2] - start[2]);
        cable(start, end, 0.28 + 0.0001 * length * length, 0.015);
      }
      ends.push(end);
    }
    prev = ends;
  }
}

// The red-capped public phone is easy to miss straight ahead. The left
// side view gives the box proportions and the open front.
function payphone(p) {
  // Road-facing information cabinet beside the phone and orange-tipped guards.
  const box = p.on(-1.52, 0, 0.23, 0.08);
  for (const x of [-0.39, 0.39])
    box.tube(
      [
        [x, -0.3, 0],
        [x, 2.18, 0],
      ],
      0.032,
      iron,
    );
  box.box([-0.42, 0.78, -0.1], [0.42, 2.18, 0.12], GALVANISED);
  box.box([-0.39, 0.83, 0.118], [0.39, 2.126, 0.14], paint(0.31, 0.45, 0.44));
  box.small.box([-0.364, 1.87, 0.14], [-0.108, 2.06, 0.15], paint(0.096, 0.182, 0.24));
  for (const x of [-0.71, -0.53]) {
    const z = x < -0.6 ? 0.14 : 0.52;
    p.tube(
      [
        [x, -0.22, z],
        [x, 1.3, z],
      ],
      0.023,
      DARK,
      6,
    );
    for (const y of [1.17, 0.8])
      p.tube(
        [
          [x, y, z],
          [x, y + 0.13, z],
        ],
        0.03,
        paint(0.78, 0.127, 0.012),
        6,
      );
  }
  const red = paint(0.61, 0.043, 0.021),
    blue = paint(0.013, 0.035, 0.06);
  p.box([-0.54, -0.24, -0.45], [0.54, 0.038, 0.46], CONCRETE);
  p.box([-0.432, 0.12, -0.37], [0.432, 2.04, -0.295], GALVANISED);
  for (const x of [-0.425, 0.425]) {
    for (const z of [-0.34, 0.34]) p.box([x - 0.022, 0.01, z - 0.026], [x + 0.022, 2.04, z + 0.026], GALVANISED);
    p.box([x - 0.021, 0.26, -0.33], [x + 0.021, 1.13, 0.33], iron);
    p.box([x - 0.024, 1.1, -0.33], [x + 0.024, 1.145, 0.34], GALVANISED);
  }
  p.box([-0.45, 1.943, -0.39], [0.45, 2.035, 0.39], blue);
  p.plate(
    [
      [-0.45, 2.035],
      [-0.45, 2.13],
      [-0.32, 2.24],
      [-0.16, 2.29],
      [0.16, 2.29],
      [0.32, 2.24],
      [0.45, 2.13],
      [0.45, 2.035],
    ],
    -0.39,
    0.78,
    red,
  );
  p.box([-0.35, 1.694, -0.293], [0.352, 1.9, -0.285], paint(0.52, 0.2, 0.132));
  for (const k of [0, 1]) {
    const badge = p.small.on(0, 2.15, 0, (k * Math.PI) / 2);
    badge.tube(
      [
        [0, 0, 0.394],
        [0, 0, 0.415],
      ],
      0.076,
      cream,
      12,
    );
    badge.box([-0.053, 0.016, 0.414], [0.053, 0.038, 0.416], red);
    badge.box([-0.011, -0.04, 0.414], [0.011, 0.018, 0.416], red);
  }
  p.box([-0.41, 0.935, -0.32], [0.41, 0.993, 0.16], iron);
  p.box([-0.16, 0.99, -0.306], [0.278, 1.68, -0.095], GALVANISED);
  p.box([-0.128, 1.043, -0.1], [0.249, 1.59, -0.08], blue);
  p.small.box([-0.041, 1.405, -0.079], [0.203, 1.536, -0.067], cream);
  for (let i = 0; i < 12; i++) {
    const x = 0.016 + (i % 3) * 0.047,
      y = 1.342 - Math.floor(i / 3) * 0.044;
    p.small.box([x, y, -0.083], [x + 0.032, y + 0.03, -0.059], GALVANISED);
  }
  p.small.tube(
    [
      [-0.15, 1.502, -0.08],
      [-0.167, 1.45, 0.03],
      [-0.167, 1.24, 0.03],
      [-0.15, 1.186, -0.08],
    ],
    0.034,
    DARK,
  );
  p.small.tube(
    [
      [-0.167, 1.2, 0.01],
      [-0.19, 0.8, 0.22],
      [-0.21, 0.78, 0.22],
      [-0.22, 0.996, 0.12],
    ],
    0.008,
    DARK,
    5,
  );
}

// Narrow concrete edge and spoon drain, broken at the lanes. Follow the
// actual seal grade rather than stepping a line of level kerbstones.
function kerbs(place) {
  for (const [a, b, d] of [
    [3397, 3468, 3.85],
    [3468, 3481, 3.7],
    [3497, 3522, 3.65],
    [3394, 3440, -4.25],
    [3453, 3478, -4.28],
  ]) {
    let prev;
    for (let i = 0, n = Math.ceil((b - a) / 1.8); i <= n; i++) {
      const p = place(a + ((b - a) * i) / n, d),
        k = Math.sign(d);
      const edge = p.at([0, 0.041, 0]),
        channel = p.at([k * 0.18, 0.005, 0]);
      if (prev) {
        p.site.coarse.beam(prev.edge, edge, 0.141, 0.175, CONCRETE);
        p.site.coarse.beam(prev.channel, channel, 0.25, 0.024, CONCRETE);
      }
      prev = { edge, channel };
    }
  }
}

// Breaks in the roadside canopy, measured along Morses Creek Road. The
// limits cross the older aerial strip in a few places where a broad crown
// used to overhang the open verge. Keep the rest of the hillside intact.
const leftOpen = [
  [2468, 2494, 15], // paddock before the smooth-barked gums
  [2494, 2519, 13.5], // replace the old cluster with the individual trunks
  [2695, 2741, 19], // exposed slope
  [3070, 3116, 15], // end of the white pickets
  [3204, 3261, 12], // low hedge below the crest
  [3320, 3355, 10], // open rails before the spreading conifer
  [3422, 3436, 8], // pavement beside the phone
  [3476, 3495, 10],
  [3600, 3662, 13], // open corner and road to the left
  [3854, 3878, 23], // lawn between the trees behind the rails
];
const rightOpen = [
  [1956, 1970, 10],
  [2146, 2185, 10], // pasture beyond the pair of speed signs
  [2239, 2293, 11], // clipped screen, no tall trunks at the edge
  [2466, 2514, 10],
  [2694, 2725, 10], // short row by the open bank
  [3017, 3113, 14], // low, flat-topped hedge opposite the library
  [3459, 3508, 12], // timber rails on the descent
  [3619, 3644, 12],
];

export function replacesVillage(s, d) {
  if (s < 1956 || s > 3878 || Math.abs(d) >= 23 || !d) return false;
  return (d > 0 ? leftOpen : rightOpen).some(([start, end, reach]) => s >= start && s <= end && Math.abs(d) < reach);
}

function verges(line, roadside, form) {
  // Distinctive silhouettes and gaps interrupt the grouped canopy. Reserve
  // individual trunks, while keeping the surveyed low planting underneath.
  const trunks = [
    [1828, 8.3, 15, form.avenue, 9],
    [1907, 8.7, 21, form.poplar, 2],
    [1912, 9.2, 19, form.poplar, 2],
    [1973, -8, 15, form.broadleaf, 5],
    [1999, 9.2, 16, form.pine, 5],
    [2028, 7.6, 13, form.broadleaf, 7],
    [2044, -7.8, 14, form.broadleaf, 8],
    [2110, 10.5, 15, form.broadleaf, 8],
    [2143, 7.4, 9, form.broadleaf, 7],
    [2166, 6.7, 16, form.avenue, 8],
    [2185, 7.1, 19, form.tallGum, 6],
    [2217, 7.4, 18, form.avenue, 9],
    [2114, -8.5, 16, form.tallGum, 4],
    [2309, 9.4, 18, form.pine, 5],
    [2364, 8, 13, form.broadleaf, 8],
    [2437, 6.7, 9, form.broadleaf, 7],
    // The two pale forked stems stand closer to the seal than the older
    // tree by the fence. The gap on their north side is part of the view.
    [2496.5, 8.9, 22, form.dryGum, 6],
    [2500.4, 8.6, 20, form.tallGum, 5],
    [2506.5, 5.4, 20, form.tallGum, 6],
    [2510.9, 5.6, 18, form.tallGum, 5],
    [2527, 7.9, 12, form.broadleaf, 7],
    [2550, 7, 18, form.tallGum, 6],
    [2642, 6.8, 16, form.avenue, 8],
    // Young trees with separate upright crowns, well below the old
    // columnar windbreak height.
    [2698, -8.6, 7.5, form.broadleaf, 4],
    [2703, -8.4, 8.5, form.broadleaf, 4],
    [2708, -8.5, 7.9, form.broadleaf, 4],
    [2713, -8.7, 8.2, form.broadleaf, 4],
    [2718, -8.9, 8.9, form.broadleaf, 4],
    [2771, 7.3, 11, form.broadleaf, 9],
    [2839, -8.8, 22, form.tallGum, 5],
    [2861, 10.4, 20, form.tallGum, 5],
    [2889, 6.9, 17, form.broadleaf, 9],
    [2905, 6.3, 18, form.tallGum, 6],
    [2928, 7.7, 11, form.broadleaf, 8],
    [3018, 25, 19, form.broadleaf, 6],
    [3034, 9.2, 23, form.avenue, 6],
    [3040, 21, 22, form.broadleaf, 6],
    [3046, 9.7, 24, form.avenue, 6],
    [3118, 9, 10.5, form.broadleaf, 8],
    [3179, -8.1, 12, form.broadleaf, 5],
    [3194, 8, 14, form.broadleaf, 8],
    [3279, -8.9, 14, form.broadleaf, 6],
    [3310, -10.2, 17, form.pine, 4],
    [3369, 10.3, 20, form.pine, 7],
    [3450, 7.3, 21, form.avenue, 9],
    [3469, 8.4, 13, form.broadleaf, 7],
    [3498, 7.4, 12, form.broadleaf, 8],
    [3591, 6, 14, form.broadleaf, 8],
    [3673, 14.2, 13, form.cypress, 4],
    [3695, -7.3, 17, form.tallGum, 6],
    [3704, 7.8, 18, form.avenue, 9],
    [3720, 6.5, 16, form.broadleaf, 8],
    [3738, -7.4, 22, form.tallGum, 6],
    [3754, 6.4, 20, form.avenue, 8],
    [3809, 6.75, 16, form.avenue, 8],
    // Weeping canopy over the fence, then two distinct trunks framing
    // the sunlit lawn. Keep the far bank visible between the crowns.
    [3822, 9.2, 14, form.willow, 9],
    [3849.5, 9.6, 13, form.willow, 8],
    [3883, 10.9, 13, form.avenue, 8],
    [3918, 7, 12, form.broadleaf, 8],
    [3958, 7.7, 11, form.willow, 9],
    [3978, 10.7, 8, form.broadleaf, 7],
    // Two dark silhouettes behind the transformer. The pointed one
    // drops behind the hedge before the wider crown passes the pole.
    [4007, 17, 11.5, form.cypress, 3],
    [4030, 20, 17, form.cypress, 7],
    [4077, -8.9, 16, form.avenue, 9],
  ];
  // The open gravel apron reaches across the old aerial tree samples.
  // Avoid infilling the driveway or the gaps in the public street plantings.
  const replaces = roadside.replaces;
  roadside.replaces = (x, z) => {
    if (x > 249 && x < 288 && z > -221 && z < -164) {
      const q = line.project(x, z, 25);
      if (q && q.d < 0 && q.s > 4016 && q.s < 4066) return true;
    }
    return replaces(x, z);
  };
  for (const run of roadside.runs) {
    if (run.style !== 'plank' && run.style !== 'none') continue;
    const q = line.project(...run.points[0], 9);
    if (!q || q.d < 0 || q.s < 3421 || q.s > 3435) continue;
    // The kerb is near the road. The palings are set behind the payphone.
    run.points = run.points.map((point) => {
      const { s } = line.project(...point);
      return s < 3435 ? line.at(s, 8.12) : point;
    });
  }
  const poles = distribution.slice(1).map(([s, d]) => line.at(s, d));
  const closeToPole = ([x, z]) => poles.some(([u, v]) => (u - x) ** 2 + (v - z) ** 2 < 1.35 ** 2);
  roadside.plants = roadside.plants.filter(([x, z, h]) => {
    const q = line.project(x, z, 16);
    if (!q || q.s < 1750 || q.s > 4100) return true;
    if (closeToPole([x, z])) return false;
    if (h > 4.2 && replacesVillage(q.s, q.d)) return false;
    if (q.d > 0 && q.s > 2854 && q.s < 2876 && q.d < 8.8) return false;
    if (q.d < 0 && q.s > 2860 && q.s < 2885 && q.d > -9) return false;
    if (q.d < 0 && q.s > 2943 && q.s < 3006 && q.d > -10) return false;
    if (q.d > 0 && q.s > 3960 && q.s < 3995 && q.d < 10 && h > 5) return false;
    if (q.d < 0 && q.s > 3965 && q.s < 4016 && q.d > -10) return false;
    if (q.d > 0 && q.s > 2973 && q.s < 3021 && q.d < 12) return false;
    if (q.d > 0 && q.s > 3421 && q.s < 3460 && q.d < 7) return false;
    return h < 4.2 || !trunks.some(([s, d]) => d * q.d > 0 && Math.abs(q.s - s) < 8.6);
  });
  for (const tree of roadside.plants) {
    const [x, z, , kind] = tree;
    if (kind !== form.cypress) continue;
    const q = line.project(x, z, 10);
    if (q && q.d > 0 && q.s > 2314 && q.s < 2335) tree[4] = 1;
  }
  for (const [s, d, h, type, r] of trunks) {
    const point = line.at(s, d);
    if (!closeToPole(point)) roadside.plants.push([...point, h, type, r]);
  }
  // Broken scrub below the gums on either side of the dip and at the
  // transition to clipped grass near the willows.
  for (const [a, b, d] of [
    [2494, 2505, 6.8],
    [2876, 2937, 6.1],
    [3478, 3531, -6],
    [3674, 3716, -5.6],
    [3691, 3737, 5.7],
    [3731, 3790, -6.1],
    [3918, 3944, 6.7],
    [3966, 3987, 6.4],
  ]) {
    for (let s = a; s < b; s += 1.2 + 1.43 * chance(s)) {
      const point = line.at(s, d + Math.sign(d) * chance(s + 2) * 2.2);
      const h = 0.61 + 2.26 * chance(s * 2.5);
      if (!closeToPole(point)) roadside.plants.push([...point, h, h > 2.3 ? form.wattle : form.shrub, h > 2.3 ? 7 : 13]);
    }
  }
}

export function buildVillage({ features, manifest, cable, post, FORM }) {
  const { line } = features.roadside;
  const { ground, plants } = features.landmarks;
  const site = { cable, ground, plants, signs: manifest.signs, coarse: new Solid(), fine: new Solid() };
  function place(s, d, turn = 0) {
    const [x, z] = line.at(s, d),
      [a, b] = line.at(s - 5),
      [u, v] = line.at(s + 5);
    return new Place(site, [x, site.ground(x, z).y, z], Math.atan2(a - u, v - b) + turn);
  }
  junctions(place, post);
  utilities(place, cable);
  kerbs(place);
  payphone(place(3432.85, 7.14, -1.54));
  school(place, post);
  growlers(site, features.roadside, FORM, place(4044, 7.35));
  // Both trunks stand in the hotel gravel, which excludes ordinary verge
  // trees. Place them explicitly along the outer edge of the barrel rows.
  place(4053.6, -10.85).plant(0, 0, FORM.avenue, 23);
  place(4064, -10.6).plant(0, 0, FORM.avenue, 18);
  verges(line, features.roadside, FORM);
  for (const [mesh, reach] of [
    [site.coarse, 1100],
    [site.fine, 150],
  ]) {
    features.landmarks.solids.push({ reach, ...mesh.arrays() });
  }
}

// School Lane meets the main road over a small concrete pipe. One white
// marker, a short low rail and the side-on pole give the corner its scale.
function school(place, post) {
  const mouth = place(2977.9, 6.36, -0.09);
  mouth.box([-0.7, -0.3, -0.4], [0.7, 0.35, 0], CONCRETE);
  mouth.tube(
    [
      [0, 0.02, 0.002],
      [0, 0.02, 0.021],
    ],
    0.274,
    iron,
    14,
  );
  mouth.tube(
    [
      [0, 0.02, 0.021],
      [0, 0.02, 0.034],
    ],
    0.225,
    DARK,
    14,
  );
  post(place(2977.2, 5.4).origin, 3, 0.97);
  for (const x of [-0.57, 0.57])
    mouth.tube(
      [
        [x, 0.2, -0.24],
        [x, 0.67, -0.24],
      ],
      0.026,
      cream,
    );
  mouth.tube(
    [
      [-0.57, 0.66, -0.24],
      [0.57, 0.66, -0.24],
    ],
    0.023,
    cream,
  );

  const p = place(2976.6, 9.85);
  p.tube(
    [
      [0, -0.34, 0, 0.144],
      [0, 8.85, 0, 0.079],
    ],
    0.1,
    pole,
  );
  p.box([-0.08, 8.21, -0.99], [0.08, 8.31, 0.99], pole);
  const line = place(2984, -6.3);
  for (const k of [-0.76, 0.76]) {
    p.tube(
      [
        [0, 8.26, k],
        [0, 8.5, k],
      ],
      0.043,
      iron,
    );
    p.site.cable(line.at([0, 8.72, 0]), p.at([0, 8.5, k]), 0.39, 0.013);
  }

  // Six metal rails and timber gate posts in the grass before the library.
  const gate = place(2958, 8.1, Math.PI / 2);
  for (const x of [-1.6, 1.6])
    gate.tube(
      [
        [x, gate.ground(x, 0) - 0.27, 0],
        [x, 1.26, 0],
      ],
      0.063,
      pole,
    );
  for (let i = 0; i < 6; i++)
    gate.tube(
      [
        [-1.56, 0.14 + i * 0.2, 0],
        [1.56, 0.14 + i * 0.2, 0],
      ],
      0.018,
      GALVANISED,
      6,
    );
  for (const x of [-1.51, 0, 1.51])
    gate.tube(
      [
        [x, 0.14, 0],
        [x, 1.14, 0],
      ],
      0.018,
      GALVANISED,
      6,
    );
}

// The first bend in Growlers Creek Road has a short length of timber rail
// and another span of power line. Keep the verge open at the turn.
function growlers(site, roadside, form, corner) {
  roadside.runs.push({
    style: 'rail',
    points: [
      [284.7, -175.1],
      [289.9, -167.4],
      [295, -160.2],
      [301.2, -153.6],
    ],
  });
  const x = 290.1,
    z = -148.2;
  const next = new Place(site, [x, site.ground(x, z).y, z], -0.65);
  next.tube(
    [
      [0, -0.45, 0, 0.155],
      [0, 10.78, 0, 0.089],
    ],
    0.1,
    pole,
  );
  next.box([-1.42, 10.45, -0.05], [1.42, 10.55, 0.05], pole);
  for (const u of [-1.16, 0, 1.16]) {
    next.tube(
      [
        [u, 10.51, 0],
        [u, 10.79, 0],
      ],
      0.048,
      iron,
    );
    site.cable(corner.at([u, 10.77, 0]), next.at([u, 10.79, 0]), 0.48, 0.014);
  }
  for (const [x, z, h, k, r] of [
    [306, -159, 17, form.broadleaf, 8],
    // Narrow crowns at the bend and a second row beyond the rails.
    [313, -153, 16, form.poplar, 2],
    [314, -129, 19, form.poplar, 2],
    [320, -125, 21, form.poplar, 2],
    [323, -204, 14, form.poplar, 1],
    [325, -200, 15, form.poplar, 1],
    [327, -196, 13.5, form.poplar, 1],
    [289, -148, 16, form.cypress, 3],
    [291, -145, 21, form.pine, 5],
  ]) {
    roadside.plants.push([x, z, h, k, r]);
  }
}
