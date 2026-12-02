// Probe actual canvas clipping in painting pixels at both sides of the same
// structure. Opaque stand-ins make one-pixel gaps measurable at every animation frame.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const entry = new URL(
  'sect-cliff/',
  process.argv[2] || 'http://127.0.0.1:5173/',
);
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: 'chrome' }),
});
try {
  const page = await browser.newPage();
  await page.goto(entry.href);
  const results = await page.evaluate(async () => {
    const { loadMountain } = await import('./mountain.js');
    const { clipSceneActors } = await import('./foreground.js');
    const { createSceneLife } = await import('./life.js');
    const { loadActorAtlas } = await import('./actors.js');
    const clip = clipSceneActors((await loadMountain()).outside, 540 / 960);
    const canvas = document.createElement('canvas');
    canvas.width = 1920;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.scale(2, 2);
    function draw(x, y, color) {
      const height = 28;
      ctx.save();
      clip(ctx, x, y, height, 960);
      ctx.fillStyle = color;
      ctx.fillRect(x - 6, y - height, 12, height + 1);
      ctx.restore();
    }
    function rgba(x, y) {
      return [
        ...ctx.getImageData(Math.floor(x * 2), Math.floor(y * 2), 1, 1).data,
      ];
    }
    const results = [];
    for (const [name, x, y, px, py, expected] of [
      ['东桥近柱后', 632, 340, 632.1, 332.4, 0],
      ['东桥近柱前', 632, 346.5, 632.1, 332.4, 255],
      ['东桥两柱之间', 636, 341, 636.1, 330.1, 255],
      ['北崖廊柱后', 501.8, 128, 502.2, 123.3, 0],
      ['北崖廊柱前', 501.8, 132.8, 502.2, 123.3, 255],
      ['北崖斜廊檐后', 602, 98, 602, 81, 0],
      ['北崖斜廊檐前', 602, 106, 602, 81, 255],
      ['丹枫近栏后', 408, 346.2, 408.1, 344.6, 0],
      ['丹枫近栏前', 408, 351, 408.1, 344.6, 255],
      ['主殿西廊柱后', 516.1, 189, 516, 184.6, 0],
      ['主殿西廊柱前', 516.1, 194, 516, 184.6, 255],
      ['红枫树干后', 426.5, 327, 426.3, 320.6, 0],
      ['红枫树干前', 426.5, 332, 426.3, 320.6, 255],
      ['红枫枝杈空隙', 421, 310.2, 421.1, 302.1, 255],
    ]) {
      ctx.clearRect(0, 0, 960, 540);
      draw(x, y, 'red');
      results.push([name, rgba(px, py)[3], expected]);
    }
    draw(632, 340, 'red');
    draw(632, 346.5, 'blue');
    results.push(['东桥柱前后两人重叠', rgba(632.1, 332.4), [0, 0, 255, 255]]);

    const atlas = loadActorAtlas();
    await atlas.decode();
    const drawLife = createSceneLife(atlas);
    for (const foreground of [false, true]) {
      let actorsClipped = 0;
      drawLife(
        ctx,
        'outside',
        { x: 0, y: 0 },
        0.96,
        960,
        540,
        8,
        false,
        325,
        foreground,
        (...args) => {
          actorsClipped++;
          clip(...args);
        },
      );
      results.push([
        foreground ? '玩家前方的弟子' : '玩家后方的弟子',
        actorsClipped > 0,
        true,
      ]);
    }
    return results;
  });
  for (const [name, actual, expected] of results) {
    assert.deepEqual(actual, expected, name);
    console.log('通过', name);
  }
} finally {
  await browser.close();
}
