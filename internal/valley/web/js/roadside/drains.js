// Grassed swales and the sharper eroded east shoulder beyond Taylors.
// Stations and corresponding southings are metres in the valley frame.
const sections = [
  [3320, 3535, -881, -674, 0.19, 0.21],
  [3710, 3920, -505, -304, 0.18, 0.31],
  [4735, 4963, 295, 519, 0.33, 0.39],
  [4963, 5140, 519, 691, 0, 0.39],
  [5240, 5520, 791, 1071, 0.32, 0.18],
  [5705, 5755, 1253, 1303, 0.29, 0.12],
  [5810, 5980, 1357, 1526, 0.41, 0.18],
];
const smooth = (a, b, x) => {
  const f = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return f * f * (3 - 2 * f);
};
export function drain(s, across) {
  const d = Math.abs(across);
  if (d <= 3.2 || d >= 7.1) return 0;
  for (const [a, b, , , left, right] of sections) {
    if (s < a || s > b) continue;
    const cut = a === 5810 && across > 0;
    const amount = smooth(a, a + 12, s) * (1 - smooth(b - 12, b, s));
    const h = (across > 0 ? left : right) * amount;
    const trough = smooth(3.25, cut ? 4.37 : 5.23, d) * (1 - smooth(cut ? 4.48 : 5.35, cut ? 5.9 : 6.86, d));
    return h * ((cut ? 1.27 : 0.18) * smooth(5.3, 6.37, d) * (1 - smooth(6.55, 7.1, d)) - trough);
  }
  return 0;
}

export function ditch(x, z, d) {
  if (x < -280 || x > 325 || z < -881 || z > 1526 || Math.abs(d) <= 3.2) return 0;
  for (const [a, b, start, end] of sections) {
    if (z >= start && z <= end) return drain(a + ((b - a) * (z - start)) / (end - start), d);
  }
  return 0;
}

// Generate the same longitudinal envelopes for the height texture. Running
// this in the ribbon pass keeps the cost independent of the screen size.
const ranges = sections.map(([a, b, z, t, l, r]) => {
  const e = (12 * (t - z)) / (b - a);
  return (
    '  amount += (across>0.0?' +
    l.toFixed(2) +
    ':' +
    r.toFixed(2) +
    ') * smoothstep(' +
    z +
    '.0,' +
    (z + e).toFixed(3) +
    ',p.y)*(1.0-smoothstep(' +
    (t - e).toFixed(3) +
    ',' +
    t +
    '.0,p.y));'
  );
});
export const drainGLSL = `
float roadsideDitch(vec2 p, float across) {
  float d=abs(across), amount=0.0;
  if(p.x< -280.0 || p.x>325.0 || p.y< -881.0 || p.y>1526.0 || d<=3.2 || d>=7.1)return 0.0;
${ranges.join('\n')}
  bool cut=p.y>=1357.0 && across>0.0;
  float hollow=smoothstep(3.25,cut?4.37:5.23,d)*(1.0-smoothstep(cut?4.48:5.35,cut?5.9:6.86,d));
  return amount*((cut?1.27:.18)*smoothstep(5.3,6.37,d)*(1.0-smoothstep(6.55,7.1,d))-hollow);
}
`;
