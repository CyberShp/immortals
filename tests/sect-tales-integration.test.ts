import { expect, it } from 'vitest';
import { MemoryStorage, SaveManager, snapshot } from '../src/save';
import { loadData } from '../src/sim/data';
import { applyOffline } from '../src/sim/offline';
import { chooseSectTale, getSectTales } from '../src/sim/sect-tales';
import { advance, createWorld, step, type World } from '../src/sim/world';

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

it('loads an existing save with no sect tales and keeps the opening world deterministic', async () => {
  const initial = fresh();
  const manager = new SaveManager(new MemoryStorage());
  await manager.write(snapshot(initial, 1234));
  const loaded = (await manager.load()).save!.world;
  expect(loaded).not.toHaveProperty('sectTales');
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
