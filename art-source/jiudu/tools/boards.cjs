// Proof sheets assembled only from rendered checks or existing atlas rectangles.
const path = require('node:path');
const sharp = require('sharp');
process.chdir(path.resolve(__dirname, '..'));
const { maps, clips, items } = require('./catalog.cjs').catalog();
async function grid(name, list, columns, w, h, tile) {
  const cells = [];
  for (const [i, a] of list.entries()) {
    const image = await tile(a);
    const { data, info } = await image
      .png()
      .toBuffer({ resolveWithObject: true });
    cells.push({
      input: data,
      left: (i % columns) * w + Math.floor((w - info.width) / 2),
      top: Math.floor(i / columns) * h + Math.floor((h - info.height) / 2),
    });
  }
  await sharp({
    create: {
      width: columns * w,
      height: Math.ceil(list.length / columns) * h,
      channels: 3,
      background: '#1b2b31',
    },
  })
    .composite(cells)
    .jpeg({ quality: 93, chromaSubsampling: '4:4:4' })
    .toFile('output/' + name + '.jpg');
}
async function run() {
  await grid('locations', maps, 2, 672, 380, (a) =>
    sharp('output/qa/map-' + a.id + '.jpg').resize(668, 376),
  );
  const actors = clips.filter((a) => a.file.startsWith('library/actors/'));
  await grid('characters', actors, 2, 786, 140, (a) => {
    const layer = sharp(a.file).extract({
      left: a.x,
      top: a.y,
      width: a.w * a.count,
      height: a.h,
    });
    return layer.resize(780, 134, {
      fit: 'contain',
      background: '#1b2b31',
      kernel: 'nearest',
    });
  });
  await grid('cast', actors, 8, 209, 192, (a) =>
    sharp(a.file)
      .extract({ left: a.x + 2 * a.w, top: a.y, width: a.w, height: a.h })
      .resize(205, 185, { fit: 'inside', kernel: 'nearest' }),
  );
  await grid('props', items, 11, 148, 131, (a) =>
    sharp(a.file)
      .extract({ left: a.x, top: a.y, width: a.w, height: a.h })
      .resize(140, 120, { fit: 'inside' }),
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
