import { describe, expect, it } from 'vitest';
import { migrate, snapshot } from '../src/save';
import { loadData, storageCapacity } from '../src/sim/data';
import { startFoundationPreparation } from '../src/sim/foundation-preparation';
import {
  assignFurnaceDuty,
  cancelFurnaceDuty,
  getFurnaceDuty,
  getFurnaceStockPolicy,
  setFurnaceStockPolicy,
} from '../src/sim/furnace-duty';
import { startMountainAid, mountainAidView } from '../src/sim/mountain-aid';
import {
  resolveFollowup,
  startSeasonCultivation,
} from '../src/sim/cultivation';
import {
  advance,
  createWorld,
  resolveEvent,
  step,
  worldSchema,
  type World,
} from '../src/sim/world';

it('精修满季、掌门尚未办后续时保留原班，明确归岗后可值炉', () => {
  const w = createWorld(0, loadData());
  advance(w, 237);
  expect(startSeasonCultivation(w, 'd4', '精修', '金石开脉篇')).toBeNull();
  advance(w, 30);
  expect(w.cultivation?.followup?.discipleId).toBe('d4');
  expect(startMountainAid(w)).toBeNull();
  expect(
    getFurnaceDuty(w).candidates.find((c) => c.id === 'd4')?.blocked,
  ).toContain('精修尚未结清');
  expect(assignFurnaceDuty(w, 'd4')).toContain('精修尚未结清');
  expect(resolveFollowup(w, 'return')).toBeNull();
  expect(assignFurnaceDuty(w, 'd4')).toBeNull();
});

function fixture(signOrder = true) {
  const w = createWorld(7, loadData());
  w.disciples = w.disciples.slice(0, 2);
  w.resources = { herb: 120, stone: 120, pill: 6, reputation: 0 };
  for (const d of w.disciples) {
    d.state = {
      behavior: '休息',
      location: '居舍',
      stepsLeft: 0,
      injuredUntil: 0,
      awayUntil: 0,
    };
    d.needs.energy = 95;
  }
  if (signOrder) expect(startMountainAid(w)).toBeNull();
  return w;
}

describe('满仓歇炉', () => {
  function fullStore() {
    const w = fixture(false);
    w.resources.pill = storageCapacity(w, 'pill');
    Object.assign(w.disciples[0].needs, { energy: 95, drive: 95, mood: 95 });
    w.disciples[1].state.stepsLeft = 100;
    return w;
  }

  it('老档查询和同一步撤令不写世界，选择歇炉才存入本档', () => {
    const w = fullStore();
    const old = snapshot(w, 100);
    const usual = migrate(old).world;
    expect(getFurnaceStockPolicy(w)).toEqual({
      restWhenFull: false,
      stock: 40,
      capacity: 40,
      resting: false,
      batchStepsLeft: 0,
      orderActive: false,
      stopStepsLeft: 0,
    });
    expect(snapshot(w, 100)).toEqual(old);
    setFurnaceStockPolicy(w, true);
    const read = migrate(JSON.parse(JSON.stringify(snapshot(w, 100)))).world;
    expect(getFurnaceStockPolicy(read)).toMatchObject({
      restWhenFull: true,
      resting: true,
    });
    setFurnaceStockPolicy(w, false);
    expect(snapshot(w, 100)).toEqual(old);
    advance(w, 30);
    advance(usual, 30);
    expect(JSON.stringify(snapshot(w, 100))).toBe(
      JSON.stringify(snapshot(usual, 100)),
    );
  });

  it.each([false, true])(
    '按本宗仓容满丹即放出原炉工，不为新炉收料（离线 %s）',
    (offline) => {
      const w = fullStore();
      w.capacity.pill = 13;
      w.resources.pill = 26;
      furnace(w, 'd0', 7);
      const usual = structuredClone(w);
      setFurnaceStockPolicy(w, true);
      expect(getFurnaceStockPolicy(w)).toMatchObject({
        capacity: 26,
        resting: true,
      });
      step(w, { offline });
      step(usual, { offline });
      expect(w.flags.alchemySteps).toBeUndefined();
      expect(w.disciples[0].state.behavior).toBe('做工');
      expect(w.disciples[0].state.location).not.toBe('炼丹房');
      expect(w.resources.herb).toBeGreaterThanOrEqual(120);
      expect(w.resources.stone).toBeGreaterThanOrEqual(120);
      expect(usual.flags.alchemySteps).toBeGreaterThan(0);
      expect(usual.resources.herb).toBe(114);
    },
  );

  it('满仓而已有付料的半炉时可接班续火，收完才歇，当步交班也不再起新炉', () => {
    const w = fullStore();
    setFurnaceStockPolicy(w, true);
    w.resources.herb = 0;
    w.resources.stone = 0;
    w.flags.alchemySteps = 2;
    w.disciples[0].flags.nextAlchemy = 1;
    expect(getFurnaceStockPolicy(w)).toMatchObject({
      batchStepsLeft: 2,
      resting: false,
    });
    step(w);
    expect(w.disciples[0].state.location).toBe('炼丹房');
    expect(w.flags.alchemySteps).toBe(1);
    // Both potential hands have material for another batch at this handover.
    w.resources.herb = 120;
    w.resources.stone = 120;
    furnace(w, 'd1', 3);
    step(w);
    expect(w.flags.firstPill).toBe(w.tick);
    expect(w.flags.alchemySteps).toBe(0);
    expect(w.resources.herb).toBeGreaterThanOrEqual(120);
    expect(w.resources.stone).toBeGreaterThanOrEqual(120);
    expect(w.disciples[1].state.location).not.toBe('炼丹房');
    expect(getFurnaceStockPolicy(w)).toMatchObject({
      batchStepsLeft: 0,
      resting: true,
    });
  });

  it.each([true, false])(
    '满仓时仍按有效药约烧新丹，交齐两枚随即歇炉（点名 %s）',
    (appoint) => {
      const w = fullStore();
      setFurnaceStockPolicy(w, true);
      expect(startMountainAid(w)).toBeNull();
      if (appoint) expect(assignFurnaceDuty(w, 'd0')).toBeNull();
      w.resources.pill = storageCapacity(w, 'pill');
      furnace(w, 'd0', 20);
      expect(getFurnaceStockPolicy(w)).toMatchObject({
        orderActive: true,
        resting: false,
      });
      for (let i = 0; i < 20 && w.mountainAid!.active; i++) {
        w.disciples[0].flags.nextAlchemy = 1;
        step(w);
      }
      expect(w.mountainAid!.lastReceipt).toMatchObject({
        outcome: 'completed',
        delivered: 2,
      });
      if (appoint)
        expect(getFurnaceDuty(w).helpers[0]).toMatchObject({
          batches: 2,
          pills: 2,
        });
      expect(getFurnaceStockPolicy(w)).toMatchObject({
        stock: 40,
        orderActive: false,
        resting: true,
      });
      const herb = w.resources.herb;
      step(w);
      expect(w.flags.alchemySteps).toBe(0);
      expect(w.resources.herb).toBeGreaterThanOrEqual(herb);
    },
  );

  it('缺丹、撤令立即允许原排班；歇炉方针不越过停炉、缺料或缺人', () => {
    const w = fullStore();
    setFurnaceStockPolicy(w, true);
    w.resources.pill--;
    expect(getFurnaceStockPolicy(w).resting).toBe(false);
    w.flags.alchemyStop = w.tick + 3;
    expect(getFurnaceStockPolicy(w).stopStepsLeft).toBe(3);
    furnace(w, 'd0', 7);
    step(w);
    expect(w.flags.alchemySteps).toBeUndefined();
    delete w.flags.alchemyStop;
    w.resources.herb = 0;
    step(w);
    expect(w.flags.alchemySteps).toBeUndefined();
    w.resources.herb = 120;
    step(w);
    expect(w.flags.alchemySteps).toBeGreaterThan(0);

    const nobody = fullStore();
    setFurnaceStockPolicy(nobody, true);
    nobody.resources.pill--;
    for (const d of nobody.disciples) d.state.awayUntil = 15;
    step(nobody);
    expect(nobody.flags.alchemySteps).toBeUndefined();

    const resumed = fullStore();
    setFurnaceStockPolicy(resumed, true);
    setFurnaceStockPolicy(resumed, false);
    expect(getFurnaceStockPolicy(resumed).resting).toBe(false);
    step(resumed);
    expect(resumed.flags.alchemySteps).toBeGreaterThan(0);
  });

  it('截止步仍可交付最后一丹，逾期的旧委任不准满仓空炉再收料', () => {
    const w = fixture();
    setFurnaceStockPolicy(w, true);
    w.resources.pill = storageCapacity(w, 'pill');
    const order = w.mountainAid!.active!;
    w.tick = order.deadlineTick - 1;
    order.delivered = 1;
    w.flags.alchemySteps = 1;
    expect(assignFurnaceDuty(w, 'd0')).toBeNull();
    furnace(w, 'd0', 7).flags.nextAlchemy = 1;
    w.disciples[1].state.stepsLeft = 100;
    const late = structuredClone(w);
    step(w);
    expect(w.mountainAid!.lastReceipt).toMatchObject({
      finishedTick: order.deadlineTick,
      delivered: 2,
      outcome: 'completed',
    });
    expect(getFurnaceStockPolicy(w).resting).toBe(true);
    late.tick = order.deadlineTick;
    late.flags.alchemySteps = 0;
    const herb = late.resources.herb;
    step(late);
    expect(late.mountainAid!.lastReceipt?.outcome).toBe('expired');
    expect(late.flags.alchemySteps).toBe(0);
    expect(late.resources.herb).toBeGreaterThanOrEqual(herb);
    expect(getFurnaceStockPolicy(late).resting).toBe(true);
  });
});
function furnace(w: World, id: string, steps: number) {
  const d = w.disciples.find((d) => d.id === id)!;
  Object.assign(d.state, {
    behavior: '做工',
    location: '炼丹房',
    stepsLeft: steps,
  });
  return d;
}
describe('药约值炉', () => {
  it('读旧档不添状态，尚未签约不能用人；同人跨事务安排前须先撤下', () => {
    const old = createWorld(42, loadData());
    expect(assignFurnaceDuty(old, 'd0')).toMatch(/先承接/);
    expect(getFurnaceDuty(old).open).toBe(false);
    expect(old.mountainAid).toBeUndefined();
    const w = fixture();
    w.tick = 100;
    w.mountainAid!.active!.startedTick = 100;
    w.mountainAid!.active!.deadlineTick = 130;
    w.disciples[0].realm = { major: '炼气', layer: 3, xp: 0 };
    expect(assignFurnaceDuty(w, 'd0')).toBeNull();
    const signed = structuredClone(w);
    expect(assignFurnaceDuty(w, 'd1')).toMatch(/已有/);
    expect(startFoundationPreparation(w, 'd0')).toMatch(/值炉/);
    expect(startSeasonCultivation(w, 'd0', '精修')).toMatch(/值炉/);
    expect(cancelFurnaceDuty(w, 'd1')).toBeTruthy();
    expect(w).toEqual(signed);
    expect(cancelFurnaceDuty(w, 'd0')).toBeNull();
    expect(startFoundationPreparation(w, 'd0')).toBeNull();
    expect(assignFurnaceDuty(w, 'd0')).toMatch(/备筑基/);
    expect(assignFurnaceDuty(w, 'd1')).toBeNull();
  });
  it('拒绝一人同一步多做和未来才投入的炉工记录', () => {
    const w = fixture();
    assignFurnaceDuty(w, 'd0');
    const h = w.mountainAid!.active!.duty!.helpers[0];
    h.workSteps = 1;
    h.lastWorkTick = w.tick + 1;
    expect(worldSchema.safeParse(w).success).toBe(false);
    w.tick++;
    expect(worldSchema.safeParse(w).success).toBe(true);
    h.workSteps = 2;
    expect(worldSchema.safeParse(w).success).toBe(false);
  });
  it('在册炉工强冲受伤立即离炉，已烧到最后一步的药也不会由伤者结算', () => {
    const w = createWorld(0, loadData());
    advance(w, 251);
    expect(startMountainAid(w)).toBeNull();
    expect(assignFurnaceDuty(w, 'd0')).toBeNull();
    const card = w.events.find(
      (e) => e.definitionId === 'EV_BRK_02' && e.roles.A === 'd0',
    )!;
    expect(card).toBeDefined();
    expect(resolveEvent(w, card.id, 2)).toBe(true);
    expect(w.disciples[0].state.injuredUntil).toBeGreaterThan(w.tick);
    expect(getFurnaceDuty(w).attendantId).toBeUndefined();
    expect(w.disciples[0].state.location).not.toBe('炼丹房');
    step(w);
    expect(getFurnaceDuty(w).helpers[0]).toMatchObject({
      workSteps: 0,
      batches: 0,
      pills: 0,
    });
  });
  it('交班时两人各用一步，接班者能续烧已付料的炉次，不能把前人的劳作记给自己', () => {
    const w = fixture();
    furnace(w, 'd0', 1);
    expect(assignFurnaceDuty(w, 'd1')).toBeNull();
    w.flags.alchemySteps = 3;
    w.resources.herb = 0;
    step(w);
    expect(w.flags.alchemySteps).toBe(1);
    expect(getFurnaceDuty(w).helpers[0]).toMatchObject({
      workSteps: 1,
      batches: 0,
      pills: 0,
    });
    w.disciples[1].flags.nextAlchemy = 1;
    step(w);
    expect(getFurnaceDuty(w).helpers[0]).toMatchObject({
      workSteps: 2,
      batches: 1,
      pills: 1,
    });
    expect(mountainAidView(w).active?.delivered).toBe(1);
    expect(w.resources.herb).toBe(0);
  });
  it('确实开工才记账，结清当步的最后一枚丹进回执，免重复领取', () => {
    const w = fixture();
    expect(assignFurnaceDuty(w, 'd0')).toBeNull();
    w.mountainAid!.active!.delivered = 1;
    w.flags.alchemySteps = 1;
    furnace(w, 'd0', 1).flags.nextAlchemy = 1;
    w.disciples[1].state.stepsLeft = 100;
    step(w);
    expect(w.mountainAid?.active).toBeUndefined();
    expect(getFurnaceDuty(w)).toMatchObject({
      open: false,
      helpers: [{ id: 'd0', workSteps: 1, batches: 1, pills: 1 }],
    });
    expect(w.mountainAid!.lastReceipt!.duty?.attendantId).toBeUndefined();
    const loaded = migrate(JSON.parse(JSON.stringify(snapshot(w, 50)))).world;
    expect(getFurnaceDuty(loaded)).toEqual(getFurnaceDuty(w));
    expect(assignFurnaceDuty(loaded, 'd0')).toBeTruthy();
  });
  it('下山或受伤会交回炉位；停炉、静养和休息不算劳作，失败的炉次也要算账', () => {
    const w = fixture();
    w.disciples[0].needs.energy = 10;
    w.disciples[1].state.stepsLeft = 100;
    expect(assignFurnaceDuty(w, 'd0')).toBeNull();
    w.flags.alchemySteps = 1;
    step(w);
    expect(getFurnaceDuty(w).helpers[0].workSteps).toBe(0);
    w.disciples[0].needs.energy = 95;
    w.flags.alchemyStop = w.tick + 3;
    step(w);
    expect(getFurnaceDuty(w).helpers[0].workSteps).toBe(0);
    w.flags.alchemyStop = 0;
    furnace(w, 'd0', 1).flags.nextAlchemy = -1;
    step(w);
    expect(getFurnaceDuty(w).helpers[0]).toMatchObject({
      workSteps: 1,
      batches: 1,
      pills: 0,
    });
    w.disciples[0].state.awayUntil = w.tick;
    step(w);
    expect(getFurnaceDuty(w).attendantId).toBeUndefined();
    w.disciples[1].state.injuredUntil = w.tick + 20;
    expect(assignFurnaceDuty(w, 'd1')).toMatch(/养伤/);
    advance(w, 30);
    expect(w.mountainAid?.lastReceipt?.outcome).toBe('expired');
    expect(getFurnaceDuty(w).helpers[0].workSteps).toBe(1);
  });
});
