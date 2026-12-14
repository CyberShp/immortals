import sharp from 'sharp';
import fs from 'node:fs';
process.chdir(import.meta.dirname);
fs.mkdirSync('assets', { recursive: true });
const rects = {};
async function extract(sheet, name, x, y, right, bottom) {
  const rect = { left: x, top: y, width: right - x, height: bottom - y };
  rects[name] = [x, y, right, bottom];
  let src = sharp('sources/' + sheet + '.png').extract(rect);
  if (sheet === 'scene') return src.png().toFile('assets/' + name + '.png');
  const { data, info } = await src
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  // Alpha cutoffs discard near-transparent noise in atlas gutters; preserve wisps.
  for (let i = 3; i < data.length; i += 4) {
    let a = data[i];
    data[i] = a <= 13 ? 0 : a >= 244 ? 255 : Math.round(((a - 13) * 255) / 231);
    if (
      name === 'p1_hair_3' &&
      ((i - 3) / 4) % info.width > 280 &&
      i < info.width * 4 * 19
    )
      data[i] = 0; // adjacent braid tip
    if (!data[i]) data[i - 1] = data[i - 2] = data[i - 3] = 0;
  }
  return sharp(data, { raw: info })
    .png()
    .toFile('assets/' + name + '.png');
}
async function run() {
  for (let i = 0; i < 6; i++) {
    let x = (i % 3) * 418,
      y = i < 3 ? 0 : 627;
    await extract('scene', 'bg_' + i, x + 2, y + 2, x + 416, y + 625);
  }
  for (let p = 0; p < 2; p++) {
    let k = 'p' + p + '_';
    for (let f = 0; f < 4; f++)
      await extract(
        'heads',
        k + 'face_' + f,
        443 * f,
        p * 444,
        f === 3 ? 1774 : (f + 1) * 443,
        p ? 887 : 444,
      );
    const hairRects = p
      ? [
          [0, 0, 416, 627],
          [428, 0, 844, 639],
          [850, 0, 1254, 642],
          [0, 628, 427, 1254],
          [432, 640, 839, 1254],
          [850, 644, 1254, 1254],
        ]
      : [
          [0, 0, 419, 627],
          [433, 0, 839, 630],
          [844, 0, 1254, 628],
          [0, 627, 430, 1254],
          [439, 639, 838, 1254],
          [841, 629, 1254, 1254],
        ];
    let robeRects = [
      [0, 0, 528, 463],
      [530, 0, 1051, 463],
      [1054, 0, 1585, 463],
      [0, 486, 542, 950],
      [543, 486, 1051, 950],
      [1054, 486, 1585, 950],
    ];
    for (let i = 0; i < 6; i++) {
      await extract(k + 'hair', k + 'hair_' + i, ...hairRects[i]);
      await extract(k + 'robe', k + 'robe_' + i, ...robeRects[i]);
    }
  }
  fs.writeFileSync('rects.json', JSON.stringify(rects, null, 1) + '\n');
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
