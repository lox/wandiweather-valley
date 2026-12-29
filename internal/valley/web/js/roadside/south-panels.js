// Offsets in the extra 2048 x 640 atlas strip, then the face size in metres.
export const southPanels = {
  eighty: [8, 8, 216, 288, 0.75, 1],
  renewal: [240, 8, 192, 288, 1, 1.5],
  narrow: [448, 8, 288, 288, 1.1, 1.1],
  giveWay: [752, 8, 320, 280, 1.02, 0.89],
  noOvertaking: [1088, 8, 216, 288, 0.75, 1],
  hazardLeft: [1320, 8, 144, 288, 0.45, 0.9],
  hazardRight: [1480, 8, 144, 288, 0.45, 0.9],
  chevron: [1640, 8, 144, 288, 0.36, 0.72],
  singleLane: [8, 320, 240, 160, 0.65, 0.43],
  mills: [264, 320, 480, 108, 1.85, 0.42],
  creekName: [264, 446, 512, 76, 2.05, 0.3],
  taylors: [796, 320, 576, 112, 1.8, 0.35],
  fredos: [796, 452, 384, 80, 1.12, 0.23],
};

// Measured along the road, left positive. Extra panels hang under the first.
export const approaches = [
  [4177.5, 4.95, 'eighty'],
  [4176, -6.2, 'eighty'],
  [4486, 7.7, 'renewal'],
  [4554, 6.6, 'mills', 'creekName'],
  [4701, 5.2, 'eighty'],
  [4755, 6.8, 'fredos'],
  [5144, 5.3, 'eighty'],
  [5573, 4.9, 'narrow', 'singleLane'],
  [5611, 5.6, 'giveWay'],
  [5641, 4.9, 'noOvertaking'],
  [5660, 4.7, 'taylors'],
  [5738, 5.1, 'eighty'],
  [5739, -5.4, 'eighty'],
];

export function paintSouth(ctx, kind) {
  if (!Object.hasOwn(southPanels, kind)) throw Error('Unknown southern panel ' + kind);
  const paper = '#f3f3e5',
    ink = '#171a1b',
    red = '#c42318',
    amber = '#ffbe12';
  const { width, height } = ctx.canvas;
  ctx.scale(width / 100, height / 100);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  function word(text, y, size, max = 90) {
    ctx.fillStyle = ink;
    ctx.font = 'bold ' + size + 'px Arial, sans-serif';
    ctx.fillText(text, 50, y, max);
  }
  function shape(path, colour) {
    ctx.fillStyle = colour;
    ctx.fill(new Path2D(path));
  }
  if (kind === 'narrow') {
    shape('M50 1L99 50 50 99 1 50Z', amber);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.stroke(new Path2D('M34 24Q40 31 40 39V61Q40 69 34 76M66 24Q60 31 60 39V61Q60 69 66 76'));
    return;
  }
  if (kind === 'giveWay') {
    shape('M1 1H99L50 99Z', paper);
    shape('M3 3H97L50 96Z', red);
    shape('M15 10H85L50 80Z', paper);
    word('GIVE', 26, 18, 47);
    word('WAY', 43, 15, 33);
    return;
  }
  ctx.fillStyle = kind === 'singleLane' ? amber : kind === 'chevron' ? ink : paper;
  ctx.fillRect(0, 0, 100, 100);
  switch (kind) {
    case 'eighty':
      ctx.scale(1, 0.75);
      ctx.strokeStyle = red;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(50, 66.67, 43, 0, 2 * Math.PI);
      ctx.stroke();
      word('80', 70, 54, 68);
      break;
    case 'renewal':
      ctx.fillStyle = '#178eca';
      ctx.fillRect(2, 2, 96, 43);
      ctx.fillRect(2, 91, 96, 7);
      ctx.fillStyle = paper;
      for (const x of [27, 73]) {
        ctx.beginPath();
        ctx.arc(x, 16, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(x - 14, 23, 28, 1);
      }
      ctx.fillRect(22, 31, 56, 8);
      ['Bridges', 'Renewal', 'Programme'].forEach((text, i) => word(text, 55 + 13 * i, 10));
      break;
    case 'hazardRight':
    case 'hazardLeft':
      if (kind === 'hazardRight') {
        ctx.translate(100, 0);
        ctx.scale(-1, 1);
      }
      for (let i = -1; i < 3; i++) shape('M0 ' + i * 33 + 'l100 45v-15L0 ' + (i * 33 - 15) + 'Z', ink);
      break;
    case 'chevron':
      shape('M7 30H45L84 50 45 70H7L46 50Z', paper);
      break;
    case 'singleLane':
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 3, 96, 94);
      word('ONE', 30, 31, 64);
      word('LANE', 71, 31, 80);
      break;
    case 'noOvertaking':
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.strokeRect(2, 2, 96, 96);
      ['NO', 'OVERTAKING', 'ON', 'BRIDGE'].forEach((text, i) => word(text, 16 + 23 * i, 17));
      break;
    case 'mills':
      word('MILLS BRIDGE', 49, 61);
      break;
    case 'creekName':
      word('MORSES CREEK', 52, 88);
      break;
    case 'taylors':
      word('TAYLORS BRIDGE', 52, 68);
      break;
    case 'fredos':
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 7, 96, 86);
      word('FREDOS LN', 53, 72);
      break;
  }
}

// The gap between the two striped plates is about 14 plate
// widths. Allow for both edge rails. The estimate is not a survey width.
export const taylors = { start: 5661.91, end: 5690.19, w: 40 };
export function taylorsLane(s) {
  const t = Math.min(1, Math.max(0, taylors.start - s, s - taylors.end) / 26);
  return 1.48 * t * t * (3 - 2 * t);
}

// A ribbon carries a single width. Split the final three ~9 m intervals
// on each approach at existing vertices. Retain every centreline point and
// grade, including exact deck tie-ins. Coordinates are encoded decimetres.
export function narrowTaylors(features) {
  const isRoad = (r) => features.names[r.n] === 'Morses Creek Road';
  const bridge = features.bridges.find((b) => isRoad(b) && b.p[0] === -2178 && b.p[1] === -12110);
  if (!bridge) throw Error('Check Taylors Bridge alignment');
  if (bridge.w === taylors.w) return;
  const points = (r) => {
    let x = 0,
      y = 0,
      z = 0;
    return r.z.map((dz, i) => [(x += r.p[2 * i]), (y += r.p[2 * i + 1]), (z += dz)]);
  };
  const [start, end] = [points(bridge)[0], points(bridge).at(-1)];
  const same = ([x, y], [a, b]) => x === a && y === b;
  let approaches = 0;
  const roads = features.roads.flatMap((r) => {
    if (!isRoad(r)) return [r];
    const path = points(r),
      last = path.length - 1;
    const before = same(path[last], start),
      after = same(path[0], end);
    if (!before && !after) return [r];
    if (last < 4 || r.w !== 64) throw Error('Check Taylors Bridge road width and vertices');
    approaches++;
    const slice = (a, b, w) => {
      const [x, y, z] = path[a];
      return { ...r, w, p: [x, y, ...r.p.slice(2 * a + 2, 2 * b + 2)], z: [z, ...r.z.slice(a + 1, b + 1)] };
    };
    const taper = [40, 48, 56].map((w, i) => {
      const a = before ? last - i - 1 : i;
      return slice(a, a + 1, w);
    });
    return before ? [slice(0, last - 3, r.w), ...taper.reverse()] : [...taper, slice(3, last, r.w)];
  });
  if (approaches !== 2) throw Error('Expected two roads joining Taylors Bridge, found ' + approaches);
  features.roads = roads;
  bridge.w = taylors.w;
}
