// 独立前景，原画始终静止。握点在 (0,0)，手、袖、绳和工具共用接触点。
// 切镜时只读已确认的决定；动画时间不写入人物或存档。
import { skinTones, getPortraitSprite } from './portrait.js';
import {
  drawExtraGesture,
  extraFamilyIndex,
  hangExtraTool,
} from './gestures-extra.js';

const ink = '#281628',
  honey = '#ffc766',
  ivory = '#fff1bf';
function ease(n) {
  const t = Math.max(0, Math.min(1, n));
  return t * t * (3 - 2 * t);
}
const fabric = ['#fbe2b8', '#d1a27d', '#9e6156', '#733d42', '#492337'];

export function hasGesture(family) {
  return Number.isInteger(family) && family >= 0 && family < 12;
}

export function gestureFor(family, step, choice) {
  const offset = step === 'a' ? 0 : 2;
  if (family === 0) return offset + choice;
  if (family === 6) return 4 + offset + choice;
  if (family === 11) return 8 + offset + choice;
  const idx = extraFamilyIndex(family);
  if (idx >= 0) return 12 + idx * 4 + offset + choice;
  return null;
}

const GESTURE_TIMES = [
  2360, 2360, 1840, 1840, // 0: 阿婆家
  2280, 2320, 1960, 2120, // 6: 守潮院门
  2200, 2200, 2000, 1920, // 11: 船棚伙计
  2160, 2200, 1960, 2040, // 1: 茶铺
  2200, 2200, 1960, 1960, // 2: 山上家人
  2200, 2160, 1960, 2040, // 3: 百家饭
  2120, 2160, 2000, 1960, // 4: 药铺
  2240, 2200, 1920, 2000, // 5: 碗行
  2160, 2200, 1960, 2000, // 7: 戏棚
  2200, 2120, 1960, 2080, // 8: 补网
  2160, 2200, 2000, 1960, // 9: 看铺
  2160, 2120, 1960, 2040, // 10: 守泉
];

export function gestureTime(kind) {
  return GESTURE_TIMES[kind] ?? 2000;
}

const CONTACT_RATIO = [
  0.25, 0.25, 0.78, 0.78, // 0
  0.28, 0.3, 0.68, 0.74, // 6
  0.32, 0.3, 0.65, 0.72, // 11
  0.3, 0.32, 0.7, 0.72, // 1
  0.28, 0.3, 0.68, 0.72, // 2
  0.32, 0.3, 0.7, 0.72, // 3
  0.28, 0.3, 0.7, 0.74, // 4
  0.3, 0.32, 0.7, 0.72, // 5
  0.28, 0.3, 0.68, 0.72, // 7
  0.3, 0.28, 0.7, 0.72, // 8
  0.3, 0.32, 0.7, 0.72, // 9
  0.28, 0.3, 0.7, 0.74, // 10
];
const CONTACT_SOUND = [
  'water', 'wood', 'tick', 'latch', // 0
  'drop', 'water', 'latch', 'wood', // 6
  'wood', 'port', 'wood', 'tick', // 11
  'tick', 'wood', 'click', 'tick', // 1
  'drop', 'wood', 'latch', 'wood', // 2
  'wood', 'latch', 'tick', 'click', // 3
  'wood', 'latch', 'tick', 'click', // 4
  'drop', 'wood', 'latch', 'tick', // 5
  'tick', 'wood', 'click', 'latch', // 7
  'water', 'tick', 'wood', 'island', // 8
  'wood', 'water', 'latch', 'tick', // 9
  'water', 'tick', 'latch', 'wood', // 10
];

const pathCache = new Map();
function getPath(d) {
  if (typeof Path2D !== 'function') return d;
  let shape = pathCache.get(d);
  if (shape) {
    pathCache.delete(d);
    pathCache.set(d, shape);
    return shape;
  }
  shape = new Path2D(d);
  if (pathCache.size >= 128) pathCache.delete(pathCache.keys().next().value);
  pathCache.set(d, shape);
  return shape;
}

function brush(c, trim = false) {
  c.lineJoin = c.lineCap = 'round';
  function path(d, fill, stroke = ink, w = 1.5) {
    const shape = getPath(d);
    const hasPath2D = typeof Path2D === 'function';
    if (fill) {
      c.fillStyle = fill;
      if (hasPath2D) c.fill(shape);
      else c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = w;
      if (hasPath2D) c.stroke(shape);
      else c.stroke();
    }
  }
  const line = (d, col, w) => path(d, null, col, w);
  const at = (x, y, r, fn) => {
    c.save();
    c.translate(Math.round(x), Math.round(y));
    c.rotate(r);
    fn();
    c.restore();
  };
  function dot(x, y, w, h, color) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fill();
  }
  function thread(d) {
    line(d, '#641a2b', 3.5);
    line(d, '#fa4738', 2);
    line(d, '#ffaf66', 0.65);
  }

  // 袖从镜头下侧伸入。掌心在物后，弯指和拇指在物前。
  function sleeve(s) {
    path('M-12 -3 Q-30 3 -44 13 L-31 36 L-6 13 Q2 10 8 3 L4 -8 Z', s[1]);
    path('M-37 23L-10 8L2 5L-12 19L-31 38Z', s[2], null);
    path(
      'M-25 5 L-35 1 L-54 11 L-55 17 L-83 20 L-130 39 L-165 132 L-38 119 L-31 51 L-16 31 Z',
      '#285459',
      ink,
      2,
    );
    path('M-34 32 L-56 53 L-51 39 L-109 62 L-55 17 L-44 20 Z', '#44867d', null);
    path('M-25 37 L-50 85 L-43 55 L-78 90 L-53 46 L-66 49 Z', '#152f42', null);
    path('M-50 13 L-27 2 Q-26 18 -13 28 L-31 46 Q-48 34 -50 13Z', '#f1dfb7');
    path('M-48 23L-31 33 L-36 23 L-21 34 L-30 44Z', '#bd8b71', null);
    line('M-50 18Q-45 42 -35 46M-56 22L-72 34', '#80c4ae', 2);
    line('M-27 5L-43 13 M-24 12L-39 18', ivory, 1);
    if (trim) {
      line('M-55 17Q-51 39 -35 49', '#51332f', 7);
      line('M-56 17l5 4 -2 6 6 2 -1 6 6 1 1 6 6 1 1 6', honey, 2);
      line('M-51 15Q-47 35 -31 45', ivory, 1.5);
    }
  }
  function reachHand(s) {
    sleeve(s);
    // Dorsal view. Index to little finger close in a stagger, away from the thumb.
    path(
      'M-20 -1 L-11 -13 Q-5 -21 2 -26 Q6 -28 8 -25 Q10 -23 6 -18 L3 -14 L14 -16 L34 -17 Q43 -17 42 -13 Q42 -10 36 -10 L21 -8 L44 -8 Q50 -7 48 -3 L45 -1 L20 0 L40 1 Q45 2 43 6 L39 8 L17 7 L30 10 Q36 13 32 16 L26 16 L-2 13 Q-9 11 -16 16',
      s[1],
      s[4],
      1.4,
    );
    path('M-16 11Q-7 5 6 8L20 11L12 11L-1 11L-14 15Z', s[2], null);
    line('M-15 -6L-3 -18M9 -14L34 -15M25 -6L44 -6M24 2L39 4', s[0], 1.7);
    line(
      'M12 -7L21 -8M16 1L22 0M10 6L17 7M-8 0L1 -11M27 -13L27 -11M31 -5L31 -3M27 3L27 5',
      s[2],
      1.2,
    );
    line('M-2 -13l4 -6M12 -3l9 -1M1 4l8 1', s[0], 1.2);
  }
  function grip(s, close, over) {
    if (!over) {
      sleeve(s);
      path(
        'M-20 3L-16 -10 Q-13 -20 -5 -20 L10 -16 Q15 -13 13 -5 L4 9 L-11 14Z',
        s[2],
      );
      return;
    }
    for (let i = 0; i < 4; i++) {
      const x = i * 5 - 5,
        l = (1 - close) * (11 - 2 * i);
      at(x, -12 + i * 2, -0.35 + 0.48 * (1 - close), () => {
        path(
          'M-4 1Q-4 -6 0 -6Q4 -6 4 0L4 ' +
            (8 + l) +
            ' Q2 ' +
            (14 + l) +
            ' -2 ' +
            (11 + l) +
            ' L-4 6Z',
          s[1],
          s[4],
          1.2,
        );
        line('M-2 -2L0 -3L2 -2', s[0], 1.8);
        line('M0 6L3 5', s[2], 1);
      });
    }
    path('M-20 1Q-18 -12 -11 -12L1 -6 Q6 -3 2 1 Q0 4 -10 0L-12 8', s[1], s[4]);
    line('M-15 -9L-11 -10 L-3 -6', s[0], 2);
    line('M-6 -4L0 -2 M-12 4L-16 9', s[2], 1.2);
  }
  function spoon() {
    path(
      'M-48 -4 Q-51 -9 -43 -9 L58 -4 Q73 -11 82 -5 Q90 2 73 9 L58 4 L-46 4 Z',
      '#aa572b',
      ink,
      2,
    );
    path('M-45 -7L54 -3L53 0L-46 -2Z', honey, null);
    path('M54 0Q70 -15 94 -4Q90 13 72 15Q61 14 54 0Z', '#773a26', ink, 1.8);
    path('M54 0Q67 -17 94 -4Q83 7 54 0Z', '#de8e46', '#552331');
    path('M60 -1Q74 -7 89 -4Q80 3 60 -1Z', '#742f23', null);
    line('M58 -1L67 -7L82 -8M-35 -1L-19 0M31 0L47 0', honey, 1.2);
    dot(-41, -3, 2.4, 2.4, ink);
  }
  function pad(t, closeup = false) {
    c.save();
    if (closeup) {
      c.beginPath();
      c.rect(-96, -22, 138, 75);
      c.clip();
    }
    path('M-95 -14Q-8 -10 95 -17L97 -6Q-20 3 -96 -3Z', '#9d5227', ink, 1.8);
    line('M-92 -12Q-9 -9 91 -15', honey, 2.4);
    c.restore();
    path('M-46 -9Q-18 -19 36 -12L52 -6L47 20Q18 31 -52 20Z', '#353355');
    path('M-47 -5L-32 -12Q5 -17 43 -8L47 5Q7 13 -47 5Z', '#606487');
    path('M-40 -3L-14 -9L-29 1L-5 3L-44 4Z', '#9393a0', null);
    path('M15 -10L32 -6L29 6L12 5Z', '#e0ba82', '#4c3041', 1);
    line('M14 -8l4 1m3 1l4 1m3 1l3 2m-3 5l-4 0m-3 0l-5 0', ivory, 1);
    for (const x of [-33, 38]) {
      at(x, 0, 0, () => {
        const y = 32 - 11 * t;
        const d = 'M-2 -10Q-6 0 -2 ' + y + 'L2 ' + y + 'L3 -10';
        line(d, '#492230', 5);
        line(d, '#c98b55', 3.4);
        line(d, ivory, 1.2);
        line('M-1 17l-5 8m7 -7l6 4', honey, 2);
        line('M-4 3l-11 ' + 8 * t + 'M4 5l8 ' + 6 * t, '#24233b', 1.4);
      });
    }
  }
  function sticks(t) {
    for (const sign of [-1, 1])
      at(0, sign * 4, sign * (1 - t) * 0.09, () => {
        path('M-75 -3L72 -3L73 0L71 3L-75 4L-77 1Z', '#a74a27', ink, 1.4);
        line('M-74 -2L69 -2', honey, 1.7);
        line('M-65 -1h24', '#f4b24e', 2);
        line('M-69 -2v5m5 -5v5m5 -5v5', ivory, 1.2);
      });
  }
  // Pinching fingers approach from the other side of the table.
  function pinch(x, y, t) {
    at(x, y, -0.24, () => {
      path(
        'M106 -23L48 -21L29 -15L12 -15L-2 -4Q-4 1 0 1L17 -7L10 -1L2 3Q1 7 7 8L20 4L32 3L50 -5L112 -1Z',
        fabric[1],
      );
      path('M4 6L25 -4L15 3L51 -10L49 -4L23 5L7 8Z', fabric[2], null);
      line('M1 -3L12 -12L27 -13', fabric[0], 2);
      line(
        'M14 -11L16 -8 M22 -12L20 -8 M25 -8L28 -11 M28 -1L32 -5',
        fabric[3],
        1.1,
      );
      path('M44 -23L61 -24L64 -1L48 -3Z', '#e2c8a4');
      line('M49 -21L52 -4M54 -21L56 -4', '#b49074', 2);
      path(
        'M59 -26L66 -30L104 -31L176 -38L207 25L85 6L61 2Z',
        '#67335a',
        ink,
        2,
      );
      path('M63 -24L94 -28L76 -22L121 -22L80 -16L62 -10Z', '#9a5275', null);
      line('M64 -17L66 -2M75 -14L75 -22', '#c9868f', 1.6);
      if (t) {
        line('M-13 10L14 -8', '#492d3b', 3);
        line('M-13 10L14 -8', '#f3fdff', 2.25);
        line('M-12 5v9M-16 9h8', ivory, 0.9);
      }
    });
  }
  function bronzeString(x = 0, vib = 0) {
    path(
      'M' +
        (x - 6) +
        ' -26 L' +
        (x + 6) +
        ' -26 L' +
        (x + 8) +
        ' 34 L' +
        (x - 8) +
        ' 34 Z',
      '#59342a',
      ink,
      1.8,
    );
    line(
      'M' + x + ' -28 Q' + (x + vib) + ' 4 ' + x + ' 36',
      '#d99a44',
      2.4,
    );
    line('M' + (x - 1) + ' -24 L' + (x - 1) + ' 32', honey, 0.9);
  }
  function poleShaft(length = 110) {
    path(
      'M-6 ' +
        (-length / 2) +
        ' L6 ' +
        (-length / 2) +
        ' L5 ' +
        (length / 2) +
        ' L-5 ' +
        (length / 2) +
        ' Z',
      '#698548',
      ink,
      1.8,
    );
    line(
      'M-2 ' + (-length / 2 + 4) + ' L-2 ' + (length / 2 - 4),
      '#d6df8a',
      1.4,
    );
    for (const dy of [-length / 4, 0, length / 4]) {
      line('M-7 ' + dy + ' H7', '#354829', 2.4);
      line('M-6 ' + (dy - 1) + ' H6', ivory, 1);
    }
  }
  function handLamp(glow = 1) {
    dot(0, 8, 22 + 8 * glow, 22 + 8 * glow, '#ffc14733');
    dot(0, 8, 12 + 4 * glow, 14 + 4 * glow, '#ffc76655');
    path('M-13 -8 H13 L11 22 H-11 Z', '#3e2324', ink, 2);
    path('M-9 -4 H9 L8 18 H-8 Z', '#ffdc8a', '#9c5224', 1.4);
    path('M-4 -2 H4 L3 15 H-3 Z', ivory, null);
    line('M0 -4 V18 M-9 7 H9', '#5a2e25', 1.6);
    path('M-15 -11 H15 V-6 H-15 Z', '#6b3b28', ink, 1.8);
    path('M-13 21 H13 V25 H-13 Z', '#6b3b28', ink, 1.8);
    line('M-7 -11 Q0 -26 7 -11', '#a58c65', 2.2);
    line('M0 25 V33', '#d93d32', 2.4);
  }
  function carpenterMallet() {
    path('M-5 -6 L5 -6 L7 52 L-7 52 Z', '#a86939', ink, 1.8);
    line('M-2 -4 L-2 48', '#f0bd72', 1.4);
    path('M-28 -26 L28 -26 L30 -2 L-30 -2 Z', '#7d442a', ink, 2);
    path('M-26 -24 L26 -24 L25 -17 L-25 -17 Z', '#c98849', null);
    line('M-20 -24 V-4 M20 -24 V-4', '#3d2224', 1.8);
    line('M-18 -20 H18', honey, 1.1);
  }
  function hornTube() {
    path('M-52 -10 L36 -20 L40 20 L-52 10 Z', '#a87d45', ink, 2);
    path('M-50 -8 L34 -17 L34 -9 L-50 -2 Z', '#edd087', null);
    dot(38, 0, 7, 20, '#3a2224');
    dot(39, 0, 4, 15, '#5b392b');
    for (const dx of [-38, -14, 14]) {
      line('M' + dx + ' -13 L' + dx + ' 13', '#492522', 3.4);
      line('M' + dx + ' -12 L' + dx + ' 12', '#d79e54', 1.5);
    }
  }
  function crowbarTool() {
    path('M-68 18 L56 -18 L60 -10 L-64 26 Z', '#555d6e', ink, 2);
    line('M-64 18 L54 -16', '#bcc9d6', 1.6);
    path('M52 -19 L72 -24 L76 -16 L60 -10 L66 -2 L54 -4 Z', '#768295', ink, 1.8);
    line('M-66 18 L-74 28 L-60 28', '#3c4352', 3);
  }
  function woodWedge(s = 1) {
    c.save();
    c.scale(s, s);
    path('M-34 8 L28 -16 L32 10 L-34 12 Z', '#c98849', ink, 1.8);
    path('M-26 7 L26 -13 L27 -4 L-16 8 Z', '#ffe09b', null);
    line('M-6 4 L20 -5 M2 8 L22 2', '#7a4526', 1.2);
    c.restore();
  }
  function bellCord() {
    path('M-5 -62 H5 V58 H-5 Z', '#9e322e', ink, 1.8);
    line('M-1 -60 V56', '#f26a4b', 1.6);
    for (const y of [-36, -12, 12, 36]) {
      line('M-6 ' + (y - 4) + ' L6 ' + (y + 4), '#ffc766', 1.6);
    }
    path('M-12 0 L0 -12 L12 0 L0 12 Z', '#d62324', '#63141f', 2);
    line('M-7 0 L0 -7 L7 0 L0 7 Z', '#ff9f66', 1.2);
  }
  return {
    line,
    at,
    dot,
    thread,
    reachHand,
    grip,
    spoon,
    pad,
    sticks,
    pinch,
    path,
    bronzeString,
    poleShaft,
    handLamp,
    carpenterMallet,
    hornTube,
    crowbarTool,
    woodWedge,
    bellCord,
  };
}

export function drawGesture(canvas, kind, look, time, preview = false) {
  const c = canvas.getContext('2d');
  const {
    line,
    at,
    dot,
    thread,
    reachHand,
    grip,
    spoon,
    pad,
    sticks,
    pinch,
    path,
    bronzeString,
    poleShaft,
    handLamp,
    carpenterMallet,
    hornTube,
    crowbarTool,
    woodWedge,
    bellCord,
  } = brush(c, look.trim);
  const s = skinTones[look.skin];
  c.clearRect(0, 0, canvas.width, canvas.height);
  const t = preview ? 0 : Math.min(time / gestureTime(kind), 1);
  const step = (lo, hi) => ease((t - lo) / (hi - lo));
  const reach = step(0, 0.21),
    hold = step(0.17, 0.31),
    pull = step(0.31, 0.77),
    end = step(0.78, 1);
  c.save();
  c.translate(canvas.width / 2, canvas.height / 2);
  if (kind >= 12) {
    drawExtraGesture(
      c,
      { path, line, at, dot, thread, reachHand, grip, skin: s },
      kind,
      look,
      t,
      step,
      preview,
    );
    c.restore();
    return;
  }
  if (preview) {
    c.scale(0.88, 0.88);
    if (kind === 0) at(-15, 0, 0.32, spoon);
    if (kind === 1) pad(0.9);
    if (kind === 2) at(0, 0, -0.16, () => sticks(0.45));
    if (kind === 3)
      at(32, -14, 0.13, () => {
        path('M-77 15L-30 0L-8 28L-43 51L-75 38Z', '#307675', ink, 3);
        path('M-31 1L-19 -3L2 23L-12 31Z', '#ffe3aa', ink, 3);
        line('M-50 9L-30 36', '#eacb91', 3);
      });
    if (kind === 4) {
      bronzeString(-22, 0);
      bronzeString(0, 2);
      bronzeString(22, 0);
    }
    if (kind === 5) at(0, 0, 0.92, () => poleShaft(96));
    if (kind === 6) at(0, 0, 0.12, bellCord);
    if (kind === 7) at(0, -6, -0.05, () => handLamp(0.8));
    if (kind === 8) at(-6, 8, -0.45, carpenterMallet);
    if (kind === 9) at(0, 0, -0.14, hornTube);
    if (kind === 10) at(-4, 0, -0.18, crowbarTool);
    if (kind === 11) at(0, 2, -0.15, () => woodWedge(1.15));
    c.restore();
    return;
  }
  // The palm reaches the tool first. After contact, the forearm and grip
  // share the raised or stirring trajectory of the utensil.
  if (kind === 1) {
    // The whole load rises with the wearer's shoulder after the palm clamps.
    // The long part of the pole lies behind the neck, the binding in front.
    const y = 32 + hold * 5 - 31 * pull + 3 * Math.sin(2 * Math.PI * pull);
    const x = -10 + 8 * pull;
    at(x, y, -0.05 * pull, () => {
      path(
        'M-144 -10 Q-18 -25 155 -7 L153 1 Q-24 -15 -143 0Z',
        '#96502c',
        ink,
        2,
      );
      line('M-142 -8Q-18 -22 152 -5', honey, 2.2);
      for (const dx of [-124, 134])
        at(dx, 0, 0.16 * Math.sin(pull * 6), () => {
          for (const j of [-1, 1]) {
            line('M0 -10L' + j * 16 + ' 80', '#4b2426', 4);
            line('M0 -10L' + j * 16 + ' 80', '#dbac6c', 2);
          }
          line('M-3 -11L-1 1M0 -11L2 1M3 -11L5 1', ivory, 2.4);
        });
    });
    const bust = getPortraitSprite(look, true, 'river');
    c.imageSmoothingEnabled = false;
    // Continue the vest past the portrait crop and into the supporting elbow.
    at(x, y, 0, () => {
      path('M-15 48L103 47L116 116L-20 109Z', '#265457', ink, 2);
      path('M81 39L101 45L112 99L84 105Z', '#e4c69a', ink);
      path('M88 47L96 54L105 86L96 76Z', ivory, null);
      path('M25 103L48 55L70 48L55 92Z', '#398176', null);
      line('M47 52L25 100 M2 57L12 77', '#122338', 3);
    });
    c.drawImage(bust, x - 28, Math.round(y - 95), 150, 150);
    at(x - 20, y, -0.05 * pull, () => {
      c.scale(0.78, 0.78);
      pad(hold, true);
    });
    // Anatomical right arm on the viewer's left. Its elbow stays below
    // the pad; only the wrist and fingertips come up over the bamboo.
    at(x, y, 0, () => {
      path(
        'M-4 21 Q-23 15 -40 33 L-62 63 Q-68 94 -44 88 Q-17 81 -5 61 L8 35 Z',
        '#dfbd91',
        ink,
        2,
      );
      path('M-10 22Q-23 20 -35 43L-24 39L-33 48L-8 33Z', ivory, null);
      line('M-7 49l-20 17 6 -10 -12 6', '#966357', 2);
      const lift = 26 * (1 - reach);
      at(-80 - lift * 0.26, -6 + lift, 0, () => {
        const e = 81 - lift;
        path(
          'M-11 19L11 15Q22 29 32 ' +
            (e - 15) +
            'Q41 ' +
            (e + 2) +
            ' 22 ' +
            (e + 7) +
            'L12 ' +
            (e + 6) +
            'Q-6 ' +
            (e - 2) +
            ' -11 19Z',
          '#f0d4ae',
          ink,
          2,
        );
        path(
          'M-8 28L1 37L-1 30L16 ' + (e - 6) + 'L9 ' + (e - 7) + 'Z',
          '#bf8c6c',
          null,
        );
        line('M11 26L27 ' + (e - 13) + 'M3 31L15 40', ivory, 2);
        path('M-13 17L11 12L15 24L-10 31Z', '#34706e', ink, 2);
        line('M-9 21L11 17', look.trim ? honey : '#98ccad', 2);
        // Thumb curls under the beam towards the collar, four visible
        // knuckles rotate over its upper edge.
        const curl = 1 - hold;
        path(
          'M-10 17L-14 4Q-16 -5 -10 -9L7 -8L11 1L16 -3Q21 -3 18 3L9 14L-4 18Z',
          s[1],
          s[4],
          1.6,
        );
        path('M-9 15L7 8L12 4L9 13L-5 17Z', s[2], null);
        line('M5 6L12 2M-9 9L-1 10', s[3], 1.2);
        for (let i = 0; i < 4; i++) {
          const fx = -11 + i * 5,
            fy = -6 - [0, 2, 3, 1][i];
          at(fx, fy, curl * (i - 1) * 0.19, () => {
            if (curl > 0.5) {
              const span = [7, 11, 13, 10][i] * curl;
              path(
                'M-3 7V0L-2 ' +
                  -span +
                  'Q0 ' +
                  (-span - 4) +
                  ' 2 ' +
                  -span +
                  'L3 7',
                s[1],
                s[4],
                1,
              );
              line('M0 -1L0 ' + (-span + 2), s[0], 1.5);
              return;
            }
            const tip = (i === 0 ? 6 : 9) * (1 - curl);
            path(
              'M-3 6L-3 -1Q-2 -5 2 -4Q4 -3 3 0L3 ' + tip + 'q-3 4 -5 1L-3 6Z',
              s[1],
              s[4],
              1.1,
            );
            line('M-1 -2L1 -2', s[0], 1.8);
            line('M-1 2L2 2', s[2], 1.1);
          });
        }
        line('M9 8L16 0', s[0], 1.6);
      });
    });
  } else if (kind === 0) {
    const stirring = Math.sin(pull * Math.PI * 2);
    const x = -24 + 22 * stirring + 12 * end;
    const y = 1 + 15 * (1 - Math.cos(pull * Math.PI * 2)) - 17 * end;
    const r = 0.54 - 0.12 * stirring - 0.67 * end;
    dot(33, 74, 108, 38, ink);
    dot(33, 72, 105, 35, '#784036');
    dot(33, 71, 101, 31, '#c78350');
    dot(33, 73, 98, 28, '#78472e');
    for (let i = 0; i < 8; i++) {
      const cx = 22 + Math.sin(pull * 6 + i * 2) * 46,
        cy = 61 + (i % 4) * 8;
      line('M' + cx + ' ' + cy + 'q12 -9 22 0t19 -2', i % 2 ? ivory : honey, 2);
    }
    for (let i = 0; i < 6; i++) {
      const a = (t * 1.55 + i * 0.29) % 1;
      const sx = 8 + i * 12 + Math.sin(i + pull * 5) * 14;
      c.globalAlpha = 0.46 * Math.sin(a * Math.PI);
      line(
        'M' + sx + ' ' + (60 - a * 100) + 'q-14 -9 2 -25t0 -21',
        '#ffe6b7',
        3 + (i % 3),
      );
    }
    c.globalAlpha = 1;
    at(x, y, r, () => {
      if (reach < 0.92) {
        spoon();
        at(-26 - 44 * (1 - reach), 8 + 38 * (1 - reach), -0.97, () =>
          reachHand(s),
        );
      } else {
        at(-12, 1, -0.28, () => grip(s, hold, false));
        spoon();
        at(-12, 1, -0.28, () => grip(s, hold, true));
      }
    });
    if (pull > 0.05 && pull < 0.96) {
      line('M-16 65q28 7 69 1t36 1', '#fccc75', 2);
      line('M7 70q14 3 27 1', '#ffe7ab', 1.4);
    }
  } else if (kind === 2 || kind === 3) {
    const tie = kind === 2;
    at(-18, 9, -0.29, () => {
      if (tie) {
        at(-35, 0, 0, () => grip(s, 1, false));
        sticks(hold);
        at(-35, 0, 0, () => grip(s, 1, true));
      } else {
        at(43, -17, 0, () => {
          reachHand(s);
          line(
            'M-41 11l' + 9 * pull + ' 3 -4 4 M-25 16l' + -6 * pull + ' 7 4 2',
            '#916758',
            1.6,
          );
        });
      }
      const knot = tie ? 16 : 20;
      const p1 = step(0.18, 0.43),
        p2 = step(0.45, 0.7);
      const px = knot + 61 * (1 - reach) + 28 * step(0.66, 0.78) + 55 * end;
      const py =
        -6 -
        34 * (1 - reach) -
        26 * Math.sin(Math.PI * p1) -
        23 * Math.sin(Math.PI * p2) -
        20 * step(0.64, 0.8);
      if (tie) {
        const loop = 15 - 12 * pull;
        if (hold > 0)
          thread(
            'M10 -9Q' +
              (11 - loop) +
              ' 0 10 9L17 9Q' +
              (17 + loop) +
              ' 0 17 -9Z',
          );
        if (p2 > 0) {
          thread(
            'M14 3Q-7 -16 2 1L14 3Q29 -12 28 -3Q29 4 14 3L19 21M14 3L5 18',
          );
          dot(14, 3, 3, 3, honey);
        }
      } else {
        for (let i = 0; i < 2; i++) {
          const progress = i ? p2 : p1;
          if (progress) {
            const d =
              'M' +
              (4 + i * 6) +
              ' ' +
              (-5 + i * 9) +
              'l' +
              5 * progress +
              ' ' +
              7 * progress;
            line(d, '#8d1427', 4.4);
            line(d, '#ed3627', 2.7);
            dot(4 + i * 6, -5 + i * 9, 1.6, 1.6, ink);
          }
        }
      }
      if (t < 0.81) {
        const tipX = tie ? px : px - 10,
          tipY = tie ? py : py + 4;
        thread(
          'M' +
            (tie ? 14 : 5 + 5 * p2) +
            ' ' +
            (tie ? 1 : -4 + 7 * p2) +
            ' Q' +
            (tipX + knot) * 0.5 +
            ' ' +
            (28 - 34 * pull) +
            ' ' +
            tipX +
            ' ' +
            tipY,
        );
      }
      if (t < 0.89) pinch(px, py - (tie ? 0 : 9), !tie);
      if (!tie && t > 0.7 && t < 0.92) {
        const snip = 1 - step(0.7, 0.81) + step(0.84, 0.92);
        at(29, -9 + snip * 12, 0, () => {
          for (const sign of [-1, 1])
            at(0, 0, sign * (0.1 + 0.35 * snip), () => {
              line('M-13 0H18', '#362439', 4);
              line('M-13 0H18', '#97a3aa', 2);
              dot(21, 0, 5, 4, honey);
              dot(21, 0, 3, 2, ink);
            });
        });
      }
    });
  } else if (kind === 4) {
    // 守潮院 · 铜弦：水滴沿前两弦爬升，指腹轻按不颤的第三弦。
    path('M-112 -52 H112 V66 H-112 Z', '#3d2428', ink, 2);
    path('M-102 -42 H102 V56 H-102 Z', '#5b3430', ink, 1.5);
    line('M-94 -34 H94 M-94 48 H94', '#c9934c', 2.4);
    for (let i = 0; i < 3; i++) {
      const sx = -58 + i * 58;
      const vib = i < 2 ? Math.sin(t * 28 + i) * (2.6 - i * 0.6) : 0;
      bronzeString(sx, vib);
      if (i < 2) {
        const dropY = 30 - ((t * 68 + i * 24) % 58);
        dot(sx + vib * 0.5, dropY, 4.5, 6, '#9fe8f2');
        dot(sx + vib * 0.5 - 1, dropY - 1.5, 2, 2.5, ivory);
      }
    }
    const stillDrop = 24 - 18 * pull;
    dot(58, stillDrop, 4, 5, '#72c5d4');
    at(44 - 12 * (1 - reach), 14 + 26 * (1 - reach), -0.62, () => {
      reachHand(s);
    });
    if (hold > 0.4) {
      c.globalAlpha = 0.72 * (1 - end * 0.4);
      line('M46 0 Q58 -10 70 0', '#9fe8f2', 1.8);
      line('M44 10 Q58 2 72 10', '#d9f8ff', 1.4);
      c.globalAlpha = 1;
    }
  } else if (kind === 5) {
    // 守潮院 · 竹篙：竹篙斜刺入雾水，擦过水下白石弹起水花。
    path('M-180 20 H180 V92 H-180 Z', '#1d4f5c', null);
    line('M-180 20 H180', '#70bac4', 2);
    dot(58, 52, 28, 12, '#cbd9d4');
    dot(54, 49, 20, 8, '#edf5f0');
    const plunge = step(0.18, 0.36) * (1 - 0.35 * step(0.36, 0.65));
    const px = -14 + 44 * plunge;
    const py = -12 + 34 * plunge;
    at(px, py, 0.66 - 0.14 * pull, () => {
      grip(s, hold, false);
      poleShaft(152);
      grip(s, hold, true);
    });
    if (t >= 0.28) {
      const r = 10 + 38 * step(0.28, 0.85);
      c.globalAlpha = Math.max(0, 1 - step(0.3, 0.92));
      line('M' + (52 - r) + ' 36 Q52 24 ' + (52 + r) + ' 36', '#e2faf5', 2.4);
      line('M' + (52 - r * 0.6) + ' 42 Q52 34 ' + (52 + r * 0.6) + ' 42', ivory, 1.4);
      c.globalAlpha = 1;
    }
  } else if (kind === 6) {
    // 守潮院 · 钟绳：拽下红结钟绳，青铜钟沿震开金色声环。
    const tug = 28 * step(0.45, 0.72) - 10 * end;
    const sway = Math.sin(t * 22) * (t >= 0.66 ? 5 * (1 - end * 0.5) : 0);
    at(sway, -52, sway * 0.015, () => {
      path('M-64 16 Q-58 -36 0 -42 Q58 -36 64 16 Z', '#3e5e52', ink, 2.2);
      path('M-54 12 Q-46 -26 0 -30 Q46 -26 54 12 Z', '#6b8e73', null);
      line('M-64 16 H64', honey, 3.2);
      dot(0, 14, 10, 6, '#e6b85c');
    });
    if (t >= 0.66) {
      for (let i = 0; i < 3; i++) {
        const wave = ((t - 0.66) * 3.5 + i * 0.34) % 1;
        c.globalAlpha = 0.72 * (1 - wave);
        line(
          'M' + (-68 - wave * 56) + ' -28 Q' + (-82 - wave * 64) + ' -2 ' + (-68 - wave * 56) + ' 24',
          honey,
          2.2,
        );
        line(
          'M' + (68 + wave * 56) + ' -28 Q' + (82 + wave * 64) + ' -2 ' + (68 + wave * 56) + ' 24',
          honey,
          2.2,
        );
      }
      c.globalAlpha = 1;
    }
    at(0, 12 + tug, 0, () => {
      bellCord();
      at(-6, 12, -0.35, () => grip(s, hold, true));
    });
  } else if (kind === 7) {
    // 守潮院 · 手灯与断桨：暖光探入浓雾，接触后漂出一截断桨。
    path('M-180 -92 H180 V92 H-180 Z', '#1a2736', null);
    for (let i = 0; i < 5; i++) {
      c.globalAlpha = 0.16 + 0.04 * (i % 2);
      dot(-110 + i * 62 + Math.sin(t * 2 + i) * 14, -18 + (i % 3) * 18, 56, 20, '#9db4c4');
    }
    c.globalAlpha = 1;
    path('M-180 34 H180 V92 H-180 Z', '#173745', null);
    const lx = -58 + 38 * step(0.1, 0.55);
    const ly = -24 + 14 * Math.sin(pull * Math.PI);
    c.globalAlpha = 0.25 + 0.25 * hold;
    path('M' + lx + ' ' + ly + ' L165 -20 L165 78 Z', '#ffc766', null);
    c.globalAlpha = 1;
    at(lx, ly, Math.sin(t * 5) * 0.08, () => {
      handLamp(0.7 + 0.5 * hold);
      at(-4, -18, -0.45, () => grip(s, 1, true));
    });
    if (t >= 0.72) {
      const drift = step(0.72, 1);
      const ox = 110 - 54 * drift;
      at(ox, 54 + Math.sin(drift * 6) * 2, -0.18, () => {
        path('M-46 -6 L16 -4 L22 0 L12 6 L-46 5 Z', '#8f5936', ink, 1.8);
        line('M-44 -2 H12', '#e0a96b', 1.4);
        line('M16 -4 L26 -9 M18 3 L28 1', ivory, 1.2);
      });
      line('M' + (ox - 48) + ' 62 Q' + ox + ' 56 ' + (ox + 36) + ' 63', '#a6dce3', 1.6);
    }
  } else if (kind === 8) {
    // 船棚 · 小锤：木槌轻敲旧船板拼缝，震出木屑刨花。
    for (let i = 0; i < 3; i++) {
      const px = -110 + i * 74;
      path('M' + px + ' 26 H' + (px + 70) + ' V64 H' + px + ' Z', '#8e5a36', ink, 2);
      line('M' + (px + 4) + ' 32 H' + (px + 66), '#d99e5b', 2);
    }
    line('M-28 28 L-22 44 L-26 58', ink, 2.2);
    const strike = t < 0.32 ? -0.65 * (1 - step(0.22, 0.32)) : -0.55 * step(0.45, 0.7) * (1 - step(0.7, 0.85));
    at(-24, 16, strike, () => {
      carpenterMallet();
      at(0, 34, -0.25, () => grip(s, hold, true));
    });
    if (t >= 0.3) {
      const burst = step(0.3, 0.82);
      for (let i = 0; i < 6; i++) {
        const dx = -24 + (i - 2.5) * (10 + 18 * burst);
        const dy = 18 - Math.sin(burst * Math.PI) * (18 + (i % 3) * 8);
        dot(dx, dy, 3, 2, i % 2 ? honey : ivory);
      }
    }
  } else if (kind === 9) {
    // 船棚 · 竹筒：朝雨雾海湾举筒喊渡，筒口荡开回声弧线。
    path('M-180 -92 H180 V92 H-180 Z', '#253946', null);
    for (let i = 0; i < 9; i++) {
      const rx = -150 + i * 38 + ((t * 60) % 24);
      const ry = -78 + ((i * 31 + t * 140) % 120);
      line('M' + rx + ' ' + ry + ' L' + (rx - 8) + ' ' + (ry + 18), '#7ea5b566', 1.4);
    }
    const lift = 18 * (1 - reach);
    at(-32, 6 + lift, -0.14 - 0.08 * hold, () => {
      grip(s, hold, false);
      hornTube();
      grip(s, hold, true);
    });
    if (t >= 0.28) {
      for (let i = 0; i < 3; i++) {
        const w = ((t - 0.28) * 2.8 + i * 0.33) % 1;
        c.globalAlpha = 0.8 * (1 - w);
        line(
          'M' + (20 + w * 110) + ' ' + (-22 - w * 24) + ' Q' + (44 + w * 124) + ' 0 ' + (20 + w * 110) + ' ' + (22 + w * 24),
          i % 2 ? ivory : honey,
          2.6,
        );
      }
      c.globalAlpha = 1;
    }
  } else if (kind === 10) {
    // 船棚 · 撬杠：铁头撬杠卡进刻痕旧板下，起板拔钉。
    const lift = 22 * step(0.55, 0.9);
    path('M-128 38 H128 V68 H-128 Z', '#6b4029', ink, 2);
    at(-4, 24 - lift * 0.65, -0.12 * (lift / 22), () => {
      path('M-84 -10 H84 V14 H-84 Z', '#9f683c', ink, 2);
      line('M-76 -4 H76', '#e6b76c', 1.8);
      line('M-46 -10 V14 M-40 -10 V14', '#4d2b22', 1.4);
    });
    line('M-64 ' + (16 - lift * 0.6) + ' L-64 ' + (2 - lift * 0.9), '#353d4a', 3);
    at(-18, -6 + lift * 0.2, -0.22 - 0.22 * step(0.45, 0.78), () => {
      crowbarTool();
      at(-48, 16, -0.28, () => grip(s, hold, true));
    });
  } else if (kind === 11) {
    // 船棚 · 木楔：旧柱长凳腿下塞入杉木楔，敲稳水平。
    const settle = step(0.68, 0.95);
    const tilt = (1 - settle) * 0.08;
    at(0, -18, tilt, () => {
      path('M-122 -14 H122 V10 H-122 Z', '#8f5934', ink, 2);
      line('M-114 -8 H114', '#e5b76b', 2);
      // 两道并肩量高刻痕
      line('M-66 -12 V8 M-56 -12 V8', ivory, 1.4);
      path('M-86 10 H-64 V64 H-86 Z', '#6f422a', ink, 1.8);
      path('M64 10 H86 V56 H64 Z', '#6f422a', ink, 1.8);
    });
    line('M-136 52 H136', '#4a302d', 4);
    const wx = 114 - 40 * step(0.22, 0.76);
    at(wx, 42, -0.06, () => {
      woodWedge(0.95);
      at(26, -2, -0.35, () => grip(s, hold, true));
    });
    if (settle > 0.5) {
      line('M52 46 H98', honey, 2);
    }
  }
  c.restore();
}

// The same utensil stays behind when the story cuts to the following winter.
export function hangTool(canvas, choice, family = 0) {
  const c = canvas.getContext('2d');
  const {
    at,
    spoon,
    pad,
    line,
    dot,
    bronzeString,
    poleShaft,
    carpenterMallet,
    hornTube,
    path,
  } = brush(c);
  if (extraFamilyIndex(family) >= 0) {
    hangExtraTool(c, { path, line, at, dot }, family, choice);
    return;
  }
  if (family === 6) {
    if (choice === 0) {
      line('M50 12 V30', honey, 2.2);
      at(50, 74, 0, () => {
        c.scale(1.1, 1.2);
        bronzeString(0, 0);
      });
    } else {
      line('M42 18 L60 18', '#d93d32', 2.4);
      at(50, 86, 0.14, () => {
        c.scale(1.1, 1.05);
        poleShaft(118);
      });
    }
    dot(50, 12, 5, 5, ink);
    dot(50, 11, 3, 2.5, honey);
    return;
  }
  if (family === 11) {
    if (choice === 0) {
      line('M50 12 L46 46', '#c98b55', 2.6);
      at(50, 68, 0.18, () => {
        c.scale(1.05, 1.05);
        carpenterMallet();
      });
    } else {
      line('M32 42 L50 12 L68 42', '#d79e54', 2.4);
      at(50, 72, 1.28, () => {
        c.scale(0.84, 0.84);
        hornTube();
      });
    }
    dot(50, 12, 5, 5, ink);
    dot(50, 11, 3, 2.5, honey);
    return;
  }
  if (choice === 0) {
    at(45, 52, 1.73, spoon);
  } else {
    line('M31 70L54 10L72 69', ink, 5);
    line('M31 70L54 10L72 69', honey, 2);
    at(50, 70, 1.46, () => {
      c.scale(0.84, 0.84);
      pad(1);
    });
  }
  dot(54, 11, 6, 6, ink);
  dot(54, 10, 4, 3, honey);
}

// Only the current decision owns this clock. A pause detaches the canvas.
export function advanceGesture(state, elapsed, motion) {
  const { kind } = state;
  const duration = gestureTime(kind);
  state.elapsed = motion
    ? Math.max(state.elapsed, Math.min(elapsed, duration))
    : duration;
  if (state.contact || state.elapsed < duration * CONTACT_RATIO[kind])
    return null;
  state.contact = true;
  return motion ? CONTACT_SOUND[kind] : null;
}

export function animateMemory(canvas, state, look, motion, sound) {
  const start = performance.now() - state.elapsed;
  let frame;
  function tick(now) {
    const cue = advanceGesture(state, now - start, motion);
    drawGesture(canvas, state.kind, look, state.elapsed);
    if (cue) sound(cue);
    if (state.elapsed < gestureTime(state.kind))
      frame = requestAnimationFrame(tick);
  }
  tick(start + state.elapsed);
  return () => cancelAnimationFrame(frame);
}
