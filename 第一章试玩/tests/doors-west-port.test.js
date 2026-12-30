import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCALE, INNER_SCALE } from '../src/engine/region-roads.js';
import { createWestNav } from '../src/engine/west-roads.js';
import { addedSites, townNav } from '../src/engine/town.js';
import { WEST_SITES } from '../src/engine/west.js';

// Each survey row gives the foot of the door and the junction it faces.
// Keep the coordinates in a single place, independent of the walk polygons.
const survey = readFileSync(new URL('../docs/江城门路-西郭关厢.md', import.meta.url), 'utf8')
  .split('\n').filter(line => /^\| (西郭|关厢) /.test(line))
  .map(line => line.split('|').slice(1, -1).map(s => s.trim()));

function walk(nav, from, to, label) {
  const path = nav.findPath(from.x, from.y, to.x, to.y);
  assert.ok(path.length, label + ' 找不到路');
  let foot = from;
  for (let i = 0; path.length && i < 2500; i++) {
    foot = nav.stepPath(foot.x, foot.y, path, 232, 1/60);
    assert.ok(nav.isWalkable(foot.x, foot.y), label + ' 中途离开路面');
  }
  assert.ok(foot.arrived && Math.hypot(foot.x-to.x,foot.y-to.y) < .1, label + ' 未走到原脚点');
}

for (const [area, nav, scale, origin, places, blocked] of [
  ['西郭', createWestNav(), SCALE, '662,388', [...WEST_SITES, ...addedSites.west], [
    // Both side halls share the central gate. Neither red maple has a stair.
    [1381,540], [1381,572], [1420,585], [1609,524], [1609,572], [1580,585],
    [444,408], [1378,516], [1609,501], [1500,510], [1089,794], [1201,826],
    [1300,795], [990,576], [1090,499], [490,691], [348,810], [1412,559],
  ]],
  ['关厢', townNav('port'), INNER_SCALE, '358,430', addedSites.port, [
    [203,430], [264,435], [1422,395], [1560,335], [330,361], [285,231], [463,219],
    [1032,618], [1148,617], [1069,656], [1180,656], [829,639], [849,598],
    [1414,483], [1390,640], [1363,750], [1029,751], [410,752], [770,765],
    [1231,764], [1170,706], [249,643], [257,733], [282,757], [1553,817],
  ]],
]) {
  const rows = survey.filter(row => row[0] === area);
  const streets = new Set(rows.map(row => row[3]));
  function point(xy) {
    assert.match(xy, /^\d+,\d+$/);
    const [x,y] = xy.split(',').map(n => Number(n)*scale);
    assert.ok(nav.isWalkable(x,y), area + ' 不可落脚 ' + xy);
    assert.deepEqual(nav.nearestWalkable(x,y), {x,y}, area + ' 目标被吸附到邻点 ' + xy);
    return {x,y};
  }

  test(area + ' 清单包含全部地标与路口', () => {
    assert.ok(rows.length >= (area === '西郭' ? 25 : 95));
    assert.equal(new Set(rows.map(row => row[1])).size, rows.length);
    const feet = new Set(rows.map(row => row[2]));
    assert.equal(feet.size, rows.length);
    for (const p of places) {
      assert.ok(feet.has([Math.round(p.x/scale), Math.round(p.y/scale)].join(',')), p.id);
    }
  });

  test(area + ' ' + streets.size + ' 个接街点连通干道', () => {
    for (const xy of streets) {
      if (xy !== origin) walk(nav, point(origin), point(xy), area + ' 干道到 ' + xy);
    }
  });

  test(area + ' ' + rows.length + ' 个门脸、阶口和泊位原点往返', () => {
    for (const [,name,door,street,note] of rows) {
      assert.ok(name && note && name.length <= 6, name);
      const a = point(street), b = point(door);
      walk(nav, a, b, name + ' 进 ' + door);
      walk(nav, b, a, name + ' 出 ' + street);
    }
  });

  test(area + ' 墙、车、灯座、货物及水面不能落脚', () => {
    for (const [x,y] of blocked) {
      assert.equal(nav.isWalkable(x*scale,y*scale), false, [x,y].join(','));
    }
  });
}
