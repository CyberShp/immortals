import { expect, it } from 'vitest';
import { formatLog } from '../src/display/format';
import { journey } from '../src/display/journey';
import { migrate, snapshot } from '../src/save';
import { eventDefinitions } from '../src/sim/catalog';
import { loadData } from '../src/sim/data';
import { applyOffline } from '../src/sim/offline';
import { getSwordBookClosure, settleSwordBook } from '../src/sim/sword-book';
import {
  advance,
  createWorld,
  isStoryCast,
  resolveEvent,
  selectRoles,
  step,
} from '../src/sim/world';

function firstChapter(mediated: boolean) {
  const w = createWorld(4, loadData());
  step(w);
  const dispute = w.events.find((e) => e.definitionId === 'EV_A1')!;
  expect(dispute.roles).toMatchObject({ A: 'd0', B: 'd1' });
  expect(resolveEvent(w, dispute.id, mediated ? 1 : 0)).toBe(true);
  return w;
}

it('当众调解后一季由原门人主动落款，去向与修炼收益分别记账', () => {
  const w = firstChapter(true);
  expect(getSwordBookClosure(w)?.blocked).toContain('30 步');
  advance(w, 30);
  const view = getSwordBookClosure(w)!;
  expect(view).toMatchObject({
    firstName: '陆青崖',
    secondName: '沈墨',
    blocked: null,
  });
  const before = structuredClone(w);
  expect(settleSwordBook(w, view.secondId, view.firstId)).toBeTruthy();
  expect(w).toEqual(before);
  expect(settleSwordBook(w, view.firstId, view.secondId)).toBeNull();
  const { swordBookClosure, logs, ...rest } = w;
  expect(swordBookClosure?.settledTick).toBe(31);
  expect(logs.at(-1)).toContain('就此揭过');
  expect({ ...rest, logs: before.logs }).toEqual(before);
  expect(isStoryCast(w, w.disciples[0])).toBe(false);
  expect(isStoryCast(w, w.disciples[1])).toBe(true); // 冰与酒仍待两人相见
  expect(journey(w).find((g) => g.id === 'story')?.done).toBe(true);
  const reloaded = migrate(JSON.parse(JSON.stringify(snapshot(w, 1310)))).world;
  const beforeRepeat = structuredClone(reloaded);
  expect(settleSwordBook(reloaded, 'd0', 'd1')).toBeTruthy();
  expect(reloaded).toEqual(beforeRepeat);
  for (const e of eventDefinitions.filter((e) => e.chain === 'A'))
    expect(selectRoles(reloaded, e)).toBeNull();
  expect(reloaded.rng).toEqual(before.rng);
  applyOffline(reloaded, 3, 1310);
  advance(reloaded, 120);
  expect(reloaded.flags['first:EV_A2']).toBeUndefined();
  expect(getSwordBookClosure(reloaded)?.settledTick).toBe(31);
});

it('保留原线与战书，准斗、禁斗均能收到合乎经过的下文', () => {
  const source = firstChapter(false);
  advance(source, 30);
  const challenge = source.events.find((e) => e.definitionId === 'EV_A2')!;
  expect(challenge).toBeDefined();
  expect(getSwordBookClosure(source)).toBeNull();
  expect(settleSwordBook(source, 'd0', 'd1')).toBeTruthy();
  for (const choice of [0, 1]) {
    const w = structuredClone(source);
    expect(resolveEvent(w, challenge.id, choice)).toBe(true);
    for (
      let i = 0;
      i < 160 && !w.events.some((e) => e.definitionId === 'EV_A3');
      i++
    )
      step(w);
    const chapter = w.events.find((e) => e.definitionId === 'EV_A3')!;
    expect(formatLog(chapter.hint)).toBe('先前那封战书有了下文');
    if (choice === 1) expect(chapter.hint).toBe('先前那封战书有了下文');
    expect(chapter.roles).toEqual(challenge.roles);
    expect(resolveEvent(w, chapter.id, 0)).toBe(true);
    expect(w.flags['done:EV_A3']).toBeDefined();
    expect(w.swordBookClosure).toBeUndefined();
  }
  expect(formatLog('第4季 · 后山那场比剑有了下文：冷处理')).toBe(
    '第4季 · 先前那封战书有了下文：冷处理',
  );
});

it('只有原两位在山、愿和、手头没有请示时可以签；旧档阅读不代签', () => {
  const w = firstChapter(true);
  advance(w, 30);
  const before = structuredClone(w);
  const old = migrate({ ...snapshot(w, 31), version: 2 });
  expect(getSwordBookClosure(old.world)?.blocked).toBeNull();
  expect(w).toEqual(before);
  const [first, second] = w.disciples;
  second.state.awayUntil = 80;
  expect(settleSwordBook(w, first.id, second.id)).toContain('回山');
  second.state.awayUntil = 0;
  second.relations[first.id] = { value: -5, tags: [] };
  expect(settleSwordBook(w, first.id, second.id)).toContain('芥蒂');
  second.relations[first.id].value = 0;
  const early = createWorld(4, loadData());
  step(early);
  const event = structuredClone(early.events[0]);
  event.definitionId = 'EV_ADV_01';
  event.roles = { A: first.id };
  w.events.push(event);
  expect(settleSwordBook(w, first.id, second.id)).toContain('请示');
  w.events.pop();
  second.remainingSeasons = 0;
  expect(settleSwordBook(w, first.id, second.id)).toContain('离世');
  expect(w.swordBookClosure).toBeUndefined();
  expect(w.rng).toEqual(before.rng);
});
