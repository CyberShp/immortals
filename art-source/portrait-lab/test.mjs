import load from './load.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
process.chdir(import.meta.dirname);
(async () => {
  const { draw, preset, createCanvas } = await load();
  const c = createCanvas(360, 480),
    g = c.getContext('2d');
  let tests = 0,
    hashes = new Set(),
    low = 255;
  const failures = [];
  for (let person = 0; person < 2; person++)
    for (let face = 0; face < 4; face++)
      for (let robe = 0; robe < 6; robe++)
        for (let hair = 0; hair < 6; hair++) {
          const s = { person, stage: robe, face, robe, hair, bg: false };
          draw(c, s);
          const pixels = g.getImageData(0, 0, c.width, c.height).data;
          const alpha = (x, y) => pixels[(y * c.width + x) * 4 + 3];
          assert.equal(alpha(0, 0), 0);
          assert.equal(alpha(359, 0), 0);
          let min = 255,
            worst;
          for (let y = 162; y < 470; y++) {
            let d = y < 253 ? 48 : y < 338 ? 26 : 102;
            for (let x = 180 - d; x < 180 + d; x++)
              if (alpha(x, y) < min) {
                min = alpha(x, y);
                worst = [x, y];
              }
          }
          if (min < 245) failures.push({ ...s, min, worst });
          low = Math.min(low, min);
          hashes.add(crypto.createHash('sha256').update(pixels).digest('hex'));
          tests++;
        }
  for (let p = 0; p < 2; p++)
    for (let i = 0; i < 6; i++) {
      const s = preset(p, i);
      assert.equal(s.face, [0, 1, 1, 2, 1, 3][i]);
      draw(c, s);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      assert.equal(d[3], 255);
      assert.equal(d[d.length - 1], 255);
    }
  console.log({
    tests,
    distinct: hashes.size,
    lowestAlpha: low,
    exceptions: failures.length,
    examples: failures.slice(0, 4),
  });
  assert.equal(tests, 288);
  assert.equal(hashes.size, 288);
  assert.equal(failures.length, 0);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
