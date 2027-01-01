import assert from 'node:assert/strict';
import test from 'node:test';
import { bicycle, placeBicycle } from '../../internal/valley/web/js/bicycle.js';
import { vec3 } from '../../internal/valley/web/js/gpu.js';
import { MATERIAL } from '../../internal/valley/web/js/solid.js';

const rest = { x: -1261, y: 640, z: -2420, heading: 0, pitch: 0, lean: 0, fork: 0.04, shock: 0.04 };

// Inspect the vertices the chosen camera will actually see, including their joint motion.
function visit(mesh, check) {
  const { attributes: { position, joint }, index, drawRange } = mesh.geometry;
  const { uJoint } = mesh.material.uniforms;
  const point = vec3();
  for (const i of index.array.subarray(drawRange.start, drawRange.start + drawRange.count)) {
    point.fromBufferAttribute(position, i).applyMatrix4(uJoint.value[joint.getX(i)]);
    assert.ok(Number.isFinite(point.lengthSq()));
    check(point);
  }
}

test('suspension travel moves the frame but both 29-inch tyres keep contact 1.26 metres apart', () => {
  const mesh = bicycle();
  const heights = [];
  for (const [fork, shock] of [[0, 0], [0.16, 0], [0, 0.16], [0.16, 0.16]]) {
    placeBicycle(mesh, { ...rest, fork, shock, wheel: 1.04 });
    const ground = [1, 1];
    let top = 0;
    visit(mesh, ({ y, z }) => {
      const end = Number(z > 0);
      ground[end] = Math.min(ground[end], y);
      if (y < 0.003) assert.ok(Math.abs(Math.abs(z) - 0.63) < 0.06);
      top = Math.max(top, y);
    });
    for (const height of ground) assert.ok(Math.abs(height) < 0.003);
    heights.push(top);
  }
  assert.ok(heights[0] > heights[3] + 0.12);
});

test('the front axle heads down the fall line and the bike banks about the tyre contact chord', () => {
  const mesh = bicycle();
  placeBicycle(mesh, { ...rest, heading: Math.PI / 2, pitch: -0.21, lean: 0.54 });
  const at = (x, y, z) => vec3(x, y, z).applyMatrix4(mesh.matrixWorld);
  assert.deepEqual(at(0, 0, 0).toArray(), [rest.x, rest.y, rest.z]);
  const front = at(0, 0, -0.63);
  assert.ok(front.x > rest.x + 0.6 && front.y < rest.y - 0.1 && Math.abs(front.z - rest.z) < 1e-6);
  assert.ok(at(0, 1, 0).z > rest.z + 0.5);
});

test('helmet view hides the torso and head, keeps both hands on the bars and restores the rider in chase', () => {
  const mesh = bicycle();
  for (const firstPerson of [false, true, false]) {
    placeBicycle(mesh, { ...rest, steer: 0.24, tuck: 0.2 }, firstPerson);
    let top = 0;
    const hands = [0, 0];
    visit(mesh, ({ x, y, z }) => {
      top = Math.max(y, top);
      if (Math.abs(x) > 0.29 && z < -0.16 && y > 0.95) hands[Number(x > 0)]++;
    });
    assert.ok(hands.every(count => count > 0));
    assert.ok(firstPerson ? top < 1.36 : top > 1.53 && top < 1.9);
  }
});

test('both gloves follow the grips through steering and suspension travel until the rider releases them', () => {
  const mesh = bicycle();
  const { bones } = mesh.userData;
  for (const steer of [-0.43, 0.43]) {
    placeBicycle(mesh, { ...rest, steer, fork: 0.12 });
    for (const d of [-1, 1]) {
      const glove = bones['glove' + d];
      assert.ok(glove && glove !== bones.bars && glove.equals(bones.bars));
      const wrist = vec3(0.325 * d, 1.052, -0.267).applyMatrix4(glove);
      assert.ok(vec3(0, -0.302, 0).applyMatrix4(bones['sleeve' + d]).distanceTo(wrist) < 1e-6);
    }
  }
});

test('the trail kit keeps a clean back profile and a vented open helmet with a projecting peak in a single draw', () => {
  const mesh = bicycle();
  const { position, joint, tint } = mesh.geometry.attributes;
  const names = Object.keys(mesh.userData.bones);
  let back = 0, peak = 0, chin = 0;
  let white = 0, vents = 0, glasses = 0;
  for (let i = 0; i < position.count; i++) {
    const part = names[joint.getX(i)];
    const y = position.getY(i), z = position.getZ(i);
    if (part === 'torso') back = Math.max(back, z);
    if (part !== 'helmet') continue;
    if (y > 0.065) peak = Math.max(peak, -z);
    if (y < -0.09) chin = Math.max(chin, -z);
    if (y > 0.08 && z > 0) {
      if (tint.getZ(i) > 0.8) white++;
      if (tint.getX(i) < 0.2) vents++;
    }
    if (z < -0.1 && Math.round(tint.getW(i) * 255) === MATERIAL.glass && tint.getX(i) > 2 * tint.getZ(i)) glasses++;
  }
  assert.ok(back < 0.16, 'no protruding backpack');
  assert.ok(peak > 0.2 && chin > 0.08 && chin < 0.145, 'a short visor over an exposed chin');
  assert.ok(white > 30 && vents > 10, 'the white crown and dark vents show in chase');
  assert.ok(glasses > 15, 'amber lenses in front of the face');
  assert.equal(mesh.geometry.groups.length, 0);
  assert.ok(mesh.geometry.index.count / 3 < 25000);
});

test('short red sleeves and shorts leave the rider’s forearms and calves bare above the gloves and socks', () => {
  const mesh = bicycle();
  const { position, joint, tint } = mesh.geometry.attributes;
  const names = Object.keys(mesh.userData.bones);
  const red = (r, g, b) => r > 0.72 && g < 0.29 && b < 0.29;
  const skin = (r, g, b) => r > 0.52 && r > g && g > 0.28 && g > b;
  const black = (r, g, b) => Math.max(r, g, b) < 0.3;
  const light = (r, g, b) => Math.min(r, g, b) > 0.52;
  const check = (part, low, high, colour) => {
    for (let i = 0; i < position.count; i++) {
      if (names[joint.getX(i)] !== part || position.getY(i) < low || position.getY(i) > high) continue;
      if (colour(tint.getX(i), tint.getY(i), tint.getZ(i))) return;
    }
    assert.fail(`missing ${colour.name} on ${part} between ${low} and ${high} m`);
  };
  check('torso', 0.2, 0.4, red);
  for (const d of [-1, 1]) {
    check('arm' + d, -0.26, -0.08, red);
    check('sleeve' + d, -0.23, -0.09, skin);
    check('glove' + d, 1, 1.12, light);
    check('thigh' + d, -0.36, -0.18, red);
    check('shin' + d, -0.12, 0, black);
    check('shin' + d, -0.26, -0.17, skin);
    check('shin' + d, -0.44, -0.29, black);
    check('shoe' + d, 0.03, 0.12, light);
  }
});

test('a continuous shorts panel spans the hips below the jersey, in the same fabric as the legs', () => {
  const mesh = bicycle();
  const { position, joint, tint } = mesh.geometry.attributes;
  const names = Object.keys(mesh.userData.bones);
  const widths = new Map();
  let shorts;
  for (let i = 0; i < position.count; i++) {
    const bone = names[joint.getX(i)], y = position.getY(i);
    if (bone === 'thigh1' && y < -0.14 && y > -0.26) shorts = tint.getX(i);
    // Ignore the cap and the sides. The back of the shorts must reach
    // both thigh pivots even with the two legs turning independently.
    if (bone !== 'torso' || y >= 0 || position.getZ(i) < 0.06) continue;
    if (!widths.has(y)) widths.set(y, []);
    widths.get(y).push([position.getX(i), tint.getX(i)]);
  }
  const joined = [...widths].filter(([, row]) => [-1, 0, 1].every(side =>
    row.some(([x, red]) => Math.abs(x - side * 0.098) < 0.024 && red === shorts)));
  assert.ok(joined.length >= 2 && joined.some(([y]) => y < -0.095), 'full-width seat down to the legs');
});

test('the frame points into the corner while the rear wheel steps out across the direction of travel', () => {
  const mesh = bicycle();
  for (const yawSlip of [-0.19, 0.19]) {
    const heading = 0.72;
    placeBicycle(mesh, { ...rest, heading, yawSlip });
    const forward = vec3(0, 0, -1).transformDirection(mesh.matrixWorld);
    assert.ok(Math.abs(Math.atan2(forward.x, -forward.z) - (heading + yawSlip)) < 1e-7);
  }
});

test('a locked rear wheel can hold the same spoke angle while the front wheel rolls', () => {
  const mesh = bicycle();
  const { front, rear } = mesh.userData.bones;
  const rim = matrix => vec3(0, 0.35, 0).applyMatrix4(matrix);
  placeBicycle(mesh, { ...rest, wheel: 0.46 });
  const back = rim(rear), nose = rim(front);
  placeBicycle(mesh, { ...rest, wheel: 1.63, rearWheel: 0.46 });
  assert.ok(rim(rear).distanceTo(back) < 1e-6);
  assert.ok(rim(front).distanceTo(nose) > 0.3);
});

test('a wheelie pivots at the rear hub while the rider keeps pedalling and looking down the track', () => {
  const mesh = bicycle(), b = mesh.userData.bones;
  const at = name => vec3().applyMatrix4(b[name]);
  for (const wheelie of [0.13, 0.35, 0.6]) {
    for (let i = 0; i <= 24; i++) {
      const crank = i * Math.PI / 12;
      placeBicycle(mesh, {
        ...rest, speed: 6, pedal: 1, wheelie, crank, pitch: -0.1, steer: 0.14 * Math.sin(crank),
        fork: 0, shock: 0.09 + 0.04 * Math.cos(crank),
      });
      assertReach(b);
      assert.ok(at('rear').distanceTo(vec3(0, 0.37, 0.63)) < 1e-6);
      assert.ok(Math.abs(at('front').y - 0.37 - 1.26 * Math.sin(wheelie)) < 1e-6);
      assert.ok(Math.abs(at('front').distanceTo(at('rear')) - 1.26) < 1e-6);
      const gaze = vec3(0, 0, -1).transformDirection(b.helmet);
      assert.ok(Math.abs(gaze.y) < 0.2, 'eyes follow the track as the frame rises');
      if (wheelie > 0.3) assert.ok(at('torso').z > 0.51, 'move the hips towards the rear hub');
      for (const d of [-1, 1]) {
        assert.ok(at('shoe' + d).distanceTo(at('pedal' + d)) < 1e-6);
        assert.ok(b['glove' + d].equals(b.bars));
        const wrist = vec3(0.325 * d, 1.052, -0.267).applyMatrix4(b.bars);
        if (wheelie > 0.3) assert.ok(at('arm' + d).distanceTo(wrist) > 0.43, 'extend the arms');
      }
    }
  }
});

test('backing out alternates planted boots outside the spinning pedals and pushes the bike backwards', () => {
  const mesh = bicycle(), b = mesh.userData.bones;
  for (const side of [-1, 1]) for (const bank of [-0.25, 0, 0.25]) {
    let anchor;
    for (let i = 0; i <= 20; i++) {
      const stride = Math.PI * ((side < 0 ? 0 : 1) + i / 20);
      placeBicycle(mesh, { ...rest, bank, backing: 1, reverse: 0.8, stride, crank: -stride, steer: side * 0.45, fork: 0.022, shock: 0.022 });
      assertReach(b);
      const sole = d => vec3(0, 0.008, 0.08).applyMatrix4(b['shoe' + d]);
      const foot = sole(side);
      assert.ok(foot.x * side > 0.25 && Math.abs(foot.y + foot.x * bank) < 0.02);
      anchor ??= foot.z;
      assert.ok(Math.abs(foot.z - anchor + 0.52 * i / 20) < 0.005, 'planted foot moves forward as the bike rolls back');
      if (i === 10) assert.ok(sole(-side).y + sole(-side).x * bank > 0.07);
    }
  }
});

test('walking the bike back up a slope lifts the trailing boot between steps', () => {
  const mesh = bicycle(), b = mesh.userData.bones;
  for (const stride of [0.55 * Math.PI, 1.55 * Math.PI]) {
    placeBicycle(mesh, { ...rest, walk: 1, pitch: -0.24, reverse: 0.7, stride });
    const lifted = vec3().applyMatrix4(b[stride < Math.PI ? 'shoe1' : 'shoe-1']);
    assert.ok(lifted.y > 0.10);
    assertReach(b);
  }
});

test('a whip banks the bike beneath the rider, then levels both wheels for touchdown', () => {
  const mesh = bicycle(), { bones } = mesh.userData;
  for (const side of [-1, 1]) {
    for (const height of [0, 0.6]) {
      placeBicycle(mesh, { ...rest, height, speed: 13, yawSlip: 0.31 * side });
      const bank = -side * mesh.rotation.z;
      const gaze = vec3(0, 0, -1).transformDirection(bones.helmet).transformDirection(mesh.matrixWorld);
      assert.ok(height ? bank > 0.25 && bank < 0.45 : bank === 0);
      if (height) assert.ok(Math.abs(gaze.x) < 0.1);
      assertReach(bones);
    }
  }
});

test('the rider sights the landing while the bike whips sideways in flight', () => {
  const mesh = bicycle();
  const { helmet, torso } = mesh.userData.bones;
  for (const side of [-1, 1]) {
    placeBicycle(mesh, { ...rest, speed: 12, height: 0.44, lean: 0.38 * side, steer: 0.1 * side, yawSlip: side * 0.32 });
    const gaze = vec3(0, 0, -1).transformDirection(helmet).transformDirection(mesh.matrixWorld);
    const shoulders = vec3(1, 0, 0).transformDirection(torso).transformDirection(mesh.matrixWorld);
    assert.ok(Math.abs(gaze.x) < 0.1, 'helmet tracks the landing');
    assert.ok(shoulders.z * side > 0 && shoulders.z * side < 0.2, 'shoulders wind against the bike');
  }
});

test('the rider gets low over the cranks at speed, elbows wide, and looks through the turn', () => {
  const mesh = bicycle();
  const { bones } = mesh.userData;
  const point = name => vec3().applyMatrix4(bones[name]);
  placeBicycle(mesh, rest);
  const standing = point('helmet');
  placeBicycle(mesh, { ...rest, speed: 13 });
  assert.ok(standing.y - point('helmet').y > 0.06);
  for (const side of [-1, 1]) assert.ok(point('sleeve' + side).x * side > 0.37, 'elbows clear the grips');
  const hips = point('torso');
  placeBicycle(mesh, { ...rest, speed: 13, brake: 1 });
  assert.ok(point('torso').z > hips.z + 0.04);
  for (const side of [-1, 1]) {
    placeBicycle(mesh, { ...rest, speed: 9, lean: side * 0.58, steer: side * 0.11 });
    const gaze = vec3(0, 0, -1).transformDirection(bones.helmet);
    assert.ok(gaze.x * side > 0.24, 'lead the corner');
    assert.ok(point('torso').x * side < -0.045, 'weight over the outside pedal');
    assert.ok(point('helmet').x * side < -0.13, 'the bike leans further than the rider');
  }
});

test('a foot-out turn clears the pedal, skims the trail and never stretches a leg or lets go of the bars', () => {
  const mesh = bicycle();
  const { bones } = mesh.userData;
  for (const side of [-1, 1]) {
    for (const crank of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
      for (let i = 0; i <= 10; i++) {
        const amount = i / 10;
        const dab = side * amount;
        placeBicycle(mesh, { ...rest, speed: 5, dab, crank, steer: side * 0.32, lean: side * 0.52, brake: 0.55 });
        for (const d of [-1, 1]) {
          const at = (name, x = 0, y = 0, z = 0) => vec3(x, y, z).applyMatrix4(bones[name + d]);
          const spindle = vec3(0.137 * d, 0, -0.165 * d).applyMatrix4(bones.cranks);
          const wrist = vec3(0.325 * d, 1.052, -0.267).applyMatrix4(bones.bars);
          assert.ok(at('arm', 0, -0.33).distanceTo(at('sleeve')) < 1e-6);
          assert.ok(at('sleeve', 0, -0.302).distanceTo(wrist) < 1e-6);
          assert.ok(at('thigh', 0, -0.44).distanceTo(at('shin')) < 1e-6);
          assert.ok(at('shin', 0, -0.447).distanceTo(at('shoe', 0, 0.102, 0.084)) < 1e-6);
          if (d !== side || !amount) assert.ok(at('shoe').distanceTo(spindle) < 1e-6);
          else if (amount === 1) {
            const sole = at('shoe').applyMatrix4(mesh.matrixWorld);
            assert.ok((sole.x - rest.x) * d > 0.45 && sole.z < rest.z, 'step out and forward');
            assert.ok(sole.y > rest.y && sole.y < rest.y + 0.09, 'clear the dirt');
            assert.ok(at('pedal').distanceTo(spindle) < 1e-6, 'the empty pedal stays on its spindle');
          }
        }
      }
    }
  }
});

test('a planted boot follows the tilt of a berm and can brace from a standstill', () => {
  const mesh = bicycle();
  const { bones } = mesh.userData;
  for (const side of [-1, 1]) {
    for (const [speed, roll, bank] of [[0, 0, 0], [7, 0.74, 0.34], [9, 0.92, 0.57]]) {
      const lean = side * roll;
      placeBicycle(mesh, { ...rest, dab: side, speed, lean, bank: side * bank, steer: 0.55 * side });
      const shoe = bones['shoe' + side];
      const ground = (x, z) => vec3(x, 0.008, z).applyMatrix4(shoe).applyMatrix4(mesh.matrixWorld).sub(rest);
      const heel = ground(0, 0.17);
      const above = p => p.y + p.x * side * bank;
      assert.ok(above(heel) >= 0 && above(heel) < 0.12, 'heel is low enough to brace');
      assert.ok(Math.abs(above(ground(0.05, 0)) - above(ground(-0.05, 0))) < 0.005, 'tread parallel to the berm');
      const ankle = vec3(0, 0.102, 0.084).applyMatrix4(shoe);
      assert.ok(ankle.distanceTo(vec3(0, -0.447, 0).applyMatrix4(bones['shin' + side])) < 1e-6);
    }
  }
});

test('even from the top of a pedal stroke the boot lifts over the pins before it drops', () => {
  const mesh = bicycle();
  const { shoe1, pedal1 } = mesh.userData.bones;
  for (const dab of [0.04, 0.1, 0.16, 0.2]) {
    placeBicycle(mesh, { ...rest, crank: -Math.PI / 2, dab });
    const sole = vec3(0, 0.008, 0).applyMatrix4(shoe1).applyMatrix4(pedal1.clone().invert());
    assert.ok(sole.y > 0.012, 'clear the top of the platform before lowering the foot');
  }
});

test('at a standstill the rider slides forward off the saddle to get the inside heel down', () => {
  const mesh = bicycle();
  const { bones } = mesh.userData;
  for (const side of [-1, 1]) {
    for (const bank of [0, 0.4]) {
      placeBicycle(mesh, { ...rest, dab: side, steer: 0.6 * side, bank: side * bank });
      const heel = vec3(0, 0.008, 0.17).applyMatrix4(bones['shoe' + side]);
      assert.ok(heel.x * side > 0.18, 'the foot stays on its own side of the frame');
      assert.ok(heel.y + heel.x * bank * side < (bank ? 0.13 : 0.025));
      assert.ok(vec3().applyMatrix4(bones.torso).z < 0.1);
    }
  }
});

test('knees stay joined to the shins and elbows to wrists through pedalling, leaning and tucking', () => {
  const mesh = bicycle();
  for (let i = 0; i <= 36; i++) {
    const crank = i * Math.PI / 18;
    for (const tuck of [0, 1]) {
      placeBicycle(mesh, { ...rest, crank, tuck, lean: 0.7 * Math.sin(crank), steer: 0.45 * Math.cos(crank), brake: tuck });
      const { bones } = mesh.userData;
      const at = (name, side, y = 0) => vec3(0, y, 0).applyMatrix4(bones[name + side]);
      for (const side of [-1, 1]) {
        for (const [upper, lower, length] of [['thigh', 'shin', 0.44], ['arm', 'sleeve', 0.33]]) {
          const end = at(upper, side, -length);
          assert.ok(Math.abs(at(upper, side).distanceTo(end) - length) < 1e-6);
          assert.ok(end.distanceTo(at(lower, side)) < 1e-6);
        }
        const ankle = vec3(0, 0.102, 0.084).applyMatrix4(bones['shoe' + side]);
        assert.ok(ankle.distanceTo(at('shin', side, -0.447)) < 1e-6);
        const wrist = vec3(0.325 * side, 1.052, -0.267).applyMatrix4(bones.bars);
        assert.ok(wrist.distanceTo(at('sleeve', side, -0.302)) < 1e-6);
        const pedal = vec3(0.137 * side, 0, -0.165 * side).applyMatrix4(bones.cranks);
        assert.ok(pedal.distanceTo(at('shoe', side)) < 1e-6);
      }
    }
  }
});

test('the saddle stays under the rider through a full tuck', () => {
  const mesh = bicycle();
  for (const tuck of [0, 0.5, 1]) {
    placeBicycle(mesh, { ...rest, tuck });
    const { torso, chassis } = mesh.userData.bones;
    const hip = vec3().applyMatrix4(torso).applyMatrix4(chassis.clone().invert());
    // A flat 0.88 m seat needs room for the padded shorts below the hip joint.
    assert.ok(hip.y >= 0.98);
  }
});

test('the rear triangle meets both the hub and the frame at full suspension travel', () => {
  const mesh = bicycle();
  for (const fork of [0, 0.16]) {
    for (const shock of [0, 0.16]) {
      placeBicycle(mesh, { ...rest, fork, shock });
      const { chassis, stays, rear } = mesh.userData.bones;
      const pivot = vec3(0, 0.426, 0.214);
      const hub = vec3(0, 0.37, 0.63);
      assert.ok(pivot.clone().applyMatrix4(chassis).distanceTo(pivot.applyMatrix4(stays)) < 0.001);
      assert.ok(hub.applyMatrix4(stays).distanceTo(vec3().applyMatrix4(rear)) < 0.001);
    }
  }
});

test('rear shock telescopes between the frame and the moving stays, even on one wheel and in a fall', () => {
  const mesh = bicycle(), b = mesh.userData.bones;
  const at = (joint, y = 0, z = 0) => vec3(0, y, z).applyMatrix4(joint);
  for (const fork of [0, 0.04, 0.16]) {
    let first, last;
    for (let i = 0; i <= 8; i++) {
      const shock = 0.02 * i;
      for (const mode of [{}, { wheelie: 0.54 }, { fall: { kind: 'washout', elapsed: 0.58, duration: 2, power: 0.8, side: 1 } }]) {
        placeBicycle(mesh, { ...rest, fork, shock, ...mode });
        assert.ok(b.piston && b.damper, 'both halves articulate');
        const eye = at(b.chassis, 0.743, 0.04), base = at(b.stays, 0.58, 0.26);
        assert.ok(eye.distanceTo(at(b.damper)) < 1e-6 && base.distanceTo(at(b.piston)) < 1e-6);
        const length = eye.distanceTo(base);
        assert.ok(length > 0.2 && length < 0.32, 'the shaft stays inside the sleeve');
        assert.ok(at(b.piston, length).distanceTo(eye) < 1e-6 && at(b.damper, -length).distanceTo(base) < 1e-6);
        if (mode.wheelie || mode.fall) assert.ok(Math.abs(length - last) < 1e-6);
        else {
          if (last) assert.ok(length < last);
          first ??= length;
          last = length;
        }
      }
    }
    assert.ok(first - last > 0.045, 'the piston visibly retracts at full travel');
  }
});

test('the rider drops the chest and raises the outside elbow with the bike leaned into a carve', () => {
  const mesh = bicycle(), b = mesh.userData.bones;
  const at = name => vec3().applyMatrix4(b[name]);
  const world = name => at(name).applyMatrix4(mesh.matrixWorld).sub(rest);
  const roll = name => vec3(1, 0, 0).transformDirection(b[name]).transformDirection(mesh.matrixWorld).y;
  placeBicycle(mesh, { ...rest, speed: 9 });
  const head = at('helmet');
  for (const d of [-1, 1]) {
    const turn = { ...rest, speed: 9, lean: d * 0.58, steer: d * 0.11 };
    placeBicycle(mesh, turn);
    assert.ok(at('helmet').y < head.y - 0.095 && at('helmet').z < head.z - 0.04, 'look forward from a lower stance');
    assert.ok(world('sleeve' + -d).y > world('arm' + -d).y - 0.025, 'outside elbow up');
    assert.ok(Math.abs(roll('torso')) < 0.27 && Math.abs(roll('helmet')) < 0.08, 'tip the bike under the rider');
    assert.ok(d * at('shin' + d).x > 0.19, 'open the inside knee');
    for (let i = 0; i <= 24; i++) {
      placeBicycle(mesh, { ...turn, crank: i * Math.PI / 12, pedal: 1, fork: 0.09, shock: 0.06 });
      assertReach(b);
    }
  }
});

test('pedalling through a compressed berm keeps the bent outside arm clear of the torso', () => {
  const mesh = bicycle(), b = mesh.userData.bones;
  for (const d of [-1, 1]) {
    let prev;
    for (let i = 0; i <= 48; i++) {
      placeBicycle(mesh, {
        ...rest, speed: 9, pitch: 0.12, lean: 0.95 * d, steer: 0.22 * d, pedal: 1, stand: 1,
        crank: Math.PI * i / 24, fork: 0.04, shock: 0.16,
      });
      const elbow = vec3().applyMatrix4(b['sleeve' + -d]).applyMatrix4(b.torso.clone().invert());
      assert.ok(elbow.x * d < -0.18 && elbow.z < 0.12);
      if (prev) assert.ok(prev.distanceTo(elbow) < 0.05);
      assertReach(b);
      prev = elbow;
    }
  }
});

test('the rider absorbs a landing without a pose change on the instant the tyres touch', () => {
  const mesh = bicycle();
  function height(pose) {
    placeBicycle(mesh, { ...rest, ...pose });
    const { helmet, chassis } = mesh.userData.bones;
    return vec3().applyMatrix4(helmet).applyMatrix4(chassis.clone().invert()).y;
  }
  const upright = height({});
  assert.ok(Math.abs(upright - height({ airborne: true, height: 0.001 })) < 0.001);
  assert.ok(height({ airborne: true, height: 0.3 }) < upright - 0.04);
  assert.ok(height({ fork: 0.16, shock: 0.16 }) < upright - 0.06);
});

test('the rider shifts weight forward to climb, then steps off over the back of the saddle', () => {
  const mesh = bicycle();
  const { bones } = mesh.userData;
  const point = name => vec3().applyMatrix4(bones[name]);
  const riding = { ...rest, speed: 2, pedal: 1 };
  placeBicycle(mesh, riding);
  const head = point('helmet'), hips = point('torso');
  placeBicycle(mesh, { ...riding, pitch: 0.31 });
  assert.ok(point('helmet').z < head.z - 0.08 && point('torso').z < hips.z - 0.04);
  for (const crank of [0, 1.57, 3.14, 4.71]) {
    let over = false, knee;
    for (let i = 0; i <= 60; i++) {
      placeBicycle(mesh, { ...rest, pitch: 0.48, walk: i / 60, crank });
      const foot = point('shoe1');
      const next = point('shin1');
      if (knee) assert.ok(next.distanceTo(knee) < 0.095, 'no knee flip as the boot comes down');
      knee = next;
      if (Math.abs(foot.x) < 0.08) {
        over = true;
        assert.ok(foot.z > 0.45 && foot.y > 0.88, 'trailing heel swings clear of the saddle');
        assert.ok(point('shoe-1').y < 0.05, 'other foot supports the rider');
      }
      assertReach(bones);
    }
    assert.ok(over && point('torso').x < -0.36 && point('shoe1').x < -0.26);
  }
});

function assertReach(bones) {
  for (const d of [-1, 1]) {
    const at = (name, x = 0, y = 0, z = 0) => vec3(x, y, z).applyMatrix4(bones[name + d]);
    assert.ok(at('arm', 0, -0.33).distanceTo(at('sleeve')) < 1e-6);
    assert.ok(at('sleeve', 0, -0.302).distanceTo(at('glove', 0.325 * d, 1.052, -0.267)) < 1e-6);
    assert.ok(at('thigh', 0, -0.44).distanceTo(at('shin')) < 1e-6);
    assert.ok(at('shin', 0, -0.447).distanceTo(at('shoe', 0, 0.102, 0.084)) < 1e-6);
  }
}

test('the pushing gait plants alternating boots on the hillside without skating or stretching', () => {
  const mesh = bicycle();
  const { bones } = mesh.userData;
  for (const [pitch, bank] of [[0.56, 0.4], [0.56, 0], [0.56, -0.4], [0.05, -0.8], [-0.35, 0.8]]) {
    for (let half = 0; half < 2; half++) {
      let anchor;
      for (let i = 0; i <= 20; i++) {
        const stride = Math.PI * (half + i / 20);
        placeBicycle(mesh, { ...rest, pitch, bank, walk: 1, speed: 0.54, steer: 0.33 * Math.cos(stride), stride });
        assertReach(bones);
        const sole = side => vec3(0, 0.008, 0.08).applyMatrix4(bones['shoe' + side]);
        const above = foot => foot.y + bank * foot.x * Math.cos(pitch);
        const planted = sole(half ? 1 : -1);
        assert.ok(planted.x < -0.25 && Math.abs(above(planted)) < 0.02);
        anchor ??= planted.z;
        assert.ok(Math.abs(planted.z - anchor - 0.52 * i / 20) < 0.005);
        if (i === 10) assert.ok(above(sole(half ? -1 : 1)) > 0.09);
      }
    }
  }
});

test('both arms stay in front of the body while pushing across a slope and getting on or off', () => {
  const mesh = bicycle(), b = mesh.userData.bones;
  for (const bank of [-0.8, -0.4, 0, 0.4, 0.8]) for (const turn of [-1, 0, 1]) {
    const last = {};
    for (let i = 0; i <= 180; i++) {
      const walk = Math.min(i / 72, 1), stride = Math.max(0, i - 72) * Math.PI / 54;
      placeBicycle(mesh, { ...rest, bank, pitch: 0.36, walk, stride, steer: turn * 0.33, speed: 0.72 });
      assertReach(b);
      const local = b.torso.clone().invert();
      for (const d of [-1, 1]) {
        const elbow = vec3().applyMatrix4(b['sleeve' + d]).applyMatrix4(local);
        const wrist = vec3(0.325 * d, 1.052, -0.267).applyMatrix4(b['glove' + d]).applyMatrix4(local);
        assert.ok(elbow.z < 0.12 && d * elbow.x > 0.1 && wrist.z < -0.10, `bank ${bank}, turn ${turn}, walk ${walk}, side ${d}`);
        if (last[d]) assert.ok(elbow.distanceTo(last[d]) < 0.055, 'elbow stays on the same side of the arm');
        last[d] = elbow;
      }
    }
  }
});

test('stopping midway through a step puts both boots down before remounting', () => {
  const mesh = bicycle();
  const { bones } = mesh.userData;
  for (const stride of [Math.PI * 0.75, Math.PI * 1.75]) {
    const p = { ...rest, pitch: 0.39, walk: 1, speed: 0, stride };
    placeBicycle(mesh, p);
    for (const d of [-1, 1]) {
      assert.ok(vec3(0, 0.008, 0.08).applyMatrix4(bones['shoe' + d]).y < 0.02);
    }
    placeBicycle(mesh, { ...p, walk: 0.64 });
    assert.ok(vec3().applyMatrix4(bones['shoe-1']).y < 0.02);
    assertReach(bones);
  }
});

test('standing against resistance drives alternating pedals beneath a steady helmet', () => {
  const mesh = bicycle();
  const { bones } = mesh.userData;
  const point = name => vec3().applyMatrix4(bones[name]);
  const climb = { ...rest, pitch: 0.22, speed: 3, pedal: 1 };
  placeBicycle(mesh, climb);
  const seated = point('torso');
  const head = [], hip = [];
  for (let i = 0; i <= 48; i++) {
    const crank = i * Math.PI / 24;
    placeBicycle(mesh, { ...climb, stand: 1, crank });
    assertReach(bones);
    const hips = point('torso');
    hip.push(hips.y);
    head.push(point('helmet').applyMatrix4(mesh.matrixWorld).sub(rest).y);
    const gaze = vec3(0, 0, -1).transformDirection(bones.helmet).transformDirection(mesh.matrixWorld);
    assert.ok(Math.abs(gaze.x) < 0.035, 'look up the climb while shoulders rotate');
    assert.ok(hips.y > seated.y + 0.05 && hips.z < seated.z - 0.02);
    if (i % 24 === 0) {
      const side = Math.sign(Math.cos(crank));
      const axle = point('front').applyMatrix4(mesh.matrixWorld).sub(rest);
      assert.ok(side * axle.x < -0.015 && side * hips.x > 0.10, 'counterbalance the loaded pedal');
      assert.ok(point('arm' + side).y > point('arm' + -side).y + 0.025, 'pull the bar on the power stroke');
    }
  }
  assert.ok(Math.max(...hip) - Math.min(...hip) > 0.045, 'rise twice per crank revolution');
  assert.ok(Math.max(...head) - Math.min(...head) < 0.04, 'the upper body absorbs the motion');
});

test('descending at speed sends the hips behind the saddle, extends the arms and drops both heels', () => {
  const mesh = bicycle();
  const { bones } = mesh.userData;
  const point = name => vec3().applyMatrix4(bones[name]);
  const fast = { ...rest, speed: 20, pitch: -0.34 };
  placeBicycle(mesh, fast);
  const neutral = point('torso'), head = point('helmet');
  placeBicycle(mesh, { ...fast, setback: 1 });
  assert.ok(point('torso').z > neutral.z + 0.28 && point('torso').y < neutral.y - 0.04);
  assert.ok(point('helmet').y < head.y - 0.1);
  for (const d of [-1, 1]) {
    const wrist = vec3(d * 0.325, 1.052, -0.267).applyMatrix4(bones.bars);
    assert.ok(wrist.distanceTo(point('arm' + d)) > 0.46);
    const shoe = bones['shoe' + d];
    assert.ok(vec3(0, 0, 0.16).applyMatrix4(shoe).y < point('shoe' + d).y - 0.012);
  }
  const stretch = point('torso').z;
  placeBicycle(mesh, { ...fast, setback: 1, fork: 0.16, shock: 0.16 });
  assert.ok(point('torso').z < stretch - 0.055, 'give the rear tyre room when the shock bottoms');
  assertReach(bones);
});

test('the dropper clears both thighs when moving behind the saddle and stays on the frame in a fall', () => {
  const mesh = bicycle();
  const b = mesh.userData.bones;
  const position = () => vec3(0, 0.864, 0.303).applyMatrix4(b.saddle).applyMatrix4(b.chassis.clone().invert());
  placeBicycle(mesh, rest);
  const seated = position();
  for (const shock of [0.04, 0.16]) for (const crank of [0, Math.PI]) {
    const p = { ...rest, crank, setback: 1, speed: 16, shock, fork: shock };
    placeBicycle(mesh, p);
    const seat = position();
    assert.ok(seated.y - seat.y > 0.055 && seat.z < seated.z, 'lower the post along the seat tube');
    for (const d of [-1, 1]) {
      const edge = vec3(d * 0.073, 0.864, 0.303).applyMatrix4(b.saddle).applyMatrix4(b['thigh' + d].clone().invert());
      assert.ok(Math.hypot(edge.x, edge.z) > 0.103, 'keep the knee wide of the saddle');
    }
    placeBicycle(mesh, { ...p, fall: { kind: 'washout', elapsed: 0.58, duration: 2, power: 0.8, side: 1 } });
    assert.ok(seat.distanceTo(position()) < 1e-6);
  }
});

test('climbing and descending poses keep every shoe and glove connected across suspension and steering travel', () => {
  const mesh = bicycle();
  const { bones } = mesh.userData;
  for (const side of [-1, 1]) {
    for (const amount of [0.5, 1]) {
      for (const stand of [0, amount]) {
        for (let i = 0; i <= 48; i++) {
          const crank = Math.PI * i / 24;
          placeBicycle(mesh, {
            ...rest, stand, setback: amount - stand, crank, pitch: stand ? 0.25 : -0.35, pedal: stand ? 1 : 0,
            speed: stand ? 2 : 19, lean: side * 0.67, steer: 0.44 * Math.cos(crank),
            fork: 0.08 + 0.08 * Math.sin(crank), shock: 0.08 - 0.08 * Math.sin(crank),
          });
          assertReach(bones);
          for (const d of [-1, 1]) {
            const spindle = vec3(0.137 * d, 0, -0.165 * d).applyMatrix4(bones.cranks);
            assert.ok(spindle.distanceTo(vec3().applyMatrix4(bones['shoe' + d])) < 1e-6);
            assert.ok(bones['glove' + d].equals(bones.bars));
          }
        }
      }
    }
  }
});
