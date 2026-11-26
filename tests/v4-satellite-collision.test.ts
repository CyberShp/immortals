import { it, expect, vi, afterEach } from 'vitest';
import { v4Walkable, type P } from '../src/render/world-v4';
afterEach(() => vi.unstubAllGlobals());
it('blocks independently measured satellite rails, racks and dummies, including the former watch foot', () => {
  const south: P[] = [
    [888, 385],
    [661, 490],
    [1076, 365],
    [1304, 451],
    [1080, 631],
    [1184, 584],
    [1281, 543],
  ];
  const east: P[] = [
    [294, 493],
    [390, 530],
    [624, 606],
    [1180, 360],
  ];
  for (const p of south)
    expect(v4Walkable([p[0] + 188, p[1] + 1302]), `south ${p}`).toBe(false);
  for (const p of east)
    expect(v4Walkable([p[0] + 3580, p[1] + 1203]), `east ${p}`).toBe(false);
});
it('all configured satellite jobs and show positions remain registered, walkable and reachable', async () => {
  vi.stubGlobal('location', { search: '?world=v4' });
  vi.resetModules();
  const s = await import('../src/render/v4-spots');
  const w = await import('../src/render/world');
  const v = await import('../src/render/world-v4');
  for (const spot of [...s.satelliteSpots, ...s.stages]) {
    expect(
      w.worldMap.spots.some((p) => p.id === spot.id),
      `dropped ${spot.id}`,
    ).toBe(true);
    expect(v.v4Walkable(spot.point), spot.id).toBe(true);
    const path = w.findPath(v.v4Spawn, spot.point);
    expect(path.length, spot.id).toBeGreaterThan(1);
    for (let i = 1; i < path.length; i++)
      expect(w.lineClear(path[i - 1], path[i]), spot.id).toBe(true);
  }
  expect(s.stages.find((p) => p.id === 'S_WATCH_2')!.point).toEqual([
    1120, 1720,
  ]);
});
