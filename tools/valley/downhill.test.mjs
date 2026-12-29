import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { bikeGround } from '../../internal/valley/web/js/bike-ground.js';
import { TimeTrial } from '../../internal/valley/web/js/bike-trial.js';
import { decodeHeights } from '../../internal/valley/web/js/decode.js';
import { HeightGrid } from '../../internal/valley/web/js/dem.js';
import test from 'node:test';
import { mysticTrails, Trail } from '../../internal/valley/web/js/singletrack.js';
import { Rider } from '../../internal/valley/web/js/downhill.js';

const still = { wind: [0, 0], wet: 0 };
const road = (slope = 0) => new Trail({
  points: Array.from({ length: 31 }, (_, i) => [0, -10 * i, 400 - slope * 10 * i]),
  grade: 'blue', half: 1.4, rough: 0, bank: 0,
});
function ride(t, speed = 0) {
  const rider = new Rider(t, false);
  rider.speed = speed;
  rider.started = true;
  return rider;
}
function run(p, time, input = {}, weather = still, hz = 30) {
  for (let i = 0; i < time * hz; i++) p.update(1 / hz, { ahead: 0, aside: 0, ...input }, weather);
  return p;
}

test('a rider waits at the start, pedals away and can hold still on a steep slope', () => {
  const p = new Rider(road(0.22));
  run(p, 2);
  assert.equal(p.distance, 0);
  assert.equal(p.time, 0);
  run(p, 2, { ahead: 1 });
  assert.ok(p.speed > 4 && p.crank > 0);
  run(p, 5, { ahead: -1 });
  assert.equal(p.speed, 0);
});

test('coasting converts height to motion, loses energy to drag and rolling resistance and responds to valley wind', () => {
  const hill = road(0.15);
  const p = run(ride(hill), 5);
  const energy = 9.81 * (400 - p.y);
  assert.ok(p.speed > 5 && p.speed ** 2 / 2 < energy);
  assert.equal(p.crank, 0);
  assert.ok(p.wheel > 25);
  const head = run(ride(hill), 5, {}, { ...still, wind: [0, 9] });
  const tail = run(ride(hill), 5, {}, { ...still, wind: [0, -9] });
  assert.ok(head.speed < p.speed && tail.speed > p.speed);
});

test('braking loads the fork and needs more stopping distance on wet dirt', () => {
  const stop = (wet) => run(ride(road(), 12), 0.6, { ahead: -1 }, { ...still, wet });
  const dry = stop(0), wet = stop(1);
  assert.ok(dry.fork > dry.shock);
  assert.ok(wet.speed > dry.speed + 0.8);
  assert.ok(wet.skid > dry.skid);
  run(dry, 3, { ahead: -1 });
  run(wet, 3, { ahead: -1 }, { ...still, wet: 1 });
  assert.ok(dry.distance + 2 < wet.distance);
});

test('steering leans and carves a different line without moving a stopped bike sideways', () => {
  const t = road(), p = ride(t, 8);
  run(p, 0.2, { aside: 1 });
  assert.ok(p.lean > 0 && p.x > 0 && p.heading > 0);
  run(p, 1, { aside: 1 });
  assert.ok(p.x > 0.65 && p.x < t.half);
  run(p, 1, { aside: -1 });
  assert.ok(p.x < -0.4);
  assert.equal(run(ride(t), 1, { aside: 1 }).x, 0);
});

test('releasing a preload lifts both wheels, falls ballistically and compresses on landing', () => {
  const p = ride(road(), 9);
  run(p, 0.5, { preload: true });
  assert.ok(p.fork > 0.06);
  run(p, 0.1);
  assert.ok(p.airborne && p.y > 400.1);
  const vy = p.vy, x = p.x;
  run(p, 0.1, { aside: 1 });
  assert.ok(Math.abs(p.vy - (vy - 0.981)) < 0.02 && p.x === x);
  run(p, 0.3);
  assert.ok(!p.airborne && p.impact > 0 && p.shock > 0.04);
  assert.ok(p.bestAir > 0.3);
});

test('identical inputs give the same line, suspension and time at 20 and 120 fps', () => {
  const t = road(0.08);
  const frame = hz => run(ride(t, 4), 6, { ahead: 1, aside: -0.5 }, still, hz);
  const a = frame(20), b = frame(120);
  for (const key of ['distance', 'speed', 'lean', 'fork', 'time']) assert.ok(Math.abs(a[key] - b[key]) < 1e-6, key);
});

const model = file => readFileSync(new URL('../../internal/valley/web/model/' + file, import.meta.url));
const features = JSON.parse(gunzipSync(model('features.json.gz')));
const courses = mysticTrails(features).map(data => new Trail(data));

function mysticGround(course) {
  const { terrain: { core } } = JSON.parse(model('manifest.json'));
  const dem = new HeightGrid(core, decodeHeights(gunzipSync(model(core.file)), core));
  return bikeGround({ viewer: { trails: courses, dem, ground: { paint: { lift: () => 0 } } } }, course);
}

test('a full hop off Flight School’s fifth tabletop carries speed onto the trail in both ride modes', () => {
  const trail = courses.find(t => t.id === 'flight-school');
  const start = trail.features[4].distance - 10;
  const ground = mysticGround();
  for (const guided of [false, true]) {
    const p = guided ? new Rider(trail, false) : new Rider(null, false, { ...trail.at(start), ground });
    if (guided) p.mount(start);
    p.started = true;
    p.speed = 15;
    const origin = p.distance;
    // Charge on the approach, then release 2.3 m before the lip.
    for (let i = 0; i < 300 && !p.bestAir; i++) {
      p.update(1 / 120, { ahead: 0, aside: 0, preload: p.distance - origin < 7.7 }, still);
    }
    const line = ground.line(p.x, p.z, p.heading);
    assert.ok(line?.trail === trail && Math.abs(line.offset) < line.half);
    assert.ok(p.bestAir > 1.2 && p.impact > 7 && !p.airborne);
    const touchdown = p.distance;
    run(p, 0.1, {}, still, 120);
    assert.equal(p.crashes, 0);
    assert.ok(!p.recovery && p.speed > 10 && p.distance > touchdown + 1);
    assert.ok(p.fork > 0.08 && p.shock > 0.08, 'absorb the hit through both springs');
  }
});

test('pace assist finishes every descent in the dry and rain, whether tapping or holding W', () => {
  const problems = [];
  for (const trail of courses) for (const wet of [0, 1]) for (const ahead of [0, 1]) {
    const p = new Rider(trail);
    run(p, 0.2, { ahead: 1 }, { ...still, wet });
    for (let i = 0; !p.finished && i < 9000; i++) p.update(0.1, { ahead, aside: 0 }, { ...still, wet });
    if (!p.finished || p.crashes || !(p.topSpeed > 5 && p.time > 20)) problems.push([trail.name, wet, ahead, p.distance, p.crashes]);
    if (trail.name === 'Flight School' && !wet) assert.ok(p.bestAir > 0.16, 'tables should launch a rolling bike');
  }
  assert.deepEqual(problems, []);
});

test('overspeeding through a tight bend can wash out, then remounts on the trail with the clock running', () => {
  const p = ride(courses.find(t => t.name === 'Wiggles'), 22);
  run(p, 0.7);
  assert.equal(p.fall?.kind, 'washout');
  const { distance, x, z } = p;
  run(p, 0.4);
  assert.ok(p.distance > distance && Math.hypot(p.x - x, p.z - z) > 0.4, 'slide down the track');
  run(p, 1.9);
  assert.ok(!p.fall && p.distance >= distance, 'get up at the crash site');
  assert.ok(p.crashes > 0);
  assert.ok(p.time >= 3 && !p.recovery && Math.abs(p.offset) < 1);
});

test('after a pedal stroke the rider levels the pedals to coast over rocks and land jumps', () => {
  const p = ride(road(), 8);
  run(p, 0.44, { ahead: 1 });
  const phase = p.crank;
  assert.ok(Math.abs(Math.sin(phase)) > 0.2);
  run(p, 0.06);
  assert.ok(Math.abs(p.crank - phase) < 1.2, 'no instant snap to level');
  run(p, 0.65);
  assert.ok(Math.abs(Math.sin(p.crank)) < 0.01);
});

test('the finish photo counts airtime up to the gate and stops timing at the crossing', () => {
  const p = ride(road(), 8);
  p.mount(p.trail.length - 1.5);
  p.speed = 8;
  p.charge = 1;
  run(p, 1);
  assert.ok(p.finished && p.airborne);
  assert.ok(p.time > 0.18 && p.time < 0.2);
  assert.equal(p.bestAir, p.airTime);
  const photo = [p.x, p.y, p.time, p.wheel];
  run(p, 2);
  assert.deepEqual([p.x, p.y, p.time, p.wheel], photo);
});

test('resuming pace on level dirt carries speed even after releasing the pedals', () => {
  const p = new Rider(road());
  run(p, 0.2, { ahead: 1 });
  run(p, 14);
  assert.ok(p.speed > 8, `assisted cruising speed ${p.speed} m/s`);
});

test('pace leaves room to accelerate on open straights and still brakes into the hairpins', () => {
  const p = new Rider(courses.find(t => t.name === 'Boogaloo'));
  p.started = true;
  let braking = 0;
  while (!p.finished && p.time < 80) {
    p.update(1 / 30, { ahead: 0, aside: 0 }, still);
    if (p.brake > 0.05) braking += 1 / 30;
  }
  assert.ok(p.finished && !p.crashes);
  assert.ok(braking > 0 && braking / p.time < 0.65, `braking for ${Math.round(100 * braking / p.time)}% of the run`);
  assert.ok(p.topSpeed * 3.6 > 45);
});

test('holding W sprints out of the Couch Surfer gate and cuts the full run time with Pace on', () => {
  const couch = courses.find(t => t.id === 'couch-surfer');
  for (const p of [new Rider(couch), new Rider(null, false, { ...couch.at(couch.start), ground: mysticGround() })]) {
    const start = p.distance;
    run(p, 5, { ahead: 1 });
    assert.ok(p.distance - start > 37 && p.speed > 11, `at 5 s: ${p.distance - start} m, ${p.speed} m/s`);
    if (p.assist) {
      run(p, 90, { ahead: 1 });
      assert.ok(p.finished && !p.crashes && p.time < 83, `${p.time} s, ${p.crashes} falls`);
    }
  }
});

function free(grade = 0, bump) {
  const ground = Object.assign((x, z) => 420 + z * grade, { roughness: () => 0.2 });
  return new Rider(null, false, { x: 50, z: 0, heading: 0, ground, bump });
}

test('each wheel absorbs a short root in turn, and the dampers settle back at sag', () => {
  const p = Object.assign(free(), { speed: 7.5, started: true });
  p.ground = Object.assign((x, z) => 420 + 0.045 * Math.exp(-0.5 * ((z + 3) / 0.17) ** 2), { roughness: () => 0.2 });
  let front = 0, rear = 0;
  for (let i = 0; i < 165; i++) {
    run(p, 1 / 120, {}, still, 120);
    if (Math.abs(p.distance - 2.37) < 0.15) front = Math.max(front, p.fork - p.shock);
    if (Math.abs(p.distance - 3.63) < 0.15) rear = Math.max(rear, p.shock - p.fork);
    assert.ok(!p.airborne && !p.impact);
  }
  assert.ok(front > 0.02 && rear > 0.02, `front ${front}, rear ${rear}`);
  assert.ok(Math.abs(p.fork - 0.04) < 0.001 && Math.abs(p.shock - 0.04) < 0.001);
  run(p, 0.3, { ahead: 1 });
  assert.ok(p.shock > p.fork, 'drive transfers weight to the rear');
});

const lift = { ahead: 1, lift: true };
function balance(speed = 5, hz = 60) {
  return run(Object.assign(free(), { speed, started: true }), 0.7, lift, still, hz);
}

test('a pedal stroke lifts the front, keeps driving the rear and leaves the clock for airtime alone', () => {
  const p = balance(), q = balance(5, 20);
  assert.ok(p.wheelie > 0.38 && p.wheelie <= 0.6 && p.speed > 5 && p.pedal && !p.tuck);
  assert.ok(p.fork < 0.006 && p.shock > 0.06 && p.rearWheel > p.wheel);
  assert.ok(!p.airborne && !p.height && !p.airTime && !p.bestAir && p.y === 420 && p.pitch === 0);
  for (const k of ['wheelie', 'liftRate', 'fork', 'shock', 'speed', 'wheel']) assert.equal(q[k], p[k]);
  assert.ok(balance(12).wheelie < p.wheelie * 0.65 && !balance(17).wheelie, 'less leverage in high gear');
  assert.ok(!run(free(-0.54), 1, lift).wheelie);
  const launching = run(free(), 0.1, lift);
  assert.ok(!launching.wheelie, 'both wheels down at walking speed');
});

test('a raised wheel clears a low obstacle, can trim the line, and cannot steer like a planted tyre', () => {
  const p = balance(), at = -p.z + 1.1;
  p.ground = Object.assign((x, z) => 420 + (Math.abs(z + at) < 0.12 ? 0.09 : 0), { roughness: () => 0.2 });
  run(p, 0.14, lift);
  assert.ok(p.y === 420 && !p.pitch && !p.airborne && p.fork < 0.006 && p.wheelie > 0.3);
  p.ground = free().ground;
  const q = Object.assign(free(), { started: true, speed: p.speed });
  for (const bike of [p, q]) run(bike, 0.5, { ahead: 1, aside: 1, lift: bike === p, dab: bike === p });
  assert.ok(p.heading > 0.02 && p.heading < q.heading / 2 && !p.dab && !p.frontSlip && p.wheelie > 0.2);
});

test('a root loads the rear shock once, with no trailing dip after the tyre clears', () => {
  const p = balance();
  const at = 2 - p.z;
  p.ground = Object.assign((x, z) => 420 + 0.09 * Math.exp(-0.5 * ((z + at) / 0.16) ** 2), { roughness: () => 0.2 });
  let peak = 0, dip = 0;
  for (let i = 0; i < 110; i++) {
    run(p, 1 / 120, lift, still, 120);
    peak = Math.max(peak, p.shock);
    dip = Math.max(dip, 420 - p.y);
    if (-p.z < at) assert.ok(p.y < 420.001 && p.shock < 0.08);
  }
  assert.ok(peak > 0.1 && dip < 0.012 && !p.bestAir, `peak ${peak}, dip ${dip}`);
});

test('ease down or tap the rear brake for a faster set-down, then absorb it in the fork', () => {
  const coast = balance(), brake = balance();
  run(coast, 0.2);
  run(brake, 0.2, { ahead: -1 });
  assert.ok(coast.wheelie > 0.05 && brake.wheelie < coast.wheelie - 0.05);
  let peak = 0;
  for (let i = 0; i < 80; i++) {
    run(coast, 1 / 120, {}, still, 120);
    peak = Math.max(peak, coast.fork);
  }
  assert.ok(!coast.wheelie && peak > 0.052 && !coast.bestAir && !coast.crashes, `fork peak ${peak}`);
  assert.ok(coast.speed > 5);
  const jump = balance();
  run(jump, 0.5, { ...lift, preload: true });
  run(jump, 0.1, lift);
  assert.ok(jump.airborne && !jump.wheelie && jump.height > 0.1);
});

test('back out of a collision on foot, steer, stop against a second obstacle and pedal away', () => {
  const wall = point => { point.z = Math.min(1, Math.max(-1, point.z)); };
  const p = Object.assign(free(0, wall), { started: true, speed: 2 });
  run(p, 0.8);
  assert.ok(p.z === -1 && !p.speed);
  const { wheel, crank } = p;
  run(p, 1.2, { ahead: -1 });
  assert.ok(p.z > -0.3 && p.reverse > 0.75 && p.reverse < 1.6 && p.backing === 1);
  assert.ok(p.wheel < wheel && p.rearWheel === p.wheel && p.crank < crank && p.stride > 0);
  run(p, 2, { ahead: -1 });
  assert.ok(p.z === 1 && !p.reverse && !p.crashes && !p.airborne);
  run(p, 0.7, { ahead: -1, aside: 1 });
  assert.ok(p.heading > 0.4 && p.z <= 1);
  run(p, 1, { ahead: 1 });
  assert.ok(!p.backing && !p.reverse && p.z < 0.8 && p.x > 50 && p.speed > 1);
});

test('holding the brake through a crash cannot start reversing on remount', () => {
  const p = Object.assign(free(), { speed: 8, started: true });
  p.crash('impact', 8, 8, 0);
  run(p, 4, { ahead: -1 });
  assert.ok(!p.recovery && !p.reverse && !p.backing && p.z === 0);
  run(p, 0.1);
  run(p, 1, { ahead: -1 });
  assert.ok(p.z > 0.3);
});

test('backing away mid-dismount lets both boots reach the ground first', () => {
  const p = run(free(-0.6), 0.2, { ahead: 1 });
  assert.ok(p.walk > 0 && p.walk < 1);
  run(p, 0.25, { ahead: -1 });
  assert.equal(p.reverse, 0);
  run(p, 1, { ahead: -1 });
  assert.ok(p.walk === 1 && p.reverse > 0.5 && p.z > 0);
});

test('braking to rest stays put until the next press, even on a downhill', () => {
  const p = Object.assign(free(0.18), { started: true, speed: 6 });
  run(p, 3, { ahead: -1 });
  const z = p.z;
  run(p, 2, { ahead: -1 });
  assert.ok(z < -2 && p.z === z && !p.reverse && !p.speed);
  run(p, 0.1);
  run(p, 1, { ahead: -1 });
  assert.ok(p.z > z + 0.35 && p.y > 420 + z * 0.18);
  const gate = new Rider(road(0.1));
  run(gate, 2, { ahead: -1 });
  assert.ok(!gate.started && !gate.time && !gate.reverse);
  const blocked = run(free(-1), 1, { ahead: 1 });
  assert.ok(blocked.blocked);
  run(blocked, 1, { ahead: -1 });
  assert.ok(blocked.z > 0.3 && blocked.walk && !blocked.backing, 'can retreat from a blocked climb');
});

test('a bike mounted before its road loads settles onto it before the first pedal stroke', () => {
  const p = free();
  p.ground = Object.assign((x, z) => 419.2 + 0.06 * z, { roughness: () => 0.18, seal: () => 1 });
  run(p, 0.2);
  assert.equal(p.y, 419.2);
  assert.ok(Math.abs(p.pitch + Math.atan(0.06)) < 1e-6 && p.seal === 1);
  assert.ok(!p.started && !p.time && !p.impact);
  run(p, 0.2, { ahead: 1 });
  assert.ok(!p.airborne && !p.impact);
});

test('on level asphalt the same effort goes faster, coasts further and still loses grip in rain', () => {
  const road = seal => {
    const p = free();
    p.ground.seal = () => seal;
    return p;
  };
  const asphalt = run(road(1), 25, { ahead: 1 }), gravel = run(road(0), 25, { ahead: 1 });
  assert.ok(asphalt.speed > gravel.speed + 0.9 && asphalt.speed < 13);
  assert.ok(asphalt.roughness < 0.05);
  const roll = (seal, wet = 0, ahead = 0) => {
    const p = Object.assign(road(seal), { started: true, speed: 11 });
    return run(p, 6, { ahead }, { ...still, wet });
  };
  assert.ok(roll(1).speed > roll(0).speed + 0.7);
  assert.ok(roll(1, 1, -1).distance > roll(1, 0, -1).distance);
  assert.ok(roll(1, 1).speed < roll(1).speed);
});

test('sealed road contact filters small ripples but still follows a long grade', () => {
  function ripple(seal) {
    const p = free();
    p.ground = Object.assign((x, z) => 420 + 0.08 * z + 0.015 * Math.cos(z * 4 * Math.PI),
      { roughness: () => 0.18, seal: () => seal });
    p.mount(0);
    let error = 0;
    for (let i = 0; i < 80; i++) {
      p.z = -i / 40;
      const { y, pitch } = p.contact();
      // Heading zero travels towards negative Z, down this grade.
      error = Math.max(error, Math.abs(pitch - Math.atan(-0.08)));
      assert.ok(Math.abs(y - 420 - 0.08 * p.z) < 0.016);
    }
    return error;
  }
  assert.ok(ripple(1) < ripple(0) * 0.25);
});

test('a steep climb uses momentum first, then the rider steps off to push at walking pace', () => {
  const p = free(-0.55);
  p.speed = 7;
  run(p, 0.8, { ahead: 1 });
  assert.ok(p.speed > 3 && !p.walk && p.pedal > 0, 'carry speed up the face');
  run(p, 5, { ahead: 1 });
  assert.ok(p.pushing && p.walk === 1 && p.speed > 0.25 && p.speed < 0.75);
  const { y, wheel, crank, stride } = p;
  run(p, 2, { ahead: 1, tuck: true, preload: true });
  assert.ok(p.y > y + 0.25 && p.wheel > wheel && p.stride > stride);
  assert.equal(p.crank, crank);
  assert.ok(!p.tuck && !p.charge && !p.pedal && !p.airborne);
  run(p, 0.6);
  const stop = [p.x, p.y, p.z, p.stride];
  run(p, 1);
  assert.deepEqual([p.x, p.y, p.z, p.stride], stop, 'stand still holding the bike');
  run(p, 1.2, { aside: 1, dab: true });
  assert.ok(p.heading > 1 && !p.dab);
  run(p, 2, { ahead: 1 });
  assert.ok(!p.walk && !p.pushing && p.pedal && p.speed > 1.5, 'remount across the slope');
});

test('low gear, wet grip and footing limit climbs without cycling between walking and riding', () => {
  const climb = (grade, wet = 0) => run(free(-grade), 6, { ahead: 1 }, { ...still, wet });
  const moderate = climb(0.16), steep = climb(0.30), slick = climb(0.30, 1);
  assert.ok(moderate.speed > steep.speed && steep.speed > 1 && steep.speed < 1.8 && !steep.walk);
  assert.ok(slick.pushing && slick.speed < steep.speed);
  const p = climb(0.52);
  for (const grade of [0.29, 0.36, 0.26, 0.32]) {
    p.ground = Object.assign((x, z) => 420 - z * grade, { roughness: () => 0.2 });
    run(p, 0.7, { ahead: 1 });
    assert.ok(p.pushing && p.walk === 1);
  }
  const wall = climb(1.3);
  assert.ok(wall.pushing && wall.blocked && !wall.speed && !wall.distance);
  const guided = run(ride(road(-0.5)), 5, { ahead: 1 });
  assert.ok(guided.walk && guided.distance > guided.trail.start + 1 && !guided.crashes);
});

test('a rider facing back up the steep section of Mystic DH can push and steer away', () => {
  const t = courses.find(t => t.id === 'mystic-dh');
  const spot = t.at(341);
  const p = new Rider(null, false, { ...spot, heading: spot.heading + Math.PI, ground: mysticGround() });
  const start = p.y;
  run(p, 6, { ahead: 1 });
  assert.ok(p.pushing && p.y > start + 1.5 && p.speed > 0.6 && p.speed < 1, `climbed ${p.y - start} m`);
  run(p, 2.2, { aside: -1 });
  run(p, 1.5, { ahead: 1 });
  assert.ok(!p.walk && p.speed > 2 && !p.crashes);
});

test('pushing keeps a purposeful walking pace on steep grades and slows in mud', () => {
  const climb = (grade, wet = 0) => run(free(-grade), 3, { ahead: 1 }, { ...still, wet });
  const firm = climb(0.4), steep = climb(0.55), wet = climb(0.55, 1);
  assert.ok(firm.pushing && firm.speed > 0.9 && firm.speed < 1.35);
  assert.ok(steep.speed > 0.68 && steep.speed < firm.speed);
  assert.ok(wet.speed > 0.52 && wet.speed < steep.speed);
  const { stride, distance } = steep;
  run(steep, 2, { ahead: 1 });
  const metres = (steep.distance - distance) * Math.hypot(1, 0.55);
  assert.ok(Math.abs((steep.stride - stride) * 1.04 / (2 * Math.PI) - metres) < 1e-6);
});

test('standing follows pedal torque, sprint effort settles and recovers while coasting', () => {
  const p = run(free(), 1.2, { ahead: 1 });
  assert.ok(p.stand > 0.8 && p.setback < 0.1);
  run(p, 9, { ahead: 1 });
  assert.ok(p.stand < 0.35 && p.speed < 12.5 && p.pedal);
  const effort = p.sprint;
  run(p, 4, { ahead: -1 });
  assert.ok(p.sprint > effort && p.stand < 0.05);
  run(p, 1.2, { ahead: 1 });
  assert.ok(p.stand > 0.65);
  const climb = run(free(-0.24), 7, { ahead: 1 });
  assert.ok(climb.stand > 0.7 && !climb.walk && climb.crank > 0);
});

test('the rider coasts low and rearward on a fast descent, even with W down', () => {
  const p = free(0.28);
  p.speed = 12;
  run(p, 0.7, { ahead: 1 });
  assert.ok(p.setback > 0.9 && p.stand < 0.05 && !p.pedal);
  assert.ok(Math.abs(Math.sin(p.crank)) < 0.01 && p.speed > 12);
  run(p, 3, { ahead: -1 });
  assert.ok(p.setback < 0.3 && p.speed < 2);
});

test('braking holds a pushing rider still, even with Pace enabled', () => {
  const p = new Rider(road(-0.5));
  run(p, 2, { ahead: 1 });
  assert.ok(p.walk);
  run(p, 0.5, { ahead: -1 });
  const distance = p.distance;
  run(p, 2, { ahead: -1 });
  assert.equal(p.distance, distance);
});

test('missing the trail or striking a tree in flight never snaps the rider down to the dirt', () => {
  const t = courses.find(t => t.id === 'flight-school');
  const p = ride(t);
  p.mount(t.features[0].distance - 10);
  p.speed = 15;
  const tree = free(0, point => { point.z = Math.max(-1, point.z); });
  Object.assign(tree, { speed: 12, started: true, airborne: true, height: 2, y: 422 });
  for (const b of [p, tree]) {
    for (let i = 0; i < 450 && !b.fall; i++) {
      const before = b.y;
      run(b, 1 / 120, { preload: b.distance < t.features[0].distance - 2.3 }, still, 120);
      assert.ok(Math.abs(before - b.y) < 0.2);
    }
    assert.ok(b.fall && !b.airborne && !b.height && b.bestAir > 0.5);
    assert.equal(b.fall.kind, b === tree ? 'impact' : 'washout');
  }
});

test('a hard touchdown scrubs speed progressively, and landing with the slope saves more speed', () => {
  function land(fall, grade = 0, speed = 14) {
    const p = free(grade);
    p.started = true;
    p.airborne = true;
    p.speed = speed;
    p.vy = -fall;
    p.y += 0.01;
    return run(p, 1 / 120, {}, still, 120);
  }
  const light = land(3), soft = land(6.7), hard = land(6.8), flat = land(10);
  assert.ok(soft.impact < 6.8 && hard.impact > 6.8);
  assert.ok(light.speed > soft.speed && soft.speed >= hard.speed && soft.speed - hard.speed < 0.1);
  assert.ok(hard.speed > flat.speed && flat.speed > 10 && !flat.recovery);
  const downslope = land(10, 0.36);
  assert.ok(downslope.impact < flat.impact && downslope.speed > flat.speed && !downslope.airborne);
  assert.ok(downslope.speed < Math.hypot(14, 10), 'landing cannot create energy');
  const rolling = flat.speed;
  run(flat, 1 / 120, {}, still, 120);
  assert.ok(flat.impact > 6.8 && flat.speed > rolling - 0.05, 'apply the hit only once');
  const drop = land(14, 0, 3);
  assert.ok(drop.crashes === 1 && drop.recovery && drop.speed === 0, 'a near-vertical fall still crashes');
  assert.equal(drop.fall?.kind, 'landing');
});

test('free riding travels across the valley with no course, automatic pedal, finish or steering back to a line', () => {
  const p = free();
  run(p, 2, { ahead: 1 });
  const speed = p.speed;
  run(p, 1, { aside: 0.4 });
  assert.ok(p.heading > 0.25 && p.x > 50.5);
  assert.ok(p.speed < speed && !p.assist);
  run(p, 0.8);
  const heading = p.heading;
  run(p, 18, { ahead: 1 });
  assert.ok(Math.abs(p.heading - heading) < 0.01);
  assert.ok(!p.finished && !p.crashes && !p.timed && p.distance > 120);
  assert.ok(p.x > 90);
});

test('free steering is gentler for ordinary corrections and keeps a constant heading over a jump', () => {
  const carve = aside => {
    const p = free();
    p.started = true;
    p.speed = 9;
    return run(p, 1, { aside });
  };
  const sharp = carve(1), gentle = carve(0.4);
  assert.ok(sharp.heading > 2 * gentle.heading && sharp.heading < 1);
  run(gentle, 0.5, { preload: true });
  run(gentle, 0.1);
  const heading = gentle.heading;
  run(gentle, 0.15, { aside: -1 });
  assert.ok(gentle.airborne);
  assert.equal(gentle.heading, heading);
  run(gentle, 0.3);
  assert.ok(!gentle.airborne && gentle.bestAir > 0.3);
});

test('free riding samples the slope under both wheels and can turn away from a blocked path', () => {
  const p = free(0.2, point => { point.z = Math.max(-8, point.z); });
  assert.ok(Math.abs(p.pitch + Math.atan(0.2)) < 0.01);
  run(p, 0.5, { ahead: 1 });
  const start = p.speed;
  run(p, 0.8);
  assert.ok(p.speed > start && p.y < 420);
  run(p, 3);
  assert.ok(p.z >= -8 && p.speed < 0.1);
  run(p, 1.7, { aside: 1, ahead: -1 });
  assert.ok(p.heading > Math.PI / 2);
});

test('a free rider stays in sync at low and high frame rates', () => {
  const ride = fps => run(free(0.1), 4, { ahead: 1, aside: -0.4 }, still, fps);
  const a = ride(20), b = ride(120);
  for (const key of ['x', 'y', 'z', 'speed', 'heading', 'lean']) assert.equal(a[key], b[key]);
});

test('a glancing brush deflects the bike along the obstacle, a square hit stops it', () => {
  const rideIntoWall = angle => {
    const p = free(0, point => { point.x = Math.min(50.25, point.x); });
    p.speed = 8;
    p.heading = angle;
    p.started = true;
    return run(p, 0.4);
  };
  const graze = rideIntoWall(0.23);
  assert.ok(graze.z < -2.7 && graze.x <= 50.25 && graze.speed > 6 && graze.speed < 8);
  assert.ok(Math.abs(graze.heading) < 0.01);
  const hit = rideIntoWall(Math.PI / 2);
  assert.equal(hit.speed, 0);
  assert.ok(hit.x <= 50.25 && Math.abs(hit.z) < 0.001);
  assert.equal(hit.fall?.kind, 'impact');
  assert.ok(!graze.fall && hit.fall.speed > 7 && hit.crashes === 1);
});

test('a slow bump stays upright, a fast hit falls once, pauses and recovers clear of the obstacle', () => {
  const wall = point => { point.z = Math.max(-1, point.z); };
  const hit = (speed, hz) => {
    const p = free(0, wall);
    p.started = true;
    p.speed = speed;
    return run(p, 0.6, {}, still, hz);
  };
  const slow = hit(3, 60), fast = hit(13, 60);
  assert.ok(slow.speed === 0 && !slow.crashes && !slow.recovery);
  assert.ok(fast.fall && fast.fall.duration > hit(7, 60).fall.duration);
  assert.deepEqual(fast.fall, hit(13, 20).fall);
  const elapsed = fast.fall.elapsed;
  fast.paused = true;
  run(fast, 1);
  assert.equal(fast.fall.elapsed, elapsed);
  fast.paused = false;
  run(fast, 2.5, { ahead: 1 });
  assert.ok(!fast.fall && !fast.recovery && fast.crashes === 1 && fast.z >= -1);
  run(fast, 1.8, { aside: -1 });
  run(fast, 1, { ahead: 1 });
  assert.ok(fast.speed > 2 && fast.crashes === 1);
});

test('sustained front tyre slip on wet dirt can wash out, easing off or dabbing saves the turn', () => {
  const wet = { ...still, wet: 1 };
  function turn(time, aside, dab = false) {
    const p = free();
    p.started = true;
    p.speed = 14;
    return run(p, time, { aside, dab }, wet);
  }
  for (const side of [-1, 1]) {
    const saved = turn(0.4, side);
    assert.ok(saved.frontSlip > 0.1 && !saved.crashes);
    run(saved, 0.7, {}, wet);
    assert.ok(!saved.crashes && saved.frontSlip < 0.01);
    assert.equal(turn(1.4, side, true).crashes, 0);
    const dab = turn(0.7, side);
    run(dab, 1.2, { aside: side, dab: true }, wet);
    assert.ok(!dab.crashes && dab.frontSlip < 0.01, 'an early dab should settle an existing slide');
    const p = turn(1.4, side);
    assert.equal(p.fall?.kind, 'washout');
    assert.equal(p.fall.side, side);
    assert.ok(p.crashes === 1 && p.fall.power > 0.4);
  }
});

test('releasing steering on a wet cross slope lets the bike drift downhill without a phantom washout', () => {
  for (const side of [-1, 1]) {
    const p = free();
    p.ground = Object.assign(x => 420 + side * 0.8 * (x - 50), { roughness: () => 0.2 });
    Object.assign(p, { started: true, speed: 14, line: 0.15 * side, frontSlip: 0.4 });
    run(p, 1, {}, { ...still, wet: 1 });
    assert.ok(p.heading * side < -0.1, 'the bank still pulls the tyres down the slope');
    assert.ok(!p.crashes && !p.frontSlip);
  }
});

test('a foot-out turn feathers the rear brake and tightens the line, then straightens and pedals away', () => {
  for (const side of [-1, 1]) {
    const carve = (dab, wet = 0) => {
      const p = free();
      p.started = true;
      p.speed = 8;
      return run(p, 0.8, { aside: side, dab, ahead: 1 }, { ...still, wet });
    };
    const normal = carve(false), p = carve(true), mud = carve(true, 1);
    assert.ok(p.speed < normal.speed - 1.4 && p.speed > 3);
    assert.ok(side * p.heading > 1.1 * side * normal.heading, 'smaller radius');
    assert.ok(p.skid > 0.25 && p.yawSlip * side > 0.13 && p.yawSlip * side < 0.4);
    assert.ok(p.pedal === 0 && p.dab * side > 0.9);
    assert.ok(normal.wheel === normal.rearWheel && p.rearWheel < p.wheel * 0.8);
    assert.ok(mud.yawSlip * side > p.yawSlip * side && mud.heading * side < p.heading * side);
    run(p, 0.55, { ahead: 1 });
    assert.ok(Math.abs(p.yawSlip) < 0.01 && Math.abs(p.dab) < 0.01);
    assert.ok(p.pedal && p.skid < 0.01);
  }
});

test('the rider weights the outside pedal, levels the cranks on exit and coasts beyond the top gear', () => {
  for (const side of [1, -1]) {
    const p = free();
    p.started = true;
    p.speed = 9;
    p.crank = side > 0 ? Math.PI : 0;
    run(p, 0.5, { aside: side, dab: true });
    assert.ok(side * Math.sin(p.crank) < -0.65);
    run(p, 0.6);
    assert.ok(Math.abs(Math.sin(p.crank)) < 0.015);
    p.speed = 17;
    run(p, 0.3, { ahead: 1 });
    assert.equal(p.pedal, 0);
    p.speed = 8;
    run(p, 0.3, { ahead: 1 });
    assert.equal(p.pedal, 1);
  }
});

test('a dab pivots a stopped bike and cannot scrub speed or steer the trajectory in the air', () => {
  const p = run(free(), 0.5, { aside: -1, dab: true });
  assert.ok(p.dab < -0.9 && p.heading < -1 && p.distance === 0 && !p.started);
  const jump = dab => {
    const bike = free();
    bike.started = true;
    bike.speed = 10;
    run(bike, 0.4, { preload: true });
    run(bike, 0.05, {}, still, 120);
    return run(bike, 0.2, { aside: 1, dab });
  };
  const normal = jump(false), slide = jump(true);
  assert.ok(slide.airborne && !slide.dab && !slide.skid && !slide.brake);
  assert.equal(normal.speed, slide.speed);
  assert.equal(slide.heading, 0);
  assert.ok(slide.yawSlip > 0.06, 'can move the bike beneath the rider');
});

test('the same steering input uses the support of a berm and loses grip on its reverse slope', () => {
  const turn = (bank, wet) => {
    const p = free();
    p.ground = Object.assign(x => 420 - bank * (x - 50), { roughness: () => 0.2 });
    p.speed = 10;
    p.started = true;
    return run(p, 0.45, { aside: 1 }, { ...still, wet });
  };
  const berm = turn(0.36, 0), flat = turn(0, 0), reverse = turn(-0.36, 0), wet = turn(0, 1);
  assert.ok(berm.heading > flat.heading * 1.12);
  assert.ok(reverse.heading < flat.heading && reverse.skid > flat.skid);
  assert.ok(wet.heading < flat.heading && wet.skid > flat.skid);
  assert.ok(berm.bank > 0);
});

test('swinging the frame across a bank does not create downhill speed along a level contour', () => {
  const traverse = yaw => {
    const p = free();
    p.ground = Object.assign(x => 420 - 0.42 * (x - 50), { roughness: () => 0.2 });
    p.speed = 8;
    p.started = true;
    p.yawSlip = yaw;
    return run(p, 0.2, {}, still, 120);
  };
  const straight = traverse(0);
  for (const yaw of [-0.32, 0.32]) {
    const p = traverse(yaw);
    assert.ok(Math.abs(p.speed - straight.speed) < 1e-6);
    assert.ok(Math.abs(p.load - 1) < 1e-6 && !p.airborne);
  }
});

test('an ordinary turn can cross a trail edge and a crossing cannot steal the steering', () => {
  const trail = road();
  const ground = bikeGround({ viewer: { trails: [trail], dem: { at: () => 400 }, ground: { paint: { lift: () => 0 } } } });
  const cross = new Rider(null, false, { x: -4, z: -40, heading: Math.PI / 2, ground });
  run(cross, 3, { ahead: 1 });
  assert.ok(cross.x > 3 && Math.abs(cross.z + 40) < 0.001);
  const turn = new Rider(null, false, { ...trail.at(40), ground });
  run(turn, 2, { ahead: 1 });
  run(turn, 1.4, { aside: 1 });
  assert.ok(turn.x > 2 && turn.heading > 0.75 && !turn.assist);
});

// A player looking half a second down the trail, making decisions only
// six times a second. Use Pace's speed profile as a reference for when to
// press S. The free rider gets only key presses, never a position or angle.
test('discrete steering can ride the full Flight School and Wiggles lines without Shift or Follow trail', () => {
  // At the gate the rear wheel rests on the hillside before the ribbon begins.
  const ground = mysticGround();
  for (const t of courses.filter(t => ['flight-school', 'wiggles'].includes(t.id))) {
    const p = new Rider(null, false, { ...t.at(t.start), ground });
    const { dry } = new Rider(t);
    let i = Math.round(t.start / t.step);
    const range = k => Math.hypot(p.x - t.samples[k].x, p.z - t.samples[k].z);
    const end = t.samples.length - 3;
    for (let tick = 0; i < end && tick < 900; tick++) {
      const look = t.at(i * t.step + Math.min(8, Math.max(2, 0.52 * p.speed)));
      const error = Math.atan2(look.x - p.x, p.z - look.z) - p.heading;
      const aside = Math.abs(Math.sin(error)) > 0.052 ? Math.sign(Math.sin(error)) : 0;
      const speed = dry[Math.min(dry.length - 1, i + Math.round(0.4 * p.speed / t.step))];
      const ahead = p.speed > speed + 0.55 ? -1 : p.speed < speed - 0.5 ? 1 : 0;
      p.update(1 / 6, { ahead, aside }, still);
      while (i < end && range(i + 1) < range(i)) i++;
      assert.ok(range(i) < t.samples[i].half, `${t.name} rode wide at ${Math.round(i * t.step)} m`);
    }
    assert.equal(i, end, t.name);
    assert.ok(!p.trail && !p.assist && !p.finished && !p.crashes && p.topSpeed > 11);
  }
});

test('time trials need real steering and finish between the posts with discrete rider inputs', () => {
  for (const trail of courses.filter(t => ['flight-school', 'wiggles'].includes(t.id))) {
    const ground = mysticGround(trail);
    const start = () => new Rider(null, false, { ...trail.at(trail.start), ground, race: new TimeTrial(trail) });
    const straight = start();
    for (let i = 0; i < 180 && !straight.race.offCourse; i++) straight.update(1 / 6, { ahead: 1, aside: 0 }, still);
    assert.ok(straight.race.offCourse && !straight.finished && !straight.brake, trail.name);

    // The test driver reads the course and operates the keys. The
    // racer has no speed profile or target of its own.
    const rider = start(), reference = new Rider(trail);
    for (let i = 0; i < 900 && !rider.finished; i++) {
      const { speed, heading, race } = rider;
      const look = trail.at(race.distance + Math.min(8, Math.max(2, 0.52 * speed)));
      const turn = Math.sin(Math.atan2(look.x - rider.x, rider.z - look.z) - heading);
      const k = Math.round((race.distance + 0.4 * speed) / trail.step);
      const target = 0.8 * reference.dry[Math.min(reference.dry.length - 1, k)];
      rider.update(1 / 6, {
        aside: Math.abs(turn) > 0.052 ? Math.sign(turn) : 0,
        ahead: speed > target + 0.55 ? -1 : speed < target - 0.5 ? 1 : 0,
      }, still);
      assert.ok(!race.offCourse, `${trail.name} at ${Math.round(race.distance)} m`);
    }
    assert.ok(rider.finished && rider.timed && !rider.crashes && !rider.assist && !rider.target);
    assert.equal(rider.race.distance, trail.length);
    assert.notEqual(rider.distance, trail.length, 'the odometer records the chosen line');
  }
});
