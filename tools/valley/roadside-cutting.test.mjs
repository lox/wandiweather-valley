import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relief, adjustRoads, boards, addPanels } from '../../internal/valley/web/js/roadside/cutting.js';
import { alignment } from '../../internal/valley/web/js/roadside/alignment.js';

test('the two steep east banks taper away at the junction and spare the carriageway', () => {
  for (const z of [-2700, -2662, -2601, -2480]) {
    const y = (d) => relief(284, z, d, 3.2, 0, 350, 352, 351);
    assert.equal(y(3.2), 351);
    assert.equal(y(-5.1), 351);
    assert.equal(y(4), 350);
    assert.ok(y(5.95) > 351.25);
    assert.equal(y(7.1), 351);
  }
  for (const z of [-2726, -2523, -2390]) assert.equal(relief(280, z, 5, 3.2, 0, 350, 352, 351), 351);
  assert.equal(relief(280, -2600, 5, 3.1, 0, 350, 352, 351), 351);
  assert.equal(relief(-80, -2600, 5, 3.2, 0, 350, 352, 351), 351);
  assert.ok(relief(272, -2447, 6.3, 3.2, 0, 350, 352, 352) < 350.35);
});
test('bend correction preserves both ends of the encoded line and ignores other roads', () => {
  // Use actual tie points outside the adjusted arc at each end.
  const road = {
    n: 0,
    w: 64,
    p: [2662, 27654, 37, -82, 34, -84, 33, -84, 32, -84, 28, -86, -2, -89, 0, -91, 6, -90, 6, -90, 3, -90, -6, -90],
    z: [3483, 6, 6, 5, 6, 7, 4, 5, 7, 8, 8, 6],
  };
  const original = structuredClone(road);
  const other = structuredClone(road);
  other.n = 1;
  const copy = structuredClone(other);
  adjustRoads({ names: ['Morses Creek Road', 'Other'], roads: [road, other] });
  assert.deepEqual(other, copy);
  assert.equal(road.p[0], original.p[0]);
  assert.ok(road.p[10] > road.p[12] && road.p[12] > road.p[14] && road.p[14] > 0);
  assert.equal(
    road.p.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b),
    2833,
  );
  assert.deepEqual(road.z, original.z);
});
test('new panels fit below the original atlas without overlaps and have separate faces', () => {
  const sheet = { at: { old: [0, 0, 2048, 1536, 1, 1] }, size: [2048, 1536] };
  addPanels(sheet);
  const slots = Object.values(sheet.at);
  for (const [i, [x, y, w, h]] of slots.entries()) {
    assert.ok(x >= 0 && y >= 0 && x + w <= sheet.size[0] && y + h <= sheet.size[1]);
    for (const [a, b, c, d] of slots.slice(0, i)) assert.ok(x >= a + c || y >= b + d || x + w <= a || y + h <= b);
  }
  for (const kind of ['town', 'blade', 'heritage', 'plaque', 'children', 'limit']) assert.ok(sheet.at[kind]);
});
test('both posts share a level footing while the shoulder and the crest stay separate', async () => {
  const { footings } = await import('../../internal/valley/web/js/roadside/cutting.js');
  const line = alignment([
    [0, 0],
    [0, 1800],
  ]);
  const pads = footings(line, () => ({ y: 354 }));
  assert.equal(pads.length, 2);
  for (const [key, pad] of [
    ['town', pads[0]],
    ['heritage', pads[1]],
  ]) {
    const { d, s } = boards[key];
    const xs = pad.ring.filter((_, i) => !(i % 2)),
      zs = pad.ring.filter((_, i) => i % 2);
    assert.ok(Math.min(...xs) > 4 && Math.min(...xs) < d - 0.7 && Math.max(...xs) > d + 0.7);
    assert.ok(Math.min(...zs) < s - 1 && Math.max(...zs) > s + 1);
    assert.deepEqual(pad.plane.slice(1), [0, 0]);
  }
  assert.ok(pads[0].plane[0] > 356 && pads[1].plane[0] === 354);
});

test('the single tin shed beyond the heritage panel replaces the mapped block and presents its long wall to the road', async () => {
  const { readFileSync } = await import('node:fs');
  const { gunzipSync } = await import('node:zlib');
  const { buildRoadside } = await import('../../internal/valley/web/js/roadside/route.js');
  const { addFaces } = await import('../../internal/valley/web/js/roadside/panels.js');
  const { buildLandmarks } = await import('../../internal/valley/web/js/landmarks.js');
  const { MATERIAL } = await import('../../internal/valley/web/js/solid.js');
  const read = (file) => readFileSync(new URL('../../internal/valley/web/model/' + file, import.meta.url));
  const manifest = JSON.parse(read('manifest.json'));
  const features = JSON.parse(gunzipSync(read(manifest.features)));
  const { line } = (features.roadside = buildRoadside(features));
  addFaces(manifest.signs);
  const { made, footprints, solids, ground } = buildLandmarks(features, { at: () => 362 }, manifest.signs);
  const block = features.buildings.find(({ r: [[x, north]] }) => x === 2564 && north === 23777);
  assert.ok(block && made.has(block), 'no generic house inside the shed');
  const inPaddock = (x, z) => x > 235 && x < 265 && z > -2420 && z < -2355;
  const found = [];
  for (let i = 0; i < footprints.length; i += 6) {
    if (inPaddock(footprints[i], footprints[i + 1])) found.push(footprints.slice(i, i + 6));
  }
  assert.equal(found.length, 1);
  const [[x, z, a, b, angle, ridge]] = found;
  const { s, d } = line.project(x, z);
  assert.ok(s > 1758 && s < 1772 && d < -8 && d > -16);
  assert.ok(-d - b < 9.5, 'long wall just beyond the narrow grass shoulder');
  assert.ok(a > 7 && a < 10 && b > 2 && b < 4 && Math.abs(Math.cos(angle)) < 0.12);
  assert.ok(ridge > 366 && ridge < 369);
  assert.ok(ground(x, z).yard?.clear);
  const roofWear = new Set();
  let horizontal = false,
    vertical = false,
    triangles = 0;
  for (const mesh of solids) {
    if (!inPaddock(mesh.position[0], mesh.position[2])) continue;
    triangles += mesh.index.length / 3;
    assert.ok(mesh.position.every(Number.isFinite) && mesh.uv.every(Number.isFinite));
    for (let i = 0; i < mesh.position.length; i += 3) {
      assert.ok(line.project(mesh.position[i], mesh.position[i + 2], 30).d < -5.5, 'clear of the road');
    }
    // The texture's u direction runs across the corrugations. Check
    // that both orientations appear on the east wall itself.
    for (let i = 0; i < mesh.index.length; i += 3) {
      const [first, second] = mesh.index.subarray(i, i + 2);
      if (mesh.tint[first * 4 + 3] !== MATERIAL.iron) continue;
      const up = mesh.normal[first * 4 + 1];
      if (up > 90 && up < 120 && mesh.uv[first * 4 + 2] === 4) roofWear.add(mesh.uv[first * 4 + 3]);
      if (mesh.normal[first * 4] < 120 || Math.abs(mesh.position[first * 3 + 2] - mesh.position[second * 3 + 2]) < 1) continue;
      if (mesh.position[first * 3 + 1] !== mesh.position[second * 3 + 1]) continue;
      if (mesh.uv[first * 4] === mesh.uv[second * 4]) horizontal = true;
      else vertical = true;
    }
  }
  assert.equal(roofWear.size, 2, 'differently oxidised north and south roof runs');
  assert.ok(horizontal && vertical, 'horizontal sheets and vertical doors');
  assert.ok(triangles < 2400);
});
