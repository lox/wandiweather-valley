import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { bikeGround, sealedRoads } from '../../internal/valley/web/js/bike-ground.js';
import { buildBridges } from '../../internal/valley/web/js/bridges.js';
import { decodeHeights } from '../../internal/valley/web/js/decode.js';
import { HeightGrid } from '../../internal/valley/web/js/dem.js';
import { Rider } from '../../internal/valley/web/js/downhill.js';
import { Explorer } from '../../internal/valley/web/js/explore.js';
import { Ground } from '../../internal/valley/web/js/ground.js';
import { THREE } from '../../internal/valley/web/js/gpu.js';
import { banks } from '../../internal/valley/web/js/ribbons.js';
import { mysticTrails, Trail } from '../../internal/valley/web/js/singletrack.js';
import { Solid } from '../../internal/valley/web/js/solid.js';

const model = file => readFileSync(new URL('../../internal/valley/web/model/' + file, import.meta.url));
const features = JSON.parse(gunzipSync(model('features.json.gz')));
const trails = mysticTrails(features).map(run => new Trail(run));

function valley(trails = [], decks = []) {
  // No renderer methods. A tyre query must never initiate a GPU readback.
  const ground = new Ground({}, {}, { cover: { width: 1, height: 1 }, textures: { ground: { means: [] } } });
  const viewer = { dem: { at: () => 400 }, trails, decks, ground, meadow: { wooded: x => x < -10 } };
  return Object.assign(Object.create(Explorer.prototype), { viewer });
}

test('free riding uses the cached road cut and falls back to grass or rougher woodland off the patch', () => {
  const explorer = valley();
  const sample = bikeGround(explorer);
  const values = new Uint16Array(24 * 24 * 4);
  for (let i = 0; i < values.length; i += 4) {
    values[i] = THREE.DataUtils.toHalfFloat(-0.25);
    values[i + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  explorer.viewer.ground.paint.patch = { window: [-1.5, -1.5], values };
  assert.equal(sample(0, 0), 399.75);
  assert.equal(sample(20, 0), 400);
  assert.ok(sample.roughness(0, 0) < sample.roughness(20, 0));
  assert.ok(sample.roughness(20, 0) < sample.roughness(-20, 0));
  explorer.viewer.ground.paint.patch = null;
  assert.equal(sample(0, 0), 400);
});

test('the gravel road at -417,4181 stays under both axles between asynchronous terrain updates', async () => {
  const { terrain: { core } } = JSON.parse(model('manifest.json'));
  const explorer = valley();
  const dem = explorer.viewer.dem = new HeightGrid(core, decodeHeights(gunzipSync(model(core.file)), core));
  const road = banks(features, [], dem);
  const { paint } = explorer.viewer.ground;
  const ground = bikeGround(explorer);
  const rider = new Rider(null, false, { x: -417, z: -4181, heading: 56 * Math.PI / 180, ground });
  paint.selectTrail(null, rider);
  const tile = paint.windows[0];
  tile.x = rider.x;
  tile.z = rider.z;
  // Fill the same half-float height and weight channels as the road shader. The
  // previous patch must carry the bike while a new read is in flight.
  let complete;
  paint.renderer.readRenderTargetPixelsAsync = async (rt, x, z, width, height, values, face, attachment) => {
    if (attachment === 0) return;
    const cell = tile.extent / (paint.size / 2);
    for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
      const a = tile.x - tile.extent / 2 + (x + i + 0.5) * cell;
      const b = tile.z - tile.extent / 2 + (z + j + 0.5) * cell;
      const surface = road(a, b), k = (j * width + i) * 4;
      values[k] = THREE.DataUtils.toHalfFloat(surface.y - dem.at(a, b));
      if (surface.road <= 0.4) values[k + 3] = THREE.DataUtils.toHalfFloat(1);
    }
    await new Promise(resolve => { complete = resolve; });
  };
  const arrive = async () => {
    if (!complete) return;
    complete();
    complete = null;
    await new Promise(setImmediate);
  };
  paint.readLift(rider.x, rider.z);
  await arrive();
  rider.mount(0);
  rider.speed = 12;
  let step = 0, pitch = 0;
  // 12 m/s, physics at 120 Hz, display at 60 Hz, one frame of read latency.
  for (let i = 1; i <= 140; i++) {
    const before = rider.y, angle = rider.pitch;
    rider.update(1 / 120, { ahead: 1, aside: 0 }, { wind: [0, 0], wet: 0 });
    step = Math.max(step, Math.abs(rider.y - before));
    pitch = Math.max(pitch, Math.abs(rider.pitch - angle));
    if (i % 2 === 0) {
      await arrive();
      paint.readLift(rider.x, rider.z);
    }
  }
  await arrive();
  assert.ok(rider.distance > 13.9 && !rider.bestAir && !rider.airborne && !rider.crashes);
  assert.ok(step < 0.005 && pitch < 0.005, `largest step ${step} m, pitch change ${pitch} rad`);
});

test('a rider crossing a bridge follows its sloping deck and can pass underneath from the bank', () => {
  const explorer = valley([], [-12, 402, 0, 12, 404, 0, 1]);
  const sample = bikeGround(explorer);
  assert.equal(sample(0, 0), 403);
  explorer.rider = { y: 403 };
  assert.equal(sample(6, 0.3), 403.5);
  assert.equal(sample(6, 2), 400);
  assert.ok(sample.roughness(6, 0) < sample.roughness(6, 2));
  explorer.rider.y = 400;
  assert.equal(sample(0, 0), 400);
});

test('a sloping deck carries the road grade through every join', () => {
  const deck = [];
  for (let i = 0; i < 14; i++) deck.push(2 * i, 402 + 0.125 * i, 0, 2 * i + 2, 402 + 0.125 * (i + 1), 0, 3.2);
  const sample = bikeGround(valley([], deck));
  for (let i = 0; i <= 2800; i++) {
    const x = i / 100;
    assert.ok(Math.abs(sample(x, 1.3) - (402 + x / 16)) < 0.0001, `step at ${x} m`);
  }
});

test('asphalt stays continuous across both ends of the Coronation Avenue bridge, clear of the creek and gravel', () => {
  const { terrain: { core } } = JSON.parse(model('manifest.json'));
  const dem = new HeightGrid(core, decodeHeights(gunzipSync(model(core.file)), core));
  const road = banks(features, [], dem);
  const bridges = features.bridges.filter(b => features.names[b.n] === 'Coronation Avenue');
  const { decks } = buildBridges({ ...features, bridges }, road, () => new Solid());
  const explorer = valley([], decks);
  explorer.viewer.dem = dem;
  explorer.viewer.ground.paint.lift = (x, z) => road(x, z).y - dem.at(x, z);
  explorer.viewer.sealed = sealedRoads(features);
  const ground = bikeGround(explorer);
  assert.equal(ground.seal(-417, -4181), 0);
  const heading = 126 * Math.PI / 180;
  let previous;
  for (let i = -2400; i <= 1400; i++) {
    const x = -275 + Math.sin(heading) * i / 100, z = -4146 - Math.cos(heading) * i / 100;
    const y = ground(x, z);
    if (previous) assert.ok(Math.abs(y - previous) < 0.005, `deck step at ${i} cm`);
    assert.equal(ground.seal(x, z), 1, `lost asphalt at ${i} cm`);
    previous = y;
  }
  assert.equal(ground.seal(-252.4, -4131.6), 1);
  explorer.rider = { y: 317 };
  assert.equal(ground.seal(-275, -4146), 0);
});

test('sealed road grip fades through the verge and gives way to an authored trail crossing', () => {
  const explorer = valley();
  explorer.viewer.sealed = { roads: [[[0, 50, 0, -50], 3]] };
  const ground = bikeGround(explorer);
  assert.equal(ground.seal(2, 0), 1);
  assert.ok(ground.seal(3, 0) > 0 && ground.seal(3, 0) < 1);
  assert.equal(ground.seal(4, 0), 0);
  const crossing = valley([new Trail({ half: 1, rough: 0.5, bank: 0, points: [[-10, 0, 400], [10, 0, 400]] })]);
  crossing.viewer.sealed = explorer.viewer.sealed;
  assert.equal(bikeGround(crossing).seal(0, 0), 0);
});

test('the same Mystic lips and banks are under both wheels even before the first paint patch arrives', () => {
  const jumps = trails.find(t => t.id === 'flight-school');
  const flow = trails.find(t => t.id === 'flowmingo');
  const sample = bikeGround(valley([jumps, flow]));
  const check = p => {
    assert.ok(Math.abs(sample(p.x, p.z) - p.y) < 0.025);
    assert.ok(Math.abs(sample.roughness(p.x, p.z) - p.roughness) < 0.025);
  };
  for (const f of jumps.features) check(jumps.at(f.distance));
  const bend = flow.samples.findIndex(p => p.bank > 0.4);
  assert.ok(bend > 0);
  for (const offset of [-0.9, 0, 0.9]) check(flow.at(bend * flow.step, offset));
});

test('free ride recovers the local trail in either direction across bends, crossings and angle wraps', () => {
  const sample = bikeGround(valley(trails));
  for (const trail of trails) {
    // Probe between the half-metre survey samples as well as both gates.
    for (let i = 0; i < trail.samples.length; i++) {
      const distance = Math.min(trail.length, (i ? i + 0.47 : 0) * trail.step);
      const side = i % 2 ? -1 : 1;
      const half = trail.at(distance).half;
      for (const d of [0, 0.85 * side, side * half, -side * (half + 0.55)]) {
        const p = trail.at(distance, d);
        for (const direction of [1, -1]) {
          const bearing = p.heading + (direction < 0 ? Math.PI : 0);
          const heading = Math.atan2(Math.sin(bearing), Math.cos(bearing));
          const line = sample.line(p.x, p.z, heading + 0.05 * side);
          assert.ok(line?.trail === trail, `${trail.name} at ${distance} m, offset ${d} m`);
          // Opposing legs of a switchback can share their outer 60 cm.
          // On a shared shoulder the closest leg must reconstruct this
          // same point, even when the rider now faces back up that leg.
          if (Math.abs(d) > half && Math.abs(line.offset) < Math.abs(d) - 0.0001) {
            const other = trail.at(line.distance, line.offset * line.direction);
            assert.ok(Math.hypot(other.x - p.x, other.z - p.z) < 0.0001);
            assert.ok(Math.abs(line.heading - heading) < 0.2);
            assert.equal(line.direction, -direction);
            continue;
          }
          assert.equal(line.direction, direction);
          assert.ok(Math.abs(line.heading - heading) < 0.0001);
          assert.ok(Math.abs(line.distance - distance) < 0.0001);
          assert.ok(Math.abs(line.offset - direction * d) < 0.0001);
          assert.ok(Math.abs(line.half - p.half) < 0.0001);
          assert.ok(Math.abs(line.curvature - direction * p.curvature) < 0.0001);
          assert.ok(Math.abs(line.bank - direction * p.bank) < 0.0001);
        }
      }
    }
  }
});

test('the strip between the two parallel legs of Flowmingo is a steep continuous bank', () => {
  const sample = bikeGround(valley(trails));
  const flow = trails.find(t => t.id === 'flowmingo');
  let previous, turns = 0, direction = 1;
  for (let i = 0; i <= 100; i++) {
    const p = flow.at(819, 1.1 + i / 100);
    const y = sample(p.x, p.z);
    if (i) assert.ok(Math.abs(y - previous) < 0.07, `step of ${y - previous} m at sample ${i}`);
    const line = sample.line(p.x, p.z, p.heading + 0.1);
    if (line.direction !== direction) turns++;
    if (i < 40) assert.equal(line.direction, 1);
    if (i > 55) assert.equal(line.direction, -1);
    direction = line.direction;
    previous = y;
  }
  assert.equal(turns, 1);
});

test('a free rider can leave the dirt, ride through the last gate and cross another trail', () => {
  const run = points => new Trail({ half: 1, rough: 0.2, bank: 0.3, points });
  const a = run([[0, 35, 410], [0, -35, 400]]);
  const b = run([[-35, 0, 410], [35, 0, 400]]);
  const sample = bikeGround(valley([a, b]));
  const north = sample.line(0.75, 0, 0.12);
  const west = sample.line(0.75, 0, -1.4);
  assert.equal(north.trail, a);
  assert.equal(west.trail, b);
  assert.equal(west.direction, -1);
  assert.equal(sample.line(0, -35.01, 0), null);
  assert.equal(sample.line(0, 35.01, 0), null);
  assert.equal(sample.line(1.7, 5, 0), null);
  assert.equal(sample.line(500, -500, 0), null);
  const explorer = valley([a], [-5, 407, 0, 5, 407, 0, 1]);
  const bridge = bikeGround(explorer);
  assert.equal(bridge.line(0, 0, 0), null, 'the rider on a bridge feels no pull from the trail underneath');
  explorer.rider = { y: 405 };
  assert.equal(bridge.line(0, 0, 0).trail, a);
});

test('the wheel crosses smoothly from the formed berm onto a cached shoulder', () => {
  const strip = { half: 1, bank: 0, roughness: 0.2 };
  const trail = { samples: [30, -30].map(z => ({ ...strip, x: 0, y: 401, z, heading: 0 })) };
  const explorer = valley([trail]);
  const sample = bikeGround(explorer);
  // At a tight bend a neighbouring triangle can put the cached surface
  // several centimetres below the smooth cross-section.
  const values = new Uint16Array(24 * 24 * 4);
  for (let i = 0; i < values.length; i += 4) values[i] = THREE.DataUtils.toHalfFloat(0.875);
  explorer.viewer.ground.paint.patch = { window: [0, -1.5], values };
  assert.ok(Math.abs(sample(1.501, 0) - sample(1.499, 0)) < 0.001);
  assert.equal(sample(2.1, 0), 400.875);
});

test('a tyre sweeping through a tight Mystic berm follows the bank without jumps between triangles', () => {
  for (const trail of trails) {
    const sample = bikeGround(valley([trail]));
    for (const [i, p] of trail.samples.entries()) {
      if (Math.abs(p.curvature) < 0.14) continue;
      for (const d of [-trail.half, 0, trail.half]) {
        for (const f of [0.02, 0.47, 0.98]) {
          const at = trail.at((i + f) * trail.step, d);
          assert.ok(Math.abs(sample(at.x, at.z) - at.y) < 0.001, `${trail.name} section ${i}, offset ${d} m`);
        }
      }
    }
  }
});

test('the Old English crossing has no vertical step as the tyre reaches the other shoulder', () => {
  const sample = bikeGround(valley(trails));
  const flow = trails.find(t => t.id === 'flowmingo');
  for (const offset of [-1, 0, 1]) {
    let previous;
    for (let i = 0; i < 1500; i++) {
      const p = flow.at(2500 + i / 100, offset);
      const y = sample(p.x, p.z);
      if (i) assert.ok(Math.abs(y - previous) < 0.018, `step of ${y - previous} m at sample ${i}`);
      previous = y;
    }
  }
});

test('both tyres roll across either end of each Mystic survey without a step in the terrain', () => {
  const { terrain: { core } } = JSON.parse(model('manifest.json'));
  const explorer = valley(trails);
  explorer.viewer.dem = new HeightGrid(core, decodeHeights(gunzipSync(model(core.file)), core));
  const sample = bikeGround(explorer);
  for (const trail of trails) {
    for (const sign of [-1, 1]) {
      const p = trail.at(sign < 0 ? 0 : trail.length);
      const at = d => sample(p.x + sign * d * Math.sin(p.heading), p.z - sign * d * Math.cos(p.heading));
      let previous = at(-0.65);
      for (let i = -64; i <= 100; i++) {
        const y = at(i / 100);
        assert.ok(Math.abs(y - previous) < 0.012, `${trail.name} gate ${sign} at ${i} cm, height changed by ${y - previous}`);
        previous = y;
      }
      const pitch = Math.atan((at(0.63) - at(-0.63)) / 1.26);
      assert.ok(Math.abs(pitch) < 0.5, `${trail.name} pitch ${pitch} at gate ${sign}`);
    }
  }
});

test('where two runs end together their tapers meet the bare hillside', () => {
  const run = z => new Trail({ half: 1, rough: 0, bank: 0, points: [[0, z, 405], [0, 0, 403]] });
  const sample = bikeGround(valley([run(3), run(5)]));
  assert.equal(sample(0, -4), 400);
  assert.ok(Math.abs(sample(0, -3.999) - 400) < 0.001);
});

test('overlapping shoulders on tight switchbacks and truncated map coordinates never drop the rider through the trail', () => {
  const explorer = valley(trails);
  for (const trail of trails) {
    const sample = bikeGround(explorer, trail);
    for (let i = 0; i < trail.samples.length; i++) {
      for (const d of [-0.8, 0, 0.8]) {
        const p = trail.at(i * trail.step, d);
        const y = sample(p.x, p.z);
        assert.ok(Math.abs(p.y - y) < 0.15, `${trail.name} section ${i} at ${d} m: ${y}, expected ${p.y}`);
      }
    }
  }
});

test('crossings follow the selected line and the trail shoulder blends back into the hillside', () => {
  // Use level, constant-width sections here. Trail adds rock gardens
  // and changes in width even to a perfectly straight survey.
  const strip = { half: 1, bank: 0, roughness: 0.2 };
  const a = { samples: [30, -30].map(z => ({ ...strip, x: 0, y: 401, z, heading: 0 })) };
  const b = { samples: [-30, 30].map(x => ({ ...strip, x, y: 402, z: 0, heading: Math.PI / 2 })) };
  const explorer = valley([a, b]);
  const sample = bikeGround(explorer);
  assert.equal(sample(0, 0), 402);
  assert.equal(bikeGround(explorer, a)(0, 0), 401);
  assert.equal(sample(0, -15), 401);
  assert.ok(sample(2.25, -15) > 400 && sample(2.25, -15) < 401);
  assert.equal(sample(3, -15), 400);
  assert.ok(sample.roughness(2, -15) > sample.roughness(0, -15));
  const bridge = bikeGround(valley([a], [-6, 402, 0, 6, 402, 0, 1]));
  assert.equal(bridge(0, 0), 402);
  assert.equal(bridge(0, 2), 401, 'the entry does not disappear as the bike approaches the bridge');
});
