import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { Rider } from '../../internal/valley/web/js/downhill.js';
import { recordRun } from '../../internal/valley/web/js/bike-practice.js';
import { TimeTrial } from '../../internal/valley/web/js/bike-trial.js';
import { mysticTrails, Trail } from '../../internal/valley/web/js/singletrack.js';

const features = JSON.parse(gunzipSync(readFileSync(new URL('../../internal/valley/web/model/features.json.gz', import.meta.url))));
const trails = mysticTrails(features).map(run => new Trail(run));
const straight = new Trail({ points: [[0, 0, 410], [0, -100, 400]], half: 1.2, rough: 0, bank: 0 });

test('all Mystic gates count once after riding the selected line, including its lead-in and jumps', () => {
  for (const trail of trails) {
    const trial = new TimeTrial(trail);
    assert.equal(trial.trail, trail);
    assert.equal(trial.distance, trail.start);
    for (let s = trail.start; s < trail.length; s += 0.15) {
      assert.equal(trial.update(trail.at(s)), false, trail.name);
      assert.ok(!trial.offCourse && Math.abs(trial.distance - s) < 0.001, `${trail.name} at ${s} m`);
    }
    assert.ok(trial.update(trail.at(trail.length)), trail.name);
    assert.equal(trial.distance, trail.length);
    assert.equal(trial.update(trail.at(trail.length)), false);
  }
});

test('course distance follows actual progress, including backtracking, with room to ride the shoulder', () => {
  const trial = new TimeTrial(straight);
  for (const s of [0, 1, 2, 3, 4, 3, 2, 1, 0]) {
    const rider = Object.freeze({ x: 1.6, z: -s, distance: 999 });
    assert.equal(trial.update(rider), false);
    assert.ok(!trial.offCourse && Math.abs(trial.distance - s) < 0.001);
  }
  trial.update({ x: 0, z: 0.5 });
  assert.equal(trial.distance, straight.start);
});

test('leaving the trail freezes progress until the rider returns near the exit or resets to a marker', () => {
  const trial = new TimeTrial(straight);
  trial.reset(25);
  for (const [x, z] of [[7, -25], [0, -50], [0, -99], [0, -101]]) {
    assert.equal(trial.update({ x, z }), false);
    assert.ok(trial.offCourse);
    assert.equal(trial.distance, 25);
  }
  trial.update({ x: 1, z: -26 });
  assert.ok(!trial.offCourse && Math.abs(trial.distance - 26) < 0.001);
  trial.update({ x: 8, z: -27 });
  trial.reset(15);
  assert.ok(!trial.offCourse && trial.distance === 15);
  trial.update({ x: 0, z: -16 });
  assert.ok(!trial.offCourse && Math.abs(trial.distance - 16) < 0.001);
});

test('cutting across the narrow gap between legs of Flowmingo cannot skip a switchback', () => {
  const trail = trails.find(t => t.id === 'flowmingo');
  const trial = new TimeTrial(trail);
  // The two legs run just over three metres apart but are 73 m apart along the trail.
  trial.reset(818.45);
  for (let s = 891.45; s < 902; s += 0.1) trial.update(trail.at(s));
  assert.ok(trial.offCourse && trial.distance < 830);
});

test('finish requires a forward crossing between the posts, even when the next tick lands outside', () => {
  const trial = new TimeTrial(straight);
  const limit = straight.at(straight.length).half + 0.38;
  trial.reset(straight.length - 1);
  const move = (offset, past) => trial.update({ x: offset, z: -straight.length - past });
  assert.equal(move(limit + 0.1, -0.1), false);
  assert.equal(move(limit + 0.1, 0.1), false);
  assert.ok(trial.offCourse && trial.distance < straight.length);
  assert.equal(move(0, 0.1), false, 'moving sideways beyond the line');
  assert.equal(move(0, -0.1), false, 'backwards');
  assert.ok(!trial.offCourse);
  assert.equal(move(limit - 0.1, -0.05), false);
  assert.ok(move(limit + 0.1, 0.15), 'crossed the line inside the post');
});

test('a curved finish counts a crossing after the bike projects to the end near one post', () => {
  const trail = new Trail({ points: [[0, 0, 410], [0, -20, 408], [1, -21, 407.8]], half: 1.2, rough: 0, bank: 0 });
  const trial = new TimeTrial(trail);
  // Ride parallel to the gate normal, 13 cm inside the right post.
  // The last half-metre of centreline bends further right than the gate.
  const line = trail.at(trail.length, trail.samples.at(-1).half + 0.25);
  const point = past => ({
    x: line.x + past * Math.sin(line.heading),
    z: line.z - past * Math.cos(line.heading),
  });
  trial.reset(trail.length - 0.2, point(-0.2));
  assert.equal(trial.update(point(-0.05)), false);
  assert.equal(trial.distance, trail.length, 'projection reaches the endpoint before the gate');
  assert.equal(trial.update(point(0.05)), true);
  assert.equal(trial.update(point(-0.05)), false);
  assert.equal(trial.update(point(0.05)), false, 'one finish per run');
  trial.reset(trail.length, point(-0.05));
  assert.equal(trial.update(point(0.05)), true, 'retry from a marker just short of the gate');
});

test('retrying an off-centre marker next to the finish preserves the actual crossing point', () => {
  const trial = new TimeTrial(straight);
  const distance = straight.length - 0.05;
  const rider = straight.at(distance, straight.at(straight.length).half + 0.5);
  trial.reset(distance, rider);
  rider.z -= 0.2;
  assert.equal(trial.update(rider), false, 'the rider still missed the post');
  assert.ok(trial.offCourse && trial.distance === distance);
});

test('the clock stops at the finish tick and credits a sub-frame start only once', () => {
  const race = new TimeTrial(straight);
  const entry = straight.at(0);
  const ground = Object.assign(() => entry.y, { roughness: () => 0 });
  const rider = new Rider(null, false, { ...entry, race, ground });
  const pedal = { ahead: 1, aside: 0 };
  const air = { wet: 0, wind: [0, 0] };
  rider.update(0.003, pedal, air);
  assert.equal(rider.time, 0.003);
  rider.update(0.097, pedal, air, 0.497);
  assert.equal(rider.time, 0.5);
  rider.z = -straight.length + 0.01;
  rider.speed = 10;
  race.reset(straight.length - 0.01, rider);
  rider.update(0.1, pedal, air);
  assert.ok(rider.finished);
  assert.ok(Math.abs(rider.time - (0.5 + 1 / 120)) < 1e-9);
  const result = recordRun(new Map(), rider);
  rider.update(0.1, pedal, air, 6);
  assert.equal(rider.time, result);
});
