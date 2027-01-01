import assert from 'node:assert/strict';
import test from 'node:test';
import { forestWood } from '../../internal/valley/web/js/bike-wood.js';
import { bankHabitat } from '../../internal/valley/web/js/creekbank.js';

function hill(kind = 7) {
  const grid = { width: 6, height: 6, x0: -860, y1: 3570, cell: 10 };
  const pixels = new Uint8Array(4 * grid.width * grid.height);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([kind, 8, 170, 0], i);
  const habitat = bankHabitat({ at: () => assert.fail('wood placement needs only the cover class') }, grid, pixels);
  pixels.fill(0); // The GPU upload releases this buffer.
  const paint = { patch: {}, shape: () => 0, coverage: () => 0, waterDepth: () => 0 };
  return { meadow: { habitat }, ground: { paint } };
}

test('the bike can sample the packed cover class without a DEM or GPU read', () => {
  const { meadow } = hill();
  assert.equal(meadow.habitat.kind(-834, -3549), 7);
  assert.equal(meadow.habitat.kind(-861, -3549), 0);
  assert.deepEqual(forestWood({})(-834, -3549), []);
  assert.deepEqual(forestWood(hill(1))(-834, -3549), []);
});

// Fixed rings from Meadow's shader in the pines west of Mystic. The two
// grids use different cell sizes. Both have negative cell coordinates here.
const log = 'log:-169,-711', branch = 'stick:-1113,-4733';
const sections = (wood, id, x, z) => wood(x, z).filter(s => s.id === id);
const near = (x, z, end = 1) => s => Math.hypot(s.x + end * s.dx - x, s.z + end * s.dz - z) < 0.001;

test('a tyre finds the bent log from its thick end to its tapered tip, with one stable identity', () => {
  const wood = forestWood(hill());
  const pieces = sections(wood, log, -841.672, -3553.123);
  const centre = pieces.find(near(-841.67151, -3553.12305));
  assert.equal(centre.kind, 'log');
  assert.ok(near(-841.20025, -3552.59146, -1)(centre));
  assert.ok(centre.height > 0.22 && centre.height < 0.30);
  const butt = sections(wood, log, -840.345, -3551.289 + 0.6);
  const tip = sections(wood, log, -842.863, -3555.036 - 0.54);
  assert.ok(butt.some(s => s.radius > 0.19));
  assert.ok(tip.some(s => s.radius < 0.14));
  wood(300, 400);
  assert.deepEqual(sections(wood, log, -841.672, -3553.123), pieces);
});

test('a branch follows the twig grid and the randomised class lookup at a forest edge', () => {
  const viewer = hill();
  const wood = forestWood(viewer);
  const sticks = sections(wood, branch, -834, -3549);
  const twig = sticks.find(near(-834.00879, -3549.23926));
  assert.equal(twig.kind, 'stick');
  assert.ok(twig.height > 0.04 && twig.height < 0.055);
  assert.ok(sticks.some(near(-833.55721, -3549.18985)));
  const small = sections(wood, 'stick:-1112,-4732', -833.26, -3548.65).find(near(-833.26318, -3548.65479));
  assert.ok(small.height > 0.01 && small.height < 0.018);
  const { habitat } = viewer.meadow;
  habitat.kind = (x, z) => z < -3548 ? 7 : 1; // Its shifted sample lies at z = -3546.19.
  assert.equal(sections(forestWood(viewer), branch, -834, -3549).length, 0);
});

test('logs and sticks on a cut shoulder follow visible paint, independently of the terrain weight', () => {
  const viewer = hill(), { paint } = viewer.ground;
  const wood = forestWood(viewer);
  const hasLog = () => sections(wood, log, -841.672, -3553.123).length > 0;
  const hasStick = () => sections(wood, branch, -834, -3549).length > 0;
  paint.shape = (x, z, channel) => Number(channel === 3);
  paint.coverage = () => 0.05;
  assert.ok(hasLog() && hasStick(), 'bare shoulder with full cut weight still shows wood');
  paint.shape = () => 0;
  paint.coverage = () => 0.051;
  paint.patch = {};
  assert.ok(!hasLog() && !hasStick(), 'paint still clears wood without a cut');
  paint.coverage = () => undefined;
  paint.patch = null;
  assert.ok(!hasLog() && !hasStick(), 'no guessed collisions while a new patch is in flight');
});

test('a stick uses the meadow centre clearance and only checks paint at its two ends', () => {
  const viewer = hill(), { paint } = viewer.ground;
  const wood = forestWood(viewer);
  const visible = () => sections(wood, branch, -834, -3549).length > 0;
  const centre = x => Math.abs(x + 834.00879) < 0.1;
  paint.coverage = x => centre(x) ? 0.075 : 0;
  paint.waterDepth = x => centre(x) ? 0.02 : 0.5;
  assert.ok(visible());
  paint.waterDepth = () => 0.021;
  paint.patch = {};
  assert.ok(!visible());
});

test('a single painted end, submerged ring or standing trunk removes the entire piece', () => {
  const viewer = hill(), { paint } = viewer.ground;
  const texture = { version: 0, image: { width: 64, height: 64, data: new Uint8Array(64 * 64 * 2) } };
  viewer.roots = { shared: { uRoots: { value: texture }, uRootGrid: { value: { x: -840, y: -3550, z: 1 / 64 } } } };
  const wood = forestWood(viewer);
  const count = () => sections(wood, log, -841.672, -3553.123).length;
  assert.ok(count());
  for (const sample of ['waterDepth', 'coverage']) {
    paint[sample] = (x, z) => Number(z > -3551.4);
    paint.patch = {};
    assert.equal(count(), 0);
    paint[sample] = () => 0;
  }
  paint.coverage = x => Number(x > -833);
  paint.patch = {};
  assert.equal(sections(wood, branch, -834, -3549).length, 0);
  assert.ok(count());
  texture.image.data.fill(255);
  texture.version++;
  assert.equal(count(), 0);
  // Roots.select disables its grid without uploading a new texture.
  viewer.roots.shared.uRootGrid.value.z = 0;
  assert.ok(count());
  paint.waterDepth = () => undefined; // Patch has not arrived at the new trailhead.
  paint.patch = null;
  assert.equal(count(), 0);
});
