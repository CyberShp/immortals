// Optional side-view pass, on the road below the village.
(() => {
  'use strict';
  const files = {
    bridgeFar: 'assets/bridge-distance.webp',
    bridgeNear: 'assets/bridge-near.webp',
    bridgeRail: 'assets/bridge-railing.webp',
    bridgeHero: 'assets/bridge-hero.webp',
    bridgePorter: 'assets/bridge-porter.webp',
  };
  const W = 1672,
    H = 941,
    Z = 1.073,
    X = 382,
    span = 1188;
  const boards = [
    [0, 558],
    [598, 558],
    [644, 562],
    [745, 570],
    [850, 574],
    [928, 574],
    [1026, 580],
    [1150, 579],
    [1230, 580],
    [1340, 576],
    [1450, 569],
    [1500, 562],
    [1584, 546],
    [1672, 515],
  ];
  function deck(x) {
    for (let i = 1; i < boards.length; i++)
      if (boards[i][0] >= x) {
        let [a, b] = boards[i - 1],
          [c, d] = boards[i];
        return b + ((d - b) * (x - a)) / (c - a);
      }
    return 515;
  }
  const pan = (t) => 49 - 98 * t;
  function foot(t) {
    const x = X + t * span;
    return [W / 2 + (x - W / 2) * Z + pan(t), H / 2 + (deck(x) - H / 2) * Z];
  }
  const start = foot(0)[0],
    range = foot(1)[0] - start;
  const aim = (x) => Math.max(0, Math.min(1, (x - start) / range));
  function local(c, t, k) {
    c.translate(W / 2 + pan(t) * k, H / 2);
    c.scale(Z, Z);
    c.translate(-W / 2, -H / 2);
  }
  function fog(c, x, y, w, h, color, vis) {
    c.save();
    c.translate(x, y);
    c.scale(w, h);
    c.globalAlpha = vis;
    const mist = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    mist.addColorStop(0, color);
    mist.addColorStop(1, color + '00');
    c.fillStyle = mist;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function valley(c, s) {
    c.save();
    c.lineCap = 'round';
    for (let i = 0; i < 47; i++) {
      const t = (i * 0.211 + s * (0.66 + 0.11 * (i % 4))) % 1,
        x = 822 + ((i * 23) % 34) + Math.min(1, t * 7) * 12,
        y = 684 + 251 * t * t;
      c.globalAlpha = (1 - t) * 0.71;
      c.strokeStyle = i % 3 ? '#f3ffff' : '#95cadc';
      c.lineWidth = 0.6 + (i % 3);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + t, y + 4 + 17 * t);
      c.stroke();
    }
    c.restore();
    for (let i = 0; i < 12; i++) {
      const x = ((s * 13 + i * 397) % 2120) - 220;
      fog(c, x, 440 + Math.sin(i) * 47, 188, 25, '#eff4f3', 0.31);
      fog(c, 1720 - x, 820 + Math.sin(i) * 42, 200, 22, '#e3eef4', 0.33);
    }
    c.save();
    c.strokeStyle = '#343a3c';
    c.lineWidth = 2.2;
    for (let i = 0; i < 5; i++) {
      const x = 1410 - ((s * 19 + 124 + i * 25) % 818),
        y = 189 + Math.sin(i * 2) * 13 + Math.sin(s * 1.7 + i) * 3,
        k = Math.sin(i + s * 4) * 4;
      c.beginPath();
      c.moveTo(x - 9, y - k);
      c.quadraticCurveTo(x - 3, y - 4, x, y + 2);
      c.quadraticCurveTo(x + 4, y - 4, x + 9, y - k);
      c.stroke();
    }
    c.restore();
  }
  const hy = [456, 457, 457, 456, 454, 457, 457, 456],
    hx = [218, 220, 218, 222, 221, 227, 229, 235];
  const py = [476, 474, 475, 476, 479, 480];
  function actor(c, pic, x, face, phase, walking, s, porter = false) {
    const j = porter
      ? Math.floor(phase * 6) % 6
      : walking
        ? [0, 1, 2, 3, 4, 5, 6, 2][Math.floor(phase * 8) % 8]
        : 7;
    const w = porter ? 512 : 384,
      n = porter ? 3 : 4;
    const a = porter ? 270 : hx[j],
      b = porter ? py[j] : hy[j],
      h = porter ? 151 : 155;
    const f = h / (porter ? 445 : 402),
      y = deck(x),
      dy = porter ? -2 : 1;
    c.save();
    c.translate(x, y + dy);
    c.fillStyle = '#301e15a6';
    c.beginPath();
    c.ellipse(0, 0, walking ? 30 : 22, 3, 0, 0, 2 * Math.PI);
    c.fill();
    const slope = (deck(x + 32) - deck(x - 32)) / 64;
    c.transform(
      face * f,
      face * f * slope,
      0,
      f * (walking ? 1 : 1 + 0.004 * Math.sin(s * 3)),
      0,
      0,
    );
    c.drawImage(
      pic,
      w * (j % n),
      512 * Math.floor(j / n),
      w,
      512,
      -a,
      -b,
      w,
      512,
    );
    c.restore();
  }
  function draw(c, img, t, face, phase, moving, seconds) {
    const s = seconds;
    c.save();
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.save();
    local(c, t, 0.19);
    c.drawImage(img.bridgeFar, 0, 0, W, H);
    valley(c, s);
    c.restore();
    local(c, t, 1);
    c.drawImage(img.bridgeNear, 0, 0, W, H);
    fog(c, 271, 506, 63, 66, '#ff9629', 0.19 + 0.05 * Math.sin(s * 14));
    for (let i = 0; i < 8; i++) {
      const k = (s * 0.68 + i * 0.125) % 1;
      fog(
        c,
        272 + 7 * Math.sin(k * 12 + s),
        482 - k * 114,
        8 + k * 25,
        17 + 22 * k,
        '#fff1df',
        Math.sin(k * 3.14) * 0.22,
      );
    }
    const x = X + t * span;
    const u = (s + 7.3) % 27;
    const px = u < 13.5 ? 526 + u * 96 : 1822 - (u - 13.5) * 96;
    if (px < 1750)
      actor(
        c,
        img.bridgePorter,
        px,
        u < 13.5 ? 1 : -1,
        (s * 0.575) % 1,
        true,
        s,
        true,
      );
    actor(
      c,
      img.bridgeHero,
      x,
      face >= 0 ? 1 : -1,
      phase - Math.floor(phase),
      moving,
      s,
    );
    c.drawImage(img.bridgeRail, 0, 0, W, H);
    for (let i = 0; i < 16; i++) {
      const k = (s * 0.089 + i * 0.224) % 1;
      const lx =
          272 + ((i * 173) % 1180) + 153 * k + Math.sin(s * 1.62 + i) * 33,
        ly = -30 + 1020 * k;
      c.save();
      c.translate(lx, ly);
      c.rotate(Math.sin(i + s * 2) + i + k * 5);
      c.scale(0.55 + 0.2 * (i % 4), Math.sin(s * 3 + i) * 0.9);
      c.fillStyle = ['#c44414', '#da3911', '#e66a26'][i % 3];
      const points = [
        0, 7, -7, 9, -6, 4, -12, -3, -5, -1, -5, -10, 0, -6, 3, -14, 5, -5, 12,
        -7, 7, 0, 10, 3, 2, 5, 1, 11,
      ];
      c.beginPath();
      for (let j = 0; j < points.length; j += 2)
        c.lineTo(points[j], points[j + 1]);
      c.closePath();
      c.fill();
      c.restore();
    }
    c.restore();
  }
  window.Bridge = { files, draw, foot, aim };
})();
