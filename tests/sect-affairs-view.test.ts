import { expect, it } from 'vitest';
import { returnNotes } from '../src/display/sect-affairs';
import { ensureCultivation } from '../src/sim/cultivation';
import { loadData } from '../src/sim/data';
import { createWorld, setPillPolicy } from '../src/sim/world';

it('reads an older world without creating business records when no decision was made', () => {
  const world = createWorld(42, loadData());
  const before = structuredClone(world);
  expect(returnNotes(world)).toEqual(['宗门用丹方针 · 照常']);
  expect(world).toEqual(before);
});

it('recalls the actual pupil and patient while a subsequent medicine order is running', () => {
  const world = createWorld(42, loadData());
  world.tick = 165;
  setPillPolicy(world, 'foundation');
  ensureCultivation(world).history.push({
    discipleId: 'd3',
    name: '苏小禾',
    policy: '温养',
    finishedTick: 122,
    resultText: '苏小禾本季温养结束 · 寿元 +1 季',
  });
  world.mountainAid = {
    active: { startedTick: 164, deadlineTick: 194, delivered: 0 },
    lastReceipt: {
      startedTick: 132,
      finishedTick: 148,
      delivered: 2,
      outcome: 'completed',
      visit: {
        discipleId: 'd4',
        name: '钱多多',
        treatedTick: 163,
        shortenedSteps: 30,
      },
    },
    visitAvailable: false,
  };
  const notes = returnNotes(world).join('\n');
  expect(notes).toContain('弟子筑基');
  expect(notes).toContain('苏小禾本季温养结束');
  expect(notes).toContain('还剩 29 步');
  expect(notes).toContain('医者为钱多多回诊，伤期缩短 30 步');
});
