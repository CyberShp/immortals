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
  canAffordPolicy,
  followupChronicle,
  grantAllTechniques,
  knownTechniques,
  resolveFollowup,
  resolveGuestEvent,
  startSeasonCultivation,
  tickSeasonCultivation,
  TECHNIQUE_IDS,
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

function acceptAndStore(w: World) {
  const a = waitForGuest(w, 'EV_GST_01');
  expect(a, 'GST_01').toBeTruthy();
  expect(resolveGuestEvent(w, 'EV_GST_01', 0)).toBe(true);
  const b = waitForGuest(w, 'EV_GST_02');
  expect(b, 'GST_02').toBeTruthy();
  expect(resolveGuestEvent(w, 'EV_GST_02', 0)).toBe(true);
}

function acceptAndTutor(w: World, id: string) {
  const a = waitForGuest(w, 'EV_GST_01');
  expect(a, 'GST_01').toBeTruthy();
  expect(resolveGuestEvent(w, 'EV_GST_01', 0)).toBe(true);
  const b = waitForGuest(w, 'EV_GST_02');
  expect(b, 'GST_02').toBeTruthy();
  expect(resolveGuestEvent(w, 'EV_GST_02', 1)).toBe(true);
  expect(assignGuestTutee(w, id)).toBeNull();
}

const DEFAULT_GST03 = {
  hint: '裴问舟来辞行',
  text: '侧室空了，案上留一封短信：山路还远，有缘再访。',
  labels: ['送他出山', '请他多留几日'] as const,
};

function expectDefaultFarewell(ev: {
  hint: string;
  text: string;
  options: { label: string; default: boolean }[];
}) {
  expect(ev.hint).toBe(DEFAULT_GST03.hint);
  expect(ev.text).toBe(DEFAULT_GST03.text);
  expect(ev.options.map((o) => o.label)).toEqual([...DEFAULT_GST03.labels]);
  expect(ev.options[0].default).toBe(true);
  expect(ev.options[1].default).toBe(false);
}

it('stored arts, unpicked tutoring and a departed tutee keep the existing farewell panel and effects', () => {
  const stored = createWorld(7, data);
  unlock(stored);
  acceptAndStore(stored);
  expect(stored.cultivation?.guest.tutoredId).toBeUndefined();
  const ev = waitForGuest(stored, 'EV_GST_03');
  expect(ev).toBeTruthy();
  expectDefaultFarewell(ev!);
  const before = structuredClone(stored.disciples.map((d) => d.needs));
  const rep = stored.resources.reputation;
  expect(resolveGuestEvent(stored, 'EV_GST_03', 1)).toBe(true);
  expect(stored.resources.reputation).toBe(
    rep + C.cultivation.guest.farewellReputation,
  );
  expect(stored.cultivation?.lastOutcome).toBe('他谢过仍走，山路还远。');
  expect(stored.disciples.map((d) => d.needs)).toEqual(before);
  expect(stored.cultivation?.guest.status).toBe('departed');

  const pending = createWorld(7, data);
  unlock(pending);
  const a = waitForGuest(pending, 'EV_GST_01');
  expect(resolveGuestEvent(pending, 'EV_GST_01', 0)).toBe(true);
  const b = waitForGuest(pending, 'EV_GST_02');
  expect(resolveGuestEvent(pending, 'EV_GST_02', 1)).toBe(true);
  expect(pending.cultivation?.guest.needsTuteePick).toBe(true);
  expect(pending.cultivation?.guest.tutoredId).toBeUndefined();
  const ev2 = waitForGuest(pending, 'EV_GST_03');
  expect(ev2).toBeTruthy();
  expectDefaultFarewell(ev2!);
  expect(resolveGuestEvent(pending, 'EV_GST_03', 0)).toBe(true);
  expect(pending.cultivation?.lastOutcome).toBe(
    `侧室空了。山路还远，有缘再访。声望 +${C.cultivation.guest.farewellReputation}。`,
  );

  const gone = createWorld(7, data);
  unlock(gone);
  acceptAndTutor(gone, 'd3');
  gone.disciples = gone.disciples.filter((d) => d.id !== 'd3');
  const ev3 = waitForGuest(gone, 'EV_GST_03');
  expect(ev3).toBeTruthy();
  expectDefaultFarewell(ev3!);
  const needs = structuredClone(
    gone.disciples.map((d) => ({ id: d.id, needs: d.needs })),
  );
  expect(resolveGuestEvent(gone, 'EV_GST_03', 1)).toBe(true);
  expect(gone.disciples.map((d) => ({ id: d.id, needs: d.needs }))).toEqual(
    needs,
  );
  expect(gone.cultivation?.lastOutcome).toBe('他谢过仍走，山路还远。');
});

it('declining the guest never opens GST_03', () => {
  const w = createWorld(7, data);
  unlock(w);
  const a = waitForGuest(w, 'EV_GST_01');
  expect(resolveGuestEvent(w, 'EV_GST_01', 1)).toBe(true);
  go(w, 80);
  expect(w.cultivation?.guestEvent?.definitionId).not.toBe('EV_GST_03');
  expect(w.flags['done:EV_GST_03']).toBeUndefined();
  expect(knownTechniques(w)).toEqual(['闲云吐纳法']);
});

for (const [id, name] of [
  ['d2', '白芷'],
  ['d3', '苏小禾'],
] as const)
  for (const choice of [0, 1] as const)
    it(`tutoring ${name} (${id}) farewell choice ${choice} uses the new fork, never 白芙`, () => {
      const w = createWorld(7, data);
      unlock(w);
      acceptAndTutor(w, id);
      const ev = waitForGuest(w, 'EV_GST_03');
      expect(ev).toBeTruthy();
      expect(ev!.hint).toBe('裴问舟来辞行');
      expect(ev!.text).toBe(`侧室空了。临行前，他还想再叮嘱${name}一句。`);
      expect(ev!.text.length).toBeLessThanOrEqual(40);
      expect(ev!.options[0].label).toBe('送他出山');
      expect(ev!.options[0].default).toBe(true);
      expect(ev!.options[1].label).toBe(
        `请他再叮嘱${name}一句（${name}精力-3，道心+4）`,
      );
      expect(ev!.options[1].default).toBe(false);
      expect(JSON.stringify(ev)).toContain(name);
      expect(JSON.stringify(ev)).not.toContain('白芙');
      const d = w.disciples.find((x) => x.id === id)!;
      const before = structuredClone(d.needs);
      const others = structuredClone(
        w.disciples.filter((x) => x.id !== id).map((x) => x.needs),
      );
      const rep = w.resources.reputation;
      expect(resolveGuestEvent(w, 'EV_GST_03', choice)).toBe(true);
      expect(w.resources.reputation).toBe(rep + 2);
      expect(w.cultivation?.guest.status).toBe('departed');
      expect(w.cultivation?.guest.needsTuteePick).toBe(false);
      if (choice === 0) {
        expect(d.needs.energy).toBe(before.energy);
        expect(d.needs.drive).toBe(before.drive);
        expect(w.cultivation?.lastOutcome).toBe(
          `侧室空了。山路还远，有缘再访。声望 +2。${name}听着，心境也安定了些。`,
        );
      } else {
        expect(d.needs.energy).toBe(
          Math.max(0, Math.min(100, before.energy - 3)),
        );
        expect(d.needs.drive).toBe(
          Math.max(0, Math.min(100, before.drive + 4)),
        );
        expect(w.cultivation?.lastOutcome).toBe(
          `他谢过仍走，又叮嘱了${name}一句；${name}费了些精神，道心却稳了些。`,
        );
      }
      expect(
        w.disciples.filter((x) => x.id !== id).map((x) => x.needs),
      ).toEqual(others);
      expect(w.cultivation?.lastOutcome).not.toContain('白芙');
      const once = JSON.stringify(w);
      expect(resolveGuestEvent(w, 'EV_GST_03', choice)).toBe(false);
      expect(JSON.stringify(w)).toBe(once);
    });

it('a tutee who leaves after the card is created falls back to the existing farewell, without the new energy cost', () => {
  const w = createWorld(7, data);
  unlock(w);
  acceptAndTutor(w, 'd2');
  const ev = waitForGuest(w, 'EV_GST_03');
  expect(ev!.text).toContain('白芷');
  const created = ev!.options[1].label;
  expect(created).toContain('再叮嘱白芷一句');
  const bai = w.disciples.find((d) => d.id === 'd2')!;
  bai.remainingSeasons = 0;
  const energy = bai.needs.energy;
  expect(resolveGuestEvent(w, 'EV_GST_03', 1)).toBe(true);
  expect(bai.needs.energy).toBe(energy);
  expect(w.cultivation?.lastOutcome).toBe('他谢过仍走，临行又叮嘱了白芷一句。');
});

it('expiry and offline auto-resolve a tutored farewell as 送他出山 and never charge the tutoring cost', () => {
  const due = createWorld(7, data);
  unlock(due);
  acceptAndTutor(due, 'd3');
  const ev = waitForGuest(due, 'EV_GST_03');
  expect(ev).toBeTruthy();
  go(due, C.scheduler.autoResolveSteps + 1);
  expect(due.flags['done:EV_GST_03']).toBeDefined();
  expect(due.cultivation?.guest.status).toBe('departed');
  expect(due.cultivation?.lastOutcome).toContain('山路还远，有缘再访');
  expect(due.cultivation?.lastOutcome).not.toContain('费了些精神');

  const off = createWorld(7, data);
  unlock(off);
  acceptAndTutor(off, 'd2');
  const ev2 = waitForGuest(off, 'EV_GST_03');
  expect(ev2).toBeTruthy();
  applyOffline(off, 2, 123456);
  expect(off.cultivation?.guest.status).toBe('departed');
  expect(off.cultivation?.lastOutcome).toContain('山路还远，有缘再访');
  expect(off.cultivation?.lastOutcome).not.toContain('费了些精神');
});

it('needs for the new farewell fork clamp at 0 and 100', () => {
  const w = createWorld(7, data);
  unlock(w);
  acceptAndTutor(w, 'd2');
  waitForGuest(w, 'EV_GST_03');
  const d = w.disciples.find((x) => x.id === 'd2')!;
  d.needs = { energy: 0, mood: 50, drive: 100 };
  expect(resolveGuestEvent(w, 'EV_GST_03', 1)).toBe(true);
  expect(d.needs.energy).toBe(0);
  expect(d.needs.drive).toBe(100);
});

it('followup keeps original continue/return and adds a policy-switch option with reserve-safe pricing', () => {
  const arts = [...TECHNIQUE_IDS] as const;
  for (const art of arts) {
    const w = createWorld(7, data);
    unlock(w);
    grantAllTechniques(w);
    w.resources.pill = 20;
    expect(startSeasonCultivation(w, 'd2', '精修', art)).toBeNull();
    go(w, w.cultivation!.active!.endTick - w.tick);
    const panel = followupChronicle(w)!;
    expect(panel.hint).toBe('白芷一季培养已满');
    expect(panel.text).toBe('白芷睁开眼，等你定下一步。');
    expect(panel.options[0]).toMatchObject({
      id: 'continue',
      label: '再修一季',
      default: false,
    });
    expect(panel.options[0].hint).toBe('按所选方针再付 1 丹，仍只扶持此人。');
    const switched = panel.options.find((o) => o.id === 'switch');
    expect(switched?.label).toBe('改以温养再修一季（付 2 丹）');
    expect(switched?.default).toBe(false);
    expect(switched?.hint).toBe('按温养再付 2 丹，仍只扶持此人。');
    expect(panel.options.at(-1)).toMatchObject({
      id: 'return',
      label: '★先回岗位',
      default: true,
    });
    const before = w.cultivation!.followup!;
    expect(resolveFollowup(w, 'continue')).toBeNull();
    expect(w.cultivation?.active?.policy).toBe('精修');
    expect(w.cultivation?.active?.technique).toBe(art);
    expect(w.cultivation?.followup).toBeUndefined();
    expect(before.policy).toBe('精修');
  }

  for (const art of arts) {
    const w = createWorld(7, data);
    unlock(w);
    grantAllTechniques(w);
    w.resources.pill = 20;
    expect(startSeasonCultivation(w, 'd3', '温养', art)).toBeNull();
    go(w, w.cultivation!.active!.endTick - w.tick);
    const switched = followupChronicle(w)!.options.find(
      (o) => o.id === 'switch',
    );
    expect(switched?.label).toBe(`转精修《${art}》（付 1 丹）`);
    expect(resolveFollowup(w, 'continue', '精修', art)).toBeNull();
    expect(w.cultivation?.active?.policy).toBe('精修');
    expect(w.cultivation?.active?.technique).toBe(art);
  }

  const idle = createWorld(7, data);
  unlock(idle);
  const no = waitForGuest(idle, 'EV_GST_01');
  expect(resolveGuestEvent(idle, 'EV_GST_01', 1)).toBe(true);
  idle.resources.pill = 20;
  expect(startSeasonCultivation(idle, 'd2', '温养')).toBeNull();
  go(idle, idle.cultivation!.active!.endTick - idle.tick);
  const idlePanel = followupChronicle(idle)!;
  const idleSwitch = idlePanel.options.find((o) => o.id === 'switch');
  expect(idleSwitch?.label).toBe('转精修《闲云吐纳法》（付 1 丹）');
  expect(idlePanel.options.map((o) => o.label).join()).not.toMatch(/金石|青木/);
  expect(resolveFollowup(idle, 'continue', '精修', '闲云吐纳法')).toBeNull();
  expect(idle.cultivation?.active?.technique).toBe('闲云吐纳法');

  const empty = createWorld(7, data);
  unlock(empty);
  empty.resources.pill = 20;
  expect((empty.cultivation?.techniquesKnown ?? []).length).toBe(0);
  expect(startSeasonCultivation(empty, 'd0', '温养')).toBeNull();
  empty.tick = empty.cultivation!.active!.endTick;
  tickSeasonCultivation(empty);
  expect((empty.cultivation?.techniquesKnown ?? []).length).toBe(0);
  const only = followupChronicle(empty)!;
  expect(only.options.map((o) => o.id)).toEqual(['continue', 'return']);
  expect(resolveFollowup(empty, 'return')).toBeNull();
  expect(empty.cultivation?.followup).toBeUndefined();
});

it('a declined guest cannot switch into 金石 or 青木; unpaid switch and continue stay grey while return works', () => {
  const w = createWorld(7, data);
  unlock(w);
  const no = waitForGuest(w, 'EV_GST_01');
  expect(resolveGuestEvent(w, 'EV_GST_01', 1)).toBe(true);
  w.resources.pill = 20;
  expect(startSeasonCultivation(w, 'd1', '温养', '金石开脉篇')).toBe(
    '功法尚未由客修线获得',
  );
  expect(startSeasonCultivation(w, 'd1', '温养')).toBeNull();
  go(w, w.cultivation!.active!.endTick - w.tick);
  const labels = followupChronicle(w)!
    .options.map((o) => o.label)
    .join();
  expect(labels).toContain('转精修《闲云吐纳法》');
  expect(labels).not.toMatch(/金石|青木/);
  expect(resolveFollowup(w, 'continue', '精修', '金石开脉篇')).toBe(
    '功法尚未由客修线获得',
  );
  expect(w.cultivation?.followup).toBeTruthy();

  const poor = createWorld(7, data);
  unlock(poor);
  grantAllTechniques(poor);
  poor.resources.pill = C.cultivation.foundationReservePills + 1;
  expect(startSeasonCultivation(poor, 'd2', '精修', '闲云吐纳法')).toBeNull();
  go(poor, poor.cultivation!.active!.endTick - poor.tick);
  expect(canAffordPolicy(poor, '精修')).toBe(false);
  expect(canAffordPolicy(poor, '温养')).toBe(false);
  const panel = followupChronicle(poor)!;
  expect(panel.options.find((o) => o.id === 'continue')?.disabled).toBe(true);
  expect(panel.options.find((o) => o.id === 'switch')?.disabled).toBe(true);
  expect(panel.options.find((o) => o.id === 'switch')?.hint).toBe(
    '温养需 2 丹，现有 1 丹，筑基需预留 3 丹，还缺 4 丹。',
  );
  expect(panel.options.find((o) => o.id === 'return')?.disabled).toBe(false);
  expect(resolveFollowup(poor, 'continue', '温养')).toBe(
    '温养需 2 丹，现有 1 丹，筑基需预留 3 丹，还缺 4 丹。',
  );
  expect(poor.cultivation?.followup).toBeTruthy();
  expect(canAffordPolicy(poor, '温养')).toBe(false);
  expect(resolveFollowup(poor, 'return')).toBeNull();
  expect(poor.cultivation?.followup).toBeUndefined();
});

it('offline never auto-picks a followup, and snapshots keep missing new fields uninvented', () => {
  const w = createWorld(7, data);
  unlock(w);
  grantAllTechniques(w);
  w.resources.pill = 20;
  expect(startSeasonCultivation(w, 'd2', '精修', '青木养元诀')).toBeNull();
  go(w, w.cultivation!.active!.endTick - w.tick);
  const pending = structuredClone(w.cultivation!.followup);
  applyOffline(w, 2, 123456);
  expect(w.cultivation?.followup).toEqual(pending);
  expect(w.cultivation?.active).toBeUndefined();
  const restored = migrate(snapshot(w, 1)).world;
  expect(restored.cultivation?.followup).toEqual(w.cultivation?.followup);
});

it('first 90 steps and short offline stay on the pre-split hashes; 26 light cards stay intact', () => {
  for (const seed of [0, 7, 42] as const) {
    const early = createWorld(seed, data);
    advance(early, 90);
    expect(hashOf(early)).toBe(PRE_SPLIT[seed].a90);
    const off = createWorld(seed, data);
    applyOffline(off, 2, 123456);
    expect(hashOf(off)).toBe(PRE_SPLIT[seed].off);
  }
  const source = readFileSync('data/disciple-stories.json', 'utf8');
  expect(createHash('sha256').update(source).digest('hex')).toBe(
    '1c0cd48552a4ee5f1cc0084d9d217f77d5eb71cdf5e536e4e0fea6025fbd7c50',
  );
  expect(source).not.toContain('白芙');
  const main = readFileSync('src/app/main.ts', 'utf8');
  expect(main).toContain('data-policy');
  expect(main).toContain("id === 'return' ? 'return' : 'continue'");
  expect(main).not.toContain('静养');
  expect(main).not.toContain('白芙');
  const cult = readFileSync('src/sim/cultivation.ts', 'utf8');
  expect(cult).not.toContain('白芙');
  expect(cult).not.toContain('静养');
  expect(C.cultivation.guest.farewellReputation).toBe(2);
  expect(C.cultivation.guest.farewellMood).toBe(5);
  expect(C.cultivation.guest.farewellDrive).toBe(4);
  expect(C.cultivation.guest.farewellTutorEnergy).toBe(3);
});

it('reports default guest/cultivation traces for seeds 0/7/42 and a first followup; keeps last-batch default 180 when no tutoring', () => {
  const rows = [];
  for (const seed of [0, 7, 42]) {
    const w = createWorld(seed, data);
    const ticks: Record<string, { created?: number; resolved?: number }> = {};
    for (let i = 0; i < 180; i++) {
      const before = w.cultivation?.guestEvent?.definitionId;
      const created = w.cultivation?.guestEvent?.createdTick;
      step(w);
      flush(w);
      const ev = w.cultivation?.guestEvent;
      if (ev && ev.definitionId !== before)
        (ticks[ev.definitionId] ??= {}).created = ev.createdTick;
      const g = w.cultivation?.guestEvent;
      if (g) {
        (ticks[g.definitionId] ??= {}).created ??= g.createdTick ?? created;
        resolveGuestEvent(w, g.definitionId, 0);
        ticks[g.definitionId].resolved = w.tick;
      }
      const p = w.discipleStories?.pending;
      if (p) resolveDiscipleStory(w, p.id, 0);
    }
    rows.push({
      seed,
      gst01: ticks.EV_GST_01,
      gst02: ticks.EV_GST_02,
      gst03: ticks.EV_GST_03,
      tutoredId: w.cultivation?.guest.tutoredId,
      guest: w.cultivation?.guest.status,
      followup: !!w.cultivation?.followup,
      hash180: hashOf(w),
      pills: w.resources.pill,
    });
    expect(w.cultivation?.guest.tutoredId).toBeUndefined();
    expect(hashOf(w)).toBe(LAST_DEFAULT_180[seed]);
  }
  console.log('SEASON_GUEST_DEFAULT_0_7_42', JSON.stringify(rows));

  const first: unknown[] = [];
  for (const seed of [0, 7, 42]) {
    const w = createWorld(seed, data);
    let started = 0;
    let followupTick = 0;
    for (let i = 0; i < 240; i++) {
      step(w);
      flush(w);
      const ev = w.cultivation?.guestEvent;
      if (ev) resolveGuestEvent(w, ev.definitionId, 0);
      const story = w.discipleStories?.pending;
      if (story) resolveDiscipleStory(w, story.id, 0);
      if (
        !started &&
        w.tick > 90 &&
        w.resources.pill - 3 >= 2 &&
        !w.cultivation?.active &&
        !w.cultivation?.followup
      ) {
        const err = startSeasonCultivation(w, 'd2', '温养');
        if (!err) started = w.tick;
      }
      if (w.cultivation?.followup && !followupTick) followupTick = w.tick;
      if (followupTick) break;
    }
    const panel = followupTick ? followupChronicle(w) : null;
    first.push({
      seed,
      started,
      followupTick: followupTick || undefined,
      options: panel?.options.map((o) => ({
        id: o.id,
        label: o.label,
        default: o.default,
        disabled: o.disabled,
        hint: o.hint,
      })),
      block: followupTick ? undefined : 'no-followup-by-240',
    });
    if (panel) {
      expect(resolveFollowup(w, 'return')).toBeNull();
      expect(w.cultivation?.followup).toBeUndefined();
    }
  }
  console.log('SEASON_GUEST_FIRST_FOLLOWUP', JSON.stringify(first));
});

it('seed7 tutoring 白芷 or 苏小禾 then GST_03 both choices, recorded naturally', () => {
  const rows = [];
  for (const id of ['d2', 'd3'] as const)
    for (const choice of [0, 1] as const) {
      const w = createWorld(7, data);
      let gst03 = 0;
      let outcome: string | undefined;
      for (let i = 0; i < 240; i++) {
        step(w);
        flush(w);
        const ev = w.cultivation?.guestEvent;
        if (ev?.definitionId === 'EV_GST_01')
          resolveGuestEvent(w, ev.definitionId, 0);
        else if (ev?.definitionId === 'EV_GST_02') {
          resolveGuestEvent(w, ev.definitionId, 1);
          assignGuestTutee(w, id);
        } else if (ev?.definitionId === 'EV_GST_03' && !gst03) {
          gst03 = w.tick;
          resolveGuestEvent(w, ev.definitionId, choice);
          outcome = w.cultivation?.lastOutcome;
        } else if (ev) resolveGuestEvent(w, ev.definitionId, 0);
        const story = w.discipleStories?.pending;
        if (story) resolveDiscipleStory(w, story.id, 0);
        if (gst03) break;
      }
      const d = w.disciples.find((x) => x.id === id)!;
      rows.push({
        tutee: d.name,
        choice,
        gst03: gst03 || undefined,
        status: w.cultivation?.guest.status,
        lastOutcome: outcome,
        energy: d.needs.energy,
        drive: d.needs.drive,
      });
      expect(d.name).not.toBe('白芙');
    }
  console.log('SEASON_GUEST_SEED7_TUTOR', JSON.stringify(rows));
  expect(rows.every((r) => r.gst03)).toBe(true);
});
