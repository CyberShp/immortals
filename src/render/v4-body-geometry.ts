/** Presentation collision measured against the delivered v4 art; layout JSON stays authoritative. */
export type BodyPoint = [number, number];

// Back/west roof overhangs in the baked main-platform art. The front stair/door
// boundaries are deliberately unchanged, so the valid approaches remain open.
export const V4_BUILDING_BODY_UV = {
  hall: [22.6, 30.423, -9, -0.443],
  dorm_yard: [30.9, 38.799, -6.65, 1.456],
  room_walls: [47.16, 49.56, -8.6, -5.7],
} as const;

// Outline includes the lid, handles and feet, read in east_platform_v1b image
// pixels (origin 3580,1203). A floor circle alone leaves the whole lid walkable.
export const V4_FURNACE_BODY_LOCAL: BodyPoint[] = [
  [738, 320],
  [772, 300],
  [817, 269],
  [846, 280],
  [861, 300],
  [919, 300],
  [922, 330],
  [902, 378],
  [906, 416],
  [854, 460],
  [800, 459],
  [750, 433],
];

export const V4_BRAZIER = { center: [51.1, -5.9] as BodyPoint, radius: 0.2 };

/** Closed conservative polygon; unlike an inscribed polygon it cannot miss a circular rim. */
export function enclosingCircle(
  center: BodyPoint,
  radius: number,
  count = 48,
): BodyPoint[] {
  const r = radius / Math.cos(Math.PI / count);
  return Array.from({ length: count }, (_, i) => [
    center[0] + r * Math.cos((i * Math.PI * 2) / count),
    center[1] + r * Math.sin((i * Math.PI * 2) / count),
  ]);
}

/** Merge the charcoal brazier and furnace base so no point actor threads their narrow gap. */
export function convexHull(points: BodyPoint[]): BodyPoint[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: BodyPoint, a: BodyPoint, b: BodyPoint) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (ps: BodyPoint[]) => {
    const out: BodyPoint[] = [];
    for (const p of ps) {
      while (out.length >= 2 && cross(out.at(-2)!, out.at(-1)!, p) <= 0)
        out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

/** Ground contact body, independent of the sprite's height or animation frame. */
export const V4_FOOTPRINT = { halfWidth: 8, halfDepth: 4 } as const;
export const V4_FOOT_CORNERS: BodyPoint[] = [
  [-8, -4],
  [8, -4],
  [8, 4],
  [-8, 4],
];
/** Configuration-space obstacle for an axis-aligned ground body. */
export function inflateForFootprint(
  polygon: readonly BodyPoint[],
): BodyPoint[] {
  return convexHull(
    polygon.flatMap(([x, y]) =>
      V4_FOOT_CORNERS.map(([dx, dy]): BodyPoint => [x + dx, y + dy]),
    ),
  );
}
