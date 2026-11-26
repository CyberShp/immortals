import { expect, it } from 'vitest';
import { createHash } from 'node:crypto';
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
  resolveDiscipleStory,
  storyBlockReason,
  storyCardVisible,
  tickDiscipleStories,
} from '../src/sim/disciple-stories';
import { migrate, snapshot } from '../src/save';

const data = loadData();
const hash = (w: unknown) =>
  createHash('sha256')
    .update(typeof w === 'string' ? w : JSON.stringify(w))
    .digest('hex');
const arts = ['金石开脉篇', '青木养元诀', '闲云吐纳法'] as const;
const isRep = (id: string) => /^EV_(LST|REV)_/.test(id);
const baselines90: Record<number, string> = {
  0: '81fac909d85341183935ee743e8f129ed5fb1f6978683a9dc067599524388e78',
  7: '0ad022e377dfb7bc9e3f9c2d0107038a710e4dc9ed4cc8ed3653fa66697096dc',
  42: '53faf2e8f8f0cd4842f30d01ab21fa91afc2caa7ca0c40d7aa21774f63377ee7',
};
const baselinesOff: Record<number, string> = {
  0: '65c00d02520a41d3555eeffe1b9a01d8209a973e49b071474b52fafcd7779e67',
  7: 'd0e3f8929df07bc02ab95cde22e9957785a025cbe3f2cd0e6722e293a16d95c1',
  42: '15bf8e4af8ba55a5c5ebfc2f811a3c41cf4eb9c43f006934a1922737a37650df',
};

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

function silencePrior(w: World) {
  const s = w.discipleStories!;
  s.chains.HRB.closed = s.chains.RHY.closed = true;
  s.estate ??= {
    chains: {
      INK: { stage: 0, branches: {}, choices: [] },
      THD: { stage: 0, branches: {}, choices: [] },
    },
    buildingTicks: {},
    echoes: {},
  };
  s.estate.chains.INK.closed = true;
  s.estate.chains.THD.closed = true;
  for (const id of ['EV_ECH_DM_01', 'EV_ECH_GD_01', 'EV_ECH_MD_01'])
    s.estate.echoes[id] ??= { choice: 0, resolvedTick: 91, discipleId: 'd0' };
}

function boot(tick = 97) {
  const w = createWorld(7, data);
  w.tick = tick;
  w.flags['done:EV_GST_01'] = 91;
  w.flags['done:EV_GST_02'] = 92;
  w.flags['done:EV_GST_03'] = 93;
  tickDiscipleStories(w);
  silencePrior(w);
  const s = w.discipleStories!;
  s.pending = undefined;
  s.lastLightTick = -10000;
  return w;
}

function exactDelta(w: World, index: number) {
  const p = structuredClone(w.discipleStories!.pending!);
  const before = structuredClone(w);
  expect(resolveDiscipleStory(w, p.id, index)).toBe(true);
  for (const d of w.disciples) {
    const b = before.disciples.find((x) => x.id === d.id)!;
    for (const n of ['energy', 'mood', 'drive'] as const) {
      const delta = Object.entries(p.roles)
        .filter(([, id]) => id === d.id)
        .reduce(
          (a, [role]) => a + (p.options[index].effects[role]?.[n] ?? 0),
          0,
        );
      expect(d.needs[n]).toBe(Math.max(0, Math.min(100, b.needs[n] + delta)));
    }
    expect({ ...d, needs: b.needs }).toEqual(b);
  }
  expect(w.resources).toEqual(before.resources);
  expect(w.rng).toEqual(before.rng);
  expect(w.buildings).toEqual(before.buildings);
  expect(w.discipleStories!.lastOutcome).toBe(p.options[index].result);
  expect(w.logs.at(-1)).toContain(p.options[index].result);
  const once = JSON.stringify(w);
  expect(resolveDiscipleStory(w, p.id, index)).toBe(false);
  expect(JSON.stringify(w)).toBe(once);
  const restored = migrate(snapshot(w, 123456)).world;
  expect(restored.discipleStories).toEqual(w.discipleStories);
  expect(resolveDiscipleStory(restored, p.id, index)).toBe(false);
  return p;
}

function inkToPage(w: World, page: 0 | 1) {
  silencePrior(w);
  w.discipleStories!.estate!.chains.INK = {
    stage: 0,
    branches: {},
    choices: [],
    closed: false,
  };
  w.discipleStories!.lastLightTick = -10000;
  w.tick = 103;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending!.definitionId).toBe('EV_INK_01');
  exactDelta(w, 0);
  w.tick = w.discipleStories!.estate!.chains.INK.lastResolved! + 12;
  w.discipleStories!.lastLightTick = -10000;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending!.definitionId).toBe('EV_INK_02');
  exactDelta(w, page);
  tickDiscipleStories(w);
  const rec = w.discipleStories!.repercussions!.LST!;
  expect(rec.status).toBe('offered');
  w.discipleStories!.estate!.chains.INK.stage = 3;
  w.discipleStories!.estate!.chains.INK.closed = true;
  expect(rec.source.page).toBe(page === 0 ? 'tell' : 'quiet');
  expect(rec.source.choice).toBe(page);
  expect(rec.dueTick).toBe(
    Math.max(
      145,
      rec.observedTick + C.discipleStories.repercussions.observeDelaySteps,
    ),
  );
  return rec;
}

function completeArt(
  w: World,
  art: (typeof arts)[number],
  echo: 0 | 1,
  personal: 'return' | 'continue' = 'return',
) {
  grantAllTechniques(w);
  w.resources.pill = Math.max(w.resources.pill, 20);
  silencePrior(w);
  w.discipleStories!.pending = undefined;
  w.discipleStories!.lastLightTick = -10000;
  const err = startSeasonCultivation(
    w,
    'd1',
    art === '青木养元诀' ? '温养' : '精修',
    art,
  );
  expect(err).toBeNull();
  w.tick = w.cultivation!.active!.endTick;
  tickSeasonCultivation(w);
  expect(w.cultivation!.followup).toBeTruthy();
  expect(resolveFollowup(w, personal)).toBeNull();
  w.tick = w.discipleStories!.arts[`d1:${art}`].personalTick! + 6;
  w.discipleStories!.pending = undefined;
  w.discipleStories!.lastLightTick = -10000;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending!.artKey).toBe(`d1:${art}`);
  exactDelta(w, echo);
}

function finishArt(
  w: World,
  art: (typeof arts)[number],
  echo: 0 | 1,
  personal: 'return' | 'continue' = 'return',
) {
  grantAllTechniques(w);
  w.resources.pill = Math.max(w.resources.pill, 20);
  silencePrior(w);
  w.discipleStories!.lastLightTick = -10000;
  const err = startSeasonCultivation(
    w,
    'd1',
    art === '青木养元诀' ? '温养' : '精修',
    art,
  );
  expect(err).toBeNull();
  const end = w.cultivation!.active!.endTick;
  w.tick = end;
  tickSeasonCultivation(w);
  expect(w.cultivation!.followup).toBeTruthy();
  expect(resolveFollowup(w, personal)).toBeNull();
  w.tick = w.discipleStories!.arts[`d1:${art}`].personalTick! + 6;
  w.discipleStories!.lastLightTick = -10000;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending!.artKey).toBe(`d1:${art}`);
  exactDelta(w, echo);
  tickDiscipleStories(w);
  const rec = w.discipleStories!.repercussions!.REV!;
  expect(rec.status).toBe('offered');
  expect(rec.source.technique).toBe(art);
  expect(rec.source.choice).toBe(echo);
  expect(rec.source.mode).toBe(echo === 0 ? 'bounded' : 'extended');
  expect(rec.dueTick).toBe(
    Math.max(
      151,
      rec.observedTick + C.discipleStories.repercussions.observeDelaySteps,
    ),
  );
  return rec;
}

function place(w: World, id: string) {
  w.discipleStories!.lastLightTick = -10000;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending!.definitionId).toBe(id);
}

for (const page of [0, 1] as const) {
  for (const path of ['decline', 'keep', 'stop'] as const)
    it(`LST page=${page === 0 ? 'tell' : 'quiet'} path=${path}: texts, costs, atomic save and 12-step gap`, () => {
      const w = boot();
      const src = inkToPage(w, page);
      expect(w.discipleStories!.estate!.chains.INK.branches.page).toBe(
        src.source.page,
      );
      w.tick = src.dueTick;
      place(w, 'EV_LST_01');
      const first = w.discipleStories!.pending!;
      expect(first.text).toContain(page === 0 ? '讲半页' : '先列清单');
      expect(first.options[0].label.startsWith('这回仍各自处理')).toBe(true);
      expect(
        Object.keys(first.options[0].effects).every(
          (k) => !Object.keys(first.options[0].effects[k] ?? {}).length,
        ) || JSON.stringify(first.options[0].effects) === '{}',
      ).toBe(true);
      expect(first.options[1].label).toContain('后续');
      if (path === 'decline') {
        const before = structuredClone(w);
        exactDelta(w, 0);
        expect(w.disciples).toEqual(before.disciples);
        expect(w.resources).toEqual(before.resources);
        expect(w.rng).toEqual(before.rng);
        expect(w.discipleStories!.repercussions!.LST!.status).toBe('declined');
        w.tick += 50;
        w.discipleStories!.lastLightTick = -10000;
        tickDiscipleStories(w);
        expect(w.discipleStories!.pending).toBeUndefined();
        return;
      }
      exactDelta(w, 1);
      const rec = w.discipleStories!.repercussions!.LST!;
      expect(rec.status).toBe('committed');
      expect(rec.plan).toBe(page === 0 ? 'oral' : 'written');
      w.tick = rec.resolvedTick01! + 11;
      tickDiscipleStories(w);
      expect(w.discipleStories!.pending).toBeUndefined();
      w.tick = rec.resolvedTick01! + 12;
      place(w, 'EV_LST_02');
      expect(w.discipleStories!.pending!.text).toContain(
        page === 0 ? '等着复述' : '两张清单',
      );
      exactDelta(w, path === 'keep' ? 0 : 1);
      expect(w.discipleStories!.repercussions!.LST!.status).toBe('done');
      expect(w.discipleStories!.estate!.chains.INK.branches.page).toBe(
        src.source.page,
      );
    });
}

for (const art of arts)
  for (const echo of [0, 1] as const)
    for (const path of ['decline', 'keep', 'stop'] as const)
      it(`REV ${art} echo=${echo} path=${path}: menus, costs and frozen source`, () => {
        const w = boot(120);
        const src = finishArt(w, art, echo);
        w.tick = src.dueTick;
        place(w, 'EV_REV_01');
        const first = w.discipleStories!.pending!;
        expect(first.text.length).toBeGreaterThan(0);
        expect(first.text.length).toBeLessThanOrEqual(40);
        if (echo === 0)
          expect(first.options[1].label).toContain('只约一个疑处');
        else expect(first.options[1].label).toContain('从头拆解');
        expect(first.options[1].label).toContain('后续照约');
        if (path === 'decline') {
          const before = structuredClone(w.disciples.map((d) => d.needs));
          exactDelta(w, 0);
          expect(w.disciples.map((d) => d.needs)).toEqual(before);
          expect(w.discipleStories!.repercussions!.REV!.status).toBe(
            'declined',
          );
          // later arts must not refresh a declined opportunity
          completeArt(
            w,
            art === '闲云吐纳法' ? '金石开脉篇' : '闲云吐纳法',
            echo,
          );
          w.tick += 30;
          w.discipleStories!.lastLightTick = -10000;
          tickDiscipleStories(w);
          expect(w.discipleStories!.pending?.repercussionId).not.toBe('REV');
          expect(w.discipleStories!.repercussions!.REV!.status).toBe(
            'declined',
          );
          return;
        }
        exactDelta(w, 1);
        const rec = w.discipleStories!.repercussions!.REV!;
        expect(rec.plan).toBe(echo === 0 ? 'question' : 'outline');
        w.tick = rec.resolvedTick01! + 12;
        place(w, 'EV_REV_02');
        expect(w.discipleStories!.pending!.text).toContain(
          echo === 0 ? '又想往下问' : '来龙去脉',
        );
        exactDelta(w, path === 'keep' ? 0 : 1);
        expect(w.discipleStories!.repercussions!.REV!.status).toBe('done');
        expect(w.discipleStories!.repercussions!.REV!.source).toEqual(
          src.source,
        );
      });

it('old 18 and 22 card object bytes stay intact and all 26 cards obey hint/body limits with one star', () => {
  const source = readFileSync('data/disciple-stories.json', 'utf8');
  const [head] = source.split(',\n  {\n    "id": "EV_LST_01"');
  expect(hash(head + '\n]\n')).toBe(
    '06a95ee92fd72a4d665f7218fa94e001294d8add70ce77fde93cf7bd3bb37122',
  );
  const [head22] = source.split(',\n  {\n    "id": "EV_WTN_01"');
  expect(hash(head22 + '\n]\n')).toBe(
    '204ad6f76ea8ec13769f252732d188703f863518e0e51df114b17c874721a909',
  );
  expect(cards).toHaveLength(26);
  for (const c of cards) {
    expect(c.hint.replaceAll('{A}', '林守拙').length).toBeLessThanOrEqual(16);
    for (const text of [
      c.text,
      ...Object.values(c.branches ?? {}).map((b) => b.text),
    ])
      expect(text.replaceAll('{A}', '林守拙').length).toBeLessThanOrEqual(40);
    const opts = c.options.filter((o) => o.default);
    expect(opts.length).toBe(1);
  }
});

it('continue and return both release REV; unpaid continue is not a personal choice', () => {
  for (const personal of ['return', 'continue'] as const) {
    const w = boot(120);
    finishArt(w, '金石开脉篇', 0, personal);
    expect(w.discipleStories!.repercussions!.REV!.status).toBe('offered');
  }
  const w = boot(120);
  grantAllTechniques(w);
  w.resources.pill = 20;
  silencePrior(w);
  expect(startSeasonCultivation(w, 'd1', '精修', arts[0])).toBeNull();
  w.tick = w.cultivation!.active!.endTick;
  tickSeasonCultivation(w);
  w.resources.pill = 0;
  expect(resolveFollowup(w, 'continue')).not.toBeNull();
  expect(w.cultivation!.followup).toBeTruthy();
  expect(w.discipleStories!.arts[`d1:${arts[0]}`].status).toBe(
    'waitingPersonal',
  );
  tickDiscipleStories(w);
  expect(w.discipleStories!.repercussions?.REV).toBeUndefined();
});

it('REV stays locked without a real done art: inventory, history, active, pending, closed or missing personalTick', () => {
  const cases = [
    'known-only',
    'history',
    'active',
    'pending',
    'closed',
    'no-personal',
  ] as const;
  for (const kind of cases) {
    const w = boot(120);
    grantAllTechniques(w);
    if (kind === 'active') {
      w.resources.pill = 20;
      expect(startSeasonCultivation(w, 'd1', '精修', arts[0])).toBeNull();
    }
    if (kind === 'history') {
      const state = (w.cultivation ??= {
        techniquesKnown: [...arts],
        techniqueByDisciple: {},
        history: [],
        guest: { status: 'idle' },
      } as World['cultivation'])!;
      state.history = [
        {
          discipleId: 'd1',
          name: '沈墨',
          policy: '精修',
          technique: arts[0],
          previousPolicy: '均衡',
          finishedTick: 120,
          resultText: '只有历史',
        },
      ];
    }
    if (kind === 'pending' || kind === 'closed' || kind === 'no-personal') {
      tickDiscipleStories(w);
      w.discipleStories!.arts[`d1:${arts[0]}`] = {
        discipleId: 'd1',
        technique: arts[0],
        finishedTick: 120,
        policy: '精修',
        status:
          kind === 'closed'
            ? 'closed'
            : kind === 'pending'
              ? 'pending'
              : 'done',
        personalTick: kind === 'no-personal' ? undefined : 120,
        resolvedTick: kind === 'no-personal' ? 126 : undefined,
        choice: 0,
      } as never;
    }
    w.tick = 200;
    tickDiscipleStories(w);
    expect(w.discipleStories!.repercussions?.REV, kind).toBeUndefined();
  }
});

it('picks only the earliest resolved d1 art once, and refuses a committed record with a forged plan', () => {
  const w = boot(180);
  tickDiscipleStories(w);
  const done = (
    tech: (typeof arts)[number],
    resolved: number,
    choice: 0 | 1,
  ) => {
    w.discipleStories!.arts[`d1:${tech}`] = {
      discipleId: 'd1',
      technique: tech,
      finishedTick: resolved - 6,
      policy: '精修',
      status: 'done',
      personalTick: resolved - 3,
      resolvedTick: resolved,
      choice,
    };
  };
  done('金石开脉篇', 170, 0);
  done('闲云吐纳法', 160, 1);
  tickDiscipleStories(w);
  const rec = w.discipleStories!.repercussions!.REV!;
  expect(rec.source.sourceKey).toBe('d1:闲云吐纳法');
  expect(rec.source.choice).toBe(1);
  done('青木养元诀', 150, 0); // later record, earlier tick, must not replace the freeze
  tickDiscipleStories(w);
  expect(w.discipleStories!.repercussions!.REV!.source.sourceKey).toBe(
    'd1:闲云吐纳法',
  );
  w.tick = rec.dueTick;
  place(w, 'EV_REV_01');
  exactDelta(w, 1);
  const committed = w.discipleStories!.repercussions!.REV!;
  committed.plan = undefined;
  w.tick = committed.resolvedTick01! + 12;
  w.discipleStories!.lastLightTick = -10000;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending).toBeUndefined();
  committed.plan = 'question'; // does not match extended/outline
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending).toBeUndefined();
});

it('clamps needs at 0 and 100 and does not invent resources or relations', () => {
  const w = boot();
  inkToPage(w, 0);
  w.tick = w.discipleStories!.repercussions!.LST!.dueTick;
  place(w, 'EV_LST_01');
  const d4 = w.disciples.find((d) => d.id === 'd4')!;
  const d3 = w.disciples.find((d) => d.id === 'd3')!;
  d4.needs = { energy: 0, mood: 100, drive: 0 };
  d3.needs = { energy: 0, mood: 0, drive: 100 };
  exactDelta(w, 1);
});

it('hard blocks wait and release; active cultivation and ordinary events never block; death closes once', () => {
  const kinds = [
    'away',
    'breakthrough',
    'deathEvent',
    'followup',
    'ordinary',
    'tutee',
    'active',
  ] as const;
  for (const kind of kinds) {
    const w = boot();
    inkToPage(w, 0);
    w.tick = w.discipleStories!.repercussions!.LST!.dueTick;
    grantAllTechniques(w);
    if (kind === 'away')
      w.disciples.find((d) => d.id === 'd4')!.state.awayUntil = 400;
    if (kind === 'breakthrough' || kind === 'deathEvent' || kind === 'ordinary')
      w.events.push({
        id: `fx-${kind}`,
        definitionId: '',
        kind: kind === 'breakthrough' ? '突破' : '宗门',
        hint: kind === 'deathEvent' ? '坐化' : '日常',
        text: '日常',
        createdTick: w.tick,
        roles: { A: 'd4', B: 'd3' },
        options: ['继续'],
        defaultOption: 0,
        chain: false,
        choices: [],
        priority: 0,
      });
    if (kind === 'followup')
      w.cultivation!.followup = {
        discipleId: 'd4',
        name: '钱多多',
        policy: '精修',
        previousPolicy: '均衡',
        finishedTick: w.tick,
        resultText: '亲选',
      };
    if (kind === 'tutee')
      w.cultivation!.guest = { status: 'staying', needsTuteePick: true };
    if (kind === 'active') {
      w.resources.pill = 20;
      expect(startSeasonCultivation(w, 'd4', '温养')).toBeNull();
    }
    tickDiscipleStories(w);
    if (kind === 'ordinary' || kind === 'tutee' || kind === 'active') {
      expect(w.discipleStories!.pending?.definitionId).toBe('EV_LST_01');
      expect(storyBlockReason(w, ['d4', 'd3'])).toBeUndefined();
    } else {
      expect(w.discipleStories!.pending).toBeUndefined();
      w.events = w.events.filter((e) => e.id !== `fx-${kind}`);
      w.disciples.find((d) => d.id === 'd4')!.state.awayUntil = 0;
      w.cultivation!.followup = undefined;
      w.tick += 1;
      w.discipleStories!.lastLightTick = -10000;
      tickDiscipleStories(w);
      expect(w.discipleStories!.pending?.definitionId).toBe('EV_LST_01');
    }
  }
  const dead = boot();
  inkToPage(dead, 0);
  dead.tick = dead.discipleStories!.repercussions!.LST!.dueTick;
  place(dead, 'EV_LST_01');
  const needs = structuredClone(dead.disciples.map((d) => d.needs));
  dead.disciples = dead.disciples.filter((d) => d.id !== 'd4');
  tickDiscipleStories(dead);
  expect(dead.discipleStories!.repercussions!.LST!.status).toBe('closed');
  expect(dead.discipleStories!.pending).toBeUndefined();
  expect(dead.discipleStories!.lastOutcome).toBe(
    '人已离山，这段小事暂留纪事。',
  );
  expect(dead.disciples.map((d) => d.needs)).toEqual(
    needs.filter((_, i) => i !== 4),
  );
  const inkDead = boot();
  inkToPage(inkDead, 1);
  inkDead.disciples = inkDead.disciples.filter((d) => d.id !== 'd1');
  inkDead.tick = inkDead.discipleStories!.repercussions!.LST!.dueTick;
  tickDiscipleStories(inkDead);
  expect(inkDead.discipleStories!.repercussions!.LST!.status).toBe('offered');
  expect(inkDead.discipleStories!.pending?.definitionId).toBe('EV_LST_01');
});

it('snapshot/migrate preserves offered, live 01, committed, live 02, declined, done and closed records', () => {
  const stages: string[] = [];
  const w = boot();
  inkToPage(w, 0);
  stages.push('offered');
  expect(migrate(snapshot(w, 1)).world.discipleStories).toEqual(
    w.discipleStories,
  );
  w.tick = w.discipleStories!.repercussions!.LST!.dueTick;
  place(w, 'EV_LST_01');
  expect(migrate(snapshot(w, 1)).world.discipleStories).toEqual(
    w.discipleStories,
  );
  exactDelta(w, 1);
  stages.push('committed');
  w.tick = w.discipleStories!.repercussions!.LST!.resolvedTick01! + 12;
  place(w, 'EV_LST_02');
  expect(migrate(snapshot(w, 1)).world.discipleStories).toEqual(
    w.discipleStories,
  );
  exactDelta(w, 0);
  stages.push('done');
  const declined = boot();
  inkToPage(declined, 1);
  declined.tick = declined.discipleStories!.repercussions!.LST!.dueTick;
  place(declined, 'EV_LST_01');
  exactDelta(declined, 0);
  expect(migrate(snapshot(declined, 1)).world.discipleStories).toEqual(
    declined.discipleStories,
  );
  const closed = boot();
  inkToPage(closed, 0);
  closed.disciples = closed.disciples.filter((d) => d.id !== 'd3');
  tickDiscipleStories(closed);
  expect(closed.discipleStories!.repercussions!.LST!.status).toBe('closed');
  expect(migrate(snapshot(closed, 1)).world.discipleStories).toEqual(
    closed.discipleStories,
  );
  expect(stages).toEqual(['offered', 'committed', 'done']);
});

it('offline settles a visible 01 as decline, a visible 02 as the advertised default, and never swallows a hidden card or creates one', () => {
  const decline = boot();
  inkToPage(decline, 0);
  decline.tick = decline.discipleStories!.repercussions!.LST!.dueTick;
  place(decline, 'EV_LST_01');
  const summary = applyOffline(decline, 2, 123456);
  expect(decline.discipleStories!.repercussions!.LST!.status).toBe('declined');
  expect(summary.hints).toContain(
    '清单各留一份。两人没约下一回，也没欠下新差事。',
  );
  expect(decline.discipleStories!.pending).toBeUndefined();

  const keep = boot();
  inkToPage(keep, 0);
  keep.tick = keep.discipleStories!.repercussions!.LST!.dueTick;
  place(keep, 'EV_LST_01');
  exactDelta(keep, 1);
  keep.tick = keep.discipleStories!.repercussions!.LST!.resolvedTick01! + 12;
  place(keep, 'EV_LST_02');
  applyOffline(keep, 2, 123456);
  expect(keep.discipleStories!.repercussions!.LST!.status).toBe('done');
  expect(keep.discipleStories!.repercussions!.LST!.choice02).toBe(0);

  const hidden = boot();
  inkToPage(hidden, 0);
  hidden.tick = hidden.discipleStories!.repercussions!.LST!.dueTick;
  place(hidden, 'EV_LST_01');
  hidden.cultivation ??= {
    techniquesKnown: [],
    techniqueByDisciple: {},
    history: [],
    guest: { status: 'idle' },
  };
  hidden.cultivation.guestEvent = {
    id: 'g',
    definitionId: 'EV_GST_01',
    title: '客',
    hint: '客',
    text: '客',
    createdTick: hidden.tick,
    roles: {},
    options: [
      { label: 'a', default: true, effects: {}, result: 'a' },
      { label: 'b', default: false, effects: {}, result: 'b' },
    ],
  } as never;
  expect(storyCardVisible(hidden)).toBe(false);
  const hid = hidden.discipleStories!.pending!.id;
  applyOffline(hidden, 2, 123456);
  expect(hidden.discipleStories!.repercussions!.LST!.status).toBe('offered');
  expect(hidden.discipleStories!.pending?.id).toBe(hid);

  const none = boot();
  inkToPage(none, 0);
  applyOffline(none, 3, 123456);
  expect(none.discipleStories!.pending).toBeUndefined();
  expect(none.discipleStories!.repercussions!.LST!.status).toBe('offered');

  const follow = boot(120);
  finishArt(follow, '金石开脉篇', 0);
  follow.tick = follow.discipleStories!.repercussions!.REV!.dueTick;
  place(follow, 'EV_REV_01');
  grantAllTechniques(follow);
  follow.cultivation!.followup = {
    discipleId: 'd1',
    name: '沈墨',
    policy: '精修',
    previousPolicy: '均衡',
    finishedTick: follow.tick,
    resultText: '亲选未定',
  };
  applyOffline(follow, 2, 123456);
  expect(follow.cultivation!.followup).toBeTruthy();
  expect(follow.discipleStories!.repercussions!.REV!.status).toBe('offered');
});

it('does not observe or register repercussions offline, and missing save fields stay uninvented', () => {
  const w = boot();
  silencePrior(w);
  w.discipleStories!.estate!.chains.INK = {
    stage: 2,
    branches: { ink: 'copy', page: 'tell' },
    choices: [0, 0],
    lastResolved: 127,
  };
  applyOffline(w, 2, 123456);
  expect(w.discipleStories!.repercussions?.LST).toBeUndefined();
  const legacy = createWorld(42, data);
  advance(legacy, 90);
  expect(legacy.discipleStories).toBeUndefined();
  expect(hash(legacy)).toBe(baselines90[42]);
  const parsed = worldSchema.parse(
    JSON.parse(
      JSON.stringify({ ...legacy, tick: 100, discipleStories: undefined }),
    ),
  );
  expect(parsed.discipleStories).toBeUndefined();
});

it('hidden pending pauses its countdown behind a live guest that still appears on its old clock', () => {
  const w = boot();
  inkToPage(w, 0);
  w.tick = w.discipleStories!.repercussions!.LST!.dueTick;
  place(w, 'EV_LST_01');
  const created = w.discipleStories!.pending!.createdTick;
  // Restore a real guest opportunity; do not delay its generation.
  delete w.flags['done:EV_GST_01'];
  w.cultivation = w.cultivation ?? {
    techniquesKnown: [],
    techniqueByDisciple: {},
    history: [],
    guest: { status: 'idle' },
  };
  w.cultivation.guest = { status: 'idle' };
  tickGuestLine(w);
  expect(w.cultivation!.guestEvent?.createdTick).toBe(w.tick);
  expect(storyCardVisible(w)).toBe(false);
  for (let i = 0; i < 15; i++) {
    w.tick += 1;
    tickDiscipleStories(w);
  }
  expect(w.discipleStories!.pending!.hiddenSteps).toBe(15);
  expect(w.discipleStories!.pending!.createdTick).toBe(created);
  resolveGuestEvent(w, 'EV_GST_01', 1);
  expect(storyCardVisible(w)).toBe(true);
});

it('new unsettled repercussions never perturb old world or RNG under identical old operations', () => {
  const fingerprint = (w: World) => {
    const c = structuredClone(w) as World & { discipleStories?: unknown };
    delete c.discipleStories;
    c.logs = [];
    if (c.cultivation) delete c.cultivation.lastOutcome;
    return c;
  };
  for (const seed of [0, 7, 42]) {
    const held = createWorld(seed, data);
    const quiet = createWorld(seed, data);
    let seen = false;
    for (let t = 0; t < 180; t++) {
      for (const [w, control] of [
        [held, false],
        [quiet, true],
      ] as const) {
        step(w);
        flush(w);
        const s = w.discipleStories;
        if (!s) continue;
        if (
          s.pending &&
          /^EV_(LST|REV|WTN|LOG)_/.test(s.pending.definitionId)
        ) {
          if (control) {
            s.pending = undefined;
            if (s.repercussions?.LST) s.repercussions.LST.status = 'closed';
            if (s.repercussions?.REV) s.repercussions.REV.status = 'closed';
            if (s.repercussions?.WTN) s.repercussions.WTN.status = 'closed';
            if (s.repercussions?.LOG) s.repercussions.LOG.status = 'closed';
          } else {
            s.pending.createdTick = w.tick;
          }
          seen = true;
        } else if (s.pending && storyCardVisible(w)) {
          if (seen) s.pending.createdTick = w.tick;
          else resolveDiscipleStory(w, s.pending.id, 0);
        }
      }
      expect(fingerprint(held)).toEqual(fingerprint(quiet));
    }
    expect(seen).toBe(true);
  }
});

it('reports default-reject natural traces for seeds 0/7/42 and keeps first-90 / short-offline hashes', () => {
  const rows = [];
  for (const seed of [0, 7, 42]) {
    const early = createWorld(seed, data);
    advance(early, 90);
    expect(hash(early)).toBe(baselines90[seed]);
    const off = createWorld(seed, data);
    applyOffline(off, 2, 123456);
    expect(hash(off)).toBe(baselinesOff[seed]);
    const w = createWorld(seed, data);
    let appeared: number | undefined;
    let selectable: number | undefined;
    const ink02 = { tick: 0 as number | undefined };
    for (let i = 0; i < 180; i++) {
      step(w);
      flush(w);
      const page = w.discipleStories?.estate?.chains.INK;
      if (page?.stage === 2 && page.lastResolved && !ink02.tick)
        ink02.tick = page.lastResolved;
      const p = w.discipleStories?.pending;
      if (p && isRep(p.definitionId)) {
        appeared ??= p.createdTick;
        if (storyCardVisible(w)) selectable ??= w.tick;
      }
      if (p && storyCardVisible(w)) resolveDiscipleStory(w, p.id, 0);
    }
    const rec = w.discipleStories?.repercussions?.LST;
    rows.push({
      seed,
      ink02: ink02.tick,
      observed: rec?.observedTick,
      due: rec?.dueTick,
      appeared,
      selectable,
      status: rec?.status,
      result: rec?.lastOutcome,
      hash180: hash(w),
      pills: w.resources.pill,
    });
    expect(rec?.status).toBe('declined');
  }
  console.log('REPERCUSSION_DEFAULT_0_7_42', JSON.stringify(rows));
});

it('seed7 LST accept paths after tell/quiet reach step two without changing lifespan or B3', () => {
  const rows = [];
  for (const page of [0, 1] as const)
    for (const second of [0, 1] as const) {
      const w = createWorld(7, data);
      let appeared01: number | undefined;
      let appeared02: number | undefined;
      let block: string | undefined;
      const life = () =>
        w.disciples.find((d) => d.id === 'd5')!.remainingSeasons;
      const startLife = 6;
      expect(life()).toBe(startLife);
      for (let i = 0; i < 240; i++) {
        step(w);
        flush(w);
        const p = w.discipleStories?.pending;
        if (
          p?.definitionId === 'EV_LST_01' &&
          storyCardVisible(w) &&
          appeared01 === undefined
        ) {
          appeared01 = w.tick;
          resolveDiscipleStory(w, p.id, 1);
          continue;
        }
        if (
          p?.definitionId === 'EV_LST_02' &&
          storyCardVisible(w) &&
          appeared02 === undefined
        ) {
          appeared02 = w.tick;
          resolveDiscipleStory(w, p.id, second);
          continue;
        }
        if (p && storyCardVisible(w))
          resolveDiscipleStory(
            w,
            p.id,
            page === 0 && p.chain === 'INK' && p.definitionId === 'EV_INK_02'
              ? 0
              : page === 1 && p.definitionId === 'EV_INK_02'
                ? 1
                : 0,
          );
      }
      const rec = w.discipleStories?.repercussions?.LST;
      if (!appeared02)
        block = w.discipleStories?.lastBlockReason ?? rec?.status;
      expect(w.events.some((e) => e.definitionId === 'EV_B3')).toBe(false);
      rows.push({
        page: page === 0 ? 'tell' : 'quiet',
        second,
        appeared01,
        appeared02,
        gap: appeared01 && appeared02 ? appeared02 - appeared01 : undefined,
        status: rec?.status,
        plan: rec?.plan,
        result: rec?.lastOutcome,
        block,
        linLife: life(),
        hash240: hash(w),
      });
    }
  console.log('REPERCUSSION_SEED7_LST_ACCEPT', JSON.stringify(rows));
  expect(rows.filter((r) => r.appeared01).length).toBe(4);
});

it('natural paid cultivation then personal choice and old echo can open REV; fixtures are not used here', () => {
  const rows = [];
  for (const art of arts)
    for (const echo of [0, 1] as const)
      for (const second of [0, 1] as const) {
        const w = createWorld(7, data);
        let start = 0,
          finished = 0,
          selected = 0,
          echoTick = 0,
          appeared01 = 0,
          appeared02 = 0;
        for (let n = 0; n < 2000; n++) {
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
              if (!resolveFollowup(w, 'return')) selected = w.tick;
            } else resolveFollowup(w, 'return');
          }
          const p = w.discipleStories?.pending;
          if (p && storyCardVisible(w)) {
            if (p.artKey === `d1:${art}` && !echoTick) {
              echoTick = w.tick;
              resolveDiscipleStory(w, p.id, echo);
              continue;
            }
            if (p.definitionId === 'EV_REV_01' && !appeared01) {
              appeared01 = w.tick;
              resolveDiscipleStory(w, p.id, 1);
              continue;
            }
            if (p.definitionId === 'EV_REV_02' && !appeared02) {
              appeared02 = w.tick;
              resolveDiscipleStory(w, p.id, second);
              continue;
            }
            resolveDiscipleStory(w, p.id, 0);
          }
          if (appeared02 || n >= 1999) break;
        }
        const rec = w.discipleStories?.repercussions?.REV;
        rows.push({
          art,
          echo,
          second,
          start,
          finished,
          selected,
          echoTick,
          observed: rec?.observedTick,
          due: rec?.dueTick,
          appeared01: appeared01 || undefined,
          appeared02: appeared02 || undefined,
          status: rec?.status,
          plan: rec?.plan,
          result: rec?.lastOutcome,
          block: appeared02 ? undefined : w.discipleStories?.lastBlockReason,
        });
      }
  console.log('REPERCUSSION_NATURAL_REV', JSON.stringify(rows));
  expect(rows.every((r) => r.start > 90)).toBe(true);
});
