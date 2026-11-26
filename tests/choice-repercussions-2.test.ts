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
  type World,
} from '../src/sim/world';
import { applyOffline } from '../src/sim/offline';
import {
  grantAllTechniques,
  resolveFollowup,
  resolveGuestEvent,
  startSeasonCultivation,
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
const isNew = (id: string) => /^EV_(WTN|LOG)_/.test(id);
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
  if (s.repercussions?.LST) s.repercussions.LST.status = 'closed';
  if (s.repercussions?.REV) s.repercussions.REV.status = 'closed';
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

function rhyToAnswer(w: World, answer: 0 | 1) {
  silencePrior(w);
  w.discipleStories!.chains.RHY = {
    stage: 0,
    branches: {},
    choices: [],
    closed: false,
  };
  w.discipleStories!.lastLightTick = -10000;
  w.tick = 121;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending!.definitionId).toBe('EV_RHY_01');
  exactDelta(w, 0);
  w.tick = w.discipleStories!.chains.RHY.lastResolved! + 12;
  w.discipleStories!.lastLightTick = -10000;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending!.definitionId).toBe('EV_RHY_02');
  exactDelta(w, answer);
  tickDiscipleStories(w);
  const rec = w.discipleStories!.repercussions!.WTN!;
  expect(rec.status).toBe('offered');
  w.discipleStories!.chains.RHY.stage = 3;
  w.discipleStories!.chains.RHY.closed = true;
  expect(rec.source.answer).toBe(answer === 0 ? 'listen' : 'apart');
  expect(rec.source.choice).toBe(answer);
  expect(rec.dueTick).toBe(
    Math.max(
      161,
      rec.observedTick + C.discipleStories.repercussions.observeDelaySteps,
    ),
  );
  return rec;
}

function hrbToRepair(w: World, repair: 0 | 1) {
  silencePrior(w);
  w.discipleStories!.chains.HRB = {
    stage: 0,
    branches: {},
    choices: [],
    closed: false,
  };
  w.discipleStories!.lastLightTick = -10000;
  w.tick = 97;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending!.definitionId).toBe('EV_HRB_01');
  exactDelta(w, 0);
  w.tick = w.discipleStories!.chains.HRB.lastResolved! + 12;
  w.discipleStories!.lastLightTick = -10000;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending!.definitionId).toBe('EV_HRB_02');
  exactDelta(w, repair);
  tickDiscipleStories(w);
  const rec = w.discipleStories!.repercussions!.LOG!;
  expect(rec.status).toBe('offered');
  w.discipleStories!.chains.HRB.stage = 3;
  w.discipleStories!.chains.HRB.closed = true;
  expect(rec.source.repair).toBe(repair === 0 ? 'share' : 'alone');
  expect(rec.source.choice).toBe(repair);
  expect(rec.dueTick).toBe(
    Math.max(
      167,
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

const wtnBudget = {
  listen:
    '后续履约：白芷精力-3、苏小禾精力-2、白芷道心+4；换分工：白芷道心-2、苏小禾心境-2',
  apart:
    '后续履约：白芷精力-2、苏小禾精力-3、苏小禾道心+4；换分工：白芷精力-1、苏小禾道心-4、白芷心境+3',
};
const logBudget = {
  share:
    '后续履约：苏小禾精力-3、钱多多精力-2、苏小禾道心+4；中止：苏小禾道心-2、钱多多心境-2',
  alone:
    '后续履约：钱多多精力-3、苏小禾精力-2、钱多多道心+4；中止：苏小禾道心-2、钱多多心境-2',
};

for (const answer of [0, 1] as const) {
  for (const path of ['decline', 'keep', 'stop'] as const)
    it(`WTN answer=${answer === 0 ? 'listen' : 'apart'} path=${path}: texts, costs, atomic save and 12-step gap`, () => {
      const w = boot(121);
      const src = rhyToAnswer(w, answer);
      expect(w.discipleStories!.chains.RHY.branches.answer).toBe(
        src.source.answer,
      );
      const names = w.disciples.map((d) => d.name).join('');
      expect(names).toContain('白芷');
      expect(names).not.toContain('白芙');
      w.tick = src.dueTick;
      place(w, 'EV_WTN_01');
      const p01 = w.discipleStories!.pending!;
      expect(p01.hint).toBe('白芷还差一句口信');
      expect(p01.text).toBe(
        answer === 0
          ? '白芷记得要留下停顿，想等苏小禾把手里的话说完。'
          : '白芷想按自己的步子先开口。苏小禾还差一句没说完。',
      );
      expect(p01.options[0].label).toBe('这回不必专程开口');
      expect(p01.options[1].label).toContain(
        wtnBudget[answer === 0 ? 'listen' : 'apart'],
      );
      expect(JSON.stringify(p01)).not.toContain('白芙');
      const before = structuredClone(w.disciples.map((d) => d.needs));
      const rng = structuredClone(w.rng);
      if (path === 'decline') {
        exactDelta(w, 0);
        expect(w.discipleStories!.repercussions!.WTN!.status).toBe('declined');
        expect(w.discipleStories!.repercussions!.WTN!.lastOutcome).toBe(
          '口信先搁着。两人没约下一回，也没欠下新差事。',
        );
        expect(w.disciples.map((d) => d.needs)).toEqual(before);
        expect(w.rng).toEqual(rng);
        w.tick = src.dueTick + 12;
        w.discipleStories!.lastLightTick = -10000;
        tickDiscipleStories(w);
        expect(w.discipleStories!.pending?.definitionId).not.toBe('EV_WTN_02');
        return;
      }
      exactDelta(w, 1);
      const rec = w.discipleStories!.repercussions!.WTN!;
      expect(rec.status).toBe('committed');
      expect(rec.plan).toBe(answer === 0 ? 'wait' : 'speak');
      expect(rec.resolvedTick01).toBe(w.tick);
      w.tick = rec.resolvedTick01! + 11;
      tickDiscipleStories(w);
      expect(w.discipleStories!.pending).toBeUndefined();
      w.tick = rec.resolvedTick01! + 12;
      place(w, 'EV_WTN_02');
      expect(w.tick - rec.resolvedTick01!).toBe(12);
      const p02 = w.discipleStories!.pending!;
      expect(p02.text).toBe(
        rec.plan === 'wait'
          ? '口信还在。苏小禾抬起头，白芷仍站在原处等。'
          : '口信说了一半。白芷停住，苏小禾还没对上后一句。',
      );
      exactDelta(w, path === 'keep' ? 0 : 1);
      expect(w.discipleStories!.repercussions!.WTN!.status).toBe('done');
      expect(w.discipleStories!.chains.RHY.branches.answer).toBe(
        src.source.answer,
      );
    });
}

for (const repair of [0, 1] as const) {
  for (const path of ['decline', 'keep', 'stop'] as const)
    it(`LOG repair=${repair === 0 ? 'share' : 'alone'} path=${path}: texts, costs, atomic save and 12-step gap`, () => {
      const w = boot();
      const src = hrbToRepair(w, repair);
      expect(w.discipleStories!.chains.HRB.branches.repair).toBe(
        src.source.repair,
      );
      w.tick = src.dueTick;
      place(w, 'EV_LOG_01');
      const p01 = w.discipleStories!.pending!;
      expect(p01.hint).toBe('交班条还空着一行');
      expect(p01.text).toBe(
        repair === 0
          ? '苏小禾想起两人分开做事的办法，想把今日份例也分成两行。'
          : '苏小禾想起多多独自收尾，把交班条推过去，自己先不写。',
      );
      expect(p01.options[0].label).toBe('这回不必专写这一行');
      expect(p01.options[1].label).toContain(
        logBudget[repair === 0 ? 'share' : 'alone'],
      );
      const before = structuredClone(w.disciples.map((d) => d.needs));
      if (path === 'decline') {
        exactDelta(w, 0);
        expect(w.discipleStories!.repercussions!.LOG!.status).toBe('declined');
        expect(w.discipleStories!.repercussions!.LOG!.lastOutcome).toBe(
          '交班条仍空着一行。两人没约下一回，也没欠下新差事。',
        );
        expect(w.disciples.map((d) => d.needs)).toEqual(before);
        w.tick = src.dueTick + 12;
        w.discipleStories!.lastLightTick = -10000;
        tickDiscipleStories(w);
        expect(w.discipleStories!.pending?.definitionId).not.toBe('EV_LOG_02');
        return;
      }
      exactDelta(w, 1);
      const rec = w.discipleStories!.repercussions!.LOG!;
      expect(rec.status).toBe('committed');
      expect(rec.plan).toBe(repair === 0 ? 'split' : 'solo');
      w.tick = rec.resolvedTick01! + 11;
      tickDiscipleStories(w);
      expect(w.discipleStories!.pending).toBeUndefined();
      w.tick = rec.resolvedTick01! + 12;
      place(w, 'EV_LOG_02');
      exactDelta(w, path === 'keep' ? 0 : 1);
      expect(w.discipleStories!.repercussions!.LOG!.status).toBe('done');
      expect(w.discipleStories!.chains.HRB.branches.repair).toBe(
        src.source.repair,
      );
    });
}

it('LOG is independent of LST: missing, declined or done LST still allows LOG, and LOG does not cancel LST', () => {
  const missing = boot();
  expect(missing.discipleStories!.repercussions?.LST).toBeUndefined();
  hrbToRepair(missing, 0);
  expect(missing.discipleStories!.repercussions!.LOG!.status).toBe('offered');

  const declined = boot();
  silencePrior(declined);
  declined.discipleStories!.repercussions = {
    LST: {
      status: 'declined',
      observedTick: 128,
      dueTick: 145,
      source: { page: 'tell', choice: 0, stage: 2, lastResolved: 127 },
      choice01: 0,
      resolvedTick01: 163,
    },
  };
  hrbToRepair(declined, 1);
  expect(declined.discipleStories!.repercussions!.LST!.status).toBe('declined');
  expect(declined.discipleStories!.repercussions!.LOG!.status).toBe('offered');

  const done = boot();
  silencePrior(done);
  done.discipleStories!.repercussions = {
    LST: {
      status: 'done',
      observedTick: 128,
      dueTick: 145,
      source: { page: 'quiet', choice: 1, stage: 2, lastResolved: 127 },
      choice01: 1,
      resolvedTick01: 163,
      plan: 'written',
      choice02: 0,
      resolvedTick02: 175,
    },
  };
  hrbToRepair(done, 0);
  expect(done.discipleStories!.repercussions!.LST!.status).toBe('done');
  const rec = done.discipleStories!.repercussions!.LOG!;
  done.tick = rec.dueTick;
  place(done, 'EV_LOG_01');
  exactDelta(done, 1);
  expect(done.discipleStories!.repercussions!.LST!.status).toBe('done');
  expect(done.discipleStories!.repercussions!.LOG!.status).toBe('committed');
});

it('illegal RHY/HRB states and unrelated credentials never release WTN or LOG', () => {
  const deny = (
    kind: string,
    patch: (w: World) => void,
    id: 'WTN' | 'LOG' = 'WTN',
  ) => {
    const w = boot(id === 'WTN' ? 161 : 167);
    patch(w);
    tickDiscipleStories(w);
    expect(w.discipleStories!.repercussions?.[id], kind).toBeUndefined();
  };
  deny('rhy-stage1', (w) => {
    w.discipleStories!.chains.RHY = {
      stage: 1,
      branches: { pace: 'slow' },
      choices: [0],
      lastResolved: 121,
      closed: false,
    };
  });
  deny('rhy-closed-no-02', (w) => {
    w.discipleStories!.chains.RHY = {
      stage: 1,
      branches: { pace: 'slow' },
      choices: [0],
      lastResolved: 121,
      closed: true,
    };
  });
  deny('rhy-missing-lastResolved', (w) => {
    w.discipleStories!.chains.RHY = {
      stage: 2,
      branches: { pace: 'slow', answer: 'listen' },
      choices: [0, 0],
      closed: false,
    };
  });
  deny('rhy-mismatch', (w) => {
    w.discipleStories!.chains.RHY = {
      stage: 2,
      branches: { pace: 'slow', answer: 'listen' },
      choices: [0, 1],
      lastResolved: 133,
      closed: false,
    };
  });
  deny(
    'hrb-stage1',
    (w) => {
      w.discipleStories!.chains.HRB = {
        stage: 1,
        branches: { route: 'care' },
        choices: [0],
        lastResolved: 97,
        closed: false,
      };
    },
    'LOG',
  );
  deny(
    'hrb-mismatch',
    (w) => {
      w.discipleStories!.chains.HRB = {
        stage: 2,
        branches: { route: 'care', repair: 'share' },
        choices: [0, 1],
        lastResolved: 109,
        closed: false,
      };
    },
    'LOG',
  );

  const ink = boot(200);
  ink.discipleStories!.estate!.chains.INK = {
    stage: 3,
    branches: { ink: 'copy', page: 'tell', final: '0' },
    choices: [0, 0, 0],
    lastResolved: 140,
    closed: true,
  };
  tickDiscipleStories(ink);
  expect(ink.discipleStories!.repercussions?.WTN).toBeUndefined();
  expect(ink.discipleStories!.repercussions?.LOG).toBeUndefined();

  const arts = boot(200);
  arts.discipleStories!.arts['d1:金石开脉篇'] = {
    discipleId: 'd1',
    technique: '金石开脉篇',
    finishedTick: 122,
    policy: '精修',
    status: 'done',
    personalTick: 122,
    resolvedTick: 128,
    choice: 0,
  };
  tickDiscipleStories(arts);
  expect(arts.discipleStories!.repercussions?.WTN).toBeUndefined();
  expect(arts.discipleStories!.repercussions?.LOG).toBeUndefined();

  const thd = boot(200);
  thd.discipleStories!.estate!.chains.THD = {
    stage: 3,
    branches: { fix: 'steady', hands: 'together', final: '0' },
    choices: [0, 0, 0],
    lastResolved: 150,
    closed: true,
  };
  tickDiscipleStories(thd);
  expect(thd.discipleStories!.repercussions?.WTN).toBeUndefined();
  expect(thd.discipleStories!.repercussions?.LOG).toBeUndefined();

  const echo = boot(200);
  echo.discipleStories!.estate!.buildingTicks.B_DORM = 100;
  echo.discipleStories!.estate!.echoes = {};
  tickDiscipleStories(echo);
  expect(echo.discipleStories!.repercussions?.WTN).toBeUndefined();
  expect(echo.discipleStories!.repercussions?.LOG).toBeUndefined();

  const guest = boot(200);
  guest.cultivation ??= {
    techniquesKnown: [],
    techniqueByDisciple: {},
    history: [],
    guest: { status: 'idle' },
  };
  guest.cultivation.guest = {
    status: 'staying',
    tutoredId: 'd0',
    checkInTick: 100,
  };
  tickDiscipleStories(guest);
  expect(guest.discipleStories!.repercussions?.WTN).toBeUndefined();
  expect(guest.discipleStories!.repercussions?.LOG).toBeUndefined();
});

it('forged or missing plan does not place 02; needs clamp at 0 and 100', () => {
  const w = boot(121);
  rhyToAnswer(w, 1);
  w.tick = w.discipleStories!.repercussions!.WTN!.dueTick;
  place(w, 'EV_WTN_01');
  exactDelta(w, 1);
  const committed = w.discipleStories!.repercussions!.WTN!;
  committed.plan = undefined;
  w.tick = committed.resolvedTick01! + 12;
  w.discipleStories!.lastLightTick = -10000;
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending).toBeUndefined();
  committed.plan = 'wait';
  tickDiscipleStories(w);
  expect(w.discipleStories!.pending).toBeUndefined();
  committed.plan = 'speak';
  place(w, 'EV_WTN_02');

  const clamp = boot();
  hrbToRepair(clamp, 0);
  clamp.tick = clamp.discipleStories!.repercussions!.LOG!.dueTick;
  place(clamp, 'EV_LOG_01');
  for (const d of clamp.disciples)
    if (d.id === 'd3' || d.id === 'd4')
      d.needs = { energy: 0, mood: 100, drive: 0 };
  exactDelta(clamp, 1);
});

it('陆青崖 leaving does not close a legal WTN; actor death closes once without refund', () => {
  const w = boot(121);
  rhyToAnswer(w, 0);
  w.disciples = w.disciples.filter((d) => d.id !== 'd0');
  w.tick = w.discipleStories!.repercussions!.WTN!.dueTick;
  place(w, 'EV_WTN_01');
  expect(w.discipleStories!.repercussions!.WTN!.status).toBe('offered');

  const dead = boot(121);
  rhyToAnswer(dead, 0);
  dead.tick = dead.discipleStories!.repercussions!.WTN!.dueTick;
  place(dead, 'EV_WTN_01');
  exactDelta(dead, 1);
  const needs = structuredClone(
    dead.disciples.map((d) => ({ id: d.id, needs: d.needs })),
  );
  dead.disciples = dead.disciples.filter((d) => d.id !== 'd2');
  tickDiscipleStories(dead);
  expect(dead.discipleStories!.repercussions!.WTN!.status).toBe('closed');
  expect(dead.discipleStories!.pending).toBeUndefined();
  expect(dead.discipleStories!.lastOutcome).toBe(
    '人已离山，这段小事暂留纪事。',
  );
  expect(dead.disciples.map((d) => ({ id: d.id, needs: d.needs }))).toEqual(
    needs.filter((d) => d.id !== 'd2'),
  );
});

it('hard blocks wait and release; active cultivation and ordinary events never block', () => {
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
    const w = boot(121);
    rhyToAnswer(w, 0);
    w.tick = w.discipleStories!.repercussions!.WTN!.dueTick;
    grantAllTechniques(w);
    if (kind === 'away')
      w.disciples.find((d) => d.id === 'd2')!.state.awayUntil = 400;
    if (kind === 'breakthrough' || kind === 'deathEvent' || kind === 'ordinary')
      w.events.push({
        id: `fx-${kind}`,
        definitionId: '',
        kind: kind === 'breakthrough' ? '突破' : '宗门',
        hint: kind === 'deathEvent' ? '坐化' : '日常',
        text: '日常',
        createdTick: w.tick,
        roles: { A: 'd2', B: 'd3' },
        options: ['继续'],
        defaultOption: 0,
        chain: false,
        choices: [],
        priority: 0,
      });
    if (kind === 'followup')
      w.cultivation!.followup = {
        discipleId: 'd2',
        name: '白芷',
        policy: '精修',
        previousPolicy: '均衡',
        finishedTick: w.tick,
        resultText: '亲选',
      };
    if (kind === 'tutee')
      w.cultivation!.guest = { status: 'staying', needsTuteePick: true };
    if (kind === 'active') {
      w.resources.pill = 20;
      expect(startSeasonCultivation(w, 'd2', '温养')).toBeNull();
    }
    tickDiscipleStories(w);
    if (kind === 'ordinary' || kind === 'tutee' || kind === 'active') {
      expect(w.discipleStories!.pending?.definitionId).toBe('EV_WTN_01');
      expect(storyBlockReason(w, ['d2', 'd3'])).toBeUndefined();
    } else {
      expect(w.discipleStories!.pending).toBeUndefined();
      w.events = w.events.filter((e) => e.id !== `fx-${kind}`);
      w.disciples.find((d) => d.id === 'd2')!.state.awayUntil = 0;
      w.cultivation!.followup = undefined;
      w.tick += 1;
      w.discipleStories!.lastLightTick = -10000;
      tickDiscipleStories(w);
      expect(w.discipleStories!.pending?.definitionId).toBe('EV_WTN_01');
    }
  }
});

it('snapshot/migrate preserves offered, live 01, committed, live 02, declined, done and closed records; missing fields stay uninvented', () => {
  const w = boot(121);
  rhyToAnswer(w, 0);
  expect(migrate(snapshot(w, 1)).world.discipleStories).toEqual(
    w.discipleStories,
  );
  w.tick = w.discipleStories!.repercussions!.WTN!.dueTick;
  place(w, 'EV_WTN_01');
  expect(migrate(snapshot(w, 1)).world.discipleStories).toEqual(
    w.discipleStories,
  );
  exactDelta(w, 1);
  w.tick = w.discipleStories!.repercussions!.WTN!.resolvedTick01! + 12;
  place(w, 'EV_WTN_02');
  expect(migrate(snapshot(w, 1)).world.discipleStories).toEqual(
    w.discipleStories,
  );
  exactDelta(w, 0);
  const declined = boot();
  hrbToRepair(declined, 1);
  declined.tick = declined.discipleStories!.repercussions!.LOG!.dueTick;
  place(declined, 'EV_LOG_01');
  exactDelta(declined, 0);
  expect(migrate(snapshot(declined, 1)).world.discipleStories).toEqual(
    declined.discipleStories,
  );
  const closed = boot(121);
  rhyToAnswer(closed, 0);
  closed.disciples = closed.disciples.filter((d) => d.id !== 'd3');
  tickDiscipleStories(closed);
  expect(closed.discipleStories!.repercussions!.WTN!.status).toBe('closed');
  expect(migrate(snapshot(closed, 1)).world.discipleStories).toEqual(
    closed.discipleStories,
  );
  const pre = createWorld(7, data);
  pre.tick = 80;
  tickDiscipleStories(pre);
  expect(pre.discipleStories).toBeUndefined();
  const early = migrate(snapshot(pre, 1)).world;
  expect(early.discipleStories?.repercussions?.WTN).toBeUndefined();
  expect(early.discipleStories?.repercussions?.LOG).toBeUndefined();
  const bare = boot(200);
  const shot = snapshot(bare, 1) as { world: World };
  if (shot.world.discipleStories)
    delete shot.world.discipleStories.repercussions;
  const restored = migrate(shot).world;
  expect(restored.discipleStories?.repercussions?.WTN).toBeUndefined();
  expect(restored.discipleStories?.repercussions?.LOG).toBeUndefined();
});

it('offline settles a visible 01 as decline, a visible 02 as the advertised default, and never swallows a hidden card or observes a new one', () => {
  const decline = boot(121);
  rhyToAnswer(decline, 0);
  decline.tick = decline.discipleStories!.repercussions!.WTN!.dueTick;
  place(decline, 'EV_WTN_01');
  const summary = applyOffline(decline, 2, 123456);
  expect(decline.discipleStories!.repercussions!.WTN!.status).toBe('declined');
  expect(summary.hints).toContain(
    '口信先搁着。两人没约下一回，也没欠下新差事。',
  );
  expect(decline.discipleStories!.pending).toBeUndefined();

  const keep = boot();
  hrbToRepair(keep, 0);
  keep.tick = keep.discipleStories!.repercussions!.LOG!.dueTick;
  place(keep, 'EV_LOG_01');
  exactDelta(keep, 1);
  keep.tick = keep.discipleStories!.repercussions!.LOG!.resolvedTick01! + 12;
  place(keep, 'EV_LOG_02');
  applyOffline(keep, 2, 123456);
  expect(keep.discipleStories!.repercussions!.LOG!.status).toBe('done');
  expect(keep.discipleStories!.repercussions!.LOG!.choice02).toBe(0);

  const hidden = boot(121);
  rhyToAnswer(hidden, 0);
  hidden.tick = hidden.discipleStories!.repercussions!.WTN!.dueTick;
  place(hidden, 'EV_WTN_01');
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
  expect(hidden.discipleStories!.repercussions!.WTN!.status).toBe('offered');
  expect(hidden.discipleStories!.pending?.id).toBe(hid);

  const none = boot(121);
  rhyToAnswer(none, 0);
  applyOffline(none, 3, 123456);
  expect(none.discipleStories!.pending).toBeUndefined();
  expect(none.discipleStories!.repercussions!.WTN!.status).toBe('offered');

  const observ = boot(150);
  silencePrior(observ);
  observ.discipleStories!.chains.RHY = {
    stage: 2,
    branches: { pace: 'slow', answer: 'listen' },
    choices: [0, 0],
    lastResolved: 133,
    closed: false,
  };
  applyOffline(observ, 3, 123456);
  expect(observ.discipleStories!.repercussions?.WTN).toBeUndefined();
});

it('tick 90 writes no new fields; 22-card prefix, 26 cards, 白芷 and limits hold', () => {
  const early = createWorld(7, data);
  advance(early, 90);
  expect(early.discipleStories).toBeUndefined();
  expect(hash(early)).toBe(baselines90[7]);
  const source = readFileSync('data/disciple-stories.json', 'utf8');
  const [head] = source.split(',\n  {\n    "id": "EV_WTN_01"');
  expect(hash(head + '\n]\n')).toBe(
    '204ad6f76ea8ec13769f252732d188703f863518e0e51df114b17c874721a909',
  );
  expect(cards).toHaveLength(26);
  expect(source).toContain('白芷');
  expect(source).not.toContain('白芙');
  for (const c of cards) {
    expect(c.hint.replaceAll('{A}', '林守拙').length).toBeLessThanOrEqual(16);
    for (const text of [
      c.text,
      ...Object.values(c.branches ?? {}).map((b) => b.text),
    ])
      expect(text.replaceAll('{A}', '林守拙').length).toBeLessThanOrEqual(40);
    expect(c.options.filter((o) => o.default).length).toBe(1);
  }
});

it('new unsettled WTN/LOG never perturb old world or RNG under identical old operations', () => {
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
        if (s.pending && isNew(s.pending.definitionId)) {
          if (control) {
            s.pending = undefined;
            if (s.repercussions?.WTN) s.repercussions.WTN.status = 'closed';
            if (s.repercussions?.LOG) s.repercussions.LOG.status = 'closed';
          } else s.pending.createdTick = w.tick;
          seen = true;
        } else if (s.pending && storyCardVisible(w)) {
          if (seen) s.pending.createdTick = w.tick;
          else resolveDiscipleStory(w, s.pending.id, 0);
        }
      }
      expect(fingerprint(held)).toEqual(fingerprint(quiet));
    }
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
    const first: Record<string, { appeared?: number; selectable?: number }> =
      {};
    let rhy02: number | undefined;
    let hrb02: number | undefined;
    for (let i = 0; i < 180; i++) {
      step(w);
      flush(w);
      const rhy = w.discipleStories?.chains.RHY;
      if (rhy?.stage === 2 && rhy.lastResolved && !rhy02)
        rhy02 = rhy.lastResolved;
      const hrb = w.discipleStories?.chains.HRB;
      if (hrb?.stage === 2 && hrb.lastResolved && !hrb02)
        hrb02 = hrb.lastResolved;
      const p = w.discipleStories?.pending;
      if (p && isNew(p.definitionId)) {
        const row = (first[p.definitionId] ??= {});
        row.appeared ??= p.createdTick;
        if (storyCardVisible(w)) row.selectable ??= w.tick;
      }
      if (p && storyCardVisible(w)) resolveDiscipleStory(w, p.id, 0);
    }
    const wtn = w.discipleStories?.repercussions?.WTN;
    const log = w.discipleStories?.repercussions?.LOG;
    rows.push({
      seed,
      rhy02,
      hrb02,
      wtnObserved: wtn?.observedTick,
      wtnDue: wtn?.dueTick,
      wtnAppeared: first.EV_WTN_01?.appeared,
      wtnSelectable: first.EV_WTN_01?.selectable,
      wtnStatus: wtn?.status,
      wtnResult: wtn?.lastOutcome,
      logObserved: log?.observedTick,
      logDue: log?.dueTick,
      logAppeared: first.EV_LOG_01?.appeared,
      logSelectable: first.EV_LOG_01?.selectable,
      logStatus: log?.status,
      logResult: log?.lastOutcome,
      hash180: hash(w),
      pills: w.resources.pill,
    });
  }
  console.log('REPERCUSSION2_DEFAULT_0_7_42', JSON.stringify(rows));
});

it('seed7 WTN/LOG accept paths reach step two without changing lifespan or B3', () => {
  const rows = [];
  const lifeOf = (w: World) =>
    w.disciples.find((d) => d.id === 'd5')!.remainingSeasons;
  for (const kind of ['WTN', 'LOG'] as const)
    for (const branch of [0, 1] as const)
      for (const second of [0, 1] as const) {
        const w = createWorld(7, data);
        const startLife = lifeOf(w);
        let appeared01: number | undefined;
        let appeared02: number | undefined;
        const id01 = kind === 'WTN' ? 'EV_WTN_01' : 'EV_LOG_01';
        const id02 = kind === 'WTN' ? 'EV_WTN_02' : 'EV_LOG_02';
        const sourceId = kind === 'WTN' ? 'EV_RHY_02' : 'EV_HRB_02';
        for (let i = 0; i < 240; i++) {
          step(w);
          flush(w);
          const p = w.discipleStories?.pending;
          if (p?.definitionId === id01 && storyCardVisible(w) && !appeared01) {
            appeared01 = w.tick;
            resolveDiscipleStory(w, p.id, 1);
            continue;
          }
          if (p?.definitionId === id02 && storyCardVisible(w) && !appeared02) {
            appeared02 = w.tick;
            resolveDiscipleStory(w, p.id, second);
            continue;
          }
          if (p && storyCardVisible(w))
            resolveDiscipleStory(
              w,
              p.id,
              p.definitionId === sourceId ? branch : 0,
            );
        }
        const rec =
          kind === 'WTN'
            ? w.discipleStories?.repercussions?.WTN
            : w.discipleStories?.repercussions?.LOG;
        rows.push({
          kind,
          branch:
            kind === 'WTN'
              ? branch
                ? 'apart'
                : 'listen'
              : branch
                ? 'alone'
                : 'share',
          second,
          appeared01,
          appeared02,
          gap: appeared01 && appeared02 ? appeared02 - appeared01 : undefined,
          status: rec?.status,
          plan: rec?.plan,
          result: rec?.lastOutcome,
          block: appeared02 ? undefined : w.discipleStories?.lastBlockReason,
          linLife: lifeOf(w),
          startLife,
          b3: w.events.some((e) => e.definitionId === 'EV_B3'),
        });
        expect(lifeOf(w)).toBe(rows.at(-1)!.linLife);
        expect(w.events.some((e) => e.definitionId === 'EV_B3')).toBe(false);
      }
  console.log('REPERCUSSION2_SEED7_ACCEPT', JSON.stringify(rows));
});
