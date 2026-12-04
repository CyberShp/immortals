// Downsample each painted plate once. Reflected light changes across rose stone,
// cool floor and warm timber without reading the game canvas during a frame.
const lightFields = new WeakMap();

export function floorReflectance(bitmap, x, y, plateWidth) {
  if (!bitmap?.width) return 0.55;
  let field = lightFields.get(bitmap);
  if (!field) {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = Math.max(
      1,
      Math.round((48 * bitmap.height) / bitmap.width),
    );
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const source = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const values = new Float32Array(canvas.width * canvas.height);
    for (let i = 0; i < values.length; i++) {
      const p = i * 4;
      const lum =
        0.2126 * source[p] + 0.7152 * source[p + 1] + 0.0722 * source[p + 2];
      values[i] = Math.max(
        0,
        Math.min(1, (lum - 38) / 185 + (source[p] - source[p + 2]) / 440),
      );
    }
    field = { values, width: canvas.width, height: canvas.height };
    lightFields.set(bitmap, field);
  }
  const px = Math.max(
    0,
    Math.min(field.width - 1, (x * field.width) / plateWidth - 0.5),
  );
  const py = Math.max(
    0,
    Math.min(field.height - 1, (y * field.width) / plateWidth - 0.5),
  );
  const ix = Math.floor(px),
    iy = Math.floor(py);
  const right = Math.min(ix + 1, field.width - 1),
    down = Math.min(iy + 1, field.height - 1);
  const { values, width } = field;
  const mix = (a, b, t) => a + (b - a) * t;
  return mix(
    mix(values[iy * width + ix], values[iy * width + right], px - ix),
    mix(values[down * width + ix], values[down * width + right], px - ix),
    py - iy,
  );
}

// Each correction preserves the dyed garment: diffuse illumination changes
// the light and dark values differently. The weak lower light comes off the paving.
const lamps = {
  outside: {
    gain: [1.02, 1.0, 0.99],
    shade: [-4, 1, 10],
    key: [26, 15, 5],
    bounce: [12, 5, 3],
  },
  eave: {
    gain: [0.71, 0.77, 0.86],
    shade: [3, 6, 10],
    key: [8, 9, 13],
    bounce: [13, 7, 5],
  },
  hall: {
    gain: [0.87, 0.91, 0.91],
    shade: [-1, 5, 7],
    key: [13, 13, 9],
    bounce: [4, 7, 8],
  },
  dorm: {
    gain: [1.02, 0.94, 0.91],
    shade: [4, 0, 7],
    key: [19, 12, 7],
    bounce: [19, 5, 4],
  },
  spring: {
    gain: [0.97, 0.97, 0.99],
    shade: [0, 3, 11],
    key: [23, 14, 5],
    bounce: [15, 8, 2],
  },
};

const pixelBudget = 192 * 64 * 64;
let usedPixels = 0;
const frames = new Map();
const atlasKeys = new WeakMap();
let nextKey = 0;

function paintedFrame(atlas, row, frame, light, left, size) {
  if (!atlasKeys.has(atlas)) atlasKeys.set(atlas, nextKey++);
  const frameKey =
    ((atlasKeys.get(atlas) * 7 + row) * 12 + frame) * 2 + Number(left);
  const cacheKey = frameKey + '/' + light + '/' + size;
  let canvas = frames.get(cacheKey);
  if (canvas) {
    frames.delete(cacheKey);
    frames.set(cacheKey, canvas);
    return canvas;
  }
  canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.dataset.atlasSrc = atlas.currentSrc || atlas.src;
  canvas.dataset.row = String(row);
  canvas.dataset.frame = String(frame);
  canvas.dataset.light = light;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const cell = atlas.naturalWidth / 12;
  ctx.drawImage(atlas, frame * cell, row * cell, cell, cell, 0, 0, size, size);
  const image = ctx.getImageData(0, 0, size, size);
  const pixels = image.data;
  let top = size,
    bottom = 0,
    minX = size,
    maxX = 0;
  for (let i = 0; i < size * size; i++) {
    if (pixels[4 * i + 3] < 80) continue;
    const y = Math.floor(i / size),
      x = i % size;
    top = Math.min(y, top);
    bottom = Math.max(y, bottom);
    minX = Math.min(x, minX);
    maxX = Math.max(x, maxX);
  }
  const lamp = lamps[light];
  for (let y = top; y <= bottom; y++) {
    const depth = (y - top) / Math.max(1, bottom - top);
    for (let x = minX; x <= maxX; x++) {
      const i = (y * size + x) * 4,
        alpha = pixels[i + 3];
      if (alpha < 22) {
        pixels[i + 3] = 0;
        continue;
      }
      const horizontal = (x - minX) / Math.max(1, maxX - minX);
      const sun =
        0.6 * (1 - depth) + 0.4 * (left ? horizontal : 1 - horizontal);
      const lum =
        (0.213 * pixels[i] + 0.715 * pixels[i + 1] + 0.072 * pixels[i + 2]) /
        255;
      const highlight = (0.24 + 0.76 * lum) * sun;
      const shadow = (1 - lum) * (1 - 0.52 * sun);
      const ground = depth * depth * (0.3 + 0.7 * lum);
      for (let ch = 0; ch < 3; ch++) {
        pixels[i + ch] =
          pixels[i + ch] * lamp.gain[ch] +
          highlight * lamp.key[ch] +
          shadow * lamp.shade[ch] +
          ground * lamp.bounce[ch];
      }
      // Subpixel hair, sleeves and the sword tip already carry the original high-res antialiasing.
      pixels[i + 3] = alpha * Math.min(1, Math.max(0, (alpha - 35) / 150));
    }
  }
  ctx.putImageData(image, 0, 0);
  frames.set(cacheKey, canvas);
  usedPixels += size * size;
  while (usedPixels > pixelBudget) {
    const key = frames.keys().next().value;
    const old = frames.get(key);
    usedPixels -= old.width * old.height;
    frames.delete(key);
  }
  return canvas;
}

export function paintSceneLight(
  ctx,
  atlas,
  row,
  frame,
  sceneId,
  left,
  contact,
  cover,
  bounce,
) {
  const { cell, top } = contact;
  const opacity = ctx.globalAlpha;
  // Close indoor figures and high-DPI views keep extra brush definition.
  // The shared cache evicts by pixel area, independent of the chosen size.
  const sampleSize = Math.abs(ctx.getTransform().d * cell) > 104 ? 96 : 64;
  const apply = (lamp, amount) => {
    if (amount < 0.01) return;
    ctx.globalAlpha = opacity * amount;
    ctx.drawImage(
      paintedFrame(atlas, row, frame, lamp, left, sampleSize),
      -cell / 2,
      top,
      cell,
      cell,
    );
  };
  apply(
    sceneId,
    (sceneId === 'outside' ? 0.33 + 0.35 * bounce : 0.47 + 0.22 * bounce) *
      (1 - cover),
  );
  if (cover) apply('eave', cover * (0.91 - 0.14 * bounce));
  ctx.globalAlpha = opacity;
}
