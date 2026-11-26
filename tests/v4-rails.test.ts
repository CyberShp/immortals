import { expect, it } from 'vitest';
import sharp from 'sharp';
import rails from '../src/render/v4-rail-bodies.json';
import fg from '../src/render/world-v4-foreground.json';
import { V4, contains, v4Walkable, type P } from '../src/render/world-v4';
it('railing colliders cover actual full-canvas alpha in world coordinates, not out-of-bounds decoys', async () => {
  expect(rails).toHaveLength(18);
  for (const rail of rails) {
    const f = fg.objects.find((o) => o.filename === rail.id + '.png')!;
    const [x0, y0, x1, y1] = f.bbox;
    for (const [x, y] of rail.polygon) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(V4.width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(V4.height);
      expect(x).toBeGreaterThanOrEqual(x0 + 342 - 6);
      expect(x).toBeLessThanOrEqual(x1 + 342 + 6);
      expect(y).toBeGreaterThanOrEqual(y0 + 200 - 3);
      expect(y).toBeLessThanOrEqual(y1 + 200 + 3);
    }
    const { data, info } = await sharp(
      `public/assets/world-v4/fg/${rail.id}.webp`,
    )
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let checked = 0;
    for (let y = y0; y < y1; y += 3)
      for (let x = x0; x < x1; x += 3) {
        if (data[(y * info.width + x) * 4 + 3] < 8) continue;
        const p: P = [x + 342, y + 200];
        expect(contains(p, rail.polygon as P[]), `${rail.id} ${p}`).toBe(true);
        expect(v4Walkable(p), `${rail.id} ${p}`).toBe(false);
        checked++;
      }
    expect(checked).toBeGreaterThan(30);
  }
});

it('foreground lamp and pine bases are solid while railing depth uses local feet', async () => {
  const { v4PropBodies } = await import('../src/render/world-v4');
  const depths = (await import('../src/render/v4-rail-depth.json')).default;
  expect(v4PropBodies).toHaveLength(7);
  for (const f of fg.objects.filter(
    (f) =>
      f.filename.startsWith('array_lamp_') || f.filename === 'gate_pine.png',
  )) {
    const p = f.root_or_contact_point!;
    expect(v4Walkable([p[0] + 342, p[1] + 200]), f.filename).toBe(false);
  }
  for (const d of depths) {
    const f = fg.objects.find(
      (f) => 'world-v4/fg/' + f.filename.replace('.png', '.webp') === d.file,
    )!;
    expect(d.strips.reduce((n, s) => n + s.width, 0)).toBe(
      f.bbox[2] - f.bbox[0],
    );
    expect(new Set(d.strips.map((s) => s.baseline)).size).toBeGreaterThan(1);
    const { data, info } = await sharp('public/assets/' + d.file)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    for (const s of d.strips) {
      let bottom = -1;
      for (let y = f.bbox[1]; y < f.bbox[3]; y++)
        for (let x = f.bbox[0] + s.x; x < f.bbox[0] + s.x + s.width; x++)
          if (data[(y * info.width + x) * 4 + 3] >= 8) bottom = y;
      expect(s.baseline).toBe(
        bottom < 0 ? f.sort_baseline_y_world : bottom + 200,
      );
    }
  }
});

it('cliff crown keeps source colors, leaves the road transparent and sorts ahead of its back path', async () => {
  const { data: crown, info } = await sharp(
    'public/assets/world-v4/props/cliff-pine-crown.png',
  )
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const source = await sharp(
    'public/assets/world-v4/main-platform/main_platform_v4refine_v3_3600x1920.webp',
  )
    .extract({ left: 1375, top: 1328, width: 160, height: 85 })
    .ensureAlpha()
    .raw()
    .toBuffer();
  let opaque = 0;
  for (let i = 0; i < crown.length; i += 4)
    if (crown[i + 3]) {
      opaque++;
      expect([...crown.subarray(i, i + 3)]).toEqual([
        ...source.subarray(i, i + 3),
      ]);
    }
  expect(opaque).toBeGreaterThan(2500);
  expect(opaque).toBeLessThan(info.width * info.height * 0.7);
  for (const [x, y] of [
    [0, 0],
    [159, 0],
    [159, 84],
    [80, 80],
  ])
    expect(crown[(y * 160 + x) * 4 + 3]).toBe(0);
  const { v4Layers } = await import('../src/render/world-v4');
  expect(
    v4Layers.find((l) => l.file.endsWith('cliff-pine-crown.png'))?.z,
  ).toBeGreaterThan(1607);
});
