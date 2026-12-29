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

test('streaks stop at a sloping veranda while rain falls just outside and above it', () => {
  const rain = new Rain(new Habitat({
    current: { water: { data: [], index: [] } },
    verandas: [124, 24, -4, 132, 24, -4, 132, 26, 0, 124, 26, 0],
    roofs: [124, 27, -4, 127, 27, -4, 124, 27, -1, 124, 27, -1],
    footprints: [138, -2, 6, 1, Math.PI / 2, 25],
    ordinaryRoofs: [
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
