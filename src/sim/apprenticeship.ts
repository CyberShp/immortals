import { z } from 'zod';
import { CONFIG } from './config';
import { buildingDefinitions } from './catalog';
import type { Disciple } from './data';
import type { World } from './world';

const required = 6;
const duration = CONFIG.stepsPerRound;
const terrace = '静修室';
const seats = buildingDefinitions.find((b) => b.id === 'B_MEDIT')!.capacity;
const nat = z.number().int().nonnegative();
const people = z.object({
  teacherId: z.string().min(1),
  teacherName: z.string().min(1),
  pupilId: z.string().min(1),
  pupilName: z.string().min(1),
});
const course = people.extend({ startTick: nat, lessons: nat.max(required) });
const outcomes = {
  learned: '六课已成，师父亲授守窍诀，师徒关系记入名册。',
  cancelled: '掌门撤回了本季课程。',
  expired: '一季期满，授课次数尚不足六次。',
  lostTeacher: '师父已故或已不在册，本季课程结束。',
  lostPupil: '徒弟已故或已不在册，本季课程结束。',
  advanced: '徒弟已筑基，本季炼气课程结束。',
} as const;
const outcomeSchema = z.enum(
  Object.keys(outcomes) as (keyof typeof outcomes)[],
);
const lastCourse = course.extend({ finishedTick: nat, outcome: outcomeSchema });
const transmission = people.extend({
  learnedTick: nat,
  injury: z.object({ failedTick: nat, until: nat }).optional(),
  use: z
    .object({
      tick: nat,
      steps: nat.min(1).max(10),
      failedTick: nat.optional(),
    })
    .optional(),
});
export const apprenticeshipSchema = z
  .object({
    active: course.optional(),
    last: lastCourse.optional(),
    lineage: z.array(transmission),
  })
  .superRefine((s, ctx) => {
    if (new Set(s.lineage.map((l) => l.pupilId)).size !== s.lineage.length)
      ctx.addIssue({
        code: 'custom',
        path: ['lineage'],
        message: '徒弟师承重复',
      });
    for (const c of [s.active, s.last, ...s.lineage])
      if (c && c.teacherId === c.pupilId)
        ctx.addIssue({ code: 'custom', message: '师徒不能为同一人' });
    if (
      s.active &&
      (s.active.lessons >= required ||
        s.lineage.some((l) => l.pupilId === s.active!.pupilId))
    )
      ctx.addIssue({
        code: 'custom',
        path: ['active'],
        message: '这名徒弟已学成',
      });
    if (
      s.last &&
      ((s.last.outcome === 'learned') !== (s.last.lessons === required) ||
        s.last.finishedTick < s.last.startTick ||
        s.last.finishedTick > s.last.startTick + duration ||
        s.last.lessons > s.last.finishedTick - s.last.startTick)
    )
      ctx.addIssue({
        code: 'custom',
        path: ['last'],
        message: '授课结算日期或次数不符',
      });
    for (const [i, l] of s.lineage.entries()) {
      const proof = l.injury;
      if (
        proof &&
        (l.use ||
          proof.failedTick < l.learnedTick ||
          ![30, 60].includes(proof.until - proof.failedTick))
      )
        ctx.addIssue({
          code: 'custom',
          path: ['lineage', i, 'injury'],
          message: '冲关伤势凭据不符',
        });
      if (
        l.use &&
        (l.use.tick < l.learnedTick ||
          (l.use.failedTick !== undefined &&
            (l.use.failedTick < l.learnedTick ||
              l.use.failedTick > l.use.tick)))
      )
        ctx.addIssue({
          code: 'custom',
          path: ['lineage', i, 'use'],
          message: '调息与出师或冲关日期不符',
        });
    }
  });
type Course = z.infer<typeof course>;
type Transmission = z.infer<typeof transmission>;

const byId = (w: World, id: string) => w.disciples.find((d) => d.id === id);
const onTerrace = (d: Disciple) =>
  d.state.behavior === '修炼' && d.state.location === terrace;
const resting = (d: Disciple) =>
  d.needs.energy < CONFIG.restBelow ||
  (d.state.behavior === '休息' && d.needs.energy < CONFIG.restUntil);

export function apprenticeshipConflict(w: World, id: string) {
  const c = w.apprenticeship?.active;
  return c && (c.teacherId === id || c.pupilId === id)
    ? '此人已约定师徒同修，可先撤课。'
    : null;
}
function reserved(w: World, id: string) {
  const pupil = w.cultivation?.active;
  const followup = w.cultivation?.followup;
  if (
    [pupil, followup].some((x) => x?.discipleId === id && x.policy === '精修')
  )
    return '一季精修尚未结清。';
  if (w.foundationPreparation?.active?.discipleId === id)
    return '此人已在备筑基。';
  if (w.mountainAid?.active?.duty?.attendantId === id)
    return '此人正为山下药约值炉。';
  return null;
}
function eligibility(w: World, d: Disciple, isTeacher: boolean) {
  if (!d.remainingSeasons) return '此人已故。';
  if (d.realm.major !== (isTeacher ? '筑基' : '炼气'))
    return isTeacher ? '师父须已筑基。' : '徒弟须在炼气境。';
  if (!isTeacher && w.apprenticeship?.lineage.some((l) => l.pupilId === d.id))
    return '此人已学成守窍诀。';
  if (d.state.awayUntil) return '等此人归山后再拜师。';
  if (d.state.injuredUntil > w.tick) return '此人有伤，先养伤。';
  if (
    w.events.some((e) => e.definitionId === 'EV_ADV_01' && e.roles.A === d.id)
  )
    return '此人已有下山请示待决。';
  return (
    reserved(w, d.id) ??
    (w.apprenticeship?.active ? '本宗已有一对师徒开课。' : null)
  );
}
function recoveryBlocked(w: World, l: Transmission) {
  if (l.use) return '守窍诀已用过一次。';
  const d = byId(w, l.pupilId);
  if (!d?.remainingSeasons) return '这位门人已故或已不在册。';
  if (
    !l.injury ||
    d.state.injuredUntil <= w.tick ||
    d.state.injuredUntil > l.injury.until
  )
    return '当前没有本人冲关失败留下的伤势。';
  return null;
}

function courseStatus(w: World, c: Course) {
  const teacher = byId(w, c.teacherId),
    pupil = byId(w, c.pupilId);
  if (!teacher?.remainingSeasons || !pupil?.remainingSeasons)
    return '师徒未齐。';
  for (const d of [teacher, pupil]) {
    if (d.state.awayUntil) return '等' + d.name + '归山。';
    if (d.state.injuredUntil > w.tick) return d.name + '先养伤。';
    if (resting(d)) return d.name + '先休息。';
    if (d.state.stepsLeft > 0 && !onTerrace(d))
      return d.name + '先做完手上的事。';
  }
  return onTerrace(teacher) && onTerrace(pupil)
    ? '师徒已在共修崖台。'
    : '等两人到共修崖台入座。';
}

export function getApprenticeship(w: World) {
  const state = w.apprenticeship;
  const candidates = (teacher: boolean) =>
    w.disciples
      .filter(
        (d) =>
          d.remainingSeasons && d.realm.major === (teacher ? '筑基' : '炼气'),
      )
      .map((d) => ({
        id: d.id,
        name: d.name,
        blocked: eligibility(w, d, teacher),
      }));
  const describe = (
    c: Course,
    finishedTick: number | null,
    result: string | null,
  ) => ({
    ...c,
    endTick: c.startTick + duration,
    required,
    finishedTick,
    result,
    status: result ?? courseStatus(w, c),
  });
  return {
    teachers: candidates(true),
    pupils: candidates(false),
    active: state?.active ? describe(state.active, null, null) : null,
    last: state?.last
      ? describe(
          state.last,
          state.last.finishedTick,
          outcomes[state.last.outcome],
        )
      : null,
    lineage: (state?.lineage ?? []).map((l) => {
      const blocked = recoveryBlocked(w, l);
      return {
        teacherId: l.teacherId,
        teacherName: l.teacherName,
        pupilId: l.pupilId,
        pupilName: l.pupilName,
        learnedTick: l.learnedTick,
        usedTick: l.use?.tick ?? null,
        shortenedSteps: l.use?.steps ?? 0,
        recoveryBlocked: blocked,
        availableSteps: blocked
          ? 0
          : Math.min(10, byId(w, l.pupilId)!.state.injuredUntil - w.tick),
      };
    }),
  };
}
export function startApprenticeship(
  w: World,
  teacherId: string,
  pupilId: string,
): string | null {
  const teacher = byId(w, teacherId),
    pupil = byId(w, pupilId);
  if (!teacher || !pupil || teacher === pupil)
    return '请点选两位不同的在册门人。';
  const reason = eligibility(w, teacher, true) ?? eligibility(w, pupil, false);
  if (reason) return reason;
  const s = (w.apprenticeship ??= { lineage: [] });
  s.active = {
    teacherId,
    teacherName: teacher.name,
    pupilId,
    pupilName: pupil.name,
    startTick: w.tick,
    lessons: 0,
  };
  return null;
}
function finish(w: World, outcome: keyof typeof outcomes) {
  const s = w.apprenticeship,
    c = s?.active;
  if (!s || !c) return;
  s.last = { ...c, finishedTick: w.tick, outcome };
  delete s.active;
}
export function cancelApprenticeship(
  w: World,
  teacherId: string,
  pupilId: string,
): string | null {
  const c = w.apprenticeship?.active;
  if (!c || c.teacherId !== teacherId || c.pupilId !== pupilId)
    return '这对师徒没有在办课程。';
  finish(w, 'cancelled');
  return null;
}
function available(w: World, d: Disciple) {
  return (
    d.remainingSeasons > 0 &&
    !d.state.awayUntil &&
    d.state.injuredUntil <= w.tick &&
    !resting(d) &&
    !reserved(w, d.id)
  );
}
export function seatedForLesson(w: World, d: Disciple) {
  const c = w.apprenticeship?.active;
  return (
    !!c &&
    (d.id === c.teacherId || d.id === c.pupilId) &&
    onTerrace(d) &&
    available(w, d)
  );
}
// Only a free action can come to the terrace. An ongoing shift or a forced rest
// still follows the original scheduler. Existing intensive training gets its seat first.
export function tryApprenticeSeat(w: World, d: Disciple) {
  const c = w.apprenticeship?.active;
  if (
    !c ||
    (d.id !== c.teacherId && d.id !== c.pupilId) ||
    w.tick > c.startTick + duration ||
    !available(w, d)
  )
    return false;
  const other = byId(w, d.id === c.teacherId ? c.pupilId : c.teacherId);
  if (!other || !available(w, other)) return false;
  const priority = [
    w.foundationPreparation?.active?.discipleId,
    w.cultivation?.active?.policy === '精修'
      ? w.cultivation.active.discipleId
      : undefined,
  ];
  const occupied = w.disciples.filter(
    (x) =>
      x.id !== d.id &&
      x.remainingSeasons &&
      !x.state.awayUntil &&
      (onTerrace(x) || priority.includes(x.id)),
  ).length;
  if (
    occupied >= seats ||
    !w.buildings.some((b) => b.id === 'B_MEDIT' && b.level > 0)
  )
    return false;
  if (d.state.location !== terrace) d.flags.walkUntil = w.tick + 1;
  d.state.behavior = '修炼';
  d.state.location = terrace;
  d.state.stepsLeft = 1;
  return true;
}

export function settleApprenticeship(w: World, deadline = false) {
  const c = w.apprenticeship?.active;
  if (!c) return;
  if (!byId(w, c.teacherId)?.remainingSeasons) finish(w, 'lostTeacher');
  else if (!byId(w, c.pupilId)?.remainingSeasons) finish(w, 'lostPupil');
  else if (byId(w, c.pupilId)?.realm.major !== '炼气') finish(w, 'advanced');
  else if (deadline && w.tick >= c.startTick + duration) finish(w, 'expired');
}
export function recordSharedLesson(w: World, attendees: readonly string[]) {
  const s = w.apprenticeship,
    c = s?.active;
  if (
    !s ||
    !c ||
    w.tick > c.startTick + duration ||
    !attendees.includes(c.teacherId) ||
    !attendees.includes(c.pupilId)
  )
    return;
  const t = byId(w, c.teacherId)!,
    p = byId(w, c.pupilId)!;
  if (
    t.realm.major !== '筑基' ||
    p.realm.major !== '炼气' ||
    w.disciples.filter(
      (d) => d.remainingSeasons && !d.state.awayUntil && onTerrace(d),
    ).length > seats
  )
    return;
  if (++c.lessons < required) return;
  for (const [a, b, tag] of [
    [t, p, '徒弟'],
    [p, t, '师父'],
  ] as const) {
    const bond = (a.relations[b.id] ??= { value: 0, tags: [] });
    if (!bond.tags.includes(tag)) bond.tags.push(tag);
    bond.value = Math.min(100, bond.value + required);
  }
  s.lineage.push({
    teacherId: t.id,
    teacherName: t.name,
    pupilId: p.id,
    pupilName: p.name,
    learnedTick: w.tick,
  });
  finish(w, 'learned');
}

export function rememberApprenticeInjury(
  w: World,
  d: Disciple,
  fromBreakthrough: boolean,
) {
  const l = w.apprenticeship?.lineage.find((x) => x.pupilId === d.id && !x.use);
  if (!l) return;
  if (fromBreakthrough)
    l.injury = { failedTick: w.tick, until: d.state.injuredUntil };
  else delete l.injury;
}
export function useApprenticeBreathing(
  w: World,
  pupilId: string,
): string | null {
  const l = w.apprenticeship?.lineage.find((l) => l.pupilId === pupilId);
  if (!l) return '这名门人还没有学成守窍诀。';
  const reason = recoveryBlocked(w, l);
  if (reason) return reason;
  const d = byId(w, pupilId)!;
  const steps = Math.min(10, d.state.injuredUntil - w.tick);
  d.state.injuredUntil -= steps;
  l.use = { tick: w.tick, steps, failedTick: l.injury!.failedTick };
  delete l.injury;
  return null;
}
