// Polygon coordinates are in the artwork's design pixels. Each ribbon follows a
// visible stream from lip to foot; separate runs leave the ledges between cascades dry.
const waterPlates = {
  outside: {
    width: 960,
    falls: [
      [
        [172, 152, 2.6],
        [177, 160, 2.1],
        [179, 178, 2.4],
        [181, 200, 2.4],
        [182, 220, 2.8],
      ],
      [
        [179, 153, 2.4],
        [185, 161, 2.3],
        [189, 179, 2.1],
        [192, 197, 2.4],
        [194, 218, 3],
      ],
      [
        [178, 389, 4.2],
        [170, 395, 3.6],
        [166, 408, 3.3],
        [162, 423, 3.5],
        [160, 435, 3.6],
      ],
      [
        [185, 388, 2.2],
        [181, 395, 1.8],
        [179, 409, 1.9],
        [177, 422, 1.8],
        [175, 435, 2.1],
      ],
      [
        [725, 282, 1.6],
        [718, 288, 1.7],
        [717, 296, 2.2],
        [711, 305, 1.9],
        [709, 318, 1.3],
      ],
      [
        [709, 349, 3.8],
        [710, 354, 2.1],
        [710, 362, 2.8],
        [710, 365, 2.1],
      ],
      [
        [710, 369, 4.1],
        [702, 373, 3.2],
        [698, 380, 2.5],
        [696, 392, 2.7],
      ],
      [
        [690, 397, 4.1],
        [684, 401, 3.3],
        [681, 409, 2.6],
        [680, 419, 2.1],
      ],
      // The lower cascade is visible from the gate. Each ledge breaks the flow.
      [
        [775, 452, 2.2],
        [781, 455, 3.1],
        [785, 458, 2.7],
      ],
      [
        [792, 461, 2.5],
        [799, 464, 3.8],
        [806, 469, 2.4],
      ],
      [
        [811, 474, 2.2],
        [815, 480, 3.1],
        [816, 486, 2.3],
        [813, 492, 2.1],
      ],
      [
        [812, 495, 3.0],
        [806, 499, 2.6],
        [804, 505, 2.1],
      ],
    ],
    pools: [
      [
        [110, 351],
        [139, 349],
        [172, 348],
        [176, 353],
        [161, 358],
        [142, 361],
        [117, 357],
      ],
      [
        [184, 329],
        [208, 333],
        [211, 340],
        [219, 344],
        [210, 352],
        [201, 357],
        [184, 358],
        [181, 347],
      ],
      [
        [153, 357],
        [174, 356],
        [183, 360],
        [206, 358],
        [203, 366],
        [191, 372],
        [172, 371],
        [154, 366],
      ],
    ],
    ripples: [
      [188, 336, 3.6],
      [202, 348, 4.5],
      [170, 364, 3.8],
      [135, 354, 3.2],
    ],
  },
  spring: {
    width: 768,
    falls: [
      [
        [34, 85, 2.4],
        [28, 90, 2.6],
        [25, 105, 2.5],
        [23, 124, 2.6],
        [21, 146, 2.7],
        [19, 164, 2.8],
      ],
    ],
    pools: [],
  },
};

function makeWaterMask(points) {
  const path = new Path2D();
  points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  return {
    path,
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
}
for (const plate of Object.values(waterPlates)) {
  plate.layers = plate.falls
    .map((line) => {
      const left = line.map(([x, y, r]) => [x - r, y]);
      const right = line.map(([x, y, r]) => [x + r, y]).reverse();
      return { ...makeWaterMask([...left, ...right]), line };
    })
    .concat(plate.pools.map((poly) => makeWaterMask(poly)));
}
function ribbonAt(line, t) {
  const y = line[0][1] + (line[line.length - 1][1] - line[0][1]) * t;
  let i = 1;
  while (i < line.length - 1 && line[i][1] < y) i++;
  const [ax, ay, ar] = line[i - 1],
    [bx, by, br] = line[i],
    f = (y - ay) / (by - ay);
  return [ax + (bx - ax) * f, y, ar + (br - ar) * f];
}

export function drawSceneWater(
  ctx,
  sceneId,
  bitmap,
  origin,
  worldScale,
  width,
  height,
  time,
  detailAt,
) {
  const plate = waterPlates[sceneId];
  if (!plate) return false;
  const scale = (1000 * worldScale) / plate.width;
  const base = {
    image: bitmap,
    x: 0,
    y: 0,
    scale: bitmap.naturalWidth / plate.width,
  };
  let visible = false;
  for (const [i, water] of plate.layers.entries()) {
    const { left, top, right, bottom, path, line } = water;
    if (
      origin.x + right * scale < 0 ||
      origin.x + left * scale > width ||
      origin.y + bottom * scale < 0 ||
      origin.y + top * scale > height
    )
      continue;
    visible = true;
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.scale(scale, scale);
    ctx.clip(path);
    const phase = (time * (line ? 0.82 : 0.33) + i * 0.314) % 1;
    // Crossfade two slowly translated samples of the underlying painted water.
    // Each resets only while transparent. The surrounding cliff is never redrawn.
    const w = right - left + 8,
      h = bottom - top + 8;
    const source = detailAt?.(left - 4, top - 4, w, h) || base;
    for (let layer = 0; layer < 2; layer++) {
      const p = (phase + layer * 0.5) % 1,
        weight = Math.sin(Math.PI * p) ** 2;
      const dx = line ? 0 : (p - 0.5) * 2.7,
        dy = line ? (p - 0.5) * 3.2 : Math.sin(p * 2 * Math.PI) * 0.38;
      ctx.globalAlpha = weight * (line ? 0.58 : 0.38);
      ctx.drawImage(
        source.image,
        (left - 4 - source.x) * source.scale,
        (top - 4 - source.y) * source.scale,
        w * source.scale,
        h * source.scale,
        left - 4 + dx,
        top - 4 + dy,
        w,
        h,
      );
    }
    ctx.lineCap = 'round';
    if (line) {
      const length = bottom - top,
        count = Math.max(4, Math.ceil(length * 0.32));
      for (let n = 0; n < count; n++) {
        const t =
          ((time * (16 + (n % 4) * 2)) / length + n * 0.6180339 + i * 0.21) % 1;
        const [x, y, r] = ribbonAt(line, t),
          [tailX, tailY] = ribbonAt(line, Math.max(0, t - 0.065));
        const offset = Math.sin(n * 7.137 + i) * 0.81 * r;
        ctx.globalAlpha = 0.38 * Math.sin(Math.PI * t);
        ctx.strokeStyle = n % 4 === 0 ? '#b4daec' : '#f0f5e9';
        ctx.lineWidth = 0.45 + (n % 3) * 0.16;
        ctx.beginPath();
        ctx.moveTo(tailX + offset, tailY);
        ctx.lineTo(x + offset, y);
        ctx.stroke();
      }
    } else {
      for (let n = 0; n < 15; n++) {
        const a = time * 1.7 + n * 2.4;
        const x =
          left +
          (right - left) * ((n * 0.618 + i * 0.23) % 1) +
          Math.sin(a * 0.6) * 1.3;
        const y = top + (bottom - top) * ((n * 0.414 + i * 0.09) % 1);
        ctx.globalAlpha = 0.12 + 0.21 * (1 + Math.sin(a)) * 0.5;
        ctx.strokeStyle = '#dbede1';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(x - 1.4, y);
        ctx.quadraticCurveTo(x, y + 0.55, x + 1.6 + 0.6 * Math.sin(a), y);
        ctx.stroke();
      }
      for (const [x, y, radius] of plate.ripples ?? []) {
        if (x < left || x > right || y < top || y > bottom) continue;
        const age = (time * 0.45 + x * 0.13) % 1;
        ctx.globalAlpha = Math.sin(age * Math.PI) * 0.42;
        ctx.lineWidth = 0.65;
        ctx.strokeStyle = '#e3f1dc';
        ctx.beginPath();
        ctx.ellipse(
          x,
          y,
          0.5 + radius * age,
          0.25 + radius * age * 0.3,
          -0.08,
          0.22,
          4.8,
        );
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  return visible;
}
