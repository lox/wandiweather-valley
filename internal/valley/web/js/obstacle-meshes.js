// Fallen branches and fractured shale on the tread. Use the park's
// weathered timber and broken stone materials, batched by hillside tile.
import { Built } from './built.js';
import { Place, chance, log } from './joinery.js';
import { MATERIAL, Solid, skin } from './solid.js';
import { trailObstacles } from './trail-obstacles.js';

function shale(p, { distance, height, radius }, ground) {
  const seed = chance(distance + 0.32);
  const tone = seed < 0.22 ? [0.35, 0.29, 0.19] : [0.15, 0.11, 0.079];
  const stone = skin(MATERIAL.concrete, tone, { opening: 1, seed: 255 * seed });
  const crown = [0, height, 0];
  const rim = [], foot = [];
  for (let i = 0; i < 7; i++) {
    const k = i + distance * 17;
    const angle = 2 * Math.PI * (seed + (i + 0.24 * chance(k)) / 7);
    const x = radius * Math.cos(angle), z = -radius * Math.sin(angle);
    const wide = 0.5 + 0.24 * chance(k + 0.5);
    rim.push([x * wide, ground(x * wide, z * wide) + height * (0.52 + 0.4 * chance(k + 0.3)), z * wide]);
    foot.push([x, ground(x, z) - 0.23 * height, z]);
  }
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length;
    p.face([crown, rim[i], rim[j]], stone);
    p.face([rim[i], foot[i], foot[j], rim[j]], stone, { ao: [0.85, 0.35, 0.35, 0.85] });
  }
}

function deadwood(p, { kind, distance, offset, dx, dz, height, radius }, ground, heading) {
  const u = dx * Math.cos(heading) + dz * Math.sin(heading);
  const v = dz * Math.cos(heading) - dx * Math.sin(heading);
  const thick = kind === 'log', age = chance(distance + 0.32);
  const span = Math.hypot(u, v), verge = Math.sign(offset);
  const bark = tone => log((0.096 + age * 0.067) * tone, (0.047 + age * 0.07) * tone, (0.023 + age * 0.072) * tone, age * 255, age);
  const core = log(0.44, 0.25, 0.105, age * 255);
  const at = (t, across, up) => {
    const x = u * t - v * across * radius / span, z = v * t + u * across * radius / span;
    return [x, ground(x, z) + up * radius, z];
  };
  // The trunk bends slightly as it tapers away from the verge. Keep
  // the crown at the centre at the exact height used by the suspension.
  const sides = thick ? 12 : 8;
  const taper = (thick ? 0.11 : 0.25) + 0.09 * age;
  const rings = [-1, -0.71, -0.36, 0, 0.41, 0.74, 1].map(t => {
    const bend = t === 0 ? 0 : 0.25 * Math.sin(t * 4.5) * verge + 0.19 * (chance(distance + t) - 0.5);
    const width = 1 + taper * verge * t;
    return Array.from({ length: sides }, (_, i) => {
      const a = 2 * Math.PI * i / sides;
      const r = width * (1 + 0.12 * Math.sin(a * 3) * Math.cos(t * 6 + age));
      const split = Math.abs(t) === 1 ? (chance(distance * 9 + i + t * 14) - 0.5) * 0.68 * radius / span : 0;
      return at(t + split, bend + r * Math.sin(a), height / radius - 1 + r * Math.cos(a));
    });
  });
  p.face(rings[0].slice().reverse(), core);
  p.face(rings.at(-1), core);
  // The bark comes away in long strips. Break up the grain around
  // the knot with an exposed slash of sapwood.
  const scar = age < 0.5 ? 1 : sides - 1;
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const shell = bark(0.66 + 0.76 * chance(distance * 9 + i));
    for (let k = 1; k < rings.length; k++) {
      const a = rings[k - 1], b = rings[k];
      if (i === scar && k === (verge > 0 ? 4 : 3)) {
        p.face([a[j], b[j], a[i]], core);
        p.face([b[i], a[i], b[j]], shell);
      } else {
        p.face([a[j], b[j], b[i], a[i]], shell);
      }
    }
  }
  // Keep the fork low and on the verge side of the break. Its
  // silhouette stands clear of the trunk from up the hill.
  const reach = thick ? 4.2 + age : 6.2 + 1.6 * age;
  const joint = at(0.44 * verge, 0.58 * reach, 0.78);
  p.tube([at(0.21 * verge, 0, 0.42), [...joint, radius * 0.29],
    [...at(0.78 * verge, reach, 0.53), radius * 0.14]], radius * 0.46, bark(0.89), 6);
  p.tube([joint, [...at(0.33 * verge, reach * 0.94, 1.02), radius * 0.09]], radius * 0.22, bark(1.24), 6);
}

export function obstacleMeshes(viewer, trails) {
  const tiles = new Map();
  for (const trail of trails) {
    for (const f of trailObstacles(trail, viewer.trails)) {
      const key = Math.floor(f.x / 64) * 4096 + Math.floor(f.z / 64);
      if (!tiles.has(key)) tiles.set(key, new Solid());
      const { heading } = trail.at(f.distance);
      const p = new Place({ coarse: tiles.get(key) }, [f.x, f.y, f.z], heading + Math.PI);
      const ground = (x, z) => trail.at(f.distance - z, f.offset + x).y - f.y;
      if (f.kind === 'rock') shale(p, f, ground);
      else deadwood(p, f, ground, heading);
    }
  }
  if (!tiles.size) return null;
  const solids = Array.from(tiles.values(), tile => ({ ...tile.arrays(), reach: 52 }));
  const { blocks, group, casters } = new Built({ solids, tiles: [], cables: [] }, null, viewer.ground.material.uniforms);
  viewer.scene.add(group);
  viewer.near.scene.add(casters);
  viewer.near.forget();
  return {
    update(p) {
      for (const { mesh, shade, box, reach } of blocks) mesh.visible = shade.visible = box.distanceToPoint(p) < reach;
    },
    dispose() {
      viewer.scene.remove(group);
      viewer.near.scene.remove(casters);
      viewer.near.forget();
      for (const { mesh } of blocks) mesh.geometry.dispose();
      blocks[0].mesh.material.dispose();
      blocks[0].shade.material.dispose();
    },
  };
}
