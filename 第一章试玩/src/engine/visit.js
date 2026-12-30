import { BASE_STATS } from '../core/inventory.js';
import { CART } from '../core/gust.js';
import { isNpcActiveAt } from '../core/clock.js';
import { NPC_SCHEDULES } from '../core/quests/world-graph.js';
import { SCENES, getSceneSpawn } from './scenes.js';

// The menu tour borrows the stage and navigator, never the live hero or story.
// An uneventful street still needs its cart at the footprint in scenes.js.
const street = { screen: 'play', story: { scene: 'south-street', gust: { bells: 0 } } };
const streetProps = { cart: { x: CART.park, y: CART.restY } };

export function createVisit({ stage, getNav, audio, visitGround }) {
  let scene, nav, hero, outfit, slot, quiet;
  let moving = false;
  let path = [];
  let obstacles = [];
  let visibleHotspots = {};
  let waiting;
  let marker;

  function stop() {
    path = [];
    marker = null;
    moving = false;
  }

  function updateResidents(timeSlot) {
    slot = timeSlot;
    visibleHotspots = {};
    obstacles = [];
    waiting = null;
    const schedule = { slot };
    for (const h of scene.hotspots) {
      const radius = h.obstacleRadius;
      const slots = NPC_SCHEDULES[h.id]?.slots ?? h.schedule;
      let visible =
        h.kind !== 'enemy' &&
        h.id !== 'farewell-guest' &&
        h.id !== 'deck-farewell' &&
        isNpcActiveAt(slots, schedule);
      // On a time change, let the traveller leave an occupied stall before
      // its merchant appears, instead of pushing the traveller across the lane.
      if (visible && radius > 0 && Math.hypot(hero.x - h.x, hero.y - h.y) < radius) {
        visible = false;
        waiting = h;
      }
      visibleHotspots[h.id] = { visible };
      if (visible && radius > 0) obstacles.push({ x: h.x, y: h.y, r: radius });
    }
    const goal = path.at(-1);
    if (goal) path = nav.findPath(hero.x, hero.y, goal.x, goal.y, obstacles);
  }

  function enter(
    sceneId,
    { gender = 'male', robe = 'bamboo', heart = null, timeSlot = 'morning', reducedMotion = false } = {},
  ) {
    if (!Object.hasOwn(SCENES, sceneId)) throw new RangeError('未知地点');
    stop();
    scene = SCENES[sceneId];
    nav = getNav(sceneId);
    outfit = { gender, robe, heart };
    quiet = reducedMotion;
    hero = getSceneSpawn(sceneId);
    updateResidents(timeSlot);
    Object.assign(hero, nav.nearestWalkable(hero.x, hero.y, obstacles));
    stage.vfx.clear();
    stage.resetActorAnim(hero.x, hero.y);
    audio?.setScene(sceneId);
  }

  function click({ x, y }) {
    if (!hero || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    stop();
    // Far-off scenery has no nearby floor. Avoid the navigator's spawn fallback.
    const goal = nav.nearestWalkable(x, y, obstacles);
    if (Math.hypot(goal.x - x, goal.y - y) > 220) return false;
    path = nav.findPath(hero.x, hero.y, goal.x, goal.y, obstacles);
    marker = path.at(-1);
    return path.length > 0;
  }

  function tick({ dt, clock, dx = 0, dy = 0, fast, timeSlot = slot, reducedMotion = quiet }) {
    if (!hero) return;
    quiet = reducedMotion;
    if (dx || dy) stop();
    if (
      timeSlot !== slot ||
      (waiting && Math.hypot(hero.x - waiting.x, hero.y - waiting.y) >= waiting.obstacleRadius)
    ) {
      updateResidents(timeSlot);
    }
    if (marker) {
      stage.vfx.pushEvent({ type: 'move', ...marker }, clock, quiet);
      marker = null;
    }

    const speed = BASE_STATS.speed * (fast ? 1.5 : 1);
    const step =
      dx || dy
        ? nav.stepKeyboard(hero.x, hero.y, dx, dy, speed, dt, obstacles)
        : nav.stepPath(hero.x, hero.y, path, speed, dt, obstacles);
    moving = step.moving;
    hero = {
      x: step.x,
      y: step.y,
      facing: Math.abs(step.dx) > 0.05 ? Math.sign(step.dx) : hero.facing,
    };
    stage.render({
      sceneId: scene.id,
      clock,
      timeSlot,
      reducedMotion,
      ...outfit,
      hero,
      heroMoving: moving,
      visibleHotspots,
      drawFieldGround:
        scene.id === 'south-street' && visitGround
          ? (ctx) => visitGround(ctx, street, quiet ? 0 : clock, streetProps)
          : null,
      onFootstep: () => audio?.playFootstep(scene.surface),
    });
  }

  const position = () => (hero ? { x: hero.x, y: hero.y, moving } : null);
  return { enter, click, tick, stop, position };
}
