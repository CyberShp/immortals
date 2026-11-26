import { it, expect, vi, afterEach } from 'vitest';
import { inflateForFootprint } from '../src/render/v4-body-geometry';
import {
  v4Walkable,
  contains,
  v4Blocked,
  v4Nearest,
  v4Spawn,
  v4Circles,
  v4SegmentBlocked,
  type P,
} from '../src/render/world-v4';
import sharp from 'sharp';
afterEach(() => vi.unstubAllGlobals());
it('finite ground body rejects the user screenshot foot even though its center misses the old garden polygon', () => {
  const p: P = [2288, 1374];
  const garden = v4Blocked.find((b) => b.id === 'herb')!;
  expect(contains(p, garden.polygon)).toBe(false);
  expect(v4Walkable(p)).toBe(false);
  expect(v4Walkable([2288, 1360])).toBe(true);
  expect(v4Walkable(v4Spawn)).toBe(true);
  const safe = v4Nearest(p, 'reported-fence', 16)!;
  expect(safe).toBeDefined();
  expect(v4Walkable(safe)).toBe(true);
});
it('configuration-space expansion retains real width and depth instead of point occupancy', () => {
  const shape = inflateForFootprint([
    [10, 10],
    [20, 10],
    [20, 20],
    [10, 20],
  ]);
  expect(contains([3, 15], shape)).toBe(true);
  expect(contains([15, 7], shape)).toBe(true);
  expect(contains([1, 15], shape)).toBe(false);
  expect(contains([15, 5], shape)).toBe(false);
});
it('continuous route checks reject a body clipping a corner, including a long frame step', async () => {
  vi.stubGlobal('location', { search: '?world=v4' });
  vi.resetModules();
  const w = await import('../src/render/world');
  const a: P = [2200, 1310],
    b: P = [2390, 1390];
  expect(w.lineClear(a, b)).toBe(true);
  expect(w.lineClear(a, [2288, 1374])).toBe(false);
  const path = w.findPath(a, b);
  expect(path.length).toBeGreaterThan(1);
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1],
      q = path[i],
      n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]));
    for (let j = 0; j <= n; j++)
      expect(
        w.walkable([
          p[0] + ((q[0] - p[0]) * j) / n,
          p[1] + ((q[1] - p[1]) * j) / n,
        ]),
      ).toBe(true);
  }
});
it('garden fence foreground preserves original RGB and leaves open holes transparent', async () => {
  const { data, info } = await sharp(
    'public/assets/world-v4/props/garden-north-fence.png',
  )
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const original = await sharp(
    'public/assets/world-v4/main-platform/main_platform_v4refine_v3_3600x1920.webp',
  )
    .extract({ left: 1610, top: 960, width: 550, height: 330 })
    .ensureAlpha()
    .raw()
    .toBuffer();
  let n = 0;
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3]) {
      n++;
      expect([...data.subarray(i, i + 3)]).toEqual([
        ...original.subarray(i, i + 3),
      ]);
    }
  expect(n).toBeGreaterThan(3000);
  expect(n).toBeLessThan(info.width * info.height * 0.2);
  expect(data[3]).toBe(0);
});

it('sweeps the entire foot body against circular trunks, including grazing contacts', () => {
  const {
    center: [x, y],
    radius: r,
  } = v4Circles[0];
  expect(v4SegmentBlocked([x + r + 7.99, y - 20], [x + r + 7.99, y + 20])).toBe(
    true,
  );
  expect(v4SegmentBlocked([x + r + 8.01, y - 20], [x + r + 8.01, y + 20])).toBe(
    false,
  );
});
