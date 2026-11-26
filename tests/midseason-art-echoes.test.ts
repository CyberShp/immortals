import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { applyOffline } from '../src/sim/offline';
import { loadData } from '../src/sim/data';
import { CONFIG as C } from '../src/sim/config';
import {
  advance,
  createWorld,
  defaultOption,
  resolveEvent,
  step,
  type World,
} from '../src/sim/world';
import { resolveDiscipleStory } from '../src/sim/disciple-stories';
import {
  cultivationStateSchema,
  followupChronicle,
  midSeasonChronicle,
  resolveFollowup,
  resolveGuestEvent,
  resolveMidSeasonEcho,
  spendablePills,
  startSeasonCultivation,
  tickSeasonCultivation,
  type MidSeasonEchoId,
  type TechniqueId,
} from '../src/sim/cultivation';
import {
  cultivationEntryLabel,
  cultivationPanelLines,
  defaultStartPolicy,
} from '../src/display/cultivation';

const data = loadData();
const PRE_SPLIT = {
  0: {
    a90: '81fac909d85341183935ee743e8f129ed5fb1f6978683a9dc067599524388e78',
    off: '65c00d02520a41d3555eeffe1b9a01d8209a973e49b071474b52fafcd7779e67',
  },
  7: {
    a90: '0ad022e377dfb7bc9e3f9c2d0107038a710e4dc9ed4cc8ed3653fa66697096dc',
    off: 'd0e3f8929df07bc02ab95cde22e9957785a025cbe3f2cd0e6722e293a16d95c1',
  },
  42: {
    a90: '53faf2e8f8f0cd4842f30d01ab21fa91afc2caa7ca0c40d7aa21774f63377ee7',
    off: '15bf8e4af8ba55a5c5ebfc2f811a3c41cf4eb9c43f006934a1922737a37650df',
  },
} as const;
const LAST_DEFAULT_180: Record<number, { hash: string; pills: number }> = {
  0: {
    hash: '545310ca42d8b16079855ff372bab55094c2fed8f7511f20587eca8515614383',
    pills: 7,
  },
  7: {
    hash: 'f8d67054c3e286967fb890c18dfde040f386cd1f9264029cf49e9914f0459c35',
    pills: 9,
  },
  42: {
    hash: '46af1ec0a75ede94acd20120b16b26755b5a597656f23c211facd844c24c2b42',
    pills: 7,
  },
};
const MISSING_DOOR_LABEL = '正在培养苏小禾 · 本季剩余 30 步';
const BANNED = [
  '白芙',
  '白芝',
  '白苄',
  '白苞',
  '白苎',
  '白莞',
  '白芯',
  '白芻',
  '白茣',
  '白芿',
  '白苧',
  '白苌',
  '白芜',
  '白范',
  '药圍余韵',
];
const TECHNIQUES: TechniqueId[] = ['金石开脉篇', '青木养元诀', '闲云吐纳法'];

function hashWorld(w: World) {
  return createHash('sha256').update(JSON.stringify(w)).digest('hex');
}

function midKeys(w: World) {
  const found: string[] = [];
  if (w.cultivation?.kettleEchoTick !== undefined) found.push('kettleEchoTick');
  if (w.cultivation?.routeEchoTick !== undefined) found.push('routeEchoTick');
  if (w.cultivation?.inkEchoTick !== undefined) found.push('inkEchoTick');
  if (w.cultivation?.paceEchoTick !== undefined) found.push('paceEchoTick');
  if (w.cultivation?.gardenEchoTick !== undefined) found.push('gardenEchoTick');
  if (w.cultivation?.meditEchoTick !== undefined) found.push('meditEchoTick');
  if (w.cultivation?.artEchoTick !== undefined) found.push('artEchoTick');
  return found;
}

function flush(w: World) {
  for (const e of [...w.events]) {
    const o = defaultOption(w, e);
    if (o >= 0) resolveEvent(w, e.id, o);
  }
}

function go(w: World, steps: number) {
  for (let i = 0; i < steps; i++) {
    step(w);
    flush(w);
  }
}

function unlock(w: World) {
  go(w, (C.cultivation.unlockRound - 1) * C.stepsPerRound + 1);
}

function defaultTick(w: World) {
  step(w);
  flush(w);
  const ev = w.cultivation?.guestEvent;
  if (ev) resolveGuestEvent(w, ev.definitionId, 0);
  const story = w.discipleStories?.pending;
  if (story) resolveDiscipleStory(w, story.id, 0);
}

function playDefault(w: World, until: number) {
  while (w.tick < until) defaultTick(w);
}

function finishCurrentSeason(w: World) {
  const active = w.cultivation?.active;
  expect(active).toBeTruthy();
  w.tick = active!.endTick;
  tickSeasonCultivation(w);
  expect(w.cultivation?.followup).toBeTruthy();
}

function topUpIfNeeded(w: World) {
  const cost = C.cultivation.policies.温养.pill;
  const spendable = spendablePills(w);
  if (spendable < cost) {
    w.resources.pill = Math.max(w.resources.pill, 20);
    return `再修前 spendablePills=${spendable}，已补丹`;
  }
  return undefined;
}

function openSu(seed = 0) {
  const w = createWorld(seed, data);
  unlock(w);
  w.resources.pill = Math.max(w.resources.pill, 20);
  expect(startSeasonCultivation(w, 'd3', '温养')).toBeNull();
  return w;
}

function plantArt(
  w: World,
  opts: {
    discipleId?: string;
    technique?: TechniqueId;
    choice?: 0 | 1;
    finishedTick?: number;
    personalTick?: number;
    resolvedTick?: number;
    status?: 'waitingPersonal' | 'eligible' | 'pending' | 'done' | 'closed';
  } = {},
) {
  const stories = w.discipleStories;
  if (!stories) throw new Error('stories missing');
  const discipleId = opts.discipleId ?? 'd3';
  const technique = opts.technique ?? '青木养元诀';
  const key = `${discipleId}:${technique}`;
  stories.arts[key] = {
    discipleId,
    technique,
    finishedTick: opts.finishedTick ?? 80,
    policy: '温养',
    status: opts.status ?? 'done',
    personalTick: opts.personalTick ?? 80,
    resolvedTick: opts.resolvedTick ?? 80,
    choice: opts.choice ?? 0,
  };
  return stories.arts[key];
}

function plantRoute(w: World, route: 'care' | 'shortcut' = 'care', lastResolved = 80) {
  const chain = w.discipleStories?.chains.HRB;
  if (!chain) throw new Error('HRB missing');
  chain.stage = Math.max(chain.stage, 1);
  chain.branches = { ...chain.branches, route };
  const choice = route === 'care' ? 0 : 1;
  if (!chain.choices.length) chain.choices = [choice];
  else chain.choices[0] = choice;
  chain.lastResolved = lastResolved;
}

function plantKettle(w: World, choice: 0 | 1 = 0, resolvedTick = 80) {
  const stories = w.discipleStories;
  if (!stories) throw new Error('stories missing');
  stories.estate ??= {
    chains: {
      INK: { stage: 0, branches: {}, choices: [] },
      THD: { stage: 0, branches: {}, choices: [] },
    },
    buildingTicks: {},
    echoes: {},
  };
  stories.estate.echoes['EV_ECH_DM_01'] = {
    choice,
    resolvedTick,
    discipleId: 'd0',
  };
}

function inspectSources() {
  const files = [
    'src/sim/cultivation.ts',
    'src/display/cultivation.ts',
    'src/app/main.ts',
  ];
  const hits: string[] = [];
  for (const rel of files) {
    const text = readFileSync(rel, 'utf8');
    for (const bad of BANNED) {
      if (text.includes(bad)) hits.push(`${rel}:${bad}`);
    }
    if (text.includes('静养')) hits.push(`${rel}:静养`);
  }
  const tests = readFileSync('tests/midseason-art-echoes.test.ts', 'utf8');
  if (!tests.includes('白芷')) hits.push('tests:missing-白芷');
  if (!tests.includes('功法余响')) hits.push('tests:missing-功法余响');
  return hits;
}

describe('midseason art echoes', () => {
  it('does not show art without a legal done record of the current mentee', () => {
    const w = openSu();
    expect(midSeasonChronicle(w)).toBeNull();
    plantArt(w, { status: 'eligible' });
    expect(midSeasonChronicle(w)).toBeNull();
    plantArt(w, { status: 'done', choice: 2 as 0 });
    expect(midSeasonChronicle(w)).toBeNull();
    plantArt(w, { status: 'done', resolvedTick: -1 });
    expect(midSeasonChronicle(w)).toBeNull();
    plantArt(w, { status: 'done', finishedTick: 90, personalTick: 80, resolvedTick: 80 });
    expect(midSeasonChronicle(w)).toBeNull();
    plantArt(w, { status: 'done', resolvedTick: w.tick + 1 });
    expect(midSeasonChronicle(w)).toBeNull();
    w.cultivation!.lastOutcome = '一盏温水';
    expect(midSeasonChronicle(w)).toBeNull();
    expect(midKeys(w)).toEqual([]);
  });

  it('ignores 沈墨 records and records that belong to someone else, including 白芷 cultivating beside 苏小禾’s art', () => {
    const shen = createWorld(0, data);
    unlock(shen);
    shen.resources.pill = 20;
    expect(startSeasonCultivation(shen, 'd1', '温养')).toBeNull();
    plantArt(shen, { discipleId: 'd1', technique: '青木养元诀' });
    expect(midSeasonChronicle(shen)).toBeNull();

    const bai = createWorld(0, data);
    unlock(bai);
    bai.resources.pill = 20;
    expect(startSeasonCultivation(bai, 'd2', '温养')).toBeNull();
    expect(bai.disciples.find((d) => d.id === 'd2')?.name).toBe('白芷');
    plantArt(bai, { discipleId: 'd3' });
    expect(midSeasonChronicle(bai)).toBeNull();
    plantArt(bai, { discipleId: 'd2' });
    const view = midSeasonChronicle(bai);
    expect(view?.kind).toBe('art');
    expect(view?.hint).toBe('白芷还记着先顾自己');
    expect(view?.text).toBe('白芷入定前，门边那盏留给自己的温水又热了。');
    for (const bad of BANNED) {
      expect(view!.hint).not.toContain(bad);
      expect(view!.text).not.toContain(bad);
    }
  });

  it('forks copy and needs by technique and choice, reading midEcho numbers', () => {
    const mid = C.cultivation.midEcho;
    expect(Object.keys(mid)).toHaveLength(36);
    expect(mid.gardenShelfEnergy).toBe(3);
    expect(mid.meditLeaveMood).toBe(3);
    expect(mid.artQmKeepEnergy).toBe(3);
    expect(mid.artQmKeepMood).toBe(2);
    expect(mid.artQmListenEnergy).toBe(3);
    expect(mid.artQmListenMood).toBe(3);
    expect(mid.artXyOwnMood).toBe(3);
    expect(mid.artXyOwnDrive).toBe(2);
    expect(mid.artXyGoalDrive).toBe(3);
    expect(mid.artXyGoalMood).toBe(2);
    expect(mid.artGsRestEnergy).toBe(3);
    expect(mid.artGsRestDrive).toBe(2);
    expect(mid.artGsRetryEnergy).toBe(3);
    expect(mid.artGsRetryDrive).toBe(3);

    const cases: Array<{
      technique: TechniqueId;
      choice: 0 | 1;
      hint: string;
      text: string;
      label: string;
      result: string;
      apply: (before: { energy: number; mood: number; drive: number }) => {
        energy: number;
        mood: number;
        drive: number;
      };
    }> = [
      {
        technique: '青木养元诀',
        choice: 0,
        hint: '苏小禾还记着先顾自己',
        text: '苏小禾入定前，门边那盏留给自己的温水又热了。',
        label: '按先顾自己的路数把这口气沉住（苏小禾精力+3，心境-2）',
        result: '苏小禾按先顾自己的路数把这口气沉住，力气倒是回来些。',
        apply: (b) => ({
          energy: Math.max(0, Math.min(100, b.energy + mid.artQmKeepEnergy)),
          mood: Math.max(0, Math.min(100, b.mood - mid.artQmKeepMood)),
          drive: b.drive,
        }),
      },
      {
        technique: '青木养元诀',
        choice: 1,
        hint: '苏小禾还记着听对方说完',
        text: '苏小禾入定前，门边那句没听完的话还悬着。',
        label: '把那句话再听完再入定（苏小禾精力-3，心境+3）',
        result: '苏小禾把那句话又听完一遍，心境稳了些。',
        apply: (b) => ({
          energy: Math.max(0, Math.min(100, b.energy - mid.artQmListenEnergy)),
          mood: Math.max(0, Math.min(100, b.mood + mid.artQmListenMood)),
          drive: b.drive,
        }),
      },
      {
        technique: '闲云吐纳法',
        choice: 0,
        hint: '林守拙还记着照自己的呼吸',
        text: '林守拙入定前，同门用功的节奏又贴了过来。',
        label: '仍照自己的呼吸来（林守拙心境+3，道心-2）',
        result: '林守拙仍照自己的呼吸来，心里松了些。',
        apply: (b) => ({
          energy: b.energy,
          mood: Math.max(0, Math.min(100, b.mood + mid.artXyOwnMood)),
          drive: Math.max(0, Math.min(100, b.drive - mid.artXyOwnDrive)),
        }),
      },
      {
        technique: '闲云吐纳法',
        choice: 1,
        hint: '苏小禾还记着那个小目标',
        text: '苏小禾入定前，昨夜记下的那个小目标又闪了一下。',
        label: '按那个小目标再往前赶一寸（苏小禾道心+3，心境-2）',
        result: '苏小禾按那个小目标又赶了一寸，仍有些在意。',
        apply: (b) => ({
          energy: b.energy,
          mood: Math.max(0, Math.min(100, b.mood - mid.artXyGoalMood)),
          drive: Math.max(0, Math.min(100, b.drive + mid.artXyGoalDrive)),
        }),
      },
      {
        technique: '金石开脉篇',
        choice: 0,
        hint: '苏小禾还记着先把气放平',
        text: '苏小禾入定前，指节那点未歇的石声又响了。',
        label: '收势，先把这口滞气放平（苏小禾精力+3，道心-2）',
        result: '苏小禾收了势，把那口滞气放平，力气倒是回来些。',
        apply: (b) => ({
          energy: Math.max(0, Math.min(100, b.energy + mid.artGsRestEnergy)),
          mood: b.mood,
          drive: Math.max(0, Math.min(100, b.drive - mid.artGsRestDrive)),
        }),
      },
      {
        technique: '金石开脉篇',
        choice: 1,
        hint: '苏小禾还记着再理一遍滞处',
        text: '苏小禾入定前，经脉里那处滞气又顶了上来。',
        label: '把那处滞气再理一遍（苏小禾精力-3，道心+3）',
        result: '苏小禾把那处滞气又理了一遍，道心稳了些。',
        apply: (b) => ({
          energy: Math.max(0, Math.min(100, b.energy - mid.artGsRetryEnergy)),
          mood: b.mood,
          drive: Math.max(0, Math.min(100, b.drive + mid.artGsRetryDrive)),
        }),
      },
    ];

    for (const row of cases) {
      const id = row.hint.startsWith('林守拙') ? 'd5' : 'd3';
      const w = createWorld(1, data);
      unlock(w);
      w.resources.pill = 20;
      expect(startSeasonCultivation(w, id, '温养')).toBeNull();
      plantArt(w, { discipleId: id, technique: row.technique, choice: row.choice });
      const view = midSeasonChronicle(w)!;
      expect(view.kind).toBe('art');
      expect(view.hint).toBe(row.hint);
      expect(view.text).toBe(row.text);
      expect(view.hint.length).toBeLessThanOrEqual(16);
      expect(view.text.length).toBeLessThanOrEqual(40);
      expect(view.options.map((o) => o.id)).toEqual(['artEcho', 'skip']);
      expect(view.options[0].label).toBe(row.label);
      const d = w.disciples.find((x) => x.id === id)!;
      const before = { ...d.needs };
      expect(resolveMidSeasonEcho(w, 'artEcho')).toBeNull();
      const after = row.apply(before);
      expect(d.needs.energy).toBe(after.energy);
      expect(d.needs.mood).toBe(after.mood);
      expect(d.needs.drive).toBe(after.drive);
      expect(w.cultivation?.artEchoTick).toBe(w.tick);
      expect(w.cultivation?.lastOutcome).toBe(row.result);
      expect(midSeasonChronicle(w)).toBeNull();
    }
  });

  it('picks the earliest resolvedTick then key, skip writes the lock without changing needs, and mid ids stay off followup', () => {
    const w = openSu();
    plantArt(w, {
      technique: '闲云吐纳法',
      choice: 1,
      resolvedTick: 90,
      personalTick: 90,
      finishedTick: 90,
    });
    plantArt(w, {
      technique: '青木养元诀',
      choice: 0,
      resolvedTick: 80,
      personalTick: 80,
      finishedTick: 80,
    });
    const view = midSeasonChronicle(w)!;
    expect(view.hint).toBe('苏小禾还记着先顾自己');
    const d = w.disciples.find((x) => x.id === 'd3')!;
    const before = { ...d.needs };
    expect(resolveMidSeasonEcho(w, 'skip')).toBeNull();
    expect(d.needs).toEqual(before);
    expect(w.cultivation?.artEchoTick).toBe(w.tick);
    expect(w.cultivation?.lastOutcome).toBe('苏小禾先照现在这样修。');
    expect(resolveMidSeasonEcho(w, 'artEcho')).toBe('此项已不可用');
    expect(resolveFollowup(w, 'artEcho' as 'continue')).toBe(
      '没有待选择的培养后续',
    );
    finishCurrentSeason(w);
    expect(resolveFollowup(w, 'artEcho' as 'continue')).toBe('此项已不可用');
    expect(w.cultivation?.followup).toBeTruthy();
    expect(followupChronicle(w)?.options.map((o) => o.id)).toEqual([
      'continue',
      'return',
    ]);
  });

  it('defers to route or kettle, and does not write artEchoTick when a higher item is showing or was closed this season', () => {
    const w = openSu();
    plantArt(w);
    plantRoute(w);
    expect(midSeasonChronicle(w)?.kind).toBe('route');
    expect(cultivationEntryLabel(w)).toBe('正在培养苏小禾 · 药架路数待定');
    finishCurrentSeason(w);
    expect(w.cultivation?.routeEchoTick).toBe(w.tick);
    expect(w.cultivation?.artEchoTick).toBeUndefined();

    const closed = openSu();
    plantArt(closed);
    plantRoute(closed);
    expect(resolveMidSeasonEcho(closed, 'skip')).toBeNull();
    expect(closed.cultivation?.routeEchoTick).toBe(closed.tick);
    expect(midSeasonChronicle(closed)).toBeNull();
    expect(closed.cultivation?.artEchoTick).toBeUndefined();

    const kettle = openSu();
    plantArt(kettle);
    plantKettle(kettle);
    expect(midSeasonChronicle(kettle)?.kind).toBe('kettle');
    kettle.cultivation!.kettleEchoTick = 40;
    kettle.cultivation!.routeEchoTick = 40;
    expect(midSeasonChronicle(kettle)?.kind).toBe('art');
    expect(cultivationEntryLabel(kettle)).toBe('正在培养苏小禾 · 功法余响待定');
  });

  it('abort does not write artEchoTick, so the next season can still show it', () => {
    const w = openSu();
    plantArt(w);
    const d = w.disciples.find((x) => x.id === 'd3')!;
    d.remainingSeasons = 0;
    tickSeasonCultivation(w);
    expect(w.cultivation?.history.at(-1)?.resultText).toBe(
      '苏小禾未能完成本季培养。',
    );
    expect(midKeys(w)).toEqual([]);
    d.remainingSeasons = 8;
    w.resources.pill = 20;
    expect(startSeasonCultivation(w, 'd3', '温养')).toBeNull();
    plantArt(w);
    expect(midSeasonChronicle(w)?.kind).toBe('art');
  });

  it('does not prewrite artEchoTick at tick 90, init, or untriggered states, and keeps missing-door copy', () => {
    const early = createWorld(0, data);
    expect(early.cultivation).toBeUndefined();
    const at90 = createWorld(0, data);
    advance(at90, 90);
    expect(at90.tick).toBe(90);
    expect(midKeys(at90)).toEqual([]);
    if (at90.cultivation) {
      expect(cultivationStateSchema.parse(at90.cultivation).artEchoTick).toBeUndefined();
    }
    const w = openSu();
    expect(cultivationEntryLabel(w)).toBe(MISSING_DOOR_LABEL);
    expect(cultivationPanelLines(w).join('\n')).not.toContain('功法余响待定');
    expect(defaultStartPolicy(w)).toBe('温养');
    expect(inspectSources()).toEqual([]);
    const allowed: MidSeasonEchoId[] = [
      'kettleEcho',
      'routeEcho',
      'inkEcho',
      'paceEcho',
      'gardenEcho',
      'meditEcho',
      'artEcho',
      'skip',
    ];
    expect(allowed).toHaveLength(8);
  });
});

describe('natural traces', () => {
  it('keeps PRE_SPLIT hashes after 90 ticks and a short offline walk', () => {
    for (const seed of [0, 7, 42] as const) {
      const early = createWorld(seed, data);
      advance(early, 90);
      expect(hashWorld(early)).toBe(PRE_SPLIT[seed].a90);
      expect(midKeys(early)).toEqual([]);
      const off = createWorld(seed, data);
      applyOffline(off, 2, 123456);
      expect(hashWorld(off)).toBe(PRE_SPLIT[seed].off);
      expect(midKeys(off)).toEqual([]);
    }
  });

  it('keeps default 180 hashes and does not write artEchoTick', () => {
    const rows = [0, 7, 42].map((seed) => {
      const w = createWorld(seed, data);
      playDefault(w, 180);
      return {
        seed,
        hash: hashWorld(w),
        pills: w.resources.pill,
        midKeys: midKeys(w),
        artTick: w.cultivation?.artEchoTick,
      };
    });
    console.log('ART_DEFAULT_180', JSON.stringify(rows));
    for (const row of rows) {
      expect(row.hash).toBe(LAST_DEFAULT_180[row.seed].hash);
      expect(row.pills).toBe(LAST_DEFAULT_180[row.seed].pills);
      expect(row.midKeys).not.toContain('artEchoTick');
      expect(row.artTick).toBeUndefined();
    }
  });

  it('shows route then kettle then art for 苏小禾 started at tick 92 with 青木养元诀', () => {
    const expectedArt: Record<number, number> = { 0: 163, 7: 157, 42: 163 };
    const rows = [0, 7, 42].map((seed) => {
      const w = createWorld(seed, data);
      playDefault(w, 91);
      expect(w.cultivation?.techniquesKnown ?? []).not.toEqual(TECHNIQUES);
      playDefault(w, 92);
      let startError = startSeasonCultivation(w, 'd3', '温养', '青木养元诀');
      const firstStart = startError ? undefined : w.tick;
      let firstMidKind: string | undefined;
      let firstMidTick: number | undefined;
      while (!w.cultivation?.followup && w.tick < 240) {
        const mid = midSeasonChronicle(w);
        if (mid && firstMidTick === undefined) {
          firstMidTick = w.tick;
          firstMidKind = mid.kind;
        }
        expect(mid?.kind).not.toBe('art');
        defaultTick(w);
      }
      const firstFollowup = w.cultivation?.followup?.finishedTick;
      const firstKeys = midKeys(w);
      const artAfterFirst = w.discipleStories?.arts['d3:青木养元诀'];
      const artStatusAfterFirst = artAfterFirst?.status;
      const artResolvedAfterFirst = artAfterFirst?.resolvedTick;
      const pill122 = w.cultivation?.followup ? topUpIfNeeded(w) : undefined;
      if (w.cultivation?.followup) startError = resolveFollowup(w, 'continue');
      const secondStart = startError ? undefined : w.tick;
      let secondMidKind: string | undefined;
      let secondMidTick: number | undefined;
      while (!w.cultivation?.followup && w.tick < 300) {
        const mid = midSeasonChronicle(w);
        if (mid && secondMidTick === undefined) {
          secondMidTick = w.tick;
          secondMidKind = mid.kind;
        }
        expect(mid?.kind).not.toBe('art');
        defaultTick(w);
      }
      const secondFollowup = w.cultivation?.followup?.finishedTick;
      const secondKeys = midKeys(w);
      const pill152 = w.cultivation?.followup ? topUpIfNeeded(w) : undefined;
      if (w.cultivation?.followup) startError = resolveFollowup(w, 'continue');
      const thirdStart = startError ? undefined : w.tick;
      let artWrite: number | undefined;
      let artFirstTick: number | undefined;
      let artLastTick: number | undefined;
      let artAt180: string | undefined;
      while (!w.cultivation?.followup && w.tick < 360) {
        const rec = w.discipleStories?.arts['d3:青木养元诀'];
        if (rec?.status === 'done' && artWrite === undefined)
          artWrite = rec.resolvedTick;
        const mid = midSeasonChronicle(w);
        if (mid?.kind === 'art') {
          artFirstTick ??= w.tick;
          artLastTick = w.tick;
          expect(mid.hint).toBe('苏小禾还记着先顾自己');
          expect(mid.text).toContain('苏小禾');
        }
        if (w.tick === 180) artAt180 = mid?.kind;
        defaultTick(w);
      }
      return {
        seed,
        firstStart,
        firstMidTick,
        firstMidKind,
        firstFollowup,
        firstKeys,
        artStatusAfterFirst: artAfterFirst?.status,
        pill122,
        secondStart,
        secondMidTick,
        secondMidKind,
        secondFollowup,
        secondKeys,
        pill152,
        thirdStart,
        startError,
        artWrite,
        artFirstTick,
        artLastTick,
        artAt180,
        followupTick: w.cultivation?.followup?.finishedTick,
        midKeys: midKeys(w),
        firstSeenPast180: (artFirstTick ?? 0) > 180,
        past180AtFinish: (w.cultivation?.followup?.finishedTick ?? 0) > 180,
        tick: w.tick,
        name: w.disciples.find((d) => d.id === 'd3')?.name,
      };
    });
    console.log('ART_SUXIAOHE_THIRD', JSON.stringify(rows));
    for (const row of rows) {
      expect(row.name).toBe('苏小禾');
      expect(row.startError).toBeNull();
      expect(row.firstStart).toBe(92);
      expect(row.firstMidKind).toBe('route');
      expect(row.firstFollowup).toBe(122);
      expect(row.firstKeys).toEqual(['routeEchoTick']);
      expect(row.secondMidKind).toBe('kettle');
      expect(row.secondFollowup).toBe(152);
      expect(row.secondKeys).toEqual(['kettleEchoTick', 'routeEchoTick']);
      expect(row.artWrite).toBe(expectedArt[row.seed]);
      expect(row.artFirstTick).toBe(expectedArt[row.seed]);
      // 180 步时仍在展示；181 是完季前最后一拍进行中，182 才写锁。
      expect(row.artAt180).toBe('art');
      expect(row.artLastTick).toBe(181);
      expect(row.followupTick).toBe(182);
      expect(row.midKeys).toEqual([
        'kettleEchoTick',
        'routeEchoTick',
        'artEchoTick',
      ]);
      expect(row.firstSeenPast180).toBe(false);
      expect(row.past180AtFinish).toBe(true);
      if (row.seed === 7) expect(row.pill122).toContain('spendablePills=0');
      else expect(row.pill122).toBeUndefined();
      expect(row.pill152).toBeUndefined();
    }
  });

  it('optionally shows art in seed 42 林守拙 third season with 青木, not as a three-seed rule', () => {
    const w = createWorld(42, data);
    playDefault(w, 92);
    expect(startSeasonCultivation(w, 'd5', '温养', '青木养元诀')).toBeNull();
    while (!w.cultivation?.followup && w.tick < 240) defaultTick(w);
    const firstKeys = midKeys(w);
    const note122 = topUpIfNeeded(w);
    expect(resolveFollowup(w, 'continue')).toBeNull();
    while (!w.cultivation?.followup && w.tick < 300) defaultTick(w);
    const secondKeys = midKeys(w);
    const note152 = topUpIfNeeded(w);
    expect(resolveFollowup(w, 'continue')).toBeNull();
    let artWrite: number | undefined;
    let artFirst: number | undefined;
    let artLast: number | undefined;
    while (!w.cultivation?.followup && w.tick < 360) {
      const rec = w.discipleStories?.arts['d5:青木养元诀'];
      if (rec?.status === 'done' && artWrite === undefined)
        artWrite = rec.resolvedTick;
      const mid = midSeasonChronicle(w);
      if (mid?.kind === 'art') {
        artFirst ??= w.tick;
        artLast = w.tick;
      }
      defaultTick(w);
    }
    const row = {
      firstKeys,
      note122,
      secondKeys,
      note152,
      artWrite,
      artFirst,
      artLast,
      followupTick: w.cultivation?.followup?.finishedTick,
      midKeys: midKeys(w),
    };
    console.log('ART_LINSHUZHUO_SEED42', JSON.stringify(row));
    expect(row.artWrite).toBe(145);
    expect(row.artFirst).toBe(152);
    expect(row.artLast).toBe(181);
    expect(row.followupTick).toBe(182);
    expect(row.midKeys).toContain('artEchoTick');
    expect(row.note152).toBeUndefined();
  });
});
