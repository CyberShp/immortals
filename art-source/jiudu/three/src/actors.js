// 山村 D。每张图的原点在脚下，地图平移由村庄统一施加。
// 朝北、东北、东、东南、南的支撑脚偏移。每一帧是一只脚或两只脚。
const SOLES = [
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
const GRANNY = { x: 1297, y: 293 };
const STIR = [
  // 截止时刻（百分之一秒），帧号
  [28, 0],
  [47, 3],
  [62, 0],
  [88, 1],
  [99, 2],
  [114, 1],
  [134, 0],
  [156, 3],
  [172, 0],
  [217, 1],
  [231, 3],
  [244, 4],
  [256, 6],
  [268, 7],
  [289, 8],
  [304, 10],
  [334, 9],
  [347, 11],
  [358, 7],
  [371, 6],
  [385, 4],
  [402, 3],
  [419, 1],
  [430, 2],
  [452, 1],
  [481, 0],
  [498, 3],
];
const PACK_CENTER = [
  [0, -77],
  [-14, -77],
  [-23, -77],
  [-19, -77],
  [0, -76],
];
const PACK_WIDTH = [42, 38, 34, 34, 39];
const PACK_RISE = [1, 2, 0, -1, 1, 2, 0, -1, 0];
const NOODLES = 'noodles.webp';
const FAREWELL = 'farewell.webp';
const SERVICE = 'actor-service.webp';
const VILLAGE = 'actor-village.webp';
const EAT_FRAMES = [0, 1, 2, 1, 2, 0, 3, 4];

// Godot 对负的半整数向远离零的方向取整。
function round(v) {
  return v < 0 ? -Math.round(-v) : Math.round(v);
}

function pack(r, p, row, frame, flip, k) {
  const [cx, cy] = PACK_CENTER[row];
  const width = PACK_WIDTH[row];
  r.img(
    'bundle.png',
    p.x + round(((flip ? -cx : cx) - width / 2) * k),
    p.y + round((cy + PACK_RISE[frame] - 17.5) * k),
    round(width * k),
    round(35 * k),
  );
}

function shadow(r, p, height) {
  const w = Math.floor(height * 0.19);
  r.rect(p.x - w - 9, p.y - 4, 2 * w + 7, 10, '39234458');
  r.rect(p.x - w - 3, p.y - 8, 2 * w - 4, 4, '31224854');
  r.rect(p.x - w + 4, p.y - 2, 2 * w - 5, 7, '2e142575');
}

// 三种图集均高 192，锚点以未缩放的单格计。
function cel(r, sheet, p, col, row, width, soleX, soleY, k, flip) {
  r.save();
  r.translate(round(p.x), round(p.y));
  if (flip) r.scale(-1, 1);
  r.img(
    sheet,
    -round(soleX * k),
    -round(soleY * k),
    round(width * k),
    round(192 * k),
    col * width,
    row * 192,
    width,
    192,
  );
  r.restore();
}

function cue(
  r,
  sheet,
  row,
  frame,
  p,
  flip = false,
  k = 1,
  groundShadow = true,
) {
  if (groundShadow) {
    r.rect(p.x - 26, p.y - 5, 52, 9, '33203668');
    r.rect(p.x - 17, p.y - 2, 34, 4, '21142687');
  }
  cel(
    r,
    sheet,
    p,
    Math.min(4, Math.max(0, Math.floor(frame))),
    row,
    224,
    112,
    166,
    k,
    flip,
  );
}

function sample(t, times) {
  let i = 0;
  while (i < times.length && t >= times[i]) ++i;
  return i;
}

function ease(a, b, f) {
  const u = Math.max(0, Math.min(1, f));
  const t = u * u * (3 - 2 * u);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

// 落座只改变画面中的姿势与落点，通行和交互脚点留在过道。
function heroAction(g, r) {
  const t = g.cue_time;
  switch (g.cue) {
    case 'hero.pick':
      if (t < 1.19)
        cue(r, NOODLES, 0, sample(t, [0.14, 0.34, 0.67, 0.92]), g.pos, true);
      else cue(r, NOODLES, 1, Math.min(3, (t - 1.19) * 4.2), g.pos);
      break;
    case 'hero.give':
      cue(r, NOODLES, 1, sample(t, [0.1, 0.25, 0.38, 0.62]), g.pos);
      break;
    case 'hero.eat': {
      const x = g.meal_left ? 582 : 1091;
      if (t < 0.48) {
        const p = ease(g.pos, { x, y: 659 }, t / 0.48);
        cue(r, SERVICE, 0, t * 10, p, g.meal_left, 1.25);
      } else {
        const i = sample(t, [0.69, 0.96, 1.24, 1.47, 1.72, 1.96, 2.4]);
        cue(
          r,
          NOODLES,
          2,
          EAT_FRAMES[i],
          { x, y: 605 },
          g.meal_left,
          1.25,
          false,
        );
      }
      break;
    }
    case 'hero.leave':
      if (t < 1.42) cue(r, FAREWELL, 2, t * 4.25, g.pos);
      else cue(r, FAREWELL, 3, sample(t, [1.68, 1.85, 2.27, 2.54]), g.pos);
      break;
    default:
      return false;
  }
  return true;
}

export function drawHero(g, r) {
  if (heroAction(g, r)) return;
  const height = g.place === 'room' ? 188 : 150;
  const k = height / 150;
  const p = { x: round(g.pos.x), y: round(g.pos.y + g.offset_y()) };
  let frame = g.walking ? Math.floor((g.phase % 1) * 8) : 8;
  if (g.rising > 0 && g.place === 'room' && !g.dialog) {
    const rise = 1 - g.rising / g.RISE_SECONDS;
    const step = ease({ x: g.meal_left ? 608 : 1065, y: 652 }, p, rise);
    p.x = round(step.x);
    p.y = round(step.y);
    frame = 7 - Math.floor(rise * 6);
  }
  shadow(r, p, height);
  const { x, y } = g.face;
  if (g.cue === 'hero.bow')
    return cue(r, VILLAGE, 1, g.cue_time * 6, p, x < 0, k, false);
  if (g.cue === 'hero.bowl')
    return cue(r, SERVICE, 0, g.cue_time * 6, p, x < 0, k, false);

  const row = x || y ? round((Math.atan2(Math.abs(x), -y) * 4) / Math.PI) : 2;
  const flip = x < 0 && row > 0 && row < 4;
  const feet = SOLES[row][frame];
  for (let i = 0; i < feet.length; i += 2) {
    const dx = round(feet[i] * (flip ? -k : k));
    const dy = round(feet[i + 1] * k);
    r.rect(p.x + dx - 9, p.y + dy - 2, 19, 5, '1e142590');
  }
  if (g.packed_bag && row >= 2) pack(r, p, row, frame, flip, k);
  cel(r, 'hero.webp', p, frame, row, 160, 84, 166, k, flip);
  if (g.packed_bag && row < 2) pack(r, p, row, frame, flip, k);
}

export function drawGranny(g, r) {
  const t = g.cue_time;
  if (g.cue === 'granny.dough' && t >= 1.02)
    return cue(r, FAREWELL, 1, (t - 1.02) * 5, GRANNY, true);
  if (g.cue === 'hero.give' && t > 0.7)
    return cue(r, FAREWELL, 1, (t - 0.7) * 5, GRANNY, true);
  if (g.cue === 'hero.leave')
    return cue(
      r,
      FAREWELL,
      0,
      sample(t, [0.22, 0.54, 0.92, 1.25]),
      GRANNY,
      true,
    );

  shadow(r, GRANNY, 137);
  if (g.cue === 'granny.dough')
    return cue(r, VILLAGE, 0, t * 5, GRANNY, false, 1, false);
  const s = (g.clock % 4.98) * 100;
  let frame = 0;
  for (const [end, index] of STIR) {
    if (s < end) {
      frame = index;
      break;
    }
  }
  const u = (frame % 3) * 256,
    v = Math.floor(frame / 3) * 192;
  const x = GRANNY.x - 128,
    y = GRANNY.y - 168;
  // 从锅唇开始裁掉右下角，筷子和手始终可见。
  r.img('cast-granny.webp', x, y, 256, 95, u, v, 256, 95);
  r.img('cast-granny.webp', x, y + 95, 186, 97, u, v + 95, 186, 97);
}

export function drawPorter(g, r) {
  if (g.cue === 'porter.point') {
    cue(
      r,
      NOODLES,
      3,
      sample(g.cue_time, [0.18, 0.35, 1.47, 1.68]),
      g.porter_pos,
      g.porter_pos.x < g.pos.x,
    );
    return;
  }
  const p = { x: round(g.porter_pos.x), y: round(g.porter_pos.y) };
  shadow(r, p, 130);
  const frame = g.porter_walking ? Math.floor((g.porter_phase % 1) * 8) : 2;
  cel(
    r,
    'cast-porter.webp',
    p,
    frame % 4,
    Math.floor(frame / 4),
    256,
    128,
    168,
    1,
    g.porter_face > 0,
  );
}
