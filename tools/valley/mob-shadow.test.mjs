import assert from 'node:assert/strict';
import test from 'node:test';
import { FaunaBatch } from '../../internal/valley/web/js/fauna.js';
import { Air } from '../../internal/valley/web/js/air.js';
import { THREE, vec3 } from '../../internal/valley/web/js/gpu.js';
import { Meadow } from '../../internal/valley/web/js/meadow.js';
import { Trees } from '../../internal/valley/web/js/trees.js';
import { NearShadows, noClouds } from '../../internal/valley/web/js/shadows.js';

function setup(reversed = false) {
  const draws = [];
  const near = new NearShadows({
    initRenderTarget() {},
    setRenderTarget(target) { this.target = target; },
    clear(colour, depth) { assert.ok(!colour && depth); },
    render(scene) { draws.push({ target: this.target, mesh: scene.children[0] }); },
  }, 2048, reversed);
  const geometry = new THREE.BufferGeometry();
  const vertices = new THREE.InterleavedBuffer(new Float32Array(6 * 8), 8);
  geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(vertices, 3, 0));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array([0, 1, 2, 3, 4, 5]), 1));
  geometry.setDrawRange(0, 6);
  const mob = [vec3(72, 303, -296), vec3(78, 304, -293)];
  const wildlife = { batch: { skin: { mesh: { geometry } }, kangarooCount: 3 }, kangaroos: { mobs: [mob] } };
  const eye = vec3(75, 305, -300);
  const sun = vec3(0.7, 0.13, 0.6).normalize();
  const update = () => near.mob.update(wildlife, eye, sun);
  return { near, draws, wildlife, mob, geometry, eye, sun, update };
}

test('empty, distant and unlit paddocks do not draw a shadow or leave the last pose behind', () => {
  const { near, draws, wildlife, eye, sun, update } = setup();
  const { uMobDepth, uMobStrength } = near.mob.shared;
  assert.equal(uMobDepth.value, near.rt.depthTexture, 'a valid comparison sampler before the first encounter');
  eye.y += 100;
  update();
  eye.y -= 100;
  sun.y *= -1;
  update();
  sun.y *= -1;
  assert.equal(draws.length, 0);
  update();
  assert.equal(uMobStrength.value, 1);
  wildlife.batch.kangarooCount = 0;
  update();
  assert.equal(draws.length, 1);
  assert.equal(uMobStrength.value, 0);
});

test('only the kangaroo index prefix casts, reusing the animated vertex data and keeping static cascades intact', () => {
  const { near, draws, geometry, update } = setup();
  near.cascades[0].centre.set(21, 22, 23);
  update();
  update();
  assert.equal(draws.length, 2);
  const { mesh, target } = draws[0];
  assert.equal(draws[1].target, target);
  assert.notEqual(target, near.rt);
  assert.equal(mesh.geometry.index, geometry.index);
  assert.equal(mesh.geometry.attributes.position, geometry.attributes.position);
  assert.equal(mesh.geometry.drawRange.count, 3);
  assert.equal(geometry.drawRange.count, 6, 'leave the birds visible in the main scene');
  assert.equal(near.cascades[0].centre.x, 21);
});

test('terrain and meadow foliage share both live shadow maps', () => {
  const { near, update } = setup();
  const air = new Air({ render() {}, setRenderTarget() {} }, {
    near, sky: { uniforms: {} }, ridges: {}, floor: { data: new Uint16Array(1), size: 1 }, shared: noClouds(),
    ground: { paint: { shared: {} }, terrain: { demUniforms: {} } },
  });
  const meadow = new Meadow({ ...near.mob.shared, ...near.moving.shared });
  update();
  assert.equal(air.compose.uniforms.uMobDepth.value, near.mob.rt.depthTexture);
  assert.equal(air.compose.uniforms.uMobStrength.value, 1);
  assert.equal(air.compose.uniforms.uMovingDepth, near.moving.shared.uMovingDepth);
  for (const material of [air.compose, meadow.blades.mesh.material]) {
    assert.equal(material.uniforms.uMovingReach, near.moving.shared.uMovingReach);
    assert.match(material.fragmentShader, /reach < uMovingReach/);
    assert.match(material.fragmentShader, /q\.z \* uMovingRange/);
    assert.match(material.fragmentShader, /return uMovingStrength \* \(1\.0 - lit \/ 16\.0\)/);
  }
  assert.match(air.compose.fragmentShader, /max\(moving, mobShade/);
  // Foliage already removed the blocked sunlight. Only use its tag for history.
  assert.match(air.compose.fragmentShader, /surface\.a >= 4\.0 \? surface\.a - 4\.0 : direct \* moving/);
  assert.doesNotMatch(air.compose.fragmentShader, /direct = .*surface\.a - 1\.0/);
  for (const { mesh } of [meadow.close, meadow.blades, meadow.tufts, meadow.sward, meadow.ferns, meadow.plants, meadow.sedges]) {
    const { uniforms, fragmentShader } = mesh.material;
    assert.equal(uniforms.uMobDepth, air.compose.uniforms.uMobDepth);
    assert.equal(uniforms.uMovingDepth, air.compose.uniforms.uMovingDepth);
    assert.match(fragmentShader, /moving = movingShade\(vWorld\)/);
    assert.match(fragmentShader, /max\(moving, mobShade\(vWorld\)\)/);
  }
});

test('pasture flowers and stems pass through the same shadow tag as grass', () => {
  const meadow = new Meadow({});
  for (const { mesh } of [meadow.tufts, meadow.sward]) {
    const { defines, fragmentShader } = mesh.material;
    assert.equal(defines.PASTURE, 1);
    // lit already returns RGBA, including the amount of blocked light.
    assert.match(fragmentShader, /o\s*=\s*lit\(petals,/);
    assert.match(fragmentShader, /o\s*=\s*lit\(vTone,/);
    assert.doesNotMatch(fragmentShader, /vec4\(lit\(/);
  }
});

test('mesh leaves and distant tree cards keep skylight under pilot and wildlife shadows', () => {
  const { near } = setup();
  const trees = new Trees();
  const lod = {
    attributes: { bend: new THREE.BufferAttribute(new Uint8Array(12).fill(200), 4, true) },
    index: new THREE.BufferAttribute(new Uint16Array([0, 1, 2]), 1),
  };
  trees.shapes = [{ height: 12, lods: [lod, lod] }];
  trees.materials({ ...near.mob.shared, ...near.moving.shared, uShell: { value: new THREE.Vector2(3900, 4800) } });
  const leaves = trees.near[0].full.object.children.find(mesh => !mesh.material.depthWrite);
  for (const { uniforms, fragmentShader } of [leaves.material, trees.cardMaterial]) {
    assert.equal(uniforms.uMobDepth, near.mob.shared.uMobDepth);
    assert.equal(uniforms.uMovingDepth, near.moving.shared.uMovingDepth);
    assert.match(fragmentShader, /o = treeLeaf\(/);
    assert.match(fragmentShader, /return shadeLeaf\(direct, sky, sun\)/);
    assert.match(fragmentShader, /moving = movingShade\(vWorld\)/);
    assert.match(fragmentShader, /max\(moving, mobShade\(vWorld\)\)/);
    assert.match(fragmentShader, /direct \* \(1\.0 - moving\) \+ fill/);
    assert.match(fragmentShader, /shadow > 0\.0 \? 4\.0 \+ shadow : 1\.0/);
  }
  // Bark needs to keep its own skylight and report the shadow across the LOD change.
  assert.match(leaves.material.fragmentShader, /o = contactLight\(albedo \* \(direct \+ sky\)/);
  assert.match(trees.cardMaterial.fragmentShader, /sky = skyLight\(n, bounce\) \* b\.z/);
  assert.match(trees.cardMaterial.fragmentShader, /o = shadeLeaf\(albedo \* direct, albedo \* sky, sun\)/);
});

test('meadow shadows remove direct RGB while preserving cool skylight and local lamps', () => {
  const meadow = new Meadow({});
  for (const { mesh } of [meadow.blades, meadow.sward]) {
    const { fragmentShader } = mesh.material;
    assert.match(fragmentShader, /o = lit\(/);
    assert.match(fragmentShader, /vec3 fill = sky \+ albedo \* ao \* lampLight\(vWorld, n\)/);
    assert.match(fragmentShader, /direct \* \(1\.0 - moving\) \+ fill/);
    // Only the change in luminance goes to temporal filtering.
    assert.match(fragmentShader, /return shadeLeaf\(direct, fill, sun\)/);
    assert.match(fragmentShader, /shadow = moving \* beamShare\(direct, direct \+ fill\)/);
    assert.match(fragmentShader, /shadow > 0\.0 \? 4\.0 \+ shadow : 1\.0/);
  }
  for (const { mesh } of [meadow.wood, meadow.logs, meadow.limbs]) {
    assert.match(mesh.material.fragmentShader, /o = contactLight\(/);
    assert.doesNotMatch(mesh.material.fragmentShader, /uMovingDepth|uMobDepth/);
  }
});

test('the projection follows a mob, holds steady for small movements and covers long evening shadows in either depth mode', () => {
  for (const reversed of [true, false]) {
    const { near, mob, sun, draws, update } = setup(reversed);
    update();
    const { uMobMatrix, uMobDepth } = near.mob.shared;
    const matrix = uMobMatrix.value.clone();
    assert.equal(uMobDepth.value.compareFunction, reversed ? THREE.GreaterEqualCompare : THREE.LessEqualCompare);
    assert.equal(draws[0].mesh.material.uniforms.uToLight.value, uMobMatrix.value);
    for (const p of mob) {
      const head = p.clone().applyMatrix4(matrix);
      const ground = p.clone().addScaledVector(sun, -28).applyMatrix4(matrix);
      assert.ok(head.toArray().every(n => n > 0 && n < 1));
      assert.ok(Math.hypot(head.x - ground.x, head.y - ground.y) < 1e-6);
      assert.ok(ground.z > head.z && ground.z < 1);
      p.x += 0.00001;
    }
    update();
    assert.equal(uMobMatrix.value.elements[12], matrix.elements[12]);
    for (const p of mob) p.x += 20;
    update();
    assert.notEqual(uMobMatrix.value.elements[12], matrix.elements[12]);
  }
});

test('the skin and outer fur receive the same live shadow map without a second depth pass', () => {
  const { near, update, draws } = setup();
  const batch = new FaunaBatch(new THREE.Scene(), near.mob.shared);
  update();
  for (const mesh of [batch.skin.mesh, batch.pelt]) {
    assert.equal(mesh.material.uniforms.uMobDepth.value, draws[0].target.depthTexture);
    assert.match(mesh.material.fragmentShader, /mobShade\(vWorld/);
  }
  assert.equal(draws.length, 1);
});
