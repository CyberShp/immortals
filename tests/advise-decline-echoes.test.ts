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
  assignGuestTutee,
  followupChronicle,
  resolveFollowup,
  resolveGuestEvent,
  startSeasonCultivation,
  tickSeasonCultivation,
} from '../src/sim/cultivation';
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
const ECHO_KEYS = [
  'advisedId',
  'advisedTick',
  'adviseEchoTick',
  'declineEchoTick',
] as const;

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

function waitForGuest(w: World, id: string, limit = 400) {
  for (let i = 0; i < limit; i++) {
    if (w.cultivation?.guestEvent?.definitionId === id)
      return w.cultivation.guestEvent;
    step(w);
    const story = w.discipleStories?.pending;
    if (story) resolveDiscipleStory(w, story.id, 0);
    flush(w);
  }
  return w.cultivation?.guestEvent?.definitionId === id
    ? w.cultivation.guestEvent
    : undefined;
}

function acceptAndTutor(w: World, id: string) {
  expect(resolveGuestEvent(w, 'EV_GST_01', 0), 'GST_01').toBe(true);
  const b = waitForGuest(w, 'EV_GST_02');
  expect(b, 'GST_02').toBeTruthy();
  expect(resolveGuestEvent(w, 'EV_GST_02', 1)).toBe(true);
  expect(assignGuestTutee(w, id)).toBeNull();
}

function advise(w: World, id: string) {
  unlock(w);
  const a = waitForGuest(w, 'EV_GST_01');
  expect(a, 'GST_01').toBeTruthy();
  acceptAndTutor(w, id);
  const ev = waitForGuest(w, 'EV_GST_03');
  expect(ev, 'GST_03').toBeTruthy();
  expect(resolveGuestEvent(w, 'EV_GST_03', 1)).toBe(true);
}

function finishCurrentSeason(w: World) {
  const active = w.cultivation?.active;
  expect(active).toBeTruthy();
  w.tick = active!.endTick;
  tickSeasonCultivation(w);
  expect(w.cultivation?.followup).toBeTruthy();
}

function echoKeys(w: World) {
  const g = w.cultivation?.guest as Record<string, unknown> | undefined;
  const found: string[] = [];
  for (const k of ECHO_KEYS)
    if (g && k in g && g[k] !== undefined) found.push(k);
  return found;
}

function expectDefaultFollowupText(
  panel: NonNullable<ReturnType<typeof followupChronicle>>,
) {
  expect(panel.hint).toMatch(/一季培养已满$/);
  expect(panel.text).toMatch(/睁开眼，等你定下一步。$/);
  expect(panel.options.map((o) => o.id)).not.toContain('adviseEcho');
  expect(panel.options.map((o) => o.id)).not.toContain('declineEcho');
  expect(panel.options[0].id).toBe('continue');
  expect(panel.options[0].label).toBe('再修一季');
  expect(panel.options.at(-1)?.id).toBe('return');
  expect(panel.options.at(-1)?.label).toBe('★先回岗位');
}

it('GST_03 option 1 writes advised fields only when the tutee is still living, without changing immediate effects', () => {
  const w = createWorld(7, data);
  unlock(w);
  const a = waitForGuest(w, 'EV_GST_01');
  expect(a).toBeTruthy();
  acceptAndTutor(w, 'd2');
  const ev = waitForGuest(w, 'EV_GST_03');
  expect(ev).toBeTruthy();
  const bai = w.disciples.find((d) => d.id === 'd2')!;
  expect(bai.name).toBe('白芷');
  const energy = bai.needs.energy;
  const drive = bai.needs.drive;
  const outcomeTick = w.tick;
  expect(resolveGuestEvent(w, 'EV_GST_03', 1)).toBe(true);
  expect(w.cultivation?.guest.advisedId).toBe('d2');
  expect(w.cultivation?.guest.advisedTick).toBe(outcomeTick);
  expect(w.cultivation?.guest.tutoredId).toBe('d2');
  expect(w.cultivation?.guest.status).toBe('departed');
  expect(bai.needs.energy).toBe(
    energy - C.cultivation.guest.farewellTutorEnergy,
  );
  expect(bai.needs.drive).toBe(drive + C.cultivation.guest.farewellDrive);
  expect(w.cultivation?.lastOutcome).toBe(
    '他谢过仍走，又叮嘱了白芷一句；白芷费了些精神，道心却稳了些。',
  );
  expect(JSON.stringify(w.cultivation)).not.toContain('白芙');
  expect(JSON.stringify(w.cultivation)).not.toContain('白芝');
});

it('GST_03 option 0, expiry and offline never write advised fields', () => {
  const sent = createWorld(7, data);
  unlock(sent);
  const a = waitForGuest(sent, 'EV_GST_01');
  expect(a).toBeTruthy();
  acceptAndTutor(sent, 'd2');
  expect(waitForGuest(sent, 'EV_GST_03')).toBeTruthy();
  expect(resolveGuestEvent(sent, 'EV_GST_03', 0)).toBe(true);
  expect(echoKeys(sent)).toEqual([]);
  expect(sent.cultivation?.lastOutcome).toContain('山路还远，有缘再访');

  const due = createWorld(7, data);
  unlock(due);
  const a2 = waitForGuest(due, 'EV_GST_01');
  expect(a2).toBeTruthy();
  acceptAndTutor(due, 'd3');
  expect(waitForGuest(due, 'EV_GST_03')).toBeTruthy();
  go(due, C.scheduler.autoResolveSteps + 1);
  expect(due.flags['done:EV_GST_03']).toBeDefined();
  expect(echoKeys(due)).toEqual([]);
  expect(due.cultivation?.lastOutcome).toContain('山路还远，有缘再访');
  expect(due.cultivation?.lastOutcome).not.toContain('费了些精神');

  const off = createWorld(7, data);
  unlock(off);
  const a3 = waitForGuest(off, 'EV_GST_01');
  expect(a3).toBeTruthy();
  acceptAndTutor(off, 'd2');
  expect(waitForGuest(off, 'EV_GST_03')).toBeTruthy();
  applyOffline(off, 2, 123456);
  expect(off.cultivation?.guest.status).toBe('departed');
  expect(echoKeys(off)).toEqual([]);
  expect(off.cultivation?.lastOutcome).toContain('山路还远，有缘再访');
});

it('a tutee who has left or has no remaining seasons at settle does not get advised fields, and falls back to the existing lingering farewell', () => {
  const gone = createWorld(7, data);
  unlock(gone);
  const a = waitForGuest(gone, 'EV_GST_01');
  expect(a).toBeTruthy();
  acceptAndTutor(gone, 'd3');
  expect(waitForGuest(gone, 'EV_GST_03')).toBeTruthy();
  gone.disciples = gone.disciples.filter((d) => d.id !== 'd3');
  expect(resolveGuestEvent(gone, 'EV_GST_03', 1)).toBe(true);
  expect(echoKeys(gone)).toEqual([]);
  expect(gone.cultivation?.lastOutcome).toBe('他谢过仍走，山路还远。');

  const spent = createWorld(7, data);
  unlock(spent);
  const a2 = waitForGuest(spent, 'EV_GST_01');
  expect(a2).toBeTruthy();
  acceptAndTutor(spent, 'd2');
  expect(waitForGuest(spent, 'EV_GST_03')).toBeTruthy();
  const bai = spent.disciples.find((d) => d.id === 'd2')!;
  bai.remainingSeasons = 0;
  const energy = bai.needs.energy;
  expect(resolveGuestEvent(spent, 'EV_GST_03', 1)).toBe(true);
  expect(echoKeys(spent)).toEqual([]);
  expect(bai.needs.energy).toBe(energy);
  expect(spent.cultivation?.lastOutcome).toBe(
    '他谢过仍走，临行又叮嘱了白芷一句。',
  );
});

it('an old save with a forged lastOutcome but no advised fields keeps the existing followup panel', () => {
  const w = createWorld(7, data);
  unlock(w);
  w.resources.pill = 20;
  expect(startSeasonCultivation(w, 'd2', '温养')).toBeNull();
  finishCurrentSeason(w);
  w.cultivation!.lastOutcome =
    '他谢过仍走，又叮嘱了白芷一句；白芷费了些精神，道心却稳了些。';
  w.cultivation!.guest = { status: 'departed', tutoredId: 'd2' };
  const panel = followupChronicle(w)!;
  expectDefaultFollowupText(panel);
  expect(panel.hint).toBe('白芷一季培养已满');
  expect(panel.text).toBe('白芷睁开眼，等你定下一步。');
  expect(panel.options.map((o) => o.id)).not.toContain('adviseEcho');
});

it('a followup that finishes on or before the advice tick stays on the live panel, and a later write cannot rewrite it', () => {
  const w = createWorld(7, data);
  unlock(w);
  const a = waitForGuest(w, 'EV_GST_01');
  expect(a).toBeTruthy();
  acceptAndTutor(w, 'd2');
  w.resources.pill = 20;
  expect(startSeasonCultivation(w, 'd2', '温养')).toBeNull();
  finishCurrentSeason(w);
  const opened = structuredClone(followupChronicle(w));
  expectDefaultFollowupText(opened!);
  expect(opened!.text).toBe('白芷睁开眼，等你定下一步。');
  const finished = w.cultivation!.followup!.finishedTick;
  const ev = waitForGuest(w, 'EV_GST_03');
  expect(ev).toBeTruthy();
  expect(resolveGuestEvent(w, 'EV_GST_03', 1)).toBe(true);
  expect(w.cultivation?.guest.advisedId).toBe('d2');
  expect(w.cultivation?.guest.advisedTick).toBeGreaterThanOrEqual(finished);
  expect(w.cultivation?.guest.adviseEchoTick).not.toBe(finished);
  const after = followupChronicle(w)!;
  expect(after.text).toBe(opened!.text);
  expect(after.options.map((o) => o.id)).toEqual(
    opened!.options.map((o) => o.id),
  );
  expect(after.text).toBe('白芷睁开眼，等你定下一步。');
  expect(after.options.map((o) => o.id)).not.toContain('adviseEcho');
});

it.each([
  ['d2', '白芷'],
  ['d3', '苏小禾'],
] as const)(
  'the advised disciple %s (%s) sees the advise echo on the next finished season',
  (id, name) => {
    const w = createWorld(7, data);
    advise(w, id);
    expect(w.disciples.find((d) => d.id === id)?.name).toBe(name);
    expect(name).not.toBe('白芙');
    expect(name).not.toBe('白芝');
    w.resources.pill = 20;
    expect(startSeasonCultivation(w, id, '温养', '闲云吐纳法')).toBeNull();
    const started = w.cultivation!.active!;
    finishCurrentSeason(w);
    expect(w.cultivation?.followup?.finishedTick).toBeGreaterThan(
      w.cultivation!.guest.advisedTick!,
    );
    expect(w.cultivation?.guest.adviseEchoTick).toBe(
      w.cultivation?.followup?.finishedTick,
    );
    const panel = followupChronicle(w)!;
    expect(panel.hint).toBe(`${name}一季培养已满`);
    expect(panel.hint.length).toBeLessThanOrEqual(16);
    expect(panel.text).toBe(`${name}睁开眼，裴问舟那句叮嘱还在耳边。`);
    expect(panel.text.length).toBeLessThanOrEqual(40);
    expect(panel.options.map((o) => o.id)).toEqual([
      'continue',
      'switch',
      'adviseEcho',
      'return',
    ]);
    expect(panel.options.find((o) => o.id === 'adviseEcho')?.label).toBe(
      `按叮嘱再默一遍再修（付 2 丹，${name}精力-2，道心+3）`,
    );
    expect(panel.options.find((o) => o.id === 'adviseEcho')?.default).toBe(
      false,
    );
    expect(panel.options.find((o) => o.id === 'return')?.default).toBe(true);
    expect(JSON.stringify(panel)).not.toContain('白芙');
    expect(JSON.stringify(panel)).not.toContain('白芝');
    expect(JSON.stringify(panel)).not.toContain('静养');

    if (id === 'd2') {
      const d = w.disciples.find((x) => x.id === id)!;
      const energy = d.needs.energy;
      const drive = d.needs.drive;
      const seasons = d.remainingSeasons;
      expect(resolveFollowup(w, 'adviseEcho')).toBeNull();
      expect(w.cultivation?.followup).toBeUndefined();
      expect(w.cultivation?.active?.discipleId).toBe(id);
      expect(w.cultivation?.active?.policy).toBe('温养');
      expect(w.cultivation?.active?.technique).toBe('闲云吐纳法');
      expect(d.needs.energy).toBe(energy - 2);
      expect(d.needs.drive).toBe(drive + 3);
      expect(d.remainingSeasons).toBe(seasons + (started.lifespanGranted ?? 0));
      expect(w.cultivation?.lastOutcome).toBe(
        '白芷依着叮嘱又默了一遍，呼吸沉了些，道心也稳了些。',
      );
    } else {
      const d = w.disciples.find((x) => x.id === id)!;
      const energy = d.needs.energy;
      const drive = d.needs.drive;
      expect(resolveFollowup(w, 'continue')).toBeNull();
      expect(d.needs.energy).toBe(energy);
      expect(d.needs.drive).toBe(drive);
      finishCurrentSeason(w);
      const later = followupChronicle(w)!;
      expectDefaultFollowupText(later);
      expect(later.text).toBe(`${name}睁开眼，等你定下一步。`);
    }
  },
);

it('return and switch on an advise-echo panel do not apply the echo needs, and the fork does not return next season', () => {
  const ret = createWorld(7, data);
  advise(ret, 'd2');
  ret.resources.pill = 20;
  expect(startSeasonCultivation(ret, 'd2', '温养')).toBeNull();
  finishCurrentSeason(ret);
  const d = ret.disciples.find((x) => x.id === 'd2')!;
  const energy = d.needs.energy;
  const drive = d.needs.drive;
  expect(resolveFollowup(ret, 'return')).toBeNull();
  expect(d.needs.energy).toBe(energy);
  expect(d.needs.drive).toBe(drive);
  expect(ret.cultivation?.followup).toBeUndefined();
  expect(startSeasonCultivation(ret, 'd2', '温养')).toBeNull();
  finishCurrentSeason(ret);
  expectDefaultFollowupText(followupChronicle(ret)!);

  const sw = createWorld(7, data);
  advise(sw, 'd2');
  sw.resources.pill = 20;
  expect(startSeasonCultivation(sw, 'd2', '温养')).toBeNull();
  finishCurrentSeason(sw);
  const d2 = sw.disciples.find((x) => x.id === 'd2')!;
  const e2 = d2.needs.energy;
  const dr2 = d2.needs.drive;
  expect(resolveFollowup(sw, 'continue', '精修', '闲云吐纳法')).toBeNull();
  expect(d2.needs.energy).toBe(e2);
  expect(d2.needs.drive).toBe(dr2);
  expect(sw.cultivation?.active?.policy).toBe('精修');
});

it('adviseEcho does not transfer to another disciple, and unpaid adviseEcho stays grey while return works', () => {
  const w = createWorld(7, data);
  advise(w, 'd2');
  w.resources.pill = 20;
  expect(startSeasonCultivation(w, 'd3', '温养')).toBeNull();
  finishCurrentSeason(w);
  const other = followupChronicle(w)!;
  expect(other.text).toBe('苏小禾睁开眼，等你定下一步。');
  expect(other.options.map((o) => o.id)).not.toContain('adviseEcho');
  expect(resolveFollowup(w, 'adviseEcho')).toBe('此项已不可用');
  expect(w.cultivation?.followup).toBeTruthy();

  const poor = createWorld(7, data);
  advise(poor, 'd2');
  poor.resources.pill =
    C.cultivation.policies.温养.pill + C.cultivation.foundationReservePills;
  expect(startSeasonCultivation(poor, 'd2', '温养')).toBeNull();
  poor.tick = poor.cultivation!.active!.endTick;
  tickSeasonCultivation(poor);
  const panel = followupChronicle(poor)!;
  expect(panel.text).toBe('白芷睁开眼，裴问舟那句叮嘱还在耳边。');
  expect(panel.options.find((o) => o.id === 'continue')?.disabled).toBe(true);
  expect(panel.options.find((o) => o.id === 'adviseEcho')?.disabled).toBe(true);
  expect(panel.options.find((o) => o.id === 'adviseEcho')?.hint).toBe(
    '温养需 2 丹，现有 3 丹，筑基需预留 3 丹，还缺 2 丹。',
  );
  expect(panel.options.find((o) => o.id === 'return')?.disabled).toBe(false);
  const energy = poor.disciples.find((d) => d.id === 'd2')!.needs.energy;
  expect(resolveFollowup(poor, 'adviseEcho')).toBe('温养需 2 丹，现有 3 丹，筑基需预留 3 丹，还缺 2 丹。');
  expect(poor.cultivation?.followup).toBeTruthy();
  expect(poor.disciples.find((d) => d.id === 'd2')!.needs.energy).toBe(energy);
  expect(resolveFollowup(poor, 'return')).toBeNull();
});

it('林守拙 only receives the existing warming lifespan when the advise-echo continues a 温养 season', () => {
  const w = createWorld(7, data);
  advise(w, 'd5');
  const lin = w.disciples.find((d) => d.id === 'd5')!;
  lin.remainingSeasons = 4;
  w.resources.pill = 20;
  expect(startSeasonCultivation(w, 'd5', '温养')).toBeNull();
  expect(w.cultivation?.active?.lifespanGranted).toBe(1);
  const before = lin.remainingSeasons;
  finishCurrentSeason(w);
  const panel = followupChronicle(w)!;
  expect(panel.text).toBe('林守拙睁开眼，裴问舟那句叮嘱还在耳边。');
  expect(resolveFollowup(w, 'adviseEcho')).toBeNull();
  expect(w.cultivation?.active?.policy).toBe('温养');
  expect(w.cultivation?.active?.lifespanGranted).toBe(1);
  expect(lin.remainingSeasons).toBe(before + 1);
});

it('needs for adviseEcho and declineEcho clamp at 0 and 100', () => {
  const w = createWorld(7, data);
  advise(w, 'd2');
  w.resources.pill = 20;
  expect(startSeasonCultivation(w, 'd2', '温养')).toBeNull();
  finishCurrentSeason(w);
  const d = w.disciples.find((x) => x.id === 'd2')!;
  d.needs.energy = 1;
  d.needs.drive = 99;
  expect(resolveFollowup(w, 'adviseEcho')).toBeNull();
  expect(d.needs.energy).toBe(0);
  expect(d.needs.drive).toBe(100);

  const dec = createWorld(7, data);
  unlock(dec);
  const a = waitForGuest(dec, 'EV_GST_01');
  expect(resolveGuestEvent(dec, 'EV_GST_01', 1)).toBe(true);
  dec.resources.pill = 20;
  expect(startSeasonCultivation(dec, 'd2', '温养')).toBeNull();
  finishCurrentSeason(dec);
  const d2 = dec.disciples.find((x) => x.id === 'd2')!;
  d2.needs.energy = 1;
  d2.needs.mood = 99;
  expect(resolveFollowup(dec, 'declineEcho')).toBeNull();
  expect(d2.needs.energy).toBe(0);
  expect(d2.needs.mood).toBe(100);
});

it('a declined guest shows the decline echo only on the first successful followup', () => {
  const w = createWorld(7, data);
  unlock(w);
  const a = waitForGuest(w, 'EV_GST_01');
  expect(resolveGuestEvent(w, 'EV_GST_01', 1)).toBe(true);
  expect(w.cultivation?.guest.status).toBe('declined');
  w.resources.pill = 20;
  expect(startSeasonCultivation(w, 'd2', '温养')).toBeNull();
  finishCurrentSeason(w);
  const panel = followupChronicle(w)!;
  expect(panel.hint).toBe('白芷一季培养已满');
  expect(panel.text).toBe('白芷睁开眼。客修已谢，入门法只剩闲云。');
  expect(panel.text.length).toBeLessThanOrEqual(40);
  expect(panel.options.map((o) => o.id)).toEqual([
    'continue',
    'switch',
    'declineEcho',
    'return',
  ]);
  expect(panel.options.find((o) => o.id === 'switch')?.label).toBe(
    '转精修《闲云吐纳法》（付 1 丹）',
  );
  expect(panel.options.map((o) => o.label).join()).not.toMatch(/金石|青木/);
  expect(panel.options.find((o) => o.id === 'declineEcho')?.label).toBe(
    '记下闲云再回岗位（白芷精力-2，心境+3）',
  );
  expect(panel.options.find((o) => o.id === 'declineEcho')?.default).toBe(
    false,
  );
  expect(panel.options.find((o) => o.id === 'declineEcho')?.hint).toBe(
    '白芷先把闲云的呼吸记下再回日常。离线不会自动执行。',
  );
  const d = w.disciples.find((x) => x.id === 'd2')!;
  const energy = d.needs.energy;
  const mood = d.needs.mood;
  expect(resolveFollowup(w, 'declineEcho')).toBeNull();
  expect(d.needs.energy).toBe(energy - 2);
  expect(d.needs.mood).toBe(mood + 3);
  expect(w.cultivation?.followup).toBeUndefined();
  expect(w.cultivation?.active).toBeUndefined();
  expect(w.cultivation?.lastOutcome).toBe('白芷记下闲云的呼吸，先回岗位。');
  expect(w.cultivation?.guest.status).toBe('declined');

  expect(startSeasonCultivation(w, 'd2', '温养')).toBeNull();
  finishCurrentSeason(w);
  const later = followupChronicle(w)!;
  expectDefaultFollowupText(later);
  expect(later.text).toBe('白芷睁开眼，等你定下一步。');
});

it('return on a decline-echo panel skips the extra needs, an unfinished season does not consume the lock, and a declined guest still cannot switch into 金石 or 青木', () => {
  const ret = createWorld(7, data);
  unlock(ret);
  expect(
    resolveGuestEvent(ret, waitForGuest(ret, 'EV_GST_01')!.definitionId, 1),
  ).toBe(true);
  ret.resources.pill = 20;
  expect(startSeasonCultivation(ret, 'd2', '温养')).toBeNull();
  finishCurrentSeason(ret);
  const d = ret.disciples.find((x) => x.id === 'd2')!;
  const energy = d.needs.energy;
  const mood = d.needs.mood;
  expect(resolveFollowup(ret, 'return')).toBeNull();
  expect(d.needs.energy).toBe(energy);
  expect(d.needs.mood).toBe(mood);
  expect(ret.cultivation?.followup).toBeUndefined();
  expect(startSeasonCultivation(ret, 'd2', '温养')).toBeNull();
  finishCurrentSeason(ret);
  expectDefaultFollowupText(followupChronicle(ret)!);

  const mid = createWorld(7, data);
  unlock(mid);
  expect(
    resolveGuestEvent(mid, waitForGuest(mid, 'EV_GST_01')!.definitionId, 1),
  ).toBe(true);
  mid.resources.pill = 20;
  expect(startSeasonCultivation(mid, 'd2', '温养')).toBeNull();
  mid.disciples.find((x) => x.id === 'd2')!.remainingSeasons = 0;
  tickSeasonCultivation(mid);
  expect(mid.cultivation?.followup).toBeUndefined();
  expect(mid.cultivation?.guest.declineEchoTick).toBeUndefined();
  expect(mid.cultivation?.history.at(-1)?.resultText).toContain(
    '未能完成本季培养',
  );
  mid.disciples.find((x) => x.id === 'd2')!.remainingSeasons = 4;
  expect(startSeasonCultivation(mid, 'd2', '温养')).toBeNull();
  finishCurrentSeason(mid);
  const panel = followupChronicle(mid)!;
  expect(panel.text).toBe('白芷睁开眼。客修已谢，入门法只剩闲云。');
  expect(panel.options.map((o) => o.id)).toContain('declineEcho');

  expect(resolveFollowup(mid, 'continue', '精修', '金石开脉篇')).toBe(
    '功法尚未由客修线获得',
  );
  expect(mid.cultivation?.followup).toBeTruthy();
});

it('an undeclined season has no decline echo; continue and return keep their live meaning; offline never auto-picks followup', () => {
  const plain = createWorld(7, data);
  unlock(plain);
  expect(
    resolveGuestEvent(plain, waitForGuest(plain, 'EV_GST_01')!.definitionId, 0),
  ).toBe(true);
  plain.resources.pill = 20;
  expect(startSeasonCultivation(plain, 'd0', '温养')).toBeNull();
  finishCurrentSeason(plain);
  const panel = followupChronicle(plain)!;
  expectDefaultFollowupText(panel);
  expect(resolveFollowup(plain, 'declineEcho')).toBe('此项已不可用');
  expect(plain.cultivation?.followup).toBeTruthy();
  expect(resolveFollowup(plain, 'continue')).toBeNull();
  expect(plain.cultivation?.active?.policy).toBe('温养');
  expect(plain.cultivation?.active?.discipleId).toBe('d0');

  const off = createWorld(7, data);
  unlock(off);
  expect(
    resolveGuestEvent(off, waitForGuest(off, 'EV_GST_01')!.definitionId, 1),
  ).toBe(true);
  off.resources.pill = 20;
  expect(startSeasonCultivation(off, 'd2', '温养')).toBeNull();
  finishCurrentSeason(off);
  expect(followupChronicle(off)?.options.map((o) => o.id)).toContain(
    'declineEcho',
  );
  applyOffline(off, 2, 123456);
  expect(off.cultivation?.followup).toBeTruthy();
  expect(followupChronicle(off)?.options.map((o) => o.id)).toContain(
    'declineEcho',
  );
});

it('dirty saves with both echo locks hide both new options, and mismatched resolveFollowup calls do nothing', () => {
  const w = createWorld(7, data);
  unlock(w);
  w.resources.pill = 20;
  expect(startSeasonCultivation(w, 'd2', '温养')).toBeNull();
  finishCurrentSeason(w);
  const finished = w.cultivation!.followup!.finishedTick;
  w.cultivation!.guest = {
    ...w.cultivation!.guest,
    status: 'declined',
    advisedId: 'd2',
    advisedTick: finished - 10,
    adviseEchoTick: finished,
    declineEchoTick: finished,
  };
  const panel = followupChronicle(w)!;
  expect(panel.text).toBe('白芷睁开眼，等你定下一步。');
  expect(panel.options.map((o) => o.id)).not.toContain('adviseEcho');
  expect(panel.options.map((o) => o.id)).not.toContain('declineEcho');
  expect(panel.options.map((o) => o.id)).toContain('continue');
  expect(panel.options.map((o) => o.id)).toContain('return');
  const needs = structuredClone(w.disciples.find((d) => d.id === 'd2')!.needs);
  expect(resolveFollowup(w, 'adviseEcho')).toBe('此项已不可用');
  expect(resolveFollowup(w, 'declineEcho')).toBe('此项已不可用');
  expect(w.disciples.find((d) => d.id === 'd2')!.needs).toEqual(needs);
  expect(w.cultivation?.followup).toBeTruthy();
});

it('first 90 steps and short offline stay on the pre-split hashes; 26 light cards and previous-batch files stay intact', () => {
  for (const seed of [0, 7, 42] as const) {
    const early = createWorld(seed, data);
    advance(early, 90);
    expect(hashOf(early)).toBe(PRE_SPLIT[seed].a90);
    const off = createWorld(seed, data);
    applyOffline(off, 2, 123456);
    expect(hashOf(off)).toBe(PRE_SPLIT[seed].off);
  }
  const stories = readFileSync('data/disciple-stories.json');
  expect(createHash('sha256').update(stories).digest('hex')).toBe(
    '1c0cd48552a4ee5f1cc0084d9d217f77d5eb71cdf5e536e4e0fea6025fbd7c50',
  );
  expect(
    JSON.parse(stories.toString()).length ??
      JSON.parse(stories.toString()).cards?.length ??
      JSON.parse(stories.toString()).events?.length,
  ).toBeTruthy();
  const parsed = JSON.parse(stories.toString());
  const cards = Array.isArray(parsed)
    ? parsed
    : (parsed.cards ?? parsed.events ?? parsed.stories);
  expect(cards).toHaveLength(26);
  const src = readFileSync('src/sim/cultivation.ts', 'utf8');
  const main = readFileSync('src/app/main.ts', 'utf8');
  const tests = readFileSync('tests/advise-decline-echoes.test.ts', 'utf8');
  expect(tests).toContain('白芷');
  expect(src).not.toContain('白芙');
  expect(src).not.toContain('白芝');
  expect(src).not.toContain('静养');
  expect(main).not.toContain('白芙');
  expect(main).not.toContain('白芝');
  expect(main).not.toContain('静养');
  expect(main).toContain('adviseEcho');
  expect(main).toContain('declineEcho');
  expect(main).not.toMatch(
    /escape\(o\.label\)\.slice|o\.label\.slice|o\.label\.substr/,
  );
  const restored = migrate(snapshot(createWorld(0, data), 1)).world;
  const guest = restored.cultivation?.guest as unknown as
    Record<string, unknown> | undefined;
  if (guest) for (const k of ECHO_KEYS) expect(guest[k]).toBeUndefined();
});

it('reports default 0/7/42 traces, first followup without echoes, seed7 post-advice season, and a declined first followup', () => {
  const defaults = [0, 7, 42].map((seed) => {
    const w = createWorld(seed, data);
    const gst = {
      EV_GST_01: { created: 0, resolved: 0 },
      EV_GST_02: { created: 0, resolved: 0 },
      EV_GST_03: { created: 0, resolved: 0 },
    };
    while (w.tick < 180) {
      step(w);
      flush(w);
      const ev = w.cultivation?.guestEvent;
      if (ev && ev.definitionId in gst) {
        const rec = gst[ev.definitionId as keyof typeof gst];
        if (!rec.created) rec.created = w.tick;
        resolveGuestEvent(w, ev.definitionId, 0);
        rec.resolved = w.tick;
      }
      const story = w.discipleStories?.pending;
      if (story) resolveDiscipleStory(w, story.id, 0);
    }
    expect(hashOf(w)).toBe(LAST_DEFAULT_180[seed]);
    expect(echoKeys(w)).toEqual([]);
    expect(w.cultivation?.followup).toBeUndefined();
    return {
      seed,
      gst,
      guest: w.cultivation?.guest.status,
      keys: echoKeys(w),
      followup: !!w.cultivation?.followup,
      hash180: hashOf(w),
      pills: w.resources.pill,
    };
  });
  console.log('ADVISE_DECLINE_DEFAULT_0_7_42', JSON.stringify(defaults));

  const first = [0, 7, 42].map((seed) => {
    const w = createWorld(seed, data);
    while (w.tick < 91) {
      step(w);
      flush(w);
      const ev = w.cultivation?.guestEvent;
      if (ev) resolveGuestEvent(w, ev.definitionId, 0);
      const story = w.discipleStories?.pending;
      if (story) resolveDiscipleStory(w, story.id, 0);
    }
    const started = w.tick;
    const err = startSeasonCultivation(w, 'd0', '温养');
    while (!w.cultivation?.followup && w.tick < 240) {
      step(w);
      flush(w);
      const ev = w.cultivation?.guestEvent;
      if (ev) resolveGuestEvent(w, ev.definitionId, 0);
      const story = w.discipleStories?.pending;
      if (story) resolveDiscipleStory(w, story.id, 0);
    }
    const panel = followupChronicle(w);
    const row = {
      seed,
      started,
      followupTick: w.cultivation?.followup?.finishedTick,
      startError: err,
      text: panel?.text,
      options: panel?.options.map((o) => ({
        id: o.id,
        label: o.label,
        default: o.default,
        disabled: o.disabled,
      })),
      keys: echoKeys(w),
    };
    if (panel && !panel.options.find((o) => o.disabled && o.id === 'return'))
      resolveFollowup(w, 'return');
    return row;
  });
  console.log('ADVISE_DECLINE_FIRST_FOLLOWUP', JSON.stringify(first));

  const tutorRows: unknown[] = [];
  for (const id of ['d2', 'd3'] as const) {
    const w = createWorld(7, data);
    let advisedTick = 0;
    let gst03 = 0;
    while (w.tick < 240 && !advisedTick) {
      step(w);
      flush(w);
      const ev = w.cultivation?.guestEvent;
      if (ev?.definitionId === 'EV_GST_01')
        resolveGuestEvent(w, ev.definitionId, 0);
      else if (ev?.definitionId === 'EV_GST_02') {
        resolveGuestEvent(w, ev.definitionId, 1);
        assignGuestTutee(w, id);
      } else if (ev?.definitionId === 'EV_GST_03') {
        gst03 = w.tick;
        resolveGuestEvent(w, ev.definitionId, 1);
        advisedTick = w.cultivation?.guest.advisedTick ?? 0;
      } else if (ev) resolveGuestEvent(w, ev.definitionId, 0);
      const story = w.discipleStories?.pending;
      if (story) resolveDiscipleStory(w, story.id, 0);
    }
    const name = w.disciples.find((d) => d.id === id)!.name;
    let startTick: number | undefined;
    let startError: string | null = null;
    if (advisedTick) {
      w.resources.pill = Math.max(w.resources.pill, 20);
      startError = startSeasonCultivation(w, id, '温养');
      if (!startError) startTick = w.tick;
    }
    while (w.tick < 240 && !w.cultivation?.followup) {
      step(w);
      flush(w);
      const ev = w.cultivation?.guestEvent;
      if (ev) resolveGuestEvent(w, ev.definitionId, 0);
      const story = w.discipleStories?.pending;
      if (story) resolveDiscipleStory(w, story.id, 0);
    }
    const panel = followupChronicle(w);
    const appeared =
      panel?.options.some((o) => o.id === 'adviseEcho') &&
      !!w.cultivation?.followup &&
      (w.cultivation.followup.finishedTick ?? 0) > advisedTick;
    tutorRows.push({
      tutee: name,
      gst03,
      advisedTick,
      startTick,
      startError,
      followupTick: w.cultivation?.followup?.finishedTick,
      text: panel?.text,
      hasAdviseEcho: appeared,
      past180: w.tick > 180,
      tick: w.tick,
      pills: w.resources.pill,
      reason: appeared
        ? undefined
        : !advisedTick
          ? '未写入 advisedTick'
          : startError
            ? `未能开季：${startError}`
            : !w.cultivation?.followup
              ? w.tick > 180
                ? '越过 180 仍未完季'
                : '尚未出现亲选'
              : '亲选已出现但门锁未命中',
    });
    expect(name).toBe(id === 'd2' ? '白芷' : '苏小禾');
  }
  console.log('ADVISE_DECLINE_SEED7_AFTER_ADVICE', JSON.stringify(tutorRows));

  const dec = createWorld(7, data);
  let declinedAt = 0;
  while (dec.tick < 240 && !declinedAt) {
    step(dec);
    flush(dec);
    const ev = dec.cultivation?.guestEvent;
    if (ev?.definitionId === 'EV_GST_01') {
      declinedAt = dec.tick;
      resolveGuestEvent(dec, ev.definitionId, 1);
    } else if (ev) resolveGuestEvent(dec, ev.definitionId, 0);
    const story = dec.discipleStories?.pending;
    if (story) resolveDiscipleStory(dec, story.id, 0);
  }
  dec.resources.pill = Math.max(dec.resources.pill, 20);
  const decStart = startSeasonCultivation(dec, 'd2', '温养');
  const decStartTick = decStart ? undefined : dec.tick;
  while (dec.tick < 240 && !dec.cultivation?.followup) {
    step(dec);
    flush(dec);
    const ev = dec.cultivation?.guestEvent;
    if (ev) resolveGuestEvent(dec, ev.definitionId, 0);
    const story = dec.discipleStories?.pending;
    if (story) resolveDiscipleStory(dec, story.id, 0);
  }
  const decPanel = followupChronicle(dec);
  const declineRow = {
    declinedAt,
    startTick: decStartTick,
    startError: decStart,
    followupTick: dec.cultivation?.followup?.finishedTick,
    text: decPanel?.text,
    hasDeclineEcho: !!decPanel?.options.some((o) => o.id === 'declineEcho'),
    past180: dec.tick > 180,
    tick: dec.tick,
    pills: dec.resources.pill,
  };
  console.log(
    'ADVISE_DECLINE_DECLINED_FIRST_FOLLOWUP',
    JSON.stringify(declineRow),
  );
  expect(defaults.every((r) => r.hash180 === LAST_DEFAULT_180[r.seed])).toBe(
    true,
  );
});
