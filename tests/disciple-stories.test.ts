import { expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { fixedCliffTraces } from './fixtures/fixed-cliff-traces';
import { readFileSync } from 'node:fs';
import cards from '../data/disciple-stories.json';
import { CONFIG as C } from '../src/sim/config';
import { loadData } from '../src/sim/data';
import {
  advance,
  createWorld,
  defaultOption,
  resolveEvent,
  step,
  worldSchema,
  type World,
} from '../src/sim/world';
import { applyOffline } from '../src/sim/offline';
import {
  grantAllTechniques,
  resolveFollowup,
  resolveGuestEvent,
  startSeasonCultivation,
  tickGuestLine,
  tickSeasonCultivation,
} from '../src/sim/cultivation';
import {
  adoptPendingStoryCompletion,
  lightSlotReady,
  noteLightActivity,
  recordStoryCompletion,
  resolveDiscipleStory,
  storyBlockReason,
  storyCardVisible,
  tickDiscipleStories,
} from '../src/sim/disciple-stories';
import { migrate, snapshot, MemoryStorage, SaveManager } from '../src/save';
import { journey } from '../src/display/journey';
const data = loadData();
const hash = (w: World) =>
  createHash('sha256').update(JSON.stringify(w)).digest('hex');
const arts = ['金石开脉篇', '青木养元诀', '闲云吐纳法'] as const;
function disabledEstate() {
  return {
    chains: {
      INK: { stage: 0, branches: {}, choices: [], closed: true },
      THD: { stage: 0, branches: {}, choices: [], closed: true },
    },
    buildingTicks: {},
    echoes: Object.fromEntries(
      ['EV_ECH_DM_01', 'EV_ECH_GD_01', 'EV_ECH_MD_01'].map((id) => [
        id,
        { choice: 0, resolvedTick: 91, discipleId: 'd0' },
      ]),
    ),
  };
}
function ready(tick = 97) {
  const w = createWorld(7, data);
  w.tick = tick;
  // Isolated prior-batch fixtures suppress unrelated estate candidates.
  w.discipleStories = {
    chains: {
      HRB: { stage: 0, branches: {}, choices: [] },
      RHY: { stage: 0, branches: {}, choices: [] },
    },
    arts: {},
    lastLightTick: -10000,
    estate: disabledEstate(),
  };
  // Suppress the already-tested guest line.
  w.flags['done:EV_GST_01'] = 91;
  w.flags['done:EV_GST_02'] = 92;
  w.flags['done:EV_GST_03'] = 93;
  return w;
}
function flush(w: World) {
  for (const e of [...w.events]) {
    const i = defaultOption(w, e);
    if (i >= 0) resolveEvent(w, e.id, i);
  }
}
function expectDelta(
  w: World,
  id: string,
  index: number,
  expected: Record<
    string,
    Partial<{ energy: number; mood: number; drive: number }>
  >,
) {
  const before = structuredClone(w.disciples),
    resources = { ...w.resources },
    rng = { ...w.rng };
  expect(resolveDiscipleStory(w, id, index)).toBe(true);
  for (const d of w.disciples) {
    const b = before.find((x) => x.id === d.id)!;
    for (const n of ['energy', 'mood', 'drive'] as const)
      expect(d.needs[n]).toBe(
        Math.max(0, Math.min(100, b.needs[n] + (expected[d.id]?.[n] ?? 0))),
      );
    expect({ ...d, needs: b.needs }).toEqual(b); // traits, policy, xp, lifespan, role coefficients untouched
  }
  expect(w.resources).toEqual(resources);
  expect(w.rng).toEqual(rng);
}
const texts = {
  HRB: [
    ['钱多多把药架推到背阴处。苏小禾捏着湿叶：这样会闷坏的。'],
    [
      '叶子晒匀了，钱多多却揉着胳膊。苏小禾把最后一架推到两人中间。',
      '背阴处仍有湿叶。钱多多收起扇子，苏小禾递来一块干布。',
    ],
    [
      '药架脚写着：先通风，再翻面。钱多多添了个小扇子，苏小禾没擦。',
      '钱多多把翻晒次序写在架脚。苏小禾站在旁边，想说什么。',
    ],
  ],
  RHY: [
    ['陆青崖吐纳越数越快，白芷敲着空酒壶，偏慢了半拍。'],
    [
      '陆青崖在急处停住。白芷没笑，只轻轻补了一拍。',
      '白芷敲壶的手停了。陆青崖数出下一拍，又自己咽了回去。',
    ],
    [
      '白芷拎着空壶经过，陆青崖这回特意留出了半拍。',
      '陆青崖又听见敲壶声，数到急处，还是朝白芷看了一眼。',
    ],
  ],
};
const endings = {
  HRB: [
    '两人把架脚那行字留了下来。',
    '多多说下回仍照着做，小禾把那句道谢咽了回去。',
    '小禾说辛苦了。多多摇着扇子，终于没说这活儿轻松。',
  ],
  RHY: [
    '壶声停时，最后一口气也落稳了。',
    '青崖数完了自己的，白芷拎起空壶走了。',
    '青崖把快字咽回去，白芷只敲了一遍，他听完了。',
  ],
};
for (const chain of ['HRB', 'RHY'] as const) {
  for (let mask = 0; mask < 8; mask++) {
    it(`${chain} branch matrix ${mask}: full 1→2→3 texts, immediate numbers, remedy and recall`, () => {
      const w = ready(chain === 'HRB' ? 97 : 121);
      tickDiscipleStories(w);
      const other = chain === 'HRB' ? 'RHY' : 'HRB';
      if (chain === 'RHY') {
        // Remove the independent earlier-due chain from this matrix fixture.
        w.discipleStories!.chains[other].closed = true;
        w.discipleStories!.pending = undefined;
        w.discipleStories!.lastLightTick = 0;
        tickDiscipleStories(w);
      }
      const a = chain === 'HRB' ? 'd3' : 'd0',
        b = chain === 'HRB' ? 'd4' : 'd2';
      const choices = [mask & 1, (mask >> 1) & 1, (mask >> 2) & 1];
      for (let stage = 0; stage < 3; stage++) {
        const p = w.discipleStories!.pending!;
        expect(p.definitionId).toBe(`EV_${chain}_0${stage + 1}`);
        expect(p.text).toBe(
          texts[chain][stage][stage === 0 ? 0 : choices[stage - 1]],
        );
        expect(p.options).toHaveLength(2);
        expect(p.options[0].default).toBe(true);
        expect(p.options.every((o) => /[+-]\d/.test(o.label))).toBe(true);
        const i = choices[stage];
        let changes;
        if (chain === 'HRB')
          changes =
            stage === 0
              ? i
                ? { [a]: { mood: -4 }, [b]: { energy: 4 } }
                : { [a]: { energy: -4 }, [b]: { drive: -3 } }
              : stage === 1
                ? i
                  ? { [a]: { mood: 2 }, [b]: { energy: -8 } }
                  : { [a]: { energy: -3 }, [b]: { energy: -3 } }
                : i
                  ? { [a]: { drive: -2 }, [b]: { mood: 6 } }
                  : choices[1]
                    ? { [a]: { mood: -2 }, [b]: { drive: 3 } }
                    : { [a]: { mood: 3 }, [b]: { mood: 3 } };
        else
          changes =
            stage === 0
              ? i
                ? { [a]: { drive: 3 }, [b]: { energy: -6 } }
                : { [a]: { drive: -4 }, [b]: { mood: 3 } }
              : stage === 1
                ? i
                  ? { [a]: { mood: -3 }, [b]: { mood: -3 } }
                  : { [a]: { energy: -3 }, [b]: { energy: -3 } }
                : i
                  ? { [a]: { drive: -2 }, [b]: { mood: 6 } }
                  : choices[1]
                    ? { [a]: { drive: 2 }, [b]: { mood: -2 } }
                    : { [a]: { drive: 3 }, [b]: { drive: 3 } };
        expectDelta(w, p.id, i, changes);
        expect(w.logs.at(-1)).toContain(w.discipleStories!.lastOutcome!);
        if (stage === 2)
          expect(w.discipleStories!.lastOutcome).toBe(
            endings[chain][i ? 2 : choices[1]],
          );
        if (stage < 2) {
          const t = w.tick;
          w.tick += 11;
          tickDiscipleStories(w);
          // The other chain can be due; suppress only that independent fixture.
          if (w.discipleStories!.pending?.chain === other) {
            w.discipleStories!.pending = undefined;
            w.discipleStories!.lastLightTick = t;
          }
          expect(w.discipleStories!.pending).toBeUndefined();
          w.tick = t + 12;
          tickDiscipleStories(w);
        }
      }
      expect(w.discipleStories!.chains[chain].stage).toBe(3);
      expect(w.discipleStories!.chains[chain].choices).toEqual(choices);
      const restored = migrate(
        JSON.parse(JSON.stringify(snapshot(w, 1))),
      ).world;
      expect(restored.discipleStories).toEqual(w.discipleStories);
    });
  }
}
it('full foreground simulation delivers both lines through all three steps with default and nondefault choices', () => {
  const runs = [];
  for (const choice of [0, 1]) {
    const w = createWorld(7, data),
      trace: { tick: number; id: string; text: string; result?: string }[] = [];
    for (let i = 0; i < 1000; i++) {
      step(w);
      flush(w);
      const g = w.cultivation?.guestEvent;
      if (g) resolveGuestEvent(w, g.definitionId, 0);
      const p = w.discipleStories?.pending;
      if (p && resolveDiscipleStory(w, p.id, choice))
        trace.push({
          tick: w.tick,
          id: p.definitionId,
          text: p.text,
          result: w.discipleStories?.lastOutcome,
        });
      if (
        w.discipleStories?.chains.HRB.stage === 3 &&
        w.discipleStories?.chains.RHY.stage === 3
      )
        break;
    }
    expect(w.discipleStories?.chains.HRB.stage).toBe(3);
    expect(w.discipleStories?.chains.RHY.stage).toBe(3);
    expect(trace.filter((p) => /^EV_(HRB|RHY)_/.test(p.id))).toHaveLength(6);
    expect(journey(w).length).toBeGreaterThan(0);
    runs.push({ choice, trace });
  }
  console.log('STORY_FOREGROUND_TRACE', JSON.stringify(runs));
});
it('does nothing through tick90 including RNG and resources; new state starts only after 90', () => {
  const w = createWorld(7, data);
  advance(w, 90);
  const before = JSON.stringify(w);
  tickDiscipleStories(w);
  noteLightActivity(w);
  recordStoryCompletion(w, {
    discipleId: 'd0',
    technique: arts[0],
    finishedTick: 90,
    policy: '精修',
  });
  expect(JSON.stringify(w)).toBe(before);
  expect(w.discipleStories).toBeUndefined();
  expect(hash(w)).toBe(fixedCliffTraces[7].a90);
  const off = createWorld(7, data);
  const originalBuildings = structuredClone(off.buildings);
  applyOffline(off, 2, 123456);
  expect(off.discipleStories).toBeUndefined();
  expect(off.buildings).toEqual(originalBuildings);
  expect(hash(off)).toBe(fixedCliffTraces[7].off);
  w.events = [];
  w.flags.lastEvent = 0;
  w.tick = 91;
  tickDiscipleStories(w);
  expect(w.discipleStories).toBeTruthy();
  expect(w.discipleStories!.pending).toBeUndefined();
  w.tick = 96;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending).toBeUndefined();
  w.tick = 97;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending?.definitionId).toBe('EV_HRB_01');
});
it('lets a guest and a new story coexist, spaces only new cards by 6 steps, and ignores lastEvent', () => {
  const w = ready();
  delete w.flags['done:EV_GST_01'];
  tickGuestLine(w);
  expect(w.cultivation?.guestEvent).toBeTruthy();
  tickDiscipleStories(w);
  expect(w.discipleStories?.pending?.definitionId).toBe('EV_HRB_01');
  expect(storyCardVisible(w)).toBe(false);
  resolveGuestEvent(w, 'EV_GST_01', 1);
  expect(storyCardVisible(w)).toBe(true);
  w.cultivation!.guest = { status: 'idle' };
  delete w.flags['done:EV_GST_01'];
  tickGuestLine(w);
  expect(w.cultivation?.guestEvent).toBeTruthy();
  expect(w.discipleStories?.pending).toBeTruthy();
  const p = w.discipleStories!.pending!;
  expect(resolveDiscipleStory(w, p.id, 0)).toBe(true);
  expect(lightSlotReady(w)).toBe(false);
  w.tick += 5;
  expect(lightSlotReady(w)).toBe(false);
  w.tick++;
  expect(lightSlotReady(w)).toBe(true);
  const r = ready();
  r.flags.lastEvent = 94;
  tickDiscipleStories(r);
  expect(r.discipleStories!.pending?.definitionId).toBe('EV_HRB_01');
});
it('blocked/away candidates do not own the head; earliest due then lexical ID selects a usable candidate', () => {
  const w = ready(121);
  w.disciples.find((d) => d.id === 'd3')!.state.awayUntil = 200;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending?.definitionId).toBe('EV_RHY_01');
  resolveDiscipleStory(w, w.discipleStories!.pending!.id, 0);
  w.tick += 6;
  w.disciples.find((d) => d.id === 'd3')!.state.awayUntil = 0;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending?.definitionId).toBe('EV_HRB_01');
  const tie = ready(121);
  tickDiscipleStories(tie);
  tie.discipleStories!.pending = undefined;
  tie.discipleStories!.lastLightTick = 0;
  for (const c of Object.values(tie.discipleStories!.chains)) {
    c.stage = 1;
    c.lastResolved = 109;
    c.branches = { route: 'care', pace: 'slow' };
  }
  tickDiscipleStories(tie);
  expect((tie as World).discipleStories?.pending?.definitionId).toBe(
    'EV_HRB_02',
  );
});
it('hard-blocks only death/away, same-person breakthrough, 坐化 and personal followup', () => {
  const ordinary = {
    id: 'x',
    definitionId: '',
    hint: '',
    text: '',
    createdTick: 121,
    options: ['a'],
    defaultOption: 0,
    kind: '修炼',
    chain: true,
    roles: { A: 'd3' },
    choices: [],
    priority: 0,
  };
  const w = ready(121);
  w.events.push({ ...ordinary });
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending?.chain).toBe('HRB');
  expect(resolveDiscipleStory(w, w.discipleStories!.pending!.id, 0)).toBe(true);

  const shown = ready();
  tickDiscipleStories(shown);
  const shownId = shown.discipleStories!.pending!.id;
  shown.events.push({ ...ordinary, createdTick: 97 });
  expect(resolveDiscipleStory(shown, shownId, 0)).toBe(true);

  const v = ready();
  grantAllTechniques(v);
  v.resources.pill = 6;
  expect(startSeasonCultivation(v, 'd3', '精修', arts[0])).toBeNull();
  tickDiscipleStories(v);
  expect(v.discipleStories!.pending?.chain).toBe('HRB');

  const pick = ready();
  grantAllTechniques(pick);
  pick.cultivation!.guest.needsTuteePick = true;
  tickDiscipleStories(pick);
  expect(pick.discipleStories!.pending?.chain).toBe('HRB');

  const t = ready(121);
  grantAllTechniques(t);
  t.cultivation!.followup = {
    discipleId: 'd3',
    name: '苏小禾',
    policy: '精修',
    technique: arts[0],
    previousPolicy: '均衡',
    finishedTick: 97,
    resultText: '完成',
  };
  tickDiscipleStories(t);
  expect(t.discipleStories!.pending?.chain).toBe('RHY');
  expect(t.discipleStories!.lastBlockReason).toMatch(/季末亲选/);
  t.cultivation!.followup = undefined;
  t.discipleStories!.pending = undefined;
  t.discipleStories!.lastLightTick = 0;
  tickDiscipleStories(t);
  expect((t as World).discipleStories?.pending?.chain).toBe('HRB');

  const brk = ready();
  brk.events.push({
    ...ordinary,
    id: 'brk',
    definitionId: 'EV_BRK_01',
    kind: '突破',
    createdTick: 97,
  });
  tickDiscipleStories(brk);
  expect(brk.discipleStories!.pending).toBeUndefined();
  expect(brk.discipleStories!.lastBlockReason).toMatch(/突破/);
  brk.events = [];
  tickDiscipleStories(brk);
  expect(brk.discipleStories!.pending?.chain).toBe('HRB');

  const end = ready();
  end.events.push({
    ...ordinary,
    id: 'end',
    definitionId: 'EV_B3',
    kind: '宗门',
    hint: '苏小禾于松下坐化',
    createdTick: 97,
  });
  tickDiscipleStories(end);
  expect(end.discipleStories!.pending).toBeUndefined();
  expect(storyBlockReason(end, ['d3'])).toMatch(/坐化/);
  expect(end.discipleStories!.lastBlockReason).toMatch(/坐化/);
});
it('a full original five-slot queue with unrelated roles cannot erase a due candidate', () => {
  const w = ready();
  for (let i = 0; i < 5; i++)
    w.events.push({
      id: `e${i}`,
      definitionId: '',
      hint: '',
      text: '',
      createdTick: 91,
      options: ['a'],
      defaultOption: 0,
      kind: '修炼',
      chain: true,
      roles: { A: 'd1' },
      choices: [],
      priority: 0,
    });
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending?.chain).toBe('HRB');
  expect(w.events).toHaveLength(5);
});
it('foreground timeout selects default once; offline consumes at most the existing card and emits its result to summary', () => {
  const w = ready();
  tickDiscipleStories(w);
  const id = w.discipleStories!.pending!.id;
  w.tick += C.scheduler.autoResolveSteps - 1;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending!.id).toBe(id);
  w.tick++;
  tickDiscipleStories(w);
  expect(w.discipleStories!.chains.HRB.stage).toBe(1);
  const off = ready();
  tickDiscipleStories(off);
  const result = off.discipleStories!.pending!.options[0].result;
  const summary = applyOffline(off, 5, 123456);
  expect(off.discipleStories!.chains.HRB.stage).toBe(1);
  expect(off.discipleStories!.chains.RHY.stage).toBe(0);
  expect(off.discipleStories!.pending).toBeUndefined();
  expect(summary.hints).toContain(result);
  const none = ready(121);
  applyOffline(none, 5, 123456);
  expect(none.discipleStories!.chains.HRB.stage).toBe(0);
  expect(none.discipleStories!.pending).toBeUndefined();
});
it('save manager roundtrip keeps pending snapshots and branches; duplicate/invalid clicks never reapply effects', async () => {
  let w = ready();
  tickDiscipleStories(w);
  const p = w.discipleStories!.pending!;
  const storage = new MemoryStorage(),
    sm = new SaveManager(storage);
  await sm.write(snapshot(w, 1));
  w = (await sm.load()).save!.world;
  const exp = JSON.stringify(w.discipleStories!.pending);
  expect(exp).toBe(JSON.stringify(p));
  expect(resolveDiscipleStory(w, p.id, -1)).toBe(false);
  expect(resolveDiscipleStory(w, p.id, 0)).toBe(true);
  const after = JSON.stringify(w);
  expect(resolveDiscipleStory(w, p.id, 0)).toBe(false);
  expect(JSON.stringify(w)).toBe(after);
  await sm.write(snapshot(w, 2));
  const restored = await sm.import(
    JSON.stringify(snapshot(w, 2)),
    snapshot(w, 2),
  );
  expect(resolveDiscipleStory(restored.world, p.id, 1)).toBe(false);
  expect(restored.world.discipleStories).toEqual(w.discipleStories);
});
for (const [i, art] of arts.entries())
  for (const personal of ['return', 'continue'] as const) {
    it(`${art}: real season → personal ${personal} → unique echo with both costs/benefits`, () => {
      const w = ready(91);
      grantAllTechniques(w);
      w.resources.pill = 6;
      expect(
        startSeasonCultivation(w, 'd1', i === 1 ? '温养' : '精修', art),
      ).toBeNull();
      // Real engine finishes it; resolve original choices so actor conflicts clear normally.
      for (let n = 0; n < C.cultivation.durationSteps; n++) {
        step(w);
        flush(w);
      }
      expect(w.cultivation?.followup).toBeTruthy();
      const key = `d1:${art}`,
        token = structuredClone(w.discipleStories!.arts[key]);
      expect(token.status).toBe('waitingPersonal');
      expect((w as World).discipleStories?.pending?.artKey).not.toBe(key);
      // Keep story interference out of the echo fixture, not the season machinery.
      w.discipleStories!.pending = undefined;
      w.discipleStories!.chains.HRB.closed = true;
      w.discipleStories!.chains.RHY.closed = true;
      w.resources.pill = 6;
      expect(resolveFollowup(w, personal)).toBeNull();
      expect(w.discipleStories!.arts[key].status).toBe('eligible');
      if (personal === 'continue') expect(w.cultivation?.active).toBeTruthy();
      w.events = [];
      w.tick += 5;
      w.flags.lastEvent = 0;
      w.discipleStories!.lastLightTick = 0;
      tickDiscipleStories(w);
      expect(w.discipleStories!.pending).toBeUndefined();
      w.tick++;
      tickDiscipleStories(w);
      const p = w.discipleStories!.pending!;
      expect(p.artKey).toBe(key);
      expect(p.text).toContain('沈墨');
      expect(p.text).toContain(art);
      const values =
        i === 0
          ? [
              { energy: 6, drive: -3 },
              { energy: -10, drive: 6 },
            ]
          : i === 1
            ? [
                { energy: 6, mood: -3 },
                { energy: -8, mood: 6 },
              ]
            : [
                { mood: 6, drive: -4 },
                { drive: 6, mood: -4 },
              ];
      // Each option is independently tried from the exact pending snapshot.
      for (const choice of [0, 1]) {
        const fork = structuredClone(w);
        expectDelta(fork, p.id, choice, { d1: values[choice] });
        expect(fork.discipleStories!.arts[key].status).toBe('done');
        expect(fork.discipleStories!.lastOutcome).toContain('沈墨');
      }
      expect(resolveDiscipleStory(w, p.id, 0)).toBe(true);
      recordStoryCompletion(w, {
        discipleId: 'd1',
        technique: art,
        finishedTick: w.tick,
        policy: '精修',
      });
      expect(w.discipleStories!.arts[key].finishedTick).toBe(
        token.finishedTick,
      );
      expect(w.discipleStories!.arts[key].status).toBe('done');
      console.log(
        'ART_TRACE',
        JSON.stringify({
          art,
          personal,
          finished: token.finishedTick,
          echo: p.createdTick,
          result: w.discipleStories!.lastOutcome,
        }),
      );
    });
  }
it('only owning arts, no-art care, interrupted/dead seasons and old history never imply echoes', () => {
  const w = ready();
  grantAllTechniques(w);
  tickDiscipleStories(w);
  expect(Object.keys(w.discipleStories!.arts)).toHaveLength(0);
  w.resources.pill = 6;
  expect(startSeasonCultivation(w, 'd1', '温养')).toBeNull();
  w.tick = w.cultivation!.active!.endTick;
  tickSeasonCultivation(w);
  expect(Object.keys(w.discipleStories!.arts)).toHaveLength(0);
  const dead = ready();
  grantAllTechniques(dead);
  dead.resources.pill = 6;
  startSeasonCultivation(dead, 'd1', '精修', arts[0]);
  dead.disciples.find((d) => d.id === 'd1')!.remainingSeasons = 0;
  dead.tick += 30;
  tickSeasonCultivation(dead);
  tickDiscipleStories(dead);
  expect(Object.keys(dead.discipleStories!.arts)).toHaveLength(0);
  const old = ready();
  grantAllTechniques(old);
  old.cultivation!.history = [
    {
      discipleId: 'd1',
      name: '沈墨',
      policy: '精修',
      technique: arts[0],
      previousPolicy: '均衡',
      finishedTick: 96,
      resultText: '完成',
    },
  ];
  const imported = migrate(JSON.parse(JSON.stringify(snapshot(old, 0)))).world;
  tickDiscipleStories(imported);
  expect(Object.keys(imported.discipleStories!.arts)).toHaveLength(0);
});
it('legacy pending followup waits for a successful personal choice; failure to continue does not release it', () => {
  const w = ready(121);
  grantAllTechniques(w);
  w.cultivation!.followup = {
    discipleId: 'd1',
    name: '沈墨',
    policy: '精修',
    technique: arts[0],
    previousPolicy: '均衡',
    finishedTick: 120,
    resultText: '沈墨完成本季培养',
  };
  adoptPendingStoryCompletion(w);
  const a = w.discipleStories!.arts[`d1:${arts[0]}`];
  expect(a.status).toBe('waitingPersonal');
  w.resources.pill = 0;
  expect(resolveFollowup(w, 'continue')).toBe(
    '精修需 1 丹，现有 0 丹，筑基需预留 3 丹，还缺 4 丹。',
  );
  expect(a.status).toBe('waitingPersonal');
  applyOffline(w, 1, 77);
  expect(a.status).toBe('waitingPersonal');
  expect(w.cultivation?.followup).toBeTruthy();
  expect(resolveFollowup(w, 'return')).toBeNull();
  expect(a.status).toBe('eligible');
});
it('same-person same-art evidence never rebuilds; changing arts or person creates a new candidate', () => {
  const w = ready(160);
  recordStoryCompletion(w, {
    discipleId: 'd0',
    technique: arts[0],
    finishedTick: 121,
    policy: '精修',
  });
  recordStoryCompletion(w, {
    discipleId: 'd0',
    technique: arts[0],
    finishedTick: 150,
    policy: '温养',
  });
  recordStoryCompletion(w, {
    discipleId: 'd0',
    technique: arts[1],
    finishedTick: 150,
    policy: '精修',
  });
  recordStoryCompletion(w, {
    discipleId: 'd2',
    technique: arts[0],
    finishedTick: 150,
    policy: '精修',
  });
  expect(Object.keys(w.discipleStories!.arts)).toHaveLength(3);
  expect(w.discipleStories!.arts[`d0:${arts[0]}`].finishedTick).toBe(121);
  recordStoryCompletion(w, {
    discipleId: 'd6',
    technique: arts[0],
    finishedTick: 150,
    policy: '精修',
  });
  expect(Object.keys(w.discipleStories!.arts)).toHaveLength(3);
});
it('permanent loss closes pending chain/echo without reward, temporary absence preserves it, other chains survive', () => {
  const w = ready();
  tickDiscipleStories(w);
  const p = w.discipleStories!.pending!;
  w.disciples.find((d) => d.id === 'd3')!.state.awayUntil = 200;
  const before = structuredClone(w.disciples);
  expect(resolveDiscipleStory(w, p.id, 0)).toBe(false);
  expect(w.disciples).toEqual(before);
  w.disciples.find((d) => d.id === 'd3')!.remainingSeasons = 0;
  tickDiscipleStories(w);
  expect(w.discipleStories!.chains.HRB.closed).toBe(true);
  expect(w.discipleStories!.pending).toBeUndefined();
  expect(w.discipleStories!.lastOutcome).toBe('人已离山，这段小事暂留纪事。');
  w.tick = 121;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending?.chain).toBe('RHY');
  const v = ready();
  recordStoryCompletion(v, {
    discipleId: 'd1',
    technique: arts[0],
    finishedTick: 96,
    policy: '精修',
  });
  v.disciples = v.disciples.filter((d) => d.id !== 'd1');
  tickDiscipleStories(v);
  expect(v.discipleStories!.arts[`d1:${arts[0]}`].status).toBe('closed');
});
it('need values clamp to 0…100 with no resource, RNG, trait, policy, lifespan or xp side effects', () => {
  for (const boundary of [0, 100]) {
    const w = ready();
    for (const d of w.disciples)
      Object.assign(d.needs, {
        energy: boundary,
        mood: boundary,
        drive: boundary,
      });
    tickDiscipleStories(w);
    expectDelta(w, w.discipleStories!.pending!.id, 1, {
      d3: { mood: -4 },
      d4: { energy: 4 },
    });
  }
});
it('all nine content templates obey hint/body limits and actual UI is wired to the shared light card, choices and red point', () => {
  expect(cards).toHaveLength(26);
  for (const c of cards) {
    const hints = [c.hint.replace('{A}', '林守拙')],
      bodies = [c.text, ...Object.values(c.branches ?? {}).map((b) => b.text)];
    expect(hints.every((t) => Array.from(t).length <= 16)).toBe(true);
    expect(
      bodies.every((t) => Array.from(t.replace('{A}', '林守拙')).length <= 40),
    ).toBe(true);
  }
  const main = readFileSync('src/app/main.ts', 'utf8');
  expect(main).toContain(
    'world.cultivation?.guestEvent ?? world.discipleStories?.pending',
  );
  expect(main).toMatch(/resolveDiscipleStory\(\s*world,\s*story\.id/);
  expect(main).toContain('class="event-hint"><i></i>');
  expect(main).toContain('data-guest-choice');
  const display = readFileSync('src/display/cultivation.ts', 'utf8');
  expect(display).toContain('push(w.discipleStories?.lastOutcome)');
  const sim = readFileSync('src/sim/world.ts', 'utf8');
  expect(sim).toContain('tickDiscipleStories(w, ctx)');
  expect(sim).not.toContain('lightCooling');
});

it('natural guest acquisition → real cultivation → personal choice → echo runs for every art without scheduler shortcuts', () => {
  const trace = [];
  for (const art of arts)
    for (const personal of ['return', 'continue'] as const) {
      const w = createWorld(7, data);
      let start = 0,
        finished = 0,
        selected = 0,
        echo = 0;
      for (let n = 0; n < 1600; n++) {
        step(w);
        flush(w);
        const g = w.cultivation?.guestEvent;
        if (g) resolveGuestEvent(w, g.definitionId, 0);
        if (
          !start &&
          w.cultivation?.techniquesKnown.includes(art) &&
          w.resources.pill >= 5
        ) {
          const error = startSeasonCultivation(
            w,
            'd1',
            art === '青木养元诀' ? '温养' : '精修',
            art,
          );
          if (!error) start = w.tick;
        }
        if (start && w.cultivation?.followup) {
          if (!selected) {
            finished = w.cultivation.followup.finishedTick;
            if (!resolveFollowup(w, personal)) selected = w.tick;
          } else resolveFollowup(w, 'return');
        }
        const p = w.discipleStories?.pending;
        if (p && resolveDiscipleStory(w, p.id, 0) && p.artKey === `d1:${art}`) {
          echo = w.tick;
          break;
        }
      }
      expect(start).toBeGreaterThan(90);
      expect(finished - start).toBe(C.cultivation.durationSteps);
      expect(selected).toBeGreaterThanOrEqual(finished);
      expect(echo - selected).toBeGreaterThanOrEqual(
        C.discipleStories.spacingSteps,
      );
      expect(w.discipleStories!.arts[`d1:${art}`].status).toBe('done');
      trace.push({
        art,
        personal,
        start,
        finished,
        selected,
        echo,
        result: w.discipleStories!.lastOutcome,
      });
    }
  console.log('NATURAL_ART_TRACE', JSON.stringify(trace));
});
it('spaces only new story cards by 6 steps and still lets original events appear while a light card is pending', () => {
  for (const seed of [0, 7, 42]) {
    const w = createWorld(seed, data);
    const stories: number[] = [];
    let originalDuringLight = false;
    let storyNearOriginal = false;
    for (let n = 0; n < 400; n++) {
      const wasLight = !!w.discipleStories?.pending;
      const oldIds = new Set(w.events.map((e) => e.id));
      const prevGuest = w.cultivation?.guestEvent?.createdTick;
      step(w);
      for (const e of w.events)
        if (!oldIds.has(e.id) && e.createdTick === w.tick && wasLight)
          originalDuringLight = true;
      const p = w.discipleStories?.pending;
      if (p?.createdTick === w.tick) {
        stories.push(w.tick);
        if (
          [...oldIds].length !== w.events.length ||
          (w.cultivation?.guestEvent &&
            w.cultivation.guestEvent.createdTick !== prevGuest)
        )
          storyNearOriginal = true;
        if (stories.length >= 2)
          expect(stories.at(-1)! - stories.at(-2)!).toBeGreaterThanOrEqual(6);
      }
      flush(w);
    }
    expect(stories.length).toBeGreaterThan(0);
    expect(originalDuringLight).toBe(true);
    expect(storyNearOriginal || stories[0]! <= 120).toBe(true);
  }
});
it('an already eligible echo yields to a later personal followup and resumes without changing the next season', () => {
  const w = ready(121);
  grantAllTechniques(w);
  w.resources.pill = 6;
  w.cultivation!.followup = {
    discipleId: 'd1',
    name: '沈墨',
    policy: '精修',
    technique: arts[0],
    previousPolicy: '均衡',
    finishedTick: 120,
    resultText: '真实完成',
  };
  expect(resolveFollowup(w, 'continue')).toBeNull();
  const key = `d1:${arts[0]}`;
  expect(w.discipleStories!.arts[key].status).toBe('eligible');
  tickDiscipleStories(w);
  w.discipleStories!.chains.HRB.closed = true;
  w.discipleStories!.chains.RHY.closed = true;
  w.discipleStories!.pending = undefined;
  w.discipleStories!.lastLightTick = 0;
  w.tick = w.cultivation!.active!.endTick;
  tickSeasonCultivation(w);
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending).toBeUndefined();
  const originalTick = w.discipleStories!.arts[key].finishedTick;
  expect(resolveFollowup(w, 'return')).toBeNull();
  tickDiscipleStories(w);
  expect((w as World).discipleStories?.pending?.artKey).toBe(key);
  expect(w.discipleStories!.arts[key].finishedTick).toBe(originalTick);
  const v = ready();
  recordStoryCompletion(v, {
    discipleId: 'd1',
    technique: arts[0],
    finishedTick: 96,
    policy: '精修',
  });
  v.disciples.find((d) => d.id === 'd1')!.remainingSeasons = 0;
  tickDiscipleStories(v);
  expect(v.discipleStories!.arts[key].status).toBe('closed');
});
it('legacy live active finishes naturally; completed history truncation cannot erase an echo marker', () => {
  const w = ready();
  grantAllTechniques(w);
  w.resources.pill = 6;
  startSeasonCultivation(w, 'd1', '精修', arts[0]);
  delete w.discipleStories;
  const restored = migrate(JSON.parse(JSON.stringify(snapshot(w, 0)))).world;
  restored.tick = restored.cultivation!.active!.endTick;
  tickSeasonCultivation(restored);
  const key = `d1:${arts[0]}`;
  expect(restored.discipleStories!.arts[key].status).toBe('waitingPersonal');
  resolveFollowup(restored, 'return');
  restored.cultivation!.history = [];
  const reread = migrate(
    JSON.parse(JSON.stringify(snapshot(restored, 0))),
  ).world;
  expect(reread.discipleStories!.arts[key].status).toBe('eligible');
});
it('the eighteen events independent of construction keep their archived definitions', () => {
  const events = JSON.parse(readFileSync('data/events.json', 'utf8')) as {
    id: string;
  }[];
  const independent = events.filter(
    (e) => e.id !== 'EV_SEC_02' && e.id !== 'EV_D2',
  );
  expect(independent).toHaveLength(18);
  expect(
    createHash('sha256').update(JSON.stringify(independent)).digest('hex'),
  ).toBe('5644b7e2d5f9ffa1d0ba373c8e95d0138e466e767280be8425c78ff0f49f1796');
});

it('offline never rewards an absent actor or consumes an echo over a later personal followup', () => {
  const away = ready();
  tickDiscipleStories(away);
  away.disciples.find((d) => d.id === 'd3')!.state.awayUntil = 10000;
  applyOffline(away, 1, 25);
  expect(away.discipleStories!.chains.HRB.stage).toBe(0);
  expect(away.discipleStories!.pending?.chain).toBe('HRB');
  const w = ready(121);
  grantAllTechniques(w);
  w.cultivation!.followup = {
    discipleId: 'd1',
    name: '沈墨',
    policy: '精修',
    technique: arts[0],
    previousPolicy: '均衡',
    finishedTick: 120,
    resultText: '真实完成',
  };
  resolveFollowup(w, 'return');
  tickDiscipleStories(w);
  w.discipleStories!.pending = undefined;
  w.discipleStories!.chains.HRB.closed = true;
  w.discipleStories!.chains.RHY.closed = true;
  w.discipleStories!.lastLightTick = 0;
  w.tick = 127;
  tickDiscipleStories(w);
  expect((w as World).discipleStories?.pending?.artKey).toBe(`d1:${arts[0]}`);
  w.cultivation!.followup = {
    discipleId: 'd1',
    name: '沈墨',
    policy: '精修',
    technique: arts[0],
    previousPolicy: '均衡',
    finishedTick: 127,
    resultText: '下一季完成',
  };
  applyOffline(w, 1, 26);
  expect(w.cultivation!.followup).toBeTruthy();
  expect(w.discipleStories!.arts[`d1:${arts[0]}`].status).toBe('pending');
  expect((w as World).discipleStories?.pending?.artKey).toBe(`d1:${arts[0]}`);
});

it('the shared light area keeps only the most recent outcome across story and guest choices', () => {
  const w = ready();
  grantAllTechniques(w);
  w.cultivation!.lastOutcome = '旧客修结果';
  tickDiscipleStories(w);
  resolveDiscipleStory(w, w.discipleStories!.pending!.id, 0);
  expect(w.discipleStories!.lastOutcome).toBeTruthy();
  expect(w.cultivation!.lastOutcome).toBeUndefined();
  delete w.flags['done:EV_GST_01'];
  w.tick += 6;
  tickGuestLine(w);
  expect(w.cultivation!.guestEvent).toBeTruthy();
  resolveGuestEvent(w, 'EV_GST_01', 1);
  expect(w.cultivation!.lastOutcome).toBeTruthy();
  expect(w.discipleStories!.lastOutcome).toBeUndefined();
});

it('pauses the default countdown while a new card is hidden behind a guest', () => {
  const w = ready();
  delete w.flags['done:EV_GST_01'];
  tickGuestLine(w);
  tickDiscipleStories(w);
  const created = w.discipleStories!.pending!.createdTick;
  for (let i = 0; i < 15; i++) {
    w.tick++;
    tickDiscipleStories(w);
  }
  expect(w.discipleStories!.pending).toBeTruthy();
  expect(w.discipleStories!.pending!.createdTick).toBe(created);
  expect(w.discipleStories!.pending!.hiddenSteps).toBe(15);
  resolveGuestEvent(w, 'EV_GST_01', 1);
  tickDiscipleStories(w);
  expect(storyCardVisible(w)).toBe(true);
  expect(w.discipleStories!.pending).toBeTruthy();
});

it('does not let an unsettled new card change old event sequences or RNG', () => {
  const fingerprint = (w: World) => {
    const clone = structuredClone(w) as World & { discipleStories?: unknown };
    delete clone.discipleStories;
    clone.logs = [];
    // Shared latest sentence is presentation-only, like logs.
    if (clone.cultivation) delete clone.cultivation.lastOutcome;
    return {
      rng: clone.rng,
      events: clone.events,
      resources: clone.resources,
      flags: clone.flags,
      cultivation: clone.cultivation,
      disciples: clone.disciples,
      buildings: clone.buildings,
      tick: clone.tick,
    };
  };
  for (const seed of [0, 7, 42]) {
    const run = (control: boolean) => {
      const w = createWorld(seed, data);
      const seq: { tick: number; ids: string[]; rng: World['rng'] }[] = [];
      for (let i = 0; i < 180; i++) {
        step(w);
        flush(w);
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
        if (control && w.discipleStories) {
          w.discipleStories.estate = disabledEstate();
          w.discipleStories.chains.HRB.closed = true;
          w.discipleStories.chains.RHY.closed = true;
          w.discipleStories.pending = undefined;
          w.discipleStories.lastLightTick = -10000;
        } else if (w.discipleStories?.pending)
          w.discipleStories.pending.createdTick = w.tick;
        seq.push({
          tick: w.tick,
          ids: w.events.map((e) => e.definitionId),
          rng: { ...w.rng },
        });
      }
      return { seq, fp: fingerprint(w), hadStory: !control };
    };
    const held = run(false);
    const quiet = run(true);
    expect(held.seq).toEqual(quiet.seq);
    expect(held.fp).toEqual(quiet.fp);
  }
});

it('reports first appeared and first selectable ticks for seeds 0 through 29 under natural defaults', () => {
  const rows: {
    seed: number;
    appeared?: number;
    selectable?: number;
    reason?: string;
  }[] = [];
  for (let seed = 0; seed <= 29; seed++) {
    const w = createWorld(seed, data);
    let appeared: number | undefined;
    let selectable: number | undefined;
    let reason: string | undefined;
    for (let i = 0; i < 450; i++) {
      step(w);
      flush(w);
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
      const pending = w.discipleStories?.pending;
      if (pending && appeared === undefined) appeared = pending.createdTick;
      if (storyCardVisible(w) && selectable === undefined) {
        selectable = w.tick;
        break;
      }
      if (w.discipleStories?.lastBlockReason)
        reason = w.discipleStories.lastBlockReason;
    }
    rows.push({ seed, appeared, selectable, reason });
    if (!reason) {
      expect(appeared).toBeGreaterThanOrEqual(97);
      expect(selectable).toBeGreaterThanOrEqual(97);
      expect(selectable).toBeLessThanOrEqual(120);
      expect(selectable).not.toBeUndefined();
    }
  }
  console.log('FIRST_SEEN_0_29', JSON.stringify(rows));
  expect(
    rows.filter((row) => row.selectable !== undefined).length,
  ).toBeGreaterThan(0);
});

it('zero-click first visible story is before tick 150 for seeds 0/7/42 and records new 180-step hashes', () => {
  const report: Record<
    number,
    {
      appeared?: number;
      selectable?: number;
      a180: string;
      pills: number;
      off: string;
    }
  > = {};
  for (const seed of [0, 7, 42]) {
    const w = createWorld(seed, data);
    let appeared: number | undefined;
    let selectable: number | undefined;
    for (let i = 0; i < 180; i++) {
      step(w);
      const pending = w.discipleStories?.pending;
      if (pending && appeared === undefined) appeared = pending.createdTick;
      if (storyCardVisible(w) && selectable === undefined) selectable = w.tick;
    }
    expect(selectable).toBeLessThan(150);
    expect(w.cultivation?.history ?? []).toHaveLength(0);
    const off = createWorld(seed, data);
    applyOffline(off, 2, 123456);
    report[seed] = {
      appeared,
      selectable,
      a180: hash(w),
      pills: w.resources.pill,
      off: hash(off),
    };
  }
  console.log('SCHEDULE_FIX_ZERO_CLICK', JSON.stringify(report));
  expect(Object.keys(report)).toHaveLength(3);
});
