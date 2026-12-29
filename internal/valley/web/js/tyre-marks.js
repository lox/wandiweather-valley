// Contact prints belong to the run. They stay where the tyres passed,
// including across a retry, and dry out in riding time.
import { HEIGHT_GLSL } from './dem.js';
import { CAMERA_GLSL, NOISE_GLSL } from './frame.js';
import { HEADER, THREE, unbounded, uniform } from './gpu.js';
import { PAINT_GLSL } from './ground.js';
import { lerp } from './maths.js';

const LIMIT = 1536; // 72 KiB, shared by both tyres
const DRY = 8, WET = 16;

const VERTEX = /* glsl */ `${HEADER}${CAMERA_GLSL}${HEIGHT_GLSL}${PAINT_GLSL}
in vec2 position;
in vec4 from, to; // contact xz and vector to right edge
in vec4 trace; // depth, time, wetness and tread phase in metres
uniform float uRideTime;
#ifdef VARIABLE_GRID
uniform vec3 uPatches[9]; // nearest ground triangles, shared with Litter
const vec2 reach = vec2(4.5, 7.75); // fade before leaving the 8 m neighbourhood
#else
const vec2 reach = vec2(10.0, 18.0);
#endif
out vec2 vUv;
out float vDepth;

float heightAt(vec2 xz) {
  float texel;
  return demHeight(xz) + textureLod(uPaintShape, paintUv(xz, texel), 0.0).r;
}

float corner(vec2 p, vec3 grid) {
#ifdef VARIABLE_GRID
  // Where patches join, Terrain stitches each odd vertex onto a coarse edge.
  vec2 d;
  if (p.x == grid.y && mod(p.y, 2.0 * grid.x) != 0.0) d = vec2(0, grid.x);
  else if (p.y == grid.z && mod(p.x, 2.0 * grid.x) != 0.0) d = vec2(grid.x, 0);
  else return heightAt(p);
  return 0.5 * (heightAt(p - d) + heightAt(p + d));
#else
  return heightAt(p);
#endif
}

// Follow Terrain.mesh's alternating diagonals. Trail patches have quarter-
// metre cells, but free riding crosses half- and full-metre patches too.
float dirt(vec2 xz) {
  vec3 grid = vec3(0.25, 0, 0);
#ifdef VARIABLE_GRID
  ivec2 offset = ivec2(clamp(floor(xz / 8.0) - floor(uCamera.xz / 8.0), -1.0, 1.0));
  grid = uPatches[4 + offset.x + 3 * offset.y];
  if (grid.x == 0.0) grid = vec3(1.0, xz - 2.0);
#endif
  vec2 cell = floor(xz / grid.x), f = xz / grid.x - cell, step_ = vec2(grid.x);
  if (((int(cell.x) + int(cell.y)) & 1) == 0) {
    cell.x += 1.0; f.x = 1.0 - f.x; step_.x = -step_.x;
  }
  vec2 p = cell * grid.x;
  if (f.x + f.y > 1.0) { p += step_; f = 1.0 - f; step_ = -step_; }
  return dot(vec3(1.0 - f.x - f.y, f), vec3(corner(p, grid), corner(p + vec2(step_.x, 0), grid), corner(p + vec2(0, step_.y), grid)));
}

void main() {
  float age = (uRideTime - trace.y) / mix(${DRY}.0, ${WET}.0, trace.z);
  float eye = distance(uCamera.xz, from.xy);
  if (age >= 1.0 || eye > reach.y) { gl_Position = vec4(0, 0, -9, 1); return; }
  vec4 patch_ = mix(from, to, position.y);
  vec2 xz = patch_.xy + position.x * patch_.zw;
  vUv = vec2(position.x, trace.w + position.y * distance(from.xy, to.xy));
  vDepth = trace.x * (1.0 - smoothstep(0.06, 1.0, age)) * (1.0 - smoothstep(reach.x, reach.y, eye));
  gl_Position = uViewProj * vec4(fromCamera(vec3(xz.x, dirt(xz) + 0.005, xz.y)), 1.0);
}`;

const FRAGMENT = /* glsl */ `${HEADER}${NOISE_GLSL}
in vec2 vUv;
in float vDepth;
out vec4 o;
void main() {
  // Feather the displaced grit. Only the outer knobs leave distinct
  // alternating rows through the continuous smear down the middle.
  float grain = valueNoise(vUv * vec2(4.0, 49.0));
  float d = abs(vUv.x) + 0.27 * (grain - 0.5);
  float pitch = vUv.y / 0.068 + step(0.0, vUv.x) * 0.5 + 0.46 * d;
  float gap = smoothstep(0.22, 0.41, abs(fract(pitch) - 0.5));
  float lug = smoothstep(0.2, 0.65, d) * (1.0 - smoothstep(0.012, 0.042, fwidth(vUv.y)));
  float mark = (1.0 - smoothstep(0.48, 1.0, d)) * (0.7 + 0.3 * grain - 0.48 * gap * lug);
  o = vec4(0, 0, 0, vDepth * mark);
}`;

export class TyreMarks extends THREE.Mesh {
  constructor(uniforms, patches) {
    const g = unbounded(new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]), 2));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    const data = new THREE.InstancedInterleavedBuffer(new Float32Array(12 * LIMIT), 12).setUsage(THREE.DynamicDrawUsage);
    for (const [i, name] of ['from', 'to', 'trace'].entries()) g.setAttribute(name, new THREE.InterleavedBufferAttribute(data, 4, i * 4));
    g.instanceCount = 0;
    const material = new THREE.RawShaderMaterial({
      defines: { VARIABLE_GRID: Boolean(patches) },
      glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uRideTime: uniform(0) }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      // Attenuate the lit dirt, retaining its texture, light and shadow.
      // Leave depth and scene alpha intact for air and temporal filtering.
      transparent: true, depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    if (patches) material.uniforms.uPatches = uniform(patches);
    super(g, material);
    this.frustumCulled = this.visible = false;
    this.head = this.until = 0;
  }

  update(trail, p, dt, wet, cut) {
    const time = this.material.uniforms.uRideTime.value += dt;
    const g = this.geometry;
    if (time >= this.until) {
      this.visible = false;
      this.head = g.instanceCount = 0;
    }
    if (cut) this.previous = null;
    if (p.airborne || p.recovery || !p.speed || !(p.load > 0)) {
      this.previous = null;
      return;
    }
    if (!dt) return;
    const { distance, offset, pitch, airTime } = p;
    const raised = p.wheelie > 0 || Boolean(p.tread?.front);
    const rearLift = Boolean(p.tread?.rear);
    const brake = raised ? 0 : p.brake * (1 - Math.abs(p.dab ?? 0));
    const heading = p.heading + (p.yawSlip ?? 0);
    const pressure = Math.sqrt(p.skid * Math.min(2, p.load + 0.1 * p.impact));
    const depth = pressure * (0.26 + 0.18 * wet) * (1 - 0.55 * p.roughness);
    const last = this.previous;
    this.previous = { distance, offset, heading, pitch, airTime, brake, depth, raised, rearLift, x: p.x, z: p.z, front: 0, rear: 0 };
    // Keep the last rolling sample so even a one-frame slip can leave
    // a tapered mark. A short hop may start and finish between frames.
    if (!depth || !last || airTime !== last.airTime || distance <= last.distance) return;
    const { from, to, trace } = g.attributes;
    const first = this.head;
    // Follow trail space around hairpins, or the bike's actual line across
    // the valley when free riding. The compass can wrap a full revolution.
    // Each end is exactly the next section's start, even at 10 fps.
    const run = trail ? Math.hypot(distance - last.distance, offset - last.offset) : Math.hypot(p.x - last.x, p.z - last.z);
    if (!run) return;
    const steps = Math.ceil(run / 0.12);
    let turn = heading - last.heading;
    if (!trail) turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    for (const end of [-1, 1]) {
      const wheel = end > 0 ? 'front' : 'rear';
      if (end > 0 && (last.raised || brake < 0.02)) continue;
      if (end < 0 && (last.rearLift || rearLift)) continue;
      let x, z, rx, rz, phase = last[wheel];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, angle = last.heading + turn * t;
        const at = trail ? trail.at(lerp(last.distance, distance, t), lerp(last.offset, offset, t))
          : { x: lerp(last.x, p.x, t), z: lerp(last.z, p.z, t) };
        const along = end * 0.63 * Math.cos(lerp(last.pitch, pitch, t));
        const sin = Math.sin(angle), cos = Math.cos(angle);
        const u = at.x + along * sin, v = at.z - along * cos;
        const transfer = lerp(last.brake, brake, t);
        const dark = lerp(last.depth, depth, t) * (end > 0 ? 0.52 * transfer : 1 - 0.22 * transfer);
        const width = 0.037 + 0.052 * dark;
        if (i) {
          from.setXYZW(this.head, x, z, rx, rz);
          to.setXYZW(this.head, u, v, cos * width, sin * width);
          trace.setXYZW(this.head, dark, time - dt * (1 - t), wet, phase);
          phase += Math.hypot(u - x, v - z);
          this.head = (this.head + 1) % LIMIT;
        }
        x = u; z = v; rx = cos * width; rz = sin * width;
      }
      this.previous[wheel] = phase;
    }
    if (this.head === first) return;
    const buffer = from.data;
    buffer.clearUpdateRanges();
    if (this.head < first) buffer.addUpdateRange(first * 12, (LIMIT - first) * 12);
    const start = this.head < first ? 0 : first;
    if (this.head > start) buffer.addUpdateRange(start * 12, (this.head - start) * 12);
    buffer.needsUpdate = this.visible = true;
    g.instanceCount = Math.max(g.instanceCount, this.head < first ? LIMIT : this.head);
    this.until = Math.max(this.until, time + lerp(DRY, WET, wet));
  }
}
