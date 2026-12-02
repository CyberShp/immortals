import { expect, it } from 'vitest';
import { formatResourceChange } from '../src/display/format';
import {
  BACKUP,
  MemoryStorage,
  SaveManager,
  migrate,
  snapshot,
} from '../src/save';
import { startApprenticeship } from '../src/sim/apprenticeship';
import { loadData } from '../src/sim/data';
import { startFoundationPreparation } from '../src/sim/foundation-preparation';
import { assignFurnaceDuty } from '../src/sim/furnace-duty';
import {
  mountainAidView,
  redeemMountainVisit,
  startMountainAid,
} from '../src/sim/mountain-aid';
import {
  applyOffline,
  computeOffline,
  mergeUnreadReturns,
} from '../src/sim/offline';
import { advance, createWorld } from '../src/sim/world';

it('只记离开之后师徒真正同修的课数，再离山不会重报上一季', () => {
  const w = createWorld(99, loadData());
  expect(startApprenticeship(w, 'd5', 'd0')).toBeNull();
  advance(w, 12);
  const before = w.apprenticeship!.active!.lessons;
  expect(before).toBeGreaterThan(0);
  const returnHome = applyOffline(w, 1, 123456);
  const last = w.apprenticeship!.last!;
  const line = returnHome.assignments![0];
  expect(line).toContain('林守拙与陆青崖');
  expect(line).toContain(`又同修 ${last.lessons - before} 课`);
  expect(line).toContain(`${last.lessons}/6`);
  expect(applyOffline(w, 1, 789012).assignments).toBeUndefined();
});

it('备筑基和药约回报按各自离山前的人和账本结算', () => {
  const w = createWorld(0, loadData());
  advance(w, 50);
  expect(startMountainAid(w)).toBeNull();
  expect(assignFurnaceDuty(w, 'd2')).toBeNull();
  expect(startFoundationPreparation(w, 'd0')).toBeNull();
  advance(w, 3);
  const duty = w.mountainAid!.active!.duty!.helpers[0];
  const initial = structuredClone(duty);
  const delivered = w.mountainAid!.active!.delivered;
  const practice = w.foundationPreparation!.active!.practiceSteps;
  const { assignments } = applyOffline(w, 12, 8714243);
  const last = w.foundationPreparation!.last!;
  const receipt = w.mountainAid!.lastReceipt!;
  const helper = receipt.duty!.helpers[0];
  expect(assignments).toHaveLength(3);
  expect(assignments![0]).toContain(
    `${last.name}备筑基又实修 ${last.practiceSteps - practice} 步`,
  );
  expect(assignments![1]).toContain(
    `又交新丹 ${receipt.delivered - delivered} 枚`,
  );
  expect(assignments![2]).toContain(
    `${helper.name}值炉 ${helper.workSteps - initial.workSteps} 步，收炉 ${helper.batches - initial.batches} 次，成丹 ${helper.pills - initial.pills} 枚`,
  );
});

it('未读离线纪事跟随本档导出、导入和备份，已读后清除', async () => {
  const w = createWorld(42, loadData());
  const report = applyOffline(w, 12, 123456);
  const manager = new SaveManager(new MemoryStorage());
  const unread = snapshot(w, 3723456, report);
  const blank = snapshot(createWorld(73, loadData()), 3723456);
  await manager.import(JSON.stringify(unread), blank);
  expect((await manager.load()).save?.offlineReport).toEqual(report);
  expect(migrate(snapshot(w, 3723456))).not.toHaveProperty('offlineReport');
  await manager.import(JSON.stringify(blank), unread);
  expect((await manager.load()).save).not.toHaveProperty('offlineReport');
  expect(await manager.storage.read(BACKUP)).toEqual(unread);
  await manager.write(snapshot(w, 3723456, null));
  expect((await manager.load()).save).not.toHaveProperty('offlineReport');
});

it('连续两次离开只累加各次真实结算，短暂回山保留先前有名有姓的记录', () => {
  const w = createWorld(99, loadData());
  expect(startApprenticeship(w, 'd5', 'd0')).toBeNull();
  const start = { ...w.resources };
  const a = applyOffline(w, 3, 1);
  const b = applyOffline(w, 5, 1000000);
  const time = computeOffline(2e6, 2e6 + 12000);
  const brief = applyOffline(w, 0, 2e6, time);
  const joined = mergeUnreadReturns(mergeUnreadReturns(a, b), brief);
  expect(joined.rounds).toBe(8);
  expect(joined.visits).toBe(3);
  expect(joined.elapsedMs).toBe(a.elapsedMs + b.elapsedMs + 12000);
  expect(joined.assignments).toEqual(a.assignments);
  for (const key of ['herb', 'stone', 'pill', 'reputation'] as const)
    expect(joined.resources[key]).toBeCloseTo(w.resources[key] - start[key], 8);
  expect(joined.hints.length).toBeLessThanOrEqual(10);
  expect(snapshot(w, 2e6 + 12000, joined).offlineReport).toEqual(joined);
  expect(formatResourceChange(-2, 'pill')).toBe('-2');
  expect(formatResourceChange(8.52, 'herb')).toBe('+8.5');
  expect(formatResourceChange(-0.01, 'herb')).toBe('0');
});

it('两次分别立约并交足两丹，未读纪事仍按立约时刻各记一笔', () => {
  const w = createWorld(0, loadData());
  advance(w, 20);
  expect(startMountainAid(w)).toBeNull();
  const first = applyOffline(w, 1, 1796220200000);
  expect(first.assignments).toEqual([
    '第 20 步立约 · 山下药约又交新丹 2 枚，如约交清。',
  ]);
  while (!mountainAidView(w).eligiblePatients.length && w.tick < 100)
    advance(w, 1);
  const patient = mountainAidView(w).eligiblePatients[0];
  expect(redeemMountainVisit(w, patient.id)).toBeNull();
  expect(startMountainAid(w)).toBeNull();
  const secondStart = w.tick;
  const second = applyOffline(w, 1, 1796220000000 + secondStart * 10000);
  expect(second.assignments).toEqual([
    `第 ${secondStart} 步立约 · 山下药约又交新丹 2 枚，如约交清。`,
  ]);
  const both = mergeUnreadReturns(first, second);
  expect(both.assignments).toEqual([
    ...first.assignments!,
    ...second.assignments!,
  ]);
  expect(migrate(snapshot(w, 1796250000000, both)).offlineReport).toEqual(both);
});

it('旧版同文委任仍按次计数，收起早先回执后跨次、跨存档不重复计数', () => {
  const w = createWorld(0, loadData());
  const one = {
    ...applyOffline(w, 0, 0),
    assignments: ['山下药约又交新丹 2 枚，如约交清。'],
  };
  let joined = one as ReturnType<typeof applyOffline>;
  for (let i = 1; i < 11; i++) joined = mergeUnreadReturns(joined, one);
  expect(joined.assignments).toHaveLength(10);
  expect(joined.omittedAssignments).toBe(1);
  const saved = migrate(snapshot(w, 42, joined)).offlineReport!;
  const again = mergeUnreadReturns(saved, one);
  expect(again.visits).toBe(12);
  expect(again.assignments).toHaveLength(10);
  expect(again.omittedAssignments).toBe(2);
});
