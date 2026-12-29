// Public road furniture and the two Morses Creek approaches south of town.
// Stations are estimates from front and pillar passes. The abutments follow
// the actual map decks, so the rails join even with GPS drift on the bends.
import { Place, timber, paint, GALVANISED, chance } from '../joinery.js';
import { Solid } from '../solid.js';

import { approaches, taylors } from './south-panels.js';

const back = [0.32, 0.33, 0.305],
  wood = timber(0.145, 0.113, 0.083);
const porcelain = paint(0.075, 0.081, 0.063),
  white = paint(0.64, 0.645, 0.57);
const zinc = paint(...back),
  shadow = paint(0.018, 0.022, 0.025);
const rail = paint(0.225, 0.216, 0.177);

function signs(place) {
  for (const [s, d, kind, lower] of approaches) {
    const p = place(s, d);
    // Keep the plate above the road when the post is in a drainage hollow.
    const rise = Math.max(0, p.ground(d, 0));
    if (kind === 'fredos') {
      p.box([-0.058, -0.21, -0.06], [0.058, 2.4, 0.06], white);
      p.sign(kind, 0.61, 2.18, 0.025, { back });
      continue;
    }
    const y = rise + ({ mills: 1.92, taylors: 2.05, narrow: 2.18, renewal: 2.12 }[kind] ?? 1.91);
    const h = p.site.signs.at[kind][5];
    for (const x of kind === 'mills' ? [-0.6, 0.6] : [0]) {
      p.tube(
        [
          [x, p.ground(x, 0) - 0.26, 0],
          [x, y + h * (kind === 'mills' ? 0.62 : 0.31), 0],
        ],
        0.034,
        GALVANISED,
      );
      p.small.box([x - 0.053, y - 0.032, -0.05], [x + 0.053, y + 0.032, 0.034], zinc);
    }
    p.sign(kind, 0, y, 0.04, { back });
    if (lower) p.sign(lower, 0, y - (h + p.site.signs.at[lower][5]) / 2 - 0.068, 0.04, { back });
  }
}

function crossings(place) {
  // Continue each deck's rails onto flared shoulders. Three ribs catch
  // different bands of light along the galvanised W-beam.
  for (const [start, end, lead, exit, width] of [
    [4580.86, 4599.42, 24, 15, 64],
    [taylors.start, taylors.end, 17, 12, taylors.w],
  ]) {
    const edge = (width / 20 + 0.35) * 0.98;
    for (const sense of [-1, 1]) {
      const s = sense < 0 ? start : end,
        length = sense < 0 ? lead : exit;
      const level = place(s, 0).origin[1];
      for (const side of [-1, 1]) {
        let previous;
        const count = Math.round(length / 2.35);
        for (let i = 0; i <= count; i++) {
          const t = i / count,
            d = side * (edge + (4.35 - edge) * t * t);
          const a = s + sense * length * t;
          const p = place(a, d);
          const y = 0.64 + (i ? place(a, 0).origin[1] : level) - p.origin[1];
          if (i) {
            p.box([-0.07, Math.min(-0.22, y - 0.7), -0.055], [0.07, y + 0.105, 0.055], rail);
            if (i === count && side === 1 && sense === -1) {
              p.box([-0.21, y - 0.52, -0.06], [0.21, y + 0.25, 0.18], shadow);
              p.sign('chevron', 0, y - 0.13, 0.185);
            }
          }
          const ribs = [-0.112, 0, 0.112].map((v, k) => p.at([side * (k === 1 ? 0.09 : 0.145), y + v, 0]));
          if (previous) for (const [j, pt] of ribs.entries()) p.m.beam(previous[j], pt, 0.082, 0.116, j === 1 ? zinc : rail);
          previous = ribs;
        }
        const p = place(s + sense * 2.7, side * (edge + 0.31), sense > 0 ? Math.PI : 0);
        const y = 1.78 + place(s + sense * 2.7, 0).origin[1] - p.origin[1];
        p.tube(
          [
            [0, Math.min(-0.24, y - 2), 0],
            [0, y + 0.31, 0],
          ],
          0.036,
          GALVANISED,
        );
        p.sign(side * sense < 0 ? 'hazardLeft' : 'hazardRight', 0, y, 0.04, { back, wide: 0.33 });
      }
    }
  }
}

function transformer(p, y) {
  p.box([-0.53, y - 0.55, 0.05], [0.53, y - 0.47, 0.83], wood);
  p.tube(
    [
      [0, y - 0.46, 0.46],
      [0, y + 0.29, 0.46],
    ],
    0.33,
    zinc,
    12,
  );
  p.tube(
    [
      [0, y + 0.26, 0.46],
      [0, y + 0.32, 0.46],
    ],
    0.37,
    GALVANISED,
    12,
  );
  for (const x of [-0.22, 0, 0.22]) {
    p.tube(
      [
        [x, y + 0.32, 0.46],
        [x, y + 0.54, 0.46],
      ],
      0.055,
      porcelain,
    );
    p.small.tube(
      [
        [x, y + 0.51, 0.46],
        [x, y + 0.68, 0.46],
        [x * 4, y + 1.58, 0.04],
      ],
      0.012,
      shadow,
      5,
    );
  }
  for (let i = -3; i <= 3; i++) {
    const x = 0.082 * i;
    p.small.box([x - 0.012, y - 0.37, 0.65], [x + 0.012, y + 0.16, 0.86], zinc);
  }
}

// The lines leave the paddock and follow the right verge of the orchards.
// Sag is calculated for each span, including short spans beside transformers.
const distribution = [
  [
    [4247, 42, 11],
    [4366, 21.7, 11.3],
    [4475, 30, 11.1],
  ],
  [
    [4763, -8.6, 10.8],
    [4846, -8.9, 10.4],
    [4914, -8.8, 10.3],
    [4966, -8.1, 11.6],
    [5017, -7.7, 11.4],
    [5100, -7, 12.3, true],
    [5171, -8.5, 11.8],
    [5233, -13.4, 11.3],
    [5301, -8.8, 11],
    [5356, -7.9, 11.5],
    [5396, -8.4, 11, true],
    [5441, -7.7, 10.3],
    [5480, -8.1, 11.4],
    [5526, -8.1, 11.2],
    [5575, -9.2, 10.6],
    [5625, -8.3, 10.8],
    [5732, 8.9, 11.2],
    [5783, -6.9, 10.9],
    [5862, -7.6, 11],
    [5944, -7.1, 11.2],
    [6002, -7.8, 11.2],
  ],
];
function power(place, cable) {
  for (const row of distribution) {
    let previous;
    for (const [s, d, h, can] of row) {
      const p = place(s, d),
        double = (s >= 4966 && s < 5625) || s > 5750;
      p.tube(
        [
          [0, -0.52, 0, 0.174],
          [0, h, 0, 0.092],
        ],
        0.12,
        wood,
        10,
      );
      const tips = [];
      for (const y of double ? [h - 0.26, h - 1.93] : [h - 0.26]) {
        p.box([-1.32, y - 0.066, -0.07], [1.32, y + 0.066, 0.07], wood);
        for (const k of [-1, 1]) p.small.bar([0, y - 0.49, 0.104], [0.8 * k, y, 0.104], 0.037, 0.033, zinc);
        for (const k of [-1, 0, 1]) {
          if (!k && y < h - 1) continue;
          const x = k * 1.13,
            v = k ? y : h;
          p.tube(
            [
              [x, v, 0],
              [x, v + 0.22, 0],
            ],
            0.036,
            zinc,
            6,
          );
          for (const lift of [0.08, 0.15])
            p.small.tube(
              [
                [x, v + lift, 0],
                [x, v + lift + 0.053, 0],
              ],
              0.084,
              porcelain,
            );
          const tip = p.at([x, v + 0.21, 0]),
            last = previous?.[tips.length];
          if (last) {
            const length = Math.hypot(tip[0] - last[0], tip[2] - last[2]);
            cable(last, tip, 0.000136 * length * length, 0.015);
          }
          tips.push(tip);
        }
      }
      if (can) transformer(p, h - 3.5);
      previous = tips;
    }
  }
}

// Remove only the near part of the old survey where a different crown or
// a clear view is supported by both a road approach and the side view.
// These masks do not remove the model's orchard rows or landmark plantings.
export function replacesSouth(s, d) {
  if (d < 0) {
    if (s > 4077 && s < 4118) return d > -15;
    if (s > 4180 && s < 4298) return d > -17;
    if (s >= 4298 && s < 4325) return d > -35;
    if (s > 5309 && s < 5321) return d > -35;
    if (s > 5424 && s < 5450) return d > -18;
    if (s > 5768 && s < 5796) return d > -12;
    if (s > 5833 && s < 5861) return d > -18;
  }
  if (d > 0) {
    if (s > 4620 && s < 4671) return d < 11;
    if (s > 4775 && s < 4965) return d < 13;
    if (s > 5694 && s <= 5702) return d > 10 && d < 19;
    if (s > 5702 && s < 5716) return d > 14 && d < 23;
    if (s > 5796 && s < 5837) return d < 15;
  }
  return false;
}

function vegetation(line, plants, form) {
  // Existing tree measurements and generated gap fillers share this list.
  // Walk backwards so removing a surplus trunk leaves the next index valid.
  for (let i = plants.length - 1; i >= 0; i--) {
    const tree = plants[i];
    const q = line.project(tree[0], tree[1], 20);
    if (!q || q.s < 4077 || tree[3] === form.shrub || tree[3] === form.wattle) continue;
    const { s, d } = q;
    if (d < 0) {
      if ((s < 4118 && d > -13) || (s > 4290 && s < 4312) || (s > 5770 && s < 5801)) {
        plants.splice(i, 1);
        continue;
      }
      if (s > 4180 && s < 4256) {
        tree[3] = form.avenue;
        tree[2] = Math.max(tree[2], 18);
        tree[4] = 9;
      }
      // The small spreading roadside trees leave the netting visible.
      if (s > 4765 && s < 5228 && tree[3] === form.broadleaf) {
        tree[2] = Math.min(tree[2], 6.4);
        tree[4] = 10;
      }
      if (s > 5500 && s < 5610 && tree[3] === form.broadleaf) {
        tree[2] *= 0.59;
        tree[4] = 9;
      }
    } else {
      // The open corner past Mills and the break before the nut orchard
      // were filled with a continuous line of mature roadside crowns.
      if ((s > 4620 && s < 4660) || (s > 5770 && s < 5831)) {
        plants.splice(i, 1);
        continue;
      }
      if (s > 4496 && s < 4510 && tree[3] === form.broadleaf) {
        tree[3] = form.openGum;
        tree[4] = 6;
      }
    }
    if (s >= 4182 && s <= 4246 && d > 0 && tree[2] > 12) {
      tree[3] = s < 4200 ? form.cypress : form.youngPine;
      tree[4] = 7;
    }
    // Lift the orchard crowns above the mown strip.
    if (s > 4775 && s < 4963 && d > 0 && tree[2] > 5) {
      tree[2] += s < 4820 ? 1 : 2.6;
      tree[3] = s < 4820 ? form.broadleaf : form.avenue;
      tree[4] = s < 4820 ? 6 : 8;
    }
    if (s > 5050 && s < 5230 && d > 0 && tree[2] > 7) {
      tree[3] = form.avenue;
      tree[4] = 10;
      tree[2] = Math.max(15, tree[2]);
    }
    // Leave clear views of the shop board and the two bridge approaches.
    if (s >= 5251 && s <= 5260 && d < 0) {
      [tree[0], tree[1]] = line.at(5259, -11);
    }
    if (s > 5571 && s < 5577 && d > 0 && tree[2] > 5) {
      [tree[0], tree[1]] = line.at(5568, 9.3);
      tree[3] = form.avenue;
    }
    if (s >= 4576 && s <= 4610 && d < 0 && tree[3] === form.broadleaf) {
      tree[2] *= 0.53;
      tree[4] = 7;
    }
    // Looking left beyond Taylors, the stems spread out as the row
    // angles in towards the road, still behind the grassy swale.
    if (s >= 5703 && s < 5756 && d > 14 && tree[3] === form.poplar) {
      [tree[0], tree[1]] = line.at(s, 18.8 - 0.175 * (s - 5705));
    }
    if (s > 5910 && s < 6010 && d < 0 && tree[3] === form.broadleaf) {
      [tree[0], tree[1]] = line.at(s, -12);
      tree[2] *= 0.68;
    }
  }
  function plant(s, d, h, k, r) {
    plants.push([...line.at(s, d), h, form[k], r]);
  }
  function scrub(a, b, d, h) {
    for (let i = a; i < b; i += 1.75) {
      plant(i + chance(i) * 0.65, d + chance(i + 4) - 0.5, h * (0.66 + 0.47 * chance(i + 8)), 'shrub', 11);
    }
  }

  // Upright dark evergreens give way to pale, loose, narrow foliage
  // before the field opens. Only the crown habit is distinguishable.
  for (const s of [4081, 4086, 4091, 4097]) plant(s, -9.4, 7 + chance(s), 'cypress', 7);
  for (const s of [4105, 4110, 4115]) plant(s, -9.5, 8 + chance(s), 'willow', 5);
  plant(4185, 7.5, 16, 'cypress', 7);
  plant(4208, 7.3, 18, 'youngPine', 7);
  plant(4195, -7.1, 19, 'avenue', 10);
  scrub(4182, 4197, -7.4, 3.6);
  // Cross-field shelterbelt. Two rows are visible either side of
  // the gravel lane, with the nearer outer branches almost to ground.
  for (let j = 0; j < 12; j++) {
    const d = -12.6 - 5.2 * j;
    plant(4303 - j * 1.55, d, 13 + 2.1 * chance(j + 13), 'cypress', 6);
    if (j < 7) plant(4316 - j * 1.55, d, 12 + 2.6 * chance(j + 45), 'cypress', 6);
  }
  plant(4476, 15, 16, 'willow', 8);
  plant(4530, 10.8, 14, 'willow', 7);
  plant(4521, -9.3, 14, 'openGum', 7);
  plant(4539, -7.5, 18, 'openGum', 8);
  plant(4553, -7.3, 20, 'openGum', 8);
  plant(4573, -8.4, 23, 'tallGum', 5);
  scrub(4541, 4556, 11.5, 3.6);
  scrub(4556, 4563, 8.7, 4.1);
  scrub(4542, 4584, -8.3, 4.6);
  plant(4618, -10.4, 21, 'cypress', 6);
  plant(4625, 10.8, 16, 'openGum', 6);
  plant(4648, 12.2, 14, 'openGum', 5);
  scrub(4665, 4671, -11.4, 3.4);
  // Two taller trees behind the gate at the start of the apple rows.
  plant(4759, -22, 11.5, 'broadleaf', 6);
  plant(4761, -31, 12, 'broadleaf', 6);
  plant(4832, 7.6, 5, 'broadleaf', 7);
  plant(4851, 7.5, 5.6, 'broadleaf', 9);
  plant(4847, -10.8, 6.4, 'broadleaf', 11);
  plant(5079, 6.8, 19, 'avenue', 11);

  // Six distinct crowns beyond the southern driveway. The measured
  // verge tree at 5316.6 is the nearest, the outermost the shortest.
  const tops = [36, 35, 36, 34, 30];
  for (let j = 0; j < tops.length; j++) {
    plant(5316 - j * 0.55, -18.8 - j * 3.8, tops[j], 'poplar', 0);
  }
  plant(5303, -17, 18, 'broadleaf', 9);
  plant(5324, -17, 14, 'broadleaf', 8);
  plant(5269, -10.5, 6.3, 'broadleaf', 10);
  scrub(5318, 5348, -9.4, 2.3);

  for (const s of [5516, 5536, 5551, 5563]) plant(s, -17, 17 + 3 * chance(s), 'poplar', 2);
  for (const s of [5536, 5553, 5574, 5586, 5600]) plant(s, 14 + chance(s) * 4, 17 + 5 * chance(s + 9), 'tallGum', 5);
  plant(5616, -9.8, 24, 'tallGum', 7);
  scrub(5609, 5634, -9.4, 3.5);
  scrub(5649, 5672, 9.4, 2.1);
  scrub(5653, 5692, -8.5, 5.7);
  // The regimented row ends before the white rails. A few isolated
  // upright crowns rise behind rounder foliage and forked pale trunks.
  for (const s of [5759, 5768]) plant(s, 15, 24 + chance(s), 'poplar', 1);
  plant(5756, 11, 12, 'avenue', 10);
  plant(5789, 8.1, 16, 'tallGum', 5);
  plant(5798, 10.3, 12, 'willow', 7);
  plant(5807, 6.7, 21, 'tallGum', 6);
  plant(5819, 7.3, 16, 'poplar', 2);
  plant(5825, 7.6, 17, 'poplar', 2);
  scrub(5700, 5722, -7.4, 4.3);
  scrub(5757, 5773, -8.4, 4.5);
  for (const s of [5867, 5910, 5956, 5977, 6001, 6027, 6041, 6063, 6089]) {
    plant(s, -15, 19 + chance(s) * 3, 'poplar', 1);
  }
  // Mixed hedge, clipped stretches and gaps where gravel meets the seal.
  for (const [a, b] of [
    [5878, 5902],
    [5911, 5924],
    [5931, 5956],
  ]) {
    scrub(a, b, -8.6, 4.2);
    for (let s = a; s < b; s += 5.8) plant(s, -11, 5 + chance(s) * 3, 'broadleaf', 9);
  }
  scrub(6018, 6050, -13, 3.7);
  for (const s of [6018, 6027, 6039, 6050]) plant(s, -13, 8.7 + chance(s) * 2, 'broadleaf', 10);
  plant(6006, 13, 11, 'willow', 7);
}

// The wire breaks before the open hayfield. Keep the suppressed span in
// the boundary index so a coarse cadastral fence cannot close the gap.
function hayfield(place, line, runs) {
  for (const run of runs) {
    if (run.style !== 'wire') continue;
    const a = line.project(...run.points[0], 10);
    if (!a || a.d < 0 || Math.abs(a.s - 4174) > 1) continue;
    // The wire continues straight towards the stayed pole while the road
    // curves away. Keep the original span suppressed through the turnout.
    const i = run.points.findIndex((pt) => line.project(...pt, 12)?.s > 4299);
    if (i > 0) {
      runs.push({ style: 'none', points: run.points.slice(i) });
      run.points = [...run.points.slice(0, i + 1), line.at(4322, 11), line.at(4338, 14.5)];
      runs.push({ style: 'wire', points: [run.points.at(-1), line.at(4364, 21.7)] });
    }
    break;
  }
  const pole = place(4366, 21.7);
  // A fallen white guidepost lies across the grass beyond the gravel.
  const marker = place(4356, 5.8, -0.38).small;
  marker.bar([-0.64, marker.ground(-0.64, 0) + 0.042, 0], [0.64, marker.ground(0.64, 0) + 0.042, 0], 0.105, 0.064, white);
  const foot = pole.ground(0, -4);
  pole.tube(
    [
      [0, 10, 0],
      [0, foot, -4],
    ],
    0.015,
    shadow,
    5,
  );
  pole.tube(
    [
      [0, foot + 2, -3.2],
      [0, foot, -4],
    ],
    0.048,
    white,
  );
  for (const s of [4372, 4375.5]) {
    const p = place(s, 16.2);
    p.tube(
      [
        [0, -0.14, 0],
        [0, 0.93, 0],
      ],
      0.092,
      white,
    );
  }
}

function verges(place, post) {
  for (const [s, d] of [
    [4312, 4.7],
    [4378, 4.3],
    [4496, 4.7],
    [4549, 4.5],
    [4619, 4.6],
    [4665, 4.7],
    [4753, 4.9],
    [4857, 4.9],
    [5029, 4.85],
    [5195, 4.4],
    [5259, 4.3],
    [5410, 4.8],
    [5583, 4.7],
    [5637, 4.6],
    [5822, 4.3],
    [5901, 4.3],
    [5960, 4.3],
  ]) {
    post(place(s, d).origin, 3, 0.97);
    if (s === 4496 || s === 4619 || s === 5029 || s === 5583 || s === 5637) post(place(s, -d).origin, 3, 0.96);
  }
  // Saw cuts and flared roots at two breaks along the netted orchard.
  for (const [s, r, h] of [
    [4841, 0.53, 0.68],
    [4934, 0.36, 0.52],
  ]) {
    const stump = place(s, 7.4);
    stump.turned(
      0,
      0,
      [
        [r * 1.45, -0.15],
        [r, h * 0.34],
        [r * 0.85, h],
      ],
      wood,
      11,
    );
    stump.turned(
      0,
      0,
      [
        [r * 0.85, h],
        [0.001, h],
      ],
      timber(0.26, 0.19, 0.11),
      11,
    );
  }
  // Red standpipe and the orchard gate opposite.
  const hydrant = place(4971, -9.3),
    red = paint(0.55, 0.043, 0.026);
  hydrant.tube(
    [
      [0, -0.26, 0],
      [0, 1.23, 0],
    ],
    0.069,
    red,
  );
  hydrant.tube(
    [
      [0, 0.95, -0.14],
      [0, 0.95, 0.14],
    ],
    0.094,
    red,
  );
  hydrant.small.tube(
    [
      [0, 0.95, 0.14],
      [0, 0.95, 0.184],
    ],
    0.085,
    zinc,
  );
  const gate = place(4973, 9);
  for (const k of [-1, 1])
    gate.tube(
      [
        [0, -0.23, k * 2.18],
        [0, 1.32, k * 2.18],
      ],
      0.096,
      wood,
    );
  for (const y of [0.16, 0.5, 0.82, 1.12])
    gate.tube(
      [
        [0, y, -2.18],
        [0, y, 2.18],
      ],
      0.027,
      GALVANISED,
    );
  for (const k of [-1, 1])
    gate.small.tube(
      [
        [0, 0.16, k * 2.18],
        [0, 1.12, 0],
      ],
      0.022,
      GALVANISED,
    );
  // Low white hoops protecting the ditch beyond Taylors Bridge.
  for (const s of [5752, 5758, 5764]) {
    const p = place(s, 5.9);
    p.tube(
      [
        [0, -0.22, -2.7],
        [0, 0.66, -2.7],
        [0, 0.84, -2.65],
        [0, 0.91, -2.48],
        [0, 0.91, 2.48],
        [0, 0.84, 2.65],
        [0, 0.66, 2.7],
        [0, -0.22, 2.7],
      ],
      0.048,
      white,
    );
  }
  // Terminate the roadside rail on each side of the gravel opening.
  const stain = timber(0.174, 0.065, 0.032);
  for (const [a, b] of [
    [5994, 6006],
    [6017, 6061],
  ]) {
    let previous;
    const count = Math.round((b - a) / 2.8);
    for (let i = 0; i <= count; i++) {
      const p = place(a + (i * (b - a)) / count, -8.2);
      p.box([-0.075, -0.29, -0.075], [0.075, 1.21, 0.075], stain);
      for (const h of [0.25, 1.1]) {
        if (previous) p.m.beam(previous.at([-0.08, h, 0]), p.at([-0.08, h, 0]), 0.071, 0.15, stain);
      }
      previous = p;
    }
  }
}

export function buildSouth({ features, manifest, cable, post, FORM }) {
  const { line } = features.roadside;
  const site = { ground: features.landmarks.ground, coarse: new Solid(), fine: new Solid(), signs: manifest.signs };
  function place(s, d, turn = 0) {
    const [x, z] = line.at(s, d),
      [a, b] = line.at(s - 5),
      [u, v] = line.at(s + 5);
    return new Place(site, [x, site.ground(x, z).y, z], Math.atan2(a - u, v - b) + turn);
  }
  signs(place);
  crossings(place);
  power(place, cable);
  hayfield(place, line, features.roadside.runs);
  verges(place, post);
  vegetation(line, features.roadside.plants, FORM);
  for (const [mesh, reach] of [
    [site.coarse, 950],
    [site.fine, 140],
  ])
    features.landmarks.solids.push({ reach, ...mesh.arrays() });
}
