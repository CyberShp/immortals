import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createWorld } from '../src/sim/world';
import { loadData } from '../src/sim/data';

let spots: typeof import('../src/render/v4-spots');
let geometry: typeof import('../src/render/world-v4');
let navigation: typeof import('../src/render/world');
beforeAll(async () => {
  vi.stubGlobal('location', { search: '?world=v4' });
  vi.resetModules();
  spots = await import('../src/render/v4-spots');
  geometry = await import('../src/render/world-v4');
  navigation = await import('../src/render/world');
}, 30000);
afterAll(() => vi.unstubAllGlobals());

it('reserves the two actual garden stations independently of roster index and order', () => {
  const world = createWorld(42, loadData());
  const workers = [world.disciples[1], world.disciples[5]];
  for (const d of workers) {
    d.state.behavior = '做工';
    d.state.location = '药圃';
  }
  const before = JSON.stringify(world);
  const planner = new spots.SpotPlanner();
  planner.plan(world, world.disciples, new Map(), 0);
  const targets = workers.map((d) => planner.assignments.get(d.id)!.point);
  expect(targets[0]).not.toEqual(targets[1]);
  for (const point of targets) {
    expect(geometry.v4GardenWork).toContainEqual(point);
    const route = navigation.findPath(geometry.v4Spawn, point);
    expect(route.at(-1)).toEqual(point);
    expect(
      route.slice(1).every((p, i) => navigation.lineClear(route[i], p)),
    ).toBe(true);
  }
  const positions = new Map(
    [...planner.assignments].map(([id, a]) => [id, a.point]),
  );
  planner.plan(world, [...world.disciples].reverse(), positions, 1000);
  expect(workers.map((d) => planner.assignments.get(d.id)!.point)).toEqual(
    targets,
  );
  expect(JSON.stringify(world)).toBe(before);
});

it('waits when both garden stations are reserved and takes a released station', () => {
  const world = createWorld(42, loadData());
  const workers = world.disciples.slice(0, 3);
  for (const d of workers) {
    d.state.behavior = '做工';
    d.state.location = '药圃';
  }
  const planner = new spots.SpotPlanner();
  planner.plan(world, workers, new Map(), 0);
  const released = planner.assignments.get(workers[0].id)!.point;
  const waiting = planner.assignments.get(workers[2].id)!;
  expect(waiting.waitingSince).toBe(0);
  expect(geometry.v4GardenWork).not.toContainEqual(waiting.point);
  workers[0].state.awayUntil = 100;
  world.tick = 1;
  planner.plan(world, workers, new Map(), 10000);
  expect(planner.assignments.has(workers[0].id)).toBe(false);
  expect(planner.assignments.get(workers[2].id)?.point).toEqual(released);
  expect(planner.assignments.get(workers[2].id)?.waitingSince).toBeUndefined();
});

it('uses the existing two-tick fallback without assigning an overflow garden work point', () => {
  const world = createWorld(42, loadData());
  const workers = world.disciples.slice(0, 4);
  for (const d of workers) {
    d.state.behavior = '做工';
    d.state.location = '药圃';
  }
  const planner = new spots.SpotPlanner();
  planner.plan(world, workers, new Map(), 0);
  for (const d of workers.slice(2))
    expect(planner.assignments.get(d.id)?.waitingSince).toBe(0);
  world.tick = 1;
  planner.plan(world, workers, new Map(), 10000);
  for (const d of workers.slice(2))
    expect(planner.assignments.get(d.id)?.waitingSince).toBe(0);
  world.tick = 2;
  planner.plan(world, workers, new Map(), 20000);
  for (const d of workers.slice(2)) {
    const a = planner.assignments.get(d.id)!;
    expect(a.fallback).toBe(true);
    expect(a.waitingSince).toBeUndefined();
    expect(geometry.v4GardenWork).not.toContainEqual(a.point);
    expect(geometry.v4Walkable(a.point)).toBe(true);
  }
  const points = [...planner.assignments.values()].map((a) => a.point);
  expect(new Set(points.map((p) => JSON.stringify(p))).size).toBe(
    workers.length,
  );
});

it.each(['工地:B_ALCHEMY', '炼丹房'])(
  'shares the physical furnace reservation when %s is assigned first',
  (firstLocation) => {
    const world = createWorld(42, loadData());
    world.buildings.push({
      ...world.buildings[0],
      id: 'B_ALCHEMY',
      name: '炼丹房',
      level: 1,
    });
    const [first, second] = world.disciples;
    first.state.behavior = second.state.behavior = '做工';
    first.state.location = firstLocation;
    second.state.location =
      firstLocation === '炼丹房' ? '工地:B_ALCHEMY' : '炼丹房';
    const planner = new spots.SpotPlanner();
    planner.plan(world, [first], new Map(), 0);
    const held = planner.assignments.get(first.id)!.point;
    expect(held).toEqual(geometry.v4AlchemyAnchor.stand);
    world.tick = 1;
    planner.plan(
      world,
      [first, second],
      new Map([
        [first.id, held],
        [second.id, geometry.v4Spawn],
      ]),
      10000,
    );
    expect(planner.assignments.get(first.id)?.point).toEqual(held);
    expect(planner.assignments.get(second.id)?.waitingSince).toBe(1);
    expect(planner.assignments.get(second.id)?.point).not.toEqual(held);
    first.state.awayUntil = 100;
    world.tick = 2;
    planner.plan(world, [first, second], new Map(), 20000);
    expect(planner.assignments.get(second.id)?.waitingSince).toBeUndefined();
    expect(planner.assignments.get(second.id)?.point).toEqual(held);
  },
);
