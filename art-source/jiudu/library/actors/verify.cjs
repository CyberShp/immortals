// Run from any directory. Uses the same sharp dependency as atlas packing.
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const sharp = require(process.env.SHARP_MODULE || 'sharp');
const { clips } = require('./index.json');
const seen = new Set();
const sheets = new Map();
const roles = new Set();
const results = [];

async function validate(clip) {
  const {
    file,
    id,
    x,
    y,
    w,
    h,
    count,
    fps,
    anchor: [u, v],
    role,
  } = clip;
  assert.ok(!seen.has(id) && id.startsWith(role + '.'), id);
  assert.match(file, /^[a-z0-9-]+\.webp$/);
  seen.add(id);
  roles.add(role);
  if (!sheets.has(file))
    sheets.set(
      file,
      await sharp(path.join(__dirname, file))
        .raw()
        .toBuffer({ resolveWithObject: true }),
    );
  const { info, data } = sheets.get(file);
  assert.equal(info.channels, 4, file);
  assert.ok(
    [w, h, count, fps, u, v].every((k) => Number.isInteger(k) && k > 0) &&
      count >= 3 &&
      u < w &&
      v < h,
    id,
  );
  assert.ok(
    x >= 0 && y >= 0 && x + count * w <= info.width && y + h <= info.height,
    id,
  );
  const hashes = new Set();
  for (let i = 0; i < count; i++) {
    let left = w,
      right = 0,
      top = h,
      bottom = 0,
      foot = false,
      total = 0;
    const frame = crypto.createHash('sha256');
    for (let j = 0; j < h; j++) {
      const off = ((y + j) * info.width + x + i * w) * 4;
      frame.update(data.subarray(off, off + w * 4));
      for (let k = 0; k < w; k++) {
        const a = data[off + 4 * k + 3];
        if (!a) continue;
        assert.equal(a, 255, id);
        left = Math.min(left, k);
        right = Math.max(right, k);
        top = Math.min(top, j);
        bottom = Math.max(bottom, j);
        total++;
        if (j >= v - 9 && j <= v && Math.abs(k - u) <= 32) foot = true;
      }
    }
    assert.ok(
      left > 1 && right < w - 2 && top > 1 && bottom < h - 2,
      id + ' frame touches border ' + i,
    );
    assert.ok(
      foot && bottom === v && total > 1000,
      id + ' unstable baseline ' + i + ' actual y=' + bottom,
    );
    hashes.add(frame.digest('hex'));
    results.push({ id, i, left, right, top, bottom, pixels: total });
  }
  assert.equal(hashes.size, count, id + ' duplicate drawing');
}
(async () => {
  assert.ok(clips.length, 'empty library');
  for (const clip of clips) await validate(clip);
  if (process.argv.includes('--frames')) console.table(results);
  console.log(
    roles.size +
      ' roles, ' +
      seen.size +
      ' clips, ' +
      results.length +
      ' frames, ' +
      sheets.size +
      ' sheets OK',
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
