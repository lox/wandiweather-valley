import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { FORM } from '../../internal/valley/web/js/forest.js';
import { growTrees } from '../../internal/valley/web/js/grow.js';
import * as trees from '../../internal/valley/web/js/trees.js';
import { buildRoadside } from '../../internal/valley/web/js/roadside/route.js';
import { orientOrchards } from '../../internal/valley/web/js/roadside/nets.js';

const read = (file) => readFileSync(new URL('../../internal/valley/web/model/' + file, import.meta.url));
const features = JSON.parse(gunzipSync(read(JSON.parse(read('manifest.json')).features)));
const { line, plants, replaces } = buildRoadside(features);
const shapes = growTrees();

test('purple-leaved ornamentals use their own packed colour and share deciduous crown geometry at both distances', () => {
  assert.equal(FORM.purpleLeaf, 15);
  const canopy = new trees.Trees();
  canopy.shapes = shapes;
  assert.ok(canopy.shapes.length <= 32);
  canopy.forms = trees.formShapes(canopy.shapes);
  assert.deepEqual(canopy.forms[FORM.purpleLeaf], canopy.forms[FORM.broadleaf]);
  for (const ratio of [4, 8]) {
    const data = new Uint16Array([23, 40, 3000, (ratio << 12) | (FORM.purpleLeaf << 8) | 32]);
    const tree = canopy.tree({ data }, 0, {});
    assert.equal(tree.form, FORM.purpleLeaf);
    assert.equal(canopy.shapes[tree.shape].form, FORM.broadleaf);
    assert.equal(tree.height, 8);
  }
});

test('only the visible end of the young orchard changes size and the mapped rows stay put', () => {
  const changed = features.orchards.filter((o) => o.crownAt);
  assert.equal(changed.length, 1);
  const [block] = changed;
  assert.equal(block.k, 'nut');
  for (const s of [5897, 5940, 5998]) {
    for (const d of [17, 34, 41]) assert.deepEqual(block.crownAt(...line.at(s, d)), { height: 3.55, ratio: 9 });
    assert.equal(block.crownAt(...line.at(s, 100)), undefined);
  }
  const moved = { ...block, p: block.p.slice(), crownAt: undefined };
  moved.p[4]++;
  orientOrchards({ orchards: [moved] });
  assert.equal(moved.crownAt, undefined);
});

function plantingAt(s, d) {
  const [u, v] = line.at(s, d);
  return plants.filter(([x, z]) => Math.hypot(x - u, z - v) < 0.3).map((a) => a.slice(2));
}

test('the village and orchard gaps reach into the older tree layer only on the observed side', () => {
  for (const [s, d] of [
    [3866, 21],
    [4308, -27],
    [5316, -33],
    [2708, 17],
  ]) {
    assert.equal(replaces(...line.at(s, d)), true, [s, d].join(','));
    assert.equal(replaces(...line.at(s, -d)), false);
    assert.equal(replaces(...line.at(s, Math.sign(d) * 36)), false);
  }
});

test('narrow cypresses, a dark ornamental and the isolated forked gum survive the layout bake', () => {
  assert.deepEqual(plantingAt(2228.3, -11), [[12, FORM.cypress, 1]]);
  assert.deepEqual(plantingAt(3234.4, -7.2), [[8, FORM.purpleLeaf, 7]]);
  assert.equal(plantingAt(4096.1, 8.5)[0][1], FORM.tallGum);
  assert.equal(plantingAt(5821, -10)[0][1], FORM.poplar);
  assert.deepEqual(plantingAt(3874.2, 9.5), []);
});

test('the park, grazed fields and hill approach have distinct windows through the older tree layer', () => {
  for (const [s, d] of [
    [156, -14],
    [223, -16],
    [152, 14],
    [530, 16],
    [600, 14],
    [1372, -12],
    [1713, -16],
  ]) {
    assert.ok(replaces(...line.at(s, d)), [s, d].join(','));
    assert.ok(!replaces(...line.at(s, Math.sign(d) * 28)));
  }
  for (const [s, d] of [
    [90, 15],
    [300, 16],
    [530, -16],
    [672, 17],
    [1453, 14],
    [1713, 17],
  ]) {
    assert.ok(!replaces(...line.at(s, d)), [s, d].join(','));
  }
});

function treesBetween(a, b, lo, hi) {
  return plants.filter(([x, z, h]) => {
    if (h < 6) return false;
    const q = line.project(x, z, 34);
    return q && q.s > a && q.s < b && q.d > lo && q.d < hi;
  });
}

test('the paddock has two groups of slender gums with daylight between, and a split in the left avenue', () => {
  for (const [a, b] of [
    [850, 905],
    [1028, 1108],
  ]) {
    const stand = treesBetween(a, b, 11, 22);
    assert.ok(stand.length >= 4);
    assert.ok(stand.every(([, , , k, ratio]) => k === FORM.tallGum && ratio <= 3));
  }
  assert.equal(treesBetween(935, 1018, 11, 22).length, 0);
  assert.equal(treesBetween(1002, 1023, 4, 10).length, 0);
  assert.equal(treesBetween(1364, 1429, -18, -5).length, 0);
});

test('three distinct poplars face the crest, followed by a weeping crown and the single high fork opposite the shed', () => {
  const trio = treesBetween(1658, 1689, -33, -11);
  assert.equal(trio.length, 3);
  assert.ok(trio.every(([, , , k, ratio]) => k === FORM.poplar && ratio <= 2));
  const offsets = trio.map(([x, z]) => line.project(x, z).d);
  assert.ok(Math.max(...offsets) - Math.min(...offsets) < 3);
  assert.equal(treesBetween(1695, 1713, -19, -9).filter((p) => p[3] === FORM.willow).length, 1);
  assert.equal(treesBetween(1723, 1760, 4, 16).length, 0);
  assert.equal(treesBetween(1760, 1780, 4, 16).filter((p) => p[2] > 14).length, 1);
});

test('the village cypresses turn the corner and the secondary gums are visible between field trees', () => {
  const group = treesBetween(2221, 2234, -20, -9);
  assert.equal(group.length, 7);
  assert.ok(group.every((p) => p[3] === FORM.cypress && p[4] <= 1));
  assert.ok(group.filter(([x, z]) => line.project(x, z).d < -12).length >= 2);
  assert.ok(treesBetween(1038, 1058, 10, 23).length >= 5);
});

test('the narrow poplar has a continuous leafy leader at both distances', () => {
  const poplar = shapes.find((s) => s.form === FORM.poplar);
  for (const { position, bend } of poplar.lods) {
    // A sparse last whorl appears detached when the upright crown is
    // stretched to windbreak height. Sample each half metre below the tip.
    const bands = new Uint16Array(7);
    for (let i = 0; i < bend.length / 4; i++) {
      if (bend[4 * i + 2] < 128) continue;
      const band = Math.floor(2 * (position[3 * i + 1] - (poplar.height - 4.5)));
      if (band >= 0 && band < bands.length) bands[band]++;
    }
    assert.ok(
      bands.every((n) => n >= 14),
      bands.join(','),
    );
  }
});
