import { expect, it } from 'vitest';
import { migrate, snapshot } from '../src/save';
import { startApprenticeship } from '../src/sim/apprenticeship';
import { loadData } from '../src/sim/data';
import { getDiscipleRecoveryOptions } from '../src/sim/disciple-recovery';
import { assignFurnaceDuty, getFurnaceDuty } from '../src/sim/furnace-duty';
import {
  cancelMountainVisitReservation,
  mountainAidView,
  redeemMountainVisit,
  reserveMountainVisit,
  startMountainAid,
} from '../src/sim/mountain-aid';
import { applyOffline } from '../src/sim/offline';
import { advance, createWorld, step } from '../src/sim/world';

function earnedVisit(seed: number) {
  const w = createWorld(seed, loadData());
  startApprenticeship(w, 'd5', 'd3');
  while (w.tick < 500) {
    const aid = mountainAidView(w);
    if (!aid.startBlockers.length) startMountainAid(w);
    if (w.mountainAid?.active && !w.mountainAid.active.duty?.attendantId) {
      const candidates = getFurnaceDuty(w).candidates.filter((d) => !d.blocked);
      const pick =
        candidates.find((c) =>
          w.disciples.find((d) => d.id === c.id)?.root.elements.includes('火'),
        ) ?? candidates[0];
      if (pick) assignFurnaceDuty(w, pick.id);
    }
    if (
      aid.reservationCandidates.some((d) => d.id === 'd3') &&
      aid.eligiblePatients.some((d) => d.id !== 'd3')
    )
      return w;
    step(w);
  }
  throw new Error('未找到具备真实药约与在山伤者的山门');
}

it('可以撤回候诊，把同一份回诊还给眼前伤者；重复、过期与错人的操作均不动账本', () => {
  const w = earnedVisit(1);
  const hurt = mountainAidView(w).eligiblePatients[0];
  expect(reserveMountainVisit(w, hurt.id)).toBeTruthy();
  expect(reserveMountainVisit(w, 'd3')).toBeNull();
  const saved = migrate(snapshot(w, 123)).world;
  const before = JSON.stringify(saved);
  expect(getDiscipleRecoveryOptions(saved, hurt.id)?.visit).toBeFalsy();
  expect(redeemMountainVisit(saved, hurt.id)).toBeTruthy();
  expect(reserveMountainVisit(saved, 'd0')).toBeTruthy();
  expect(cancelMountainVisitReservation(saved, 'd0')).toBeTruthy();
  expect(JSON.stringify(saved)).toBe(before);
  expect(cancelMountainVisitReservation(saved, 'd3')).toBeNull();
  expect(redeemMountainVisit(saved, hurt.id)).toBeNull();
  expect(saved.mountainAid?.lastReceipt?.visit?.discipleId).toBe(hurt.id);
  expect(saved.mountainAid?.visitAvailable).toBe(false);
  expect(reserveMountainVisit(saved, 'd3')).toBeTruthy();
});

it('候诊只用原回诊、保留本人守窍诀；第一次真冲关伤到来时就兑现', () => {
  const w = earnedVisit(1);
  expect(w.tick).toBe(307);
  const other = structuredClone(w);
  expect(reserveMountainVisit(w, 'd3')).toBeNull();
  advance(w, 6);
  advance(other, 6);
  expect(w.mountainAid?.lastReceipt?.visit).toEqual({
    discipleId: 'd3',
    name: '苏小禾',
    reservedTick: 307,
    treatedTick: 313,
    shortenedSteps: 30,
  });
  expect(
    other.disciples.find((d) => d.id === 'd3')!.state.injuredUntil - w.tick,
  ).toBe(60);
  expect(
    w.disciples.find((d) => d.id === 'd3')!.state.injuredUntil - w.tick,
  ).toBe(30);
  expect(getDiscipleRecoveryOptions(w, 'd3')?.breathing?.availableSteps).toBe(
    10,
  );
  expect(w.mountainAid?.reservation).toBeUndefined();
  expect(migrate(snapshot(w, 123)).world.mountainAid).toEqual(w.mountainAid);
});

it('等门人真正回山；尚未用去便坐化，同一份回诊会归还宗门', () => {
  const w = earnedVisit(13);
  expect(reserveMountainVisit(w, 'd3')).toBeNull();
  let sawAway = false;
  while (w.tick < 302) {
    if (w.disciples.find((d) => d.id === 'd3')!.state.awayUntil) {
      sawAway = true;
      expect(w.mountainAid?.lastReceipt?.visit).toBeUndefined();
    }
    step(w);
  }
  expect(sawAway).toBe(true);
  expect(w.mountainAid?.lastReceipt?.visit?.treatedTick).toBe(302);
  expect(getDiscipleRecoveryOptions(w, 'd3')?.breathing).toBeFalsy();
  const elder = earnedVisit(0);
  expect(reserveMountainVisit(elder, 'd5')).toBeNull();
  advance(elder, 150 - elder.tick);
  expect(elder.disciples.find((d) => d.id === 'd5')!.remainingSeasons).toBe(0);
  expect(elder.mountainAid?.reservation).toBeUndefined();
  expect(elder.mountainAid?.visitAvailable).toBe(true);
});

it('离山结算仍需当事人真的受伤，同一张回诊不会报两次', () => {
  const clock = 1796240000000;
  const w = earnedVisit(26);
  expect(reserveMountainVisit(w, 'd3')).toBeNull();
  const started = w.tick;
  const report = applyOffline(w, 1, clock);
  expect(w.mountainAid?.lastReceipt?.visit).toMatchObject({
    discipleId: 'd3',
    reservedTick: started,
    treatedTick: 167,
    shortenedSteps: 30,
  });
  expect(report.assignments).toContain(
    `第 ${started} 步托医 · 医者依约为苏小禾回诊，伤期缩短 30 步。`,
  );
  expect(applyOffline(w, 1, clock + 300000).assignments).toBeUndefined();
  const healthy = earnedVisit(1);
  expect(reserveMountainVisit(healthy, 'd3')).toBeNull();
  const waiting = applyOffline(healthy, 1, 1);
  expect(waiting.assignments).toBeUndefined();
  expect(healthy.mountainAid?.reservation?.discipleId).toBe('d3');
  expect(healthy.mountainAid?.visitAvailable).toBe(true);
});
