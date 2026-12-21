const assert = require('node:assert/strict');
module.exports = async ({
  page,
  click,
  press,
  down,
  up,
  advance,
  settle,
  paint,
  photo,
}) => {
  async function arrived() {
    await settle();
    if (!(await page.evaluate(() => tour.g.cue === 'porter.point')))
      await advance(25);
    await paint();
  }
  async function check(expected) {
    const state = await page.evaluate(() => {
      const g = tour.g;
      return {
        place: g.place,
        ground: g.ground_name(),
        sound: g.sound.enabled,
        visible: g.hud_visible,
        task: g.task,
        action: g.cue,
        speaker: g.dialog,
        panel: g.panel,
        packed: g.packed_bag,
        left: g.meal_left,
        walk: g.walking,
        bridge: g.bridge_t,
      };
    });
    for (const [k, v] of Object.entries(expected))
      assert.equal(state[k], v, k + ' ' + JSON.stringify(state));
  }
  await click(577, 513);
  await arrived();
  await check({ action: 'porter.point' });
  await advance(29, 'porter');
  await photo('porter');
  await advance(27, 'porter');
  await page.waitForFunction(
    () =>
      Object.keys(tour.g.sound.tracks).length === 7 &&
      tour.g.sound.ctx.state === 'running',
    null,
    { timeout: 4500 },
  );
  await press('E');
  await press('T');
  await check({ sound: false });
  await press('T');
  await press('H');
  await check({ sound: true, visible: false });
  await press('H');
  await paint();
  await click(1519, 873);
  await paint();
  await check({ panel: 'book' });
  await click(476, 533);
  await arrived();
  await check({ task: 1, speaker: '阿婆' });
  await press('E');
  await paint();
  await press('M');
  await photo('map');
  await check({ panel: 'map' });
  await click(940, 352);
  await arrived();
  await check({ ground: '屋后', panel: '' });
  await press('E');
  await arrived();
  await check({ task: 2, action: 'hero.pick' });
  await press('E');
  await press('B');
  await paint();
  await check({ panel: 'bag' });
  await click(493, 570);
  await arrived();
  await check({ task: 3, action: 'hero.give' });
  await press('E');
  await press('E');
  await arrived();
  await check({ action: 'hero.bow' });
  await press('E');
  await press('2');
  await arrived();
  await click(1246, 327);
  await arrived();
  await check({ speaker: '面案' });
  await press('E');
  await paint();
  await click(1206, 516);
  await arrived();
  await check({ task: 4, left: false, action: 'hero.eat' });
  await photo('right');
  await press('E');
  await advance(14);
  await photo('right-finish');
  await click(1526, 55);
  await arrived();
  await check({ action: 'hero.leave' });
  await press('E');
  await press('B');
  await photo('bag');
  await check({ packed: true });
  await press('Escape');
  await paint();
  await click(1526, 55);
  await arrived();
  await check({ place: 'bridge' });
  await click(1000, 564);
  await arrived();
  const before = await page.evaluate(() => {
    const b = tour.g.bridge;
    for (let i = 0; i < 660 && b.wait_left <= 0; i++) tour.advance(1);
    if (b.wait_left <= 0) throw Error('脚夫没有让路');
    return b._position_on_bridge();
  });
  await press('H');
  await advance(7, 'passby');
  assert.equal(
    await page.evaluate(() => tour.g.bridge._position_on_bridge()),
    before,
  );
  await down('D');
  await advance(12, 'passby');
  await photo('pass');
  assert.ok(await page.evaluate(() => tour.g.bridge.lane > 0.92));
  await advance(47, 'passby');
  await press('H');
  await up('D');
  await paint();
  assert.ok(
    await page.evaluate(
      (x) =>
        tour.g.bridge.lane < 0.02 && tour.g.bridge._position_on_bridge() < x,
      before,
    ),
  );
  await click(1586, 538);
  await arrived();
  await check({ bridge: 1 });
  await press('E');
  await check({ speaker: '悬桥尽头' });
  await press('E');
  for (const [key, ground] of [
    ['1', '铺前'],
    ['3', '屋后'],
    ['8', '东巷'],
    ['1', '铺前'],
  ]) {
    await press(key);
    await arrived();
    await check({ ground });
  }
  for (const [key, frames, ground] of [
    ['W', 85, '前院'],
    ['S', 86, '铺前'],
  ]) {
    await down(key);
    await advance(frames);
    await up(key);
    await check({ ground });
  }
  for (const seq of ['W', 'WD', 'D', 'SD', 'S', 'SA', 'A', 'AW']) {
    for (const k of seq) await down(k);
    await advance(3);
    for (const k of seq) await up(k);
    await check({ walk: true });
    await paint();
  }
  assert.deepEqual(
    await page.evaluate(() => {
      const g = tour.g;
      return [
        [g.outside, 1377, 202],
        [g.outside, 534, 433],
        [g.inside, 396, 640],
        [g.inside, 1266, 640],
        [g.inside, 396, 500],
        [g.inside, 1266, 500],
      ].map(([map, x, y]) => map.at({ x, y }));
    }),
    [0, 0, 0, 0, 6, 6],
  );
  console.log(
    '补充检查通过',
    await page.evaluate(() => tour.frame('end').frame),
  );
};
