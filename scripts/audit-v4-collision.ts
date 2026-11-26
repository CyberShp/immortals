import type { P } from '../src/render/world-v4';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
Object.assign(globalThis, { location: { search: '?world=v4' } });
const v = await import('../src/render/world-v4');
const w = await import('../src/render/world');
const fg = (await import('../src/render/world-v4-foreground.json')).default;
const rows = [];
for (const f of fg.objects.filter((f) => f.filename.startsWith('rail_'))) {
  const [x0, y0, x1, y1] = f.bbox.map((n, i) => n + (i % 2 ? 200 : 342));
  const points: P[] = [];
  for (let y = y0 - 180; y <= y1 + 180; y += 4)
    for (let x = x0 - 180; x <= x1 + 180; x += 4)
      if (v.v4Walkable([x, y])) points.push([x, y]);
  const nearest = (target: P) =>
    points.reduce((a, b) =>
      Math.hypot(b[0] - target[0], b[1] - target[1]) <
      Math.hypot(a[0] - target[0], a[1] - target[1])
        ? b
        : a,
    );
  const from = nearest([x0, y0]),
    to = nearest([x1, y1]);
  const path = w.findPath(from, to);
  let invalid = 0,
    samples = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
    for (let j = 0; j <= n; j++) {
      samples++;
      invalid += +!v.v4Walkable([
        a[0] + ((b[0] - a[0]) * j) / n,
        a[1] + ((b[1] - a[1]) * j) / n,
      ]);
    }
  }
  rows.push({
    id: f.filename,
    from,
    to,
    path,
    samples,
    invalid,
    near: nearest([(x0 + x1) / 2, (y0 + y1) / 2]),
    camera: [(x0 + x1) / 2, (y0 + y1) / 2],
  });
}
const endpoints = [
  ...w.worldMap.slots.map((s) => ({ id: s.id, point: s.entrance })),
  ...w.worldMap.spots.map((s) => ({ id: s.id, point: s.point })),
];
const localRoutes = endpoints.map((e) => {
  const candidates: P[] = [];
  for (let y = e.point[1] - 60; y <= e.point[1] + 60; y += 10)
    for (let x = e.point[0] - 60; x <= e.point[0] + 60; x += 10)
      if (v.v4Walkable([x, y])) candidates.push([x, y]);
  const from =
    candidates.find(
      (p) =>
        Math.hypot(p[0] - e.point[0], p[1] - e.point[1]) > 45 &&
        w.findPath(p, e.point).length > 1,
    ) ?? e.point;
  const path = w.findPath(from, e.point);
  return {
    id: 'entry:' + e.id,
    from,
    to: e.point,
    path,
    camera: e.point,
    near: e.point,
  };
});
const bridges = [
  { id: 'bridge:east', from: v.uv(43.76, -4.3), to: v.uv(47.5, -4.3) },
  { id: 'bridge:south', from: v.uv(30.262, 9.2), to: v.uv(30.262, 12.6) },
].map((r) => ({
  ...r,
  path: w.findPath(r.from, r.to),
  camera: [(r.from[0] + r.to[0]) / 2, (r.from[1] + r.to[1]) / 2],
  near: r.to,
}));
const output = process.argv[2] ?? 'output/playwright/v4-collision/routes.json';
await mkdir(dirname(output), { recursive: true });
await writeFile(
  output,
  JSON.stringify({ rails: rows, endpoints, localRoutes, bridges }, null, 2),
);
console.log(
  rows.map((r) => ({
    id: r.id,
    segments: r.path.length - 1,
    samples: r.samples,
    invalid: r.invalid,
  })),
);
if (rows.some((r) => !r.path.length || r.invalid))
  throw Error('Rail routes failed');
