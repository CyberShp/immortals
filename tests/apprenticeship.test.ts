import { expect, it } from 'vitest';
import { migrate, snapshot } from '../src/save';
import {
  cancelApprenticeship,
  getApprenticeship,
  startApprenticeship,
  useApprenticeBreathing,
} from '../src/sim/apprenticeship';
import { eventDefinitions } from '../src/sim/catalog';
import {
  ensureCultivation,
  startSeasonCultivation,
} from '../src/sim/cultivation';
import { loadData } from '../src/sim/data';
import { startFoundationPreparation } from '../src/sim/foundation-preparation';
import { assignFurnaceDuty } from '../src/sim/furnace-duty';
import { startMountainAid } from '../src/sim/mountain-aid';
import { applyOffline } from '../src/sim/offline';
import { makeRng } from '../src/sim/rng';
import {
  advance,
  createWorld,
  resolveEvent,
  step,
  type World,
} from '../src/sim/world';

const fresh = (seed = 99) => createWorld(seed, loadData());
const pair = (w: World) =>
  [
    w.disciples.find((d) => d.id === 'd5')!,
    w.disciples.find((d) => d.id === 'd0')!,
  ] as const;
const open = (w: World) => startApprenticeship(w, 'd5', 'd0');
const view = getApprenticeship;
const use = (w: World) => useApprenticeBreathing(w, 'd0');
function learned() {
  const w = fresh();
  expect(open(w)).toBeNull();
  advance(w, 14);
  expect(view(w).lineage[0]).toMatchObject({
    teacherName: '林守拙',
    pupilName: '陆青崖',
    learnedTick: 14,
    usedTick: null,
  });
  return w;
}
function injured() {
  const w = learned();
  advance(w, 105);
  expect(w.tick).toBe(119);
  expect(pair(w)[1].state.injuredUntil).toBe(179);
  expect(view(w).lineage[0].recoveryBlocked).toBeNull();
  return w;
}
function queue(w: World, definitionId: string) {
  const def = eventDefinitions.find((e) => e.id === definitionId)!;
  const e = {
    id: definitionId + '-fixture',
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
    roles: { A: 'd0' },
  };
  w.events.push(e);
  return e.id;
}

it('reads an existing save without writing or changing the random sequence', () => {
  const w = fresh(),
    control = fresh();
  expect(migrate(snapshot(w, 10)).world).not.toHaveProperty('apprenticeship');
  for (let i = 0; i < 180; i++) {
    view(w);
    step(w);
    step(control);
  }
  expect(JSON.stringify(w)).toBe(JSON.stringify(control));
  expect(w).not.toHaveProperty('apprenticeship');
});

it('keeps jobs in progress, travels before counting, and records exactly one lesson for two actual terrace actions', () => {
  const w = fresh();
  const [t, p] = pair(w);
  w.disciples = [p, t];
  for (const d of [p, t]) {
    d.state.behavior = '做工';
    d.state.location = '药圃';
    d.state.stepsLeft = 1;
    d.needs.energy = 100;
  }
  const before = structuredClone(w);
  expect(open(w)).toBeNull();
  expect(w.disciples).toEqual(before.disciples);
  expect(w.resources).toEqual(before.resources);
  expect(w.rng).toEqual(before.rng);
  step(w);
  expect(view(w).active?.lessons).toBe(0);
  expect(t.state.location).toBe('药圃');
  expect(p.state.location).toBe('药圃');
  step(w);
  expect(view(w).active?.lessons).toBe(0);
  for (const d of [p, t])
    expect(d.state).toMatchObject({ behavior: '修炼', location: '静修室' });
  const energy = [t.needs.energy, p.needs.energy],
    xp = [t.realm.xp, p.realm.xp];
  step(w);
  expect(view(w).active?.lessons).toBe(1);
  [t, p].forEach((d, i) => {
    expect(d.needs.energy).toBe(energy[i] - 0.5);
    expect(d.realm.xp).toBeGreaterThan(xp[i]);
  });
  const reloaded = migrate(snapshot(w, 20)).world;
  expect(view(reloaded)).toEqual(view(w));
  advance(reloaded, 5);
  expect(view(reloaded).last).toMatchObject({ lessons: 6, finishedTick: 8 });
  const [teacher, pupil] = pair(reloaded);
  expect(teacher.relations[pupil.id]).toMatchObject({
    value: 6,
    tags: ['徒弟'],
  });
  expect(pupil.relations[teacher.id]).toMatchObject({
    value: 6,
    tags: ['师父'],
  });
  expect(open(reloaded)).toMatch(/已学成/);
});

it('never displaces three seated disciples or counts a resting, injured or absent partner', () => {
  const w = fresh();
  for (const d of w.disciples.slice(1, 4)) {
    d.state.behavior = '修炼';
    d.state.location = '静修室';
    d.state.stepsLeft = 20;
  }
  expect(open(w)).toBeNull();
  advance(w, 3);
  expect(view(w).active?.lessons).toBe(0);
  expect(
    w.disciples.filter(
      (d) => d.state.behavior === '修炼' && d.state.location === '静修室',
    ),
  ).toHaveLength(3);
  for (const reason of ['rest', 'injury', 'away'] as const) {
    const trial = fresh(),
      [t, p] = pair(trial);
    expect(open(trial)).toBeNull();
    t.state.location = p.state.location = '静修室';
    if (reason === 'rest') p.needs.energy = 10;
    if (reason === 'injury') p.state.injuredUntil = 50;
    if (reason === 'away') p.state.awayUntil = 50;
    step(trial);
    expect(view(trial).active?.lessons).toBe(0);
    if (reason === 'injury') {
      advance(trial, 29);
      expect(view(trial).last).toMatchObject({
        finishedTick: 30,
        lessons: 0,
        result: expect.stringContaining('期满'),
      });
      expect(view(trial).lineage).toEqual([]);
    }
  }
});

it('protects three occupied terrace seats when an intensive pupil starts a real training action', () => {
  const w = fresh(38);
  advance(w, 343);
  const seats = (world: World) =>
    world.disciples
      .filter(
        (d) =>
          d.remainingSeasons &&
          !d.state.awayUntil &&
          d.state.behavior === '修炼' &&
          d.state.location === '静修室',
      )
      .map((d) => d.id);
  expect(seats(w)).toEqual(['d0', 'd4', 'd8']);
  for (const teach of [false, true]) {
    const trial = structuredClone(w);
    if (teach) expect(startApprenticeship(trial, 'd0', 'd4')).toBeNull();
    const candidate = trial.disciples.find((d) => d.id === 'd3')!;
    const priorXp = candidate.realm.xp;
    expect(
      startSeasonCultivation(
        trial,
        candidate.id,
        '精修',
        trial.cultivation!.techniquesKnown[0],
      ),
    ).toBeNull();
    step(trial);
    expect(candidate.state).toMatchObject({
      behavior: '修炼',
      location: '空地',
    });
    expect(candidate.realm.xp).toBeGreaterThan(priorXp);
    expect(seats(trial)).toEqual(['d0', 'd4', 'd8']);
    if (teach) expect(view(trial).active?.lessons).toBe(1);
    else expect(trial.apprenticeship).toBeUndefined();
  }
});

it('rejects the wrong realm, pending departure, a conflicting assignment and stale cancellation', () => {
  const w = fresh();
  const [t, p] = pair(w);
  expect(startApprenticeship(w, p.id, t.id)).toMatch(/筑基/);
  expect(startApprenticeship(w, t.id, t.id)).toBeTruthy();
  t.state.awayUntil = 10;
  expect(open(w)).toMatch(/归山/);
  t.state.awayUntil = 0;
  p.state.injuredUntil = 1;
  expect(open(w)).toMatch(/有伤/);
  p.state.injuredUntil = 0;
  queue(w, 'EV_ADV_01');
  expect(open(w)).toMatch(/下山请示/);
  w.events = [];
  expect(open(w)).toBeNull();
  expect(cancelApprenticeship(w, t.id, 'd2')).toBeTruthy();
  expect(cancelApprenticeship(w, t.id, p.id)).toBeNull();
  expect(view(w).last).toMatchObject({
    lessons: 0,
    result: expect.stringContaining('撤回'),
  });
  expect(cancelApprenticeship(w, t.id, p.id)).toBeTruthy();
  w.resources.herb = 30;
  expect(startMountainAid(w)).toBeNull();
  expect(assignFurnaceDuty(w, p.id)).toBeNull();
  expect(open(w)).toMatch(/值炉/);
  const trial = fresh();
  trial.tick = 100;
  trial.resources.pill = 12;
  trial.disciples[0].realm = { major: '炼气', layer: 3, xp: 10 };
  ensureCultivation(trial).techniquesKnown = ['闲云吐纳法'];
  expect(open(trial)).toBeNull();
  expect(startSeasonCultivation(trial, p.id, '精修', '闲云吐纳法')).toMatch(
    /同修/,
  );
  expect(startFoundationPreparation(trial, p.id)).toMatch(/同修/);
  expect(trial.resources.pill).toBe(12);
});

it('ends a course when the teacher dies and preserves prior lessons', () => {
  const w = fresh();
  w.tick = 29;
  pair(w)[0].remainingSeasons = 1;
  expect(open(w)).toBeNull();
  step(w);
  expect(view(w).active).toBeNull();
  expect(view(w).last).toMatchObject({
    finishedTick: 30,
    result: expect.stringContaining('师父已故'),
  });
  expect(view(w).lineage).toEqual([]);
});

it('requires a true injury from the pupil’s own failed breakthrough, survives the teacher and can be used only once', () => {
  const w = injured();
  const [t, p] = pair(w);
  t.remainingSeasons = 0;
  expect(useApprenticeBreathing(w, 'd1')).toMatch(/未|没有/);
  const before = {
    realm: { ...p.realm },
    bag: { ...w.resources },
    rng: { ...w.rng },
  };
  expect(use(w)).toBeNull();
  expect(p.state.injuredUntil).toBe(169);
  expect(w.resources).toEqual(before.bag);
  expect(w.rng).toEqual(before.rng);
  expect(p.realm).toEqual(before.realm);
  const restored = migrate(snapshot(w, 45)).world;
  expect(view(restored).lineage[0]).toMatchObject({
    usedTick: 119,
    shortenedSteps: 10,
    availableSteps: 0,
  });
  expect(use(restored)).toMatch(/已用/);
  expect(pair(restored)[1].state.injuredUntil).toBe(169);
});

it('shortens at most the remaining injury and leaves an unused remedy when the injury has expired', () => {
  const w = injured();
  advance(w, 56);
  expect(view(w).lineage[0].availableSteps).toBe(4);
  const expired = structuredClone(w);
  advance(expired, 4);
  expect(use(expired)).toBeTruthy();
  expect(view(expired).lineage[0].usedTick).toBeNull();
  expect(use(w)).toBeNull();
  expect(pair(w)[1].state.injuredUntil).toBe(175);
  expect(view(w).lineage[0].shortenedSteps).toBe(4);
});

it('a new adventure wound invalidates even a breakthrough wound with exactly the same expiry', () => {
  const w = injured(),
    [, p] = pair(w);
  w.rng = makeRng(4);
  expect(resolveEvent(w, queue(w, 'EV_ADV_02'), 1)).toBe(true);
  expect(p.state.injuredUntil).toBe(179);
  expect(use(w)).toMatch(/冲关失败/);
  expect(view(w).lineage[0].usedTick).toBeNull();
  const other = learned();
  pair(other)[1].state.injuredUntil = 99;
  expect(use(other)).toMatch(/冲关失败/);
});

it('applies the same success roll, fee and result with or without a learned remedy; offline never spends it', () => {
  const w = learned();
  const [, p] = pair(w);
  p.realm = { major: '炼气', layer: 3, xp: 200 };
  w.resources.pill = 3;
  w.rng = makeRng(4);
  const request = queue(w, 'EV_BRK_02');
  const control = structuredClone(w);
  delete control.apprenticeship;
  expect(resolveEvent(w, request, 0)).toBe(true);
  expect(resolveEvent(control, request, 0)).toBe(true);
  expect(w.resources).toEqual(control.resources);
  expect(w.rng).toEqual(control.rng);
  expect(w.disciples).toEqual(control.disciples);
  expect(w.resources.pill).toBe(0);
  expect(p.realm.major).toBe('炼气');
  expect(view(w).lineage[0].recoveryBlocked).toBeNull();
  applyOffline(w, 1, 700);
  expect(view(w).lineage[0].usedTick).toBeNull();
});

it('rejects a forged duplicate lineage and a future recovery entry', () => {
  const w = learned();
  const saved = snapshot(w, 12);
  saved.world.apprenticeship!.lineage.push({
    ...saved.world.apprenticeship!.lineage[0],
  });
  expect(() => migrate(saved)).toThrow(/师承重复/);
  const second = snapshot(injured(), 12);
  second.world.apprenticeship!.lineage[0].injury = {
    failedTick: 120,
    until: 180,
  };
  expect(() => migrate(second)).toThrow(/师承日期/);
});
