import test from 'node:test';
import assert from 'node:assert/strict';
import { TIME_SLOTS } from '../src/core/clock.js';
import { SCENES } from '../src/engine/scenes.js';
import { createNavigator } from '../src/engine/navigation.js';
import { createVisit } from '../src/engine/visit.js';

function tour() {
  const navs = new Map();
  const getNav = (id) => {
    if (!navs.has(id)) navs.set(id, createNavigator(SCENES[id]));
    return navs.get(id);
  };
  let clock = 0,
    frame;
  const visit = createVisit({
    getNav,
    stage: {
      vfx: { clear() {}, pushEvent() {} },
      resetActorAnim() {},
      render(next) {
        frame = next;
      },
    },
    visitGround: (ctx, state, t, props) => ({ state, t, props }),
  });
  const tick = (options = {}) => {
    clock += 1 / 30;
    visit.tick({ dt: 1 / 30, clock, ...options });
    return frame;
  };
  function walk(target) {
    assert.ok(visit.click(target));
    for (let i = 0; i < 360; i++) {
      const { sceneId, hero, heroMoving, visibleHotspots } = tick();
      assert.ok(getNav(sceneId).isWalkable(hero.x, hero.y), sceneId);
      for (const h of SCENES[sceneId].hotspots) {
        if (!visibleHotspots[h.id].visible || !h.obstacleRadius) continue;
        assert.ok(Math.hypot(hero.x - h.x, hero.y - h.y) >= h.obstacleRadius, h.id);
      }
      if (!heroMoving) return hero;
    }
    assert.fail('Path did not finish');
  }
  return { ...visit, tick, walk, getNav };
}

test('free visits use the 16 scene floors, reach every exit at all four hours and stay local', () => {
  const t = tour();
  assert.equal(Object.keys(SCENES).length, 16);
  for (const scene of Object.values(SCENES)) {
    for (const timeSlot of TIME_SLOTS) {
      for (const p of scene.portals) {
        t.enter(scene.id, { gender: 'female', robe: 'snowrobe', timeSlot });
        const frame = t.tick();
        assert.ok(t.getNav(scene.id).isWalkable(frame.hero.x, frame.hero.y));
        assert.equal(frame.gender, 'female');
        assert.equal(frame.robe, 'snowrobe');
        assert.equal(frame.timeSlot, timeSlot);
        for (const h of scene.hotspots) {
          if (h.kind === 'enemy' || h.id === 'farewell-guest' || h.id === 'deck-farewell')
            assert.equal(frame.visibleHotspots[h.id].visible, false);
        }
        const { x, y } = t.walk(p);
        assert.ok(Math.hypot(x - p.x, y - p.y) <= p.triggerRadius, scene.id + '/' + p.id);
        assert.equal(t.tick().sceneId, scene.id);
      }
    }
  }
});

test('manual movement and stop both interrupt walking, with no stale click across visits', () => {
  const t = tour();
  t.enter('courtyard');
  const start = t.position();
  const goal = { x: 760, y: 520 };
  assert.ok(t.click(goal));
  assert.ok(t.tick({ dx: -1, dy: -1 }).hero.x < start.x);
  const { x, y } = t.position();
  t.tick();
  assert.deepEqual(t.position(), { x, y, moving: false });
  assert.ok(t.click(goal));
  t.tick({ fast: true });
  assert.ok(t.position().x - x > 8);
  t.stop();
  const stopped = t.position();
  t.tick();
  assert.deepEqual(t.position(), stopped);
  assert.ok(t.click(goal));
  t.enter('south-street', { reducedMotion: true });
  const street = t.tick();
  assert.deepEqual(street.hero, SCENES['south-street'].spawns.default);
  const { props, t: time } = street.drawFieldGround(null);
  assert.equal(time, 0);
  assert.ok(!t.getNav('south-street').isWalkable(props.cart.x, props.cart.y));
});

test('a night merchant waits for a visitor to step clear when the time changes', () => {
  const t = tour();
  t.enter('craft-lane');
  const merchant = SCENES['craft-lane'].hotspots.find((h) => h.id === 'night-merchant');
  t.walk(merchant);
  const before = t.position();
  const night = t.tick({ timeSlot: 'night' });
  assert.deepEqual(t.position(), before);
  assert.equal(night.visibleHotspots[merchant.id].visible, false);
  t.walk(SCENES['craft-lane'].spawns.default);
  const after = t.tick();
  assert.equal(after.visibleHotspots[merchant.id].visible, true);
  assert.equal(after.visibleHotspots.alchemist.visible, false);
});
