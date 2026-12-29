import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { FORM } from '../../internal/valley/web/js/forest.js';
import { growTrees, growPollards } from '../../internal/valley/web/js/grow.js';
import { Trees, formShapes } from '../../internal/valley/web/js/trees.js';
import { worldLine, banks } from '../../internal/valley/web/js/ribbons.js';
import { buildRoadside } from '../../internal/valley/web/js/roadside/route.js';
import { vergeOffset } from '../../internal/valley/web/js/roadside/bright.js';

const shapes = growTrees();
const elms = growPollards();

// Sample the bark, not just the bounding box of the leafy crown.
function section(mesh, low, high, leaf = false) {
  const points = [];
  for (let i = 0; i < mesh.position.length; i += 3) {
    const [x, y, z] = mesh.position.subarray(i, i + 3);
    if (y >= low && y <= high && !!mesh.bend[(i / 3) * 4 + 2] === leaf) points.push(Math.hypot(x, z));
  }
  return Math.max(0, ...points);
}

test('Cobden elms carry heavy shoulders below a group of upright stems in both meshes', () => {
  assert.equal(elms.length, 3);
  for (const { lods, form } of elms) {
    assert.equal(form, FORM.avenue);
    assert.equal(lods.length, 2);
    for (const mesh of lods) {
      assert.ok(mesh.position.every(Number.isFinite));
      assert.ok(mesh.index.every((v) => v < mesh.position.length / 3));
      assert.ok(mesh.position.length / 3 < 65536);
      const waist = section(mesh, 0.9, 1.7);
      assert.ok(waist > 0.55 && waist < 0.92, 'stout, clear bole ' + waist);
      assert.ok(section(mesh, -0.1, 0.25) > waist, 'foot flares');
      assert.ok(section(mesh, 2.6, 3.7) > 1.1, 'low, spreading fork');
      assert.ok(section(mesh, 4, 6) > 1.6);
      assert.ok(section(mesh, 2.3, 4.4, true) > 0.6, 'shoots at the forks');
      assert.ok(section(mesh, 0, 4, true) <= 3.4, 'no low leaves over the lane');
      assert.ok(section(mesh, 7, 14, true) > 8, 'overhead shade');
    }
  }
  assert.ok(section(elms[1].lods[0], 3, 4.25) > section(elms[0].lods[0], 3, 4.25) + 0.6, 'long lateral elbow');
});

test('a close elm shares its distant avenue picture without changing the next instance', () => {
  const canopy = new Trees();
  canopy.forms = formShapes(shapes);
  canopy.atlasShapes = shapes;
  canopy.shapes = [...shapes, ...elms];
  const bits = (9 << 12) | (FORM.avenue << 8) | 76;
  const data = new Uint16Array([1, 2, 500, bits, 5, 8, 500, bits]);
  const tile = { data, pollards: { 0: { variant: 1, turn: -1.3 } } };
  const out = canopy.tree(tile, 0, {});
  assert.equal(out.shape, shapes.length + 1);
  assert.equal(out.turn, -1.3);
  assert.equal(out.wide, 1);
  assert.equal(out.form, FORM.avenue);
  assert.deepEqual(canopy.tree(tile, 1, out), canopy.tree({ data }, 1, {}));
  assert.equal(out.shape, canopy.forms[FORM.avenue].first);
  assert.ok(shapes.length <= 32);
});

test('the Cobden path goes behind the elms and rejoins the original path at the bend', () => {
  const read = (p) => readFileSync(new URL('../../internal/valley/web/model/' + p, import.meta.url));
  const features = JSON.parse(gunzipSync(read(JSON.parse(read('manifest.json')).features)));
  const way = features.roads.find(({ w, p }) => w === 15 && p[0] === -15964 && p[1] === 55074);
  const before = worldLine(way.p);
  const { bright } = buildRoadside(features);
  const after = worldLine(way.p);
  assert.deepEqual(after.slice(0, 2), before.slice(0, 2));
  assert.deepEqual(after.slice(44), before.slice(44));
  const ground = banks(features, [], { at: () => 310 });
  for (const s of [310, 330, 370, 389, 410, 430, 451]) {
    assert.equal(vergeOffset(ground, bright.at, s, 5.2), 5.2, 'station ' + s);
  }
  buildRoadside(features);
  assert.deepEqual(worldLine(way.p), after);
});

test('there is a single elm opposite Wills with a clear view behind its trunk', () => {
  const read = (p) => readFileSync(new URL('../../internal/valley/web/model/' + p, import.meta.url));
  const { replaces, bright } = buildRoadside(JSON.parse(gunzipSync(read(JSON.parse(read('manifest.json')).features))));
  assert.ok(replaces(-1595, -5489));
  assert.ok(!replaces(...bright.at(304, -12)));
  assert.ok(!replaces(...bright.at(291, -17)));
});
