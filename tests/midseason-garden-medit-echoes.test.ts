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

const MISSING_DOOR_LABEL = '正在培养陆青崖 · 本季剩余 30 步';
const MID_SKIP_HINT = '先照现在这样修。';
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

function hashWorld(w: World) {
  return createHash('sha256').update(JSON.stringify(w)).digest('hex');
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

function midKeys(w: World) {
  const found: string[] = [];
  if (w.cultivation?.kettleEchoTick !== undefined) found.push('kettleEchoTick');
  if (w.cultivation?.routeEchoTick !== undefined) found.push('routeEchoTick');
  if (w.cultivation?.inkEchoTick !== undefined) found.push('inkEchoTick');
  if (w.cultivation?.paceEchoTick !== undefined) found.push('paceEchoTick');
  if (w.cultivation?.gardenEchoTick !== undefined) found.push('gardenEchoTick');
  if (w.cultivation?.meditEchoTick !== undefined) found.push('meditEchoTick');
  return found;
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

function ensureEstate(w: World) {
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
  return stories.estate;
}

function plantGarden(
  w: World,
  choice: 0 | 1,
  resolvedTick = 121,
  discipleId = 'd0',
) {
  const estate = ensureEstate(w);
  estate.echoes['EV_ECH_GD_01'] = { choice, resolvedTick, discipleId };
}

function plantMedit(
  w: World,
  choice: 0 | 1,
  resolvedTick = 139,
  discipleId = 'd5',
) {
  const estate = ensureEstate(w);
  estate.echoes['EV_ECH_MD_01'] = { choice, resolvedTick, discipleId };
}

function plantKettle(w: World, choice: 0 | 1 = 0, resolvedTick = 109) {
  const estate = ensureEstate(w);
  estate.echoes['EV_ECH_DM_01'] = { choice, resolvedTick, discipleId: 'd0' };
}

function plantPace(w: World, pace: 'slow' | 'fast' = 'slow', lastResolved = 145) {
  const chain = w.discipleStories?.chains.RHY;
  if (!chain) throw new Error('RHY missing');
  chain.stage = Math.max(chain.stage, 1);
  chain.branches = { ...chain.branches, pace };
  const choice = pace === 'slow' ? 0 : 1;
  if (!chain.choices.length) chain.choices = [choice];
  else chain.choices[0] = choice;
  chain.lastResolved = lastResolved;
}

function plantInk(w: World, ink: 'copy' | 'rest' = 'copy', lastResolved = 103) {
  const chain = ensureEstate(w).chains.INK;
  chain.stage = Math.max(chain.stage, 1);
  chain.branches = { ...chain.branches, ink };
  const choice = ink === 'copy' ? 0 : 1;
  if (!chain.choices.length) chain.choices = [choice];
  else chain.choices[0] = choice;
  chain.lastResolved = lastResolved;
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

function openAt91(seed: number, discipleId: string) {
  const w = createWorld(seed, data);
  unlock(w);
  w.resources.pill = Math.max(w.resources.pill, 20);
  const err = startSeasonCultivation(w, discipleId, '温养');
  expect(err).toBeNull();
  return w;
}

function continueOrRestart(w: World, discipleId: string) {
  const note = topUpIfNeeded(w);
  let err: string | null;
  if (w.cultivation?.followup) err = resolveFollowup(w, 'continue');
  else err = startSeasonCultivation(w, discipleId, '温养');
  expect(err).toBeNull();
  return note;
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
  const tests = readFileSync('tests/midseason-garden-medit-echoes.test.ts', 'utf8');
  if (!tests.includes('白芷')) hits.push('tests:missing-白芷');
  if (!tests.includes('药圃余韵')) hits.push('tests:missing-药圃余韵');
  return hits;
}

describe('midseason garden / medit echoes', () => {
  it('does not show garden or medit without a legal source record', () => {
    const w = openAt91(0, 'd0');
    expect(midSeasonChronicle(w)).toBeNull();
    plantGarden(w, 0, -1);
    expect(midSeasonChronicle(w)).toBeNull();
    plantGarden(w, 0, w.tick + 1);
    expect(midSeasonChronicle(w)).toBeNull();
    const stories = w.discipleStories!;
    stories.estate!.echoes['EV_ECH_GD_01'] = {
      choice: 2 as 0,
      resolvedTick: 80,
      discipleId: 'd0',
    };
    expect(midSeasonChronicle(w)).toBeNull();
    w.cultivation!.lastOutcome = '药圃余韵';
    expect(midSeasonChronicle(w)).toBeNull();
    expect(midKeys(w)).toEqual([]);
  });

  it('does not treat discipleId as the garden door, and only shows for 陆青崖 or 白芷', () => {
    const w = openAt91(0, 'd0');
    plantGarden(w, 0, 80, 'd5');
    const view = midSeasonChronicle(w);
    expect(view?.kind).toBe('garden');
    expect(view?.hint).toBe('陆青崖还记着搁回架上');
    expect(view?.text).toBe('陆青崖入定前，药圃田埂上那只浇水筒又潮了。');
    expect(view!.options.map((o) => o.id)).toEqual(['gardenEcho', 'skip']);
    expect(view!.options[0].label).toBe(
      '把水筒再搁回架上（陆青崖精力-3，心境+3）',
    );
    expect(view!.text.length).toBeLessThanOrEqual(40);
    expect(view!.hint.length).toBeLessThanOrEqual(16);

    for (const id of ['d1', 'd3', 'd4', 'd5'] as const) {
      const other = openAt91(0, id);
      plantGarden(other, 0, 80, 'd0');
      expect(midSeasonChronicle(other)).toBeNull();
    }
    const bai = openAt91(0, 'd2');
    plantGarden(bai, 1, 80, 'd3');
    const air = midSeasonChronicle(bai);
    expect(air?.kind).toBe('garden');
    expect(air?.hint).toBe('白芷还记着再晾一晾');
    expect(air?.text).toBe('白芷入定前，田埂上那只没归架的浇水筒还在。');
    expect(air!.options[0].label).toBe(
      '让水筒再晾一晾（白芷心境-2，精力+2）',
    );
    expect(air!.hint).toContain('白芷');
    expect(air!.text).toContain('白芷');
    for (const bad of BANNED) {
      expect(air!.hint).not.toContain(bad);
      expect(air!.text).not.toContain(bad);
      expect(air!.options[0].label).not.toContain(bad);
    }
  });

  it('applies shelf or air needs and writes only gardenEchoTick', () => {
    const mid = C.cultivation.midEcho;
    expect(mid.gardenShelfEnergy).toBe(3);
    expect(mid.gardenShelfMood).toBe(3);
    expect(mid.gardenAirEnergy).toBe(2);
    expect(mid.gardenAirMood).toBe(2);

    const shelf = openAt91(0, 'd0');
    plantGarden(shelf, 0, 80);
    const lu = shelf.disciples.find((d) => d.id === 'd0')!;
    const before = { ...lu.needs };
    expect(resolveMidSeasonEcho(shelf, 'gardenEcho')).toBeNull();
    expect(lu.needs.energy).toBe(before.energy - mid.gardenShelfEnergy);
    expect(lu.needs.mood).toBe(before.mood + mid.gardenShelfMood);
    expect(lu.needs.drive).toBe(before.drive);
    expect(shelf.cultivation?.gardenEchoTick).toBe(shelf.tick);
    expect(shelf.cultivation?.lastOutcome).toBe(
      '陆青崖把水筒又搁回架上，心境稳了些。',
    );
    expect(midSeasonChronicle(shelf)).toBeNull();

    const air = openAt91(0, 'd2');
    plantGarden(air, 1, 80);
    const bai = air.disciples.find((d) => d.id === 'd2')!;
    const airBefore = { ...bai.needs };
    expect(resolveMidSeasonEcho(air, 'gardenEcho')).toBeNull();
    expect(bai.needs.energy).toBe(airBefore.energy + mid.gardenAirEnergy);
    expect(bai.needs.mood).toBe(airBefore.mood - mid.gardenAirMood);
    expect(air.cultivation?.lastOutcome).toBe(
      '白芷让水筒再晾了晾，力气倒是回来些。',
    );
    expect(air.cultivation?.gardenEchoTick).toBe(air.tick);
  });

  it('skip writes gardenEchoTick without changing needs, and mismatch stays off followup', () => {
    const w = openAt91(0, 'd0');
    plantGarden(w, 0, 80);
    const lu = w.disciples.find((d) => d.id === 'd0')!;
    const before = { ...lu.needs };
    expect(resolveMidSeasonEcho(w, 'skip')).toBeNull();
    expect(lu.needs).toEqual(before);
    expect(w.cultivation?.gardenEchoTick).toBe(w.tick);
    expect(w.cultivation?.lastOutcome).toBe('陆青崖先照现在这样修。');
    expect(midSeasonChronicle(w)).toBeNull();
    expect(resolveMidSeasonEcho(w, 'gardenEcho')).toBe('此项已不可用');
    expect(resolveFollowup(w, 'gardenEcho' as 'continue')).toBe(
      '没有待选择的培养后续',
    );
    finishCurrentSeason(w);
    expect(resolveFollowup(w, 'gardenEcho' as 'continue')).toBe('此项已不可用');
    expect(resolveFollowup(w, 'meditEcho' as 'continue')).toBe('此项已不可用');
    expect(w.cultivation?.followup).toBeTruthy();
    expect(followupChronicle(w)?.options.map((o) => o.id)).toEqual([
      'continue',
      'return',
    ]);
  });

  it('shows garden when the source is written after startTick, and finishSeason locks only the shown item', () => {
    const w = openAt91(0, 'd0');
    plantGarden(w, 0, w.tick + 1);
    expect(midSeasonChronicle(w)).toBeNull();
    plantGarden(w, 0, w.tick);
    expect(midSeasonChronicle(w)?.kind).toBe('garden');
    const prior = w.cultivation!.lastOutcome;
    finishCurrentSeason(w);
    expect(w.cultivation?.gardenEchoTick).toBe(w.tick);
    expect(w.cultivation?.lastOutcome).toBe(prior);
    expect(w.cultivation?.followup?.resultText).toBeDefined();
    expect(followupChronicle(w)?.options.map((o) => o.id)).toEqual([
      'continue',
      'return',
    ]);
  });

  it('abort does not write garden or medit locks, so the next season can still show them', () => {
    const w = openAt91(0, 'd0');
    plantGarden(w, 0, 80);
    const d = w.disciples.find((x) => x.id === 'd0')!;
    d.remainingSeasons = 0;
    tickSeasonCultivation(w);
    expect(w.cultivation?.active).toBeUndefined();
    expect(w.cultivation?.followup).toBeUndefined();
    expect(w.cultivation?.history.at(-1)?.resultText).toBe(
      '陆青崖未能完成本季培养。',
    );
    expect(midKeys(w)).toEqual([]);
    d.remainingSeasons = 8;
    w.resources.pill = Math.max(w.resources.pill, 20);
    const err = startSeasonCultivation(w, 'd0', '温养');
    expect(err).toBeNull();
    plantGarden(w, 0, 80);
    expect(midSeasonChronicle(w)?.kind).toBe('garden');
  });

  it('does not show medit without a legal source, and only for 林守拙 or 沈墨', () => {
    const w = openAt91(0, 'd5');
    expect(midSeasonChronicle(w)).toBeNull();
    plantMedit(w, 0, -3);
    expect(midSeasonChronicle(w)).toBeNull();
    for (const id of ['d0', 'd2', 'd3', 'd4'] as const) {
      const other = openAt91(0, id);
      plantMedit(other, 0, 80, 'd5');
      expect(midSeasonChronicle(other)).toBeNull();
    }
    plantMedit(w, 0, 80, 'd0');
    const view = midSeasonChronicle(w);
    expect(view?.kind).toBe('medit');
    expect(view?.hint).toBe('林守拙还记着把蒲团摆正');
    expect(view?.text).toBe('林守拙入定前，静修室里那只偏了角的蒲团还在。');
    expect(view!.options[0].label).toBe(
      '把蒲团再摆正一次（林守拙精力-3，道心+3）',
    );
    expect(view!.hint.length).toBeLessThanOrEqual(16);
    expect(view!.text.length).toBeLessThanOrEqual(40);

    const shen = openAt91(0, 'd1');
    plantMedit(shen, 1, 80, 'd3');
    const leave = midSeasonChronicle(shen);
    expect(leave?.kind).toBe('medit');
    expect(leave?.hint).toBe('沈墨还记着留着这点不齐');
    expect(leave?.text).toBe('沈墨入定前，那只没去挪的蒲团还偏着角。');
    expect(leave!.options[0].label).toBe(
      '先留着这点不齐（沈墨道心-2，心境+3）',
    );
  });

  it('applies align or leave needs and writes only meditEchoTick', () => {
    const mid = C.cultivation.midEcho;
    expect(mid.meditAlignEnergy).toBe(3);
    expect(mid.meditAlignDrive).toBe(3);
    expect(mid.meditLeaveDrive).toBe(2);
    expect(mid.meditLeaveMood).toBe(3);

    const align = openAt91(0, 'd5');
    plantMedit(align, 0, 80);
    const lin = align.disciples.find((d) => d.id === 'd5')!;
    const before = { ...lin.needs };
    expect(resolveMidSeasonEcho(align, 'meditEcho')).toBeNull();
    expect(lin.needs.energy).toBe(before.energy - mid.meditAlignEnergy);
    expect(lin.needs.drive).toBe(before.drive + mid.meditAlignDrive);
    expect(lin.needs.mood).toBe(before.mood);
    expect(align.cultivation?.lastOutcome).toBe(
      '林守拙把蒲团又摆正了一次，道心稳了些。',
    );
    expect(align.cultivation?.meditEchoTick).toBe(align.tick);

    const leave = openAt91(0, 'd1');
    plantMedit(leave, 1, 80);
    const shen = leave.disciples.find((d) => d.id === 'd1')!;
    const leaveBefore = { ...shen.needs };
    expect(resolveMidSeasonEcho(leave, 'meditEcho')).toBeNull();
    expect(shen.needs.drive).toBe(leaveBefore.drive - mid.meditLeaveDrive);
    expect(shen.needs.mood).toBe(leaveBefore.mood + mid.meditLeaveMood);
    expect(leave.cultivation?.lastOutcome).toBe(
      '沈墨先留着这点不齐，心境倒是松了些。',
    );
  });

  it('skip writes meditEchoTick without changing needs', () => {
    const w = openAt91(0, 'd5');
    plantMedit(w, 0, 80);
    const lin = w.disciples.find((d) => d.id === 'd5')!;
    const before = { ...lin.needs };
    expect(resolveMidSeasonEcho(w, 'skip')).toBeNull();
    expect(lin.needs).toEqual(before);
    expect(w.cultivation?.meditEchoTick).toBe(w.tick);
    expect(w.cultivation?.lastOutcome).toBe('林守拙先照现在这样修。');
    expect(midSeasonChronicle(w)).toBeNull();
  });

  it('priority keeps route > ink > pace > kettle > garden > medit, and mid-season pace displaces unclicked garden', () => {
    const lu = openAt91(0, 'd0');
    plantGarden(lu, 0, 80);
    plantKettle(lu, 0, 80);
    expect(midSeasonChronicle(lu)?.kind).toBe('kettle');
    lu.cultivation!.kettleEchoTick = 40;
    expect(midSeasonChronicle(lu)?.kind).toBe('garden');
    expect(cultivationEntryLabel(lu)).toBe('正在培养陆青崖 · 药圃余韵待定');
    plantPace(lu, 'slow', lu.tick);
    expect(midSeasonChronicle(lu)?.kind).toBe('pace');
    expect(cultivationEntryLabel(lu)).toBe('正在培养陆青崖 · 韵律待定');
    finishCurrentSeason(lu);
    expect(lu.cultivation?.paceEchoTick).toBe(lu.tick);
    expect(lu.cultivation?.gardenEchoTick).toBeUndefined();

    const lin = openAt91(0, 'd5');
    plantKettle(lin, 0, 80);
    plantMedit(lin, 0, 80);
    expect(midSeasonChronicle(lin)?.kind).toBe('kettle');
    expect(cultivationEntryLabel(lin)).toBe('正在培养林守拙 · 廊下习惯待定');
    lin.cultivation!.kettleEchoTick = 40;
    expect(midSeasonChronicle(lin)?.kind).toBe('medit');
    expect(cultivationEntryLabel(lin)).toBe('正在培养林守拙 · 静修室余韵待定');

    const shen = openAt91(0, 'd1');
    plantInk(shen, 'copy', 80);
    plantMedit(shen, 0, 80);
    expect(midSeasonChronicle(shen)?.kind).toBe('ink');
    shen.cultivation!.inkEchoTick = 40;
    plantKettle(shen, 0, 80);
    expect(midSeasonChronicle(shen)?.kind).toBe('kettle');
    shen.cultivation!.kettleEchoTick = 40;
    expect(midSeasonChronicle(shen)?.kind).toBe('medit');

    const dirty = openAt91(0, 'd0');
    plantGarden(dirty, 0, 80);
    plantMedit(dirty, 0, 80);
    plantKettle(dirty, 0, 80);
    plantPace(dirty, 'slow', 80);
    dirty.cultivation!.kettleEchoTick = 1;
    dirty.cultivation!.routeEchoTick = 1;
    dirty.cultivation!.inkEchoTick = 1;
    dirty.cultivation!.paceEchoTick = 1;
    dirty.cultivation!.gardenEchoTick = 1;
    dirty.cultivation!.meditEchoTick = 1;
    expect(midSeasonChronicle(dirty)).toBeNull();
  });

  it('does not prewrite locks at tick 90, init, or untriggered states, and keeps missing-door copy', () => {
    const early = createWorld(0, data);
    expect(early.cultivation).toBeUndefined();
    const at90 = createWorld(0, data);
    advance(at90, 90);
    expect(at90.tick).toBe(90);
    expect(midKeys(at90)).toEqual([]);
    if (at90.cultivation) {
      const parsed = cultivationStateSchema.parse(at90.cultivation);
      expect(parsed.gardenEchoTick).toBeUndefined();
      expect(parsed.meditEchoTick).toBeUndefined();
    }
    const w = openAt91(0, 'd0');
    expect(cultivationEntryLabel(w)).toBe(MISSING_DOOR_LABEL);
    expect(cultivationPanelLines(w).join('\n')).not.toContain('药圃余韵待定');
    expect(cultivationPanelLines(w).join('\n')).not.toContain('静修室余韵待定');
    expect(defaultStartPolicy(w)).toBe('温养');
    const mid = C.cultivation.midEcho;
    expect(mid.kettleCapEnergy).toBe(2);
    expect(mid.kettleCapMood).toBe(3);
    expect(mid.kettleLeaveDrive).toBe(2);
    expect(mid.kettleLeaveEnergy).toBe(3);
    expect(mid.routeCareEnergy).toBe(3);
    expect(mid.routeCareDrive).toBe(3);
    expect(mid.routeShortcutEnergy).toBe(3);
    expect(mid.routeShortcutDrive).toBe(2);
    expect(mid.inkCopyEnergy).toBe(3);
    expect(mid.inkCopyDrive).toBe(3);
    expect(mid.inkRestEnergy).toBe(3);
    expect(mid.inkRestMood).toBe(2);
    expect(mid.paceSlowEnergy).toBe(2);
    expect(mid.paceSlowMood).toBe(3);
    expect(mid.paceFastEnergy).toBe(3);
    expect(mid.paceFastDrive).toBe(3);
    expect(mid.gardenShelfEnergy).toBe(3);
    expect(mid.gardenShelfMood).toBe(3);
    expect(mid.gardenAirEnergy).toBe(2);
    expect(mid.gardenAirMood).toBe(2);
    expect(mid.meditAlignEnergy).toBe(3);
    expect(mid.meditAlignDrive).toBe(3);
    expect(mid.meditLeaveDrive).toBe(2);
    expect(mid.meditLeaveMood).toBe(3);
    expect(inspectSources()).toEqual([]);
    expect(MID_SKIP_HINT).toBe('先照现在这样修。');
    const allowed: MidSeasonEchoId[] = [
      'kettleEcho',
      'routeEcho',
      'inkEcho',
      'paceEcho',
      'gardenEcho',
      'meditEcho',
      'skip',
    ];
    expect(allowed).toHaveLength(7);
  });

  it('appears after a real resolveDiscipleStory write of EV_ECH_GD_01 and EV_ECH_MD_01', () => {
    const gardenWorld = createWorld(0, data);
    playDefault(gardenWorld, 122);
    const gardenRec = gardenWorld.discipleStories?.estate?.echoes?.['EV_ECH_GD_01'];
    expect(gardenRec?.resolvedTick).toBe(121);
    expect(gardenRec?.choice).toBe(0);
    gardenWorld.resources.pill = Math.max(gardenWorld.resources.pill, 20);
    expect(startSeasonCultivation(gardenWorld, 'd0', '温养')).toBeNull();
    gardenWorld.cultivation!.kettleEchoTick = 40;
    expect(midSeasonChronicle(gardenWorld)?.kind).toBe('garden');

    const meditWorld = createWorld(0, data);
    playDefault(meditWorld, 140);
    const meditRec = meditWorld.discipleStories?.estate?.echoes?.['EV_ECH_MD_01'];
    expect(meditRec?.resolvedTick).toBe(139);
    expect(meditRec?.choice).toBe(0);
    meditWorld.resources.pill = Math.max(meditWorld.resources.pill, 20);
    expect(startSeasonCultivation(meditWorld, 'd5', '温养')).toBeNull();
    meditWorld.cultivation!.kettleEchoTick = 40;
    expect(midSeasonChronicle(meditWorld)?.kind).toBe('medit');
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

  it('keeps default 180 hashes and does not write gardenEchoTick or meditEchoTick', () => {
    const rows = [0, 7, 42].map((seed) => {
      const w = createWorld(seed, data);
      playDefault(w, 180);
      const garden = w.discipleStories?.estate?.echoes?.['EV_ECH_GD_01'];
      const medit = w.discipleStories?.estate?.echoes?.['EV_ECH_MD_01'];
      return {
        seed,
        hash: hashWorld(w),
        pills: w.resources.pill,
        midKeys: midKeys(w),
        gardenTick: garden?.resolvedTick,
        gardenChoice: garden?.choice,
        meditTick: medit?.resolvedTick,
        meditChoice: medit?.choice,
      };
    });
    console.log('GARDEN_MEDIT_DEFAULT_180', JSON.stringify(rows));
    for (const row of rows) {
      expect(row.hash).toBe(LAST_DEFAULT_180[row.seed].hash);
      expect(row.pills).toBe(LAST_DEFAULT_180[row.seed].pills);
      expect(row.midKeys).toEqual([]);
      expect(row.gardenTick).toBe(121);
      expect(row.meditTick).toBe(139);
    }
  });

  it('shows kettle then a garden window then pace for 陆青崖 and 白芷, and medit for 林守拙', () => {
    const luRows = [0, 7, 42].map((seed) => {
      const w = createWorld(seed, data);
      playDefault(w, 91);
      let startError = startSeasonCultivation(w, 'd0', '温养');
      const firstStart = startError ? undefined : w.tick;
      let kettleTick: number | undefined;
      let firstMidKind: string | undefined;
      let firstMidTick: number | undefined;
      let sawGardenFirst = false;
      while (!w.cultivation?.followup && w.tick < 240) {
        const mid = midSeasonChronicle(w);
        if (mid && firstMidTick === undefined) {
          firstMidTick = w.tick;
          firstMidKind = mid.kind;
        }
        if (mid?.kind === 'garden') sawGardenFirst = true;
        if (w.discipleStories?.estate?.echoes?.['EV_ECH_GD_01'] && mid?.kind === 'garden')
          sawGardenFirst = true;
        defaultTick(w);
      }
      const firstKeys = midKeys(w);
      const firstFollowup = w.cultivation?.followup?.finishedTick;
      const gardenAt121 = w.discipleStories?.estate?.echoes?.['EV_ECH_GD_01']?.resolvedTick;
      const pillNote = w.cultivation?.followup ? topUpIfNeeded(w) : undefined;
      if (w.cultivation?.followup) startError = resolveFollowup(w, 'continue');
      const secondStart = startError ? undefined : w.tick;
      let gardenFirstTick: number | undefined;
      let gardenLastTick: number | undefined;
      let paceTick: number | undefined;
      let switchedKind: string | undefined;
      let switchedTick: number | undefined;
      const kinds: Array<{ tick: number; kind: string }> = [];
      while (!w.cultivation?.followup && w.tick < 300) {
        const mid = midSeasonChronicle(w);
        if (mid) {
          if (!kinds.length || kinds[kinds.length - 1].kind !== mid.kind)
            kinds.push({ tick: w.tick, kind: mid.kind });
          if (mid.kind === 'garden') {
            gardenFirstTick ??= w.tick;
            gardenLastTick = w.tick;
            expect(mid.hint).toContain('陆青崖');
            expect(mid.text).toContain('陆青崖');
          }
          if (mid.kind === 'pace' && switchedTick === undefined) {
            switchedTick = w.tick;
            switchedKind = mid.kind;
          }
        }
        const rhy = w.discipleStories?.chains.RHY;
        if (rhy?.branches.pace && paceTick === undefined) paceTick = rhy.lastResolved;
        defaultTick(w);
      }
      return {
        seed,
        firstStart,
        firstMidTick,
        firstMidKind,
        sawGardenFirst,
        firstFollowup,
        firstKeys,
        gardenAt121,
        pillNote,
        spendableBeforeTopUpNote: pillNote,
        secondStart,
        startError,
        gardenFirstTick,
        gardenLastTick,
        paceTick,
        switchedTick,
        switchedKind,
        kinds,
        followupTick: w.cultivation?.followup?.finishedTick,
        midKeys: midKeys(w),
        past180: w.tick > 180,
        tick: w.tick,
      };
    });
    console.log('GARDEN_LUQINGYA_SECOND', JSON.stringify(luRows));
    for (const row of luRows) {
      expect(row.startError).toBeNull();
      expect(row.firstMidKind).toBe('kettle');
      expect(row.firstMidTick).toBe(109);
      expect(row.sawGardenFirst).toBe(false);
      expect(row.gardenAt121).toBe(121);
      // 门在 121 完季当步写下；立即「再修」时新季 startTick 也是 121，故当步即可出现。
      expect(row.gardenFirstTick).toBe(121);
      expect(row.gardenLastTick).toBe(144);
      expect(row.switchedTick).toBe(145);
      expect(row.switchedKind).toBe('pace');
      expect(row.followupTick).toBe(151);
      expect(row.midKeys).toEqual(['kettleEchoTick', 'paceEchoTick']);
      expect(row.past180).toBe(false);
    }

    const baiRows = [0, 7, 42].map((seed) => {
      const w = createWorld(seed, data);
      playDefault(w, 91);
      let startError = startSeasonCultivation(w, 'd2', '温养');
      let firstMidKind: string | undefined;
      let firstMidTick: number | undefined;
      while (!w.cultivation?.followup && w.tick < 240) {
        const mid = midSeasonChronicle(w);
        if (mid && firstMidTick === undefined) {
          firstMidTick = w.tick;
          firstMidKind = mid.kind;
          expect(mid.hint).toContain('白芷');
        }
        defaultTick(w);
      }
      const firstKeys = midKeys(w);
      const pillNote = w.cultivation?.followup ? topUpIfNeeded(w) : undefined;
      if (w.cultivation?.followup) startError = resolveFollowup(w, 'continue');
      let gardenFirstTick: number | undefined;
      let gardenLastTick: number | undefined;
      let switchedTick: number | undefined;
      let switchedKind: string | undefined;
      while (!w.cultivation?.followup && w.tick < 300) {
        const mid = midSeasonChronicle(w);
        if (mid?.kind === 'garden') {
          gardenFirstTick ??= w.tick;
          gardenLastTick = w.tick;
          expect(mid.hint).toContain('白芷');
          expect(mid.text).toContain('白芷');
          expect(mid.options[0].label).toContain('白芷');
          for (const bad of BANNED) {
            expect(mid.hint).not.toContain(bad);
            expect(mid.text).not.toContain(bad);
          }
        }
        if (mid?.kind === 'pace' && switchedTick === undefined) {
          switchedTick = w.tick;
          switchedKind = mid.kind;
        }
        defaultTick(w);
      }
      return {
        seed,
        firstMidTick,
        firstMidKind,
        firstKeys,
        pillNote,
        startError,
        gardenFirstTick,
        gardenLastTick,
        switchedTick,
        switchedKind,
        followupTick: w.cultivation?.followup?.finishedTick,
        midKeys: midKeys(w),
        past180: w.tick > 180,
        tick: w.tick,
        name: w.disciples.find((d) => d.id === 'd2')?.name,
      };
    });
    console.log('GARDEN_BAIZHI_SECOND', JSON.stringify(baiRows));
    for (const row of baiRows) {
      expect(row.name).toBe('白芷');
      expect(row.startError).toBeNull();
      expect(row.firstMidKind).toBe('kettle');
      expect(row.firstMidTick).toBe(109);
      // 门在 121 完季当步写下；立即「再修」时新季 startTick 也是 121，故当步即可出现。
      expect(row.gardenFirstTick).toBe(121);
      expect(row.gardenLastTick).toBe(144);
      expect(row.switchedTick).toBe(145);
      expect(row.switchedKind).toBe('pace');
      expect(row.followupTick).toBe(151);
      expect(row.midKeys).toEqual(['kettleEchoTick', 'paceEchoTick']);
      expect(row.past180).toBe(false);
    }

    const linRows = [0, 7, 42].map((seed) => {
      const w = createWorld(seed, data);
      playDefault(w, 91);
      const lin = w.disciples.find((d) => d.id === 'd5')!;
      const lifeBefore = lin.remainingSeasons;
      let startError = startSeasonCultivation(w, 'd5', '温养');
      let firstMidKind: string | undefined;
      let firstMidTick: number | undefined;
      while (!w.cultivation?.followup && w.tick < 240) {
        const mid = midSeasonChronicle(w);
        if (mid && firstMidTick === undefined) {
          firstMidTick = w.tick;
          firstMidKind = mid.kind;
        }
        defaultTick(w);
      }
      const firstKeys = midKeys(w);
      const afterFirst = w.disciples.find((d) => d.id === 'd5')!.remainingSeasons;
      const pillNote = w.cultivation?.followup ? topUpIfNeeded(w) : undefined;
      if (w.cultivation?.followup) startError = resolveFollowup(w, 'continue');
      let meditFirstTick: number | undefined;
      let meditWrite: number | undefined;
      while (!w.cultivation?.followup && w.tick < 300) {
        const rec = w.discipleStories?.estate?.echoes?.['EV_ECH_MD_01'];
        if (rec && meditWrite === undefined) meditWrite = rec.resolvedTick;
        const mid = midSeasonChronicle(w);
        if (mid?.kind === 'medit' && meditFirstTick === undefined)
          meditFirstTick = w.tick;
        defaultTick(w);
      }
      return {
        seed,
        lifeBefore,
        afterFirst,
        firstMidTick,
        firstMidKind,
        firstKeys,
        pillNote,
        startError,
        meditWrite,
        meditFirstTick,
        followupTick: w.cultivation?.followup?.finishedTick,
        midKeys: midKeys(w),
        past180: w.tick > 180,
        tick: w.tick,
      };
    });
    console.log('MEDIT_LINSHUZHUO_SECOND', JSON.stringify(linRows));
    for (const row of linRows) {
      expect(row.startError).toBeNull();
      expect(row.firstMidKind).toBe('kettle');
      expect(row.firstMidTick).toBe(109);
      expect(row.followupTick).toBe(151);
      expect(row.past180).toBe(false);
      expect(row.afterFirst).toBe(row.lifeBefore);
      if (row.seed === 0) {
        // seed 0 再修林守拙时，钱多多在 127 起离山，EV_INK_02 无法结算并占住轻槽，
        // EV_ECH_MD_01 未能在 151 前写下。这是自然局副作用，不是门锁写错。
        expect(row.meditWrite).toBeUndefined();
        expect(row.meditFirstTick).toBeUndefined();
        expect(row.midKeys).toEqual(['kettleEchoTick']);
      } else {
        expect(row.meditWrite).toBe(139);
        expect(row.meditFirstTick).toBe(139);
        expect(row.midKeys).toEqual(['kettleEchoTick', 'meditEchoTick']);
      }
    }
  });
});
