import { test } from 'node:test';
import assert from 'node:assert/strict';
import { southPanels, approaches, paintSouth, narrowTaylors, taylorsLane } from '../../internal/valley/web/js/roadside/south-panels.js';
import { panels } from '../../internal/valley/web/js/roadside/cutting.js';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { buildRoadside } from '../../internal/valley/web/js/roadside/route.js';
import { buildSouth, replacesSouth } from '../../internal/valley/web/js/roadside/south.js';
import { addFaces } from '../../internal/valley/web/js/roadside/panels.js';
import { FORM } from '../../internal/valley/web/js/forest.js';
import { banks, buildRibbons, YARD } from '../../internal/valley/web/js/ribbons.js';
import { turnout } from '../../internal/valley/web/js/roadside/turnout.js';
import { Place } from '../../internal/valley/web/js/joinery.js';
import { Solid } from '../../internal/valley/web/js/solid.js';
import { shop } from '../../internal/valley/web/js/nightingale.js';

test('southern sign faces have independent slots, physical sizes and room for filtering', () => {
  const slots = Object.values(southPanels);
  for (const [i, [x, y, w, h, width, height]] of slots.entries()) {
    assert.ok(x >= 4 && y >= 4 && x + w <= 2044 && y + h <= 636);
    assert.ok(width > 0 && height > 0 && Math.abs(w / h / (width / height) - 1) < 0.05);
    for (const [a, b, c, d] of slots.slice(i + 1)) {
      assert.ok(x >= a + c + 8 || y >= b + d + 8 || x + w + 8 <= a || y + h + 8 <= b);
    }
  }
  assert.throws(() => paintSouth({}, 'missing'), /missing/);
});

test('signs clear the seal and announce the single lane before the bridge markers', () => {
  const faces = { ...panels, ...southPanels };
  for (const [s, d, ...names] of approaches) {
    assert.ok(s > 4100 && s < 6000 && Math.abs(d) > 3.5);
    for (const name of names) assert.ok(faces[name], name);
  }
  const sequence = approaches.filter(([s, d]) => s >= 5500 && d > 0).map((a) => a[2]);
  assert.deepEqual(sequence, ['narrow', 'giveWay', 'noOvertaking', 'taylors', 'eighty']);
  for (const [station, kind] of [
    [4178, 'eighty'],
    [5736, 'eighty'],
  ]) {
    const pair = approaches.filter(([s, , name]) => Math.abs(s - station) < 6 && name === kind);
    assert.equal(pair.length, 2);
    assert.ok(pair[0][1] * pair[1][1] < 0);
  }
});

test('Taylors tapers leave the route and grade intact and centre the eye only over the deck', () => {
  const span = { n: 0, w: 64, p: [-2178, -12110, 19, -92, 19, -92, 19, -93], z: [3763, 1, 1, 1] };
  const prior = { n: 0, w: 64, p: [-2258, -11750, 20, -90, 20, -90, 20, -90, 20, -90], z: [3759, 1, 1, 1, 1] };
  const next = { n: 0, w: 64, p: [-2121, -12387, 20, -90, 20, -90, 20, -90, 20, -90], z: [3766, 1, 1, 1, 1] };
  const unrelated = { ...next, n: 1 };
  const f = { names: ['Morses Creek Road', 'Other'], roads: [prior, next, unrelated], bridges: [span] };
  narrowTaylors(f);
  assert.deepEqual(
    f.roads.map((r) => r.w),
    [64, 56, 48, 40, 40, 48, 56, 64, 64],
  );
  assert.equal(span.w, 40);
  const join = (a, b) => assert.deepEqual([a.p[0] + a.p[2], a.p[1] + a.p[3], a.z[0] + a.z[1]], [b.p[0], b.p[1], b.z[0]]);
  for (const j of [0, 1, 2, 4, 5, 6]) join(f.roads[j], f.roads[j + 1]);
  join(f.roads[3], span);
  assert.equal(taylorsLane(5630), 1.48);
  assert.equal(taylorsLane(5670), 0);
  assert.equal(taylorsLane(5720), 1.48);
  assert.ok(taylorsLane(5650) > 0 && taylorsLane(5650) < 1.48);
});

const read = (file) => readFileSync(new URL('../../internal/valley/web/model/' + file, import.meta.url));
const manifest = JSON.parse(read('manifest.json'));
addFaces(manifest.signs);
const route = buildRoadside(JSON.parse(gunzipSync(read(manifest.features))));

function southernModel() {
  const landmarks = { ground: (x, z) => ({ y: 370 + 0.008 * z }), solids: [] };
  const roadside = { ...route, plants: structuredClone(route.plants), runs: structuredClone(route.runs) };
  buildSouth({ features: { roadside, landmarks }, manifest, cable() {}, post() {}, FORM });
  return { roadside, landmarks };
}

test('the two bridge approaches have sightlines without clearing the whole creek bank', () => {
  for (const [s, d] of [
    [4577, 6],
    [4594, -7],
    [5659, 6],
    [5675, 7],
  ]) {
    assert.ok(route.replaces(...route.line.at(s, d)), [s, d].join(','));
    assert.ok(!route.replaces(...route.line.at(s, Math.sign(d) * 18)));
  }
});

test('the village exit has a low conifer canopy and the orchard has an open verge and layered hedges', () => {
  const { roadside, landmarks } = southernModel();
  const trees = roadside.plants.map(([x, z, h, k, r]) => ({ ...route.line.project(x, z, 35), h, k, r }));
  assert.ok(trees.filter((t) => t.s >= 4180 && t.s <= 4246 && t.d > 5 && [FORM.youngPine, FORM.cypress].includes(t.k)).length >= 4);
  assert.ok(trees.some((t) => t.s > 4177 && t.s < 4195 && t.d < 0 && (t.h * (t.r + 1)) / 20 > Math.abs(t.d)));
  assert.ok(trees.filter((t) => t.s > 5890 && t.s < 5965 && t.d < -7 && t.k === FORM.shrub && t.h > 2).length >= 20);
  for (const m of landmarks.solids) assert.ok(m.position.every(Number.isFinite));
});

test('the farm shop sign faces approaching drivers clear of the entry lane', () => {
  const site = {
    coarse: new Solid(),
    fine: new Solid(),
    signs: manifest.signs,
    ground: () => ({ y: 370 }),
    yards: [],
    plants: [],
    stones: [],
    lamps: [],
    decks: [],
    footprints: [],
    roofs: [],
  };
  shop(new Place(site, [-291, 370, 823], (88 * Math.PI) / 180));
  // The sign stands on its own 5.8 by 1.8 m pad, just beyond the entrance.
  const base = site.yards.find(({ ring: r }) => r.length === 8 && Math.abs(Math.hypot(r[2] - r[0], r[3] - r[1]) - 5.8) < 0.01);
  const r = base.ring;
  const { s, d } = route.line.project((r[0] + r[4]) / 2, (r[1] + r[5]) / 2);
  assert.ok(s > 5251 && s < 5261 && d < -9 && d > -15);
  assert.ok(r[0] - r[2] > 5);
});

test('the paddock break and lower bridge plate stay unobstructed', () => {
  const { roadside } = southernModel();
  const { line } = roadside;
  const [s, d] = approaches.find((a) => a[2] === 'mills');
  for (const [x, z, h, k, r] of roadside.plants) {
    if (k !== FORM.shrub || h < 1.2) continue;
    const q = line.project(x, z, 12);
    if (q && q.s > s - 6 && q.s < s + 1 && q.d > 0) assert.ok(q.d - (h * (1 + r)) / 20 > d + 1);
  }
  const beside = roadside.runs.filter((run) => {
    const p = line.project(...run.points[0]);
    return p.s > 4170 && p.s < 4400 && p.d > 0 && p.d < 11 && run.style !== 'none';
  });
  assert.ok(beside.some((r) => line.project(...r.points[0]).s < 4200 && line.project(...r.points.at(-1)).s > 4300));
  assert.ok(!beside.some((r) => line.project(...r.points[0]).s < 4342 && line.project(...r.points.at(-1)).s > 4350));
});

test('the hayfield turnout loops around two grass islands without spilling onto the seal', () => {
  const { line } = route;
  const dem = { at: (x, z) => 372 + 0.03 * line.project(x, z).d };
  const features = { roads: [], bridges: [], creeks: [] };
  const ground = banks(features, [], dem);
  const yards = turnout(line, ground);
  const after = banks(features, yards, dem);
  const surface = (s, d) => after(...line.at(s, d)).yard?.surface;
  assert.deepEqual(yards, turnout(line, ground));
  const ribbons = buildRibbons({ ...features, ponds: [], landmarks: { yards } });
  assert.ok(ribbons.data.length && ribbons.data.every(Number.isFinite));
  for (const { ring, soft } of yards) {
    assert.ok(soft > 0 && ring.length >= 6 && ring.every(Number.isFinite));
    for (let i = 0; i < ring.length; i += 2) {
      const { s, d } = line.project(ring[i], ring[i + 1]);
      assert.ok(s > 4310 && s < 4380 && d > 3.2 && d < 20, [s, d].join(','));
    }
  }
  for (const [s, d] of [[4333, 5], [4341, 8.5], [4345, 6], [4352, 6], [4359, 4]]) {
    assert.ok([YARD.dirt, YARD.gravel].includes(surface(s, d)), 'missing dusty sweep at ' + s);
  }
  for (const [s, d] of [[4340, 5.4], [4349, 7.3], [4356, 6.1]]) {
    assert.ok(![YARD.dirt, YARD.gravel].includes(surface(s, d)), 'grass at ' + s);
  }
  assert.equal(surface(4340, 9.3), YARD.gravel);
  assert.equal(surface(4340, 7.7), YARD.gravel);
  assert.equal(surface(4340, 8.5), YARD.dirt);
  assert.equal(after(...line.at(4340, 2)).y, ground(...line.at(4340, 2)).y);
});

test('short grass follows the worn shoulder and clears the old cadastral fence corner', () => {
  const { profile, line } = route;
  const verge = (s) => {
    const row = 4 * Math.round((line.at(s)[1] + 6144) / 2);
    return Array.from(profile.slice(row + 2, row + 4));
  };
  assert.deepEqual(verge(4300), [2, 1]);
  assert.deepEqual(verge(4340), [1, 1]);
  assert.deepEqual(verge(4355), [1, 2]);
  assert.deepEqual(verge(4390), [2, 6]);
  const features = JSON.parse(gunzipSync(read(manifest.features)));
  const ground = banks(features, [], { at: () => 372 });
  const pad = banks(features, turnout(line, ground), { at: () => 372 });
  assert.ok(pad(...line.at(4335.8, 10.1)).yard?.clear);
});

test('the wire recedes behind the dusty arc and the fallen marker stays off the asphalt', () => {
  const { roadside, landmarks } = southernModel();
  const { line } = roadside;
  const wire = roadside.runs.filter((run) => run.style === 'wire').flatMap((run) => run.points.map((p) => line.project(...p, 26)));
  const near = wire.filter((p) => p && p.s > 4331 && p.s < 4366 && p.d > 0);
  assert.ok(near.some((p) => p.s > 4358 && p.d > 18));
  assert.ok(near.every((p) => p.d > 12));
  const [x, z] = line.at(4356, 5.8);
  assert.ok(landmarks.solids.some(({ position }) => position.some((v, i) => i % 3 === 0 && Math.hypot(v - x, position[i + 2] - z) < 1.2)));
});

function southernTrees() {
  return southernModel().roadside.plants.map(([x, z, h, k, r]) => ({ ...route.line.project(x, z, 110), h, k, r }));
}

test('the last paddock has a clear foreground and a crosswise conifer shelterbelt on the right', () => {
  assert.ok(replacesSouth(4262, -11));
  assert.ok(replacesSouth(4308, -24));
  assert.ok(!replacesSouth(4308, 24));
  assert.ok(!replacesSouth(4262, -32));
  const trees = southernTrees();
  assert.ok(!trees.some((t) => t.s > 4257 && t.s < 4297 && t.d < 0 && t.d > -18 && t.h > 4));
  const belt = trees.filter((t) => t.s > 4297 && t.s < 4326 && t.k === FORM.cypress);
  assert.ok(belt.length >= 8 && belt.some((t) => t.d < -42) && belt.some((t) => t.d > -17));
});

test('the netting gaps have stumps and short measured trees keep their height across the road', () => {
  const { roadside, landmarks } = southernModel();
  for (const s of [4841, 4934]) {
    const [a, b] = roadside.line.at(s, 7.4);
    assert.ok(!roadside.plants.some(([x, z, h]) => h > 5 && Math.hypot(x - a, z - b) < 4));
    assert.ok(landmarks.solids.some(({ position }) => position.some((x, i) => i % 3 === 0 && Math.hypot(x - a, position[i + 2] - b) < 1)));
  }
  const trees = southernTrees().filter((t) => t.s > 4765 && t.s < 5228 && t.d < 0 && t.k === FORM.broadleaf);
  assert.ok(trees.every((t) => t.h <= 6.4));
  assert.ok(trees.some((t) => Math.abs(t.s - 4830) < 1 && t.h >= 3.7));
  assert.ok(trees.some((t) => Math.abs(t.s - 5223) < 1 && t.h >= 5.9));
});

test('six distinct poplar tips step down across the far edge of the shop exit', () => {
  const trees = southernTrees().filter((t) => t.k === FORM.poplar && t.s > 5250 && t.s < 5340);
  assert.equal(trees.length, 6);
  assert.ok(trees.every((t) => t.s > 5309 && t.d < -12 && t.r <= 1));
  trees.sort((a, b) => b.d - a.d);
  assert.ok(trees[0].h > 34 && trees.at(-1).h < 32);
  for (let i = 1; i < trees.length; i++) {
    const spacing = trees[i - 1].d - trees[i].d;
    assert.ok(spacing > 3 && spacing < 4.5);
  }
});

test('the second white-railed verge has broad gaps between gums and the final few poplars', () => {
  assert.ok(replacesSouth(5704, 18) && !replacesSouth(5704, 30));
  assert.ok(replacesSouth(5831, 12) && !replacesSouth(5831, -12));
  assert.ok(replacesSouth(5842, -13) && !replacesSouth(5842, -31));
  const trees = southernTrees().filter((t) => t.s > 5773 && t.s < 5829 && t.d > 0 && t.d < 12);
  assert.ok(trees.some((t) => t.k === FORM.tallGum && t.s > 5798 && t.s < 5812));
  assert.ok(trees.filter((t) => t.k === FORM.poplar).length <= 3);
  assert.ok(!trees.some((t) => t.s > 5822 && t.k === FORM.broadleaf && t.h > 10));
});

test('the windbreak beyond Taylors closes towards the road but leaves a grass verge', () => {
  const trees = southernTrees().filter((t) => t.k === FORM.poplar && t.s > 5703 && t.s < 5756 && t.d > 0);
  assert.ok(trees.some((t) => t.s < 5710 && t.d > 17));
  assert.ok(trees.some((t) => t.s > 5747 && t.d < 12));
  assert.ok(trees.every((t) => t.d > 9));
  assert.ok(replacesSouth(5698, 13.6));
  assert.ok(!replacesSouth(5696, 21.6));
});
