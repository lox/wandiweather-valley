// Positions estimated from successive front views and side-camera passes.
// Metres from the start of Morses Creek Road, positive offsets to the left.
export const warnings = [
  [1796, 4.48, 'villageJunction'],
  [2869, 4.53, 'children'],
  [3317, 4.84, 'villageCrest'],
];
export const speedPairs = [
  [2133, 5.35, -5.3],
  [2996, 5.52, -5.75],
  [3669, 5.4, -5.25],
];

// A strip in the shared landmark atlas. Leave a gutter around each drawing.
export const villagePanels = {
  villageJunction: [16, 16, 384, 384, 0.87, 0.87],
  villageCrest: [416, 16, 384, 384, 0.84, 0.84],
  villageGiveWay: [816, 16, 440, 384, 0.88, 0.768],
  villageCamp: [1272, 16, 256, 384, 0.45, 0.675],
  villageFlag: [1552, 16, 480, 240, 1.08, 0.54],
};
const blades = {
  schoolRd: 'SCHOOL RD',
  schoolLane: 'SCHOOL LANE',
  smithyLane: 'SMITHY LANE',
  lardisLane: 'LARDIS LANE',
  williamsRd: 'WILLIAMS RD',
  growlersRd: 'GROWLERS CREEK RD',
  clarkesRd: 'CLARKES RD',
};
for (const [i, name] of Object.keys(blades).entries()) {
  const w = blades[name].length > 13 ? 1.67 : 1.25;
  villagePanels[name] = [16 + (i % 2) * 1016, 424 + Math.floor(i / 2) * 144, Math.round(600 * w), 120, w, 0.2];
}

function shape(c, path, fill, stroke, width) {
  const outline = new Path2D(path);
  c.fillStyle = fill;
  c.fill(outline);
  if (stroke) {
    c.lineWidth = width;
    c.lineJoin = 'round';
    c.strokeStyle = stroke;
    c.stroke(outline);
  }
}

const ink = '#161916',
  paper = '#e8e4d5';
function flag(c) {
  // White stars in a blue field, seen in the forecourt view.
  const red = '#b22b30';
  c.fillStyle = '#1b3164';
  c.fillRect(0, 0, 100, 100);
  for (const [colour, thin, wide] of [
    [paper, 4, 8],
    [red, 1.7, 4.3],
  ]) {
    c.strokeStyle = colour;
    c.lineWidth = thin;
    c.stroke(new Path2D('M0 0L50 50 M0 50L50 0'));
    c.lineWidth = wide;
    c.stroke(new Path2D('M25 0V50 M0 25H50'));
  }
  c.fillStyle = paper;
  for (const [x, y, r] of [
    [25, 75, 7],
    [75, 17, 4],
    [63, 44, 4],
    [75, 83, 4],
    [86, 38, 4],
    [80, 56, 2],
  ]) {
    c.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7,
        d = i % 2 ? 0.45 * r : r;
      c.lineTo(x + d * Math.sin(a), y - 2 * d * Math.cos(a));
    }
    c.fill();
  }
}

export function paintVillage(c, kind) {
  if (!Object.hasOwn(villagePanels, kind)) throw Error('Unknown village sign ' + kind);
  c.save();
  try {
    draw(c, kind);
  } finally {
    c.restore();
  }
}

function draw(c, kind) {
  const { width: w, height: h } = c.canvas;
  c.textAlign = 'center';
  c.fillStyle = ink;
  if (Object.hasOwn(blades, kind)) {
    c.fillStyle = paper;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#363635';
    c.font = 'bold 94px Arial,sans-serif';
    c.fillText(blades[kind], w / 2, 94, w - 64);
    for (const x of [14, w - 14]) c.fillRect(x, 56, 8, 8);
    return;
  }
  c.scale(w / 100, h / 100);
  if (kind === 'villageFlag') return flag(c);
  if (kind === 'villageGiveWay') {
    shape(c, 'M5 5H95L50 95Z', paper, '#be261a', 7);
    c.fillStyle = ink;
    c.font = 'bold 17px Arial,sans-serif';
    c.fillText('GIVE', 50, 32);
    c.fillText('WAY', 50, 50);
    return;
  }
  if (kind === 'villageCamp') {
    shape(c, 'M3 2H97V98H3Z', '#156795', paper, 4);
    shape(c, 'M15 62L47 22 39 12H45L50 18 55 12H61L53 22 85 62H57L50 40 43 62Z', paper);
    shape(c, 'M12 80L39 69V77H86V83H39V91Z', paper);
    return;
  }
  shape(c, 'M50 2L98 50 50 98 2 50Z', '#e3b62d', ink, 2.8);
  if (kind === 'villageCrest') {
    c.fillStyle = ink;
    c.font = 'bold 17px Arial,sans-serif';
    c.fillText('CREST', 50, 56, 68);
  } else if (kind === 'villageJunction') {
    shape(c, 'M46 20H56V80H46V55H23V45H46Z', ink);
  } else throw Error('Unknown village sign ' + kind);
}
