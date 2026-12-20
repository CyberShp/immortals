// D's waterwheel: the axle, channel, timber rims and bamboo supports stay put.
// The spoke endpoints and blades turn on parallel ellipses in map coordinates.
// Small local buffers retain the original one-pixel grid at all camera scales.
(() => {
  'use strict';
  const X = 764,
    Y = 74,
    W = 254,
    H = 290,
    tau = Math.PI * 2;
  const buffer = () => {
    const e = document.createElement('canvas');
    e.width = W;
    e.height = H;
    return e;
  };
  let entry,
    layer,
    wet,
    c,
    last = -1;
  function reset(img) {
    entry = img;
    last = -1;
    layer = buffer();
    wet = buffer();
    c = layer.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.translate(-X, -Y);
    // Save just the cool-blue and white pixels of the painted cascade.
    const w = wet.getContext('2d', { willReadFrequently: true });
    w.drawImage(img, X, Y, W, H, 0, 0, W, H);
    let d;
    try {
      d = w.getImageData(0, 0, W, H);
    } catch (err) {
      // Browsers can forbid file:// readback in the unpacked development page.
      // The offline build embeds all art. The particle pass is always available.
      if (err.name !== 'SecurityError') throw err;
      wet = buffer();
      return;
    }
    const a = d.data;
    for (let k = 0; k < a.length; k += 4) {
      const x = X + ((k / 4) % W),
        y = Y + Math.floor(k / 4 / W),
        r = a[k],
        g = a[k + 1],
        b = a[k + 2];
      const u = 814 + Math.pow(Math.max(0, 225 - y) / 110, 2) * 52;
      const edge = Math.min(
        1,
        Math.max(0, (x - u + 12) / 6),
        Math.max(0, (u + 33 - x) / 7),
      );
      a[k + 3] =
        y >= 117 && y < 334
          ? 255 *
            edge *
            Math.min(
              1,
              Math.max(0, (b - r + 8) / 43, (Math.min(b, g) - 163) / 66),
            )
          : 0;
    }
    w.putImageData(d, 0, 0);
  }
  function box(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), w, h);
  }
  function clip(p, draw) {
    c.save();
    c.beginPath();
    c.moveTo(p[0], p[1]);
    for (let j = 2; j < p.length; j += 2) c.lineTo(p[j], p[j + 1]);
    c.closePath();
    c.clip();
    draw();
    c.restore();
  }
  function line(x1, y1, x2, y2, width, color) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  }
  function source() {
    c.drawImage(entry, X, Y, W, H, X, Y, W, H);
  }
  function axle(a, k = 1) {
    const x = Math.cos(a) * k,
      y = Math.sin(a) * k;
    return [
      Math.round(930 + 69 * x - 14 * y),
      Math.round(225 + 97 * y - 4 * x),
    ];
  }
  function timber(a, b, shade) {
    const [x0, y0] = a,
      [x1, y1] = b;
    const r = x1 - x0,
      s = y1 - y0,
      di = Math.hypot(r, s);
    const nx = s / di,
      ny = -r / di,
      sign = nx + ny > 0 ? -1 : 1;
    const dx = nx * sign,
      dy = ny * sign;
    function strip(off, w, color, start = 0, stop = 1) {
      line(
        x0 + r * start + dx * off,
        y0 + s * start + dy * off,
        x0 + r * stop + dx * off,
        y0 + s * stop + dy * off,
        w,
        color,
      );
    }
    const w = shade ? 13 : 10;
    strip(-1, w + 3, '#20130ef3');
    strip(-1, w, '#502b1d');
    strip(0, w - 2, shade ? '#824226' : '#99542e');
    strip(1, w - 6, shade ? '#b76a38' : '#cc8547');
    strip((w - 5) / 2, 2, shade ? '#e2a35c' : '#f1ae61');
    strip((w - 4) / 2, 1.5, '#ffe6a0', 0.12, 0.38);
    strip(-1, 1.5, '#4824197f', 0.35, 0.88);
    strip((w - 5) / 2, 1, '#f8cf78', 0.72, 0.81);
    for (let j = 0; j < 5; j++) {
      const t = (j + 0.22) / 5,
        g = j % 2 ? 2 : -2;
      box(
        x0 + r * t + dx * g,
        y0 + s * t + dy * g,
        2,
        2,
        j % 3 ? '#542b2047' : '#ffcd7788',
      );
    }
  }
  function wood(t) {
    const angle = -t * 0.475;
    // Paddle channel. Its outline is bounded by the far rim and the front hoop.
    clip(
      [
        802, 171, 817, 149, 850, 120, 877, 116, 909, 133, 885, 156, 868, 196,
        856, 232, 856, 279, 869, 310, 816, 300, 799, 284, 792, 260, 792, 208,
        797, 188,
      ],
      () => {
        box(785, 110, 141, 210, '#17170e');
        for (let j = 0; j < 9; j++) {
          const x = 787 + j * 12;
          box(x, 114, 9, 204, j % 3 ? '#292a17' : '#3c2e16');
          box(x + 1, 118, 2, 184, '#4943266a');
          for (let y = 129 + ((j * 7) % 23); y < 302; y += 36)
            box(x, y, 9, 2, '#130e0999');
        }
        for (let j = 0; j < 12; j++) {
          const a = (j * tau) / 12 + angle;
          if (Math.cos(a) > 0.1) continue;
          const [x, y] = axle(a, 0.97);
          timber([x - 71, y - 15], [x + 4, y + 1], true);
        }
      },
    );
    // Behind the spokes are the dimly lit vertical planks of the race.
    c.save();
    c.beginPath();
    c.ellipse(930, 225, 54.5, 77, 0.247, 0, tau);
    c.clip();
    box(867, 139, 132, 177, '#19130c');
    for (let j = 0; j < 12; j++) {
      const x = 868 + j * 11;
      box(
        x,
        146,
        9,
        164,
        ['#332a15', '#49301b', '#252514', '#33361b', '#45331b'][j % 5],
      );
      box(x + 1, 146, 2, 164, '#b28a4425');
      for (let y = 146 + ((j * 9) % 19); y < 301; y += 29)
        box(x, y, 9, 2, '#16120c8c');
    }
    line(874, 192, 993, 172, 5, '#130e0aaa');
    line(874, 190, 993, 170, 3, '#543920aa');
    line(872, 264, 991, 244, 7, '#170e09aa');
    for (let j = 0; j < 10; j++) {
      const a = (j * tau) / 10 + angle;
      timber(axle(a, 0.11), axle(a, 0.91), false);
    }
    c.restore();
    // The axle's turned head and the structural bamboo posts occlude the spokes.
    clip(
      [
        917, 215, 923, 206, 929, 203, 940, 203, 947, 208, 952, 218, 976, 218,
        976, 258, 1000, 251, 1000, 316, 911, 317, 912, 281, 932, 281, 932, 245,
        921, 242, 917, 233,
      ],
      source,
    );
    clip([869, 134, 881, 118, 919, 115, 922, 127, 906, 133, 883, 137], source);
  }
  function cascade(t) {
    // Water is continuous beneath the moving whitecap glints. Each strand
    // bends along the bamboo spout, then falls straight in front of the paddles.
    for (let j = 0; j < 8; j++) {
      let x0 = 884,
        y0 = 115;
      for (let k = 0; k <= 21; k++) {
        const y = 119 + k * 10;
        const center = 827 + Math.pow(Math.max(0, 241 - y) / 116, 2) * 51;
        const f = j * 17 + k * 2 - t * 28;
        const x = Math.round(
          center + (j - 3.5) * (2.1 + k * 0.087) + 1.5 * Math.sin(f * 0.25),
        );
        c.globalAlpha =
          0.22 + 0.13 * Math.sin(f * 0.44) + 0.06 * Math.cos(f * 0.23);
        line(x0, y0, x, y, 4 + (j % 3), j % 2 ? '#9ef2fc' : '#3695b8');
        x0 = x;
        y0 = y;
      }
    }
    c.globalAlpha = 0.88;
    c.drawImage(wet, X, Y);
    // The water speeds up in free fall. Ripples flash as each blade enters.
    for (let j = 0; j < 21; j++) {
      const q = (j * 0.618 + t * (0.94 + 0.1 * (j % 4))) % 1;
      const y = 115 + 79 * q + 142 * q * q;
      const x =
        812 + ((j * 13) % 31) + Math.pow(Math.max(0, 219 - y) / 105, 2) * 54;
      const k = Math.sin(q * Math.PI);
      c.globalAlpha = (0.38 + k * 0.55) * (j % 3 === 0 ? 0.7 : 1);
      box(
        x,
        y,
        2,
        3 + (j % 4) + Math.round(q * 6),
        j % 3 ? '#ecffff' : '#78dcff',
      );
      if (j % 3 === 0) box(x + 2, y + 4, 1, 3, '#b9f5ff');
    }
    for (let j = 0; j < 12; j++) {
      const a = (j * tau) / 12 - t * 0.475;
      if (Math.cos(a) > -0.47) continue;
      const [x, y] = axle(a, 0.97);
      if (y > 300 || y < 143) continue;
      const u = Math.max(
        824,
        Math.min(851, 830 + Math.pow(Math.max(0, 219 - y) / 105, 2) * 54),
      );
      const h = y + (u - x) * 0.21;
      c.globalAlpha = 0.58;
      box(u - 10, h - 2, 20, 3, '#a5f4ff');
      for (let k = 0; k < 7; k++) {
        const f = (t * 3.1 + k * 0.41) % 1;
        c.globalAlpha = 1 - f * 0.6;
        box(
          u - 13 + k * 4,
          h - Math.sin(f * Math.PI) * (3 + (k % 5)),
          2 + (k % 2),
          3,
          '#f1ffff',
        );
      }
    }
    for (let j = 0; j < 24; j++) {
      const q = (t * (1.45 + (j % 4) * 0.3) + j * 0.418) % 1;
      const x = 821 + (((j * 17) % 51) - 25) * (0.53 + q * 1.4);
      const y =
        340 - (9 + (j % 5) * 4) * q * (1 - q) * 4 + Math.cos(j * 17) * 3;
      c.globalAlpha = 0.9 * (1 - q * q);
      box(x, y, 2 + (j % 3), (j % 2) + 2, j % 3 ? '#f4ffff' : '#97ecff');
    }
    c.globalAlpha = 1;
  }
  function draw(ctx, images, seconds) {
    if (!images.entry) return;
    if (entry !== images.entry) reset(images.entry);
    const n = Math.floor(seconds * 20);
    if (n !== last) {
      last = n;
      c.clearRect(X, Y, W, H);
      wood(n / 20);
      cascade(n / 20);
    }
    ctx.drawImage(layer, X, Y);
  }
  window.Wheel = { draw };
})();
