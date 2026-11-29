import { expect, it } from 'vitest';
import { migrate, snapshot } from '../src/save';
import { eventDefinitions } from '../src/sim/catalog';
import { loadData } from '../src/sim/data';
import { applyOffline } from '../src/sim/offline';
import {
  advance,
  createWorld,
  defaultOption,
  getPillPolicy,
  optionAvailable,
  resolveEvent,
  setPillPolicy,
  step,
  type World,
} from '../src/sim/world';

const fresh = () => createWorld(42, loadData());

function queue(w: World, id: string) {
  const def = eventDefinitions.find((entry) => entry.id === id)!;
  const event = {
    id: `${id}@${w.tick}`,
    definitionId: id,
    hint: def.hint,
    text: def.text,
    createdTick: w.tick,
    options: def.options.map((o) => o.label),
    choices: structuredClone(def.options),
    defaultOption: 0,
    kind: def.kind,
    chain: !!def.chain,
    roles: id === 'EV_B2' ? { A: 'd5', B: 'd3' } : { A: 'd0', B: 'd1' },
    priority: def.priority,
  };
  w.events.push(event);
  return event;
}

it('reads existing saves as usual, and only stores a selected standing order', () => {
  const w = fresh();
  const old = snapshot(w, 123);
  expect(old.world).not.toHaveProperty('pillPolicy');
  expect(getPillPolicy(migrate(old).world)).toBe('usual');
  setPillPolicy(w, 'elder');
  expect(getPillPolicy(migrate(snapshot(w, 123)).world)).toBe('elder');
  setPillPolicy(w, 'usual');
  expect(snapshot(w, 123)).toEqual(old);
});

it('can reserve before an elder is bound in a save from before story tags', () => {
  const old = snapshot(fresh(), 123);
  for (const d of old.world.disciples) Reflect.deleteProperty(d, 'storyLines');
  const { world } = migrate(old);
  setPillPolicy(world, 'elder');
  world.resources.pill = 5;
  expect(defaultOption(world, queue(world, 'EV_BRK_02'))).toBe(1);
  expect(world.disciples.every((d) => d.storyLines.length === 0)).toBe(true);
});

it('can reserve before the elder speaks; a queued breakthrough changes defaults without changing its price', () => {
  const w = fresh();
  const e = queue(w, 'EV_BRK_02');
  w.resources.pill = 7;
  expect(defaultOption(w, e)).toBe(0);
  setPillPolicy(w, 'elder');
  expect(defaultOption(w, e)).toBe(1);
  expect(optionAvailable(w, e, 1)).toBe(true);
  w.resources.pill = 8;
  expect(defaultOption(w, e)).toBe(0);
  w.resources.pill = 2;
  expect(resolveEvent(w, e.id, 0)).toBe(false);
  w.resources.pill = 3;
  expect(resolveEvent(w, e.id, 0)).toBe(true);
  expect(w.resources.pill).toBe(0);
});

it('protects the next major breakthrough when offering a pill at a minor one', () => {
  const w = fresh();
  const e = queue(w, 'EV_BRK_01');
  w.resources.pill = 4;
  setPillPolicy(w, 'elder');
  expect(defaultOption(w, e)).toBe(1);
  setPillPolicy(w, 'foundation');
  expect(defaultOption(w, e)).toBe(0);
  w.resources.pill = 3;
  expect(defaultOption(w, e)).toBe(1);
  w.resources.pill = 4;
  expect(resolveEvent(w, e.id, defaultOption(w, e))).toBe(true);
  expect(w.resources.pill).toBe(3);
});

it.each([
  [4, 50],
  [5, 48],
])(
  'waits on an unaffordable elder offer (%i pills, %i stones) and settles when both are in hand',
  (pills, stones) => {
    const w = fresh();
    w.flags.autoMaster = false;
    setPillPolicy(w, 'elder');
    const e = queue(w, 'EV_B2');
    w.resources.pill = pills;
    w.resources.stone = stones;
    expect(defaultOption(w, e)).toBe(-1);
    expect(resolveEvent(w, e.id, 0)).toBe(false);
    // Start immediately before timeout so the normal step earns just one stone.
    w.tick = 9;
    step(w);
    expect(w.events.some((p) => p.id === e.id)).toBe(true);
    const life = w.disciples[5].remainingSeasons;
    w.resources.pill = 5;
    w.resources.stone = 50;
    expect(defaultOption(w, e)).toBe(0);
    step(w);
    expect(w.events.some((p) => p.id === e.id)).toBe(false);
    expect(w.disciples[5].remainingSeasons).toBe(life + 8);
    expect(w.resources.pill).toBe(0);
    expect(w.logs.some((line) => line.endsWith('炼延寿丹'))).toBe(true);
    const major = queue(w, 'EV_BRK_02');
    w.resources.pill = 3;
    expect(defaultOption(w, major)).toBe(0);
  },
);

it('lets a living elder choose a different outcome and a standing order be changed while the offer waits', () => {
  const w = fresh();
  const e = queue(w, 'EV_B2');
  setPillPolicy(w, 'elder');
  expect(defaultOption(w, e)).toBe(-1);
  setPillPolicy(w, 'foundation');
  expect(defaultOption(w, e)).toBe(1);
  const life = w.disciples[5].remainingSeasons;
  expect(resolveEvent(w, e.id, 2)).toBe(true);
  expect(w.disciples[5].remainingSeasons).toBe(life);
});

it('keeps a pending offer offline and closes it without charging or resurrecting an elder who dies waiting', () => {
  const w = fresh();
  const e = queue(w, 'EV_B2');
  setPillPolicy(w, 'elder');
  w.disciples[5].remainingSeasons = 1;
  w.resources.pill = 5;
  expect(defaultOption(w, e)).toBe(0);
  applyOffline(w, 1, 123);
  expect(w.events.some((p) => p.id === e.id)).toBe(true);
  expect(w.disciples[5].remainingSeasons).toBe(1);
  w.resources.pill = 0;
  w.tick = 59;
  advance(w, 1);
  expect(w.disciples[5].remainingSeasons).toBe(0);
  expect(w.flags['done:EV_B2']).toBe(60);
  expect(w.logs.some((line) => line.endsWith('顺其自然'))).toBe(true);
  // A pre-existing save can also contain a freshly queued offer for a dead actor.
  const stale = queue(w, 'EV_B2');
  w.resources.pill = 5;
  w.resources.stone = 50;
  expect(resolveEvent(w, stale.id, 0)).toBe(false);
  expect(resolveEvent(w, stale.id, 1)).toBe(false);
  expect(defaultOption(w, stale)).toBe(2);
  expect(w.resources.pill).toBe(5);
});
