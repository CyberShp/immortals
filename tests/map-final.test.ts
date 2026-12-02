import { avoidDiscipleHeads } from '../src/render/visibility';
import { expect, it } from 'vitest';
import {
  buildingLabelBox,
  compactMetrics,
  compactSlot,
  intersects,
  placeNames,
  regions,
} from '../src/render/layout';

// Seed 42 from the original 9b150da8 layout, captured before the fixed-cliff migration.
const oldMapScenes = [
  {
    tick: 0,
    points: [
      { name: '陆青崖', x: 181, y: 300, row: 0, height: 48 },
      { name: '沈墨', x: 215, y: 300, row: 0, height: 48 },
      { name: '白芷', x: 249, y: 300, row: 0, height: 48 },
      { name: '苏小禾', x: 181, y: 280, row: 1, height: 48 },
      { name: '钱多多', x: 215, y: 280, row: 1, height: 48 },
      { name: '林守拙', x: 249, y: 280, row: 1, height: 48 },
    ],
    labels: [
      ['B_HALL', '主殿 Lv1'],
      ['B_DORM', '弟子居舍 Lv1'],
      ['B_GARDEN', '药圃预留位'],
      ['B_MEDIT', '静修室预留位'],
      ['B_ALCHEMY', '炼丹房预留位'],
    ],
  },
  {
    tick: 60,
    points: [
      { name: '陆青崖', x: 368, y: 66, row: 0, height: 48 },
      { name: '沈墨', x: 268, y: 185, row: 0, height: 48 },
      { name: '白芷', x: 402, y: 66, row: 0, height: 48 },
      { name: '苏小禾', x: 302, y: 185, row: 0, height: 48 },
      { name: '钱多多', x: 195, y: 90, row: 0, height: 48 },
      { name: '林守拙', x: 215, y: 300, row: 0, height: 48 },
    ],
    labels: [
      ['B_HALL', '主殿 Lv1'],
      ['B_DORM', '弟子居舍 Lv1'],
      ['B_GARDEN', '药圃 Lv1'],
      ['B_MEDIT', '静修室 Lv1'],
      ['B_ALCHEMY', '炼丹房预留位'],
    ],
  },
];

it.each(oldMapScenes)(
  'legacy tick $tick names avoid all building labels and stay within 18px of their owner',
  ({ points, labels }) => {
    const buildings = labels.map(([id, text]) => buildingLabelBox(id, text));
    const names = placeNames(points, buildings);
    expect(names.length).toBeGreaterThan(0);
    names.forEach((box, i) => {
      [...buildings, ...names.slice(i + 1)].forEach((other) =>
        expect(intersects(box, other), points[i].name).toBe(false),
      );
      const p = points[i];
      expect(
        Math.hypot(
          box.x + box.width / 2 - p.x,
          box.y + box.height / 2 - (p.y - (p.row ? 48 : 0)),
        ),
        p.name,
      ).toBeLessThanOrEqual(18);
      if (p.row) {
        expect(Math.abs(box.x + box.width / 2 - p.x)).toBeLessThanOrEqual(12);
        expect(p.y - 48 - box.y - box.height).toBeGreaterThanOrEqual(2);
        expect(p.y - 48 - box.y - box.height).toBeLessThanOrEqual(4);
      }
    });
  },
);
it.each([
  [480, 270],
  [450, 180],
  [320, 100],
])('compact markers retain CSS size in %ix%i canvas', (width, height) => {
  const m = compactMetrics(width, height);
  expect(m.diameter * m.scale).toBeCloseTo(14);
  expect(m.fontSize * m.scale).toBeCloseTo(11);
  const points = Array.from({ length: 6 }, (_, i) =>
    compactSlot(regions.空地, i, 6, m.spacing),
  );
  points
    .slice(1)
    .forEach((p, i) => expect((p.x - points[i].x) * m.scale).toBeCloseTo(16));
});

it('building labels rise at most 20 and fade when any head still overlaps', () => {
  const box = { x: 0, y: 30, width: 80, height: 30 };
  expect(avoidDiscipleHeads(box, [])).toEqual({ box, rise: 0, alpha: 1 });
  const head = { x: 10, y: 45, width: 20, height: 25 };
  const raised = avoidDiscipleHeads(box, [head]);
  expect(raised.rise).toBe(15);
  expect(raised.alpha).toBe(1);
  expect(intersects(raised.box, head)).toBe(false);
  const blocked = avoidDiscipleHeads(box, [
    head,
    { x: 0, y: 0, width: 20, height: 50 },
  ]);
  expect(blocked.rise).toBe(20);
  expect(blocked.alpha).toBe(0);
  expect(avoidDiscipleHeads(box, []).alpha).toBe(1);
});
