// Find nearby obstacles independently of what the camera can see.
import { forestWood, noise } from './bike-wood.js';
import { chance } from './joinery.js';
import { trailObstacles } from './trail-obstacles.js';

const key = (i, j) => i * 8192 + j;
const cell = x => Math.floor(x / 2);

function add(grid, feature) {
  const { x, z, dx, dz, radius } = feature;
  const pad = radius + 0.42;
  const w = Math.abs(dx) + pad, h = Math.abs(dz) + pad;
  for (let i = cell(x - w); i <= cell(x + w); i++) {
    for (let j = cell(z - h); j <= cell(z + h); j++) {
      const k = key(i, j);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(feature);
    }
  }
}

// The first stone in a pile can be a broken slab. The rest are loose
// gravel under six centimetres in radius, handled by the rolling drag.
export const DENSITY = 9;
export function slab(trail, i, half, roughness, pile) {
  const seed = (i + trail.length) * DENSITY * 5;
  if (pile <= 0.68 - 0.18 * roughness || chance(seed) > 0.16 + 0.3 * roughness + 0.56 * pile) return;
  const radius = 0.066 + (0.055 + 0.18 * roughness) * chance(seed + 1);
  const offset = half + 1.3 * radius;
  const at = trail.at(i + chance(seed + 3), chance(seed + 4) < 0.5 ? offset : -offset);
  return { ...at, radius };
}

export function acrossTrail(line, trail, i, at) {
  const other = line?.(at.x, at.z, at.heading + Math.PI / 2);
  return other && (other.trail !== trail || Math.abs(other.distance - i) > 3);
}

function verges(grid, trail, ground) {
  for (let i = 0; i < trail.length - 1; i++) {
    const pile = chance(Math.floor((i + trail.length) / 3));
    if (pile <= 0.5) continue;
    const { half, roughness } = trail.at(i);
    const at = slab(trail, i, half, roughness, pile);
    // The cut extends half a metre beyond the visible dirt at full
    // weight. Reject other tracks and roads, never the cut itself.
    if (!at || acrossTrail(ground?.line, trail, i, at) || ground?.seal(at.x, at.z)) continue;
    const { x, z, radius } = at;
    // Match the vertical squash and burial in Trailside's stone shader.
    const seed = noise(centimetres(x), centimetres(z));
    const height = radius * (0.87 * (0.45 + 0.4 * (seed * 13 % 1)) - 0.07);
    add(grid, { kind: 'rock', x, z, dx: 0, dz: 0, radius, height });
  }
}

const centimetres = x => Math.trunc(Math.fround(Math.fround(x) * 100));

// Only index a 256 m tile when riding into it. These stones have absolute
// elevations so the same cobble under a bridge cannot lift the deck.
function cobbles(grid, tiles, x, z) {
  for (const t of tiles) {
    if (Math.abs(x - t.x) > 140 || Math.abs(z - t.z) > 140) continue;
    tiles.delete(t);
    const { stones } = t;
    for (let i = 0; i < stones.length; i += 6) {
      const radius = stones[i + 3];
      if (radius < 0.05) continue;
      const top = stones[i + 1] + radius * (0.6 + 0.2 * (Math.fround(stones[i + 5] * 7) % 1));
      add(grid, { kind: 'rock', x: stones[i], z: stones[i + 2], dx: 0, dz: 0, radius, top });
    }
  }
}

const trailFields = new WeakMap();

export function bikeObstacles(viewer, selected, ground) {
  const cache = selected ?? viewer;
  const cached = trailFields.get(cache);
  if (cached && cached.trails === viewer.trails) return cached.near;
  const grid = new Map();
  for (const t of selected ? [selected] : viewer.trails ?? []) {
    for (const f of trailObstacles(t, viewer.trails)) add(grid, f);
    if (t.style) verges(grid, t, ground);
  }
  const tiles = new Set(selected ? [] : viewer.stones?.tiles);
  const wood = selected ? null : forestWood(viewer);
  const empty = [];
  let lastX = Infinity, lastZ = Infinity;
  function near(x, z) {
    if (tiles.size && (Math.abs(lastX - x) > 8 || Math.abs(lastZ - z) > 8)) {
      cobbles(grid, tiles, x, z);
      lastX = x;
      lastZ = z;
    }
    const local = grid.get(key(cell(x), cell(z)));
    const fallen = wood?.(x, z);
    if (!local) return fallen ?? empty;
    return fallen?.length ? local.concat(fallen) : local;
  }
  trailFields.set(cache, { trails: viewer.trails, near });
  return near;
}
