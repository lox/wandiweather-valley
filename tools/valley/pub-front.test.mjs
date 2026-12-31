import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Place } from '../../internal/valley/web/js/joinery.js';
import { MATERIAL, Solid } from '../../internal/valley/web/js/solid.js';
import { addFaces } from '../../internal/valley/web/js/roadside/panels.js';
import { pub } from '../../internal/valley/web/js/pub.js';

const { signs } = JSON.parse(readFileSync(new URL('../../internal/valley/web/model/manifest.json', import.meta.url)));
addFaces(signs);
const site = {
  coarse: new Solid(), fine: new Solid(), signs, ground: () => ({ y: 0, road: 20 }),
  yards: [], plants: [], lamps: [], footprints: [], roofs: [], decks: [],
};
pub(new Place(site, [0, -0.12, 0], Math.PI));

function vertices(material, predicate) {
  const found = [];
  for (const m of [site.coarse, site.fine]) {
    for (let i = 0; i < m.n; i++) {
      if (m.tint[4 * i + 3] !== material) continue;
      const p = m.position.slice(3 * i, 3 * i + 3);
      if (predicate(...p)) found.push(p);
    }
  }
  return found;
}

const blades = ['pubSouth', 'pubPale', 'pubBlue', 'pubRound', 'pubBright', 'pubNorth'];

test('the hotel signs fit in the unused side margin of the shared atlas', () => {
  assert.deepEqual(signs.size, [2048, 3966]);
  for (const name of [...blades, 'pubRoof']) {
    assert.ok(signs.at[name], name);
    const [x, y, w, h] = signs.at[name];
    assert.ok(x >= 1544 && x + w <= signs.size[0] - 8 && y + h <= signs.size[1] - 8);
    for (const [other, [a, b, c, d]] of Object.entries(signs.at)) {
      if (name !== other) assert.ok(x >= a + c + 8 || a >= x + w + 8 || y >= b + d + 8 || b >= y + h + 8, name + ' overlaps ' + other);
    }
  }
});

test('the entry slab hangs over the double door, with six signs facing both approaches', () => {
  const slab = vertices(MATERIAL.sign, (x, y, z) => Math.abs(x + 4.15) < 1.2 && z > 4.2 && z < 4.5 && y > 1.8);
  assert.ok(slab.length >= 4, 'Wandi Pub above the entrance');
  assert.ok(vertices(MATERIAL.sign, (x, y, z) => x < -10 && y > 4 && z < 1.5).length >= 4, 'elevated southern roof board');
  for (const post of [-16.9, -11.2, -5.5, 0.7, 10.7, 14]) {
    const faces = vertices(MATERIAL.sign, (x, y, z) => Math.abs(x - post) < 0.3 && z > 4.25 && y > 1.65);
    assert.ok(faces.length >= 8, 'two sides at post ' + post);
    assert.ok(Math.max(...faces.map((p) => p[2])) > 4.8);
  }
});

test('a continuous veranda opens to the gravel, with seating at the ends and a clear doorway', () => {
  assert.equal(site.plants.filter(([x, , z]) => Math.abs(x) < 18 && z > 4.5 && z < 6).length, 0);
  assert.ok(vertices(MATERIAL.boards, (x, y, z) => x > 17 && y > 0.8 && z > 4).length > 0, 'northern return');
  assert.ok(site.lamps.filter(([, y, z]) => y > 1.8 && z > 3.4).length >= 30, 'string lights');
  for (const side of [-1, 1]) {
    assert.ok(vertices(MATERIAL.timber, (x, y, z) => x * side > 14 && y > 0.6 && z > 2 && z < 4).length > 15);
  }
  assert.equal(vertices(MATERIAL.timber, (x, y, z) => Math.abs(x + 4.15) < 0.75 && y > 0.2 && y < 1.2 && z > 1.85 && z < 4.25).length, 0);
});
