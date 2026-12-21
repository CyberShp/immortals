import { drawHero, drawPorter, drawGranny } from './actors.js';
import { drawWheel } from './wheel.js';

const BACKDROP = 'd-backdrop.webp';
const CANOPY = 'd-canopy.webp';
const ENTRY = 'entry.png';
const ROOM = 'room.png';
const ORIGIN_X = -133,
  ORIGIN_Y = -692;
const AUTUMN = ['fcbb39', 'dd3816', 'ff7011', 'bf1c12'];
const { abs, cos, floor, max, min, PI, round, sin } = Math;

// These masks reuse the original source pixels at their world coordinates.
// Gaps in the rails, doorways and around the table remain open to the actors.
const DOORWAY = [
  [1082, 110],
  [1182, 110],
  [1181, 199],
  [1172, 192],
  [1172, 175],
  [1082, 175],
];
const BRIDGE_RAIL = [
  [388, 628],
  [397, 602],
  [423, 602],
  [423, 606],
  [490, 590],
  [490, 577],
  [521, 577],
  [523, 584],
  [640, 584],
  [640, 577],
  [673, 577],
  [674, 590],
  [758, 608],
  [766, 601],
  [797, 601],
  [797, 657],
  [768, 657],
  [663, 624],
  [520, 623],
  [420, 664],
  [388, 665],
];
const LEFT_POST = [
  [1032, 349],
  [1071, 348],
  [1071, 364],
  [1178, 364],
  [1178, 322],
  [1213, 322],
  [1217, 344],
  [1217, 452],
  [1033, 452],
];
const RIGHT_POST = [
  [1331, 351],
  [1365, 351],
  [1366, 369],
  [1616, 369],
  [1619, 456],
  [1334, 455],
];
const MAPLE = [
  [85, 210],
  [223, 209],
  [357, 230],
  [433, 342],
  [541, 373],
  [477, 419],
  [349, 397],
  [320, 469],
  [290, 429],
  [211, 457],
  [134, 530],
  [91, 560],
  [32, 568],
];
const TABLE = [
  [216, 558],
  [296, 558],
  [296, 475],
  [444, 474],
  [444, 443],
  [495, 443],
  [495, 473],
  [539, 473],
  [539, 556],
  [616, 555],
  [616, 667],
  [543, 667],
  [539, 708],
  [302, 708],
  [294, 671],
  [217, 670],
];
const LEFT_FRAME = [
  [0, 822],
  [637, 822],
  [641, 792],
  [681, 790],
  [739, 747],
  [746, 748],
  [748, 930],
  [0, 937],
];
const RIGHT_FRAME = [
  [925, 748],
  [932, 748],
  [989, 790],
  [1024, 790],
  [1030, 822],
  [1672, 822],
  [1672, 941],
  [925, 941],
];
const BACK_LEFT = [
  [717, 103],
  [785, 62],
  [785, 292],
  [719, 345],
];
const BACK_RIGHT = [
  [925, 60],
  [951, 60],
  [951, 342],
  [925, 342],
];
const TABLE_RIGHT = TABLE.map(([x, y]) => [x + 840, y]);
const RACK_PATCHES = [
  [1665, -305, 40, 9, 1658, -305, 7],
  [1665, -296, 21, 58, 1656, -296, 10],
  [1686, -296, 19, 58, 1774, -296, 9],
  [1667, -238, 36, 12, 1656, -238, 10],
];

export function drawVillage(g, r) {
  if (g.place === 'bridge') return;
  if (g.place === 'room') return drawRoom(g, r);
  r.save();
  r.translate(-round(g.cam.x), -round(g.cam.y));
  r.img(BACKDROP, ORIGIN_X, ORIGIN_Y);
  const fraction = min(1, max(0, (g.pos.x - 980) / 165));
  const opacity = fraction * fraction * (3 - 2 * fraction);
  if (opacity > 0) r.img(CANOPY, 1282, 387, 390, 327, 0, 0, 390, 327, opacity);
  if (g.task >= 2 && (g.cue !== 'hero.pick' || g.cue_time >= 0.38)) {
    // Remove just the left bunch at the grab frame. Restore soil, bamboo and foliage.
    for (const [x, y, w, h, sx, sy, sw] of RACK_PATCHES) {
      r.img(BACKDROP, x, y, w, h, sx - ORIGIN_X, sy - ORIGIN_Y, sw, h);
    }
  }
  water(r, g.clock);
  drawWheel(r, g.clock);
  stove(r, g.clock);
  drawGranny(g, r);
  g.draw_cursor(r);
  if (g.pos.y >= g.porter_pos.y) {
    drawPorter(g, r);
    drawHero(g, r);
  } else {
    drawHero(g, r);
    drawPorter(g, r);
  }
  exteriorOcclusion(r, g.pos);
  leaves(r, g);
  r.restore();
}

function exteriorOcclusion(r, { x, y }) {
  if (y < 655) r.texPoly(ENTRY, BRIDGE_RAIL, BRIDGE_RAIL);
  if (y < 461 && x > 1020) {
    r.texPoly(ENTRY, LEFT_POST, LEFT_POST);
    r.texPoly(ENTRY, RIGHT_POST, RIGHT_POST);
    if (y < 320) r.texPoly(ENTRY, DOORWAY, DOORWAY);
  }
  if (x < 390 && y < 621) r.texPoly(ENTRY, MAPLE, MAPLE, 0.59);
}

function drawRoom(g, r) {
  r.img(ROOM, 0, 0);
  const behind = g.pos.y < 664 && g.cue !== 'hero.eat';
  if (g.task === 4) {
    clearSteam(r, g.meal_left);
    if (!behind) mealLayer(g, r);
  }
  g.draw_cursor(r);
  drawHero(g, r);
  // The stool supports the seated hero. The table masks a passing hero.
  if (behind) {
    r.texPoly(ROOM, TABLE, TABLE);
    r.texPoly(ROOM, TABLE_RIGHT, TABLE_RIGHT);
    if (g.task === 4) mealLayer(g, r);
  }
  r.texPoly(ROOM, LEFT_FRAME, LEFT_FRAME);
  r.texPoly(ROOM, RIGHT_FRAME, RIGHT_FRAME);
  if (g.pos.y < 381) {
    r.texPoly(ROOM, BACK_LEFT, BACK_LEFT);
    r.texPoly(ROOM, BACK_RIGHT, BACK_RIGHT);
  }
  if (g.task !== 4 || !g.meal_left) steam(r, 390, 499, g.clock);
  if (g.task !== 4 || g.meal_left) steam(r, 1202, 498, g.clock);
}

function corners(x, y, w, h) {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

function blendPlank(r, x, y, w, h, sx, sw, fromLeft) {
  const alphas = fromLeft ? [1, 0, 0, 1] : [0, 1, 1, 0];
  r.texPoly(ROOM, corners(x, y, w, h), corners(sx, y, sw, h), 1, alphas);
}

function clearSteam(r, left) {
  // Restore floorboards before drawing the hero behind the empty bowl.
  if (left) {
    r.img(ROOM, 364, 414, 64, 60, 498, 414, 64, 60);
    blendPlank(r, 364, 414, 64, 60, 351, 13, true);
    blendPlank(r, 407, 414, 21, 60, 425, 16, false);
  } else {
    r.img(ROOM, 1182, 438, 48, 36, 1226, 438, 22, 36);
    blendPlank(r, 1182, 438, 48, 36, 518, 48, true);
  }
}

// The counter has matching blue porcelain. Keep each table's original rim and base.
const circle = Array.from({ length: 32 }, (_, i) => [
  cos((i * PI) / 16),
  sin((i * PI) / 16),
]);
const bowlUV = circle.map(([u, v]) => [1163 + 31.5 * u, 255 + 13 * v]);
const bowls = [388, 1203].map((x) =>
  circle.map(([u, v]) => [round(x + 40 * u), round(519 + 19 * v)]),
);

function mealLayer(g, r) {
  const left = g.meal_left;
  if (left) {
    r.img(ROOM, 364, 474, 64, 25, 336, 474, 26, 25);
    blendPlank(r, 364, 474, 64, 25, 426, 18, false);
  } else {
    r.img(ROOM, 1182, 474, 48, 25, 1229, 474, 23, 25);
  }
  if (g.cue === 'hero.eat') {
    // Carry the bowl off the table for the duration of the eating animation.
    if (left) {
      r.img(ROOM, 344, 498, 88, 66, 335, 498, 9, 66);
      blendPlank(r, 344, 498, 88, 66, 492, 36, false);
    } else {
      r.img(ROOM, 1160, 498, 86, 57, 1148, 498, 11, 57);
      blendPlank(r, 1160, 498, 86, 57, 492, 36, false);
      r.img(ROOM, 1160, 555, 64, 9, 1147, 555, 12, 9);
    }
    return;
  }
  r.texPoly(ROOM, bowls[left ? 0 : 1], bowlUV);
  const x = left ? 388 : 1203;
  const ink = '385082';
  for (let i = 0; i < 7; i++) r.rect(x - 9 + i * 2, 526 - i, 3, 1, ink);
  for (let i = 0; i < 3; i++) {
    r.rect(x - 6 + i * 3, 522 - i * 2, 2, 3, ink);
    r.rect(x - 3 + i * 3, 524 - i * 2, 4, 2, ink);
  }
  r.rect(x + 3, 518, 4, 2, ink);
}

function stove(r, t) {
  steam(r, 1372, 201, t, 0.8);
  for (let i = 0; i < 6; i++) {
    const fire = sin((i + 0.4) * 83.3 + floor(t * 10));
    r.rect(
      1356 + i * 6,
      round(244 - fire * 2),
      4,
      3 + round(2 * fire),
      'ffc33b',
    );
  }
}

function steam(r, px, py, t, strength = 1) {
  for (let i = 0; i < 13; i++) {
    const v = (i / 13 + t * 0.47) % 1;
    const w = 4 + round(v * 6);
    const x = px + strength * (sin(v * 8 + t * 2) * 10 + cos(i * 89) * 7);
    r.rect(
      round(x),
      round(py - v * 64 * strength),
      w,
      w + 2,
      'fff4db',
      0.4 * sin(v * PI),
    );
  }
}

function water(r, t) {
  const tick = floor(t * 11);
  for (let i = 0; i < 126; i++) {
    const q = (tick + 13 * i) % 30;
    const u = (i * 739.1) % 1;
    let x, y;
    switch (i % 5) {
      case 0:
      case 1:
        y = 218 + ((i * 17) % 251) + q;
        x = 588 + sin(y * 0.012) * 77 + (u - 0.5) * 188;
        break;
      case 2:
        y = 678 + ((i * 43) % 249) + q;
        x = 505 + u * 158;
        break;
      case 3:
        x = 593 + u * 66;
        y = 5 + ((i * 7) % 126) + q;
        break;
      default:
        x = 700 + u * 60;
        y = 161 + ((i * 21) % 75) + q;
    }
    const glint = 0.79 * sin((PI * q) / 30);
    r.rect(round(x), y, 4 + (i % 5), 3, 'edffff', glint);
    if (q > 9 && q < 19 && i % 4 === 0)
      r.rect(round(x) + 2, y - 3, 2, 9, 'ffffff', glint);
  }
}

function leaves(r, g) {
  const t = g.clock;
  for (let i = 0; i < 42; i++) {
    const v = (t * 0.12 + 0.159 * i) % 1;
    const x = round(
      ((i * 413.7) % 2421) -
        64 +
        108 * v +
        26 * sin(t * 1.62 + i) -
        g.cam.x * 0.041,
    );
    const y = round(((i * 312.7) % 1705) - 795 + 450 * v - g.cam.y * 0.045);
    if ((x > 414 && x < 1375 && y > 0 && y < 508) || abs(x - g.pos.x) > 1080)
      continue;
    const alpha = min(1, 10 * v, 8 * (1 - v));
    const color = AUTUMN[i % 4];
    const w = 4 + round(3 * sin(t * 4 + i));
    r.rect(x, y, 3, 7, color, alpha);
    r.rect(x - w, y + 3, w * 2 + 2, 3, color, alpha);
    r.rect(x + 2, y + 7, 2, 3, '992a13', alpha);
  }
}
