import { THREE, vec3 } from './gpu.js';
import { clamp, lerp, smoothstep } from './maths.js';

const hardware = ['front', 'rear', 'chassis', 'saddle', 'stays', 'damper', 'piston', 'fork', 'bars', 'cranks', 'lever-1', 'lever1', 'pedal-1', 'pedal1'];
const matrix = () => new THREE.Matrix4();

// The wheel is a 34 cm ring with 3 cm of rubber. Its lowest point
// moves inwards as it tips and eventually the bar or pedal takes over.
function support(wheel) {
  const m = wheel.elements;
  return m[13] - 0.34 * Math.hypot(m[5], m[9]) - 0.03;
}

function tipBike(b, plane, side, down, kick, scatter, bounce) {
  const rotation = matrix().makeRotationY(-side * 0.31 * down)
    .multiply(matrix().makeRotationX(-kick))
    .multiply(matrix().makeRotationZ(-side * 1.29 * down));
  for (const id of hardware) b[id].premultiply(rotation);
  let bottom = Math.min(support(b.front), support(b.rear));
  for (const d of [-1, 1]) {
    const grip = vec3(d * 0.39, 1.013, -0.325).applyMatrix4(b.bars);
    const pedal = vec3(d * 0.05, 0, 0).applyMatrix4(b['pedal' + d]);
    bottom = Math.min(bottom, grip.y - 0.02, pedal.y - 0.017);
  }
  // Pitch about the front contact patch. On a low-side the tyres run
  // away sideways under the rider as the frame rolls towards them.
  const pivot = 0.37 * Math.sin(kick) - 0.63 * (1 - Math.cos(kick));
  const settle = plane.clone().multiply(matrix().makeTranslation(-side * scatter, bounce - bottom, pivot));
  for (const id of hardware) b[id].premultiply(settle);
}

// Preserve rigid joints even when a hand or boot reaches for the dirt.
function rotate(joint, target, blend) {
  const axis = i => vec3().setFromMatrixColumn(joint, i).lerp(vec3().setFromMatrixColumn(target, i), blend);
  const x = axis(0).normalize();
  const z = x.clone().cross(axis(1)).normalize();
  joint.makeBasis(x, z.clone().cross(x), z);
}

function reach(joint, socket, root, length, end, attitude, blend) {
  end.sub(root).clampLength(0.05, length - 0.001).add(root);
  rotate(joint, attitude, blend);
  joint.setPosition(end.clone().sub(socket.applyMatrix4(joint)));
  return end;
}

// Use the same clock as the slide. The first half-second is a fall
// under gravity. A harder hit costs time getting back up, not falling.
export function poseFall(b, p, limb) {
  const { elapsed: t, duration, side, power, kind } = p.fall;
  const left = duration - t;
  if (t <= 0 || left <= 0) return;
  // The mesh already follows the longitudinal grade and bike lean.
  // Work across the actual bank when the rider separates from the frame.
  const bank = Math.atan((p.bank ?? 0) * Math.cos(p.pitch));
  const detached = smoothstep(0, 0.2, t) * smoothstep(0, 0.48, left);
  const plane = matrix().makeRotationZ(p.lean - bank);
  const forward = kind === 'impact' ? 1 : kind === 'landing' ? 0.56 : 0;
  const strike = 0.47 + 0.06 * forward;
  const pop = smoothstep(0, 0.16, t) * smoothstep(0.45, 0.2, t);
  const kick = forward * (0.38 + 0.36 * power) * pop;
  const tip = smoothstep(0.03, 0.42, t) * smoothstep(0.24, 0.78, left);
  const scatter = (0.88 + 0.16 * power) * smoothstep(0, 0.39, t) * smoothstep(0.16, 0.75, left);
  const bounce = 0.045 * power * smoothstep(0.42, 0.48, t) * smoothstep(0.56, 0.48, t);
  const align = smoothstep(0, 0.19, t) * smoothstep(0, 0.24, left);
  tipBike(b, matrix().makeRotationZ((p.lean - bank) * align), side, tip, kick, scatter, bounce);

  // Throw the hips clear of the saddle. The hands reach out first,
  // then the elbows fold and the shoulder and hip settle onto the dirt.
  const drop = smoothstep(0.04, strike, t);
  const rise = smoothstep(0.87, 0.38, left);
  const retrieve = smoothstep(0.97, 0.73, left) * smoothstep(0.32, 0.62, left);
  const prone = drop * (1 - rise);
  const chest = smoothstep(strike, strike + 0.12, t) * smoothstep(strike + 0.32, strike + 0.12, t);
  const over = forward * pop;
  const tilt = 0.78 + 0.54 * prone + 0.66 * over - 0.08 * chest + 0.17 * retrieve;
  const hips = vec3(
    side * (0.68 + 0.08 * power) * smoothstep(0, strike, t),
    1.035 - 0.85 * drop + 0.2 * over + 0.68 * rise + 0.035 * chest + 0.05 * retrieve,
    0.16 - 0.32 * drop - 0.55 * over + 0.19 * rise,
  ).applyMatrix4(plane);
  hips.lerp(vec3().setFromMatrixPosition(b.torso), 1 - detached);
  const attitude = plane.clone().multiply(matrix().makeRotationY(side * 0.52 * retrieve))
    .multiply(matrix().makeRotationZ(-side * 0.16 * prone))
    .multiply(matrix().makeRotationX(-tilt));
  rotate(b.torso, attitude, detached);
  b.torso.setPosition(hips);
  const local = b.torso.clone().invert();
  const neck = vec3(0, 0.679, -0.092).applyMatrix4(b.torso);
  rotate(b.helmet, attitude.multiply(matrix().makeRotationX(tilt - 0.14 - 0.36 * prone - 0.68 * over)), detached);
  b.helmet.setPosition(neck);

  for (const d of [-1, 1]) {
    const inside = d === side;
    const shoulder = vec3(0.183 * d, 0.495, 0).applyMatrix4(b.torso);
    const catchHand = smoothstep(0.09, inside ? 0.38 : 0.43, t);
    // Reach across to the nearest grip to pull the bike upright. Slide
    // that hand back across the bar as the near hand takes its place.
    const pickup = inside ? smoothstep(0.59, 0.38, left) : smoothstep(0.94, 0.72, left);
    const across = inside ? 1 : smoothstep(0.51, 0.18, left);
    const grip = vec3(lerp(side, d, across) * 0.325, 1.052, -0.267).applyMatrix4(b.bars);
    const hand = vec3(side * 0.72 + d * 0.39, 1 - 0.928 * catchHand + 0.81 * rise, -0.91 - 0.32 * over + 0.53 * rise);
    hand.applyMatrix4(plane).lerp(grip, pickup);
    // A planted hand has to release as the chest turns towards the
    // bike. Keep the wrist in front and the upper arm on its own side.
    const glove = b['glove' + d], palm = vec3(0.325 * d, 1.052, -0.267);
    const target = palm.clone().applyMatrix4(glove).lerp(hand, detached).applyMatrix4(local);
    target.x = d * clamp(d * target.x, 0.16, 0.49);
    target.z = Math.min(-0.18, target.z);
    const wrist = reach(glove, palm, shoulder, 0.632, target.applyMatrix4(b.torso), plane, detached);
    const elbow = vec3(1.25 * d, -0.03, 1).lerp(vec3(d, -0.85, -0.05).transformDirection(b.torso), detached);
    limb(b['arm' + d], b['sleeve' + d], shoulder, wrist, 0.33, 0.302, elbow);

    // Tuck one knee underneath, stand on the near foot and sweep the
    // far boot up over the back wheel while picking the bike up.
    const hip = vec3(0.098 * d, 0, 0).applyMatrix4(b.torso);
    const swing = inside ? 0 : smoothstep(0.64, 0.39, left) * smoothstep(0.14, 0.31, left);
    const fling = inside ? 0 : smoothstep(0.01, 0.12, t) * smoothstep(0.4, 0.16, t);
    const acrossSeat = inside ? 0 : smoothstep(0.43, 0.26, left);
    const boot = vec3(
      side * (0.68 - 0.18 * rise - 0.48 * fling - 0.4 * swing - 0.42 * acrossSeat) + d * 0.2,
      0.112 + 0.3 * (1 - drop) + 0.42 * over + 1.03 * swing + 0.68 * fling,
      0.52 + 0.072 * d * side - (inside ? 0.6 : 0.34) * rise + 0.51 * swing + 0.12 * fling,
    );
    const shoe = b['shoe' + d], heel = vec3(0, 0.102, 0.084);
    const ankle = reach(shoe, heel, hip, 0.887, heel.clone().applyMatrix4(shoe).lerp(boot.applyMatrix4(plane), detached),
      plane.clone().multiply(matrix().makeRotationY(-d * 0.38)), detached);
    const knee = vec3(d * lerp(0.24, 1.15, detached), 0.16 * prone, -1).transformDirection(plane);
    limb(b['thigh' + d], b['shin' + d], hip, ankle, 0.44, 0.447, knee);
  }
}
