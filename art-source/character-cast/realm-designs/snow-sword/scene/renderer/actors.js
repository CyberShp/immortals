// Sample player only. NPCs retain the renderer from the game checkout.
import { paintSceneLight } from './actor-light.js';
export { floorReflectance } from './actor-light.js';

// Each painting has a fixed light direction. These are the ground projection
// of one standing height and the opacity of the cast shadow on that plate.
const light = {
  outside: { x: 0.54, y: -0.115, opacity: 0.48 },
  hall: { x: 0.16, y: 0.065, opacity: 0.25 },
  dorm: { x: 0.32, y: 0.085, opacity: 0.33 },
  spring: { x: 0.4, y: 0.07, opacity: 0.38 },
};

const cellSize = 64;
const standingPixels = 48;
const prepared = new WeakMap();

function prepareAtlas(atlas) {
  if (prepared.has(atlas)) return prepared.get(atlas);

  const silhouette = document.createElement('canvas');
  // The painted body keeps every source pixel. Contact, picking and projected
  // shadows use a shared map-space mask to bound mobile memory across a crowd.
  silhouette.width = cellSize * 12;
  silhouette.height = cellSize * 7;
  const g = silhouette.getContext('2d');
  g.drawImage(atlas, 0, 0, silhouette.width, silhouette.height);
  const { data } = g.getImageData(0, 0, silhouette.width, silhouette.height);
  const columns = silhouette.width / cellSize;
  const feet = [];
  for (let y = 0; y < silhouette.height; y += cellSize) {
    for (let x = 0; x < silhouette.width; x += cellSize) {
      // The last opaque scanline is the planted shoe, robe hem or folded legs.
      // Include the next two scanlines to retain the width of actual contact.
      let sole = 0;
      const touches = new Uint8Array(cellSize);
      for (let iy = cellSize - 1; iy >= 0 && (!sole || iy >= sole - 3); iy--) {
        for (let ix = 0; ix < cellSize; ix++) {
          if (data[((y + iy) * silhouette.width + x + ix) * 4 + 3] < 96)
            continue;
          if (!sole) sole = iy + 1;
          touches[ix] = 1;
        }
      }
      // When the stance is wide, the supporting shoes cast separate contact
      // marks. Seated robes naturally produce one broad contact patch.
      const supports = [];
      for (let i = 0; i < cellSize; i++) {
        if (!touches[i]) continue;
        const start = i;
        while (i + 1 < cellSize && touches[i + 1]) i++;
        supports.push({ middle: (start + i + 1) / 2, span: i - start + 1 });
      }
      feet.push(sole ? { sole, supports } : null);
    }
  }
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#34384a';
  g.fillRect(0, 0, silhouette.width, silhouette.height);

  const contact = document.createElement('canvas');
  contact.width = 48;
  contact.height = 24;
  const shade = contact.getContext('2d');
  shade.scale(1, 0.5);
  const penumbra = shade.createRadialGradient(24, 24, 0, 24, 24, 24);
  penumbra.addColorStop(0, 'rgba(39,31,37,.83)');
  penumbra.addColorStop(0.4, 'rgba(44,34,40,.6)');
  penumbra.addColorStop(1, 'rgba(47,38,44,0)');
  shade.fillStyle = penumbra;
  shade.fillRect(0, 0, 48, 48);
  const result = { silhouette, contact, feet, columns };
  prepared.set(atlas, result);
  return result;
}

function playerMarker(ctx, h) {
  // Two small paint strokes mark the player's position while leaving the
  // ground immediately beneath the shoes clear.
  ctx.beginPath();
  for (const start of [0, Math.PI]) {
    ctx.moveTo(
      Math.cos(start - 0.65) * h * 0.31,
      Math.sin(start - 0.65) * h * 0.1,
    );
    ctx.ellipse(0, 0, h * 0.31, h * 0.1, 0, start - 0.65, start + 0.65);
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(59,53,43,.66)';
  ctx.lineWidth = h * 0.07;
  ctx.stroke();
  ctx.strokeStyle = '#e8d69f';
  ctx.lineWidth = h * 0.034;
  ctx.stroke();
}

// The caller sets the origin at the character's ground position and applies
// foreground clipping. Shadows, contact, marker and body share that origin.
export function drawActorSprite(
  ctx,
  atlas,
  row,
  frame,
  height,
  faceLeft,
  sceneId,
  player = false,
  cover = 0,
  bounce = 0.55,
) {
  if (!atlas.complete || !atlas.naturalWidth) return false;
  const { feet, silhouette, contact, columns } = prepareAtlas(atlas);
  const foot = feet[row * columns + frame];
  if (!foot) return false;
  const unit = height / standingPixels;
  const cell = cellSize * unit;
  const top = -foot.sole * unit;
  const direction = faceLeft ? -1 : 1;
  const lighting = light[sceneId];
  // On the open courts a dark porch floor also receives less sky. Keep this
  // broad fill weaker than the measured occlusion under a known corridor roof.
  if (sceneId !== 'hall') {
    const ambientShade = Math.max(0, Math.min(1, (0.43 - bounce) / 0.32));
    cover = Math.max(cover, ambientShade * 0.4);
  }
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.save();
  const directSun = 1 - cover * 0.79;
  ctx.globalAlpha *= lighting.opacity * (1 - cover * 0.73);
  // Project this frame's whole silhouette onto the ground. The sun direction
  // stays fixed in the painting when the figure turns to face the other way.
  ctx.transform(
    direction,
    0,
    -lighting.x * directSun,
    -lighting.y * directSun,
    0,
    0,
  );
  ctx.drawImage(
    silhouette,
    frame * cellSize,
    row * cellSize,
    cellSize,
    cellSize,
    -cell / 2,
    top,
    cell,
    cell,
  );
  ctx.restore();
  for (const support of foot.supports) {
    const centre = direction * (support.middle - cellSize / 2) * unit;
    const radius = (support.span / 2 + 3.5) * unit;
    const depth = (2.55 + support.span * 0.07) * unit;
    ctx.drawImage(
      contact,
      centre - radius,
      -depth * 0.8,
      radius * 2,
      depth * 2,
    );
  }
  if (player) playerMarker(ctx, height);
  if (faceLeft) ctx.scale(-1, 1);
  const sourceCell = atlas.naturalWidth / columns;
  ctx.drawImage(
    atlas,
    frame * sourceCell,
    row * sourceCell,
    sourceCell,
    sourceCell,
    -cell / 2,
    top,
    cell,
    cell,
  );
  paintSceneLight(
    ctx,
    atlas,
    row,
    frame,
    sceneId,
    faceLeft,
    { cell, top },
    cover,
    bounce,
  );
  ctx.restore();
  return true;
}
