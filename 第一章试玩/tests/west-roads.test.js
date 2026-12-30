import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_HEIGHT, STAGE_WIDTH } from '../src/engine/scenes.js';
import { SCALE } from '../src/engine/region-roads.js';
import { WEST_SITES } from '../src/engine/west.js';
import { createWestNav } from '../src/engine/west-roads.js';

const nav = createWestNav();
const point = (x, y) => ({ x: x * SCALE, y: y * SCALE, id: [x, y].join(',') });
const gate = point(662, 388);
const mountain = point(662, 54);
const pier = point(470, 793);

function walk(from, to, speed = 184, fps = 60, map = nav) {
  const route = from.id + ' → ' + to.id;
  const path = map.findPath(from.x, from.y, to.x, to.y);
  assert.ok(path.length, route);
  let foot = from;
  for (let i = 0; path.length && i < 25 * fps; i++) {
    foot = map.stepPath(foot.x, foot.y, path, speed, 1 / fps);
    const { x, y } = foot;
    // Check the shoulder at every step so a corner cannot graze a plinth.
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

test('the six sites, cloud road and boarding pier connect in both directions at low and high frame rates', () => {
  const stops = [...WEST_SITES, mountain, pier];
  assert.equal(WEST_SITES.length, 6);
  for (const from of stops) {
    for (const to of stops) {
      if (from === to) continue;
      walk(from, to, 232, 30);
      walk(from, to, 143, 144);
    }
  }
});

test('a single key traverses the arch and both eastbound streets without a detour', () => {
  for (const [a, b] of [
    [mountain, gate], [gate, point(662, 665)],
    [point(471, 389), point(1625, 389)], [point(358, 665), point(1625, 665)],
  ]) {
    straight(a, b);
    straight(b, a);
  }
});

test('holding up at the end of the cloud road leaves headroom', () => {
  assert.equal(nav.isWalkable(662 * SCALE, 49.9 * SCALE), false);
  assert.equal(nav.isWalkable(662 * SCALE, 50 * SCALE), true);
  for (const [speed, fps] of [[232, 20], [143, 144]]) {
    let foot = gate;
    for (let i = 0; i < 3 * fps; i++) {
      foot = nav.stepKeyboard(foot.x, foot.y, 0, -1, speed, 1 / fps);
      assert.ok(foot.y >= 50 * SCALE);
    }
    assert.equal(foot.x, gate.x);
    assert.ok(!foot.moving && foot.y < 51 * SCALE);
  }
});

test('turn onto both sword approaches, the watch house steps, the ward and the two waterfront stairs', () => {
  for (const [x, y, u, v] of [
    [471, 389, 471, 505], [358, 505, 358, 665], [358, 505, 662, 505],
    [1515, 665, 1515, 549], [1080, 665, 1080, 576], [1154, 665, 1154, 769],
    [544, 665, 544, 764], [544, 764, 470, 764], [470, 764, 470, 793],
  ]) {
    straight(point(x, y), point(u, v));
    straight(point(u, v), point(x, y));
  }
});

test('side paths reach the pavilion and both sides of the ward and lamp terrace', () => {
  for (const [x, y] of [
    [412, 418], [357, 497], [1445, 372], [1515, 549], [868, 527],
    [1285, 527], [1093, 763], [1305, 763], [422, 764],
  ]) {
    walk(gate, point(x, y));
    walk(point(x, y), gate);
  }
});

test('each eastern exit closes independently without cutting off the guard steps or pier', () => {
  const exits = WEST_SITES.filter((site) => site.link);
  assert.equal(exits.length, 2);
  for (const id of ['east-tea', 'east-quay']) {
    const locked = createWestNav({ [id]: { kind: 'closed' } });
    for (const site of exits) {
      assert.equal(locked.isWalkable(site.x, site.y), site.id !== id);
      if (site.id !== id) walk(gate, site, 184, 60, locked);
    }
    const [top, bottom] = id === 'east-tea' ? [374, 402] : [651, 674];
    for (let y = top; y < bottom; y++) {
      for (let x = 1558; x < 1672; x++) assert.equal(locked.isWalkable(x * SCALE, y * SCALE), false);
    }
    walk(point(1515, 549), pier, 184, 60, locked);
  }
});

test('the arch jambs, cliffs, swords, pavilion posts, rocks, basin, dragons, rails and lamps block feet', () => {
  for (const [x, y] of [
    [570, 300], [731, 293], [510, 169], [645, 17], [296, 347], [122, 454], [204, 429],
    [387, 409], [444, 408], [557, 457], [533, 603], [818, 539], [1013, 492], [1080, 500],
    [991, 577], [1163, 577], [1347, 593], [1507, 497], [487, 687], [578, 701], [788, 695],
    [1089, 794], [1200, 832], [1304, 797], [348, 814], [470, 824], [1224, 865],
    [1671, 389], [1671, 665],
  ]) {
    assert.equal(nav.isWalkable(x * SCALE, y * SCALE), false, [x, y].join(','));
  }
});

test('more than 100,000 logical pixel centres form one connected walkable surface', () => {
  // Pad the outside with zeroes so a flood cannot wrap from one row to the next.
  const stride = STAGE_WIDTH + 2;
  const floor = new Uint8Array(stride * (STAGE_HEIGHT + 2));
  let area = 0;
  for (let y = 0; y < STAGE_HEIGHT; y++) {
    for (let x = 0; x < STAGE_WIDTH; x++) {
      if (!nav.isWalkable(x + 0.5, y + 0.5)) continue;
      floor[(y + 1) * stride + x + 1] = 1;
      area++;
    }
  }
  assert.ok(area > 100000, String(area));
  const start = (Math.floor(gate.y) + 1) * stride + Math.floor(gate.x) + 1;
  const queue = [start];
  floor[start] = 0;
  const offsets = [-stride, stride, -1, 1];
  for (let i = 0; i < queue.length; i++) {
    for (const offset of offsets) {
      const next = queue[i] + offset;
      if (!floor[next]) continue;
      floor[next] = 0;
      queue.push(next);
    }
  }
  assert.equal(queue.length, area);
});
