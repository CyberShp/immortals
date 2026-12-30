import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialStory, UI_LIMITS, WORLD_SCENE_IDS } from '../src/core/index.js';
import { regionAccess } from '../src/engine/region-access.js';
import { BY_ID, PLACES, SCALE, createRegionNav, hitPlace } from '../src/engine/region-roads.js';

// A non-empty A* result can still stop at a corner or snap to a nearby bank.
// Follow the path to the actual foot point, checking every frame.
function walk(nav, from, to, speed = 184, dt = 1 / 60) {
  const route = from.id + ' → ' + to.id;
  const path = nav.findPath(from.x, from.y, to.x, to.y);
  assert.ok(path.length, route);
  let foot = from;
  for (let frame = 0; frame < 1800 && path.length; frame++) {
    foot = nav.stepPath(foot.x, foot.y, path, speed, dt);
    assert.ok(nav.isWalkable(foot.x, foot.y), route);
  }
  assert.ok(foot.arrived && Math.hypot(foot.x - to.x, foot.y - to.y) < 0.1, route);
}

test('all 16 landmarks have distinct clickable roofs and short labels', () => {
  assert.equal(PLACES.length, 16);
  assert.deepEqual(new Set(PLACES.map((p) => p.id)), new Set(WORLD_SCENE_IDS));
  for (const p of PLACES) {
    assert.equal(hitPlace(p.lamp.x, p.lamp.y)?.id, p.id);
    assert.ok(p.name && [...p.name].length <= UI_LIMITS.label, p.id);
    assert.ok(p.detail && [...p.detail].length <= UI_LIMITS.detail, p.id);
  }
});

test('preview connects every landmark both ways without opening water, roofs or cliffs', () => {
  const nav = createRegionNav(regionAccess(null, true));
  const street = BY_ID['south-street'];
  for (const p of PLACES) {
    assert.ok(nav.isWalkable(p.x, p.y), p.id);
    if (p === street) continue;
    walk(nav, street, p);
    walk(nav, p, street);
  }
  // Fixed pixels on the source painting, independent of the road polygons.
  for (const [x, y] of [
    [524, 69],
    [401, 509], // family roof and shop roof
    [204, 461],
    [892, 626], // canals below the two intact bridges
    [1059, 784],
    [1426, 753], // broken arch and cave pool
    [1341, 583],
    [497, 878], // sheer rock and open river
  ]) {
    assert.equal(nav.isWalkable(x * SCALE, y * SCALE), false, x + ',' + y);
  }
});

test('stepping off the last stone never catches a corner at high refresh', () => {
  const nav = createRegionNav(regionAccess(null, true));
  for (const rate of [30, 60, 90, 120, 144]) {
    walk(nav, BY_ID['mist-cave'], BY_ID['hidden-grotto'], 232, 1 / rate);
    walk(nav, BY_ID['hidden-grotto'], BY_ID['mist-cave'], 143, 1 / rate);
  }
});

test('before the first lesson only the family hall and courtyard are joined', () => {
  const access = regionAccess({ screen: 'play', hero: {}, story: createInitialStory() });
  const nav = createRegionNav(access);
  walk(nav, BY_ID.courtyard, BY_ID['family-hall']);
  walk(nav, BY_ID['family-hall'], BY_ID.courtyard);
  for (const p of PLACES) {
    if (p.id === 'courtyard' || p.id === 'family-hall') continue;
    assert.equal(access[p.id].kind, 'closed', p.id);
    assert.equal(nav.isWalkable(p.x, p.y), false, p.id);
  }
  assert.equal(nav.isWalkable(524 * SCALE, 403 * SCALE), false);
});

test('in play each origin reaches its open exits and the previously visited courtyard', () => {
  const base = createInitialStory();
  let doors = 0;
  for (const from of PLACES) {
    // Leave unrelated destinations unvisited to exercise the partial road network.
    const story = {
      ...base,
      scene: from.id,
      visitedScenes: [...new Set(['courtyard', from.id])],
      lesson: { ...base.lesson, farewellDone: true },
      slope: { ...base.slope, status: 'resolved' },
      shrine: { ...base.shrine, solved: true },
      cave: { ...base.cave, cleared: true },
      pier: { ...base.pier, boarded: true },
    };
    const access = regionAccess({ screen: 'play', hero: {}, story });
    const nav = createRegionNav(access);
    assert.equal(access[from.id].kind, 'here');
    assert.notEqual(access.courtyard.kind, 'closed');
    assert.ok(nav.isWalkable(from.x, from.y), from.id);
    for (const to of PLACES) {
      const { kind } = access[to.id];
      if (kind === 'here' || kind === 'closed') continue;
      if (kind === 'walk') doors++;
      walk(nav, from, to);
    }
  }
  assert.equal(doors, 44);
});
