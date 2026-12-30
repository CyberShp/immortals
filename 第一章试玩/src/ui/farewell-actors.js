// Poses in the 224 × 192 street sheet's local coordinates. Compose before
// mirroring so a turn switches both the sleeve and the hand holding the book.
const ink = '#25171b';
let pose;

function box(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

function wave(c, sheet, u, v, t) {
  // The far sleeve reaches from behind the ledger. Swing about the elbow.
  const swing = Math.sin(7.3 * t) * 0.45 + 0.3;
  c.lineCap = 'round';
  function stroke(x, y, xx, yy, w, color) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(xx, yy);
    c.stroke();
  }
  stroke(126, 78, 154, 69, 27, ink);
  stroke(126, 78, 154, 69, 23, '#724534');
  stroke(126, 72, 151, 65, 8, '#b37b53');
  stroke(128, 84, 154, 75, 6, '#452c28');
  c.save();
  c.translate(154, 68);
  c.rotate(swing);
  stroke(0, 0, 0, -27, 17, ink);
  stroke(0, 0, 0, -27, 13, '#de8b57');
  stroke(-3, -6, -3, -26, 6, '#ffc38c');
  stroke(-8, -2, 8, -2, 13, ink);
  stroke(-8, -2, 8, -2, 9, '#d8ad77');
  stroke(-8, -5, 8, -5, 4, '#fff0ce');
  // Open palm, a short thumb and four separated fingertips.
  box(c, -9, -39, 18, 14, ink);
  for (const [x, y] of [
    [-9, -47],
    [-4, -50],
    [1, -49],
    [6, -45],
  ]) {
    box(c, x, y, 5, 14, ink);
    box(c, x + 1, y + 2, 3, 12, '#ffc58d');
  }
  box(c, -7, -37, 15, 11, '#f5a46e');
  box(c, -6, -38, 10, 9, '#ffc58d');
  stroke(-6, -29, -13, -36, 7, ink);
  stroke(-6, -29, -13, -36, 4, '#ffbd80');
  c.restore();

  // Mask the sheet's second hand, keep the near hand under the closed book.
  c.save();
  c.beginPath();
  c.rect(0, 0, 224, 192);
  c.rect(127, 81, 27, 28);
  c.clip('evenodd');
  c.drawImage(sheet, u, v, 224, 192, 0, 0, 224, 192);
  c.restore();
  for (let y = 81; y < 109; y++) {
    const edge = 142 - Math.floor((y - 81) / 5);
    box(c, 127, y, edge - 127, 1, ink);
    if (y < 107) {
      box(c, 127, y, edge - 129, 1, y < 100 ? '#b47b30' : '#885923');
      box(c, edge - 4, y, 1, 1, '#e7ad53');
    }
  }
}

function salute(c, sheet, u, v) {
  c.drawImage(sheet, u, v, 224, 192, 0, 0, 224, 192);
  // Replace the parcel with the far fist tucked inside the near palm.
  const patch = (x, y, w, h, color, stroke = 0) => {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    if (stroke) {
      c.lineWidth = stroke;
      c.strokeStyle = ink;
      c.stroke();
    }
    c.fillStyle = color;
    c.fill();
  };
  patch(122, 89, 19, 13, '#594932');
  patch(134, 90, 7, 10, '#edcf95', 3);
  patch(124, 86, 12, 10, '#bb693e', 4);
  patch(124, 84, 11, 8, '#f8ab72');
  for (const x of [117, 122, 127, 131]) {
    patch(x, 82, 2.5, 4, '#ffcc93');
    box(c, x + 2, 80, 1, 4, '#bf704c');
  }
  patch(113, 95, 11, 8, '#b76541', 4);
  patch(114, 94, 11, 7, '#ed975d');
  patch(112, 92, 7, 4, '#ffcd92');
  patch(122, 92, 10, 6, '#e38a52');
  patch(121, 89, 10, 3, '#ffd19a');
  for (const y of [91, 94]) box(c, 120, y, 10, 1, '#a65e3d');
}

export function drawGuest(ctx, sheet, npc, x, y, dir, t, i) {
  const [w, h] = npc.cell || [224, 192];
  const [u, v, fw, fh] = npc.rect || [0, (npc.row || 0) * h, w, h];
  const [ax, ay] = npc.anchor || [112, 166];
  const beat = (1 - Math.cos(3.8 * t + i)) / 2;
  const vendor = npc.actorKey === 'noodleVendor';
  const keeper = npc.actorKey === 'herbalist';
  const scout = npc.actorKey === 'pierScout';
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.fillStyle = '#4f222858';
  ctx.beginPath();
  ctx.ellipse(0, 0, 31, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(dir, 1);
  ctx.imageSmoothingEnabled = false;
  const r = 0.66;
  if (vendor || keeper) {
    if (!pose) {
      const tile = document.createElement('canvas');
      tile.width = 224;
      tile.height = 192;
      pose = tile.getContext('2d');
    }
    pose.clearRect(0, 0, 224, 192);
    if (vendor) wave(pose, sheet, u, v, t);
    else {
      salute(pose, sheet, u, v);
      ctx.rotate(0.076 * beat);
    }
    sheet = pose.canvas;
  }
  const frame = Math.round((scout ? 0.5 + 0.5 * beat : beat) * ((npc.frames || 1) - 1));
  const sx = vendor || keeper ? 0 : u + frame * fw;
  const sy = vendor || keeper ? 0 : v;
  ctx.drawImage(
    sheet,
    sx,
    sy,
    fw,
    fh,
    -Math.round(ax * r),
    -Math.round(ay * r),
    Math.round(fw * r),
    Math.round(fh * r),
  );
  ctx.restore();
}
