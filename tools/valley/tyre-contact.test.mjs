import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { bikeGround } from '../../internal/valley/web/js/bike-ground.js';
import { slab } from '../../internal/valley/web/js/bike-obstacles.js';
import { Practice } from '../../internal/valley/web/js/bike-practice.js';
import { Rider } from '../../internal/valley/web/js/downhill.js';
import { chance } from '../../internal/valley/web/js/joinery.js';
import { mysticTrails, Trail } from '../../internal/valley/web/js/singletrack.js';
import { trailObstacles } from '../../internal/valley/web/js/trail-obstacles.js';
import { crossObstacle } from '../../internal/valley/web/js/tyre-contact.js';

const dry = { wet: 0, wind: [0, 0] };
const wood = { kind: 'log', x: 0, z: -4, dx: 0.7, dz: 0, radius: 0.082, height: 0.13 };
const rock = { ...wood, kind: 'rock', radius: 0.18, dx: 0 };
const stick = { ...wood, kind: 'stick', radius: 0.016, height: 0.023 };

function start(pieces, speed = 8, x = 0) {
  const ground = Object.assign(() => 400, { roughness: () => 0.2, obstacles: () => pieces });
  const rider = new Rider(null, false, { x, z: 0, heading: 0, ground });
  return Object.assign(rider, { speed, started: true });
}

function ride(p, seconds, input = {}, hz = 120) {
  const hits = [];
  let front = 0, rear = 0, high = 0, low = 0, fork = 0, shock = 0;
  for (let tick = 0; tick < Math.round(seconds * hz); tick++) {
    p.update(1 / hz, { ahead: 0, aside: 0, ...input }, dry);
    hits.push(...p.strikes);
    p.strikes.length = 0;
    high = Math.max(high, p.pitch);
    low = Math.min(low, p.pitch);
    front = Math.max(front, p.y - 400 + 0.63 * Math.sin(p.pitch));
    rear = Math.max(rear, p.y - 400 - 0.63 * Math.sin(p.pitch));
    fork = Math.max(fork, p.fork);
    shock = Math.max(shock, p.shock);
  }
  return { hits, front, rear, high, low, fork, shock, speed: p.speed };
}

test('a log rolls under the front then the rear tyre, working both springs without a false jump', () => {
  const p = start([wood]);
  const r = ride(p, 1.2);
  assert.deepEqual(r.hits.map(h => [h.kind, h.rear]), [['log', false], ['log', true]]);
  assert.ok(r.hits[1].tick - r.hits[0].tick >= 18);
  assert.ok(r.high > 0.09 && r.low < -0.09);
  for (const rise of [r.front, r.rear]) assert.ok(Math.abs(rise - wood.height) < 0.008, String(rise));
  assert.ok(r.fork > 0.1 && r.shock > 0.1);
  assert.ok(!p.airborne && !p.bestAir && !p.crashes && p.y === 400 && p.pitch === 0);
  assert.ok(Math.abs(p.fork - 0.04) < 0.001 && Math.abs(p.shock - 0.04) < 0.001);
});

test('small sticks tap, solid obstacles scrub speed, missing their ends has no cost', () => {
  const clear = ride(start([]), 1);
  const twig = ride(start([stick]), 1);
  const log = ride(start([wood]), 1);
  assert.ok(twig.hits.length === 2 && twig.hits.every(h => h.power < log.hits[0].power));
  assert.ok(clear.speed > twig.speed && twig.speed > clear.speed - 0.16);
  assert.ok(log.speed < twig.speed - 0.25 && log.speed > 0.74 * clear.speed);
  assert.deepEqual(ride(start([wood], 8, 0.85), 1), clear);
  assert.deepEqual(ride(start([rock], 8, 0.24), 1), clear, 'sidewall clears stone even within a wheel radius');
  assert.equal(ride(start([rock], 8, 0.12), 1).hits.length, 2);
  assert.equal(ride(start([{ ...wood, dz: 0.36 }], 8, 0.55), 1).hits.length, 2);
});

test('lifting the front skips one strike, a timed hop skips both and a low hop lands on the obstacle', () => {
  const p = start([wood], 6);
  const r = ride(p, 1, { ahead: 1, lift: true });
  assert.deepEqual(r.hits.map(h => h.rear), [true]);
  assert.ok(r.shock > 0.11 && p.wheelie > 0.25 && !p.bestAir);
  const over = charge => {
    const q = start([{ ...wood, z: -1.9 }], 9);
    q.charge = charge;
    return ride(q, 0.7);
  };
  assert.deepEqual(over(1).hits, []);
  assert.equal(over(0.32).hits[0]?.kind, 'log');
});

test('individual wheels cross even at low frame rates, with no second hit for an adjoining piece', () => {
  const pieces = [-1, 1].map(d => ({ ...stick, dx: 0.35, x: d * 0.35, id: 'one twig', height: 0.011 }));
  for (const hz of [15, 30, 120]) {
    const p = start(pieces, 22);
    const q = start(pieces, 22);
    const frame = ride(p, 0.4, {}, hz);
    const r = ride(q, 0.4);
    assert.deepEqual(frame.hits, r.hits);
    assert.deepEqual(r.hits.map(h => h.rear), [false, true]);
    for (const k of ['distance', 'speed', 'fork', 'shock']) assert.equal(p[k], q[k], k);
  }
});

test('a silent ride keeps a bounded strike queue and clears it on retry and remount', () => {
  const p = start([]);
  for (let tick = 1; tick <= 200; tick++) {
    p.ticks = tick;
    p.speed = 12;
    for (const rear of [false, true]) crossObstacle(p, null, { ...rock, id: tick, rise: 0.07 }, rear);
  }
  assert.ok(p.strikes.length <= 32);
  assert.deepEqual(p.strikes.slice(-2).map(h => [h.tick, h.rear]), [[200, false], [200, true]]);
  const mark = new Practice(p, dry, 0);
  mark.retry();
  assert.equal(p.strikes.length, 0);
  crossObstacle(p, null, { ...rock, id: 201, rise: 0.07 }, false);
  assert.equal(p.strikes.length, 1);
  p.mount(0);
  assert.equal(p.strikes.length, 0);
});

test('a narrow twig between successive wheel positions still reaches both tyres', () => {
  for (let i = 0; i <= 12; i++) {
    const p = start([{ ...stick, z: -4 - 0.02 * i, height: 0.009, radius: 0.007 }], 24);
    assert.deepEqual(ride(p, 0.26).hits.map(h => h.rear), [false, true], 'phase ' + i);
  }
});

test('a square front hit on a tall trunk can throw the rider, rolling slowly or lifting the nose clears it', () => {
  const log = { ...wood, radius: 0.216, height: 0.3, z: -7 };
  const fast = start([log], 11);
  ride(fast, 0.85);
  assert.equal(fast.fall?.kind, 'impact');
  const slow = start([log], 3);
  ride(slow, 3.6, { ahead: 1 });
  assert.ok(slow.distance > 8 && !slow.crashes);
  const lifted = start([log], 8);
  const r = ride(lifted, 1.3, { ahead: 1, lift: true });
  assert.ok(!lifted.crashes && lifted.distance > 8 && r.hits.length === 1 && r.hits[0].rear);
});

test('braking on wet timber uses up more grip than the same input on wet dirt', () => {
  const skid = pieces => {
    const p = start(pieces, 9);
    p.brake = 0.52;
    for (let i = 0; i < 2; i++) p.update(1 / 120, { ahead: -0.52, aside: 0 }, { ...dry, wet: 1 });
    return p.skid;
  };
  assert.ok(skid([{ ...wood, z: -0.63 }]) > skid([]) + 0.15);
});

test('a boulder above the front hub stops a slow approach and leaves room to back away', () => {
  const p = start([{ ...rock, radius: 0.72, height: 0.52 }], 1.5);
  ride(p, 2, { ahead: 0.1 });
  assert.ok(p.distance > 2 && p.distance < 3 && p.speed === 0 && !p.crashes);
  const z = p.z;
  ride(p, 1.5, { ahead: -1 });
  assert.ok(p.z > z + 0.8 && !p.crashes);
});

test('a practice start partway up a log resumes with the same compression and no repeat front strike', () => {
  const p = start([wood]);
  while (!p.strikes.length && p.distance < 4) p.update(1 / 120, { ahead: 0, aside: 0 }, dry);
  assert.equal(p.strikes[0].rear, false);
  const mark = new Practice(p, dry, 0);
  const a = ride(p, 0.18);
  mark.retry();
  assert.equal(p.strikes.length, 0);
  const b = ride(p, 0.18);
  assert.equal(b.hits.length, 1);
  assert.ok(b.hits[0].rear);
  for (const k of ['speed', 'rear', 'fork', 'shock']) assert.equal(b[k], a[k], k);
});

test('walking and backing over a branch follow its contour silently', () => {
  const p = start([{ ...wood, z: 1.3 }], 0);
  const r = ride(p, 2.5, { ahead: -1 });
  assert.ok(r.rear > 0.12 && r.front > 0.12 && p.reverse > 1);
  assert.ok(!r.hits.length && !p.crashes && !p.airborne && !p.bestAir);
});

test('the Wiggles log is physical on the same line in free and guided riding', () => {
  const file = new URL('../../internal/valley/web/model/features.json.gz', import.meta.url);
  const trails = mysticTrails(JSON.parse(gunzipSync(readFileSync(file)))).map(t => new Trail(t));
  const trail = trails.find(t => t.id === 'wiggles');
  const f = trailObstacles(trail, trails).find(o => o.kind === 'log');
  const viewer = { trails, dem: { at: () => 400 }, ground: { paint: { lift: () => 0 } } };
  const ground = bikeGround({ viewer });
  const at = f.distance - 1.6;
  for (const guided of [true, false]) {
    const rider = guided ? new Rider(trail, false) : new Rider(null, false, { ...trail.at(at), ground });
    if (guided) rider.mount(at);
    Object.assign(rider, { speed: 7, started: true });
    assert.deepEqual(ride(rider, 0.44).hits.map(s => s.kind), ['log', 'log']);
  }
});

test('a visible verge slab still has contact on the graded shoulder outside the dirt', () => {
  const t = new Trail({ points: [[0, 0, 400], [0, -100, 400], [0, -200, 400]], half: 1.1, rough: 0.7, bank: 0, style: 'Tech' });
  const viewer = {
    trails: [t], dem: { at: () => 400 },
    ground: { paint: { lift: () => 0, shape: (x, z, channel) => Number(channel === 3) } },
  };
  const ground = bikeGround({ viewer });
  let at;
  for (let i = 10; i < 80 && !at; i++) {
    const { half, roughness } = t.at(i);
    at = slab(t, i, half, roughness, chance(Math.floor((i + t.length) / 3)));
  }
  assert.ok(at);
  const p = new Rider(null, false, { x: at.x, z: at.z + 0.63, heading: 0, ground });
  assert.ok(p.tread?.front?.kind === 'rock' && p.tread.front.rise > 0.02);
});

test('an exposed creek cobble lifts the tyres but a fully buried or bridged stone cannot', () => {
  function run(y, decks = []) {
    const viewer = {
      decks, dem: { at: () => 400 }, ground: { paint: { lift: () => 0 } },
      stones: { tiles: [{ x: 0, z: 0, stones: new Float32Array([0, y, -4, 0.2, 399.8, 0.45]) }] },
    };
    const p = new Rider(null, false, { x: 0, z: 0, heading: 0, ground: bikeGround({ viewer }) });
    return ride(Object.assign(p, { speed: 8, started: true }), 1);
  }
  assert.deepEqual(run(400).hits.map(h => h.kind), ['rock', 'rock']);
  assert.deepEqual(run(399).hits, []);
  const bridge = run(400, [0, 402, 2, 0, 402, -12, 2]);
  assert.deepEqual(bridge.hits, []);
  assert.equal(bridge.front, 2);
});
