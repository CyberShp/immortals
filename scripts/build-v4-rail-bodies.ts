import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import fg from '../src/render/world-v4-foreground.json';
import { convexHull, type BodyPoint } from '../src/render/v4-body-geometry';
// Foreground files are full 3600x1920 canvases, NOT bbox-sized crops.
// Read full-image pixel coordinates, then add world_offset exactly once.
const rails = [];
const depth = [];
for (const object of fg.objects.filter((o) => o.filename.startsWith('rail_'))) {
  const { data, info } = await sharp(
    `public/assets/world-v4/fg/${object.filename.replace('.png', '.webp')}`,
  )
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const points: BodyPoint[] = [];
  const [x0, y0, x1, y1] = object.bbox;
  for (let y = y0; y < y1; y++) {
    const xs = [];
    for (let x = x0; x < x1; x++)
      if (data[(y * info.width + x) * 4 + 3] >= 8) xs.push(x);
    if (xs.length)
      for (const x of [xs[0], xs.at(-1)!])
        points.push([x + fg.world_offset[0], y + fg.world_offset[1]]);
  }
  const strips = [];
  for (let x = x0; x < x1; x += 8) {
    const width = Math.min(8, x1 - x);
    let bottom = -1;
    for (let y = y0; y < y1; y++)
      for (let dx = 0; dx < width; dx++)
        if (data[(y * info.width + x + dx) * 4 + 3] >= 8)
          bottom = Math.max(bottom, y);
    strips.push({
      x: x - x0,
      width,
      baseline:
        bottom < 0 ? object.sort_baseline_y_world : bottom + fg.world_offset[1],
    });
  }
  depth.push({
    file: 'world-v4/fg/' + object.filename.replace('.png', '.webp'),
    strips,
  });
  const hull = convexHull(points);
  // Keep the feet/shadow off stone edges, not just their mathematical center.
  const polygon = convexHull(
    hull.flatMap(
      ([x, y]) =>
        [
          [x - 6, y - 3],
          [x + 6, y - 3],
          [x + 6, y + 3],
          [x - 6, y + 3],
        ] as BodyPoint[],
    ),
  );
  rails.push({ id: object.filename.replace('.png', ''), polygon });
}
await writeFile(
  'src/render/v4-rail-bodies.json',
  JSON.stringify(rails, null, 2) + '\n',
);

await writeFile(
  'src/render/v4-rail-depth.json',
  JSON.stringify(depth, null, 2) + '\n',
);
