import assert from 'node:assert/strict';
import test from 'node:test';
import { TyreMarks } from '../../internal/valley/web/js/tyre-marks.js';

test('a slipping tyre leaves a gap in the dirt while it rides across timber', () => {
  for (const axle of ['front', 'rear']) {
    const marks = new TyreMarks({});
    const p = { x: 0, heading: 0, pitch: 0, speed: 6, load: 1, skid: 0.8, brake: 1, impact: 0, roughness: 0.2 };
    for (let i = 0; i < 3; i++) {
      p.distance = i * 0.1;
      p.z = -p.distance;
      p.tread = i === 1 ? { [axle]: { rise: 0.09, kind: 'log' } } : null;
      marks.update(null, p, 1 / 60, 0, false);
    }
    assert.equal(marks.geometry.instanceCount, 2, 'only the other tyre prints across the gap');
    const z = marks.geometry.attributes.to.getY(0);
    assert.ok(axle === 'front' ? z > 0 : z < 0);
  }
});

test('only the loaded rear tyre prints during a wheelie and the first tick of front contact', () => {
  const marks = new TyreMarks({});
  const p = { distance: 0, x: 0, z: 0, heading: 0, pitch: 0, speed: 6, load: 1, skid: 0.8, brake: 1, impact: 0, roughness: 0.2 };
  const tick = wheelie => {
    p.wheelie = wheelie;
    p.distance += 0.1;
    p.z -= 0.1;
    marks.update(null, p, 1 / 60, 0, false);
  };
  for (const a of [0.25, 0.2, 0.1, 0]) tick(a);
  assert.equal(marks.geometry.instanceCount, 3);
  tick(0);
  assert.equal(marks.geometry.instanceCount, 5);
});
