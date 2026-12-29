// Load only the geometry needed by the worker. Plan coordinates are metres
// east and south in the valley frame, with positive offsets on the left.
import { alignment, centreline } from './alignment.js';
import { brightStreets, replacesBright } from './bright.js';
import { replacesVillage } from './village.js';
import { replacesSouth } from './south.js';
import { replacesAvenue } from './avenue.js';
import { canopy, boundaries, bands } from './layout.js';
import { adjustRoads } from './cutting.js';
import { narrowTaylors } from './south-panels.js';
import { orientOrchards } from './nets.js';

// Along Cobden the pedestrian path passes behind the trunks. Reset only
// this stretch, retaining both joins and the original vertical profile.
function cobdenPath(features, bright) {
  const path = features.roads.find(({ p, w }) => w === 15 && p[0] === -15964 && p[1] === 55074);
  if (!path || path.p.length < 46) throw Error('Check Cobden footpath alignment');
  const { p } = path;
  let x = p[0], y = p[1];
  for (let i = 1; i <= 21; i++) {
    const [east, south] = bright.at(285 + 9 * i, 8.1);
    const dx = Math.round(east * 10) - x, dy = Math.round(-south * 10) - y;
    p[2 * i + 2] += p[2 * i] - dx;
    p[2 * i + 3] += p[2 * i + 1] - dy;
    p[2 * i] = dx;
    p[2 * i + 1] = dy;
    x += dx;
    y += dy;
  }
}

export function buildRoadside(features) {
  adjustRoads(features);
  narrowTaylors(features);
  orientOrchards(features);
  const line = alignment(centreline(features)),
    bright = brightStreets(features);
  cobdenPath(features, bright);
  const plants = canopy.map(([x, z, h, k, r]) => [x / 10, z / 10, h / 10, k, r]);
  const runs = boundaries.map(([style, ...ends]) => {
    const points = [];
    for (let i = 0; i < ends.length; i += 2) points.push([ends[i] / 10, ends[i + 1] / 10]);
    // The three rails at the pub stand in the gravel. Leave the opening
    // between the old shade trees and the drive clear.
    const forecourt = style === 'rail' && ((ends[0] === 2858 && ends[1] === -2108) || (ends[0] === 2652 && ends[1] === -1788));
    if (forecourt && ends[0] === 2652) points.shift();
    return { style, points, forecourt };
  });
  const interval = (side, s) => bands[side].find(([a, b]) => s * 10 >= a && s * 10 < b);
  function replaces(x, z) {
    if (z < -4046 && replacesBright(bright.streets, x, z)) return true;
    if (Math.abs(x) > 365 || z < -4075 || z > 1580) return false;
    // Project once. The deepest openings are across the windbreak and
    // fields south of the village, where the original crowns reach 35 m.
    const q = line.project(x, z, z < -250 ? 23 : 35);
    if (!q || q.s <= 0 || q.s >= line.length) return false;
    const opening = q.s < 1780 ? replacesAvenue : q.s < 4050 ? replacesVillage : replacesSouth;
    if (opening(q.s, q.d)) return true;
    // Open sightlines immediately around the bridge markers. Keep the
    // canopy higher up each bank and the explicit plantings along the rails.
    if (((q.s > 4550 && q.s < 4610) || (q.s > 5640 && q.s < 5704)) && Math.abs(q.d) < 10) return true;
    return Math.abs(q.d) < (interval(q.d < 0 ? 1 : 0, q.s)?.[2] ?? 0);
  }
  // One row per two metres. The first two channels hold centre and normal,
  // the others the cover on each side. Streets are mown up to their kerbs.
  const profile = new Float32Array(4096 * 4);
  function section({ x, z, u, v }, end, style) {
    if (Math.abs(v) < 0.04) return;
    for (let i = Math.ceil((Math.min(z, end) + 6144) / 2); i < (Math.max(z, end) + 6144) / 2; i++) {
      const t = (i * 2 - 6144 - z) / v;
      profile.set([x + t * u, v, ...style(t)], 4 * i);
    }
  }
  for (const a of bright.streets) section(a, a.z + a.len * a.v, () => [1, 1]);
  for (const a of line.seg) {
    section(a, a.bz, (t) => {
      const s = a.start + t;
      const mown = s >= 4313 && s < 4378; // left shoulder around the hayfield turnout
      return [mown ? 1 : (interval(0, s)?.[3] ?? 0), interval(1, s)?.[3] ?? 0];
    });
  }
  return { plants, runs, line, bright, replaces, profile };
}
