import assert from 'node:assert/strict';
import test from 'node:test';
import { Explorer } from '../../internal/valley/web/js/explore.js';
import { TimeTrial } from '../../internal/valley/web/js/bike-trial.js';
import { Trail } from '../../internal/valley/web/js/singletrack.js';
import { THREE } from '../../internal/valley/web/js/gpu.js';

const trail = new Trail({ name: 'Test', points: [[0, 0, 420], [0, -100, 410], [0, -200, 400]], half: 1.45, bank: 0.45, rough: 0.2 });
const weather = { wind: [0, 0], wet: 0 };

function visitor() {
  const camera = new THREE.PerspectiveCamera(62, 1.6);
  const viewer = {
    camera, scene: new THREE.Scene(), post: {}, yaw: 0, pitch: 0, dem: { at: (x, z) => 420 + 0.1 * z },
    trees: { around() {}, top: () => -Infinity }, ground: { paint: { lift: () => 0 } }, decks: [], footprints: [],
    clearance: 100,
  };
  return Object.assign(Object.create(Explorer.prototype), {
    viewer, mode: 'fly', calm: { matches: false }, held: new Set(), pointers: new Map(),
    turn: [1, 0], velocity: [100, -2, 4], dispatchEvent() {},
  });
}

test('the bike cancels a tour, steers with either arrows or a drag, and returns to the rider’s feet', () => {
  const e = visitor();
  e.tour([{}]);
  e.startRide(trail);
  assert.equal(e.mode, 'bike');
  assert.ok(Number.isFinite(e.viewer.roll), 'first camera pose has a finite horizon');
  assert.equal(e.stops, null);
  assert.deepEqual(e.velocity, [0, 0, 0]);
  e.held.add('turnRight');
  assert.ok(e.controls().aside > 0 && e.controls().aside < 0.6);
  e.held.add('fast');
  assert.equal(e.controls().aside, 1);
  e.held.clear();
  e.stick = { x: -0.5, y: -0.7 };
  for (let i = 0; i < 30; i++) e.update(0.05, weather);
  const { x, y, z } = e.rider;
  assert.ok(x < 0 && z < -1);
  assert.ok(e.viewer.tracked.visible);
  assert.ok(e.viewer.camera.position.z > z + 2);
  e.switchView();
  e.update(0, weather);
  assert.ok(Math.abs(e.viewer.camera.position.z - z) < 1);
  e.land();
  assert.equal(e.mode, 'walk');
  assert.equal(e.rider, null);
  assert.equal(e.viewer.camera.fov, 62);
  assert.equal(e.viewer.roll, 0);
  assert.deepEqual(e.viewer.camera.position.toArray(), [x, y + 1.7, z]);
});

test('Time trial keeps the selected terrain and both gates with full Free ride steering and no drop-in', () => {
  const e = visitor();
  e.viewer.trails = [trail];
  e.viewer.camera.position.y = 510;
  let selection;
  trail.paint = {};
  e.viewer.ground.paint.selectTrail = (...args) => { selection = args; };
  e.startRide(null, false, { ...trail.at(trail.start), race: new TimeTrial(trail) });
  const p = e.rider;
  assert.equal(p.course, trail);
  assert.equal(selection[0], trail.paint);
  assert.equal(selection[1], p);
  assert.ok(!p.trail && p.timed && !p.assist && !p.airborne && !p.time);
  e.held.add('turnLeft');
  assert.equal(e.controls().aside, -1);
  e.held.add('ahead');
  e.update(0.7, weather);
  assert.ok(p.x < -0.1 && p.heading < -0.2 && p.race.distance > 0);
});

test('a five FPS time trial counts active seconds while physics is capped at 100 ms', () => {
  const e = visitor();
  e.startRide(null, false, { ...trail.at(trail.start), race: new TimeTrial(trail) });
  const p = e.rider;
  e.update(0.1, weather, 4);
  assert.equal(p.time, 0, 'waiting at the gate');
  e.held.add('ahead');
  for (let i = 0; i < 5; i++) e.update(0.1, weather, 0.2);
  assert.equal(p.ticks, 60, 'only half a second of simulation');
  assert.equal(p.time, 1);
  p.paused = true;
  e.update(0.1, weather, 7);
  assert.equal(p.time, 1);
  p.paused = false;
  p.rejoin();
  e.held.clear();
  e.update(0.1, weather, 0.75);
  assert.equal(p.time, 1.75, 'stall after rejoining still counts');
});

function raceAtGate() {
  const e = visitor();
  const race = new TimeTrial(trail);
  e.startRide(null, false, { ...trail.at(trail.start), race });
  const key = (code, down, timeStamp) => e.key({ code, timeStamp, target: {}, preventDefault() {} }, down);
  const frame = now => e.update(0.1, weather, race.interval(now));
  return { e, p: e.rider, key, frame };
}

test('a late pedal press at five FPS counts only the active part of the first frame', () => {
  const { p, key, frame } = raceAtGate();
  key('KeyW', true, 190);
  frame(200);
  assert.equal(p.time, 0.01);
  assert.equal(p.ticks, 1, 'no propulsion before pressing W');
  key('KeyW', false, 250);
  frame(400);
  assert.ok(Math.abs(p.time - 0.21) < 1e-9, 'the timer keeps running while coasting');
  assert.equal(p.ticks, 13);
});

test('braking takes priority at the gate and dragging up starts the same clock as the keyboard', () => {
  const { e, p, key, frame } = raceAtGate();
  key('KeyS', true, 10);
  key('ArrowUp', true, 20);
  frame(200);
  assert.ok(!p.started && !p.time);
  key('KeyS', false, 390);
  frame(400);
  assert.equal(p.time, 0.01);
  const drag = raceAtGate();
  drag.e.pointers.set(1, { stick: true, x: 0, y: 0, x0: 0, y0: 0 });
  drag.e.pointermove({ pointerId: 1, clientX: 8, clientY: 0, timeStamp: 60 });
  drag.e.pointermove({ pointerId: 1, clientX: 8, clientY: -42, timeStamp: 180 });
  drag.frame(200);
  assert.equal(drag.p.time, 0.02);
});

test('pause, visibility and dialogs split a frame without charging hidden time or dropping active time', () => {
  const { e, p, key, frame } = raceAtGate();
  key('KeyW', true, 100);
  frame(200);
  p.suspended = true;
  e.syncTrial(270);
  p.suspended = false;
  e.syncTrial(390);
  frame(400);
  assert.ok(Math.abs(p.time - 0.18) < 1e-9, 'a whole dialog between frames');
  p.paused = true;
  e.syncTrial(440);
  p.suspended = true;
  e.syncTrial(490);
  p.paused = false;
  e.syncTrial(700);
  assert.ok(Math.abs(p.time - 0.22) < 1e-9, 'pause preserves the active fraction exactly once');
  p.suspended = false;
  e.syncTrial(5800);
  frame(5798);
  frame(5820);
  assert.ok(Math.abs(p.time - 0.24) < 1e-9, 'an older animation timestamp cannot move the clock backwards');
});

test('mounting onto a different trail surface retires the previous read before the first tyre sample', () => {
  const e = visitor();
  e.viewer.camera.position.set(0, 421.7, 0);
  e.mode = 'walk';
  const paint = e.viewer.ground.paint;
  paint.trail = {};
  let cachedLift = 5;
  paint.lift = () => cachedLift;
  paint.invalidate = () => { cachedLift = 0; };
  paint.selectTrail = mesh => { paint.trail = mesh; };
  e.startRide();
  assert.equal(e.rider.y, 420);
});

test('Space belongs to a focused button, link or dialog, then preloads a hop when the canvas regains focus', () => {
  const e = visitor();
  e.startRide(trail);
  e.held.add('ahead');
  e.update(1, weather);
  e.held.clear();
  let cancelled = false;
  const button = { closest: selector => selector.includes('button') };
  const space = {
    code: 'Space', preventDefault() { cancelled = true; },
    target: { closest: selector => selector.includes('dialog') },
  };
  e.key(space, true);
  assert.ok(!cancelled && !e.held.has('up'));
  space.target = button;
  e.key(space, true);
  assert.ok(!cancelled && !e.held.has('up'), 'native button activation');
  space.target = { closest: selector => selector.split(', ').includes('a') };
  e.key(space, true);
  assert.ok(!cancelled && !e.held.has('up'), 'focused link');
  space.target = e.surface = {};
  e.key(space, true);
  assert.ok(cancelled && e.held.has('up'));
  e.update(0.4, weather);
  assert.equal(e.rider.charge, 1);
  e.key(space, false);
  e.update(0.1, weather);
  assert.ok(e.rider.airborne);
  e.takeOff();
  cancelled = false;
  space.target = button;
  e.key(space, true);
  assert.ok(!cancelled && !e.held.has('up'));
});

test('A/D and arrows make small corrections, Shift opens up the whole trail without cutting pedal power', () => {
  for (const [code, sign] of [['KeyA', -1], ['ArrowLeft', -1], ['KeyD', 1], ['ArrowRight', 1]]) {
    const e = visitor();
    e.startRide(trail, false);
    const key = (code, down = true) => e.key({ code, target: {}, preventDefault() {} }, down);
    key('KeyW');
    e.update(1, weather);
    key(code);
    const normal = e.controls().aside * sign;
    assert.ok(normal > 0.25 && normal < 0.55);
    e.update(0.1, weather);
    assert.ok(e.rider.lean * sign > 0 && Math.abs(e.rider.lean) < 0.18);
    e.update(1, weather);
    assert.ok(e.rider.offset * sign > 0.25 && e.rider.offset * sign < 0.6);
    key('ShiftLeft');
    assert.equal(e.controls().aside, sign);
    e.update(1, weather);
    assert.ok(e.rider.offset * sign > 0.85 && e.rider.pedal > 0 && e.rider.tuck < 0.05);
    key('ShiftLeft', false);
    assert.equal(e.controls().aside * sign, normal);
    key(code, false);
    key('KeyW', false);
    e.stick = { x: 0.85, y: 0.6 };
    assert.deepEqual(e.controls(), { aside: 0.85, ahead: -0.6 });
    e.stick = null;
    key('ShiftRight');
    e.update(0.5, weather);
    assert.ok(e.rider.tuck > 0.9);
  }
});

test('the camera tracks the correct object across gliding, riding, a restart and a return to flight', () => {
  const e = visitor();
  e.viewer.camera.position.y = 510;
  e.startGlide();
  const wing = e.viewer.tracked;
  e.startRide(trail);
  assert.equal(e.pilot, null);
  assert.notEqual(wing, e.viewer.tracked);
  e.held.add('ahead');
  e.update(0.1, weather);
  e.startRide(trail);
  assert.equal(e.rider.time, 0);
  assert.equal(e.held.size, 0);
  e.startGlide();
  assert.equal(e.viewer.tracked, wing);
  assert.equal(e.mode, 'glide');
  assert.equal(e.rider, null);
  assert.equal(e.rideView.mesh.visible, false);
});

test('Bike mounts at the current location without a trail, and leaving Bike retains the new position', () => {
  const e = visitor();
  e.viewer.trails = [];
  e.viewer.camera.position.set(54, 520, -30);
  e.viewer.yaw = Math.PI / 2;
  e.startRide();
  assert.equal(e.mode, 'bike');
  assert.equal(e.rider.trail, null);
  assert.ok(!e.rider.assist && !e.rider.timed);
  assert.equal(e.rider.x, 54);
  assert.equal(e.rider.z, -30);
  e.held.add('ahead');
  for (let i = 0; i < 60; i++) e.update(1 / 30, weather);
  const { x, z } = e.rider;
  assert.ok(x > 57 && Math.abs(z + 30) < 0.1);
  e.land();
  assert.equal(e.viewer.camera.position.x, x);
  assert.equal(e.viewer.camera.position.z, z);
});

test('Walk, low Fly and a running pilot mount on their side of a bridge deck', () => {
  // A deck within a step of the camera is still well above the feet.
  const deck = 422.4;
  for (const mode of ['walk', 'fly', 'run']) {
    for (const feet of [420, deck]) {
      const e = visitor();
      e.viewer.decks = [-5, deck, 0, 5, deck, 0, 2];
      e.viewer.camera.position.set(0, feet + 1.7, 0);
      if (mode === 'walk') e.setMode('walk');
      if (mode === 'run') e.startGlide(true);
      e.startRide();
      assert.equal(e.rider.y, feet, `${mode} at ${feet} m`);
      assert.ok(!e.rider.airborne);
      assert.equal(e.rider.ground(0, 0), feet);
    }
  }
});

test('a drop from Glide beneath a bridge and a new start above it use the new feet height', () => {
  const e = visitor();
  e.viewer.decks = [-5, 425, 0, 5, 425, 0, 2];
  e.viewer.camera.position.set(0, 500, 0);
  e.startGlide();
  Object.assign(e.pilot, { x: 0, y: 421, z: 0, forwardSpeed: 1, climb: -1 });
  e.startRide();
  assert.equal(e.rider.y, 421);
  assert.equal(e.rider.height, 1);
  assert.equal(e.rider.ground(0, 0), 420);
  e.startRide(null, false, { x: 0, y: 425, z: 0, heading: 0 });
  assert.equal(e.rider.y, 425, 'an explicit start supersedes the previous rider');
  e.rider.y = 420;
  assert.equal(e.rider.ground(0, 0), 420, 'the moving rider now determines deck access');
});

test('switching from Fly drops the bike at the feet, coasting into the landing without a pedal stroke', () => {
  const e = visitor();
  e.viewer.camera.position.set(12, 423.2, 0);
  e.viewer.yaw = Math.PI / 2;
  e.velocity = [8, 1, 0];
  e.held.add('up');
  e.startRide();
  const p = e.rider;
  assert.ok(p.started && p.airborne && !p.timed && !p.trail);
  assert.equal(p.y, 421.5);
  assert.equal(p.height, 1.5);
  assert.equal(p.speed, 8);
  assert.equal(p.vy, 1);
  assert.ok(!p.fork && !p.shock && !p.tread && !e.held.size);
  e.update(0.1, weather);
  assert.ok(p.x > 12.79 && p.y > 421.54 && !p.pedal);
  e.update(0.6, weather);
  assert.ok(!p.airborne && !p.fall && p.bestAir > 0.65 && p.impact > 1);
  assert.ok(p.speed > 7 && p.x > 17 && p.y === 420);
});

test('Glide hands over the harness position, ground track and sink, independent of the chase view', () => {
  const e = visitor();
  e.viewer.camera.position.set(0, 500, 0);
  e.startGlide();
  Object.assign(e.pilot, { x: 10, y: 424, z: 0, heading: 0.25, course: 0, forwardSpeed: 10, wind: [3, 1], climb: -1.2 });
  e.glideView.nextWisps = Infinity;
  e.glideView.follow(e.pilot, 1, false, weather);
  assert.ok(e.viewer.camera.position.z > 1);
  e.startRide();
  const p = e.rider;
  assert.equal(e.pilot, null);
  assert.ok(!e.glideView.mesh.visible && e.viewer.tracked === e.rideView.mesh);
  assert.ok(p.airborne && p.x === 10 && p.y === 424 && p.z === 0 && p.vy === -1.2);
  e.update(0.1, weather);
  assert.ok(Math.abs(p.x - 10.3) < 0.01 && Math.abs(p.z + 0.9) < 0.01);
  assert.ok(p.y < 423.84 && p.vy < -2.1);
  e.update(1, weather);
  assert.ok(!p.airborne && !p.crashes && p.speed > 8);
});

test('Free ride here continues a low hop off a guided line at its actual heading and speed', () => {
  const e = visitor();
  e.viewer.trails = [trail];
  e.startRide(trail, false);
  e.held.add('ahead');
  e.update(1, weather);
  e.held.clear();
  e.held.add('up');
  e.held.add('right');
  e.update(0.4, weather);
  e.held.clear();
  e.update(0.05, weather);
  const jump = e.rider;
  assert.ok(jump.airborne && jump.height < 0.25 && jump.heading > 0 && jump.vy > 0);
  e.startRide();
  const p = e.rider;
  assert.ok(p.airborne && p.started && !p.dropping && !p.course && !p.assist);
  for (const key of ['x', 'y', 'z', 'heading', 'speed', 'vy', 'pitch', 'airTime']) assert.equal(p[key], jump[key], key);
  e.update(0.05, weather);
  assert.ok(p.x > jump.x && p.y > jump.y && p.z < jump.z);
  e.update(0.6, weather);
  assert.ok(!p.airborne && p.bestAir > 0.4 && p.speed > 1);
});

test('Free ride here during a Fly drop preserves the fall and impact while a new gate resets it', () => {
  const e = visitor();
  e.viewer.camera.position.set(0, 461.7, 0);
  e.velocity = [0, -6, -4];
  e.startRide();
  e.update(0.5, weather);
  const drop = e.rider;
  assert.ok(drop.airborne && drop.dropping && drop.vy < -10);
  e.startRide();
  const p = e.rider;
  assert.ok(p.airborne && p.dropping);
  for (const key of ['x', 'y', 'z', 'height', 'speed', 'vy', 'airTime']) assert.equal(p[key], drop[key], key);
  e.update(2.2, weather);
  assert.equal(p.fall?.kind, 'landing');
  assert.ok(p.bestAir > 2);
  e.takeOff();
  e.viewer.camera.position.set(0, 461.7, 0);
  e.startRide();
  assert.ok(e.rider.dropping);
  e.startRide(null, false, trail.at(trail.start));
  assert.ok(!e.rider.airborne && !e.rider.started && !e.rider.speed);
});

test('a vertical drop keeps the bike in frame above the canopy and takes a real hit at the ground', () => {
  const e = visitor();
  e.viewer.camera.position.set(0, 541.7, 0);
  e.viewer.trees.around = (x, z, reach, each) => each({ x: 0, y: 420, z: 0, height: 12 });
  e.velocity.fill(0);
  e.startRide();
  const p = e.rider;
  assert.ok(p.airborne && p.height === 120 && p.x === 0 && p.speed === 0);
  e.viewer.post.reset = false;
  for (let i = 0; i < 420 && p.airborne; i++) {
    const { camera, yaw, pitch, roll } = e.viewer;
    camera.rotation.set(pitch, -yaw, roll, 'YXZ');
    camera.near = Math.min(5, (camera.position.y - 420) * 0.05);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const centre = new THREE.Vector3(p.x, p.y + 0.85, p.z).project(camera);
    assert.ok(Math.abs(centre.y) < 0.87 && Math.abs(centre.z) < 1, 'rider visible throughout the fall');
    assert.ok(Math.abs(p.pitch) < 0.65, 'stay wheels down');
    if (p.height > 15) {
      assert.ok(pitch < -0.75, 'look down at the landing');
      assert.equal(p.x, 0, 'clear of the trunk');
    }
    e.update(1 / 60, weather);
  }
  assert.equal(p.fall?.kind, 'landing');
  assert.ok(p.crashes === 1 && p.bestAir > 4 && p.x > 0 && !p.height);
  e.update(3, weather);
  assert.ok(!p.fall && !p.airborne && Number.isFinite(e.viewer.pitch));
});

test('fast Fly travel is bounded and the bike passes over treetops before returning to Fly', () => {
  const e = visitor();
  e.viewer.camera.position.set(0, 500, 0);
  e.velocity = [0, 800, -900];
  e.viewer.trees.around = (x, z, reach, each) => each({ x: 0, y: 420, z: -3, height: 20 });
  e.startRide();
  const p = e.rider;
  assert.ok(p.speed > 15 && p.speed < 25 && p.vy > 0 && p.vy < 10);
  e.update(0.35, weather);
  assert.ok(p.z < -5 && !p.pendingHit && p.airborne);
  e.takeOff();
  assert.equal(e.viewer.camera.position.y, p.y + 1.7);
  assert.equal(e.mode, 'fly');
  assert.deepEqual(e.velocity, [0, 0, 0]);
});

test('Walk, a low hover, a run-up and explicit starts mount on the ground, even from a high camera', () => {
  for (const start of ['walk', 'low', 'run', 'gate', 'course']) {
    const e = visitor();
    e.viewer.camera.position.set(0, start === 'low' || start === 'run' ? 421.7 : 520, 0);
    if (start === 'walk') e.setMode('walk');
    if (start === 'run') e.startGlide(true);
    e.startRide(start === 'course' ? trail : null, false, start === 'gate' ? trail.at(trail.start) : undefined);
    const p = e.rider;
    assert.ok(!p.airborne && !p.started && !p.speed && !p.height && !p.vy, start);
  }
});

test('switching partway through an assisted launch or late wing opening keeps the real motion', () => {
  const e = visitor();
  e.viewer.camera.position.set(0, 421.7, 0);
  e.startGlide();
  assert.ok(e.launch);
  e.pilot.y = 445;
  e.startRide();
  assert.ok(e.rider.airborne && e.rider.height === 25 && e.rider.speed === 0);
  assert.ok(!e.launch, 'cancel the assisted rise');
  e.switchView();
  e.update(0.3, weather);
  assert.ok(e.viewer.pitch < -0.9 && e.rider.height < 25);
  e.takeOff();
  e.fall = 8;
  e.velocity = [0, 0, -3];
  e.viewer.yaw = 0;
  e.startGlide(true);
  e.startRide();
  assert.ok(e.rider.airborne && e.rider.speed === 3 && e.rider.vy === -8);
});

test('Shift with forward lifts, a brake tap lowers the wheel and steering first still slides', () => {
  const e = visitor();
  const key = (code, down = true) => e.key({ code, target: {}, preventDefault() {} }, down);
  e.startRide();
  key('ArrowUp');
  e.update(1.3, weather);
  key('ShiftLeft');
  e.update(0.7, weather);
  assert.ok(e.rider.wheelie > 0.28 && !e.rider.dab);
  key('KeyD');
  e.update(0.25, weather);
  assert.ok(e.rider.wheelie > 0.22 && !e.rider.dab && e.rider.heading > 0);
  key('KeyD', false);
  key('KeyS');
  e.update(0.35, weather);
  assert.ok(!e.rider.wheelie && e.rider.brake > 0.8, 'can tap S while still on the pedals');
  key('KeyS', false);
  key('KeyD');
  e.update(0.35, weather);
  assert.ok(!e.rider.wheelie && e.rider.dab > 0.9);
  e.release();
  e.startRide();
  const start = e.rider.z;
  key('ArrowDown');
  e.update(1, weather);
  assert.ok(e.rider.reverse > 0.6 && e.rider.z > start + 0.3);
});

test('the cockpit follows the rider back in a wheelie while the horizon remains on the trail', () => {
  const e = visitor();
  e.startRide();
  e.switchView();
  e.update(0, weather);
  const eye = e.viewer.camera.position.clone(), pitch = e.viewer.pitch;
  Object.assign(e.rider, { wheelie: 0.55, fork: 0, shock: 0.08 });
  e.update(0, weather);
  const raised = e.viewer.camera.position;
  assert.ok(raised.z > eye.z + 0.4 && raised.y > eye.y + 0.08);
  assert.ok(Math.abs(e.viewer.pitch - pitch) < 0.06);
});

test('Free ride keys build from a tap to a carve without Shift, then let go promptly', () => {
  for (const [code, side] of [['KeyA', -1], ['ArrowRight', 1]]) {
    const e = visitor();
    e.startRide();
    const p = e.rider;
    p.started = true;
    p.speed = 9;
    const key = (name, down = true) => e.key({ code: name, target: {}, preventDefault() {} }, down);
    key(code);
    e.update(0.075, weather);
    assert.ok(p.heading * side > 0.005 && p.heading * side < 0.035, 'a small correction');
    e.update(0.525, weather);
    assert.ok(p.heading * side > 0.33 && p.lean * side > 0.46, 'commit to the turn');
    key(code, false);
    const heading = p.heading;
    e.update(0.35, weather);
    assert.ok(Math.abs(heading - p.heading) < 0.055 && Math.abs(p.lean) < 0.08);
    key('ShiftRight');
    key(code);
    e.update(0.4, weather);
    assert.ok(p.dab * side > 0.8 && p.tuck < 0.05);
    key(code, false);
    e.update(0.5, weather);
    assert.ok(Math.abs(p.dab) < 0.02 && p.tuck > 0.9);
  }
});
