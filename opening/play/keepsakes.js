// Entry uses the same 1672 × 941 foot grid as the road and doorway.
// The two hand-held details below are local to their actor's sprite.
import { extraHouseholdKeepsakes } from './keepsakes-extra.js';

const ink = '#2a161e';
const thread = '#d62324';
const light = '#ff7747';

function paint(c, path, color, edge, weight = 1) {
  const hasPath2D = typeof Path2D === 'function';
  const p = hasPath2D ? new Path2D(path) : null;
  if (color) {
    c.fillStyle = color;
    if (hasPath2D) c.fill(p);
    else c.fill();
  }
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = weight;
    if (hasPath2D) c.stroke(p);
    else c.stroke();
  }
}

// Head of the spoon hangs from the peg between the stove and the right post.
function ladle(c) {
  c.save();
  c.translate(1398, 128);
  // A narrow shadow under the shaft leaves the handle readable against steam.
  paint(c, 'M3 7L-8 65', null, '#3018236e', 11);
  paint(c, 'M-7 0L7 -1V5H-7Z', '#663821', ink, 2);
  paint(c, 'M-6 1H6', null, '#e3a755', 2);
  c.rotate(0.18);
  paint(c, 'M-4 55V9Q-7 1 0 1Q7 1 4 9V55Z', '#82432a', ink, 2);
  paint(c, 'M-2 8V48H0V9Z', '#f8c26b');
  paint(c, 'M-4 16H4M-4 39H4', null, '#e48532', 3);
  paint(c, 'M-2 3H2V7H-2Z', ink);
  paint(
    c,
    'M-4 43H4L5 51Q20 56 10 70Q0 78 -10 70Q-20 56 -5 51Z',
    '#91582e',
    ink,
    2,
  );
  paint(
    c,
    'M-3 44H3L4 53Q17 57 9 68Q0 74 -9 68Q-17 57 -4 53Z',
    '#ffe398',
    '#fca747',
  );
  paint(c, 'M-9 61Q-8 54 1 55Q11 55 9 63Q4 69 -3 67Q-10 66 -9 61', '#b46126');
  paint(c, 'M-7 62Q-2 67 7 60Q6 66 -2 66Z', '#ffc555');
  paint(c, 'M-10 60Q-8 54 -1 53M4 68L8 66', null, '#fffee5', 2);
  c.restore();
}

function sticks(c) {
  for (const x of [-4, 3]) {
    c.save();
    c.translate(x, 0);
    paint(c, 'M-2 9L-3 -49H3L2 9Z', '#ad5625', ink, 1.6);
    paint(c, 'M-1 6L-2 -48H1L0 6Z', '#ffe79c');
    paint(c, 'M-2 -42H2M-2 -38H2', null, '#fa992e', 2);
    c.restore();
  }
  c.translate(0, -26);
  const bow = 'M0 0C-18 -16 -22 6 -3 1L-11 14M0 0C19 -15 20 6 3 1L10 16';
  paint(c, bow, null, '#681725', 5);
  paint(c, bow, null, thread, 3);
  paint(c, 'M-14 -2Q-14 -7 -7 -4M6 -3Q12 -8 14 -2M3 2L8 12', null, light, 1.5);
  paint(c, 'M-5 0L0 -5L5 0L0 5Z', thread, '#931522');
  paint(c, 'M-1 -2H2V0H-1Z', '#ffdf85');
}

// Worn indigo piping, rice-coloured patch, running stitches and loose ties.
// (0,0) is the centre of the folded pad.
function pad(c) {
  paint(c, 'M-18 6Q-35 17 -31 3L-20 -8M17 -9Q32 -5 24 15L13 19', null, ink, 6);
  paint(
    c,
    'M-18 6Q-35 17 -31 3L-20 -8M17 -9Q32 -5 24 15L13 19',
    null,
    '#a67c50',
    3,
  );
  paint(
    c,
    'M-26 5Q-28 -17 -7 -16L17 -12Q28 -13 25 3Q30 14 17 14L-21 12Q-28 11 -26 5Z',
    '#222a47',
    ink,
    2,
  );
  paint(
    c,
    'M-25 4Q-25 -14 -11 -13L18 -10Q12 -6 19 10L-22 8Z',
    '#44588a',
    '#293054',
  );
  paint(c, 'M-23 -4Q-19 -14 -10 -12L16 -9L10 -5L-15 -8Z', '#859bbb');
  paint(
    c,
    'M-24 -3L-21 -7M-14 -11L-5 -10M1 -10H8M10 -9H16M-23 7L-12 8M13 10H18',
    null,
    '#c4c8be',
    2,
  );
  paint(c, 'M23 2Q15 3 18 -5Q25 -11 24 -1M21 -3V0', null, '#7289a1', 1.5);
  paint(
    c,
    'M-17 -13L-10 -12Q-18 -6 -15 12H-21Q-23 -6 -17 -13Z',
    '#ad8051',
    '#493344',
  );
  paint(c, 'M-14 -12Q-21 -6 -19 10', null, '#edd69e', 2);
  paint(c, 'M-8 -5L10 -7L12 6L-6 8Z', '#f2d68e', '#6d4e36', 1.5);
  paint(c, 'M-6 3L1 5L10 1L10 5L-5 7Z', '#d1a659');
  paint(c, 'M-6 -3H-3M-1 -4H2M5 -4H8M-5 1L-5 4M4 4L7 4', null, '#814c30', 1.4);
}

export function doorwayLayer(save) {
  const layer = document.createElement('canvas');
  layer.width = 372;
  layer.height = save.a === 0 ? 124 : 184;
  const c = layer.getContext('2d');
  c.translate(-1050, -116);
  if (save.a === 0) {
    ladle(c);
    if (save.b === 0) {
      // Only the tops project from the cup painted on the counter.
      c.save();
      c.translate(1203, 210);
      c.rotate(0.27);
      sticks(c);
      c.restore();
    }
  } else {
    c.fillStyle = '#361b2866';
    c.beginPath();
    c.ellipse(1094, 292, 36, 7, 0, 0, 2 * Math.PI);
    c.fill();
    c.translate(1094, 276);
    pad(c);
  }
  return [layer, 1050, 116];
}

// Replace the dough ball in village-cast's raised palm (row 0, frame 4).
export function waveSticks(c, swing) {
  c.clearRect(25, -121, 25, 21);
  c.save();
  c.translate(35, -104);
  c.rotate(0.26 + swing * 0.06);
  sticks(c);
  c.restore();
  paint(
    c,
    'M26 -98L29 -107L35 -111L45 -108Q45 -102 36 -99L31 -95Z',
    '#df9466',
    ink,
    1.5,
  );
  paint(c, 'M29 -100Q30 -108 35 -108L42 -106L34 -103L33 -99Z', '#ffdaa0');
  paint(c, 'M37 -102L43 -105M28 -102L34 -106', null, '#a05243', 1.2);
}

// The porter rises from a crouch over frames 0–4 of village-cast row 2.
const shoulder = [
  [-24, -55],
  [-23, -61],
  [-22, -69],
  [-22, -76],
  [-26, -83],
];
export function fittedPad(c, frame) {
  c.save();
  c.translate(...shoulder[frame]);
  c.rotate(-0.24);
  c.scale(0.54, 0.54);
  pad(c);
  c.restore();
}

// Match walkFrame's near sleeve, using the very same quantized step as the
// walker. No time-based overlay, so a paused step and a reloaded idle pose agree.
export function stitchedCuff(c, step, facing, height) {
  const left = facing.includes('left');
  const side = left || facing.includes('right');
  const stride = step < 0 ? 0 : Math.sin((step * Math.PI) / 8);
  const bob =
    step < 0 ? 0 : Math.round(2 * Math.cos((step * Math.PI) / 8) ** 2);
  c.save();
  c.scale(((left ? -1 : 1) * height) / 140, height / 140);
  c.translate(side ? -4 : -15, 54 - bob - 140);
  c.scale(1, side ? 1 : 0.99 + 0.11 * stride);
  c.rotate(side ? -stride * 0.72 : 0.15 + stride * 0.24);
  paint(c, 'M-8 22L7 20L8 26L-7 28Z', '#a01827', '#5a1725');
  paint(c, 'M-8 23L7 21M-6 26L7 24', null, '#f33f28', 1.8);
  paint(c, 'M-6 23L-4 25M-1 22L1 24M4 21L6 23', null, '#ffb26b', 1.5);
  paint(c, 'M-8 24L-10 27L-9 33L-6 27Z', thread, '#831625');
  c.restore();
}

// ── 守潮院门（family 6）与船棚伙计（family 11）的清晨延续信物 ────────────────

function defaultMakeCanvas(w, h) {
  return Object.assign(document.createElement('canvas'), {
    width: w,
    height: h,
  });
}

function drawStringStand(c, done) {
  // 铜弦水座与茶盏。done 后薄竹片外退一线，水珠落入茶盏。
  c.fillStyle = '#2d1a2460';
  c.beginPath();
  c.ellipse(48, 56, 36, 8, 0, 0, Math.PI * 2);
  c.fill();
  paint(c, 'M16 32 H74 V54 H16 Z', '#4c2c27', ink, 2);
  paint(c, 'M20 34 H70 V40 H20 Z', '#8f5934');
  for (let i = 0; i < 3; i++) {
    const sy = 14 + i * 7;
    paint(c, 'M20 ' + sy + ' H70', null, '#dfa44c', 2);
  }
  paint(c, 'M18 10 H24 V44 H18 Z', '#6b3e28', ink, 1.5);
  paint(c, 'M66 10 H72 V44 H66 Z', '#6b3e28', ink, 1.5);
  // 垫脚薄竹片
  const shift = done ? -6 : 0;
  paint(c, 'M' + (26 + shift) + ' 52 H' + (44 + shift) + ' V57 H' + (26 + shift) + ' Z', '#d7b56b', ink, 1.2);
  // 茶盏
  paint(c, 'M74 38 L88 38 L85 52 L77 52 Z', '#e8dfc5', ink, 1.5);
  paint(c, 'M76 41 H86', null, done ? '#66c7d4' : '#b8945e', 2.4);
  if (done) {
    paint(c, 'M80 28 Q83 34 80 39 Q77 34 80 28 Z', '#a2eff5', '#2f7c8a', 1);
  }
}

function drawBambooPole(c) {
  paint(c, 'M26 116 L34 116 L24 8 L16 10 Z', '#6f8b4a', ink, 2);
  paint(c, 'M20 12 L29 112', null, '#dce48c', 1.6);
  for (const dy of [32, 62, 92]) {
    paint(c, 'M18 ' + dy + ' L31 ' + (dy - 1), null, '#384a2a', 2.4);
  }
}

function drawFishBasket(c, done = false) {
  c.fillStyle = '#2d1a2460';
  c.beginPath();
  c.ellipse(36, 46, 26, 7, 0, 0, Math.PI * 2);
  c.fill();
  paint(c, 'M12 44 Q14 14 36 14 Q58 14 60 44 Z', '#9b6a38', ink, 2);
  paint(c, 'M18 32 H54 M22 22 H50', null, '#e3ba70', 1.5);
  // 掰成两半冒热气的熟芋头
  paint(c, 'M30 14 Q36 4 44 12 L42 18 H30 Z', '#f3dfb0', ink, 1.4);
  paint(c, 'M34 12 L38 16', null, '#c99658', 1.2);
  if (done) {
    // 探沟后捞起的旧网片搭在筐边
    paint(c, 'M46 28 Q60 22 64 42 H48 Z', '#4d97b0', ink, 1.4);
  }
}

function drawBrokenOar(c) {
  paint(c, 'M8 24 L68 18 L76 22 L66 28 L8 29 Z', '#8f5936', ink, 1.8);
  paint(c, 'M12 23 H64', null, '#e0aa69', 1.5);
  paint(c, 'M68 18 L82 14 M70 26 L84 28', null, '#fff1bf', 1.3);
  paint(c, 'M4 33 Q42 29 88 34', null, '#9fe4eb', 1.8);
}

function drawLanternStand(c, done, onStairs) {
  if (onStairs) {
    paint(c, 'M22 20 H40 V44 H22 Z', '#ffc85c', ink, 1.8);
    paint(c, 'M27 23 H35 V40 H27 Z', '#fff4cc');
    paint(c, 'M18 17 H44 V21 H18 Z', '#6b3b28', ink, 1.5);
    paint(c, 'M20 44 H42 V48 H20 Z', '#6b3b28', ink, 1.5);
    return;
  }
  // 院门灯架与石柱：done 后移到石柱并塞上木楔，水面只剩一道稳光。
  paint(c, 'M10 12 H44 V18 H10 Z', '#5e3429', ink, 1.6);
  paint(c, 'M44 8 H60 V58 H44 Z', '#88919a', ink, 1.8);
  const lx = done ? 52 : 24;
  paint(c, 'M' + lx + ' 16 V26', null, '#fff1bf', 1.8);
  paint(c, 'M' + (lx - 8) + ' 26 H' + (lx + 8) + ' V44 H' + (lx - 8) + ' Z', '#d94d34', ink, 1.6);
  paint(c, 'M' + (lx - 5) + ' 29 H' + (lx + 5) + ' V41 H' + (lx - 5) + ' Z', '#ffdf85');
  if (done) {
    paint(c, 'M42 20 L48 16 L49 23 Z', '#f0bd72', ink, 1);
  }
  // 水影：done 前双晃影，done 后单稳光
  if (done) {
    paint(c, 'M48 64 H56 V70 H48 Z', '#ffc766');
  } else {
    paint(c, 'M12 64 H20 V70 H12 Z', '#ffc766aa');
    paint(c, 'M28 64 H36 V70 H28 Z', '#ffc766aa');
  }
}

function drawPlanksBundle(c, done, hasMallet) {
  c.fillStyle = '#2d1a2460';
  c.beginPath();
  c.ellipse(74, 58, 60, 10, 0, 0, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 3; i++) {
    const px = 14 + i * 40;
    const isCrack = i === 1;
    const py = done ? 26 + i * 1 : 28 + (i % 2) * 3;
    paint(c, 'M' + px + ' ' + py + ' H' + (px + 34) + ' V52 H' + px + ' Z', '#9c663b', ink, 1.8);
    paint(c, 'M' + (px + 3) + ' ' + (py + 3) + ' H' + (px + 31) + ' V' + (py + 8) + ' H' + (px + 3) + ' Z', '#e4b36a');
    if (isCrack && done) {
      paint(c, 'M' + (px + 10) + ' ' + (py + 2) + ' L' + (px + 18) + ' ' + (py + 12) + ' L' + (px + 14) + ' ' + (py + 22), null, ink, 2);
      paint(c, 'M' + (px + 2) + ' ' + (py + 20) + ' H' + (px + 32), null, '#5a3220', 2);
    }
  }
  // 撬杠或小工具记号
  if (hasMallet) {
    paint(c, 'M108 14 L128 14 L128 24 L108 24 Z', '#7b4328', ink, 1.6);
    paint(c, 'M116 24 H120 V48 H116 Z', '#b0713f', ink, 1.5);
  } else {
    paint(c, 'M106 38 L134 30 L136 44 L106 44 Z', '#a87d45', ink, 1.6);
    paint(c, 'M114 36 V44 M126 32 V44', null, '#4d2b22', 1.5);
  }
}

function drawHeightBench(c, done, hasMallet) {
  c.fillStyle = '#2d1a2460';
  c.beginPath();
  c.ellipse(72, 60, 56, 8, 0, 0, Math.PI * 2);
  c.fill();
  const dy = done ? 0 : 4;
  // 旧木柱长横凳与两道并肩量高刻痕
  paint(c, 'M16 28 L128 ' + (28 + dy) + ' L128 ' + (39 + dy) + ' L16 39 Z', '#965d34', ink, 2);
  paint(c, 'M20 30 L124 ' + (30 + dy), null, '#e5b76b', 2);
  paint(c, 'M44 30 V38 M52 30 V38', null, '#fff1bf', 1.5);
  paint(c, 'M28 39 H40 V58 H28 Z', '#6d3f26', ink, 1.8);
  paint(c, 'M104 ' + (39 + dy) + ' H116 V' + (54 + dy) + ' H104 Z', '#6d3f26', ink, 1.8);
  if (done) {
    paint(c, 'M98 54 L120 49 L121 58 L98 58 Z', '#e8b95f', ink, 1.5);
  }
  if (hasMallet) {
    paint(c, 'M68 18 H84 V26 H68 Z', '#7b4328', ink, 1.4);
  } else {
    paint(c, 'M66 20 L88 16 L89 26 L66 26 Z', '#a87d45', ink, 1.4);
  }
}

export function householdKeepsakes(save, makeCanvas = defaultMakeCanvas) {
  const done = !!save.state?.done;
  const items = [];
  if (save.family === 6) {
    if (save.a === 0) {
      const stand = makeCanvas(96, 68);
      drawStringStand(stand.getContext('2d'), save.b === 0 && done);
      items.push({ canvas: stand, x: 486, y: 434, order: 492 });
    } else {
      const pole = makeCanvas(56, 124);
      drawBambooPole(pole.getContext('2d'));
      items.push({ canvas: pole, x: 1408, y: 252, order: 376 });
    }
    if (save.b === 0) {
      const basket = makeCanvas(72, 54);
      drawFishBasket(basket.getContext('2d'), save.a === 1 && done);
      items.push(
        save.a === 0
          ? { canvas: basket, x: 454, y: 522, order: 564 }
          : { canvas: basket, x: done ? 1142 : 1126, y: 462, order: 502 },
      );
    } else {
      const oar = makeCanvas(104, 44);
      drawBrokenOar(oar.getContext('2d'));
      items.push({ canvas: oar, x: 1024, y: 236, order: 266 });
      const lamp = makeCanvas(68, 74);
      drawLanternStand(lamp.getContext('2d'), done, save.a === 1);
      items.push(
        save.a === 0
          ? { canvas: lamp, x: done ? 1146 : 1112, y: done ? 268 : 274, order: 356 }
          : { canvas: lamp, x: 1126, y: done ? 268 : 282, order: 352 },
      );
    }
  } else if (save.family === 11) {
    if (save.b === 0) {
      const planks = makeCanvas(148, 74);
      drawPlanksBundle(planks.getContext('2d'), done, save.a === 0);
      items.push({ canvas: planks, x: 468, y: 618, order: 686 });
    } else {
      const bench = makeCanvas(144, 72);
      drawHeightBench(bench.getContext('2d'), done, save.a === 0);
      items.push({ canvas: bench, x: 472, y: 620, order: 688 });
    }
  } else if (save.family !== 0) {
    return extraHouseholdKeepsakes(save, makeCanvas, paint);
  }
  return items;
}
