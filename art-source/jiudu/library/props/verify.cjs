// 独立验收。需要 Node.js 与可解析的 sharp。只读图集和索引。
const sharp = require('sharp');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { items } = require('./index.json');
const resolve = (file) => path.join(__dirname, file);
const ids = new Set(items.map((i) => i.id));

async function verify() {
  assert(items.length, '空索引');
  assert.equal(ids.size, items.length, '重复 id');
  const report = {};
  for (const file of new Set(items.map((i) => i.file))) {
    assert(
      fs
        .readFileSync(
          resolve('prompts/' + path.parse(file).name + '.txt'),
          'utf8',
        )
        .trim(),
      file + ' 缺少提示词',
    );
    const atlas = fs.readFileSync(resolve(file));
    const {
      data,
      info: { width, height, channels },
    } = await sharp(atlas).raw().toBuffer({ resolveWithObject: true });
    assert.equal(channels, 4, file);
    const inUse = new Uint8Array(width * height);
    const entries = items.filter((i) => i.file === file);
    const solid = [];
    for (const {
      id,
      x,
      y,
      w,
      h,
      anchor,
      surface,
      placement,
      display,
      mount,
      replaces,
    } of entries) {
      const tile = surface === '地表';
      assert(
        id &&
          surface &&
          placement &&
          display?.length === 2 &&
          display.every((v) => Number.isInteger(v) && v > 0),
        id,
      );
      assert(
        [x, y, w, h].every(Number.isInteger) &&
          x >= 0 &&
          y >= 0 &&
          w > 0 &&
          h > 0 &&
          x + w <= width &&
          y + h <= height,
        id,
      );
      for (const point of [anchor, mount].filter(Boolean)) {
        const [ax, ay] = point;
        assert(ax >= 0 && ay >= 0 && ax <= w && ay <= h, id);
      }
      if (replaces) assert(ids.has(replaces), id);
      const edge = tile ? 0 : 4;
      assert.deepEqual(anchor, [Math.round(w / 2), h - edge], id);
      let visible = 0,
        bottom = -1;
      for (let row = 0; row < h; row++) {
        for (let col = 0; col < w; col++) {
          const i = (y + row) * width + x + col;
          if (inUse[i]) assert.fail(id + ' 取样框重叠');
          inUse[i] = 1;
          const a = data[i * 4 + 3];
          if (tile && a !== 255) assert.fail(id + ' 地表有透明缺口');
          if (
            a &&
            (col < edge || row < edge || col >= w - edge || row >= h - edge)
          )
            assert.fail(id + ' 透明边距不足');
          if (a) {
            if (a !== 255) assert.fail(id + ' 含半透明像素');
            visible++;
            bottom = row;
          }
        }
      }
      assert(visible > 100 && bottom + 1 === anchor[1], id);
      solid.push(visible);
    }
    for (let i = 0; i < inUse.length; i++) {
      if (!inUse[i] && data[4 * i + 3]) assert.fail(file + ' 取样框外残留');
    }
    report[file] = {
      size: [width, height],
      items: entries.length,
      minVisiblePixels: Math.min(...solid),
      sha256: createHash('sha256').update(atlas).digest('hex'),
    };
  }
  console.log(
    JSON.stringify(
      {
        checked: items.length,
        sprites: items.filter((i) => i.surface !== '地表').length,
        tiles: items.filter((i) => i.surface === '地表').length,
        spriteTransparentBorder: 4,
        report,
      },
      null,
      2,
    ),
  );
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
