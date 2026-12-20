// Five original pixel-art views. Columns 0–7 each cover two steps.
// Column 8 rests both feet on the same ground line as the walk loop.
(() => {
  'use strict';
  const files = { hero: 'assets/hero.webp' };
  const cellWidth = 160,
    cellHeight = 192,
    ox = 84,
    oy = 166,
    size = 150;
  // Boot contact points in local pixels, relative to the projected centre
  // between the feet. Both shadows are visible at double support.
  const soles = [
    [
      [5, 5, -11, -10],
      [8, -1],
      [-6, 2],
      [-8, 3],
      [-7, 2, 7, 4],
      [-6, 2],
      [5, 1],
      [5, 3],
      [-11, -2, 10, -2],
    ],
    [
      [-20, 5, 13, -7],
      [10, -7],
      [0, -1],
      [-5, -1],
      [-22, 4, 12, -8],
      [9, -5],
      [-3, -1],
      [-4, -1],
      [-7, -1, 12, 1],
    ],
    [
      [-26, 0, 18, -5],
      [12, -1],
      [-5, -1],
      [-16, -1],
      [-26, -1, 16, -5],
      [11, -1],
      [-2, -1],
      [-19, 0, 18, 0],
      [0, -1],
    ],
    [
      [-20, -5, 14, 3],
      [9, 1],
      [-3, -1],
      [-16, -1],
      [-24, -2, 17, 1],
      [12, 2],
      [-4, -1],
      [9, 2],
      [-13, 1, 9, -2],
    ],
    [
      [6, 4, -10, -7],
      [6, 2],
      [-7, 1],
      [-6, 0],
      [-2, 4, 9, -9],
      [-7, -1],
      [-6, 2],
      [5, 3],
      [-12, -1, 12, -1],
    ],
  ];
  function pick(dx, dy, phase, moving) {
    const row =
      dx || dy ? Math.round((Math.atan2(Math.abs(dx), -dy) * 4) / Math.PI) : 2;
    return [
      row,
      moving ? Math.floor((phase - Math.floor(phase)) * 8) : 8,
      dx < 0 && row > 0 && row < 4 ? -1 : 1,
    ];
  }
  function contacts(dx, dy, phase, moving) {
    const [r, c, sign] = pick(dx, dy, phase, moving);
    const contact = soles[r][c],
      pairs = [];
    for (let i = 0; i < contact.length; i += 2)
      pairs.push([(sign * contact[i]) / size, contact[i + 1] / size]);
    return pairs;
  }
  function draw(ctx, images, x, y, height, dx, dy, phase, moving) {
    const [r, c, sign] = pick(dx, dy, phase, moving);
    const k = height / size;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(sign, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      images.hero,
      c * cellWidth,
      r * cellHeight,
      cellWidth,
      cellHeight,
      -Math.round(ox * k),
      -Math.round(oy * k),
      Math.round(cellWidth * k),
      Math.round(cellHeight * k),
    );
    ctx.restore();
  }
  window.Hero = { files, draw, contacts };
})();
