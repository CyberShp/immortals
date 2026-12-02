import { z } from 'zod';
import { apprenticeshipConflict } from './apprenticeship';
import { CONFIG as C } from './config';
import type { Disciple } from './data';
import { furnaceDutyConflict } from './furnace-duty';
import type { World } from './world';

const targetXp = C.xpThreshold[2];
const nat = z.number().int().nonnegative();
const assignment = z.object({
  discipleId: z.string().min(1),
  name: z.string().min(1),
  startTick: nat,
  startXp: z.number().nonnegative().lt(targetXp),
  practiceSteps: nat.max(C.stepsPerRound),
});
const conclusions = {
  ready: '修为已足，静修结束。正等宗门排出筑基请示。',
  petition: '筑基请示已到，静修结束。',
  success: '弟子冲关成功，已是筑基门人。',
  failed: '此次冲关未成，弟子受了伤。',
  postponed: '此次筑基请示已选择暂缓。',
  expired: '一季期满，弟子回到平日排班。',
  cancelled: '掌门撤回了这次静修。',
  departed: '弟子已离山，静修中止。',
  absent: '弟子已不在册，静修结束。',
  deceased: '弟子已故，静修结束。',
  changed: '弟子境界已变，静修结束。',
  displaced: '此前的筑基请示已移出待办，静候下次请示。',
} as const;
const conclusion = z.enum(
  Object.keys(conclusions) as (keyof typeof conclusions)[],
);
const completed = assignment
  .extend({
    finishedTick: nat,
    finalXp: z.number().nonnegative(),
    outcome: conclusion,
    requestId: z.string().min(1).optional(),
  })
  .refine(
    (entry) =>
      entry.finishedTick >= entry.startTick &&
      entry.finishedTick - entry.startTick <= C.stepsPerRound &&
      entry.practiceSteps <= entry.finishedTick - entry.startTick,
    { message: '静修日期与已修步数不符' },
  );
type Completed = z.infer<typeof completed>;
export const foundationPreparationSchema = z
  .object({
    active: assignment.optional(),
    last: completed.optional(),
    // The newest receipt stays in last so a save written before personal receipts
    // can be read directly. Other disciples each get at most one earlier receipt.
    previous: z.array(completed).optional(),
  })
  .superRefine((s, ctx) => {
    const ids = new Set([s.last?.discipleId]);
    let latest = s.last?.finishedTick;
    for (const [i, r] of (s.previous ?? []).entries()) {
      if (
        latest === undefined ||
        r.finishedTick > latest ||
        ids.has(r.discipleId)
      )
        ctx.addIssue({
          code: 'custom',
          path: ['previous', i],
          message: '门人静修回执重复或结算次序不符',
        });
      ids.add(r.discipleId);
      latest = r.finishedTick;
    }
  });

export interface PreparationView {
  discipleId: string;
  name: string;
  startTick: number;
  endTick: number;
  finishedTick: number | null;
  practiceSteps: number;
  startXp: number;
  xp: number;
  targetXp: number;
  result: string | null;
  petitionId: string | null;
}

function petition(w: World, id: string, requestId?: string) {
  return w.events.find(
    (e) =>
      e.definitionId === 'EV_BRK_02' &&
      e.roles.A === id &&
      (requestId === undefined || e.id === requestId),
  );
}

export function foundationPreparationConflict(w: World, discipleId: string) {
  return w.foundationPreparation?.active?.discipleId === discipleId
    ? '这名弟子正在备筑基，请先撤回静修。'
    : null;
}

function eligibility(w: World, d: Disciple) {
  if (!d.remainingSeasons || d.realm.major !== '炼气' || d.realm.layer !== 3)
    return '请点选在册的炼气三层弟子。';
  if (d.state.awayUntil) return '弟子尚在山外，待归山后再排静修。';
  if (d.state.injuredUntil > w.tick || d.flags.静养)
    return '弟子正在养伤或静养。';
  if (petition(w, d.id)) return '此人的筑基请示已经到了。';
  if (d.realm.xp >= targetXp) return '修为已足，静候正常筑基请示。';
  if (
    w.events.some((e) => e.definitionId === 'EV_ADV_01' && e.roles.A === d.id)
  )
    return '此人已有待决的下山请示。';
  if (
    [w.cultivation?.active, w.cultivation?.followup].some(
      (item) => item?.discipleId === d.id && item.policy === '精修',
    )
  )
    return '此人的一季精修尚未结清。';
  const course = apprenticeshipConflict(w, d.id);
  if (course) return course;
  const furnace = furnaceDutyConflict(w, d.id);
  if (furnace) return furnace;
  return w.foundationPreparation?.active ? '宗门已有一人预约静修。' : null;
}

function personalReceipt(w: World, id: string) {
  const state = w.foundationPreparation;
  return state?.last?.discipleId === id
    ? state.last
    : state?.previous?.find((r) => r.discipleId === id);
}
function receiptView(w: World, r: Completed): PreparationView {
  const pending =
    r.outcome === 'petition'
      ? petition(w, r.discipleId, r.requestId)
      : undefined;
  return {
    discipleId: r.discipleId,
    name: r.name,
    startTick: r.startTick,
    startXp: r.startXp,
    practiceSteps: r.practiceSteps,
    endTick: r.startTick + C.stepsPerRound,
    finishedTick: r.finishedTick,
    xp: r.finalXp,
    targetXp,
    result: conclusions[r.outcome],
    petitionId: pending && pending.id === r.requestId ? pending.id : null,
  };
}
export function getFoundationPreparationReceipt(
  w: World,
  discipleId: string,
): PreparationView | null {
  const receipt = personalReceipt(w, discipleId);
  return receipt ? receiptView(w, receipt) : null;
}

export function getFoundationWait(w: World, discipleId: string) {
  const receipt = personalReceipt(w, discipleId);
  if (
    !receipt ||
    (receipt.outcome !== 'ready' && receipt.outcome !== 'petition')
  )
    return null;
  const own = petition(w, discipleId, receipt.requestId);
  const involved = w.events.find(
    (event) =>
      event.definitionId &&
      event !== own &&
      Object.values(event.roles).includes(discipleId),
  );
  const other = w.events.find(
    (event) =>
      event.definitionId === 'EV_BRK_02' && event.roles.A !== discipleId,
  );
  return {
    petitionId: own && own.createdTick >= receipt.startTick ? own.id : null,
    involved: involved ? { id: involved.id, hint: involved.hint } : null,
    otherName: other
      ? w.disciples.find((d) => d.id === other.roles.A)?.name
      : undefined,
  };
}

export function getFoundationPreparation(w: World) {
  const state = w.foundationPreparation;
  const candidates = w.disciples
    .filter(
      (d) =>
        d.remainingSeasons > 0 &&
        d.realm.major === '炼气' &&
        d.realm.layer === 3,
    )
    .map((d) => ({
      discipleId: d.id,
      name: d.name,
      xp: d.realm.xp,
      targetXp,
      blocked: eligibility(w, d),
    }));
  const active = state?.active,
    last = state?.last;
  const activeView: PreparationView | null = active
    ? {
        ...active,
        endTick: active.startTick + C.stepsPerRound,
        finishedTick: null,
        xp:
          w.disciples.find((d) => d.id === active.discipleId)?.realm.xp ??
          active.startXp,
        targetXp,
        result: null,
        petitionId: null,
      }
    : null;
  const lastView = last ? receiptView(w, last) : null;
  const receipts = lastView
    ? [lastView, ...(state?.previous ?? []).map((r) => receiptView(w, r))]
    : [];
  return { candidates, active: activeView, last: lastView, receipts };
}

export function startFoundationPreparation(
  w: World,
  discipleId: string,
): string | null {
  const d = w.disciples.find((d) => d.id === discipleId);
  if (!d) return '找不到这名弟子。';
  const reason = eligibility(w, d);
  if (reason) return reason;
  const state = (w.foundationPreparation ??= {});
  state.active = {
    discipleId: d.id,
    name: d.name,
    startTick: w.tick,
    startXp: d.realm.xp,
    practiceSteps: 0,
  };
  return null;
}

function finish(w: World, outcome: keyof typeof conclusions) {
  const state = w.foundationPreparation;
  const active = state?.active;
  if (!state || !active) return;
  const d = w.disciples.find((d) => d.id === active.discipleId);
  if (state.last && state.last.discipleId !== active.discipleId)
    state.previous = [
      state.last,
      ...(state.previous ?? []).filter(
        (r) => r.discipleId !== active.discipleId,
      ),
    ];
  state.last = {
    ...active,
    finishedTick: w.tick,
    finalXp: d?.realm.xp ?? active.startXp,
    outcome,
  };
  delete state.active;
}

export function cancelFoundationPreparation(
  w: World,
  discipleId: string,
): string | null {
  if (w.foundationPreparation?.active?.discipleId !== discipleId)
    return '此人没有在办的静修。';
  finish(w, 'cancelled');
  return null;
}

// Called after the ordinary rest check. One assigned step always uses the normal
// meditation action, energy cost, seats and XP calculation in world.step.
export function foundationPreparationAction(w: World, d: Disciple) {
  const active = w.foundationPreparation?.active;
  if (
    !active ||
    active.discipleId !== d.id ||
    w.tick > active.startTick + C.stepsPerRound ||
    d.realm.major !== '炼气' ||
    d.realm.layer !== 3 ||
    d.realm.xp >= targetXp ||
    petition(w, d.id)
  )
    return;
  if (d.state.injuredUntil > w.tick || d.flags.静养) return 'recover';
  active.practiceSteps++;
  return 'practice';
}

export function tickFoundationPreparation(w: World, endOfStep = true) {
  const state = w.foundationPreparation;
  if (!state) return;
  const active = state.active;
  if (active) {
    const d = w.disciples.find((d) => d.id === active.discipleId);
    if (!d) finish(w, 'absent');
    else if (!d.remainingSeasons) finish(w, 'deceased');
    else if (d.state.awayUntil) finish(w, 'departed');
    else if (petition(w, d.id)) finish(w, 'petition');
    else if (d.realm.major !== '炼气' || d.realm.layer !== 3)
      finish(w, 'changed');
    else if (d.realm.xp >= targetXp) finish(w, 'ready');
    else if (endOfStep && w.tick >= active.startTick + C.stepsPerRound)
      finish(w, 'expired');
  }
  if (state.last) updatePetition(w, state.last);
  for (const receipt of state.previous ?? []) updatePetition(w, receipt);
}

function updatePetition(w: World, last: Completed) {
  if (last.outcome !== 'ready' && last.outcome !== 'petition') return;
  const disciple = w.disciples.find((d) => d.id === last.discipleId);
  if (!disciple?.remainingSeasons) {
    last.outcome = disciple ? 'deceased' : 'absent';
    return;
  }
  const next = petition(w, last.discipleId, last.requestId);
  if (last.requestId && next?.id !== last.requestId) {
    last.outcome = 'displaced';
    return;
  }
  if (next && next.createdTick >= last.startTick) {
    last.outcome = 'petition';
    last.requestId = next.id;
  }
}

export function recordFoundationResolution(
  w: World,
  e: World['events'][number],
  postponed: boolean,
) {
  if (e.definitionId !== 'EV_BRK_02') return;
  const state = w.foundationPreparation;
  if (!state) return;
  if (state.active?.discipleId === e.roles.A) finish(w, 'petition');
  const last = personalReceipt(w, e.roles.A);
  if (
    !last ||
    e.createdTick < last.startTick ||
    (last.requestId && last.requestId !== e.id) ||
    (last.outcome !== 'ready' && last.outcome !== 'petition')
  )
    return;
  const d = w.disciples.find((d) => d.id === last.discipleId);
  if (!d || !d.remainingSeasons) last.outcome = d ? 'deceased' : 'absent';
  else
    last.outcome = postponed
      ? 'postponed'
      : d.realm.major === '筑基'
        ? 'success'
        : 'failed';
}
