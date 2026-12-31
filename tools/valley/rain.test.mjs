import assert from 'node:assert/strict';
import test from 'node:test';
import { frame } from '../../internal/valley/web/js/frame.js';
import { THREE, vec2 } from '../../internal/valley/web/js/gpu.js';
import { Habitat } from '../../internal/valley/web/js/habitat.js';
import { Rain } from '../../internal/valley/web/js/rain.js';

const gpu = { setRenderTarget() {}, render() {} };
const output = { width: 640, height: 360 };
const view = () => ({
  camera: new THREE.PerspectiveCamera(60, 16 / 9), viewProj: new THREE.Matrix4(),
  size: vec2(320, 180), jitter: vec2(0.25, -0.375),
});

test('rain stays on the resolved frame while the depth lookup follows jitter at render resolution', () => {
  const rain = new Rain({ nearbyRoofs: () => [] });
  const v = view();
  const { uniforms } = rain.mesh.material;
  for (const scale of [0.5, 1]) {
    v.size.set(output.width * scale, output.height * scale);
    v.jitter.negate();
    v.viewProj = v.camera.projectionMatrix.clone();
    rain.draw(gpu, output, null, v);
    assert.notEqual(uniforms.uViewProj, frame.uViewProj);
    assert.ok(uniforms.uViewProj.value.equals(v.viewProj));
    assert.deepEqual(uniforms.uDepthOffset.value.toArray(), [v.jitter.x / v.size.x, v.jitter.y / v.size.y]);
    assert.deepEqual(uniforms.uOutput.value.toArray(), [640, 360]);
  }
});

test('drizzle submits fewer streaks than a downpour, with none when dry', () => {
  const rain = new Rain();
  const count = rate => {
    rain.set(rate);
    return rain.mesh.geometry.instanceCount;
  };
  const shower = count(2), downpour = count(13);
  assert.equal(count(0), 0);
  assert.equal(count(0.02), 0);
  assert.ok(count(0.1) > 0 && count(0.1) < shower && shower < downpour);
  assert.equal(count(2), shower, 'the same drops return after a change of weather');
});

test('drizzle updates only active drops and returning drops start in the current shelter', () => {
  const rain = new Rain({ nearbyRoofs: () => [[0, 24, -3, 4, 24, -3, 4, 24, 3, 0, 24, 3]] });
  const { geometry } = rain.mesh;
  const { seed, drop } = geometry.attributes;
  frame.uCamera.value.set(2, 20, 0);
  // Both drops blew under the eave to (1, 20, 0). Only the first keeps falling in drizzle.
  for (let i = 0; i < 2; i++) seed.setXYZW(i, 58 / (38 * 3.7), 33 / (26 * 3.7), 19 / (38 * 3.7), 1);
  const seeds = seed.array.slice();
  const draw = () => rain.draw(gpu, output, null, view());
  rain.set(13);
  rain.set(13, [-rain.velocity.value.y / 1.6, 0]);
  draw();
  assert.deepEqual([drop.getW(0), drop.getW(1)], [0, 0]);
  const inactive = drop.array.slice(4);
  rain.set(0.0201);
  rain.advance(0.2 / -rain.velocity.value.y);
  draw();
  assert.equal(geometry.instanceCount, 1);
  assert.ok(drop.array.subarray(4).every((v, i) => v === inactive[i]), 'inactive positions stay untouched');
  assert.deepEqual(drop.updateRanges, [{ start: 0, count: 4 }]);
  rain.set(13);
  draw();
  assert.deepEqual(drop.updateRanges, [{ start: 0, count: drop.array.length }]);
  assert.equal(drop.getY(1), Math.fround(19.8));
  assert.deepEqual([drop.getW(0), drop.getW(1)], [0, -1], 'only the returning drop starts under the roof');
  rain.set(0); // The viewer skips drawing entirely in dry weather.
  rain.set(13);
  draw();
  assert.equal(drop.getW(0), -1, 'a new shower starts with fresh shelter');
  assert.deepEqual(seed.array, seeds);
});

test('a drop entering the moving shelter grid starts below a newly visible roof without wrapping', () => {
  const rain = new Rain({ nearbyRoofs: () => [[6, 34, -1, 7, 34, -1, 7, 34, 1, 6, 34, 1]] });
  const { seed, drop } = rain.mesh.geometry.attributes;
  rain.set(13);
  rain.set(13, [-0.75 * rain.velocity.value.y / 0.8, 0]);
  // The path through (8, 32, 0) projects to 25.6 m, just outside the first 48 m patch.
  seed.setXYZW(0, 65 / (38 * 3.7), 45 / (26 * 3.7), 19 / (38 * 3.7), 1);
  const move = x => {
    frame.uCamera.value.set(x, 20, 0);
    rain.draw(gpu, output, null, view());
    assert.ok(Math.hypot(drop.getX(0) - 8, drop.getY(0) - 32, drop.getZ(0)) < 1e-5, 'no box wrap');
    return drop.getW(0);
  };
  assert.equal(move(-10.1), 0);
  assert.equal(move(-7), -1, 'the newly covered path crosses the roof at x=6.5');
  assert.equal(move(-10.1), -1, 'leaving the grid cannot revive a drop');
  assert.equal(move(0), -1);
});

test('changing wind and rain after ten minutes only affects the next step', () => {
  const rain = new Rain();
  rain.set(1, [5, -2]);
  rain.advance(600);
  const { uVelocity } = rain.mesh.material.uniforms;
  const before = rain.displacement.clone();
  assert.ok(before.distanceTo(uVelocity.value.clone().multiplyScalar(600)) < 1e-9);
  rain.set(2, [5.1, -2.1]);
  assert.ok(rain.displacement.equals(before));
  rain.advance(1 / 60);
  const step = rain.displacement.clone().sub(before);
  assert.ok(step.distanceTo(uVelocity.value.clone().divideScalar(60)) < 1e-9);
  rain.set(0, [10, 5]);
  const dry = rain.displacement.clone();
  rain.advance(3600);
  assert.ok(rain.displacement.equals(dry));
});

test('a long downpour wraps every drop speed by whole spans of both rain boxes', () => {
  const rain = new Rain();
  rain.set(13, [-12, 17]);
  const day = 24 * 3600;
  rain.advance(day);
  const { uVelocity } = rain.mesh.material.uniforms;
  const shift = rain.displacement.toArray();
  const travel = uVelocity.value.clone().multiplyScalar(day).toArray();
  for (const box of [[7, 9, 7], [38, 26, 38]]) {
    for (let axis = 0; axis < 3; axis++) {
      assert.ok(Math.abs(shift[axis]) < 18000);
      for (let speed = Math.round(0.8 * 64); speed <= Math.round(1.2 * 64); speed++) {
        const wraps = (travel[axis] - shift[axis]) * (speed / 64) / box[axis];
        assert.ok(Math.abs(wraps - Math.round(wraps)) < 1e-8);
      }
    }
  }
});

test('rendered rain and recorded hits agree at the eave after 14 km of drift', () => {
  const rain = new Rain({ nearbyRoofs: () => [[1, 24, -3, 4, 24, -3, 4, 24, 3, 1, 24, 3]] });
  const { geometry, material } = rain.mesh;
  const { seed, drop } = geometry.attributes;
  frame.uCamera.value.set(2, 23, 0);
  // The first drop wraps to x=0.99999999, which the GPU sees as 1.
  // Its neighbour is just far enough outside the roof to keep falling.
  for (let i = 0; i < 2; i++) seed.setXYZW(i, 0.5 - i * 0.000001, 37.1 / (26 * 3.7), 19 / (38 * 3.7), 1);
  rain.set(13);
  const fall = -rain.velocity.value.y;
  const seconds = 400 * 26 / fall;
  rain.set(13, [(380 * 38 - 12.3 - 1e-8) / (0.8 * seconds), 0]);
  rain.advance(seconds);
  rain.set(13);
  const draw = () => rain.draw(gpu, output, null, view());
  draw();
  assert.equal(drop.getX(0), 1);
  assert.ok(drop.getX(1) < 1 && drop.getX(1) > 0.999);
  assert.deepEqual([drop.getW(0), drop.getW(1)], [24, 0], 'only the first streak clips to the eave');
  rain.advance(0.2 / fall);
  draw();
  assert.deepEqual([drop.getW(0), drop.getW(1)], [-1, 0], 'the clipped drop is caught');
  rain.advance(0.2 / fall);
  draw();
  assert.equal(drop.getW(0), -1, 'it stays gone below the roof');
  assert.match(material.vertexShader, /drop\.xyz - uCamera/);
  assert.doesNotMatch(material.vertexShader, /uDisplacement/);
  assert.doesNotMatch(material.fragmentShader, /textureLod\(uRoof/);
});

test('drops a centimetre either side of an unaligned eave keep their own hit history', () => {
  const rain = new Rain({ nearbyRoofs: () => [[1.09, 24, -3, 4, 24, -3, 4, 24, 3, 1.09, 24, 3]] });
  frame.uCamera.value.set(2, 23, 0);
  const { seed, drop } = rain.mesh.geometry.attributes;
  for (const [i, x] of [1.08, 1.10].entries()) {
    seed.setXYZW(i, (57 + x) / (38 * 3.7), 37.1 / (26 * 3.7), 19 / (38 * 3.7), 1);
  }
  rain.set(13);
  const fall = metres => {
    rain.advance(metres / -rain.velocity.value.y);
    rain.draw(gpu, output, null, view());
    return [drop.getW(0), drop.getW(1)];
  };
  assert.deepEqual(fall(0), [0, 24], 'only the inside streak is clipped');
  assert.deepEqual(fall(0.2), [0, -1], 'the inside drop hits the roof');
  assert.deepEqual(fall(1), [0, -1], 'it cannot reappear below the roof');
});

test('oblique rain clips to the exact sloping hip or the awning below it', () => {
  const rain = new Rain({ nearbyRoofs: () => [
    [0, 24, 0, 4, 26, 0, 0, 24, 4, 0, 24, 4],
    [0, 22, 0, 5, 22, 0, 5, 22, 5, 0, 22, 5],
  ] });
  const slope = 0.5018;
  rain.set(13);
  rain.set(13, [slope * -rain.velocity.value.y / 0.8, 0]);
  rain.shelter({ x: 2, y: 20, z: 2 });
  // At x=2.02 the hip ends at z=1.98, y=25.01. Its two sides share a grid cell.
  const x = 2.02 + 5.01 * slope;
  assert.equal(rain.roofAt(x, 20, 1.981), 22);
  assert.ok(Math.abs(rain.roofAt(x, 20, 1.979) - 25.01) < 1e-6);
  assert.equal(rain.roofAt(x, 20, 1.979, 24), 22, 'the drop already missed the hip');
});

test('rain can blow under the windward eave while the roof shelters its lee', () => {
  const faces = [[0, 24, -4, 4, 24, -4, 4, 24, 4, 0, 24, 4]];
  let queries = 0;
  const rain = new Rain({ nearbyRoofs() { queries++; return faces; } });
  const draw = wind => {
    frame.uCamera.value.set(2, 20, 0);
    rain.set(13, [wind, 0]);
    rain.draw(gpu, output, null, view());
  };
  const covered = (x, y) => y <= rain.roofAt(x, y, 0);
  draw(7.5); // about two metres across in a four-metre fall
  assert.ok(!covered(1, 20), 'the drop entered below the windward edge');
  assert.ok(covered(3, 20) && covered(5, 20), 'the roof also shelters beyond the downwind wall');
  assert.ok(!covered(3, 25), 'the drop is still above the roof');
  draw(7.50001);
  assert.equal(queries, 1, 'sub-texel weather changes reuse the projection');
  draw(-7.5);
  assert.ok(covered(1, 20) && !covered(3, 20), 'reversing the wind moves shelter to the other side');
});

test('a wind reversal cannot bring back a drop that struck an awning or catch one that missed it', () => {
  // The first two drops fall from 25 m to 23 m with a metre of eastward drift.
  // The roof covers x=0..4 at y=24. At roof height their x values are 3.75 and -0.25.
  const rain = new Rain({ nearbyRoofs: () => [[0, 24, -3, 4, 24, -3, 4, 24, 3, 0, 24, 3]] });
  const { geometry, material } = rain.mesh;
  frame.uCamera.value.set(2, 23, 0);
  const draw = () => rain.draw(gpu, output, null, view());
  const wind = sign => {
    rain.set(13);
    rain.set(13, [sign * -rain.velocity.value.y / 1.6, 0]);
  };
  const fall = metres => {
    rain.advance(metres / -rain.velocity.value.y);
    draw();
  };
  wind(1);
  // Seed far-box drops at fixed world positions, without any wrap on the approach.
  const { seed, drop } = geometry.attributes;
  const place = (i, x, y, speed = 1) => seed.setXYZW(i, (x + 19 + 38) / (38 * 3.7),
    (y + 13) / (26 * 3.7), 19 / (38 * 3.7), speed);
  place(0, 3.25, 25);
  place(1, -0.75, 25);
  place(2, 3, 27);
  draw();
  const hits = () => [0, 1, 2].map(i => Number(drop.getW(i) < 0));
  assert.deepEqual(hits(), [0, 0, 0]);
  fall(2);
  assert.deepEqual(hits(), [1, 0, 0]);
  wind(-1);
  draw();
  assert.deepEqual(hits(), [1, 0, 0], 'wind cannot change a completed crossing');
  fall(2);
  assert.deepEqual(hits(), [1, 0, 1], 'the third drop crossed under the new wind');
  fall(14);
  assert.deepEqual(hits(), [0, 0, 0], 'the recycled drops start above the roof');
  assert.match(material.vertexShader, /if \(drop\.w < 0\.0\) return/);
  assert.match(material.fragmentShader, /vHeight <= vRoof/);
});

test('a drop that missed an upper roof can still strike a lower awning as the wind dies', () => {
  const face = y => [0, y, -3, 4, y, -3, 4, y, 3, 0, y, 3];
  const rain = new Rain({ nearbyRoofs: () => [face(24), face(26)] });
  frame.uCamera.value.set(2, 23, 0);
  const { seed, drop } = rain.mesh.geometry.attributes;
  seed.setXYZW(0, (57 - 1.5) / (38 * 3.7), 40 / (26 * 3.7), 19 / (38 * 3.7), 1);
  const fall = metres => {
    rain.advance(metres / -rain.velocity.value.y);
    rain.draw(gpu, output, null, view());
    return drop.getW(0);
  };
  rain.set(13);
  rain.set(13, [-rain.velocity.value.y / 0.8, 0]);
  fall(0);
  assert.equal(fall(2), 24, 'after missing the high roof by half a metre, only the lower one lies ahead');
  rain.set(13);
  assert.equal(fall(0.9), 24, 'clip the streak to the awning just below');
  assert.equal(fall(1.1), -1, 'the lower roof still catches it');
  assert.match(rain.mesh.material.vertexShader, /vRoof = drop\.w/);
});

test('streaks stop at a sloping veranda while rain falls just outside and above it', () => {
  const rain = new Rain(new Habitat({
    current: { water: { data: [], index: [] } },
    verandas: [124, 24, -4, 132, 24, -4, 132, 26, 0, 124, 26, 0],
    roofs: [124, 27, -4, 127, 27, -4, 124, 27, -1, 124, 27, -1],
    footprints: [138, -2, 6, 1, Math.PI / 2, 25],
    rainOnlyRoofs: [
      136.5, 24.25, -8, 138, 25, -8, 138, 25, 4, 136.5, 24.25, 4,
      138, 25, -8, 139.5, 24.25, -8, 139.5, 24.25, 4, 138, 25, 4,
    ],
  }));
  rain.set(13);
  const draw = (x, z) => {
    frame.uCamera.value.set(x, 22, z);
    rain.draw(gpu, output, null, view());
  };
  const height = (x, z) => rain.roofAt(x, 22, z);
  draw(125, -2);
  const pitch = height(128, -2);
  assert.ok(Math.abs(pitch - 25) < 0.05, 'midway between 24 and 26 m');
  assert.equal(height(125, -3), 27, 'highest overlapping face catches the drop');
  assert.ok(height(126, -2) < 26, 'outside the triangular face');
  assert.ok(height(128, -3.9) >= 24);
  assert.equal(height(128, -4.1), 0, 'rain continues past the eave');
  assert.ok(Math.abs(height(138, 2) - 25) < 0.04, 'ridge of the rotated main roof');
  assert.ok(Math.abs(height(138.75, -2) - 24.625) < 0.04, 'rain reaches the pitch below ridge height');
  assert.ok(height(136.75, -2) > 24, 'the eave shelters the ground outside the wall');
  assert.equal(height(140, -2), 0);
  const lookup = rain.habitat.nearbyRoofs.bind(rain.habitat);
  let queries = 0;
  rain.habitat.nearbyRoofs = (...args) => { queries++; return lookup(...args); };
  draw(125, -2);
  assert.equal(queries, 0, 'no repaint while looking around');
  draw(136, -6);
  assert.equal(height(128, -2), pitch, 'walking past a tile edge keeps the roof in place');
  draw(-700, 300);
  assert.equal(height(-700, 300), 0, 'no stale roof after flying into open country');
});

test('an upwind roof keeps sheltering distant drops across a camera cell boundary', () => {
  // The camera crosses x=128. A drop 17 m away comes from a small roof more
  // than 24 m from the camera, outside the acoustic footprint of that cell.
  const habitat = new Habitat({
    current: { water: { data: [], index: [] } }, verandas: [], footprints: [],
    roofs: [98, 134, 63, 100, 134, 63, 100, 134, 65, 98, 134, 65],
  });
  const rain = new Rain(habitat);
  rain.set(13, [15.25, 0]); // close to one metre east per metre of fall
  for (const x of [127.9, 128.1]) {
    rain.shelter({ x, y: 122, z: 64 });
    assert.equal(rain.roofAt(111, 122, 64), 134, `missing upwind roof at x=${x}`);
  }
});
