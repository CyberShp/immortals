import { sceneAsset } from './mountain.js';

// Standing heights on each painting follow its perspective. Both coordinates and
// the result use the caller's units (1,000-wide world, reference pixels, or CSS).
const perspective = {
  outside: [7, 0.0158],
  hall: [29, 0.064],
  dorm: [29, 0.064],
  spring: [26.5, 0.038],
};
export function standingHeight(sceneId, feetY, width) {
  const [farHeight, slope] = perspective[sceneId];
  return (farHeight * width) / 1000 + feetY * slope;
}

export function loadActorAtlas() {
  const atlas = new Image();
  atlas.decoding = 'async';
  atlas.src = sceneAsset('./assets/life/disciples.webp');
  return atlas;
}

// Each 64px cell has a 48px standing body. Seated and crouched poses keep their
// shorter silhouette, with the same foot anchor and scale as the standing pose.
export function drawActorSprite(ctx, atlas, row, frame, height, faceLeft) {
  if (!atlas.complete || !atlas.naturalWidth) return false;
  const cell = (height * 64) / 48;
  ctx.save();
  if (faceLeft) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(
    atlas,
    frame * 64,
    row * 64,
    64,
    64,
    -cell / 2,
    (-cell * 59) / 64,
    cell,
    cell,
  );
  ctx.restore();
  return true;
}
