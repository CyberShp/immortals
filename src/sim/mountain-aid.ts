import { z } from 'zod';
import { buildingDefinitions } from './catalog';
import { CONFIG } from './config';
import { log } from './journal';
import type { World } from './world';
import {
  furnaceDutySchema,
  furnaceRestingForStock,
  releaseUnavailableFurnaceDuty,
} from './furnace-duty';

const costs = { herb: 30, stone: 20, pill: 2 } as const;
const resourceNames = { herb: '灵草', stone: '灵石', pill: '丹药' } as const;
const requiredPills = 2;
const durationSteps = CONFIG.stepsPerRound;
const tick = z.number().int().nonnegative();
const furnace = buildingDefinitions.find((b) => b.id === 'B_ALCHEMY')!.output;

const orderSchema = z
  .object({
    startedTick: tick,
    deadlineTick: tick,
    duty: furnaceDutySchema.optional(),
    delivered: z.number().int().min(0).lt(requiredPills),
  })
  .refine((order) => order.deadlineTick > order.startedTick);

const receiptSchema = z
  .object({
    outcome: z.enum(['completed', 'expired']),
    startedTick: tick,
    finishedTick: tick,
    duty: furnaceDutySchema.optional(),
    delivered: z.number().int().min(0).max(requiredPills),
    visit: z
      .object({
        discipleId: z.string().min(1),
        name: z.string().min(1),
        treatedTick: tick,
        shortenedSteps: z.number().int().min(1).max(durationSteps),
        reservedTick: tick.optional(),
      })
      .optional(),
  })
  .refine(
    (receipt) =>
      receipt.finishedTick > receipt.startedTick &&
      (receipt.outcome === 'completed') ===
        (receipt.delivered === requiredPills) &&
      (!receipt.visit ||
        (receipt.outcome === 'completed' &&
          receipt.visit.treatedTick >= receipt.finishedTick &&
          (receipt.visit.reservedTick === undefined ||
            (receipt.visit.reservedTick >= receipt.finishedTick &&
              receipt.visit.reservedTick <= receipt.visit.treatedTick)))),
  );

export const mountainAidSchema = z
  .object({
    active: orderSchema.optional(),
    lastReceipt: receiptSchema.optional(),
    visitAvailable: z.boolean(),
    reservation: z
      .object({
        discipleId: z.string().min(1),
        name: z.string().min(1),
        reservedTick: tick,
      })
      .optional(),
  })
  .refine(
    (state) =>
      (!state.visitAvailable ||
        (!state.active &&
          state.lastReceipt?.outcome === 'completed' &&
          !state.lastReceipt.visit)) &&
      (!state.reservation ||
        (state.visitAvailable &&
          state.reservation.reservedTick >= state.lastReceipt!.finishedTick)),
  );

function patientEligible(w: World, d: World['disciples'][number]) {
  return (
    d.remainingSeasons > 0 &&
    !d.state.awayUntil &&
    d.state.injuredUntil > w.tick
  );
}

function canWaitForVisit(w: World, d: World['disciples'][number]) {
  return (
    d.remainingSeasons > 0 &&
    !d.state.awayUntil &&
    d.state.injuredUntil <= w.tick
  );
}

function productionHint(w: World) {
  if (!w.buildings.some((b) => b.id === 'B_ALCHEMY' && b.level > 0))
    return '先建炼丹房，弟子才能开炉。';
  const stopped = Number(w.flags.alchemyStop ?? 0) - w.tick;
  if (stopped > 0) return `丹炉停工，还需 ${stopped} 步恢复。`;
  if (furnaceRestingForStock(w))
    return '丹仓已满，暂歇新炉。接下药约后可为医馆开炉。';
  const stepsLeft = Number(w.flags.alchemySteps ?? 0);
  const working = w.disciples.some(
    (d) =>
      d.remainingSeasons > 0 &&
      !d.state.awayUntil &&
      d.state.behavior === '做工' &&
      d.state.location === '炼丹房',
  );
  if (stepsLeft > 0) {
    return working
      ? `炉中还需劳作 ${stepsLeft} 步才能开炉见丹。`
      : `炉中还需劳作 ${stepsLeft} 步，等弟子回到炼丹岗。`;
  }
  if (
    w.resources.herb < furnace.herbCost ||
    w.resources.stone < furnace.stoneCost
  )
    return `下一炉要灵草 ${furnace.herbCost}、灵石 ${furnace.stoneCost}，正等材料。`;
  return working
    ? '炼丹弟子已到岗，下一炉备料齐全。'
    : '材料齐全，等弟子到炼丹岗开炉。';
}

export function mountainAidView(w: World) {
  const unlocked = w.buildings.some((b) => b.id === 'B_HALL' && b.level >= 2);
  const state = w.mountainAid;
  const active = state?.active;
  const visitAvailable = state?.visitAvailable ?? false;
  const startBlockers: string[] = [];
  if (!unlocked) startBlockers.push('问衡堂开放后可接药约。');
  if (active) startBlockers.push('这份药约结清后才能再接。');
  if (visitAvailable) startBlockers.push('先为一位在山的受伤弟子安排回诊。');
  for (const key of ['herb', 'stone', 'pill'] as const) {
    const missing = costs[key] - w.resources[key];
    if (missing > 0)
      startBlockers.push(
        `备货还缺${resourceNames[key]} ${Math.ceil(missing)}。`,
      );
  }
  return {
    unlocked,
    costs: { ...costs },
    durationSteps,
    requiredPills,
    productionHint: productionHint(w),
    startBlockers,
    active: active
      ? { ...active, remainingSteps: Math.max(0, active.deadlineTick - w.tick) }
      : null,
    visitAvailable,
    reservation: state?.reservation ? { ...state.reservation } : null,
    reservationCandidates:
      visitAvailable && !state?.reservation
        ? w.disciples
            .filter((d) => canWaitForVisit(w, d))
            .map(({ id, name }) => ({ id, name }))
        : [],
    eligiblePatients: w.disciples
      .filter((d) => patientEligible(w, d))
      .map((d) => ({
        id: d.id,
        name: d.name,
        injurySteps: d.state.injuredUntil - w.tick,
      })),
    lastReceipt: state?.lastReceipt ? structuredClone(state.lastReceipt) : null,
  };
}

export function startMountainAid(w: World): string | null {
  const { startBlockers } = mountainAidView(w);
  if (startBlockers.length) return startBlockers.join('');
  for (const key of ['herb', 'stone', 'pill'] as const)
    w.resources[key] -= costs[key];
  const state = (w.mountainAid ??= { visitAvailable: false });
  state.active = {
    startedTick: w.tick,
    deadlineTick: w.tick + durationSteps,
    delivered: 0,
  };
  return null;
}

function finishOrder(w: World, outcome: 'completed' | 'expired') {
  const state = w.mountainAid;
  const order = state?.active;
  if (!state || !order) return;
  state.lastReceipt = {
    outcome,
    startedTick: order.startedTick,
    finishedTick: w.tick,
    delivered: order.delivered,
    ...(order.duty
      ? {
          duty: {
            helpers: order.duty.helpers,
          },
        }
      : {}),
  };
  state.visitAvailable = outcome === 'completed';
  delete state.active;
}

/** Called immediately after a successful furnace batch enters the store. */
export function recordMountainAidPill(w: World, produced = 1) {
  const order = w.mountainAid?.active;
  if (!order || w.tick <= order.startedTick || w.tick > order.deadlineTick)
    return;
  if (!Number.isSafeInteger(produced) || produced < 1) return;
  const delivered = Math.min(
    produced,
    requiredPills - order.delivered,
    Math.floor(w.resources.pill),
  );
  w.resources.pill -= delivered;
  order.delivered += delivered;
  if (order.delivered === requiredPills) finishOrder(w, 'completed');
}

/** Furnace work on the final step settles before the deadline check. */
export function tickMountainAid(w: World) {
  releaseUnavailableFurnaceDuty(w);
  const order = w.mountainAid?.active;
  if (order && w.tick >= order.deadlineTick) finishOrder(w, 'expired');
  settleMountainVisitReservation(w);
}

export function reserveMountainVisit(
  w: World,
  discipleId: string,
): string | null {
  const state = w.mountainAid;
  if (!state?.visitAvailable) return '尚无可用回诊。';
  if (state.reservation) return `医者已为${state.reservation.name}候诊。`;
  const patient = w.disciples.find((d) => d.id === discipleId);
  if (!patient || !canWaitForVisit(w, patient))
    return '请选一位在山且无伤的门人候诊。';
  state.reservation = { discipleId, name: patient.name, reservedTick: w.tick };
  return null;
}

export function cancelMountainVisitReservation(
  w: World,
  discipleId: string,
): string | null {
  const state = w.mountainAid;
  if (!state?.reservation || state.reservation.discipleId !== discipleId)
    return '这份候诊安排已经变化。';
  delete state.reservation;
  return null;
}

export function settleMountainVisitReservation(w: World) {
  const state = w.mountainAid;
  const held = state?.reservation;
  if (!held) return;
  const patient = w.disciples.find(
    (d) => d.id === held.discipleId && d.name === held.name,
  );
  if (!patient?.remainingSeasons) {
    delete state.reservation;
    log(w, `${held.name}的候诊已结束，回诊名额交还宗门。`);
  } else if (patientEligible(w, patient)) {
    redeemMountainVisit(w, patient.id);
  }
}

export function redeemMountainVisit(
  w: World,
  discipleId: string,
): string | null {
  const state = w.mountainAid;
  const receipt = state?.lastReceipt;
  if (
    !state?.visitAvailable ||
    receipt?.outcome !== 'completed' ||
    receipt.visit
  )
    return '尚无可用回诊。';
  const held = state.reservation;
  if (held && held.discipleId !== discipleId)
    return `这次回诊已留给${held.name}，可先撤回候诊。`;
  const patient = w.disciples.find((d) => d.id === discipleId);
  if (!patient || !patientEligible(w, patient))
    return '请选择一位在山且仍有伤在身的弟子。';
  const shortenedSteps = Math.min(
    patient.state.injuredUntil - w.tick,
    durationSteps,
  );
  patient.state.injuredUntil -= shortenedSteps;
  receipt.visit = {
    discipleId: patient.id,
    name: patient.name,
    treatedTick: w.tick,
    shortenedSteps,
    ...(held ? { reservedTick: held.reservedTick } : {}),
  };
  if (held) {
    delete state.reservation;
    log(w, `医者依约为${patient.name}回诊，伤期缩短 ${shortenedSteps} 步。`);
  }
  state.visitAvailable = false;
  return null;
}
