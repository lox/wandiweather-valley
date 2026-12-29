// Scaled with the street panels. Their right margin leaves room for the
// pub's smaller boards without another row, sampler or downloaded asset.
export const pubPanels = {
  pubRoof: [2072, 16, 416, 400, 1.3, 1.25],
  pubSouth: [2072, 440, 288, 248, 0.54, 0.465],
  pubPale: [2380, 440, 320, 224, 0.72, 0.504],
  pubBlue: [2072, 712, 288, 248, 0.72, 0.62],
  pubRound: [2380, 712, 320, 320, 0.68, 0.68],
  pubBright: [2072, 1056, 288, 288, 0.68, 0.68],
  pubNorth: [2380, 1056, 320, 300, 0.68, 0.638],
};

function lettering(c, text, y, size, ink, width = 88) {
  c.fillStyle = ink;
  c.font = 'bold ' + size + 'px Arial,sans-serif';
  c.textAlign = 'center';
  c.fillText(text, 50, y, width);
}

// Retain the original sheet's hand lettering, date and border. Only the
// proprietors' line differs on the current board.
export function hotelBoard(c, [x, y, w, h]) {
  c.save();
  c.translate(x, y);
  c.scale(w / 100, h / 100);
  c.fillStyle = '#e2cea8';
  c.fillRect(31, 37, 38, 13);
  c.scale(1, w / h);
  lettering(c, 'P.C. & C.J. HANGAN', 13.9, 3.15, '#447c66', 34);
  c.restore();
}

// Painted silhouettes and large type only. The tiny print is indistinct.
export function paintPub(c, name) {
  const { width, height } = c.canvas;
  c.scale(width / 100, height / 100);
  const pale = '#f5ecda', dark = '#181c20', navy = '#1b2e55';
  const panel = (path, colour, edge) => {
    const outline = new Path2D(path);
    c.fillStyle = colour;
    c.fill(outline);
    if (edge) {
      c.lineWidth = 2;
      c.strokeStyle = edge;
      c.stroke(outline);
    }
  };
  const shield = 'M6 4H94V69L50 96 6 69Z';
  if (name === 'pubRoof') {
    c.fillStyle = pale;
    c.fillRect(0, 0, 100, 100);
    c.fillStyle = '#b91b34';
    c.fillRect(3, 3, 94, 69);
    lettering(c, 'CARLTON', 36, 15, pale);
    lettering(c, 'DRAUGHT', 51, 15, '#f8d385');
    lettering(c, 'WANDI PUB', 92, 14, '#3c2822');
  } else if (name === 'pubPale') {
    panel('M2 15L50 2 98 15V85L50 98 2 85Z', '#efb325', '#ffdc65');
    lettering(c, 'BEECHWORTH', 45, 13, dark);
    lettering(c, 'PALE ALE', 73, 26, dark);
  } else if (name === 'pubBlue') {
    panel('M1 94V55L18 43 39 13 60 3 67 33 99 54V94Z', navy);
    panel('M21 48L42 17 55 13 46 48ZM49 48L58 13 65 46Z', pale);
    lettering(c, 'BILLSON’S', 73, 19, pale);
    lettering(c, 'BEECHWORTH', 88, 9, pale);
  } else if (name === 'pubNorth' || name === 'pubSouth') {
    const north = name === 'pubNorth';
    panel(shield, north ? dark : pale, north ? pale : '#918679');
    if (north) {
      panel('M24 27L42 16 48 20 56 14 75 27 56 20 48 25 42 21Z', pale);
      lettering(c, 'KING RIVER', 50, 19, pale, 84);
      lettering(c, 'BREWING', 65, 11, pale);
    } else {
      panel('M24 35H76V41H24ZM31 49H69V54H31Z', '#52564d');
    }
  } else if (name === 'pubRound' || name === 'pubBright') {
    c.beginPath();
    c.arc(50, 50, 49, 0, Math.PI * 2);
    c.fillStyle = dark;
    c.fill();
    if (name === 'pubBright') {
      lettering(c, 'Bright', 34, 20, pale);
      lettering(c, 'BREWERY', 44, 8, pale);
      panel('M2 55L28 50 38 53 50 47 64 54 76 49 98 56 92 68 68 82 17 80Z', '#d9522b');
      panel('M14 77L42 68 62 69 79 59 95 62 85 78 70 89 44 85 28 88Z', '#9c2b26');
    } else {
      c.strokeStyle = pale;
      c.lineWidth = 7;
      c.setLineDash([2.6, 3.1]);
      c.beginPath();
      c.arc(50, 50, 39, 0, Math.PI * 2);
      c.stroke();
      panel('M23 55Q42 26 66 44L77 45 71 58 45 56 37 61 36 53Z', pale);
    }
  } else throw Error('Unknown hotel board ' + name);
}
