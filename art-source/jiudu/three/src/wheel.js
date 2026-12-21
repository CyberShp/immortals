// The ten spokes and twelve buckets return to the same pattern every half turn.
// The water has a separate clock so it never jumps backwards at the atlas seam.
const WOOD = 'd-wheel-wood.webp';
const SPRAY = 'd-wheel-spray.webp';
const SPIN = 0.475;
const FPS = 20;
const FRAME_COUNT = 132;
const { cos, floor, max, min, PI, round, sin } = Math;

export function drawWheel(r, seconds) {
  const t = floor(seconds * FPS) / FPS;
  const frame = round((t % (PI / SPIN)) * FPS) % FRAME_COUNT;
  r.img(
    WOOD,
    784,
    112,
    224,
    208,
    (frame % 11) * 224,
    floor(frame / 11) * 208,
    224,
    208,
  );
  strands(r, t);
  r.img(SPRAY, 764, 74, 254, 290, 0, 0, 254, 290, 0.88);
  whitecaps(r, t);
  bladeSplashes(r, t);
  pool(r, t);
}

function bend(y, bendPoint, reach, span) {
  const q = max(0, bendPoint - y) / reach;
  return q * q * span;
}

function strands(r, t) {
  // Arc from the bamboo chute into the vertical sheet beside the wheel.
  for (let j = 0; j < 8; j++) {
    let lastX = 884,
      lastY = 115;
    const color = j % 2 ? '9ef2fc' : '3695b8';
    for (let k = 0; k < 22; k++) {
      const y = 119 + k * 10;
      const center = 827 + bend(y, 241, 116, 51);
      const f = j * 17 + k * 2 - t * 28;
      const x = round(
        center + (j - 3.5) * (2.1 + k * 0.087) + 1.5 * sin(f * 0.25),
      );
      const a = 0.22 + 0.13 * sin(f * 0.44) + 0.06 * cos(f * 0.23);
      r.line(lastX, lastY, x, y, color, 4 + (j % 3), a);
      lastX = x;
      lastY = y;
    }
  }
}

function whitecaps(r, t) {
  for (let j = 0; j < 21; j++) {
    const q = (j * 0.618 + t * (0.94 + 0.1 * (j % 4))) % 1;
    const y = 115 + 79 * q + 142 * q * q;
    const x = 812 + ((j * 13) % 31) + bend(y, 219, 105, 54);
    const a = (0.38 + sin(q * PI) * 0.55) * (j % 3 === 0 ? 0.7 : 1);
    r.rect(
      round(x),
      round(y),
      2,
      3 + (j % 4) + round(q * 6),
      j % 3 ? 'ecffff' : '78dcff',
      a,
    );
    if (j % 3 === 0) r.rect(round(x) + 2, round(y) + 4, 1, 3, 'b9f5ff', a);
  }
}

function bladeSplashes(r, t) {
  // A bucket only throws water while its elliptical path intersects the stream.
  for (let j = 0; j < 12; j++) {
    const angle = (j * 2 * PI) / 12 - t * SPIN;
    const c = cos(angle),
      s = sin(angle);
    if (c > -0.47) continue;
    const x = round(930 + 0.97 * (69 * c - 14 * s));
    const y = round(225 + 0.97 * (97 * s - 4 * c));
    if (y > 300 || y < 143) continue;
    const u = min(851, max(824, 830 + bend(y, 219, 105, 54)));
    const h = y + (u - x) * 0.21;
    r.rect(round(u) - 10, round(h) - 2, 20, 3, 'a5f4ff94');
    for (let k = 0; k < 7; k++) {
      const f = (t * 3.1 + k * 0.41) % 1;
      const v = round(h - sin(f * PI) * (3 + (k % 5)));
      r.rect(round(u) - 13 + k * 4, v, 2 + (k % 2), 3, 'f1ffff', 1 - f * 0.6);
    }
  }
}

function pool(r, t) {
  for (let j = 0; j < 24; j++) {
    const q = (t * (1.45 + (j % 4) * 0.3) + j * 0.418) % 1;
    const x = 821 + (((j * 17) % 51) - 25) * (0.53 + q * 1.4);
    const y = 340 - (9 + (j % 5) * 4) * q * (1 - q) * 4 + cos(j * 17) * 3;
    r.rect(
      round(x),
      round(y),
      2 + (j % 3),
      (j % 2) + 2,
      j % 3 ? 'f4ffff' : '97ecff',
      0.9 * (1 - q * q),
    );
  }
}
