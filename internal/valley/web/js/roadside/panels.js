import { pubPanels, hotelBoard, paintPub } from './pub-panels.js';
import { brightPanels, paintBright } from './bright-panels.js';
import { villagePanels, paintVillage } from './village-panels.js';
import { southPanels, paintSouth } from './south-panels.js';
import { panels, addPanels } from './cutting.js';
import { paintSign } from './signs.js';

function traffic(ctx, kind) {
  const { width: w, height: h } = ctx.canvas;
  ctx.scale(w / 100, h / 100);
  if (kind === 'limit') {
    ctx.fillStyle = '#eeeede';
    ctx.fillRect(0, 0, 100, 100);
    ctx.scale(1, 0.75);
    ctx.strokeStyle = '#be261a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(50, 66.7, 43, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.font = 'bold 54px Arial,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#191915';
    ctx.fillText('60', 50, 86, 68);
    return;
  }
  ctx.fillStyle = '#daef37';
  ctx.strokeStyle = '#202528';
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  const diamond = new Path2D('M50 2 L98 50 50 98 2 50 Z');
  ctx.fill(diamond);
  ctx.stroke(diamond);
  ctx.fillStyle = '#191e17';
  for (const [x, y, k] of [
    [41, 31, 1],
    [62, 40, 0.72],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.beginPath();
    ctx.arc(0, 0, 4.6, 0, 7);
    ctx.fill();
    ctx.fill(new Path2D('M-5 6 L3 6 12 15 19 17 18 21 9 19 4 15 7 25 15 38 11 41 0 27 -7 41 -12 39 -5 24 -5 14 -10 23 -14 21 Z'));
    ctx.restore();
  }
}

// Keep the existing signs at native resolution. Draw the smaller roadside
// faces at 75% so the whole texture fits a 4096-pixel texture.
const rows = [
  [pubPanels, paintPub, 0], // shares the right margin of the rows below
  [brightPanels, paintBright, 512],
  [villagePanels, paintVillage, 1024],
  [southPanels, paintSouth, 552],
];
const scale = 0.75;
export function addFaces(sheet) {
  addPanels(sheet);
  for (const [slots, , height] of rows) {
    for (const [name, [x, y, w, h, width, height]] of Object.entries(slots)) {
      if (sheet.at[name]) throw Error('Duplicate road sign ' + name);
      sheet.at[name] = [Math.round(scale * x), sheet.size[1] + Math.round(scale * y), Math.round(scale * w), Math.round(scale * h), width, height];
    }
    sheet.size[1] += height * scale;
  }
}

// The native shader converts panel colours to linear reflectance. Keep the
// saved sheet intact and append the newly drawn faces on the same sampler.
export function paintPanels(texture, sheet) {
  const c = document.createElement('canvas');
  [c.width, c.height] = sheet.size;
  const ctx = c.getContext('2d');
  ctx.drawImage(texture.image, 0, 0);
  hotelBoard(ctx, sheet.at.pub);
  for (const name of Object.keys(panels)) {
    const [x, y, w, h] = sheet.at[name];
    const face = document.createElement('canvas');
    face.width = w;
    face.height = h;
    const brush = face.getContext('2d');
    if (name === 'children' || name === 'limit') traffic(brush, name);
    else paintSign(brush, name);
    ctx.drawImage(face, x, y);
  }
  for (const [slots, paint] of rows) {
    for (const [name, [, , w, h]] of Object.entries(slots)) {
      const face = document.createElement('canvas');
      face.width = w;
      face.height = h;
      paint(face.getContext('2d'), name);
      ctx.drawImage(face, ...sheet.at[name].slice(0, 4));
    }
  }
  texture.image = c;
  texture.needsUpdate = true;
}
