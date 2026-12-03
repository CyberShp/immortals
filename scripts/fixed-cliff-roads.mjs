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
  async function clickGround([x, y], trace = false) {
    await page.evaluate(() => window.roadGame.overview(true));
    await tick(45);
    const p = await page.evaluate(
      ([x, y]) => window.roadGame.worldToScreen(x / 0.96, y / 0.54),
      [x, y],
    );
    await page.mouse.click(p.x, p.y);
    if (!trace) return tick(200);
    return page.evaluate(() => {
      const samples = [];
      for (let i = 0; i < 200; i++) {
        window.advanceRoadFrames(1);
        const [x, y] = window.roadGame.getState().position;
        samples.push([x * 0.96, y * 0.54]);
      }
      return samples;
    });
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
  await check('山门折返石桥按住 W 能绕过桥弯登上枫坪', async () => {
    await spawn('gate');
    await clickGround([378, 387]);
    near(await at(), [378, 387], '桥弯起点');
    await keys('w', 60);
    const [x, y] = await at();
    assert.ok(x > 474 && y < 353, '上桥后应抵达枫坪 ' + [x, y]);
  });
  await check('听泉院东侧石阶从阶脚向上走', async () => {
    await spawn('wash');
    await clickGround([232, 319]);
    near(await at(), [232, 319], '东侧阶脚');
    await keys('w', 12);
    const [x, y] = await at();
    assert.ok(x >= 230 && y <= 293, '未走到上层平台 ' + [x, y]);
  });
  await check('晨课坪南沿可向下走再向左走到下山石阶', async () => {
    await spawn('morning');
    await clickGround([571, 232]);
    near(await at(), [571, 232], '剑纹南侧');
    await keys('s', 4);
    const south = await at();
    assert.ok(south[1] > 238, '南侧空地提前挡住 ' + south);
    await keys('a', 18);
    assert.ok((await at())[0] < 531, '沿南栏不能向西走 ' + (await at()));
    await keys('s', 4);
    assert.ok((await at())[1] > 245, '未下石阶 ' + (await at()));
  });
  for (const [key, start, goal] of [
    ['d', [583, 334.9], 686],
    ['a', [685, 344.5], 582],
  ]) {
    await check('入竹桥沿前栏连续走过整排柱座 ' + key, async () => {
      await spawn('east-bridge');
      await clickGround(start);
      near(await at(), start, '廊桥端点');
      await keys(key, 52);
      const [x, y] = await at();
      assert.ok(key === 'd' ? x >= goal : x <= goal, '被廊柱挡住 ' + [x, y]);
    });
  }
  await check('入竹桥从各柱脚旁边贴栏起步，左右均可通过', async () => {
    for (const [x, y] of [
      [599.6, 338.8],
      [615.9, 339.3],
      [632.4, 339.9],
      [648.7, 340.5],
      [664.7, 341.2],
    ]) {
      for (const [key, side] of [
        ['d', -1],
        ['a', 1],
      ]) {
        const start = [x + side * 4.5, y];
        await spawn('east-bridge');
        await clickGround(start);
        near(await at(), start, '柱旁起点');
        await keys(key, 6);
        assert.ok(((await at())[0] - x) * side < -3, '柱脚卡住 ' + x + key);
      }
    }
  });
  // One axis at a time: a click-only arrival would hide a gap across two adjoining surfaces.
  for (const [name, anchor, start, key, frames, end] of [
    ['山门西半石阶向前转弯', 'gate', [407, 501], 'w', 8, [407, 480]],
    ['山门东半石阶向前转弯', 'gate', [458, 501], 'w', 8, [458, 480]],
    ['丹枫前庭从两张食案之间向北走', 'hall', [490, 332], 'w', 6, [490, 316.3]],
    [
      '枫树北侧枝叶下沿石坪向东走',
      'maple-tree',
      [405, 311],
      'd',
      14,
      [441.7, 311],
    ],
    ['枫树西侧开阔地向南走', 'maple-tree', [384, 317], 's', 6, [384, 332.7]],
    [
      '枫树东侧从树池和食案之间向北走',
      'maple-tree',
      [462, 333],
      'w',
      6,
      [462, 317.3],
    ],
    [
      '枫树南侧沿石栏内横过树荫',
      'maple-tree',
      [406, 339],
      'd',
      14,
      [442.7, 339],
    ],
    ['东廊柱后横向通行', 'east-bridge', [606, 336.6], 'd', 13, [640.1, 336.6]],
    ['临瀑桥桥脊从西向东走', 'falls', [244, 130], 'd', 8, [265, 130]],
    ['竹院西墙外阶梯上行', 'dorm-entry', [780, 343], 'w', 3, [780, 335.1]],
    ['药庐前沿后排黄花南侧向东走', 'herbs', [316, 216.8], 'd', 8, [337, 216.8]],
    [
      '药圃中央粉花前的横埂可以连续走',
      'herbs',
      [348, 227],
      'd',
      7,
      [366.4, 227],
    ],
    ['粮库台前沿铺地进灶房', 'granary', [381, 208], 'd', 8, [402, 208]],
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
    ['丹枫树池中心', 'maple-tree', [426, 328]],
    ['共膳堂西食案', 'hall', [475, 317.4]],
    ['共膳堂东食案', 'hall', [515, 320]],
    ['丹枫南石栏外', 'maple-tree', [425, 351]],
    ['东廊前栏外', 'east-bridge', [640, 347]],
    ['临瀑桥桥栏外', 'falls', [250, 136]],
    ['西石桥前栏外', 'west-arch', [291, 322]],
    ['药圃后排紫花畦', 'herbs', [352, 214]],
    ['药圃后排银叶畦', 'herbs', [370, 216]],
    ['药圃后排黄花畦', 'herbs', [335, 212.5]],
    ['药圃前排阔叶畦', 'herbs', [375, 238]],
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
  for (const [label, anchor, start, key, limit, expectedSide] of [
    ['粮仓石栏', 'granary', [380, 208], 's', 210.2, 'below'],
    ['树池南沿', 'maple-tree', [427, 340], 'w', 335.8, 'above'],
    ['食案南脚', 'hall', [475, 327], 'w', 319.2, 'above'],
    ['丹枫前庭南石栏', 'maple-tree', [426, 340], 's', 345.8, 'below'],
    ['东廊柱座', 'east-bridge', [615.9, 336.4], 's', 338.8, 'below'],
    ['东廊两柱间的前栏', 'east-bridge', [620, 336.6], 's', 340.7, 'below'],
    ['临瀑桥近侧栏杆', 'falls', [251, 129.8], 's', 132.5, 'below'],
    ['西石桥近侧栏杆', 'west-arch', [291, 313.8], 's', 316.8, 'below'],
  ]) {
    await check(label + '挡住连续直行', async () => {
      await spawn(anchor);
      await clickGround(start);
      near(await at(), start, '点击起点');
      await keys(key, 12);
      const [x, y] = await at();
      assert.ok(Math.abs(x - start[0]) < 6, '沿栏滑出测试范围 ' + [x, y]);
      assert.ok(
        expectedSide === 'above' ? y >= limit : y <= limit,
        '穿过边界 ' + [x, y],
      );
      assert.ok(Math.abs(y - limit) < 1.8, '提前撞上空地 ' + [x, y]);
    });
  }
  await check('药圃后排黄花畦的斜沿可滑行，不能踩入种植区', async () => {
    await spawn('herbs');
    await clickGround([331, 217.3]);
    near(await at(), [331, 217.3], '黄花畦南侧');
    await keys('w', 12);
    const [x, y] = await at();
    // Measured ends of the sloping brick plinth on the 960px panorama.
    const rimY =
      214.75 + ((x - 321.5) * (216.125 - 214.75)) / (337.375 - 321.5);
    assert.ok(x >= 321.5 && x <= 337.375, '滑出本段花床 ' + [x, y]);
    assert.ok(y >= rimY - 0.03 && y <= rimY + 0.15, '未贴住花床外沿 ' + [x, y]);
  });
  await check('从仓前点到药圃要绕过石栏一端', async () => {
    await spawn('granary');
    await clickGround([389, 208]);
    near(await at(), [389, 208], '仓前铺地');
    const samples = await clickGround([372, 226.8], true);
    near(await at(), [372, 226.8], '下层阔叶畦前石埂');
    assert.ok(
      samples.some(([x]) => x < 342 || x > 414),
      '路线直接穿过仓前栏杆',
    );
  });
  await check('从树后点向树前，逐帧绕过树池', async () => {
    await spawn('maple-tree');
    await clickGround([427, 310]);
    near(await at(), [427, 310], '树后起点');
    const samples = await clickGround([427, 341], true);
    near(await at(), [427, 341], '树前终点');
    assert.ok(
      samples.some(([x]) => x < 396 || x > 457),
      '没有绕到树池侧面',
    );
    assert.ok(
      samples.every(
        ([x, y]) => ((x - 427) / 31) ** 2 + ((y - 327.5) / 8) ** 2 >= 1,
      ),
      '路线穿入树池',
    );
  });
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
