// The meadow grows its fallen wood on the GPU. Revisit just the cells
// within a wheel's reach, using the same seeds and rings as meadow.js.
import { lerp, smoothstep } from './maths.js';

const STICK = [-0.99, -0.5, 0, 0.5, 0.99], LOG = [-0.97, -0.6, -0.3, 0, 0.3, 0.6, 0.97];
const SHARE = [0, 0, 0, 0, 0, 0, 0.8, 0.45, 0.62, 0.6, 0.34, 0.2, 0];
const REACH = 1 + 0.42; // half the query tile plus the tyre
const f = Math.fround;

// hashU, hash2 and hash23 from frame.js. Rounding the world position
// before the second hash matters kilometres away from the origin.
function hash(i, j) {
  let h = Math.imul(i, 0x9e3779b1) ^ Math.imul(j, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return h ^ (h >>> 16);
}
export const noise = (i, j) => (hash(i, j) >>> 8) / 16777216;

// Linear filtering of the existing root mask. A tree at either end
// shrinks the whole log, even if the rider is near its middle.
function roots(shared, x, z) {
  const grid = shared?.uRootGrid?.value;
  if (!grid?.z) return 0;
  const { data, width, height } = shared.uRoots.value.image;
  const u = ((x - grid.x) * grid.z + 0.5) * width - 0.5;
  const v = ((z - grid.y) * grid.z + 0.5) * height - 0.5;
  if (u < 0 || v < 0 || u >= width - 1 || v >= height - 1) return 0;
  const i = Math.floor(u), j = Math.floor(v);
  const at = (a, b) => data[2 * (a + b * width)];
  return lerp(lerp(at(i, j), at(i + 1, j), u - i), lerp(at(i, j + 1), at(i + 1, j + 1), u - i), v - j) / 255;
}

// The meadow checks every log ring but only the centre of a stick for
// water. A missing patch must never put unseen wood across a road.
function clear(paint, x, z, cover = 0.05, depth = 0) {
  return paint.coverage(x, z) <= cover && paint.waterDepth(x, z) <= depth;
}

function piece(viewer, i, j, log, cx, cz, out) {
  const { meadow: { habitat }, ground: { paint } } = viewer;
  const h = hash(i, j), size = log ? 5 : 0.75;
  const a = f((h & 1023) / 1023), b = f((h >>> 10 & 1023) / 1023), sample = f((h >>> 20 & 1023) / 1023);
  const x = f(f(i + a) * size), z = f(f(j + b) * size);
  const cover = habitat.kind(x + 9 * (noise(i + 77, j + 77) - 0.5), z + 9 * (noise(i + 131, j + 131) - 0.5));
  const share = SHARE[cover] ?? 0;
  if (log ? sample >= share : sample > share || sample <= 0.02 * share) return;
  const own = noise(Math.floor(f(x * 11)), Math.floor(f(z * 11)));
  const branch = sample <= 0.2 * share;
  const span = log ? 1.1 + 1.7 * own : branch ? 0.35 + 0.8 * own : 0.08 + 0.25 * own;
  let thick = log ? 0.1 + 0.14 * own : branch ? 0.018 + 0.026 * own : 0.007 + 0.006 * own;
  const angle = a * (log ? 2 * Math.PI : 6.2832);
  const dx = Math.cos(angle), dz = Math.sin(angle);
  const phase = (log ? b : own) * 9;
  const bow = t => span * (log ? 0.085 : 0.09) * (Math.sin(t * 2.4 + phase) - Math.sin(phase));
  if (log) {
    let shade = 0;
    for (let t = -1; t <= 1; t += 0.5) {
      const bend = bow(t);
      const u = x + dx * span * t - dz * bend, v = z + dz * span * t + dx * bend;
      const kind = habitat.kind(u, v);
      if (kind < 6 || kind > 12 || !clear(paint, u, v)) return;
      shade = Math.max(shade, roots(viewer.roots?.shared, u, v));
    }
    thick *= 1 - smoothstep(0.59, 0.94, shade);
    if (!thick) return;
  } else {
    const u = dx * (span + 0.3), v = dz * (span + 0.3);
    if (!clear(paint, x, z, 0.08 + 0.35 * sample * sample, 0.02)) return;
    if (!(paint.coverage(x - u, z - v) <= 0.05 && paint.coverage(x + u, z + v) <= 0.05)) return;
  }

  const kind = log ? 'log' : 'stick', id = kind + ':' + i + ',' + j;
  const rings = log ? LOG : STICK;
  let px, pz, last;
  for (const t of rings) {
    const bend = bow(t);
    const u = x + dx * span * t - dz * bend, v = z + dz * span * t + dx * bend;
    if (last != null) {
      const mid = (last + t) / 2;
      const radius = thick * (log ? 1 - 0.35 * smoothstep(-0.7, 1, mid) : 1 - 0.45 * smoothstep(-0.6, 1, mid));
      // The five-sided sticks sit slightly buried. Logs rest on the
      // terrain at every ring, so their centreline tapers down too.
      const height = log ? 1.4 * radius : 0.45 * thick + 0.951 * radius;
      const mx = (u + px) / 2, mz = (v + pz) / 2, hx = (u - px) / 2, hz = (v - pz) / 2;
      if (Math.abs(mx - cx) <= REACH + radius + Math.abs(hx) && Math.abs(mz - cz) <= REACH + radius + Math.abs(hz)) {
        out.push({ id, kind, x: mx, z: mz, dx: hx, dz: hz, radius, height });
      }
    }
    px = u;
    pz = v;
    last = t;
  }
}

export function forestWood(viewer) {
  const { meadow, ground, roots } = viewer;
  const tiles = [];
  if (!meadow?.habitat?.kind || !ground?.paint?.coverage) return () => tiles;
  // Cache adjacent two-metre tiles for both wheels, including when
  // straddling a corner. Paint and root patches arrive independently.
  return (x, z) => {
    const i = Math.floor(x / 2), j = Math.floor(z / 2);
    const slot = (i & 1) + 2 * (j & 1), tile = tiles[slot];
    const patch = ground.paint.patch;
    const version = roots?.shared?.uRootGrid?.value.z ? roots.shared.uRoots.value.version : null;
    if (tile && i === tile.i && j === tile.j && patch === tile.patch && version === tile.version) return tile.parts;
    const parts = [];
    tiles[slot] = { i, j, patch, version, parts };
    const cx = 2 * i + 1, cz = 2 * j + 1;
    for (const log of [false, true]) {
      const cell = log ? 5 : 0.75;
      const range = REACH + (log ? 3.1 : 1.25);
      for (let u = Math.floor((cx - range) / cell); u <= Math.floor((cx + range) / cell); u++) {
        for (let v = Math.floor((cz - range) / cell); v <= Math.floor((cz + range) / cell); v++) {
          piece(viewer, u, v, log, cx, cz, parts);
        }
      }
    }
    return parts;
  };
}
