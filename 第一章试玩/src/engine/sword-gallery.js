// The visitor uses the game's five-heading, two-bank atlas. Distances below
// are in the painting's pixels, with the same sole anchor as the player.
import { REED, dressReed } from '../hero-atlas.js';
import { pool } from './region-art.js';

const pace = [12, 1, 2, 3, 4, 16, 15, 14, 13, 17];
const descent = [12, 1, 4, 15, 16, 3, 2, 14];
const path = [
  // time, x, y. Pause by the stone slot, leave the middle of the landing clear.
  [0, 252, 173],
  [0.95, 252, 231], [1.55, 225, 254],
  [2.19, 185, 252],
  [2.48, 185, 236],
  [6.1, 185, 236],
  [6.4, 193, 252],
  [7.2, 235, 263],
  [7.54, 240, 278],
  [9.9, 240, 373],
  [14.8, -17, 373],
];
const ease = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
const mix = (a, b, v) => a + (b - a) * v;

export function galleryPose(time) {
  const t = time % 16;
  const phase = (start, end) => ease((t - start) / (end - start));
  let x = -17,
    y = 373,
    row = 0,
    dir = 1,
    col = 0,
    distance = 0;
  for (let i = 1; i < path.length; i++) {
    const [a, ax, ay] = path[i - 1],
      [b, bx, by] = path[i];
    const len = Math.hypot(bx - ax, by - ay);
    if (t >= b) {
      distance += len;
      continue;
    }
    const v = (t - a) / (b - a);
    x = mix(ax, bx, v);
    y = mix(ay, by, v);
    if (len) {
      row = by < ay ? 4 : Math.abs(bx - ax) < 7 ? 0 : by - ay > 10 ? 1 : 2;
      dir = bx < ax ? -1 : 1;
      const sequence = row % 4 ? pace : descent;
      const steps = (distance + v * len) / (row % 4 ? 17 : 14);
      col = sequence[Math.floor((steps % 1) * sequence.length)];
    } else {
      // Unbind the sword, extend the hand, turn to the keeper, present
      // the slip, then fold the hands and give a short, low salute.
      row = t >= 3.9 && t < 4.12 ? 0 : 2;
      dir = t < 3.98 ? -1 : 1;
      col =
        t < 2.66
          ? 0
          : t < 2.94
            ? 5
            : t < 3.7
              ? 6
              : t < 4.18
                ? 0
                : t < 4.45
                  ? 5
                  : t < 5.17
                    ? 6
                    : t < 5.37
                      ? 5
                      : t < 5.74
                        ? 25
                        : t < 5.94
                          ? 5
                          : 0;
    }
    break;
  }
  const lift = phase(2.65, 3.23),
    drop = phase(3.23, 3.64);
  const sword = {
    x: mix(x - 6, 172, lift),
    y: mix(y - 12, 191, lift) + drop * 10,
    angle: mix(1.07, 0, lift),
    glow: phase(2.84, 3.5) - phase(3.65, 4.29),
    alpha: phase(0, 0.2) - phase(13.6, 15.6),
  };
  const slip = phase(4.23, 4.5) - phase(5.04, 5.26);
  return { x, y, row, dir, col, sword, slip };
}

// Reuse the resident wardrobe and keep just the level needed at street scale.
const robes = new WeakMap();
function visitorRobe(sheet) {
  if (robes.has(sheet)) return robes.get(sheet);
  const robe = dressReed(sheet, 'female', 'dark_robe', null);
  const half = document.createElement('canvas');
  half.width = robe.width / 2;
  half.height = robe.height / 2;
  const ctx = half.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(robe, 0, 0, half.width, half.height);
  robes.set(sheet, half);
  return half;
}

export function drawVisitor(add, atlas, pose, scale) {
  const { x, y, col, row, dir } = pose;
  const [w, h] = REED.cell;
  add(
    visitorRobe(atlas),
    x,
    y,
    w / 2,
    h / 2,
    REED.anchor[0] / 2,
    REED.anchor[1] / 2,
    ((col % REED.cols) * w) / 2,
    ((row + (col >= REED.cols ? 5 : 0)) * h) / 2,
    scale * 2,
    dir,
  );
}

export function galleryProps(ctx, pose) {
  const { sword, slip, x, y } = pose;
  ctx.save();
  // The return slot sits against the end of the painted four-sword rack.
  ctx.fillStyle = '#352637';
  ctx.fillRect(165, 221, 14, 6);
  ctx.fillStyle = '#91b6b4';
  ctx.fillRect(166, 222, 12, 3);
  ctx.fillStyle = '#f6db87';
  ctx.fillRect(166, 221, 12, 1);
  ctx.fillStyle = '#152c44';
  ctx.fillRect(169, 221, 6, 2);
  if (sword.glow) pool(ctx, 172, 221, 18, '#7fffee', 0.78 * sword.glow);
  ctx.save();
  ctx.translate(sword.x, sword.y);
  ctx.rotate(sword.angle);
  ctx.globalAlpha = sword.alpha;
  const bar = (ink, u, v, w, h) => {
    ctx.fillStyle = ink;
    ctx.fillRect(u, v, w, h);
  };
  bar('#272234', -1.6, -6.7, 3.2, 25);
  bar('#57352a', -4.5, -1.5, 9, 3);
  bar('#447c98', -1.1, 1, 2.2, 17.4);
  bar('#c1ffff', -1, 2, 1.1, 16.8);
  bar('#fffde3', -0.5, 18, 1, 2);
  bar('#ffc351', -0.7, -6, 1.4, 5);
  bar('#f5ba40', -4, -0.6, 8, 1.2);
  bar('#fff7b9', -1.5, -1.5, 3, 2.5);
  bar('#bc2b20', 2.5, 0.6, 1, 5);
  bar('#f68c31', 2, 5.6, 2, 1);
  ctx.restore();
  if (slip) {
    const u = x + 9,
      v = y - 15;
    pool(ctx, u, v, 12, '#fff388', 0.78 * slip);
    ctx.globalAlpha = slip;
    bar('#902610', u - 2.5, v - 5, 5, 10);
    bar('#ffea6c', u - 2, v - 4.5, 4, 9);
    bar('#b43719', u - 1.4, v - 3, 2.8, 1);
    bar('#b43719', u - 0.5, v - 2, 1, 5);
    bar('#b43719', u - 1.3, v - 0.5, 2.6, 1);
    bar('#d26f1f', u - 1.3, v + 2, 1, 1);
    for (let i = 0; i < 6; i++) {
      bar('#fff9be', u + 9 * Math.sin(i * 11 + slip), v - 13 * slip + i * 3, 1, 1.5);
    }
  }
  ctx.restore();
}
