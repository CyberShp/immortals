/* exported prepareWorld, updateCam, render */
'use strict';
const images = {},
  canvas = document.querySelector('#world'),
  g = canvas.getContext('2d', { alpha: false });
const hero = { x: 970, y: 628, dx: 1, dy: 0, phase: 0, walking: false },
  porter = { x: 577, y: 578, dx: -1, phase: 0.13, walking: true };
const cam = { x: 0, y: 0 };
let backdrop, nearLeaves;
const makeLayer = (w, h) => {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return el;
};
function polygon(c, points) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let j = 2; j < points.length; j += 2) c.lineTo(points[j], points[j + 1]);
  c.closePath();
}
function restore(img, points, a = 1) {
  g.save();
  g.globalAlpha = a;
  polygon(g, points);
  g.clip();
  g.drawImage(img, 0, 0);
  g.restore();
}
const bx = -Math.round(ox / kx),
  by = -Math.round(oy / ky);
function prepareWorld() {
  // Assemble once on the pixel grid so the ink lines do not crawl as the camera follows.
  backdrop = makeLayer(Math.round(1500 / kx), Math.round(1049 / ky));
  const c = backdrop.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.drawImage(images.outer, 0, 0, backdrop.width, backdrop.height);
  const center = makeLayer(W, H),
    b = center.getContext('2d');
  b.drawImage(images.entry, 0, 0);
  b.globalCompositeOperation = 'destination-in';
  // Dissolve the borders into the extended map, leaving the original house at 1:1.
  for (const [w, h, f] of [
    [W, 0, 0.014],
    [0, H, 0.035],
  ]) {
    const mask = b.createLinearGradient(0, 0, w, h);
    mask.addColorStop(0, '#0000');
    mask.addColorStop(f, 'black');
    mask.addColorStop(1 - f * 1.7, 'black');
    mask.addColorStop(1, '#0000');
    b.fillStyle = mask;
    b.fillRect(0, 0, W, H);
  }
  // The eastern continuation runs under the yellow canopy. Keep the foreground
  // branches for the arrival view and expose the paving when walked under.
  b.globalCompositeOperation = 'destination-out';
  const fade = b.createLinearGradient(1191, 700, 1400, 700);
  fade.addColorStop(0, '#0000');
  fade.addColorStop(0.9, 'black');
  b.fillStyle = fade;
  b.fillRect(1190, 696, 490, 245);
  // The extended plate contains the complete roof. Keep only one ridge.
  b.fillStyle = 'black';
  b.fillRect(1017, 0, 483, 105);
  c.drawImage(center, -bx, -by);
  nearLeaves = makeLayer(390, 327);
  const v = nearLeaves.getContext('2d');
  v.imageSmoothingEnabled = false;
  v.drawImage(
    images.outer,
    ox + 1282 * kx,
    oy + 387 * ky,
    390 * kx,
    327 * ky,
    0,
    0,
    390,
    327,
  );
  v.globalCompositeOperation = 'destination-in';
  for (const [w, h] of [
    [390, 0],
    [0, 327],
  ]) {
    const m = v.createLinearGradient(0, 0, w, h);
    m.addColorStop(0, '#0000');
    m.addColorStop(0.23, '#000');
    m.addColorStop(0.79, '#000');
    m.addColorStop(1, '#0000');
    v.fillStyle = m;
    v.fillRect(0, 0, 390, 327);
  }
  g.imageSmoothingEnabled = false;
}
function updateCam(dt, instant = false) {
  const k = instant ? 1 : 1 - Math.exp(-7 * dt);
  let x = 0,
    y = 0;
  if (place === 'village') {
    x = clamp((hero.x - 970) * 1.145, bx, bx + backdrop.width - W);
    y = clamp((hero.y - 628) * 0.87, by, by + backdrop.height - H);
  }
  cam.x = mix(cam.x, x, k);
  cam.y = mix(cam.y, y, k);
}
const px = (x, y, w, h, c) => {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), w, h);
};
function groundShadow(x, y, sz) {
  x = Math.round(x);
  y = Math.round(y);
  const w = Math.floor(sz * 0.19);
  px(x - w - 9, y - 4, w * 2 + 7, 10, '#39234458');
  px(x - w - 3, y - 8, w * 2 - 4, 4, '#31224854');
  px(x - w + 4, y - 2, w * 2 - 5, 7, '#2e142575');
}
function drawHero() {
  const o = hero,
    F = ground(o.x, o.y),
    h = place === 'room' ? 188 : 150,
    x = Math.round(o.x),
    y = Math.round(o.y + F.offset);
  groundShadow(x, y, h);
  for (const [a, b] of Hero.contacts(o.dx, o.dy, o.phase, o.walking)) {
    px(x + a * h - 9, y + b * h - 2, 19, 5, '#1e142590');
  }
  Hero.draw(g, images, x, y, h, o.dx, o.dy, o.phase, o.walking, time);
}
function drawPorter() {
  const p = porter;
  groundShadow(p.x, p.y, 130);
  CastD.draw(
    g,
    images,
    'porter',
    p.x,
    p.y,
    130,
    p.dx,
    0,
    p.phase,
    p.walking,
    time,
  );
}
function steam(x, y, k = 1) {
  for (let i = 0; i < 13; i++) {
    const t = (i / 13 + time * 0.47) % 1;
    const w = 4 + Math.round(t * 6);
    g.globalAlpha = 0.4 * Math.sin(t * Math.PI);
    px(
      x + k * (Math.sin(t * 8 + time * 2) * 10 + Math.cos(i * 89) * 7),
      y - t * 64 * k,
      w,
      w + 2,
      '#fff4db',
    );
  }
  g.globalAlpha = 1;
}
function water() {
  // Sparkles run downstream in short groups on each reach of the stream.
  let tick = Math.floor(time * 11);
  for (let i = 0; i < 126; i++) {
    const q = (tick + 13 * i) % 30;
    let u = (i * 739.1) % 1.0,
      y,
      x;
    if (i % 5 < 2) {
      y = 218 + ((i * 17) % 251) + q;
      x = 588 + Math.sin(y * 0.012) * 77 + (u - 0.5) * 188;
    } else if (i % 5 === 2) {
      y = 678 + ((i * 43) % 249) + q;
      x = 505 + u * 158;
    } else if (i % 5 === 3) {
      x = 593 + u * 66;
      y = 5 + ((i * 7) % 126) + q;
    } else {
      x = 700 + u * 60;
      y = 161 + ((i * 21) % 75) + q;
    }
    g.globalAlpha = 0.79 * Math.sin((Math.PI * q) / 30);
    px(x, y, 4 + (i % 5), 3, '#edffff');
    if (q > 9 && q < 19 && i % 4 === 0) px(x + 2, y - 3, 2, 9, '#ffffff');
  }
  g.globalAlpha = 1;
}
function decorate() {
  water();
  if (window.Wheel) Wheel.draw(g, images, time);
  steam(1372, 201, 0.8);
  for (let i = 0; i < 6; i++) {
    const r = (i + 0.4) * 83.3 + Math.floor(time * 10);
    px(
      1356 + i * 6,
      244 - Math.sin(r) * 2,
      4,
      3 + Math.round(2 * Math.sin(r)),
      '#ffc33b',
    );
  }
  groundShadow(1297, 293, 137);
  CastD.draw(g, images, 'granny', 1297, 293, 148, 1, 0, 0, false, time);
}
function leaves() {
  for (let i = 0; i < 42; i++) {
    const v = (time * 0.12 + 0.159 * i) % 1;
    const x = Math.round(
      ((i * 413.7) % 2421) -
        64 +
        108 * v +
        26 * Math.sin(time * 1.62 + i) -
        cam.x * 0.041,
    );
    const y = Math.round(((i * 312.7) % 1705) - 795 + 450 * v - cam.y * 0.045);
    if (
      (x > 414 && x < 1375 && y > 0 && y < 508) ||
      Math.abs(x - hero.x) > 1080
    )
      continue;
    const color = ['#fcbb39', '#dd3816', '#ff7011', '#bf1c12'][i % 4];
    g.globalAlpha = Math.min(1, 10 * v, 8 * (1 - v));
    const w = 4 + Math.round(3 * Math.sin(time * 4 + i));
    px(x, y, 3, 7, color);
    px(x - w, y + 3, w * 2 + 2, 3, color);
    px(x + 2, y + 7, 2, 3, '#992a13');
  }
  g.globalAlpha = 1;
}
function outFront() {
  const { x, y } = hero;
  // Upper balustrade of the near side of the arch and the courtyard posts.
  if (y < 655) {
    restore(
      images.entry,
      [
        388, 628, 397, 602, 423, 602, 423, 606, 490, 590, 490, 577, 521, 577,
        523, 584, 640, 584, 640, 577, 673, 577, 674, 590, 758, 608, 766, 601,
        797, 601, 797, 657, 768, 657, 663, 624, 520, 623, 420, 664, 388, 665,
      ],
    );
  }
  if (y < 461 && x > 1020) {
    restore(
      images.entry,
      [
        1032, 349, 1071, 348, 1071, 364, 1178, 364, 1178, 322, 1213, 322, 1217,
        344, 1217, 452, 1033, 452,
      ],
    );
    restore(
      images.entry,
      [1331, 351, 1365, 351, 1366, 369, 1616, 369, 1619, 456, 1334, 455],
    );
    if (y < 320)
      restore(
        images.entry,
        [1082, 110, 1182, 110, 1181, 199, 1172, 192, 1172, 175, 1082, 175],
      );
  }
  if (x < 390 && y < 621) {
    g.save();
    g.globalAlpha = 0.59;
    polygon(
      g,
      [
        85, 210, 223, 209, 357, 230, 433, 342, 541, 373, 477, 419, 349, 397,
        320, 469, 290, 429, 211, 457, 134, 530, 91, 560, 32, 568,
      ],
    );
    g.clip();
    g.drawImage(images.entry, 0, 0);
    g.restore();
  }
}
function roomFront() {
  const { y } = hero;
  if (y < 664) {
    const table = [
      216, 558, 296, 558, 296, 475, 444, 474, 444, 443, 495, 443, 495, 473, 539,
      473, 539, 556, 616, 555, 616, 667, 543, 667, 539, 708, 302, 708, 294, 671,
      217, 670,
    ];
    restore(images.room, table);
    restore(
      images.room,
      table.map((k, i) => (i % 2 ? k : k + 840)),
    );
  }
  restore(
    images.room,
    [
      0, 822, 637, 822, 641, 792, 681, 790, 739, 747, 746, 748, 748, 930, 0,
      937,
    ],
  );
  restore(
    images.room,
    [
      925, 748, 932, 748, 989, 790, 1024, 790, 1030, 822, 1672, 822, 1672, 941,
      925, 941,
    ],
  );
  if (y < 381) {
    restore(images.room, [717, 103, 785, 62, 785, 292, 719, 345]);
    restore(images.room, [925, 60, 951, 60, 951, 342, 925, 342]);
  }
}
function cursor() {
  if (!showHUD || !point || dialog || place === 'bridge') return;
  const [x, y] = point;
  g.save();
  g.translate(Math.round(x), Math.round(y) - 3);
  g.strokeStyle = '#49301c';
  g.lineWidth = 6;
  polygon(g, [0, -11, 20, 0, 0, 11, -20, 0]);
  g.stroke();
  g.lineWidth = 3;
  g.strokeStyle = '#fff0a5';
  g.stroke();
  px(-4, -3, 8, 6, '#ffcf47');
  g.restore();
}
function render() {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  if (place === 'bridge')
    Bridge.draw(
      g,
      images,
      rope.t,
      rope.face,
      rope.phase,
      hero.walking,
      rope.seconds,
    );
  else if (place === 'room') {
    g.drawImage(images.room, 0, 0, W, H);
    cursor();
    drawHero();
    roomFront();
    steam(390, 499);
    steam(1202, 498);
  } else {
    g.translate(-Math.round(cam.x), -Math.round(cam.y));
    g.drawImage(backdrop, bx, by);
    g.globalAlpha = smooth((hero.x - 980) / 165);
    g.drawImage(nearLeaves, 1282, 387);
    g.globalAlpha = 1;
    decorate();
    cursor();
    if (hero.y >= porter.y) {
      drawPorter();
      drawHero();
    } else {
      drawHero();
      drawPorter();
    }
    outFront();
    leaves();
  }
  if (fadeTime > 0) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = fadeTime / 0.235;
    px(0, 0, W, H, '#1a1217');
    g.globalAlpha = 1;
  }
}
