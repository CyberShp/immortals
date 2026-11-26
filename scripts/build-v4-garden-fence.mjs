import sharp from 'sharp';
import { readFile, writeFile } from 'node:fs/promises';
const box = { left: 1610, top: 960, width: 550, height: 330 };
const { data, info } = await sharp(
  'public/assets/world-v4/main-platform/main_platform_v4refine_v3_3600x1920.webp',
)
  .extract(box)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const floor = (x) =>
  1030.6 + ((x - 1629.9) * (1263.9 - 1030.6)) / (2122.8 - 1629.9);
for (let y = 0; y < info.height; y++)
  for (let x = 0; x < info.width; x++) {
    const i = (y * info.width + x) * 4;
    const [r, g, b] = data.subarray(i, i + 3);
    const sy = y + box.top,
      sx = x + box.left,
      base = floor(sx);
    const brown = r > g * 1.065 && r > b * 1.17;
    data[i + 3] =
      sx >= 1624 && sx <= 2131 && sy >= base - 68 && sy <= base + 5 && brown
        ? 255
        : 0;
  }
const file = 'world-v4/props/garden-north-fence.png';
await sharp(data, { raw: info })
  .png()
  .toFile('public/assets/' + file);
const depth = {
  file,
  x: box.left + 342,
  y: box.top + 200,
  width: box.width,
  height: box.height,
  strips: Array.from({ length: Math.ceil(box.width / 8) }, (_, i) => ({
    x: i * 8,
    width: Math.min(8, box.width - i * 8),
    baseline: floor(box.left + i * 8 + 4) + 200,
  })),
};
await writeFile(
  'src/render/v4-garden-fence.json',
  JSON.stringify(depth, null, 2) + '\n',
);
const p = 'src/render/world-v4-assets.json',
  assets = JSON.parse(await readFile(p, 'utf8'));
if (!assets.some((a) => a.file === file))
  assets.push({
    source: 'props/garden-north-fence.png',
    file,
    size: [box.width, box.height],
    anchor: { x: 0, y: 0 },
  });
await writeFile(p, JSON.stringify(assets, null, 2) + '\n');
