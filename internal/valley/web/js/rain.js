// Falling rain: streaks in a box that travels with the eye, drawn over the
// finished frame so temporal filtering does not smear them away.
import { THREE, HEADER, unbounded, uniform, vec2, vec3, vec4 } from './gpu.js';
import { LIGHT_GLSL, NOISE_GLSL, pick } from './frame.js';
import { lerp, smoothstep } from './maths.js';

const COUNT = 14000;
const NEAR = [7, 9, 7], FAR = [38, 26, 38];
// With speeds in steps of 1/64, these periods move every drop a whole
// number of box lengths in both fields, keeping long showers precise.
const SPEED_STEPS = 64;
const PERIOD = NEAR.map((size, i) => size * FAR[i] * SPEED_STEPS);
const SPAN = 48, SCALE = 8, SIZE = SPAN * SCALE;

const SHELTER_GLSL = /* glsl */ `
uniform sampler2D uRoof; uniform vec3 uRoofGrid; uniform vec4 uRoofPath;
bool sheltered(vec3 world) {
  if (uRoofGrid.z == 0.0) return false;
  // The drop and the point where its path hits the roof share a texel.
  vec2 path = (world.xz + world.y * uRoofPath.xy) * uRoofPath.zw;
  vec2 uv = (path - uRoofGrid.xy) * uRoofGrid.z + 0.5;
  return world.y <= textureLod(uRoof, uv, 0.0).r;
}
`;

// Look along the rain at each convex face, filling between its edges one row
// at a time. Where shelters overlap, only the highest catches the rain.
function paintRoof(face, x, z, pixels) {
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
      pixels[k] = Math.max(pixels[k], lerp(low, high, t));
      painted = true;
    }
  }
  return painted;
}

export class Rain {
  constructor(habitat) {
    this.habitat = habitat;
    this.roof = uniform(null);
    this.path = uniform(vec4());
    this.grid = uniform(vec3(NaN, NaN, 0));
    this.amount = uniform(0); // share of the streaks in use
    this.velocity = uniform(vec3(0, -9, 0)); // metres a second
    this.displacement = uniform(vec3());
    this.depth = uniform(null);
    this.pixel = uniform(1);
    this.projection = uniform(null);
    this.depthOffset = uniform(vec2());
    this.output = uniform(vec2());
    const g = unbounded(new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: {
        ...pick('uCamera', 'uSH', 'uSunDir', 'uSunLight', 'uFarZ', 'uCloudy'),
        uViewProj: this.projection, uDepthOffset: this.depthOffset, uOutput: this.output,
        uRoof: this.roof, uRoofGrid: this.grid, uRoofPath: this.path,
        uVelocity: this.velocity, uDisplacement: this.displacement, uDepth: this.depth, uPerRadian: this.pixel,
      },
      vertexShader: `${HEADER}${NOISE_GLSL}${LIGHT_GLSL}${SHELTER_GLSL}
in vec3 position;
uniform mat4 uViewProj; uniform vec3 uCamera, uVelocity, uDisplacement;
uniform float uPerRadian, uCloudy;
out vec3 vColour, vDrop; out float vAlpha; out float vAcross;
void main() {
  gl_Position = vec4(0.0, 0.0, -9.0, 1.0);
  vec3 r = vec3(hash1(uint(gl_InstanceID) * 3u + 1u), hash1(uint(gl_InstanceID) * 3u + 2u), hash1(uint(gl_InstanceID) * 3u + 3u));
  vec3 box = mix(vec3(${NEAR}), vec3(${FAR}), step(0.35, r.x * 1.7 - floor(r.x * 1.7)));
  // Take speed from the low eight bits of the height seed. Otherwise
  // the higher drops all catch the lower ones in a single sheet.
  float variation = fract(r.y * 65536.0);
  float factor = round((0.8 + 0.4 * variation) * ${SPEED_STEPS}.0) / ${SPEED_STEPS}.0;
  vec3 v = uVelocity * factor;
  float speed = -v.y;
  // Wrap the drops round the eye.
  vec3 p = mod(r * box * 3.7 + uDisplacement * factor - uCamera, box) - 0.5 * box;
  float eye = length(p);
  if (eye <= 0.6 || eye >= 0.52 * box.x) return;
  // Don't let a drop that already struck the roof leave the far eave.
  if (sheltered(uCamera + p)) return;
  vec3 along = normalize(v);
  float stretch = (0.012 + 0.012 * r.z) * speed + 0.03;
  vec3 side = normalize(cross(along, p));
  float wide = 0.0016, least = 0.55 * eye / uPerRadian;
  p += along * stretch * position.y + side * position.x * max(wide, least);
  vDrop = uCamera + p;
  vAlpha = min(1.0, wide / least) * smoothstep(0.6, 4.0, eye) * smoothstep(0.52, 0.36, eye / box.x) * 0.20;
  vAcross = position.x;
  vColour = (skyLight(normalize(vec3(p.x, 1.5, p.z))) * 0.9 + uSunLight * 0.02 * (1.0 - uCloudy));
  gl_Position = uViewProj * vec4(p, 1.0);
}`,
      fragmentShader: `${HEADER}${SHELTER_GLSL}
in vec3 vColour, vDrop; in float vAlpha; in float vAcross;
uniform sampler2D uDepth;
uniform float uFarZ;
uniform vec2 uOutput, uDepthOffset;
out vec4 o;
void main() {
  // Test the whole slanted streak, including a crossing between endpoints.
  if (sheltered(vDrop)) discard;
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
    this.mesh.geometry.instanceCount = Math.ceil(COUNT * this.amount.value);
    const fall = 5 + 3.2 * Math.min(rate, 20) ** 0.3;
    this.velocity.value.set(0.8 * east, -fall, 0.8 * south);
  }

  // A change of wind steers the next step without moving earlier ones.
  advance(dt) {
    if (!this.amount.value) return;
    const d = this.displacement.value.addScaledVector(this.velocity.value, dt);
    d.x %= PERIOD[0];
    d.y %= PERIOD[1];
    d.z %= PERIOD[2];
  }

  // Drops fade by 20 m. Snap the 48 m patch in 8 m steps so the roof
  // stays fixed in the world and looking around never triggers an upload.
  shelter(eye) {
    const grid = this.grid.value, path = this.path.value, v = this.velocity.value;
    // Snap only the shelter slope. Its error over 20 m stays below half
    // a texel, avoiding a new texture for every weather interpolation.
    const slope = speed => Math.round(256 * speed / -v.y) / 256;
    const dx = slope(v.x), dz = slope(v.z);
    // Normalise each projection axis so the whole 20 m sphere still fits
    // in the patch even when the wind drives the rain almost sideways.
    const sx = 1 / Math.hypot(1, dx), sz = 1 / Math.hypot(1, dz);
    const x = Math.round((eye.x + eye.y * dx) * sx / 8) * 8;
    const z = Math.round((eye.z + eye.y * dz) * sz / 8) * 8;
    if (x === grid.x && z === grid.y && dx === path.x && dz === path.y) return;
    path.set(dx, dz, sx, sz);
    grid.set(x, z, 0);
    // Query the full snapped patch so every ray stays valid until it moves.
    const faces = this.habitat.nearbyRoofs(x / sx, z / sz, dx, dz, SPAN / (2 * sx), SPAN / (2 * sz));
    if (!faces.length) return;
    const roof = this.roof.value ??= new THREE.DataTexture(new Float32Array(SIZE * SIZE), SIZE, SIZE, THREE.RedFormat, THREE.FloatType);
    const pixels = roof.image.data;
    pixels.fill(0);
    const projected = new Float64Array(12);
    for (const face of faces) {
      for (let i = 0; i < 12; i += 3) {
        const y = face[i + 1];
        projected[i] = (face[i] + y * dx) * sx;
        projected[i + 1] = y;
        projected[i + 2] = (face[i + 2] + y * dz) * sz;
      }
      if (paintRoof(projected, x, z, pixels)) grid.z = 1 / SPAN;
    }
    if (grid.z) roof.needsUpdate = true;
  }

  draw(renderer, into, depth, { camera, viewProj, jitter, size }) {
    this.shelter(this.mesh.material.uniforms.uCamera.value);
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
