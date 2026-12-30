import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameStore, createMemoryStorage, UI_LIMITS } from '../src/core/index.js';
import { WORLD_SCENE_IDS, canFastTravel, canUsePortal } from '../src/core/quests/world-graph.js';
import { getSceneDef, getSceneSpawn } from '../src/engine/scenes.js';
import { regionAccess } from '../src/engine/region-access.js';

const store = createGameStore({ storage: createMemoryStorage(), resolveSpawn: getSceneSpawn });
store.dispatch({ type: 'OPEN_CREATION' });
store.dispatch({ type: 'CONFIRM_CHARACTER' });
const initial = store.getState();

function at(scene, changes = {}) {
  return {
    ...initial,
    story: {
      ...initial.story,
      scene,
      lesson: { ...initial.story.lesson, farewellDone: true, learnedArtId: 'water' },
      ...changes,
    },
  };
}

test('free visits require no character and do not change the game', () => {
  const before = JSON.stringify(initial);
  const free = regionAccess(null, true);
  assert.deepEqual(Object.keys(free), WORLD_SCENE_IDS);
  assert.equal(WORLD_SCENE_IDS.length, 16);
  for (const entry of Object.values(free)) assert.deepEqual(entry, { kind: 'visit', cost: 0, hint: '' });
  const actual = regionAccess(initial);
  assert.equal(actual.courtyard.kind, 'here');
  assert.equal(actual['family-hall'].kind, 'walk');
  assert.equal(actual['south-street'].kind, 'closed');
  assert.equal(JSON.stringify(store.getState()), before);
});

test('local exits match all 44 directional gates, even if a locked destination has been visited', () => {
  let count = 0;
  for (const id of WORLD_SCENE_IDS) {
    const state = at(id, { visitedScenes: WORLD_SCENE_IDS });
    const entries = regionAccess(state);
    for (const door of getSceneDef(id).portals) {
      count++;
      const route = canUsePortal(state, door.id);
      const entry = entries[door.targetScene];
      assert.equal(route.targetScene, door.targetScene);
      assert.equal(entry.kind, route.allowed ? 'walk' : 'closed');
      assert.equal(entry.portalId, route.allowed ? door.id : undefined);
      assert.equal(entry.cost, route.timeCost);
    }
    for (const entry of Object.values(entries)) {
      assert.ok([...entry.hint].length <= UI_LIMITS.detail);
      if (entry.kind === 'closed') {
        assert.doesNotMatch(entry.hint, /秘窟|古洞|石匣|茶楼|密信|石傀|妖狼|妖将|三灯/);
      }
    }
  }
  assert.equal(count, 44);
  const open = at('mist-cave', { cave: { cleared: true } });
  assert.equal(regionAccess(open)['hidden-grotto'].kind, 'walk');
  assert.equal(regionAccess(open)['river-pier'].kind, 'walk');
});

test('only eligible visited places offer paid fast travel, including reverse one-way shortcuts', () => {
  const known = at('river-pier', { unlockedScenes: WORLD_SCENE_IDS });
  assert.equal(canFastTravel(known, 'herb-slope').allowed, true);
  assert.equal(regionAccess(known)['herb-slope'].kind, 'closed');
  const visited = at('river-pier', { visitedScenes: WORLD_SCENE_IDS });
  const entries = regionAccess(visited);
  for (const id of ['herb-slope', 'mist-cave']) {
    const cost = canFastTravel(visited, id).timeCost;
    assert.equal(entries[id].kind, 'fast');
    assert.equal(entries[id].cost, cost);
    assert.ok(entries[id].hint.includes(String(cost)));
    assert.equal(entries[id].portalId, undefined);
  }
  assert.equal(entries['hidden-grotto'].kind, 'closed');
  assert.equal(entries['ferry-deck'].kind, 'closed');
  assert.equal(entries['south-street'].kind, 'walk');
});

test('the street always sends the player to the checkpoint, warning only of pending losses', () => {
  for (const gate of ['open', 'token']) {
    for (const noodle of ['open', 'saved']) {
      for (const herb of ['open', 'saved']) {
        const state = at('south-street', { gust: { gate, noodle, herb }, visitedScenes: WORLD_SCENE_IDS });
        const entry = regionAccess(state)['river-pier'];
        assert.equal(entry.kind, 'walk');
        assert.equal(entry.portalId, 'to-river-pier');
        assert.equal(entry.hint.includes('过哨'), gate === 'open');
        assert.equal(entry.hint.includes('烧焦'), noodle === 'open');
        assert.equal(entry.hint.includes('药包'), herb === 'open');
        assert.ok([...entry.hint].length <= UI_LIMITS.detail);
      }
    }
  }
});

test('no remote interaction during other screens, combat, dialogue, panels, or a day transition', () => {
  const state = at('south-street', { visitedScenes: WORLD_SCENE_IDS });
  for (const lock of [
    { screen: 'menu' },
    { hero: null },
    { combat: { active: true } },
    { activeDialog: {} },
    { openPanel: 'worldmap' },
    { dayTransition: { seq: 1 } },
  ]) {
    assert.ok(Object.values(regionAccess({ ...state, ...lock })).every((e) => e.kind === 'closed'));
  }
});
