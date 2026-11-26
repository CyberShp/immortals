import { expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import cards from '../data/disciple-stories.json';
import { CONFIG as C } from '../src/sim/config';
import { loadData } from '../src/sim/data';
import {
  createWorld,
  step,
  advance,
  resolveEvent,
  defaultOption,
  worldSchema,
  type World,
} from '../src/sim/world';
import {
  tickDiscipleStories,
  resolveDiscipleStory,
  storyBlockReason,
  storyCardVisible,
} from '../src/sim/disciple-stories';
import {
  grantAllTechniques,
  resolveGuestEvent,
  tickGuestLine,
} from '../src/sim/cultivation';
import { applyOffline } from '../src/sim/offline';
import { migrate, snapshot } from '../src/save';
const data = loadData();
const hash = (s: unknown) =>
  createHash('sha256')
    .update(typeof s === 'string' ? s : JSON.stringify(s))
    .digest('hex');
const isEstate = (id: string) => /^EV_(INK|THD|ECH)_/.test(id);
function init(tick = 91) {
  const w = createWorld(7, data);
  w.tick = tick;
  tickDiscipleStories(w);
  return w;
}
function isolate(chain?: 'INK' | 'THD', echo?: string) {
  const w = init();
  const s = w.discipleStories!;
  s.chains.HRB.closed = s.chains.RHY.closed = true;
  for (const id of ['INK', 'THD'] as const)
    s.estate!.chains[id].closed = id !== chain;
  for (const id of ['EV_ECH_DM_01', 'EV_ECH_GD_01', 'EV_ECH_MD_01'])
    if (id !== echo)
      s.estate!.echoes[id] = { choice: 0, resolvedTick: 91, discipleId: 'd0' };
  return w;
}
function flush(w: World) {
  for (const e of [...w.events]) {
    const i = defaultOption(w, e);
    if (i >= 0) resolveEvent(w, e.id, i);
  }
  const g = w.cultivation?.guestEvent;
  if (g)
    resolveGuestEvent(
      w,
      g.definitionId,
      Math.max(
        0,
        g.options.findIndex((o) => o.default),
      ),
    );
}
function exactDelta(w: World, i: number) {
  const p = structuredClone(w.discipleStories!.pending!);
  const before = structuredClone(w);
  expect(resolveDiscipleStory(w, p.id, i)).toBe(true);
  for (const d of w.disciples) {
    const b = before.disciples.find((b) => b.id === d.id)!;
    for (const n of ['energy', 'mood', 'drive'] as const) {
      const delta = Object.entries(p.roles)
        .filter(([, id]) => id === d.id)
        .reduce((a, [role]) => a + (p.options[i].effects[role]?.[n] ?? 0), 0);
      expect(d.needs[n]).toBe(Math.max(0, Math.min(100, b.needs[n] + delta)));
    }
    expect({ ...d, needs: b.needs }).toEqual(b);
  }
  expect(w.resources).toEqual(before.resources);
  expect(w.rng).toEqual(before.rng);
  expect(w.buildings).toEqual(before.buildings);
  expect(w.discipleStories!.lastOutcome).toBe(p.options[i].result);
  expect(w.logs.at(-1)).toContain(p.options[i].result);
  const once = JSON.stringify(w);
  expect(resolveDiscipleStory(w, p.id, i)).toBe(false);
  expect(JSON.stringify(w)).toBe(once);
  const restored = migrate(snapshot(w, 123456)).world;
  expect(restored.discipleStories).toEqual(w.discipleStories);
  expect(resolveDiscipleStory(restored, p.id, i)).toBe(false);
  return p;
}
for (const chain of ['INK', 'THD'] as const)
  for (let mask = 0; mask < 8; mask++)
    it(`${chain} complete branch matrix ${mask}: texts, effects, atomic save and 12-step settlement gap`, () => {
      const w = isolate(chain);
      const trace = [];
      let due = C.discipleStories.estate.firstTicks[chain];
      for (let stage = 1; stage <= 3; stage++) {
        w.tick = due;
        tickDiscipleStories(w);
        const p = w.discipleStories!.pending!;
        expect(p.definitionId).toBe(`EV_${chain}_0${stage}`);
        expect(p.text.length).toBeGreaterThan(0);
        expect(p.text.length).toBeLessThanOrEqual(40);
        expect(p.hint.length).toBeLessThanOrEqual(16);
        const c = w.discipleStories!.estate!.chains[chain];
        if (stage === 2)
          expect(p.text).toContain(
            chain === 'INK'
              ? c.branches.ink === 'copy'
                ? '那页已经干了'
                : '沈墨重新研了墨'
              : c.branches.fix === 'steady'
                ? '旧石垫住了'
                : '那角是踩回去了',
          );
        if (stage === 3)
          expect(p.text).toContain(
            chain === 'INK'
              ? c.branches.page === 'tell'
                ? '讲过的那半页'
                : '新抄的一页'
              : c.branches.hands === 'together'
                ? '门槛稳了'
                : '青崖拍了拍手',
          );
        w.tick += 2; // chain clock starts from settlement, not placement
        const i = (mask >> (stage - 1)) & 1;
        exactDelta(w, i);
        trace.push({
          id: p.definitionId,
          tick: due,
          resolved: w.tick,
          choice: i,
          text: p.text,
          result: w.discipleStories!.lastOutcome,
        });
        if (stage < 3) {
          w.tick += 11;
          tickDiscipleStories(w);
          expect(w.discipleStories!.pending).toBeUndefined();
          due = w.tick + 1;
        }
      }
      expect(w.discipleStories!.estate!.chains[chain].stage).toBe(3);
      expect(w.discipleStories!.estate!.chains[chain].choices).toEqual([
        mask & 1,
        (mask >> 1) & 1,
        (mask >> 2) & 1,
      ]);
      // Isolated prior-batch matrix: do not let this-batch follow-ups occupy the slot.
      const recs = w.discipleStories!.repercussions;
      if (recs?.LST) recs.LST.status = 'closed';
      if (recs?.REV) recs.REV.status = 'closed';
      if (recs?.WTN) recs.WTN.status = 'closed';
      if (recs?.LOG) recs.LOG.status = 'closed';
      w.tick += 50;
      tickDiscipleStories(w);
      expect(w.discipleStories!.pending).toBeUndefined();
      console.log('ESTATE_MATRIX', JSON.stringify({ chain, mask, trace }));
    });
for (const [id, building, first] of [
  ['EV_ECH_DM_01', 'B_DORM', 105],
  ['EV_ECH_GD_01', 'B_GARDEN', 112],
  ['EV_ECH_MD_01', 'B_MEDIT', 118],
] as const)
  for (const choice of [0, 1])
    it(`${id} choice ${choice}: completed building, six-step clock, real actor and one-time result`, () => {
      const w = isolate(undefined, id);
      if (!w.buildings.some((b) => b.id === building))
        w.buildings.push({
          id: building,
          name: building,
          level: 0,
          x: 0,
          y: 0,
          progress: 0,
          targetLevel: 0,
          builtTick: 0,
        });
      const b = w.buildings.find((b) => b.id === building)!;
      if (building !== 'B_DORM') {
        b.level = 0;
        b.targetLevel = 1;
        b.progress = 3;
        w.tick = 150;
        tickDiscipleStories(w);
        expect(
          w.discipleStories!.estate!.buildingTicks[building],
        ).toBeUndefined();
        expect(w.discipleStories!.pending).toBeUndefined();
        b.level = 1;
        b.targetLevel = 0;
        w.tick = 151;
        tickDiscipleStories(w);
        expect(w.discipleStories!.estate!.buildingTicks[building]).toBe(151);
        w.tick = 156;
        tickDiscipleStories(w);
        expect(w.discipleStories!.pending).toBeUndefined();
        w.tick = 157;
      } else w.tick = first;
      w.disciples.find((d) => d.id === 'd0')!.state.awayUntil = 999;
      tickDiscipleStories(w);
      const p = w.discipleStories!.pending!;
      expect(p.definitionId).toBe(id);
      expect(p.roles.A).toBe('d1');
      exactDelta(w, choice);
      expect(w.discipleStories!.estate!.echoes[id]).toEqual({
        choice,
        resolvedTick: w.tick,
        discipleId: 'd1',
      });
      w.tick += 100;
      tickDiscipleStories(w);
      expect(w.discipleStories!.pending).toBeUndefined();
    });
it('old nine object bytes are unchanged and all eighteen cards obey limits and one star', () => {
  const source = readFileSync('data/disciple-stories.json', 'utf8');
  const prefix = source.split(',\n  {\n    "id": "EV_INK_01"')[0];
  expect(hash(prefix.trimEnd())).toBe(
    '66f8359e50733d10fb90d6e0ef2744ff166d99a120d4b125bb4bae645cbcc151',
  );
  expect(cards).toHaveLength(26);
  for (const c of cards) {
    expect(c.hint.replaceAll('{A}', '林守拙').length).toBeLessThanOrEqual(16);
    for (const text of [
      c.text,
      ...Object.values(c.branches ?? {}).map((b) => b.text),
    ])
      expect(text.replaceAll('{A}', '林守拙').length).toBeLessThanOrEqual(40);
    expect(c.options.filter((o) => o.default)).toHaveLength(1);
  }
});
it('approved numerical effects are exactly the scope values, including conditional third steps', () => {
  const e = C.discipleStories.effects;
  const pairs: Record<string, unknown[]> = {
    EV_INK_01: [
      { A: { energy: -4 }, B: { mood: 2 } },
      { A: { mood: -3 }, B: { energy: 4 } },
    ],
    EV_INK_02: [
      { A: { drive: -3 }, B: { drive: 3 } },
      { A: { mood: 3 }, B: { mood: -2 } },
    ],
    EV_INK_03: [
      { A: { mood: 3 }, B: { mood: 3 } },
      { A: { energy: -4 }, B: { mood: 6 } },
    ],
    'EV_INK_03:quiet': [
      { A: { drive: 3 }, B: { mood: -2 } },
      { A: { energy: -4 }, B: { mood: 6 } },
    ],
    EV_THD_01: [
      { A: { energy: -4 }, B: { drive: -3 } },
      { B: { energy: -6 }, A: { mood: -3 } },
    ],
    EV_THD_02: [
      { A: { energy: -3 }, B: { energy: -3 } },
      { B: { energy: -8 }, A: { mood: 2 } },
    ],
    EV_THD_03: [
      { A: { mood: 3 }, B: { mood: 3 } },
      { A: { drive: -2 }, B: { mood: 6 } },
    ],
    'EV_THD_03:alone': [
      { B: { drive: 3 }, A: { mood: -2 } },
      { A: { drive: -2 }, B: { mood: 6 } },
    ],
    EV_ECH_DM_01: [
      { A: { energy: -2, mood: 3 } },
      { A: { drive: -2, energy: 3 } },
    ],
    EV_ECH_GD_01: [
      { A: { energy: -3, mood: 3 } },
      { A: { mood: -2, energy: 2 } },
    ],
    EV_ECH_MD_01: [
      { A: { energy: -3, drive: 3 } },
      { A: { drive: -2, mood: 3 } },
    ],
  };
  for (const [id, pair] of Object.entries(pairs))
    for (let i = 0; i < 2; i++)
      expect(e[`${id}:${i}` as keyof typeof e]).toEqual(pair[i]);
});
it('legacy missing estate state initializes only after 90, observes existing levels now and never replays completed cards', () => {
  const w = createWorld(42, data);
  advance(w, 90);
  expect(w.discipleStories).toBeUndefined();
  tickDiscipleStories(w);
  expect(w.discipleStories).toBeUndefined();
  w.tick = 170;
  w.buildings.find((b) => b.id === 'B_GARDEN')!.level = 1;
  tickDiscipleStories(w);
  const s = w.discipleStories!;
  expect(s.estate!.buildingTicks.B_GARDEN).toBe(170);
  const p = s.pending!;
  resolveDiscipleStory(w, p.id, 0);
  const old = structuredClone(s);
  delete old.estate;
  w.discipleStories = worldSchema.parse({
    ...w,
    discipleStories: old,
  }).discipleStories;
  w.tick = 180;
  tickDiscipleStories(w);
  expect(w.discipleStories!.chains).toEqual(s.chains);
  expect(w.discipleStories!.estate!.buildingTicks.B_GARDEN).toBe(180);
});
it('THD closes on loss without replacement or rewards; temporary away and ordinary events never close it', () => {
  const w = isolate('THD');
  w.tick = 115;
  tickDiscipleStories(w);
  const p = w.discipleStories!.pending!;
  const d = w.disciples.find((d) => d.id === 'd5')!;
  d.state.awayUntil = 999;
  expect(resolveDiscipleStory(w, p.id, 0)).toBe(false);
  expect(w.discipleStories!.estate!.chains.THD.closed).toBe(false);
  d.state.awayUntil = 0;
  const needs = structuredClone(w.disciples.map((d) => d.needs));
  w.disciples = w.disciples.filter((d) => d.id !== 'd5');
  tickDiscipleStories(w);
  expect(w.discipleStories!.estate!.chains.THD.closed).toBe(true);
  expect(w.discipleStories!.pending).toBeUndefined();
  expect(w.discipleStories!.lastOutcome).toBe('人已离山，这段小事暂留纪事。');
  expect(w.disciples.map((d) => d.needs)).toEqual(needs.slice(0, 5));
});
it('echoes defer with no eligible original disciple, skip personal hard blocks, and reselect after death', () => {
  const w = isolate(undefined, 'EV_ECH_DM_01');
  w.tick = 105;
  for (const d of w.disciples) d.state.awayUntil = 999;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending).toBeUndefined();
  w.disciples[2].state.awayUntil = 0;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending!.roles.A).toBe('d2');
  w.disciples = w.disciples.filter((d) => d.id !== 'd2');
  w.disciples[0].state.awayUntil = 0;
  w.tick = 106;
  tickDiscipleStories(w);
  expect(w.discipleStories!.estate!.echoes.EV_ECH_DM_01).toBeUndefined();
  w.tick = 112;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending!.roles.A).toBe('d0');
});
it('hidden estate cards pause default countdown behind guests online and offline; guests are never delayed', () => {
  const w = isolate('INK');
  w.tick = 103;
  tickDiscipleStories(w);
  const p = w.discipleStories!.pending!;
  tickGuestLine(w);
  expect(w.cultivation!.guestEvent?.createdTick).toBe(103);
  expect(storyCardVisible(w)).toBe(false);
  for (let i = 0; i < 15; i++) {
    w.tick++;
    tickDiscipleStories(w);
  }
  expect(w.discipleStories!.pending!.hiddenSteps).toBe(15);
  const off = structuredClone(w);
  applyOffline(off, 2, 123456);
  expect(off.discipleStories!.estate!.chains.INK.stage).toBe(0);
  expect(off.discipleStories!.pending?.id).toBe(p.id);
  resolveGuestEvent(w, 'EV_GST_01', 1);
  expect(storyCardVisible(w)).toBe(true);
  w.tick += 9;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending?.id).toBe(p.id);
  w.tick++;
  tickDiscipleStories(w);
  expect(w.discipleStories!.estate!.chains.INK.stage).toBe(1);
});
it('offline visible estate start resolves at most one card, never creates another or chooses a seasonal followup', () => {
  const w = isolate('INK');
  w.tick = 103;
  tickDiscipleStories(w);
  applyOffline(w, 3, 123456);
  expect(w.discipleStories!.estate!.chains.INK.stage).toBe(1);
  expect(w.discipleStories!.pending).toBeUndefined();
  const none = isolate('INK');
  applyOffline(none, 3, 123456);
  expect(none.discipleStories!.estate!.chains.INK.stage).toBe(0);
  const f = isolate('INK');
  f.tick = 103;
  tickDiscipleStories(f);
  grantAllTechniques(f);
  f.cultivation!.followup = {
    discipleId: 'd1',
    name: '沈墨',
    policy: '精修',
    previousPolicy: '均衡',
    finishedTick: 103,
    resultText: '亲选未定',
  };
  applyOffline(f, 3, 123456);
  expect(f.cultivation!.followup).toBeTruthy();
  expect(f.discipleStories!.estate!.chains.INK.stage).toBe(0);
});
it('new lines use only the approved personal hard blocks and release within six steps', () => {
  for (const kind of [
    'away',
    'breakthrough',
    'deathEvent',
    'followup',
    'ordinary',
    'tutee',
  ]) {
    const w = isolate('INK');
    w.tick = 103;
    grantAllTechniques(w);
    if (kind === 'away') w.disciples[1].state.awayUntil = 200;
    if (['breakthrough', 'deathEvent', 'ordinary'].includes(kind))
      w.events.push({
        id: 'fixture',
        definitionId: kind === 'deathEvent' ? 'EV_B3' : 'EV_X',
        kind: kind === 'breakthrough' ? '突破' : '宗门',
        hint: '提示',
        text: '正文',
        createdTick: 103,
        roles: { A: 'd1' },
        options: [],
      } as unknown as World['events'][number]);
    if (kind === 'followup')
      w.cultivation!.followup = {
        discipleId: 'd1',
        name: '沈墨',
        policy: '精修',
        previousPolicy: '均衡',
        finishedTick: 103,
        resultText: '亲选',
      };
    if (kind === 'tutee')
      w.cultivation!.guest = { status: 'staying', needsTuteePick: true };
    tickDiscipleStories(w);
    if (['ordinary', 'tutee'].includes(kind)) {
      expect(w.discipleStories!.pending?.chain).toBe('INK');
      expect(storyBlockReason(w, ['d1', 'd4'])).toBeUndefined();
    } else {
      expect(w.discipleStories!.pending).toBeUndefined();
      w.events = [];
      w.disciples[1].state.awayUntil = 0;
      w.cultivation!.followup = undefined;
      w.tick++;
      tickDiscipleStories(w);
      expect(w.discipleStories!.pending?.chain).toBe('INK');
    }
  }
});
it('natural defaults/nondefaults deliver INK and built echoes; THD respects original lifespan rather than replacing the actor', () => {
  const rows = [];
  for (const choice of [0, 1]) {
    const w = createWorld(7, data);
    const trace = [];
    for (let t = 0; t < 180; t++) {
      step(w);
      flush(w);
      const p = w.discipleStories?.pending;
      if (p && storyCardVisible(w)) {
        if (isEstate(p.definitionId))
          trace.push({
            id: p.definitionId,
            appeared: p.createdTick,
            selectable: w.tick,
            choice,
            text: p.text,
            result: p.options[choice].result,
          });
        resolveDiscipleStory(w, p.id, choice);
      }
    }
    expect(w.discipleStories!.estate!.chains.INK.stage).toBe(3);
    const thd = w.discipleStories!.estate!.chains.THD;
    expect(thd.stage === 3 || thd.closed).toBe(true);
    expect(Object.keys(w.discipleStories!.estate!.echoes)).toHaveLength(3);
    rows.push({
      choice,
      trace,
      thd: w.discipleStories!.estate!.chains.THD,
      hash180: hash(w),
      pills: w.resources.pill,
    });
  }
  console.log('ESTATE_NATURAL_BRANCHES', JSON.stringify(rows));
});
it('records this batch first appeared/selectable for seeds 0..29 and first90 baseline', () => {
  const rows = [];
  const baseline: Record<number, string> = {
    0: '81fac909d85341183935ee743e8f129ed5fb1f6978683a9dc067599524388e78',
    7: '0ad022e377dfb7bc9e3f9c2d0107038a710e4dc9ed4cc8ed3653fa66697096dc',
    42: '53faf2e8f8f0cd4842f30d01ab21fa91afc2caa7ca0c40d7aa21774f63377ee7',
  };
  for (const seed of [0, 7, 42]) {
    const w = createWorld(seed, data);
    advance(w, 90);
    expect(hash(w)).toBe(baseline[seed]);
  }
  for (let seed = 0; seed < 30; seed++) {
    const w = createWorld(seed, data);
    let appeared: number | undefined,
      selectable: number | undefined,
      id: string | undefined;
    for (let t = 0; t < 180; t++) {
      step(w);
      flush(w);
      const p = w.discipleStories?.pending;
      if (p && isEstate(p.definitionId)) {
        appeared ??= p.createdTick;
        if (storyCardVisible(w)) {
          selectable ??= w.tick;
          id ??= p.definitionId;
        }
      }
      if (p && storyCardVisible(w)) resolveDiscipleStory(w, p.id, 0);
    }
    expect(selectable).toBeGreaterThan(90);
    expect(selectable).toBeLessThanOrEqual(120);
    rows.push({ seed, id, appeared, selectable });
  }
  console.log('ESTATE_FIRST_SEEN_0_29', JSON.stringify(rows));
});
it('new unsettled cards shown, hidden or waiting never perturb old world/RNG with identical old operations', () => {
  const fingerprint = (w: World) => {
    const c = structuredClone(w);
    delete c.discipleStories;
    c.logs = [];
    if (c.cultivation) delete c.cultivation.lastOutcome;
    return c;
  };
  for (const seed of [0, 7, 42]) {
    const a = createWorld(seed, data),
      b = createWorld(seed, data);
    let seen = false,
      hidden = false;
    for (let t = 0; t < 180; t++) {
      for (const [w, control] of [
        [a, false],
        [b, true],
      ] as const) {
        step(w);
        flush(w);
        const s = w.discipleStories;
        if (s) {
          if (control) {
            s.pending = undefined;
            s.chains.HRB.closed = s.chains.RHY.closed = true;
            for (const c of Object.values(s.estate!.chains)) c.closed = true;
            for (const id of ['EV_ECH_DM_01', 'EV_ECH_GD_01', 'EV_ECH_MD_01'])
              s.estate!.echoes[id] = {
                choice: 0,
                resolvedTick: 91,
                discipleId: 'd0',
              };
            s.lastLightTick = -10000;
          } else if (s.pending) {
            // Never settle a new story: allow a live estate card, hold its age only.
            if (!isEstate(s.pending.definitionId)) {
              s.chains.HRB.closed = s.chains.RHY.closed = true;
              s.pending = undefined;
              s.lastLightTick = -10000;
            } else {
              seen = true;
              s.pending.createdTick = w.tick;
            }
          }
        }
      }
      expect(fingerprint(a)).toEqual(fingerprint(b));
      hidden ||= !!a.cultivation?.guestEvent && !!a.discipleStories?.pending;
    }
    expect(seen).toBe(true);
    void hidden;
  }
});
it('an already-visible estate card survives ordinary old events and a full old queue; invalid choices are atomic and needs clamp', () => {
  for (const index of [0, 1]) {
    const w = isolate('INK');
    w.tick = 103;
    tickDiscipleStories(w);
    const p = w.discipleStories!.pending!;
    w.events = Array.from(
      { length: 5 },
      (_, i) =>
        ({
          id: `ordinary-${i}`,
          definitionId: '',
          kind: '宗门',
          hint: '日常',
          text: '日常',
          createdTick: 103,
          roles: { A: 'd1', B: 'd4' },
          options: ['继续'],
          defaultOption: 0,
          chain: false,
          choices: [],
          priority: 0,
        }) as unknown as World['events'][number],
    );
    const before = JSON.stringify(w);
    expect(resolveDiscipleStory(w, p.id, 9)).toBe(false);
    expect(JSON.stringify(w)).toBe(before);
    w.disciples.find((d) => d.id === 'd1')!.needs = {
      energy: 0,
      mood: 0,
      drive: 100,
    };
    w.disciples.find((d) => d.id === 'd4')!.needs = {
      energy: 100,
      mood: 100,
      drive: 0,
    };
    exactDelta(w, index);
    expect(w.events).toHaveLength(5);
  }
});
it('a real guest can hide a held estate card then expose it, without changing either old run at any tick', () => {
  const stripped = (w: World) => {
    const c = structuredClone(w);
    delete c.discipleStories;
    c.logs = [];
    if (c.cultivation) delete c.cultivation.lastOutcome;
    return c;
  };
  const a = isolate('INK');
  a.tick = 103;
  tickDiscipleStories(a);
  const b = structuredClone(a);
  b.discipleStories!.pending = undefined;
  b.discipleStories!.estate!.chains.INK.closed = true;
  let hidden = false,
    visible = false;
  for (let t = 0; t < 65; t++) {
    for (const w of [a, b]) {
      if (w.discipleStories!.pending)
        w.discipleStories!.pending!.createdTick = w.tick;
      step(w);
      for (const e of [...w.events]) {
        const i = defaultOption(w, e);
        if (i >= 0) resolveEvent(w, e.id, i);
      }
    }
    hidden ||= !!a.discipleStories!.pending && !storyCardVisible(a);
    visible ||= storyCardVisible(a);
    expect(stripped(a)).toEqual(stripped(b));
  }
  expect(hidden).toBe(true);
  expect(visible).toBe(true);
  expect(a.discipleStories!.estate!.chains.INK.stage).toBe(0);
});
it('all new placements share six-step spacing; chains use settlement plus twelve; due IDs sort deterministically', () => {
  const w = createWorld(7, data);
  let last = -10000;
  const settled: Record<string, number> = {};
  const trace = [];
  for (let t = 0; t < 180; t++) {
    step(w);
    flush(w);
    const p = w.discipleStories?.pending;
    if (!p || !storyCardVisible(w)) continue;
    expect(p.createdTick - last).toBeGreaterThanOrEqual(6);
    if (p.chain && settled[p.chain] !== undefined)
      expect(p.createdTick - settled[p.chain]).toBeGreaterThanOrEqual(12);
    trace.push({ id: p.definitionId, tick: w.tick });
    last = w.tick;
    if (p.chain) settled[p.chain] = w.tick;
    resolveDiscipleStory(w, p.id, 0);
  }
  expect(trace.some((t) => t.id === 'EV_INK_03')).toBe(true);
  const tie = isolate('INK');
  tie.tick = 115;
  tie.discipleStories!.estate!.chains.THD.closed = false;
  const ink = tie.discipleStories!.estate!.chains.INK;
  ink.stage = 1;
  ink.lastResolved = 103;
  ink.branches.ink = 'copy';
  tickDiscipleStories(tie);
  expect(tie.discipleStories!.pending!.definitionId).toBe('EV_INK_02');
});
it('records zero-click batch first seen and 180 hashes, and asserts short offline baselines', () => {
  const rows = [];
  const baselines: Record<number, string> = {
    0: '65c00d02520a41d3555eeffe1b9a01d8209a973e49b071474b52fafcd7779e67',
    7: 'd0e3f8929df07bc02ab95cde22e9957785a025cbe3f2cd0e6722e293a16d95c1',
    42: '15bf8e4af8ba55a5c5ebfc2f811a3c41cf4eb9c43f006934a1922737a37650df',
  };
  for (const seed of [0, 7, 42]) {
    const w = createWorld(seed, data);
    let appeared: number | undefined,
      selectable: number | undefined,
      anySelectable: number | undefined;
    for (let t = 0; t < 180; t++) {
      step(w);
      const p = w.discipleStories?.pending;
      if (storyCardVisible(w)) anySelectable ??= w.tick;
      if (p && isEstate(p.definitionId)) {
        appeared ??= p.createdTick;
        if (storyCardVisible(w)) selectable ??= w.tick;
      }
    }
    expect(anySelectable).toBeLessThan(150);
    const off = createWorld(seed, data);
    applyOffline(off, 2, 123456);
    expect(hash(off)).toBe(baselines[seed]);
    rows.push({
      seed,
      appeared,
      selectable,
      anySelectable,
      hash180: hash(w),
      pills: w.resources.pill,
      offline2: hash(off),
    });
  }
  console.log('ESTATE_ZERO_CLICK', JSON.stringify(rows));
});
it('save/load preserves a live chain or echo pending and offline feedback is recorded once', () => {
  for (const chain of ['INK', 'THD'] as const) {
    const w = isolate(chain);
    w.tick = C.discipleStories.estate.firstTicks[chain];
    tickDiscipleStories(w);
    const restored = migrate(snapshot(w, 123456)).world;
    expect(restored.discipleStories).toEqual(w.discipleStories);
    exactDelta(restored, 1);
  }
  const w = isolate(undefined, 'EV_ECH_DM_01');
  w.tick = 105;
  tickDiscipleStories(w);
  const restored = migrate(snapshot(w, 123456)).world;
  expect(restored.discipleStories).toEqual(w.discipleStories);
  const text = restored.discipleStories!.pending!.options[0].result;
  const summary = applyOffline(restored, 1, 123456);
  expect(summary.hints.filter((t) => t === text)).toHaveLength(1);
  expect(restored.discipleStories!.estate!.echoes.EV_ECH_DM_01.choice).toBe(0);
  const next = applyOffline(restored, 1, 123456);
  expect(next.hints).not.toContain(text);
});
