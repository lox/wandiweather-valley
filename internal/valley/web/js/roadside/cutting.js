// Local estimates from the front and pillar cameras, measured in metres from
// Coronation Avenue. Positive offsets are on the left coming from Bright.
export const boards = {
  town: { s: 1448.8, d: 10.3, turn: -0.47 },
  children: { s: 1559.75, d: 4.39, turn: -0.08 },
  heritage: { s: 1702.35, d: 6.56, turn: -0.15 },
};

// Shallow, grassed benches extend under both supports. Register these
// with the valley terrain before it paints the road or places any plants.
export function footings(line, ground) {
  return [boards.town, boards.heritage].map(({ s, d }, i) => {
    const w = i === 0 ? 1.9 : 1.35;
    const ring = [line.at(s - 2, d - w), line.at(s - 2, d + w), line.at(s + 2, d + w), line.at(s + 2, d - w)].flat();
    const h = ground(...line.at(s)).y + (i === 0 ? 2.14 : 0);
    return { ring, plane: [h, 0, 0], soft: 2.2 };
  });
}

// The mapped line veers across the junction at Dunphys Hill. Ease it through
// the measured bend. The 10 m DEM also puts a dip in the seal at the lower
// sign. Bridge that dip with a shallow grade. Keep the same tie points and
// vertex count. Keys and encoded coordinates are integer decimetres.
const bend = new Map([
  [27572, 2695],
  [27488, 2723],
  [27404, 2753],
  [27320, 2779],
  [27234, 2802],
  [27145, 2820],
  [27054, 2833],
  [26964, 2840],
  [26874, 2842],
  [26784, 2840],
  // Collinear ends at the two meeting polylines avoid a gap in the bank.
  [26335, 2801],
]);
const grade = new Map([
  [25080, 3607],
  [24991, 3608],
  [24901, 3609],
  [24811, 3610],
  [24721, 3610],
  [24631, 3610],
  [24541, 3610],
  [24451, 3610],
  [24362, 3610],
  [24272, 3610],
  [24182, 3610],
  [24092, 3611],
  [24002, 3614],
]);

export function adjustRoads(features) {
  for (const { p, z, n, w } of features.roads) {
    const main = features.names[n] === 'Morses Creek Road' && w === 64;
    const fork = features.names[n] === 'Back Wandiligong Road' && p[0] === 2828 && p[1] === 27224;
    if (!main && !fork) continue;
    let x = 0,
      north = 0,
      h = 0,
      lastX = 0,
      lastH = 0;
    for (let i = 0; i < z.length; i++) {
      x += p[2 * i];
      north += p[2 * i + 1];
      h += z[i];
      const east = main ? (bend.get(north) ?? x) : i === 0 ? 2804 : x;
      const height = main ? (grade.get(north) ?? h) : h;
      p[2 * i] = east - lastX;
      z[i] = height - lastH;
      lastX = east;
      lastH = height;
    }
  }
}

// Average the pitch over a wheel path long enough to ignore quantisation
// noise. Follow the front camera in either direction, fading out at turns.
// Reuse the valley's native sign material and lighting, adding a strip below
// its existing sheet. Rectangles are in pixels, physical dimensions in metres.
export const panels = {
  heritage: [16, 16, 576, 818, 1.24, 1.76],
  plaque: [616, 16, 576, 199, 1.24, 0.425],
  town: [616, 244, 980, 400, 2.34, 0.955],
  blade: [616, 680, 700, 100, 1.46, 0.209],
  children: [1632, 16, 384, 384, 0.65, 0.65],
  limit: [1640, 432, 288, 384, 0.94, 1.25],
};
export function addPanels(sheet) {
  if (sheet.size[0] < 2048) throw Error('Check the valley sign sheet width');
  for (const [name, [x, y, ...rest]] of Object.entries(panels)) {
    if (sheet.at[name]) throw Error('Existing sign named ' + name);
    sheet.at[name] = [x, y + sheet.size[1], ...rest];
  }
  sheet.size[1] += 864;
}

function smooth(a, b, t) {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

// Two rock faces interrupted by Bells Gully Road. The second dies away
// just before the flat verge under the painted sign. CPU version for posts,
// trees and fences. The GPU adds small chips to the same cross section.
// Approximate height at the exposed lip, fading back to the sampled field
// beyond it. Shorter cuts at the crest and the separate second bank.
const profile = [
  [-2724, 0],
  [-2715, 1.42],
  [-2699, 2.08],
  [-2680, 2.31],
  [-2650, 2.6],
  [-2633, 2.4],
  [-2614, 1.95],
  [-2594, 1.46],
  [-2580, 1.65],
  [-2562, 1.68],
  [-2542, 1.2],
  [-2531, 0],
  [-2512, 0],
  [-2494, 1.15],
  [-2472, 1.58],
  [-2461, 1.22],
  [-2452, 0],
];
const spans = [
  [-2724, -2712, -2550, -2531],
  [-2512, -2496, -2473, -2453],
  [-2468, -2455, -2441, -2430],
];
export function relief(x, z, d, half, surface, road, land, old) {
  if (x < 250 || x > 310 || z < -2724 || z > -2430 || d <= 3.2 || d >= 7.1 || half !== 3.2 || surface !== 0) return old;
  const [a, b, apron] = spans.map(([u, v, w, t]) => smooth(u, v, z) * (1 - smooth(w, t, z)));
  const bank = Math.max(a, b);
  const height = profile.reduce((h, [end, v], i) => (i ? h + (v - profile[i - 1][1]) * smooth(profile[i - 1][0], end, z) : v), 0);
  const ledge = height + (land - road - height) * smooth(5.43, 7.1, d);
  const h = old + bank * (road + ledge * smooth(4.57, 5.21, d) - old);
  return h + apron * (road - h) * (1 - smooth(6.47, 7.1, d));
}
const heightGLSL = profile
  .slice(1)
  .map(([end, v], i) => (v - profile[i][1]).toFixed(3) + '*smoothstep(' + profile[i][0] + '.0,' + end + '.0,z)')
  .join(' + ');
const masks = spans.map(([u, v, w, t]) => 'smoothstep(' + u + '.0,' + v + '.0,z)*(1.0-smoothstep(' + w + '.0,' + t + '.0,z))');
export const cuttingPaint = `
    if (surface==0 && abs(half_-3.2)<0.01 && vRibbon.x>3.2 &&
        vPos.x>250.0 && vPos.x<310.0 && vPos.y> -2724.0 && vPos.y< -2430.0) {
      float z=vPos.y;
      float bank=max(${masks[0]},${masks[1]});
      float apron=${masks[2]};
      float scuff=0.24*rag + 0.36*(valueNoise(vPos.xy*0.54)-0.5);
      float lip=smoothstep(4.57,5.21,d+scuff);
      // Preserve the underlying grass bench in the outer blend.
      float outer=smoothstep(5.43,7.1,d), ledge=${heightGLSL}+0.24*rag;
      float level=apron*(1.0-smoothstep(6.47,7.1,d));
      w=mix(mix(w,1.0-lip*outer,bank),1.0,level);
      high+=bank*(1.0-level)*lip*(1.0-outer)*ledge/max(w,0.00001);
      float earth=bank*smoothstep(3.24,4.17,d+scuff)*(1.0-smoothstep(5.05,5.55,d+1.7*scuff));
      kind.b+=earth*(1.0-cover);
      cover+=earth*(1.0-cover);
    }
`;
// Use vertical coordinates for the rock grain so the texture does not
// stretch on the near-vertical face. The shoulder gets a band of loose spoil.
export const earthColour = `
          if (kind.b>0.01 && verge.x<7.2 && xz.x>250.0 && xz.x<310.0 && xz.y> -2724.0 && xz.y< -2453.0) {
            vec2 p=vec2(xz.y,vWorld.y+0.048*xz.y+0.68*xz.x);
            float seams=valueNoise(p*vec2(1.8,5.1)+13.0);
            float iron=valueNoise(p*vec2(0.55,1.6)+seams*0.48);
            float grit=valueNoise(p*24.0)*0.6+valueNoise(p*76.0)*0.4;
            float pale=smoothstep(-2689.0,-2664.0,xz.y)*(1.0-smoothstep(-2650.0,-2630.0,xz.y));
            vec3 clay=mix(vec3(0.095,0.042,0.023),vec3(0.31,0.151,0.072),iron);
            clay=mix(clay,vec3(0.24,0.192,0.139),pale*0.6+0.24*smoothstep(0.60,0.8,seams));
            float chips=smoothstep(0.79,0.98,grit+0.14*seams);
            clay=mix(clay,vec3(0.30,0.24,0.172),chips);
            float vein=valueNoise(p*vec2(0.34,3.7)+iron*0.73);
            clay*=0.22+0.73*grit+0.38*seams+0.3*vein;
            clay=mix(clay,vec3(0.065,0.042,0.023),0.48*smoothstep(0.65,0.9,vein));
            roadColour=mix(roadColour,clay,min(1.0,kind.b*1.35));
            r.bump+=vec2(seams-0.5,grit-0.5)*kind.b*0.97;
          }
`;
