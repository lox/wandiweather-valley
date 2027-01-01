// Cut stumps and young pines at the edge of the track. The same rings
// form the flared base of an old trunk and the slender stem of a sapling.
import { CAMERA_GLSL, LIGHT_GLSL, NOISE_GLSL, pick } from './frame.js';
import { HEADER, THREE, unbounded } from './gpu.js';
import { PAINT_GLSL, ROOT_GLSL } from './ground.js';
import { chance } from './joinery.js';
import { LEAF_LAYERS } from './leaves.js';
import { CAST_GLSL, SHADOW_GLSL } from './shadows.js';
import { TREE_LIGHT_GLSL, WIND_GLSL } from './trees.js';

const VERTEX = /* glsl */ `${HEADER}${CAMERA_GLSL}${NOISE_GLSL}${WIND_GLSL}${PAINT_GLSL}${ROOT_GLSL}${CAST_GLSL}
in vec3 position, detail; // surface coordinates, face (0 bark, 1 cut, 2 needles)
in vec4 root; // uncut terrain xyz, height (negative for stumps)
uniform sampler2D uGroundMap;
out vec3 vWorld, vNormal, vDetail;
out float vOpen;
flat out float vSeed;
void main() {
  gl_Position = vec4(0, 0, -9, 1);
  bool stump = root.w < 0.0, needles = detail.z > 1.5;
  if (stump && needles) return;
  float eye = distance(root.xyz, uCamera);
  if (eye >= 31.0) return;
  // Clearfell and plantation only. Reject a whole plant where another
  // track, a creek, a road or a large tree already claims the ground.
  ivec2 cell = ivec2((root.xz - vec2(-5120, -7680)) / 10.0);
  int kind = int(texelFetch(uGroundMap, cell, 0).r * 255.0 + 0.5);
  if (kind != 6 && kind != 7) return;
  float texel;
  vec2 uv = paintUv(root.xz, texel);
  if (uv.x < 0.0) return;
  vec4 cut = textureLod(uPaintShape, uv, 0.0);
  if (cut.b > 0.01 || textureLod(uPaintKind, uv, 0.0).a > 0.05) return;
  float fade = (1.0 - smoothstep(23.0, 31.0, eye)) * (1.0 - smoothstep(0.5, 0.9, rootCover(root.xz).r));
  if (fade <= 0.0) return;

  vDetail = detail;
  vSeed = hash2(ivec2(root.xz * 10.0));
  float angle = 2.0 * PI * vSeed;
  mat2 spin = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
  vec3 p = position;
  if (!needles) {
    float collar = max(0.0, 0.4 - p.y);
    float rib = 0.5 + 0.5 * cos(5.0 * 2.0 * PI * detail.x);
    float width = stump ? 0.52 + 0.16 * vSeed + collar * rib : 0.021 - 0.017 * p.y;
    p.xz *= width;
  }
  p.xz = spin * p.xz;
  float height = abs(root.w) * fade;
  vNormal = detail.z == 1.0 ? vec3(0, 1, 0) : normalize(vec3(p.x, needles ? 0.18 : 0.018, p.z));
  vOpen = clamp(0.46 + 0.26 * p.y + (needles ? 0.42 * length(p.xz) : 0.0), 0.2, 1.0);
  p *= height;
  if (!stump) {
    float bend = max(0.0, position.y);
    p = sway(p, windAt(root.xz), height, vec4(bend * bend, 0.0, 0.0, vSeed), vSeed);
  }
  vWorld = root.xyz + vec3(0, cut.r, 0) + p;
  #ifdef CASTING
    gl_Position = castPosition(vWorld);
  #else
    gl_Position = uViewProj * vec4(fromCamera(vWorld), 1.0);
  #endif
}`;

const FRAGMENT = /* glsl */ `${HEADER}${NOISE_GLSL}${LIGHT_GLSL}${SHADOW_GLSL}
uniform sampler2DArray uBarkA, uLeafInk;
uniform vec3 uCamera, uLeafMean[${LEAF_LAYERS}];
uniform float uFrame, uWet;
in vec3 vWorld, vNormal, vDetail;
in float vOpen;
flat in float vSeed;
${TREE_LIGHT_GLSL}
out vec4 o;
void main() {
  bool needles = vDetail.z > 1.5;
  vec3 albedo, n = normalize(vNormal), toEye = normalize(uCamera - vWorld);
  float noise = dither(gl_FragCoord.xy, uFrame);
  if (needles) {
    vec4 leaf = texture(uLeafInk, vec3(vDetail.xy, 2.0), -1.0);
    if (leaf.a < 0.42 || noise > smoothstep(0.4, 1.4, distance(uCamera, vWorld))) discard;
    vec3 green = mix(vec3(0.025, 0.071, 0.026), vec3(0.063, 0.127, 0.032), vSeed);
    albedo = green * pow(leaf.rgb, vec3(2.2)) / uLeafMean[2];
  } else if (vDetail.z > 0.5) {
    float ring = length(vDetail.xy) + 0.09 * valueNoise(5.0 * vDetail.xy + vSeed);
    albedo = vec3(0.23, 0.186, 0.139) * (0.82 + 0.14 * sin(ring * 48.0));
  } else {
    vec3 bark = pow(texture(uBarkA, vec3(vDetail.xy + vSeed, 2.0)).rgb, vec3(2.2));
    float grey = smoothstep(0.36, 0.8, valueNoise(vDetail.xy * vec2(21, 3) + vSeed * 24.0));
    albedo = mix(bark, vec3(0.158, 0.144, 0.122) * (0.52 + 4.5 * bark.g), grey);
  }
  float cloud = cloudSun(vWorld), sun = ridgeSun(vWorld.xz, 0.3) * cloud;
  vec3 bounce = bounceAt(vWorld.xz, cloud, uWet);
  if (sun > 0.001) sun *= nearSun(vWorld, n, distance(uCamera, vWorld), noise);
  o = treeLeaf(albedo * (1.0 - 0.36 * uWet), n, toEye, sun, vOpen, needles ? vec2(0.29, 0.33) : vec2(0.08, 0.0), bounce);
}`;

const MASK = /* glsl */ `${HEADER}
uniform sampler2DArray uLeafInk;
in vec3 vDetail;
out vec4 o;
void main() {
  if (vDetail.z > 1.5 && texture(uLeafInk, vec3(vDetail.xy, 2.0)).a < 0.42) discard;
  o = vec4(1.0);
}`;

export function trailPines(viewer, limit) {
  const g = unbounded(new THREE.InstancedBufferGeometry());
  const positions = [0, 1, 0], details = [0, 0, 1], indices = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16, r = 0.89 + 0.22 * chance(i % 16);
    const x = r * Math.cos(u * 2 * Math.PI), z = r * Math.sin(u * 2 * Math.PI);
    const top = 1 + 0.07 * x + 0.05 * chance(i % 16 + 21);
    positions.push(x, -0.58, z, x, 0.04, z, x, 0.41, z, x, top, z, x, top, z);
    details.push(u, -0.58, 0, u, 0.04, 0, u, 0.41, 0, u, 1, 0, x, z, 1);
    if (i) {
      const j = i * 5;
      indices.push(0, j, j + 5);
      for (let k = j - 4; k < j - 1; k++) indices.push(k, k + 1, k + 5, k + 1, k + 6, k + 5);
    }
  }
  // Spiralling sprays of the same needle texture as the taller pines.
  for (let i = 0; i < 44; i++) {
    const t = i / 44, angle = 2.4 * i, c = Math.cos(angle), s = Math.sin(angle);
    const span = (0.52 + 0.21 * chance(i)) * (1 - 0.87 * t);
    const j = positions.length / 3;
    for (const end of [0, 1]) for (const side of [-1, 1]) {
      const out = (end - 0.15) * span, across = side * span * 0.41;
      const y = 0.04 + 0.9 * t + end * span * (0.25 + 0.66 * t + 0.22 * chance(i + 20));
      positions.push(out * c - across * s, y, out * s + across * c);
      details.push(0.5 + 0.5 * side, 1 - end, 2);
    }
    indices.push(j, j + 1, j + 2, j + 1, j + 2, j + 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute('detail', new THREE.BufferAttribute(new Float32Array(details), 3));
  g.setAttribute('root', new THREE.InstancedBufferAttribute(new Float32Array(4 * limit), 4).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(indices);
  const uniforms = {
    ...viewer.ground.material.uniforms, ...viewer.trees.shared, ...pick('uWind', 'uTime', 'uGusts'),
    ...viewer.near.mob?.shared, ...viewer.near.moving?.shared,
  };
  const params = { vertexShader: VERTEX, uniforms, glslVersion: THREE.GLSL3, side: THREE.DoubleSide };
  const mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({ ...params, fragmentShader: FRAGMENT }));
  mesh.caster = new THREE.Mesh(g, new THREE.RawShaderMaterial({ ...params, colorWrite: false, defines: { CASTING: 1 }, fragmentShader: MASK }));
  mesh.frustumCulled = mesh.caster.frustumCulled = false;
  return mesh;
}
