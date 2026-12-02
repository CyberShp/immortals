import { expect, it } from 'vitest';
import { taleAftermath } from '../src/display/tale-aftermath';
import { formatResource } from '../src/display/format';
import { MemoryStorage, SaveManager, snapshot } from '../src/save';
import { loadData, storageCapacity } from '../src/sim/data';
import { applyOffline } from '../src/sim/offline';
import { chooseSectTale, getSectTales } from '../src/sim/sect-tales';
import {
  advance,
  createWorld,
  resolveEvent,
  step,
  type World,
} from '../src/sim/world';

const fresh = () => createWorld(42, loadData());
type TaleId = ReturnType<typeof getSectTales>[number]['id'];
const tale = (w: World, id: TaleId) =>
  getSectTales(w).find((entry) => entry.id === id)!;

function waitForChoice(w: World, id: TaleId, maximumSteps = 360) {
  for (let i = 0; i <= maximumSteps; i++) {
    const view = tale(w, id);
    if (
      view.status === 'ended' ||
      (view.status === 'ready' &&
        view.choices.some((choice) => !choice.blocked))
    )
      return view;
    if (i < maximumSteps) step(w);
  }
  throw new Error(
    `${id} 未在 ${maximumSteps} 步内进入可选章节，当前为 ${tale(w, id).status}`,
  );
}

function playChoices(w: World, id: TaleId, choices: string[]) {
  for (const choice of choices) {
    const view = waitForChoice(w, id);
    expect(chooseSectTale(w, id, view.nodeId!, choice)).toBeNull();
  }
}

it('loads an existing save with no sect tales and keeps the opening world deterministic', async () => {
  const initial = fresh();
  const manager = new SaveManager(new MemoryStorage());
  await manager.write(snapshot(initial, 1234));
  const loaded = (await manager.load()).save!.world;
  expect(loaded).not.toHaveProperty('sectTales');
  expect(taleAftermath(loaded, 'romance')).toBeNull();
  expect(taleAftermath(loaded, 'vengeance')).toBeNull();
  advance(initial, 6);
  advance(loaded, 6);
  expect(loaded).toEqual(initial);
});

it('can read unlocked opening scenes without altering a save or consuming random rolls', () => {
  const w = fresh();
  for (const id of ['romance', 'vengeance'] as const) {
    const first = waitForChoice(w, id);
    expect(first.history).toHaveLength(0);
    const untouched = structuredClone(w);
    expect(tale(w, id)).toEqual(first);
    expect(w).toEqual(untouched);
  }
  expect(w).not.toHaveProperty('sectTales');
});

it('rejects a choice dated after the saved world and keeps the active save', async () => {
  const w = fresh();
  const view = waitForChoice(w, 'romance');
  const choice = view.choices.find((option) => !option.blocked)!;
  expect(chooseSectTale(w, 'romance', view.nodeId!, choice.id)).toBeNull();
  const manager = new SaveManager(new MemoryStorage());
  const original = snapshot(w, 1234);
  await manager.write(original);
  const invalid = structuredClone(original);
  invalid.world.sectTales!.romance![0].tick = w.tick + 1;
  await expect(
    manager.import(JSON.stringify(invalid), original),
  ).rejects.toThrow(/故事选择时间超过当前世界时刻/);
  expect((await manager.load()).save).toEqual(original);
});

it.each([
  ['romance', 'd0'],
  ['vengeance', 'd2'],
] as const)(
  '%s waits for its disciple to actually return after the expected date',
  (id, actorId) => {
    const w = fresh();
    const opening = waitForChoice(w, id);
    const actor = w.disciples.find((d) => d.id === actorId)!;
    if (w.tick < 2) advance(w, 2 - w.tick);
    actor.state.awayUntil = w.tick - 1;
    actor.state.behavior = '历练';
    actor.state.location = '山外';
    expect(tale(w, id).status).toBe('waiting');
    expect(
      chooseSectTale(w, id, opening.nodeId!, opening.choices[0].id),
    ).not.toBeNull();
    expect(w).not.toHaveProperty('sectTales');
    const returned = waitForChoice(w, id);
    expect(actor.state.awayUntil).toBe(0);
    expect(returned.nodeId).toBe(opening.nodeId);
    expect(returned.history).toHaveLength(0);
  },
);

it('keeps the expanded herb store after a normal settlement and save reload', async () => {
  const w = fresh();
  for (const id of ['listen', 'invite-families', 'return-spring']) {
    const view = waitForChoice(w, 'vengeance');
    const before = w.capacity.herb;
    expect(chooseSectTale(w, 'vengeance', view.nodeId!, id)).toBeNull();
    const hall = w.buildings.find((b) => b.id === 'B_HALL')!;
    expect((w.capacity.herb - before) * hall.level).toBe(
      id === 'return-spring' ? 20 : 0,
    );
  }
  const manager = new SaveManager(new MemoryStorage());
  await manager.write(snapshot(w, 456));
  const read = (await manager.load()).save!.world;
  expect(read.capacity.herb).toBe(w.capacity.herb);
  expect(tale(read, 'vengeance').ending).toBe('温石渡重新开船');
  const stock = (world: World) =>
    `全宗现存灵草 ${formatResource(world.resources.herb, 'herb')}，仓容 ${storageCapacity(world, 'herb')}。`;
  const before = structuredClone(read);
  const view = taleAftermath(read, 'vengeance');
  expect(view?.title).toBe('温石旧药仓');
  expect(view?.lines.join('')).toContain(stock(read));
  expect(storageCapacity(read, 'herb')).toBe(320);
  expect(taleAftermath(read, 'vengeance')).toEqual(view);
  expect(read).toEqual(before);
  for (let i = 0; i < 30 && read.resources.herb === before.resources.herb; i++)
    step(read);
  expect(read.resources.herb).not.toBe(before.resources.herb);
  expect(taleAftermath(read, 'vengeance')?.lines.join('')).toContain(
    stock(read),
  );
  expect(storageCapacity(read, 'herb')).toBe(320);
});

it('revisits the original couple from an existing vow, using their current work, whereabouts and genuine shared practice', async () => {
  const w = fresh();
  playChoices(w, 'romance', ['speak', 'share']);
  const choice = waitForChoice(w, 'romance').choices.find(
    (c) => c.id === 'vow',
  )!;
  expect(choice.consequence).toMatch(/同一处修炼.*两成.*突破.*20/);
  expect(taleAftermath(w, 'romance')).toBeNull();
  playChoices(w, 'romance', ['vow']);
  const manager = new SaveManager(new MemoryStorage());
  await manager.write(snapshot(w, 1234));
  const read = (await manager.load()).save!.world;
  expect(taleAftermath(read, 'romance')).toEqual(taleAftermath(w, 'romance'));

  const [lu, qian] = ['d0', 'd4'].map((id) =>
    read.disciples.find((d) => d.id === id)!,
  );
  const observed = new Set<string>();
  for (let i = 0; i < 600; i++) {
    step(read);
    const view = taleAftermath(read, 'romance')!;
    const text = view.lines.join('');
    expect(view.title).toBe('道侣近况');
    const joint =
      !lu.state.awayUntil &&
      !qian.state.awayUntil &&
      lu.state.behavior === '修炼' &&
      qian.state.behavior === '修炼' &&
      lu.state.location === qian.state.location;
    expect(text.includes('同修。')).toBe(joint);
    if (joint) {
      expect(text).toContain(`陆青崖与钱多多正在${lu.state.location}同修。`);
      observed.add('joint');
    }
    for (const d of [lu, qian]) {
      if (d.state.awayUntil) {
        expect(text).toContain(`${d.name}正在山外历练。`);
        observed.add('away');
      } else if (d.state.behavior === '做工') {
        expect(text).toContain(`${d.name}在${d.state.location}做工。`);
        observed.add('working');
      }
    }
    if (observed.size === 3) break;
  }
  expect([...observed].sort()).toEqual(['away', 'joint', 'working']);
  lu.remainingSeasons = 0;
  lu.stage = '坐化';
  const before = structuredClone(read);
  const memorial = taleAftermath(read, 'romance')!;
  expect(memorial.lines.join('')).toContain('陆青崖已坐化。');
  expect(memorial.lines.join('')).not.toMatch(/同修|两成|心境/);
  expect(taleAftermath(read, 'romance')).toEqual(memorial);
  expect(read).toEqual(before);
  lu.name = '新门人';
  const absent = taleAftermath(read, 'romance')!.lines.join('');
  expect(absent).toContain('陆青崖已不在门人名册中。');
  expect(absent).not.toMatch(/新门人|坐化|同修|两成|心境/);
});

it.each<[TaleId, string[]]>([
  ['romance', ['speak', 'walk', 'friends']],
  ['romance', ['letter', 'answer', 'letters']],
  ['vengeance', ['listen', 'invite-families', 'public-verdict']],
  ['vengeance', ['listen', 'invite-families', 'challenge']],
])('keeps other %s endings as their original receipts', (id, choices) => {
  const w = fresh();
  playChoices(w, id, choices);
  expect(tale(w, id).status).toBe('ended');
  const before = structuredClone(w);
  expect(taleAftermath(w, id)).toBeNull();
  expect(w).toEqual(before);
});

it('preserves both unfinished stories in the same save without consuming either choice', async () => {
  const w = fresh();
  for (const id of ['romance', 'vengeance'] as const) {
    const opening = waitForChoice(w, id);
    const picked = opening.choices.find((option) => !option.blocked)!;
    expect(chooseSectTale(w, id, opening.nodeId!, picked.id)).toBeNull();
  }
  const manager = new SaveManager(new MemoryStorage());
  await manager.write(snapshot(w, 222));
  const read = (await manager.load()).save!.world;
  const histories = getSectTales(read).map((view) => view.history);
  expect(histories.map((h) => h.length)).toEqual([1, 1]);
  applyOffline(read, 2, 222);
  expect(getSectTales(read).map((view) => view.history)).toEqual(histories);
});

it.each(['romance', 'vengeance'] as const)(
  '%s keeps choices through save, offline time and the ending',
  async (id) => {
    let w = fresh();
    const manager = new SaveManager(new MemoryStorage());
    let view = waitForChoice(w, id);
    for (let count = 0; count < 16 && view.status !== 'ended'; count++) {
      expect(view.status).toBe('ready');
      const node = view.nodeId!;
      const choice = view.choices.find((option) => !option.blocked)!;
      expect(chooseSectTale(w, id, node, choice.id)).toBeNull();
      const played = tale(w, id);
      expect(played.history).toHaveLength(count + 1);
      expect(played.history.at(-1)?.label).toBe(choice.label);
      expect(played.history.at(-1)?.tick).toBe(w.tick);
      const afterChoice = structuredClone(w);
      expect(chooseSectTale(w, id, node, choice.id)).not.toBeNull();
      expect(w).toEqual(afterChoice);

      await manager.write(snapshot(w, 1000 + count));
      w = (await manager.load()).save!.world;
      expect(tale(w, id)).toEqual(played);

      if (count === 0) {
        applyOffline(w, 2, 1000);
        expect(tale(w, id).history).toEqual(played.history);
      }
      view = waitForChoice(w, id);
    }
    expect(view.status).toBe('ended');
    expect(view.ending).toBeTruthy();
    const finalHistory = structuredClone(view.history);
    advance(w, 30);
    expect(tale(w, id).history).toEqual(finalHistory);
  },
);

it.each([
  ['romance', 'd4', '钱多多', 132, 189],
  ['vengeance', 'd2', '白芷', 106, 137],
] as const)(
  'exposes only the real %s cast member’s original travel petition and never decides a chapter',
  (id, actorId, name, depart, back) => {
    const w = createWorld(0, loadData());
    advance(w, depart);
    const offer = tale(w, id);
    expect(offer.status).toBe('ready');
    const original = structuredClone(w);
    expect(offer.travel).toEqual([
      {
        discipleId: actorId,
        name,
        outside: false,
        stepsUntilReturnEligible: null,
        petitionKind: 'departure',
        petitionId: 'EV_ADV_01@' + depart,
      },
    ]);
    expect(tale(w, id)).toEqual(offer);
    expect(w).toEqual(original);
    const staying = structuredClone(w);
    expect(resolveEvent(staying, offer.travel![0].petitionId!, 1)).toBe(true);
    expect(tale(staying, id).travel).toBeUndefined();
    expect(tale(staying, id).history).toHaveLength(0);

    expect(resolveEvent(w, offer.travel![0].petitionId!, 0)).toBe(true);
    expect(tale(w, id)).toMatchObject({
      status: 'waiting',
      travel: [
        {
          discipleId: actorId,
          outside: true,
          stepsUntilReturnEligible: 30,
          petitionId: null,
          petitionKind: null,
        },
      ],
    });
    expect(
      chooseSectTale(w, id, offer.nodeId!, offer.choices[0].id),
    ).toBeTruthy();
    advance(w, back - w.tick);
    const returnOffer = tale(w, id);
    expect(returnOffer.travel).toEqual([
      {
        discipleId: actorId,
        name,
        outside: true,
        stepsUntilReturnEligible: 0,
        petitionKind: 'return',
        petitionId: 'EV_ADV_02@' + back,
      },
    ]);
    expect(returnOffer.history).toHaveLength(0);
    expect(resolveEvent(w, returnOffer.travel![0].petitionId!, 1)).toBe(true);
    expect(tale(w, id)).toMatchObject({
      status: 'ready',
      nodeId: offer.nodeId,
      history: [],
    });
    expect(tale(w, id).travel).toBeUndefined();
    expect(
      chooseSectTale(w, id, offer.nodeId!, offer.choices[0].id),
    ).toBeNull();
    expect(tale(w, id).history).toHaveLength(1);
  },
);

it('keeps both travellers visible while one returns, and respects the original scheduler even after the trip is due', () => {
  const w = createWorld(82, loadData());
  advance(w, 171);
  expect(
    tale(w, 'romance').travel?.map((p) => [p.name, p.stepsUntilReturnEligible]),
  ).toEqual([
    ['陆青崖', 5],
    ['钱多多', 30],
  ]);
  advance(w, 34);
  const both = tale(w, 'romance');
  expect(both.hint).toContain('陆青崖、钱多多');
  expect(w.disciples[0].state.awayUntil).toBeLessThan(w.tick);
  expect(both.travel).toMatchObject([
    { discipleId: 'd0', petitionId: null, stepsUntilReturnEligible: 6 },
    {
      discipleId: 'd4',
      petitionId: 'EV_ADV_02@205',
      petitionKind: 'return',
      stepsUntilReturnEligible: 0,
    },
  ]);
  expect(resolveEvent(w, 'EV_ADV_02@205', 1)).toBe(true);
  expect(tale(w, 'romance').travel?.map((p) => p.discipleId)).toEqual(['d0']);
  expect(tale(w, 'romance').status).toBe('waiting');
  advance(w, 12);
  expect(tale(w, 'romance').travel?.[0].petitionId).toBe('EV_ADV_02@217');
  expect(resolveEvent(w, 'EV_ADV_02@217', 1)).toBe(true);
  expect(tale(w, 'romance').status).toBe('ready');
});

it('reveals no travel from locked or completed tales or from a replacement in the original role slot', () => {
  const w = fresh();
  w.disciples[0].state.awayUntil = 33;
  expect(tale(w, 'romance').travel).toBeUndefined();
  advance(w, 30);
  expect(tale(w, 'romance').travel?.[0].stepsUntilReturnEligible).toBe(61);
  w.disciples[0].name = '另一位门人';
  expect(tale(w, 'romance').travel).toBeUndefined();
  const ended = fresh();
  let v = waitForChoice(ended, 'romance');
  while (v.status !== 'ended') {
    const option = v.choices.find((o) => !o.blocked)!;
    expect(chooseSectTale(ended, 'romance', v.nodeId!, option.id)).toBeNull();
    v = waitForChoice(ended, 'romance');
  }
  ended.disciples[0].state.awayUntil = ended.tick + 30;
  expect(tale(ended, 'romance')).toMatchObject({
    status: 'ended',
    ending: v.ending,
  });
  expect(tale(ended, 'romance').travel).toBeUndefined();
});
