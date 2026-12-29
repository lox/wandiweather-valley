import assert from 'node:assert/strict';
import test from 'node:test';
import { bicycle, placeBicycle } from '../../internal/valley/web/js/bicycle.js';
import { vec3 } from '../../internal/valley/web/js/gpu.js';

const rest = { x: 0, y: 0, z: 0, pitch: 0, heading: 0, lean: 0, height: 0, speed: 0, crank: 0.37 };
const fall = { kind: 'washout', side: 1, speed: 12, power: 0.7, duration: 1.9 };
const point = (joint, x = 0, y = 0, z = 0) => vec3(x, y, z).applyMatrix4(joint);

test('a washout sends the wheels outward while the rider lands on the inside hip', () => {
  const mesh = bicycle();
  const b = mesh.userData.bones;
  for (const side of [-1, 1]) {
    placeBicycle(mesh, { ...rest, fall: { ...fall, side, elapsed: 0.58 } });
    assert.ok(side * point(b.torso).x > 0.5);
    assert.ok(side * point(b.rear).x < -0.35);
    assert.ok(point(b.torso).y < 0.35 && point(b.helmet).y < 0.54);
    assert.ok(point(b['glove' + side], side * 0.325, 1.052, -0.267).y < 0.16);
    assert.ok(point(b['shoe' + side]).distanceTo(point(b['pedal' + side])) > 0.35);
  }
});

test('a square hit pitches the rear wheel up and sends the rider over the front', () => {
  const mesh = bicycle();
  const b = mesh.userData.bones;
  const hit = kind => {
    placeBicycle(mesh, { ...rest, fall: { ...fall, kind, elapsed: 0.19 } });
    return { lift: point(b.rear).y - point(b.front).y, reach: -point(b.helmet).z };
  };
  const impact = hit('impact'), slide = hit('washout');
  assert.ok(impact.lift > slide.lift + 0.35 && impact.reach > slide.reach + 0.25);
});

test('the rider and bike return to the exact riding pose on remount', () => {
  const mesh = bicycle();
  const joints = Object.values(mesh.userData.bones);
  placeBicycle(mesh, rest);
  const expected = joints.map(m => m.clone());
  for (const elapsed of [0, fall.duration]) {
    placeBicycle(mesh, { ...rest, fall: { ...fall, elapsed } });
    for (const [i, matrix] of joints.entries()) assert.ok(matrix.equals(expected[i]));
  }
});

test('a rider gets a hand on the bike to lift it and swings the boot over the saddle', () => {
  const mesh = bicycle();
  const b = mesh.userData.bones;
  for (const side of [-1, 1]) {
    const pose = left => placeBicycle(mesh, { ...rest, fall: { ...fall, side, elapsed: fall.duration - left } });
    pose(0.62);
    const grip = point(b.bars, side * 0.325, 1.052, -0.267);
    const hand = point(b['glove' + -side], -side * 0.325, 1.052, -0.267);
    assert.ok(hand.distanceTo(grip) < 0.055);
    pose(0.37);
    const sole = point(b['shoe' + -side]);
    const seat = point(b.chassis, 0, 0.88, 0.31);
    assert.ok(side * (sole.x - seat.x) < 0.08 && sole.y > seat.y);
    pose(0.15);
    for (const d of [-1, 1]) {
      const hand = point(b['glove' + d], d * 0.325, 1.052, -0.267);
      assert.ok(hand.distanceTo(point(b.bars, d * 0.325, 1.052, -0.267)) < 0.025);
    }
  }
});

test('the rider braces in front of the chest and never twists an arm behind the back to pick up the bike', () => {
  const mesh = bicycle(), b = mesh.userData.bones;
  for (const kind of ['impact', 'landing', 'washout']) for (const side of [-1, 1]) for (const bank of [-0.65, 0, 0.65]) {
    const last = {};
    for (let i = 0; i <= 228; i++) {
      const elapsed = i / 120, decay = Math.exp(-12 * elapsed);
      placeBicycle(mesh, { ...rest, bank, pitch: -0.28, lean: side * 0.71 * decay, steer: side * 0.44 * decay,
        fall: { ...fall, kind, side, elapsed } });
      const local = b.torso.clone().invert();
      for (const d of [-1, 1]) {
        const elbow = point(b['sleeve' + d]).applyMatrix4(local);
        const wrist = point(b['glove' + d], d * 0.325, 1.052, -0.267).applyMatrix4(local);
        const context = `${kind} at ${elapsed}s on bank ${bank}, arm ${d}`;
        assert.ok(wrist.z < -0.09 && wrist.x * d > 0.07, 'hand behind or across the chest ' + context);
        assert.ok(elbow.z < 0.13 && elbow.x * d > 0.12, 'elbow behind or inside the torso ' + context);
        if (last[d]) assert.ok(elbow.distanceTo(last[d]) < 0.09, 'elbow flipped ' + context);
        last[d] = elbow;
      }
    }
  }
});

test('every limb stays connected while the rider slides and gets back up on a berm', () => {
  const mesh = bicycle();
  const b = mesh.userData.bones;
  for (const kind of ['impact', 'landing', 'washout']) for (const side of [-1, 1]) {
    for (let i = 0; i <= 76; i++) {
      const elapsed = i / 40;
      const lean = side * 0.78 * Math.exp(-12 * elapsed);
      const bank = side * 0.42, pitch = -0.31;
      placeBicycle(mesh, { ...rest, bank, pitch, lean, fall: { ...fall, kind, side, elapsed } });
      for (const d of [-1, 1]) {
        const at = (name, ...xyz) => point(b[name + d], ...xyz);
        assert.ok(at('arm', 0, -0.33).distanceTo(at('sleeve')) < 1e-6);
        assert.ok(at('sleeve', 0, -0.302).distanceTo(at('glove', 0.325 * d, 1.052, -0.267)) < 1e-6);
        assert.ok(at('thigh', 0, -0.44).distanceTo(at('shin')) < 1e-6);
        assert.ok(at('shin', 0, -0.447).distanceTo(at('shoe', 0, 0.102, 0.084)) < 1e-6);
      }
      if (elapsed < 0.5 || elapsed > 0.9) continue;
      const { position, joint } = mesh.geometry.attributes;
      const transforms = Object.values(b);
      let floor = Infinity;
      const v = vec3();
      for (let j = 0; j < position.count; j++) {
        v.fromBufferAttribute(position, j).applyMatrix4(transforms[joint.getX(j)]).applyMatrix4(mesh.matrixWorld);
        floor = Math.min(floor, v.y + Math.tan(pitch) * v.z + bank * v.x);
      }
      assert.ok(Math.abs(floor) < 0.02, `ground contact error ${floor} m`);
    }
  }
});
