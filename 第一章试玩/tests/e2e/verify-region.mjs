// Run against the delivered offline file by default, or a Vite preview URL (#tour).
import assert from 'node:assert/strict';
import { launchBrowser } from './cdp.mjs';
import { WORLD_SCENE_IDS } from '../../src/core/quests/world-graph.js';

const url = new URL(process.env.REGION_URL || '../../output/江城漫游.html', import.meta.url);
const offline = url.protocol === 'file:';
const directInner = url.hash === '#inner';
const directNorth = url.hash === '#north' || (offline && !url.hash);
const canvas = process.argv.includes('--canvas');
const read = () => window.__CHAPTER1_DEBUG__.getRegion();
const progress = () => {
  const { screen, story, hero, clock, inventory, journal } = window.__CHAPTER1_DEBUG__.getState();
  return { screen, story, hero, clock, inventory, journal, saves: JSON.stringify(localStorage) };
};
const b = await launchBrowser({ disableWebGL: canvas });

async function boot(page) {
  await b.goto(page.href, { waitUntilLoadMs: 30000 });
  await b.waitForFn(() => window.__CHAPTER1_DEBUG__?.isBooted(), { timeout: 30000 });
  if (offline) assert.equal(await b.evaluate(() => window.__OFFLINE_MODE__), true);
  const mode = await b.evaluate(() => window.__CHAPTER1_DEBUG__.getRendererMode());
  assert.equal(mode, canvas ? 'canvas2d' : 'webgl2');
  console.log('PASS', mode, page.hash || 'direct');
}

// A local scene or lookout may still report the entrance it came from.
async function waitAt(district, id, overview = true) {
  await b.waitForFn(
    ([area, place]) => {
      const r = window.__CHAPTER1_DEBUG__.getRegion();
      return r?.preview && r.district === area && r.near === place && !r.local && !r.activity && !r.loading && !r.moving;
    },
    { label: 'arrival at ' + district + '/' + id, timeout: 25000 }, [district, id],
  );
  await waitForView(overview, id);
  const { x, y } = await b.evaluate(read);
  assert.ok(Number.isFinite(x) && Number.isFinite(y), id);
  return [x, y];
}

async function waitForView(overview, label) {
  await b.waitForFn(
    (expected) => window.__CHAPTER1_DEBUG__.getRegion()?.overview === expected,
    { label: (overview ? 'overview ' : 'follow camera ') + label, timeout: 3000 }, overview,
  );
}

async function toggleView(overview) {
  assert.equal((await b.evaluate(read)).overview, !overview);
  await b.pressKey('KeyV');
  await waitForView(overview, 'after V');
}

async function walk(district, id) {
  assert.equal((await b.evaluate(read)).overview, true, 'overview before clicking ' + id);
  await b.clickTestId('region-place-' + id);
  await b.keyDown('ShiftLeft');
  try {
    return await waitAt(district, id);
  } finally {
    await b.keyUp('ShiftLeft');
  }
}

async function visit(district, id, exitKey) {
  const start = await walk(district, id);
  await b.pressKey('KeyE');
  await b.waitForFn(
    ([area, place]) => {
      const r = window.__CHAPTER1_DEBUG__.getRegion();
      return r?.district === area && (area === 'city' ? r.local : r.activity) === place;
    },
    { label: 'enter ' + id }, [district, id],
  );
  await b.pressKey(exitKey);
  assert.deepEqual(await waitAt(district, id), start, id + ' must return to the same foot position');
  console.log('PASS', id, exitKey, ...start);
}

async function innerStops() {
  await visit('inner', 'inner-sword', 'Escape');
  await visit('inner', 'inner-herb', 'KeyE');
  await visit('inner', 'inner-stele', 'Escape');
  await visit('inner', 'inner-tower', 'KeyE');
  await visit('inner', 'inner-forge', 'KeyE');
  await visit('inner', 'inner-ferry', 'Escape');
}

async function westernStops() {
  await visit('west', 'west-gate', 'Escape');
  await visit('west', 'west-sword', 'KeyE');
  await visit('west', 'west-ward', 'Escape');
  await visit('west', 'west-lamps', 'KeyE');
}

// Walk slightly off the marker. Always restoring the default portal coordinates
// would otherwise also pass a round trip between two perfectly centred markers.
async function stepEast(district, id, [x]) {
  await b.keyDown('ArrowRight');
  try {
    await b.waitForFn(
      (start) => window.__CHAPTER1_DEBUG__.getRegion().x > start,
      { label: 'one step east of ' + id, timeout: 2000, interval: 1 }, x,
    );
  } finally {
    await b.keyUp('ArrowRight');
  }
  return waitAt(district, id);
}

async function roundTrip(from, gate, to, destination, overview) {
  const start = await stepEast(from, gate, await walk(from, gate));
  if (!overview) await toggleView(false);
  await b.pressKey('KeyE');
  const far = await waitAt(to, destination, overview);
  await b.pressKey('KeyE');
  assert.deepEqual(await waitAt(from, gate, overview), start, 'cross back to ' + gate);
  await b.pressKey('KeyE');
  assert.deepEqual(await waitAt(to, destination, overview), far, 'repeat entrance to ' + destination);
  if (!overview) await toggleView(true);
  return start;
}

async function crossing(end) {
  const cityGate = 'west-' + end;
  const east = 'inner-east-' + end;
  const west = 'inner-west-' + end;
  const westGate = 'east-' + end;
  const overview = end === 'tea';
  const cityStart = await roundTrip('city', cityGate, 'inner', east, overview);
  if (end === 'tea') await innerStops();
  const innerStart = await roundTrip('inner', west, 'west', westGate, overview);
  if (end === 'tea') await westernStops();
  else await walk('west', 'west-gate');

  // Escape needs both original positions, even after leaving the entrance behind.
  await b.pressKey('Escape');
  assert.deepEqual(await waitAt('inner', west), innerStart, 'escape to ' + west);
  await b.pressKey('Escape');
  assert.deepEqual(await waitAt('city', cityGate), cityStart, 'escape to ' + cityGate);
  console.log('PASS', cityGate, '↔', east, 'and', west, '↔', westGate, 'with both returns');
}

try {
  // Large inline images exceed the driver's WebSocket frame limit for Network events.
  if (offline) await b.send('Network.disable');
  await boot(url);
  const initial = await b.evaluate(progress);
  if (directInner || directNorth) {
    await waitAt(directInner ? 'inner' : 'north', directInner ? 'inner-stele' : 'north-stage', false);
    await b.pressKey('Escape');
  }
  await waitAt('city', 'south-street', false);
  await toggleView(true);
  await crossing('tea');
  await crossing('quay');
  assert.deepEqual(await b.evaluate(progress), initial, 'inner or west visits changed the game');

  const route = [
    'south-street', 'courtyard', 'family-hall', 'academy-hall', 'tea-house', 'craft-lane', 'river-pier',
    'ferry-deck', 'moon-bridge', 'mist-cave', 'hidden-grotto', 'old-shrine', 'bamboo-woods',
    'cliff-pavilion', 'medicinal-valley', 'herb-slope',
  ];
  assert.deepEqual(new Set(route), new Set(WORLD_SCENE_IDS));
  for (const id of route) await visit('city', id, 'Escape');
  await b.pressKey('Escape');
  await b.waitForTestId('menu-tour');
  assert.equal(await b.evaluate(read), null);
  await b.clickTestId('menu-tour');
  await waitAt('city', 'south-street', false);
  assert.deepEqual(await b.evaluate(progress), initial, 'city visits changed the game');
  if (offline) {
    const external = await b.evaluate(() => performance.getEntriesByType('resource').some(r => /^https?:/.test(r.name)));
    assert.equal(external, false);
  }
  if (directInner || directNorth) {
    // A hash-only navigation would reuse the previous document and miss boot regressions.
    await b.goto('about:blank');
    await boot(new URL('#tour', url));
    await waitAt('city', 'south-street', false);
    assert.deepEqual(await b.evaluate(() => JSON.stringify(localStorage)), initial.saves);
  }
  assert.deepEqual(b.getErrors(), { consoleErrors: [], pageErrors: [], networkFailures: [] });
  console.log('PASS free tour, 3 districts, 4 crossings, both cameras, 10 lookouts, 16 interiors, menu and return');
} finally {
  await b.close();
}
