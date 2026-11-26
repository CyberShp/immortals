import sharp from 'sharp';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';

const source = process.argv[2];
if (!source)
  throw Error('Usage: node scripts/import-mining-sprites.mjs <RGBA 4x2 atlas>');
const meta = await sharp(source).metadata();
if (!meta.hasAlpha) throw Error('Expected transparent 4x2 atlas');
const measurements = [];
const files = JSON.parse(
  await readFile('src/render/v4-action-files.json', 'utf8'),
);
for (const [row, gender] of ['male', 'female'].entries()) {
  let scale;
  for (let col = 0; col < 4; col++) {
    const leftEdge = Math.round((col * meta.width) / 4),
      topEdge = Math.round((row * meta.height) / 2);
    const width = Math.round(((col + 1) * meta.width) / 4) - leftEdge,
      height = Math.round(((row + 1) * meta.height) / 2) - topEdge;
    const cell = sharp(source).extract({
      left: leftEdge,
      top: topEdge,
      width,
      height,
    });
    const { data, info } = await cell
      .clone()
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let top = height,
      bottom = 0;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        if (data[(y * width + x) * 4 + 3] >= 128) {
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
    if (col === 0) scale = 46 / (bottom - top + 1);
    // Lower central pixels are shoes; exclude the pickaxe head on the right.
    let footSum = 0,
      footWeight = 0;
    for (let y = bottom - 7; y <= bottom; y++)
      for (let x = Math.floor(width * 0.2); x < width * 0.65; x++) {
        const a = data[(y * info.width + x) * 4 + 3];
        if (a >= 128) {
          footSum += x * a;
          footWeight += a;
        }
      }
    if (!footWeight) throw Error(`Missing contact pixels: ${gender}/${col}`);
    const resizedWidth = Math.round(width * scale),
      resizedHeight = Math.round(height * scale);
    const anchorX = footSum / footWeight,
      anchorY = bottom;
    const left = Math.round(32 - (anchorX * resizedWidth) / width),
      topOffset = Math.round(58 - (anchorY * resizedHeight) / height);

    const file = `disciple-v4/${gender}/mine_front/mine_front_0${col + 1}.png`;
    await mkdir(path.dirname(`public/assets/${file}`), { recursive: true });
    const png = await cell
      .resize(resizedWidth, resizedHeight, { kernel: 'lanczos3' })
      .png()
      .toBuffer();
    const pixels = await sharp(png).ensureAlpha().raw().toBuffer();
    let x0 = resizedWidth,
      y0 = resizedHeight,
      x1 = 0,
      y1 = 0;
    for (let y = 0; y < resizedHeight; y++)
      for (let x = 0; x < resizedWidth; x++)
        if (pixels[(y * resizedWidth + x) * 4 + 3] >= 8) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
    if (
      left + x0 < 0 ||
      topOffset + y0 < 0 ||
      left + x1 >= 64 ||
      topOffset + y1 >= 64
    )
      throw Error(
        `Visible pixels outside frame: ${gender}/${col}: ${JSON.stringify({ left, topOffset, x0, x1, y0, y1, anchorX, anchorY, scale })}`,
      );
    const trimmed = await sharp(png)
      .extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 })
      .png()
      .toBuffer();
    await sharp({
      create: {
        width: 64,
        height: 64,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([{ input: trimmed, left: left + x0, top: topOffset + y0 }])
      .png()
      .toFile(`public/assets/${file}`);
    if (!files.includes(file)) files.push(file);
    measurements.push({
      file,
      sourceCell: [leftEdge, topEdge, width, height],
      scale,
      sourceFoot: [anchorX, anchorY],
      placement: [left, topOffset],
      targetFoot: [32, 58],
    });
  }
}
await writeFile(
  'src/render/v4-action-files.json',
  JSON.stringify(files.sort(), null, 2) + '\n',
);
await writeFile(
  'public/assets/disciple-v4/mining-calibration.json',
  JSON.stringify(measurements, null, 2) + '\n',
);
console.log(measurements);
