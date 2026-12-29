import { Place, paint, GALVANISED, chance, timber } from '../joinery.js';
import { Solid } from '../solid.js';

// Keep Bennetts Trail and both mapped dirt spurs clear. The near bank is
// low, tangled cane. Saplings and wattles break the line behind it.
export function thicket(line, plants, form) {
  for (let i = 0; i < 2210; i++) {
    const s = 418 + chance(i + 19) * 881;
    if (Math.abs(s - 591) < 5 || Math.abs(s - 945) < 3.75 || Math.abs(s - 1246) < 6) continue;
    const edge = 10.9 + 1.45 * Math.sin(s * 0.073) + 1.1 * Math.sin(s * 0.27);
    const d = Math.max(9.2, edge) + 9 * chance(i + 7101);
    const dense = 0.77 + 0.24 * Math.sin(s * 0.08) + 0.12 * Math.sin(s * 0.48);
    if (chance(i + 2000) > dense * (s < 720 ? 0.52 : 1)) continue;
    const small = d < 14 || chance(i + 6104) < 0.77;
    const h = small ? 0.7 + 1.85 * chance(i + 101) : 2.5 + 5.8 * chance(i + 214);
    plants.push([...line.at(s, -d), h, small ? form.shrub : form.wattle, small ? 13 : 7]);
  }
}

// An open, ungrazed paddock. Suppress the generic forest-edge understorey
// so long grass and the wire boundary remain visible from the road.
export function pasture(s, d) {
  return s > 798 && s < 1229 && d > 9.1 && d < 21.5;
}

// The park has a single line of shade trees in front of the rails. On
// the opposite side the wire fence runs past two open pasture gates.
// The explicit roadside and paddock trees are planted separately.
export function replacesAvenue(s, d) {
  if (d < 0) {
    if (s > 128 && s < 241) return d > -19;
    if (s > 1362 && s < 1429) return d > -18;
    if (s > 1706 && s < 1720) return d > -19;
  } else {
    if (s > 142 && s < 210) return d < 17;
    if (s > 518 && s < 649) return d < 19;
    if (pasture(s, d)) return true;
  }
  return false;
}

export function buildAvenue({ features, manifest, FORM, post, cable }) {
  const { line, plants } = features.roadside;
  // Successively younger plantings. Maintain daylight between the two
  // rows and a clear view under the crowns on the approach to the bend.
  for (const tree of plants) {
    if (tree[3] !== FORM.avenue) continue;
    const q = line.project(tree[0], tree[1], 9);
    if (!q || q.s < 833 || q.s > 1310) continue;
    // Rounder crowns on the trail side, a slimmer younger line by the wire.
    const narrow = q.d < 0 ? 2.1 : 3.2;
    tree[4] = Math.max(5, tree[4] - Math.round(narrow * Math.min(1, (q.s - 833) / 110)));
    tree[2] *= 0.94 + 0.08 * chance(q.s);
  }
  thicket(line, plants, FORM);
  // Low summer shoots between the main clumps, opening at each trail mouth.
  for (let i = 0; i < 480; i++) {
    const s = 725 + chance(1905 + i) * 475;
    if (Math.abs(s - 945) < 4.8) continue;
    const d = -10.4 - 3.8 * chance(i + 63);
    plants.push([...line.at(s, d), 0.51 + chance(i + 47) * 0.9, FORM.shrub, 14]);
  }
  // Stand of rough-barked eucalypts on the rise after the field.
  for (const [s, d, h] of [
    [1373, 13, 21],
    [1378, 11, 13],
    [1380, 15, 18],
    [1392, 18, 22],
    [1408, 10, 17],
    [1421, 11.5, 13],
    [1429, 8.9, 18],
  ]) {
    plants.push([...line.at(s, d), h, h > 16 ? FORM.tallGum : FORM.openGum, 5]);
  }
  for (let i = 0; i < 120; i++) {
    const s = 1448 + chance(i + 8) * 150,
      d = 5.7 + chance(i + 44) * 3.8;
    if (s > 1553 && s < 1562) continue;
    plants.push([...line.at(s, d), 0.49 + chance(i + 71) * 1.65, FORM.shrub, 12]);
  }
  const site = { ground: features.landmarks.ground, signs: manifest.signs, coarse: new Solid(), fine: new Solid() };
  function place(s, d, turn = 0) {
    const [x, z] = line.at(s, d),
      [a, b] = line.at(s - 5),
      [u, v] = line.at(s + 5);
    return new Place(site, [x, site.ground(x, z).y, z], Math.atan2(a - u, v - b) + turn);
  }
  for (const [s, d] of [
    [728, 5.55],
    [728.2, -5.67],
  ]) {
    const p = place(s, d);
    p.tube(
      [
        [0, -0.24, 0],
        [0, 2.3, 0],
      ],
      0.034,
      GALVANISED,
    );
    p.sign('eighty', 0, 1.98, 0.04, { back: [0.31, 0.34, 0.32] });
  }
  for (const s of [79, 128, 190, 260, 316, 361, 419, 490, 580, 601, 653, 701, 746, 822, 902, 938, 956, 1024, 1109, 1190, 1267, 1329, 1367, 1403]) {
    for (const side of [1, -1]) {
      const p = place(s + side * chance(s) * 2, side * (4.18 + 0.29 * chance(s + 3)));
      post(p.origin, 3, 0.83 + 0.2 * chance(s * side));
    }
  }
  // End strainer assemblies flank the field gates beyond the mown strip.
  const wood = timber(0.193, 0.148, 0.082);
  for (const s of [114.6, 191.7, 348.7, 533.8]) {
    const p = place(s, 10.8, -Math.PI / 2);
    for (const u of [0, 1.68])
      p.tube(
        [
          [u, p.ground(u, 0) - 0.24, 0],
          [u, 1.35, 0],
        ],
        0.084,
        wood,
        7,
      );
    p.bar([0, 1.06, 0], [1.68, 1.06, 0], 0.098, 0.105, wood);
    p.small.bar([0, 0.19, 0], [1.68, 1.03, 0], 0.012, 0.012, GALVANISED);
  }
  const p = place(1379, 6.9, -0.18);
  for (const x of [-0.72, 0.72])
    p.tube(
      [
        [x, -0.38, 0],
        [x, 1.87, 0],
      ],
      0.048,
      wood,
    );
  p.box([-1.03, 0.74, -0.036], [1.03, 1.86, 0.036], paint(0.46, 0.52, 0.41));
  p.box([-1.03, 1.62, 0.036], [1.03, 1.86, 0.045], paint(0.055, 0.16, 0.084));
  let last;
  for (const [s, d] of [
    [1268, -12.3],
    [1317, -10.3],
    [1368, -8.2],
    [1420, -7.4],
  ]) {
    const pole = place(s, d);
    pole.tube(
      [
        [0, -0.34, 0, 0.17],
        [0, 10.7, 0, 0.102],
      ],
      0.14,
      wood,
      9,
    );
    pole.bar([-1.39, 10.42, 0], [1.39, 10.42, 0], 0.13, 0.14, wood);
    for (const x of [-1.22, 0.1, 1.22]) {
      const q = [x, 10.67, 0];
      pole.tube([[x, 10.4, 0], q], 0.041, GALVANISED);
      if (last) cable(last.at(q), pole.at(q), 0.92, 0.012);
    }
    last = pole;
  }
  for (const [mesh, reach] of [
    [site.coarse, 770],
    [site.fine, 110],
  ])
    features.landmarks.solids.push({ reach, ...mesh.arrays() });
}
