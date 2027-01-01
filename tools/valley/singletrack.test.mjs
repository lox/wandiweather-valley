import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { mysticTrails, Trail, trailRibbon } from '../../internal/valley/web/js/singletrack.js';
import { Terrain } from '../../internal/valley/web/js/terrain.js';
import { banks } from '../../internal/valley/web/js/ribbons.js';

const features = JSON.parse(gunzipSync(readFileSync(new URL('../../internal/valley/web/model/features.json.gz', import.meta.url))));
const trails = mysticTrails(features).map(data => new Trail(data));
const named = (name) => trails.find(t => t.name === name);

test('the selectable lines run downhill and include both pieces of Flowmingo and Mystic DH', () => {
  // Distances from Victoria’s High Country, with room for the 9 m map sampling and rounded corners.
  for (const [name, length, drop] of [['Couch Surfer', 800, 55], ['Flowmingo', 3400, 308], ['Mystic DH', 1100, 242]]) {
    const trail = named(name);
    assert.ok(Math.abs(trail.length - length) < length * 0.09, name);
    assert.ok(Math.abs(trail.at(0).y - trail.at(trail.length).y - drop) < 2, name);
  }
  for (const t of trails) {
    assert.ok(t.at(0).y > t.at(t.length).y, t.name);
    for (let s = 1; s <= t.length; s++) {
      const a = t.at(s - 1), b = t.at(s);
      assert.ok(Math.abs(b.y - a.y) < 0.85, t.name + ' cliff at ' + s);
      assert.ok(Math.hypot(b.x - a.x, b.z - a.z) < 1.01, t.name + ' gap at ' + s);
      assert.ok(Math.abs(b.heading - a.heading) < 0.7, t.name + ' turn at ' + s);
    }
  }
});

test('the outside of a carved turn rises, and the tyre surface matches the vertices sent for painting', () => {
  const trail = named('Flowmingo');
  let bends = 0;
  for (let s = 5; s < trail.length; s++) {
    const p = trail.at(s);
    if (Math.abs(p.curvature) < 0.08) continue;
    const outside = -Math.sign(p.curvature);
    if (trail.at(s, outside).y > trail.at(s, -outside).y + 0.25) bends++;
  }
  assert.ok(bends > 120);
  const { data, index } = trailRibbon(trail);
  assert.ok(index.length > 6 * trail.length);
  // Each pair of outer vertices shares the altitude at the centre line.
  for (let i = 0; i < data.length; i += 14 * 100) {
    const p = trail.at((i / 14) * trail.step);
    assert.ok(Math.abs(data[i + 2] - p.y) < 0.001);
    assert.ok(Math.abs((data[i] + data[i + 7]) / 2 - p.x) < 0.001);
    assert.ok(Math.abs((data[i + 1] + data[i + 8]) / 2 - p.z) < 0.001);
  }
});

test('clay blends into both trail gates without changing the road or bank code', () => {
  const { data } = trailRibbon(named('Flight School'));
  const ink = i => data.at(i * 14 + 6) - 26;
  assert.equal(ink(0), 0);
  assert.equal(ink(-1), 0);
  for (const side of [1, -1]) {
    assert.ok(ink(side * 3) > 0 && ink(side * 3) < ink(side * 9));
    assert.ok(ink(side * 9) < 0.5);
  }
});

test('jump school has a sequence of rollable tables, the green has mellow rollers and the tech lines are rougher', () => {
  const jump = named('Flight School'), green = named('Couch Surfer'), tech = named('Mystic DH');
  assert.ok(jump.features.filter(f => f.type === 'Tabletop').length >= 4);
  assert.ok(green.features.some(f => f.type === 'Roller'));
  assert.ok(green.features.every(f => f.type !== 'Tabletop'));
  const roughness = (t) => Array.from({ length: 100 }, (_, i) => t.at(i * t.length / 100).roughness).reduce((a, b) => a + b);
  assert.ok(roughness(tech) > roughness(green) * 2);
});

test('terrain resolves jump lips and the forest clears the same dirt the tyres run on', () => {
  const trail = named('Flight School');
  const terrain = Object.create(Terrain.prototype);
  terrain.heightRange = () => [300, 500];
  terrain.mesh({}, 32);
  terrain.setCreeks({ data: [], index: [] });
  terrain.addTrail(trailRibbon(trail));
  const ground = banks({ roads: [], bridges: [], creeks: [], trails: [trail] }, [], { at: () => 400 });
  for (const f of trail.features) {
    const p = trail.at(f.distance);
    const count = terrain.select(p, 2, { intersectsBox: () => true });
    assert.ok(count < terrain.nodes.count);
    assert.equal(Math.min(...terrain.nodes.array.slice(0, count * 4).filter((_, i) => i % 4 === 2)), 8);
    const bank = ground(p.x, p.z);
    assert.ok(bank.road < -1 && Math.abs(bank.y - p.y) < 0.1);
  }
});
