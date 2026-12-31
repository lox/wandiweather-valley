import assert from 'node:assert/strict';
import test from 'node:test';
import { THREE } from '../../internal/valley/web/js/gpu.js';
import { Trailside } from '../../internal/valley/web/js/trailside.js';

function ride(curvature = 0, roughness = 0, features = []) {
  const text = [];
  const viewer = {
    scene: new THREE.Scene(), near: { scene: new THREE.Scene(), forget() {} },
    ground: { material: { uniforms: {} } },
  };
  const trail = {
    name: 'Couch Surfer', start: 0, length: 560, grade: 'green', features,
    at(s, x = 0) {
      assert.ok(s >= 0 && s <= this.length);
      return { x, y: 400, z: -s, heading: 0, half: 1.2, roughness, curvature: s > 25 && s < 36 ? curvature : 0 };
    },
  };
  const rider = { ...trail.at(20), distance: 20, offset: 0, speed: 10, pitch: 0, skid: 0, impact: 0, load: 1, retry: 0, brake: 0 };
  const side = new Trailside(viewer);
  const previous = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class {
    getContext() { return { fillRect() {}, fillText: s => text.push(s) }; }
  };
  try {
    side.open(trail);
  } finally {
    if (previous) globalThis.OffscreenCanvas = previous;
    else delete globalThis.OffscreenCanvas;
  }
  side.update(rider, 0, 0);
  return { side, rider, viewer, trail, text };
}

test('the start names the run and the posts count down to the finish without blocking the track', () => {
  const { side, trail, viewer, text } = ride();
  assert.ok(text.some(s => s.toLowerCase() === trail.name.toLowerCase()));
  assert.ok(text.some(s => /finish/i.test(s)));
  assert.ok(text.includes('500 m') && text.includes('250 m'));
  const boards = viewer.scene.children.find(m => m.isGroup);
  const at = [];
  for (const { geometry } of boards.children) {
    const pos = geometry.attributes.position;
    for (const i of geometry.index.array) {
      assert.ok(Math.abs(pos.getX(i)) > 1.2, 'shoulder posts leave the whole tread clear');
      if (pos.getY(i) > 400.7) at.push(-pos.getZ(i));
    }
  }
  for (const s of [0, 60, 310, 560]) assert.ok(at.some(a => Math.abs(a - s) < 5), `missing marker at ${s} m`);
  assert.ok(viewer.near.scene.children.length);
  let disposed = 0;
  for (const { geometry } of boards.children) geometry.addEventListener('dispose', () => disposed++);
  const count = boards.children.length;
  side.close();
  assert.equal(disposed, count);
  assert.equal(viewer.scene.children.length + viewer.near.scene.children.length, 0);
});

test('a race has gate boards but a skid follows the actual bike off the centreline', () => {
  const { side, rider, trail } = ride();
  rider.race = { trail, distance: 20 };
  Object.assign(rider, { x: 1, skid: 1, brake: 1, distance: 26 });
  side.update(rider, 0.03, 0);
  rider.z -= 0.3;
  rider.distance += 0.3;
  side.update(rider, 0.03, 0);
  const { geometry } = side.marks;
  assert.ok(side.boards && geometry.instanceCount);
  assert.equal(geometry.attributes.from.getX(0), 1);
  side.close();
});

test('sharp turns have a warning board on the outside, facing approaching riders', () => {
  for (const turn of [-1, 1]) {
    const { viewer } = ride(0.16 * turn);
    const boards = viewer.scene.children.find(m => m.isGroup);
    const face = [];
    for (const { geometry } of boards.children) {
      const { position: pos, normal } = geometry.attributes;
      for (const i of geometry.index.array) {
        if (Math.abs(pos.getZ(i) + 30) < 7 && normal.getZ(i) > 0.8 && pos.getY(i) > 400.8) face.push(pos.getX(i));
      }
    }
    assert.ok(face.length && face.every(x => x * turn < -1.2));
  }
});

test('short stakes pick out both shoulders at a jump lip, leaving an ordinary roller unmarked', () => {
  const { viewer } = ride(0, 0, [{ type: 'Tabletop', distance: 30 }, { type: 'Roller', distance: 45 }]);
  const points = [];
  const boards = viewer.scene.children.find(m => m.isGroup);
  for (const { geometry } of boards.children) {
    const pos = geometry.attributes.position;
    for (const i of geometry.index.array) {
      if (Math.abs(pos.getZ(i) + 30) < 1 && pos.getY(i) > 400.2) points.push(pos.getX(i));
      assert.ok(Math.abs(pos.getZ(i) + 45) > 1);
    }
  }
  assert.ok(points.some(x => x > 1.2) && points.some(x => x < -1.2));
});

test('gravel remains scattered along both edges when a run restarts, with larger rocks on rough ground', () => {
  const { side, rider, trail } = ride();
  const stones = () => {
    const g = side.gravel.geometry;
    const a = g.attributes.stone;
    return Array.from({ length: g.instanceCount }, (_, i) => [a.getX(i), a.getZ(i), a.getW(i)]);
  };
  const before = stones();
  assert.ok(before.some(([x]) => x > 0.9) && before.some(([x]) => x < -0.9));
  for (const [x, , r] of before) assert.ok(Math.abs(x) - r > 0.65);
  side.update({ ...rider, ...trail.at(300), distance: 300 }, 0.03, 0);
  assert.ok(stones().every(([, z]) => Math.abs(z + 300) < 100));
  side.update(rider, 0.03, 0);
  assert.deepEqual(stones(), before);
  const { side: rocky } = ride(0, 1);
  const g = rocky.gravel.geometry;
  assert.ok(Array.from({ length: g.instanceCount }, (_, i) => g.attributes.stone.getW(i)).some(r => r > 0.15));
});

test('Free ride keeps both verges around the bike on a return trip without starting a race', () => {
  const { side, viewer, rider, trail } = ride();
  viewer.trails = [trail];
  side.open(null);
  const visit = (s, heading, distance) => {
    Object.assign(rider, trail.at(s), { heading, distance });
    side.update(rider, 0, 0);
  };
  visit(100, 0, 4);
  assert.ok(!side.boards && !side.texture, 'no gates or race signs');
  assert.ok(side.gravel?.geometry.instanceCount > 0);
  const { geometry } = side.gravel;
  const { stone } = geometry.attributes;
  const stones = () => Array.from({ length: geometry.instanceCount }, (_, i) => [stone.getX(i), stone.getZ(i), stone.getW(i)]);
  const before = stones();
  for (const sign of [-1, 1]) {
    assert.ok(before.some(([x, z]) => x * sign > 1 && z < -118));
    assert.ok(before.some(([x, z]) => x * sign > 1 && z > -82));
  }
  visit(100, Math.PI, 6);
  assert.deepEqual(stones(), before, 'turning around does not move rocks');
  visit(330, Math.PI, 236);
  assert.ok(stones().every(([, z]) => Math.abs(z + 330) < 60));
  rider.x = -500;
  side.update(rider, 0, 0);
  assert.equal(geometry.instanceCount, 0, 'no trail gravel out on the road');
  visit(100, Math.PI, 0);
  assert.equal(geometry.attributes.stone, stone, 'reuse one bounded buffer');
  assert.deepEqual(stones(), before);
  side.close();
  assert.equal(viewer.scene.children.length + viewer.near.scene.children.length, 0);
});

test('pine shoots and cut stumps stay outside the line and share the forest light and shadow geometry', () => {
  const { side, viewer, rider, trail } = ride();
  viewer.trails = [trail];
  viewer.trees = { shared: { uLeafInk: {}, uBarkA: {} } };
  viewer.near.moving = { shared: { uMovingStrength: { value: 1 } } };
  viewer.near.mob = { shared: { uMobStrength: { value: 1 } } };
  viewer.dem = { at: (x, z) => 400 + x - z };
  side.open(null);
  Object.assign(rider, trail.at(100));
  side.update(rider, 0);
  assert.ok(side.pines?.geometry.instanceCount > 0);
  const { geometry, material } = side.pines;
  assert.equal(material.uniforms.uLeafInk, viewer.trees.shared.uLeafInk);
  assert.match(material.vertexShader, /sway\(p, windAt\(root.xz\), height/);
  assert.equal(side.pines.caster.material.vertexShader, material.vertexShader);
  assert.match(material.fragmentShader, /o = treeLeaf\(/);
  assert.equal(material.uniforms.uMovingStrength, viewer.near.moving.shared.uMovingStrength);
  assert.equal(material.uniforms.uMobStrength, viewer.near.mob.shared.uMobStrength);
  assert.ok(viewer.near.scene.children.some(m => m.geometry === geometry));
  const { root } = geometry.attributes;
  const plants = Array.from({ length: geometry.instanceCount }, (_, i) => root.getW(i));
  assert.ok(plants.some(h => h > 0.6) && plants.some(h => h < 0));
  for (let i = 0; i < plants.length; i++) {
    assert.ok(Math.abs(root.getX(i)) > 1.2 + 0.52);
    assert.ok(Math.abs(root.getY(i) - viewer.dem.at(root.getX(i), root.getZ(i))) < 0.001, 'base height before the painted cut');
  }
  let disposed = 0;
  geometry.addEventListener('dispose', () => disposed++);
  side.close();
  assert.equal(disposed, 1);
  assert.equal(viewer.scene.children.length + viewer.near.scene.children.length, 0);
});

test('a crossing trail cuts through the pines and larger slabs on both verges', () => {
  const { side, viewer, rider, trail } = ride(0, 1);
  viewer.trails = [trail];
  viewer.trees = { shared: {} };
  viewer.dem = { at: () => 400 };
  side.open(null);
  const across = z => Math.abs(z + 20) < 2;
  rider.ground = { line: (x, z) => across(z) ? { trail: {}, half: 2, offset: z + 20 } : null };
  side.update(rider, 0);
  for (const [mesh, name] of [[side.pines, 'root'], [side.gravel, 'stone']]) {
    const data = mesh.geometry.attributes[name];
    for (let i = 0; i < mesh.geometry.instanceCount; i++) {
      if (Math.abs(data.getW(i)) > 0.065) assert.ok(!across(data.getZ(i)), name);
    }
  }
});

test('braking kicks up more grit, airborne tyres stop throwing it, wet ground suppresses dust', () => {
  const run = (skid, wet) => {
    const { side, rider } = ride();
    for (let i = 0; i < 20; i++) {
      rider.z -= 0.25;
      rider.distance += 0.25;
      side.update({ ...rider, skid }, 0.025, wet);
    }
    const { material, geometry } = side.spray;
    assert.ok(material.depthTest && !material.depthWrite);
    assert.equal(material.blendSrcAlpha, THREE.ZeroFactor);
    assert.equal(material.blendDstAlpha, THREE.OneFactor);
    const count = geometry.instanceCount;
    const { centre } = geometry.attributes;
    let clouds = 0;
    for (let i = 0; i < count; i++) {
      assert.ok(centre.getZ(i) > rider.z && centre.getY(i) > 399.9);
      if (centre.getW(i) > 0.05) clouds++;
    }
    for (let i = 0; i < 50; i++) side.update({ ...rider, airborne: true }, 0.025, wet);
    assert.equal(geometry.instanceCount, 0);
    return { count, clouds };
  };
  const dry = run(1, 0), wet = run(1, 1), rolling = run(0, 0);
  assert.ok(dry.count > rolling.count && rolling.count > 0);
  assert.ok(wet.count > 0 && dry.clouds > 0 && wet.clouds === 0);
});

test('dust stops at a log when the rear tyre comes off the dirt', () => {
  const { side, rider } = ride();
  side.update({ ...rider, skid: 1, tread: { rear: { kind: 'log', rise: 0.1 } } }, 0.08);
  assert.equal(side.spray.geometry.instanceCount, 0);
  side.update({ ...rider, skid: 1, tread: { front: { kind: 'log', rise: 0.1 } } }, 0.08);
  assert.ok(side.spray.geometry.instanceCount > 0);
});

test('a skid on sealed asphalt leaves the loose dirt and dust behind on the verge', () => {
  const { side, rider } = ride();
  Object.assign(rider, { seal: 1, skid: 0.9 });
  for (let i = 0; i < 20; i++) side.update(rider, 0.025, 0);
  assert.equal(side.spray.geometry.instanceCount, 0);
  rider.seal = 0;
  side.update(rider, 0.1, 0);
  assert.ok(side.spray.geometry.instanceCount > 0);
});

test('a fall throws one burst of dirt from the side that hits the ground after the wheels stop', () => {
  function crash(sign, power, wet) {
    const { side, rider } = ride();
    rider.speed = 0;
    rider.recovery = 1.8;
    rider.fall = { kind: 'washout', side: sign, elapsed: 0.05, speed: 12, slide: 1, power };
    side.update(rider, 0.025, wet);
    assert.equal(side.particles.length, 0);
    rider.fall.elapsed = 0.42;
    side.update(rider, 0, wet);
    assert.equal(side.particles.length, 0);
    side.update(rider, 0.025, wet);
    const count = side.particles.length;
    assert.ok(count > 0 && count <= side.spray.geometry.attributes.centre.count);
    assert.ok(side.particles.every(q => q.x * sign > 0 && Number.isFinite(q.age)));
    const along = side.particles.map(q => q.z);
    assert.ok(Math.max(...along) - Math.min(...along) > 0.3, 'contact from hip to glove');
    assert.equal(side.particles.some(q => q.dust), !wet);
    assert.equal(side.marks.geometry.instanceCount, 0);
    for (let i = 0; i < 50; i++) {
      rider.fall.elapsed += 0.025;
      side.update(rider, 0.025, wet);
    }
    assert.equal(side.particles.length, 0);
    return count;
  }
  assert.ok(crash(-1, 1, 0) > crash(1, 0.2, 1));
});

function slide(fps, settings = {}, wet = 0) {
  const { side, rider } = ride();
  Object.assign(rider, { skid: 0.9, offset: 0.36 }, settings);
  const move = () => {
    rider.distance += rider.speed / fps;
    rider.z = -rider.distance;
    rider.x = rider.offset;
    side.update(rider, 1 / fps, wet);
  };
  for (let i = 0; i <= fps; i++) move();
  return { side, rider, move, marks: side.marks };
}

test('the rut follows the rear contact patch continuously at 10 and 60 fps', () => {
  for (const fps of [10, 60]) {
    const { rider, marks } = slide(fps);
    const { geometry: g, material } = marks;
    assert.ok(marks.visible && material.depthTest && !material.depthWrite);
    assert.equal(material.blendSrcAlpha, THREE.ZeroFactor);
    assert.equal(material.blendDstAlpha, THREE.OneFactor);
    const { from, to } = g.attributes;
    assert.ok(g.instanceCount > 0);
    for (let i = 0; i < g.instanceCount; i++) {
      if (i) assert.equal(from.getY(i), to.getY(i - 1), 'no gap between impressions');
      assert.ok(Math.abs(to.getX(i) - rider.offset) < 0.001);
      assert.ok(from.getY(i) - to.getY(i) <= 0.25, 'resolve the quarter-metre ground triangles');
    }
    const last = to.getY(g.instanceCount - 1);
    assert.ok(Math.abs(last - from.getY(0) + 10) < 0.002);
    assert.ok(Math.abs(last - rider.z - 0.63) < 0.001, 'behind the bottom bracket');
  }
});

test('a drifting rear wheel leaves its rut and throws dirt outside the direction of travel', () => {
  const { side, marks, rider } = slide(60, { yawSlip: 0.32, skid: 0.88 });
  const { instanceCount, attributes: { to } } = marks.geometry;
  const x = rider.x - 0.63 * Math.sin(rider.yawSlip);
  assert.ok(Math.abs(to.getX(instanceCount - 1) - x) < 0.001);
  assert.ok(side.particles.length > 0 && side.particles.every(q => Math.abs(q.x - x) < 0.001));
});

test('loaded slipping tyres press harder into mud than stone and leave no mark without contact', () => {
  const depth = (settings, wet) => {
    const { geometry } = slide(10, settings, wet).marks;
    return geometry.instanceCount ? geometry.attributes.trace.getX(0) : 0;
  };
  const dry = depth({}, 0);
  assert.ok(dry > 0 && dry < depth({}, 1));
  assert.ok(dry > depth({ roughness: 1 }, 0));
  assert.ok(dry > depth({ load: 0.2 }, 0) && dry > depth({ skid: 0.15 }, 0));
  for (const settings of [{ speed: 0 }, { skid: 0 }, { airborne: true }, { load: 0 }]) assert.equal(depth(settings, 1), 0);
  const { marks, rider } = slide(60, { brake: 0.9 });
  const { instanceCount, attributes: { to } } = marks.geometry;
  assert.ok(Array.from({ length: instanceCount }, (_, i) => to.getY(i)).some(z => Math.abs(z - rider.z + 0.63) < 0.001));
});

test('a brief skid still registers at low frame rates and its tread stays joined as brake load changes', () => {
  const { marks, rider, move } = slide(10, { skid: 0 });
  const { from, to, trace } = marks.geometry.attributes;
  rider.skid = 0.86;
  rider.offset += 0.24;
  move();
  const n = marks.geometry.instanceCount;
  assert.ok(n > 0 && trace.getX(0) < trace.getX(n - 1));
  rider.brake = 0.8;
  move();
  assert.equal(from.getZ(n), to.getZ(n - 1), 'same tyre edge across the join');
  const run = Math.hypot(to.getX(n - 1) - from.getX(0), to.getY(n - 1) - from.getY(0));
  assert.ok(Math.abs(trace.getW(n) - trace.getW(0) - run) < 1e-5, 'phase follows the ground covered sideways too');
});

test('a jump, retry or teleport breaks the rut, with earlier marks fading in riding time', () => {
  const { marks, rider, move, side } = slide(10);
  const g = marks.geometry;
  for (const change of [{ airborne: true }, { retry: 1 }, { distance: 100 }, { distance: 99 }]) {
    const n = g.instanceCount;
    Object.assign(rider, change);
    move();
    assert.equal(g.instanceCount, n, 'must not draw across a discontinuity');
    if (rider.airborne) {
      rider.airborne = false;
      move();
      assert.equal(g.instanceCount, n, 'no line to touchdown');
    }
    move();
    assert.ok(g.instanceCount > n);
  }
  rider.speed = 0;
  for (let i = 0; i < 200; i++) side.update(rider, 0, 0);
  assert.ok(marks.visible);
  for (let i = 0; i < 200; i++) move();
  assert.equal(marks.visible, false);
});

test('a continuous skid keeps a fixed GPU budget and keeps writing at the wheel', () => {
  const { marks, rider, move } = slide(10, { brake: 1 });
  const g = marks.geometry, { to } = g.attributes;
  const capacity = to.count;
  for (let i = 0; i < 450; i++) move();
  assert.equal(g.attributes.to, to);
  assert.ok(g.instanceCount <= capacity);
  assert.ok(Array.from({ length: g.instanceCount }, (_, i) => to.getY(i)).some(z => Math.abs(z - rider.z - 0.63) < 0.001));
});

test('leaving a race clears furniture and shadows but free riding still displaces dirt under the wheels', () => {
  const { side, viewer, rider } = ride();
  const patches = Array.from({ length: 9 }, () => new THREE.Vector3(1, -32, -32));
  viewer.meadow = { litter: { patches } };
  side.open(null);
  assert.deepEqual(viewer.scene.children, [side.marks, side.spray]);
  assert.equal(viewer.near.scene.children.length, 0);
  assert.equal(side.marks.material.uniforms.uPatches.value, patches, 'use the live terrain grid across trail edges');
  Object.assign(rider, { trail: null, x: -1190, z: 464, offset: undefined, heading: Math.PI / 2, pitch: 0.22, skid: 0.84 });
  side.update(rider, 0.1);
  rider.x += 0.96;
  rider.z -= 0.15;
  rider.distance += 1;
  side.update(rider, 0.1);
  const { instanceCount: n, attributes: { from, to } } = side.marks.geometry;
  const back = 0.63 * Math.cos(rider.pitch);
  assert.ok(n >= 8);
  assert.ok(Math.abs(from.getX(0) + 1190 + back) < 0.001);
  assert.ok(Math.abs(to.getX(n - 1) - rider.x + back) < 0.001);
  assert.ok(Math.abs(to.getY(n - 1) - rider.z) < 0.001);
  const { instanceCount, attributes: { centre } } = side.spray.geometry;
  assert.ok(instanceCount > 0);
  for (let i = 0; i < instanceCount; i++) assert.ok(centre.getX(i) < rider.x && centre.getY(i) > 399);
  let disposed = 0;
  for (const m of viewer.scene.children) m.geometry.addEventListener('dispose', () => disposed++);
  side.close();
  side.close();
  assert.equal(disposed, 2);
  assert.equal(viewer.scene.children.length, 0);
});

test('free riding follows a wrapped heading and never bridges a relocation even as the odometer advances', () => {
  const side = new Trailside({ scene: new THREE.Scene(), ground: { material: { uniforms: {} } } });
  side.open(null);
  const rider = { x: 75, y: 312, z: 22, distance: 0, heading: Math.PI - 0.01, speed: 10, pitch: 0, skid: 1, brake: 0, load: 1, impact: 0, roughness: 0 };
  const move = () => {
    rider.distance++;
    rider.z++;
    side.update(rider, 0.1);
  };
  move();
  rider.heading = -Math.PI + 0.01;
  move();
  const { geometry } = side.marks;
  const n = geometry.instanceCount;
  assert.ok(n > 0);
  for (let i = 0; i < n; i++) assert.ok(Math.abs(geometry.attributes.to.getX(i) - rider.x) < 0.01);
  rider.x = -5300;
  move();
  assert.equal(geometry.instanceCount, n);
  move();
  assert.ok(geometry.instanceCount > n);
  assert.ok(Math.abs(geometry.attributes.from.getX(n) - rider.x) < 0.01);
});
