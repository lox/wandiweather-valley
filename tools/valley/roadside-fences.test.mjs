import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFences } from '../../internal/valley/web/js/roadside/fences.js';

// Exercise the same API as structures.js without its worker, renderer or assets.
class Solid {
  get n() {
    return this.faces.length + this.beams.length;
  }
  faces = [];
  beams = [];
  face(...args) {
    this.faces.push(args);
  }
  beam(...args) {
    this.beams.push(args);
  }
  arrays() {
    return { faces: this.faces, beams: this.beams };
  }
}

const MATERIAL = { timber: 4, trim: 6, steel: 7, palings: 8, mesh: 16 };
const skin = (material, colour, props) => ({ material, colour, ...props });
const ground = (x, z) => ({ y: 30 + x * 0.04 + z * 0.1, road: 2 });

function build(runs, bank = ground) {
  const solids = [],
    wires = [],
    posts = [];
  const wire = (...args) => wires.push(args);
  const post = (...args) => posts.push(args);
  const overlaps = buildFences({ runs, bank, wire, post, solids, Solid, skin, MATERIAL });
  return { solids, wires, posts, overlaps };
}

test('no survey leaves native boundaries alone', () => {
  const { solids, overlaps } = build();
  assert.equal(solids.length, 0);
  assert.equal(overlaps([0, 0, 0], null), false);
});

test('wire follows terrain at even intervals independent of the road vertex spacing', () => {
  const { wires, solids } = build([
    {
      style: 'wire',
      points: [
        [0, 0],
        [1, 0],
        [1, 0],
        [3, 0],
        [40, 0],
      ],
    },
  ]);
  assert.ok(wires.length >= 8 && wires.length <= 11);
  assert.ok(solids.length);
  for (const [a, b, kind] of wires) {
    assert.equal(kind, -1);
    assert.ok(Math.abs(b[0] - a[0] - 40 / wires.length) < 1e-6);
    for (const [x, y, z] of [a, b]) assert.equal(y, ground(x, z).y);
  }
});

test('a crossing between posts breaks the fence, even on sloping terrain', () => {
  for (const obstacle of [{ road: -1 }, { off: -1, half: 3 }, { yard: {} }]) {
    const bank = (x, z) => ({ ...ground(x, z), ...(Math.abs(z - 10) < 0.75 ? obstacle : {}) });
    const { wires } = build(
      [
        {
          style: 'steel',
          points: [
            [0, 0],
            [0, 24],
          ],
        },
      ],
      bank,
    );
    assert.ok(wires.length);
    for (const [a, b] of wires) assert.ok(b[2] < 9.25 || a[2] > 10.75);
  }
});

test('suppression is local to parallel boundaries in either direction', () => {
  const { overlaps } = build([
    {
      style: 'wire',
      points: [
        [-12, 0],
        [34, 0],
      ],
    },
  ]);
  assert.ok(overlaps([0, 0, 2], [-4, 0, 2]));
  assert.ok(overlaps([-4, 0, 2], [0, 0, 2]));
  assert.ok(!overlaps([0, 0, 2], [0, 0, -2]));
  assert.ok(!overlaps([0, 0, 10], [4, 0, 10]));
  assert.ok(!overlaps([54, 0, 1], [58, 0, 1]));
});

test('each construction has the expected silhouette and members', () => {
  const parts = (style) =>
    build([
      {
        style,
        points: [
          [0, 0],
          [0, 26],
        ],
      },
    ]);
  for (const style of ['rail', 'white', 'picket', 'mesh', 'plank', 'barrier']) {
    const { solids, wires } = parts(style);
    assert.equal(wires.length, 0);
    assert.ok(solids[0].faces.length > 0);
  }
  assert.equal(parts('barrier').solids[0].beams.length, 5);
  assert.equal(parts('rail').solids[0].beams.length, 30);
  assert.ok(parts('steel').posts.some(([, kind]) => kind === 1));
  assert.ok(parts('orchard').wires[0][0][1] > 30.5);
});

test('invalid runs fail with a readable reason', () => {
  assert.throws(
    () =>
      build([
        {
          style: 'missing',
          points: [
            [0, 0],
            [0, 5],
          ],
        },
      ]),
    /missing/,
  );
  assert.throws(
    () =>
      build([
        {
          style: 'wire',
          points: [
            [0, NaN],
            [0, 5],
          ],
        },
      ]),
    /point/i,
  );
});

test('a surveyed gap can explicitly clear a native line without building anything', () => {
  const { overlaps, solids, wires, posts } = build([
    {
      style: 'none',
      points: [
        [0, 1],
        [40, 1],
      ],
    },
  ]);
  assert.ok(overlaps([10, 0, 0], [14, 0, 0]));
  assert.ok(!overlaps([10, 0, -10], [14, 0, -10]));
  assert.equal(solids.length + wires.length + posts.length, 0);
});

test('three silvered rails reach the pub driveway across gravel, without extending into other yards or roads', async () => {
  const { YARD } = await import('../../internal/valley/web/js/ribbons.js');
  const points = [[0, 0], [5.2, 0]];
  const gravel = (x, z) => ({ ...ground(x, z), yard: { surface: YARD.gravel } });
  const pub = { style: 'rail', points, forecourt: true };
  assert.equal(build([{ style: 'rail', points }], gravel).solids.length, 0);
  assert.equal(build([pub], () => ({ road: 2, y: 1, yard: { surface: YARD.concrete } })).solids.length, 0);
  assert.equal(build([pub], () => ({ road: 0.3, y: 1 })).solids.length, 0);
  const { solids } = build([pub], gravel);
  assert.equal(solids.length, 1);
  const { beams } = solids[0];
  assert.equal(beams.length, 6);
  for (const [a, b, width, height, finish] of beams) {
    assert.ok(height >= 0.14);
    assert.ok(finish.colour[2] > 0.65 * finish.colour[0]);
    assert.ok(Math.abs(b[1] - a[1] - 0.04 * (b[0] - a[0])) < 1e-6);
  }
});
