// Normal, offline play. No test clock or game object is used here.
const { chromium } = require('playwright-core');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const root = path.resolve(process.argv[2]),
  folder = root + '/检查';
fs.mkdirSync(folder, { recursive: true });
async function run() {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const p = await b.newPage({
      viewport: { width: 1440, height: 900 },
      offline: true,
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 120));
    });
    const show = async (key) =>
      p.screenshot({ path: folder + '/' + key + '.png' });
    await p.goto(pathToFileURL(root + '/旧渡·山村面铺-ThreeJS.html').href);
    await p.waitForSelector('#play[data-engine]');
    const info = await p.evaluate(() => {
      const el = document.querySelector('#scene');
      const gl = el.getContext('webgl2');
      return [
        el.width,
        el.height,
        gl.getParameter(gl.VERSION),
        document.querySelector('#play').dataset.engine,
      ];
    });
    console.log('Offline', info);
    await show('opening');
    await p.keyboard.press('KeyM');
    await p.waitForTimeout(230);
    await show('map');
    const r = await p.locator('#interface').boundingBox();
    await p.mouse.click(
      r.x + (770 * r.width) / 1672,
      r.y + (650 * r.height) / 941,
    );
    await p.waitForTimeout(4000);
    await p.keyboard.down('KeyD');
    await p.waitForTimeout(2400);
    await p.keyboard.up('KeyD');
    await show('bridge');
    await p.keyboard.down('KeyA');
    await p.waitForTimeout(3300);
    await p.keyboard.up('KeyA');
    await show('back');
    await p.setViewportSize({ width: 1040, height: 620 });
    await p.keyboard.press('KeyB');
    await p.waitForTimeout(260);
    await show('small');
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.goto(pathToFileURL(root + '/实机对照/山村面铺同机位.html').href);
    async function loaded() {
      const dimensions = await p.evaluate(async () => {
        const pics = [...document.images];
        await Promise.all(pics.map((x) => x.decode()));
        return pics.map((x) => [x.naturalWidth, x.naturalHeight]);
      });
      assert.deepEqual(dimensions, [
        [1672, 941],
        [1672, 941],
      ]);
    }
    await loaded();
    await show('compare');
    await p.locator('#slider').click();
    await p.locator('#compare').click({ position: { x: 363, y: 125 } });
    const value = await p.locator('#position').inputValue();
    assert.ok(value !== 50 && Number(value) < 45 && Number(value) > 20);
    console.log('Slider', value);
    await show('slider');
    await p.locator('#pair').click();
    const count = await p.locator('#select option').count();
    assert.equal(count, 49);
    for (let i = 0; i < count; i++) {
      await p.selectOption('#select', String(i));
      await loaded();
      if (await p.locator('#ui').isEnabled()) {
        await p.locator('#ui').click();
        await loaded();
        await p.locator('#ui').click();
      }
    }
    await p.selectOption('#select', '37');
    await loaded();
    await p.locator('#diff').click();
    await show('diff');
    for (const a of ['动作', '行走']) {
      const movie = await p.evaluate(async (key) => {
        const video = document.createElement('video');
        video.muted = true;
        video.src = key + '对照.mp4';
        await video.play();
        video.pause();
        return [video.videoWidth, video.videoHeight, video.duration];
      }, a);
      console.log(a, movie);
    }
    assert.deepEqual(errors, []);
    console.log('PASS all images and video streams');
  } finally {
    await b.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
