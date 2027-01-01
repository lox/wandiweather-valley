// Follow the rider, keeping the horizon steadier than the wheels.
// In a hairpin the chase camera looks across the turn towards the exit.
import { clamp, lerp, smoothstep } from './maths.js';
import { bicycle, placeBicycle } from './bicycle.js';
import { Trailside } from './trailside.js';

// Slide out to the outside shoulder on the run-in. Pick a side at the
// lip, so steering or landing on the far edge can't flip the camera.
function shoulder(trail, distance) {
  for (const f of trail.features) {
    const gap = Math.abs(f.distance - distance);
    if (f.type !== 'Tabletop' || gap >= 15) continue;
    const side = trail.at(f.distance).curvature < 0 ? -1 : 1;
    return side * smoothstep(15, 4, gap);
  }
  return 0;
}

const surface = (p, viewer, x, z) => p.ground?.(x, z) ?? viewer.dem.at(x, z);
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// In free ride, read the next bend only while travelling along the dirt.
// Fade to the rider's own course as they steer off or stop to turn around.
function preview(p, reach) {
  const line = p.trail ? p : p.ground?.line?.(p.x, p.z, p.heading);
  if (!line) return;
  const { trail, distance, direction = 1 } = line;
  const alignment = p.trail ? 1 : smoothstep(1.2, 0.65, Math.abs(line.offset) / line.half)
    * smoothstep(0.7, 0.18, Math.abs(line.heading - p.heading));
  const tech = trail.style === 'Tech' || trail.style === 'Downhill'
    ? alignment * smoothstep(0, 12, distance - trail.start) : 0;
  const weight = p.trail ? 1 : smoothstep(0.5, 4, p.speed) * alignment;
  if (!weight) return { tech };
  const at = d => trail.at(distance + direction * d);
  // Subtract the local tangent to preserve the player's actual heading,
  // even travelling back up a trail or passing through south.
  const tangent = p.trail ? p.heading : at(0).heading;
  const ahead = at(reach), exit = at(11);
  return {
    weight, tech, ahead: ahead.y, behind: at(-3).y,
    turn: weight * clamp(ahead.heading - tangent, -0.8, 0.8),
    exit: weight * clamp(exit.heading - tangent, -1.24, 1.24),
    bank: weight * smoothstep(0.45, 1.45, Math.abs(exit.heading - at(-6).heading)),
    table: weight * direction * shoulder(trail, distance),
  };
}

// Off the marked runs a creek bank can cross the line of sight even
// with the eye clear. Project the top of each obstruction back to the
// camera, keeping a little space above the dirt for the rear wheel.
function clearBank(p, viewer, x, z, floor) {
  const frame = p.y + 0.6;
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    const y = surface(p, viewer, lerp(p.x, x, t), lerp(p.z, z, t));
    floor = Math.max(floor, frame + (y + 0.25 - frame) / t);
  }
  return floor;
}

export class RideView {
  constructor(viewer) {
    this.viewer = viewer;
    this.mesh = bicycle(viewer);
    this.head = this.mesh.rotation.clone();
    this.mesh.visible = false;
    this.firstPerson = false;
    if (viewer.near) this.scenery = new Trailside(viewer);
    viewer.scene.add(this.mesh);
  }

  open(p, calm) {
    const { viewer } = this;
    if (!this.mesh.visible) this.fov = viewer.camera.fov;
    viewer.ground.paint.selectTrail?.(p.course?.paint ?? null, p.trail ? null : p);
    this.scenery?.open(p.course, !p.trail);
    viewer.tracked = this.mesh;
    this.mesh.visible = true;
    viewer.post.reset = true;
    this.follow(p, 0, calm, 0);
  }

  close(p) {
    const { viewer } = this;
    this.mesh.visible = false;
    this.scenery?.close();
    viewer.ground.paint.selectTrail?.(null);
    viewer.ground.shared?.uBike.value.set(0, 0, 0, -1);
    if (viewer.ground.shared?.uFrontLift) viewer.ground.shared.uFrontLift.value = 0;
    viewer.camera.fov = this.fov;
    viewer.roll = 0;
    viewer.camera.position.set(p.x, p.y + 1.7, p.z);
    viewer.yaw = p.heading;
    viewer.pitch = -0.12;
    viewer.post.reset = true;
  }

  switchView() {
    this.firstPerson = !this.firstPerson;
    this.viewer.post.reset = true;
  }

  follow(p, dt, calm, wet) {
    const { viewer, mesh } = this;
    const { camera } = viewer;
    const { trail, distance, speed, fall, walk = 0 } = p;
    // The handlebar camera no longer sits at the rider's eye when they
    // leave the saddle. Keep the player's choice for the remount.
    const firstPerson = this.firstPerson && !fall && !walk;
    const cut = viewer.post.reset || distance < this.last - 1 || firstPerson !== this.cockpit;
    this.cockpit = firstPerson;
    if (cut) viewer.post.reset = true;
    this.last = distance;
    placeBicycle(mesh, p, firstPerson);
    const slip = p.yawSlip ?? 0;
    viewer.ground.shared?.uBike.value.set(p.x, p.z, p.heading + slip, p.height);
    if (viewer.ground.shared?.uFrontLift) viewer.ground.shared.uFrontLift.value = 1.26 * Math.sin(p.wheelie ?? 0);
    this.scenery?.update(p, dt, wet);

    const reach = clamp(speed * 0.6, 3, 7);
    const path = fall || p.dropping ? null : preview(p, reach);
    const { weight = 0, tech = 0, ahead, behind, turn = 0, table = 0, exit = 0, bank = 0 } = path ?? {};
    const height = (d, y) => {
      if (weight === 1) return y;
      const ground = surface(p, viewer, p.x + d * Math.sin(p.heading), p.z - d * Math.cos(p.heading));
      return lerp(ground, y ?? ground, weight);
    };
    const rear = height(-3, behind);
    const pitch = Math.atan2(height(reach, ahead) - rear, (trail ? Math.min(3, distance) : 3) + reach);
    // Look a fraction of a second into a carve. Follow the travel arc
    // through a skid, letting the frame swing further than the camera.
    let bearing = p.heading;
    if (!trail) {
      bearing = viewer.yaw + wrap(p.heading - viewer.yaw);
      if (cut || calm) this.rate = 0;
      else if (dt) this.rate = lerp(this.rate, wrap(p.heading - this.heading) / dt, 1 - Math.exp(-24 * dt));
      // Match the rider's gaze over the lip as the frame whips sideways.
      const slide = smoothstep(0.16, 0, p.height) * slip;
      const lead = (0.17 - 0.12 * weight) * this.rate + (firstPerson ? 0.45 : 0.24) * slide;
      if (!calm) bearing += smoothstep(0.5, 4, speed) * clamp(lead, -0.22, 0.22);
      this.heading = p.heading;
    }
    const smooth = cut ? 1 : 1 - Math.exp(-dt * 11);
    // Settle sooner at walking speed so a foot pivot ends facing the
    // chosen line. Keep the same damping on the horizon throughout.
    const pan = cut || trail || calm ? smooth : 1 - Math.exp(-dt * lerp(28, 11, smoothstep(0, 2.5, speed)));
    viewer.roll = calm ? 0 : lerp(viewer.roll ?? 0, -(firstPerson ? 0.38 : 0.085) * p.lean, smooth);
    // Keep the eyes on the slope as the wheels pitch across a short
    // obstacle. Let only a little of the axle travel reach the camera.
    const bounce = p.tread?.lift ?? 0;
    const centre = p.y - 0.75 * bounce;
    // Look down into a drop, then ease back into the usual trail view.
    // The high chase position also clears the 5 m near plane at altitude.
    const drop = p.dropping ? smoothstep(0, 14, p.height) : 0;
    if (firstPerson) {
      camera.fov = 78 + (calm ? 0 : 6 * smoothstep(4, 16, speed));
      viewer.yaw = lerp(viewer.yaw, bearing + 0.26 * turn, pan);
      const back = p.wheelie ?? 0;
      const eye = 1.46 + 0.4 * back - 0.07 * p.tuck - (calm ? 0 : 0.55 * (p.fork - 0.04));
      // The bike rocks under the rider on alternating power strokes.
      // Keep that movement in the bars and lean the head only into turns.
      this.head.copy(mesh.rotation);
      this.head.x = p.tread?.grade ?? p.pitch;
      this.head.z = -p.lean;
      camera.position.set(-0.28 * Math.sin(p.lean), eye, 0.14 + 1.2 * back).applyEuler(this.head).add(mesh.position);
      camera.position.y -= (calm ? 1 : 0.4) * bounce;
      const gaze = lerp(pitch, this.head.x, calm ? 0.32 : 0.72) - 0.28;
      viewer.pitch = lerp(viewer.pitch, lerp(gaze, -1.15, drop), smooth);
      return;
    }

    // A narrow screen loses the far side of a hairpin before the apex.
    // Lead the turn further there, giving precedence to a jump's landing.
    const narrow = smoothstep(1.32, 0.45, camera.aspect);
    // At speed a hairpin is too tight to follow. Keep the free rider's
    // line in shot until they brake enough to turn into it.
    const lead = narrow * (1 - Math.abs(table)) * exit * (trail ? 1 : smoothstep(14, 8, speed));
    // Peek past the shoulder without pulling the player's aiming point
    // as far from the landing as the camera moves.
    const peek = trail ? 0 : (0.16 - 0.06 * narrow) * table;
    this.peek = cut ? peek : lerp(this.peek, peek, pan);
    // Look past the rider's shoulder while the front is up. Slide
    // further than we pan to keep the line ahead visible beside them.
    // Hold the same shoulder along technical straights so the rider
    // can pick a gap between stones. Return to centre for hairpins.
    const shoulder = 0.3 * tech * smoothstep(0.75, 0.1, bank);
    const wheelie = (0.35 - 0.12 * narrow) * smoothstep(0.04, 0.47, p.wheelie ?? 0);
    const side = calm ? 0 : Math.max(shoulder, wheelie);
    this.side = cut ? side : lerp(this.side, side, 1 - Math.exp(-dt * 7));
    viewer.yaw = lerp(viewer.yaw, bearing + 0.16 * turn + 0.4 * lead + 0.3 * table - peek - 0.66 * this.side, pan);

    // Look over the deck or the inside bank. Follow the broad sweep of
    // the trail independently of the fork, raising the aim with the eye.
    const lift = Math.max(Math.abs(table), 1.3 * bank, 0.42 * tech);
    const ease = 1 - Math.exp(-dt * 5);
    this.lift = cut ? lift : lerp(this.lift, lift, ease);

    // Bring the dirt closer on fast straights. Lower the aim with the
    // eye to keep the horizon steady, and give the bank or lip room
    // before the turn. Ease a sudden loss of speed through the lens.
    const down = fall ? smoothstep(0, 0.46, fall.elapsed) * smoothstep(0, 0.8, p.recovery) : 0;
    const pace = calm ? 0 : smoothstep(2, 12, speed);
    this.pace = cut || calm ? pace : lerp(this.pace, pace, ease);
    camera.fov = 62 + 10 * narrow + 16 * this.pace;
    const close = this.pace * smoothstep(0.8, 0, this.lift);
    // Back out at the lip so the helmet clears the landing sightline.
    const back = Math.max(3.55 + 0.32 * Math.abs(table), 1.9 / camera.aspect) - 0.88 * close + 0.35 * down + 1.2 * drop;
    const arm = viewer.yaw + this.peek - 0.34 * this.side;
    const dx = Math.sin(arm), dz = -Math.cos(arm);
    const x = p.x - dx * back, z = p.z - dz * back;
    const target = 2.25 + this.lift - 0.68 * close + 0.42 * walk - back * Math.tan(pitch);
    const floor = surface(p, viewer, x, z) + 1.25;
    const y = Math.max(centre + (p.dropping ? lerp(target, 10, drop) : target - 0.4 * p.height), floor, rear + 1.45);
    const eye = lerp(camera.position.y, y, cut ? 1 : 1 - Math.exp(-dt * 17));
    camera.position.set(x, trail ? eye : Math.max(eye, clearBank(p, viewer, x, z, floor)), z);
    const aim = centre + 1.44 + 0.4 * this.lift - 0.48 * close - 0.93 * down - 0.38 * walk;
    const angle = -Math.atan2(camera.position.y - aim, back);
    viewer.pitch = lerp(viewer.pitch, angle, smooth);
    if (!trail) viewer.pitch = Math.min(viewer.pitch, angle + 0.16);
  }
}
