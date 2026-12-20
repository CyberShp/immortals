const { chromium } = require('playwright-core');
const path = require('node:path'),
  fs = require('node:fs');
const local = (p) => 'file://' + path.resolve(p);
async function browser() {
  return chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--allow-file-access-from-files'],
  });
}
const assert = require('node:assert/strict');
process.chdir(path.join(__dirname, '../output'));
fs.mkdirSync('qa', { recursive: true });
const out = process.cwd(),
  game = path.join(out, '旧渡·山村面铺D试玩.html');
(async () => {
  const b = await browser(),
    p = await b.newPage({ viewport: { width: 1536, height: 864 } });
  const errors = [],
    log = [],
    levels = new Set();
  try {
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.log('ERROR', e.message);
    });
    await p.addInitScript(() => {
      let now = 1000,
        f;
      window.requestAnimationFrame = (cb) => (f = cb);
      window.simulate = (n, until = false) => {
        const data = [];
        for (let i = 0; i < n; i++) {
          f(now);
          now += 1000 / 30;
          const { x, y } = hero;
          data.push([
            place === 'bridge' || floorMap().at(x, y) > 0,
            Math.round(x),
            Math.round(y),
            ground(x, y).z,
            place,
          ]);
          if (until && !point && rope.goal === null) break;
        }
        return data;
      };
    });
    await p.goto(local(game));
    await p.waitForFunction(() => window.ready, null, {
      timeout: 8500,
      polling: 80,
    });
    const run = async (n, until = false) => {
      const a = await p.evaluate(([n, u]) => simulate(n, u), [n, until]);
      for (const [v, x, y, z, s] of a) {
        if (!v) errors.push('off ground at ' + x + ',' + y + ' ' + s);
        levels.add(z);
      }
    };
    const snap = async (name) => {
      await p.screenshot({ path: 'qa/' + name + '.jpg', quality: 93 });
      const info = await p.evaluate(() => [
        place,
        Math.round(hero.x),
        Math.round(hero.y),
        ground(hero.x, hero.y).name,
        dialog,
        task,
        path.length,
        rope.t.toFixed(2),
      ]);
      console.log(name, ...info);
      log.push({ name, info });
      return info;
    };
    const press = (k) => p.keyboard.press(k);
    const go = async (k) => {
      await press(k);
      await run(735, true);
      await run(19);
    };
    const hold = async (k, n) => {
      await p.keyboard.down(k);
      await run(n);
      await p.keyboard.up(k);
      await run(13);
    };
    const click = async (id) => {
      const [x, y] = await p.evaluate((id) => {
        const r = marks[id].getBoundingClientRect();
        return [r.x + r.width * 0.5, r.y + r.height * 0.5];
      }, id);
      assert(x > 0, id);
      await p.mouse.click(x, y);
      await run(640, true);
      await run(12);
    };
    await run(1);
    await snap('start');
    await press('h');
    await p.evaluate(() => {
      render();
      hud();
    });
    assert(await p.locator('#hud').isHidden());
    await snap('start-clean');
    await press('h');
    await press('m');
    await run(2);
    await snap('map');
    await press('m');
    await hold('d', 41);
    await snap('base');
    await p.keyboard.down('w');
    await run(41);
    await snap('stairs');
    await run(50);
    await p.keyboard.up('w');
    await run(8);
    await snap('yard');
    await click('chef');
    await snap('ask');
    await press('e');
    await run(2);
    await click('front');
    await snap('hall');
    await hold('w', 80);
    await snap('rear');
    await go('3');
    await snap('rack');
    await press('e');
    await run(5);
    await snap('pick');
    await press('e');
    await go('8');
    await snap('east');
    await go('1');
    await snap('gate');
    await press('e');
    await run(140, true);
    await snap('done');
    await press('Enter');
    await go('2');
    await snap('center');
    await hold('s', 64);
    await snap('leave');
    await go('4');
    await snap('stone');
    await go('5');
    await snap('wheel');
    await go('6');
    await snap('rope');
    await hold('d', 79);
    await snap('bridge');
    await press('h');
    await p.evaluate(() => {
      render();
      hud();
    });
    await snap('bridge-clean');
    await press('h');
    await hold('d', 108);
    await snap('end');
    await hold('a', 185);
    await snap('return');
    const seen = Object.fromEntries(log.map((r) => [r.name, r.info]));
    for (const [name, location] of Object.entries({
      stairs: '门阶',
      yard: '前院',
      hall: '堂内',
      rear: '屋后',
      east: '东巷',
      gate: '铺前',
      leave: '前院',
      stone: '石桥',
      wheel: '水车',
      bridge: '悬桥',
      return: '村口',
    }))
      assert.equal(seen[name][3], location, name);
    assert.equal(seen.done[5], 3);
    assert.equal(seen.end[7], '1.00');
    assert.equal(seen.return[0], 'village');
    console.log(
      [...levels].filter((n) => Number.isInteger(n)),
      errors.slice(0, 8),
      errors.length,
    );
    fs.writeFileSync(
      'qa/checks.json',
      JSON.stringify({ errors, log, levels: [...levels] }, null, 2),
    );
    assert.equal(errors.length, 0);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
