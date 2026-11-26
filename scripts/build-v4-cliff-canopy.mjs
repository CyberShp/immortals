import sharp from 'sharp';
// Source-pixel extraction only: the cliff pine crown overlaps the navigable road.
// It was baked into the ground; preserve its RGB and derive foliage alpha in this measured ROI.
const box = { left: 1375, top: 1328, width: 160, height: 85 };
const { data, info } = await sharp(
  'public/assets/world-v4/main-platform/main_platform_v4refine_v3_3600x1920.webp',
)
  .extract(box)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const outline = [
  [7, 56],
  [10, 45],
  [20, 32],
  [38, 25],
  [41, 15],
  [54, 12],
  [57, 3],
  [75, 0],
  [90, 7],
  [86, 14],
  [105, 20],
  [119, 18],
  [131, 30],
  [151, 43],
  [154, 58],
  [144, 67],
  [130, 64],
  [117, 64],
  [105, 58],
  [99, 50],
  [90, 51],
  [83, 48],
  [74, 55],
  [67, 52],
  [54, 50],
  [46, 56],
  [30, 59],
  [15, 63],
];
function inside(x, y) {
  let hit = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i],
      b = outline[j];
    if (
      a[1] > y !== b[1] > y &&
      x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]
    )
      hit = !hit;
  }
  return hit;
}
for (let i = 0; i < data.length; i += 4) {
  const [r, g, b] = data.subarray(i, i + 3);
  data[i + 3] =
    inside((i / 4) % info.width, Math.floor(i / 4 / info.width)) &&
    g - r > -3 &&
    g - b > 5
      ? 255
      : 0;
}
await sharp(data, { raw: info })
  .png()
  .toFile('public/assets/world-v4/props/cliff-pine-crown.png');
console.log(
  JSON.stringify(
    {
      source: 'main_platform_v4refine_v3_3600x1920.webp',
      box,
      world: [1717, 1528],
      baseline: 1655,
      method:
        'unchanged source RGB; green foliage alpha inside measured crown rectangle',
    },
    null,
    2,
  ),
);
