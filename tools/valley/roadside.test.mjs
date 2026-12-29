import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { addFaces } from '../../internal/valley/web/js/roadside/panels.js';
import { buildRoadside } from '../../internal/valley/web/js/roadside/route.js';
import { drain } from '../../internal/valley/web/js/roadside/drains.js';
const read = (file) => readFileSync(new URL('../../internal/valley/web/model/' + file, import.meta.url));
test('the valley builds the road without a local survey, across all mapped bridge joins', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const features = JSON.parse(gunzipSync(read(manifest.features)));
  const model = buildRoadside(features);
  assert.ok(model.runs.length >= 119 && model.plants.length >= 289);
  assert.ok(model.plants.flat().every(Number.isFinite));
  assert.ok(model.profile.every(Number.isFinite));
  assert.ok(model.replaces(...model.line.at(950, 6)));
  assert.ok(!model.replaces(...model.line.at(950, 28)));
  const sheet = manifest.signs;
  addFaces(sheet);
  assert.ok(sheet.size[1] <= 4096);
  for (const name of ['town', 'children', 'heritage', 'bStop', 'villageCrest', 'taylors', 'eighty']) {
    const [x, y, w, h] = sheet.at[name];
    assert.ok(x >= 0 && x + w <= sheet.size[0] && y >= 0 && y + h <= sheet.size[1]);
  }
});
test('the approach drains drop below both shoulders and spare the road, bridges and unrelated terrain', () => {
  for (const d of [5.3, -5.3]) assert.ok(drain(4850, d) < -0.2);
  for (const d of [-3.2, 0, 3.2, 7.2, 12]) assert.equal(drain(4850, d), 0);
  assert.equal(drain(4300, 5), 0);
  assert.equal(drain(5550, -5), 0);
  assert.ok(drain(5900, 4.5) < -0.2 && drain(5900, 6.5) > 0.2);
});

import { thicket, pasture } from '../../internal/valley/web/js/roadside/avenue.js';
import { FORM } from '../../internal/valley/web/js/forest.js';
test('younger avenue opens onto the field with cane on the trail side and clear dirt spurs', () => {
  const line = { at: (s, d) => [s, d] },
    plants = [];
  thicket(line, plants, FORM);
  assert.ok(plants.length > 600);
  assert.ok(plants.every(([s, d]) => d < -8 && Math.abs(s - 591) > 3.5 && Math.abs(s - 945) > 3.5));
  assert.ok(plants.filter(([s, d, h]) => s > 915 && s < 971 && h > 1.2 && d > -18).length > 18);
  assert.ok(plants.some(([s, d, h]) => s > 915 && s < 971 && h > 3.8));
  assert.ok(pasture(940, 16));
  assert.ok(!pasture(940, -16) && !pasture(940, 6) && !pasture(3500, 20));
});
test('mown verge sampling covers the route through Bright and both sides of Morses Creek', () => {
  const model = buildRoadside(JSON.parse(gunzipSync(read(JSON.parse(read('manifest.json')).features))));
  const { profile } = model;
  assert.equal(profile.length, 4096 * 4);
  for (const p of [model.bright.at(175), model.bright.at(1100), model.line.at(938), model.line.at(5140)]) {
    const i = 4 * Math.round((p[1] + 6144) / 2);
    assert.ok(Math.abs((p[0] - profile[i]) * profile[i + 1]) < 1.2);
    assert.ok(profile[i + 2] || profile[i + 3]);
  }
});

import { PLACES } from '../../internal/valley/web/js/places.js';
test('public viewpoints frame the avenue, both town boards and the bridge from clear approaches', () => {
  const { bright, line } = buildRoadside(JSON.parse(gunzipSync(read(JSON.parse(read('manifest.json')).features))));
  for (const [name, [x, z]] of [
    ['Cobden Street', bright.at(365)],
    ['The avenue', line.at(970)],
    ['Dunphys Hill', line.at(1448.8, 10.3)],
    ['A valley through time', line.at(1702.35, 6.56)],
    ['Taylors Bridge', line.at(5675)],
  ]) {
    const place = PLACES.find((p) => p.name === name);
    assert.ok(place, name);
    const yaw = (place.bearing * Math.PI) / 180;
    const dx = x - place.x,
      dz = z + place.north,
      dist = Math.hypot(dx, dz);
    assert.ok(dist > 13 && dist < 70 && (dx * Math.sin(yaw) - dz * Math.cos(yaw)) / dist > 0.994, name);
  }
});

test('the public sign viewpoints are near enough to read the artwork at walking height', () => {
  const { line } = buildRoadside(JSON.parse(gunzipSync(read(JSON.parse(read('manifest.json')).features))));
  for (const [name, s, d] of [
    ['Dunphys Hill', 1448.8, 10.3],
    ['A valley through time', 1702.35, 6.56],
  ]) {
    const { x, north } = PLACES.find((p) => p.name === name);
    const [a, b] = line.at(s, d);
    assert.ok(Math.hypot(x - a, north + b) < 17, name);
  }
});
