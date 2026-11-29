import { describe, expect, it } from 'vitest';
import { migrate, snapshot } from '../src/save';
import { buildingDefinitions } from '../src/sim/catalog';
import { loadData } from '../src/sim/data';
import { applyOffline } from '../src/sim/offline';
import {
  advance,
  createWorld,
  defaultOption,
  resolveEvent,
  step,
  worldSchema,
  type World,
} from '../src/sim/world';
import {
  mountainAidView,
  redeemMountainVisit,
  startMountainAid,
} from '../src/sim/mountain-aid';

function matureWorld() {
  const w = createWorld(7, loadData());
  w.buildings.find((b) => b.id === 'B_HALL')!.level = 2;
  for (const id of ['B_GARDEN', 'B_ALCHEMY']) {
    const b = buildingDefinitions.find((b) => b.id === id)!;
    w.buildings.push({
      id,
      name: b.name,
      x: b.slot[0],
      y: b.slot[1],
      level: 1,
      progress: 0,
      targetLevel: 0,
      builtTick: 0,
    });
  }
  w.resources = { herb: 120, stone: 100, pill: 6, reputation: 0 };
  w.flags.autoMaster = false;
  // Only the alchemist works in these fixtures. No incidental workers,
  // recruitment or story choices can spend the stock under comparison.
  w.disciples = [w.disciples[0]];
  w.disciples[0].state.behavior = '休息';
  w.disciples[0].state.location = '居舍';
  w.disciples[0].state.stepsLeft = 90;
  return w;
}

function readyFurnace(w: World, success = true) {
  const d = w.disciples[0];
  d.state.behavior = '做工';
  d.state.location = '炼丹房';
  d.state.stepsLeft = 1;
  d.needs.energy = 95;
  d.flags.nextAlchemy = success ? 1 : -1;
  // The furnace has already consumed its ingredients; the next work step
  // runs the game's batch settlement with a deterministic success/failure.
  w.flags.alchemySteps = 1;
}

function deliverTwo(w: World) {
  expect(startMountainAid(w)).toBeNull();
  readyFurnace(w);
  step(w);
  readyFurnace(w);
  step(w);
}

describe('山下药约', () => {
  it('从正常新局开门收约，实际出丹后花回诊缩短受伤弟子的伤期', () => {
    const w = createWorld(42, loadData());
    let accepted = false;
    let treated = false;
    for (let t = 0; t < 360 && !treated; t++) {
      step(w);
      for (const e of [...w.events]) {
        const option = defaultOption(w, e);
        if (option >= 0) resolveEvent(w, e.id, option);
      }
      const view = mountainAidView(w);
      if (!accepted && !view.startBlockers.length) {
        expect(startMountainAid(w)).toBeNull();
        accepted = true;
      }
      const patient = view.eligiblePatients[0];
      if (view.visitAvailable && patient) {
        expect(view.lastReceipt?.delivered).toBe(2);
        expect(redeemMountainVisit(w, patient.id)).toBeNull();
        expect(
          w.disciples.find((d) => d.id === patient.id)!.state.injuredUntil -
            w.tick,
        ).toBe(Math.max(0, patient.injurySteps - 30));
        treated = true;
      }
    }
    expect(treated).toBe(true);
  });
  it('旧档在主殿二级后开放，自愿接约前照常推进和离线', () => {
    const w = createWorld(7, loadData());
    const before = structuredClone(w);
    expect(mountainAidView(w).unlocked).toBe(false);
    expect(startMountainAid(w)).toContain('主殿');
    expect(w).toEqual(before);
    const oldSave = worldSchema.parse(matureWorld());
    expect(mountainAidView(oldSave).startBlockers).toEqual([]);
    applyOffline(oldSave, 1, 0);
    expect(oldSave).not.toHaveProperty('mountainAid');
  });

  it('资源不足原样返回；接约一次实际扣掉备货，库存变化不会制造交付', () => {
    const w = matureWorld();
    w.resources.herb = 29;
    w.resources.pill = 1;
    const before = structuredClone(w);
    expect(startMountainAid(w)).toContain('灵草');
    expect(mountainAidView(w).startBlockers.join('')).toContain('丹药');
    expect(w).toEqual(before);
    w.resources.herb = 30;
    w.resources.pill = 5;
    expect(startMountainAid(w)).toBeNull();
    expect(w.resources).toMatchObject({ herb: 0, stone: 80, pill: 3 });
    const paid = structuredClone(w);
    expect(startMountainAid(w)).toContain('结清');
    expect(w).toEqual(paid);
    w.resources.pill += 3;
    readyFurnace(w, false);
    step(w);
    expect(w.flags.firstPill).toBeUndefined();
    expect(w.resources.pill).toBe(6);
    expect(mountainAidView(w).active?.delivered).toBe(0);
  });

  it('截止一步先收当炉丹；交齐后只留一次回诊，后来产丹回到库存', () => {
    const w = matureWorld();
    expect(startMountainAid(w)).toBeNull();
    readyFurnace(w);
    step(w);
    const restored = migrate(
      JSON.parse(JSON.stringify(snapshot(w, 1000))),
    ).world;
    expect(mountainAidView(restored).active).toMatchObject({
      delivered: 1,
      remainingSteps: 29,
    });
    restored.disciples[0].state.stepsLeft = 90;
    restored.disciples[0].state.behavior = '休息';
    restored.disciples[0].state.location = '居舍';
    advance(restored, 28);
    readyFurnace(restored);
    step(restored);
    expect(mountainAidView(restored)).toMatchObject({
      active: null,
      visitAvailable: true,
      lastReceipt: {
        outcome: 'completed',
        startedTick: 0,
        finishedTick: 30,
        delivered: 2,
      },
    });
    expect(restored.resources.pill).toBe(4);
    expect(startMountainAid(restored)).toContain('回诊');
    readyFurnace(restored);
    step(restored);
    expect(restored.resources.pill).toBe(5);
  });

  it('到期记下已送数量，重接重新出资并保留上一单回执至新单结清', () => {
    const w = matureWorld();
    expect(startMountainAid(w)).toBeNull();
    readyFurnace(w);
    step(w);
    w.disciples[0].state.stepsLeft = 90;
    w.disciples[0].state.behavior = '休息';
    w.disciples[0].state.location = '居舍';
    advance(w, 29);
    const receipt = {
      outcome: 'expired',
      delivered: 1,
      startedTick: 0,
      finishedTick: 30,
    };
    expect(mountainAidView(w)).toMatchObject({
      active: null,
      visitAvailable: false,
      lastReceipt: receipt,
    });
    expect(w.resources.herb).toBe(90);
    expect(w.resources.pill).toBe(4);
    readyFurnace(w);
    step(w);
    expect(w.resources.pill).toBe(5);
    expect(startMountainAid(w)).toBeNull();
    expect(w.resources.herb).toBe(60);
    expect(w.resources.pill).toBe(3);
    expect(mountainAidView(w)).toMatchObject({
      active: { delivered: 0 },
      lastReceipt: receipt,
    });
    readyFurnace(w);
    step(w);
    readyFurnace(w);
    step(w);
    expect(mountainAidView(w).lastReceipt).toMatchObject({
      outcome: 'completed',
      startedTick: 31,
      finishedTick: 33,
      delivered: 2,
    });
  });

  it('缺席时本人已签的药约沿用同一炼丹流程结算，回诊等掌门点名', () => {
    const w = matureWorld();
    expect(startMountainAid(w)).toBeNull();
    readyFurnace(w);
    step(w);
    readyFurnace(w);
    applyOffline(w, 1, 0);
    expect(mountainAidView(w)).toMatchObject({
      active: null,
      visitAvailable: true,
      lastReceipt: { outcome: 'completed', finishedTick: 2, delivered: 2 },
    });
    const empty = matureWorld();
    expect(startMountainAid(empty)).toBeNull();
    applyOffline(empty, 1, 0);
    expect(mountainAidView(empty)).toMatchObject({
      visitAvailable: false,
      lastReceipt: { outcome: 'expired', delivered: 0 },
    });
  });

  it.each([4, 48])(
    '回诊只缩短在山生者的剩余伤期 %s 步且只可兑现一次',
    (injurySteps) => {
      const w = matureWorld();
      deliverTwo(w);
      const d = w.disciples[0];
      expect(redeemMountainVisit(w, 'missing')).toBeTruthy();
      expect(redeemMountainVisit(w, d.id)).toBeTruthy();
      d.state.injuredUntil = w.tick + injurySteps;
      d.state.awayUntil = w.tick + 5;
      expect(redeemMountainVisit(w, d.id)).toBeTruthy();
      d.state.awayUntil = 0;
      d.remainingSeasons = 0;
      expect(redeemMountainVisit(w, d.id)).toBeTruthy();
      expect(mountainAidView(w).eligiblePatients).toEqual([]);
      d.remainingSeasons = 40;
      expect(mountainAidView(w).eligiblePatients).toEqual([
        { id: d.id, name: d.name, injurySteps },
      ]);
      const expected = structuredClone(d);
      expected.state.injuredUntil = w.tick + Math.max(0, injurySteps - 30);
      expect(redeemMountainVisit(w, d.id)).toBeNull();
      expect(d).toEqual(expected);
      expect(redeemMountainVisit(w, d.id)).toBeTruthy();
      const restored = migrate(
        JSON.parse(JSON.stringify(snapshot(w, 2000))),
      ).world;
      const visit = {
        discipleId: d.id,
        name: d.name,
        treatedTick: w.tick,
        shortenedSteps: Math.min(injurySteps, 30),
      };
      expect(mountainAidView(restored)).toMatchObject({
        visitAvailable: false,
        lastReceipt: { visit },
      });
      expect(redeemMountainVisit(restored, d.id)).toBeTruthy();
      // A previous save may know that the visit was used, without having kept
      // its patient. Such receipts remain readable and cannot pay out again.
      const oldReceipt = structuredClone(restored);
      delete oldReceipt.mountainAid!.lastReceipt!.visit;
      expect(worldSchema.parse(oldReceipt).mountainAid?.visitAvailable).toBe(
        false,
      );

      expect(startMountainAid(restored)).toBeNull();
      expect(mountainAidView(restored).lastReceipt?.visit).toEqual(visit);
      readyFurnace(restored);
      step(restored);
      readyFurnace(restored);
      step(restored);
      const newest = mountainAidView(restored);
      expect(newest.lastReceipt).toMatchObject({
        startedTick: w.tick,
        finishedTick: w.tick + 2,
        outcome: 'completed',
      });
      expect(newest.lastReceipt?.visit).toBeUndefined();
      expect(newest.visitAvailable).toBe(true);
    },
  );
});
