import { expect, it } from 'vitest';
import { migrate, snapshot } from '../src/save';
import {
  assignGuestTutee,
  followupChronicle,
  guestTuteeCandidates,
  resolveFollowup,
  resolveGuestEvent,
  startSeasonCultivation,
} from '../src/sim/cultivation';
import { loadData } from '../src/sim/data';
import { applyOffline } from '../src/sim/offline';
import {
  advance,
  createWorld,
  resolveEvent,
  step,
  type World,
} from '../src/sim/world';

function until(w: World, tick: number) {
  while (w.tick < tick) {
    const e = w.events.find((e) => e.definitionId === 'EV_B2');
    if (e) expect(resolveEvent(w, e.id, 2)).toBe(true);
    step(w);
  }
}
function lateElder() {
  const w = createWorld(0, loadData());
  until(w, 112);
  expect(startSeasonCultivation(w, 'd5', '精修', '金石开脉篇')).toBeNull();
  until(w, 142);
  const original = followupChronicle(w)!;
  expect(original).toMatchObject({ discipleId: 'd5', archivedOnly: false });
  until(w, 210);
  expect(w.disciples.find((d) => d.id === 'd5')?.remainingSeasons).toBe(0);
  return { w, original };
}
it('allows the deceased pupil’s unchanged receipt to be archived without adding an outcome to their life', () => {
  const { w, original } = lateElder();
  const world = migrate(snapshot(w, 101)).world;
  const f = followupChronicle(world)!;
  expect(f).toMatchObject({
    archivedOnly: true,
    text: expect.stringContaining('已故'),
    resultText: original.resultText,
  });
  expect(f.options).toMatchObject([
    { id: 'return', disabled: false, label: '将本季培养记入旧册' },
  ]);
  const before = structuredClone(world);
  for (const action of ['continue', 'adviseEcho', 'declineEcho'] as const)
    expect(
      resolveFollowup(world, action, undefined, undefined, original),
    ).toMatch(/不能续办/);
  expect(world).toEqual(before);
  expect(resolveFollowup(world, 'return', undefined, undefined, f)).toBeNull();
  expect(world.cultivation!.history).toEqual(before.cultivation!.history);
  expect(world.disciples).toEqual(before.disciples);
  expect(world.resources).toEqual(before.resources);
  expect(world.cultivation?.followup).toBeUndefined();
  expect(world.logs.at(-1)).toContain('林守拙的本季培养回执已收入旧册');
  expect(startSeasonCultivation(world, 'd1', '温养')).toBeNull();
  advance(world, 30);
  const next = followupChronicle(world)!;
  expect(next.discipleId).toBe('d1');
  const nextSave = snapshot(world, 210);
  expect(
    resolveFollowup(world, 'return', undefined, undefined, original),
  ).toMatch(/当前回执/);
  expect(snapshot(world, 210)).toEqual(nextSave);
  expect(
    resolveFollowup(world, 'return', undefined, undefined, next),
  ).toBeNull();
});
it('preserves a legacy receipt held only in the pending followup on archive', () => {
  const { w } = lateElder();
  const old = snapshot(w, 202);
  old.world.cultivation!.history = [];
  const world = migrate(old).world;
  const pending = structuredClone(world.cultivation!.followup!);
  expect(resolveFollowup(world, 'return')).toBeNull();
  const restored = migrate(snapshot(world, 203)).world;
  expect(restored.cultivation!.history).toEqual([pending]);
  expect(restored.cultivation?.followup).toBeUndefined();
});
it('keeps a deceased teacher’s pending archive for the player after ordinary offline advancement', () => {
  const { w } = lateElder();
  applyOffline(w, 1, 555);
  const restored = migrate(snapshot(w, 560)).world;
  expect(followupChronicle(restored)).toMatchObject({
    archivedOnly: true,
    discipleId: 'd5',
  });
});
it('only offers disciples actually back on the mountain and validates again when a guest choice is submitted', () => {
  const w = createWorld(4, loadData());
  advance(w, 104);
  const away = w.disciples.find((d) => d.id === 'd6')!;
  expect(away.name).toBe('叶听雨');
  expect(away.state.awayUntil).toBe(134);
  expect(resolveGuestEvent(w, 'EV_GST_02', 1)).toBe(true);
  const restored = migrate(snapshot(w, 901)).world;
  expect(guestTuteeCandidates(restored).map((d) => d.id)).not.toContain(
    away.id,
  );
  const before = structuredClone(restored);
  expect(assignGuestTutee(restored, away.id)).toMatch(/归山/);
  expect(restored).toEqual(before);
  const local = guestTuteeCandidates(restored)[0];
  expect(assignGuestTutee(restored, local.id)).toBeNull();
  expect(restored.cultivation?.guest).toMatchObject({
    tutoredId: local.id,
    needsTuteePick: false,
  });
  expect(assignGuestTutee(restored, local.id)).toMatch(/无需/);
});

it('can choose an actual returnee while the guest is still awaiting a pupil', () => {
  const w = createWorld(35, loadData());
  advance(w, 102);
  expect(resolveGuestEvent(w, 'EV_GST_02', 1)).toBe(true);
  expect(guestTuteeCandidates(w).some((d) => d.id === 'd2')).toBe(false);
  advance(w, 37);
  expect(assignGuestTutee(w, 'd2')).toMatch(/归山/);
  step(w);
  const restored = migrate(snapshot(w, 1)).world;
  expect(guestTuteeCandidates(restored).find((d) => d.id === 'd2')?.name).toBe(
    '白芷',
  );
  expect(assignGuestTutee(restored, 'd2')).toBeNull();
  expect(restored.cultivation?.guest.tutoredId).toBe('d2');
});
