import { it, expect } from 'vitest';
import { createWorld, step } from '../src/sim/world';
import { loadData } from '../src/sim/data';
import { observeWork } from '../src/display/activity';
it('observes without changing snapshots and rejects ambiguous event ticks', () => {
  const before = createWorld(42, loadData()),
    after = structuredClone(before);
  step(after);
  const frozen = JSON.stringify({ before, after });
  observeWork(before, after);
  expect(JSON.stringify({ before, after })).toBe(frozen);
  after.logs.push('event grant');
  expect(observeWork(before, after)).toEqual([]);
});
