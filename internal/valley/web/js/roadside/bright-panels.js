// Atlas coordinates are local to Bright's strip. The last two entries are metres.
export const brightPanels = {
  bGrocer: [508, 344, 480, 120, 5.4, 1.35],
  bStop: [4, 4, 240, 240, 0.75, 0.75],
  bTree: [256, 4, 240, 240, 0.84, 0.84],
  bClear: [256, 256, 240, 240, 0.84, 0.84],
  bFifty: [508, 4, 240, 320, 0.6, 0.8],
  bChevron: [760, 4, 240, 300, 0.6, 0.75],
  bPark: [1012, 4, 180, 270, 0.4, 0.6],
  bBike: [1204, 4, 300, 300, 1, 1],
  bArrow: [1204, 316, 300, 100, 0.87, 0.29],
  bMystic: [1516, 328, 512, 128, 1.88, 0.47],
  bTurn: [1516, 4, 300, 300, 1, 1],
};

export function paintBright(ctx, kind) {
  ctx.scale(ctx.canvas.width / 100, ctx.canvas.height / 100);
  const black = '#1c201b',
    white = '#f1efe1',
    red = '#bf221b',
    yellow = '#f7b814';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.textAlign = 'center';
  function path(d, fill, stroke, width) {
    const shape = new Path2D(d);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(shape);
    }
    if (stroke) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.stroke(shape);
    }
  }
  function text(value, y, size, width, colour = black) {
    ctx.fillStyle = colour;
    ctx.font = 'bold ' + size + 'px Arial,sans-serif';
    ctx.fillText(value, 50, y, width);
  }
  if (kind === 'bGrocer') {
    // Painted commercial fascia, not a photo texture.
    ctx.fillStyle = white;
    ctx.fillRect(0, 0, 100, 100);
    ctx.scale(0.25, 1);
    ctx.font = 'bold 33px Arial,sans-serif';
    ctx.fillStyle = '#345c79';
    ctx.fillText('RITCHIES', 90, 63, 158);
    ctx.beginPath();
    ctx.ellipse(222, 51, 44, 32, -0.18, 0, 2 * Math.PI);
    ctx.fillStyle = '#cd283d';
    ctx.fill();
    ctx.font = 'italic bold 32px Arial,sans-serif';
    ctx.fillStyle = white;
    ctx.fillText('IGA', 222, 62);
    ctx.fillStyle = black;
    ctx.font = 'bold 25px Arial,sans-serif';
    ctx.fillText('LIQUOR', 329, 61);
    return;
  }
  if (kind === 'bMystic') {
    ctx.fillStyle = white;
    ctx.fillRect(0, 0, 100, 100);
    ctx.fillStyle = '#18436a';
    ctx.fillRect(0, 51, 100, 49);
    ctx.scale(0.25, 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = black;
    ctx.font = 'bold 35px Arial,sans-serif';
    ctx.fillText('MYSTIC    LANE', 44, 38, 274);
    path('M338 8 H352 L368 25 352 42 H338 L354 25Z', black);
    ctx.fillStyle = white;
    ctx.font = 'bold 21px Arial,sans-serif';
    ctx.fillText('MYSTIC VALLEY', 95, 71, 218);
    ctx.fillText('COTTAGES 200 M', 90, 94, 226);
    path('M338 59 H352 L368 76 352 93 H338 L354 76Z', white);
    path('M21 88 V62 H25 V78 H64 V71 H73 V88 H68 V84 H25 V88Z M32 69 H43 V76 H32Z M46 65 H61 V76 H46Z', white);
    return;
  }
  if (kind === 'bStop') {
    path('M30 2 H70 L98 30 V70 L70 98 H30 L2 70 V30Z', red, white, 4);
    text('STOP', 62, 35, 85, white);
    return;
  }
  ctx.fillStyle = white;
  if (kind === 'bFifty') {
    ctx.fillRect(0, 0, 100, 100);
    ctx.scale(1, 0.75);
    ctx.lineWidth = 7;
    ctx.strokeStyle = red;
    ctx.beginPath();
    ctx.arc(50, 67, 43, 0, 2 * Math.PI);
    ctx.stroke();
    text('50', 86, 54, 68);
    return;
  }
  if (kind === 'bPark') {
    ctx.fillRect(0, 0, 100, 100);
    ctx.fillStyle = '#1b6592';
    ctx.fillRect(3, 2, 94, 96);
    text('P', 61, 91, 80, white);
    path('M25 80 H64 M57 72 L73 80 L57 88', null, white, 6);
    return;
  }
  if (kind === 'bChevron') {
    ctx.fillRect(0, 0, 100, 100);
    path('M0 0 H44 L100 50 L44 100 H0 L56 50Z', black);
    return;
  }
  if (kind === 'bArrow') {
    ctx.fillStyle = yellow;
    ctx.fillRect(0, 0, 100, 100);
    path('M6 50 L24 15 V40 H76 V15 L94 50 L76 85 V60 H24 V85Z', black);
    return;
  }
  path('M50 2 L98 50 L50 98 L2 50Z', yellow, black, 2);
  if (kind === 'bClear') {
    text('LOW', 39, 14, 37);
    text('CLEARANCE', 55, 13, 74);
    text('2.5m', 73, 14, 34);
  } else if (kind === 'bTree') {
    path('M45 79 L48 56 L35 43 Q18 48 26 35 Q32 27 39 28 Q48 14 60 27 Q76 26 77 41 Q70 49 63 43 L53 56 L55 79Z', black);
    path('M42 44 L49 51 L50 42Z M53 45 L54 51 L60 43Z', yellow);
  } else if (kind === 'bTurn') {
    path('M47 23 H55 V78 H47 V53 H30 V45 H47Z', black);
  } else if (kind === 'bBike') {
    ctx.strokeStyle = black;
    ctx.lineWidth = 3;
    for (const x of [30, 70]) {
      ctx.beginPath();
      ctx.arc(x, 56, 9.6, 0, 2 * Math.PI);
      ctx.stroke();
    }
    path('M30 56 L41 41 L49 56 H30 M49 56 L61 41 H41 L38 35 M34 35 H42 M70 56 L58 32 H65', null, black, 3);
  }
}
