// Measure the rider against the chosen course, without moving the bike.
import { clamp, lerp } from './maths.js';

// At 120 Hz even a fast inside line moves only a fraction of a metre.
// Search locally so a neighbouring leg of a switchback can't steal the run.
const REACH = 3;

function progress({ samples, step, start }, distance, x, z) {
  const first = Math.max(0, Math.floor((distance - REACH) / step));
  const end = Math.min(samples.length - 1, Math.ceil((distance + REACH) / step));
  let best = Infinity, along, half;
  for (let i = first; i < end; i++) {
    const a = samples[i], b = samples[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
    const d = (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2;
    if (d >= best) continue;
    best = d;
    along = (i + t) * step;
    half = lerp(a.half, b.half, t);
  }
  // Allow a wheel to run wide onto the shoulder.
  return best <= (half + 1.5) ** 2 ? Math.max(start, along) : null;
}

export class TimeTrial {
  constructor(trail) {
    this.trail = trail;
    this.elapsed = 0;
    this.since = null;
    this.reset(trail.start);
  }

  // Inputs, dialogs and animation frames share the page's monotonic clock.
  // Bank the active part of a frame even if no frame runs while paused.
  setRunning(running, now) {
    if (running) this.since ??= now;
    else if (this.since != null) {
      this.elapsed += this.interval(now);
      this.since = null;
    }
  }

  interval(now) {
    if (this.since == null) return 0;
    const from = this.since;
    this.since = Math.max(from, now);
    return (this.since - from) / 1000;
  }

  reset(distance, point = this.trail.at(distance)) {
    this.distance = distance;
    this.finished = false;
    this.offCourse = false;
    this.x = point.x;
    this.z = point.z;
  }

  update({ x, z }) {
    const { trail, distance } = this;
    // On a bend the nearest point can be the endpoint before the bike
    // crosses the gate. Only a crossing between the posts ends the run.
    if (this.finished) return false;
    const previousX = this.x, previousZ = this.z;
    this.x = x;
    this.z = z;
    const at = progress(trail, distance, x, z);
    this.offCourse = at == null;
    if (this.offCourse) return false;

    if (at >= trail.length - REACH) {
      // Trailside sets the finish posts 38 cm outside the dirt. Test the
      // point where the bike crossed the line, even on a diagonal finish.
      const gate = trail.samples.at(-1);
      const sin = Math.sin(gate.heading), cos = Math.cos(gate.heading);
      const past = (x - gate.x) * sin - (z - gate.z) * cos;
      if (past >= -1e-9) {
        const before = (previousX - gate.x) * sin - (previousZ - gate.z) * cos;
        if (before < -1e-9) {
          const t = -before / (past - before);
          const offset = (lerp(previousX, x, t) - gate.x) * cos + (lerp(previousZ, z, t) - gate.z) * sin;
          if (Math.abs(offset) <= gate.half + 0.38) {
            this.distance = trail.length;
            this.finished = true;
            return true;
          }
        }
        this.offCourse = true;
        return false;
      }
    }
    this.distance = at;
    return false;
  }
}
