import { YARD } from '../ribbons.js';

// The left shoulder widens into a worn loop just before the hayfield.
// Each cross-section is [station, near edge, far edge], in metres.
export function turnout(line, ground) {
  const yards = [];
  function strip(surface, sections, soft = 0.82, plane = null) {
    const inner = sections.map(([s, d]) => line.at(s, d));
    const outer = sections.map(([s, , d]) => line.at(s, d));
    yards.push({ ring: [...inner, ...outer.reverse()].flat(), soft, plane, surface, clear: true });
  }

  // Ease the steep hillside into the worn pad. Leave the carriageway,
  // drainage and grade to the road ribbon that will be drawn over it.
  const [x, z] = line.at(4330), [a, b] = line.at(4351);
  const start = ground(x, z).y;
  const length = Math.hypot(a - x, b - z);
  const rise = (ground(a, b).y - start) / length;
  const dx = ((a - x) * rise + (b - z) * 0.05) / length;
  const dz = ((b - z) * rise - (a - x) * 0.05) / length;
  strip(YARD.bare, [
    [4330, 5.6, 5.9],
    [4335, 5.6, 10.6],
    [4341, 5.6, 10.3],
    [4350, 5.6, 9],
    [4354, 5.6, 6],
  ], 2.1, [start - x * dx - z * dz - 0.16, dx, dz]);

  // Loose gravel fans out from the seal. The grass between the entrance
  // and exit survives in two low tongues inside the arc of exposed soil.
  strip(YARD.gravel, [
    [4314, 3.4, 3.6],
    [4321, 3.4, 4.1],
    [4326, 3.4, 3.9],
    [4334, 3.4, 4.8],
    [4339, 3.4, 4.2],
    [4343, 3.4, 4.4],
    [4348, 3.4, 5.4],
    [4354, 3.4, 4.8],
    [4361, 3.4, 4.4],
    [4369, 3.4, 3.6],
    [4376, 3.4, 3.5],
  ]);
  strip(YARD.dirt, [
    [4321, 3.8, 4.1],
    [4329, 3.6, 5.4],
    [4332, 3.5, 7.2],
    [4334, 3.8, 8.7],
    [4336, 5.1, 10.4],
    [4338, 6.4, 10.4],
    [4341, 6.7, 10.6],
    [4343, 6.4, 10.1],
    [4345, 5.4, 9.8],
    [4347, 4.1, 7.4],
    [4350, 4, 6],
    [4354, 4.3, 4.8],
  ]);
  strip(YARD.dirt, [
    [4345, 8.5, 9.5],
    [4347, 8.3, 9.7],
    [4350, 8, 9.1],
    [4351, 6.7, 8.5],
    [4352, 5.1, 7.7],
    [4354, 4.7, 5.2],
  ]);
  // Paired wheel paths through the clay, breaking up towards the pole.
  const arc = [[4329, 4.4], [4333, 6], [4337, 8], [4340, 8.5], [4343, 8.3], [4346, 6.7], [4349, 5.2]];
  for (const wheel of [-0.8, 0.8]) {
    strip(YARD.gravel, arc.map(([s, d]) => [s, d + wheel - 0.09, d + wheel + 0.09]));
  }
  strip(YARD.dirt, [[4355, 10.2, 10.5], [4359, 11, 11.7], [4362, 12.3, 12.5]]);
  strip(YARD.dirt, [[4364, 14, 14.3], [4368, 15.4, 15.9], [4370, 16.5, 16.8]]);
  return yards;
}

// Keep the warm clay and loose chips local to the outside of this bend.
// The offset is from the tangent at the middle of the pad.
export const turnoutDust = `
          if (xz.y > 53.0 && xz.y < 107.0 && kind.b + kind.g > 0.01) {
            float outwards = dot(xz - vec2(140.2, 73.65), vec2(0.83, 0.56));
            if (outwards > 0.0 && outwards < 17.0) {
              float dust = smoothstep(53.0, 66.0, xz.y) * (1.0 - smoothstep(91.0, 107.0, xz.y));
              float grit = valueNoise(xz * 2.4) * 0.44 + valueNoise(xz * 22.0) * 0.56;
              float wornEdge = smoothstep(0.32, 0.68, grit + 0.24 * (patchy - 0.5));
              vec3 clay = vec3(0.39, 0.192, 0.085) * (0.48 + 0.87 * grit + 0.16 * patchy);
              clay += vec3(0.11, 0.095, 0.075) * smoothstep(0.71, 0.9, grit);
              roadColour = mix(roadColour, clay, dust * (0.65 * kind.b + 0.82 * kind.g));
              // Interrupt the smooth edge of the worn sweep with stubble.
              float fringe = 4.0 * kind.a * (1.0 - kind.a);
              roadColour = mix(roadColour, made * vec3(1.16, 0.94, 0.74), dust * fringe * 0.74 * (1.0 - wornEdge));
            }
          }
`;
