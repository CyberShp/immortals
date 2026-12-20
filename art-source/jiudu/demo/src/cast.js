// D: pre-registered 256 × 192 pixel cels, all anchored at the center of the
// ground contact. The scene controls the projected shadow.
(() => {
  'use strict';
  const files = {
    castGranny: 'assets/cast-granny.webp',
    castPorter: 'assets/cast-porter.webp',
  };
  const stir = [
    [0.28, 0],
    [0.47, 3],
    [0.62, 0],
    [0.88, 1],
    [0.99, 2],
    [1.14, 1],
    [1.34, 0],
    [1.56, 3],
    [1.72, 0],
    [2.17, 1],
    [2.31, 3],
    [2.44, 4],
    [2.56, 6],
    [2.68, 7],
    [2.89, 8],
    [3.04, 10],
    [3.34, 9],
    [3.47, 11],
    [3.58, 7],
    [3.71, 6],
    [3.85, 4],
    [4.02, 3],
    [4.19, 1],
    [4.3, 2],
    [4.52, 1],
    [4.81, 0],
    [4.98, 3],
  ];
  function draw(
    ctx,
    images,
    kind,
    x,
    y,
    height,
    dx,
    dy,
    phase = 0,
    moving = false,
    seconds = 0,
  ) {
    const cook = kind === 'granny',
      cols = cook ? 3 : 4;
    const t = seconds % stir[stir.length - 1][0];
    const cell = cook
      ? stir.find(([end]) => t < end)[1]
      : moving
        ? Math.floor((phase - Math.floor(phase)) * 8)
        : 2;
    const scale = height / (cook ? 148 : 130);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(!cook && dx > 0 ? -scale : scale, scale);
    ctx.imageSmoothingEnabled = false;
    // Clip only dangling noodle ends at the front lip of the pot.
    if (cook) {
      ctx.beginPath();
      ctx.moveTo(-128, -168);
      ctx.lineTo(128, -168);
      ctx.lineTo(128, -73);
      ctx.lineTo(58, -73);
      ctx.lineTo(58, 24);
      ctx.lineTo(-128, 24);
      ctx.closePath();
      ctx.clip();
    }
    ctx.drawImage(
      cook ? images.castGranny : images.castPorter,
      (cell % cols) * 256,
      Math.floor(cell / cols) * 192,
      256,
      192,
      -128,
      -168,
      256,
      192,
    );
    ctx.restore();
  }
  window.CastD = { files, draw };
})();
