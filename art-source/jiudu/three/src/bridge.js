// B 横向段。桥面曲线、足点与取样区域均以画稿里的像素计。
const W = 1672,
  H = 941,
  ZOOM = 1.073;
const START = 382,
  SPAN = 1188;
const NEAR = 'bridge-near.webp';
const DECK = [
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
const STEP = [0, 1, 2, 3, 4, 5, 6, 2];
const HERO_FEET = [
  [218, 456],
  [220, 457],
  [218, 457],
  [222, 456],
  [221, 454],
  [227, 457],
  [229, 457],
  [235, 456],
];
const PACK = [
  [157, 164],
  [163, 165],
  [164, 169],
  [158, 163],
  [156, 164],
  [164, 168],
  [171, 169],
  [178, 164],
];
const PORTER_Y = [476, 474, 475, 476, 479, 480];
const LEAF_COLORS = ['c44414', 'da3911', 'e66a26'];
const MAPLE = [
  [0, 7],
  [-7, 9],
  [-6, 4],
  [-12, -3],
  [-5, -1],
  [-5, -10],
  [0, -6],
  [3, -14],
  [5, -5],
  [12, -7],
  [7, 0],
  [10, 3],
  [2, 5],
  [1, 11],
];
const ELBOW = [218, 473],
  HAND = [242, 464];
const ARM = [
  [216, 466],
  [222, 464],
  [229, 462],
  [232, 463],
  [240, 460],
  [243, 459],
  [247, 462],
  [247, 466],
  [239, 469],
  [235, 471],
  [235, 475],
  [231, 477],
  [228, 479],
  [225, 482],
  [217, 483],
];
const HEARTH = [
  [224, 448],
  [255, 448],
  [257, 466],
  [264, 473],
  [264, 479],
  [251, 479],
  [225, 479],
  [225, 462],
];
const LIGHT = [
  'fb9229',
  'e67b2a',
  'ff9339',
  'fce8cd',
  'fff1dc',
  'ffbf76',
  'f59b36',
  'f99530',
];
const { PI, sin, cos, floor, min, max, abs } = Math;
const clamp01 = (x) => max(0, min(1, x));
const shiftX = (t, follow) => W * 0.5 * (1 - ZOOM) + (49 - 98 * t) * follow;
const shiftY = H * 0.5 * (1 - ZOOM);

// 远景跟随前景的 19%，桥板、人物和前绳共用一套变换。
function camera(r, t, follow) {
  r.transform(ZOOM, 0, 0, ZOOM, shiftX(t, follow), shiftY);
}

function valley(r, s) {
  for (let i = 0; i < 47; i++) {
    const t = (i * 0.211 + s * (0.66 + 0.11 * (i % 4))) % 1;
    const x = 822 + ((i * 23) % 34) + min(1, t * 7) * 12;
    const y = 684 + 251 * t * t;
    r.line(
      x,
      y,
      x + t,
      y + 4 + 17 * t,
      i % 3 === 0 ? '95cadc' : 'f3ffff',
      0.6 + (i % 3),
      (1 - t) * 0.71,
    );
  }
  for (let i = 0; i < 12; i++) {
    const x = ((s * 13 + i * 397) % 2120) - 220;
    r.fog(x, 440 + sin(i) * 47, 188, 25, 'eff4f3', 0.31);
    r.fog(1720 - x, 820 + sin(i) * 42, 200, 22, 'e3eef4', 0.33);
  }
  for (let i = 0; i < 5; i++) {
    const x = 1410 - ((s * 19 + 124 + i * 25) % 818);
    const y = 189 + sin(i * 2) * 13 + sin(s * 1.7 + i) * 3;
    const k = sin(i + s * 4) * 4;
    // 双翼各一条二次曲线，从翼尖到胸口。
    for (let side = -1; side <= 1; side += 2) {
      const tx = x + side * 9,
        ty = y - k;
      const bx = x + (side < 0 ? -3 : 4),
        by = y - 4;
      let px = tx,
        py = ty;
      for (let j = 1; j < 5; j++) {
        const u = j * 0.25,
          v = 1 - u;
        const nx = v * v * tx + 2 * u * v * bx + u * u * x;
        const ny = v * v * ty + 2 * u * v * by + u * u * (y + 2);
        r.line(px, py, nx, ny, '343a3c', 2.2);
        px = nx;
        py = ny;
      }
    }
  }
}

function leaves(r, s) {
  for (let i = 0; i < 16; i++) {
    const k = (s * 0.089 + i * 0.224) % 1;
    const x = 272 + ((i * 173) % 1180) + 153 * k + sin(s * 1.62 + i) * 33;
    const y = -30 + 1020 * k;
    r.save();
    r.translate(x, y);
    r.rotate(sin(i + s * 2) + i + k * 5);
    r.scale(0.55 + 0.2 * (i % 4), sin(s * 3 + i) * 0.9);
    r.poly(MAPLE, LEAF_COLORS[i % 3]);
    r.restore();
  }
}

function cook(r, s) {
  // 将原来的袖口和筷子遮在灶光里。肘部固定，握筷的手随前臂作弧线运动。
  r.polyColors(HEARTH, LIGHT);
  const phase = s * 3.2 + 0.37 * sin(s * 1.4);
  const lift = max(0, sin(1.3 * s)) ** 5;
  const a = sin(phase) * 0.136 - 0.22 * lift;
  const [ex, ey] = ELBOW;
  const dx = HAND[0] - ex,
    dy = HAND[1] - ey;
  const hx = ex + cos(a) * dx - sin(a) * dy,
    hy = ey + sin(a) * dx + cos(a) * dy;
  const tx = 264 + cos(phase) * 6,
    ty = 481 - 7 * lift;
  const length = Math.hypot(tx - hx, ty - hy);
  const ax = hx - ((tx - hx) * 16) / length,
    ay = hy - ((ty - hy) * 16) / length;
  r.line(ax, ay, tx, ty, '311407', 3.5);
  r.line(ax, ay - 1, tx, ty - 1, '713417', 0.95);
  if (lift > 0.14) {
    for (let j = 0; j < 3; j++) {
      const x = tx + j * 1.4 - 2,
        y = ty - 0.4;
      const tail = x - 0.8 + sin(phase * 3 + j) * 0.7;
      r.line(x, y, tail, 480, 'df9e5e', 1.3);
      r.line(x, y, tail, 480, 'fff9dd', 0.65);
    }
  }
  r.save();
  r.translate(ex, ey);
  r.rotate(a);
  r.translate(-ex, -ey);
  r.texPoly(NEAR, ARM, ARM);
  r.restore();
  r.fog(
    275,
    548,
    28,
    13,
    'ffaf30',
    0.12 + 0.09 * sin(s * 11) + 0.03 * sin(s * 23),
  );
  r.fog(271, 506, 63, 66, 'ff9629', 0.19 + 0.05 * sin(s * 14));
  for (let i = 0; i < 8; i++) {
    const k = (s * 0.68 + i * 0.125) % 1;
    r.fog(
      272 + 7 * sin(k * 12 + s),
      482 - k * 114,
      8 + k * 25,
      17 + 22 * k,
      'fff1df',
      sin(k * PI) * 0.22,
    );
  }
}

export class Bridge {
  constructor() {
    this.reset_traffic();
  }

  reset_traffic() {
    this.porter_time = 0;
    this.wait_left = 0;
    this.stepped_aside = false;
    this.lane = 0;
  }

  _journey() {
    return (this.porter_time + 7.3) % 27;
  }

  _position_on_bridge() {
    const u = this._journey();
    return u < 13.5 ? 526 + u * 96 : 1822 - (u - 13.5) * 96;
  }

  // 脚夫独立计时，靠近时少走一段并向远绳让开。停步期间无需补走。
  traffic(g, dt) {
    const dx = this._position_on_bridge() - (START + g.bridge_t * SPAN);
    const facing = this._journey() < 13.5 ? 1 : -1;
    if (abs(dx) > 184) this.stepped_aside = false;
    if (!this.stepped_aside && abs(dx) < 138) {
      this.stepped_aside = true;
      if (facing * dx < 0 || g.walking) this.wait_left = 0.62;
    }
    const z = clamp01((abs(dx) - 89) / (162 - 89));
    const target = 1 - z * z * (3 - 2 * z);
    this.lane += max(-5 * dt, min(5 * dt, target - this.lane));
    if (this.wait_left > 0) this.wait_left = max(0, this.wait_left - dt);
    else this.porter_time += dt;
  }

  deck(x) {
    for (let i = 1; i < DECK.length; i++) {
      const [bx, by] = DECK[i];
      if (x > bx) continue;
      const [ax, ay] = DECK[i - 1];
      return ay + ((by - ay) * (x - ax)) / (bx - ax);
    }
    return DECK[DECK.length - 1][1];
  }

  foot(t) {
    const x = START + SPAN * t;
    return { x: ZOOM * x + shiftX(t, 1), y: ZOOM * this.deck(x) + shiftY };
  }

  aim(x) {
    const start = this.foot(0).x;
    return clamp01((x - start) / (this.foot(1).x - start));
  }

  actor(g, r, x, face, phase, walking, porter) {
    const frame = porter
      ? walking
        ? floor(phase * 6) % 6
        : 1
      : walking
        ? STEP[floor(phase * 8) % 8]
        : 7;
    const cols = porter ? 3 : 4,
      width = porter ? 512 : 384;
    const [sx, sy] = porter ? [270, PORTER_Y[frame]] : HERO_FEET[frame];
    const k = porter ? (151 / 445) * (1 - this.lane * 0.055) : 155 / 402;
    const y = this.deck(x) + (porter ? -2 - 6 * this.lane : 1 + 4 * this.lane);
    r.ellipse(x, y, walking ? 30 : 22, 3, '301e15a6');

    // 脚下跟随局部桥面坡度，身体保持竖直。让路时脚夫挺直上身。
    const slope = (this.deck(x + 32) - this.deck(x - 32)) / 64;
    const lift = walking ? 1 : 1 + 0.004 * sin(g.bridge_time * 3);
    const lean = porter ? face * this.lane * 0.115 : 0;
    r.save();
    r.transform(face * k, slope * face * k, lean, lift * k, x, y);
    if (!porter && g.packed_bag) {
      const [px, py] = PACK[frame];
      r.img('bundle.png', px - sx - 55, py - sy - 45, 110, 90);
    }
    r.img(
      porter ? 'bridge-porter.webp' : 'bridge-hero.webp',
      -sx,
      -sy,
      width,
      512,
      (frame % cols) * width,
      floor(frame / cols) * 512,
      width,
      512,
    );
    r.restore();
  }

  draw(g, r) {
    const s = g.bridge_time,
      t = g.bridge_t;
    r.save();
    camera(r, t, 0.19);
    r.img('bridge-distance.webp', 0, 0, W, H);
    valley(r, s);
    r.restore();

    r.save();
    camera(r, t, 1);
    r.img(NEAR, 0, 0, W, H);
    cook(r, s);
    const px = this._position_on_bridge();
    if (px < 1750) {
      this.actor(
        g,
        r,
        px,
        this._journey() < 13.5 ? 1 : -1,
        (this.porter_time * 0.575) % 1,
        this.wait_left <= 0,
        true,
      );
    }
    this.actor(
      g,
      r,
      START + t * SPAN,
      g.bridge_face >= 0 ? 1 : -1,
      g.bridge_phase % 1,
      g.walking,
      false,
    );
    r.img('bridge-railing.webp', 0, 0, W, H);
    leaves(r, s);
    r.restore();
  }
}
