import test from 'node:test';
import assert from 'node:assert/strict';
import { street, planting, vergeOffset } from '../../internal/valley/web/js/roadside/bright.js';
import { brightPanels } from '../../internal/valley/web/js/roadside/bright-panels.js';

test('Bright stationing follows mapped bends, reversed ways and bridge joins, left positive', () => {
  const features = {
    roads: [{ p: [0, -100, 0, 100] }, { p: [0, -100, 100, 0] }],
    bridges: [{ p: [100, -100, 100, 0] }],
  };
  const line = street(features, 13, [
    [0, -100, -1, 0, 0],
    [0, -100, 1, 0, 100],
    [100, -100],
  ]);
  assert.deepEqual(line.at(18, 4), [4, 5]);
  assert.deepEqual(line.at(26, 4), [3, 6]);
  assert.deepEqual(line.at(40, -6), [17, 16]);
  assert.throws(() => street(features, 0, [[70, -90]]), /70.*-90/);
});

test('The mature Cobden rows stagger around the parking entrance and lawn, with a younger park avenue beyond', () => {
  const records = [];
  const collect = (into) => planting((s, d, h, form, crown, pollard) => into.push({ s, d, h, form, crown, pollard }));
  collect(records);
  assert.ok(records.every((p) => Math.abs(p.d) > 4 && p.h > 0 && p.crown > 0 && p.crown < 16));
  const old = records.filter((p) => p.s >= 285 && p.s < 495 && p.h > 8);
  for (const [side, stations] of [
    [1, [290, 310, 330, 370, 389, 410, 430, 451, 485]],
    [-1, [290, 307, 360, 380, 400, 420, 441, 461]],
  ]) {
    const row = old.filter((p) => p.d * side > 0).sort((a, b) => a.s - b.s);
    assert.equal(row.length, stations.length);
    for (const [i, p] of row.entries()) {
      assert.ok(Math.abs(p.s - stations[i]) <= 3, 'elm near ' + stations[i]);
      assert.ok(p.form === 'avenue' && p.h > 16 && p.crown >= 8);
      assert.ok([0, 1, 2].includes(p.pollard?.variant) && Number.isFinite(p.pollard.turn));
    }
  }
  assert.equal(records.filter((p) => p.pollard).length, old.length);
  assert.ok(records.some((p) => p.s > 338 && p.s < 346 && p.d < 0 && p.h < 5 && !p.pollard));
  const left = (station) => old.find((p) => p.d > 0 && Math.abs(p.s - station) <= 3).pollard;
  assert.equal(left(370).variant, 0);
  for (const s of [330, 410, 430]) {
    assert.equal(left(s).variant, 1);
    assert.ok(Math.cos(left(s).turn + 1.27) > 0.86, 'long elbow faces away from traffic at ' + s);
  }
  assert.ok(records.filter((p) => p.s >= 1550 && p.s <= 1700 && p.d > 0 && p.h < 13 && p.form === 'broadleaf').length >= 9);
  assert.ok(!records.some((p) => p.s > 2253 && p.s < 2283));
  const again = [];
  collect(again);
  assert.deepEqual(records, again);
});

test('Every Cobden elm fits the mapped verge, including the crossing path at the bend', async () => {
  const { readFileSync } = await import('node:fs');
  const { gunzipSync } = await import('node:zlib');
  const { buildRoadside } = await import('../../internal/valley/web/js/roadside/route.js');
  const { banks } = await import('../../internal/valley/web/js/ribbons.js');
  const read = (file) => readFileSync(new URL('../../internal/valley/web/model/' + file, import.meta.url));
  const features = JSON.parse(gunzipSync(read(JSON.parse(read('manifest.json')).features)));
  const { at } = buildRoadside(features).bright;
  const ground = banks(features, [], { at: () => 350 });
  planting((s, d, h, form, crown, pollard) => {
    if (!pollard) return;
    const t = vergeOffset(ground, at, s, d);
    assert.ok(Math.abs(t - d) <= 0.5 && ground(...at(s, t)).road > 1.2, 'blocked at ' + s);
  });
});

test('Bright faces occupy independent rectangles within the atlas row', () => {
  const panels = Object.values(brightPanels);
  assert.ok(brightPanels.bTree && brightPanels.bClear && brightPanels.bBike && brightPanels.bStop && brightPanels.bMystic);
  for (const [i, [x, y, w, h, m, n]] of panels.entries()) {
    assert.ok(x >= 0 && y >= 0 && x + w <= 2048 && y + h <= 512 && m > 0 && n > 0);
    for (const [a, b, c, d] of panels.slice(i + 1)) assert.ok(a >= x + w || x >= a + c || b >= y + h || y >= b + d);
  }
});

test('Street trees move behind a parallel footpath, keeping cross streets clear', () => {
  const at = (s, d) => [s, d];
  const ground = (s, d) => ({ road: Math.min(Math.abs(d) - 3.2, Math.abs(s - 25) - 3, Math.abs(d - 5.4) - 0.75) });
  assert.ok(vergeOffset(ground, at, 8, 5.4) > 7);
  assert.equal(vergeOffset(ground, at, 8, -5.4), -5.4);
  assert.equal(vergeOffset(ground, at, 25, 5.4), null);
});

test('Cobden trunks clear the 1.2 m road and footpath margin used by unpackForest', () => {
  const ground = (_, d) => ({ road: Math.min(Math.abs(d) - 3.2, Math.abs(d - 5.4) - 0.75) });
  const offset = vergeOffset(ground, (s, d) => [s, d], 352, 5.32);
  assert.ok(offset > 0 && ground(352, offset).road > 1.2);
});

async function brightShops() {
  const { buildBright } = await import('../../internal/valley/web/js/roadside/bright.js');
  const { Place } = await import('../../internal/valley/web/js/joinery.js');
  const { Solid, skin, MATERIAL } = await import('../../internal/valley/web/js/solid.js');
  const { FORM } = await import('../../internal/valley/web/js/forest.js');
  const at = (s, d = 0) => [d, s];
  const solids = [],
    spans = [],
    plants = [];
  const ground = (x) => ({ road: Math.abs(x) - 3.2, y: 300 });
  const features = { roadside: { bright: { at }, plants }, landmarks: { solids, ground, yards: [], roofs: [], rainOnlyRoofs: [] } };
  const manifest = { signs: { size: [2048, 512], at: { ...brightPanels, limit: brightPanels.bFifty } } };
  const cable = (a, b) => spans.push([a, b]);
  buildBright({ features, manifest, Solid, Place, skin, MATERIAL, FORM, cable, post() {}, wire() {} });
  const { roofs, rainOnlyRoofs } = features.landmarks;
  return { solids, spans, plants, FORM, MATERIAL, roofs, rainOnlyRoofs };
}

test('shop roofs and awnings stop rain at the outer edge while mapped footprints alone drive sound', async () => {
  const { Habitat } = await import('../../internal/valley/web/js/habitat.js');
  const { Rain } = await import('../../internal/valley/web/js/rain.js');
  const { roofs, rainOnlyRoofs } = await brightShops();
  const viewer = {
    roofs: [], verandas: [], footprints: [-14.3, 69, 2.5, 6.5, 0, 304.88],
    trees: { around() {} }, current: { water: { data: [], index: [] } },
  };
  const mapped = new Habitat(viewer);
  const habitat = new Habitat({ ...viewer, roofs, rainOnlyRoofs });
  const rain = new Rain(habitat);
  rain.set(2);
  // Along this straight street the shop faces point east, towards the kerb.
  for (const [z, wall, top] of [[69, -11.8, 304.88], [83, -11.3, 304.48], [133, -11.2, 305.68], [174, -12.65, 304.98], [246, -11.7, 305.38]]) {
    const y = 301.6;
    rain.shelter({ x: wall, y, z });
    const grid = rain.grid.value;
    assert.ok(grid.z, 'missing shelter at station ' + z);
    const { width, data } = rain.roof.value.image;
    const cell = d => Math.floor((0.5 + d * grid.z) * width);
    for (const [offset, height] of [[-1, top], [1.5, 303.43], [1.8, 0]]) {
      const x = wall + offset;
      const projected = data[cell(x - grid.x) + width * cell(z - grid.y)];
      assert.ok(Math.abs(projected - height) < 0.001);
      assert.deepEqual(habitat.sample(x, y, z), mapped.sample(x, y, z));
    }
  }
});

test('Bright makes shop awnings and glazing behind the parking bays and keeps the bridge open', async () => {
  const { solids, spans, plants, FORM, MATERIAL } = await brightShops();
  assert.equal(plants.filter((p) => p.length === 6).length, 17);
  for (const [, s, h, form, , pollard] of plants) {
    if (s >= 285 && s < 495 && h > 8) {
      assert.equal(form, FORM.avenue);
      assert.ok(Number.isFinite(pollard.turn));
    } else assert.equal(pollard, undefined);
  }
  let windows = 0,
    triangles = 0,
    splitter = false;
  for (const m of solids) {
    assert.ok(m.position.every(Number.isFinite));
    triangles += m.index.length / 3;
    for (let i = 0; i < m.position.length / 3; i++) {
      const x = m.position[3 * i],
        z = m.position[3 * i + 2];
      if (m.tint[4 * i + 3] === MATERIAL.glass) {
        assert.ok(x < -8 && z > 30 && z < 260);
        windows++;
      }
      // Raised terminal is still ahead at the end of the divided turn.
      if (z >= 674 && z < 679 && x < -1.35 && x > -3 && m.position[3 * i + 1] > 301) splitter = true;
      if (z > 2254 && z < 2282 && Math.abs(x) < 3) assert.fail('obstruction on bridge');
    }
  }
  assert.ok(windows >= 16);
  assert.ok(splitter);
  assert.ok(brightPanels.bGrocer);
  assert.ok(spans.some(([a, b]) => a[2] > 2280 && a[0] * b[0] < 0));
  assert.ok(triangles < 23000);
});

test('Coronation splitter follows the overlapping road surfaces at their different heights', async () => {
  const { splitterRise } = await import('../../internal/valley/web/js/roadside/bright.js');
  const opposite = [{ x: -6, z: 0, u: 0, v: 1, len: 100 }];
  const ground = (x) => ({ y: x < -3 ? 319 : 318.6 });
  assert.ok(Math.abs(splitterRise(opposite, ground, [-2, 50]) - 0.4) < 0.001);
  assert.equal(splitterRise(opposite, ground, [-3.2, 50]), 0);
  assert.ok(splitterRise(opposite, ground, [0, 50]) < 0.2);
});

test('Wills and Deacon keep the dark ornamental crowns and the gap through the church frontage', () => {
  const trees = [];
  planting((s, d, h, form) => trees.push({ s, d, h, form }));
  const purple = trees.filter((t) => t.form === 'purpleLeaf');
  assert.ok(purple.some((t) => t.d > 0 && t.s > 100 && t.s < 150));
  assert.ok(purple.some((t) => t.d < 0 && t.s > 570 && t.s < 585));
  assert.ok(purple.some((t) => t.d < 0 && t.s > 601 && t.s < 617));
  assert.ok(!trees.some((t) => t.d < 0 && t.s > 540 && t.s < 565 && t.h > 3));
  assert.ok(!trees.some((t) => t.d > 0 && t.s > 515 && t.s < 551 && t.h > 10));
});

test('Coronation alternates open lawns, overhead shade, conifers and the two rows along the trail', () => {
  const trees = [];
  planting((s, d, h, form) => trees.push({ s, d, h, form }));
  const band = (a, b, side) => trees.filter((t) => t.s >= a && t.s <= b && t.d * side > 0);
  assert.ok(band(838, 853, -1).every((t) => t.h < 5));
  assert.ok(band(866, 968, -1).filter((t) => t.form === 'cypress').length >= 3);
  for (const side of [1, -1]) {
    assert.ok(band(1060, 1122, side).some((t) => t.form === 'avenue' && t.h >= 16));
  }
  assert.ok(band(1210, 1270, 1).some((t) => t.form === 'youngPine'));
  assert.ok(band(1200, 1234, -1).every((t) => t.h < 6));
  const park = band(1400, 1553, 1);
  assert.ok(park.some((t) => t.form === 'poplar' && t.d > 10));
  assert.ok(park.some((t) => t.form === 'avenue' && t.d < 8));
  assert.ok(band(1563, 1577, 1).every((t) => t.h < 4));
});

test('The park has ornamental crowns across the road and an open parking area beyond Mystic Lane', () => {
  const trees = [];
  planting((s, d, h, form) => trees.push({ s, d, h, form }));
  const verge = trees.filter((t) => t.d < 0 && t.s >= 1760 && t.s < 1955);
  assert.ok(verge.every((t) => t.form !== 'pine'));
  assert.ok(verge.filter((t) => t.form === 'purpleLeaf' && t.h < 7).length >= 3);
  assert.ok(verge.some((t) => t.h > 8 && t.d < -10));
  assert.ok(trees.some((t) => t.d > 0 && t.s >= 2050 && t.s < 2070 && t.form === 'pine'));
  const parking = trees.filter((t) => t.d > 0 && t.s >= 2073 && t.s <= 2215 && t.d < 14);
  assert.ok(parking.length > 30 && parking.every((t) => t.h < 3));
  assert.ok(trees.some((t) => t.s >= 2073 && t.s < 2215 && t.d < 0 && t.form === 'tallGum'));
});

test('The additional survey removals are local and leave the far side, deeper canopy and bridge intact', async () => {
  const { replacesBright } = await import('../../internal/valley/web/js/roadside/bright.js');
  function clears(s, d) {
    const streets = [{ x: -700, z: -4650, u: 0, v: 1, s, len: 8 }];
    return replacesBright(streets, -700 + d, -4649);
  }
  for (const [s, d] of [
    [384, 12],
    [839, -11],
    [1794, 11],
    [2140, -11],
  ]) {
    assert.ok(clears(s, d), 'stale crown ' + s);
    assert.ok(!clears(s, -d), 'opposite verge ' + s);
    assert.ok(!clears(s, 25 * Math.sign(d)), 'backdrop ' + s);
  }
  assert.ok(!clears(2264, 6));
  assert.ok(!clears(1072, 13));
});

test('The Wills turnaround and the rise have shade, without new stems inside the fenced landmark yard', () => {
  const trees = [];
  planting((s, d, h, form) => trees.push({ s, d, h, form }));
  assert.ok(trees.some((t) => t.s > 45 && t.s < 65 && t.d < 0 && t.h >= 9));
  assert.ok(trees.some((t) => t.s >= 1122 && t.s < 1140 && t.d > 0 && t.form === 'avenue' && t.h > 15));
  assert.ok(!trees.some((t) => t.s > 2297 && t.s < 2330 && t.d > 5));
  assert.ok(trees.some((t) => t.s >= 2333 && t.s < 2357 && t.d > 5 && t.form === 'poplar'));
});
