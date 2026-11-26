import { it, expect, vi, afterEach } from 'vitest';
afterEach(() => vi.unstubAllGlobals());
it('garden work sites have actual routes through the aisle', async () => {
  vi.stubGlobal('location', { search: '?world=v4' });
  vi.resetModules();
  const v = await import('../src/render/world-v4');
  const w = await import('../src/render/world');
  for (const p of v.v4GardenWork) {
    const path = w.findPath(v.v4Spawn, p);
    expect(path.length).toBeGreaterThan(1);
    expect(path.at(-1)).toEqual(p);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
      for (let j = 0; j <= n; j++)
        expect(
          v.v4Walkable([
            a[0] + ((b[0] - a[0]) * j) / n,
            a[1] + ((b[1] - a[1]) * j) / n,
          ]),
        ).toBe(true);
    }
  }
});
it('presentation finishes a reserved job before accepting changed intent', async () => {
  vi.stubGlobal('location', { search: '?world=v4' });
  vi.resetModules();
  const { SpotPlanner } = await import('../src/render/v4-spots');
  const { createWorld } = await import('../src/sim/world');
  const { loadData } = await import('../src/sim/data');
  const w = createWorld(42, loadData()),
    p = new SpotPlanner();
  const d = w.disciples[0];
  p.plan(w, [d], new Map(), 0);
  const original = structuredClone(p.assignments.get(d.id));
  d.state.behavior = '休息';
  d.state.location = '居舍';
  p.plan(w, [d], new Map(), 1000);
  expect(p.assignments.get(d.id)?.key).toBe(original?.key);
  p.plan(w, [d], new Map(), 40000);
  expect(p.assignments.get(d.id)?.key).toBe('休息:居舍');
});

it('a delayed return cannot consume the next job dwell before physically arriving', async () => {
  vi.stubGlobal('location', { search: '?world=v4' });
  vi.resetModules();
  const { SpotPlanner } = await import('../src/render/v4-spots');
  const { v4Spawn } = await import('../src/render/world-v4');
  const { createWorld } = await import('../src/sim/world');
  const { loadData } = await import('../src/sim/data');
  const world = createWorld(42, loadData()),
    planner = new SpotPlanner();
  const d = world.disciples[0];
  d.state.behavior = '做工';
  d.state.location = '药圃';
  const positions = new Map([[d.id, v4Spawn]]);
  planner.plan(world, [d], positions, 0);
  const job = planner.assignments.get(d.id)!;
  const late = job.releaseAt! + 10000;
  d.state.behavior = '休息';
  d.state.location = '居舍';
  planner.plan(world, [d], positions, late);
  expect(planner.assignments.get(d.id)).toBe(job);
  positions.set(d.id, job.point);
  planner.plan(world, [d], positions, late + 1000);
  expect(job.arrivedAt).toBe(late + 1000);
  planner.plan(world, [d], positions, late + 30999);
  expect(planner.assignments.get(d.id)).toBe(job);
  planner.plan(world, [d], positions, late + 31001);
  expect(planner.assignments.get(d.id)?.key).toBe('休息:居舍');
  d.state.awayUntil = 100;
  planner.plan(world, [d], positions, late + 31002);
  expect(planner.assignments.has(d.id)).toBe(false);
});
