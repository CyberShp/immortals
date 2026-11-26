import { it, expect } from 'vitest';
import { journey, buildingHint, decisionChanges } from '../src/display/journey';
import {
  createWorld,
  build,
  step,
  resolveEvent,
  defaultOption,
} from '../src/sim/world';
import { loadData } from '../src/sim/data';
it('initial elder is not a new breakthrough; hints track real costs and construction', () => {
  const w = createWorld(42, loadData());
  expect(journey(w).every((g) => !g.done)).toBe(true);
  expect(buildingHint(w, 'B_GARDEN')).toContain('已满足');
  w.resources.stone = 0;
  expect(buildingHint(w, 'B_GARDEN')).toContain('40');
  expect(buildingHint(w, 'B_ALCHEMY')).toContain('先建成药圃');
  w.resources.stone = 80;
  build(w, 'B_GARDEN');
  expect(buildingHint(w, 'B_GARDEN')).toContain('营造中');
});
it('read-only progress survives serialization and consumed pills do not erase first production', () => {
  const w = createWorld(7, loadData());
  w.flags.firstPill = 20;
  w.resources.pill = 0;
  const before = JSON.stringify(w);
  expect(journey(w).find((g) => g.id === 'pill')?.done).toBe(true);
  expect(journey(JSON.parse(before))).toEqual(journey(w));
  expect(JSON.stringify(w)).toBe(before);
});
it('actual outcome reports both losses and gains', () => {
  const before = createWorld(0, loadData()),
    after = structuredClone(before);
  after.resources.pill--;
  after.disciples[0].realm.xp -= 20;
  after.disciples[0].needs.mood -= 10;
  const lines = decisionChanges(before, after).join(' ');
  expect(lines).toContain('丹药 -1');
  expect(lines).toContain('修为 -20');
  expect(lines).toContain('心境 -10');
});
it('multiple seeds can progress through the existing six-round economy without mutating via hints', () => {
  for (const seed of [0, 7, 42]) {
    const w = createWorld(seed, loadData());
    for (let t = 0; t < 180; t++) {
      step(w);
      for (const e of [...w.events]) {
        const o = defaultOption(w, e);
        if (o >= 0) resolveEvent(w, e.id, o);
      }
      const before = JSON.stringify(w);
      journey(w);
      expect(JSON.stringify(w)).toBe(before);
    }
    expect(journey(w).filter((g) => g.done).length).toBeGreaterThanOrEqual(3);
  }
});
