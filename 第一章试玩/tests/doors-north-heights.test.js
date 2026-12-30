import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { townNav, addedSites, neighbourhoods } from '../src/engine/town.js';
import { INNER_SCALE as S, hitPlace } from '../src/engine/region-roads.js';

const ledger = readFileSync(new URL('../docs/江城门路-上坊北郭.md', import.meta.url), 'utf8');
const cases = {
  north: {
    title: '北郭', count: 65, street: [701,636],
    blocked: [
      [308,481],[146,456], // cart, gatepost
      [485,459],[593,450],[705,461],[448,461],[732,461], // audience and fog benches
      [935,350],[1095,351],[1098,575], // drying rack, planting bed, clothes line
      [1524,408],[1573,397],[1416,553], // desks, street stall
    ],
  },
  heights: {
    title: '上坊', count: 63, street: [812,630],
    blocked: [
      [448,421],[146,602],[461,564],[573,564], // tripod, cart, guardian lions
      [1133,468],[1121,514],[1310,441],[1303,333], // bench, weapons rack, water, cliff
      [378,198],[985,202],[1288,184], // baskets
    ],
  },
};

function walk(nav, from, to, label) {
  let { x, y } = from;
  const path = nav.findPath(x, y, to.x, to.y);
  assert.ok(path.length, label + ' 无法寻路');
  for (let tick = 0; path.length && tick < 1800; tick++) {
    ({ x, y } = nav.stepPath(x, y, path, 232, 1 / 60));
  }
  assert.ok(Math.hypot(x - to.x, y - to.y) < 1, label + ' 停在 ' + [x / S, y / S]);
}

for (const [area, { title, count, street, blocked }] of Object.entries(cases)) {
  const nav = townNav(area);
  const section = ledger.split('## ' + title + '\n')[1].split('\n## ')[0];
  const entries = [...section.matchAll(/^\| ([^|]+) \| (\d+),(\d+) \| /gm)];
  test(title + ' 从街上往返 ' + count + ' 处门脸、场地和道路', () => {
    assert.equal(entries.length, count);
    assert.equal(new Set(entries.map(([, name]) => name)).size, count);
    const start = { x: street[0] * S, y: street[1] * S };
    for (const [, name, u, v] of entries) {
      const point = { x: u * S, y: v * S };
      const { x, y } = point;
      assert.ok(nav.isWalkable(x, y), name);
      assert.deepEqual(nav.nearestWalkable(x, y), point, name + ' 点击后会偏移');
      const hit = hitPlace(x, y, addedSites[area]);
      if (hit) assert.ok(Math.hypot(x - hit.x, y - hit.y) < 1, name + ' 点击被拦截 ' + hit.id);
      walk(nav, start, point, name + ' 去程');
      walk(nav, point, start, name + ' 回程');
    }
  });
  test(title + ' 器物、树墙与水面不可穿行', () => {
    for (const [x, y] of blocked) assert.ok(!nav.isWalkable(x * S, y * S), String([x, y]));
  });
  test(title + ' 早晚行人都在路面', () => {
    for (const slot of ['morning', 'night']) {
      for (let frame = 0; frame < 240; frame++) {
        neighbourhoods[area].populate((role, x, y) => {
          assert.ok(nav.isWalkable(x * S, y * S), role + ' ' + [x, y]);
        }, frame / 10, slot, false);
      }
    }
  });
}
