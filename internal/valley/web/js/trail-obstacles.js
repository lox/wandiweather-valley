// Game features in metres from the surveyed start, like the jumps. Place
// them on the straights between berms, clear of road crossings and lips.
// A stone entry on a technical descent starts a short rock garden.
import { chance } from './joinery.js';

const sites = {
  'couch-surfer': { sticks: [164, 354, 599], rocks: [46, 261, 453, 743] },
  flowmingo: {
    sticks: [227, 386, 654, 881, 1032, 1290, 1506, 1679, 1989, 2213, 2372, 2716, 2921, 3095],
    rocks: [120, 320, 515, 792, 949, 1145, 1417, 1584, 1811, 2130, 2278, 2553, 2833, 3006, 3220],
  },
  'flight-school': { sticks: [145, 368], rocks: [24, 240, 447] },
  wiggles: {
    sticks: [32, 177, 228, 331, 346],
    logs: [58, 97, 206, 262, 310, 380],
    rocks: [39, 79, 117, 137, 243, 281, 356, 408],
  },
  'old-english': {
    sticks: [22, 186, 230, 336, 363, 542, 580, 702, 723, 879, 913, 1018, 1048, 1194, 1250, 1358, 1387, 1518, 1564, 1676, 1692],
    logs: [88, 214, 266, 308, 437, 567, 615, 691, 777, 890, 971, 1004, 1117, 1226, 1293, 1334, 1445, 1542, 1598, 1659, 1752],
    rocks: [65, 117, 157, 242, 282, 396, 468, 517, 593, 661, 753, 823, 862, 948, 985, 1096, 1139, 1177, 1272, 1303, 1420, 1456, 1489, 1575, 1635, 1722, 1774, 1798],
  },
  boogaloo: {
    sticks: [21, 143, 188, 298, 325],
    logs: [65, 168, 216, 266, 364],
    rocks: [45, 85, 117, 202, 232, 342, 394, 425],
  },
  'mystic-dh': {
    sticks: [51, 183, 235, 422, 444, 631, 678, 873, 889],
    logs: [109, 214, 290, 402, 496, 656, 789, 850, 938],
    rocks: [94, 124, 156, 271, 366, 482, 517, 607, 716, 823, 909, 984, 1012],
  },
};

function place(trail, { sticks, logs = [], rocks }) {
  const result = [];
  const tech = trail.style === 'Tech' || trail.style === 'Downhill';
  // The contact shape is a round-ended segment. dx,dz go from its
  // centre to the end. Only the exposed part sits above the soil.
  function add(kind, distance, offset, height, radius, span = 0, angle = 0) {
    if (distance < trail.start + 12 || distance > trail.length - 10) return;
    const { x, y, z, heading } = trail.at(distance, offset);
    const dx = span * Math.cos(heading + angle), dz = span * Math.sin(heading + angle);
    result.push({ kind, distance, offset, x, y, z, dx, dz, height, radius });
  }
  function wood(kind, d) {
    const log = kind === 'log';
    const { half } = trail.at(d);
    const side = chance(d) < 0.5 ? -1 : 1;
    const height = log ? 0.103 + 0.078 * trail.rough * chance(d + 0.2) : 0.025 + 0.024 * chance(d + 0.2);
    // One end lies near a verge. Leave a wheel line past the other.
    const end = tech ? -0.13 - 0.16 * chance(d + 0.4) : 0.48;
    const edge = 0.84 + 0.09 * chance(d + 0.6);
    const angle = (chance(d + 0.8) - 0.5) * (log ? 0.78 : 1.06);
    add(kind, d, side * half * (edge + end) / 2, height, height * 0.64,
      half * (edge - end) / (2 * Math.cos(angle)), angle);
  }
  function stone(d, across, height) {
    add('rock', d, trail.at(d).half * across, height, height * (1.18 + 0.32 * chance(d + 0.9)));
  }
  for (const d of sticks) wood('stick', d);
  for (const d of logs) wood('log', d);
  for (const d of rocks) {
    const side = chance(d) < 0.5 ? -1 : 1;
    if (!tech) {
      stone(d, 0.77 * side, 0.042 + 0.027 * chance(d + 0.7));
      continue;
    }
    // A shallow step in the middle. The taller slabs both lie to
    // one side so a rider can pass the whole cluster in a single arc.
    const gap = 1.45 + 0.84 * chance(d + 0.3);
    const slab = s => stone(s, side * (0.38 + 0.23 * chance(s + 0.5)), 0.105 + trail.rough * 0.16 * chance(s + 0.7));
    slab(d);
    stone(d + gap, -side * 0.09 * chance(d + gap + 0.5), 0.07 + trail.rough * 0.095 * chance(d + gap + 0.7));
    if (chance(d + 0.1) >= 0.5) slab(d + 2 * gap);
  }
  return result.sort((a, b) => a.distance - b.distance);
}

const layouts = new WeakMap();

export function trailObstacles(trail, trails) {
  const sitesHere = sites[trail.id];
  if (!sitesHere || !trail.style) return [];
  if (!layouts.has(trail)) layouts.set(trail, { all: place(trail, sitesHere) });
  const layout = layouts.get(trail);
  if (!trails) return layout.all;
  if (layout.trails !== trails) {
    // When trails meet the painted surface blends both cuts. Keep
    // the intersection clear, also when a survey moves a junction.
    layout.trails = trails;
    layout.clear = layout.all.filter(f => {
      const pad = Math.hypot(f.dx, f.dz) + f.radius + 1.6;
      return !trails.some(t => t !== trail && t.samples?.some(p =>
        (f.x - p.x) ** 2 + (f.z - p.z) ** 2 < (pad + p.half) ** 2));
    });
  }
  return layout.clear;
}
