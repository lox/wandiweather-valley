// Falling rain: streaks in a box that travels with the eye, drawn over the
// finished frame so temporal filtering does not smear them away.
import { THREE, HEADER, unbounded, uniform, vec2, vec3, vec4 } from './gpu.js';
import { LIGHT_GLSL, pick } from './frame.js';
import { hash1 } from './wind.js';
import { smoothstep } from './maths.js';

const COUNT = 14000;
const NEAR = [7, 9, 7], FAR = [38, 26, 38];
// With speeds in steps of 1/64, these periods move every drop a whole
// number of box lengths in both fields, keeping long showers precise.
const SPEED_STEPS = 64;
const PERIOD = NEAR.map((size, i) => size * FAR[i] * SPEED_STEPS);
const SPAN = 48, CELL = 2, SIZE = SPAN / CELL, SLOPE_STEPS = 256;
const cell = d => Math.floor((d + SPAN / 2) / CELL);

// Each drop keeps its seed even when the number of visible streaks changes.
function seeds() {
  const data = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) {
    const y = hash1(i * 3 + 2);
    // Take speed from the low eight bits, independent of the starting height.
    const speed = Math.round((0.8 + 0.4 * (y * 65536 % 1)) * SPEED_STEPS) / SPEED_STEPS;
    data.set([hash1(i * 3 + 1), y, hash1(i * 3 + 3), speed], i * 4);
  }
  return new THREE.InstancedBufferAttribute(data, 4);
}

function dropAt(seed, span, travel, eye) {
  const at = seed * span * 3.7 + travel;
  return Math.fround(at - span * (Math.floor((at - eye) / span) + 0.5));
}

// The grid only narrows the search. Intersect the rain's actual path
// with each triangle so drops either side of the same eave can differ.
function roofHeight(face, x, z, dx, dz) {
  const u = x - face[0] - face[1] * dx, v = z - face[2] - face[1] * dz;
  for (let i = 3; i <= 6; i += 3) {
    const by = face[i + 1] - face[1], cy = face[i + 4] - face[1];
    const bx = face[i] - face[0] + by * dx, bz = face[i + 2] - face[2] + by * dz;
    const cx = face[i + 3] - face[0] + cy * dx, cz = face[i + 5] - face[2] + cy * dz;
    const det = bx * cz - bz * cx;
    if (!det) continue; // triangular hips repeat their last corner
    const b = (u * cz - v * cx) / det, c = (v * bx - u * bz) / det;
    if (b >= 0 && c >= 0 && b + c <= 1) return face[1] + b * by + c * cy;
  }
  return 0;
}

export class Rain {
  constructor(habitat) {
    this.habitat = habitat;
    this.roof = new Array(SIZE * SIZE);
    this.hasRoof = false;
    this.slope = vec2();
    this.path = vec4();
    this.grid = vec2(NaN, NaN);
    this.amount = uniform(0); // share of the streaks in use
    this.velocity = uniform(vec3(0, -9, 0)); // metres a second
    this.displacement = vec3();
    this.step = vec3();
    this.active = 0;
    this.inGrid = new Uint8Array(COUNT);
    this.depth = uniform(null);
    this.pixel = uniform(1);
    this.projection = uniform(null);
    this.depthOffset = uniform(vec2());
    this.output = uniform(vec2());
    const g = unbounded(new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    g.instanceCount = 0;
    g.setAttribute('seed', seeds());
    // World position and the roof where this streak ends. A negative
    // height means the drop already landed, zero means open sky.
    g.setAttribute('drop', new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: {
        ...pick('uCamera', 'uSH', 'uSunDir', 'uSunLight', 'uFarZ', 'uCloudy'),
        uViewProj: this.projection, uDepthOffset: this.depthOffset, uOutput: this.output,
        uVelocity: this.velocity, uDepth: this.depth, uPerRadian: this.pixel,
      },
      vertexShader: `${HEADER}${LIGHT_GLSL}
in vec3 position; in vec4 seed, drop;
flat out float vRoof;
uniform mat4 uViewProj; uniform vec3 uCamera, uVelocity;
uniform float uPerRadian, uCloudy;
out vec3 vColour; out float vHeight, vAlpha, vAcross;
void main() {
  gl_Position = vec4(0.0, 0.0, -9.0, 1.0);
  if (drop.w < 0.0) return;
  vRoof = drop.w;
  vec3 r = seed.xyz;
  float span = mix(${NEAR[0]}.0, ${FAR[0]}.0, step(0.35, fract(r.x * 1.7)));
  float factor = seed.w;
  vec3 v = uVelocity * factor;
  float speed = -v.y;
  vec3 p = drop.xyz - uCamera;
  float eye = length(p);
  if (eye <= 0.6 || eye >= 0.52 * span) return;
  vec3 along = normalize(v);
  float stretch = (0.012 + 0.012 * r.z) * speed + 0.03;
  vec3 side = normalize(cross(along, p));
  float wide = 0.0016, least = 0.55 * eye / uPerRadian;
  p += along * stretch * position.y + side * position.x * max(wide, least);
  vHeight = uCamera.y + p.y;
  vAlpha = min(1.0, wide / least) * smoothstep(0.6, 4.0, eye) * smoothstep(0.52, 0.36, eye / span) * 0.20;
  vAcross = position.x;
  vColour = (skyLight(normalize(vec3(p.x, 1.5, p.z))) * 0.9 + uSunLight * 0.02 * (1.0 - uCloudy));
  gl_Position = uViewProj * vec4(p, 1.0);
}`,
      fragmentShader: `${HEADER}
in vec3 vColour; in float vHeight, vAlpha, vAcross;
flat in float vRoof;
uniform sampler2D uDepth;
uniform float uFarZ;
uniform vec2 uOutput, uDepthOffset;
out vec4 o;
void main() {
  // Test the whole slanted streak, including a crossing between endpoints.
  if (vRoof > 0.0 && vHeight <= vRoof) discard;
  vec2 uv = gl_FragCoord.xy / uOutput + uDepthOffset;
  float depth = textureLod(uDepth, uv, 0.0).r;
  if (uFarZ == 0.0 ? depth > gl_FragCoord.z : depth < gl_FragCoord.z) discard;
  float a = vAlpha * (1.0 - vAcross * vAcross);
  o = vec4(vColour * a, a);
}`,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
    this.camera = new THREE.Camera();
    this.camera.updateProjectionMatrix = () => {};
  }

  // Rain in millimetres an hour.
  set(rate, [east, south] = [0, 0]) {
    this.rate = rate;
    this.amount.value = smoothstep(0.02, 0.2, rate) * Math.min(1, 0.12 + 0.32 * rate ** 0.5);
    const count = Math.ceil(COUNT * this.amount.value);
    this.mesh.geometry.instanceCount = count;
    // A dry spell skips draw entirely. Retire drops as soon as the rate falls.
    this.active = Math.min(this.active, count);
    const fall = 5 + 3.2 * Math.min(rate, 20) ** 0.3;
    this.velocity.value.set(0.8 * east, -fall, 0.8 * south);
  }

  // A change of wind steers the next step without moving earlier ones.
  advance(dt) {
    if (!this.amount.value) return;
    this.step.addScaledVector(this.velocity.value, dt);
    const d = this.displacement.addScaledVector(this.velocity.value, dt);
    d.x %= PERIOD[0];
    d.y %= PERIOD[1];
    d.z %= PERIOD[2];
  }

  // Drops fade by 20 m. Snap the 48 m patch in 8 m steps so the roof
  // stays fixed in the world and looking around never repaints the grid.
  shelter(eye) {
    const grid = this.grid, path = this.path, v = this.velocity.value;
    // Round the wind only for indexing. Keep the exact ray for collisions.
    const slope = this.slope.set(v.x / -v.y, v.z / -v.y);
    const snap = d => Math.round(d * SLOPE_STEPS) / SLOPE_STEPS;
    const dx = snap(slope.x), dz = snap(slope.y);
    // Normalise each projection axis so the whole 20 m sphere still fits
    // in the patch even when the wind drives the rain almost sideways.
    const sx = 1 / Math.hypot(1, dx), sz = 1 / Math.hypot(1, dz);
    const x = Math.round((eye.x + eye.y * slope.x) * sx / 8) * 8;
    const z = Math.round((eye.z + eye.y * slope.y) * sz / 8) * 8;
    if (x === grid.x && z === grid.y && dx === path.x && dz === path.y) return;
    path.set(dx, dz, sx, sz);
    grid.set(x, z);
    this.hasRoof = false;
    this.roof.fill(null);
    // Allow half a slope step either way. Query out to 4096 m elevation,
    // then narrow each face's bounds using its actual corner heights.
    const margin = 4096 / (2 * SLOPE_STEPS);
    const faces = this.habitat.nearbyRoofs(x / sx, z / sz, dx, dz, SPAN / (2 * sx) + margin, SPAN / (2 * sz) + margin);
    for (const face of faces) {
      let x0 = SIZE, x1 = -1, z0 = SIZE, z1 = -1;
      for (let i = 0; i < 12; i += 3) {
        const y = face[i + 1], pad = Math.abs(y) / (2 * SLOPE_STEPS);
        const u = (face[i] + y * dx) * sx - x, w = (face[i + 2] + y * dz) * sz - z;
        x0 = Math.min(x0, cell(u - pad));
        x1 = Math.max(x1, cell(u + pad));
        z0 = Math.min(z0, cell(w - pad));
        z1 = Math.max(z1, cell(w + pad));
      }
      for (let j = Math.max(0, z0); j <= Math.min(SIZE - 1, z1); j++) {
        for (let i = Math.max(0, x0); i <= Math.min(SIZE - 1, x1); i++) {
          (this.roof[j * SIZE + i] ??= []).push(face);
          this.hasRoof = true;
        }
      }
    }
  }

  // Look only as high as the drop was at the start of the step. If
  // it already missed the top panel, clip the streak at the next one.
  // Outside the grid (null) we have no history, unlike open sky (zero).
  roofAt(x, y, z, ceiling = Infinity) {
    const { grid, path, slope } = this;
    const px = x + y * slope.x, pz = z + y * slope.y;
    const u = cell(px * path.z - grid.x), v = cell(pz * path.w - grid.y);
    if (u < 0 || u >= SIZE || v < 0 || v >= SIZE) return null;
    const faces = this.roof[v * SIZE + u];
    if (!faces) return 0;
    let next = 0;
    for (const face of faces) {
      const h = roofHeight(face, px, pz, slope.x, slope.y);
      if (h > next && h <= ceiling) next = h;
    }
    return next;
  }

  // Wrap once and test the exact float32 positions we send to the GPU.
  // Wrapping accumulated travel again in the shader can move a drop
  // across a roof edge after a long shower.
  crossings(eye) {
    const { attributes, instanceCount } = this.mesh.geometry;
    const { seed, drop } = attributes;
    const r = seed.array, p = drop.array, d = this.displacement, step = this.step;
    for (let i = 0; i < instanceCount; i++) {
      const k = i * 4;
      const speed = r[k + 3], box = r[k] * 1.7 % 1 < 0.35 ? NEAR : FAR;
      const x = dropAt(r[k], box[0], d.x * speed, eye.x);
      const y = dropAt(r[k + 1], box[1], d.y * speed, eye.y);
      const z = dropAt(r[k + 2], box[2], d.z * speed, eye.z);
      // A wrap replaces the drop. Otherwise only a roof crossed since
      // the previous position can catch it, even after a change of wind.
      const fresh = i >= this.active || Math.abs(y - p[k + 1] - step.y * speed) > box[1] / 2 ||
        Math.abs(x - p[k] - step.x * speed) > box[0] / 2 ||
        Math.abs(z - p[k + 2] - step.z * speed) > box[2] / 2;
      if (fresh || p[k + 3] >= 0) {
        // When the patch moves over a drop, check the whole newly visible path.
        const roof = this.roofAt(x, y, z, fresh || !this.inGrid[i] ? Infinity : p[k + 1]);
        this.inGrid[i] = roof !== null;
        p[k + 3] = roof && y <= roof ? -1 : roof ?? 0;
      }
      p[k] = x;
      p[k + 1] = y;
      p[k + 2] = z;
    }
    drop.clearUpdateRanges();
    if (instanceCount) {
      drop.addUpdateRange(0, instanceCount * drop.itemSize);
      drop.needsUpdate = true;
    }
    this.active = instanceCount;
    step.set(0, 0, 0);
  }

  draw(renderer, into, depth, { camera, viewProj, jitter, size }) {
    const eye = this.mesh.material.uniforms.uCamera.value;
    this.shelter(eye);
    this.crossings(eye);
    // Post has resolved the colour. Only the raw depth still carries
    // the camera jitter, measured in render pixels before upscaling.
    this.projection.value = viewProj;
    this.depthOffset.value.copy(jitter).divide(size);
    this.depth.value = depth;
    this.pixel.value = into.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.output.value.set(into.width, into.height);
    renderer.autoClear = false;
    renderer.setRenderTarget(into);
    renderer.render(this.scene, this.camera);
  }
}
