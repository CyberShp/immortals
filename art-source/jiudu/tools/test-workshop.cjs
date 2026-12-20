const { chromium } = require('playwright-core');
const fs = require('node:fs'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url'),
  assert = require('node:assert/strict');
const { maps, items, clips, scenes } = require('./catalog.cjs').catalog();
async function run() {
  process.chdir(path.resolve(__dirname, '../output'));
  fs.mkdirSync('qa', { recursive: true });
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 1512, height: 940 } });
    const errors = [];
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    p.on('request', (r) => {
      if (r.url().startsWith('http')) errors.push(r.url());
    });
    p.setDefaultTimeout(10000);
    await p.addInitScript(() => {
      let cb,
        t = 0;
      window.requestAnimationFrame = (fn) => (cb = fn);
      window.walk = (n) => {
        for (let i = 0; i < n; i++) cb((t += 40));
      };
    });
    await p.goto(pathToFileURL(path.resolve('旧渡美术工坊.html')).href);
    await p.waitForFunction(() => window.workshopReady, null, { polling: 50 });
    const walk = (n) => p.evaluate((n) => window.walk(n), n);
    const show = async (id) => {
      await p.locator('[data-id="' + id + '"].row').click();
      assert.equal(await p.locator('#view').getAttribute('data-id'), id);
    };
    const btn = (s) => p.getByRole('button', { name: s, exact: true }).click();
    const shot = async (name, full = false) => {
      const settings = { path: 'qa/' + name + '.jpg', quality: 92 };
      if (full) await p.screenshot(settings);
      else await p.locator('#view').screenshot(settings);
    };
    const click = async (x, y) => {
      const r = await p.locator('#view').boundingBox();
      await p.mouse.click(
        r.x + (r.width * x) / 1672,
        r.y + (r.height * y) / 941,
      );
    };
    const near = async (x, y) => {
      const [u, v] = (await p.locator('#view').getAttribute('data-foot'))
        .split(',')
        .map(Number);
      assert(
        Math.hypot(x - u, y - v) < 9,
        '未抵达 ' + [x, y] + ' 当前 ' + [u, v],
      );
    };
    await walk(12);
    await shot('workshop', true);
    for (const m of maps) {
      await show(m.id);
      await walk(10);
      await shot('map-' + m.id);
      const [x, y] = m.targets[1];
      await click(x, y);
      await walk(145);
      await near(x, y);
      await click(...m.spawn);
      await walk(145);
      await near(...m.spawn);
    }
    await show('shore-rescue');
    await click(835, 220);
    await walk(115);
    await near(610, 743);
    await btn('走到车把');
    await walk(80);
    await near(708, 575);
    await p.keyboard.press('e');
    await walk(12);
    await shot('lift');
    await walk(17);
    await shot('push');
    await walk(42);
    assert.equal(await p.locator('#view').getAttribute('data-cleared'), 'yes');
    await click(835, 220);
    await walk(155);
    await near(835, 220);
    await shot('rescue');
    await click(610, 743);
    await walk(155);
    await near(610, 743);
    for (const [x, y, to, u, v] of maps[0].links) {
      await show('street');
      await click(x, y);
      await walk(145);
      await near(x, y);
      await p.keyboard.press('e');
      await near(u, v);
      const end = maps.find((m) => m.id === to).links[0];
      await click(...end);
      await walk(35);
      await p.keyboard.press('e');
      await near(...end.slice(3));
    }
    await show('street');
    await p.keyboard.down('w');
    await walk(22);
    await p.keyboard.up('w');
    await walk(1);
    assert(
      Number(
        (await p.locator('#view').getAttribute('data-foot')).split(',')[1],
      ) < 630,
    );
    await btn('显示通路');
    await shot('overlay');
    await btn('显示通路');
    await btn('动作');
    await show('hero.bowl');
    await walk(6);
    await btn('暂停');
    const value = async () =>
      Number(await p.locator('#view').getAttribute('data-frame'));
    const i = await value();
    await walk(25);
    assert.equal(await value(), i);
    await btn('下一帧');
    await walk(2);
    assert.equal(await value(), (i + 1) % 5);
    await btn('脚锚与边界');
    await shot('action', true);
    await btn('脚锚与边界');
    await btn('图块');
    await p.locator('#search').fill('包袱');
    await show('bundle');
    await shot('prop', true);
    const dl = p.waitForEvent('download');
    await btn('导出单张');
    assert.equal((await dl).suggestedFilename(), 'bundle-0.png');
    await p.locator('#search').fill('');
    for (const [tab, records] of [
      ['图块', items],
      ['动作', clips],
      ['逐场清单', scenes],
    ]) {
      await btn(tab);
      assert.equal(await p.locator('.row').count(), records.length);
      await p.evaluate(() => {
        const ids = Array.from(
          document.querySelectorAll('.row'),
          (e) => e.dataset.id,
        );
        for (const id of ids) {
          document.querySelector('[data-id="' + id + '"].row').click();
          if (document.getElementById('view').dataset.id !== id)
            throw Error(id);
        }
      });
    }
    await show('tide');
    await shot('needs', true);
    await btn('画风');
    await show('B-sample');
    await shot('look', true);
    await p.setViewportSize({ width: 390, height: 844 });
    await btn('试走');
    await shot('mobile', true);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    console.log(
      '工坊预览、逐帧、导出、清单、检索、双向过门、移动与手机宽度检查通过',
    );
  } finally {
    await b.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
