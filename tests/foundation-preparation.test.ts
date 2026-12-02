import { expect, it } from 'vitest';
import { migrate, snapshot } from '../src/save';
import { eventDefinitions } from '../src/sim/catalog';
import { CONFIG as C } from '../src/sim/config';
import {
  ensureCultivation,
  startSeasonCultivation,
} from '../src/sim/cultivation';
import { loadData } from '../src/sim/data';
import {
  cancelFoundationPreparation,
  getFoundationPreparation,
  getFoundationPreparationReceipt,
  getFoundationWait,
  startFoundationPreparation,
} from '../src/sim/foundation-preparation';
import { applyOffline } from '../src/sim/offline';
import { assignFurnaceDuty, cancelFurnaceDuty } from '../src/sim/furnace-duty';
import { startMountainAid } from '../src/sim/mountain-aid';
import { makeRng } from '../src/sim/rng';
import {
  advance,
  createWorld,
  resolveEvent,
  step,
  type World,
} from '../src/sim/world';

const fresh = () => createWorld(42, loadData());
const view = getFoundationPreparation;
const sign = startFoundationPreparation;
function fixture(xp = 0) {
  const w = fresh(),
    d = w.disciples[0];
  d.realm = { major: '炼气', layer: 3, xp };
  return { w, d };
}
function queue(w: World, definitionId: string, actor = 'd0') {
  const def = eventDefinitions.find((e) => e.id === definitionId)!;
  const e = {
    id: definitionId + '@' + w.tick,
    definitionId,
    createdTick: w.tick,
    kind: def.kind,
    priority: def.priority,
    hint: def.hint,
    text: def.text,
    choices: structuredClone(def.options),
    options: def.options.map((o) => o.label),
    defaultOption: 0,
    chain: !!def.chain,
    roles: { A: actor },
  };
  w.events.push(e);
  return e;
}
function nearFirstRequest() {
  const w = fresh();
  advance(w, 64);
  expect(view(w).candidates[0]).toMatchObject({
    discipleId: 'd0',
    xp: 186,
    blocked: null,
  });
  expect(sign(w, 'd0')).toBeNull();
  advance(w, 2);
  expect(view(w).last).toMatchObject({
    practiceSteps: 2,
    startXp: 186,
    finishedTick: 66,
    petitionId: null,
  });
  expect(view(w).last!.xp).toEqual(w.disciples[0].realm.xp);
  expect(view(w).active).toBeNull();
  while (!view(w).last?.petitionId && w.tick < 220) step(w);
  const request = view(w).last!.petitionId!;
  expect(w.events.find((e) => e.id === request)).toMatchObject({
    definitionId: 'EV_BRK_02',
    roles: { A: 'd0' },
  });
  return { w, request };
}

it('leaves existing saves byte-for-byte alone when inspecting candidates', () => {
  const a = fresh(),
    b = fresh();
  for (let i = 0; i < 180; i++) {
    const raw = JSON.stringify(a);
    view(a);
    expect(JSON.stringify(a)).toBe(raw);
    step(a);
    step(b);
  }
  expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  const old = snapshot(a, 123);
  expect(migrate(old).world).not.toHaveProperty('foundationPreparation');
});

it('修满后只能从真实当事人的原卡继续，查询不会替她生成请示', () => {
  const w = fresh();
  advance(w, 64);
  expect(sign(w, 'd0')).toBeNull();
  advance(w, 2);
  const unrelated = queue(w, 'EV_BRK_02', 'd2');
  const shared = queue(w, 'EV_B2', 'd5');
  Object.assign(shared.roles, { B: 'd0' });
  const original = JSON.stringify(w);
  const waiting = getFoundationWait(w, 'd0');
  expect(waiting?.petitionId).toBeNull();
  expect(waiting?.involved?.id).toBe(shared.id);
  expect(waiting?.otherName).toBe('白芷');
  expect(getFoundationWait(w, unrelated.roles.A)).toBeNull();
  expect(JSON.stringify(w)).toBe(original);
  const issued = nearFirstRequest();
  expect(getFoundationWait(issued.w, 'd0')?.petitionId).toBe(issued.request);
});

it('rejects unsuitable people and unresolved departures; a different disciple can still prepare', () => {
  const { w, d } = fixture();
  const clean = structuredClone(w);
  expect(sign(w, 'd1')).toBeTruthy();
  expect(sign(w, 'unknown')).toBeTruthy();
  expect(w).toEqual(clean);
  d.state.awayUntil = 3;
  expect(sign(w, d.id)).toMatch(/山外/);
  d.state.awayUntil = 0;
  d.state.injuredUntil = 3;
  expect(sign(w, d.id)).toMatch(/养伤/);
  d.state.injuredUntil = 0;
  queue(w, 'EV_ADV_01');
  expect(sign(w, d.id)).toMatch(/下山/);
  const other = w.disciples[1];
  other.realm = { major: '炼气', layer: 3, xp: 0 };
  expect(sign(w, other.id)).toBeNull();
  w.events = [];
  expect(sign(w, d.id)).toMatch(/已有一人/);
  expect(cancelFoundationPreparation(w, d.id)).toBeTruthy();
  expect(cancelFoundationPreparation(w, other.id)).toBeNull();
  queue(w, 'EV_BRK_02');
  expect(sign(w, d.id)).toMatch(/请示/);
  w.events = [];
  d.realm.xp = 200;
  expect(sign(w, d.id)).toMatch(/修为已足/);
});

it('uses a real working step, pays the normal energy cost, respects full seats and can be withdrawn', () => {
  const { w, d } = fixture();
  d.state.behavior = '做工';
  d.state.location = '采石点';
  d.state.stepsLeft = 8;
  for (const other of w.disciples.slice(1, 4)) {
    other.state.behavior = '修炼';
    other.state.location = '静修室';
    other.state.stepsLeft = 3;
  }
  const control = structuredClone(w);
  const inventory = { ...w.resources };
  expect(sign(w, d.id)).toBeNull();
  expect(w.resources).toEqual(inventory);
  step(w);
  step(control);
  expect(d.state).toMatchObject({
    behavior: '修炼',
    location: '空地',
    stepsLeft: 0,
  });
  expect(d.needs.energy).toBe(90 - C.energyCost.修炼);
  expect(w.resources.stone).toBeLessThan(control.resources.stone);
  expect(d.realm.xp).toBeGreaterThan(control.disciples[0].realm.xp);
  expect(view(w).active!.practiceSteps).toBe(1);
  expect(cancelFoundationPreparation(w, d.id)).toBeNull();
  const copy = migrate(snapshot(w, 100)).world;
  expect(view(copy).last).toMatchObject({
    practiceSteps: 1,
    result: expect.stringContaining('撤回'),
  });
  expect(view(copy).active).toBeNull();
  expect(cancelFoundationPreparation(copy, d.id)).toBeTruthy();
});

it('honours low energy and injuries; only actual training counts, including the last calendar step', () => {
  const { w, d } = fixture();
  d.needs.energy = 20;
  expect(sign(w, d.id)).toBeNull();
  step(w);
  expect(d.state.behavior).toBe('休息');
  expect(view(w).active!.practiceSteps).toBe(0);
  d.state.injuredUntil = w.tick + 29;
  advance(w, 28);
  expect(w.tick).toBe(29);
  expect(view(w).active!.practiceSteps).toBe(0);
  step(w);
  expect(view(w).last).toMatchObject({
    finishedTick: 30,
    practiceSteps: 1,
    result: expect.stringContaining('期满'),
  });
  expect(d.state.behavior).toBe('修炼');
  expect(view(w).active).toBeNull();
});

it('closes immediately on actual departure and on the normal death step', () => {
  const { w, d } = fixture();
  expect(sign(w, d.id)).toBeNull();
  expect(resolveEvent(w, queue(w, 'EV_ADV_01').id, 0)).toBe(true);
  expect(view(w).last).toMatchObject({
    practiceSteps: 0,
    result: expect.stringContaining('离山'),
  });
  const next = fixture();
  next.w.tick = 29;
  next.d.remainingSeasons = 1;
  expect(sign(next.w, next.d.id)).toBeNull();
  step(next.w);
  expect(next.d.remainingSeasons).toBe(0);
  expect(view(next.w).last).toMatchObject({
    finishedTick: 30,
    result: expect.stringContaining('已故'),
  });
});

it('prevents both directions of overlapping intensive study before any fees are charged', () => {
  const { w, d } = fixture();
  w.tick = 95;
  w.resources.pill = 12;
  ensureCultivation(w).techniquesKnown.push('闲云吐纳法');
  expect(sign(w, d.id)).toBeNull();
  expect(startSeasonCultivation(w, d.id, '精修', '闲云吐纳法')).toMatch(
    /备筑基/,
  );
  expect(w.resources.pill).toBe(12);
  expect(startSeasonCultivation(w, 'd1', '精修', '闲云吐纳法')).toBeNull();
  const other = fixture();
  other.w.tick = 95;
  other.w.resources.pill = 12;
  ensureCultivation(other.w).techniquesKnown.push('闲云吐纳法');
  expect(
    startSeasonCultivation(other.w, other.d.id, '精修', '闲云吐纳法'),
  ).toBeNull();
  expect(sign(other.w, other.d.id)).toMatch(/精修/);
});

it('hands the first normal petition across save/load; offline keeps the protected decision available', () => {
  const { w, request } = nearFirstRequest();
  const copy = migrate(snapshot(w, 99)).world;
  copy.resources.pill = 3;
  expect(view(copy).last!.petitionId).toBe(request);
  expect(resolveEvent(copy, request, 0, { offline: true })).toBe(false);
  expect(copy.resources.pill).toBe(3);
  expect(view(copy).last!.petitionId).toBe(request);
  const active = fresh();
  advance(active, 64);
  sign(active, 'd0');
  applyOffline(active, 1, 100);
  expect(active.disciples[0].realm.major).toBe('炼气');
  expect(view(active).active).toBeNull();
  expect(view(active).last!.practiceSteps).toBeGreaterThan(0);
});

it('resumes the same active step after reload and rejects a future start or invented practice time', () => {
  const w = fresh();
  advance(w, 64);
  expect(sign(w, 'd0')).toBeNull();
  step(w);
  const saved = snapshot(w, 123);
  const loaded = migrate(saved).world;
  expect(view(loaded).active).toEqual(view(w).active);
  step(w);
  step(loaded);
  expect(view(loaded).last).toEqual(view(w).last);
  const invalid = structuredClone(saved);
  invalid.world.foundationPreparation!.active!.practiceSteps = 2;
  expect(() => migrate(invalid)).toThrow(/静修日期/);
  invalid.world.foundationPreparation!.active!.practiceSteps = 0;
  invalid.world.foundationPreparation!.active!.startTick = 66;
  expect(() => migrate(invalid)).toThrow(/静修日期/);
});

it('prevents double-booking the same furnace attendant in either order', () => {
  const { w, d } = fixture();
  w.resources.herb = 30;
  expect(startMountainAid(w)).toBeNull();
  expect(assignFurnaceDuty(w, d.id)).toBeNull();
  expect(sign(w, d.id)).toMatch(/值炉/);
  expect(cancelFurnaceDuty(w, d.id)).toBeNull();
  expect(sign(w, d.id)).toBeNull();
  expect(assignFurnaceDuty(w, d.id)).toMatch(/备筑基/);
  expect(assignFurnaceDuty(w, 'd1')).toBeNull();
});

it.each([
  [1, '筑基', '成功'],
  [4, '炼气', '未成'],
] as const)(
  'rolls the original paid breakthrough unchanged with RNG seed %s',
  (seed, realm, result) => {
    const { w, request } = nearFirstRequest();
    w.rng = makeRng(seed);
    w.resources.pill = 3;
    const control = structuredClone(w);
    delete control.foundationPreparation;
    expect(resolveEvent(w, request, 0)).toBe(true);
    expect(resolveEvent(control, request, 0)).toBe(true);
    expect(w.disciples[0].realm.major).toBe(realm);
    expect(w.resources.pill).toBe(0);
    expect(view(w).last).toMatchObject({
      petitionId: null,
      result: expect.stringContaining(result),
    });
    expect(w.disciples).toEqual(control.disciples);
    expect(w.rng).toEqual(control.rng);
    expect(w.resources).toEqual(control.resources);
  },
);

it('respects insufficient stock and only reports the original wait choice once', () => {
  const { w, request } = nearFirstRequest();
  w.resources.pill = 2;
  expect(resolveEvent(w, request, 0)).toBe(false);
  expect(view(w).last!.petitionId).toBe(request);
  expect(resolveEvent(w, request, 1)).toBe(true);
  expect(w.resources.pill).toBe(2);
  expect(view(w).last).toMatchObject({
    petitionId: null,
    result: expect.stringContaining('暂缓'),
  });
  expect(resolveEvent(w, request, 1)).toBe(false);
});

function twoNaturalReceipts() {
  const w = createWorld(0, loadData());
  advance(w, 328);
  expect(sign(w, 'd4')).toBeNull();
  advance(w, 16);
  const first = getFoundationPreparationReceipt(w, 'd4')!;
  expect(first).toMatchObject({ name: '钱多多', petitionId: 'EV_BRK_02@344' });
  expect(sign(w, 'd6')).toBeNull();
  advance(w, 9);
  expect(view(w).last).toMatchObject({ name: '温如玉', finishedTick: 353 });
  return w;
}

it('keeps personal requests across overlapping courses and reloads without changing the latest completion', () => {
  const w = migrate(snapshot(twoNaturalReceipts(), 10)).world;
  const second = getFoundationPreparationReceipt(w, 'd6')!;
  const first = getFoundationPreparationReceipt(w, 'd4')!;
  expect(view(w).receipts.map((r) => r.discipleId)).toEqual(['d6', 'd4']);
  expect(resolveEvent(w, first.petitionId!, 0)).toBe(true);
  const read = migrate(snapshot(w, 20)).world;
  expect(getFoundationPreparationReceipt(read, 'd4')).toMatchObject({
    discipleId: 'd4',
    result: expect.stringContaining('成功'),
    petitionId: null,
    finishedTick: first.finishedTick,
  });
  expect(getFoundationPreparationReceipt(read, 'd6')).toEqual(second);
  expect(view(read).last).toEqual(second);
  expect(view(read).receipts.map((r) => r.discipleId)).toEqual(['d6', 'd4']);
});

it('attributes postponement or a displaced request to its actual owner; a later petition cannot rewrite either result', () => {
  const w = twoNaturalReceipts();
  const request = getFoundationPreparationReceipt(w, 'd4')!.petitionId!;
  const displaced = structuredClone(w);
  w.resources.pill = 2;
  expect(resolveEvent(w, request, 1)).toBe(true);
  expect(getFoundationPreparationReceipt(w, 'd4')?.result).toContain('暂缓');
  const original = displaced.events.find((e) => e.id === request)!;
  displaced.events = displaced.events.filter((e) => e !== original);
  const replacement = structuredClone(original);
  replacement.id = request + '-new';
  replacement.createdTick = displaced.tick;
  displaced.events.push(replacement);
  step(displaced);
  expect(getFoundationPreparationReceipt(displaced, 'd4')).toMatchObject({
    petitionId: null,
    result: expect.stringContaining('移出'),
  });
  expect(view(displaced).last?.discipleId).toBe('d6');
  displaced.resources.pill = 3;
  expect(resolveEvent(displaced, replacement.id, 0)).toBe(true);
  expect(getFoundationPreparationReceipt(displaced, 'd4')?.result).toContain(
    '移出',
  );
  expect(
    getFoundationPreparationReceipt(displaced, 'd6')?.result,
  ).not.toContain('移出');
});

it('supports old single-receipt saves and replaces only the same person when reappointed', () => {
  const { w, d } = fixture(),
    other = w.disciples[1];
  other.realm = { major: '炼气', layer: 3, xp: 0 };
  expect(sign(w, d.id)).toBeNull();
  expect(cancelFoundationPreparation(w, d.id)).toBeNull();
  const legacy = migrate(snapshot(w, 5)).world;
  expect(legacy.foundationPreparation).not.toHaveProperty('previous');
  const before = JSON.stringify(legacy);
  expect(getFoundationPreparationReceipt(legacy, d.id)).toEqual(
    view(legacy).last,
  );
  expect(getFoundationPreparationReceipt(legacy, 'd4')).toBeNull();
  expect(JSON.stringify(legacy)).toBe(before);
  for (const id of [other.id, d.id, other.id, d.id]) {
    expect(sign(legacy, id)).toBeNull();
    step(legacy);
    expect(cancelFoundationPreparation(legacy, id)).toBeNull();
    expect(view(legacy).receipts).toHaveLength(2);
    expect(view(legacy).last?.discipleId).toBe(id);
  }
  const save = snapshot(legacy, 6);
  expect(save.world.foundationPreparation!.previous).toHaveLength(1);
  save.world.foundationPreparation!.previous!.push({
    ...save.world.foundationPreparation!.last!,
  });
  expect(() => migrate(save)).toThrow(/回执重复|结算次序/);
});
