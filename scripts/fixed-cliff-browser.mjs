// node scripts/fixed-cliff-browser.mjs http://127.0.0.1:4198/
// Set CHROME_PATH to use a specific Chrome executable. Only disposable browser contexts are used.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const entry = new URL(process.argv[2] || 'http://127.0.0.1:4198/');
if (!entry.pathname.endsWith('/') && !entry.pathname.endsWith('.html')) entry.pathname += '/';
const base = new URL('.', entry);
const errors = [];
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
});

async function openGame(page, url) {
  await page.goto(url.href);
  const iframe = page.locator('#sect-cliff-frame');
  await page.frameLocator('#sect-cliff-frame').locator('#stage[data-ready=true][data-scene=outside][data-region=gate]').waitFor();
  const frame = await (await iframe.elementHandle()).contentFrame();
  const sceneUrl = new URL(frame.url());
  assert.ok(sceneUrl.searchParams.has('embedded'));
  sceneUrl.search = '';
  assert.equal(sceneUrl.href, new URL('sect-cliff/index.html', base).href);
  return frame;
}

async function newPage(context) {
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(12000);
  return page;
}

async function atPlace(frame, scene, id) {
  try {
    await frame.locator(`#stage[data-scene="${scene}"][data-near="${id}"][data-walking=false]`).waitFor({ timeout: 25000 });
  } catch (error) {
    const stage = await frame.locator('#stage').evaluate(el => ({ ...el.dataset }));
    const dialogs = await frame.page().locator('dialog[open] h2').allTextContents();
    throw new Error(`未能到达 ${scene}/${id}，山图 ${JSON.stringify(stage)}，窗口 ${dialogs.join('、')}`, { cause: error });
  }
}

async function keyboardWalk(page, frame) {
  await frame.locator('#world').focus();
  const [x, y] = await frame.locator('#stage').evaluate(el => [Number(el.dataset.x), Number(el.dataset.y)]);
  await page.keyboard.down('w');
  try {
    await frame.waitForFunction(([x, y]) => {
      const d = document.querySelector('#stage').dataset;
      return d.walking === 'true' && Math.hypot(d.x - x, d.y - y) > 2 && Number(d.zoom) > 1.05 && Number(d.zoom) < 1.2;
    }, [x, y], { timeout: 5000 });
  } finally {
    await page.keyboard.up('w');
  }
  await frame.waitForFunction(() => {
    const d = document.querySelector('#stage').dataset;
    return d.walking === 'false' && Math.abs(Number(d.zoom) - 1) < 0.01;
  }, null, { timeout: 5000 });
}

async function visitLandmarks(frame) {
  await frame.locator('#goals').click();
  const ids = await frame.locator('#places [data-go]').evaluateAll(buttons => buttons.map(b => b.dataset.go));
  assert.equal(ids.length, 38);
  assert.equal(new Set(ids).size, 38);
  assert.ok(ids.includes('hall-east'));
  await frame.locator('#closebook').click();
  for (const id of ids) {
    await frame.locator('#goals').click();
    await frame.locator(`#places [data-go="${id}"]`).click();
    await atPlace(frame, 'outside', id);
    if (id === 'hall-east') {
      const stage = frame.locator('#stage');
      const exterior = await stage.evaluate(el => [Number(el.dataset.x), Number(el.dataset.y)]);
      await frame.locator('#action').click();
      await atPlace(frame, 'hall', 'hallEast');
      await frame.locator('#action').click();
      await atPlace(frame, 'outside', id);
      const returned = await stage.evaluate(el => [Number(el.dataset.x), Number(el.dataset.y)]);
      assert.ok(Math.hypot(returned[0] - exterior[0], returned[1] - exterior[1]) < 3, '东门应回到原来的台基');
    }
  }
}

try {
  const desktop = await browser.newContext({ viewport: { width: 1160, height: 780 } });
  const page = await newPage(desktop);
  const frame = await openGame(page, entry);
  await keyboardWalk(page, frame);
  await frame.locator('#sect-menu').click();
  await page.getByRole('navigation', { name: '宗门簿册' }).waitFor();
  await page.getByRole('button', { name: '门人', exact: true }).click();
  await page.getByRole('heading', { name: '山中门人' }).waitFor();
  await page.locator('#modal .roster-row [data-detail]').first().waitFor();
  await page.locator('#close').click();
  await page.waitForFunction(() => document.activeElement?.id === 'sect-cliff-frame');
  await visitLandmarks(frame);
  console.log('通过：正式入口、宗门门人簿、W 键行走与缩放、38 处实地到达及大殿东门往返。');

  for (const path of ['?world=legacy&cool=1', 'tingqing/index.html', 'tingqing/council.html', 'tingqing-cliff/index.html']) {
    await openGame(page, new URL(path, base));
    assert.equal(new URL(page.url()).pathname, base.pathname);
  }
  await desktop.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  });
  const phone = await newPage(mobile);
  const mountain = await openGame(phone, entry);
  await mountain.locator('#stick').waitFor();
  await mountain.locator('#goals').tap();
  await mountain.getByRole('dialog', { name: '山中去处' }).waitFor();
  await mountain.locator('#closebook').tap();
  await mountain.locator('#sect-menu').tap();
  await phone.getByRole('navigation', { name: '宗门簿册' }).waitFor();
  await mobile.close();
  assert.deepEqual(errors, [], '浏览器执行错误');
  console.log('通过：4 个旧书签、390px 触屏摇杆与去处、触屏宗门簿册。');
} finally {
  await browser.close();
}
