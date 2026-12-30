import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialStory } from '../src/core/index.js';
import { regionAccess } from '../src/engine/region-access.js';
import { PLACES, SCALE, createRegionNav, hitPlace } from '../src/engine/region-roads.js';
import { CITY_EXITS, CROSSINGS, INNER_SITES, WEST_SITES, districtAccess } from '../src/engine/west.js';

for (const [visited, tea, quay] of [
  [[], 'closed', 'closed'],
  [['tea-house'], 'cross', 'closed'],
  [['craft-lane'], 'closed', 'cross'],
  [['tea-house', 'craft-lane'], 'cross', 'cross'],
]) {
  test(`west passages from South Street after visiting ${visited.join(' and ') || 'neither street'}`, () => {
    const base = createInitialStory();
    const story = {
      ...base,
      scene: 'south-street',
      lesson: { ...base.lesson, farewellDone: true },
      unlockedScenes: [...base.unlockedScenes, 'south-street', 'tea-house', 'craft-lane'],
      visitedScenes: [...base.visitedScenes, 'south-street', ...visited],
    };
    const state = { screen: 'play', hero: {}, story };
    const before = structuredClone(state);
    const original = regionAccess(before);
    const access = districtAccess(state, false);
    const nav = createRegionNav(access);
    for (const [route, kind] of [
      ['tea', tea],
      ['quay', quay],
    ]) {
      const gate = CROSSINGS['west-' + route];
      assert.equal(access[gate.id].kind, kind, gate.id);
      assert.equal(access['inner-east-' + route].kind, kind, route);
      assert.equal(access['inner-west-' + route].kind, 'cross');
      assert.equal(access['east-' + route].kind, 'cross');
      assert.equal(nav.isWalkable(gate.x, gate.y), kind === 'cross', gate.id);
    }
    for (const [id, entry] of Object.entries(original)) assert.deepEqual(access[id], entry, id);
    assert.deepEqual(state, before);
  });
}

test('clicks along the cross street and through the arch never select an adjacent landmark', () => {
  const hit = (x, y) => hitPlace(x * SCALE, y * SCALE, WEST_SITES)?.id;
  for (let y = 50; y <= 388; y++) assert.equal(hit(662, y), undefined, 'gate at ' + y);
  for (let x = 500; x < 1560; x++) {
    for (const y of [375, 388, 401, 665]) assert.equal(hit(x, y), undefined, [x, y].join(','));
  }
  for (const p of WEST_SITES) assert.equal(hitPlace(p.lamp.x, p.lamp.y, WEST_SITES)?.id, p.id);
});

test('both passages have clickable signs on each side and open in a free tour', () => {
  const access = districtAccess(null, true);
  const city = [...CITY_EXITS, ...PLACES];
  for (const route of ['tea', 'quay']) {
    const out = CROSSINGS['west-' + route];
    const back = CROSSINGS['east-' + route];
    assert.equal(out.link, 'inner-east-' + route);
    assert.equal(back.link, 'inner-west-' + route);
    assert.equal(CROSSINGS[out.link].link, out.id);
    assert.equal(CROSSINGS[back.link].link, back.id);
    for (const [gate, places] of [
      [out, city],
      [back, WEST_SITES],
      [CROSSINGS[out.link], INNER_SITES],
      [CROSSINGS[back.link], INNER_SITES],
    ]) {
      assert.equal(hitPlace(gate.lamp.x, gate.lamp.y, places)?.id, gate.id);
      assert.equal(access[gate.id].kind, 'cross', gate.id);
    }
  }
});
