// The town sign and painted heritage panels, drawn in panel coordinates.
const green = '#276154',
  ink = '#963e2d',
  cream = '#e8ce89';

function shape(c, path, colour, line, width) {
  const p = new Path2D(path);
  if (colour) {
    c.fillStyle = colour;
    c.fill(p);
  }
  if (line) {
    c.lineWidth = width;
    c.strokeStyle = line;
    c.stroke(p);
  }
  return p;
}

// Fit visible ink, so a substitute local font keeps both words on the board.
function text(c, words, font, colour, x, y, w, h) {
  c.save();
  c.font = font;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  const m = c.measureText(words);
  c.translate(x, y);
  c.scale(w / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight), h / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
  c.fillStyle = colour;
  c.fillText(words, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
  c.restore();
}

function gradient(c, top, bottom, y, end) {
  const g = c.createLinearGradient(0, y, 0, end);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  return g;
}

function bolts(c, x, y, w, r) {
  for (const at of [x, w - x]) {
    c.beginPath();
    c.arc(at, y, r, 0, Math.PI * 2);
    c.fillStyle = '#645642';
    c.fill();
    c.fillStyle = '#f5dfb2';
    c.fillRect(at - r * 0.5, y - r * 0.65, r, r * 0.6);
  }
}

function town(c) {
  const top = 'M0 14 C76 -17 142 14 245 9 V100 H0 Z';
  shape(c, top, gradient(c, '#28384a', '#253c50', 0, 100));
  // Approximate the small six-sprig Alpine Shire device from the guide.
  c.save();
  c.translate(35, 59);
  for (const colour of ['#0095aa', '#4e9b57', '#9eb754', '#d59342', '#1a81a6', '#3296b8']) {
    c.rotate(Math.PI / 3);
    shape(c, 'M-3.4 -5 Q-1 -2 3.4 -5 L0 0 Z', '#bac3c1');
    for (let i = 0; i < 2; i++) {
      c.translate(0, -5);
      shape(c, 'M-0.5 0 Q-6.2 -0.2 -5.4 -5 Q-0.8 -5 -0.5 0 M0.5 0 Q6.2 -0.2 5.4 -5 Q0.8 -5 0.5 0', colour);
    }
    shape(c, 'M0 -1 Q-4 -4 0 -8 Q4 -4 0 -1', colour);
    c.translate(0, 10);
  }
  c.restore();
  text(c, 'Wandiligong', '600 80px "Gill Sans", Arial, sans-serif', '#e2e6dd', 74, 46, 149, 24);
}

function blade(c) {
  c.fillStyle = '#e1ddc9';
  c.fillRect(0, 0, 175, 25);
  text(c, 'DUNPHYS HILL', '600 50px Arial, sans-serif', '#33352f', 9, 5, 157, 15);
  bolts(c, 3, 12.5, 175, 0.7);
}

function plaque(c) {
  c.fillStyle = gradient(c, cream, '#dbc381', 0, 61);
  c.fillRect(0, 0, 177, 61);
  const narrow = 'bold 70px Georgia, serif';
  text(c, 'NATIONAL', narrow, green, 7, 8, 88, 20);
  text(c, 'TRUST', narrow, green, 106, 8, 64, 20);
  text(c, 'Classified Landscape', 'bold 60px "Arial Narrow", Arial, sans-serif', green, 6, 32, 165, 22);
  bolts(c, 3.5, 30, 177, 1.5);
}

// Each capital is sheared along the arc. The first and last drop farther
// than the rest, framing the sides of the painted scene.
function title(c) {
  const xs = [6, 32, 46, 62, 78, 86, 100, 108, 124, 139, 154, 171];
  const rise = (x) => 18 + 30 * ((x - 88) / 82) ** 2;
  Array.from('WANDILIGONG').forEach((letter, i) => {
    const l = xs[i],
      r = xs[i + 1] - 1.55,
      y = rise(l),
      dy = rise(r) - y;
    c.save();
    c.transform(1, dy / (r - l), 0, 1, l, y);
    const h = i === 0 || i === 10 ? 56 : 36;
    const face = 'bold 100px Georgia, "Times New Roman", serif';
    text(c, letter, face, '#f7e5a4', 0.8, 1.7, r - l, h);
    text(c, letter, face, '#603828', 0.5, 1.0, r - l, h);
    text(c, letter, face, ink, 0, 0, r - l, h);
    c.restore();
  });
}

function valley(c, random) {
  c.fillStyle = gradient(c, '#89b3bd', '#d2d4b6', 64, 133);
  c.fillRect(0, 60, 177, 174);
  shape(c, 'M18 120 L57 85 73 90 83 88 98 94 112 102 131 97 163 108 V170 H18 Z', '#769e99');
  shape(c, 'M18 104 L61 121 108 130 145 106 169 105 V180 H18 Z', '#5a8874');
  c.fillStyle = gradient(c, '#8daf7d', '#649478', 143, 223);
  c.fillRect(0, 147, 177, 86);
  shape(c, 'M10 159 Q70 166 161 143 L161 154 Q55 173 10 193 Z', '#a5b574');

  // Broken dabs of ochre, pale olive and shadow give the trees depth even
  // when the entire scene is reduced to a few dozen pixels across.
  function tree(x, y, h, r) {
    c.save();
    c.translate(x, y);
    c.scale(r, h);
    shape(c, 'M-0.06 0 L0 -0.94 0.05 0 M-0.02 -0.11 L-0.63 -0.64 0 -0.23 M0 -0.2 L0.65 -0.68 0 -0.31', '#635d49');
    for (const [dx, dy, spread] of [
      [-0.48, -0.44, 0.63],
      [0.45, -0.51, 0.58],
      [0, -0.72, 0.65],
    ]) {
      for (let i = 0; i < 95; i++) {
        const angle = random() * Math.PI * 2,
          radius = Math.sqrt(random());
        const u = radius * Math.sin(angle),
          v = radius * Math.cos(angle);
        const level = Math.min(3, Math.max(0, Math.floor(1 + random() * 1.5 - u - v * 1.6)));
        c.fillStyle = ['#4a6b51', '#77894f', '#aa9e55', '#cabc78'][level];
        c.beginPath();
        c.ellipse(dx + u * spread, dy + v * 0.25, 0.09 + random() * 0.12, 0.018 + random() * 0.04, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }
  tree(50, 151, 95, 36);
  tree(77, 155, 55, 23);
  tree(147, 152, 42, 17);
  tree(121, 160, 63, 23);
  tree(99, 161, 36, 14);

  // Two red gables beyond the green, a paling fence and the pale long shed.
  for (const [x, y, k] of [
    [122, 138, 0.88],
    [92, 136, 1.13],
  ]) {
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    shape(c, 'M0 8 L7 1 30 8 V16 L13 19 0 17 Z', '#bdad7c');
    shape(c, 'M1 8 L7 2 14 9 V19 L1 17 Z', '#844b39');
    shape(c, 'M-1 8 L7 0 24 0 33 7 14 10 7 2 Z', '#e0d7ac');
    shape(c, 'M14 10 L31 7 V16 L14 19 Z', '#9b7151');
    shape(c, 'M3 17 V10 L8 11 V18 Z M18 18 V11 L22 10 V17 Z', '#665645');
    c.restore();
  }
  for (let x = 59; x < 120; x += 4.6) {
    c.fillStyle = '#66654a';
    c.fillRect(x, 162 - 0.1 * (x - 59), 0.65, 5.5);
  }
  shape(c, 'M53 165 L123 158', null, '#655d44', 0.7);
  shape(c, 'M12 151 L24 136 74 147 73 161 32 170 10 165 Z', '#d2c698');
  shape(c, 'M12 149 L24 135 31 153 31 170 12 166 Z', '#9b8b69');
  shape(c, 'M23 135 L63 132 76 147 31 154 Z', '#e0dabc', '#9c986f', 0.7);
  for (let x = 32; x <= 71; x += 8) {
    c.fillStyle = '#817354';
    c.fillRect(x, 154 - (x - 32) * 0.16, 1, 15 - (x - 32) * 0.05);
  }
}

function heritage(c, random) {
  c.fillStyle = cream;
  c.fillRect(0, 0, 177, 251);
  shape(c, 'M10 41 V7 H167 V41 Q88 -18 10 41 Z', green);
  shape(c, 'M16 26 V12 H42 Z M161 26 V12 H135 Z', cream, '#f5e8b1', 1.4);
  shape(c, 'M17 24 V13 H37 Z M160 24 V13 H140 Z', null, green, 1);
  shape(c, 'M10 102 L14 102 16 119 18 101 31 81 32 76 Q88 38 151 77 V96 L167 104 V237 H10 Z', green);
  const arch = 'M17 226 V103 L32 81 Q89 42 150 82 L160 103 V226 Z';
  shape(c, arch, null, cream, 5);
  c.save();
  c.clip(new Path2D(arch));
  valley(c, random);
  c.restore();
  shape(c, arch, null, '#3c5c4e', 1.4);
  title(c);
  const script = 'bold 60px "Snell Roundhand", "Brush Script MT", cursive';
  text(c, 'A', script, '#87412f', 76, 164, 35, 20);
  text(c, 'valley through', script, '#87412f', 23, 178, 131, 34);
  text(c, 'time', script, '#87412f', 66, 204, 46, 16);
  text(c, 'WANDILIGONG PRESERVATION SOCIETY', '600 60px Arial, sans-serif', green, 12, 239, 153, 8);
  bolts(c, 4, 47, 177, 1.2);
  bolts(c, 4, 205, 177, 1.2);
}

// Repeatable fading, hairline streaks and mottling in the painted finish.
// The curved town sign keeps a clear alpha channel above its silhouette.
function weather(c, random, w, h) {
  c.globalCompositeOperation = 'source-atop';
  const fade = c.createLinearGradient(0, 0, w, h);
  fade.addColorStop(0, '#efe7c817');
  fade.addColorStop(0.57, '#ece9cb33');
  fade.addColorStop(1, '#dddebe1c');
  c.fillStyle = fade;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 9; i++) {
    c.fillStyle = i % 2 === 0 ? '#f5e8b515' : '#70492b10';
    c.fillRect(w * random(), h * random(), 0.25 + random(), 0.25 + random() * 2.5);
  }
}

const faces = {
  heritage: [177, 251, heritage],
  plaque: [177, 61, plaque],
  town: [245, 100, town],
  blade: [175, 25, blade],
};

export function paintSign(ctx, kind) {
  if (!Object.hasOwn(faces, kind)) throw Error('Unknown roadside sign: ' + kind);
  const [w, h, draw] = faces[kind];
  let seed = 782;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  ctx.save();
  try {
    ctx.setTransform(ctx.canvas.width / w, 0, 0, ctx.canvas.height / h, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);
    draw(ctx, random);
    if (kind === 'heritage' || kind === 'plaque') weather(ctx, random, w, h);
  } finally {
    ctx.restore();
  }
}
