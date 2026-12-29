import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { bikeGround } from '../../internal/valley/web/js/bike-ground.js';
import { decodeHeights } from '../../internal/valley/web/js/decode.js';
import { HeightGrid } from '../../internal/valley/web/js/dem.js';
import { Rider } from '../../internal/valley/web/js/downhill.js';
import { THREE, vec3 } from '../../internal/valley/web/js/gpu.js';
import { RideView } from '../../internal/valley/web/js/ride.js';
import { banks } from '../../internal/valley/web/js/ribbons.js';
import { mysticTrails, Trail } from '../../internal/valley/web/js/singletrack.js';
import { trailObstacles } from '../../internal/valley/web/js/trail-obstacles.js';

const model = file => readFileSync(new URL('../../internal/valley/web/model/' + file, import.meta.url));
const { terrain: { core } } = JSON.parse(model('manifest.json'));
const dem = new HeightGrid(core, decodeHeights(gunzipSync(model(core.file)), core));
const trails = mysticTrails(JSON.parse(gunzipSync(model('features.json.gz')))).map(t => new Trail(t));
const dt = 1 / 60;

function assist(name) {
  const p = new Rider(trails.find(t => t.name === name));
  const frames = [];
  for (let i = 0; i < 6000 && !p.finished; i++) {
    p.update(dt, { ahead: i ? 0 : 1, aside: 0 }, { wind: [0, 0], wet: 0 });
    frames.push({ ...p });
  }
  assert.ok(p.finished && !p.crashes);
  return frames;
}

const flight = assist('Flight School'), wiggles = assist('Wiggles');
const ground = banks({ roads: [], bridges: [], creeks: [], trails }, [], dem);
const dirt = bikeGround({ viewer: { dem, trails, ground: { paint: { lift: () => 0 } } } });

// Give both cameras the same tyre path, but make the free rider find
// the line from the dirt as if the player had steered it themselves.
function freeRide(frames) {
  return frames.map(p => ({ ...p, trail: null, ground: dirt }));
}

function chase(frames, aspect, inspect) {
  const camera = new THREE.PerspectiveCamera(62, aspect, 0.15, 260000);
  const viewer = { camera, scene: new THREE.Scene(), post: {}, yaw: 0, pitch: 0, dem, ground: { paint: {} } };
  const view = new RideView(viewer);
  view.open(frames[0], false);
  for (const [i, p] of frames.entries()) {
    view.follow(p, dt, false, 0);
    viewer.post.reset = false;
    inspect(viewer, i);
  }
}

// A landing inside the frustum can still be hidden by the rider. Project
// the posed triangles, then check whether the sightline passes through one.
function obstruction({ camera, pitch, yaw, roll, tracked }, target) {
  camera.rotation.set(pitch, -yaw, roll, 'YXZ');
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const point = vec3(target.x, target.y, target.z);
  // Check the shaped lips and cut banks too. Stop just short of the
  // actual contact, where the sightline necessarily meets the dirt.
  const ray = vec3();
  for (let k = 1; k <= 38; k++) {
    ray.copy(camera.position).lerp(point, k / 40);
    if (ray.y < ground(ray.x, ray.z).y) return 'behind terrain';
  }
  point.project(camera);
  assert.ok(Number.isFinite(point.lengthSq()), 'camera must project a finite point');
  if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) >= 1) return 'off screen';

  const { index, attributes: { joint, position } } = tracked.geometry;
  const transforms = tracked.material.uniforms.uJoint.value.map(m => new THREE.Matrix4()
    .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(tracked.matrixWorld).multiply(m));
  const v = vec3(), vertices = new Float32Array(3 * position.count);
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(transforms[joint.getX(i)]).sub(point).toArray(vertices, 3 * i);
  }
  const edge = (a, b) => vertices[a] * vertices[b + 1] - vertices[b] * vertices[a + 1];
  const order = index.array;
  for (let i = 0; i < order.length; i += 3) {
    const a = 3 * order[i], b = 3 * order[i + 1], c = 3 * order[i + 2];
    const x = edge(a, b), y = edge(b, c), z = edge(c, a);
    if (x * y > 0 && y * z > 0 && vertices[a + 2] < 0 && vertices[b + 2] < 0 && vertices[c + 2] < 0) return 'behind rider';
  }
}

function visible(frames, checks) {
  const missed = [];
  for (const aspect of [1.6, 390 / 844]) {
    chase(frames, aspect, (viewer, i) => {
      for (const [frame, target, label] of checks) {
        if (i !== frame) continue;
        const reason = obstruction(viewer, target);
        if (reason) missed.push([label, aspect > 1 ? 'wide' : 'portrait', reason]);
      }
    });
  }
  assert.deepEqual(missed, []);
}

test('Flight School shows the downslope at each lip and the eventual touchdown before landing', () => {
  const checks = [];
  const { trail } = flight[0];
  for (const { distance } of trail.features) {
    // The downslope starts after the 2–3 m deck. Aim halfway down the ramp.
    const lip = flight.findIndex(p => p.distance >= distance - 1);
    checks.push([lip, trail.at(distance + 5), 'ramp ' + Math.round(distance)]);
  }
  let takeoff;
  for (const [i, p] of flight.entries()) {
    if (p.airborne && !flight[i - 1]?.airborne) takeoff = i;
    if (p.airborne || !flight[i - 1]?.airborne || i - takeoff < 0.1 / dt) continue;
    checks.push([takeoff, p, 'takeoff ' + Math.round(p.distance)], [i - 0.5 / dt, p, 'approach ' + Math.round(p.distance)]);
  }
  assert.ok(checks.length > trail.features.length);
  visible(flight, checks);
  visible(freeRide(flight), checks);
});

test('the Wiggles start leaves room on the cut trail for the chase camera behind the rear tyre', () => {
  const { trail } = wiggles[0];
  const gate = trail.at(trail.start);
  for (const first of [wiggles[0], freeRide(wiggles)[0]]) {
    for (const aspect of [1.6, 390 / 844]) {
      chase([first], aspect, ({ camera }) => {
        const dx = camera.position.x - gate.x, dz = camera.position.z - gate.z;
        const back = dz * Math.cos(gate.heading) - dx * Math.sin(gate.heading);
        assert.ok(back < trail.start, 'camera must clear the bank at the start of the survey');
      });
    }
  }
});

test('Wiggles keeps the exit visible at the apex and half a second before it', () => {
  const checks = [];
  // The four turns exceeding 100 degrees in a 16 m arc of the mapped line.
  for (const distance of [20.5, 160.5, 421.5, 444]) {
    const apex = wiggles.findIndex(p => p.distance >= distance);
    const exit = wiggles.find(p => p.distance >= distance + 8);
    const entry = wiggles.find(p => p.distance >= distance - 8);
    assert.ok(Math.abs(exit.heading - entry.heading) > 100 * Math.PI / 180);
    checks.push([apex, exit, 'apex ' + distance], [apex - 0.5 / dt, exit, 'approach ' + distance]);
  }
  visible(wiggles, checks);
  visible(freeRide(wiggles), checks);
});

test('the line over the first Wiggles log is visible past the helmet on approach', () => {
  const { trail } = wiggles[0];
  const log = trailObstacles(trail, trails).find(f => f.kind === 'log');
  const crown = { ...log, y: log.y + log.height };
  const checks = [9, 7, 5, 4].map(d => [
    wiggles.findIndex(p => p.distance >= log.distance - d), crown, d + ' m from the log',
  ]);
  const frames = wiggles.slice(0, checks.at(-1)[0] + 1);
  visible(frames, checks);
  visible(freeRide(frames), checks);
});

test('a full stroke of fork and shock cannot perturb the chase horizon', () => {
  for (const frames of [flight, wiggles, freeRide(flight), freeRide(wiggles)]) {
    const angles = [];
    chase(frames, 1.6, v => angles.push([v.pitch, v.roll]));
    const chatter = frames.map((p, i) => ({ ...p, fork: i % 2 ? 0 : 0.16, shock: i % 2 ? 0.16 : 0 }));
    chase(chatter, 1.6, (v, i) => {
      assert.equal(v.pitch, angles[i][0]);
      assert.equal(v.roll, angles[i][1]);
    });
  }
});

test('speed brings the verge past faster on a straight without tipping the horizon or zooming under reduced motion', () => {
  const trail = new Trail({ points: [[0, 0, 400], [0, -50, 400], [0, -100, 400]], half: 1.4, rough: 0, bank: 0 });
  const rider = new Rider(trail);
  rider.mount(30);
  const camera = new THREE.PerspectiveCamera(62, 1.6, 0.15, 260000);
  const viewer = { camera, scene: new THREE.Scene(), post: {}, yaw: 0, pitch: 0, dem: { at: () => 400 }, ground: { paint: {} } };
  const view = new RideView(viewer);
  const measure = (speed, calm = false) => {
    rider.speed = speed;
    view.open(rider, calm);
    camera.rotation.set(viewer.pitch, -viewer.yaw, viewer.roll, 'YXZ');
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // Track one patch of dirt through the same quarter metre of travel at
    // every speed. A lens change alone adds little motion near the edge.
    const start = vec3(0.7, -0.7, 0);
    const ray = start.clone().unproject(camera).sub(camera.position);
    const patch = camera.position.clone().addScaledVector(ray, (400 - camera.position.y) / ray.y);
    camera.position.z -= 0.25;
    camera.updateMatrixWorld();
    const shift = patch.project(camera).sub(start);
    return { sweep: Math.hypot(shift.x, shift.y), pitch: viewer.pitch, fov: camera.fov };
  };
  const gate = measure(0), rolling = measure(7), fast = measure(12);
  assert.ok(gate.sweep < rolling.sweep && rolling.sweep < fast.sweep);
  assert.ok(fast.sweep > 1.5 * gate.sweep, `verge moves ${fast.sweep / gate.sweep} times as far on a fast straight`);
  assert.ok(Math.abs(fast.pitch - gate.pitch) < Math.PI / 180, 'horizon stays within one degree');
  assert.deepEqual(measure(12, true), gate);
});

function offTrail() {
  const camera = new THREE.PerspectiveCamera(62, 1.6, 0.15, 260000);
  const selected = [];
  const viewer = {
    camera, scene: new THREE.Scene(), post: {}, yaw: 0, pitch: 0,
    dem: { at: () => 400 }, ground: { paint: { selectTrail: trail => selected.push(trail) } },
  };
  const p = { ...flight[0], trail: null, distance: 0, x: 0, y: 400, z: 0, heading: 0, pitch: 0, speed: 0 };
  return { viewer, p, view: new RideView(viewer), selected };
}

test('rolling the front then rear wheel over a log keeps the eyes on the slope in both views', () => {
  for (const firstPerson of [true, false]) {
    const { viewer, view, p } = offTrail();
    view.firstPerson = firstPerson;
    view.open(p, false);
    viewer.post.reset = false;
    const pitch = viewer.pitch, eye = viewer.camera.position.clone();
    for (const sign of [1, -1]) {
      Object.assign(p, { pitch: sign * 0.12, y: 400.075, tread: { grade: 0, lift: 0.075 } });
      for (let i = 0; i < 4; i++) view.follow(p, dt, false, 0);
      assert.ok(Math.abs(viewer.pitch - pitch) < 0.01, 'keep the horizon steady');
      assert.ok(eye.distanceTo(viewer.camera.position) < 0.085, 'no lurch with the bars');
    }
  }
});

test('the raised front wheel reads separately from the rear without losing the line ahead', () => {
  for (const aspect of [1.6, 0.5]) {
    const { viewer, p, view } = offTrail();
    const { camera } = viewer;
    camera.aspect = aspect;
    viewer.ground.shared = { uBike: { value: new THREE.Vector4() }, uFrontLift: { value: 0 } };
    Object.assign(p, { speed: 6, wheelie: 0.48, fork: 0, shock: 0.075 });
    view.open(p, false);
    camera.rotation.set(viewer.pitch, -viewer.yaw, viewer.roll, 'YXZ');
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const hub = name => vec3().setFromMatrixPosition(view.mesh.userData.bones[name]).applyMatrix4(view.mesh.matrixWorld).project(camera);
    const front = hub('front'), rear = hub('rear');
    assert.ok(Math.abs(front.x - rear.x) > 0.055, 'see the front axle clear of the rear tyre');
    assert.ok(front.y > rear.y && Math.abs(rear.x) < 0.66);
    assert.ok(Math.abs(vec3(0, 400, -8).project(camera).x) < 0.55);
    assert.ok(viewer.ground.shared.uFrontLift.value > 0.5);
    view.close(p);
    assert.equal(viewer.ground.shared.uFrontLift.value, 0);
  }
});

test('the bike rocks under a standing sprint without swinging the handlebar camera', () => {
  const { viewer, view, p } = offTrail();
  view.firstPerson = true;
  Object.assign(p, { stand: 1, speed: 7, pedal: 1, lean: 0.1, pitch: 0.16, heading: 0.7 });
  for (const calm of [false, true]) {
    p.crank = 0;
    view.open(p, calm);
    const eye = viewer.camera.position.clone(), tilt = view.mesh.rotation.z;
    p.crank = Math.PI;
    view.follow(p, dt, calm, 0);
    assert.ok(Math.abs(tilt - view.mesh.rotation.z) > 0.1);
    assert.ok(eye.distanceTo(viewer.camera.position) < 0.001, 'keep the eyes steady between power strokes');
  }
});

test('falling or dismounting keeps rider and bike in frame, then restores the chosen view', () => {
  for (const aspect of [1.6, 0.5]) {
    const { viewer, view, p } = offTrail();
    const { camera } = viewer;
    camera.aspect = aspect;
    view.firstPerson = true;
    view.open(p, false);
    viewer.post.reset = false;
    for (const walking of [true, false]) {
      p.walk = walking ? 1 : 0;
      p.fall = walking ? null : { kind: 'impact', power: 0.95, duration: 2.3, elapsed: 0.61, side: 1 };
      p.recovery = p.fall ? 1.69 : 0;
      for (let i = 0; i < 30; i++) view.follow(p, dt, false, 0);
      assert.ok(view.firstPerson && camera.position.z > 2.5);
      assert.ok(view.mesh.geometry.drawRange.count === Infinity);
      camera.rotation.set(viewer.pitch, -viewer.yaw, viewer.roll, 'YXZ');
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const { bones } = view.mesh.userData;
      for (const name of ['helmet', 'torso', 'front', 'rear', 'shoe-1', 'shoe1']) {
        const v = vec3().setFromMatrixPosition(bones[name]).applyMatrix4(view.mesh.matrixWorld).project(camera);
        assert.ok(Math.abs(v.x) < 0.91 && Math.abs(v.y) < 0.91, name);
      }
    }
    p.fall = null;
    p.recovery = 0;
    view.follow(p, dt, false, 0);
    assert.ok(Math.abs(camera.position.z) < 1 && view.firstPerson);
  }
});

test('both tyres stay framed while pushing up Mystic DH in a wide window', () => {
  const spot = trails.find(t => t.id === 'mystic-dh').at(341);
  const p = new Rider(null, false, { ...spot, heading: spot.heading + Math.PI, ground: dirt });
  p.update(3, { ahead: 1, aside: 0 }, { wind: [0, 0], wet: 0 });
  chase([p], 16 / 9, ({ camera, yaw, pitch, roll, tracked }) => {
    camera.rotation.set(pitch, -yaw, roll, 'YXZ');
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    for (const z of [-0.63, 0.63]) {
      const point = vec3(0, 0, z).applyMatrix4(tracked.matrixWorld).project(camera);
      assert.ok(Math.abs(point.y) < 0.89, `tyre at ${point.y}`);
    }
  });
});

test('free riding leaves ground reads to the normal frame after the new location has been painted', () => {
  const { viewer, p, view } = offTrail();
  const paint = viewer.ground.paint;
  paint.readLift = () => assert.fail('premature read of the previous ground patch');
  paint.selectTrail = (trail, rider) => { paint.contact = rider; };
  view.open(p, false);
  assert.equal(paint.contact, p);
  view.close(p);
  assert.ok(!paint.contact);
});

test('free chase looks through a carve, follows a change of edge and settles on the exit', () => {
  const { viewer, p, view } = offTrail();
  p.speed = 9;
  p.heading = Math.PI - 0.2;
  view.open(p, false);
  viewer.post.reset = false;
  const lead = () => Math.sin(viewer.yaw - p.heading);
  const step = rate => {
    const heading = p.heading + rate * dt;
    p.heading = Math.atan2(Math.sin(heading), Math.cos(heading));
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z -= Math.cos(p.heading) * p.speed * dt;
    const previous = viewer.yaw;
    view.follow(p, dt, false, 0);
    assert.ok(Math.abs(previous - viewer.yaw) < 2 * dt, 'no camera whip when the rider changes direction');
  };
  for (const sign of [1, -1]) {
    for (let i = 0; i < 20; i++) step(sign * 0.75);
    assert.ok(sign * lead() > 0.03 && sign * lead() < 0.15, 'look a few degrees into the bend');
  }
  for (let i = 0; i < 20; i++) step(0);
  assert.ok(Math.abs(lead()) < 0.01, 'look straight down the exit after steering releases');
});

test('after a foot pivot the rider can judge the new direction before pedalling away', () => {
  const { viewer, p, view } = offTrail();
  view.open(p, false);
  viewer.post.reset = false;
  for (let i = 0; i < 30; i++) {
    p.heading += 2.5 * dt;
    view.follow(p, dt, false, 0);
  }
  assert.ok(Math.abs(viewer.yaw - p.heading) < 5 * Math.PI / 180);
  for (let i = 0; i < 6; i++) view.follow(p, dt, false, 0);
  assert.ok(Math.abs(viewer.yaw - p.heading) < Math.PI / 180);
});

test('the chase eye sees the direction of a slide without rotating as far as the frame', () => {
  const { viewer, p, view } = offTrail();
  p.speed = 10;
  p.yawSlip = 0.3;
  const tyre = new THREE.Vector4();
  viewer.ground.shared = { uBike: { value: tyre } };
  view.open(p, false);
  assert.equal(tyre.z, p.heading + p.yawSlip);
  assert.ok(viewer.yaw > 0.025 && viewer.yaw < 0.15);
  view.open(p, true);
  assert.equal(viewer.roll, 0);
  assert.ok(Math.abs(viewer.yaw - p.heading) < 1e-9);
});

test('a whip in the air keeps the landing in the same direction in both views', () => {
  const { viewer, p, view } = offTrail();
  p.speed = 12;
  p.airborne = true;
  p.height = 0.3;
  p.y += p.height;
  for (const first of [false, true]) {
    if (first) view.switchView();
    p.yawSlip = 0;
    view.open(p, false);
    viewer.post.reset = false;
    for (const slip of [-0.32, 0.32]) {
      p.yawSlip = slip;
      view.follow(p, dt, false, 0);
      assert.ok(Math.abs(viewer.yaw - p.heading) < 1e-9);
    }
  }
});

test('free chase peeks past the rider at a lip but leaves a crossing or departure alone', () => {
  const { viewer, p, view } = offTrail();
  const trail = new Trail({ points: [[0, 0, 400], [0, -30, 400], [0, -60, 400]], half: 1.4, rough: 0, bank: 0 });
  trail.features.push({ type: 'Tabletop', distance: 30 });
  const line = { trail, distance: 30, direction: 1, heading: 0, offset: 0, half: 1.4 };
  p.ground = Object.assign(() => 400, { line: () => line });
  p.z = -30;
  p.speed = 11;
  view.open(p, false);
  assert.ok(Math.abs(viewer.camera.position.x) > 0.8, 'clear view beside the helmet');
  assert.ok(Math.abs(viewer.yaw) < 0.18, 'keep the landing near the middle for steering');
  for (const [speed, offset, heading] of [[0, 0, 0], [11, 1.9, 0], [11, 0, 1.5]]) {
    p.speed = speed;
    line.offset = offset;
    line.heading = heading;
    view.open(p, false);
    assert.ok(Math.abs(viewer.yaw) < 1e-9 && Math.abs(viewer.camera.position.x) < 1e-9);
  }
});

test('a fast straight run past a switchback does not snap the portrait camera to its exit', () => {
  const start = wiggles[0].trail.at(0);
  // Deliberately ride through the first hairpin without turning. At
  // 13 m/s the tyres cannot follow it, so the player needs to see ahead.
  const frames = Array.from({ length: 110 }, (_, i) => {
    const distance = 13 * i * dt;
    const x = start.x + distance * Math.sin(start.heading), z = start.z - distance * Math.cos(start.heading);
    return { ...wiggles[0], trail: null, ground: dirt, speed: 13, heading: start.heading, x, y: dirt(x, z), z, distance };
  });
  let last = start.heading;
  chase(frames, 390 / 844, ({ yaw }) => {
    assert.ok(Math.abs(yaw - start.heading) < 0.32, 'keep the direction of travel in frame');
    assert.ok(Math.abs(yaw - last) < 1.65 * dt, 'no snap back as the rider leaves the trail');
    last = yaw;
  });
});

test('free riding clears the selected dirt and follows the actual heading through south in both views', () => {
  const { viewer, p, view, selected } = offTrail();
  const { camera } = viewer;
  p.heading = Math.PI - 0.02;
  view.open(p, false);
  assert.deepEqual(selected, [null]);
  assert.ok(camera.position.z < -3 && camera.position.y > p.y + 2);
  for (const first of [false, true]) {
    if (first) view.switchView();
    p.heading = Math.PI - 0.02;
    view.follow(p, dt, false, 0);
    viewer.post.reset = false;
    p.heading = -Math.PI + 0.02;
    view.follow(p, dt, false, 0);
    assert.ok(Math.cos(viewer.yaw) < -0.99, 'no full camera orbit at the angle wrap');
    assert.ok(Number.isFinite(viewer.pitch));
    if (first) assert.ok(Math.abs(camera.position.z - p.z) < 0.25);
  }
  view.close(p);
  assert.equal(camera.fov, 62);
});

test('a raised creek bank between the wheels and the chase eye cannot hide a free rider', () => {
  const { viewer, p, view } = offTrail();
  view.open(p, false);
  viewer.post.reset = false;
  // A ridge in the shaped ground absent from the coarser elevation grid.
  // Neither endpoint of the view ray is on the ridge.
  p.ground = (x, z) => 400 + 2.6 * Math.exp(-(((z - 2) / 0.5) ** 2));
  view.follow(p, dt, false, 0);
  const eye = viewer.camera.position;
  const frame = vec3(p.x, p.y + 0.6, p.z);
  for (let k = 1; k <= 40; k++) {
    const q = frame.clone().lerp(eye, k / 40);
    assert.ok(q.y > p.ground(q.x, q.z), 'line of sight to the bike clears the bank');
  }
});
