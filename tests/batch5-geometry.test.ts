import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  contains,
  offset,
  rect,
  uv,
  v4AlchemyAnchor,
  v4Blocked,
  v4BodyPolygons,
  v4BridgeClearance,
  v4BridgeEdgeDistance,
  v4Fade,
  v4Layout,
  v4Nearest,
  v4PersonalSpacing,
  v4Queue,
  v4Route,
  v4Spawn,
  v4StandingRadius,
  v4Walkable,
  type P,
} from '../src/render/world-v4';

let world: typeof import('../src/render/world');
beforeAll(async () => {
  vi.stubGlobal('location', { search: '?world=v4' });
  vi.resetModules();
  world = await import('../src/render/world');
});
afterAll(() => vi.unstubAllGlobals());

function edgeDistance(p: P, a: P, b: P) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(
      1,
      ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy),
    ),
  );
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}

describe('batch 5 measured v4 bodies and bridge clearance', () => {
  it('blocks the former painted roof/body samples and the charcoal/furnace gap', () => {
    // Screen-art samples, independent of the new polygon vertices.
    const formerWalkable: P[] = [
      [23.04, -6.93],
      [27.27, -8],
      [30.21, -7.36],
      [31.2, -3.9],
      [35.2, -6.4],
      [47.18, -8.56],
      [48.47, -8.16],
      [49.99, -8.1],
      [51.52, -7.45],
      [51.1, -5.9],
      [51.18, -6.17],
    ];
    for (const p of formerWalkable)
      expect(v4Walkable(uv(...p)), p.join(',')).toBe(false);
    expect(v4Walkable(uv(50.45, -6.85))).toBe(false);
    expect(v4Walkable(v4AlchemyAnchor.stand)).toBe(true);
    expect(v4Walkable(uv(49.91, -6.85))).toBe(true);
  });

  it('has no occupied 4px runtime sample inside the measured bodies', () => {
    for (const body of v4BodyPolygons) {
      const xs = body.polygon.map((p) => p[0]),
        ys = body.polygon.map((p) => p[1]);
      let sampled = 0,
        walkable = 0;
      for (
        let y = Math.floor(Math.min(...ys) / 4) * 4 + 2;
        y <= Math.max(...ys);
        y += 4
      )
        for (
          let x = Math.floor(Math.min(...xs) / 4) * 4 + 2;
          x <= Math.max(...xs);
          x += 4
        ) {
          if (!contains([x, y], body.polygon)) continue;
          sampled++;
          walkable += Number(v4Walkable([x, y]));
        }
      expect(sampled, body.id).toBeGreaterThan(100);
      expect(walkable, body.id).toBe(0);
    }
  });

  it('keeps a full standing radius at both bridge sides and the gate piers', () => {
    for (const bridge of v4BridgeClearance) {
      const polygon = rect(bridge.full),
        xs = polygon.map((p) => p[0]),
        ys = polygon.map((p) => p[1]);
      let sampled = 0;
      for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y += 3)
        for (
          let x = Math.floor(Math.min(...xs));
          x <= Math.max(...xs);
          x += 3
        ) {
          const p: P = [x, y];
          if (!contains(p, polygon) || !v4Walkable(p)) continue;
          const edge = v4BridgeEdgeDistance(p).find((e) => e.id === bridge.id);
          if (!edge) continue;
          expect(edge.distance, `${bridge.id} ${p}`).toBeGreaterThanOrEqual(
            v4StandingRadius - 1e-6,
          );
          sampled++;
        }
      expect(sampled, bridge.id).toBeGreaterThan(100);
    }
  });

  it('reaches every live entrance/spot plus the tower through exact line-clear paths', () => {
    const tower = v4Nearest(
      offset(v4Layout.collision_px.door_points_px.tower),
      'tower-test',
      16,
    )!;
    const endpoints = [
      ...world.worldMap.slots.map((s) => s.entrance),
      ...world.worldMap.spots.map((s) => s.point),
      ...v4Queue,
      tower,
      world.coolWorld!.quarry,
      v4Fade,
      uv(49.91, -6.85),
    ];
    for (const endpoint of endpoints) {
      expect(world.walkable(endpoint), endpoint.join(',')).toBe(true);
      const path = world.findPath(v4Spawn, endpoint);
      expect(path.length, endpoint.join(',')).toBeGreaterThan(1);
      for (let i = 1; i < path.length; i++) {
        expect(world.lineClear(path[i - 1], path[i])).toBe(true);
        const a = path[i - 1],
          b = path[i],
          n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
        for (let k = 0; k <= n; k++) {
          const p: P = [
            a[0] + ((b[0] - a[0]) * k) / n,
            a[1] + ((b[1] - a[1]) * k) / n,
          ];
          expect(world.walkable(p), `route sample ${p}`).toBe(true);
        }
      }
    }
    // Longitudinal landing edges must remain connected; shrinking each rectangle
    // on all four sides creates an otherwise invisible 0.4-cell seam failure.
    expect(world.lineClear(uv(43.76, -4.3), uv(47.5, -4.3))).toBe(true);
    for (let i = 1; i < v4Route.length; i++)
      expect(world.lineClear(v4Route[i - 1], v4Route[i])).toBe(true);
    expect(
      world.worldMap.spots.find((s) => s.id === 'E_ALCH_FRONT')!.point,
    ).toEqual(v4AlchemyAnchor.stand);
    expect(
      world.worldMap.slots.find((s) => s.id === 'B_ALCHEMY')!.entrance,
    ).toEqual(v4AlchemyAnchor.stand);
  });

  it('routes around the merged furnace body instead of cutting the blocked gap', () => {
    const a = uv(50.25, -6.85),
      b = uv(52.6, -6.85);
    expect(world.lineClear(a, b)).toBe(false);
    const path = world.findPath(a, b);
    expect(path.length).toBeGreaterThan(2);
    for (let i = 1; i < path.length; i++)
      expect(world.lineClear(path[i - 1], path[i])).toBe(true);
  });

  it('keeps all four queue feet clear of walls, each other, and every main-hall approach', () => {
    const hall = world.worldMap.slots.find((s) => s.id === 'B_HALL')!.entrance;
    const sources = [
      ...world.worldMap.slots
        .filter((s) => s.id !== 'B_HALL')
        .map((s) => s.entrance),
      ...world.worldMap.spots.map((s) => s.point),
      world.coolWorld!.quarry,
      v4Fade,
    ];
    const paths = sources.map((p) => world.findPath(p, hall));
    expect(paths.every((p) => p.length > 1)).toBe(true);
    expect(v4Queue).toHaveLength(4);
    for (const p of v4Queue) {
      expect(world.channelClearance(p, paths)).toBeGreaterThanOrEqual(
        v4PersonalSpacing,
      );
      for (const q of v4Queue.filter((q) => q !== p))
        expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThanOrEqual(
          v4PersonalSpacing,
        );
      for (const body of v4Blocked)
        for (let i = 0; i < body.polygon.length; i++)
          expect(
            edgeDistance(
              p,
              body.polygon[i],
              body.polygon[(i + 1) % body.polygon.length],
            ),
          ).toBeGreaterThanOrEqual(v4StandingRadius);
    }
  });
});
