import { it, expect } from 'vitest';
import { resourceChanges } from '../src/display/activity';
it('reports net settlement including costs and no invented gains', () => {
  const before = { stone: 80, herb: 15, pill: 0, reputation: 5 };
  expect(
    resourceChanges(before, { ...before, stone: 75, herb: 5, pill: 1 }),
  ).toEqual(['灵石 -5', '灵草 -10', '丹药 +1']);
  expect(resourceChanges(before, before)).toEqual([]);
});
