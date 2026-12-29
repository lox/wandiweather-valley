// Stations are metres along the sealed centreline from the end of Coronation
// Avenue. Positive lateral distance is left when travelling towards the orchards.
const clamp = (x, a, b) => Math.max(a, Math.min(x, b));

export function centreline(features, heights = []) {
  const pieces = new Map();
  for (const r of [...features.roads, ...features.bridges]) {
    if (features.names[r.n] !== 'Morses Creek Road' || features.kinds[r.k] !== 'tertiary') continue;
    pieces.set(r.p[0] + ',' + r.p[1], r);
  }
  // Model polylines use delta-encoded east/north decimetres.
  let x = -1832,
    y = 40598;
  const line = [[x / 10, -y / 10]];
  while (y > -18000) {
    const key = x + ',' + y,
      piece = pieces.get(key),
      p = piece?.p;
    if (!p) throw Error('Recheck Morses Creek Road geometry near ' + key);
    pieces.delete(key);
    let h = piece.z[0];
    if (!heights.length) heights.push(h / 10);
    for (let i = 2; i < p.length; i += 2) {
      x += p[i];
      y += p[i + 1];
      h += piece.z[i / 2];
      heights.push(h / 10);
      line.push([x / 10, -y / 10]);
    }
  }
  return line;
}

export function alignment(points) {
  const seg = [];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1],
      [bx, bz] = points[i];
    const l = Math.hypot(bx - x, bz - z);
    // Monotonic southings also let us look up the verge in the grass shader.
    if (!(bz > z && l > 0)) throw Error('Road must run south at vertex ' + i);
    seg.push({ x, z, bz, l, u: (bx - x) / l, v: (bz - z) / l, start: length });
    length += l;
  }
  if (!seg.length) throw Error('Missing road vertices');
  function find(s, key) {
    let i = 0,
      j = seg.length;
    while (j - i > 1) {
      const mid = (i + j) >> 1;
      if (seg[mid][key] <= s) i = mid;
      else j = mid;
    }
    return i;
  }
  function centre(s) {
    const { x, z, u, v, start } = seg[find(s, 'start')];
    return [x + u * (s - start), z + v * (s - start)];
  }
  function at(s, offset = 0) {
    const [x, z] = centre(s),
      [a, b] = centre(s - 4),
      [c, e] = centre(s + 4);
    const k = offset / Math.hypot(c - a, e - b);
    return [x + (e - b) * k, z - (c - a) * k];
  }
  function project(x, z, limit = Infinity) {
    let best = limit * limit,
      hit = null;
    for (let i = find(z - limit, 'z'); i < seg.length; i++) {
      const a = seg[i];
      if (a.z > z + limit) break;
      const dx = x - a.x,
        dz = z - a.z,
        t = clamp(dx * a.u + dz * a.v, 0, a.l);
      const d2 = (dx - t * a.u) ** 2 + (dz - t * a.v) ** 2;
      if (d2 >= best) continue;
      best = d2;
      hit = { s: a.start + t, d: dx * a.v - dz * a.u, u: a.u, v: a.v };
    }
    return hit;
  }
  function height(s, heights) {
    const i = find(s, 'start'),
      a = seg[i];
    return heights[i] + ((heights[i + 1] - heights[i]) * (s - a.start)) / a.l;
  }
  return { length, at, project, seg, height };
}
