import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadData } from '../src/sim/data';
import { applyOffline } from '../src/sim/offline';
import { CONFIG as C } from '../src/sim/config';
import {
  advance,
  createWorld,
  defaultOption,
  resolveEvent,
  step,
  type World,
} from '../src/sim/world';
import {
  followupChronicle,
  midSeasonChronicle,
  resolveFollowup,
  resolveGuestEvent,
  resolveMidSeasonEcho,
  startSeasonCultivation,
  tickSeasonCultivation,
} from '../src/sim/cultivation';
import {
  cultivationEntryLabel as displayEntryLabel,
  cultivationPanelLines,
  defaultStartPolicy,
  guestPanelText,
} from '../src/display/cultivation';
import { resolveDiscipleStory } from '../src/sim/disciple-stories';
import { migrate, snapshot } from '../src/save';

const data = loadData();
const hashOf = (w: World) =>
  createHash('sha256').update(JSON.stringify(w)).digest('hex');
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
const LAST_DEFAULT_180: Record<number, string> = {
  0: '545310ca42d8b16079855ff372bab55094c2fed8f7511f20587eca8515614383',
  7: 'f8d67054c3e286967fb890c18dfde040f386cd1f9264029cf49e9914f0459c35',
  42: '46af1ec0a75ede94acd20120b16b26755b5a597656f23c211facd844c24c2b42',
};
const BANNED_NAMES = ['白芙', '白芝', '白茣', '白苄', '白苎', '白芿', '白苧'] as const;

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

function midKeys(w: World) {
  const found: string[] = [];
  if (w.cultivation?.kettleEchoTick !== undefined) found.push('kettleEchoTick');
  if (w.cultivation?.routeEchoTick !== undefined) found.push('routeEchoTick');
  if (w.cultivation?.inkEchoTick !== undefined) found.push('inkEchoTick');
  if (w.cultivation?.paceEchoTick !== undefined) found.push('paceEchoTick');
  return found;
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

function plantInk(w: World, ink: 'copy' | 'rest', lastResolved = w.tick) {
  const chain = ensureEstate(w).chains.INK;
  chain.stage = Math.max(chain.stage, 1);
  chain.branches = { ...chain.branches, ink };
  const choice = ink === 'copy' ? 0 : 1;
  if (!chain.choices.length) chain.choices = [choice];
  else chain.choices[0] = choice;
  chain.lastResolved = lastResolved;
}

function plantPace(w: World, pace: 'slow' | 'fast', lastResolved = w.tick) {
  const chain = w.discipleStories?.chains.RHY;
  if (!chain) throw new Error('RHY missing');
  chain.stage = Math.max(chain.stage, 1);
  chain.branches = { ...chain.branches, pace };
  const choice = pace === 'slow' ? 0 : 1;
  if (!chain.choices.length) chain.choices = [choice];
  else chain.choices[0] = choice;
  chain.lastResolved = lastResolved;
}

function plantRoute(w: World, route: 'care' | 'shortcut', lastResolved = w.tick) {
  const chain = w.discipleStories?.chains.HRB;
  if (!chain) throw new Error('HRB missing');
  chain.stage = Math.max(chain.stage, 1);
  chain.branches = { ...chain.branches, route };
  const choice = route === 'care' ? 0 : 1;
  if (!chain.choices.length) chain.choices = [choice];
  else chain.choices[0] = choice;
  chain.lastResolved = lastResolved;
}

function plantKettle(
  w: World,
  choice: 0 | 1,
  resolvedTick = w.tick,
  discipleId = 'd0',
) {
  const estate = ensureEstate(w);
  estate.echoes['EV_ECH_DM_01'] = { choice, resolvedTick, discipleId };
}

function startNamed(w: World, id: string) {
  w.resources.pill = Math.max(w.resources.pill, 20);
  const err = startSeasonCultivation(w, id, '温养');
  expect(err, `start ${id}`).toBeNull();
  return w.disciples.find((d) => d.id === id)!;
}

function finishCurrentSeason(w: World) {
  const active = w.cultivation?.active;
  expect(active).toBeTruthy();
  w.tick = active!.endTick;
  tickSeasonCultivation(w);
  expect(w.cultivation?.followup).toBeTruthy();
}

function expectLiveInProgressLabel(w: World) {
  const active = w.cultivation?.active;
  expect(active).toBeTruthy();
  expect(displayEntryLabel(w)).toBe(
    `正在培养${active!.name} · 本季剩余 ${Math.max(0, active!.endTick - w.tick)} 步`,
  );
}

function expectDefaultFollowup(w: World, name: string) {
  const panel = followupChronicle(w);
  expect(panel).toBeTruthy();
  expect(panel!.text).toBe(`${name}睁开眼，等你定下一步。`);
  expect(panel!.options.map((o) => o.id)).toEqual(
    expect.arrayContaining(['continue', 'return']),
  );
  expect(panel!.options.map((o) => o.id)).not.toContain('inkEcho');
  expect(panel!.options.map((o) => o.id)).not.toContain('paceEcho');
}

it('missing or contradictory ink/pace doors never invent mid-season copy or locks', () => {
  const w = createWorld(0, data);
  unlock(w);
  const bai = startNamed(w, 'd2');
  expect(bai.name).toBe('白芷');
  expect(midSeasonChronicle(w)).toBeNull();
  expectLiveInProgressLabel(w);
  expect(midKeys(w)).toEqual([]);
  w.discipleStories!.lastOutcome = '他把那页重新誊平';
  expect(midSeasonChronicle(w)).toBeNull();
  const estate = ensureEstate(w);
  estate.chains.INK.stage = 1;
  estate.chains.INK.branches = { page: 'tell' };
  estate.chains.INK.choices = [0, 0];
  estate.chains.INK.lastResolved = w.tick;
  expect(midSeasonChronicle(w)).toBeNull();
  ;(w.discipleStories!.chains as unknown as Record<string, unknown>).INK = {
    stage: 1,
    branches: { ink: 'copy' },
    choices: [0],
    lastResolved: w.tick,
  };
  expect(midSeasonChronicle(w)).toBeNull();
  expectLiveInProgressLabel(w);
  plantPace(w, 'slow');
  const shown = midSeasonChronicle(w);
  expect(shown?.kind).toBe('pace');
  expect(shown?.text).toContain('白芷');
  for (const bad of BANNED_NAMES) {
    expect(JSON.stringify(shown)).not.toContain(bad);
  }
});

it('ink copy and rest use different copy; inkEcho writes needs and lock, skip writes only the lock', () => {
  const mid = C.cultivation.midEcho;
  const copy = createWorld(1, data);
  unlock(copy);
  const shen = startNamed(copy, 'd1');
  expect(shen.name).toBe('沈墨');
  plantInk(copy, 'copy');
  const copyView = midSeasonChronicle(copy)!;
  expect(copyView.kind).toBe('ink');
  expect(copyView.hint).toBe('沈墨还记着誊平那页');
  expect(copyView.hint.length).toBeLessThanOrEqual(16);
  expect(copyView.text).toBe('沈墨坐下后，未干的那一页又在案上摊开。');
  expect(copyView.text.length).toBeLessThanOrEqual(40);
  expect(copyView.options.map((o) => o.id)).toEqual(['inkEcho', 'skip']);
  expect(copyView.options[0].label).toBe(
    `按誊平那页的办法再理一遍气（沈墨精力-${mid.inkCopyEnergy}，道心+${mid.inkCopyDrive}）`,
  );
  const energy = shen.needs.energy;
  const drive = shen.needs.drive;
  const mood = shen.needs.mood;
  expect(resolveMidSeasonEcho(copy, 'inkEcho')).toBeNull();
  expect(shen.needs.energy).toBe(energy - mid.inkCopyEnergy);
  expect(shen.needs.drive).toBe(drive + mid.inkCopyDrive);
  expect(shen.needs.mood).toBe(mood);
  expect(copy.cultivation?.inkEchoTick).toBe(copy.tick);
  expect(copy.cultivation?.paceEchoTick).toBeUndefined();
  expect(copy.cultivation?.lastOutcome).toBe(
    '沈墨按誊平那页的办法把气又理了一遍，道心稳了些。',
  );
  expect(midSeasonChronicle(copy)).toBeNull();
  expect(displayEntryLabel(copy)).toMatch(/^正在培养沈墨 · 本季剩余 /);

  const rest = createWorld(2, data);
  unlock(rest);
  const qian = startNamed(rest, 'd4');
  expect(qian.name).toBe('钱多多');
  plantInk(rest, 'rest');
  const restView = midSeasonChronicle(rest)!;
  expect(restView.hint).toBe('钱多多还记着把墨盖上');
  expect(restView.text).toBe('钱多多坐下后，那锭已经盖上的墨还在案上。');
  expect(restView.options[0].label).toBe(
    `先把墨盖上，歇这一口气（钱多多精力+${mid.inkRestEnergy}，心境-${mid.inkRestMood}）`,
  );
  const qe = qian.needs.energy;
  const qm = qian.needs.mood;
  const qd = qian.needs.drive;
  expect(resolveMidSeasonEcho(rest, 'skip')).toBeNull();
  expect(qian.needs.energy).toBe(qe);
  expect(qian.needs.mood).toBe(qm);
  expect(qian.needs.drive).toBe(qd);
  expect(rest.cultivation?.inkEchoTick).toBe(rest.tick);
  expect(rest.cultivation?.routeEchoTick).toBeUndefined();
  expect(rest.cultivation?.lastOutcome).toBe('钱多多先照现在这样修。');
  expect(midSeasonChronicle(rest)).toBeNull();
});

it('ink does not appear for 白芷, 陆青崖 or 苏小禾, even when INK is recorded', () => {
  for (const id of ['d2', 'd0', 'd3'] as const) {
    const w = createWorld(3, data);
    unlock(w);
    const d = startNamed(w, id);
    if (id === 'd2') expect(d.name).toBe('白芷');
    plantInk(w, 'copy');
    expect(midSeasonChronicle(w)?.kind).not.toBe('ink');
  }
});

it('an ink lastResolved after the season started but before finish still appears', () => {
  const w = createWorld(4, data);
  unlock(w);
  startNamed(w, 'd1');
  const startTick = w.cultivation!.active!.startTick;
  go(w, 5);
  expect(midSeasonChronicle(w)).toBeNull();
  plantInk(w, 'copy', w.tick);
  expect(w.discipleStories!.estate!.chains.INK.lastResolved).toBeGreaterThan(
    startTick,
  );
  expect(midSeasonChronicle(w)?.kind).toBe('ink');
});

it('unclicked finishSeason writes only the ink lock; abort writes nothing and the next season can still show it', () => {
  const w = createWorld(5, data);
  unlock(w);
  startNamed(w, 'd1');
  plantInk(w, 'copy');
  const prior = w.cultivation?.lastOutcome;
  finishCurrentSeason(w);
  expect(w.cultivation?.inkEchoTick).toBe(w.tick);
  expect(w.cultivation?.paceEchoTick).toBeUndefined();
  expect(w.cultivation?.followup?.resultText).toMatch(/^沈墨本季温养结束/);
  expect(w.cultivation?.followup?.resultText).not.toContain('先照现在这样修');
  expect(w.cultivation?.lastOutcome).toBe(prior);
  expectDefaultFollowup(w, '沈墨');

  const aborting = createWorld(6, data);
  unlock(aborting);
  const d = startNamed(aborting, 'd1');
  plantInk(aborting, 'rest');
  d.remainingSeasons = 0;
  tickSeasonCultivation(aborting);
  expect(aborting.cultivation?.history.at(-1)?.resultText).toBe(
    '沈墨未能完成本季培养。',
  );
  expect(midKeys(aborting)).toEqual([]);
  d.remainingSeasons = 8;
  startNamed(aborting, 'd1');
  expect(midSeasonChronicle(aborting)?.kind).toBe('ink');
});

it('pace slow and fast use different copy, and cover 陆青崖 plus 白芷', () => {
  const mid = C.cultivation.midEcho;
  const slow = createWorld(8, data);
  unlock(slow);
  const lu = startNamed(slow, 'd0');
  expect(lu.name).toBe('陆青崖');
  plantPace(slow, 'slow');
  const slowView = midSeasonChronicle(slow)!;
  expect(slowView.kind).toBe('pace');
  expect(slowView.hint).toBe('陆青崖还记着慢半拍');
  expect(slowView.hint.length).toBeLessThanOrEqual(16);
  expect(slowView.text).toBe('陆青崖入定前，空壶上那慢半拍又响了一下。');
  expect(slowView.text.length).toBeLessThanOrEqual(40);
  expect(slowView.options[0].label).toBe(
    `按慢半拍再数一遍（陆青崖精力-${mid.paceSlowEnergy}，心境+${mid.paceSlowMood}）`,
  );
  const e0 = lu.needs.energy;
  const m0 = lu.needs.mood;
  expect(resolveMidSeasonEcho(slow, 'paceEcho')).toBeNull();
  expect(lu.needs.energy).toBe(e0 - mid.paceSlowEnergy);
  expect(lu.needs.mood).toBe(m0 + mid.paceSlowMood);
  expect(slow.cultivation?.paceEchoTick).toBe(slow.tick);
  expect(slow.cultivation?.lastOutcome).toBe(
    '陆青崖按慢半拍把数又走了一遍，心境稳了些。',
  );

  const fast = createWorld(9, data);
  unlock(fast);
  const bai = startNamed(fast, 'd2');
  expect(bai.name).toBe('白芷');
  plantPace(fast, 'fast');
  const fastView = midSeasonChronicle(fast)!;
  expect(fastView.hint).toBe('白芷还记着快一遍');
  expect(fastView.text).toBe('白芷入定前，那口抢上去的快拍又响了一下。');
  expect(fastView.options[0].label).toBe(
    `按快拍把这口气走完（白芷精力-${mid.paceFastEnergy}，道心+${mid.paceFastDrive}）`,
  );
  const be = bai.needs.energy;
  const bd = bai.needs.drive;
  expect(resolveMidSeasonEcho(fast, 'paceEcho')).toBeNull();
  expect(bai.needs.energy).toBe(be - mid.paceFastEnergy);
  expect(bai.needs.drive).toBe(bd + mid.paceFastDrive);
  expect(fast.cultivation?.lastOutcome).toBe(
    '白芷按快拍把这口气走完，道心倒是提了些。',
  );
  for (const bad of BANNED_NAMES) {
    expect(fast.cultivation?.lastOutcome).not.toContain(bad);
  }

  const skipped = createWorld(10, data);
  unlock(skipped);
  const target = startNamed(skipped, 'd2');
  plantPace(skipped, 'slow');
  const before = structuredClone(target.needs);
  expect(resolveMidSeasonEcho(skipped, 'skip')).toBeNull();
  expect(target.needs).toEqual(before);
  expect(skipped.cultivation?.paceEchoTick).toBe(skipped.tick);
  expect(skipped.cultivation?.inkEchoTick).toBeUndefined();
  expect(skipped.cultivation?.lastOutcome).toBe('白芷先照现在这样修。');
});

it('pace does not appear for 沈墨, 苏小禾, 钱多多 or 林守拙, even when RHY is recorded', () => {
  for (const id of ['d1', 'd3', 'd4', 'd5'] as const) {
    const w = createWorld(11, data);
    unlock(w);
    startNamed(w, id);
    plantPace(w, 'slow');
    expect(midSeasonChronicle(w)?.kind).not.toBe('pace');
  }
  const bad = createWorld(12, data);
  unlock(bad);
  startNamed(bad, 'd0');
  const rhy = bad.discipleStories!.chains.RHY;
  rhy.stage = 1;
  rhy.branches = { answer: 'listen' };
  rhy.choices = [0, 0];
  rhy.lastResolved = bad.tick;
  expect(midSeasonChronicle(bad)).toBeNull();
  rhy.branches = { pace: 'slow' };
  rhy.choices[0] = 1;
  expect(midSeasonChronicle(bad)).toBeNull();
});

it('priority: 钱多多 shows route over ink, 沈墨 shows ink over kettle, 陆青崖 shows pace over kettle', () => {
  const qian = createWorld(13, data);
  unlock(qian);
  startNamed(qian, 'd4');
  plantRoute(qian, 'care');
  plantInk(qian, 'copy');
  expect(midSeasonChronicle(qian)?.kind).toBe('route');
  expect(displayEntryLabel(qian)).toBe('正在培养钱多多 · 药架路数待定');
  expect(resolveMidSeasonEcho(qian, 'skip')).toBeNull();
  expect(qian.cultivation?.routeEchoTick).toBe(qian.tick);
  expect(qian.cultivation?.inkEchoTick).toBeUndefined();
  expect(midSeasonChronicle(qian)).toBeNull();
  finishCurrentSeason(qian);
  expect(qian.cultivation?.inkEchoTick).toBeUndefined();
  expectDefaultFollowup(qian, '钱多多');
  expect(resolveFollowup(qian, 'continue')).toBeNull();
  expect(midSeasonChronicle(qian)?.kind).toBe('ink');
  expect(displayEntryLabel(qian)).toBe('正在培养钱多多 · 墨路待定');

  const shen = createWorld(14, data);
  unlock(shen);
  startNamed(shen, 'd1');
  plantInk(shen, 'copy');
  plantKettle(shen, 0);
  expect(midSeasonChronicle(shen)?.kind).toBe('ink');
  expect(displayEntryLabel(shen)).toBe('正在培养沈墨 · 墨路待定');

  const lu = createWorld(15, data);
  unlock(lu);
  startNamed(lu, 'd0');
  plantPace(lu, 'slow');
  plantKettle(lu, 0);
  expect(midSeasonChronicle(lu)?.kind).toBe('pace');
  expect(displayEntryLabel(lu)).toBe('正在培养陆青崖 · 韵律待定');
  expect(resolveMidSeasonEcho(lu, 'skip')).toBeNull();
  expect(lu.cultivation?.paceEchoTick).toBe(lu.tick);
  expect(lu.cultivation?.kettleEchoTick).toBeUndefined();

  const first = createWorld(16, data);
  unlock(first);
  startNamed(first, 'd0');
  plantKettle(first, 0);
  expect(midSeasonChronicle(first)?.kind).toBe('kettle');
  expect(displayEntryLabel(first)).toBe('正在培养陆青崖 · 廊下习惯待定');
});

it('dirty four locks hide every mid-season item; mismatched ids leave the save untouched', () => {
  const w = createWorld(17, data);
  unlock(w);
  startNamed(w, 'd4');
  plantInk(w, 'copy');
  const before = structuredClone(w);
  expect(resolveMidSeasonEcho(w, 'paceEcho')).toBe('此项已不可用');
  expect(hashOf(w)).toBe(hashOf(before));
  const locked = createWorld(18, data);
  unlock(locked);
  startNamed(locked, 'd2');
  plantPace(locked, 'slow');
  plantKettle(locked, 0);
  locked.cultivation!.kettleEchoTick = 1;
  locked.cultivation!.routeEchoTick = 1;
  locked.cultivation!.inkEchoTick = 1;
  locked.cultivation!.paceEchoTick = 1;
  expect(midSeasonChronicle(locked)).toBeNull();
  expectLiveInProgressLabel(locked);
  const frozen = structuredClone(locked);
  expect(resolveMidSeasonEcho(locked, 'skip')).toBe('此项已不可用');
  expect(resolveMidSeasonEcho(locked, 'paceEcho')).toBe('此项已不可用');
  expect(hashOf(locked)).toBe(hashOf(frozen));
});

it('real EV_INK_01 and EV_RHY_01 resolutions can open the mid-season doors', () => {
  const inkWorld = createWorld(19, data);
  playDefault(inkWorld, 91);
  startNamed(inkWorld, 'd1');
  let inkTick: number | undefined;
  let seen = false;
  while (inkWorld.tick < 240 && !seen) {
    const chain = inkWorld.discipleStories?.estate?.chains.INK;
    if (chain && chain.stage >= 1 && chain.branches.ink)
      inkTick = chain.lastResolved;
    if (midSeasonChronicle(inkWorld)?.kind === 'ink') {
      seen = true;
      break;
    }
    if (inkWorld.cultivation?.followup) {
      expect(resolveFollowup(inkWorld, 'return')).toBeNull();
      if (inkTick) startNamed(inkWorld, 'd1');
    }
    defaultTick(inkWorld);
  }
  expect(inkTick, 'real INK_01').toBeTruthy();
  expect(seen, 'ink mid-season after real INK_01').toBe(true);
  expect(resolveMidSeasonEcho(inkWorld, 'skip')).toBeNull();

  const paceWorld = createWorld(20, data);
  let rhyTick: number | undefined;
  while (paceWorld.tick < 240 && rhyTick === undefined) {
    defaultTick(paceWorld);
    const chain = paceWorld.discipleStories?.chains.RHY;
    if (chain && chain.stage >= 1 && chain.branches.pace)
      rhyTick = chain.lastResolved;
  }
  expect(rhyTick, 'real RHY_01').toBeTruthy();
  expect(rhyTick).toBeGreaterThan(121);
  startNamed(paceWorld, 'd2');
  expect(paceWorld.disciples.find((d) => d.id === 'd2')?.name).toBe('白芷');
  expect(midSeasonChronicle(paceWorld)?.kind).toBe('pace');
});

it('offline expiry closes a pending ink item with the default lock and leaves followup unpicked', () => {
  const w = createWorld(21, data);
  unlock(w);
  startNamed(w, 'd1');
  plantInk(w, 'copy');
  applyOffline(w, C.cultivation.durationSteps + 2, 123456);
  expect(w.cultivation?.active).toBeUndefined();
  expect(w.cultivation?.followup).toBeTruthy();
  expect(w.cultivation?.inkEchoTick).toBe(w.cultivation?.followup?.finishedTick);
  expect(w.cultivation?.paceEchoTick).toBeUndefined();
  expect(w.cultivation?.followup?.resultText).toMatch(/^沈墨本季温养结束/);
  expect(w.cultivation?.followup?.resultText).not.toContain('先照现在这样修');
  expectDefaultFollowup(w, '沈墨');
});

it('wiring keeps mid-season ids out of resolveFollowup and does not prewrite locks', () => {
  const src = readFileSync('src/app/main.ts', 'utf8');
  expect(src).toContain('data-mid-echo');
  expect(src).toContain('resolveMidSeasonEcho');
  expect(src).toContain('inkEcho');
  expect(src).toContain('paceEcho');
  expect(src).toContain("id === 'return' ? 'return' : 'continue'");
  expect(src).not.toMatch(/resolveFollowup\([^\)]*inkEcho/);
  expect(src).not.toMatch(/resolveFollowup\([^\)]*paceEcho/);
  expect(src).not.toMatch(
    /escape\(o\.label\)\.slice|o\.label\.slice|o\.label\.substr/,
  );
  expect(src).toContain('营造手札');
  expect(src).toContain('一季培养');
  const fresh = createWorld(0, data);
  expect(displayEntryLabel(fresh)).toBe('一季培养将在第 4 轮开放');
  expect(guestPanelText(fresh)).toBe('');
  expect(defaultStartPolicy(fresh)).toBe('温养');
  advance(fresh, 90);
  expect(fresh.cultivation?.inkEchoTick).toBeUndefined();
  expect(fresh.cultivation?.paceEchoTick).toBeUndefined();
  const mid = C.cultivation.midEcho;
  expect(mid.kettleCapEnergy).toBe(2);
  expect(mid.routeShortcutDrive).toBe(2);
  expect(mid.inkCopyEnergy).toBe(3);
  expect(mid.inkCopyDrive).toBe(3);
  expect(mid.inkRestEnergy).toBe(3);
  expect(mid.inkRestMood).toBe(2);
  expect(mid.paceSlowEnergy).toBe(2);
  expect(mid.paceSlowMood).toBe(3);
  expect(mid.paceFastEnergy).toBe(3);
  expect(mid.paceFastDrive).toBe(3);
  expect(C.cultivation.guest.adviseEchoEnergy).toBe(2);
  expect(C.cultivation.durationSteps).toBe(30);
  for (const file of [
    'src/sim/cultivation.ts',
    'src/display/cultivation.ts',
    'src/app/main.ts',
    'data/balance.json',
  ]) {
    const text = readFileSync(file, 'utf8');
    expect(text).not.toContain('静养');
    for (const bad of BANNED_NAMES) expect(text, file).not.toContain(bad);
  }
  const tests = readFileSync('tests/midseason-ink-pace-echoes.test.ts', 'utf8');
  expect(tests).toContain('白芷');
  const old = readFileSync('tests/midseason-kettle-route-echoes.test.ts', 'utf8');
  expect(old).toContain('白苌');
  expect(old).toContain('白芜');
  expect(old).toContain('白范');
  const restored = migrate(snapshot(createWorld(0, data), 1)).world;
  expect(restored.cultivation?.inkEchoTick).toBeUndefined();
  expect(restored.cultivation?.paceEchoTick).toBeUndefined();
  const stories = readFileSync('data/disciple-stories.json');
  expect(createHash('sha256').update(stories).digest('hex')).toBe(
    '1c0cd48552a4ee5f1cc0084d9d217f77d5eb71cdf5e536e4e0fea6025fbd7c50',
  );
  const idle = createWorld(22, data);
  unlock(idle);
  startNamed(idle, 'd0');
  expect(cultivationPanelLines(idle)[0]).toBe(displayEntryLabel(idle));
});

it('first 90 steps and short offline stay on the pre-split hashes; default 180 stays on the last accepted values', () => {
  for (const seed of [0, 7, 42] as const) {
    const early = createWorld(seed, data);
    advance(early, 90);
    expect(hashOf(early)).toBe(PRE_SPLIT[seed].a90);
    const off = createWorld(seed, data);
    applyOffline(off, 2, 123456);
    expect(hashOf(off)).toBe(PRE_SPLIT[seed].off);
  }
  const defaults = [0, 7, 42].map((seed) => {
    const w = createWorld(seed, data);
    playDefault(w, 180);
    expect(hashOf(w)).toBe(LAST_DEFAULT_180[seed]);
    expect(w.cultivation?.inkEchoTick).toBeUndefined();
    expect(w.cultivation?.paceEchoTick).toBeUndefined();
    return {
      seed,
      hash180: hashOf(w),
      pills: w.resources.pill,
      midKeys: midKeys(w),
      ink: w.discipleStories?.estate?.chains.INK.branches.ink,
      pace: w.discipleStories?.chains.RHY.branches.pace,
      guest: w.cultivation?.guest.status,
    };
  });
  console.log('INKPACE_DEFAULT_0_7_42', JSON.stringify(defaults));
  expect(defaults.map((r) => r.pills)).toEqual([7, 9, 7]);
});

it('reports natural 沈墨 first-season ink, 陆青崖 second-season pace, and 钱多多 route-then-ink traces', () => {
  const shenRows = [0, 7, 42].map((seed) => {
    const w = createWorld(seed, data);
    playDefault(w, 91);
    const startError = startSeasonCultivation(w, 'd1', '温养');
    const started = startError ? undefined : w.tick;
    let inkTick: number | undefined;
    let inkBranch: string | undefined;
    let midFirstTick: number | undefined;
    let midKind: string | undefined;
    while (!w.cultivation?.followup && w.tick < 240) {
      const chain = w.discipleStories?.estate?.chains.INK;
      if (chain?.branches.ink && inkTick === undefined) {
        inkTick = chain.lastResolved;
        inkBranch = chain.branches.ink;
      }
      const mid = midSeasonChronicle(w);
      if (mid && midFirstTick === undefined) {
        midFirstTick = w.tick;
        midKind = mid.kind;
      }
      defaultTick(w);
    }
    const panel = followupChronicle(w);
    return {
      seed,
      started,
      startError,
      inkTick,
      inkBranch,
      midFirstTick,
      midKind,
      followupTick: w.cultivation?.followup?.finishedTick,
      followupText: panel?.text,
      followupIds: panel?.options.map((o) => o.id),
      midKeys: midKeys(w),
      past180: w.tick > 180,
      tick: w.tick,
    };
  });
  console.log('INKPACE_SHENMO_FIRST', JSON.stringify(shenRows));
  for (const row of shenRows) {
    expect(row.startError).toBeNull();
    if (row.followupText)
      expect(row.followupText).toBe('沈墨睁开眼，等你定下一步。');
  }

  const luRows = [0, 7, 42].map((seed) => {
    const w = createWorld(seed, data);
    playDefault(w, 91);
    let startError = startSeasonCultivation(w, 'd0', '温养');
    const firstStart = startError ? undefined : w.tick;
    let kettleTick: number | undefined;
    let firstMidKind: string | undefined;
    let firstMidTick: number | undefined;
    while (!w.cultivation?.followup && w.tick < 240) {
      const mid = midSeasonChronicle(w);
      if (mid && firstMidTick === undefined) {
        firstMidTick = w.tick;
        firstMidKind = mid.kind;
      }
      if (w.discipleStories?.estate?.echoes?.['EV_ECH_DM_01'] && !kettleTick)
        kettleTick = w.discipleStories.estate.echoes['EV_ECH_DM_01'].resolvedTick;
      defaultTick(w);
    }
    const firstFollowup = w.cultivation?.followup?.finishedTick;
    const firstKeys = midKeys(w);
    let pillNote: string | undefined;
    if (w.cultivation?.followup) {
      const spendable =
        w.resources.pill - C.cultivation.foundationReservePills;
      if (spendable < C.cultivation.policies.温养.pill) {
        pillNote = `再修前 spendable=${spendable}，已补丹`;
        w.resources.pill = Math.max(w.resources.pill, 20);
      }
      startError = resolveFollowup(w, 'continue');
    }
    const secondStart = startError ? undefined : w.tick;
    let rhyTick: number | undefined;
    let rhyBranch: string | undefined;
    let secondMidTick: number | undefined;
    let secondMidKind: string | undefined;
    while (!w.cultivation?.followup && w.tick < 300) {
      const rhy = w.discipleStories?.chains.RHY;
      if (rhy?.branches.pace && rhyTick === undefined) {
        rhyTick = rhy.lastResolved;
        rhyBranch = rhy.branches.pace;
      }
      const mid = midSeasonChronicle(w);
      if (mid && secondMidTick === undefined) {
        secondMidTick = w.tick;
        secondMidKind = mid.kind;
      }
      defaultTick(w);
    }
    const panel = followupChronicle(w);
    return {
      seed,
      firstStart,
      kettleTick,
      firstMidTick,
      firstMidKind,
      firstFollowup,
      firstKeys,
      pillNote,
      secondStart,
      startError,
      rhyTick,
      rhyBranch,
      secondMidTick,
      secondMidKind,
      followupTick: w.cultivation?.followup?.finishedTick,
      followupText: panel?.text,
      midKeys: midKeys(w),
      past180: w.tick > 180,
      tick: w.tick,
    };
  });
  console.log('INKPACE_LUQINGYA_SECOND', JSON.stringify(luRows));

  const qianRows = [0, 7, 42].map((seed) => {
    const w = createWorld(seed, data);
    playDefault(w, 91);
    let startError = startSeasonCultivation(w, 'd4', '温养');
    const firstStart = startError ? undefined : w.tick;
    let firstMidTick: number | undefined;
    let firstMidKind: string | undefined;
    let hrbTick: number | undefined;
    let inkTick: number | undefined;
    while (!w.cultivation?.followup && w.tick < 240) {
      const hrb = w.discipleStories?.chains.HRB;
      if (hrb?.branches.route && hrbTick === undefined)
        hrbTick = hrb.lastResolved;
      const ink = w.discipleStories?.estate?.chains.INK;
      if (ink?.branches.ink && inkTick === undefined)
        inkTick = ink.lastResolved;
      const mid = midSeasonChronicle(w);
      if (mid && firstMidTick === undefined) {
        firstMidTick = w.tick;
        firstMidKind = mid.kind;
      }
      defaultTick(w);
    }
    const firstKeys = midKeys(w);
    let pillNote: string | undefined;
    if (w.cultivation?.followup) {
      expect(resolveFollowup(w, 'return')).toBeNull();
      const spendable =
        w.resources.pill - C.cultivation.foundationReservePills;
      if (spendable < C.cultivation.policies.温养.pill) {
        pillNote = `第二季前 spendable=${spendable}，已补丹`;
        w.resources.pill = Math.max(w.resources.pill, 20);
      }
      startError = startSeasonCultivation(w, 'd4', '温养');
    }
    const secondStart = startError ? undefined : w.tick;
    let secondMidTick: number | undefined;
    let secondMidKind: string | undefined;
    while (!w.cultivation?.followup && w.tick < 300) {
      const mid = midSeasonChronicle(w);
      if (mid && secondMidTick === undefined) {
        secondMidTick = w.tick;
        secondMidKind = mid.kind;
      }
      defaultTick(w);
    }
    const panel = followupChronicle(w);
    return {
      seed,
      firstStart,
      hrbTick,
      inkTick,
      firstMidTick,
      firstMidKind,
      firstKeys,
      pillNote,
      secondStart,
      startError,
      secondMidTick,
      secondMidKind,
      followupTick: w.cultivation?.followup?.finishedTick,
      followupText: panel?.text,
      midKeys: midKeys(w),
      past180: w.tick > 180,
      tick: w.tick,
    };
  });
  console.log('INKPACE_QIANDUODUO_ROUTE_THEN_INK', JSON.stringify(qianRows));
  expect(qianRows[0].firstMidKind).toBe('route');
});
