const { chromium } = require('playwright-core'),
  sharp = require('sharp'),
  fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve(process.argv[2]),
  dest = path.join(root, '实机对照');
const data = JSON.parse(fs.readFileSync(dest + '/机位记录.json'));
const ref = (name) => data.shots.find((s) => s.id === name);
async function assemble() {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 1928, height: 1280 } });
    const src = (d, s) =>
      'data:image/png;base64,' +
      fs
        .readFileSync(
          path.join(
            root,
            d + s.suffix,
            s.id + (s.id === 'start' ? '-hud' : '') + '.png',
          ),
        )
        .toString('base64');
    const shots = ['start', 'stairs', 'rear', 'eat', 'bridge'].map(ref);
    const pairs = shots
      .map(
        (s, i) =>
          '<div><b>0' +
          (i + 1) +
          '</b>' +
          ['面铺清晨', '走上门阶', '穿堂到屋后', '落座吃面', '村南吊桥'][i] +
          '<small>' +
          (s.b === null ? 'D　高清像素' : 'B　横向手绘') +
          '　　　' +
          s.frame +
          ' F</small></div><section><img src="' +
          src('godot', s) +
          '"><img src="' +
          src('three', s) +
          '"></section>',
      )
      .join('');
    await p.setContent(
      '<style>*{box-sizing:border-box;margin:0}body{background:#161b1e;color:#fff0da;font:500 30px "PingFang SC"}section,header{display:grid;grid-template-columns:1fr 1fr;gap:8px}p{font:600 37px "PingFang SC";padding:24px 28px;background:#222a2d;border-bottom:3px solid #d49e63}p+p{border-color:#94c9b7}p+p b{color:#94c9b7}img{display:block;width:960px}div{padding:12px 29px;letter-spacing:4px}small{float:right;font:23px "PingFang SC";color:#cfbca0;letter-spacing:1px;line-height:45px}b{font:24px Menlo;color:#eab97d;margin-right:26px}</style><header><p><b>01</b>Godot 4.6.3</p><p><b>02</b>Three.js r180</p></header>' +
        pairs,
    );
    await p.evaluate(() =>
      Promise.all([...document.images].map((i) => i.decode())),
    );
    await p.screenshot({
      path: dest + '/同机位对照.jpg',
      quality: 96,
      type: 'jpeg',
      fullPage: true,
    });
  } finally {
    await b.close();
  }
  const cells = [
    ['porter', 756, 539],
    ['take', 838, 434],
    ['give', 982, 501],
    ['eat', 518, 519],
    ['bow', 982, 501],
    ['pass', 1102, 508],
  ];
  const parts = await Promise.all(
    cells.map(async ([id, x, y], i) => {
      const file = root + '/three' + ref(id).suffix + '/' + id + '.png';
      const input = await sharp(file)
        .extract({ left: x - 192, top: y - 123, width: 384, height: 246 })
        .png()
        .toBuffer();
      return { input, left: 390 * (i % 3), top: 252 * Math.floor(i / 3) };
    }),
  );
  await sharp({
    create: { width: 1164, height: 498, channels: 3, background: '#171d1e' },
  })
    .composite(parts)
    .png()
    .toFile(dest + '/ThreeJS人物动作.png');
}
assemble().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
