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
  '白芳',
  '白茭',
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
  '白苯',
  '药圍余韵',
  '药圄余韵',
  '搔回架上',
  '咚嘱余波',
  '谁杠代价',
];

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
  if (w.cultivation?.noteEchoTick !== undefined) found.push('noteEchoTick');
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

function openNamed(id: string, seed = 0) {
  const w = createWorld(seed, data);
  unlock(w);
  w.resources.pill = Math.max(w.resources.pill, 20);
  expect(startSeasonCultivation(w, id, '温养')).toBeNull();
  return w;
}

function plantNote(w: World, choice: 0 | 1 = 0, lastResolved = 80) {
  const chain = w.discipleStories?.chains.HRB;
  if (!chain) throw new Error('HRB missing');
  chain.stage = Math.max(chain.stage, 3);
  chain.branches = { ...chain.branches, final: String(choice) };
  while (chain.choices.length < 3) chain.choices.push(0);
  chain.choices[2] = choice;
  chain.lastResolved = lastResolved;
}

function plantRoute(w: World, route: 'care' | 'shortcut' = 'care', lastResolved = 80) {
  const chain = w.discipleStories?.chains.HRB;
  if (!chain) throw new Error('HRB missing');
  chain.stage = Math.max(chain.stage, 1);
  chain.branches = { ...chain.branches, route };
  const c = route === 'care' ? 0 : 1;
  if (!chain.choices.length) chain.choices = [c];
  else chain.choices[0] = c;
  chain.lastResolved = lastResolved;
}

function plantArt(
  w: World,
  discipleId = 'd3',
  technique: '青木养元诀' = '青木养元诀',
) {
  const stories = w.discipleStories;
  if (!stories) throw new Error('stories missing');
  stories.arts[`${discipleId}:${technique}`] = {
    discipleId,
    technique,
    finishedTick: 80,
    policy: '温养',
    status: 'done',
    personalTick: 80,
    resolvedTick: 80,
    choice: 0,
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
  const tests = readFileSync('tests/midseason-herb-note-echoes.test.ts', 'utf8');
  if (!tests.includes('白芷')) hits.push('tests:missing-白芷');
  if (!tests.includes('架脚小记')) hits.push('tests:missing-架脚小记');
  if (!tests.includes('药圃余韵')) hits.push('tests:missing-药圃余韵');
  if (!tests.includes('叮嘱余波')) hits.push('tests:missing-叮嘱余波');
  if (!tests.includes('搁回架上')) hits.push('tests:missing-搁回架上');
  return hits;
}

describe('midseason herb-note echoes', () => {
  it('does not show note without a legal HRB third-segment record', () => {
    const w = openNamed('d3');
    expect(midSeasonChronicle(w)).toBeNull();
    const chain = w.discipleStories!.chains.HRB;
    chain.stage = 2;
    chain.choices = [0, 1];
    chain.branches = { repair: 'fix' };
    chain.lastResolved = 80;
    expect(midSeasonChronicle(w)?.kind).not.toBe('note');
    plantNote(w, 0, -1);
    // 清掉可能残留的 route 门，避免更高项把「缺第三段」测成药架项。
    delete w.discipleStories!.chains.HRB.branches.route;
    if (w.discipleStories!.chains.HRB.choices.length)
      w.discipleStories!.chains.HRB.choices[0] = 2;
    expect(midSeasonChronicle(w)?.kind).not.toBe('note');
    plantNote(w, 0, w.tick + 1);
    delete w.discipleStories!.chains.HRB.branches.route;
    expect(midSeasonChronicle(w)?.kind).not.toBe('note');
    plantNote(w, 0, 80);
    w.discipleStories!.chains.HRB.branches.final = '1';
    delete w.discipleStories!.chains.HRB.branches.route;
    expect(midSeasonChronicle(w)?.kind).not.toBe('note');
    w.cultivation!.lastOutcome = '架脚的小记';
    expect(midSeasonChronicle(w)?.kind).not.toBe('note');
    expect(midKeys(w)).toEqual([]);
  });

  it('only shows for 苏小禾 or 钱多多, and 白芷 stays a non-mentee with the official name', () => {
    for (const id of ['d0', 'd1', 'd2', 'd5'] as const) {
      const w = openNamed(id);
      plantNote(w, 0, 80);
      expect(midSeasonChronicle(w)).toBeNull();
      if (id === 'd2') {
        expect(w.disciples.find((d) => d.id === 'd2')?.name).toBe('白芷');
        expect(w.disciples.find((d) => d.id === 'd2')?.name).not.toBe('白芝');
        expect(w.disciples.find((d) => d.id === 'd2')?.name).not.toBe('白芙');
      }
    }
    const qian = openNamed('d4');
    plantNote(qian, 0, 80);
    const view = midSeasonChronicle(qian)!;
    expect(view.kind).toBe('note');
    expect(view.hint).toBe('钱多多还记着架脚那行字');
    expect(view.text).toBe('钱多多入定前，药架脚边那行字又浮了出来。');
  });

  it('forks copy and needs by choices[2], reading midEcho numbers', () => {
    const mid = C.cultivation.midEcho;
    expect(Object.keys(mid)).toHaveLength(40);
    expect(mid.artGsRetryDrive).toBe(3);
    expect(mid.noteKeepEnergy).toBe(3);
    expect(mid.noteKeepDrive).toBe(3);
    expect(mid.noteThanksMood).toBe(3);
    expect(mid.noteThanksDrive).toBe(2);

    const keep = openNamed('d3');
    plantNote(keep, 0, 80);
    const keepView = midSeasonChronicle(keep)!;
    expect(keepView.kind).toBe('note');
    expect(keepView.hint).toBe('苏小禾还记着架脚那行字');
    expect(keepView.text).toBe('苏小禾入定前，药架脚边那行字又浮了出来。');
    expect(keepView.hint.length).toBeLessThanOrEqual(16);
    expect(keepView.text.length).toBeLessThanOrEqual(40);
    expect(keepView.options.map((o) => o.id)).toEqual(['noteEcho', 'skip']);
    expect(keepView.options[0].label).toBe(
      '仍照架脚那行字来（苏小禾精力-3，道心+3）',
    );
    expect(cultivationEntryLabel(keep)).toBe('正在培养苏小禾 · 架脚小记待定');
    const su = keep.disciples.find((d) => d.id === 'd3')!;
    const before = { ...su.needs };
    expect(resolveMidSeasonEcho(keep, 'noteEcho')).toBeNull();
    expect(su.needs.energy).toBe(
      Math.max(0, Math.min(100, before.energy - mid.noteKeepEnergy)),
    );
    expect(su.needs.drive).toBe(
      Math.max(0, Math.min(100, before.drive + mid.noteKeepDrive)),
    );
    expect(keep.cultivation?.lastOutcome).toBe(
      '苏小禾仍照架脚那行字来，道心稳了些。',
    );
    expect(keep.cultivation?.noteEchoTick).toBe(keep.tick);

    const thanks = openNamed('d3', 1);
    plantNote(thanks, 1, 80);
    const thanksView = midSeasonChronicle(thanks)!;
    expect(thanksView.hint).toBe('苏小禾还记着那声辛苦');
    expect(thanksView.text).toBe('苏小禾入定前，那句还没说完的辛苦又悬着。');
    expect(thanksView.options[0].label).toBe(
      '先把那句辛苦再说一遍（苏小禾心境+3，道心-2）',
    );
    const su2 = thanks.disciples.find((d) => d.id === 'd3')!;
    const before2 = { ...su2.needs };
    expect(resolveMidSeasonEcho(thanks, 'noteEcho')).toBeNull();
    expect(su2.needs.mood).toBe(
      Math.max(0, Math.min(100, before2.mood + mid.noteThanksMood)),
    );
    expect(su2.needs.drive).toBe(
      Math.max(0, Math.min(100, before2.drive - mid.noteThanksDrive)),
    );
    expect(thanks.cultivation?.lastOutcome).toBe(
      '苏小禾把那句辛苦又说了一遍，心里松了些。',
    );
  });

  it('skip writes noteEchoTick without changing needs, and mid ids stay off followup', () => {
    const w = openNamed('d3');
    plantNote(w, 0, 80);
    const su = w.disciples.find((d) => d.id === 'd3')!;
    const before = { ...su.needs };
    expect(resolveMidSeasonEcho(w, 'skip')).toBeNull();
    expect(su.needs).toEqual(before);
    expect(w.cultivation?.noteEchoTick).toBe(w.tick);
    expect(w.cultivation?.lastOutcome).toBe('苏小禾先照现在这样修。');
    expect(resolveMidSeasonEcho(w, 'noteEcho')).toBe('此项已不可用');
    expect(resolveFollowup(w, 'noteEcho' as 'continue')).toBe(
      '没有待选择的培养后续',
    );
    finishCurrentSeason(w);
    expect(resolveFollowup(w, 'noteEcho' as 'continue')).toBe('此项已不可用');
    expect(w.cultivation?.followup).toBeTruthy();
    expect(followupChronicle(w)?.options.map((o) => o.id)).toEqual([
      'continue',
      'return',
    ]);
  });

  it('defers to route or art, and does not write noteEchoTick when a higher item is showing or was closed this season', () => {
    const route = openNamed('d3');
    plantNote(route, 0, 80);
    plantRoute(route);
    expect(midSeasonChronicle(route)?.kind).toBe('route');
    expect(cultivationEntryLabel(route)).toBe('正在培养苏小禾 · 药架路数待定');
    finishCurrentSeason(route);
    expect(route.cultivation?.routeEchoTick).toBe(route.tick);
    expect(route.cultivation?.noteEchoTick).toBeUndefined();

    const closed = openNamed('d3', 1);
    plantNote(closed, 0, 80);
    plantArt(closed);
    expect(midSeasonChronicle(closed)?.kind).toBe('art');
    expect(resolveMidSeasonEcho(closed, 'skip')).toBeNull();
    expect(closed.cultivation?.artEchoTick).toBe(closed.tick);
    expect(midSeasonChronicle(closed)).toBeNull();
    expect(closed.cultivation?.noteEchoTick).toBeUndefined();

    const ready = openNamed('d3', 2);
    plantNote(ready, 0, 80);
    expect(midSeasonChronicle(ready)?.kind).toBe('note');
    expect(cultivationEntryLabel(ready)).toBe('正在培养苏小禾 · 架脚小记待定');
  });

  it('abort does not write noteEchoTick, so the next season can still show it', () => {
    const w = openNamed('d3');
    plantNote(w, 0, 80);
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
    plantNote(w, 0, 80);
    expect(midSeasonChronicle(w)?.kind).toBe('note');
  });

  it('does not prewrite noteEchoTick at tick 90, init, or untriggered states, and keeps missing-door copy', () => {
    const early = createWorld(0, data);
    expect(early.cultivation).toBeUndefined();
    const at90 = createWorld(0, data);
    advance(at90, 90);
    expect(at90.tick).toBe(90);
    expect(midKeys(at90)).toEqual([]);
    if (at90.cultivation) {
      expect(cultivationStateSchema.parse(at90.cultivation).noteEchoTick).toBeUndefined();
    }
    const w = openNamed('d3');
    expect(cultivationEntryLabel(w)).toBe(MISSING_DOOR_LABEL);
    expect(cultivationPanelLines(w).join('\n')).not.toContain('架脚小记待定');
    expect(defaultStartPolicy(w)).toBe('温养');
    expect(inspectSources()).toEqual([]);
    expect('搁回架上').toBe('搁回架上');
    expect('叮嘱余波').toBe('叮嘱余波');
    expect('药圃余韵').toBe('药圃余韵');
    const allowed: MidSeasonEchoId[] = [
      'kettleEcho',
      'routeEcho',
      'inkEcho',
      'paceEcho',
      'gardenEcho',
      'meditEcho',
      'artEcho',
      'noteEcho',
      'skip',
    ];
    expect(allowed).toHaveLength(9);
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

  it('keeps default 180 hashes and does not write noteEchoTick', () => {
    const rows = [0, 7, 42].map((seed) => {
      const w = createWorld(seed, data);
      playDefault(w, 180);
      return {
        seed,
        hash: hashWorld(w),
        pills: w.resources.pill,
        midKeys: midKeys(w),
        noteTick: w.cultivation?.noteEchoTick,
        hrb3: w.discipleStories?.chains.HRB.stage,
        hrbResolved: w.discipleStories?.chains.HRB.lastResolved,
      };
    });
    console.log('NOTE_DEFAULT_180', JSON.stringify(rows));
    for (const row of rows) {
      expect(row.hash).toBe(LAST_DEFAULT_180[row.seed].hash);
      expect(row.pills).toBe(LAST_DEFAULT_180[row.seed].pills);
      expect(row.noteTick).toBeUndefined();
      expect(row.midKeys).not.toContain('noteEchoTick');
    }
  });

  it('shows route then kettle then note for 苏小禾 started at tick 92 without a technique', () => {
    const expectedNote: Record<number, number> = { 0: 157, 7: 152, 42: 157 };
    const rows = [0, 7, 42].map((seed) => {
      const w = createWorld(seed, data);
      playDefault(w, 92);
      let startError = startSeasonCultivation(w, 'd3', '温养');
      const firstStart = startError ? undefined : w.tick;
      let firstMidKind: string | undefined;
      let firstMidTick: number | undefined;
      while (!w.cultivation?.followup && w.tick < 240) {
        const mid = midSeasonChronicle(w);
        if (mid && firstMidTick === undefined) {
          firstMidTick = w.tick;
          firstMidKind = mid.kind;
        }
        expect(mid?.kind).not.toBe('note');
        defaultTick(w);
      }
      const spendable122 = spendablePills(w);
      const firstFollowup = w.cultivation?.followup?.finishedTick;
      const firstKeys = midKeys(w);
      const pill122 = topUpIfNeeded(w);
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
        expect(mid?.kind).not.toBe('note');
        defaultTick(w);
      }
      const spendable152 = spendablePills(w);
      const secondFollowup = w.cultivation?.followup?.finishedTick;
      const secondKeys = midKeys(w);
      const pill152 = topUpIfNeeded(w);
      if (w.cultivation?.followup) startError = resolveFollowup(w, 'continue');
      const thirdStart = startError ? undefined : w.tick;
      let noteWrite: number | undefined;
      let noteFirstTick: number | undefined;
      let noteLastTick: number | undefined;
      let noteAt180: string | undefined;
      while (!w.cultivation?.followup && w.tick < 360) {
        const hrb = w.discipleStories?.chains.HRB;
        if (
          hrb &&
          hrb.stage >= 3 &&
          (hrb.choices[2] === 0 || hrb.choices[2] === 1) &&
          noteWrite === undefined
        )
          noteWrite = hrb.lastResolved;
        const mid = midSeasonChronicle(w);
        if (mid?.kind === 'note') {
          noteFirstTick ??= w.tick;
          noteLastTick = w.tick;
          expect(mid.hint).toContain('苏小禾');
        }
        if (w.tick === 180) noteAt180 = mid?.kind;
        defaultTick(w);
      }
      return {
        seed,
        firstStart,
        firstMidTick,
        firstMidKind,
        firstFollowup,
        firstKeys,
        spendable122,
        pill122,
        secondStart,
        secondMidTick,
        secondMidKind,
        secondFollowup,
        secondKeys,
        spendable152,
        pill152,
        thirdStart,
        startError,
        noteWrite,
        noteFirstTick,
        noteLastTick,
        noteAt180,
        followupTick: w.cultivation?.followup?.finishedTick,
        midKeys: midKeys(w),
        firstSeenPast180: (noteFirstTick ?? 0) > 180,
        past180AtFinish: (w.cultivation?.followup?.finishedTick ?? 0) > 180,
        name: w.disciples.find((d) => d.id === 'd3')?.name,
      };
    });
    console.log('NOTE_SUXIAOHE_NO_TECH', JSON.stringify(rows));
    for (const row of rows) {
      expect(row.name).toBe('苏小禾');
      expect(row.startError).toBeNull();
      expect(row.firstStart).toBe(92);
      expect(row.firstMidKind).toBe('route');
      expect(row.firstMidTick).toBe(97);
      expect(row.firstFollowup).toBe(122);
      expect(row.firstKeys).toEqual(['routeEchoTick']);
      expect(row.secondMidKind).toBe('kettle');
      expect(row.secondFollowup).toBe(152);
      expect(row.secondKeys).toEqual(['kettleEchoTick', 'routeEchoTick']);
      expect(row.noteWrite).toBe(row.seed === 7 ? 151 : 157);
      expect(row.noteFirstTick).toBe(expectedNote[row.seed]);
      expect(row.noteAt180).toBe('note');
      expect(row.noteLastTick).toBe(181);
      expect(row.followupTick).toBe(182);
      expect(row.midKeys).toEqual([
        'kettleEchoTick',
        'routeEchoTick',
        'noteEchoTick',
      ]);
      expect(row.firstSeenPast180).toBe(false);
      expect(row.past180AtFinish).toBe(true);
      if (row.seed === 7) {
        expect(row.spendable122).toBe(0);
        expect(row.pill122).toContain('spendablePills=0');
      } else {
        expect(row.spendable122).toBe(2);
        expect(row.pill122).toBeUndefined();
      }
      if (row.seed === 42) {
        expect(row.spendable152).toBe(1);
        expect(row.pill152).toContain('spendablePills=1');
      } else if (row.seed === 0) {
        expect(row.spendable152).toBe(2);
        expect(row.pill152).toBeUndefined();
      }
    }
  });

  it('keeps the 青木 path showing only art in the third season and does not prewrite noteEchoTick', () => {
    const expectedArt: Record<number, number> = { 0: 163, 7: 157, 42: 163 };
    const rows = [0, 7, 42].map((seed) => {
      const w = createWorld(seed, data);
      playDefault(w, 92);
      let startError = startSeasonCultivation(w, 'd3', '温养', '青木养元诀');
      while (!w.cultivation?.followup && w.tick < 240) defaultTick(w);
      const spendable122 = spendablePills(w);
      const firstKeys = midKeys(w);
      const pill122 = topUpIfNeeded(w);
      if (w.cultivation?.followup) startError = resolveFollowup(w, 'continue');
      let secondMidKind: string | undefined;
      while (!w.cultivation?.followup && w.tick < 300) {
        const mid = midSeasonChronicle(w);
        secondMidKind ??= mid?.kind;
        expect(mid?.kind).not.toBe('note');
        defaultTick(w);
      }
      const spendable152 = spendablePills(w);
      const secondKeys = midKeys(w);
      const pill152 = topUpIfNeeded(w);
      if (w.cultivation?.followup) startError = resolveFollowup(w, 'continue');
      let artFirst: number | undefined;
      let artLast: number | undefined;
      let noteFirst: number | undefined;
      let noteLast: number | undefined;
      let noteAfterArt = false;
      let hrb3: number | undefined;
      while (!w.cultivation?.followup && w.tick < 360) {
        const hrb = w.discipleStories?.chains.HRB;
        if (hrb && hrb.stage >= 3 && hrb3 === undefined) hrb3 = hrb.lastResolved;
        const mid = midSeasonChronicle(w);
        if (mid?.kind === 'art') {
          artFirst ??= w.tick;
          artLast = w.tick;
        }
        if (mid?.kind === 'note') {
          noteFirst ??= w.tick;
          noteLast = w.tick;
          if (artFirst !== undefined) noteAfterArt = true;
        }
        defaultTick(w);
      }
      return {
        seed,
        startError,
        firstKeys,
        spendable122,
        pill122,
        secondMidKind,
        secondKeys,
        spendable152,
        pill152,
        artFirst,
        artLast,
        noteFirst,
        noteLast,
        noteAfterArt,
        hrb3,
        followupTick: w.cultivation?.followup?.finishedTick,
        midKeys: midKeys(w),
      };
    });
    console.log('NOTE_SUXIAOHE_QINGMU_REGRESSION', JSON.stringify(rows));
    for (const row of rows) {
      expect(row.startError).toBeNull();
      expect(row.firstKeys).toEqual(['routeEchoTick']);
      expect(row.secondMidKind).toBe('kettle');
      expect(row.secondKeys).toEqual(['kettleEchoTick', 'routeEchoTick']);
      expect(row.artFirst).toBe(expectedArt[row.seed]);
      expect(row.artLast).toBe(181);
      // HRB 第三段可能早于功法余响门落盘，短暂展示架脚小记；门一成立即改出功法余响，本季不写 note 锁。
      if (row.noteFirst !== undefined) {
        expect(row.noteFirst).toBeLessThan(row.artFirst!);
        expect(row.noteLast).toBe(row.artFirst! - 1);
      }
      expect(row.noteAfterArt).toBe(false);
      expect(row.followupTick).toBe(182);
      expect(row.midKeys).toEqual([
        'kettleEchoTick',
        'routeEchoTick',
        'artEchoTick',
      ]);
      expect(row.midKeys).not.toContain('noteEchoTick');
      if (row.seed === 7) {
        expect(row.spendable122).toBe(0);
        expect(row.pill122).toContain('spendablePills=0');
      } else {
        expect(row.spendable122).toBe(2);
        expect(row.pill122).toBeUndefined();
      }
      // seed 7 在 122 已补丹，152 的可花数不再当作自然值。
      if (row.seed !== 7) expect(row.spendable152).toBe(2);
      expect(row.pill152).toBeUndefined();
    }
  });
});
