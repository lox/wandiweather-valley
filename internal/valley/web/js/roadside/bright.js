// Distances along the mapped streets in metres. Reset the chainage at turns
// to account for the driver's corner radius. Offsets are positive on the left.
export function street(features, start, parts) {
  const ways = [...features.roads, ...features.bridges];
  const points = [];
  for (const [east, north, dir = 1, skip = 0, dx] of parts) {
    const way = ways.find(({ p }) => p[0] === east && p[1] === north && (dx === undefined || p[2] === dx));
    if (!way) throw new Error('Missing Bright street at ' + east + ',' + north);
    const line = [];
    let x = 0,
      y = 0;
    for (let i = 0; i < way.p.length; i += 2) {
      x += way.p[i];
      y += way.p[i + 1];
      line.push([x / 10, -y / 10]);
    }
    if (dir < 0) line.reverse();
    points.push(...line.slice(skip));
  }
  const sections = [];
  let s = start;
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1],
      [a, b] = points[i],
      len = Math.hypot(a - x, b - z);
    if (!len) continue;
    sections.push({ x, z, u: (a - x) / len, v: (b - z) / len, s, len });
    s += len;
  }
  function at(t, d = 0) {
    const { x, z, u, v, s } = sections.find((e) => e.s + e.len >= t) ?? sections.at(-1);
    return [x + u * (t - s) + v * d, z + v * (t - s) - u * d];
  }
  return { sections, at };
}

const chance = (k) => {
  const n = 43758.5453 * Math.sin(127.1 * k + 11.7);
  return n - Math.floor(n);
};

// Height and crown estimates from the front and pillar views. The older
// trees over Cobden close across the road. The young park row never does.
export function planting(plant) {
  function row(a, b, d, step, h, form, crown, jitter = 0.7) {
    for (let s = a; s <= b; s += step) {
      const k = s + 73 * d;
      plant(s + jitter * (chance(k) - 0.5) * 3, d + jitter * (chance(k + 1) - 0.5), h * (0.86 + 0.28 * chance(k + 2)), form, crown);
    }
  }
  // Wills. Young red-leaf trees between the parking bays interrupt the
  // green row. The shade at the stop belongs to the larger Cobden trees.
  for (const s of [39, 66, 93, 112, 137, 158, 184, 218, 256, 269]) {
    const purple = s === 112 || s === 137;
    plant(s, s < 180 ? 7.1 : 6.3, purple ? 5.2 : 7 + chance(s) * 3, purple ? 'purpleLeaf' : 'broadleaf', purple ? 6 : 7);
  }
  plant(61, -8.5, 11, 'broadleaf', 7);
  for (const s of [85, 96, 156, 181, 200, 223, 250]) plant(s, -8.5, 7 + chance(s + 9) * 3, 'broadleaf', 7);
  plant(261, -6.4, 14, 'avenue', 8);

  // Alpine Shire's heritage citation identifies the English elms. Trunks
  // pass at about 20 m intervals, staggered either side of the street.
  // The long elbows point out across the parking area and footpath.
  const upright = 0,
    elbow = 1,
    bowl = 2;
  const elm = (s, d, h, crown, variant, turn) => plant(s, d, h, 'avenue', crown, { variant, turn });
  elm(291, 5.4, 19, 9, bowl, 0.68);
  elm(310, 5.5, 18, 9, upright, 1.43);
  elm(330, 5.6, 20, 9, elbow, -1.09);
  // Open access to the car park, then the row beside the parking bays.
  elm(370, 5.3, 21, 9, upright, -0.27);
  elm(389, 5.3, 19, 9, bowl, -2.04);
  elm(410, 5.2, 20, 10, elbow, -1.53);
  elm(430, 5.1, 19, 10, elbow, -1.24);
  elm(451, 5.3, 20, 9, bowl, 2.68);
  elm(485, 10.4, 18, 10, bowl, 1.35);

  elm(291.5, -6, 20, 9, bowl, -0.53); // directly opposite Wills Street
  elm(307, -5.9, 18, 9, upright, 2.82);
  plant(342, -5.7, 3.6, 'broadleaf', 7);
  elm(360, -5.5, 18, 9, bowl, 0.26);
  elm(380, -5.4, 19, 9, upright, 0.81);
  elm(400, -5.3, 17, 8, upright, -2.34);
  elm(420, -5.2, 20, 9, bowl, 1.96);
  elm(441, -5.2, 18, 8, upright, -1.49);
  elm(463, -5.1, 19, 9, upright, 2.16); // beyond the crossing path

  // Deacon. The hedge ends at the church, with the pair of dark crowns
  // farther along on the same side. Leave the lawn opposite the church open.
  row(469, 531, -8.5, 1.45, 2.1, 'shrub', 13, 0.28);
  for (const s of [506, 515]) plant(s, 6.6, 17, 'poplar', 3);
  plant(555, 7.6, 12, 'poplar', 5);
  plant(577, 6.2, 13, 'avenue', 6);
  row(562, 572, 8.9, 1.7, 2.4, 'shrub', 11);
  plant(620, 7.5, 13, 'broadleaf', 7);
  for (const s of [578, 610]) plant(s, -7.7, 7.8, 'purpleLeaf', 8);
  for (const s of [587, 595]) plant(s, -8, 5.4, 'broadleaf', 8);
  row(599, 605, -7.1, 1.4, 2.1, 'shrub', 12);

  // Coronation Avenue. A clipped planting at the playing field, then the
  // younger trees in the narrow median between the road and service lane.
  row(666, 843, 6.7, 19, 17, 'avenue', 9);
  row(688, 769, -7.8, 17, 17, 'openGum', 6);
  plant(792, -6.4, 10, 'cypress', 4);
  plant(828, -6.7, 16, 'avenue', 8);
  for (const s of [857, 870, 889, 908, 926]) plant(s, -7.2, 4.6, 'broadleaf', 10);
  for (const s of [875, 904, 945]) plant(s, -7.3, 11, 'cypress', 3);
  plant(868, 6.3, 4.8, 'broadleaf', 5);
  for (const s of [891, 907, 920]) plant(s, 6.7, 9 + chance(s) * 3, 'poplar', 5);
  plant(958, 6.2, 21, 'tallGum', 6);
  plant(985, 6.8, 11, 'willow', 8);
  plant(1000, 7, 17, 'avenue', 8);

  // Short tunnel of forked trunks at the side road. The wide, tiered
  // conifers beyond stand individually on lawns.
  plant(1034, 5.7, 8, 'broadleaf', 8);
  row(1052, 1112, 5.9, 17, 20, 'avenue', 9);
  row(1063, 1118, -6, 17, 19, 'avenue', 9);
  for (const s of [1036, 1168, 1240, 1301]) plant(s, -7.3, 15, 'cypress', 7);
  plant(1128, 5.6, 18, 'avenue', 9);
  plant(1139, -6.4, 15, 'avenue', 8);
  plant(1163, 6.4, 8, 'broadleaf', 7);
  for (const s of [1192, 1268]) plant(s, 7.3, 19, 'pine', 7);
  plant(1221, 6.5, 17, 'avenue', 8);
  plant(1246, 6.4, 7.5, 'youngPine', 8);
  for (const s of [1289, 1310, 1336, 1361]) plant(s, 6.4, 17, 'avenue', 8);

  // The narrow poplars are beyond the path. The nearer trunks carry a
  // second, broader canopy past the speed sign to the park entrance.
  for (const s of [1385, 1411, 1434, 1458, 1488, 1514, 1534]) plant(s, 6.1, 15 + chance(s) * 3, 'avenue', 8);
  for (const s of [1370, 1401, 1426, 1445, 1516, 1537, 1550]) plant(s, 13.8, 19, 'poplar', 3);
  for (const s of [1491, 1503, 1518, 1539, 1553]) plant(s, -8.1, 4.8, 'broadleaf', 9);
  plant(1569, -10.2, 6.2, 'purpleLeaf', 8);
  plant(1551, 6.5, 8, 'broadleaf', 7);
  row(1580, 1700, 6.5, 13, 8.1, 'broadleaf', 6, 0.34);
  row(1588, 1707, -8.3, 16, 4.4, 'broadleaf', 10, 0.6);
  plant(1599, 6.1, 19, 'tallGum', 6);
  for (const s of [1717, 1737, 1760, 1782]) plant(s, 6.5, 21, 'openGum', 7);

  // The park trail stays visible through upright young trees. Across
  // the road are small russet crowns in front of larger green ones.
  row(1801, 1902, 6.6, 15, 7.2, 'broadleaf', 6, 0.4);
  row(1822, 1904, 12.5, 25, 7, 'broadleaf', 7);
  for (const s of [1916, 1938, 1959, 1971, 1994, 2009, 2027]) plant(s, 6.3, 15, 'avenue', 8);
  row(1725, 1794, -8.6, 17, 6, 'broadleaf', 9);
  row(1807, 1960, -13.1, 19, 10.5, 'broadleaf', 9, 1.1);
  for (const s of [1802, 1828, 1851, 1875, 1898]) {
    plant(s, -7.6, 4.6, s === 1875 ? 'broadleaf' : 'purpleLeaf', 7);
  }
  for (const s of [1914, 1931, 1951]) plant(s, -7.2, 7, 'broadleaf', 9);

  // Mystic Lane. Only one tall conifer at the start of the parking
  // area. The thin shrubs leave gaps through to the hillside.
  row(1976, 2041, -14.3, 15, 19, 'openGum', 7);
  row(2012, 2061, -20.8, 12, 16, 'tallGum', 5);
  plant(2048, 7.1, 10, 'broadleaf', 8);
  plant(2061, 7.3, 15, 'pine', 5);
  row(2068, 2199, 7.4, 1.8, 1.7, 'shrub', 8, 0.46);
  plant(2147, 17.5, 8, 'broadleaf', 8);
  row(2042, 2242, -11.2, 17, 21, 'tallGum', 5, 3);

  // Across the bridge, taller narrow crowns frame the gap at the turn.
  plant(2293, 8.4, 14, 'poplar', 5);
  for (const s of [2336, 2348]) plant(s, 8.6, 16, 'poplar', 5);
  for (const s of [2320, 2350, 2374]) plant(s, -8.5, 15, 'openGum', 7);
  row(2336, 2361, 7.6, 2.2, 3, 'shrub', 12, 1.6);
}

// Keep the native forest beyond the planted verge. Fences are replaced
// only where there is an explicit park fence on the same side.
export function brightStreets(features) {
  const wills = street(features, 13, [
    [-16155, 57080, -1],
    [-16112, 56642, -1],
    [-15959, 55014, -1],
  ]);
  const cobden = street(features, 285, [
    [-16506, 55155, 1, 6, 90],
    [-15788, 54959],
  ]);
  const deacon = street(features, 499, [[-14251, 52681, -1]]);
  const coronation = street(features, 645, [
    [-14243, 52731],
    [-13731, 52240, 1, 0, 59],
    [-8976, 46180],
    [-4317, 42551],
    [-2914, 41578],
    [-2669, 41425],
  ]);
  const streets = [wills, cobden, deacon, coronation].flatMap((l) => l.sections);
  const at = (s, d) => (s < 285 ? wills : s < 497 ? cobden : s < 645 ? deacon : coronation).at(s, d);
  const opposing = street(features, 0, [[-13731, 52240, 1, 0, -62]]).sections;
  return { at, streets, opposing };
}
// Extra survey clearance, limited to the side and depth visible through
// the foreground trees. Keep the mature canopy beyond each opening.
function surveyedVerge(s, d) {
  if (d > 0) {
    if (s >= 345 && s <= 444) return 16; // Cobden parking
    if (s >= 1784 && s <= 1851) return 14.5; // park access
  } else {
    if (s >= 285 && s <= 300) return 14; // clear behind the single elm opposite Wills
    if (s >= 820 && s <= 955) return 13.5; // playing field
    if (s >= 2102 && s <= 2226) return 12.5; // scattered gums beside camp
  }
  return 9.3;
}

function inStreet(streets, x, z, park = false) {
  if (x < -1634 || x > -164 || z < -5784 || z > -4046) return false;
  return streets.some(({ x: a, z: b, u, v, s, len }) => {
    if (Math.abs(a - x) > 24 || Math.abs(b - z) > 24) return false;
    const along = (x - a) * u + (z - b) * v,
      d = (x - a) * v - (z - b) * u;
    if (along < -0.5 || along > len + 0.5) return false;
    const station = s + along;
    if (park) return d > 7 && d <= 12.6 && station >= 1542 && station < 1922;
    return (station < 2253 || station > 2282) && Math.abs(d) <= surveyedVerge(station, d);
  });
}
export const replacesBright = (streets, x, z) => inStreet(streets, x, z);
export const brightFence = (streets, [x, , z]) => inStreet(streets, x, z, true);

// A separately mapped footpath can run straight through the nominal tree
// row. Stay outside the 1.2 m margin around roads and paths in unpackForest.
// Search across the verge only, leaving real junctions unobstructed.
export function vergeOffset(ground, at, s, d, minimum = 4.2, clearance = 1.23) {
  for (let step = 0; step <= 12; step++) {
    for (const side of [1, -1]) {
      const q = d + Math.sign(d) * step * 0.25 * side;
      if (Math.abs(q) >= minimum && ground(...at(s, q)).road >= clearance) return q;
    }
  }
  return null;
}

// In this divided section the second carriageway raises the first one by
// as much as 40 cm. Match the asphalt blend in ground.js. The CPU ground
// query returns the nearest carriageway and misses this overlap.
export function splitterRise(opposing, ground, [x, z]) {
  let near = Infinity,
    y;
  for (const { x: a, z: b, u, v, len } of opposing) {
    const t = Math.min(len, Math.max(0, (x - a) * u + (z - b) * v));
    const p = a + t * u,
      q = b + t * v,
      d = Math.hypot(x - p, z - q);
    if (d < near) {
      near = d;
      y = ground(p, q).y;
    }
  }
  if (near >= 7.1) return 0;
  const f = Math.max(0, (near - 4.5) / 2.6);
  return (y - ground(x, z).y) * (1 - f * f * (3 - 2 * f));
}

export function buildBright({ features, manifest, cable, post, wire, FORM, Solid, Place, skin, MATERIAL }) {
  const { at, opposing = [] } = features.roadside.bright;
  const { ground, solids, rainOnlyRoofs } = features.landmarks;
  const treeOffset = (s, d) => vergeOffset(ground, at, s, d, s < 285 ? (d < 0 ? 7.9 : 5.95) : 4.2);
  planting((s, d, h, name, crown, pollard) => {
    const t = treeOffset(s, d);
    if (t === null) return;
    const tree = [...at(s, t), h, FORM[name], crown];
    if (pollard) tree.push(pollard);
    features.roadside.plants.push(tree);
  });
  const site = { ground, rainOnlyRoofs, signs: manifest.signs, coarse: new Solid(), fine: new Solid() };
  const point = (s, d, h = 0) => {
    const [x, z] = at(s, d);
    const rise = s >= 652 && s <= 692 && d < 0 ? splitterRise(opposing, ground, [x, z]) : 0;
    return [x, ground(x, z).y + h + rise, z];
  };
  const place = (s, d, turn = 0) => {
    const [a, b] = at(s - 0.9),
      [x, z] = at(s + 0.9);
    return new Place(site, point(s, d), Math.atan2(a - x, z - b) + turn);
  };
  const flush = () => {
    for (const [mesh, reach] of [
      [site.coarse, 740],
      [site.fine, 175],
    ]) {
      if (mesh.n) solids.push({ reach, ...mesh.arrays() });
    }
    site.coarse = new Solid();
    site.fine = new Solid();
  };
  const steel = skin(MATERIAL.steel, [0.39, 0.41, 0.4]);
  const wood = skin(MATERIAL.timber, [0.155, 0.133, 0.1]);
  const concrete = skin(MATERIAL.concrete, [0.33, 0.309, 0.272]);
  const white = skin(MATERIAL.trim, [0.73, 0.72, 0.65]);
  const gold = skin(MATERIAL.trim, [0.79, 0.45, 0.037]);
  const dark = skin(MATERIAL.trim, [0.036, 0.067, 0.049]);
  const asphalt = skin(MATERIAL.seal, [0.116, 0.116, 0.105], { seed: 0 });
  const paving = skin(MATERIAL.concrete, [0.246, 0.218, 0.174]);
  function sign(s, d, name, h = 2, second, turn = 0) {
    const p = place(s, vergeOffset(ground, at, s, d, 4, 0.24) ?? d, turn),
      back = [0.27, 0.29, 0.28];
    p.tube(
      [
        [0, -0.2, 0],
        [0, h + 0.22, 0],
      ],
      0.032,
      steel,
    );
    p.sign(name, 0, h, 0.04, { back });
    if (second) p.sign(second, 0, h - (name === 'bTree' ? 0.86 : 0.68), 0.04, { back });
  }
  function strip(a, b, d, e, look, h = 0.044) {
    for (let s = a; s < b; s += 1.5) {
      const t = Math.min(s + 1.5, b);
      const uv = [
        [s, d],
        [t, d],
        [t, e],
        [s, e],
      ];
      site.coarse.face(
        uv.map(([u, v]) => point(u, v, h)),
        [0, 1, 0],
        uv,
        look,
      );
    }
  }
  function beam(a, b, d, h, w, t, look) {
    site.coarse.beam(point(a, d, h), point(b, d, h), w, t, look);
  }
  function kerb(a, b, d) {
    for (let s = a; s < b; s += 2.5) beam(s, Math.min(s + 2.5, b), d, 0.044, 0.21, 0.18, concrete);
  }
  function power(stations) {
    let last;
    for (const [s, d, h = 10] of stations) {
      const p = place(s, vergeOffset(ground, at, s, d, 5, 0.42) ?? d);
      p.tube(
        [
          [0, -0.4, 0, 0.157],
          [0, h, 0, 0.09],
        ],
        0.12,
        wood,
      );
      p.box([-1.37, h - 0.31, -0.052], [1.37, h - 0.21, 0.052], wood);
      const ends = [-1.17, 0, 1.17].map((x, i) => {
        const y = x ? h - 0.21 : h;
        p.small.tube(
          [
            [x, y, 0],
            [x, y + 0.175, 0],
          ],
          0.063,
          dark,
          6,
        );
        const end = p.at([x, y + 0.16, 0]);
        if (last) cable(last[i], end, 0.69, 0.015);
        return end;
      });
      if (s === 56 || s === 137) {
        const terminal = place(s - 7, 9.9);
        terminal.tube(
          [
            [0, -0.31, 0],
            [0, 6.14, 0],
          ],
          0.094,
          wood,
        );
        cable(p.at([0, 7.78, 0]), terminal.at([0, 6.1, 0]), 0.34, 0.017);
      }
      if (s < 710 || s % 2 === 0) {
        const x = Math.sign(d);
        p.tube(
          [
            [0, h - 1.9, 0],
            [1.3 * x, h - 1.01, 0],
            [2.64 * x, h - 0.82, 0],
          ],
          0.034,
          steel,
        );
        p.box([2.64 * x - 0.37, h - 0.935, -0.13], [2.64 * x + 0.37, h - 0.81, 0.13], steel);
      }
      last = ends;
    }
  }

  // Public shop fronts only. Local x runs back towards Bright, the awnings
  // project towards the kerb. Keep the mapped roofs behind the parapets.
  const cream = skin(MATERIAL.trim, [0.59, 0.488, 0.32]);
  const red = skin(MATERIAL.trim, [0.34, 0.058, 0.031]);
  const brick = skin(MATERIAL.brick, [0.36, 0.128, 0.058]);
  const glass = skin(MATERIAL.glass, [0.07, 0.084, 0.075], { opening: 1, span: [2.5, 2] });
  function roofSlab(p, from, to, look) {
    p.box(from, to, look);
    const [x0, , z0] = from, [x1, y, z1] = to;
    p.roof([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], { rainOnly: true });
  }
  function frontage(s, width, setback, h, wall, awning, bays) {
    const p = place(s, -setback, Math.PI / 2);
    const w = width / 2;
    p.box([-w, -0.55, -5], [w, h, 0], wall);
    roofSlab(p, [-w - 0.04, h - 0.06, -5.08], [w + 0.04, h + 0.08, 0.09], steel);
    roofSlab(p, [-w, 3.28, -0.03], [w, 3.43, 1.65], awning);
    p.box([-w, 3.16, 1.58], [w, 3.42, 1.68], awning);
    for (let i = 0; i < bays; i++) {
      const x = -w + (width * (i + 0.5)) / bays,
        half = (width / bays) * 0.42;
      const floor = i === 0 ? 0.12 : 0.62;
      p.box([x - half, floor, 0.01], [x + half, 2.95, 0.06], dark);
      p.face(
        [
          [x - half + 0.08, floor + 0.07, 0.071],
          [x + half - 0.08, floor + 0.07, 0.071],
          [x + half - 0.08, 2.87, 0.071],
          [x - half + 0.08, 2.87, 0.071],
        ],
        glass,
      );
      p.small.box([x - 0.04, floor, 0.07], [x + 0.04, 2.94, 0.11], dark);
    }
    return p;
  }
  frontage(69, 13, 11.8, 4.8, brick, dark, 4);
  frontage(83, 12, 11.3, 4.4, cream, dark, 4);
  frontage(174, 17, 12.65, 4.9, brick, red, 3);
  frontage(246, 15, 11.7, 5.3, cream, dark, 3);
  const grocer = frontage(133, 34, 11.2, 5.6, cream, red, 0);
  grocer.sign('bGrocer', -1, 4.52, 0.058);
  grocer.box([12, -0.16, 0.03], [16, 3.23, 0.09], skin(MATERIAL.trim, [0.22, 0.236, 0.212], { opening: 3, span: [4, 3.4] }));
  const ochre = skin(MATERIAL.trim, [0.39, 0.242, 0.108]);
  for (let i = 0; i < 10; i++) {
    const x = -15.3 + 2.8 * i;
    grocer.box([x - 1.03, 1.02, 0], [x + 1.03, 3.17, 0.029], ochre);
    grocer.small.bar([x, 3.13, 0.06], [x, 3.27, 1.6], 0.05, 0.05, dark);
  }
  for (const s of [117, 139, 148]) {
    const p = place(s, -8.5, Math.PI / 2);
    p.tube(
      [
        [0, -0.17, 0],
        [0, 2.28, 0],
      ],
      0.031,
      steel,
    );
    p.box([-0.11, 1.81, 0.037], [0.11, 2.31, 0.06], white);
    p.box([-0.11, 2.21, 0.061], [0.11, 2.31, 0.066], red);
  }
  // Angled bays outside the shops and parallel parking across the street.
  for (const [a, b] of [
    [38, 204],
    [216, 255],
  ]) {
    strip(a, b, -8.38, -3, asphalt);
    strip(a, b, -11.78, -8.38, paving, 0.11);
    kerb(a, b, -8.38);
    for (let s = a + 1; s < b - 3; s += 3.55) {
      if (s > 111 && s < 148) continue;
      site.fine.beam(point(s, -3.53, 0.078), point(s + 2.68, -8.26, 0.078), 0.095, 0.016, white);
    }
    for (let s = a; s < b - 2; s += 11) beam(s, s + 1.54, 0, 0.042, 0.107, 0.012, white);
  }
  beam(112, 148, -6, 0.069, 0.085, 0.013, gold);
  for (const [a, b] of [
    [38, 48],
    [58, 107],
    [141, 204],
    [216, 229],
    [253, 263],
  ]) {
    strip(a, b, 3, 5.65, asphalt);
    kerb(a, b, 5.64);
    for (let s = a; s < b; s += 6.3) site.fine.beam(point(s, 3.1, 0.071), point(s, 5.5, 0.071), 0.083, 0.012, gold);
  }
  strip(107, 141, 3, 4.04, asphalt);
  kerb(107, 141, 4.08);
  strip(107, 141, 4.04, 9.5, paving, 0.103);
  for (const [a, b] of [
    [41, 48],
    [58, 100],
    [144, 204],
  ])
    strip(a, b, 5.65, 8.51, paving, 0.109);
  for (const [a, b] of [
    [94, 108],
    [142, 163],
  ]) {
    for (let s = a; s + 2 <= b; s += 2) {
      const p = place(s + 1, 9.54, -Math.PI / 2);
      p.box([-1, -0.28, -0.05], [1, 1.54, 0.05], skin(MATERIAL.palings, [0.22, 0.204, 0.16]));
      p.box([-0.99, 1.54, -0.07], [1, 1.62, 0.072], wood);
    }
  }
  // Rounded stone-ended beds with dark mulch and arcing straps of grass.
  const mulch = skin(MATERIAL.trim, [0.089, 0.052, 0.031]);
  const stone = skin(MATERIAL.masonry, [0.29, 0.194, 0.117]);
  const leaves = [
    [0.22, 0.26, 0.046],
    [0.128, 0.169, 0.03],
    [0.29, 0.274, 0.078],
  ].map((c) => skin(MATERIAL.trim, c));
  function bed(s, d) {
    const p = place(s, d);
    const rim = [];
    for (const end of [-1, 1])
      for (let i = 0; i <= 5; i++) {
        const a = (Math.PI * i) / 5;
        rim.push([0.88 * end * Math.cos(a), 0.56, end * (1.05 + 0.88 * Math.sin(a))]);
      }
    p.face(rim.slice().reverse(), mulch);
    for (let k = 0; k < rim.length; k++) {
      const a = rim[k],
        b = rim[(k + 1) % rim.length];
      p.face([a, b, [b[0], -0.26, b[2]], [a[0], -0.26, a[2]]], stone);
      p.m.beam(p.at(a), p.at(b), 0.12, 0.068, concrete);
    }
    const fine = p.small;
    for (let clump = 0; clump < 7; clump++) {
      const x = clump % 2 ? 0.3 : -0.3,
        z = (clump - 3) * 0.4;
      for (let k = 0; k < 34; k++) {
        const t = 2.4 * k + clump,
          u = Math.cos(t),
          v = Math.sin(t),
          r = chance(s + clump * 41 + k);
        const tip = 0.18 + 0.49 * r;
        const blade = (l, h, w) => [x + l * u - w * v, h, z + l * v + w * u];
        const mid = 1.14 - r * 0.28;
        const a = blade(0.07, 0.52, -0.032),
          b = blade(0.07, 0.52, 0.032);
        const c = blade(tip * 0.4, mid, 0.021),
          e = blade(tip * 0.4, mid, -0.021);
        fine.face([a, b, c, e], leaves[k % 3]);
        fine.face([e, c, blade(tip, 1.3 - 0.63 * r, 0)], leaves[k % 3]);
      }
    }
  }
  for (const s of [115, 127, 137, 268, 275]) bed(s, 5.12);
  bed(151, -8.15);
  for (const s of [66, 93, 112, 137, 158, 184]) {
    const d = treeOffset(s, 7.1);
    if (d === null) continue;
    const p = place(s, d).small;
    for (const x of [-0.28, 0.28])
      for (const z of [-0.28, 0.28])
        p.tube(
          [
            [x, -0.13, z],
            [x, 1.3, z],
          ],
          0.032,
          dark,
          5,
        );
    for (const h of [0.33, 1.16])
      p.tube(
        [
          [-0.28, h, -0.28],
          [-0.28, h, 0.28],
          [0.28, h, 0.28],
          [0.28, h, -0.28],
          [-0.28, h, -0.28],
        ],
        0.035,
        dark,
        5,
      );
  }
  sign(131, 4, 'bPark');
  sign(279.8, 3.95, 'bStop', 1.89);
  strip(280, 280.42, 0.05, 3.56, white);
  power([
    [56, -8.6],
    [100, -8.65],
    [137, -8.46, 9.3],
    [206, -8.5],
    [267, -7.8],
  ]);
  flush();

  for (const side of [-1, 1]) {
    strip(291, 484, side < 0 ? -4.14 : 3.05, side < 0 ? -3.05 : 4.14, asphalt);
    kerb(291, 484, 4.14 * side);
    kerb(507, 633, 4.14 * side);
  }
  sign(292, 4.45, 'bTree', 2.42, 'bClear', 0.35);
  sign(313, 4.76, 'bFifty');
  for (const s of [434, 455, 479]) sign(s, 4.59, 'bChevron', 1.42, undefined, -0.22);
  for (const s of [448, 469]) sign(s, 5.23, 'bPark', 2.21);
  for (const s of [315, 320, 347, 362, 364, 406]) post(point(s, 4.28), 3, 0.97);
  power([
    [319, -6.6],
    [377, -6.8],
    [442, -7.1],
    [482, -7],
    [525, -8.7],
    [589, -8.1],
    [628, -8],
  ]);
  flush();

  // Low concrete island and painted taper where the two carriageways merge.
  strip(652, 676, -3.08, -1.48, concrete, 0.14);
  for (const d of [-1.47, -3.1]) {
    for (let s = 652; s < 676; s += 1.5) beam(s, s + 1.5, d, -0.027, 0.16, 0.35, concrete);
  }
  site.coarse.beam(point(676, -1.47, -0.027), point(676, -3.1, -0.027), 0.16, 0.35, concrete);
  const bollard = place(675.5, -2.24);
  bollard.tube(
    [
      [0, 0.13, 0],
      [0, 1.42, 0],
    ],
    0.058,
    steel,
  );
  bollard.tube(
    [
      [0, 0.13, 0],
      [0, 0.26, 0],
    ],
    0.103,
    gold,
  );
  for (const d of [-1.47, -3.1]) strip(676, 692, d, d + 0.115, white);
  for (let s = 676; s < 690; s += 2.8) site.fine.beam(point(s, -1.42, 0.054), point(s + 1.1, -3.08, 0.054), 0.29, 0.02, white);
  kerb(653, 678, 4.1);
  power([
    [700, -9.1],
    [770, -10.2],
    [834, -11],
    [905, -10],
    [978, -10],
    [1043, -11.6],
    [1104, -10.3],
    [1170, -10.7],
    [1229, -9.2],
    [1293, -9.6],
    [1366, -9.2],
    [1434, -10.3],
    [1495, -9.7],
  ]);
  sign(1484, 5.25, 'limit');
  flush();

  for (const [a, b, d] of [
    [1543, 1696, 11],
    [1713, 1758, -9.5],
    [1761, 1832, 10.6],
    [1846, 1921, 10.6],
  ]) {
    let last;
    for (let s = a; s <= b; s += 3.2) {
      const p = point(s, d);
      if (ground(p[0], p[2]).road < 0.32) {
        last = null;
        continue;
      }
      post(p, 0, 1.15);
      if (last) {
        if (d < 0) for (const h of [0.42, 0.94]) beam(s - 3.2, s, d, h, 0.065, 0.14, dark);
        else wire(last, p, 0);
      }
      last = p;
    }
  }
  // The low two-part fingerboard precedes the taller bicycle diamond.
  const mystic = place(1989, 6.91, -0.18);
  for (const x of [-0.9, 0.9])
    mystic.tube(
      [
        [x, mystic.ground(x, 0) - 0.18, 0],
        [x, 1.77, 0],
      ],
      0.03,
      steel,
    );
  mystic.sign('bMystic', 0, 1.52, 0.038, { back: [0.34, 0.36, 0.34] });
  const cabinet = place(1992, 5.96);
  cabinet.box([-0.41, 0.42, -0.19], [0.41, 1.18, 0.19], steel);
  for (const x of [-0.34, 0.34]) cabinet.box([x - 0.02, -0.17, -0.025], [x + 0.02, 0.42, 0.025], wood);
  for (let s = 1960; s < 1990; s += 3) {
    post(point(s, 12.5), 0, 1.15);
    beam(s, s + 3, 12.5, 1.05, 0.115, 0.105, wood);
  }
  post(point(1990, 12.5), 0, 1.15);
  sign(1991, 5.15, 'bBike', 2.11, 'bArrow');
  for (const s of [1988, 1995]) post(point(s, -4.3), 3, 1);
  for (let s = 1996; s < 2026; s += 3.7) {
    const p = place(s, 6.1 + chance(s), chance(s));
    p.tube(
      [
        [0, -0.16, 0, 0.6],
        [0, 0.21, 0, 0.48],
        [0.065, 0.28, 0.1, 0.27],
      ],
      0.5,
      skin(MATERIAL.masonry, [0.166, 0.126, 0.096]),
      6,
    );
  }
  power([
    [1516, -9.8],
    [1589, -9.5],
    [1655, -10],
    [1720, -10.2],
    [1782, -9.1],
    [1854, -9.4],
    [1922, -9.6],
    [1998, -9.4],
    [2030, 9.9],
    [2103, 10.8],
    [2176, 10.9],
    [2242, 9.6],
    [2297, 8.2],
  ]);
  // The bridge owns its deck and handrails. Extend the crash barriers
  // over the landings with two ribs and yellow terminal reflectors.
  for (const [a, b] of [
    [2236, 2253.65],
    [2282.58, 2297],
  ])
    for (const side of [-1, 1]) {
      const d = side * 3.52;
      for (let s = a; s < b; s += 2) {
        const t = Math.min(s + 2, b);
        site.coarse.beam(point(s, d, -0.3), point(s, d, 0.75), 0.12, 0.13, steel);
        for (const h of [0.53, 0.68]) beam(s, t, d - 0.09 * side, h, 0.1, 0.155, steel);
      }
      const end = place(a < 2253 ? a : b, d);
      end.box([-0.13, 0.46, -0.09], [0.13, 0.76, 0.09], gold);
    }
  const crossing = place(2297, vergeOffset(ground, at, 2297, 8.2, 5, 0.42) ?? 8.2);
  const far = place(2314, -8.3);
  far.tube(
    [
      [0, -0.36, 0, 0.144],
      [0, 8.96, 0, 0.091],
    ],
    0.13,
    wood,
  );
  for (const h of [7.4, 7.74, 8.81]) cable(crossing.at([0, h, 0]), far.at([0, h - 0.12, 0]), 0.31, 0.017);
  const mesh = skin(MATERIAL.mesh, [0.28, 0.29, 0.27]);
  for (let s = 2284; s <= 2314; s += 3) {
    const a = point(s, 6.46);
    site.fine.beam(a, point(s, 6.46, 1.88), 0.053, 0.053, steel);
    if (s < 2314) {
      beam(s, s + 3, 6.46, 1.81, 0.046, 0.046, steel);
      const p = place(s, 6.46, -Math.PI / 2);
      const rise = p.ground(3, 0);
      p.small.face(
        [
          [0, 0.1, 0],
          [3, rise + 0.1, 0],
          [3, rise + 1.8, 0],
          [0, 1.8, 0],
        ],
        mesh,
      );
    }
  }
  sign(2295, 4.85, 'bTurn', 2);
  flush();
}
