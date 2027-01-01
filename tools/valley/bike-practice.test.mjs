import assert from 'node:assert/strict';
import test from 'node:test';
import { Rider } from '../../internal/valley/web/js/downhill.js';
import { Trail } from '../../internal/valley/web/js/singletrack.js';
import { Practice, recordRun } from '../../internal/valley/web/js/bike-practice.js';
import { TimeTrial } from '../../internal/valley/web/js/bike-trial.js';
import { practiceWeather } from '../../internal/valley/web/js/weather.js';
import { SEASONS } from '../../internal/valley/web/js/places.js';

const trail = new Trail({ id: 'test', points: [[0, 0, 420], [0, -90, 410], [5, -180, 405]], half: 1.4, rough: 0.2, bank: 0.4 });
function session() {
  const rider = new Rider(trail, false);
  const state = { wind: [2, -1], wet: 0.7, rain: 3 };
  for (let i = 0; i < 60; i++) rider.update(0.05, { ahead: 1, aside: 0.3 }, state);
  const practice = new Practice(rider, state, 1234);
  return { rider, state, practice };
}

test('a bike preset uses 2 pm Melbourne time in the selected season, including across daylight saving', () => {
  let sunTime;
  const sky = { sun(ms) { sunTime = ms; return { altitude: 40 }; } };
  const original = practiceWeather(sky);
  assert.equal(original.time, Date.parse('2026-12-27T14:00:00+11:00'));
  for (const { id, day: [m, d] } of SEASONS) {
    const state = practiceWeather(sky, false, [m, d]);
    const expected = Date.UTC(2026, m - 1, d, ['winter', 'autumn'].includes(id) ? 4 : 3);
    assert.equal(state.time, expected, id);
    assert.equal(sunTime, expected, 'weather and foliage use the same date');
    assert.deepEqual(state.wind, original.wind);
    assert.equal(state.wet, 0);
    state.wet = 0.95;
    const { rider } = session();
    const marker = new Practice(rider, state, state.time);
    marker.retry();
    assert.equal(marker.weather.time, expected);
    assert.equal(marker.weather.wet, 0.95);
  }
});

test('retries restore the rolling entry, weather and line exactly, independent of subsequent inputs', () => {
  const { rider, state, practice } = session();
  const pose = () => [rider.x, rider.y, rider.z, rider.heading, rider.speed, rider.sideSpeed, rider.fork, rider.shock];
  const start = pose();
  assert.ok(rider.speed > 3 && rider.x > 0.1);
  state.wet = state.wind[0] = 0;
  assert.equal(practice.weather.wet, 0.7);
  assert.deepEqual(practice.weather.wind, [2, -1]);
  assert.equal(practice.weather.time, 1234);
  const forward = () => rider.update(1, { ahead: 0, aside: 0 }, practice.weather);
  forward();
  const exit = pose();
  for (let i = 1; i <= 3; i++) {
    rider.update(0.5, { ahead: -1, aside: -1 }, state);
    practice.retry();
    assert.deepEqual(pose(), start);
    assert.equal(rider.retry, i);
    forward();
    assert.deepEqual(pose(), exit);
  }
});

test('adjustable entry speed keeps the heading and starts a fresh practice attempt, even after a fall', () => {
  const { rider, practice } = session();
  const heading = rider.heading, slip = rider.sideSpeed / rider.speed;
  rider.recovery = 1;
  rider.finished = true;
  practice.retry(36);
  assert.equal(rider.speed, 10);
  assert.equal(rider.heading, heading);
  assert.ok(Math.abs(rider.sideSpeed / rider.speed - slip) < Number.EPSILON);
  assert.equal(rider.recovery, 0);
  assert.ok(!rider.finished && rider.started);
});

test('a marker takes the run out of time trials, including when finishing without a retry', () => {
  const { rider } = session();
  const best = new Map();
  assert.equal(recordRun(best, rider), null);
  rider.finished = true;
  assert.equal(recordRun(best, rider), null);
  assert.equal(best.size, 0);
  const guided = new Rider(trail);
  guided.finished = true;
  assert.equal(recordRun(best, guided), null);
  const ground = Object.assign(() => 420, { roughness: () => 0.2 });
  const timed = new Rider(null, false, { ...trail.at(0), ground, race: new TimeTrial(trail) });
  timed.race.elapsed = 30;
  assert.equal(recordRun(best, timed), null);
  assert.equal(best.size, 0);
  timed.finished = true;
  assert.equal(recordRun(best, timed), 30);
  timed.race.elapsed += 4;
  assert.equal(recordRun(best, timed), 30);
  new Practice(timed, { wind: [0, 0] }, 100);
  assert.equal(recordRun(best, timed), null);
});

test('a speed adjustment can be undone without rounding the original speed or sideways velocity', () => {
  const { rider, state } = session();
  rider.speed = 9.999999999999998;
  rider.sideSpeed = 0.23;
  const p = new Practice(rider, state, 100);
  p.retry(45);
  p.retry();
  assert.equal(rider.sideSpeed, p.entry.sideSpeed);
  assert.equal(rider.speed, p.entry.speed);
});

test('markers need a grounded rolling start and cannot replace a good start during a crash or jump', () => {
  const { rider } = session();
  assert.equal(Practice.canMark(new Rider(trail)), false);
  assert.equal(Practice.canMark(rider), true);
  for (const key of ['airborne', 'recovery', 'finished']) {
    rider[key] = true;
    assert.equal(Practice.canMark(rider), false);
    rider[key] = false;
  }
  rider.walk = 0.4;
  assert.equal(Practice.canMark(rider), false);
});

test('retry gets back on the pedals immediately during a crash or a hike, restoring tyre slip', () => {
  const { rider, state } = session();
  rider.frontSlip = 0.24;
  Object.assign(rider, { stand: 0.72, setback: 0.1, sprint: 0.51 });
  const pin = new Practice(rider, state, 12);
  Object.assign(rider, { recovery: 1.4, fall: { elapsed: 0.2 }, frontSlip: 0, stand: 0, setback: 0, sprint: 1 });
  pin.retry();
  assert.ok(!rider.recovery && !rider.fall && rider.frontSlip === 0.24);
  assert.deepEqual([rider.stand, rider.setback, rider.sprint], [0.72, 0.1, 0.51]);
  Object.assign(rider, { pushing: true, walk: 1, blocked: true, remount: 0.1, stride: 3 });
  pin.retry();
  assert.ok(!rider.pushing && !rider.walk && !rider.blocked && !rider.remount && !rider.stride);
  rider.update(0.2, { ahead: 1, aside: 0 }, state);
  assert.ok(rider.distance > pin.entry.distance && rider.pedal > 0);
});

test('retry returns both wheels to their exact motion during a lift and clears a later reverse', () => {
  const ground = Object.assign(() => 400, { roughness: () => 0.15 });
  const p = new Rider(null, false, { x: 0, z: 0, heading: 0, ground });
  const air = { wind: [0, 0], wet: 0 };
  const lift = { ahead: 1, aside: 0, lift: true };
  p.update(1, lift, air);
  assert.ok(Practice.canMark(p) && p.wheelie > 0.1);
  const marker = new Practice(p, air, 1);
  const exit = () => {
    p.update(0.2, lift, air);
    return [p.wheelie, p.liftRate, p.wheel, p.rearWheel, p.crank, p.fork, p.shock, p.speed, p.z];
  };
  const first = exit();
  p.update(2, { ahead: -1, aside: 0 }, air);
  p.update(0.05, { ahead: 0, aside: 0 }, air);
  p.update(1, { ahead: -1, aside: 0 }, air);
  assert.ok(p.backing && !Practice.canMark(p));
  marker.retry();
  assert.ok(!p.reverse && !p.backing);
  assert.deepEqual(exit(), first);
});

test('a marker halfway through a drift restores the exact slide, steering and foot position', () => {
  const ground = Object.assign(() => 400, { roughness: () => 0.15 });
  const p = new Rider(null, false, { x: 0, z: 0, heading: 0, ground });
  const air = { wind: [2, 0], wet: 0.5 };
  const step = (aside, dab) => p.update(0.4, { ahead: 0, aside, dab }, air);
  p.speed = 10;
  p.started = true;
  step(1, true);
  const marker = new Practice(p, air, 10);
  assert.ok(marker.entry.dab > 0.8 && marker.entry.yawSlip > 0.08);
  const exit = () => {
    step(-1, false);
    return [p.x, p.y, p.z, p.heading, p.lean, p.steer, p.dab, p.yawSlip, p.speed, p.skid, p.crank, p.rearWheel];
  };
  const first = exit();
  step(-1, true);
  marker.retry();
  assert.deepEqual(exit(), first);
});
