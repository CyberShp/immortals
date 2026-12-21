// Cuts are made on the same frame in both recordings. No interpolation.
const fs = require('node:fs'),
  path = require('node:path'),
  { execFileSync } = require('node:child_process');
const { chromium } = require('playwright-core');
const root = path.resolve(process.argv[2]),
  work = root + '/clips-edit',
  out = root + '/实机对照';
for (const d of [work, out]) fs.mkdirSync(d, { recursive: true });
const ff = (...args) =>
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], {
    stdio: 'inherit',
  });
const walks = [
  ['up', '上门阶'],
  ['through', '穿堂出后门'],
  ['descent', '下山阶'],
  ['indoors', '穿堂回前院'],
  ['stone', '过石拱桥'],
  ['rope', '村南吊桥往返'],
];
const story = [
  ['porter', '脚夫指路', 394, 274],
  ['story01', '灶前揉面', 623, 272],
  ['story02', '收面扎线', 472, 211],
  ['story03', '递上细面', 623, 272],
  ['story04', '吃面喝汤', 192, 278],
  ['story05', '背上包袱，拜别阿婆', 623, 272],
  ['passby', '吊桥让路', 791, 284],
];
async function label(page, width, title, name) {
  await page.setViewportSize({ width, height: 80 });
  await page.setContent(
    '<style>*{box-sizing:border-box;margin:0}body{display:flex;background:#191e20;color:#ffefda;font:600 32px "PingFang SC"}section{padding:0 36px;flex:1;display:flex;align-items:center;height:80px;border-bottom:3px solid #cf995f}section+section{border-left:2px solid #4d4b44;border-bottom-color:#79b7ad}i{color:#d7be98;font:23px "PingFang SC";margin-left:auto}b{font:24px Menlo;margin-right:22px;color:#e9b477}section+section b{color:#98d5c4}</style>' +
      ['Godot 4.6.3', 'Three.js r180']
        .map(
          (label, i) =>
            '<section><b>0' +
            (i + 1) +
            '</b>' +
            label +
            '<i>' +
            title +
            '</i></section>',
        )
        .join(''),
  );
  await page.screenshot({ path: work + '/' + name + '.png' });
}
async function run() {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const p = await b.newPage();
    for (const [tag, names] of [
      ['动作', story],
      ['行走', walks],
    ])
      for (const [id, title] of names)
        await label(
          p,
          tag === '行走' ? 2560 : 2160,
          ('rope passby'.includes(id) ? 'B  ·  ' : 'D  ·  ') + title,
          id,
        );
  } finally {
    await b.close();
  }
  for (const [tag, names] of [
    ['动作', story],
    ['行走', walks],
  ]) {
    const pieces = [],
      width = tag === '行走' ? 1280 : 1080,
      h = tag === '行走' ? 720 : 606;
    let n = 0;
    for (const [id, title, x, y] of names) {
      const dirs = ['godot', 'three'].map(
        (key) =>
          root +
          '/' +
          key +
          (['porter', 'passby'].includes(id) ? '-extra' : ''),
      );
      const [a, b] = dirs.map(
        (d) => JSON.parse(fs.readFileSync(d + '/trace.json')).video[id],
      );
      if (!a || a !== b) throw Error('片段长度不一致 ' + id);
      const filter =
        (x == null ? '' : 'crop=720:404:' + x + ':' + y + ',') +
        'scale=' +
        width +
        ':' +
        h +
        ':flags=lanczos,setsar=1';
      ff(
        ...dirs.flatMap((d) => [
          '-framerate',
          '30',
          '-i',
          d + '/clips/' + id + '-%04d.jpg',
        ]),
        '-i',
        work + '/' + id + '.png',
        '-filter_complex',
        '[0:v]' +
          filter +
          '[l];[1:v]' +
          filter +
          '[r];[l][r]hstack=inputs=2,pad=' +
          2 * width +
          ':' +
          (h + 80) +
          ':0:80[b];[b][2:v]overlay=0:0,format=yuv420p[v]',
        '-map',
        '[v]',
        '-frames:v',
        String(a),
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '15',
        '-an',
        work + '/' + id + '.mp4',
      );
      pieces.push("file '" + id + ".mp4'");
      n += a;
      console.log(id, title, a);
    }
    const playlist = work + '/' + tag + '.txt';
    fs.writeFileSync(playlist, pieces.join('\n'));
    ff(
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      playlist,
      '-c',
      'copy',
      '-movflags',
      '+faststart',
      out + '/' + tag + '对照.mp4',
    );
    console.log(tag, n, n / 30);
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
