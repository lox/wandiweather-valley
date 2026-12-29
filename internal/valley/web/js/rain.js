// Falling rain: streaks in a box that travels with the eye, drawn over the
// finished frame so temporal filtering does not smear them away.
import { THREE, HEADER, unbounded, uniform, vec2, vec3, vec4 } from './gpu.js';
import { LIGHT_GLSL, pick } from './frame.js';
import { hash1 } from './wind.js';
import { lerp, smoothstep } from './maths.js';

const COUNT = 14000;
const NEAR = [7, 9, 7], FAR = [38, 26, 38];
// With speeds in steps of 1/64, these periods move every drop a whole
// number of box lengths in both fields, keeping long showers precise.
const SPEED_STEPS = 64;
const PERIOD = NEAR.map((size, i) => size * FAR[i] * SPEED_STEPS);
const SPAN = 48, SCALE = 8, SIZE = SPAN * SCALE;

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

// Look along the rain at each convex face, filling between its edges one row
// at a time. Keep extra heights only where panels overlap: the wind
// can carry a drop under the upper roof before it reaches a lower one.
function paintRoof(face, x, z, pixels, lower) {
  const cell = d => Math.ceil((d + SPAN / 2) * SCALE - 0.5);
  const first = Math.max(0, cell(Math.min(face[2], face[5], face[8], face[11]) - z));
  const last = Math.min(SIZE, cell(Math.max(face[2], face[5], face[8], face[11]) - z));
  let painted = false;
  for (let j = first; j < last; j++) {
    const row = z - SPAN / 2 + (j + 0.5) / SCALE;
    let left = Infinity, right = -Infinity, low, high;
    for (let a = 0; a < 12; a += 3) {
      const b = (a + 3) % 12;
      if ((face[a + 2] > row) === (face[b + 2] > row)) continue;
      const t = (row - face[a + 2]) / (face[b + 2] - face[a + 2]);
      const u = lerp(face[a], face[b], t) - x, y = lerp(face[a + 1], face[b + 1], t);
      if (u < left) { left = u; low = y; }
      if (u > right) { right = u; high = y; }
    }
    const end = Math.min(SIZE, cell(right));
    for (let i = Math.max(0, cell(left)); i < end; i++) {
      const t = ((i + 0.5) / SCALE - SPAN / 2 - left) / (right - left);
      const k = j * SIZE + i;
      const y = lerp(low, high, t);
      if (pixels[k]) {
        if (!lower.has(k)) lower.set(k, []);
        lower.get(k).push(Math.min(pixels[k], y));
      }
      pixels[k] = Math.max(pixels[k], y);
      painted = true;
    }
  }
  return painted;
}

export class Rain {
  constructor(habitat) {
    this.habitat = habitat;
    this.roof = null;
    this.hasRoof = false;
    this.lower = new Map();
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
    // Snap only the shelter slope. Its error over 20 m stays below half
    // a cell, avoiding a grid repaint for every weather interpolation.
    const slope = speed => Math.round(256 * speed / -v.y) / 256;
    const dx = slope(v.x), dz = slope(v.z);
    // Normalise each projection axis so the whole 20 m sphere still fits
    // in the patch even when the wind drives the rain almost sideways.
    const sx = 1 / Math.hypot(1, dx), sz = 1 / Math.hypot(1, dz);
    const x = Math.round((eye.x + eye.y * dx) * sx / 8) * 8;
    const z = Math.round((eye.z + eye.y * dz) * sz / 8) * 8;
    if (x === grid.x && z === grid.y && dx === path.x && dz === path.y) return;
    path.set(dx, dz, sx, sz);
    grid.set(x, z);
    this.hasRoof = false;
    this.lower.clear();
    // Query the full snapped patch so every ray stays valid until it moves.
    const faces = this.habitat.nearbyRoofs(x / sx, z / sz, dx, dz, SPAN / (2 * sx), SPAN / (2 * sz));
    if (!faces.length) return;
    const pixels = this.roof ??= new Float32Array(SIZE * SIZE);
    pixels.fill(0);
    const projected = new Float64Array(12);
    for (const face of faces) {
      for (let i = 0; i < 12; i += 3) {
        const y = face[i + 1];
        projected[i] = (face[i] + y * dx) * sx;
        projected[i + 1] = y;
        projected[i + 2] = (face[i + 2] + y * dz) * sz;
      }
      if (paintRoof(projected, x, z, pixels, this.lower)) this.hasRoof = true;
    }
  }

  // Look only as high as the drop was at the start of the step. If
  // it already missed the top panel, clip the streak at the next one.
  // Outside the grid (null) we have no history, unlike open sky (zero).
  roofAt(x, y, z, ceiling = Infinity) {
    const grid = this.grid, path = this.path;
    const u = Math.floor(((x + y * path.x) * path.z - grid.x + SPAN / 2) * SCALE);
    const v = Math.floor(((z + y * path.y) * path.w - grid.y + SPAN / 2) * SCALE);
    if (u < 0 || u >= SIZE || v < 0 || v >= SIZE) return null;
    if (!this.hasRoof) return 0;
    const cell = v * SIZE + u, roof = this.roof[cell];
    if (roof <= ceiling) return roof;
    const lower = this.lower.get(cell);
    if (!lower) return 0;
    let next = 0;
    for (const h of lower) if (h <= ceiling) next = Math.max(next, h);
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
