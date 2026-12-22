// Entry uses the same 1672 × 941 foot grid as the road and doorway.
// The two hand-held details below are local to their actor's sprite.
const ink = '#2a161e';
const thread = '#d62324';
const light = '#ff7747';

function paint(c, path, color, edge, weight = 1) {
  const p = new Path2D(path);
  if (color) {
    c.fillStyle = color;
    c.fill(p);
  }
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = weight;
    c.stroke(p);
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
