import { expect, it } from 'vitest';
import { cultivationAffordHint } from '../src/display/cultivation';
import { migrate, snapshot } from '../src/save';
import { CONFIG } from '../src/sim/config';
import {
  followupChronicle,
  grantAllTechniques,
  resolveFollowup,
  startSeasonCultivation,
  tickSeasonCultivation,
} from '../src/sim/cultivation';
import { loadData } from '../src/sim/data';
import { createWorld } from '../src/sim/world';

function unlockedWorld() {
  const w = createWorld(42, loadData());
  w.tick = (CONFIG.cultivation.unlockRound - 1) * CONFIG.stepsPerRound + 1;
  return w;
}

it('shows the full number needed to both pay and retain the foundation reserve', () => {
  const w = unlockedWorld();
  w.resources.pill = 1;
  const hint = '温养需 2 丹，现有 1 丹，筑基需预留 3 丹，还缺 4 丹。';
  expect(cultivationAffordHint(w, '温养')).toBe(hint);
  expect(startSeasonCultivation(w, 'd0', '温养')).toBe(hint);
  expect(w.resources.pill).toBe(1);
  w.resources.pill += 4;
  expect(cultivationAffordHint(w, '温养')).toBe(
    '本次消耗 2 丹，现有 5 丹，筑基需预留 3 丹，可用于培养 2 丹。',
  );
  expect(startSeasonCultivation(w, 'd0', '温养')).toBeNull();
  expect(w.resources.pill).toBe(3);
});

it('shows only the stock shortfall in an existing save with a new foundation disciple', () => {
  const old = unlockedWorld();
  old.disciples[0].realm.major = '筑基';
  old.resources.pill = 1;
  const { world } = migrate(snapshot(old, 123));
  const hint = '温养需 2 丹，现有 1 丹，还缺 1 丹。';
  expect(cultivationAffordHint(world, '温养')).toBe(hint);
  expect(startSeasonCultivation(world, 'd1', '温养')).toBe(hint);
  expect(world.cultivation).toBeUndefined();
  world.resources.pill++;
  expect(cultivationAffordHint(world, '温养')).toBe(
    '本次消耗 2 丹，现有 2 丹。',
  );
  expect(startSeasonCultivation(world, 'd1', '温养')).toBeNull();
  expect(world.resources.pill).toBe(0);
});

it('uses the configured price for switching, showing a shortage, and the next actual payment', () => {
  const w = unlockedWorld();
  w.disciples[0].realm.major = '筑基';
  w.resources.pill = 8;
  grantAllTechniques(w);
  expect(startSeasonCultivation(w, 'd1', '精修', '闲云吐纳法')).toBeNull();
  w.tick = w.cultivation!.active!.endTick;
  tickSeasonCultivation(w);
  const rules = CONFIG.cultivation.policies.温养;
  const original = rules.pill;
  try {
    rules.pill = 4;
    w.resources.pill = 3;
    const option = followupChronicle(w)!.options.find(
      (o) => o.id === 'switch',
    )!;
    expect(option.label).toBe('改以温养再修一季（付 4 丹）');
    expect(option.disabled).toBe(true);
    expect(option.hint).toBe('温养需 4 丹，现有 3 丹，还缺 1 丹。');
    expect(resolveFollowup(w, 'continue', '温养')).toBe(option.hint);
    expect(w.cultivation!.followup).toBeTruthy();
    w.resources.pill++;
    expect(resolveFollowup(w, 'continue', '温养')).toBeNull();
    expect(w.resources.pill).toBe(0);
  } finally {
    rules.pill = original;
  }
});
