import { sceneAsset } from './mountain.js';

// Rectangles on the 1920 × 1080 panorama. The herb detail shares the exact
// boardwalk, planting beds and foot positions of its northwestern tile.
const regions = [
  ['outside-nw', 0, 0, 960, 540],
  ['outside-ne', 960, 0, 960, 540],
  ['outside-sw', 0, 540, 960, 540],
  ['outside-se', 960, 540, 960, 540],
  ['herbs', 515, 335, 378, 210],
];

export function createOutsidePainting() {
  const layers = regions.map(([name, x, y, w, h]) => ({
    name,
    x,
    y,
    w,
    h,
    image: null,
  }));
  const visible = [];
  function draw(ctx, origin, worldScale, width, height, ratio) {
    const scale = (worldScale * 1000) / 1920;
    // The base is a downsample of this painting. Fetch the larger samples only
    // when the visible area has enough physical pixels to show the extra detail.
    visible.length = 0;
    if (scale * ratio < 0.85) return;
    for (const layer of layers) {
      const { x, y, w, h } = layer;
      const left = origin.x + x * scale,
        top = origin.y + y * scale;
      if (
        left >= width ||
        top >= height ||
        left + w * scale <= 0 ||
        top + h * scale <= 0
      )
        continue;
      if (!layer.image) {
        layer.image = new Image();
        layer.image.decoding = 'async';
        layer.image.src = sceneAsset('./assets/detail/' + layer.name + '.webp');
      }
      if (layer.image.complete && layer.image.naturalWidth) {
        ctx.drawImage(layer.image, left, top, w * scale, h * scale);
        visible.push(layer);
      }
    }
  }
  // Moving leaves and waterfalls resample the same visible artwork, in the
  // 960-wide coordinates shared by their authored shapes.
  function sample(x, y, w, h) {
    for (let i = visible.length - 1; i >= 0; i--) {
      const layer = visible[i];
      if (
        x * 2 >= layer.x &&
        y * 2 >= layer.y &&
        (x + w) * 2 <= layer.x + layer.w &&
        (y + h) * 2 <= layer.y + layer.h
      ) {
        return {
          image: layer.image,
          x: layer.x / 2,
          y: layer.y / 2,
          scale: (2 * layer.image.naturalWidth) / layer.w,
        };
      }
    }
    return null;
  }
  return { draw, sample };
}
