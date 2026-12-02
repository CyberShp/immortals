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
    const { drawActorSprite, loadActorAtlas, roofShade } =
      await import('./actors.js');
    const clip = clipSceneActors((await loadMountain()).outside, 540 / 960);
    const canvas = document.createElement('canvas');
    canvas.width = 1920;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.scale(2, 2);
    function draw(x, y, color, elevatedProp = false) {
      const height = 28;
      ctx.save();
      clip(ctx, x, y, height, 960, elevatedProp);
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
    for (const [name, x, y, px, py, expected, elevatedProp] of [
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
      ['西侧宽叶畦后掩住脚', 324, 217.8, 324.2, 216.5, 0],
      ['西侧宽叶畦前显出全身', 324, 228.7, 324.2, 216.5, 255],
      ['宽叶与相邻嫩梢间的空隙', 328.3, 218, 328.7, 215.8, 255],
      ['前排黄花轻遮衣摆', 336, 226.6, 336.2, 226.1, 0],
      ['黄花畦前石径显出衣摆', 336, 242.6, 336.2, 226.1, 255],
      ['扬起的药锄在前排花叶上', 336, 226.6, 336.2, 226.1, 255, true],
      ['东侧畦缘遮脚', 400, 227, 400.2, 226.5, 0],
      ['食案后上身经过桌面', 475, 316, 475.2, 313.3, 0],
      ['食案前上身越过桌面', 475, 321, 475.2, 313.3, 255],
      ['食案下两脚之间可见', 472.5, 319.2, 472.5, 317.4, 255],
      ['茶碟平放在东侧食案', 523, 319.7, 523, 315.2, 255, true],
      ['举着器物仍在近柱后', 632, 340, 632.1, 332.4, 0, true],
    ]) {
      ctx.clearRect(0, 0, 960, 540);
      draw(x, y, 'red', elevatedProp);
      results.push([name, rgba(px, py)[3], expected]);
    }
    draw(632, 340, 'red');
    draw(632, 346.5, 'blue');
    results.push(['东桥柱前后两人重叠', rgba(632.1, 332.4), [0, 0, 255, 255]]);

    const atlas = loadActorAtlas();
    await atlas.decode();
    // Measure the same robe and the actual projected silhouette along the
    // covered floor. Open sky above the roof and adjacent terraces stay bright.
    const lightCanvas = document.createElement('canvas');
    lightCanvas.width = lightCanvas.height = 96;
    const lightContext = lightCanvas.getContext('2d', {
      willReadFrequently: true,
    });
    const drawImage = lightContext.drawImage.bind(lightContext);
    let projected = null;
    lightContext.drawImage = (source, ...args) => {
      if (
        !projected &&
        source !== atlas &&
        source.width === atlas.naturalWidth
      ) {
        projected = {
          length: -lightContext.getTransform().c,
          alpha: lightContext.globalAlpha,
        };
      }
      drawImage(source, ...args);
    };
    function measureLamp(x, y, left = false) {
      const cover = roofShade('outside', x, y, 960);
      projected = null;
      lightContext.clearRect(0, 0, 96, 96);
      lightContext.save();
      lightContext.translate(48, 68);
      drawActorSprite(
        lightContext,
        atlas,
        0,
        0,
        48,
        left,
        'outside',
        false,
        cover,
      );
      lightContext.restore();
      const rgb = lightContext.getImageData(48, 42, 1, 1).data;
      return { ...projected, cover, brightness: rgb[0] + rgb[1] + rgb[2] };
    }
    for (const [name, entrance, inside] of [
      ['北崖廊', [375.5, 129], [391, 129]],
      ['入竹廊桥', [583.5, 336.5], [646, 338.8]],
    ]) {
      const open = measureLamp(355, 129);
      const edge = measureLamp(...entrance);
      const shade = measureLamp(...inside);
      const turned = measureLamp(...inside, true);
      results.push([
        name + '入口逐渐收短、变淡投影',
        open.length > edge.length &&
          edge.length > shade.length &&
          open.alpha > edge.alpha &&
          edge.alpha > shade.alpha,
        true,
      ]);
      results.push([
        name + '袍色入廊渐暗',
        open.brightness > edge.brightness && edge.brightness > shade.brightness,
        true,
      ]);
      results.push([name + '转身后太阳方向固定', turned.length, shade.length]);
    }
    results.push([
      '北廊上方露台与桥南露地保持日照',
      [
        roofShade('outside', 421, 102, 960),
        roofShade('outside', 646, 350, 960),
      ],
      [0, 0],
    ]);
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
