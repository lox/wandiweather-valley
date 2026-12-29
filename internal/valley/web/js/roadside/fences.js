import { YARD } from '../ribbons.js';

// Roadside boundaries. Distances are in metres, in the
// valley's east/south frame. Five-strand wire uses the native antialiased
// instances. Only the heavier members need a solid silhouette and shadows.
const STEP = { wire: 4.5, steel: 4.5, orchard: 5.4, rail: 2.6, white: 2.6, picket: 2.2, mesh: 2.8, plank: 2.4, barrier: 5.2, none: 4 };
const PAINT = [0.72, 0.7, 0.65];
const SILVER = [0.235, 0.215, 0.185];
const BROWN = [0.155, 0.11, 0.072];
const SLAT = [
  [-0.043, 0.05],
  [0.043, 0.05],
  [0.043, 0.96],
  [0, 1.04],
  [-0.043, 0.96],
];
const up = ([x, y, z], h) => [x, y + h, z];
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Distribute bays over a whole run. A road vertex needn't coincide with a post.
function stations({ points, style }, bank) {
  if (!Object.hasOwn(STEP, style)) throw Error('Unknown fence style ' + style);
  if (!Array.isArray(points) || points.length < 2 || points.some((p) => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))) {
    throw Error('Invalid ' + style + ' fence points');
  }
  const along = [0];
  for (let i = 1; i < points.length; i++) {
    along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const length = along.at(-1);
  if (length < 0.5) return [];
  const count = Math.max(1, Math.round(length / STEP[style]));
  let j = 1;
  return Array.from({ length: count + 1 }, (_, i) => {
    const d = length * (i / count);
    while (j + 1 < points.length && along[j] <= d) j++;
    const [x, z] = blend(points[j - 1], points[j], (d - along[j - 1]) / (along[j] - along[j - 1] || 1));
    return [x, bank(x, z).y, z];
  });
}

// Keep the mapped returns up the hillside and boundaries on the opposite
// verge. Only suppress another span that runs close alongside this one.
function boundaryIndex() {
  const cells = new Map();
  const cell = (v) => Math.floor(v / 16);
  function mark(a, b) {
    const dx = b[0] - a[0],
      dz = b[2] - a[2];
    const span = { x: a[0], z: a[2], dx, dz, length2: dx * dx + dz * dz };
    for (let i = cell(Math.min(a[0], b[0]) - 5); i <= cell(Math.max(a[0], b[0]) + 5); i++) {
      for (let j = cell(Math.min(a[2], b[2]) - 5); j <= cell(Math.max(a[2], b[2]) + 5); j++) {
        const key = i * 4096 + j;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(span);
      }
    }
  }
  function overlaps(p, last) {
    const ux = last ? p[0] - last[0] : 0,
      uz = last ? p[2] - last[2] : 0;
    const x = p[0] - ux * 0.5,
      z = p[2] - uz * 0.5;
    const near = cells.get(cell(x) * 4096 + cell(z));
    if (!near) return false;
    return near.some((s) => {
      const dot = ux * s.dx + uz * s.dz;
      if (dot * dot < 0.8 ** 2 * (ux * ux + uz * uz) * s.length2) return false;
      const u = x - s.x,
        v = z - s.z;
      const t = Math.max(0, Math.min(1, (u * s.dx + v * s.dz) / s.length2));
      return (u - t * s.dx) ** 2 + (v - t * s.dz) ** 2 < 4.5 ** 2;
    });
  }
  return { mark, overlaps };
}

// Slight taper, grain along the post, a sawn end and a darker foot.
function upright(m, p, dir, height, width, finish, round = false) {
  const n = round ? 7 : 4,
    r = (width * 0.5) / Math.cos(Math.PI / n);
  const theta = Math.atan2(dir[2], dir[0]) + Math.PI / n;
  const ring = Array.from({ length: n }, (_, i) => {
    const a = theta + (i * 2 * Math.PI) / n;
    return [r * Math.cos(a), 0, r * Math.sin(a)];
  });
  const at = (d, h, scale) => [p[0] + scale * d[0], p[1] + h, p[2] + scale * d[2]];
  const bottom = ring.map((d) => at(d, -0.21, round ? 1.14 : 1));
  const top = ring.map((d) => at(d, height, 1));
  const edge = 2 * r * Math.sin(Math.PI / n);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const normal = ring[i].map((v, k) => (v + ring[j][k]) / width);
    const u = i * edge;
    m.face(
      [bottom[i], top[i], top[j], bottom[j]],
      normal,
      [
        [0, u],
        [height + 0.21, u],
        [height + 0.21, u + edge],
        [0, u + edge],
      ],
      finish,
      [0.4, 1, 1, 0.4],
    );
  }
  m.face(
    top,
    [0, 1, 0],
    ring.map(([x, , z]) => [x, z]),
    finish,
  );
}

function openSpan(a, b, bank, forecourt) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.8);
  for (let j = 0; j <= n; j++) {
    const [x, , z] = blend(a, b, j / n);
    const { road, yard, off, half } = bank(x, z);
    if (road < 0.55 || (yard && !(forecourt && yard.surface === YARD.gravel)) || (off < 0.8 && half >= 1.5)) return false;
  }
  return true;
}

// The park barriers stand clear of one another. Cap the exposed end grain.
function barrier(m, a, b, dir, normal, rail) {
  for (const t of [0.21, 0.79]) upright(m, blend(a, b, t), dir, 0.42, 0.14, rail);
  const ends = [0.09, 0.91].map((t) => up(blend(a, b, t), 0.46));
  m.beam(ends[0], ends[1], 0.19, 0.135, rail);
  const cap = [
    [-0.095, -0.0675],
    [0.095, -0.0675],
    [0.095, 0.0675],
    [-0.095, 0.0675],
  ];
  for (const [i, p] of ends.entries()) {
    m.face(
      cap.map(([u, h]) => [p[0] + normal[0] * u, p[1] + h, p[2] + normal[2] * u]),
      dir.map((v) => (i ? v : -v)),
      cap,
      rail,
    );
  }
}

export function buildFences({ runs = [], bank, solids, wire, post, Solid, skin, MATERIAL }) {
  if (!runs.length) return () => false;
  const { mark, overlaps } = boundaryIndex();
  const blocks = new Map();
  const zinc = skin(MATERIAL.steel, [0.24, 0.25, 0.26]);
  for (const run of runs) {
    const { style } = run,
      points = stations(run, bank);
    const open = points.map(
      (p, i) => i > 0 && Math.hypot(p[0] - points[i - 1][0], p[2] - points[i - 1][2]) > 0.4 && (style === 'none' || openSpan(points[i - 1], p, bank, run.forecourt)),
    );
    for (let i = 1; i < points.length; i++) {
      if (!open[i]) continue;
      const a = points[i - 1],
        b = points[i];
      mark(a, b);
      if (style === 'none') continue;
      const first = !open[i - 1],
        last = !open[i + 1];
      const key = Math.floor(a[0] / 128) * 4096 + Math.floor(a[2] / 128);
      if (!blocks.has(key)) blocks.set(key, new Solid());
      const m = blocks.get(key);
      const dx = b[0] - a[0],
        dz = b[2] - a[2],
        l = Math.hypot(dx, dz);
      const dir = [dx / l, 0, dz / l],
        normal = [dz / l, 0, -dx / l];
      const seed = (Math.round(a[0] * 31) ^ Math.round(a[2] * 73)) & 255;
      const timber = (colour) =>
        skin(
          MATERIAL.timber,
          colour.map((c) => c * (0.83 + (0.34 * seed) / 255)),
          { opening: 1, seed },
        );
      const wood = timber(style === 'rail' && !run.forecourt ? [0.24, 0.13, 0.065] : SILVER);
      if (style === 'wire' || style === 'steel' || style === 'orchard') {
        const high = style === 'orchard',
          h = high ? 1.84 : 1.25;
        if (first) upright(m, a, dir, h + 0.08, 0.19, wood, true);
        if (last || i % 10 === 0) upright(m, b, dir, h + 0.08, 0.19, wood, true);
        else if (high) upright(m, b, dir, h, 0.068, zinc);
        else if (style === 'steel') post(b, 1, 1.2);
        else upright(m, b, dir, h + 0.12 * (seed / 255 - 0.5), 0.125, wood, true);
        if (first !== last && !high) {
          m.beam(up(first ? a : b, 0.98), up(blend(a, b, first ? 0.55 : 0.45), 0.03), 0.105, 0.105, wood);
        }
        wire(high ? up(a, 0.64) : a, high ? up(b, 0.64) : b, -1); // distinct five-strand farm wire in the viewer
      } else if (style === 'barrier') {
        barrier(m, a, b, dir, normal, timber(BROWN));
      } else {
        const picket = style === 'picket',
          mesh = style === 'mesh',
          board = style === 'plank';
        const finish = mesh ? zinc : picket || style === 'white' ? skin(MATERIAL.trim, PAINT, { seed }) : wood;
        const height = board ? 1.55 : mesh ? 1.38 : picket ? 1.13 : run.forecourt ? 1.29 : 1.21;
        if (first) upright(m, a, dir, height, mesh ? 0.065 : run.forecourt ? 0.165 : 0.13, finish);
        upright(m, b, dir, height, mesh ? 0.065 : run.forecourt ? 0.165 : 0.13, finish);
        if (board || mesh) {
          const low = mesh ? 0.04 : -0.1,
            high = mesh ? 1.29 : 1.55;
          const panel = skin(mesh ? MATERIAL.mesh : MATERIAL.palings, mesh ? zinc.colour : wood.colour, { seed });
          m.face(
            [up(a, low), up(b, low), up(b, high), up(a, high)],
            normal,
            [
              [0, 0],
              [l, 0],
              [l, high - low],
              [0, high - low],
            ],
            panel,
            [0.55, 0.55, 1, 1],
          );
          if (mesh) m.beam(up(a, high), up(b, high), 0.042, 0.042, zinc);
        } else if (picket) {
          for (const h of [0.22, 0.84]) m.beam(up(a, h), up(b, h), 0.04, 0.09, finish);
          const n = Math.round(l / 0.123);
          for (let j = 1; j < n; j++) {
            const p = blend(a, b, j / n).map((v, k) => v + normal[k] * 0.028);
            m.face(
              SLAT.map(([t, y]) => [p[0] + dir[0] * t, p[1] + y, p[2] + dir[2] * t]),
              normal,
              SLAT,
              finish,
              [0.5, 0.5, 1, 1, 1],
            );
          }
        } else {
          for (const h of [0.29, 0.67, 1.05]) m.beam(up(a, h), up(b, h), 0.066, 0.143, finish);
        }
      }
    }
  }
  for (const m of blocks.values()) if (m.n) solids.push({ reach: 390, ...m.arrays() });
  return overlaps;
}
