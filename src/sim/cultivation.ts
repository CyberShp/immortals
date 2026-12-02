import { apprenticeshipConflict } from './apprenticeship';
import { foundationPreparationConflict } from './foundation-preparation';
import { furnaceDutyConflict } from './furnace-duty';
import { z } from 'zod';
import { log as appendLog } from './journal';
import {
  adoptPendingStoryCompletion,
  personalStoryChoice,
  recordStoryCompletion,
} from './disciple-stories';
import { CONFIG as C } from './config';
import { loadData } from './data';
import { random } from './rng';
import type { Disciple } from './data';
import type { StepContext, World } from './world';

const initialFoundationIds = new Set(
  loadData()
    .disciples.filter((d) => d.realm.major === '筑基')
    .map((d) => d.id),
);

export const CULTIVATION_POLICIES = ['精修', '温养'] as const;
export type CultivationPolicy = (typeof CULTIVATION_POLICIES)[number];

export const TECHNIQUE_IDS = [
  '金石开脉篇',
  '青木养元诀',
  '闲云吐纳法',
] as const;
export type TechniqueId = (typeof TECHNIQUE_IDS)[number];

export const GUEST_NAME = '裴问舟';
export const GUEST_EVENTS = ['EV_GST_01', 'EV_GST_02', 'EV_GST_03'] as const;
export type GuestEventId = (typeof GUEST_EVENTS)[number];

const nat = z.number().int().nonnegative();
const policySchema = z.enum(CULTIVATION_POLICIES);
const techniqueSchema = z.enum(TECHNIQUE_IDS);

const followupSchema = z.object({
  discipleId: z.string().min(1),
  name: z.string().min(1),
  policy: policySchema,
  technique: techniqueSchema.optional(),
  previousPolicy: z.enum(['均衡', '专修', '勤工']),
  finishedTick: nat,
  resultText: z.string().min(1),
});

const activeSchema = z.object({
  discipleId: z.string().min(1),
  name: z.string().min(1),
  policy: policySchema,
  technique: techniqueSchema.optional(),
  startTick: nat,
  endTick: nat,
  previousPolicy: z.enum(['均衡', '专修', '勤工']),
  bonusXp: z.number().nonnegative(),
  lifespanGranted: nat,
  mishap: z.boolean(),
});

const guestOptionSchema = z.object({
  label: z.string().min(1),
  default: z.boolean(),
  hint: z.string().optional(),
});
const guestEventSchema = z.object({
  definitionId: z.enum(GUEST_EVENTS),
  hint: z.string().min(1),
  text: z.string().min(1),
  createdTick: nat,
  options: z.array(guestOptionSchema).min(2).max(3),
});
const guestSchema = z.object({
  status: z.enum(['idle', 'staying', 'artsGiven', 'departed', 'declined']),
  checkInTick: nat.optional(),
  tutoredId: z.string().optional(),
  needsTuteePick: z.boolean().optional(),
  advisedId: z.string().min(1).optional(),
  advisedTick: nat.optional(),
  adviseEchoTick: nat.optional(),
  declineEchoTick: nat.optional(),
});

export const cultivationStateSchema = z.object({
  active: activeSchema.optional(),
  followup: followupSchema.optional(),
  history: z.array(
    z.object({
      discipleId: z.string(),
      name: z.string(),
      policy: policySchema,
      technique: techniqueSchema.optional(),
      previousPolicy: z.enum(['均衡', '专修', '勤工']).optional(),
      finishedTick: nat,
      resultText: z.string(),
    }),
  ),
  guest: guestSchema,
  guestEvent: guestEventSchema.optional(),
  techniquesKnown: z.array(techniqueSchema),
  techniqueByDisciple: z.record(z.string(), techniqueSchema),
  lastOutcome: z.string().min(1).optional(),
  kettleEchoTick: nat.optional(),
  routeEchoTick: nat.optional(),
  inkEchoTick: nat.optional(),
  paceEchoTick: nat.optional(),
  gardenEchoTick: nat.optional(),
  meditEchoTick: nat.optional(),
  artEchoTick: nat.optional(),
  noteEchoTick: nat.optional(),
});
export type CultivationState = z.infer<typeof cultivationStateSchema>;
export type CultivationFollowup = z.infer<typeof followupSchema>;

type Pending = World['events'][number];

const cfg = () => C.cultivation;
const living = (w: World) => w.disciples.filter((d) => d.remainingSeasons > 0);
const byId = (w: World, id: string) => w.disciples.find((d) => d.id === id);
function livingTutored(w: World) {
  const id = w.cultivation?.guest.tutoredId;
  if (!id) return undefined;
  const d = byId(w, id);
  if (!d || d.remainingSeasons <= 0) return undefined;
  return d;
}
const clamp = (v: number, min = 0, max = 100) =>
  Math.max(min, Math.min(max, v));

export function currentRound(w: World) {
  return Math.max(1, Math.ceil(w.tick / C.stepsPerRound));
}

export function cultivationUnlocked(w: World) {
  return w.tick > (cfg().unlockRound - 1) * C.stepsPerRound;
}

export function isGuestEvent(id: string | undefined) {
  return !!id && (GUEST_EVENTS as readonly string[]).includes(id);
}

export function guestEventDefinitions() {
  return GUEST_EVENTS.map((id) => ({ id }));
}

export function ensureCultivation(w: World): CultivationState {
  if (!w.cultivation) {
    w.cultivation = {
      history: [],
      guest: { status: 'idle' },
      techniquesKnown: [],
      techniqueByDisciple: {},
    };
  }
  return w.cultivation;
}

export function knownTechniques(w: World): TechniqueId[] {
  return w.cultivation?.techniquesKnown ?? [];
}

export function techniqueOf(w: World, id: string): TechniqueId | undefined {
  return w.cultivation?.techniqueByDisciple[id];
}

export function foundationReserve(w: World) {
  if (
    w.disciples.some(
      (d) => d.realm.major === '筑基' && !initialFoundationIds.has(d.id),
    )
  )
    return 0;
  return cfg().foundationReservePills;
}

export function spendablePills(w: World) {
  return Math.max(0, w.resources.pill - foundationReserve(w));
}

export function policyCost(policy: CultivationPolicy) {
  return cfg().policies[policy].pill;
}

export function canAffordPolicy(w: World, policy: CultivationPolicy) {
  return spendablePills(w) >= policyCost(policy);
}

export function cultivationPaymentHint(w: World, policy: CultivationPolicy) {
  const price = policyCost(policy);
  const reserve = foundationReserve(w);
  const available = spendablePills(w);
  const stock = w.resources.pill;
  const reserveText = reserve > 0 ? `，筑基需预留 ${reserve} 丹` : '';
  if (available >= price) {
    const balance = reserve > 0 ? `${reserveText}，可用于培养 ${available} 丹` : '';
    return `本次消耗 ${price} 丹，现有 ${stock} 丹${balance}。`;
  }
  const missing = reserve + price - stock;
  return `${policy}需 ${price} 丹，现有 ${stock} 丹${reserveText}，还缺 ${missing} 丹。`;
}

export function cultivationEnrollmentProblem(
  w: World,
  discipleId: string,
  policy: CultivationPolicy,
): string | null {
  if (policy === '精修') {
    const occupied =
      foundationPreparationConflict(w, discipleId) ??
      furnaceDutyConflict(w, discipleId) ??
      apprenticeshipConflict(w, discipleId);
    if (occupied) return occupied;
  }
  return canAffordPolicy(w, policy) ? null : cultivationPaymentHint(w, policy);
}

export function occupiedDiscipleId(w: World) {
  return (
    w.cultivation?.active?.discipleId ?? w.cultivation?.followup?.discipleId
  );
}

export function startSeasonCultivation(
  w: World,
  discipleId: string,
  policy: CultivationPolicy,
  technique?: TechniqueId,
): string | null {
  if (!cultivationUnlocked(w)) return '一季培养将在第 4 轮开放';
  if (!CULTIVATION_POLICIES.includes(policy)) return '未知方针';
  if (w.cultivation?.active) return '全宗同时只能扶持一人';
  if (w.cultivation?.followup) return '请先为上一季培养选择后续';
  const d = byId(w, discipleId);
  if (!d || d.remainingSeasons <= 0) return '请选择一名在册弟子';
  const blocked = cultivationEnrollmentProblem(w, discipleId, policy);
  if (blocked) return blocked;
  const cost = policyCost(policy);
  const known = new Set(knownTechniques(w));
  let chosen = technique;
  if (policy === '精修') {
    if (!chosen) return '精修时需要选择一部功法';
    if (!known.has(chosen)) return '功法尚未由客修线获得';
  } else if (chosen && !known.has(chosen)) {
    return '功法尚未由客修线获得';
  } else if (!chosen) {
    chosen = techniqueOf(w, d.id);
  }
  if (chosen && policy === '精修') {
    const state = ensureCultivation(w);
    state.techniqueByDisciple[d.id] = chosen;
  } else if (chosen) {
    ensureCultivation(w).techniqueByDisciple[d.id] = chosen;
  }
  w.resources.pill -= cost;
  const duration = cfg().durationSteps;
  const state = ensureCultivation(w);
  const previousPolicy = d.policy;
  if (policy === '精修') d.policy = '专修';
  state.active = {
    discipleId: d.id,
    name: d.name,
    policy,
    technique: chosen,
    startTick: w.tick,
    endTick: w.tick + duration,
    previousPolicy,
    bonusXp: 0,
    lifespanGranted: 0,
    mishap: false,
  };
  if (policy === '温养') {
    const seasons = cfg().policies.温养.lifespanSeasons;
    d.lifespanSeasons += seasons;
    d.remainingSeasons += seasons;
    state.active.lifespanGranted = seasons;
  }
  d.flags.seasonCultivation = 1;
  appendLog(
    w,
    `开始${policy}${d.name}${chosen ? ` · 《${chosen}》` : ''}，耗丹 ${cost}。`,
  );
  return null;
}

function idleTechniqueId(): TechniqueId {
  const id = C.cultivation.idleTechnique;
  return (TECHNIQUE_IDS as readonly string[]).includes(id)
    ? (id as TechniqueId)
    : '闲云吐纳法';
}

function techniqueBonus(id: TechniqueId | undefined) {
  return cfg().techniques[id ?? idleTechniqueId()];
}

export const techniqueSettleBlurbs: Record<
  TechniqueId,
  Record<'精修' | '温养', string>
> = {
  金石开脉篇: {
    精修: '《金石开脉篇》把经脉里的滞气敲开，这一季专修进境格外明显。',
    温养: '即便走温养，《金石开脉篇》仍留下半成专修进展。',
  },
  青木养元诀: {
    精修: '《青木养元诀》不抢专修进度，只让心境与道心更稳。',
    温养: '《青木养元诀》把春气贮进根里，这一季心境与道心更稳。',
  },
  闲云吐纳法: {
    精修: '《闲云吐纳法》不求快，这一季按原步进境，更不容易出岔子。',
    温养: '《闲云吐纳法》只求今夜还在云上，温养平稳，更不容易出岔子。',
  },
};

export function techniqueSettleBlurb(
  technique: TechniqueId | undefined,
  policy: CultivationPolicy,
) {
  if (!technique)
    return policy === '温养' ? '本季未习功法，只按温养结算。' : '';
  return techniqueSettleBlurbs[technique][policy];
}

export function tuteeRemark(d: Disciple) {
  if (d.root.grade === '天灵根')
    return `${GUEST_NAME}看了${d.name}一眼：这根骨清亮，不必急着求快。`;
  if (d.root.elements.includes('木'))
    return `${GUEST_NAME}看了${d.name}一眼：木气还温，先把呼吸放进根里。`;
  if (d.root.elements.includes('金'))
    return `${GUEST_NAME}看了${d.name}一眼：金性偏刚，把滞气一寸寸敲开即可。`;
  return `${GUEST_NAME}点拨了${d.name}：先把今夜的吐纳稳住。`;
}


export type MidSeasonEchoId = 'kettleEcho' | 'routeEcho' | 'inkEcho' | 'paceEcho' | 'gardenEcho' | 'meditEcho' | 'artEcho' | 'noteEcho' | 'skip';

const MID_SKIP_HINT =
  '本季继续按已选方针修，不另改需求。离线与到期不会走新项。';
const ROUTE_MENTEES = new Set(['d3', 'd4']);
const INK_MENTEES = new Set(['d1', 'd4']);
const PACE_MENTEES = new Set(['d0', 'd2']);
const GARDEN_MENTEES = new Set(['d0', 'd2']);
const MEDIT_MENTEES = new Set(['d5', 'd1']);
const NOTE_MENTEES = new Set(['d3', 'd4']);

function legalTick(value: unknown, tick: number) {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= tick
  );
}

function kettleRecord(w: World) {
  const rec = w.discipleStories?.estate?.echoes?.['EV_ECH_DM_01'];
  if (!rec) return undefined;
  if (rec.choice !== 0 && rec.choice !== 1) return undefined;
  if (!legalTick(rec.resolvedTick, w.tick)) return undefined;
  return rec;
}

function gardenRecord(w: World) {
  const rec = w.discipleStories?.estate?.echoes?.['EV_ECH_GD_01'];
  if (!rec) return undefined;
  if (rec.choice !== 0 && rec.choice !== 1) return undefined;
  if (!legalTick(rec.resolvedTick, w.tick)) return undefined;
  return rec;
}

function meditRecord(w: World) {
  const rec = w.discipleStories?.estate?.echoes?.['EV_ECH_MD_01'];
  if (!rec) return undefined;
  if (rec.choice !== 0 && rec.choice !== 1) return undefined;
  if (!legalTick(rec.resolvedTick, w.tick)) return undefined;
  return rec;
}

function artRecord(w: World) {
  const id = w.cultivation?.active?.discipleId;
  if (!id || id === 'd1') return undefined;
  const arts = w.discipleStories?.arts;
  if (!arts) return undefined;
  const rows: { key: string; art: (typeof arts)[string] }[] = [];
  for (const [key, a] of Object.entries(arts)) {
    if (a.discipleId !== id) continue;
    if (a.status !== 'done') continue;
    if (a.choice !== 0 && a.choice !== 1) continue;
    if (!(TECHNIQUE_IDS as readonly string[]).includes(a.technique)) continue;
    if (!legalTick(a.finishedTick, w.tick)) continue;
    if (!legalTick(a.personalTick, w.tick)) continue;
    if (!legalTick(a.resolvedTick, w.tick)) continue;
    if (a.finishedTick > a.personalTick!) continue;
    if (a.personalTick! > a.resolvedTick!) continue;
    rows.push({ key, art: a });
  }
  rows.sort(
    (a, b) =>
      a.art.resolvedTick! - b.art.resolvedTick! || a.key.localeCompare(b.key),
  );
  return rows[0]?.art;
}

function noteRecord(w: World) {
  const chain = w.discipleStories?.chains.HRB;
  if (!chain || chain.stage < 3) return undefined;
  const choice = chain.choices[2];
  if (choice !== 0 && choice !== 1) return undefined;
  if (chain.branches.final !== String(choice)) return undefined;
  if (!legalTick(chain.lastResolved, w.tick)) return undefined;
  return chain;
}

function routeRecord(w: World) {
  const chain = w.discipleStories?.chains?.HRB;
  if (!chain || chain.stage < 1) return undefined;
  const route = chain.branches?.route;
  const choice = chain.choices?.[0];
  const ok =
    (route === 'care' && choice === 0) ||
    (route === 'shortcut' && choice === 1);
  if (!ok) return undefined;
  if (!legalTick(chain.lastResolved, w.tick)) return undefined;
  return { route: route as 'care' | 'shortcut' };
}

function inkRecord(w: World) {
  const chain = w.discipleStories?.estate?.chains?.INK;
  if (!chain || chain.stage < 1) return undefined;
  const ink = chain.branches?.ink;
  const choice = chain.choices?.[0];
  const ok =
    (ink === 'copy' && choice === 0) || (ink === 'rest' && choice === 1);
  if (!ok) return undefined;
  if (!legalTick(chain.lastResolved, w.tick)) return undefined;
  return { ink: ink as 'copy' | 'rest' };
}

function paceRecord(w: World) {
  const chain = w.discipleStories?.chains?.RHY;
  if (!chain || chain.stage < 1) return undefined;
  const pace = chain.branches?.pace;
  const choice = chain.choices?.[0];
  const ok =
    (pace === 'slow' && choice === 0) || (pace === 'fast' && choice === 1);
  if (!ok) return undefined;
  if (!legalTick(chain.lastResolved, w.tick)) return undefined;
  return { pace: pace as 'slow' | 'fast' };
}

function echoClosedThisSeason(
  lockTick: number | undefined,
  state: CultivationState,
  active: { startTick: number },
) {
  if (lockTick === undefined) return false;
  if (lockTick > active.startTick) return true;
  if (lockTick < active.startTick) return false;
  const last = state.history.at(-1);
  if (last && last.finishedTick === active.startTick) return false;
  return true;
}

function routeClosedThisSeason(
  state: CultivationState,
  active: { startTick: number },
) {
  return echoClosedThisSeason(state.routeEchoTick, state, active);
}

function pendingMidSeasonKind(
  w: World,
): 'route' | 'ink' | 'pace' | 'kettle' | 'garden' | 'medit' | 'art' | 'note' | undefined {
  if (!cultivationUnlocked(w)) return undefined;
  const state = w.cultivation;
  const active = state?.active;
  if (!state || !active) return undefined;
  const d = byId(w, active.discipleId);
  if (!d || d.remainingSeasons <= 0) return undefined;
  if (
    state.kettleEchoTick !== undefined &&
    state.routeEchoTick !== undefined &&
    state.inkEchoTick !== undefined &&
    state.paceEchoTick !== undefined &&
    state.gardenEchoTick !== undefined &&
    state.meditEchoTick !== undefined &&
    state.artEchoTick !== undefined &&
    state.noteEchoTick !== undefined
  )
    return undefined;
  const routeEligible =
    ROUTE_MENTEES.has(active.discipleId) && !!routeRecord(w);
  const inkEligible = INK_MENTEES.has(active.discipleId) && !!inkRecord(w);
  const paceEligible = PACE_MENTEES.has(active.discipleId) && !!paceRecord(w);
  const kettleEligible = !!kettleRecord(w);
  const gardenEligible =
    GARDEN_MENTEES.has(active.discipleId) && !!gardenRecord(w);
  const meditEligible =
    MEDIT_MENTEES.has(active.discipleId) && !!meditRecord(w);
  const artEligible = !!artRecord(w);
  const noteEligible = NOTE_MENTEES.has(active.discipleId) && !!noteRecord(w);
  if (state.routeEchoTick === undefined && routeEligible) return 'route';
  if (routeEligible && routeClosedThisSeason(state, active)) return undefined;
  if (state.inkEchoTick === undefined && inkEligible) return 'ink';
  if (inkEligible && echoClosedThisSeason(state.inkEchoTick, state, active))
    return undefined;
  if (state.paceEchoTick === undefined && paceEligible) return 'pace';
  if (paceEligible && echoClosedThisSeason(state.paceEchoTick, state, active))
    return undefined;
  if (state.kettleEchoTick === undefined && kettleEligible) return 'kettle';
  if (kettleEligible && echoClosedThisSeason(state.kettleEchoTick, state, active))
    return undefined;
  if (state.gardenEchoTick === undefined && gardenEligible) return 'garden';
  if (
    gardenEligible &&
    echoClosedThisSeason(state.gardenEchoTick, state, active)
  )
    return undefined;
  if (state.meditEchoTick === undefined && meditEligible) return 'medit';
  if (meditEligible && echoClosedThisSeason(state.meditEchoTick, state, active))
    return undefined;
  if (state.artEchoTick === undefined && artEligible) return 'art';
  if (artEligible && echoClosedThisSeason(state.artEchoTick, state, active))
    return undefined;
  if (state.noteEchoTick === undefined && noteEligible) return 'note';
  return undefined;
}

function closePendingMidSeasonOnFinish(w: World) {
  const kind = pendingMidSeasonKind(w);
  if (!kind) return;
  const state = w.cultivation;
  if (!state) return;
  if (kind === 'kettle' && state.kettleEchoTick === undefined)
    state.kettleEchoTick = w.tick;
  if (kind === 'route' && state.routeEchoTick === undefined)
    state.routeEchoTick = w.tick;
  if (kind === 'ink' && state.inkEchoTick === undefined)
    state.inkEchoTick = w.tick;
  if (kind === 'pace' && state.paceEchoTick === undefined)
    state.paceEchoTick = w.tick;
  if (kind === 'garden' && state.gardenEchoTick === undefined)
    state.gardenEchoTick = w.tick;
  if (kind === 'medit' && state.meditEchoTick === undefined)
    state.meditEchoTick = w.tick;
  if (kind === 'art' && state.artEchoTick === undefined)
    state.artEchoTick = w.tick;
  if (kind === 'note' && state.noteEchoTick === undefined)
    state.noteEchoTick = w.tick;
}

export function midSeasonChronicle(w: World) {
  const kind = pendingMidSeasonKind(w);
  const active = w.cultivation?.active;
  if (!kind || !active) return null;
  const name = active.name;
  const skip = {
    id: 'skip' as const,
    label: '★先照现在这样修',
    default: true,
    hint: MID_SKIP_HINT,
  };
  const mid = cfg().midEcho;
  if (kind === 'kettle') {
    const choice = kettleRecord(w)?.choice;
    if (choice !== 0 && choice !== 1) return null;
    return {
      kind: 'kettle' as const,
      hint: `${name}把廊下习惯带进来`,
      text:
        choice === 0
          ? `${name}入定前，廊下那把扣严的水壶又闪了一下。`
          : `${name}入定前，廊下那把没人来取的水壶又闪了一下。`,
      options: [
        {
          id: 'kettleEcho' as const,
          label:
            choice === 0
              ? `把盖子的规矩再守一遍（${name}精力-${mid.kettleCapEnergy}，心境+${mid.kettleCapMood}）`
              : `由它去，先把这口气沉住（${name}道心-${mid.kettleLeaveDrive}，精力+${mid.kettleLeaveEnergy}）`,
          default: false,
          hint: '',
        },
        skip,
      ],
    };
  }
  if (kind === 'route') {
    const route = routeRecord(w)?.route;
    if (route !== 'care' && route !== 'shortcut') return null;
    return {
      kind: 'route' as const,
      hint:
        route === 'care'
          ? `${name}还记着翻晒路数`
          : `${name}还记着省力路数`,
      text: `${name}坐下来，药架上那把湿叶的潮气还没散尽。`,
      options: [
        {
          id: 'routeEcho' as const,
          label:
            route === 'care'
              ? `按翻晒的路数再理一遍气（${name}精力-${mid.routeCareEnergy}，道心+${mid.routeCareDrive}）`
              : `按省力的路数把呼吸放短（${name}精力+${mid.routeShortcutEnergy}，道心-${mid.routeShortcutDrive}）`,
          default: false,
          hint: '',
        },
        skip,
      ],
    };
  }
  if (kind === 'ink') {
    const ink = inkRecord(w)?.ink;
    if (ink !== 'copy' && ink !== 'rest') return null;
    return {
      kind: 'ink' as const,
      hint:
        ink === 'copy'
          ? `${name}还记着誊平那页`
          : `${name}还记着把墨盖上`,
      text:
        ink === 'copy'
          ? `${name}坐下后，未干的那一页又在案上摊开。`
          : `${name}坐下后，那锭已经盖上的墨还在案上。`,
      options: [
        {
          id: 'inkEcho' as const,
          label:
            ink === 'copy'
              ? `按誊平那页的办法再理一遍气（${name}精力-${mid.inkCopyEnergy}，道心+${mid.inkCopyDrive}）`
              : `先把墨盖上，歇这一口气（${name}精力+${mid.inkRestEnergy}，心境-${mid.inkRestMood}）`,
          default: false,
          hint: '',
        },
        skip,
      ],
    };
  }
  if (kind === 'pace') {
    const pace = paceRecord(w)?.pace;
    if (pace !== 'slow' && pace !== 'fast') return null;
    return {
      kind: 'pace' as const,
      hint:
        pace === 'slow' ? `${name}还记着慢半拍` : `${name}还记着快一遍`,
      text:
        pace === 'slow'
          ? `${name}入定前，空壶上那慢半拍又响了一下。`
          : `${name}入定前，那口抢上去的快拍又响了一下。`,
      options: [
        {
          id: 'paceEcho' as const,
          label:
            pace === 'slow'
              ? `按慢半拍再数一遍（${name}精力-${mid.paceSlowEnergy}，心境+${mid.paceSlowMood}）`
              : `按快拍把这口气走完（${name}精力-${mid.paceFastEnergy}，道心+${mid.paceFastDrive}）`,
          default: false,
          hint: '',
        },
        skip,
      ],
    };
  }
  if (kind === 'garden') {
    const choice = gardenRecord(w)?.choice;
    if (choice !== 0 && choice !== 1) return null;
    return {
      kind: 'garden' as const,
      hint:
        choice === 0
          ? `${name}还记着搁回架上`
          : `${name}还记着再晾一晾`,
      text:
        choice === 0
          ? `${name}入定前，药圃田埂上那只浇水筒又潮了。`
          : `${name}入定前，田埂上那只没归架的浇水筒还在。`,
      options: [
        {
          id: 'gardenEcho' as const,
          label:
            choice === 0
              ? `把水筒再搁回架上（${name}精力-${mid.gardenShelfEnergy}，心境+${mid.gardenShelfMood}）`
              : `让水筒再晾一晾（${name}心境-${mid.gardenAirMood}，精力+${mid.gardenAirEnergy}）`,
          default: false,
          hint: '',
        },
        skip,
      ],
    };
  }
  if (kind === 'medit') {
    const choice = meditRecord(w)?.choice;
    if (choice !== 0 && choice !== 1) return null;
    return {
      kind: 'medit' as const,
      hint:
        choice === 0
          ? `${name}还记着把蒲团摆正`
          : `${name}还记着留着这点不齐`,
      text:
        choice === 0
          ? `${name}入定前，静修室里那只偏了角的蒲团还在。`
          : `${name}入定前，那只没去挪的蒲团还偏着角。`,
      options: [
        {
          id: 'meditEcho' as const,
          label:
            choice === 0
              ? `把蒲团再摆正一次（${name}精力-${mid.meditAlignEnergy}，道心+${mid.meditAlignDrive}）`
              : `先留着这点不齐（${name}道心-${mid.meditLeaveDrive}，心境+${mid.meditLeaveMood}）`,
          default: false,
          hint: '',
        },
        skip,
      ],
    };
  }
  if (kind === 'art') {
  const rec = artRecord(w);
  if (!rec || (rec.choice !== 0 && rec.choice !== 1)) return null;
  const technique = rec.technique;
  const choice = rec.choice;
  let hint = '';
  let text = '';
  let label = '';
  if (technique === '青木养元诀') {
    hint = choice === 0 ? `${name}还记着先顾自己` : `${name}还记着听对方说完`;
    text =
      choice === 0
        ? `${name}入定前，门边那盏留给自己的温水又热了。`
        : `${name}入定前，门边那句没听完的话还悬着。`;
    label =
      choice === 0
        ? `按先顾自己的路数把这口气沉住（${name}精力+${mid.artQmKeepEnergy}，心境-${mid.artQmKeepMood}）`
        : `把那句话再听完再入定（${name}精力-${mid.artQmListenEnergy}，心境+${mid.artQmListenMood}）`;
  } else if (technique === '闲云吐纳法') {
    hint = choice === 0 ? `${name}还记着照自己的呼吸` : `${name}还记着那个小目标`;
    text =
      choice === 0
        ? `${name}入定前，同门用功的节奏又贴了过来。`
        : `${name}入定前，昨夜记下的那个小目标又闪了一下。`;
    label =
      choice === 0
        ? `仍照自己的呼吸来（${name}心境+${mid.artXyOwnMood}，道心-${mid.artXyOwnDrive}）`
        : `按那个小目标再往前赶一寸（${name}道心+${mid.artXyGoalDrive}，心境-${mid.artXyGoalMood}）`;
  } else if (technique === '金石开脉篇') {
    hint = choice === 0 ? `${name}还记着先把气放平` : `${name}还记着再理一遍滞处`;
    text =
      choice === 0
        ? `${name}入定前，指节那点未歇的石声又响了。`
        : `${name}入定前，经脉里那处滞气又顶了上来。`;
    label =
      choice === 0
        ? `收势，先把这口滞气放平（${name}精力+${mid.artGsRestEnergy}，道心-${mid.artGsRestDrive}）`
        : `把那处滞气再理一遍（${name}精力-${mid.artGsRetryEnergy}，道心+${mid.artGsRetryDrive}）`;
  } else return null;
  return {
    kind: 'art' as const,
    hint,
    text,
    options: [
      { id: 'artEcho' as const, label, default: false, hint: '' },
      skip,
    ],
  };
  }
  const note = noteRecord(w);
  const noteChoice = note?.choices[2];
  if (noteChoice !== 0 && noteChoice !== 1) return null;
  return {
    kind: 'note' as const,
    hint:
      noteChoice === 0
        ? `${name}还记着架脚那行字`
        : `${name}还记着那声辛苦`,
    text:
      noteChoice === 0
        ? `${name}入定前，药架脚边那行字又浮了出来。`
        : `${name}入定前，那句还没说完的辛苦又悬着。`,
    options: [
      {
        id: 'noteEcho' as const,
        label:
          noteChoice === 0
            ? `仍照架脚那行字来（${name}精力-${mid.noteKeepEnergy}，道心+${mid.noteKeepDrive}）`
            : `先把那句辛苦再说一遍（${name}心境+${mid.noteThanksMood}，道心-${mid.noteThanksDrive}）`,
        default: false,
        hint: '',
      },
      skip,
    ],
  };
}

function rememberOutcome(w: World, text: string) {
  ensureCultivation(w).lastOutcome = text;
  if (w.discipleStories) w.discipleStories.lastOutcome = undefined;
}

function finishSeason(w: World, ctx: StepContext) {
  const state = w.cultivation;
  const active = state?.active;
  if (!state || !active) return;
  const d = byId(w, active.discipleId);
  const tech = techniqueBonus(active.technique);
  const policyCfg = cfg().policies[active.policy];
  let bonusXp = 0;
  let mishap = false;
  if (active.policy === '精修') {
    bonusXp = policyCfg.bonusXp * (1 + (tech.studyBonusMultiplier ?? 0));
  } else {
    bonusXp = cfg().policies.精修.bonusXp * (tech.careBonusMultiplier ?? 0);
  }
  const mishapChance = cfg().mishapChance * (tech.mishapMultiplier ?? 1);
  if (mishapChance > 0 && random(w.rng) < mishapChance) {
    mishap = true;
    bonusXp = Math.max(0, bonusXp - cfg().mishapXpLoss);
    if (d) d.needs.mood = clamp(d.needs.mood - cfg().mishapMood);
  }
  if (d && active.technique === '青木养元诀') {
    d.needs.mood = clamp(d.needs.mood + tech.mood);
    d.needs.drive = clamp(d.needs.drive + tech.drive);
  }
  if (d && bonusXp) {
    const cap =
      d.realm.major === '炼气' && d.realm.layer === 3
        ? C.xpThreshold[2]
        : Number.POSITIVE_INFINITY;
    d.realm.xp = Math.min(cap, d.realm.xp + bonusXp);
  }
  if (d && active.policy === '精修') {
    const extra =
      (policyCfg.breakthroughBonus ?? 0) + (tech.breakthroughBonus ?? 0);
    if (extra)
      d.flags.cultivationBreakthroughBonus =
        Number(d.flags.cultivationBreakthroughBonus ?? 0) + extra;
  } else if (
    d &&
    (tech.breakthroughBonus ?? 0) &&
    active.technique === '金石开脉篇'
  ) {
    d.flags.cultivationBreakthroughBonus =
      Number(d.flags.cultivationBreakthroughBonus ?? 0) +
      tech.breakthroughBonus * 0.5;
  }
  const resultParts = [
    `${active.name}本季${active.policy}结束`,
    techniqueSettleBlurb(active.technique, active.policy),
    active.lifespanGranted ? `寿元 +${active.lifespanGranted} 季` : '',
    bonusXp ? `专修进展 +${Number(bonusXp.toFixed(1))}` : '',
    mishap ? '此季出了些岔子' : '',
  ].filter(Boolean);
  const resultText = resultParts.join(' · ');
  closePendingMidSeasonOnFinish(w);
  state.followup = {
    discipleId: active.discipleId,
    name: active.name,
    policy: active.policy,
    technique: active.technique,
    previousPolicy: active.previousPolicy,
    finishedTick: w.tick,
    resultText,
  };
  recordStoryCompletion(w, state.followup);
  state.history = [...state.history, { ...state.followup }].slice(
    -cfg().historyLimit,
  );
  state.active = undefined;
  if (d) delete d.flags.seasonCultivation;
  appendLog(w, resultText);
  ctx.onHint?.(`${active.name}一季培养已满`);
  const finishedTick = w.tick;
  const livingTarget =
    d && d.remainingSeasons > 0 && d.id === active.discipleId;
  if (
    livingTarget &&
    state.guest.advisedId === active.discipleId &&
    state.guest.advisedTick !== undefined &&
    finishedTick > state.guest.advisedTick &&
    state.guest.adviseEchoTick === undefined
  ) {
    state.guest = { ...state.guest, adviseEchoTick: finishedTick };
  }
  if (
    state.guest.status === 'declined' &&
    state.guest.declineEchoTick === undefined
  ) {
    state.guest = {
      ...state.guest,
      status: 'declined',
      declineEchoTick: finishedTick,
    };
  }
}

export function tickSeasonCultivation(w: World, ctx: StepContext = {}) {
  const active = w.cultivation?.active;
  if (!active) return;
  const d = byId(w, active.discipleId);
  if (!d || d.remainingSeasons <= 0) {
    const state = w.cultivation!;
    state.history = [
      ...state.history,
      {
        discipleId: active.discipleId,
        name: active.name,
        policy: active.policy,
        technique: active.technique,
        previousPolicy: active.previousPolicy,
        finishedTick: w.tick,
        resultText: `${active.name}未能完成本季培养。`,
      },
    ].slice(-cfg().historyLimit);
    state.active = undefined;
    return;
  }
  if (w.tick >= active.endTick) finishSeason(w, ctx);
}

export function breakthroughBonus(w: World, d: Disciple) {
  return Number(d.flags.cultivationBreakthroughBonus ?? 0);
}

export function consumeBreakthroughBonus(d: Disciple) {
  const value = Number(d.flags.cultivationBreakthroughBonus ?? 0);
  if (value) delete d.flags.cultivationBreakthroughBonus;
  return value;
}

export type FollowupChoice =
  'continue' | 'return' | 'adviseEcho' | 'declineEcho';

function echoLockMismatch(
  state: CultivationState,
  followup: CultivationFollowup,
  kind: 'adviseEcho' | 'declineEcho',
) {
  const advise = state.guest.adviseEchoTick === followup.finishedTick;
  const decline = state.guest.declineEchoTick === followup.finishedTick;
  if (advise && decline) return true;
  if (kind === 'adviseEcho') return !advise;
  return !decline;
}

function applyReturnFollowup(
  w: World,
  state: CultivationState,
  followup: CultivationFollowup,
) {
  const d = byId(w, followup.discipleId);
  if (d && d.policy === '专修' && followup.previousPolicy)
    d.policy = followup.previousPolicy;
  state.followup = undefined;
  personalStoryChoice(w, followup);
  if (d) delete d.flags.seasonCultivation;
}

export function resolveFollowup(
  w: World,
  choice: FollowupChoice,
  policy?: CultivationPolicy,
  technique?: TechniqueId,
  expected?: Pick<CultivationFollowup, 'discipleId' | 'finishedTick'>,
): string | null {
  const state = w.cultivation;
  const followup = state?.followup;
  if (!state || !followup) return '没有待选择的培养后续';
  if (
    expected &&
    (expected.discipleId !== followup.discipleId ||
      expected.finishedTick !== followup.finishedTick)
  )
    return '这份培养后续已办理，请查看当前回执。';
  const d = byId(w, followup.discipleId);
  if (!d?.remainingSeasons) {
    if (choice !== 'return') return '这份培养已不能续办，可将回执收入旧册。';
    const alreadyRecorded = state.history.some(
      (entry) =>
        entry.discipleId === followup.discipleId &&
        entry.finishedTick === followup.finishedTick,
    );
    if (!alreadyRecorded)
      state.history = [...state.history, { ...followup }].slice(
        -cfg().historyLimit,
      );
    delete state.followup;
    const archived = `${followup.name}的本季培养回执已收入旧册。`;
    rememberOutcome(w, archived);
    appendLog(w, archived);
    return null;
  }
  adoptPendingStoryCompletion(w);
  const g = cfg().guest;
  if (choice === 'adviseEcho') {
    if (echoLockMismatch(state, followup, 'adviseEcho')) return '此项已不可用';
    state.followup = undefined;
    const error = startSeasonCultivation(
      w,
      followup.discipleId,
      followup.policy,
      followup.technique,
    );
    if (error) {
      state.followup = followup;
      return error;
    }
    const target = byId(w, followup.discipleId);
    if (target) {
      target.needs.energy = clamp(target.needs.energy - g.adviseEchoEnergy);
      target.needs.drive = clamp(target.needs.drive + g.adviseEchoDrive);
    }
    personalStoryChoice(w, followup);
    const text = `${followup.name}依着叮嘱又默了一遍，呼吸沉了些，道心也稳了些。`;
    rememberOutcome(w, text);
    appendLog(w, text);
    return null;
  }
  if (choice === 'declineEcho') {
    if (echoLockMismatch(state, followup, 'declineEcho')) return '此项已不可用';
    const target = byId(w, followup.discipleId);
    if (target) {
      target.needs.energy = clamp(target.needs.energy - g.declineEchoEnergy);
      target.needs.mood = clamp(target.needs.mood + g.declineEchoMood);
    }
    applyReturnFollowup(w, state, followup);
    const text = `${followup.name}记下闲云的呼吸，先回岗位。`;
    rememberOutcome(w, text);
    appendLog(w, text);
    return null;
  }
  if (choice === 'return') {
    applyReturnFollowup(w, state, followup);
    appendLog(w, `${followup.name}先回岗位，功法保留。`);
    return null;
  }
  if (choice !== 'continue') return '此项已不可用';
  const nextPolicy = policy ?? followup.policy;
  const nextTech = technique ?? followup.technique;
  state.followup = undefined;
  const error = startSeasonCultivation(
    w,
    followup.discipleId,
    nextPolicy,
    nextTech,
  );
  if (error) {
    state.followup = followup;
    return error;
  }
  personalStoryChoice(w, followup);
  return null;
}

export function resolveMidSeasonEcho(
  w: World,
  id: MidSeasonEchoId,
): string | null {
  const view = midSeasonChronicle(w);
  const state = w.cultivation;
  const active = state?.active;
  if (!view || !state || !active) return '此项已不可用';
  const expected =
    view.kind === 'kettle'
      ? 'kettleEcho'
      : view.kind === 'route'
        ? 'routeEcho'
        : view.kind === 'ink'
          ? 'inkEcho'
          : view.kind === 'pace'
            ? 'paceEcho'
            : view.kind === 'garden'
              ? 'gardenEcho'
              : view.kind === 'medit'
                ? 'meditEcho'
                : view.kind === 'art'
                  ? 'artEcho'
                  : 'noteEcho';
  if (id !== 'skip' && id !== expected) return '此项已不可用';
  const d = byId(w, active.discipleId);
  const mid = cfg().midEcho;
  if (id === 'skip') {
    if (view.kind === 'kettle') state.kettleEchoTick = w.tick;
    else if (view.kind === 'route') state.routeEchoTick = w.tick;
    else if (view.kind === 'ink') state.inkEchoTick = w.tick;
    else if (view.kind === 'pace') state.paceEchoTick = w.tick;
    else if (view.kind === 'garden') state.gardenEchoTick = w.tick;
    else if (view.kind === 'medit') state.meditEchoTick = w.tick;
    else if (view.kind === 'art') state.artEchoTick = w.tick;
    else state.noteEchoTick = w.tick;
    const text = `${active.name}先照现在这样修。`;
    rememberOutcome(w, text);
    appendLog(w, text);
    return null;
  }
  if (id === 'kettleEcho' && view.kind === 'kettle') {
    const choice = kettleRecord(w)?.choice;
    if (choice !== 0 && choice !== 1) return '此项已不可用';
    if (d) {
      if (choice === 0) {
        d.needs.energy = clamp(d.needs.energy - mid.kettleCapEnergy);
        d.needs.mood = clamp(d.needs.mood + mid.kettleCapMood);
      } else {
        d.needs.drive = clamp(d.needs.drive - mid.kettleLeaveDrive);
        d.needs.energy = clamp(d.needs.energy + mid.kettleLeaveEnergy);
      }
    }
    const text =
      choice === 0
        ? `${active.name}把廊下扣壶的规矩又守了一遍，心境稳了些。`
        : `${active.name}没去管那壶，先把这口气沉住，力气倒是回来些。`;
    state.kettleEchoTick = w.tick;
    rememberOutcome(w, text);
    appendLog(w, text);
    return null;
  }
  if (id === 'routeEcho' && view.kind === 'route') {
    const route = routeRecord(w)?.route;
    if (route !== 'care' && route !== 'shortcut') return '此项已不可用';
    if (d) {
      if (route === 'care') {
        d.needs.energy = clamp(d.needs.energy - mid.routeCareEnergy);
        d.needs.drive = clamp(d.needs.drive + mid.routeCareDrive);
      } else {
        d.needs.energy = clamp(d.needs.energy + mid.routeShortcutEnergy);
        d.needs.drive = clamp(d.needs.drive - mid.routeShortcutDrive);
      }
    }
    const text =
      route === 'care'
        ? `${active.name}按翻晒的路数把气又理了一遍，道心稳了些。`
        : `${active.name}按省力的路数把呼吸放短，倒是省了些力气。`;
    state.routeEchoTick = w.tick;
    rememberOutcome(w, text);
    appendLog(w, text);
    return null;
  }
  if (id === 'inkEcho' && view.kind === 'ink') {
    const ink = inkRecord(w)?.ink;
    if (ink !== 'copy' && ink !== 'rest') return '此项已不可用';
    if (d) {
      if (ink === 'copy') {
        d.needs.energy = clamp(d.needs.energy - mid.inkCopyEnergy);
        d.needs.drive = clamp(d.needs.drive + mid.inkCopyDrive);
      } else {
        d.needs.energy = clamp(d.needs.energy + mid.inkRestEnergy);
        d.needs.mood = clamp(d.needs.mood - mid.inkRestMood);
      }
    }
    const text =
      ink === 'copy'
        ? `${active.name}按誊平那页的办法把气又理了一遍，道心稳了些。`
        : `${active.name}先把墨盖上，歇了这一口气，力气倒是回来些。`;
    state.inkEchoTick = w.tick;
    rememberOutcome(w, text);
    appendLog(w, text);
    return null;
  }
  if (id === 'paceEcho' && view.kind === 'pace') {
    const pace = paceRecord(w)?.pace;
    if (pace !== 'slow' && pace !== 'fast') return '此项已不可用';
    if (d) {
      if (pace === 'slow') {
        d.needs.energy = clamp(d.needs.energy - mid.paceSlowEnergy);
        d.needs.mood = clamp(d.needs.mood + mid.paceSlowMood);
      } else {
        d.needs.energy = clamp(d.needs.energy - mid.paceFastEnergy);
        d.needs.drive = clamp(d.needs.drive + mid.paceFastDrive);
      }
    }
    const text =
      pace === 'slow'
        ? `${active.name}按慢半拍把数又走了一遍，心境稳了些。`
        : `${active.name}按快拍把这口气走完，道心倒是提了些。`;
    state.paceEchoTick = w.tick;
    rememberOutcome(w, text);
    appendLog(w, text);
    return null;
  }
  if (id === 'gardenEcho' && view.kind === 'garden') {
    const choice = gardenRecord(w)?.choice;
    if (choice !== 0 && choice !== 1) return '此项已不可用';
    if (d) {
      if (choice === 0) {
        d.needs.energy = clamp(d.needs.energy - mid.gardenShelfEnergy);
        d.needs.mood = clamp(d.needs.mood + mid.gardenShelfMood);
      } else {
        d.needs.energy = clamp(d.needs.energy + mid.gardenAirEnergy);
        d.needs.mood = clamp(d.needs.mood - mid.gardenAirMood);
      }
    }
    const text =
      choice === 0
        ? `${active.name}把水筒又搁回架上，心境稳了些。`
        : `${active.name}让水筒再晾了晾，力气倒是回来些。`;
    state.gardenEchoTick = w.tick;
    rememberOutcome(w, text);
    appendLog(w, text);
    return null;
  }
  if (id === 'meditEcho' && view.kind === 'medit') {
    const choice = meditRecord(w)?.choice;
    if (choice !== 0 && choice !== 1) return '此项已不可用';
    if (d) {
      if (choice === 0) {
        d.needs.energy = clamp(d.needs.energy - mid.meditAlignEnergy);
        d.needs.drive = clamp(d.needs.drive + mid.meditAlignDrive);
      } else {
        d.needs.drive = clamp(d.needs.drive - mid.meditLeaveDrive);
        d.needs.mood = clamp(d.needs.mood + mid.meditLeaveMood);
      }
    }
    const text =
      choice === 0
        ? `${active.name}把蒲团又摆正了一次，道心稳了些。`
        : `${active.name}先留着这点不齐，心境倒是松了些。`;
    state.meditEchoTick = w.tick;
    rememberOutcome(w, text);
    appendLog(w, text);
    return null;
  }
  if (id === 'artEcho' && view.kind === 'art') {
    const rec = artRecord(w);
    if (!rec || (rec.choice !== 0 && rec.choice !== 1)) return '此项已不可用';
    const technique = rec.technique;
    const choice = rec.choice;
    let text = '';
    if (d) {
      if (technique === '青木养元诀') {
        if (choice === 0) {
          d.needs.energy = clamp(d.needs.energy + mid.artQmKeepEnergy);
          d.needs.mood = clamp(d.needs.mood - mid.artQmKeepMood);
        } else {
          d.needs.energy = clamp(d.needs.energy - mid.artQmListenEnergy);
          d.needs.mood = clamp(d.needs.mood + mid.artQmListenMood);
        }
      } else if (technique === '闲云吐纳法') {
        if (choice === 0) {
          d.needs.mood = clamp(d.needs.mood + mid.artXyOwnMood);
          d.needs.drive = clamp(d.needs.drive - mid.artXyOwnDrive);
        } else {
          d.needs.drive = clamp(d.needs.drive + mid.artXyGoalDrive);
          d.needs.mood = clamp(d.needs.mood - mid.artXyGoalMood);
        }
      } else if (technique === '金石开脉篇') {
        if (choice === 0) {
          d.needs.energy = clamp(d.needs.energy + mid.artGsRestEnergy);
          d.needs.drive = clamp(d.needs.drive - mid.artGsRestDrive);
        } else {
          d.needs.energy = clamp(d.needs.energy - mid.artGsRetryEnergy);
          d.needs.drive = clamp(d.needs.drive + mid.artGsRetryDrive);
        }
      } else return '此项已不可用';
    }
    if (technique === '青木养元诀') {
      text =
        choice === 0
          ? `${active.name}按先顾自己的路数把这口气沉住，力气倒是回来些。`
          : `${active.name}把那句话又听完一遍，心境稳了些。`;
    } else if (technique === '闲云吐纳法') {
      text =
        choice === 0
          ? `${active.name}仍照自己的呼吸来，心里松了些。`
          : `${active.name}按那个小目标又赶了一寸，仍有些在意。`;
    } else if (technique === '金石开脉篇') {
      text =
        choice === 0
          ? `${active.name}收了势，把那口滞气放平，力气倒是回来些。`
          : `${active.name}把那处滞气又理了一遍，道心稳了些。`;
    } else return '此项已不可用';
    state.artEchoTick = w.tick;
    rememberOutcome(w, text);
    appendLog(w, text);
    return null;
  }
  if (id === 'noteEcho' && view.kind === 'note') {
    const rec = noteRecord(w);
    const choice = rec?.choices[2];
    if (choice !== 0 && choice !== 1) return '此项已不可用';
    if (d) {
      if (choice === 0) {
        d.needs.energy = clamp(d.needs.energy - mid.noteKeepEnergy);
        d.needs.drive = clamp(d.needs.drive + mid.noteKeepDrive);
      } else {
        d.needs.mood = clamp(d.needs.mood + mid.noteThanksMood);
        d.needs.drive = clamp(d.needs.drive - mid.noteThanksDrive);
      }
    }
    const text =
      choice === 0
        ? `${active.name}仍照架脚那行字来，道心稳了些。`
        : `${active.name}把那句辛苦又说了一遍，心里松了些。`;
    state.noteEchoTick = w.tick;
    rememberOutcome(w, text);
    appendLog(w, text);
    return null;
  }
  return '此项已不可用';
}

export function biasCultivationChoice(w: World, d: Disciple) {
  return (
    !!d.flags.seasonCultivation && w.cultivation?.active?.discipleId === d.id
  );
}

export function guestTuteeCandidates(w: World) {
  return living(w).filter((d) => !d.state.awayUntil);
}
export function assignGuestTutee(w: World, discipleId: string): string | null {
  const state = w.cultivation;
  if (!state?.guest.needsTuteePick) return '现在无需点拨人选';
  const d = guestTuteeCandidates(w).find(
    (candidate) => candidate.id === discipleId,
  );
  if (!d) return '请从已在山的弟子中选择，外出门人须等归山。';
  state.guest.tutoredId = d.id;
  state.guest.needsTuteePick = false;
  const remark = tuteeRemark(d);
  rememberOutcome(w, remark);
  appendLog(w, remark);
  return null;
}

type GuestDraft = {
  definitionId: GuestEventId;
  hint: string;
  text: string;
  options: { label: string; default: boolean }[];
};

export function guestDraft(w: World): GuestDraft | null {
  if (!cultivationUnlocked(w)) return null;
  if (w.cultivation?.guestEvent) return null;
  const guest = w.cultivation?.guest;
  const done = (id: GuestEventId) => w.flags[`done:${id}`] !== undefined;
  if (done('EV_GST_01') && guest?.status === 'declined') return null;
  if (!done('EV_GST_01') && guest?.status !== 'declined') {
    return {
      definitionId: 'EV_GST_01',
      hint: '客修裴问舟求借一季',
      text: '山门前有人抱拳：借住一季，愿以入门功法为谢。',
      options: [
        { label: '准了，安到侧室', default: true },
        { label: '婉拒', default: false },
      ],
    };
  }
  if (
    (guest?.status === 'staying' || guest?.status === 'artsGiven') &&
    !done('EV_GST_02')
  ) {
    return {
      definitionId: 'EV_GST_02',
      hint: '裴问舟要留下入门功法',
      text: '他抄出三部残篇，说都是入门法，选谁来听由你定。',
      options: [
        { label: '先收入柜', default: true },
        { label: '请他点拨一人', default: false },
      ],
    };
  }
  if (
    guest &&
    (guest.status === 'staying' || guest.status === 'artsGiven') &&
    done('EV_GST_02') &&
    !done('EV_GST_03') &&
    guest.checkInTick !== undefined &&
    w.tick - guest.checkInTick >= cfg().guest.staySteps
  ) {
    const tutor = livingTutored(w);
    if (tutor) {
      const energy = cfg().guest.farewellTutorEnergy;
      const drive = cfg().guest.farewellDrive;
      return {
        definitionId: 'EV_GST_03',
        hint: '裴问舟来辞行',
        text: `侧室空了。临行前，他还想再叮嘱${tutor.name}一句。`,
        options: [
          { label: '送他出山', default: true },
          {
            label: `请他再叮嘱${tutor.name}一句（${tutor.name}精力-${energy}，道心+${drive}）`,
            default: false,
          },
        ],
      };
    }
    return {
      definitionId: 'EV_GST_03',
      hint: '裴问舟来辞行',
      text: '侧室空了，案上留一封短信：山路还远，有缘再访。',
      options: [
        { label: '送他出山', default: true },
        { label: '请他多留几日', default: false },
      ],
    };
  }
  return null;
}

export function applyGuestChoice(
  w: World,
  definitionId: string,
  optionIndex: number,
) {
  const state = ensureCultivation(w);
  if (definitionId === 'EV_GST_01') {
    if (optionIndex === 0) {
      state.guest = {
        status: 'staying',
        checkInTick: w.tick,
      };
      const accepted = `${GUEST_NAME}在侧室安顿下来，一季内以入门功法为谢。不占编制，也不上场走岗。`;
      rememberOutcome(w, accepted);
      appendLog(w, accepted);
    } else {
      state.guest = { status: 'declined' };
      if (!state.techniquesKnown.includes(idleTechniqueId()))
        state.techniquesKnown = [idleTechniqueId()];
      const declined = `他抱拳退到山门外。培养仍可开启，精修只能用《${idleTechniqueId()}》。`;
      rememberOutcome(w, declined);
      appendLog(w, declined);
    }
    return;
  }
  if (definitionId === 'EV_GST_02') {
    state.techniquesKnown = [...TECHNIQUE_IDS];
    state.guest.status = 'artsGiven';
    if (optionIndex === 0) {
      state.guest.needsTuteePick = false;
      const stored =
        '三部残篇收入柜中。精修时可选用，此时不必开培养、也不耗丹。';
      rememberOutcome(w, stored);
      appendLog(w, stored);
    } else {
      state.guest.needsTuteePick = true;
      const offer = '三部功法入宗。请指定一名在山弟子记下，仍不强制开培养。';
      rememberOutcome(w, offer);
      appendLog(w, offer);
    }
    return;
  }
  if (definitionId === 'EV_GST_03') {
    const tutor = livingTutored(w);
    const g = cfg().guest;
    w.resources.reputation += g.farewellReputation;
    if (tutor) {
      if (optionIndex === 0) {
        if (state.active && tutor)
          tutor.needs.mood = clamp(tutor.needs.mood + g.farewellMood);
        const sent = `侧室空了。山路还远，有缘再访。声望 +${g.farewellReputation}。${tutor.name}听着，心境也安定了些。`;
        rememberOutcome(w, sent);
        appendLog(w, sent);
      } else {
        tutor.needs.energy = clamp(tutor.needs.energy - g.farewellTutorEnergy);
        tutor.needs.drive = clamp(tutor.needs.drive + g.farewellDrive);
        const text = `他谢过仍走，又叮嘱了${tutor.name}一句；${tutor.name}费了些精神，道心却稳了些。`;
        rememberOutcome(w, text);
        appendLog(w, text);
        state.guest.advisedId = tutor.id;
        state.guest.advisedTick = w.tick;
      }
    } else {
      const menteeId =
        state.guest.tutoredId ??
        state.active?.discipleId ??
        state.followup?.discipleId;
      const mentee = menteeId ? byId(w, menteeId) : undefined;
      if (optionIndex === 0) {
        if (state.active && mentee)
          mentee.needs.mood = clamp(mentee.needs.mood + g.farewellMood);
        const sent = mentee
          ? `侧室空了。山路还远，有缘再访。声望 +${g.farewellReputation}。${mentee.name}听着，心境也安定了些。`
          : `侧室空了。山路还远，有缘再访。声望 +${g.farewellReputation}。`;
        rememberOutcome(w, sent);
        appendLog(w, sent);
      } else {
        if (mentee)
          mentee.needs.drive = clamp(mentee.needs.drive + g.farewellDrive);
        const lingered = mentee
          ? `他谢过仍走，临行又叮嘱了${mentee.name}一句。`
          : `他谢过仍走，山路还远。`;
        rememberOutcome(w, lingered);
        appendLog(w, lingered);
      }
    }
    state.guest = {
      ...state.guest,
      status: 'departed',
      needsTuteePick: false,
    };
  }
}

export function onChronicleResolved(
  w: World,
  event: Pending,
  optionIndex: number,
) {
  if (isGuestEvent(event.definitionId))
    applyGuestChoice(w, event.definitionId, optionIndex);
}

export function resolveGuestEvent(
  w: World,
  definitionId: string,
  optionIndex: number,
) {
  const ev = w.cultivation?.guestEvent;
  if (!ev || ev.definitionId !== definitionId) return false;
  const option = ev.options[optionIndex] ?? ev.options.find((o) => o.default);
  if (!option) return false;
  applyGuestChoice(w, ev.definitionId, optionIndex);
  w.flags[`done:${ev.definitionId}`] = w.tick;
  appendLog(w, `${ev.hint}：${option.label}`);
  w.cultivation!.guestEvent = undefined;
  return true;
}

export function tickGuestLine(w: World, ctx: StepContext = {}) {
  if (!w.cultivation?.guestEvent) {
    const draft = guestDraft(w);
    if (draft) {
      const state = ensureCultivation(w);
      state.guestEvent = { ...draft, createdTick: w.tick };
      appendLog(w, draft.hint);
      ctx.onHint?.(draft.hint);
    }
  }
  const ev = w.cultivation?.guestEvent;
  if (!ev) return;
  const due =
    ctx.offline || w.tick - ev.createdTick >= C.scheduler.autoResolveSteps;
  if (!due) return;
  if (ev.createdTick === w.tick && !ctx.offline) return;
  const index = ev.options.findIndex((o) => o.default);
  resolveGuestEvent(w, ev.definitionId, index >= 0 ? index : 0);
}

export function grantAllTechniques(w: World) {
  const state = ensureCultivation(w);
  state.techniquesKnown = [...TECHNIQUE_IDS];
}

export function guestIsOnDuty(_w: World) {
  return false;
}

export function followupPending(w: World) {
  return w.cultivation?.followup;
}

function switchFollowupOption(w: World, f: CultivationFollowup) {
  const known = knownTechniques(w);
  if (f.policy === '精修')
    return {
      id: 'switch' as const,
      label: `改以温养再修一季（付 ${policyCost('温养')} 丹）`,
      default: false,
      disabled: !canAffordPolicy(w, '温养'),
      hint: canAffordPolicy(w, '温养')
        ? `按温养再付 ${policyCost('温养')} 丹，仍只扶持此人。`
        : cultivationPaymentHint(w, '温养'),
      policy: '温养' as const,
      technique: f.technique,
    };
  let technique: TechniqueId | undefined;
  if (f.technique && known.includes(f.technique)) technique = f.technique;
  else if (!f.technique && known.includes('闲云吐纳法'))
    technique = '闲云吐纳法';
  if (!technique) return undefined;
  const blocked = cultivationEnrollmentProblem(w, f.discipleId, '精修');
  return {
    id: 'switch' as const,
    label: `转精修《${technique}》（付 ${policyCost('精修')} 丹）`,
    default: false,
    disabled: !!blocked,
    hint: blocked ?? `按精修再付 ${policyCost('精修')} 丹，仍只扶持此人。`,
    policy: '精修' as const,
    technique,
  };
}

function adviseEchoOption(w: World, f: CultivationFollowup) {
  const g = cfg().guest;
  const price = policyCost(f.policy);
  const blocked = cultivationEnrollmentProblem(w, f.discipleId, f.policy);
  return {
    id: 'adviseEcho' as const,
    label: `按叮嘱再默一遍再修（付 ${price} 丹，${f.name}精力-${g.adviseEchoEnergy}，道心+${g.adviseEchoDrive}）`,
    default: false,
    disabled: !!blocked,
    hint:
      blocked ??
      `按所选方针再付 ${price} 丹，仍只扶持此人；${f.name}精力-${g.adviseEchoEnergy}，道心+${g.adviseEchoDrive}。`,
  };
}

function declineEchoOption(f: CultivationFollowup) {
  const g = cfg().guest;
  return {
    id: 'declineEcho' as const,
    label: `记下闲云再回岗位（${f.name}精力-${g.declineEchoEnergy}，心境+${g.declineEchoMood}）`,
    default: false,
    disabled: false,
    hint: `${f.name}先把闲云的呼吸记下再回日常。离线不会自动执行。`,
  };
}

export function followupChronicle(w: World) {
  const f = w.cultivation?.followup;
  if (!f) return null;
  const identity = { discipleId: f.discipleId, finishedTick: f.finishedTick };
  const d = byId(w, f.discipleId);
  if (!d?.remainingSeasons)
    return {
      ...identity,
      archivedOnly: true,
      hint: `${f.name}的培养回执待归档`,
      text: d
        ? `${f.name}已故。这是门人留下的本季修习记录。`
        : `${f.name}已不在册，本季修习记录仍在。`,
      resultText: f.resultText,
      options: [
        {
          id: 'return' as const,
          label: '将本季培养记入旧册',
          default: true,
          disabled: false,
          hint: '归档后，宗门可以扶持下一位门人。',
        },
      ],
    };
  const guest = w.cultivation?.guest;
  const advise = guest?.adviseEchoTick === f.finishedTick;
  const decline = guest?.declineEchoTick === f.finishedTick;
  const dirtyBoth = !!(advise && decline);
  const showAdvise = advise && !dirtyBoth;
  const showDecline = decline && !dirtyBoth;
  const switched = switchFollowupOption(w, f);
  const blocked = cultivationEnrollmentProblem(w, f.discipleId, f.policy);
  const text = showAdvise
    ? `${f.name}睁开眼，裴问舟那句叮嘱还在耳边。`
    : showDecline
      ? `${f.name}睁开眼。客修已谢，入门法只剩闲云。`
      : `${f.name}睁开眼，等你定下一步。`;
  return {
    ...identity,
    archivedOnly: false,
    hint: `${f.name}一季培养已满`,
    text,
    resultText: f.resultText,
    options: [
      {
        id: 'continue' as const,
        label: '再修一季',
        default: false,
        disabled: !!blocked,
        hint:
          blocked ??
          `按所选方针再付 ${policyCost(f.policy)} 丹，仍只扶持此人。`,
      },
      ...(switched ? [switched] : []),
      ...(showAdvise ? [adviseEchoOption(w, f)] : []),
      ...(showDecline ? [declineEchoOption(f)] : []),
      {
        id: 'return' as const,
        label: '★先回岗位',
        default: true,
        disabled: false,
        hint: '本季结束，功法保留，弟子回到日常。离线不会自动执行。',
      },
    ],
  };
}

export function remainingSteps(w: World) {
  const active = w.cultivation?.active;
  if (!active) return 0;
  return Math.max(0, active.endTick - w.tick);
}
