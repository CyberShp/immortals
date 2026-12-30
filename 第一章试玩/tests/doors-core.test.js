import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegionNav, hitPlace, INNER_SCALE, PLACES, SCALE } from '../src/engine/region-roads.js';
import { createInnerNav } from '../src/engine/inner-roads.js';
import { CITY_EXITS, districtAccess, INNER_SITES } from '../src/engine/west.js';
import { addedSites } from '../src/engine/town.js';

// Use the surveyed foot points, independent of how the polygons are built.
const sheet = readFileSync(new URL('../docs/江城门路-东城内城.md', import.meta.url), 'utf8');
const access = districtAccess(null, true);

function walk(nav, from, to) {
  const path = nav.findPath(from.x, from.y, to.x, to.y);
  assert.ok(path.length, '断路');
  let pos = from;
  for (let frame = 0; path.length && frame < 1800; frame++) {
    pos = nav.stepPath(pos.x, pos.y, path, 232, 1 / 30);
    assert.ok(nav.isWalkable(pos.x, pos.y), '脚点越界');
  }
  assert.ok(pos.arrived && Math.hypot(pos.x - to.x, pos.y - to.y) < .1, '中途卡住或被吸附到了别处');
}

for (const [district, createNav, scale, count, origin] of [
  ['东城', createRegionNav, SCALE, 59, '518,613'],
  ['内城', createInnerNav, INNER_SCALE, 76, '840,618'],
]) {
  test(district + '逐栋从主街到门前，并对照接路点试走往返', () => {
    const nav = createNav(access);
    const rows = sheet.split('\n').filter(l => l.startsWith('| ' + district + ' |'));
    const point = pair => {
      assert.match(pair, /^\d+,\d+$/);
      const [x, y] = pair.split(',').map(v => Number(v) * scale);
      assert.ok(nav.isWalkable(x, y), '非路面 ' + pair);
      return { x, y };
    };
    assert.equal(rows.length, count);
    const names = new Set();
    const errors = [];
    for (const row of rows) {
      const [, , name, foot, approach] = row.split('|').map(v => v.trim());
      names.add(name);
      try {
        const door = point(foot);
        const street = point(approach);
        walk(nav, street, door);
        walk(nav, door, street);
        if (foot !== origin) walk(nav, point(origin), door);
      } catch (error) {
        errors.push(name + ' ' + approach + ' → ' + foot + ' ' + error.message);
      }
    }
    assert.equal(names.size, count);
    assert.deepEqual(errors, []);
  });
}

test('门侧、河栏、屋面、岸墙和两段跳板间的水面挡脚', () => {
  const city = createRegionNav(access);
  for (const [x, ys] of [[319, [381,455,526]], [491, [395,467,530]], [554, [377,444,512]]]) {
    for (const y of ys) assert.equal(city.isWalkable(x * SCALE, y * SCALE), false, x + ',' + y);
  }
  for (const [x, y] of [[524,120], [610,212], [560,285], [405,463], [175,594], [393,804], [240,551]]) {
    assert.equal(city.isWalkable(x * SCALE, y * SCALE), false, x + ',' + y);
  }
  const inner = createInnerNav(access);
  for (const [x, y] of [[127,557], [1521,180], [1350,206], [1130,525], [1146,568],
    [1259,769], [1554,552], [1540,849], [410,488], [1265,160], [1593,707],
    [1425,440], [1482,447], [1544,447]]) {
    assert.equal(inner.isWalkable(x * INNER_SCALE, y * INNER_SCALE), false, x + ',' + y);
  }
});

test('新铺的门廊与接街支路不能从侧面进入关闭的通道', () => {
  for (const [id, x, y] of [
    ['west-tea',43,424], ['west-quay',34,735], ['city-sluice',235,231],
    ['city-north-home',289,115], ['city-north-school',57,159],
    ['inner-east-tea',1634,373], ['inner-east-quay',1634,618],
    ['inner-north-tower',511,144], ['inner-north-herb',1387,151],
  ]) {
    const inner = id.startsWith('inner-');
    const scale = inner ? INNER_SCALE : SCALE;
    const createNav = inner ? createInnerNav : createRegionNav;
    const nav = createNav({ ...access, [id]: { kind: 'closed' } });
    assert.equal(nav.isWalkable(x * scale, y * scale), false, id);
  }
});

test('点柜前和货台不会误选隔壁地标，所有灯标和原路口仍可点击', () => {
  const city = [...CITY_EXITS, ...addedSites.city, ...PLACES];
  const inner = [...INNER_SITES, ...addedSites.inner];
  for (const [places, scale, floor] of [
    [city, SCALE, [[61,419], [96,423], [617,589], [677,589], [54,736], [165,728], [477,726], [383,785]]],
    [inner, INNER_SCALE, [[1330,139], [1607,365], [1615,606]]],
  ]) {
    for (const [x, y] of floor) {
      assert.equal(hitPlace(x * scale, y * scale, places), undefined, x + ',' + y);
    }
    for (const place of places) {
      assert.equal(hitPlace(place.lamp.x, place.lamp.y, places)?.id, place.id);
      // The slope's sign is intentionally offset to the right of its foot.
      if (place.link && place.id !== 'city-sluice') assert.equal(hitPlace(place.x, place.y, places)?.id, place.id);
    }
  }
});
