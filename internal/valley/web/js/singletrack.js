// The map holds surveyed positions at roughly nine metre intervals, including
// separate ways either side of a road crossing. Grades describe the game runs.
// Widths, bank angles, rock gardens and jump shapes are estimates, in metres.
import { decodeLine } from './decode.js';
import { clamp, lerp, smoothstep } from './maths.js';

const RUNS = [
  { id: 'couch-surfer', name: 'Couch Surfer', grade: 'green', style: 'Flow', half: 1.45, rough: 0.10, bank: 0.40, spacing: 52 },
  { id: 'flowmingo', name: 'Flowmingo', grade: 'blue', style: 'Flow', half: 1.32, rough: 0.18, bank: 0.61, spacing: 65 },
  { id: 'flight-school', name: 'Flight School', grade: 'blue', style: 'Jumps', half: 1.55, rough: 0.11, bank: 0.52, spacing: 31 },
  // Leave a bike and a chase camera's length beyond the bank at the junction.
  { id: 'wiggles', name: 'Wiggles', grade: 'blue', style: 'Tech', half: 1.03, rough: 0.48, bank: 0.28, leadIn: 5 },
  { id: 'old-english', name: 'Old English', grade: 'black', style: 'Tech', half: 0.95, rough: 0.60, bank: 0.26 },
  { id: 'boogaloo', name: 'Boogaloo', grade: 'black', style: 'Downhill', half: 1.05, rough: 0.68, bank: 0.25 },
  { id: 'mystic-dh', name: 'Mystic DH', way: 'Mystic Downhill', grade: 'double', style: 'Downhill', half: 1.08, rough: 0.8, bank: 0.32 },
];

// Select by name rather than by the order in which the pipeline packed
// the ways. The worker sends only this small subset of the road network.
export function mysticTrails({ names, roads }) {
  const trails = [];
  for (const run of RUNS) {
    const points = [];
    const parts = roads.filter(r => names[r.n] === (run.way ?? run.name)).map(r => {
      const xz = decodeLine(r.p);
      const path = Array.from(decodeLine(r.z, 1), (y, i) => [xz[2 * i], -xz[2 * i + 1], y]);
      return path[0][2] < path.at(-1)[2] ? path.reverse() : path;
    });
    for (const part of parts.sort((a, b) => b[0][2] - a[0][2])) {
      if (points.length) {
        const [x, z, y] = points.at(-1);
        const gap = Math.hypot(x - part[0][0], z - part[0][1]);
        // A new, detached section in a later survey isn't a shortcut.
        if (gap > 60) break;
        if (gap < 0.1) part.shift();
        for (let d = 9; d < gap - 4; d += 9) points.push([x, z, y].map((v, k) => lerp(v, part[0][k], d / gap)));
      }
      points.push(...part);
    }
    if (points.length > 2) trails.push({ ...run, points });
  }
  return trails;
}

const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const between = (a, b, t) => a.map((v, k) => lerp(v, b[k], t));

// Open the tightest switchbacks before cutting the corners. Otherwise the
// two sides can be less than one handlebar apart in the simplified map.
function roundBends(points) {
  let path = points.map(p => p.slice());
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1], p = path[i], b = path[i + 1];
    // Spread along the tangent at the apex. Using the chord would pull
    // the shorter approach back over itself where sample spacing changes.
    const tx = (p[0] - a[0]) / distance(a, p) + (b[0] - p[0]) / distance(b, p);
    const tz = (p[1] - a[1]) / distance(a, p) + (b[1] - p[1]) / distance(b, p);
    const norm = Math.hypot(tx, tz);
    if (norm > 1.28 || !norm) continue;
    const d = (distance(a, p) + distance(b, p)) * norm / 2;
    if (d >= 12) continue;
    for (let j = 1; j <= 3; j++) {
      const r = (12 - d) * 0.5 / (norm * j);
      for (let k = 0; k < 2; k++) {
        const delta = (k ? tz : tx) * r;
        if (i - j > 0) path[i - j][k] -= delta;
        if (i + j < path.length - 1) path[i + j][k] += delta;
      }
    }
  }
  // Chaikin subdivision converges to a quadratic B-spline.
  for (let pass = 0; pass < 4; pass++) {
    const next = [path[0]];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      next.push(between(a, b, 0.25), between(a, b, 0.75));
    }
    next.push(path.at(-1));
    path = next;
  }
  return path;
}

function resample(path) {
  const d = [0];
  for (let i = 1; i < path.length; i++) d.push(d.at(-1) + distance(path[i - 1], path[i]));
  const length = d.at(-1), n = Math.ceil(length * 2), step = length / n;
  let j = 1;
  const line = Array.from({ length: n + 1 }, (_, i) => {
    while (j < d.length - 1 && d[j] < i * step) j++;
    return between(path[j - 1], path[j], (i * step - d[j - 1]) / (d[j] - d[j - 1]));
  });
  return { length, step, line };
}

// Bank is the signed cross slope at the centre, positive on a right turn.
// Flatten the inside line and build a steeper lip above the running line.
// Keep this profile in step with the paint shader in ground.js.
export function berm(bank, offset, half) {
  const rise = -bank * offset;
  return rise * (1 + 0.48 * clamp(Math.sign(rise) * Math.abs(offset) / half, -1, 1));
}

export class Trail {
  constructor({ points, ...run }) {
    Object.assign(this, run, resample(roundBends(points)));
    this.features = [];
    const { line, step } = this;
    const end = line.length - 1;
    let heading = 0;
    this.samples = line.map(([x, z], i) => {
      const a = line[Math.max(i - 2, 0)], b = line[Math.min(i + 2, end)];
      const angle = Math.atan2(b[0] - a[0], a[1] - b[1]) - heading;
      heading += Math.atan2(Math.sin(angle), Math.cos(angle));
      // Average out terraces in the elevation survey without rounding
      // off the takeoffs, which are added to this base below.
      const radius = Math.min(15, i, end - i);
      let y = 0;
      for (let j = i - radius; j <= i + radius; j++) y += line[j][2];
      return { x, z, heading, y: y / (radius * 2 + 1) };
    });
    delete this.line;
    const samples = this.samples;
    // Average the unwrapped bearings over the length of a bike plus
    // the sight line ahead of the front wheel, including through north.
    const bearings = samples.map(p => p.heading);
    for (const [i, p] of samples.entries()) {
      const r = Math.min(5, i, end - i);
      let sum = 0;
      for (let j = i - r; j <= i + r; j++) sum += bearings[j];
      p.heading = sum / (2 * r + 1);
    }
    for (const [i, p] of samples.entries()) {
      const turn = (r) => {
        const a = Math.max(i - r, 0), b = Math.min(i + r, end);
        return (samples[b].heading - samples[a].heading) / ((b - a) * step);
      };
      p.curvature = turn(2);
      p.bank = run.bank * Math.tanh(12 * turn(8)) * smoothstep(0, 5, Math.min(i, end - i) * step);
      p.half = run.half + 0.18 * Math.abs(p.bank) + 0.065 * Math.sin(i * step * 0.26);
      const s = i * step;
      const garden = smoothstep(0.1, 0.92, Math.cos(s * 0.16) * 0.7 + Math.sin(s * 0.32) * 0.3 + 0.26);
      p.roughness = run.rough * (0.48 + 0.76 * garden);
      const rocks = Math.sin(2.4 * s) * Math.cos(0.64 * s) + 0.5 * Math.sin(3.7 * s);
      p.y += 0.061 * p.roughness ** 2 * rocks;
    }
    // The mapped Flowmingo approach climbs from Moran Road to a crest.
    // Set the starting gate there so a gravity run can begin by coasting.
    this.start = 0;
    for (let i = 1; i * step < Math.min(95, this.length / 4); i++) {
      if (samples[i].y > samples[this.start].y) this.start = i;
    }
    this.start = Math.max(this.start * step, run.leadIn ?? 0);
    this.sculpt();
    this.drop = this.at(this.start).y - this.at(this.length).y;
  }

  sculpt() {
    const { samples, step, spacing } = this;
    if (!spacing) return;
    // Site the lips on straights, leaving braking room to the next bend.
    for (let s = this.start + 24; s < this.length - 22; s += spacing * (1 + 0.22 * Math.sin(s))) {
      const table = this.style === 'Jumps' || (this.grade === 'blue' && Math.sin(s * 0.9) > 0.35);
      let best = Infinity, centre;
      for (let j = 0; j < 0.55 * spacing; j++) {
        const i = Math.round((s + j) / step);
        if (i + 26 >= samples.length) break;
        let cost = 0;
        for (let k = -12; k <= 26; k++) cost += Math.abs(samples[i + k].curvature);
        cost += Math.max(0, samples[i + 15].y - samples[i - 10].y) * 1.5;
        if (cost < best) { centre = i; best = cost; }
      }
      if (best > (table ? 2.4 : 3.5)) continue;
      s = centre * step;
      const height = table ? 0.86 + 0.16 * Math.sin(s) : 0.22 + 0.06 * Math.sin(s);
      const top = table ? 2.6 + 0.7 * Math.cos(s) : 0;
      for (let i = centre - 10; i <= centre + 20; i++) {
        const d = (i - centre) * step;
        const rise = d < 0 ? smoothstep(-4.5, 0, d) : smoothstep(top + (table ? 5.8 : 4), top, d);
        samples[i].y += height * rise;
      }
      this.features.push({ distance: s, type: table ? 'Tabletop' : 'Roller' });
    }
  }

  at(s, offset = 0) {
    const t = clamp(s / this.step, 0, this.samples.length - 1);
    const i = Math.min(Math.floor(t), this.samples.length - 2);
    const a = this.samples[i], b = this.samples[i + 1];
    const mix = (k) => lerp(a[k], b[k], t - i);
    const heading = mix('heading'), bank = mix('bank'), half = mix('half');
    return {
      x: mix('x') + offset * Math.cos(heading), z: mix('z') + offset * Math.sin(heading),
      y: mix('y') + berm(bank, offset, half), heading, half, bank,
      curvature: mix('curvature'), roughness: mix('roughness'),
    };
  }
}

// An extra layer of the valley's normal ground paint, in the same format
// as roads. One strip with shared vertices, no coplanar overlay mesh.
export function trailRibbon({ samples, step }) {
  const data = new Float32Array(samples.length * 14);
  const index = new Uint32Array((samples.length - 1) * 6);
  for (const [i, p] of samples.entries()) {
    const reach = p.half + 2;
    // Keep the integer material code. The fraction feathers the clay
    // over the first and last three metres where it meets a fire road.
    const fade = smoothstep(0, 3, Math.min(i, samples.length - 1 - i) * step);
    for (const side of [-1, 1]) {
      const d = side * reach;
      data.set([p.x + d * Math.cos(p.heading), p.z + d * Math.sin(p.heading), p.y,
        d, p.half, p.bank, 2 + 8 * 3 + 0.25 * fade], 14 * i + (side > 0 ? 7 : 0));
    }
    const k = i * 2;
    if (i) index.set([k - 2, k - 1, k, k - 1, k + 1, k], (i - 1) * 6);
  }
  return { data, index };
}
