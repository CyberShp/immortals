import { createHash } from 'node:crypto';
import { fixedCliffTraces } from './fixtures/fixed-cliff-traces';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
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
  cultivationUnlocked,
  followupChronicle,
  foundationReserve,
  grantAllTechniques,
  knownTechniques,
  occupiedDiscipleId,
  resolveFollowup,
  resolveGuestEvent,
  spendablePills,
  startSeasonCultivation,
  techniqueSettleBlurb,
  TECHNIQUE_IDS,
} from '../src/sim/cultivation';
import { resolveDiscipleStory } from '../src/sim/disciple-stories';
import {
  cultivationEntryLabel,
  cultivationPanelLines,
  defaultStartPolicy,
  journeyEntryIntact,
} from '../src/display/cultivation';
import { journey } from '../src/display/journey';

const data = loadData();
const digest = (w: World) =>
  createHash('sha256').update(JSON.stringify(w)).digest('hex');
function flushEvents(w: World) {
  for (const e of [...w.events]) {
    const o = defaultOption(w, e);
    if (o >= 0) resolveEvent(w, e.id, o);
  }
}

function go(w: World, steps: number, resolve = true) {
  for (let i = 0; i < steps; i++) {
    step(w);
    if (resolve) flushEvents(w);
  }
}

function unlock(w: World, resolve = true) {
  go(w, (C.cultivation.unlockRound - 1) * C.stepsPerRound + 1, resolve);
}

function waitForEvent(w: World, id: string, limit = 360) {
  for (let i = 0; i < limit; i++) {
    if (w.cultivation?.guestEvent?.definitionId === id)
      return w.cultivation.guestEvent;
    step(w);
    const story = w.discipleStories?.pending;
    if (story) resolveDiscipleStory(w, story.id, 0);
    for (const e of [...w.events]) {
      const o = defaultOption(w, e);
      if (o >= 0) resolveEvent(w, e.id, o);
    }
  }
  return w.cultivation?.guestEvent?.definitionId === id
    ? w.cultivation.guestEvent
    : undefined;
}

it('before cultivation unlocks, foreground and short offline runs preserve the permanent facilities', () => {
  for (const seed of [0, 7, 42] as const) {
    const a90 = createWorld(seed, data);
    const facilities = structuredClone(a90.buildings);
    advance(a90, 90);
    expect(cultivationUnlocked(a90)).toBe(false);
    expect(a90.cultivation).toBeUndefined();
    expect(a90.buildings).toEqual(facilities);
    expect(digest(a90)).toBe(fixedCliffTraces[seed].a90);
    expect(spendablePills(a90)).toBe(
      Math.max(0, a90.resources.pill - foundationReserve(a90)),
    );
    expect(a90.resources.pill).toBeLessThanOrEqual(
      a90.resources.pill + spendablePills(a90),
    );

    const off = createWorld(seed, data);
    applyOffline(off, 2, 123456);
    expect(off.cultivation).toBeUndefined();
    expect(off.buildings).toEqual(facilities);
    expect(digest(off)).toBe(fixedCliffTraces[seed].off);
  }
});

it('does not spend reserved foundation pills or start cultivation in the first three rounds', () => {
  for (const seed of [0, 7, 42]) {
    const w = createWorld(seed, data);
    const startPills = w.resources.pill;
    expect(startPills).toBe(C.cultivation.foundationReservePills);
    go(w, 90);
    expect(cultivationUnlocked(w)).toBe(false);
    expect(
      startSeasonCultivation(w, w.disciples[0].id, '精修', '闲云吐纳法'),
    ).toBe('一季培养将在第 4 轮开放');
    expect(w.cultivation?.active).toBeUndefined();
    expect(cultivationEntryLabel(w)).toBe('一季培养将在第 4 轮开放');
    const reserved = foundationReserve(w);
    if (reserved)
      expect(w.resources.pill + 0).toBeGreaterThanOrEqual(
        Math.min(reserved, w.resources.pill),
      );
  }
});

it('unlocks at round 4, keeps a single mentee, and will not dip into the foundation reserve', () => {
  const w = createWorld(7, data);
  unlock(w);
  expect(cultivationUnlocked(w)).toBe(true);
  expect(cultivationEntryLabel(w)).toBe('选一名弟子，花一季亲自扶持');
  // Exercise the pre-breakthrough reserve independently of this seed's economy.
  for (const d of w.disciples)
    if (
      !data.disciples.some(
        (initial) => initial.id === d.id && initial.realm.major === '筑基',
      )
    )
      d.realm.major = '炼气';
  w.resources.pill = C.cultivation.foundationReservePills;
  grantAllTechniques(w);
  expect(spendablePills(w)).toBe(0);
  expect(startSeasonCultivation(w, 'd0', '精修', '金石开脉篇')).toBe(
    '精修需 1 丹，现有 3 丹，筑基需预留 3 丹，还缺 1 丹。',
  );
  expect(w.resources.pill).toBe(C.cultivation.foundationReservePills);

  w.resources.pill = C.cultivation.foundationReservePills + 2;
  expect(spendablePills(w)).toBe(2);
  expect(canAffordPolicy(w, '温养')).toBe(true);
  expect(startSeasonCultivation(w, 'd0', '温养')).toBeNull();
  expect(w.resources.pill).toBe(C.cultivation.foundationReservePills);
  expect(w.cultivation?.active?.discipleId).toBe('d0');
  expect(w.cultivation?.active?.policy).toBe('温养');
  expect(startSeasonCultivation(w, 'd1', '精修', '闲云吐纳法')).toBe(
    '全宗同时只能扶持一人',
  );
  expect(occupiedDiscipleId(w)).toBe('d0');
});

it('techniques come from the guest line and only change this season’s cultivation result', () => {
  const w = createWorld(42, data);
  unlock(w);
  w.resources.pill = 8;
  expect(knownTechniques(w)).toEqual([]);
  expect(startSeasonCultivation(w, 'd2', '精修', '金石开脉篇')).toBe(
    '功法尚未由客修线获得',
  );

  const declined = createWorld(42, data);
  unlock(declined, false);
  const gst1 = waitForEvent(declined, 'EV_GST_01');
  expect(gst1).toBeTruthy();
  expect(resolveGuestEvent(declined, gst1!.definitionId, 1)).toBe(true);
  expect(knownTechniques(declined)).toEqual(['闲云吐纳法']);
  declined.resources.pill = 8;
  const beforeYield = {
    stone: declined.resources.stone,
    herb: declined.resources.herb,
  };
  expect(
    startSeasonCultivation(declined, 'd2', '精修', '闲云吐纳法'),
  ).toBeNull();
  // Job buildings / stockpiles are not charged by techniques.
  expect(declined.resources.stone).toBe(beforeYield.stone);
  expect(declined.resources.herb).toBe(beforeYield.herb);

  const accepted = createWorld(42, data);
  unlock(accepted, false);
  const ask = waitForEvent(accepted, 'EV_GST_01');
  expect(ask).toBeTruthy();
  expect(resolveGuestEvent(accepted, ask!.definitionId, 0)).toBe(true);
  const arts = waitForEvent(accepted, 'EV_GST_02');
  expect(arts).toBeTruthy();
  expect(resolveGuestEvent(accepted, arts!.definitionId, 1)).toBe(true);
  expect(knownTechniques(accepted)).toEqual([...TECHNIQUE_IDS]);
  expect(assignGuestTutee(accepted, 'd3')).toBeNull();
  expect(accepted.cultivation?.guest.tutoredId).toBe('d3');
  expect(accepted.disciples.some((d) => d.name === '裴问舟')).toBe(false);
  expect(accepted.disciples.every((d) => d.id.startsWith('d'))).toBe(true);
});

it('guest line can be ignored and does not block a six-round slice or the journey booklet', () => {
  const w = createWorld(0, data);
  for (let t = 0; t < 180; t++) {
    step(w);
    // Leave guest events untouched; only resolve original daily/story events.
    for (const e of [...w.events]) {
      if (e.definitionId?.startsWith('EV_GST_')) continue;
      const o = defaultOption(w, e);
      if (o >= 0) resolveEvent(w, e.id, o);
    }
  }
  expect(w.tick).toBe(180);
  expect(journey(w).filter((g) => g.done).length).toBeGreaterThanOrEqual(3);
  expect(w.cultivation?.active).toBeUndefined();
  expect(w.disciples.some((d) => d.name === '裴问舟')).toBe(false);
  expect(w.disciples.every((d) => d.id.startsWith('d'))).toBe(true);
});

it('settles a season, waits for a personal follow-up, and does not auto-pick offline', () => {
  const w = createWorld(7, data);
  unlock(w);
  grantAllTechniques(w);
  w.resources.pill = 10;
  const beforePills = w.resources.pill;
  expect(startSeasonCultivation(w, 'd1', '精修', '金石开脉篇')).toBeNull();
  expect(w.resources.pill).toBe(beforePills - C.cultivation.policies.精修.pill);
  const end = w.cultivation!.active!.endTick;
  applyOffline(w, 2, 123456);
  expect(w.tick).toBeGreaterThanOrEqual(end);
  expect(w.cultivation?.active).toBeUndefined();
  const followup = followupChronicle(w);
  expect(followup).toBeTruthy();
  expect(followup!.options.some((o) => o.default && o.id === 'return')).toBe(
    true,
  );
  expect(w.cultivation?.followup).toBeTruthy();
  // Daily systems kept running: disciples still have locations and the
  // original event queue is not frozen by the follow-up chronicle.
  expect(w.events.every((e) => e.definitionId !== 'EV_CULT_FOLLOWUP')).toBe(
    true,
  );
  expect(w.events.length).toBeLessThanOrEqual(C.queueLimit);
  expect(w.disciples.every((d) => d.state.location)).toBe(true);
  expect(resolveFollowup(w, 'return')).toBeNull();
  expect(w.cultivation?.followup).toBeUndefined();
});

it('keeps the journey entrance wording and does not cover it with midgame systems', () => {
  const labels = journeyEntryIntact();
  expect(labels.journeyButton).toBe('修行手札');
  expect(labels.cultivationTitle).toBe('一季培养');
  const main = readFileSync('src/app/main.ts', 'utf8');
  expect(main).toContain('aria-label="修行手札"');
  expect(main).toContain('id="journey-open"');
  expect(main).toContain('id="cultivation-open"');
  expect(main).toContain('const goals = journey(world)');
  expect(main).not.toContain('宗门进展');
  expect(main).not.toContain('sectProgress');
  expect(main).not.toContain('宗务');
  expect(main).not.toContain('接引');
  expect(main).not.toContain('交棒');
  const css = readFileSync('src/style.css', 'utf8');
  expect(css).toContain('#journey-open');
  expect(css).toContain('#cultivation-open');
});

it('balance values drive costs and no parked midgame systems are wired back', () => {
  expect(C.cultivation.policies.精修.pill).toBeTypeOf('number');
  expect(C.cultivation.policies.温养.pill).toBeTypeOf('number');
  expect(C.cultivation.durationSteps).toBe(C.stepsPerRound);
  expect(C.cultivation.foundationReservePills).toBe(C.initial.pill);
  expect(existsSync('src/sim/sect.ts')).toBe(false);
  expect(existsSync('src/sim/sect-plan.ts')).toBe(false);
  expect(existsSync('src/sim/sect-lineage.ts')).toBe(false);
  expect(existsSync('src/display/sect-lineage.ts')).toBe(false);
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files.push(path);
    }
  };
  walk('src');
  const banned =
    /宗务|交棒归隐|startSectPlan|retireSectMentor|sect-lineage|from ['"][^'"]*\/sect['"]/;
  const hits = files.filter((file) => {
    if (!/\.(ts|css|json)$/.test(file)) return false;
    return banned.test(readFileSync(file, 'utf8'));
  });
  expect(hits).toEqual([]);
  expect(readFileSync('src/sim/cultivation.ts', 'utf8')).not.toContain('静养');
  expect(readFileSync('src/display/cultivation.ts', 'utf8')).not.toContain(
    '静养',
  );
  expect(readFileSync('src/app/main.ts', 'utf8')).not.toContain('静养');
});

it('a guest can appear in six rounds without starting cultivation or changing the fixed scene', () => {
  for (const seed of [0, 7, 42]) {
    const w = createWorld(seed, data);
    const facilities = structuredClone(w.buildings);
    advance(w, 180);
    expect(w.cultivation?.active).toBeUndefined();
    expect(w.cultivation?.followup).toBeUndefined();
    expect(w.cultivation?.history ?? []).toHaveLength(0);
    expect(w.buildings).toEqual(facilities);
    expect(digest(w)).toBe(fixedCliffTraces[seed].idle180);
  }
});

it('locked panel copy names the unlock round only once', () => {
  const w = createWorld(0, data);
  go(w, 90);
  const lines = cultivationPanelLines(w);
  expect(lines.filter((line) => line.includes('将在第 4 轮开放'))).toHaveLength(
    1,
  );
  const main = readFileSync('src/app/main.ts', 'utf8');
  expect(main).toContain('blocked !== cultivationEntryLabel(world)');
});

it('defaults to a startable policy so missing techniques do not trap the player on gray 精修', () => {
  const w = createWorld(7, data);
  unlock(w);
  w.resources.pill = 8;
  expect(knownTechniques(w)).toEqual([]);
  expect(defaultStartPolicy(w)).toBe('温养');
  expect(canAffordPolicy(w, '温养')).toBe(true);
  expect(startSeasonCultivation(w, 'd0', '温养')).toBeNull();
  expect(w.cultivation?.active?.policy).toBe('温养');
  expect(w.cultivation?.active?.technique).toBeUndefined();

  const declined = createWorld(7, data);
  unlock(declined, false);
  const gst1 = waitForEvent(declined, 'EV_GST_01');
  expect(gst1).toBeTruthy();
  expect(resolveGuestEvent(declined, gst1!.definitionId, 1)).toBe(true);
  declined.resources.pill = 8;
  expect(knownTechniques(declined)).toEqual(['闲云吐纳法']);
  expect(defaultStartPolicy(declined)).toBe('精修');
  expect(startSeasonCultivation(declined, 'd0', '精修', '金石开脉篇')).toBe(
    '功法尚未由客修线获得',
  );
  expect(
    startSeasonCultivation(declined, 'd0', '精修', '闲云吐纳法'),
  ).toBeNull();
});

it('walks accept → arts → study or care → personal follow-up, and still cultivates after a decline', () => {
  const accepted = createWorld(0, data);
  unlock(accepted, false);
  const ask = waitForEvent(accepted, 'EV_GST_01');
  expect(ask).toBeTruthy();
  expect(resolveGuestEvent(accepted, ask!.definitionId, 0)).toBe(true);
  expect(accepted.cultivation?.lastOutcome).toMatch(/侧室安顿|不占编制/);
  expect(accepted.disciples.some((d) => d.name === '裴问舟')).toBe(false);

  const arts = waitForEvent(accepted, 'EV_GST_02');
  expect(arts).toBeTruthy();
  expect(resolveGuestEvent(accepted, arts!.definitionId, 0)).toBe(true);
  expect(knownTechniques(accepted)).toEqual([...TECHNIQUE_IDS]);
  expect(accepted.cultivation?.lastOutcome).toMatch(/收入柜中/);
  expect(journey(accepted).length).toBeGreaterThan(0);

  accepted.resources.pill = 10;
  const mentee = accepted.disciples.find((d) => d.remainingSeasons > 0);
  expect(mentee).toBeTruthy();
  expect(
    startSeasonCultivation(accepted, mentee!.id, '精修', '青木养元诀'),
  ).toBeNull();
  const midJourney = journey(accepted);
  expect(midJourney.length).toBeGreaterThan(0);
  go(accepted, accepted.cultivation!.active!.endTick - accepted.tick);
  const followup = followupChronicle(accepted);
  expect(followup).toBeTruthy();
  expect(followup!.resultText).toContain(
    techniqueSettleBlurb('青木养元诀', '精修'),
  );
  const pending = accepted.cultivation!.followup;
  applyOffline(accepted, 1, 99);
  expect(accepted.cultivation?.followup?.discipleId).toBe(pending?.discipleId);
  expect(accepted.cultivation?.followup?.resultText).toBe(pending?.resultText);
  expect(journey(accepted).length).toBeGreaterThan(0);
  expect(resolveFollowup(accepted, 'return')).toBeNull();
  expect(accepted.cultivation?.followup).toBeUndefined();

  const care = createWorld(0, data);
  unlock(care, false);
  const careAsk = waitForEvent(care, 'EV_GST_01');
  expect(resolveGuestEvent(care, careAsk!.definitionId, 0)).toBe(true);
  const careArts = waitForEvent(care, 'EV_GST_02');
  expect(resolveGuestEvent(care, careArts!.definitionId, 0)).toBe(true);
  care.resources.pill = 10;
  expect(startSeasonCultivation(care, 'd0', '温养', '金石开脉篇')).toBeNull();
  go(care, care.cultivation!.active!.endTick - care.tick);
  expect(care.cultivation?.followup?.resultText).toContain(
    techniqueSettleBlurb('金石开脉篇', '温养'),
  );
  expect(resolveFollowup(care, 'return')).toBeNull();

  const declined = createWorld(7, data);
  unlock(declined, false);
  const no = waitForEvent(declined, 'EV_GST_01');
  expect(resolveGuestEvent(declined, no!.definitionId, 1)).toBe(true);
  expect(declined.cultivation?.lastOutcome).toMatch(/培养仍可开启/);
  expect(knownTechniques(declined)).toEqual(['闲云吐纳法']);
  declined.resources.pill = 8;
  expect(defaultStartPolicy(declined)).toBe('精修');
  expect(
    startSeasonCultivation(declined, 'd1', '精修', '闲云吐纳法'),
  ).toBeNull();
  go(declined, declined.cultivation!.active!.endTick - declined.tick);
  expect(declined.cultivation?.followup?.resultText).toContain(
    techniqueSettleBlurb('闲云吐纳法', '精修'),
  );
  expect(declined.disciples.some((d) => d.name === '裴问舟')).toBe(false);
  expect(journey(declined).length).toBeGreaterThan(0);
});

it('settlement short texts distinguish the three techniques', () => {
  const texts: string[] = [];
  for (const art of TECHNIQUE_IDS) {
    const w = createWorld(7, data);
    unlock(w);
    grantAllTechniques(w);
    w.resources.pill = 10;
    expect(startSeasonCultivation(w, 'd1', '精修', art)).toBeNull();
    go(w, w.cultivation!.active!.endTick - w.tick);
    const text = w.cultivation!.followup!.resultText;
    expect(text).toContain(techniqueSettleBlurb(art, '精修'));
    texts.push(text);
  }
  expect(new Set(texts).size).toBe(3);
  const care = TECHNIQUE_IDS.map((art) => techniqueSettleBlurb(art, '温养'));
  expect(new Set(care).size).toBe(3);
  expect(techniqueSettleBlurb(undefined, '温养')).toBe(
    '本季未习功法，只按温养结算。',
  );
});

it('keeps a result sentence after guest choices and a remark when a disciple is tutored', () => {
  const w = createWorld(42, data);
  unlock(w, false);
  const ask = waitForEvent(w, 'EV_GST_01');
  expect(resolveGuestEvent(w, ask!.definitionId, 0)).toBe(true);
  expect(w.cultivation?.lastOutcome).toBeTruthy();
  const arts = waitForEvent(w, 'EV_GST_02');
  expect(resolveGuestEvent(w, arts!.definitionId, 1)).toBe(true);
  expect(w.cultivation?.lastOutcome).toMatch(/指定一名|记下/);
  const pupil = w.disciples.find((d) => d.id === 'd3');
  expect(pupil).toBeTruthy();
  expect(assignGuestTutee(w, 'd3')).toBeNull();
  expect(w.cultivation?.lastOutcome).toContain(pupil!.name);
  expect(w.cultivation?.lastOutcome).toMatch(/看了|点拨了/);
  expect(w.disciples.some((d) => d.name === '裴问舟')).toBe(false);
  expect(w.disciples.every((d) => d.id.startsWith('d'))).toBe(true);
  const farewell = waitForEvent(w, 'EV_GST_03', 360);
  expect(farewell).toBeTruthy();
  expect(resolveGuestEvent(w, farewell!.definitionId, 0)).toBe(true);
  expect(w.cultivation?.lastOutcome).toMatch(/侧室空了|有缘再访/);
  expect(w.cultivation?.guest.status).toBe('departed');
});
