import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { THREE } from '../../internal/valley/web/js/gpu.js';
import { obstacleMeshes } from '../../internal/valley/web/js/obstacle-meshes.js';
import { nearLine, worldLine } from '../../internal/valley/web/js/ribbons.js';
import { mysticTrails, Trail } from '../../internal/valley/web/js/singletrack.js';
import { trailObstacles } from '../../internal/valley/web/js/trail-obstacles.js';

const map = JSON.parse(gunzipSync(readFileSync(new URL('../../internal/valley/web/model/features.json.gz', import.meta.url))));
const trails = mysticTrails(map).map(data => new Trail(data));
const wiggles = trails.find(t => t.id === 'wiggles');

test('the approach to Wiggles gives a choice of line over a stick, staggered rocks and a log', () => {
  const features = trailObstacles(wiggles, trails);
  assert.equal(trailObstacles(wiggles, trails), features, 'use the same objects for the mesh and contact index');
  assert.deepEqual(trailObstacles(wiggles), features);
  const intro = features.filter(f => f.distance < wiggles.start + 60);
  const rocks = intro.filter(f => f.kind === 'rock');
  assert.ok(rocks.length >= 2 && rocks.some(f => f.offset < 0) && rocks.some(f => f.offset > 0));
  for (const kind of ['stick', 'log']) {
    const f = intro.find(f => f.kind === kind);
    const { heading, half } = wiggles.at(f.distance);
    const across = Math.abs(f.dx * Math.cos(heading) + f.dz * Math.sin(heading));
    assert.ok(across > Math.abs(f.offset), 'spans the centre line');
    assert.ok(half + Math.abs(f.offset) - across - f.radius > 0.5, 'room to pass on the other side');
    assert.ok(kind === 'log' ? f.height > 0.1 : f.height < 0.05);
  }
});

test('keep debris off roads, crossings, gates and the takeoff and landing of each jump', () => {
  const names = new Set(trails.map(t => t.way ?? t.name));
  const roads = nearLine([...map.roads, ...map.bridges].filter(r => !names.has(map.names[r.n]))
    .map(r => [worldLine(r.p), r.w / 20]), 0.6);
  for (const t of trails) {
    const others = nearLine(trails.filter(q => q !== t).map(q => [q.samples.flatMap(p => [p.x, p.z]), q.half]), 1.5);
    const easy = t.style === 'Flow' || t.style === 'Jumps';
    const features = trailObstacles(t, trails);
    assert.ok(features.length > 0);
    if (!easy) assert.ok(features.some(f => f.kind === 'log'));
    for (const f of features) {
      const label = t.name + ' ' + f.kind + ' at ' + f.distance;
      assert.ok(f.distance > t.start + 12 && f.distance < t.length - 10, label);
      assert.ok(t.features.every(q => f.distance <= q.distance - 9 || f.distance >= q.distance + 18), label);
      assert.ok(f.height > 0 && f.height <= 0.24 && f.radius > 0 && f.height < 2 * f.radius, label);
      const at = t.at(f.distance, f.offset);
      assert.deepEqual([f.x, f.y, f.z], [at.x, at.y, at.z], label);
      const space = Math.abs(f.offset) - Math.hypot(f.dx, f.dz) - f.radius;
      if (easy) assert.ok(space > at.half * 0.36 && f.height <= 0.07, label);
      if (space < 0.05) assert.ok(f.height <= 0.17, label);
      const width = Math.abs(f.dx * Math.cos(at.heading) + f.dz * Math.sin(at.heading)) + f.radius;
      assert.ok(at.half + Math.abs(f.offset) - width > 0.5, label + ' leaves a bypass');
      for (const side of [-1, 0, 1]) {
        const x = f.x + side * f.dx, z = f.z + side * f.dz;
        assert.ok(!roads(x, z) && !others(x, z), label);
      }
    }
  }
});

test('a crossing added to the map clears the obstacle in both directions without changing the rest of the trail', () => {
  const features = trailObstacles(wiggles);
  const log = features.find(f => f.kind === 'log');
  const crossing = new Trail({ points: [-5, 0, 5].map(d => [log.x + d, log.z, log.y]), half: 1.5, rough: 0, bank: 0 });
  const filtered = trailObstacles(wiggles, [wiggles, crossing]);
  assert.deepEqual(filtered, features.filter(f => f !== log));
  assert.ok(trailObstacles(wiggles).includes(log));
});

test('the first stick and log have broken side limbs, uneven ends and exposed wood', () => {
  const viewer = {
    scene: new THREE.Scene(), near: { scene: new THREE.Scene(), forget() {} },
    ground: { material: { uniforms: {} } }, trails,
  };
  const meshes = obstacleMeshes(viewer, [wiggles]);
  for (const kind of ['stick', 'log']) {
    const f = trailObstacles(wiggles, trails).find(q => q.kind === kind);
    const span = Math.hypot(f.dx, f.dz), tones = new Set(), tips = new Set();
    let limb = 0;
    for (const block of viewer.scene.children[0].children) {
      const { position, tint } = block.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i) - f.x, z = position.getZ(i) - f.z;
        if (Math.hypot(x, z) > span + f.radius) continue;
        const along = (x * f.dx + z * f.dz) / span;
        const side = (z * f.dx - x * f.dz) / span;
        if (along > span - 0.4 * f.radius) tips.add(Math.round(along * 1000));
        if (Math.abs(along) < 0.8 * span) tones.add(tint.getX(i));
        if (along * f.offset > 0) limb = Math.max(limb, side);
      }
    }
    assert.ok(limb > 3.6 * f.radius, kind + ' branches towards approaching rider on verge side');
    assert.ok(tips.size >= 5 && tones.size >= 4, kind + ' has split grain and weathering');
  }
  meshes.dispose();
});

test('the visible timber and stone share positions and heights with the tyres and cast nearby shadows', () => {
  const viewer = {
    scene: new THREE.Scene(), near: { scene: new THREE.Scene(), forget() {} },
    ground: { material: { uniforms: {} } }, trails,
  };
  const meshes = obstacleMeshes(viewer, [wiggles]);
  const blocks = viewer.scene.children[0].children;
  assert.ok(blocks.length > 1);
  const shadows = viewer.near.scene.children[0].children;
  const features = trailObstacles(wiggles, trails);
  for (const f of features) {
    meshes.update(f);
    let top = -Infinity;
    for (const [i, block] of blocks.entries()) {
      assert.equal(block.geometry, shadows[i].geometry);
      assert.equal(block.visible, shadows[i].visible);
      if (!block.visible) continue;
      const { position } = block.geometry.attributes;
      for (let j = 0; j < position.count; j++) {
        if (Math.hypot(position.getX(j) - f.x, position.getZ(j) - f.z) < 0.05)
          top = Math.max(top, position.getY(j));
      }
    }
    assert.ok(Math.abs(top - f.y - f.height) < 0.018, f.kind + ' at ' + f.distance);
  }
  meshes.update({ x: 1000, y: 600, z: 1000 });
  assert.ok(blocks.every(b => !b.visible));
  let disposed = 0;
  for (const b of blocks) b.geometry.addEventListener('dispose', () => disposed++);
  meshes.dispose();
  assert.equal(disposed, blocks.length);
  assert.equal(viewer.scene.children.length + viewer.near.scene.children.length, 0);
});
