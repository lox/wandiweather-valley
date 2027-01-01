// The verges belong to the hill. Only the race markings follow a chosen
// descent, each post facing a rider arriving from up the hill.
import { Built } from './built.js';
import { DENSITY, acrossTrail, slab } from './bike-obstacles.js';
import { trailPines } from './bike-pines.js';
import { CAMERA_GLSL, LIGHT_GLSL, NOISE_GLSL, frame } from './frame.js';
import { HEADER, THREE, unbounded } from './gpu.js';
import { PAINT_GLSL, SURFACE_GLSL } from './ground.js';
import { GALVANISED, Place, chance, log, paint } from './joinery.js';
import { clamp, smoothstep } from './maths.js';
import { obstacleMeshes } from './obstacle-meshes.js';
import { SHADOW_GLSL } from './shadows.js';
import { Solid } from './solid.js';
import { TyreMarks } from './tyre-marks.js';

const BLACK = paint(0.012, 0.015, 0.018), WHITE = paint(0.88, 0.85, 0.78);
const AMBER = paint(1, 0.46, 0.026);

// A small sheet in the same format as the landmarks. Distances are from
// this run's finish rather than surveyed distances to park exits.
function lettering(trail) {
  const size = [1024, 1024], at = {};
  const canvas = new OffscreenCanvas(...size);
  const ink = canvas.getContext('2d');
  ink.fillStyle = '#1b2023';
  ink.fillRect(0, 0, ...size);
  ink.textAlign = 'center';
  ink.fillStyle = '#fec55c';
  ink.font = 'bold 46px sans-serif';
  ink.fillText('M Y S T I C     /     S T A R T', 512, 84);
  ink.fillStyle = '#fff8ea';
  ink.font = '900 118px sans-serif';
  ink.fillText(trail.name.toUpperCase(), 512, 218, 940);
  at.start = [8, 8, 1008, 260, 1.12, 0.29];
  ink.font = '900 96px sans-serif';
  ink.fillText('FINISH', 240, 388);
  at.finish = [8, 294, 464, 126, 0.48, 0.13];
  ink.font = 'bold 60px sans-serif';
  for (let d = 250, i = 0; d < trail.length - trail.start; d += 250, i++) {
    const x = 256 * (i % 4), y = 440 + 96 * Math.floor(i / 4);
    ink.fillText(`${d} m`, x + 128, y + 68, 225);
    at[d] = [x + 4, y + 4, 248, 88, 0.32, 0.114];
  }
  const texture = new THREE.Texture(canvas);
  texture.flipY = false;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return { texture, size, at };
}

function badge(p, grade) {
  p.box([-0.135, -0.135, 0], [0.135, 0.135, 0.012], WHITE);
  const y = 0.014;
  if (grade === 'green') {
    const edge = Array.from({ length: 24 }, (_, i) => [0.108 * Math.cos(i * Math.PI / 12), 0.108 * Math.sin(i * Math.PI / 12), y]);
    p.face(edge, paint(0.013, 0.42, 0.11));
  } else if (grade === 'blue') {
    p.face([[-0.105, -0.105, y], [0.105, -0.105, y], [0.105, 0.105, y], [-0.105, 0.105, y]], paint(0.008, 0.19, 0.69));
  } else {
    const w = grade === 'double' ? 0.054 : 0.098;
    for (const x of grade === 'double' ? [-0.061, 0.061] : [0]) p.face([[x - w, 0, y], [x, -0.115, y], [x + w, 0, y], [x, 0.115, y]], BLACK);
  }
}

// Timber marker with a galvanised cap and two through-bolts.
function marker(p, distance, grade, label, side, turn) {
  if (label === 'Tabletop') {
    // The first glimpse of both striped caps shows where the lip levels.
    p.turned(0, 0, [[0.039, -0.32], [0.039, 0.23]], BLACK, 8);
    p.turned(0, 0, [[0.039, 0.23], [0.039, 0.32]], WHITE, 8);
    p.turned(0, 0, [[0.039, 0.32], [0.039, 0.47], [0.03, 0.48], [0, 0.48]], AMBER, 8);
    return;
  }
  const gate = label === 'start' || label === 'finish';
  const high = gate ? 1.62 : 1.28;
  const r = gate ? 0.094 : 0.065;
  const wood = log(0.16, 0.105, 0.056, 255 * chance(distance), 0.52);
  p.box([-r, -0.58, -r], [r, high, r], wood);
  p.box([-r - 0.004, high - 0.045, -r - 0.004], [r + 0.004, high + 0.004, r + 0.004], GALVANISED);
  const board = p.on(0, high - 0.27, r);
  if (turn) {
    board.box([-0.255, -0.162, 0], [0.255, 0.162, 0.024], BLACK);
    for (const x of [-0.10, 0.10]) {
      for (const d of [-1, 1]) {
        const points = [[-0.107, 0.133], [-0.005, 0.133], [0.1, 0], [0, 0]];
        board.face(points.map(([u, v]) => [x + turn * u, d * v, 0.028]), AMBER);
      }
    }
  } else {
    badge(board, grade);
    if (label) {
      const [, , , , w, h] = p.site.signs.at[label];
      const x = label === 'start' ? side * (w / 2 - 0.13) : 0;
      const panel = board.on(x, -0.15 - h / 2, 0);
      panel.box([-w / 2, -h / 2, 0], [w / 2, h / 2, 0.038], BLACK);
      panel.sign(label, 0, 0, 0.041);
      if (label === 'finish') {
        for (let i = 0; i < 8; i++) {
          const y = -0.14 - i * 0.076;
          const l = i % 2 ? -0.076 : 0;
          panel.box([-0.076, y, 0], [0.076, y + 0.076, 0.005], BLACK);
          panel.box([l, y, 0.005], [l + 0.076, y + 0.076, 0.009], WHITE);
        }
      }
    }
  }
  for (const d of [-1, 1]) board.tube([[0, 0.112 * d, 0], [0, 0.112 * d, turn ? 0.034 : 0.02]], 0.01, GALVANISED, 6);
}

function posts(trail, signs) {
  const groups = new Map();
  const post = (s, side, label, turn = 0) => {
    const key = Math.floor(s / 128);
    if (!groups.has(key)) groups.set(key, new Solid());
    const margin = label === 'Tabletop' ? 0.13 : 0.38;
    const at = trail.at(s, side * (trail.at(s).half + margin));
    const heading = trail.at(Math.max(0, s - 4)).heading + Math.PI + side * 0.19;
    const p = new Place({ coarse: groups.get(key), signs }, [at.x, at.y, at.z], heading);
    marker(p, s, trail.grade, label, side, turn);
  };
  post(trail.start + 3, -1, 'start');
  post(trail.start + 3, 1);
  for (const side of [-1, 1]) post(trail.length, side, 'finish');
  for (const { type, distance } of trail.features) {
    if (type === 'Tabletop') for (const side of [-1, 1]) post(distance, side, type);
  }
  for (let d = 250; d < trail.length - trail.start - 12; d += 250) post(trail.length - d, 1, d);
  // A warning on the outside of each tight bend. Leave room for the
  // countdown plates, and don't repeat a warning throughout a long turn.
  let last = trail.start + 3;
  for (let s = last + 12; s < trail.length - 9; s += 2) {
    const gap = trail.length - s;
    if (Math.abs(gap - 250 * Math.round(gap / 250)) < 6) continue;
    const { curvature } = trail.at(s);
    if (s - last >= 12 && Math.abs(curvature) > 0.09) {
      post(s, -Math.sign(curvature), null, Math.sign(curvature));
      last = s;
    } else if (s - last > 78) {
      post(s, -1);
      last = s;
    }
  }
  return Array.from(groups.values(), m => ({ ...m.arrays(), reach: 85 }));
}

// Loose shale and quartz. Grow a few larger, broken slabs beside the
// roughest stretches, keeping the centre of the tread free.
const STONE_VERTEX = /* glsl */ `${HEADER}${CAMERA_GLSL}${NOISE_GLSL}${PAINT_GLSL}
in vec3 position;
in vec4 stone;
out vec3 vRelative, vNormal;
flat out float vSeed;
// The DEM is smooth at this scale, but the painted lip can be sharp.
// Interpolate its cut across the same quarter-metre triangle as Terrain.
float cut(vec2 xz) {
  vec2 cell = floor(xz * 4.0), f = xz * 4.0 - cell, step_ = vec2(0.25);
  if (mod(cell.x + cell.y, 2.0) == 0.0) {
    cell.x += 1.0; f.x = 1.0 - f.x; step_.x = -step_.x;
  }
  vec2 p = cell * 0.25;
  if (f.x + f.y > 1.0) { p += step_; f = 1.0 - f; step_ = -step_; }
  float texel;
  vec2 uv = paintUv(p, texel);
  vec2 k = step_ / (texel * vec2(textureSize(uPaintShape, 0)));
  vec3 h = vec3(textureLod(uPaintShape, uv, 0.0).r, textureLod(uPaintShape, uv + vec2(k.x, 0), 0.0).r,
                textureLod(uPaintShape, uv + vec2(0, k.y), 0.0).r);
  return dot(vec3(1.0 - f.x - f.y, f), h);
}
void main() {
  gl_Position = vec4(0, 0, -9, 1);
  float reach = mix(14.0, 27.0, smoothstep(0.03, 0.14, stone.w));
  float fade = 1.0 - smoothstep(0.72 * reach, reach, distance(stone.xyz, uCamera));
  if (fade <= 0.0) return;
  float texel;
  vec2 uv = paintUv(stone.xz, texel);
  if (uv.x < 0.0) return;
  vec4 paint = textureLod(uPaintKind, uv, 0.0);
  if (paint.r > 0.1 || (stone.w > 0.065 && paint.a > 0.8)) return;
  vSeed = hash2(ivec2(stone.xz * 100.0));
  float angle = vSeed * 6.2832;
  mat2 spin = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
  vec3 p = position * (0.82 + 0.36 * hash1(uint(gl_VertexID) + uint(vSeed * 1024.0)));
  p.xz = spin * (p.xz * vec2(1, 0.55 + 0.45 * fract(vSeed * 8.0)));
  p.y *= 0.45 + 0.4 * fract(vSeed * 13.0);
  vRelative = fromCamera(stone.xyz) + p * stone.w * fade;
  vRelative.y += cut(stone.xz) - 0.07 * stone.w;
  vNormal = normalize(p);
  gl_Position = uViewProj * vec4(vRelative, 1.0);
}`;

const STONE_FRAGMENT = /* glsl */ `${HEADER}${NOISE_GLSL}${LIGHT_GLSL}${SURFACE_GLSL}${SHADOW_GLSL}
uniform vec3 uCamera;
uniform float uWet, uFrame;
in vec3 vRelative, vNormal;
flat in float vSeed;
out vec4 o;
void main() {
  vec3 n = normalize(normalize(cross(dFdx(vRelative), dFdy(vRelative))) + 0.38 * vNormal);
  vec3 at = uCamera + vRelative;
  float mottle = fbm(at.xz * 22.0 + at.y * 6.0, length(fwidth(vRelative)) * 22.0);
  vec3 colour = mix(vec3(0.083, 0.047, 0.026), vec3(0.36, 0.157, 0.049), vSeed);
  if (vSeed > 0.86) colour = vec3(0.34, 0.29, 0.22);
  colour *= (0.52 + mottle) * (1.0 - 0.45 * uWet);
  float cloud = cloudSun(at), sun = cloud * ridgeSun(at.xz, 0.2);
  if (sun > 0.001) sun *= nearSun(at, n, length(vRelative), dither(gl_FragCoord.xy, uFrame));
  o = lightSurface(colour, n, normalize(-vRelative), sun, 0.44 + 0.38 * n.y, 0.0, 0.52 * uWet, bounceAt(at.xz, cloud, uWet), vec3(0.0));
}`;

const STEP = 12, SECTIONS = 24;

function gravel(uniforms) {
  const g = unbounded(new THREE.InstancedBufferGeometry());
  const vertices = [0, 0.87, 0], triangles = [];
  for (let i = 0; i < 7; i++) {
    const x = Math.cos(2 * Math.PI * i / 7), z = -Math.sin(2 * Math.PI * i / 7);
    vertices.push(0.65 * x, 0.72, 0.65 * z, x, 0.14, z, 0.72 * x, -0.86, 0.72 * z);
    const a = 1 + 3 * i, b = 1 + 3 * ((i + 1) % 7);
    triangles.push(0, a, b);
    for (let j = 0; j < 2; j++) triangles.push(a + j, a + j + 1, b + j, b + j, a + j + 1, b + j + 1);
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices), 3));
  g.setIndex(triangles);
  const data = new Float32Array(SECTIONS * STEP * DENSITY * 4);
  g.setAttribute('stone', new THREE.InstancedBufferAttribute(data, 4).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: STONE_VERTEX, fragmentShader: STONE_FRAGMENT });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  return mesh;
}

// Pick short sections by proximity. Free riding can turn back up the same
// line, run wide, or see through a hairpin to the next leg. Never seed
// detail from the odometer or the direction of travel.
function scatter(side, rider) {
  const { sections, viewer: { dem }, gravel, pines } = side;
  // Looking across the trail gives a crossing priority over this shoulder.
  // The painted mask in the shader also catches driveways and guided runs.
  const crossing = (trail, i, at) => acrossTrail(rider.ground?.line, trail, i, at);
  const near = [];
  for (const s of sections) {
    s.d2 = (s.x - rider.x) ** 2 + (s.z - rider.z) ** 2;
    if (s.d2 < 48 ** 2) near.push(s);
  }
  near.sort((a, b) => a.d2 - b.d2);
  const stone = gravel.geometry.attributes.stone, root = pines?.geometry.attributes.root;
  let count = 0, trees = 0;
  for (const { trail, start } of near.slice(0, SECTIONS)) {
    for (let i = start; i < Math.min(start + STEP, trail.length - 1); i++) {
      const { half, roughness } = trail.at(i);
      const key = i + trail.length;
      const pile = chance(Math.floor(key / 3));
      const large = slab(trail, i, half, roughness, pile);
      if (large && !crossing(trail, i, large) && !rider.ground?.seal?.(large.x, large.z)) {
        stone.setXYZW(count++, large.x, dem?.at(large.x, large.z) ?? large.y, large.z, large.radius);
      }
      for (let k = large ? 1 : 0; k < DENSITY; k++) {
        const seed = (key * DENSITY + k) * 5;
        if (chance(seed) > 0.16 + 0.3 * roughness + 0.56 * pile) continue;
        const radius = 0.016 + 0.045 * chance(seed + 1) ** 2;
        const offset = half * (0.76 + 0.29 * chance(seed + 2));
        const at = trail.at(i + chance(seed + 3), chance(seed + 4) < 0.5 ? offset : -offset);
        stone.setXYZW(count++, at.x, dem?.at(at.x, at.z) ?? at.y, at.z, radius);
      }
      // Clearings come in patches. Leave room for a timber post or a
      // rider's shoulder between the tread and the young trees.
      if (!root || chance(key) > 0.12 + 0.62 * chance(Math.floor(key / 7))) continue;
      const offset = half + 0.77 + 1.54 * chance(key + 0.1);
      const at = trail.at(i + chance(key + 0.2), chance(key + 0.3) < 0.5 ? offset : -offset);
      if (crossing(trail, i, at)) continue;
      const old = chance(key + 0.4) < 0.19;
      const height = old ? -0.22 - 0.21 * chance(key + 0.5) : 0.56 + 1.14 * chance(key + 0.5);
      root.setXYZW(trees++, at.x, dem.at(at.x, at.z), at.z, height);
    }
  }
  stone.needsUpdate = true;
  gravel.geometry.instanceCount = count;
  if (root) {
    root.needsUpdate = true;
    pines.geometry.instanceCount = trees;
  }
}

// Dry powder expands and hangs in the air. Wet clods break away under
// braking and fall straight back. Keep the underlying surface's alpha
// intact for contact shadows and the motion of the bike in post.js.
const SPRAY_VERTEX = /* glsl */ `${HEADER}${CAMERA_GLSL}${LIGHT_GLSL}${SHADOW_GLSL}
in vec2 position;
in vec4 centre, detail; // world, radius; age fraction, seed, dust flag, wetness
out vec2 vUv;
out vec4 vDetail;
out vec3 vLight;
void main() {
  vec3 p = fromCamera(centre.xyz), side = normalize(cross(p, vec3(0, 1, 0)));
  vec3 up = normalize(cross(side, p));
  gl_Position = uViewProj * vec4(p + (side * position.x + up * position.y) * centre.w, 1.0);
  vUv = position;
  vDetail = detail;
  float sun = cloudSun(centre.xyz) * ridgeSun(centre.xz, 0.15);
  if (sun > 0.01) sun *= nearSun(centre.xyz, vec3(0, 1, 0), length(p), detail.y);
  vLight = skyLight(vec3(0, 1, 0)) * 0.66 + uSunLight * sun / PI * (0.25 + 0.55 * uSunDir.y);
}`;

const SPRAY_FRAGMENT = /* glsl */ `${HEADER}${NOISE_GLSL}
in vec2 vUv;
in vec4 vDetail;
in vec3 vLight;
out vec4 o;
void main() {
  bool dust = vDetail.z > 0.5;
  float grain = valueNoise(vUv * 3.0 + vDetail.y * 43.0);
  float r = length(vUv) + 0.3 * (grain - 0.5);
  float a = (1.0 - smoothstep(dust ? 0.0 : 0.55, 0.92, r)) * (1.0 - vDetail.x);
  a *= dust ? (0.15 + 0.23 * grain) : 0.96;
  vec3 colour = dust ? vec3(0.48, 0.31, 0.157) : mix(vec3(0.24, 0.14, 0.074), vec3(0.066, 0.038, 0.023), vDetail.w);
  o = vec4(colour * vLight * a, a);
}`;

const MAX_SPRAY = 96;
function spray(uniforms) {
  const g = unbounded(new THREE.InstancedBufferGeometry());
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  for (const name of ['centre', 'detail']) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(4 * MAX_SPRAY), 4).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, vertexShader: SPRAY_VERTEX, fragmentShader: SPRAY_FRAGMENT,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.visible = mesh.frustumCulled = false;
  return mesh;
}

export class Trailside {
  constructor(viewer) {
    this.viewer = viewer;
  }

  open(trail, freeSteering = !trail) {
    this.close();
    this.trail = trail;
    const { viewer } = this;
    const uniforms = viewer.ground.material.uniforms;
    if (trail) {
      const signs = lettering(trail);
      this.texture = signs.texture;
      this.boards = new Built({ solids: posts(trail, signs), tiles: [], cables: [] }, signs.texture, uniforms);
      viewer.scene.add(this.boards.group);
      viewer.near.scene.add(this.boards.casters);
      viewer.near.forget();
      this.section = null;
    }
    const trails = trail ? [trail] : viewer.trails ?? [];
    this.obstacles = obstacleMeshes(viewer, trails);
    this.sections = [];
    for (const t of trails) {
      for (let start = 0; start < t.length; start += STEP) {
        const { x, z } = t.at(Math.min(start + STEP / 2, t.length));
        this.sections.push({ trail: t, start, x, z });
      }
    }
    if (this.sections.length) {
      this.gravel = gravel(uniforms);
      viewer.scene.add(this.gravel);
      if (viewer.trees?.shared && viewer.dem) {
        this.pines = trailPines(viewer, SECTIONS * STEP);
        viewer.scene.add(this.pines);
        viewer.near.scene.add(this.pines.caster);
        viewer.near.forget();
      }
      this.anchor = null;
    }
    this.marks = new TyreMarks(uniforms, freeSteering ? viewer.meadow?.litter?.patches : null);
    this.spray = spray(uniforms);
    viewer.scene.add(this.marks, this.spray);
    this.particles = [];
    this.fall = null;
    this.x = this.z = null;
    this.retry = this.distance = this.carry = this.seed = 0;
  }

  close() {
    if (!this.marks) return;
    this.obstacles?.dispose();
    this.obstacles = null;
    if (this.trail) {
      this.viewer.scene.remove(this.boards.group);
      this.viewer.near.scene.remove(this.boards.casters);
      this.viewer.near.forget();
      for (const { mesh } of this.boards.blocks) mesh.geometry.dispose();
      this.boards.blocks[0].mesh.material.dispose();
      this.boards.blocks[0].shade.material.dispose();
      this.texture.dispose();
      this.trail = null;
    }
    if (this.pines) {
      this.viewer.near.scene.remove(this.pines.caster);
      this.viewer.near.forget();
      this.pines.caster.material.dispose();
    }
    for (const m of [this.pines, this.gravel, this.marks, this.spray]) {
      if (!m) continue;
      this.viewer.scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    this.boards = this.texture = this.gravel = this.pines = this.marks = this.spray = this.sections = null;
  }

  update(p, dt, wet = 0) {
    let cut = this.retry !== p.retry || p.distance < this.distance || p.distance - this.distance > 5;
    if (this.trail) {
      const section = Math.floor((p.race?.distance ?? p.distance) / STEP) * STEP;
      if (section !== this.section) {
        this.section = section;
        for (const { mesh, shade, box, reach } of this.boards.blocks) mesh.visible = shade.visible = box.distanceToPoint(p) < reach;
      }
    } else {
      // A relocation in the valley need not change the odometer.
      if (this.x !== null && Math.hypot(p.x - this.x, p.z - this.z) > 5) cut = true;
      this.x = p.x;
      this.z = p.z;
    }
    if (this.gravel && (!this.anchor || Math.hypot(p.x - this.anchor.x, p.z - this.anchor.z) > 5)) {
      this.anchor = { x: p.x, z: p.z };
      this.obstacles?.update(p);
      scatter(this, p);
    }
    if (cut) {
      this.particles.length = this.carry = this.spray.geometry.instanceCount = 0;
      this.spray.visible = false;
    }
    this.retry = p.retry;
    this.distance = p.distance;
    // On a timed run the signs follow the course, the tyres can leave it.
    this.marks.update(p.race ? null : this.trail, p, dt, wet, cut);
    if (dt > 0) this.roost(p, dt, wet);
  }

  roost(p, dt, wet) {
    const { particles, spray } = this;
    const { centre, detail } = spray.geometry.attributes;
    // The rider and bar hit the dirt together about 0.4 s into a fall.
    // Throw a single fan from the contact side even with the tyres stopped.
    const hit = p.fall && p.fall !== this.fall && p.fall.elapsed >= 0.4 ? p.fall : null;
    if (hit) this.fall = hit;
    const strength = hit ? hit.power : clamp(p.skid + p.impact / 5);
    const loose = !hit && p.tread?.rear ? 0 : 1 - (p.seal ?? 0);
    const rate = loose * p.speed * smoothstep(1.5, 7, p.speed) * (1.9 + 14 * strength);
    const slip = p.yawSlip ?? 0;
    const dx = Math.sin(p.heading), dz = -Math.cos(p.heading);
    const back = (hit ? -0.45 : 0.63) * Math.cos(p.pitch);
    const across = hit ? hit.side * 0.45 : 0;
    const originX = p.x - back * Math.sin(p.heading + slip) - dz * across;
    const originY = p.y - back * Math.tan(p.pitch) - across * (p.bank ?? 0) + 0.05;
    const originZ = p.z + back * Math.cos(p.heading + slip) + dx * across;
    const kick = hit ? hit.side * (0.5 + strength) : -0.6 * p.speed * Math.sin(slip);
    const emit = hit ? loose * (14 + 26 * strength) : rate * dt;
    this.carry = Math.min(this.carry + (p.airborne ? 0 : emit), MAX_SPRAY - particles.length);
    // Release between frames so grit forms a ribbon at low frame rates.
    while (this.carry >= 1) {
      this.carry--;
      const k = this.seed++ * 6;
      const dust = chance(k) < 0.55 * (1 - wet);
      const age = hit ? hit.elapsed - 0.4 : this.carry / rate;
      const spread = hit ? 0.72 * (chance(k + 5) - 0.5) : 0;
      const travel = (age * (hit ? hit.slide : p.speed) + spread) * Math.cos(p.pitch);
      const side = (chance(k + 1) - 0.5) * (1.5 + 4 * strength) + kick;
      const lift = (0.36 + chance(k + 2)) * (dust ? 0.72 : 1.6 + strength);
      const toss = hit ? spread - 0.25 * hit.slide : dust ? 0.28 : 0.5 + strength;
      const { x, y, z } = frame.uWind.value;
      particles.push({
        x: originX - dx * travel, y: originY - travel * Math.tan(p.pitch), z: originZ - dz * travel,
        vx: -dx * toss - dz * side + (dust ? x * z * 0.12 : 0),
        vz: -dz * toss + dx * side + (dust ? y * z * 0.12 : 0),
        lift, dust, wet, seed: chance(k + 3), age: age - dt,
        life: dust ? 0.45 + 0.43 * chance(k + 4) : 2 * lift / 9.81,
      });
    }
    let n = 0;
    for (const q of particles) {
      const t = q.age += dt;
      if (t >= q.life) continue;
      const radius = q.dust ? 0.07 + t * (0.28 + 0.33 * q.seed) : 0.009 + 0.018 * q.seed;
      centre.setXYZW(n, q.x + q.vx * t, q.y + q.lift * t - (q.dust ? 0 : 4.905 * t * t), q.z + q.vz * t, radius);
      detail.setXYZW(n, t / q.life, q.seed, Number(q.dust), q.wet);
      particles[n++] = q;
    }
    particles.length = spray.geometry.instanceCount = n;
    spray.visible = n > 0;
    centre.needsUpdate = detail.needsUpdate = n > 0;
  }
}
