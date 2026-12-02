// Run against the development server or a released game. Coordinates below are
// foot positions on the 960 × 540 reference painting, independent of viewport zoom.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const entry = new URL(process.argv[2] || 'http://127.0.0.1:5173/');
const scene = new URL('sect-cliff/', entry);
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: 'chrome' }),
});
const page = await browser.newPage({
  viewport: { width: 960, height: 540 },
  reducedMotion: 'reduce',
});
const failures = [];

async function check(name, run) {
  try {
    await run();
    console.log('通过', name);
  } catch (e) {
    failures.push(name);
    console.error('失败', name, e.message);
  }
}

try {
  // A blank test page owns input and the clock. The scene, artwork, keyboard,
  // pointer handlers and collision solver are the same modules shipped by the game.
  const target = new URL('__road-test', scene).href;
  await page.route(target, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<body style="margin:0"><canvas tabindex="0" style="width:100vw;height:100vh;display:block"></canvas></body>',
    }),
  );
  await page.goto(target);
  await page.evaluate(async () => {
    const { loadMountain, artwork } = await import('./mountain.js');
    const { startGame } = await import('./engine.js');
    let callback,
      time = performance.now();
    window.requestAnimationFrame = (fn) => {
      callback = fn;
      return 1;
    };
    window.advanceRoadFrames = (frames) => {
      for (let i = 0; i < frames; i++) callback((time += 1000 / 30));
    };
    window.roadGame = startGame(
      document.querySelector('canvas'),
      await loadMountain(),
      artwork,
    );
  });
  const tick = (n) => page.evaluate((n) => window.advanceRoadFrames(n), n);
  const at = () =>
    page.evaluate(() => {
      const [x, y] = window.roadGame.getState().position;
      return [x * 0.96, y * 0.54];
    });
  async function spawn(id) {
    assert.ok(
      await page.evaluate((id) => window.roadGame.open('outside', id), id),
    );
    await page.locator('canvas').focus();
  }
  async function clickGround([x, y]) {
    await page.evaluate(() => window.roadGame.overview(true));
    await tick(45);
    const p = await page.evaluate(
      ([x, y]) => window.roadGame.worldToScreen(x / 0.96, y / 0.54),
      [x, y],
    );
    await page.mouse.click(p.x, p.y);
    await tick(200);
  }
  async function keys(key, frames) {
    await page.keyboard.down(key);
    try {
      await tick(frames);
    } finally {
      await page.keyboard.up(key);
    }
  }
  function near(actual, target, label) {
    assert.ok(
      Math.hypot(actual[0] - target[0], actual[1] - target[1]) < 2.3,
      label +
        ' ' +
        actual.map((n) => n.toFixed(1)).join(',') +
        ' → ' +
        target.join(','),
    );
  }
  await check('山门出生点连续转向上阶', async () => {
    await spawn();
    await tick(2);
    await keys('a', 9);
    await keys('w', 10);
    near(await at(), [408.4, 481.8], '同一段按键序列');
    await keys('d', 15);
    near(await at(), [447.7, 481.8], '石阶侧转');
  });
  // One axis at a time: a click-only arrival would hide a gap across two adjoining surfaces.
  for (const [name, anchor, start, key, frames, end] of [
    ['山门西半石阶向前转弯', 'gate', [407, 501], 'w', 8, [407, 480]],
    ['山门东半石阶向前转弯', 'gate', [458, 501], 'w', 8, [458, 480]],
    ['丹枫前庭从两张食案之间向北走', 'hall', [490, 332], 'w', 6, [490, 316.3]],
    ['竹院西墙外阶梯上行', 'dorm-entry', [780, 343], 'w', 3, [780, 335.1]],
    ['晨课坪横向穿过铺砖接缝', 'morning', [550, 228], 'd', 14, [586.7, 228]],
  ]) {
    await check(name, async () => {
      await spawn(anchor);
      await clickGround(start);
      near(await at(), start, '点击起点');
      await keys(key, frames);
      near(await at(), end, '按键终点');
      await spawn(anchor);
      await clickGround(end);
      near(await at(), end, '点击同一终点');
    });
  }
  for (const [label, anchor, forbidden] of [
    ['膳堂瓦顶', 'hall', [504, 284]],
    ['北崖长廊顶', 'north-gallery', [449, 114]],
    ['东竹院门楼顶', 'dorm-entry', [855, 322]],
  ]) {
    await check(label + '拒绝点地穿越', async () => {
      await spawn(anchor);
      const before = await at();
      await clickGround(forbidden);
      near(await at(), before, '角色应留在原地');
    });
  }
  await check('北崖下廊不能直接爬上屋顶', async () => {
    await spawn('north-gallery');
    const before = await at();
    await keys('w', 25);
    const after = await at();
    assert.ok(after[1] > before[1] - 7, '北边院落须经西阶，不能从廊顶穿过');
  });
  for (const [outside, room, inside] of [
    ['hall-south', 'hall', 'hallSouth'],
    ['hall-east', 'hall', 'hallEast'],
    ['spring-entry', 'spring', 'to-west'],
    ['dorm-entry', 'dorm', 'bambooExit'],
  ]) {
    await check(outside + ' 正反门槛', async () => {
      await spawn(outside);
      const start = await at();
      await page.keyboard.press('e');
      await page.waitForFunction(
        ([room, id]) => {
          const s = window.roadGame.getState();
          return s.sceneId === room && s.nearPlace?.id === id;
        },
        [room, inside],
        { polling: 20, timeout: 4500 },
      );
      await page.keyboard.press('e');
      await page.waitForFunction(
        (id) => {
          const s = window.roadGame.getState();
          return s.sceneId === 'outside' && s.nearPlace?.id === id;
        },
        outside,
        { polling: 20, timeout: 4500 },
      );
      near(await at(), start, '出门');
    });
  }
  assert.equal(failures.length, 0, failures.join('、'));
} finally {
  await browser.close();
}
