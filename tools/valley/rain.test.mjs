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

test('changing wind and rain after ten minutes only affects the next step', () => {
  const rain = new Rain();
  rain.set(1, [5, -2]);
  rain.advance(600);
  const { uVelocity, uDisplacement } = rain.mesh.material.uniforms;
  const before = uDisplacement.value.clone();
  assert.ok(before.distanceTo(uVelocity.value.clone().multiplyScalar(600)) < 1e-9);
  rain.set(2, [5.1, -2.1]);
  assert.ok(uDisplacement.value.equals(before));
  rain.advance(1 / 60);
  const step = uDisplacement.value.clone().sub(before);
  assert.ok(step.distanceTo(uVelocity.value.clone().divideScalar(60)) < 1e-9);
  rain.set(0, [10, 5]);
  const dry = uDisplacement.value.clone();
  rain.advance(3600);
  assert.ok(uDisplacement.value.equals(dry));
});

test('a long downpour wraps every drop speed by whole spans of both rain boxes', () => {
  const rain = new Rain();
  rain.set(13, [-12, 17]);
  const day = 24 * 3600;
  rain.advance(day);
  const { uVelocity, uDisplacement } = rain.mesh.material.uniforms;
  const shift = uDisplacement.value.toArray();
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

test('rain can blow under the windward eave while the roof shelters its lee', () => {
  const faces = [[0, 24, -4, 4, 24, -4, 4, 24, 4, 0, 24, 4]];
  const rain = new Rain({ nearbyRoofs: () => faces });
  const { uRoof, uRoofGrid, uRoofPath } = rain.mesh.material.uniforms;
  const draw = wind => {
    frame.uCamera.value.set(2, 20, 0);
    rain.set(13, [wind, 0]);
    rain.draw(gpu, output, null, view());
  };
  const covered = (x, y) => {
    const { width, data } = uRoof.value.image;
    const g = uRoofGrid.value, p = uRoofPath.value;
    const col = Math.floor((0.5 + ((x + y * p.x) * p.z - g.x) * g.z) * width);
    const row = Math.floor((0.5 - g.y * g.z) * width);
    return y <= data[row * width + col];
  };
  draw(7.5); // about two metres across in a four-metre fall
  assert.ok(!covered(1, 20), 'the drop entered below the windward edge');
  assert.ok(covered(3, 20) && covered(5, 20), 'the roof also shelters beyond the downwind wall');
  assert.ok(!covered(3, 25), 'the drop is still above the roof');
  const version = uRoof.value.version;
  draw(7.50001);
  assert.equal(uRoof.value.version, version, 'sub-texel weather changes reuse the projection');
  draw(-7.5);
  assert.ok(covered(1, 20) && !covered(3, 20), 'reversing the wind moves shelter to the other side');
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
  const { uRoofGrid, uRoof } = rain.mesh.material.uniforms;
  const height = (x, z) => {
    const grid = uRoofGrid.value;
    if (!grid.z) return 0;
    const { width, data } = uRoof.value.image;
    const cell = d => Math.floor((0.5 + d * grid.z) * width);
    return data[cell(x - grid.x) + width * cell(z - grid.y)];
  };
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
  const version = uRoof.value.version;
  draw(125, -2);
  assert.equal(uRoof.value.version, version, 'no texture upload while looking around');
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
    const g = rain.grid.value, p = rain.path.value;
    assert.ok(g.z, `missing upwind roof at x=${x}`);
    const { width, data } = rain.roof.value.image;
    const u = Math.floor((0.5 + ((111 + 122 * p.x) * p.z - g.x) * g.z) * width);
    const v = Math.floor((0.5 + (64 - g.y) * g.z) * width);
    assert.equal(data[v * width + u], 134);
  }
});
