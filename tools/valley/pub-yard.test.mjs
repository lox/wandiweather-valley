import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Place } from '../../internal/valley/web/js/joinery.js';
import { addFaces } from '../../internal/valley/web/js/roadside/panels.js';
import { pub } from '../../internal/valley/web/js/pub.js';
import { MATERIAL, Solid } from '../../internal/valley/web/js/solid.js';
import { buildRoadside } from '../../internal/valley/web/js/roadside/route.js';

const read = (name) => readFileSync(new URL('../../internal/valley/web/model/' + name, import.meta.url));
const manifest = JSON.parse(read('manifest.json'));
addFaces(manifest.signs);

test('the two runs at the hotel leave the central driveway open', () => {
  const { runs } = buildRoadside(JSON.parse(gunzipSync(read(manifest.features))));
  const forecourt = runs.filter((r) => r.forecourt);
  assert.equal(forecourt.length, 2);
  assert.ok(forecourt.every((r) => r.style === 'rail'));
  const [north, south] = forecourt.sort((a, b) => a.points[0][1] - b.points[0][1]);
  assert.ok(north.points.at(-1)[1] < -192);
  assert.ok(south.points[0][1] > -178);
});

test('the Wandi Pub has a continuous walk between staggered, planted barrels, rising with the forecourt', () => {
  const ground = (_, z) => ({ y: 0.03 * (z - 4.5) + 0.06 });
  const site = { coarse: new Solid(), fine: new Solid(), signs: manifest.signs, ground, yards: [], plants: [], lamps: [], footprints: [], roofs: [], decks: [] };
  pub(new Place(site, [0, 0, 0], Math.PI));
  const { decks, coarse } = site;
  const path = [];
  for (let i = 0; i < decks.length; i += 7) {
    const [x, y, z, u, v, w, half] = decks.slice(i, i + 7);
    if (z < 4.49 || x > 0 || x < -9 || w < z) continue;
    assert.ok(half >= 0.88 && half < 1.2);
    assert.ok(v > y && Math.abs(v - ground(u, w).y) < 0.07);
    if (path.length) assert.deepEqual(path.at(-1), [x, y, z]);
    else assert.ok(Math.abs(x + 4.15) < 0.2 && Math.abs(z - 4.5) < 0.05);
    path.push([u, v, w]);
  }
  assert.ok(path.length >= 3 && path.at(-1)[2] > 13);
  const rows = [new Set(), new Set()];
  for (let i = 0; i < coarse.n; i++) {
    const [x, y, z] = coarse.position.slice(i * 3, i * 3 + 3);
    if (z < 5.4 || z > 14 || coarse.tint[4 * i + 3] !== MATERIAL.timber) continue;
    if (x < -9 || x > -1 || y - ground(x, z).y < 0.15) continue;
    const centre = -4.15 - 0.16 * (z - 4.5);
    assert.ok(Math.abs(x - centre) > 0.88, 'barrel blocks the path');
    rows[Number(x > centre)].add(Math.round(z));
  }
  for (const row of rows) assert.ok(row.size >= 5);
  assert.ok(coarse.position.every(Number.isFinite));
});
