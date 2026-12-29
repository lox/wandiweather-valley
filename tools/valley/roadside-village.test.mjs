import test from 'node:test';
import assert from 'node:assert/strict';
import { villagePanels, warnings, speedPairs } from '../../internal/valley/web/js/roadside/village-panels.js';

test('village faces have space for filtered edges on their own atlas strip', () => {
  const slots = Object.values(villagePanels);
  for (const [i, [x, y, w, h, width, height]] of slots.entries()) {
    assert.ok(x >= 8 && y >= 8 && x + w <= 2040 && y + h <= 1016);
    assert.ok(Math.abs(w / h / (width / height) - 1) < 0.02);
    for (const [a, b, c, d] of slots.slice(0, i)) {
      assert.ok(x >= a + c + 12 || a >= x + w + 12 || y >= b + d + 12 || b >= y + h + 12);
    }
  }
});

test('drivers pass the warnings on the left and paired limits beyond the junctions', () => {
  const ranges = { villageJunction: [1780, 1810], children: [2854, 2872], villageCrest: [3296, 3328] };
  assert.equal(warnings.length, 3);
  for (const [s, d, name] of warnings) {
    const [lo, hi] = ranges[name];
    assert.ok(s > lo && s < hi && d > 3.7);
    assert.ok(name === 'children' || villagePanels[name]);
  }
  assert.equal(speedPairs.length, 3);
  for (const [i, [s, left, right]] of speedPairs.entries()) {
    const junction = [2122.7, 2983.5, 3652.8][i];
    assert.ok(s > junction + 4 && s < junction + 23);
    assert.ok(left > 4 && right < -4);
  }
});

test('street blade artwork uses the mapped names and restores the caller canvas', async () => {
  const { paintVillage } = await import('../../internal/valley/web/js/roadside/village-panels.js');
  const labels = [];
  let depth = 0;
  const ctx = {
    canvas: { width: 750, height: 120 },
    save() {
      depth++;
    },
    restore() {
      depth--;
    },
    fillRect() {},
    fillText(name) {
      labels.push([name, depth]);
    },
  };
  paintVillage(ctx, 'growlersRd');
  paintVillage(ctx, 'schoolLane');
  assert.deepEqual(labels, [
    ['GROWLERS CREEK RD', 1],
    ['SCHOOL LANE', 1],
  ]);
  assert.equal(depth, 0);
  assert.throws(() => paintVillage(ctx, 'invalid'), /invalid/);
});

import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { addFaces } from '../../internal/valley/web/js/roadside/panels.js';
import { buildRoadside } from '../../internal/valley/web/js/roadside/route.js';
import { buildVillage } from '../../internal/valley/web/js/roadside/village.js';
import { pub } from '../../internal/valley/web/js/pub.js';
import { Place } from '../../internal/valley/web/js/joinery.js';
import { Solid, MATERIAL } from '../../internal/valley/web/js/solid.js';
import { FORM } from '../../internal/valley/web/js/forest.js';

const read = (file) => readFileSync(new URL('../../internal/valley/web/model/' + file, import.meta.url));
const manifest = JSON.parse(read('manifest.json'));
addFaces(manifest.signs);
const ground = () => ({ y: 0 });

test('the school approach and the public phone have a clear line of sight from the road', () => {
  const roadside = buildRoadside(JSON.parse(gunzipSync(read(manifest.features))));
  const { line } = roadside,
    landmarks = { ground, solids: [], plants: [] };
  buildVillage({ features: { roadside, landmarks }, manifest, cable() {}, post() {}, FORM });
  const roof = [],
    back = [];
  for (const { position, tint } of landmarks.solids) {
    assert.ok(position.every(Number.isFinite));
    for (let i = 0; i < position.length / 3; i++) {
      if (tint[4 * i + 3] === MATERIAL.steel && Math.abs(position[3 * i + 1] - 2.04) < 0.001) {
        const q = line.project(position[3 * i], position[3 * i + 2], 12);
        if (q?.s > 3432.25 && q.s < 3433.55) back.push(q.d);
      }
      if (tint[4 * i] < 180 || tint[4 * i + 1] > 95 || position[3 * i + 1] < 2.15) continue;
      const q = line.project(position[3 * i], position[3 * i + 2], 12);
      if (q?.s > 3420 && q.s < 3440) roof.push(q);
    }
  }
  assert.ok(roof.length > 0);
  assert.ok(back.length && back.reduce((a, b) => a + b, 0) / back.length > 7.14, 'the back panel faces the fence');
  for (const { s, d } of roof) assert.ok(d > 6 && d < 8 && s > 3432 && s < 3434);
  assert.ok(
    !roadside.runs.some(
      ({ style, points }) =>
        style === 'plank' &&
        points.some(([x, z]) => {
          const q = line.project(x, z);
          return q.s > 3425 && q.s < 3436 && q.d > 0 && q.d < 7.6;
        }),
    ),
  );
  const [, offset] = warnings.find(([, , name]) => name === 'children');
  assert.ok(offset > 4 && offset < 4.7);
  assert.ok(roadside.replaces(...line.at(4045, -12)), 'no trees growing through the gravel forecourt');
});

test('the pub board and both rows of barrels lead to the central double door', () => {
  const site = {
    coarse: new Solid(),
    fine: new Solid(),
    signs: manifest.signs,
    ground,
    yards: [],
    plants: [],
    lamps: [],
    footprints: [],
    roofs: [],
    decks: [],
  };
  pub(new Place(site, [0, 0, 0], Math.PI));
  const { position, tint } = site.coarse;
  const board = [],
    sides = new Set();
  const door = -4.15;
  for (let i = 0; i < position.length / 3; i++) {
    const x = position[i * 3],
      y = position[i * 3 + 1],
      z = position[i * 3 + 2];
    if (y > 3 && z > 1.5 && tint[4 * i + 3] === MATERIAL.sign) board.push(x);
    if (z > 7 && z < 9 && y > 0.25 && y < 0.55 && tint[4 * i + 3] === MATERIAL.timber) sides.add(Math.sign(x - door + 1));
  }
  assert.ok(board.length >= 4);
  assert.ok(Math.abs((Math.min(...board) + Math.max(...board)) / 2 - door) < 0.5);
  assert.deepEqual(sides, new Set([-1, 1]));
});

test('the village canopy keeps the gum group, open bank and young upright row distinct', () => {
  const roadside = buildRoadside(JSON.parse(gunzipSync(read(manifest.features))));
  buildVillage({ features: { roadside, landmarks: { ground, solids: [], plants: [] } }, manifest, cable() {}, post() {}, FORM });
  const trees = roadside.plants
    .filter(([, , h]) => h > 4.2)
    .map(([x, z, h, kind, ratio]) => ({
      ...roadside.line.project(x, z),
      h,
      kind,
      ratio,
    }));
  const side = (start, end, sign) => trees.filter(({ s, d }) => s > start && s < end && d * sign > 0 && d * sign < 13);

  assert.equal(side(2471, 2492, 1).length, 0, 'the paddock opens immediately before the gums');
  const gums = side(2494, 2516, 1).filter(({ kind }) => kind === FORM.tallGum);
  assert.ok(gums.length >= 3 && gums.filter(({ d }) => d < 6.8).length === 2);
  assert.equal(side(2490, 2514, -1).length, 0, 'only the lower screen grows opposite the gums');
  assert.equal(side(2695, 2741, 1).length, 0, 'the cut bank above the curve is now clear');
  const young = side(2694, 2725, -1);
  assert.equal(young.length, 5);
  assert.ok(young.every(({ h, kind, ratio }) => h < 10 && kind === FORM.broadleaf && ratio < 5));
  assert.ok(side(3116, 3125, 1).some(({ kind }) => kind === FORM.broadleaf));
  assert.ok(side(3173, 3184, -1).some(({ h, kind }) => h < 15 && kind === FORM.broadleaf));
  assert.equal(side(3459, 3508, -1).length, 0, 'low growth runs along the timber rails');
  assert.equal(side(3854, 3878, 1).length, 0, 'an open lawn separates the willow and mature shade tree');
  assert.ok(side(3828, 3854, 1).some(({ kind }) => kind === FORM.willow));
  const conifers = trees.filter(({ d, kind }) => d > 10 && kind === FORM.cypress);
  assert.ok(
    conifers.some(({ s }) => s > 3660 && s < 3680),
    'a pointed crown behind the corner',
  );
  const pair = conifers.filter(({ s }) => s > 4000 && s < 4040).sort((a, b) => a.s - b.s);
  assert.equal(pair.length, 2);
  assert.ok(pair[1].h > pair[0].h && pair[1].ratio > pair[0].ratio, 'the wider, taller crown is further back');
  assert.ok(trees.every(({ kind }) => Number.isInteger(kind)));
});

test('old crowns are suppressed only on the observed side and inside the measured gaps', async () => {
  const { replacesVillage } = await import('../../internal/valley/web/js/roadside/village.js');
  for (const [s, d] of [
    [2257, -9],
    [2721, 11.6],
    [3058, -11],
    [3224, 9.8],
    [3860, 19],
  ]) {
    assert.ok(replacesVillage(s, d), 'old crown at ' + s);
    assert.equal(replacesVillage(s, 24 * Math.sign(d)), false, 'retain the canopy beyond the verge');
  }
  for (const [s, d] of [
    [2721, -11.6],
    [3058, 11],
    [3224, -10],
    [3860, -15],
    [2500, 21],
    [4180, 11],
  ]) {
    assert.equal(replacesVillage(s, d), false, 'keep neighbouring trees at ' + s);
  }
});

test('the two mature hotel trees survive the forecourt clearing outside the barrel rows', () => {
  const roadside = buildRoadside(JSON.parse(gunzipSync(read(manifest.features))));
  const landmarks = { ground, solids: [], plants: [] };
  buildVillage({ features: { roadside, landmarks }, manifest, cable() {}, post() {}, FORM });
  const trees = landmarks.plants
    .filter(([, , h, kind, , keep]) => keep && h >= 16 && kind === FORM.avenue)
    .map(([x, z]) => roadside.line.project(x, z))
    .filter(({ s, d }) => s > 4050 && s < 4067 && d < -8 && d > -14);
  assert.equal(trees.length, 2);
  assert.ok(Math.abs(trees[0].s - trees[1].s) > 7);
});

test('the columnar trees above Growlers Creek Road clear the bend and trace the far paddock', async () => {
  const features = JSON.parse(gunzipSync(read(manifest.features)));
  features.roadside = buildRoadside(features);
  const { buildLandmarks } = await import('../../internal/valley/web/js/landmarks.js');
  features.landmarks = buildLandmarks(features, { at: () => 350 }, manifest.signs);
  buildVillage({ features, manifest, cable() {}, post() {}, FORM });
  const poplars = features.roadside.plants.filter(([x, z, , kind]) => x > 300 && x < 340 && z > -212 && z < -115 && kind === FORM.poplar);
  assert.ok(poplars.every(([x, z]) => features.landmarks.ground(x, z).road > 1.2));
  assert.ok(poplars.filter(([, z]) => z > -138).length >= 2);
  assert.ok(poplars.filter(([, z]) => z < -185).length >= 3);
});
