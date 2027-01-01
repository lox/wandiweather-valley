// Free rides and races integrate the bike's heading in world space. On a guided
// descent the rider countersteers towards a chosen line on the trail.
// Both share the tyre forces, suspension, drivetrain and airborne motion.
import { bikeObstacles } from './bike-obstacles.js';
import { clamp, lerp, smoothstep } from './maths.js';
import { RADIUS, WHEELBASE, crossObstacle, obstacleGrip, tyreContact } from './tyre-contact.js';

const G = 9.81, MASS = 91;
export const DT = 1 / 120;
const ease = rate => 1 - Math.exp(-rate * DT);
const grip = (rough, wet) => 0.92 - 0.23 * rough - wet * (0.31 + 0.09 * rough);

// The freehub and the rear wheel slow together when the brake bites.
export function rearSpeed(p) {
  return p.speed * (1 - p.skid * Math.max(p.brake, Math.abs(p.dab ?? 0)));
}

// Target entry speed from curvature, cross slope and available grip.
// The sign of both bank and curvature reverses on the climb back up.
export function bendSpeed(p, wet) {
  const lateral = G * (0.72 * grip(p.roughness, wet) + p.bank * Math.sign(p.curvature));
  return Math.max(3.2, Math.sqrt(Math.max(2, lateral) / Math.max(0.001, Math.abs(p.curvature))));
}

// The axle heights give the grade along the frame. Subtract the part
// across the bank before applying gravity along a sliding bike's path.
function travelSlope(pitch, bank, slip) {
  if (!slip) return pitch;
  return Math.atan2(Math.tan(pitch) + bank * Math.sin(slip), Math.cos(slip));
}

// Average a short stretch of pavement along the rolling direction.
// Symmetric samples preserve the grade. Leave drops and kerbs intact.
function wheelHeight(ground, x, z, dx, dz, seal) {
  const y = ground(x, z);
  if (!seal) return y;
  const mid = 0.5 * (ground(x + dx, z + dz) + ground(x - dx, z - dz));
  return lerp(y, mid, 0.5 * seal * smoothstep(0.06, 0.03, Math.abs(mid - y)));
}

// The rider looks through a bend and settles a small steering error on
// release. Ask for lateral force, never change position or bearing here.
// Taper out for a crossing, deliberate exit or foot pivot.
function carve(p, speed, pressure) {
  const support = Math.max(0, p.bank * Math.sign(p.line));
  const request = p.line * Math.min(8.25 + 8 * support + 2 * pressure, (1.5 + 0.9 * pressure) * speed);
  if (p.race || speed < 2 || p.airborne) return request;
  const path = p.ground.line?.(p.x, p.z, p.heading);
  if (!path) return request;
  const error = path.heading - p.heading;
  const weight = smoothstep(2, 5, speed) * smoothstep(0.65, 0.22, Math.abs(error))
    * smoothstep(path.half + 0.25, path.half * 0.72, Math.abs(path.offset)) * (1 - pressure);
  const turn = clamp(speed * speed * path.curvature, -14, 14);
  const lateral = speed * Math.sin(error);
  const settle = 3.6 * lateral - 2.5 * path.offset;
  return request + weight * (0.48 * turn + clamp(settle, -6, 6));
}

// Work backwards from each bend, allowing for the height lost on the
// approach. The two envelopes let the rider adapt as the ground dries.
// Assist still has to pedal and brake, never sets the bike's speed.
function pace(trail, wet) {
  const { samples, step } = trail;
  const v = new Float32Array(samples.length);
  for (let i = samples.length - 1; i >= 0; i--) {
    const p = samples[i], next = samples[i + 1];
    const friction = G * grip(p.roughness, wet);
    // Leave room for a wheel to skip over rock gardens on the steeper runs.
    const straight = 17.5 - 4 * wet - 2 * trail.rough - 4 * p.roughness;
    const approach = next ? Math.sqrt(Math.max(9, v[i + 1] ** 2 + 2 * (0.58 * friction * step + G * (next.y - p.y)))) : 4;
    v[i] = Math.min(straight, bendSpeed(p, wet), approach);
  }
  return v;
}

// Wheel displacement compresses the spring before the sprung mass can
// follow. Rebound is slower than compression. Don't store velocity at
// the travel stops or a big impact will pin the bike down on the exit.
function suspend(p, end, rate, target, bump = 0, obstacle = 0) {
  p[end] = clamp(p[end] + clamp(bump, -0.035, 0.035) + obstacle, 0, 0.16);
  const frequency = target > p[end] ? 30 : 20;
  p[rate] += ((target - p[end]) * frequency ** 2 - 1.6 * frequency * p[rate]) * DT;
  p[end] = clamp(p[end] + p[rate] * DT, 0, 0.16);
  if (p[end] === 0 || p[end] === 0.16) p[rate] = 0;
}

export class Rider {
  constructor(trail, assist = true, origin) {
    // Only Follow trail constrains the bike to the ribbon. A race observes
    // where the player went after each physics step, including falls.
    this.trail = trail;
    this.race = origin?.race;
    this.course = this.race?.trail ?? trail;
    this.assist = Boolean(trail && assist);
    this.ground = origin?.ground;
    this.obstacles = this.ground?.obstacles ?? (trail ? bikeObstacles({}, trail) : null);
    if (trail) {
      this.dry = pace(trail, 0);
      this.wet = pace(trail, 1);
    } else {
      const { x, z, heading, bump } = origin;
      Object.assign(this, { x, z, heading, bump });
    }
    this.ticks = this.pending = this.topSpeed = this.bestAir = this.crashes = this.retry = 0;
    this.started = this.finished = this.paused = false;
    this.crank = this.wheel = this.rearWheel = 0;
    this.sprint = 1;
    this.mount(trail?.start ?? 0);
  }

  get time() { return this.timed ? this.race.elapsed : this.ticks * DT; }
  get timed() { return Boolean(this.race && !this.practice); }

  rejoin() {
    // Rewind the missed approach, never the race clock or the odometer.
    const distance = Math.max(this.course.start, this.race.distance - 7);
    const { x, z, heading } = this.course.at(distance);
    this.x = x;
    this.z = z;
    this.heading = heading;
    this.race.reset(distance, this);
    this.mount(this.distance);
    this.retry++;
  }

  mount(distance) {
    this.distance = distance;
    this.speed = this.offset = this.sideSpeed = this.steer = this.lean = this.line = 0;
    this.vy = this.impact = this.skid = this.airTime = this.height = 0;
    this.brake = this.pedal = this.tuck = this.charge = 0;
    this.bank = this.dab = this.yawSlip = 0;
    this.fall = null;
    this.recovery = this.frontSlip = this.pendingHit = 0;
    this.stand = this.setback = 0;
    this.wheelie = this.liftRate = this.frontImpact = this.frontSpeed = 0;
    this.backing = this.reverse = 0;
    this.brakeHeld = false;
    this.pushing = this.blocked = false;
    this.walk = this.stride = this.remount = 0;
    this.fork = this.shock = 0.04;
    this.forkRate = this.shockRate = 0;
    this.airborne = this.dropping = false;
    this.tread = null;
    this.strikes = [];
    this.load = 1;
    this.seal = 0;
    if (this.trail) {
      const p = this.trail.at(distance);
      this.x = p.x;
      this.z = p.z;
      this.heading = p.heading;
      this.roughness = p.roughness;
    } else {
      this.seal = this.ground.seal?.(this.x, this.z) ?? 0;
      this.roughness = (1 - this.seal) * this.ground.roughness(this.x, this.z);
    }
    this.support(this.contact());
  }

  dropIn(entry) {
    const { y, speed, vy, airborne } = entry;
    // A low hover is a standing start. Even the last few centimetres
    // of an existing jump still need to count towards the landing.
    if (!airborne && y <= this.y + 0.25) return;
    this.started = this.airborne = true;
    this.height = Math.max(0, y - (this.y - (this.tread?.lift ?? 0)));
    this.y = y;
    this.speed = this.topSpeed = speed;
    this.vy = vy;
    this.tread = null;
    if (airborne) {
      // Free ride here keeps the flight, including any pending impact.
      // On a guided line, heading already includes lateral motion.
      for (const key of [
        'dropping', 'airTime', 'pending', 'pendingHit', 'pitch', 'yawSlip', 'lean', 'tuck',
        'wheel', 'rearWheel', 'crank', 'fork', 'forkRate', 'shock', 'shockRate', 'load',
      ]) this[key] = entry[key];
    } else {
      this.dropping = true;
      this.pitch = this.fork = this.shock = this.load = 0;
    }
  }

  support(ground, tread = tyreContact(this, ground)) {
    this.tread = tread;
    this.y = ground.y + (tread?.lift ?? 0);
    this.pitch = tread?.pitch ?? ground.pitch;
  }

  // Front and rear ride different parts of a roller. On a cross-slope
  // the two wheels are also on different lines while carving a turn.
  contact(travel = 0) {
    const { trail, distance, offset, heading } = this;
    const angle = (trail ? heading - trail.at(distance).heading : heading) + this.yawSlip;
    const pitch = this.tread?.grade ?? this.pitch ?? 0;
    const reach = WHEELBASE / 2 * Math.cos(pitch);
    const dz = reach * Math.cos(angle);
    const dx = reach * Math.sin(angle);
    let front = trail ? trail.at(distance + dz, offset + dx).y
      : wheelHeight(this.ground, this.x + dx, this.z - dz, dx / 3, -dz / 3, this.seal);
    const back = trail ? trail.at(distance - dz, offset - dx).y
      : wheelHeight(this.ground, this.x - dx, this.z + dz, dx / 3, -dz / 3, this.seal);
    if (this.wheelie && !this.airborne) {
      // Follow the rear tyre's change in grade over roughly a wheelbase.
      // A trailing probe would hit the same root again after it passed.
      const previous = this.y - (this.tread?.lift ?? 0) - WHEELBASE / 2 * Math.sin(pitch);
      const grade = Math.tan(pitch);
      const tangent = grade + (back - previous - travel * grade) / 1.45;
      const rise = WHEELBASE * Math.sin(this.wheelie);
      front = Math.max(front - rise, lerp(front, back + 2 * reach * tangent, smoothstep(0, 0.18, rise)));
    }
    return { y: (front + back) / 2, pitch: Math.atan2(front - back, 2 * Math.hypot(dz, dx)) };
  }

  // The cross slope supplies a lateral acceleration even off the trail.
  // Sample a metre across the tyres, in the current frame of the bike.
  terrain() {
    const { x, z, heading, ground } = this;
    const dx = 0.5 * Math.cos(heading), dz = 0.5 * Math.sin(heading);
    const bank = clamp(ground(x - dx, z - dz) - ground(x + dx, z + dz), -0.8, 0.8);
    const seal = ground.seal?.(x, z) ?? 0;
    return { bank, curvature: 0, seal, roughness: (1 - seal) * ground.roughness(x, z) };
  }

  roll(metres) {
    const x = this.x + Math.sin(this.heading) * metres;
    const z = this.z - Math.cos(this.heading) * metres;
    const next = { x, y: this.y + 1, z };
    this.bump?.(next);
    const dx = next.x - x, dz = next.z - z;
    const depth = Math.hypot(dx, dz);
    let hit = 0;
    if (depth > 1e-8 && metres > 0) {
      // Only the velocity into a wall or trunk contributes to the hit.
      const normal = (dz * Math.cos(this.heading) - dx * Math.sin(this.heading)) / depth;
      if (normal > 0.58) {
        hit = normal * this.speed;
        this.speed = 0;
      } else if (normal > 0) {
        const side = dx * Math.cos(this.heading) + dz * Math.sin(this.heading);
        this.heading += Math.sign(side) * Math.asin(normal);
        this.speed *= Math.sqrt(1 - normal * normal) * (1 - 0.28 * normal);
        this.impact = Math.max(this.impact, this.speed * normal * 0.42);
      }
    }
    this.distance += Math.hypot(next.x - this.x, next.z - this.z);
    this.x = next.x;
    this.z = next.z;
    return hit;
  }

  // Keep the bike planted while the rider is off the pedals. Both ends
  // of the wheelbase still follow the terrain, even when turning in place.
  settle() {
    this.wheelie = this.liftRate = this.frontImpact = 0;
    this.support(this.contact());
    this.vy = this.height = this.charge = this.pedal = this.skid = this.frontSlip = 0;
    this.load = 0.2;
    this.stand *= 1 - ease(14);
    this.setback *= 1 - ease(14);
    this.lean *= 1 - ease(14);
    this.yawSlip *= 1 - ease(14);
    this.tuck *= 1 - ease(12);
    this.dab *= 1 - ease(15);
    this.impact *= 1 - ease(12);
    this.brake *= 1 - ease(15);
    const sag = 0.04 * lerp(this.load, 1, this.fall ? smoothstep(0.45, 0, this.recovery) : 1 - this.walk - 0.55 * this.backing);
    suspend(this, 'fork', 'forkRate', sag);
    suspend(this, 'shock', 'shockRate', sag);
  }

  // A fresh brake press while stopped puts boots down. Keep the brake
  // held after a descent to stay parked, even on a steep slope.
  backUp(ahead, aside, slope) {
    this.brakeHeld = ahead < -0.25 && (this.brakeHeld || this.speed > 0.3 || this.airborne || this.wheelie > 0);
    const back = ahead < -0.25 && !this.brakeHeld;
    if (!back && !this.backing && !this.reverse) return false;
    if (this.walk) {
      // Finish crossing the saddle before stepping backwards beside it.
      this.walk = clamp(this.walk + DT / 0.6);
    } else {
      if (!this.backing) this.stride = 0;
      this.backing = clamp(this.backing + (back ? 1 : -1) * DT / 0.24);
    }
    this.speed = this.sideSpeed = 0;
    this.line = lerp(this.line, aside, ease(12));
    this.steer = lerp(this.steer, 0.42 * this.line, ease(12));
    this.heading += 1.24 * this.line * DT;
    const pace = 1.26 / (1 + 2.5 * Math.max(0, -Math.sin(slope)));
    const step = back && (this.walk === 1 || this.backing === 1) ? -ahead * pace : 0;
    const speed = this.reverse + clamp(step - this.reverse, -6 * DT, 2.8 * DT);
    const start = this.distance;
    this.roll(-speed * Math.cos(slope) * DT);
    // Measure the actual step after resolving walls and tree trunks.
    const metres = Math.min(speed * DT, (this.distance - start) / Math.cos(slope));
    this.reverse = metres / DT;
    this.wheel -= metres / RADIUS;
    this.rearWheel -= metres / RADIUS;
    this.crank -= 0.7 * metres / RADIUS;
    const stride = metres * 2 * Math.PI / 1.04;
    this.stride = this.walk ? (this.stride - stride + 2 * Math.PI) % (2 * Math.PI) : this.stride + stride;
    this.settle();
    return true;
  }

  // Unclip when even bottom gear cannot sustain a climb. Wait for a
  // shallower stretch before remounting so a rock cannot toggle the gait.
  push(ahead, aside, slope, load, lowGear, wet) {
    if (this.airborne) return false;
    if (this.speed < 1.15 && load >= lowGear) {
      if (!this.walk) this.stride = 0;
      this.pushing = true;
    }
    if (!this.pushing && !this.walk) return false;
    this.remount = load < 0.72 * lowGear ? this.remount + DT : 0;
    if (this.remount > 0.25) this.pushing = false;
    this.walk = clamp(this.walk + (this.pushing ? 1 : -1) * DT / 0.6);
    this.blocked = Math.tan(slope) > 0.95 - 0.2 * wet;
    // A boot can find purchase where the tyre spins. Limit the walking
    // pace by the work of lifting rider and bike against gravity.
    const effort = (350 - 55 * wet) / (MASS * G * (0.05 + Math.max(0, Math.sin(slope))));
    const step = this.walk === 1 && !this.blocked ? Math.max(0, ahead) * Math.min(1.35, effort) : 0;
    this.speed += clamp(step - this.speed, -3.8 * DT, 1.6 * DT);
    this.line = lerp(this.line, aside, ease(12));
    this.steer = lerp(this.steer, 0.33 * this.line, ease(12));
    const start = this.distance;
    const metres = this.speed * Math.cos(slope) * DT;
    if (this.trail) {
      this.distance = Math.min(this.trail.length, start + metres);
      const p = this.trail.at(this.distance, this.offset);
      this.x = p.x;
      this.z = p.z;
      this.heading = p.heading;
      this.finished = this.distance >= this.trail.length;
    } else {
      this.heading += 1.2 * this.line * DT;
      this.roll(metres);
    }
    const travelled = (this.distance - start) / Math.cos(slope);
    this.wheel += travelled / RADIUS;
    this.rearWheel += travelled / RADIUS;
    if (this.walk === 1) this.stride += travelled * 2 * Math.PI / 1.04;
    this.sideSpeed = 0;
    this.settle();
    return true;
  }

  crash(kind, speed, hit, wet) {
    const power = smoothstep(3, 17, hit);
    const side = Math.sign(this.lean || this.line || -this.offset || this.bank || 1);
    const duration = 1.55 + 0.75 * power;
    // A tree arrests the bike. A low-side carries it along the ground
    // until friction dissipates the remaining motion.
    const slide = kind === 'impact' ? 0 : Math.min(7, this.speed * (kind === 'washout' ? 0.54 : 0.32));
    this.fall = {
      kind, speed, side, power, duration, slide, elapsed: 0, offset: this.offset,
      friction: 8 + 2 * this.roughness - 1.8 * wet,
    };
    this.crashes++;
    this.recovery = duration;
    this.wheelie = this.liftRate = this.frontImpact = 0;
    this.speed = this.sideSpeed = this.pedal = this.charge = this.frontSlip = 0;
    this.airborne = false;
  }

  recover() {
    const { fall, trail } = this;
    fall.elapsed += DT;
    this.recovery = Math.max(0, fall.duration - fall.elapsed);
    const metres = fall.slide * DT * Math.cos(this.pitch);
    const drag = Math.max(5, fall.friction + G * Math.sin(this.pitch));
    fall.slide = Math.max(0, fall.slide - drag * DT);
    if (trail) {
      this.distance = Math.min(trail.length, this.distance + metres);
      this.offset = fall.offset * smoothstep(0.15, 0.9, this.recovery);
      const at = trail.at(this.distance, this.offset);
      this.x = at.x;
      this.z = at.z;
      this.bank = at.bank;
      this.heading = lerp(this.heading, at.heading, ease(7));
    } else if (metres) {
      const before = this.distance;
      this.roll(metres);
      if (this.distance - before < 0.9 * metres) fall.slide = 0;
      this.bank = this.terrain().bank;
    }
    this.steer *= 1 - ease(10);
    this.line = 0;
    this.wheel += fall.speed / RADIUS * DT * Math.exp(-6 * fall.elapsed);
    this.rearWheel += fall.slide / RADIUS * DT;
    this.settle();
    if (!this.recovery) this.mount(this.distance);
  }

  traction(p, normal, horizontal, turn, wet) {
    const { trail, offset, speed } = this;
    const pressure = Math.abs(this.dab);
    const bank = this.bank;
    const edge = trail ? smoothstep(0.78, 1.1, Math.abs(offset) / p.half) : 0;
    // Limit how much chatter and the first impact of a landing can change grip.
    const planted = trail ? 1 : clamp(1 + 0.2 * (this.load - 1), 0.76, 1.22);
    const friction = normal * grip(p.roughness, wet) * (1 - 0.52 * edge) * planted * obstacleGrip(this.tread, wet);
    const balance = smoothstep(0, 3, speed);
    const light = smoothstep(0, 0.1, this.wheelie);
    const demand = trail
      ? turn + clamp(18 * (this.line * p.half * 0.77 - offset) - 7.1 * this.sideSpeed, -6, 6) * balance
      : carve(this, horizontal, pressure) * (1 - 0.78 * light);
    // Braking and lateral force share one friction circle. A berm supplies
    // some inward acceleration without asking anything of the tread.
    // Ease the front brake when leaned over to save some steering grip.
    const reserve = trail ? 0 : 0.22 * balance * Math.abs(this.line);
    const braking = (8.2 - 4.8 * light) * this.brake;
    const stop = Math.min(braking, (0.94 - reserve) * friction);
    const left = Math.sqrt(Math.max(0, friction ** 2 - stop ** 2));
    const side = demand - bank * normal;
    const actual = clamp(side, -left, left) + bank * normal;
    const slip = Math.hypot(braking, side) / friction;
    const slide = pressure * smoothstep(1.5, 5, speed);
    // Accumulate lateral velocity the front tyre could not supply.
    // Brief corrections and a rear-wheel slide are still recoverable.
    // Count the rider's steering input alone. The extra force requested
    // by trail stabilisation must never cause a fall on a supported berm.
    // An adverse bank can exhaust the grip on its own. The bike then
    // drifts downhill, but a released turn should still clear the warning.
    const available = Math.max(0, left + bank * normal * Math.sign(this.line));
    const lost = !trail && !this.airborne && !this.wheelie && this.load > 0 && side * this.line > 0
      ? Math.max(0, 8.25 * Math.abs(this.line) - available) * smoothstep(5, 10, speed) * (1 - pressure) : 0;
    this.frontSlip = Math.max(0, this.frontSlip + (lost > 0.01 ? lost - 4 * pressure : -4) * DT);
    this.skid = this.airborne ? 0 : clamp(Math.max(slip - 0.95, slide * (0.6 + 0.24 * wet))) * balance;
    // Heading is the velocity vector. The back wheel can step out under
    // braking and hook up again without a snap in the direction of travel.
    const drift = this.line * this.skid * (0.1 + 0.14 * this.brake + 0.16 * slide);
    const whip = this.line * 0.32 * smoothstep(0.05, 0.28, this.height);
    this.yawSlip = lerp(this.yawSlip, this.airborne ? whip : drift, ease(this.airborne ? 9 : 12));
    return { stop, actual, edge, balance };
  }

  // Balance around the rear axle. The rider modulates weight over the
  // saddle as pedal leverage changes. The rear brake brings the nose
  // down faster than simply letting gravity take over.
  balance(lift, drive, slope) {
    this.frontImpact *= Math.exp(-DT * 15);
    if (!this.wheelie) this.frontSpeed = this.speed;
    if (!this.wheelie && !lift) return;
    const leverage = smoothstep(0, 0.6, drive) * smoothstep(1, 2.6, this.speed) * smoothstep(14, 9, this.speed);
    const target = lift && !this.airborne ? leverage * clamp(0.39 + 0.074 * drive + 0.36 * slope, 0.15, 0.54)
      * (1 - 0.22 * Math.abs(this.line)) : 0;
    if (!target && !this.wheelie) return;
    const torque = 58 * (target - this.wheelie) - 11 * this.liftRate;
    this.liftRate += (torque - (target ? 0 : 3.5 + 11 * this.brake)) * DT;
    this.wheelie = clamp(this.wheelie + this.liftRate * DT, 0, 0.6);
    if (!this.wheelie) {
      if (!this.airborne) this.frontImpact = Math.max(this.frontImpact, -this.liftRate * WHEELBASE);
      this.liftRate = 0;
    }
  }

  suspension(ground, tread, speed, slope, hop, stop, drive, lift) {
    const previous = this.tread;
    const landing = travelSlope(ground.pitch, this.bank, this.yawSlip);
    const flying = this.airborne;
    let crashed = false;
    // Negative normal load over a crest means neither tyre can follow
    // the dirt. In flight the velocity is horizontal plus independent vy.
    const pitchRate = (landing - slope) / DT;
    // The sprung mass follows longer undulations. Fast tyre chatter
    // alone should not repeatedly launch the whole bike.
    this.load = lerp(this.load, clamp(1 + speed * pitchRate / G, -2, 4), ease(27));
    if (!this.airborne && (hop > 0.15 || (this.load <= 0 && speed > 3))) {
      this.airborne = true;
      this.speed *= Math.cos(slope);
      this.airTime = 0;
    }
    if (this.airborne) {
      // A drop from flight can last long enough for vertical drag to
      // matter. Use the same air density and frontal area as the bike.
      const drag = this.dropping ? 0.5 * 1.16 * 0.62 * this.vy * Math.abs(this.vy) / MASS : 0;
      this.y += (this.vy - (G + drag) * DT / 2) * DT;
      this.vy -= (G + drag) * DT;
      this.airTime += DT;
      // Keep the wheels below the rider even in a vertical drop. Read
      // the landing grade as the bike closes on the ground.
      let pitch = Math.atan2(this.vy, this.speed);
      if (this.dropping) {
        const arc = clamp(pitch, -0.46, 0.36) * smoothstep(0, 5, this.speed);
        pitch = lerp(arc, ground.pitch, smoothstep(1 + Math.max(0, -this.vy) * 0.4, 0, this.height));
      }
      this.pitch = lerp(this.pitch, pitch, ease(this.dropping ? 8 : 4));
      // Clear a feature only when the corresponding tyre clears it.
      // The rear can still catch a log after the nose sails over it.
      const tilt = WHEELBASE / 2 * (Math.sin(this.pitch) - Math.sin(ground.pitch));
      const obstacle = Math.max(0, tread?.front ? tread.front.rise - tilt : 0, tread?.rear ? tread.rear.rise + tilt : 0);
      if (this.y <= ground.y + obstacle && this.vy <= this.speed * Math.tan(landing)) {
        const { sin, cos } = Math;
        const impact = this.speed * sin(landing) - this.vy * cos(landing);
        const along = this.speed * cos(landing) + this.vy * sin(landing);
        // Deep compression scrubs some rolling speed. Only a hard hit
        // directed steeply into the ground overwhelms the rider.
        const scrub = 0.2 * impact * smoothstep(4, 10, impact);
        this.speed = Math.max(0, along - scrub);
        crashed = impact > 6.8 && impact > 1.5 * along;
        // The decaying impulse drives the springs, sound and dirt for
        // several frames. Judge the landing only on the contact tick.
        this.impact = Math.max(this.impact, impact);
        this.bestAir = Math.max(this.bestAir, this.airTime);
        this.airborne = this.dropping = false;
      }
    }
    let rise = 0, rock = 0;
    if (!this.airborne) {
      if (!flying) {
        // Only displacement beyond the grade excites the springs. Split
        // the centre rise and rotation back into the two axle strokes.
        rise = ground.y - (this.y - (previous?.lift ?? 0)) - speed * Math.sin(slope) * DT;
        rock = WHEELBASE / 2 * (Math.sin(ground.pitch) - Math.sin(previous?.grade ?? this.pitch));
      }
      if (tread) {
        // A square hit near hub height can pitch the rider over the
        // bars. A rear strike after a successful lift only costs speed.
        if (!flying && tread.front && previous?.front?.id !== tread.front.id) {
          const { square, height } = tread.front;
          const hit = speed * square * smoothstep(0.21, RADIUS - 0.04, height);
          if (hit > 7) this.pendingHit = hit;
        }
        crossObstacle(this, previous?.front, tread.front, false);
        crossObstacle(this, previous?.rear, tread.rear, true);
      }
      this.support(ground, tread);
    } else {
      this.tread = null;
    }
    this.height = this.airborne ? Math.max(0, this.y - ground.y) : 0;
    this.balance(lift, drive, slope);
    const sag = 0.04 * Math.max(0, this.load) + 0.052 * this.charge + 0.049 * this.impact;
    const transfer = 0.0045 * stop - 0.003 * drive * (1 + 0.4 * Math.cos(2 * this.crank));
    const front = Math.max(0, sag + transfer) + 0.065 * this.frontImpact;
    const rear = lerp(Math.max(0, sag - transfer), 1.78 * sag, smoothstep(0, 0.08, this.wheelie));
    const extended = this.airborne || (this.wheelie > 0 && !tread?.front);
    const nose = (this.tread?.front?.rise ?? 0) - (previous?.front?.rise ?? 0);
    const tail = (this.tread?.rear?.rise ?? 0) - (previous?.rear?.rise ?? 0);
    suspend(this, 'fork', 'forkRate', extended ? 0 : front, extended ? 0 : rise + rock, nose);
    suspend(this, 'shock', 'shockRate', this.airborne ? 0 : rear, rise - rock, tail);
    return crashed;
  }

  // Gearing sets the relation between bike speed and cadence. Stand
  // under high crank torque and settle behind the saddle on descents.
  spin(slope, drive, sprint) {
    this.wheel += (this.wheelie ? this.frontSpeed : this.speed) * DT / RADIUS;
    this.rearWheel += rearSpeed(this) * DT / RADIUS;
    const cadence = clamp(8.5 + 1.9 * sprint, 0.78 * this.speed, 4 * this.speed);
    const torque = drive * MASS * this.speed / Math.max(0.1, cadence);
    const ready = this.airborne ? 0 : (1 - this.charge) * (1 - Math.abs(this.dab));
    const stand = ready * Math.max(smoothstep(38, 74, torque), this.pedal * smoothstep(0.08, 0.23, slope));
    const downhill = smoothstep(0.04, 0.19, -slope);
    const back = Math.max(downhill, 0.85 * this.brake, 0.8 * smoothstep(10, 16, this.speed));
    this.stand = lerp(this.stand, stand, ease(9));
    this.setback = lerp(this.setback, ready * (1 - stand) * smoothstep(4, 11, this.speed) * back, ease(8));
    if (this.pedal && !this.airborne) {
      this.crank += cadence * smoothstep(0, 0.3, this.pedal) * DT;
    } else {
      // Drive the outside heel down from whichever pedal is leading.
      // Level both pedals in the air and when the bank supports the lean.
      const level = Math.round(this.crank / Math.PI) * Math.PI;
      const weight = this.airborne ? 0 : clamp(this.lean - Math.atan(this.bank) + 0.65 * this.dab, -1, 1);
      this.crank = lerp(this.crank, level - Math.cos(level) * weight, ease(13));
    }
  }

  update(dt, input, weather, elapsed = dt) {
    if (this.finished || this.paused) return;
    if (input.ahead > 0 || (!this.course && input.ahead < -0.25)) this.started = true;
    if (!this.started && this.course) return;
    this.pending += dt;
    while (this.pending >= DT - 1e-10 && !this.finished) {
      this.pending -= DT;
      this.step(input, weather);
      if (this.race?.update(this)) {
        this.bestAir = Math.max(this.bestAir, this.airTime);
        this.finished = true;
      }
    }
    // Wall time keeps running through a render stall even when physics
    // is capped. Stop at the crossing tick, excluding unused simulation time.
    if (this.timed) this.race.elapsed += elapsed - (this.finished ? Math.max(0, this.pending) : 0);
  }

  step({ ahead, aside, preload, tuck, dab, lift }, { wind, wet }) {
    const { trail, distance, speed, offset } = this;
    if (this.started) this.ticks++;
    if (this.fall) {
      this.recover();
      this.brakeHeld = ahead < -0.25;
      return;
    }

    const p = trail ? trail.at(distance, offset) : this.terrain();
    this.roughness = p.roughness;
    this.seal = p.seal ?? 0;
    const outside = trail ? clamp(-offset * Math.sign(p.bank) / p.half, -1, 1) : 0;
    this.bank = p.bank * (1 + 0.96 * outside);
    // Shift into a turn still drops a boot. Once balanced, small line
    // changes come from the hips with both feet on the pedals.
    const raising = lift && ahead > 0 && !preload && (Math.abs(aside) < 0.15 || this.wheelie > 0.06);
    // A guided line change on a straight keeps both feet on the pedals.
    const brace = dab && !raising && !this.wheelie && !this.walk && !this.backing && !this.airborne
      && (!trail || aside * p.curvature > 0.055);
    this.dab = lerp(this.dab, brace ? aside : 0, ease(brace ? 10 : 15));
    if (Math.abs(this.dab) < 0.001) this.dab = 0;
    const pressure = Math.abs(this.dab);
    const pivot = 1.4 + 1.15 * pressure;
    // The first road patch can arrive after mounting in Free ride.
    // Settle the wheels before the rider starts the clock.
    if (!this.started) {
      this.heading += pivot * aside * DT;
      this.steer = lerp(this.steer, 0.6 * aside, ease(16));
      if (Math.abs(this.steer) < 0.001) this.steer = 0;
      this.support(this.contact());
      return;
    }
    const slope = travelSlope(this.contact().pitch, this.bank, this.yawSlip);
    if (!trail && this.backUp(ahead, aside, slope)) return;
    const normal = G * Math.cos(slope);
    if (trail) {
      const index = Math.min(this.dry.length - 1, Math.round((distance + 0.32 * speed) / trail.step));
      this.target = lerp(this.dry[index], this.wet[index], wet);
    }
    const auto = this.assist && speed > this.target ? clamp((speed - this.target) * 0.72) : 0;
    const brake = Math.max(-ahead, auto, 0.48 * pressure * smoothstep(1.5, 7, speed));
    const assist = this.assist && ahead >= 0 ? clamp((Math.min(9, this.target) - speed) * 0.8) : 0;
    const pedal = Math.max(ahead, assist);
    // Less energy goes into deforming a sealed surface. Water still
    // costs grip under braking, with much less rolling drag than mud.
    const loose = 0.018 + 0.036 * p.roughness + 0.016 * wet;
    const resistance = normal * lerp(loose, 0.007 + 0.003 * wet, this.seal);
    const uphill = G * Math.sin(slope);
    // At walking speed the rear contact carries about three fifths of
    // the load. Either tyre grip or available crank torque can run out.
    const lowGear = Math.min(3.35, 0.61 * normal * grip(p.roughness, wet));
    if (this.push(pedal, aside, slope, uphill + resistance, lowGear, wet)) return;
    this.brake = lerp(this.brake, brake, ease(19));
    const coast = speed >= 16 || (speed > 10 && slope < -0.17);
    this.pedal = this.airborne || this.brake > 0.05 || tuck || pressure > 0.12 || coast ? 0 : pedal;
    // A burst out of the gate or corner lasts a few seconds. Holding W
    // then sustains a lower output. Coasting gives the legs a breather.
    const sprint = clamp(ahead) * smoothstep(0, 0.4, this.sprint);
    this.sprint = clamp(this.sprint + DT * (this.pedal ? -clamp(ahead) / 7 : 1 / 4));
    this.tuck = lerp(this.tuck, (tuck && !this.wheelie) || preload ? 1 : 0, ease(8));
    this.impact *= Math.exp(-DT * 12);

    // Loading the pedals stores a limited amount of energy in the rider's
    // legs. Releasing it at a lip adds to the slope's own vertical impulse.
    const hop = !preload && !this.airborne && speed > 1.5 ? 2.15 * this.charge : 0;
    this.charge = preload && !this.airborne ? clamp(this.charge + 2.8 * DT) : 0;

    const forward = Math.sqrt(Math.max(0, speed ** 2 - this.sideSpeed ** 2));
    const arc = Math.max(0.55, 1 - offset * p.curvature);
    const horizontal = this.airborne ? forward : forward * Math.cos(slope);
    const turn = horizontal ** 2 * p.curvature / arc;
    // Let weight shift build before loading a tyre. A tap shouldn't
    // immediately ask for all the grip, especially on a wide trail.
    // Release and countersteer faster than the initial lean.
    let rate = brace ? 17 : 7.5;
    if (trail) rate = 8 + 6 * Math.abs(aside);
    else if (!aside || aside * this.line < 0) rate = 24;
    this.line = lerp(this.line, aside, ease(rate));
    const { stop, actual, edge, balance } = this.traction(p, normal, horizontal, turn, wet);
    const tail = (wind[0] * Math.sin(this.heading) - wind[1] * Math.cos(this.heading)) * 0.55;
    const air = speed - tail;
    const drag = 0.5 * 1.16 * (0.62 - 0.26 * this.tuck) * air * Math.abs(air) / MASS;
    let drive = 0;
    if (this.airborne) {
      this.speed = Math.max(0, speed - drag * DT);
      if (trail) this.sideSpeed = this.speed * Math.sin(this.heading - p.heading);
    } else {
      const rolling = resistance + normal * 0.09 * edge;
      const climb = smoothstep(0.06, 0.24, slope) * smoothstep(7, 3, speed);
      const burst = lerp(1130, 690, smoothstep(4, 12, speed));
      const cruise = lerp(640, 405, smoothstep(4, 9, speed));
      const power = lerp(lerp(cruise, burst, sprint), 340, climb);
      const force = lerp(4.6 + 0.8 * sprint, lowGear, climb);
      drive = this.pedal * Math.min(force, power / (MASS * Math.max(1, speed))) * smoothstep(16, 12, speed);
      // The initial punch also lifts the rider and bike. Only the rest
      // of that drive is available to accelerate down the trail.
      const liftCost = drive * (0.13 * smoothstep(0, 0.25, this.wheelie) + 0.42 * smoothstep(0, 1.8, this.liftRate));
      const losses = rolling + drag + stop + 0.13 * Math.abs(actual) * this.skid + liftCost;
      this.speed = Math.max(0, speed + (drive - uphill - losses) * DT);
      if (trail) {
        this.sideSpeed = clamp(this.sideSpeed + (actual - turn) * DT, -0.75 * this.speed, 0.75 * this.speed);
        this.heading = p.heading + Math.asin(this.sideSpeed / Math.max(this.speed, 0.01));
      } else {
        // At riding speed angular velocity is lateral acceleration / speed.
        // At walking speed the rider can paddle round with a foot down.
        this.heading += lerp(pivot * this.line, actual / Math.max(1, horizontal), balance) * DT;
      }
      const angle = Math.atan2(WHEELBASE * actual, Math.max(6, horizontal ** 2));
      const bars = trail ? angle : lerp(0.6 * this.line, angle - this.yawSlip, balance);
      this.steer = lerp(this.steer, clamp(bars, -0.65, 0.65), ease(16));
      this.lean = lerp(this.lean, clamp(Math.atan2(actual, normal), -0.97, 0.97) * balance, ease(trail ? 9 : 13));
      this.vy = speed * Math.sin(slope) + hop;
    }

    const x = this.x, z = this.z;
    let offTrail = false, hit = 0;
    // From rest, test the first pedal stroke against the obstacle too.
    // A zero-length probe would alternate stopped and moving ticks.
    const travel = (speed || trail ? horizontal : this.speed * Math.cos(slope)) * DT;
    if (trail) {
      this.distance = Math.min(trail.length, distance + travel / arc);
      this.offset += this.sideSpeed * DT;
      const next = trail.at(this.distance, this.offset);
      this.x = next.x;
      this.z = next.z;
      offTrail = Math.abs(this.offset) > next.half + 0.24;
    } else {
      hit = this.roll(travel);
    }
    let ground = this.contact(travel);
    let tread = tyreContact(this, ground, this.airborne ? 0 : travel);
    // A boulder higher than the hub can stop the front tyre before
    // it starts climbing. Keep the last clear position for backing out.
    if (!trail && !this.airborne && hop <= 0.15 && tread?.front?.height > RADIUS
      && tread.front.id !== this.tread?.front?.id) {
      this.x = x;
      this.z = z;
      this.distance = distance;
      this.speed = 0;
      hit = Math.max(hit, speed * tread.front.square);
      ground = this.contact();
      tread = tyreContact(this, ground);
    }
    const crashed = this.suspension(ground, tread, speed, slope, hop, stop, drive, raising);
    this.spin(slope, drive, sprint);
    this.topSpeed = Math.max(this.topSpeed, this.speed);

    // A trunk can arrest the horizontal motion in mid-air. Keep the
    // vertical flight until touchdown, even when missing a guided line.
    if (hit > 4.5) this.pendingHit = hit;
    if (!this.airborne) {
      if (this.pendingHit) return this.crash('impact', Math.max(speed, this.pendingHit), this.pendingHit, wet);
      if (crashed) return this.crash('landing', speed, this.impact, wet);
      if (offTrail || this.frontSlip > 1.65) return this.crash('washout', speed, speed, wet);
    }
    if (trail && this.distance >= trail.length) {
      // Hold the finish photo at the gate, including any unfinished jump.
      this.bestAir = Math.max(this.bestAir, this.airTime);
      this.finished = true;
    }
  }
}
