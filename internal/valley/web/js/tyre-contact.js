// The rim rolls in a vertical plane. The rounded tread reaches just
// 30 mm to either side of it, even on a 29-inch wheel.
import { clamp, smoothstep } from './maths.js';

export const WHEELBASE = 1.26, RADIUS = 0.37;
const TREAD = 0.03;

function tyre(near, x, z, y, sin, cos, clearance, travel) {
  let contact = null;
  for (const piece of near(x, z)) {
    const { dx, dz, radius } = piece;
    const h = (piece.height ?? piece.top - y) - clearance;
    if (h <= 0) continue;
    const u = piece.x - x, v = piece.z - z;
    const width = radius + TREAD;
    let along = u * sin - v * cos, across = u * cos + v * sin;
    if (dx || dz) {
      // Nearest point on a finite branch in the wheel's footprint.
      // A diagonal log meets the tread earlier at the leading edge.
      const a = dx * sin - dz * cos, b = dx * cos + dz * sin;
      const weight = (radius + RADIUS) / width;
      const t = clamp(-(a * along + b * across * weight) / (a * a + b * b * weight), -1, 1);
      along += a * t;
      across += b * t;
    }
    if (Math.abs(across) >= width || Math.abs(along) >= radius + RADIUS) continue;
    // At high speed the whole crown of a twig can fit between two
    // simulation ticks. Use the closest point swept since the last tick.
    if (h < 0.05 && along < 0 && travel > 0.1) along = Math.min(0, along + travel);
    // Roll the tyre over the exposed arc. A glancing brush of the
    // shoulder climbs only the part of the stone under the rubber.
    const reach = RADIUS - TREAD + Math.sqrt(width * width - across * across);
    const rise = h - radius - RADIUS + Math.sqrt(Math.max(0, reach * reach - along * along));
    if (rise <= (contact?.rise ?? 0)) continue;
    const square = dx || dz ? Math.abs(dx * cos + dz * sin) / Math.hypot(dx, dz) : 1;
    contact = { rise, height: h + reach - RADIUS - radius, square, kind: piece.kind, id: piece.id ?? piece };
  }
  return contact;
}

// Keep the grade of the trail separate from short wheel displacements.
// A log does work on the springs, but it isn't a takeoff or a new hill.
export function tyreContact(p, ground, travel = 0) {
  if (!p.obstacles) return null;
  const angle = p.heading + p.yawSlip;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const half = WHEELBASE / 2, run = half * Math.cos(ground.pitch), up = half * Math.sin(ground.pitch);
  const lift = WHEELBASE * Math.sin(p.wheelie);
  const nose = run - WHEELBASE * (1 - Math.cos(p.wheelie));
  const front = tyre(p.obstacles, p.x + nose * sin, p.z - nose * cos, ground.y + up, sin, cos, lift, travel);
  const rear = tyre(p.obstacles, p.x - run * sin, p.z + run * cos, ground.y - up, sin, cos, 0, travel);
  if (!front && !rear) return null;
  const a = front?.rise ?? 0, b = rear?.rise ?? 0;
  return {
    front, rear, grade: ground.pitch, lift: (a + b) / 2,
    pitch: Math.atan2(2 * up + a - b, 2 * run),
  };
}

// A wet log can break traction even at modest steering or brake loads.
// Let the other contact patch keep its share of the grip.
export function obstacleGrip(tread, wet) {
  if (!tread) return 1;
  const loss = tyre => {
    if (!tyre) return 0;
    const slippery = tyre.kind === 'rock' ? 0.04 + 0.28 * wet : 0.12 + 0.55 * wet;
    return slippery * smoothstep(0, 0.07, tyre.rise);
  };
  return 1 - 0.55 * loss(tread.front) - 0.45 * loss(tread.rear);
}

// Pay for each centimetre climbed once, even when the same log is
// represented by several overlapping rings. The tyre and rider absorb
// more energy on a square rock than on a yielding branch.
export function crossObstacle(p, previous, contact, rear) {
  if (!contact) return;
  const { kind, id, rise, height } = contact;
  const climb = rise - (previous?.rise ?? 0);
  if (climb <= 0) return;
  const hard = kind === 'stick' ? 0.32 : kind === 'rock' ? 1.16 : 1;
  const speed = p.speed;
  const weight = rear ? 0.52 + 0.26 * smoothstep(0, 0.1, p.wheelie) : 0.48 + 0.17 * p.brake;
  const work = 9.81 + hard * 0.56 * speed * speed;
  p.speed *= Math.exp(-weight * climb * hard * work / (speed * speed + 1.2));
  if (previous?.id !== id && speed > 0.4) {
    const power = clamp(Math.sqrt(hard * height / 0.17) * smoothstep(0, 10, speed));
    // Two tyres per tick, up to 16 ticks across the 32 ms mixer
    // interval and one 100 ms frame. Bound the backlog on mute.
    if (p.strikes.length === 32) p.strikes.shift();
    p.strikes.push({ kind, power, rear, tick: p.ticks });
  }
}
