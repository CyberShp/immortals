export const inspectedHerb = [351.4, 224.1];

const samples = new WeakMap();
const sampleWidth = 4.6;
const sampleHeight = 4.1;

// Bend the leaves and petals from the same painting currently visible on screen.
// The feathered edge keeps neighbouring soil and planter bricks still.
export function drawHerb(ctx, root, stroke, workerX, bitmap, detailAt) {
  if (stroke < 0.02 || !bitmap) return;
  const [x, y] = root,
    left = x - sampleWidth / 2,
    top = y - sampleHeight;
  const source = detailAt?.(left, top, sampleWidth, sampleHeight) || {
    image: bitmap,
    x: 0,
    y: 0,
    scale: bitmap.naturalWidth / 960,
  };
  if (!samples.has(source.image)) samples.set(source.image, new WeakMap());
  const plants = samples.get(source.image);
  let plant = plants.get(root);
  if (!plant) {
    plant = document.createElement('canvas');
    plant.width = Math.ceil(sampleWidth * source.scale);
    plant.height = Math.ceil(sampleHeight * source.scale);
    const g = plant.getContext('2d');
    g.drawImage(
      source.image,
      (left - source.x) * source.scale,
      (top - source.y) * source.scale,
      sampleWidth * source.scale,
      sampleHeight * source.scale,
      0,
      0,
      plant.width,
      plant.height,
    );
    g.scale(plant.width, plant.height);
    const edge = g.createRadialGradient(0.5, 0.5, 0.2, 0.5, 0.5, 0.49);
    edge.addColorStop(0, '#000');
    edge.addColorStop(1, 'transparent');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = edge;
    g.fillRect(0, 0, 1, 1);
    plants.set(root, plant);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(
    1,
    0,
    -Math.sign(x - workerX) * stroke * 0.3,
    1 - stroke * 0.11,
    0,
    0,
  );
  ctx.drawImage(
    plant,
    -sampleWidth / 2,
    -sampleHeight,
    sampleWidth,
    sampleHeight,
  );
  ctx.restore();
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  ctx.fill();
}

function tea(ctx, { x, y, h, work }) {
  const tx = work.target[0] - x,
    ty = work.target[1] - y;
  const side = Math.sign(tx),
    p = work.lift;
  // The saucer stays on the tabletop while the hand brings the cup to the mouth.
  ellipse(ctx, tx, ty + 0.14, 1.0, 0.32, '#795f4c');
  ellipse(ctx, tx, ty, 0.9, 0.29, '#c4c2ac');
  const cx = tx + (side * h * 0.055 - tx) * p;
  const cy = ty + (-h * 0.76 - ty) * p - Math.sin(Math.PI * p) * 0.65;
  const shoulderX = side * h * 0.075,
    shoulderY = -h * 0.57;
  if (p > 0.005) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7194a3';
    ctx.lineWidth = h * 0.09;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.quadraticCurveTo(
      shoulderX + side * h * 0.16,
      shoulderY + 0.65,
      cx - side * 0.34,
      cy - 0.1,
    );
    ctx.stroke();
    ellipse(ctx, cx - side * 0.36, cy - 0.08, 0.3, 0.24, '#c4a88a');
  }
  ctx.fillStyle = '#cfd7cb';
  ctx.beginPath();
  ctx.moveTo(cx - 0.78, cy - 0.5);
  ctx.lineTo(cx + 0.78, cy - 0.5);
  ctx.quadraticCurveTo(cx + 0.58, cy + 0.28, cx, cy + 0.28);
  ctx.quadraticCurveTo(cx - 0.55, cy + 0.25, cx - 0.78, cy - 0.5);
  ctx.fill();
  ellipse(ctx, cx, cy - 0.5, 0.65, 0.21, '#987442');
}

export function drawWorkProp(ctx, actor) {
  const { x, y, h, left, work, frame } = actor;
  if (work.kind === 'tea') return tea(ctx, actor);
  const target = work.target;
  const side = left ? -1 : 1;
  const reach = target && frame < 4;
  const handX = side * h * (reach ? 0.13 : 0.15);
  const handY = -h * (reach ? 0.18 : 0.42);
  const p = work.stroke;
  ctx.lineCap = 'round';
  if (work.kind === 'water') {
    // A small handled dipper tips towards the root. The last drop meets the leaves.
    const lipX = handX + side * (reach ? 1.85 : 1.2);
    const lipY = handY + (reach ? 0.4 + p * 0.5 : 0.15);
    ctx.strokeStyle = '#655b3d';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.arc(handX + side * 0.15, handY + 0.14, 0.78, Math.PI, 2 * Math.PI);
    ctx.stroke();
    ellipse(ctx, handX + side * 0.25, handY + 0.8, 1.15, 0.77, '#92734d');
    ctx.strokeStyle = '#aa895a';
    ctx.lineWidth = 0.54;
    ctx.beginPath();
    ctx.moveTo(handX + side * 0.58, handY + 0.96);
    ctx.lineTo(lipX, lipY);
    ctx.stroke();
    if (reach && p > 0.28) {
      ctx.fillStyle = '#a6c4c0';
      const endX = target[0] - x,
        endY = target[1] - y - 1.35;
      for (const f of [0.29, 0.71]) {
        const progress = (f + p * 0.95) % 1;
        const px = lipX + (endX - lipX) * progress;
        const py = lipY + (endY - lipY) * progress ** 2;
        ctx.fillRect(px - 0.16, py, 0.38, 0.55);
      }
    }
    return;
  }
  const tipX = reach
    ? target[0] - x - side * (1 - p) * 0.9
    : handX + side * 1.55;
  const tipY = reach ? target[1] - y - 2.2 - (1 - p) * 1.25 : handY + 1.7;
  ctx.strokeStyle = '#765b3c';
  ctx.lineWidth = 0.46;
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.strokeStyle = '#59655f';
  ctx.lineWidth = 0.57;
  ctx.beginPath();
  ctx.moveTo(tipX - side * 0.3, tipY - 0.19);
  ctx.lineTo(tipX + side * 0.36, tipY + 0.31);
  ctx.lineTo(tipX + side * 0.12, tipY + 0.78);
  ctx.stroke();
}
