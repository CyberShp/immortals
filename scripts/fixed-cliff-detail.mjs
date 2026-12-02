// Exercise the painted herb beds and the player's existing inspection command
// through the game's public entry, including on a phone without detail tiles.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: 'chrome' }),
});

async function visitGarden(page) {
  await page.goto(url);
  const frame = await (
    await page.locator('#sect-cliff-frame').elementHandle()
  ).contentFrame();
  await frame.locator('#stage[data-ready=true]').waitFor();
  await frame.locator('#goals').click();
  await frame.locator('[data-go="herbs"]').click();
  await frame
    .locator('#stage[data-near="herbs"][data-walking=false]')
    .waitFor({ timeout: 35000 });
  return frame;
}

try {
  const desktop = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 2,
  });
  const errors = [];
  desktop.on('pageerror', (error) => errors.push(error.message));
  await desktop.addInitScript(() => {
    // Observe the actual detailed paint and atlas cells reaching the game canvas.
    const detail = new Map(),
      frames = new Set(),
      p = CanvasRenderingContext2D.prototype;
    let player = false,
      lastRow = null;
    const stroke = p.stroke,
      draw = p.drawImage;
    p.stroke = function (...args) {
      if (this.canvas.id === 'world' && this.strokeStyle === '#e8d69f')
        player = true;
      return stroke.apply(this, args);
    };
    p.drawImage = function (image, ...args) {
      if (this.canvas.id === 'world' && image.src) {
        const src = new URL(image.src).pathname;
        if (src.includes('/assets/detail/'))
          detail.set(src.split('/').pop(), [
            image.naturalWidth,
            image.naturalHeight,
          ]);
        if (
          player &&
          src.endsWith('/life/disciples.webp') &&
          args.length === 8
        ) {
          player = false;
          lastRow = args[1] / 64;
          if (lastRow === 6) frames.add(args[0] / 64);
        }
      }
      return draw.call(this, image, ...args);
    };
    window.drawnGarden = () => ({
      sizes: Object.fromEntries(detail),
      frames: [...frames],
      row: lastRow,
    });
    window.inspections = [];
    addEventListener('message', (e) => {
      if (e.data?.type === 'sect-cliff:interact')
        window.inspections.push(e.data.placeId);
    });
  });
  const frame = await visitGarden(desktop);
  await frame.waitForFunction(() => window.drawnGarden().sizes['herbs.webp']);
  const { sizes } = await frame.evaluate(() => window.drawnGarden());
  assert.deepEqual(sizes['outside-nw.webp'], [1920, 1080]);
  assert.deepEqual(sizes['herbs.webp'], [1512, 840]);
  await frame.locator('#world').focus();
  await desktop.keyboard.press('e');
  await frame.waitForFunction(() => window.drawnGarden().frames.length >= 3);
  await desktop.waitForFunction(() => window.inspections.includes('herbs'));
  await desktop.keyboard.down('a');
  try {
    await frame.waitForFunction(() =>
      [1, 2].includes(window.drawnGarden().row),
    );
  } finally {
    await desktop.keyboard.up('a');
  }
  assert.deepEqual(errors, []);
  console.log(
    '通过 高分屏绘制药圃专图、玩家按 E 俯身触株、行走打断、原有玩法消息',
  );
  await desktop.close();

  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  let unavailable = 0;
  await phone.route('**/assets/detail/**', async (route) => {
    ++unavailable;
    await route.abort();
  });
  const mobile = await visitGarden(phone);
  assert.ok(unavailable);
  await mobile.locator('#action').tap();
  const state = await mobile.evaluate(() => window.sectCliff.getState());
  assert.equal(state.ready, true);
  assert.equal(state.nearPlace?.id, 'herbs');
  console.log('通过 手机高清块未下载时，底图仍可操作、寻路到田埂并查看药株');
} finally {
  await browser.close();
}
