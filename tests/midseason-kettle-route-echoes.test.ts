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
  cultivationUnlocked,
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
const BANNED_NAMES = ['白芙', '白芝', '白苌', '白芜', '白范'] as const;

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
  return found;
}

function plantKettle(
  w: World,
  choice: 0 | 1,
  resolvedTick = w.tick,
  discipleId = 'd0',
) {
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
    discipleId,
  };
}

function plantRoute(
  w: World,
  route: 'care' | 'shortcut',
  lastResolved = w.tick,
) {
  const chain = w.discipleStories?.chains.HRB;
  if (!chain) throw new Error('HRB missing');
  chain.stage = Math.max(chain.stage, 1);
  chain.branches = { ...chain.branches, route };
  const choice = route === 'care' ? 0 : 1;
  if (!chain.choices.length) chain.choices = [choice];
  else chain.choices[0] = choice;
  chain.lastResolved = lastResolved;
}

function startNamed(w: World, id: string, policy: '温养' | '精修' = '温养') {
  w.resources.pill = Math.max(w.resources.pill, 20);
  const err = startSeasonCultivation(w, id, policy);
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
  const expected = `正在培养${active!.name} · 本季剩余 ${Math.max(0, active!.endTick - w.tick)} 步`;
  expect(displayEntryLabel(w)).toBe(expected);
}

function expectDefaultFollowup(w: World, name: string) {
  const panel = followupChronicle(w);
  expect(panel).toBeTruthy();
  expect(panel!.hint).toBe(`${name}一季培养已满`);
  expect(panel!.text).toBe(`${name}睁开眼，等你定下一步。`);
  expect(panel!.options.map((o) => o.id)).toEqual(
    expect.arrayContaining(['continue', 'return']),
  );
  expect(panel!.options.map((o) => o.id)).not.toContain('adviseEcho');
  expect(panel!.options.map((o) => o.id)).not.toContain('declineEcho');
  expect(panel!.options.map((o) => o.id)).not.toContain('kettleEcho');
  expect(panel!.options.map((o) => o.id)).not.toContain('routeEcho');
  expect(panel!.options.map((o) => o.id)).not.toContain('skip');
  expect(panel!.options[0].label).toBe('再修一季');
  expect(panel!.options.at(-1)?.label).toBe('★先回岗位');
}

it('missing kettle or route doors never invent mid-season copy, locks, or a third pending key', () => {
  const w = createWorld(0, data);
  expect(cultivationUnlocked(w)).toBe(false);
  expect(midSeasonChronicle(w)).toBeNull();
  expect(w.cultivation).toBeUndefined();
  unlock(w);
  expect(w.tick).toBe(91);
  const bai = startNamed(w, 'd2');
  expect(bai.name).toBe('白芷');
  expect(midSeasonChronicle(w)).toBeNull();
  expectLiveInProgressLabel(w);
  expect(midKeys(w)).toEqual([]);
  expect(JSON.stringify(w.cultivation)).not.toContain('kettleEchoTick');
  expect(JSON.stringify(w.cultivation)).not.toContain('routeEchoTick');
  w.discipleStories!.lastOutcome = '把盖子扣严，挪到荫处';
  expect(midSeasonChronicle(w)).toBeNull();
  expectLiveInProgressLabel(w);
  plantKettle(w, 0);
  const shown = midSeasonChronicle(w);
  expect(shown?.kind).toBe('kettle');
  expect(shown?.text).toContain('白芷');
  for (const bad of BANNED_NAMES) {
    expect(JSON.stringify(shown)).not.toContain(bad);
  }
});

it('kettle choice 0 and 1 use different copy; kettleEcho writes needs and lock, skip writes only the lock', () => {
  const mid = C.cultivation.midEcho;
  const cap = createWorld(1, data);
  unlock(cap);
  const lu = startNamed(cap, 'd0');
  expect(lu.name).toBe('陆青崖');
  plantKettle(cap, 0, cap.tick, 'd1');
  const capView = midSeasonChronicle(cap)!;
  expect(capView.hint).toBe('陆青崖把廊下习惯带进来');
  expect(capView.hint.length).toBeLessThanOrEqual(16);
  expect(capView.text).toBe(
    '陆青崖入定前，廊下那把扣严的水壶又闪了一下。',
  );
  expect(capView.text.length).toBeLessThanOrEqual(40);
  expect(capView.options.map((o) => o.id)).toEqual(['kettleEcho', 'skip']);
  expect(capView.options[0].label).toBe(
    `把盖子的规矩再守一遍（陆青崖精力-${mid.kettleCapEnergy}，心境+${mid.kettleCapMood}）`,
  );
  expect(capView.options[1].label).toBe('★先照现在这样修');
  expect(capView.options[1].default).toBe(true);
  const energy = lu.needs.energy;
  const mood = lu.needs.mood;
  const drive = lu.needs.drive;
  expect(resolveMidSeasonEcho(cap, 'kettleEcho')).toBeNull();
  expect(lu.needs.energy).toBe(energy - mid.kettleCapEnergy);
  expect(lu.needs.mood).toBe(mood + mid.kettleCapMood);
  expect(lu.needs.drive).toBe(drive);
  expect(cap.cultivation?.kettleEchoTick).toBe(cap.tick);
  expect(cap.cultivation?.routeEchoTick).toBeUndefined();
  expect(cap.cultivation?.lastOutcome).toBe(
    '陆青崖把廊下扣壶的规矩又守了一遍，心境稳了些。',
  );
  expect(midSeasonChronicle(cap)).toBeNull();
  expectLiveInProgressLabel(cap);

  const leave = createWorld(2, data);
  unlock(leave);
  const bai = startNamed(leave, 'd2');
  expect(bai.name).toBe('白芷');
  plantKettle(leave, 1);
  const leaveView = midSeasonChronicle(leave)!;
  expect(leaveView.text).toBe(
    '白芷入定前，廊下那把没人来取的水壶又闪了一下。',
  );
  expect(leaveView.options[0].label).toBe(
    `由它去，先把这口气沉住（白芷道心-${mid.kettleLeaveDrive}，精力+${mid.kettleLeaveEnergy}）`,
  );
  const bEnergy = bai.needs.energy;
  const bMood = bai.needs.mood;
  const bDrive = bai.needs.drive;
  expect(resolveMidSeasonEcho(leave, 'kettleEcho')).toBeNull();
  expect(bai.needs.energy).toBe(bEnergy + mid.kettleLeaveEnergy);
  expect(bai.needs.drive).toBe(bDrive - mid.kettleLeaveDrive);
  expect(bai.needs.mood).toBe(bMood);
  expect(leave.cultivation?.lastOutcome).toBe(
    '白芷没去管那壶，先把这口气沉住，力气倒是回来些。',
  );
  for (const bad of BANNED_NAMES) {
    expect(leave.cultivation?.lastOutcome).not.toContain(bad);
    expect(JSON.stringify(leaveView)).not.toContain(bad);
  }

  const skipped = createWorld(3, data);
  unlock(skipped);
  const target = startNamed(skipped, 'd2');
  plantKettle(skipped, 0);
  const before = structuredClone(target.needs);
  expect(resolveMidSeasonEcho(skipped, 'skip')).toBeNull();
  expect(target.needs).toEqual(before);
  expect(skipped.cultivation?.kettleEchoTick).toBe(skipped.tick);
  expect(skipped.cultivation?.routeEchoTick).toBeUndefined();
  expect(skipped.cultivation?.lastOutcome).toBe('白芷先照现在这样修。');
  expect(midSeasonChronicle(skipped)).toBeNull();
});

it('a kettle settled after the season started but before finish still appears', () => {
  const w = createWorld(4, data);
  unlock(w);
  startNamed(w, 'd0');
  const startTick = w.cultivation!.active!.startTick;
  go(w, 5);
  expect(w.tick).toBeGreaterThan(startTick);
  expect(midSeasonChronicle(w)).toBeNull();
  plantKettle(w, 0, w.tick);
  expect(w.discipleStories!.estate!.echoes['EV_ECH_DM_01'].resolvedTick).toBeGreaterThan(
    startTick,
  );
  expect(midSeasonChronicle(w)?.kind).toBe('kettle');
});

it('unclicked finishSeason writes the kettle lock without changing settlement or followup, abort writes nothing', () => {
  const w = createWorld(5, data);
  unlock(w);
  startNamed(w, 'd0');
  plantKettle(w, 0);
  const resultBefore = w.cultivation?.lastOutcome;
  finishCurrentSeason(w);
  expect(w.cultivation?.kettleEchoTick).toBe(w.tick);
  expect(w.cultivation?.routeEchoTick).toBeUndefined();
  expect(w.cultivation?.followup?.resultText).toMatch(/^陆青崖本季温养结束/);
  expect(w.cultivation?.followup?.resultText).not.toContain(
    '先照现在这样修',
  );
  expect(w.cultivation?.lastOutcome).toBe(resultBefore);
  expectDefaultFollowup(w, '陆青崖');
  expect(midSeasonChronicle(w)).toBeNull();

  const aborting = createWorld(6, data);
  unlock(aborting);
  const d = startNamed(aborting, 'd0');
  plantKettle(aborting, 1);
  d.remainingSeasons = 0;
  tickSeasonCultivation(aborting);
  expect(aborting.cultivation?.active).toBeUndefined();
  expect(aborting.cultivation?.followup).toBeUndefined();
  expect(aborting.cultivation?.history.at(-1)?.resultText).toBe(
    '陆青崖未能完成本季培养。',
  );
  expect(midKeys(aborting)).toEqual([]);
  d.remainingSeasons = 8;
  startNamed(aborting, 'd0');
  expect(midSeasonChronicle(aborting)?.kind).toBe('kettle');
});

it('林守拙 walking 温养 only receives the existing +1 lifespan season', () => {
  const w = createWorld(8, data);
  unlock(w);
  const lin = w.disciples.find((d) => d.id === 'd5')!;
  expect(lin.name).toBe('林守拙');
  const life = lin.lifespanSeasons;
  const remain = lin.remainingSeasons;
  startNamed(w, 'd5');
  plantKettle(w, 0);
  expect(lin.lifespanSeasons).toBe(life + C.cultivation.policies.温养.lifespanSeasons);
  expect(lin.remainingSeasons).toBe(
    remain + C.cultivation.policies.温养.lifespanSeasons,
  );
  expect(C.cultivation.policies.温养.lifespanSeasons).toBe(1);
  expect(w.cultivation?.active?.lifespanGranted).toBe(1);
  finishCurrentSeason(w);
  expect(w.cultivation?.followup?.resultText).toContain('寿元 +1 季');
  expect(lin.lifespanSeasons).toBe(life + 1);
});

it('route doors require a consistent HRB first segment and a 苏小禾 or 钱多多 mentee', () => {
  const mid = C.cultivation.midEcho;
  const none = createWorld(9, data);
  unlock(none);
  startNamed(none, 'd3');
  expect(midSeasonChronicle(none)).toBeNull();
  expectLiveInProgressLabel(none);
  plantRoute(none, 'care');
  none.discipleStories!.chains.HRB.choices[0] = 1;
  expect(midSeasonChronicle(none)).toBeNull();
  expectLiveInProgressLabel(none);

  const bai = createWorld(10, data);
  unlock(bai);
  startNamed(bai, 'd2');
  plantRoute(bai, 'care');
  expect(midSeasonChronicle(bai)).toBeNull();
  expectLiveInProgressLabel(bai);
  plantKettle(bai, 0);
  expect(midSeasonChronicle(bai)?.kind).toBe('kettle');
  expect(midSeasonChronicle(bai)?.text).toContain('白芷');

  const lu = createWorld(11, data);
  unlock(lu);
  startNamed(lu, 'd0');
  plantRoute(lu, 'shortcut');
  expect(midSeasonChronicle(lu)).toBeNull();

  const care = createWorld(12, data);
  unlock(care);
  const he = startNamed(care, 'd3');
  expect(he.name).toBe('苏小禾');
  plantRoute(care, 'care');
  const careView = midSeasonChronicle(care)!;
  expect(careView.kind).toBe('route');
  expect(careView.hint).toBe('苏小禾还记着翻晒路数');
  expect(careView.hint.length).toBeLessThanOrEqual(16);
  expect(careView.text).toBe(
    '苏小禾坐下来，药架上那把湿叶的潮气还没散尽。',
  );
  expect(careView.text.length).toBeLessThanOrEqual(40);
  expect(careView.options[0].label).toBe(
    `按翻晒的路数再理一遍气（苏小禾精力-${mid.routeCareEnergy}，道心+${mid.routeCareDrive}）`,
  );
  const e0 = he.needs.energy;
  const d0 = he.needs.drive;
  expect(resolveMidSeasonEcho(care, 'routeEcho')).toBeNull();
  expect(he.needs.energy).toBe(e0 - mid.routeCareEnergy);
  expect(he.needs.drive).toBe(d0 + mid.routeCareDrive);
  expect(care.cultivation?.routeEchoTick).toBe(care.tick);
  expect(care.cultivation?.kettleEchoTick).toBeUndefined();
  expect(care.cultivation?.lastOutcome).toBe(
    '苏小禾按翻晒的路数把气又理了一遍，道心稳了些。',
  );

  const short = createWorld(13, data);
  unlock(short);
  const qian = startNamed(short, 'd4');
  expect(qian.name).toBe('钱多多');
  plantRoute(short, 'shortcut');
  const shortView = midSeasonChronicle(short)!;
  expect(shortView.hint).toBe('钱多多还记着省力路数');
  expect(shortView.options[0].label).toBe(
    `按省力的路数把呼吸放短（钱多多精力+${mid.routeShortcutEnergy}，道心-${mid.routeShortcutDrive}）`,
  );
  const qe = qian.needs.energy;
  const qd = qian.needs.drive;
  expect(resolveMidSeasonEcho(short, 'skip')).toBeNull();
  expect(qian.needs.energy).toBe(qe);
  expect(qian.needs.drive).toBe(qd);
  expect(short.cultivation?.routeEchoTick).toBe(short.tick);
  expect(short.cultivation?.kettleEchoTick).toBeUndefined();
  expect(short.cultivation?.lastOutcome).toBe('钱多多先照现在这样修。');
  expect(midSeasonChronicle(short)).toBeNull();
});

it('when both doors hold for 苏小禾, route wins this season and kettle waits for the next', () => {
  const w = createWorld(14, data);
  unlock(w);
  startNamed(w, 'd3');
  plantKettle(w, 0);
  plantRoute(w, 'care');
  const view = midSeasonChronicle(w)!;
  expect(view.kind).toBe('route');
  expect(view.options.map((o) => o.id)).toEqual(['routeEcho', 'skip']);
  expect(displayEntryLabel(w)).toBe('正在培养苏小禾 · 药架路数待定');
  expect(resolveMidSeasonEcho(w, 'skip')).toBeNull();
  expect(w.cultivation?.routeEchoTick).toBe(w.tick);
  expect(w.cultivation?.kettleEchoTick).toBeUndefined();
  expect(midSeasonChronicle(w)).toBeNull();
  expectLiveInProgressLabel(w);
  finishCurrentSeason(w);
  expect(w.cultivation?.kettleEchoTick).toBeUndefined();
  expectDefaultFollowup(w, '苏小禾');
  expect(resolveFollowup(w, 'continue')).toBeNull();
  expect(w.cultivation?.active?.discipleId).toBe('d3');
  expect(midSeasonChronicle(w)?.kind).toBe('kettle');
  expect(displayEntryLabel(w)).toBe('正在培养苏小禾 · 廊下习惯待定');
  expect(w.cultivation?.kettleEchoTick).toBeUndefined();
});

it('dirty locks hide both items; mismatched resolve ids leave the save untouched', () => {
  const w = createWorld(15, data);
  unlock(w);
  startNamed(w, 'd3');
  plantKettle(w, 1);
  plantRoute(w, 'shortcut');
  const before = structuredClone(w);
  expect(resolveMidSeasonEcho(w, 'kettleEcho')).toBe('此项已不可用');
  expect(hashOf(w)).toBe(hashOf(before));
  expect(resolveMidSeasonEcho(w, 'routeEcho')).toBeNull();
  const locked = createWorld(16, data);
  unlock(locked);
  startNamed(locked, 'd2');
  plantKettle(locked, 0);
  locked.cultivation!.kettleEchoTick = 1;
  locked.cultivation!.routeEchoTick = 1;
  expect(midSeasonChronicle(locked)).toBeNull();
  expectLiveInProgressLabel(locked);
  const frozen = structuredClone(locked);
  expect(resolveMidSeasonEcho(locked, 'skip')).toBe('此项已不可用');
  expect(resolveMidSeasonEcho(locked, 'kettleEcho')).toBe('此项已不可用');
  expect(hashOf(locked)).toBe(hashOf(frozen));
  const idle = createWorld(17, data);
  unlock(idle);
  expect(resolveMidSeasonEcho(idle, 'skip')).toBe('此项已不可用');
  expect(idle.cultivation?.kettleEchoTick).toBeUndefined();
});

it('real EV_ECH_DM_01 and EV_HRB_01 resolutions can open the mid-season doors', () => {
  const kettleWorld = createWorld(18, data);
  playDefault(kettleWorld, 91);
  startNamed(kettleWorld, 'd0');
  let kettleStoryTick: number | undefined;
  let seen = false;
  while (kettleWorld.tick < 240 && !seen) {
    const echo = kettleWorld.discipleStories?.estate?.echoes?.['EV_ECH_DM_01'];
    if (echo && (echo.choice === 0 || echo.choice === 1))
      kettleStoryTick = echo.resolvedTick;
    if (midSeasonChronicle(kettleWorld)?.kind === 'kettle') {
      seen = true;
      break;
    }
    if (kettleWorld.cultivation?.followup) {
      expect(resolveFollowup(kettleWorld, 'return')).toBeNull();
      if (kettleStoryTick) startNamed(kettleWorld, 'd0');
    }
    defaultTick(kettleWorld);
  }
  expect(kettleStoryTick, 'real DM_01').toBeTruthy();
  expect(seen, 'kettle mid-season after real DM_01').toBe(true);
  expect(resolveMidSeasonEcho(kettleWorld, 'skip')).toBeNull();
  expect(kettleWorld.cultivation?.kettleEchoTick).toBe(kettleWorld.tick);

  const routeWorld = createWorld(19, data);
  let hrbTick: number | undefined;
  let hrbChoice: number | undefined;
  while (routeWorld.tick < 240 && hrbTick === undefined) {
    defaultTick(routeWorld);
    const chain = routeWorld.discipleStories?.chains.HRB;
    if (
      chain &&
      chain.stage >= 1 &&
      chain.branches.route &&
      chain.choices[0] !== undefined
    ) {
      hrbTick = chain.lastResolved;
      hrbChoice = chain.choices[0];
    }
  }
  expect(hrbTick, 'real HRB_01').toBeTruthy();
  if (routeWorld.cultivation?.followup)
    expect(resolveFollowup(routeWorld, 'return')).toBeNull();
  startNamed(routeWorld, 'd3');
  const routeView = midSeasonChronicle(routeWorld);
  expect(routeView?.kind).toBe('route');
  expect(routeView?.hint).toMatch(/翻晒路数|省力路数/);
  expect(hrbChoice === 0 || hrbChoice === 1).toBe(true);
});

it('offline expiry closes a pending mid-season item with the default lock and leaves followup unpicked', () => {
  const w = createWorld(20, data);
  unlock(w);
  const d = startNamed(w, 'd2');
  plantKettle(w, 0);
  applyOffline(w, C.cultivation.durationSteps + 2, 123456);
  expect(w.cultivation?.active).toBeUndefined();
  expect(w.cultivation?.followup).toBeTruthy();
  expect(w.cultivation?.kettleEchoTick).toBe(w.cultivation?.followup?.finishedTick);
  expect(w.cultivation?.routeEchoTick).toBeUndefined();
  expect(w.cultivation?.followup?.resultText).toMatch(/^白芷本季温养结束/);
  expect(w.cultivation?.followup?.resultText).not.toContain('先照现在这样修');
  expect(w.cultivation?.lastOutcome).not.toBe('白芷先照现在这样修。');
  expectDefaultFollowup(w, '白芷');
});

it('resolveFollowup keep-alive paths stay intact, and mid-season ids never go through it', () => {
  const w = createWorld(21, data);
  unlock(w);
  startNamed(w, 'd2');
  plantKettle(w, 0);
  finishCurrentSeason(w);
  expect(w.cultivation?.kettleEchoTick).toBeTruthy();
  expectDefaultFollowup(w, '白芷');
  const panel = followupChronicle(w)!;
  expect(panel.options.map((o) => o.id)).toEqual(['continue', 'return']);
  expect(resolveFollowup(w, 'return')).toBeNull();
  expect(w.cultivation?.followup).toBeUndefined();

  const src = readFileSync('src/app/main.ts', 'utf8');
  expect(src).toContain('data-mid-echo');
  expect(src).toContain('resolveMidSeasonEcho');
  expect(src).toContain("id === 'return' ? 'return' : 'continue'");
  expect(src).not.toMatch(/resolveFollowup\([^\)]*kettleEcho/);
  expect(src).not.toMatch(/resolveFollowup\([^\)]*routeEcho/);
  expect(src).not.toMatch(
    /escape\(o\.label\)\.slice|o\.label\.slice|o\.label\.substr/,
  );
  expect(src).toContain('营造手札');
  expect(src).toContain('一季培养');
});

it('keeps missing-door display sentences, midEcho numbers, and name bans, and does not prewrite locks', () => {
  const w = createWorld(0, data);
  expect(displayEntryLabel(w)).toBe('一季培养将在第 4 轮开放');
  expect(guestPanelText(w)).toBe('');
  expect(defaultStartPolicy(w)).toBe('温养');
  advance(w, 90);
  expect(w.tick).toBe(90);
  expect(w.cultivation?.kettleEchoTick).toBeUndefined();
  expect(w.cultivation?.routeEchoTick).toBeUndefined();
  unlock(createWorld(0, data));
  const fresh = createWorld(22, data);
  unlock(fresh);
  startNamed(fresh, 'd0');
  expect(cultivationPanelLines(fresh)[0]).toBe(displayEntryLabel(fresh));
  expect(displayEntryLabel(fresh)).toMatch(/^正在培养陆青崖 · 本季剩余 \d+ 步$/);
  const mid = C.cultivation.midEcho;
  expect(mid).toEqual({
    kettleCapEnergy: 2,
    kettleCapMood: 3,
    kettleLeaveDrive: 2,
    kettleLeaveEnergy: 3,
    routeCareEnergy: 3,
    routeCareDrive: 3,
    routeShortcutEnergy: 3,
    routeShortcutDrive: 2,
  });
  expect(C.cultivation.guest.adviseEchoEnergy).toBe(2);
  expect(C.cultivation.guest.declineEchoMood).toBe(3);
  expect(C.cultivation.guest.staySteps).toBe(30);
  expect(C.cultivation.durationSteps).toBe(30);
  const files = [
    'src/sim/cultivation.ts',
    'src/display/cultivation.ts',
    'src/app/main.ts',
    'data/balance.json',
  ];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    expect(text).not.toContain('静养');
    for (const bad of BANNED_NAMES) expect(text, file).not.toContain(bad);
  }
  const tests = readFileSync(
    'tests/midseason-kettle-route-echoes.test.ts',
    'utf8',
  );
  expect(tests).toContain('白芷');
  const restored = migrate(snapshot(createWorld(0, data), 1)).world;
  expect(restored.cultivation?.kettleEchoTick).toBeUndefined();
  expect(restored.cultivation?.routeEchoTick).toBeUndefined();
  const stories = readFileSync('data/disciple-stories.json');
  expect(createHash('sha256').update(stories).digest('hex')).toBe(
    '1c0cd48552a4ee5f1cc0084d9d217f77d5eb71cdf5e536e4e0fea6025fbd7c50',
  );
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
    expect(midKeys(w)).toEqual([]);
    expect(w.cultivation?.followup).toBeUndefined();
    expect(w.cultivation?.active).toBeUndefined();
    return {
      seed,
      hash180: hashOf(w),
      pills: w.resources.pill,
      midKeys: midKeys(w),
      guest: w.cultivation?.guest.status,
    };
  });
  console.log('MIDSEASON_DEFAULT_0_7_42', JSON.stringify(defaults));
  expect(defaults.every((r) => r.hash180 === LAST_DEFAULT_180[r.seed])).toBe(
    true,
  );
  expect(defaults.map((r) => r.pills)).toEqual([7, 9, 7]);
});

it('reports natural 陆青崖 first-season kettle traces and a seed-7 苏小禾 route season', () => {
  const first = [0, 7, 42].map((seed) => {
    const w = createWorld(seed, data);
    playDefault(w, 91);
    const startError = startSeasonCultivation(w, 'd0', '温养');
    const started = startError ? undefined : w.tick;
    let echoTick: number | undefined;
    let echoChoice: number | undefined;
    let midFirstTick: number | undefined;
    let midKind: string | undefined;
    let midHint: string | undefined;
    let preempted = false;
    const midTicks: number[] = [];
    while (!w.cultivation?.followup && w.tick < 240) {
      const echo = w.discipleStories?.estate?.echoes?.['EV_ECH_DM_01'];
      if (echo && echoTick === undefined) {
        echoTick = echo.resolvedTick;
        echoChoice = echo.choice;
      }
      const mid = midSeasonChronicle(w);
      if (mid) {
        midTicks.push(w.tick);
        if (midFirstTick === undefined) {
          midFirstTick = w.tick;
          midKind = mid.kind;
          midHint = mid.hint;
        }
        if (mid.kind === 'route') preempted = true;
      }
      defaultTick(w);
    }
    const panel = followupChronicle(w);
    const row = {
      seed,
      started,
      startError,
      echoTick,
      echoChoice,
      midFirstTick,
      midKind,
      midHint,
      midTicks: midTicks.slice(0, 3),
      midSeen: midTicks.length,
      preempted,
      followupTick: w.cultivation?.followup?.finishedTick,
      followupText: panel?.text,
      followupIds: panel?.options.map((o) => o.id),
      resultText: w.cultivation?.followup?.resultText,
      midKeys: midKeys(w),
      kettleEchoTick: w.cultivation?.kettleEchoTick,
      routeEchoTick: w.cultivation?.routeEchoTick,
      past180: w.tick > 180,
      tick: w.tick,
      reason: midFirstTick
        ? undefined
        : !echoTick
          ? '居舍余韵尚未结算'
          : startError
            ? `未能开季：${startError}`
            : !w.cultivation?.followup
              ? '尚未完季'
              : '余韵已结算但中途项未出现',
    };
    return row;
  });
  console.log('MIDSEASON_LUQINGYA_FIRST', JSON.stringify(first));
  for (const row of first) {
    expect(row.startError).toBeNull();
    if (row.followupText) expect(row.followupText).toBe('陆青崖睁开眼，等你定下一步。');
    expect(row.preempted).toBe(false);
    expect(row.routeEchoTick).toBeUndefined();
  }

  const w = createWorld(7, data);
  playDefault(w, 91);
  expect(startSeasonCultivation(w, 'd0', '温养')).toBeNull();
  while (!w.cultivation?.followup && w.tick < 240) defaultTick(w);
  if (w.cultivation?.followup) resolveFollowup(w, 'return');
  let hrb: { tick?: number; route?: string; choice?: number } = {};
  const chain = w.discipleStories?.chains.HRB;
  if (chain && chain.stage >= 1) {
    hrb = {
      tick: chain.lastResolved,
      route: chain.branches.route,
      choice: chain.choices[0],
    };
  } else {
    while (w.tick < 240 && hrb.tick === undefined) {
      defaultTick(w);
      const c = w.discipleStories?.chains.HRB;
      if (c && c.stage >= 1 && c.branches.route) {
        hrb = {
          tick: c.lastResolved,
          route: c.branches.route,
          choice: c.choices[0],
        };
      }
    }
  }
  w.resources.pill = Math.max(w.resources.pill, 20);
  const startError = startSeasonCultivation(w, 'd3', '温养');
  const started = startError ? undefined : w.tick;
  let midFirstTick: number | undefined;
  let midKind: string | undefined;
  let midHint: string | undefined;
  while (!w.cultivation?.followup && w.tick < 300) {
    const mid = midSeasonChronicle(w);
    if (mid && midFirstTick === undefined) {
      midFirstTick = w.tick;
      midKind = mid.kind;
      midHint = mid.hint;
    }
    defaultTick(w);
  }
  const panel = followupChronicle(w);
  const routeRow = {
    hrb,
    started,
    startError,
    midFirstTick,
    midKind,
    midHint,
    followupTick: w.cultivation?.followup?.finishedTick,
    followupText: panel?.text,
    followupIds: panel?.options.map((o) => o.id),
    midKeys: midKeys(w),
    kettleEchoTick: w.cultivation?.kettleEchoTick,
    routeEchoTick: w.cultivation?.routeEchoTick,
    past180: w.tick > 180,
    tick: w.tick,
    reason: midFirstTick
      ? undefined
      : !hrb.tick
        ? 'HRB_01 尚未结算'
        : startError
          ? `未能开季：${startError}`
          : 'HRB 已结算但药架项未出现',
  };
  console.log('MIDSEASON_SEED7_SUXIAOHE_ROUTE', JSON.stringify(routeRow));
  expect(w.disciples.find((d) => d.id === 'd3')?.name).toBe('苏小禾');
});
