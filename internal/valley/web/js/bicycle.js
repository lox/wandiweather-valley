// A long-travel 29er in metres. The origin is the midpoint of the tyre
// contacts, +X is the rider's right, -Z forward. All joints share one draw.
import { poseFall } from './bike-fall.js';
import { CAMERA_GLSL, LIGHT_GLSL, NOISE_GLSL, pick } from './frame.js';
import { HEADER, THREE, settled, uniform, vec3 } from './gpu.js';
import { Place, cloth, paint } from './joinery.js';
import { lerp, smoothstep } from './maths.js';
import { SHADOW_GLSL } from './shadows.js';
import { MATERIAL, Solid, skin } from './solid.js';

const SIDES = [-1, 1];
const TAU = 2 * Math.PI;
const BLACK = paint(0.012, 0.015, 0.019);
const TYRE = skin(MATERIAL.seal, [0.022, 0.021, 0.02]);
const STEEL = skin(MATERIAL.steel, [0.36, 0.38, 0.4]);
const GUNMETAL = skin(MATERIAL.steel, [0.073, 0.082, 0.089]);
const GOLD = skin(MATERIAL.steel, [0.65, 0.41, 0.13]);
const CYAN = skin(MATERIAL.steel, [0.017, 0.36, 0.42]);
const FRAME = paint(0.011, 0.049, 0.136);
const WHITE = paint(0.83, 0.87, 0.89);
const SKIN = paint(0.51, 0.265, 0.15);
const JERSEY = cloth(0.8, 0.014, 0.018);
const SHORTS = cloth(0.58, 0.021, 0.018);
const SEAM = cloth(0.43, 0.009, 0.014);
const SOCK = cloth(0.01, 0.013, 0.018);
const PAD = cloth(0.03, 0.034, 0.041);
const GLOVE = cloth(0.32, 0.335, 0.37);
const STRIPE = cloth(0.8, 0.77, 0.68);

// Join successive rings with shared vertices. The ring wraps, the profile
// needn't, e.g. the upper lip of a glove can tuck under its cuff.
function lathe(p, profile, look, count, point) {
  const m = p.m;
  profile.forEach((row, i) => {
    const before = profile[Math.max(0, i - 1)], after = profile[Math.min(profile.length - 1, i + 1)];
    for (let j = 0; j < count; j++) {
      const t = j / count * TAU;
      const [at, n] = point(row, after.map((v, k) => v - before[k]), Math.cos(t), Math.sin(t));
      const index = m.vertex(p.at(at), p.to(n.normalize().toArray()), p.open, [j / count, i], look);
      if (i) {
        const a = index, b = j + 1 === count ? index + 1 - count : index + 1;
        m.index.push(a - count, b - count, a, a, b - count, b);
      }
    }
  });
}

// Horizontal elliptical sections for the rider and soft goods. Allow the
// centre of a ring to shift forward or back, e.g. the heel of a shoe.
function shell(p, rows, look, count = 16) {
  const profile = rows.map(([y, a, b, z = 0]) => [y, a, b, z]);
  lathe(p, profile, look, count, ([y, a, b, z], [dy, da, db, dz], c, s) => {
    const x = c / a, w = -s / b;
    return [[a * c, y, z - b * s], vec3(x * dy, -x * da * c - w * (dz - db * s), w * dy)];
  });
  // Cap both ends. A bent elbow can expose the inside of a sleeve.
  for (const d of SIDES) {
    const [y, a, b, z] = d < 0 ? profile[0] : profile.at(-1);
    p.face(Array.from({ length: count }, (_, i) => {
      const t = d * i / count * TAU;
      return [a * Math.cos(t), y, z - b * Math.sin(t)];
    }), look);
  }
}

// Follow the curved back of a jersey with the edges of a print.
// A row gives the height and two edges in metres, in the joint's frame.
function print(p, profile, rows, look) {
  const steps = Math.ceil(Math.max(...rows.map(([, a, b]) => Math.abs(a - b))) / 0.024);
  let previous;
  for (const [y, a, b] of rows) {
    const i = profile.findIndex(row => row[0] >= y);
    const bottom = profile[i - 1], top = profile[i];
    const t = (y - bottom[0]) / (top[0] - bottom[0]);
    const width = lerp(bottom[1], top[1], t);
    const depth = lerp(bottom[2], top[2], t);
    const centre = lerp(bottom[3] ?? 0, top[3] ?? 0, t);
    const row = [];
    for (let j = 0; j <= steps; j++) {
      const x = lerp(Math.min(a, b), Math.max(a, b), j / steps);
      row.push([x, y, centre + depth * Math.sqrt(1 - (x / width) ** 2) + 0.003]);
      if (previous && j) p.face([previous[j - 1], previous[j], row[j], row[j - 1]], look);
    }
    previous = row;
  }
}

// Profile is listed from the left bead across the tread to the right.
function hoop(p, profile, look, count = 64) {
  lathe(p, profile, look, count, ([x, r], [dx, dr], c, s) =>
    [[x, r * c, -r * s], vec3(-dr, dx * c, -dx * s)]);
}

function wheel(p, rear) {
  hoop(p, [[-0.015, 0.313], [-0.03, 0.329], [-0.032, 0.344], [-0.024, 0.359], [-0.012, 0.363],
    [0.012, 0.363], [0.024, 0.359], [0.032, 0.344], [0.03, 0.329], [0.015, 0.313]], TYRE);
  hoop(p, [[-0.017, 0.317], [0.017, 0.317], [0.016, 0.299], [0.006, 0.29], [-0.006, 0.29], [-0.016, 0.299], [-0.017, 0.317]], BLACK);
  // Stagger the shoulder knobs. A shallow chevron down the middle
  // leaves a recognisable rolling tread when following the rear tyre.
  for (let i = 0; i < 60; i++) {
    const t = i * TAU / 60;
    for (const d of SIDES) {
      const outer = i % 2 === 0;
      const a = t + d * 0.005;
      const y = Math.cos(a), z = -Math.sin(a);
      const r = outer ? 0.359 : 0.365;
      const at = (x, offset) => [d * x, r * y + z * offset, r * z - y * offset];
      p.bar(at(outer ? 0.014 : 0, 0.005), at(outer ? 0.03 : 0.017, -0.003), 0.017, 0.01, TYRE, [0, y, z]);
    }
  }
  for (const d of SIDES) {
    hoop(p, [[d * 0.03, 0.327], [d * 0.031, 0.33]], GUNMETAL);
    p.tube([[0, 0, 0, 0.012], [0.025 * d, 0, 0, 0.018], [0.029 * d, 0, 0, 0.026], [0.033 * d, 0, 0, 0.026], [0.055 * d, 0, 0]], 0.011, GUNMETAL, 12);
    for (let i = 0; i < 16; i++) {
      const a = TAU * (2 * i + (d + 1) / 2) / 32;
      const b = a + (i % 2 ? 1.07 : -1.07);
      p.tube([[d * 0.031, 0.022 * Math.cos(b), 0.022 * Math.sin(b)], [0, 0.294 * Math.cos(a), 0.294 * Math.sin(a)]], 0.0012, GUNMETAL, 4);
    }
  }
  // Six-arm floating brake rotor on the left, cassette on the right.
  hoop(p, [[-0.045, 0.087], [-0.045, 0.101], [-0.043, 0.101], [-0.043, 0.087]], STEEL, 36);
  for (let i = 0; i < 6; i++) {
    const at = (t, r) => [-0.044, r * Math.cos(t), r * Math.sin(t)];
    const t = i * TAU / 6;
    p.bar(at(t, 0.01), at(t + 0.38, 0.092), 0.011, 0.003, GUNMETAL, [1, 0, 0]);
  }
  if (rear) for (let i = 0; i < 9; i++) {
    const x = 0.032 + i * 0.004;
    p.tube([[x, 0, 0], [x + 0.002, 0, 0]], 0.097 - 0.009 * i, i % 2 ? GUNMETAL : STEEL, 20);
  }
}

const AXLE = vec3(0, 0.37, -0.63), REAR = vec3(0, 0.37, 0.63);
const HEAD = vec3(0, 0.89, 0.456).normalize();
const BB = vec3(0, 0.337, 0.19);
const PIVOT = vec3(0, 0.426, 0.214);
const UPPER_EYE = vec3(0, 0.743, 0.04), LOWER_EYE = vec3(0, 0.58, 0.26);
const GRIP = vec3(0.325, 1.013, -0.334);
const CRANK = 0.165;

function saddle(p) {
  p.tube([[0, 0.745, 0.275], [0, 0.838, 0.302]], 0.017, GUNMETAL);
  shell(p, [[0.829, 0.015, 0.024, 0.3], [0.845, 0.072, 0.095, 0.321], [0.864, 0.073, 0.121, 0.303], [0.878, 0.022, 0.116, 0.31]], BLACK);
  p.tube([[0, 0.855, 0.28], [0, 0.852, 0.14]], 0.019, BLACK);
}

function chassis(p) {
  // Main triangle, bash guard and dropper post.
  p.tube([[0, 0.335, 0.19, 0.048], [0, 0.395, 0.06, 0.051], [0, 0.77, -0.33, 0.041], [0, 0.835, -0.396, 0.038]], 0, FRAME, 14);
  p.tube([[0, 0.3, 0.18], [0, 0.355, 0.05], [0, 0.475, -0.079]], 0.019, BLACK);
  p.tube([[0, 0.743, 0.275, 0.019], [0, 0.695, 0.238, 0.025], [0, 0.876, -0.29, 0.031], [0, 0.889, -0.36, 0.036]], 0, FRAME, 12);
  // Split the seat tube to let the shock pass through it.
  p.tube([[0, 0.337, 0.19, 0.035], [0, 0.475, 0.198, 0.03]], 0, FRAME);
  for (const d of SIDES) {
    p.tube([[0, 0.475, 0.198], [d * 0.046, 0.54, 0.215], [d * 0.046, 0.656, 0.24], [0, 0.701, 0.253]], 0.018, FRAME, 8);
  }
  p.tube([[0, 0.701, 0.253], [0, 0.757, 0.278]], 0.022, FRAME);
  p.tube([[0, 0.745, 0.275], [0, 0.766, 0.281]], 0.025, BLACK);
  p.tube([[-0.05, 0.426, 0.214], [0.05, 0.426, 0.214]], 0.022, GUNMETAL);
  p.tube([[-0.056, BB.y, BB.z], [0.056, BB.y, BB.z]], 0.038, BLACK, 16);
  const head = y => [0, y, AXLE.z + (y - AXLE.y) * HEAD.z / HEAD.y];
  p.tube([head(0.801), head(0.931)], 0.04, FRAME, 16);
  p.tube([head(0.925), head(0.986)], 0.023, BLACK, 16);
  p.tube([head(0.928), head(0.939)], 0.033, GUNMETAL, 16);
}

function damper(p) {
  p.tube([[-0.04, 0, 0], [0.04, 0, 0]], 0.017, GUNMETAL);
  p.tube([[0, 0, 0, 0.02], [0, -0.048, 0], [0, -0.18, 0]], 0.035, BLACK, 14);
  p.tube([[0, -0.172, 0], [0, -0.19, 0]], 0.036, CYAN, 14);
}

function piston(p) {
  p.tube([[-0.066, 0, 0], [0.066, 0, 0]], 0.016, GUNMETAL);
  p.tube([[0, 0, 0], [0, 0.15, 0]], 0.015, GOLD, 12);
}

function stays(p) {
  for (const d of SIDES) {
    const x = d * 0.065;
    p.tube([[x * 0.55, PIVOT.y, PIVOT.z], [x, 0.497, 0.23], [x * 0.9, LOWER_EYE.y, LOWER_EYE.z]], 0.015, BLACK, 8);
    p.tube([[x * 0.54, 0.429, 0.21], [x, 0.395, 0.291], [x, 0.37, 0.63, 0.011]], 0.019, BLACK);
    p.tube([[x * 0.56, 0.495, 0.202], [x, 0.506, 0.306], [x, 0.37, 0.63, 0.011]], 0.014, FRAME);
    p.tube([[x, 0.37, 0.63], [x * 1.13, 0.37, 0.63]], 0.016, GUNMETAL);
  }
  p.tube([[0.051, 0.409, 0.192], [0.051, 0.43, 0.63]], 0.005, STEEL, 5);
  p.tube([[0.051, 0.272, 0.19], [0.068, 0.272, 0.682], [0.068, 0.322, 0.712], [0.051, 0.381, 0.675]], 0.005, GUNMETAL, 5);
  p.tube([[0.068, 0.37, 0.63], [0.078, 0.335, 0.702], [0.074, 0.27, 0.682]], 0.013, BLACK);
  p.tube([[-0.052, 0.427, 0.565], [-0.052, 0.387, 0.536]], 0.021, GUNMETAL);
}

function cranks(p) {
  p.tube([[0.048, 0, 0], [0.054, 0, 0]], 0.068, BLACK, 24);
  for (const d of SIDES) {
    p.tube([[0.071 * d, 0, 0, 0.022], [0.086 * d, 0, -d * CRANK, 0.014]], 0, GUNMETAL);
    p.tube([[d * 0.086, 0, -d * CRANK], [d * 0.156, 0, -d * CRANK]], 0.008, BLACK);
  }
}

// Fork lowers in front axle coordinates. Upper tubes belong to the bars
// and slide inside these castings as the frame settles.
function fork(p) {
  for (const d of SIDES) {
    const x = 0.065 * d;
    p.tube([[x, -0.017, -0.009, 0.018], [x, 0.026, 0.014, 0.022], [x, 0.251, 0.129, 0.026]], 0, BLACK, 14);
    p.tube([[x, 0.249, 0.128], [x, 0.264, 0.135]], 0.028, GUNMETAL, 14);
    p.tube([[x, 0.073, 0.038], [x, 0.166, 0.085]], 0.025, FRAME, 14);
  }
  p.tube([[-0.066, 0.196, 0.1], [-0.061, 0.298, 0.219], [-0.04, 0.327, 0.235], [0.04, 0.327, 0.235], [0.061, 0.298, 0.219], [0.066, 0.196, 0.1]], 0.014, BLACK);
  p.tube([[-0.05, 0.098, -0.01], [-0.05, 0.072, 0.057]], 0.019, GUNMETAL);
}

function bars(p) {
  p.tube([[-0.065, 0.783, -0.418], [0, 0.782, -0.419], [0.065, 0.783, -0.418]], 0.026, BLACK, 12);
  p.tube([[0, 0.98, -0.31], [0, 0.979, -0.386]], 0.023, GUNMETAL, 12);
  p.tube([[-0.027, 0.981, -0.382], [0.027, 0.981, -0.382]], 0.026, BLACK, 14);
  p.turned(0, -0.316, [[0.022, 0.986], [0.02, 1.003], [0.014, 1.005], [0.001, 1.005]], CYAN);
  p.turned(0, -0.316, [[0.006, 1.004], [0.005, 1.007], [0.001, 1.007]], BLACK, 6);
  for (const d of SIDES) {
    const x = 0.065 * d;
    p.tube([[x, 0.508, -0.559], [x, 0.8, -0.41]], 0.018, GOLD, 16);
    p.turned(x, -0.414, [[0.023, 0.782], [0.018, 0.813], [0.015, 0.819], [0.001, 0.819]], d === -1 ? FRAME : CYAN, 12);
    const bar = (w, r) => [d * w, 1.013, -0.334 + 0.14 * (w - 0.325), r];
    p.tube([[0, 0.981, -0.382, 0.0175], [d * 0.071, 0.981, -0.382, 0.0175], bar(0.135, 0.014), bar(0.258, 0.012)], 0, BLACK, 16);
    p.tube([bar(0.25), bar(0.39)], 0.017, TYRE, 16);
    for (const w of [0.044, 0.053, 0.062]) {
      p.tube([[d * w, 0.981, -0.382], [d * (w + 0.004), 0.981, -0.382]], 0.0177, w === 0.053 ? WHITE : FRAME, 16);
    }
    for (const w of [0.249, 0.383]) p.tube([bar(w), bar(w + 0.008)], 0.018, FRAME, 16);
    for (const w of [0.164, 0.221]) p.tube([bar(w), bar(w + 0.012)], 0.016, GUNMETAL, 14);
    for (const z of [-0.4, -0.366]) p.turned(0.017 * d, z, [[0.004, 0.993], [0.004, 1.003], [0.001, 1.003]], STEEL, 6);
    p.tube([bar(0.168), [0.178 * d, 0.989, -0.404], [0.21 * d, 0.982, -0.419]], 0.014, BLACK);
    p.tube([bar(0.222), [0.248 * d, 0.974, -0.35]], 0.009, BLACK);
    // Hose loops sweep in front of the stem and cross at the head tube.
    p.tube([[0.178 * d, 0.99, -0.4], [0.156 * d, 0.984, -0.453], [0.132 * d, 0.976, -0.494],
      [0.094 * d, 0.963, -0.525], [0.046 * d, 0.941 + 0.01 * d, -0.537], [-0.014 * d, 0.92 + 0.015 * d, -0.538],
      [-0.065 * d, 0.896 + 0.018 * d, -0.503], [-0.08 * d, 0.855, -0.431], [-0.041 * d, 0.802, -0.347]], 0.0036, BLACK, 6);
  }
}

function hand(p, d) {
  // Palm, padded knuckles, three fingers wrapped over the grip and thumb underneath.
  const glove = p.on(d * GRIP.x, GRIP.y, GRIP.z);
  shell(glove, [[-0.013, 0.036, 0.022, 0.017], [0.016, 0.051, 0.05, 0.012], [0.038, 0.044, 0.039, 0.016], [0.047, 0.021, 0.023, 0.023]], BLACK);
  glove.tube([[0, 0.024, 0.012], [0, 0.042, 0.074]], 0.039, GLOVE, 12);
  glove.tube([[-0.041 * d, 0.015, 0.008], [-0.049 * d, -0.018, 0.002], [-0.039 * d, -0.021, -0.009]], 0.014, BLACK);
  for (let i = 0; i < 3; i++) {
    const u = (i - 0.5) * d * 0.022;
    glove.tube([[u, 0.024, -0.004], [u, 0.017, -0.022], [u, -0.012, -0.024], [u, -0.023, 0]], 0.011, BLACK);
    glove.tube([[u, 0.028, -0.013], [u, 0.017, -0.026]], 0.009, GLOVE);
  }
  glove.tube([[-d * 0.028, 0.054, 0.019], [d * 0.008, 0.071, 0.042], [d * 0.029, 0.06, 0.044]], 0.005, PAD);
  glove.tube([[-d * 0.024, 0.064, 0.037], [d * 0.008, 0.078, 0.057], [d * 0.026, 0.067, 0.059]], 0.003, STRIPE);
}

function lever(p, d) {
  p.tube([[0.21 * d, 0.982, -0.419], [0.241 * d, 0.981, -0.424], [0.294 * d, 0.976, -0.403], [0.31 * d, 0.979, -0.407]], 0.006, GUNMETAL);
  const x = 0.292 * d;
  p.tube([[x, 1.041, -0.354], [x, 1.02, -0.394], [x, 0.979, -0.412], [x, 0.964, -0.395]], 0.011, BLACK);
  p.tube([[x, 1.022, -0.395], [x, 1.013, -0.401]], 0.0114, GLOVE);
}

function torso(p) {
  // A loose seat stays with the pelvis as the thighs swing apart.
  // Roll the fabric under both leg openings, clear of the saddle.
  shell(p, [[-0.129, 0.042, 0.018], [-0.123, 0.12, 0.052], [-0.101, 0.181, 0.094],
    [-0.063, 0.193, 0.115], [-0.008, 0.19, 0.126],
    [0.048, 0.18, 0.125], [0.095, 0.164, 0.116]], SHORTS, 32);
  const shirt = [[0.014, 0.194, 0.141], [0.064, 0.188, 0.142], [0.09, 0.168, 0.127], [0.113, 0.172, 0.13],
    [0.146, 0.163, 0.12], [0.18, 0.17, 0.127], [0.242, 0.17, 0.124], [0.373, 0.202, 0.134],
    [0.467, 0.219, 0.126], [0.514, 0.221, 0.11], [0.554, 0.161, 0.091], [0.581, 0.069, 0.072]];
  shell(p, shirt, JERSEY, 28);
  shell(p, [[0.014, 0.195, 0.142], [0.021, 0.195, 0.142]], SEAM, 28);
  shell(p, [[0.555, 0.087, 0.095], [0.581, 0.076, 0.08]], SEAM);
  shell(p, [[0.556, 0.078, 0.08], [0.59, 0.066, 0.065], [0.665, 0.064, 0.066, -0.052]], SKIN);

  // Tonal side panels and a small pair of peaks just below the collar.
  for (const d of SIDES) {
    print(p, shirt, [[0.18, 0.151 * d, 0.162 * d], [0.242, 0.142 * d, 0.166 * d],
      [0.373, 0.163 * d, 0.192 * d], [0.467, 0.195 * d, 0.201 * d]], SEAM);
    print(p, shirt, [[0.472, 0.013 * d, 0.022 * d], [0.502, -0.005, 0.005]], STRIPE);
  }
  print(p, shirt, [[0.472, 0.026, 0.035], [0.491, 0.016, 0.023]], STRIPE);
  const chest = p.on(0, 0, 0, Math.PI);
  for (const d of SIDES) print(chest, shirt, [[0.36, 0.094 + d * 0.024, 0.094 + d * 0.035],
    [0.373, 0.094 + d * 0.016, 0.094 + d * 0.027], [0.41, 0.089, 0.099]], STRIPE);
  print(chest, shirt, [[0.36, 0.136, 0.149], [0.373, 0.129, 0.141], [0.393, 0.117, 0.129]], STRIPE);
}

// Build the open helmet in rings. The lower edge dips over the nape
// and rises clear of the glasses. Recess the liner inside each air port.
function crown(p) {
  const rings = [
    // height, width and depth radii, rear drop, vent positions to the next ring
    [0.017, 0.107, 0.129, 0.087, []],
    [0.026, 0.117, 0.14, 0.085, []],
    [0.042, 0.119, 0.145, 0.073, [2, 5, 8, 12, 16]],
    [0.066, 0.115, 0.142, 0.047, [2, 5, 8, 12]],
    [0.083, 0.112, 0.137, 0.02, [0, 10, 14]],
    [0.097, 0.103, 0.128, 0.008, [0, 3, 6, 10, 14]],
    [0.127, 0.085, 0.103, 0, [0, 3, 6, 10, 14, 16]],
    [0.149, 0.053, 0.066, 0, []],
    [0.157, 0.021, 0.027, 0, []],
  ];
  const at = (i, j, inset = false) => {
    const [y, x, z, drop] = rings[i];
    const a = (j - 0.5) * TAU / 32;
    const back = Math.cos(a), r = inset ? 0.92 : 1;
    const sweep = (y - 0.092) * 0.52 * Math.sin(a) ** 2;
    return [r * x * Math.sin(a), y - drop * Math.max(0, back) ** 1.6 - (inset ? 0.009 : 0), r * z * back + sweep];
  };
  // Share smooth normals over the shell, leaving a crisp lip at each vent.
  const vertices = rings.map(([, , , drop], i) => Array.from({ length: 32 }, (_, j) => {
    const q = at(i, j);
    const n = vec3(q[0], q[1] + 0.5 * drop - 0.044, 0.72 * q[2]).normalize();
    return p.m.vertex(p.at(q), p.to(n.toArray()), p.open, [j / 32, i], WHITE);
  }));
  for (let j = 0; j < 32; j++) {
    const vent = i => rings[i][4].includes(Math.min(j, 32 - j));
    const next = (j + 1) % 32;
    for (let i = 0; i < rings.length - 1; i++) {
      if (i && !vent(i)) {
        const a = vertices[i], b = vertices[i + 1];
        p.m.index.push(a[j], a[next], b[j], a[next], b[next], b[j]);
        continue;
      }
      const face = inset => [at(i, j, inset), at(i, j + 1, inset), at(i + 1, j + 1, inset), at(i + 1, j, inset)];
      const outer = face(false);
      if (!i) {
        p.face(outer, GUNMETAL);
        continue;
      }
      const inner = face(true);
      p.face(inner, BLACK);
      for (let k = 0; k < 4; k++) {
        if ((k === 0 && vent(i - 1)) || (k === 2 && vent(i + 1))) continue;
        const l = (k + 1) % 4;
        p.face([outer[k], outer[l], inner[l], inner[k]], GUNMETAL);
      }
    }
    p.face([at(0, j + 1), at(0, j), [0, 0.006, 0]], BLACK);
    p.face([at(rings.length - 1, j), at(rings.length - 1, j + 1), [0, 0.159, 0]], WHITE);
  }
}

function helmet(p) {
  const hair = paint(0.058, 0.032, 0.019);
  const lens = skin(MATERIAL.glass, [0.78, 0.128, 0.005]);
  // Chin, cheekbones and brow under a close-fitting amber shield.
  shell(p, [[-0.134, 0.034, 0.044, -0.056], [-0.108, 0.064, 0.08, -0.027],
    [-0.057, 0.081, 0.098, -0.008], [-0.029, 0.086, 0.104], [0.059, 0.088, 0.101]], SKIN, 20);
  shell(p, [[-0.143, 0.028, 0.042, -0.061], [-0.131, 0.053, 0.068, -0.042],
    [-0.105, 0.069, 0.087, -0.02], [-0.08, 0.075, 0.072, -0.004]], hair);
  shell(p, [[-0.099, 0.065, 0.057, 0.032], [-0.067, 0.078, 0.076, 0.028], [0.026, 0.094, 0.074, 0.038]], hair);
  shell(p, [[-0.083, 0.014, 0.013, -0.105], [-0.072, 0.017, 0.018, -0.11], [-0.03, 0.008, 0.014, -0.098]], SKIN, 10);
  p.tube([[-0.032, -0.099, -0.099], [0, -0.091, -0.113], [0.032, -0.099, -0.099]], 0.008, hair, 6);
  p.tube([[-0.023, -0.098, -0.104], [0, -0.104, -0.11], [0.023, -0.098, -0.104]], 0.003, BLACK, 5);
  shell(p, [[-0.061, 0.065, 0.046, -0.071], [-0.045, 0.09, 0.067, -0.052], [0.007, 0.098, 0.068, -0.051]], BLACK, 24);
  shell(p, [[-0.056, 0.064, 0.051, -0.071], [-0.041, 0.088, 0.071, -0.054], [0.001, 0.094, 0.071, -0.052]], lens, 24);
  shell(p, [[-0.059, 0.011, 0.005, -0.123], [-0.042, 0.004, 0.004, -0.125]], BLACK, 8);
  crown(p);
  p.tube([[0, -0.076, 0.094], [0, -0.076, 0.116]], 0.019, BLACK, 12);
  for (const d of SIDES) {
    shell(p.on(0.082 * d), [[-0.069, 0.009, 0.01], [-0.04, 0.015, 0.021], [-0.012, 0.011, 0.014]], SKIN, 10);
    p.tube([[d * 0.084, -0.007, -0.08], [d * 0.097, -0.008, -0.029], [d * 0.087, -0.015, 0.027]], 0.005, BLACK, 6);
    const buckle = [d * 0.079, -0.09, -0.022];
    const behind = [d * 0.096, -0.063, 0.013];
    p.bar([0.107 * d, 0.023, -0.045], buckle, 0.014, 0.004, BLACK, [1, 0, 0]);
    p.bar([0.098 * d, 0.023, 0.045], behind, 0.013, 0.004, BLACK, [1, 0, 0]);
    p.bar(behind, buckle, 0.013, 0.004, BLACK, [1, 0, 0]);
    p.bar(buckle, [d * 0.027, -0.144, -0.04], 0.015, 0.005, BLACK, [1, 0, 0]);
    p.tube([[d * 0.113, 0.044, -0.03], [d * 0.126, 0.044, -0.03]], 0.01, GUNMETAL);
    // Shallow peak, pale on top with a black anti-glare underside.
    const edge = [[0, 0.073, -0.213], [0.066, 0.067, -0.218], [0.102, 0.056, -0.175], [0.122, 0.035, -0.033]];
    const upper = ([x, y, z]) => [x, y + 0.007, z];
    const root = [d * 0.049, 0.054, -0.092];
    for (let i = 1; i < edge.length; i++) {
      const a = edge[i - 1], b = edge[i];
      const rim = [[a[0] * d, a[1], a[2]], [b[0] * d, b[1], b[2]]];
      if (i === 1) rim.unshift([0, 0.056, -0.09]);
      if (d < 0) rim.reverse();
      p.face([root, ...rim], BLACK);
      p.face([root, ...rim].map(upper).reverse(), WHITE);
      p.face([...rim, ...rim.map(upper).reverse()], WHITE);
    }
  }
}

function arm(p) {
  // The cuff hangs clear of the biceps. Leave the elbow exposed so
  // flexing the forearm never pulls a stripe out of the sleeve.
  shell(p, [[-0.379, 0.013, 0.015], [-0.358, 0.044, 0.043], [-0.329, 0.054, 0.056],
    [-0.29, 0.054, 0.059], [-0.242, 0.062, 0.068], [-0.19, 0.068, 0.072]], SKIN);
  shell(p, [[-0.245, 0.077, 0.082], [-0.229, 0.08, 0.085], [-0.211, 0.075, 0.08],
    [-0.17, 0.08, 0.087], [-0.134, 0.087, 0.092], [-0.117, 0.08, 0.086], [-0.091, 0.086, 0.092],
    [-0.044, 0.093, 0.099], [-0.008, 0.093, 0.102], [0.044, 0.079, 0.076], [0.067, 0.03, 0.041]], JERSEY);
  shell(p, [[-0.248, 0.078, 0.083], [-0.241, 0.08, 0.084]], SEAM);
}

function sleeve(p) {
  shell(p, [[-0.305, 0.033, 0.034], [-0.235, 0.038, 0.036], [-0.174, 0.044, 0.045], [-0.108, 0.053, 0.056],
    [-0.061, 0.055, 0.057], [-0.008, 0.052, 0.054], [0.024, 0.044, 0.04], [0.045, 0.016, 0.013]], SKIN);
  shell(p, [[-0.302, 0.04, 0.04], [-0.263, 0.042, 0.041]], SOCK);
  shell(p, [[-0.271, 0.043, 0.042], [-0.264, 0.043, 0.042]], GLOVE);
}

function thigh(p) {
  shell(p, [[-0.478, 0.043, 0.055], [-0.432, 0.07, 0.076], [-0.35, 0.082, 0.091], [-0.314, 0.082, 0.088]], SOCK);
  shell(p, [[-0.354, 0.098, 0.104], [-0.335, 0.1, 0.108], [-0.31, 0.096, 0.099], [-0.259, 0.1, 0.105],
    [-0.215, 0.104, 0.112], [-0.19, 0.1, 0.104], [-0.126, 0.11, 0.116], [-0.055, 0.109, 0.117],
    [0.008, 0.093, 0.111], [0.06, 0.077, 0.084], [0.093, 0.04, 0.045]], SHORTS, 24);
  shell(p, [[-0.357, 0.099, 0.105], [-0.351, 0.1, 0.106]], SEAM);
}

function shin(p) {
  shell(p, [[-0.457, 0.039, 0.042], [-0.345, 0.044, 0.046], [-0.28, 0.051, 0.052, 0.006],
    [-0.244, 0.058, 0.059, 0.011]], SOCK);
  shell(p, [[-0.251, 0.054, 0.056, 0.011], [-0.193, 0.064, 0.069, 0.014], [-0.142, 0.067, 0.074, 0.012]], SKIN);
  shell(p, [[-0.166, 0.071, 0.077, 0.01], [-0.15, 0.072, 0.078, 0.01], [-0.078, 0.075, 0.076],
    [0.01, 0.074, 0.082], [0.057, 0.051, 0.059]], SOCK);
  shell(p, [[-0.141, 0.045, 0.029, -0.04], [-0.094, 0.064, 0.046, -0.044],
    [0.013, 0.068, 0.057, -0.038], [0.041, 0.048, 0.04, -0.028]], PAD);
  for (const d of SIDES) {
    p.bar([0, -0.045, -0.098], [d * 0.028, -0.064, -0.094], 0.008, 0.003, STRIPE, [0, 0, 1]);
    p.bar([0, -0.067, -0.095], [d * 0.019, -0.08, -0.092], 0.007, 0.003, STRIPE, [0, 0, 1]);
  }
}

function pedal(p) {
  p.box([-0.05, -0.008, -0.052], [0.05, 0.008, 0.052], FRAME);
}

function shoe(p) {
  shell(p, [[0.008, 0.053, 0.139, 0.04], [0.029, 0.061, 0.144, 0.04]], PAD);
  shell(p, [[0.028, 0.062, 0.142, 0.041], [0.059, 0.062, 0.137, 0.041], [0.075, 0.059, 0.112, 0.057],
    [0.116, 0.052, 0.073, 0.094]], STRIPE);
  shell(p, [[0.031, 0.049, 0.053, 0.136], [0.083, 0.053, 0.056, 0.123], [0.094, 0.036, 0.039, 0.123]], GLOVE);
  for (let i = 0; i < 4; i++) {
    const z = -0.052 + 0.021 * i, y = 0.081 + 0.011 * i;
    p.tube([[-0.03, y - 0.012, z], [0, y, z + 0.004], [0.03, y - 0.012, z]], 0.004, PAD, 5);
  }
  p.bar([0, 0.049, 0.19], [0, 0.103, 0.17], 0.027, 0.008, STRIPE, [0, 0, 1]);
}

// Clamp the two ends to the pedals and grips, then solve for knees and
// elbows on the circle where the two limb lengths meet. Bend gives the
// preferred side of the plane through the hip (shoulder) and ankle (wrist).
function limb(upper, lower, start, end, a, b, bend) {
  const axis = end.clone().sub(start);
  const length = axis.length();
  axis.normalize();
  const along = (a * a - b * b + length * length) / (2 * length);
  bend.addScaledVector(axis, -axis.dot(bend)).normalize();
  const joint = start.clone().addScaledVector(axis, Math.min(along, a)).addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)));
  function segment(matrix, from, to) {
    // Local -Y runs down the limb. Keep X facing out for the knee pads.
    const y = from.clone().sub(to).normalize();
    const z = vec3().crossVectors(vec3(1, 0, 0), y).normalize();
    matrix.makeBasis(vec3().crossVectors(y, z), y, z).setPosition(from);
  }
  segment(upper, start, joint);
  segment(lower, joint, end);
}

const turn = new THREE.Matrix4(), offset = new THREE.Matrix4();

// Swing the inside boot clear of its pins before reaching down and
// forward. Work in the plane of the trail so the heel can skim a berm.
function plant(shoe, hip, side, step, roll, angle, stopped) {
  const c = Math.cos(roll), s = Math.sin(roll);
  const across = side * (hip.x * c + hip.y * s);
  const out = side * Math.max(0.306, across + 0.28 - 0.14 * stopped);
  const ball = vec3().setFromMatrixPosition(shoe);
  const lift = Math.sin(Math.PI * step);
  ball.x = lerp(ball.x, out * c - 0.031 * s, step) + side * 0.095 * lift;
  ball.y = lerp(ball.y, out * s + 0.031 * c, smoothstep(0.25, 1, step)) + 0.124 * lift;
  ball.z = lerp(ball.z, hip.z - 0.385 + 0.12 * stopped, step);
  shoe.makeRotationZ(roll * step).multiply(turn.makeRotationY(-0.31 * side * step))
    .multiply(turn.makeRotationX(lerp(angle, 0.15, step)));
  reachBoot(shoe, hip, ball);
}

function reachBoot(shoe, hip, ball) {
  // Limit the reach at the ankle, leaving a small bend in the knee.
  const heel = vec3(0, 0.102, 0.084).applyMatrix4(shoe);
  ball.add(heel).sub(hip).clampLength(0, 0.882).add(hip).sub(heel);
  shoe.setPosition(ball);
}

// Each boot stays on its own side when backing up. For the first half
// of the stride it moves forward by the distance the rear tyre rolls.
function scoot(shoe, hip, side, angle, bank, stride, pace, backing) {
  const phase = (stride / TAU + (side < 0 ? 0 : 0.5)) % 1;
  const reach = smoothstep(0.5, 1, phase);
  const step = pace * Math.sin(Math.PI * reach);
  const lift = Math.sin(Math.PI * backing);
  const ball = vec3().setFromMatrixPosition(shoe);
  const x = side * 0.27;
  ball.x = lerp(ball.x, x, backing) + side * 0.095 * lift;
  ball.y = lerp(ball.y, 0.004 - x * bank + 0.09 * step, smoothstep(0.25, 1, backing)) + 0.105 * lift;
  ball.z = lerp(ball.z, -0.04 + 1.04 * (0.25 + reach - phase), backing);
  shoe.makeRotationZ(-Math.atan(bank) * backing).multiply(turn.makeRotationX(lerp(angle, 0.22 * step, backing)));
  reachBoot(shoe, hip, ball);
}

// Stand on the left boot first, then sweep the right leg behind the
// saddle. Reverse the same arc to mount. Keep the unloaded pedals still.
function stepOff(shoe, hip, side, angle, bend, { walk, stride, bank, pace, behind }) {
  const left = side < 0;
  const release = smoothstep(left ? 0 : 0.2, left ? 0.42 : 1, walk);
  const cross = left ? release : smoothstep(0.51, 0.77, walk);
  const swing = left ? 0 : smoothstep(0.2, 0.56, walk) * smoothstep(1, 0.72, walk);
  const lift = Math.sin(Math.PI * release);
  // On the ground for 55% of a stride. The boot moves back exactly
  // as far as the wheels advance, then comes forward over the dirt.
  const phase = (stride / TAU + (left ? 0 : 0.5)) % 1;
  const reach = smoothstep(0.55, 1, phase);
  const step = pace * Math.sin(Math.PI * reach);
  const x = -0.43 + side * 0.11;
  const z = 0.06 + behind + 1.04 * (phase - 0.275 - reach);
  const ball = vec3().setFromMatrixPosition(shoe);
  ball.x = lerp(ball.x, x, cross) + side * 0.09 * lift;
  ball.y = lerp(lerp(ball.y, 0.004 - x * bank + 0.145 * step, release) + 0.09 * lift, 0.967, swing);
  ball.z = lerp(lerp(ball.z, z, release), 0.84, swing);
  shoe.makeRotationZ(-Math.atan(bank) * release * (1 - swing))
    .multiply(turn.makeRotationX(lerp(angle, -0.31 * step, release) - 0.46 * swing));
  // Keep the knee outside until the heel has cleared the rear wheel.
  // Pointing the knee straight ahead here would let it flip at full reach.
  bend.x += 1.2 * swing * (1 - cross);
  bend.y -= 1.25 * swing * cross;
  reachBoot(shoe, hip, ball);
}

function pose(b, {
  fork = 0.04, shock = 0.04, steer = 0, crank = 0, wheel = 0, rearWheel, brake = 0, tuck = 0,
  lean = 0, height = 0, pedal = 0, speed = 0, dab = 0, bank = 0, yawSlip = 0,
  pitch: slope = 0, walk = 0, stride = 0, stand = 0, setback = 0, wheelie = 0, backing = 0, reverse = 0,
}) {
  // A wheelie raises the front hub in an arc about the rear axle. The
  // suspension still travels relative to this chord between the hubs.
  const lift = smoothstep(0, 0.35, wheelie);
  const spanZ = REAR.z - AXLE.z;
  const axle = wheelie ? vec3(0, REAR.y + spanZ * Math.sin(wheelie), REAR.z - spanZ * Math.cos(wheelie)) : AXLE;
  const slide = fork - 0.04;
  const pitch = wheelie + Math.atan2(shock - 0.04 - slide * HEAD.y, spanZ);
  b.chassis.makeRotationX(pitch).setPosition(axle)
    .multiply(offset.makeTranslation(0, -AXLE.y - HEAD.y * slide, -AXLE.z - HEAD.z * slide));
  b.fork.makeRotationX(pitch).setPosition(axle).multiply(turn.makeRotationAxis(HEAD, -steer));
  b.bars.copy(b.fork).multiply(offset);
  b.front.copy(b.fork).multiply(turn.makeRotationX(-wheel));
  b.rear.makeRotationX(-(rearWheel ?? wheel)).setPosition(REAR);

  // The simulation keeps a fixed wheelbase. Fit the span of the rear
  // triangle and chain to the moving pivot instead of sliding the hub.
  const pivot = PIVOT.clone().applyMatrix4(b.chassis).sub(REAR);
  const rest = PIVOT.clone().sub(REAR);
  const span = pivot.length() / rest.length();
  b.stays.makeRotationX(Math.atan2(pivot.z, pivot.y) - Math.atan2(rest.z, rest.y))
    .scale(vec3(1, span, span)).setPosition(REAR)
    .multiply(offset.makeTranslation(0, -REAR.y, -REAR.z));
  // Both ends pivot on their mounting bolts. Align the piston with
  // the sleeve and let the moving triangle set the exposed stroke.
  const upper = UPPER_EYE.clone().applyMatrix4(b.chassis), lower = LOWER_EYE.clone().applyMatrix4(b.stays);
  b.damper.makeRotationX(Math.atan2(upper.z - lower.z, upper.y - lower.y)).setPosition(upper);
  b.piston.copy(b.damper).setPosition(lower);
  b.cranks.copy(b.chassis).multiply(offset.makeTranslation(BB.x, BB.y, BB.z)).multiply(turn.makeRotationX(-crank));

  // Pull the bike up in flight, extend to meet the landing, then absorb
  // the impact as the springs load. Rock over the driving foot and get
  // behind the saddle under brakes.
  const ready = 0.52 * smoothstep(1, 13, speed);
  const air = smoothstep(0, 0.16, height);
  // Lay the frame over as the rear swings out. Keep this in the pose so
  // the rider can bring it back underneath without rolling the horizon.
  const whip = yawSlip * smoothstep(0.06, 0.42, height) * smoothstep(0.8, 0.2, Math.abs(lean));
  lean += whip;
  const compression = smoothstep(0.1, 0.32, fork + shock);
  const absorb = 0.47 * air + 0.56 * compression;
  const crouch = Math.max(tuck, Math.min(1, ready + absorb + 0.48 * Math.abs(dab)));
  // Keep the chest low over the stem through a carve. Let the bike
  // lean under the rider, with hips out and shoulders facing the exit.
  const carve = smoothstep(1.5, 5, speed) * smoothstep(0.12, 0.55, Math.abs(lean)) * (1 - lift) * (1 - walk) * (1 - backing);
  const outside = lean * carve;
  // Shift back over the cranks for a turn, a landing or a dismount.
  const travel = (1 - air) * (1 - walk) * (1 - Math.abs(dab)) * (1 - lift) * (1 - backing)
    * (1 - 0.78 * smoothstep(0.14, 0.75, Math.abs(lean))) * (1 - 0.74 * smoothstep(0.13, 0.55, Math.abs(steer)));
  const up = stand * travel * (1 - compression) * (1 - 0.65 * carve);
  const back = setback * travel;
  // Lower the dropper along the seat tube before the hips pass over it.
  const drop = 0.066 * smoothstep(0, 0.65, Math.max(setback * (1 - lift), backing, carve));
  b.saddle.copy(b.chassis).multiply(offset.makeTranslation(0, -drop, -0.29 * drop));
  // At zero the right pedal is forward and descending. The bike rocks
  // away from that leg as the rider pulls up on the same side of the bar.
  const stroke = Math.cos(crank), drive = up * stroke;
  const rise = stroke * stroke;
  // Weight the front tyre under power, then brace against the bars
  // on foot. Body height and boot placement follow the same cross slope.
  const climb = pedal * (1 - air) * smoothstep(0.04, 0.28, slope);
  const beside = smoothstep(0, 0.65, walk);
  const cross = bank * Math.cos(slope);
  // Walk further behind the bars when the rider's side is lower on
  // the hill. Keep the grips ahead of both shoulders even at full lock.
  const uphill = Math.max(0, slope);
  const behind = 0.08 + 0.12 * uphill - 0.1 * cross - 0.055 * Math.min(0, cross);
  const pace = smoothstep(0, 0.24, Math.max(speed, reverse));
  const gait = walk && { walk, stride, bank: cross, pace, behind };
  const walkingTilt = 0.54 + 0.42 * uphill + (cross < 0 ? 0.25 : 0.18) * cross;
  // Fold at the hips twice per revolution to keep the eyes level.
  let tilt = lerp(0.745 + 0.24 * crouch + 0.15 * climb, 0.785 + 0.106 * rise + 0.04 * climb, up);
  tilt = lerp(tilt, 1.012 + 0.11 * compression + 0.06 * tuck, back);
  tilt = lerp(tilt, Math.max(tilt, 1.012), carve);
  tilt = lerp(tilt, walkingTilt, beside);
  tilt = lerp(tilt, 0.62, lift);
  tilt = lerp(tilt, 0.43, backing);
  // Drop in front of the saddle at a stop. When the bike swings out in
  // flight, counter-rotate the shoulders and keep looking at the landing.
  const stopped = smoothstep(3, 0.4, speed);
  const brace = stopped * Math.abs(dab);
  const push = lerp(0.023 * pedal + 0.032 * climb, 0.13, up) * stroke - 0.112 * lean - 0.052 * outside;
  const hips = vec3(push, 1.055 - 0.07 * crouch, 0.182 + 0.08 * crouch + 0.078 * brake - 0.066 * climb);
  if (up) hips.lerp(vec3(push, 1.115 + 0.068 * rise, 0.076 - 0.014 * rise), up);
  if (back) {
    // Let the rear tyre rise into the space behind the saddle as the
    // shock compresses, taking up the hit with bent knees and elbows.
    hips.y = lerp(hips.y, 0.956 + 0.077 * compression, back);
    hips.z = lerp(hips.z, 0.578 - 0.124 * compression + 0.03 * brake, back);
  }
  hips.y -= 0.03 * carve;
  hips.z -= 0.015 * carve;
  hips.lerp(vec3(0.092 * dab, 0.946, 0.067), brace);
  // Sit back and extend the arms as the front comes up. To scoot,
  // move off the nose of the saddle before lowering the boots.
  if (lift) hips.lerp(vec3(0.015 * pedal * stroke, 1.01, 0.356), lift);
  if (backing) hips.lerp(vec3(0.022 * Math.sin(stride), Math.max(0.835, 0.881 - 0.15 * Math.abs(cross)), 0.044), backing);
  const pull = -0.066 * drive;
  const shoulders = lerp(lerp(-0.3 * steer - 0.018 * lean - 0.057 * outside + pull, 0.58 * yawSlip, air), -0.13 + 0.038 * Math.cos(stride), beside);
  const look = lerp(-0.56 * steer - 0.48 * lean - 0.1 * dab - pull, 0.42 * yawSlip, air);
  const roll = 0.42 * lean + 0.162 * outside - 0.105 * beside + 0.155 * drive - 0.5 * Math.atan(cross) * backing;
  b.torso.makeRotationZ(roll).multiply(turn.makeRotationY(shoulders))
    .multiply(turn.makeRotationX(-tilt))
    .setPosition(hips).premultiply(b.chassis);
  if (walk) {
    const sway = gait.pace * Math.sin(stride);
    const height = 0.89 + 0.43 * cross - 0.15 * Math.abs(cross) + 0.038 * sway * sway;
    hips.setFromMatrixPosition(b.torso).lerp(vec3(-0.43 - 0.019 * sway, height, 0.12 + behind), beside);
    b.torso.setPosition(hips);
  }
  b.helmet.copy(b.torso).multiply(offset.makeTranslation(0, 0.679, -0.092))
    .multiply(turn.makeRotationX(tilt - 0.14 + 0.145 * back - wheelie)).multiply(turn.makeRotationZ(0.33 * lean - 0.22 * drive))
    .multiply(turn.makeRotationY(look));

  for (const d of SIDES) {
    // The shoes follow the cranks but the pedals turn freely on their spindles.
    const spindle = vec3(d * 0.137, 0, -d * CRANK).applyMatrix4(b.cranks);
    const platform = b['pedal' + d];
    const pump = 0.05 * stroke - 0.19 * Math.sin(crank);
    const angle = pitch - 0.7 * wheelie + 0.11 * brake + d * lerp(-0.12 * stroke, pump, up) * (1 - back) - 0.055 * up + 0.165 * back;
    platform.makeRotationX(angle).setPosition(spindle);
    const shoe = b['shoe' + d].copy(platform);
    const hip = vec3(0.098 * d, 0, 0).applyMatrix4(b.torso);
    const step = Math.max(0, d * dab);
    if (step) plant(shoe, hip, d, step, lean - Math.atan(bank), angle, stopped);
    const bend = vec3((0.24 + 0.61 * step + 0.58 * back + 0.235 * carve) * d + 0.1 * lean, 0, -1);
    if (gait) stepOff(shoe, hip, d, angle, bend, gait);
    if (backing) scoot(shoe, hip, d, angle, cross, stride, pace, backing);
    const ankle = vec3(0, 0.102, 0.084).applyMatrix4(shoe);
    limb(b['thigh' + d], b['shin' + d], hip, ankle, 0.44, 0.447, bend);

    const shoulder = vec3(d * 0.183, 0.495, 0).applyMatrix4(b.torso);
    const glove = b['glove' + d].copy(b.bars);
    if (walk && d > 0) glove.multiply(offset.makeTranslation(-0.21 * beside, -0.01 * beside, -0.03 * beside));
    const wrist = vec3(d * GRIP.x, GRIP.y + 0.039, GRIP.z + 0.067).applyMatrix4(glove);
    const elbow = vec3((1.25 - 0.38 * up + 0.34 * back) * d, -0.03, 1 + 0.62 * up + 0.48 * d * drive);
    // The high grip can pass close to the shoulder as the shock loads.
    // Keep the outside elbow wide in the rider's frame throughout.
    if (d * outside < 0) elbow.lerp(vec3(d, -0.25, -0.29).transformDirection(b.torso), carve);
    if (walk) elbow.lerp(vec3(d, -0.75, 0.05).transformDirection(b.torso), beside);
    limb(b['arm' + d], b['sleeve' + d], shoulder, wrist, 0.33, 0.302, elbow);
    b['lever' + d].copy(b.bars).multiply(offset.makeTranslation(0.21 * d, 0.982, -0.419))
      .multiply(turn.makeRotationY(-d * 0.23 * brake)).multiply(offset.makeTranslation(-0.21 * d, -0.982, 0.419));
  }
  return 0.065 * drive - whip;
}

const VERTEX = /* glsl */ `${HEADER}${CAMERA_GLSL}
uniform mat4 modelMatrix, uJoint[JOINTS];
in vec3 position;
in vec4 normal, tint;
in float joint;
out vec3 vNormal, vWorld, vLocal;
out vec4 vTint;
void main() {
  mat4 pose = uJoint[int(joint)];
  vec3 local = (pose * vec4(position, 1.0)).xyz;
  vWorld = (modelMatrix * vec4(local, 1.0)).xyz;
  vLocal = position;
  vNormal = mat3(modelMatrix) * mat3(pose) * normal.xyz;
  vTint = vec4(tint.rgb * tint.rgb * normal.w, tint.a * 255.0);
  gl_Position = uViewProj * vec4(fromCamera(vWorld), 1.0);
}`;

const FRAGMENT = /* glsl */ `${HEADER}${LIGHT_GLSL}${NOISE_GLSL}
#ifdef SHADOWS
${SHADOW_GLSL}
#endif
uniform vec3 uCamera;
uniform float uWet, uFrame, uGroundY;
in vec3 vNormal, vWorld, vLocal;
in vec4 vTint;
out vec4 o;
void main() {
  vec3 n = normalize(vNormal), v = normalize(uCamera - vWorld);
  vec3 base = vTint.rgb;
  float sun = 1.0;
  #ifdef SHADOWS
    sun = ridgeSun(vWorld.xz, max(0.15, vWorld.y - uGroundY)) * cloudSun(vWorld);
    if (sun > 0.001) sun *= nearSun(vWorld, n, distance(uCamera, vWorld), dither(gl_FragCoord.xy, uFrame));
  #endif
  bool rubber = abs(vTint.a - ${MATERIAL.seal}.0) < 0.5;
  bool cloth = abs(vTint.a - ${MATERIAL.cloth}.0) < 0.5;
  bool metal = abs(vTint.a - ${MATERIAL.steel}.0) < 0.5;
  bool glass = abs(vTint.a - ${MATERIAL.glass}.0) < 0.5;
  // Dirt sits on the tread and flecks the jersey. Keep it on the
  // material as each joint moves, fading detail below a pixel.
  if (cloth || rubber) {
    vec2 q = vec2(vLocal.x + vLocal.z * 0.4, vLocal.y + vLocal.z) * 185.0;
    float grain = mix(valueNoise(q), 0.5, smoothstep(0.45, 1.1, length(fwidth(q))));
    base *= (0.87 + 0.26 * grain) * (1.0 - 0.3 * uWet);
    // A dusty band around the knobs fades down the sidewalls. The
    // handlebar grips use the same rubber, well outside the wheel plane.
    float tread = rubber && abs(vLocal.x) < 0.04 ? smoothstep(0.33, 0.365, length(vLocal.yz)) : 0.0;
    float soil = mix(0.065 * smoothstep(0.49, 0.8, grain), 0.3 + 0.5 * grain, tread);
    base = mix(base, mix(vec3(0.212, 0.132, 0.067), vec3(0.059, 0.031, 0.015), uWet), soil);
    if (cloth && vTint.r > 0.38 && vTint.g < 0.04) {
      // Shallow diagonal gathers at the hems of the red kit. Bend them
      // round the chest and leave the fabric taut across the shoulders.
      vec2 panel = vec2(vLocal.x + 0.64 * vLocal.z, vLocal.y);
      float fold = panel.y + 0.38 * abs(panel.x) + 0.06 * valueNoise(panel * 9.0);
      float crease = sin(121.0 * fold) * (1.0 - smoothstep(0.21, 0.46, panel.y));
      base *= 1.0 + 0.095 * crease * (1.0 - smoothstep(0.006, 0.025, fwidth(fold)));
    }
  }
  vec3 sky = skyLight(n);
  vec3 light = uSunLight * (sun * max(0.0, dot(n, uSunDir)) / PI);
  float rim = pow(1.0 - saturate(dot(n, v)), 5.0);
  float gloss = cloth || rubber ? 0.1 : metal || glass ? 0.95 : 0.46;
  float shine = mix(gloss, 1.0, 0.3 * uWet);
  float power = mix(12.0, 104.0, shine);
  float glint = pow(saturate(dot(n, normalize(uSunDir + v))), power) * (power + 2.0) * 0.125;
  vec3 specular = (metal ? base : vec3(glass ? 0.21 : 0.042)) + rim * (cloth ? 0.11 : 0.37);
  vec3 reflection = skyLight(reflect(-v, n)) + glint * light;
  // Tag for temporal reprojection in the bike frame, as for the wing.
  o = vec4(base * (sky + light) + shine * specular * reflection, 2.0);
}`;

export function bicycle(viewer) {
  const m = new Solid(), p = new Place({ coarse: m }, [0, 0, 0], Math.PI);
  const bones = {}, joint = [];
  function part(name, build, arg) {
    const id = Object.keys(bones).length;
    bones[name] = new THREE.Matrix4();
    build(p, arg);
    while (joint.length < m.n) joint.push(id);
  }
  part('front', wheel, false);
  part('rear', wheel, true);
  part('chassis', chassis);
  part('saddle', saddle);
  part('stays', stays);
  part('damper', damper);
  part('piston', piston);
  part('cranks', cranks);
  part('fork', fork);
  part('bars', bars);
  for (const d of SIDES) {
    part('lever' + d, lever, d);
    part('glove' + d, hand, d);
    part('sleeve' + d, sleeve);
  }
  const cockpit = m.index.length;
  for (const d of SIDES) {
    part('arm' + d, arm);
    part('thigh' + d, thigh);
    part('shin' + d, shin);
    part('pedal' + d, pedal);
    part('shoe' + d, shoe);
  }
  part('torso', torso);
  part('helmet', helmet);

  const geometry = new THREE.BufferGeometry();
  const { position, normal, tint, index } = m.arrays();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 4, true));
  geometry.setAttribute('joint', new THREE.BufferAttribute(new Uint8Array(joint), 1));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.boundingSphere = new THREE.Sphere(undefined, 2);
  const transforms = Object.values(bones);
  const shadows = viewer?.near && viewer?.ridges && viewer?.air;
  const material = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    defines: { JOINTS: transforms.length, SHADOWS: Boolean(shadows) },
    uniforms: {
      ...pick('uCamera', 'uViewProj', 'uSunLight', 'uSunDir', 'uSH', 'uWet', 'uFrame'),
      ...viewer?.near?.shared, ...viewer?.ridges?.shared, ...viewer?.air?.shared, uJoint: uniform(transforms), uGroundY: uniform(0),
    },
  });
  const mesh = new THREE.Mesh(settled(geometry), material);
  mesh.userData = { bones, cockpit };
  return mesh;
}

export function placeBicycle(mesh, p, firstPerson = false) {
  mesh.material.uniforms.uGroundY.value = p.y - p.height;
  const { bones, cockpit } = mesh.userData;
  const rock = pose(bones, p);
  if (p.fall) poseFall(bones, p, limb);
  mesh.geometry.setDrawRange(0, firstPerson ? cockpit : Infinity);
  mesh.position.set(p.x, p.y, p.z);
  mesh.rotation.set(p.pitch, -p.heading - (p.yawSlip ?? 0), rock - p.lean, 'YXZ');
  mesh.updateMatrixWorld();
}
