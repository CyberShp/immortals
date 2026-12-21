const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const sharp = require('sharp');
const base = path.resolve(process.argv[2]),
  out = path.join(base, '实机对照');
const labels =
  '面铺清晨 水车 门阶下 上台阶 前院 揉面 亮面团 进堂屋 穿过后门 晒面架 抬手 取面 扎面 收好 上山 听泉 下山阶 东巷 回铺前 交面 堂屋中央 入座 吃面 喝汤 看碗底 空碗 桌后 出后门 从后门进 出前门 背包袱 收盘缠 辞行 石桥 枫下 水车旁 上吊桥 桥中 过桥 桥头 折返 回村 村口 脚夫指路 舆图 右桌吃面 右桌空碗 行囊 桥上让路'.split(
    ' ',
  );
const shots = [];
function trace(dir) {
  const t = JSON.parse(fs.readFileSync(path.join(base, dir, 'trace.json')));
  assert.equal(t.errors.length, 0);
  return t;
}
async function diff(id, suffix) {
  const [a, b] = await Promise.all(
    ['godot', 'three'].map(async (k) => {
      const { data, info } = await sharp(
        path.join(base, k + suffix, id + '.png'),
      )
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      assert.deepEqual(
        [info.width, info.height, info.channels],
        [1672, 941, 3],
      );
      return data;
    }),
  );
  let equal = 0,
    sum = 0,
    large = 0;
  for (let i = 0; i < a.length; i += 3) {
    const r = Math.abs(a[i] - b[i]),
      g = Math.abs(a[i + 1] - b[i + 1]),
      z = Math.abs(a[i + 2] - b[i + 2]);
    if (!r && !g && !z) equal++;
    if (Math.max(r, g, z) > 10) large++;
    sum += r + g + z;
  }
  return {
    rgbMAE: sum / a.length,
    exactPercent: (300 * equal) / a.length,
    above10: large,
  };
}
async function run() {
  fs.mkdirSync(out, { recursive: true });
  for (const suffix of ['', '-extra']) {
    const g = trace('godot' + suffix),
      t = trace('three' + suffix);
    assert.equal(t.samples.length, g.samples.length);
    assert.deepEqual(t.video, g.video);
    for (const [i, a] of g.samples.entries()) {
      const b = t.samples[i];
      for (const k of [
        'id',
        'task',
        'place',
        'ground',
        'camera',
        'frame',
        'cue',
        'walk',
        'speaker',
      ])
        assert.deepEqual(a[k], b[k], a.id + ' ' + k);
      const delta = Math.hypot(...a.p.map((x, k) => b.p[k] - x));
      assert.ok(
        delta < 0.01 && Math.abs(a.bridge - b.bridge) < 1e-6,
        a.id + ' position',
      );
      const [clean, ui] = await Promise.all([
        diff(a.id, suffix),
        diff(a.id + '-hud', suffix),
      ]);
      shots.push({
        id: a.id,
        txt: labels[shots.length],
        suffix,
        frame: a.frame,
        place: a.ground,
        c: a.camera,
        b: a.place === 'bridge' ? a.bridge : null,
        delta,
        action: a.cue,
        godot: a,
        three: b,
        clean,
        ui,
        hud: !['map', 'bag', 'pass'].includes(a.id),
      });
      console.log(
        a.id,
        a.frame,
        clean.exactPercent.toFixed(3),
        clean.rgbMAE.toFixed(4),
        clean.above10,
      );
    }
  }
  assert.equal(shots.length, labels.length);
  const stats = {};
  for (const [style, list] of [
    ['D', shots.slice(0, 43).filter((s) => s.b === null)],
    ['B', shots.slice(0, 43).filter((s) => s.b !== null)],
  ]) {
    stats[style] = {
      count: list.length,
      meanAbsoluteChannelError:
        list.reduce((sum, s) => sum + s.clean.rgbMAE, 0) / list.length,
      exactRGBPercent:
        list.reduce((sum, s) => sum + s.clean.exactPercent, 0) / list.length,
    };
  }
  console.log(stats);
  fs.writeFileSync(
    out + '/机位记录.json',
    JSON.stringify({ resolution: [1672, 941], hz: 30, stats, shots }, null, 2),
  );
  fs.writeFileSync(
    out + '/山村面铺同机位.html',
    fs
      .readFileSync(__dirname + '/report.html', 'utf8')
      .replace('/*SHOTS*/', JSON.stringify(shots)),
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
