import { expect, it } from 'vitest';
import { migrate, snapshot } from '../src/save';
import {
  startApprenticeship,
  useApprenticeBreathing,
} from '../src/sim/apprenticeship';
import { loadData } from '../src/sim/data';
import { getDiscipleRecoveryOptions as options } from '../src/sim/disciple-recovery';
import { assignFurnaceDuty, getFurnaceDuty } from '../src/sim/furnace-duty';
import {
  mountainAidView,
  redeemMountainVisit,
  startMountainAid,
} from '../src/sim/mountain-aid';
import { createWorld, step } from '../src/sim/world';

const pupil = 'd3';
function at(tick: number) {
  const w = createWorld(0, loadData());
  expect(startApprenticeship(w, 'd5', pupil)).toBeNull();
  while (w.tick < tick) {
    if (!mountainAidView(w).startBlockers.length) startMountainAid(w);
    const duty = getFurnaceDuty(w);
    if (duty.open && !duty.attendantId) {
      const choices = duty.candidates.filter((d) => !d.blocked);
      const next =
        choices.find((d) =>
          w.disciples
            .find((who) => who.id === d.id)!
            .root.elements.includes('火'),
        ) ?? choices[0];
      if (next) assignFurnaceDuty(w, next.id);
    }
    step(w);
  }
  return w;
}

it.each([
  [186, 60],
  [206, 40],
  [216, 30],
  [236, 10],
  [239, 7],
])(
  'previews the exact savings from both treatments at tick %i without writing the world',
  (tick, remaining) => {
    const w = at(tick);
    const save = snapshot(w, 142);
    const offered = options(w, pupil);
    expect(offered).toEqual({
      name: '苏小禾',
      remainingSteps: remaining,
      breathing: {
        teacherName: '林守拙',
        availableSteps: Math.min(remaining, 10),
      },
      visit: { availableSteps: Math.min(remaining, 30) },
    });
    expect(snapshot(w, 142)).toEqual(save);
    for (const first of ['visit', 'breathing'] as const) {
      const other = first === 'visit' ? 'breathing' : 'visit';
      const trial = migrate(save).world;
      const apply = (way: typeof first) =>
        way === 'visit'
          ? redeemMountainVisit(trial, pupil)
          : useApprenticeBreathing(trial, pupil);
      expect(apply(first)).toBeNull();
      const left = remaining - offered![first]!.availableSteps;
      const next = options(trial, pupil);
      if (left) {
        expect(next?.[first]).toBeNull();
        expect(next?.[other]?.availableSteps).toBe(
          Math.min(left, other === 'visit' ? 30 : 10),
        );
        expect(apply(other)).toBeNull();
      } else {
        expect(next).toBeNull();
        const beforeRejected = snapshot(trial, 200);
        expect(apply(other)).toBeTruthy();
        expect(snapshot(trial, 200)).toEqual(beforeRejected);
      }
      expect(options(migrate(snapshot(trial, 11)).world, pupil)).toEqual(
        options(trial, pupil),
      );
    }
  },
);

it('lets a second named patient use the visit left by an apprentice’s personal breathing', () => {
  const w = at(236);
  expect(useApprenticeBreathing(w, pupil)).toBeNull();
  expect(options(w, pupil)).toBeNull();
  expect(options(w, 'd2')).toMatchObject({
    name: '白芷',
    remainingSteps: 22,
    visit: { availableSteps: 22 },
  });
  expect(redeemMountainVisit(w, 'd2')).toBeNull();
  expect(options(w, 'd2')).toBeNull();
  expect(w.mountainAid?.lastReceipt?.visit?.shortenedSteps).toBe(22);
});

it('offers only the clinic for an actual injury on return and no action once away, dead, healed or absent', () => {
  const w = at(455);
  expect(options(w, pupil)).toEqual({
    name: '苏小禾',
    remainingSteps: 60,
    breathing: null,
    visit: { availableSteps: 30 },
  });
  const before = structuredClone(w);
  expect(useApprenticeBreathing(w, pupil)).toBeTruthy();
  expect(w).toEqual(before);
  expect(options(w, 'not-in-roster')).toBeNull();
  for (const reason of ['away', 'dead', 'healed'] as const) {
    const trial = at(236);
    const d = trial.disciples.find((p) => p.id === pupil)!;
    if (reason === 'away') d.state.awayUntil = trial.tick - 1;
    if (reason === 'dead') d.remainingSeasons = 0;
    if (reason === 'healed') d.state.injuredUntil = trial.tick;
    expect(options(trial, pupil)).toBeNull();
  }
});

it('reads a world without either feature without creating state', () => {
  const w = createWorld(46, loadData());
  const before = structuredClone(w);
  expect(options(w, pupil)).toBeNull();
  expect(w).toEqual(before);
});
