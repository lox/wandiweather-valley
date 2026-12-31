// Free riding shares the walker's ground patch. The tyres can still reach
// a jump before that patch comes back, especially in the chase camera.
import { bikeObstacles } from './bike-obstacles.js';
import { clamp, lerp, smoothstep } from './maths.js';
import { nearLine, worldLine } from './ribbons.js';
import { berm } from './singletrack.js';

const grids = new WeakMap();
const cell = x => Math.floor(x / 8);
const key = (i, j) => i * 4096 + j;

// The height patch carries the cut, but not the road material. Send
// just the sealed centrelines from the worker, with decks distinguished
// so a rider under a bridge still feels the surface below.
export function sealedRoads({ roads, bridges, surfaces }) {
  const lines = ways => ways.filter(r => surfaces[r.s] === 'asphalt' || surfaces[r.s] === 'concrete')
    .map(r => [worldLine(r.p), r.w / 20]);
  return { roads: lines(roads), bridges: lines(bridges) };
}

// Keep one index per valley, independent of the rider and the chosen run.
function index({ trails = [], decks = [], sealed }) {
  const grid = new Map();
  const add = (ax, az, bx, bz, pad, span, deck) => {
    for (let i = cell(Math.min(ax, bx) - pad); i <= cell(Math.max(ax, bx) + pad); i++) {
      for (let j = cell(Math.min(az, bz) - pad); j <= cell(Math.max(az, bz) + pad); j++) {
        const k = key(i, j);
        if (!grid.has(k)) grid.set(k, { spans: [] });
        if (span) grid.get(k).spans.push(span);
        else (grid.get(k).deck ??= []).push(deck);
      }
    }
  };
  for (let i = 0; i < decks.length; i += 7) {
    const x = decks[i], z = decks[i + 2], dx = decks[i + 3] - x, dz = decks[i + 5] - z;
    const length = Math.hypot(dx, dz);
    if (!length) continue;
    add(x, z, x + dx, z + dz, decks[i + 6] + 0.6, null, {
      x, z, y: decks[i + 1], dx: dx / length, dz: dz / length, length, half: decks[i + 6],
      slope: (decks[i + 4] - decks[i + 1]) / length,
    });
  }
  for (const trail of trails) {
    const { samples } = trail;
    const span = (a, b, i, end = 0) => {
      add(a.x, a.z, b.x, b.z, Math.max(a.half, b.half) + 2, {
        trail, i, a, b, end,
        ax: Math.sin(a.heading), az: -Math.cos(a.heading),
        bx: Math.sin(b.heading), bz: -Math.cos(b.heading),
      });
    };
    // Continue the slope under the axle beyond each gate. The survey
    // and the coarse hillside can differ by nearly a metre here.
    const beyond = (p, q, sign) => {
      const slope = (p.y - q.y) / Math.hypot(p.x - q.x, p.z - q.z);
      const x = p.x + sign * 4 * Math.sin(p.heading);
      const z = p.z - sign * 4 * Math.cos(p.heading);
      return { ...p, x, z, y: p.y + 4 * slope };
    };
    const last = samples.length - 1;
    span(beyond(samples[0], samples[1], -1), samples[0], -1, -1);
    for (let i = 0; i < last; i++) span(samples[i], samples[i + 1], i);
    span(samples[last], beyond(samples[last], samples[last - 1], 1), last, 1);
  }
  return { grid, roads: nearLine(sealed?.roads ?? [], 0.35), bridges: nearLine(sealed?.bridges ?? [], 0.35) };
}

// Invert Trail.at. Its smoothed heading can differ from the bearing
// between points, especially on the inside of a switchback. First find
// the two cross-sections bracketing the wheel, then solve for the one
// passing through it. The painted triangles can fold over at the apex.
function section({ a, b, ax, az, bx, bz }, x, z, out) {
  const start = (x - a.x) * ax + (z - a.z) * az;
  if (start < -1e-9) return false;
  const end = (x - b.x) * bx + (z - b.z) * bz;
  if (end > 1e-9 || start <= end) return false;
  const t = start / (start - end);
  const dx = x - lerp(a.x, b.x, t), dz = z - lerp(a.z, b.z, t);
  const heading = lerp(a.heading, b.heading, t);
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const offset = dx * cos + dz * sin;
  // One Newton step accounts for the shorter arc on the inside line.
  const arc = (b.x - a.x) * sin - (b.z - a.z) * cos - offset * (b.heading - a.heading);
  if (arc <= 0) return false;
  out.t = clamp(t + (dx * sin - dz * cos) / arc);
  out.heading = lerp(a.heading, b.heading, out.t);
  out.offset = (x - lerp(a.x, b.x, out.t)) * Math.cos(out.heading) + (z - lerp(a.z, b.z, out.t)) * Math.sin(out.heading);
  out.half = lerp(a.half, b.half, out.t);
  out.edge = Math.abs(out.offset) - out.half;
  return out.edge < 2;
}

function onTrail(tile, x, z, selected, out) {
  if (!tile) return false;
  let chosen;
  for (const span of tile.spans) {
    if (!section(span, x, z, out)) continue;
    const { trail, a, b, end } = span;
    const { t, offset, half } = out;
    // Taper the contact surface past the gates just like a shoulder.
    const past = end < 0 ? 1 - t : t;
    if (end && (past < 1e-9 || past >= 1)) continue;
    const edge = end ? Math.max(out.edge, lerp(-0.5, 2, past)) : out.edge;
    if (selected && chosen === selected && out.nearest <= 0) continue;
    const y = lerp(a.y, b.y, t) + berm(lerp(a.bank, b.bank, t), offset, half);
    const rough = lerp(a.roughness, b.roughness, t);
    // Blend the crossing in paint order. A hard switch between two
    // berms can throw the wheels into the air on a level approach.
    if (chosen && trail !== selected) {
      const w = smoothstep(2, 0.5, edge);
      // On one run there can also be two opposite legs at different
      // heights. Form a bank in the half metre between the dirt edges.
      const blend = chosen === trail ? smoothstep(-0.5, 0.5, out.nearest - edge)
        : w / (w + (1 - w) * smoothstep(2, 0.5, out.nearest));
      out.y = lerp(out.y, y, blend);
      out.rough = lerp(out.rough, rough, blend);
      out.nearest = Math.min(out.nearest, edge);
    } else {
      out.y = y;
      out.rough = rough;
      out.nearest = edge;
    }
    out.extended = end;
    chosen = trail;
  }
  return Boolean(chosen);
}

export function bikeGround(explorer, selected, mountFeet = Infinity) {
  const { viewer } = explorer;
  const { dem, ground: { paint }, meadow } = viewer;
  if (!grids.has(viewer)) grids.set(viewer, index(viewer));
  const { grid, roads, bridges } = grids.get(viewer), hit = {};
  const terrain = (x, z) => dem.at(x, z) + paint.lift(x, z);
  function deck(tile, x, z) {
    const limit = (explorer.rider?.y ?? mountFeet) + 0.9;
    let top = -Infinity;
    for (const s of tile.deck) {
      const dx = x - s.x, dz = z - s.z;
      const along = dx * s.dx + dz * s.dz;
      if (along < -0.4 || along > s.length + 0.4 || Math.abs(dx * s.dz - dz * s.dx) >= s.half + 0.2) continue;
      // Carry the grade through the overlap. A flat extension at each
      // end would make the uphill tyre climb a step every two metres.
      const y = s.y + along * s.slope;
      if (y < limit && y > top) top = y;
    }
    return top > -Infinity && top > terrain(x, z) ? top : null;
  }
  function ground(x, z) {
    const tile = grid.get(key(cell(x), cell(z)));
    if (tile?.deck) {
      const crossing = deck(tile, x, z);
      if (crossing != null) return crossing;
    }
    if (!onTrail(tile, x, z, selected, hit)) return terrain(x, z);
    if (hit.nearest <= 0.5) return hit.y;
    const fade = smoothstep(0.5, 2, hit.nearest);
    if (hit.extended) return lerp(hit.y, terrain(x, z), fade);
    const base = dem.at(x, z);
    const shoulder = lerp(hit.y, base, fade);
    const lift = paint.shape?.(x, z, 0);
    // The cached surface already includes the shoulder blend. Ease out
    // any difference from the analytic berm over the first half metre.
    return lift == null ? shoulder : lerp(shoulder, base + lift, smoothstep(0.5, 1, hit.nearest));
  }
  ground.seal = (x, z) => {
    const tile = grid.get(key(cell(x), cell(z)));
    const above = tile?.deck && deck(tile, x, z) != null;
    const road = above ? bridges(x, z) : roads(x, z);
    if (!road) return 0;
    if (!above && onTrail(tile, x, z, selected, hit) && hit.nearest < 0.5) return 0;
    return smoothstep(0.35, -0.35, road.d - road.half);
  };
  ground.roughness = (x, z) => {
    const tile = grid.get(key(cell(x), cell(z)));
    if (tile?.deck && deck(tile, x, z) != null) return 0.12;
    const rough = meadow?.wooded?.(x, z, 0, 0) ? 0.86 : 0.55;
    if (onTrail(tile, x, z, selected, hit)) return lerp(hit.rough, rough, smoothstep(-0.35, 0.55, hit.nearest));
    // The shape patch has weight but no road material. Negative paint
    // identifies a cut creek bank, which is rougher than the road verge.
    const weight = paint.shape?.(x, z, 3) ?? 0;
    return weight ? lerp(rough, paint.shape(x, z, 1) < 0 ? 0.96 : 0.18, weight) : rough;
  };
  ground.line = (x, z, heading) => {
    const tile = grid.get(key(cell(x), cell(z)));
    if (!tile || (tile.deck && deck(tile, x, z) != null)) return null;
    let best = -Infinity, nearest = -Infinity, line = null;
    for (const span of tile.spans) {
      if (span.end || !section(span, x, z, hit) || hit.edge > 0.6) continue;
      const { trail, a, b, i } = span;
      const { t, half, offset } = hit;
      // Between parallel legs of the same run choose the nearer one.
      // At a crossing prefer the strip we're travelling along, even
      // if the other centreline happens to pass under the tyres.
      const delta = hit.heading - heading, dot = Math.cos(delta);
      const rank = Math.abs(dot) - 0.03 * Math.abs(offset) / half;
      const local = Math.abs(dot) - 0.2 * Math.abs(offset);
      if (line?.trail === trail ? local <= nearest : rank <= best) continue;
      best = rank;
      nearest = local;
      const direction = dot < 0 ? -1 : 1;
      line = {
        trail, distance: (i + t) * trail.step, direction, half, offset: direction * offset,
        heading: heading + Math.atan2(direction * Math.sin(delta), Math.abs(dot)),
        curvature: direction * lerp(a.curvature, b.curvature, t),
        bank: direction * lerp(a.bank, b.bank, t),
      };
    }
    return line;
  };
  ground.obstacles = bikeObstacles(viewer, selected, ground);
  return ground;
}
