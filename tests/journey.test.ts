import { it, expect } from 'vitest';
import { journey, decisionChanges } from '../src/display/journey';
import {
  createWorld,
  setPolicy,
  step,
  resolveEvent,
  defaultOption,
} from '../src/sim/world';
import { loadData } from '../src/sim/data';
it('山门手札从弟子方针开始，记录亲历的筑基和山门事务', () => {
  const w = createWorld(42, loadData());
  expect(journey(w).find((g) => g.id === 'realm')?.done).toBe(false);
  expect(
    journey(w).every((g) => ['journal', 'roster'].includes(g.action)),
  ).toBe(true);
  setPolicy(w, w.disciples[0].id, '勤工');
  setPolicy(w, w.disciples[0].id, '均衡');
  expect(journey(w).find((g) => g.id === 'policy')?.done).toBe(true);
  expect(journey(w).find((g) => g.id === 'decision')?.done).toBe(false);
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
    setPolicy(w, w.disciples[0].id, '勤工');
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
