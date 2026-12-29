import test from 'node:test';
import assert from 'node:assert/strict';
import { orientOrchards, buildNets } from '../../internal/valley/web/js/roadside/nets.js';

const east = { k: 'apple', a: 1.393, p: [-1540, -2926, 187, -66, 1018, -2288, -363, -356, -1276, 296] };
const west = { k: 'apple', a: -0.2285, p: [-5669, -2823, 2865, -503, -72, -263, 555, -71, 72, 269, 324, -72, -263, -1418, -3745, 925] };

test('only surveyed apple blocks change, once, and changed source geometry stays native', () => {
  const other = { ...east, k: 'nut' },
    moved = { ...east, p: [...east.p.slice(0, -1), 295] };
  const features = { orchards: [east, west, other, moved] };
  orientOrchards(features);
  const [facingRoad, farSide, alongRoad] = features.orchards;
  assert.equal(features.orchards.length, 5);
  assert.deepEqual(facingRoad.p, east.p);
  assert.ok(Math.abs(Math.cos(facingRoad.a)) > 0.96);
  assert.equal(farSide.a, west.a);
  assert.equal(farSide.net, undefined);
  assert.ok(Math.abs(Math.sin(alongRoad.a)) > 0.96);
  assert.deepEqual(features.orchards.slice(-2), [other, moved]);
  const once = structuredClone(features);
  orientOrchards(features);
  assert.deepEqual(features, once);
});

class Solid {
  faces = [];
  beams = [];
  get n() {
    return this.faces.length;
  }
  face(...args) {
    this.faces.push(args);
  }
  beam(...args) {
    this.beams.push(args);
  }
  arrays() {
    return { faces: this.faces, beams: this.beams };
  }
}

test('nets follow trellis ends and slope with open space beneath the hem', () => {
  const features = { orchards: [east] },
    solids = [];
  const orchardRows = () => [{ from: 0, to: 94, at: (t) => [t, 0] }];
  const bank = (x) => ({ y: 50 + x / 12 });
  const options = {
    features,
    bank,
    solids,
    Solid,
    skin: (material, colour, extra) => ({ material, colour, ...extra }),
    MATERIAL: { mesh: 16, timber: 4 },
    orchardRows,
    APPLE_ROW: 4.2,
  };
  buildNets(options);
  assert.equal(solids.length, 0);
  orientOrchards(features);
  buildNets(options);
  assert.equal(solids.length, 3);
  const { faces } = solids.find((s) => s.nets === 'spread');
  const { beams } = solids.find((s) => !s.nets);
  assert.ok(faces.length > 10 && beams.length >= 3);
  for (const [base] of beams) assert.ok(Math.abs((base[0] - 2) % 9) < 0.001);
  for (const [points, normal, uv, finish] of faces) {
    assert.equal(finish.material, 16);
    assert.equal(finish.opening, 1);
    assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-6);
    assert.equal(uv.length, points.length);
    for (const [x, y, z] of points) {
      assert.ok(x > 0 && x < 50);
      assert.ok(Math.abs(z) < 1.5);
      assert.ok(y - bank(x).y > 0.8 && y - bank(x).y < 4.8);
    }
  }
});

test('the cloth gathers on the wire in winter while posts stay put, including across a date change in the same scene', async () => {
  const { Built } = await import('../../internal/valley/web/js/built.js');
  const { Solid, MATERIAL, skin } = await import('../../internal/valley/web/js/solid.js');
  const { THREE } = await import('../../internal/valley/web/js/gpu.js');
  const features = { orchards: [east] }, solids = [];
  orientOrchards(features);
  buildNets({
    features, solids, Solid, MATERIAL, skin, APPLE_ROW: 4.2, bank: () => ({ y: 0 }),
    orchardRows: () => [{ from: 0, to: 22, at: (t) => [t, 0] }],
  });
  const built = new Built({ solids, tiles: [], cables: [] }, null, {});
  const eye = new THREE.Vector3(10, 2, 0);
  const frustum = { intersectsBox: () => true };
  for (const [time, spread] of [
    ['2026-12-29T11:00:00+11:00', true],
    ['2027-02-03T08:00:00+11:00', true],
    ['2027-05-31T23:59:00+10:00', true],
    ['2027-06-01T00:00:00+10:00', false],
    ['2027-07-18T11:00:00+10:00', false],
    ['2027-10-31T23:59:00+11:00', false],
    ['2027-11-01T00:00:00+11:00', true],
  ]) {
    built.setDate(Date.parse(time));
    built.select(eye, frustum, 2, 900);
    built.cast({ centre: eye, radius: 100 });
    const visible = built.blocks.filter((b) => b.mesh.visible);
    assert.equal(visible.length, 2);
    assert.ok(visible.every((b) => b.shade.visible));
    assert.ok(built.blocks.filter((b) => !b.mesh.visible).every((b) => !b.shade.visible));
    const [posts, fabric] = visible.sort((a, b) => Math.abs(a.box.max.z - a.box.min.z) - Math.abs(b.box.max.z - b.box.min.z));
    assert.ok(posts.box.min.y < 3.3 && posts.box.max.y >= 4);
    if (spread) assert.ok(fabric.box.max.z > 0.95 && fabric.box.min.y < 1.9);
    else assert.ok(fabric.box.max.z < 0.16 && fabric.box.min.y > 3.4);
    built.select(new THREE.Vector3(1000, 0, 0), frustum, 2, 900);
    assert.ok(built.blocks.every((b) => !b.mesh.visible));
  }
});
