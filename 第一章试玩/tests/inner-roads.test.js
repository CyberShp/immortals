import test from 'node:test';
import assert from 'node:assert/strict';
import { INNER_SCALE, hitPlace } from '../src/engine/region-roads.js';
import { INNER_SITES } from '../src/engine/west.js';
import { createInnerNav } from '../src/engine/inner-roads.js';

const nav = createInnerNav();
const point = (x, y) => ({ x: x * INNER_SCALE, y: y * INNER_SCALE, id: [x, y].join(',') });

function walk(map, from, to, speed = 184, fps = 60, checkFoot) {
  const route = from.id + ' → ' + to.id;
  const path = map.findPath(from.x, from.y, to.x, to.y);
  assert.ok(path.length, route);
  let foot = from;
  for (let i = 0; i < 45 * fps && path.length; i++) {
    foot = map.stepPath(foot.x, foot.y, path, speed, 1 / fps);
    const { x, y } = foot;
    checkFoot?.(x / INNER_SCALE, y / INNER_SCALE);
    assert.ok(map.isWalkable(x, y) && map.isWalkable(x - 1, y) && map.isWalkable(x + 1, y) &&
      map.isWalkable(x, y - 1) && map.isWalkable(x, y + 1), route);
  }
  assert.ok(foot.arrived && Math.hypot(foot.x - to.x, foot.y - to.y) < 0.1, route);
}

function straight(from, to) {
  const route = from.id + ' → ' + to.id;
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);
  assert.equal(Math.abs(dx) + Math.abs(dy), 1, route);
  let foot = from;
  const frames = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 60 / 143);
  for (let i = 0; i < frames; i++) {
    const dt = Math.min(1 / 60, Math.hypot(to.x - foot.x, to.y - foot.y) / 143);
    foot = nav.stepKeyboard(foot.x, foot.y, dx, dy, 143, dt);
    assert.ok(nav.isWalkable(foot.x, foot.y), route);
  }
  assert.ok(Math.hypot(foot.x - to.x, foot.y - to.y) < 0.1, route);
}

test('all ten sites connect both ways at walking and running speeds across the full map', () => {
  assert.equal(INNER_SITES.length, 10);
  assert.ok(INNER_SITES.some((site) => site.x > 1280));
  assert.ok(INNER_SITES.some((site) => site.y > 720));
  for (const from of INNER_SITES) {
    for (const to of INNER_SITES) {
      if (from === to) continue;
      walk(nav, from, to, 232, 30);
      walk(nav, from, to, 143, 144);
    }
  }
});

test('each eastern connection closes independently and both western gates stay open', () => {
  const western = INNER_SITES.filter((site) => site.id.startsWith('inner-west-'));
  const eastern = INNER_SITES.filter((site) => site.id.startsWith('inner-east-'));
  assert.equal(western.length, 2);
  assert.equal(eastern.length, 2);
  for (const closed of eastern) {
    const locked = createInnerNav({ [closed.id]: { kind: 'closed' } });
    assert.equal(locked.isWalkable(closed.x, closed.y), false, closed.id);
    const open = eastern.find((site) => site !== closed);
    for (const from of western) walk(locked, from, open);
    walk(locked, western[0], western[1]);
  }
});

test('both horizontal streets and the three north–south approaches take straight keyboard input', () => {
  for (const [x, y, u, v] of [
    [38, 373, 1634, 373], [38, 618, 1634, 618],
    [254, 170, 254, 848], [1399, 200, 1399, 748], [840, 264, 840, 461], [840, 559, 840, 862],
    [155, 233, 354, 233], [612, 300, 612, 373], [1050, 300, 1050, 373],
    [1399, 205, 1517, 205], [1187, 526, 1187, 618],
  ]) {
    straight(point(x, y), point(u, v));
    straight(point(u, v), point(x, y));
  }
});

test('the plaza loops behind the stele and around both sides of its stone foot', () => {
  for (const [x, y] of [[915,461],[915,509],[760,461],[760,509],[252,170],[1517,205],[1399,200]]) {
    assert.equal(hitPlace(x * INNER_SCALE, y * INNER_SCALE, INNER_SITES), undefined, [x,y].join(','));
  }
  assert.equal(hitPlace(840 * INNER_SCALE, 485 * INNER_SCALE, INNER_SITES).id, 'inner-stele');
  const loop = [[760, 461], [915, 461], [915, 559], [760, 559], [760, 461]];
  for (let i = 1; i < loop.length; i++) {
    const from = point(...loop[i - 1]);
    const to = point(...loop[i]);
    straight(from, to);
    straight(to, from);
    walk(nav, from, to);
    walk(nav, to, from);
  }
  assert.equal(nav.hasLineOfSight(840 * INNER_SCALE, 461 * INNER_SCALE, 840 * INNER_SCALE, 559 * INNER_SCALE), false);
  walk(nav, point(840, 461), point(840, 559));
});

test('both racks, the halls, winding passages, workshops and garden admit round trips', () => {
  const plaza = point(840, 568);
  for (const [x, y] of [
    [252, 170], [155, 233], [354, 232], [612, 300], [1050, 300], [840, 264],
    [508, 145], [452, 313], [724, 303], [743, 274], [934, 272], [951, 302], [1176, 317], [1147, 151],
    [1386, 187], [1517, 205], [1258, 355], [1493, 351],
    [127, 595], [403, 595], [529, 500], [505, 438], [615, 588], [1187, 526], [1534, 593],
    [532, 715], [1095, 718], [100, 812], [456, 812], [702, 812], [250, 848],
    [840, 862], [1236, 811], [1267, 856],
  ]) {
    walk(nav, plaza, point(x, y));
    walk(nav, point(x, y), plaza);
  }
  straight(point(100, 812), point(702, 812));
});

test('both directions to the east ferry use the central stair, never the quay wall', () => {
  const street = point(1399, 618);
  const ferry = point(1236, 811);
  for (const [from, to] of [[street, ferry], [ferry, street]]) {
    let crossed = false;
    walk(nav, from, to, 184, 60, (x, y) => {
      if (y < 765 || y > 792) return;
      assert.ok(x >= 810 && x <= 866, [x, y].join(','));
      crossed = true;
    });
    assert.ok(crossed);
  }
});

test('cliffs, racks, hall walls, roofs, herb beds, forge, stele and quay walls block feet', () => {
  for (const [x, y] of [
    [92, 183], [155, 211], [354, 210], [218, 214], [286, 212], [254, 136], [839, 216],
    [556, 269], [1066, 207], [753, 223], [1324, 175], [1350, 206], [1521, 180], [1521, 232],
    [419, 403], [127, 557], [157, 593], [350, 487], [841, 521], [807, 523], [877, 526],
    [1130, 525], [1146, 568], [1384, 66], [1554, 552], [959, 684], [507, 772],
    [700, 774], [800, 834], [879, 839], [1259, 769], [1208, 777], [1240, 850], [1540, 849],
    [0, 373], [1671, 618], [840, 921],
  ]) {
    assert.equal(nav.isWalkable(x * INNER_SCALE, y * INNER_SCALE), false, [x, y].join(','));
  }
});
