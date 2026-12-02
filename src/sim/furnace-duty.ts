import { z } from 'zod';
import { apprenticeshipConflict } from './apprenticeship';
import { buildingDefinitions } from './catalog';
import { CONFIG } from './config';
import { storageCapacity, traitBonus, type Disciple } from './data';
import type { World } from './world';

const furnace = buildingDefinitions.find((b) => b.id === 'B_ALCHEMY')!.output;
const count = z.number().int().nonnegative();
const helperSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    workSteps: count,
    batches: count,
    pills: count,
    lastWorkTick: count.optional(),
  })
  .refine(
    (h) => h.batches <= h.workSteps && h.pills <= h.batches * furnace.pill,
  );
export const furnaceDutySchema = z
  .object({
    attendantId: z.string().min(1).optional(),
    helpers: z.array(helperSchema).min(1),
  })
  .refine(
    (d) =>
      new Set(d.helpers.map((h) => h.id)).size === d.helpers.length &&
      (!d.attendantId || d.helpers.some((h) => h.id === d.attendantId)),
  );

function attending(w: World) {
  return w.mountainAid?.active?.duty?.attendantId;
}
export function furnaceDutyConflict(w: World, id: string) {
  return attending(w) === id ? '此人正在替药约值炉，可先撤下轮值。' : null;
}
function unavailable(w: World, d: Disciple) {
  if (!d.remainingSeasons) return '此人已经离世。';
  if (d.state.awayUntil) return '等门人回山再点名。';
  if (d.state.injuredUntil > w.tick || d.flags.静养) return '正在养伤或静养。';
  if (w.foundationPreparation?.active?.discipleId === d.id)
    return '正在备筑基，可先撤回静修安排。';
  const course = apprenticeshipConflict(w, d.id);
  if (course) return course;
  if (
    [w.cultivation?.active, w.cultivation?.followup].some(
      (pupil) => pupil?.discipleId === d.id && pupil.policy === '精修',
    )
  )
    return '此人的一季精修尚未结清，可先办理培养后续。';
  return null;
}

export function getFurnaceStockPolicy(w: World) {
  const restWhenFull = w.flags.furnaceRestWhenFull === true;
  const stock = w.resources.pill;
  const capacity = storageCapacity(w, 'pill');
  const batchStepsLeft = Number(w.flags.alchemySteps ?? 0);
  const order = w.mountainAid?.active;
  const orderActive =
    !!order && order.startedTick <= w.tick && w.tick <= order.deadlineTick;
  return {
    restWhenFull,
    stock,
    capacity,
    batchStepsLeft,
    orderActive,
    resting:
      restWhenFull && stock >= capacity && !orderActive && batchStepsLeft === 0,
    stopStepsLeft: Math.max(0, Number(w.flags.alchemyStop ?? 0) - w.tick),
  };
}
export function setFurnaceStockPolicy(w: World, restWhenFull: boolean): void {
  if (restWhenFull) w.flags.furnaceRestWhenFull = true;
  else delete w.flags.furnaceRestWhenFull;
}
export function furnaceRestingForStock(w: World) {
  return (
    w.flags.furnaceRestWhenFull === true && getFurnaceStockPolicy(w).resting
  );
}

export function furnaceReady(w: World, shift: 'ordinary' | 'appointed') {
  // An ordinary shift historically checks fresh materials even on a handover.
  // A steward who chose to finish paid batches may staff one with no fresh inputs.
  const mayFinishPaidBatch =
    shift === 'appointed' || w.flags.furnaceRestWhenFull === true;
  return (
    Number(w.flags.alchemyStop ?? 0) <= w.tick &&
    !furnaceRestingForStock(w) &&
    ((mayFinishPaidBatch && Number(w.flags.alchemySteps ?? 0) > 0) ||
      (w.resources.herb >= furnace.herbCost &&
        w.resources.stone >= furnace.stoneCost))
  );
}
function stoking(d: Disciple) {
  return d.state.behavior === '做工' && d.state.location === '炼丹房';
}
function occupying(w: World, id: string) {
  return w.disciples.find(
    (other) =>
      other.id !== id &&
      other.remainingSeasons > 0 &&
      !other.state.awayUntil &&
      stoking(other) &&
      other.state.stepsLeft > 0,
  );
}
function waitingForRest(d: Disciple) {
  return (
    d.needs.energy < CONFIG.restBelow ||
    (d.state.behavior === '休息' && d.needs.energy < CONFIG.restUntil)
  );
}

export function furnaceSuccessChance(d: Disciple) {
  const chance =
    furnace.chance +
    (d.root.elements.includes('火') ? CONFIG.elements.火.alchemy : 0) +
    traitBonus(d, 'alchemy') +
    Number(d.flags.nextAlchemy ?? 0);
  return Math.max(0, Math.min(1, chance));
}
// Once an appointed worker is free, take short assignments until the current
// operator hands over. A shift that predates the appointment still runs in full.
export function timeUntilFurnaceSeat(w: World, d: Disciple) {
  if (
    attending(w) !== d.id ||
    !furnaceReady(w, 'appointed') ||
    unavailable(w, d)
  )
    return;
  return Math.max(1, occupying(w, d.id)?.state.stepsLeft ?? 1);
}
export function getFurnaceDuty(w: World) {
  const order = w.mountainAid?.active;
  const duty = order?.duty;
  const id = duty?.attendantId;
  const d = id
    ? w.disciples.find((candidate) => candidate.id === id)
    : undefined;
  let status = order ? '可请一位在山门人接下一班炉火。' : '';
  if (d) {
    const incumbent = occupying(w, d.id);
    if (
      stoking(d) &&
      duty?.helpers.find((h) => h.id === id)?.lastWorkTick === w.tick &&
      !waitingForRest(d)
    )
      status = d.name + '正在药庐值炉。';
    else if (waitingForRest(d)) status = d.name + '正歇息，精力恢复后再轮值。';
    else if (!furnaceReady(w, 'appointed'))
      status = '丹炉或材料尚未就绪，' + d.name + '先照常当值。';
    else if (d.state.stepsLeft > 0 && !stoking(d))
      status = d.name + '先做完手上的事，再接炉。';
    else if (incumbent)
      status = '等' + incumbent.name + '交班，' + d.name + '再进药庐。';
    else status = '已请' + d.name + '接下一班炉火。';
  }
  return {
    open: !!order,
    attendantId: id,
    status,
    candidates: order
      ? w.disciples
          .filter((x) => x.remainingSeasons > 0)
          .map((x) => ({
            id: x.id,
            name: x.name,
            blocked: unavailable(w, x),
            successChance: furnaceSuccessChance(x),
            currentWork: x.state.behavior,
            location: x.state.location,
            stepsLeft: x.state.stepsLeft,
          }))
      : [],
    helpers:
      (order ? duty : w.mountainAid?.lastReceipt?.duty)?.helpers.map((h) => ({
        ...h,
      })) ?? [],
  };
}

export function assignFurnaceDuty(w: World, id: string): string | null {
  const order = w.mountainAid?.active;
  if (!order) return '先承接一份山下药约。';
  if (order.duty?.attendantId) return '已有门人值炉，可先撤下再换人。';
  const d = w.disciples.find((x) => x.id === id);
  if (!d) return '请选择在册门人。';
  const reason = unavailable(w, d);
  if (reason) return reason;
  const duty = (order.duty ??= { helpers: [] });
  if (!duty.helpers.some((h) => h.id === id))
    duty.helpers.push({ id, name: d.name, workSteps: 0, batches: 0, pills: 0 });
  duty.attendantId = id;
  return null;
}
export function cancelFurnaceDuty(w: World, id: string): string | null {
  const duty = w.mountainAid?.active?.duty;
  if (!duty || duty.attendantId !== id) return '这位门人当前没有值炉安排。';
  delete duty.attendantId;
  return null;
}
export function releaseUnavailableFurnaceDuty(w: World) {
  const id = attending(w);
  if (!id) return;
  const d = w.disciples.find((x) => x.id === id);
  if (!d || unavailable(w, d)) {
    if (d && stoking(d)) {
      d.state.stepsLeft = 0;
      if (
        !d.state.awayUntil &&
        d.remainingSeasons &&
        d.state.injuredUntil > w.tick
      ) {
        d.state.behavior = '休息';
        d.state.location = '居舍';
      }
    }
    cancelFurnaceDuty(w, id);
  }
}

export function keepFurnaceSeat(w: World, worker: Disciple) {
  const id = attending(w);
  if (!id || id === worker.id) return false;
  const d = w.disciples.find((x) => x.id === id);
  return (
    !!d &&
    !unavailable(w, d) &&
    !waitingForRest(d) &&
    furnaceReady(w, 'appointed') &&
    (d.state.stepsLeft === 0 || stoking(d))
  );
}
export function tryFurnaceDuty(w: World, d: Disciple) {
  if (
    attending(w) !== d.id ||
    unavailable(w, d) ||
    !furnaceReady(w, 'appointed') ||
    occupying(w, d.id)
  )
    return false;
  // The common scheduler has already handled rest and ongoing shifts.
  d.state.behavior = '做工';
  d.state.location = '炼丹房';
  d.state.stepsLeft = 1;
  return true;
}
/** One real labour step of the shared furnace. Called before handing pills to the clinic. */
export function recordFurnaceWork(
  w: World,
  d: Disciple,
  batchFinished: boolean,
  produced: number,
) {
  const order = w.mountainAid?.active;
  const duty = order?.duty;
  if (!duty) return;
  if (duty.attendantId !== d.id) return;
  const helper = duty.helpers.find((h) => h.id === d.id)!;
  helper.lastWorkTick = w.tick;
  helper.workSteps++;
  if (batchFinished) helper.batches++;
  helper.pills += produced;
}
