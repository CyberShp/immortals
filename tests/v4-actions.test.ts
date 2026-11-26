import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { v4ActionEntries, v4ActionFrame } from '../src/render/v4-actions';
describe('v4 delivered actions', () => {
  it('loads every delivered frame', () => {
    for (const e of v4ActionEntries)
      expect(existsSync(`public/assets/${e.file}`)).toBe(true);
  });
  it('walks before arrival and works after arrival', () => {
    expect(v4ActionFrame('女', true, '做工', '', '炼丹房', 0, 0).action).toBe(
      'walk',
    );
    expect(v4ActionFrame('女', false, '做工', '', '炼丹房', 0, 0).action).toBe(
      'fan',
    );
    expect(v4ActionFrame('男', false, '做工', '', '药田', 0, 0).action).toBe(
      'plant',
    );
  });
  it('has all poses for both genders and fades after entering', () => {
    for (const g of ['男', '女'])
      for (const [b, s, l] of [
        ['修炼', '', ''],
        ['社交', '', ''],
        ['休息', '', ''],
        ['修炼', 'S_SWORD_1', ''],
        ['做工', '', '炼丹房'],
        ['做工', '', '药田'],
      ])
        expect(v4ActionFrame(g, false, b, s, l, 0, 0).file).toBeTruthy();
    expect(
      v4ActionFrame('女', false, '休息', 'DORM_REST', '', 0, 1400).alpha,
    ).toBe(0);
  });
});
