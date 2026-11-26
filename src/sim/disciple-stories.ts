import { z } from 'zod';
import raw from '../../data/disciple-stories.json';
import { CONFIG as C } from './config';
import type { StepContext, World } from './world';

const cfg = C.discipleStories;
const nat = z.number().int().nonnegative();
const needsSchema = z
  .object({
    energy: z.number().finite().optional(),
    mood: z.number().finite().optional(),
    drive: z.number().finite().optional(),
  })
  .strict();
const effectsSchema = z.record(z.string(), needsSchema);
const choiceSchema = z.object({
  label: z.string(),
  default: z.boolean(),
  effects: effectsSchema,
  result: z.string(),
});
const pendingSchema = z.object({
  id: z.string(),
  definitionId: z.string(),
  title: z.string(),
  hint: z.string(),
  text: z.string(),
  createdTick: nat,
  roles: z.record(z.string(), z.string()),
  options: z.array(choiceSchema).length(2),
  chain: z.enum(['HRB', 'RHY', 'INK', 'THD']).optional(),
  artKey: z.string().optional(),
  echoId: z.string().optional(),
  repercussionId: z.enum(['LST', 'REV', 'WTN', 'LOG']).optional(),
  hiddenSteps: nat.optional(),
});
const chainSchema = z.object({
  stage: nat.max(3),
  lastResolved: nat.optional(),
  branches: z.record(z.string(), z.string()),
  choices: z.array(nat),
  closed: z.boolean().optional(),
});
const artSchema = z.object({
  discipleId: z.string(),
  technique: z.enum(['金石开脉篇', '青木养元诀', '闲云吐纳法']),
  finishedTick: nat,
  policy: z.enum(['精修', '温养']),
  status: z.enum(['waitingPersonal', 'eligible', 'pending', 'done', 'closed']),
  personalTick: nat.optional(),
  resolvedTick: nat.optional(),
  choice: nat.optional(),
});

const recStatus = z.enum([
  'offered',
  'committed',
  'declined',
  'done',
  'closed',
]);
const lstSourceSchema = z.object({
  page: z.enum(['tell', 'quiet']),
  choice: nat.max(1),
  stage: nat,
  lastResolved: nat,
});
const revSourceSchema = z.object({
  sourceKey: z.string(),
  technique: z.enum(['金石开脉篇', '青木养元诀', '闲云吐纳法']),
  policy: z.enum(['精修', '温养']),
  finishedTick: nat,
  personalTick: nat,
  resolvedTick: nat,
  choice: nat.max(1),
  mode: z.enum(['bounded', 'extended']),
});
const lstRecSchema = z.object({
  status: recStatus,
  observedTick: nat,
  dueTick: nat,
  source: lstSourceSchema,
  choice01: nat.max(1).optional(),
  resolvedTick01: nat.optional(),
  plan: z.enum(['oral', 'written']).optional(),
  choice02: nat.max(1).optional(),
  resolvedTick02: nat.optional(),
  lastOutcome: z.string().optional(),
});
const revRecSchema = z.object({
  status: recStatus,
  observedTick: nat,
  dueTick: nat,
  source: revSourceSchema,
  choice01: nat.max(1).optional(),
  resolvedTick01: nat.optional(),
  plan: z.enum(['question', 'outline']).optional(),
  choice02: nat.max(1).optional(),
  resolvedTick02: nat.optional(),
  lastOutcome: z.string().optional(),
});
const recFields = {
  status: recStatus,
  observedTick: nat,
  dueTick: nat,
  choice01: nat.max(1).optional(),
  resolvedTick01: nat.optional(),
  choice02: nat.max(1).optional(),
  resolvedTick02: nat.optional(),
  lastOutcome: z.string().optional(),
};
const wtnSourceSchema = z.object({
  answer: z.enum(['listen', 'apart']),
  choice: nat.max(1),
  stage: nat,
  lastResolved: nat,
});
const logSourceSchema = z.object({
  repair: z.enum(['share', 'alone']),
  choice: nat.max(1),
  stage: nat,
  lastResolved: nat,
});
const wtnRecSchema = z.object({
  ...recFields,
  source: wtnSourceSchema,
  plan: z.enum(['wait', 'speak']).optional(),
});
const logRecSchema = z.object({
  ...recFields,
  source: logSourceSchema,
  plan: z.enum(['split', 'solo']).optional(),
});
export const discipleStoriesSchema = z.object({
  chains: z.object({ HRB: chainSchema, RHY: chainSchema }),
  arts: z.record(z.string(), artSchema),
  estate: z
    .object({
      chains: z.object({ INK: chainSchema, THD: chainSchema }),
      buildingTicks: z.record(z.string(), nat),
      echoes: z.record(
        z.string(),
        z.object({
          choice: nat.max(1),
          resolvedTick: nat,
          discipleId: z.string(),
        }),
      ),
    })
    .optional(),
  pending: pendingSchema.optional(),
  lastLightTick: z.number().int(),
  lastOutcome: z.string().optional(),
  lastBlockReason: z.string().optional(),
  repercussions: z
    .object({
      LST: lstRecSchema.optional(),
      REV: revRecSchema.optional(),
      WTN: wtnRecSchema.optional(),
      LOG: logRecSchema.optional(),
    })
    .optional(),
});
type StoryState = z.infer<typeof discipleStoriesSchema>;
type Pending = z.infer<typeof pendingSchema>;
type Chain = 'HRB' | 'RHY' | 'INK' | 'THD';
const chains = ['HRB', 'RHY', 'INK', 'THD'] as const;
type Art = z.infer<typeof artSchema>;
const rolesFor = {
  HRB: { A: 'd3', B: 'd4' },
  RHY: { A: 'd0', B: 'd2' },
  INK: { A: 'd1', B: 'd4' },
  THD: { A: 'd5', B: 'd0' },
};
const branchKeys = {
  HRB: ['route', 'repair', 'final'],
  RHY: ['pace', 'answer', 'final'],
  INK: ['ink', 'page', 'final'],
  THD: ['fix', 'hands', 'final'],
};
const branchValues = {
  HRB: [
    ['care', 'shortcut'],
    ['share', 'alone'],
  ],
  RHY: [
    ['slow', 'fast'],
    ['listen', 'apart'],
  ],
  INK: [
    ['copy', 'rest'],
    ['tell', 'quiet'],
  ],
  THD: [
    ['steady', 'stamp'],
    ['together', 'alone'],
  ],
};
const echoBuildings = {
  EV_ECH_DM_01: 'B_DORM',
  EV_ECH_GD_01: 'B_GARDEN',
  EV_ECH_MD_01: 'B_MEDIT',
};
function estate(s: StoryState) {
  return (s.estate ??= {
    chains: {
      INK: { stage: 0, branches: {}, choices: [] },
      THD: { stage: 0, branches: {}, choices: [] },
    },
    buildingTicks: {},
    echoes: {},
  });
}
function chainState(s: StoryState, id: Chain) {
  return id === 'HRB' || id === 'RHY' ? s.chains[id] : estate(s).chains[id];
}
// Observe completed levels only after unlock. Legacy saves start their clock at
// first observation; never infer an earlier completion or backfill rewards.
function observeEstate(w: World, s: StoryState) {
  const e = estate(s);
  for (const id of Object.values(echoBuildings))
    if (
      (w.buildings.find((b) => b.id === id)?.level ?? 0) >= 1 &&
      e.buildingTicks[id] === undefined
    )
      e.buildingTicks[id] = w.tick;
}

type RepercussionId = 'LST' | 'REV' | 'WTN' | 'LOG';
const lstRoles = { A: 'd4', B: 'd3' };
const revRoles = { A: 'd1', B: 'd0' };
const wtnRoles = { A: 'd2', B: 'd3' };
const logRoles = { A: 'd3', B: 'd4' };
function repercussions(s: StoryState) {
  return (s.repercussions ??= {});
}
function legalInt(n: unknown, max: number) {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= max;
}
function inkSource(s: StoryState, tick: number) {
  const ink = s.estate?.chains.INK;
  if (!ink || ink.stage < 2 || !legalInt(ink.lastResolved, tick)) return;
  const choice = ink.choices[1];
  const page: 'tell' | 'quiet' | undefined =
    choice === 0 ? 'tell' : choice === 1 ? 'quiet' : undefined;
  if (!page || ink.branches.page !== page) return;
  return { page, choice, stage: ink.stage, lastResolved: ink.lastResolved! };
}
function revCandidates(s: StoryState, tick: number) {
  const rows: { key: string; art: Art }[] = [];
  for (const [key, a] of Object.entries(s.arts)) {
    if (
      a.discipleId !== 'd1' ||
      a.status !== 'done' ||
      (a.choice !== 0 && a.choice !== 1) ||
      !legalInt(a.finishedTick, tick) ||
      !legalInt(a.personalTick, tick) ||
      !legalInt(a.resolvedTick, tick) ||
      a.finishedTick! > a.personalTick! ||
      a.personalTick! > a.resolvedTick! ||
      a.resolvedTick! > tick
    )
      continue;
    rows.push({ key, art: a });
  }
  rows.sort(
    (a, b) =>
      a.art.resolvedTick! - b.art.resolvedTick! || a.key.localeCompare(b.key),
  );
  return rows;
}
function observeRepercussions(w: World, s: StoryState) {
  const delay = cfg.repercussions.observeDelaySteps;
  if (!s.repercussions?.LST && !gone(w, Object.values(lstRoles))) {
    const source = inkSource(s, w.tick);
    if (source)
      repercussions(s).LST = {
        status: 'offered',
        observedTick: w.tick,
        dueTick: Math.max(cfg.repercussions.firstTicks.LST, w.tick + delay),
        source,
      };
  }
  if (!s.repercussions?.REV && !gone(w, Object.values(revRoles))) {
    const first = revCandidates(s, w.tick)[0];
    if (first)
      repercussions(s).REV = {
        status: 'offered',
        observedTick: w.tick,
        dueTick: Math.max(cfg.repercussions.firstTicks.REV, w.tick + delay),
        source: {
          sourceKey: first.key,
          technique: first.art.technique,
          policy: first.art.policy,
          finishedTick: first.art.finishedTick,
          personalTick: first.art.personalTick!,
          resolvedTick: first.art.resolvedTick!,
          choice: first.art.choice!,
          mode: first.art.choice === 0 ? 'bounded' : 'extended',
        },
      };
  }
  if (!s.repercussions?.WTN && !gone(w, Object.values(wtnRoles))) {
    const source = rhySource(s, w.tick);
    if (source)
      repercussions(s).WTN = {
        status: 'offered',
        observedTick: w.tick,
        dueTick: Math.max(cfg.repercussions.firstTicks.WTN, w.tick + delay),
        source,
      };
  }
  if (!s.repercussions?.LOG && !gone(w, Object.values(logRoles))) {
    const source = hrbSource(s, w.tick);
    if (source)
      repercussions(s).LOG = {
        status: 'offered',
        observedTick: w.tick,
        dueTick: Math.max(cfg.repercussions.firstTicks.LOG, w.tick + delay),
        source,
      };
  }
}
function rhySource(s: StoryState, tick: number) {
  const rhy = s.chains.RHY;
  if (!rhy || rhy.stage < 2 || !legalInt(rhy.lastResolved, tick)) return;
  const choice = rhy.choices[1];
  const answer: 'listen' | 'apart' | undefined =
    choice === 0 ? 'listen' : choice === 1 ? 'apart' : undefined;
  if (!answer || rhy.branches.answer !== answer) return;
  return { answer, choice, stage: rhy.stage, lastResolved: rhy.lastResolved! };
}
function hrbSource(s: StoryState, tick: number) {
  const hrb = s.chains.HRB;
  if (!hrb || hrb.stage < 2 || !legalInt(hrb.lastResolved, tick)) return;
  const choice = hrb.choices[1];
  const repair: 'share' | 'alone' | undefined =
    choice === 0 ? 'share' : choice === 1 ? 'alone' : undefined;
  if (!repair || hrb.branches.repair !== repair) return;
  return { repair, choice, stage: hrb.stage, lastResolved: hrb.lastResolved! };
}
function recPlan(
  id: RepercussionId,
  rec: {
    source: { page?: string; mode?: string; answer?: string; repair?: string };
  },
) {
  if (id === 'LST')
    return rec.source.page === 'tell'
      ? 'oral'
      : rec.source.page === 'quiet'
        ? 'written'
        : undefined;
  if (id === 'REV')
    return rec.source.mode === 'bounded'
      ? 'question'
      : rec.source.mode === 'extended'
        ? 'outline'
        : undefined;
  if (id === 'WTN')
    return rec.source.answer === 'listen'
      ? 'wait'
      : rec.source.answer === 'apart'
        ? 'speak'
        : undefined;
  return rec.source.repair === 'share'
    ? 'split'
    : rec.source.repair === 'alone'
      ? 'solo'
      : undefined;
}
function recBranch(
  id: RepercussionId,
  rec: NonNullable<NonNullable<StoryState['repercussions']>[RepercussionId]>,
) {
  const source = rec.source as {
    page?: string;
    technique?: string;
    choice?: number;
    answer?: string;
    repair?: string;
  };
  if (id === 'LST') return source.page;
  if (id === 'REV') return `${source.technique}:${source.choice}`;
  if (id === 'WTN') return source.answer;
  return source.repair;
}
function recOpen(rec?: { status: string }) {
  return rec?.status === 'offered' || rec?.status === 'committed';
}

const artIds = {
  金石开脉篇: 'EV_ART_GS_01',
  青木养元诀: 'EV_ART_QM_01',
  闲云吐纳法: 'EV_ART_XY_01',
};
const originalIds = new Set(['d0', 'd1', 'd2', 'd3', 'd4', 'd5']);
const byId = (w: World, id: string) => w.disciples.find((d) => d.id === id);
const unlocked = (w: World) => w.tick > cfg.unlockTick;
function state(w: World): StoryState {
  return (w.discipleStories ??= {
    chains: {
      HRB: { stage: 0, branches: {}, choices: [] },
      RHY: { stage: 0, branches: {}, choices: [] },
    },
    arts: {},
    lastLightTick: -10000,
  });
}
function log(w: World, text: string) {
  w.logs.push(
    `第${Math.max(1, Math.ceil(w.tick / C.stepsPerRound))}季 · ${text}`,
  );
  if (w.logs.length > C.logLimit) w.logs.splice(0, w.logs.length - C.logLimit);
}
const gone = (w: World, ids: string[]) =>
  ids.some((id) => {
    const d = byId(w, id);
    return !d || d.remainingSeasons <= 0;
  });
function originalEvents(w: World) {
  let events = w.events;
  if (typeof w.flags.deferredEvents === 'string') {
    try {
      events = [...events, ...JSON.parse(w.flags.deferredEvents)];
    } catch {
      /* save validator owns malformed input */
    }
  }
  return events;
}

/** Hard blocks only: death/absence, same-person breakthrough, 坐化, or personal follow-up. */
export function storyBlockReason(w: World, ids: string[]) {
  for (const id of ids) {
    const d = byId(w, id);
    if (!d) return `${id}:不在名册`;
    if (d.remainingSeasons <= 0) return `${id}:已离册或坐化`;
    if (d.state.awayUntil) return `${id}:离山`;
  }
  const followupId = w.cultivation?.followup?.discipleId;
  if (followupId && ids.includes(followupId)) return `${followupId}:季末亲选`;
  for (const e of originalEvents(w)) {
    const hit = ids.filter((id) => Object.values(e.roles).includes(id));
    if (!hit.length) continue;
    if (e.kind === '突破') return `${hit[0]}:突破`;
    if (e.definitionId === 'EV_B3' || String(e.hint).includes('坐化'))
      return `${hit[0]}:坐化`;
  }
  return undefined;
}

function conflicted(w: World, ids: string[]) {
  return !!storyBlockReason(w, ids);
}

export function storyPresentationBlocked(w: World) {
  return !!w.cultivation?.guestEvent || !!w.cultivation?.followup;
}

export function storyCardVisible(w: World) {
  return !!w.discipleStories?.pending && !storyPresentationBlocked(w);
}

export function lightSlotReady(w: World) {
  if (!unlocked(w) || w.discipleStories?.pending) return false;
  return (
    w.tick - (w.discipleStories?.lastLightTick ?? -10000) >= cfg.spacingSteps
  );
}
export function noteLightActivity(w: World) {
  if (unlocked(w)) state(w).lastLightTick = w.tick;
}

/** Only a real successful finish (or a still-pending legacy followup) is evidence. */
export function recordStoryCompletion(
  w: World,
  f: {
    discipleId: string;
    technique?: string;
    finishedTick: number;
    policy: string;
  },
) {
  if (
    !unlocked(w) ||
    !originalIds.has(f.discipleId) ||
    !f.technique ||
    !(f.technique in artIds) ||
    (f.policy !== '精修' && f.policy !== '温养') ||
    !Number.isSafeInteger(f.finishedTick) ||
    f.finishedTick <= cfg.unlockTick ||
    f.finishedTick > w.tick ||
    gone(w, [f.discipleId])
  )
    return;
  const s = state(w),
    key = `${f.discipleId}:${f.technique}`;
  if (s.arts[key]) return;
  s.arts[key] = {
    discipleId: f.discipleId,
    technique: f.technique as Art['technique'],
    finishedTick: f.finishedTick,
    policy: f.policy,
    status: 'waitingPersonal',
  };
}
export function adoptPendingStoryCompletion(w: World) {
  const f = w.cultivation?.followup;
  if (f && !f.resultText.includes('未能完成')) recordStoryCompletion(w, f);
}
export function personalStoryChoice(
  w: World,
  f: { discipleId: string; technique?: string; finishedTick: number },
) {
  if (!unlocked(w) || !f.technique) return;
  const a = w.discipleStories?.arts[`${f.discipleId}:${f.technique}`];
  if (a?.status === 'waitingPersonal' && a.finishedTick === f.finishedTick) {
    a.status = 'eligible';
    a.personalTick = w.tick;
  }
}
function closeUnavailable(w: World) {
  const s = state(w),
    text = '人已离山，这段小事暂留纪事。';
  let closed = false;
  for (const id of chains) {
    const chain = chainState(s, id);
    if (
      chain.stage < 3 &&
      !chain.closed &&
      gone(w, Object.values(rolesFor[id]))
    ) {
      chain.closed = true;
      closed = true;
      if (s.pending?.chain === id) {
        s.pending = undefined;
        noteLightActivity(w);
      }
    }
  }
  for (const [key, a] of Object.entries(s.arts)) {
    if (
      a.status !== 'done' &&
      a.status !== 'closed' &&
      gone(w, [a.discipleId])
    ) {
      a.status = 'closed';
      closed = true;
      if (s.pending?.artKey === key) {
        s.pending = undefined;
        noteLightActivity(w);
      }
    }
  }
  // Independent echoes reselect a surviving original disciple, never close
  // permanently just because their previously selected actor died.
  if (s.pending?.echoId && gone(w, Object.values(s.pending.roles))) {
    s.pending = undefined;
    noteLightActivity(w);
  }

  const recs = s.repercussions;
  if (recs) {
    for (const [id, roles] of [
      ['LST', Object.values(lstRoles)],
      ['REV', Object.values(revRoles)],
      ['WTN', Object.values(wtnRoles)],
      ['LOG', Object.values(logRoles)],
    ] as const) {
      const rec = recs[id];
      if (!recOpen(rec) || !gone(w, roles)) continue;
      rec!.status = 'closed';
      rec!.lastOutcome = text;
      closed = true;
      if (s.pending?.repercussionId === id) {
        s.pending = undefined;
        noteLightActivity(w);
      }
    }
  }
  if (closed) {
    s.lastOutcome = text;
    if (w.cultivation) w.cultivation.lastOutcome = undefined;
    log(w, text);
  }
}
const needsText = { energy: '精力', mood: '心境', drive: '道心' };
function instantiate(
  w: World,
  id: string,
  roles: Record<string, string>,
  branch?: string,
): Pending {
  const def = raw.find((d) => d.id === id)!;
  const b =
    branch && def.branches
      ? (
          def.branches as unknown as Record<
            string,
            { text: string; options?: typeof def.options }
          >
        )[branch]
      : undefined;
  const sub = (t: string) =>
    t.replace(/\{([A-Z])\}/g, (_, k) => byId(w, roles[k])?.name ?? '门人');
  const effects = cfg.effects as Record<
    string,
    Record<string, Partial<Record<'energy' | 'mood' | 'drive', number>>>
  >;
  return {
    id: `${id}:${roles.A}@${w.tick}`,
    definitionId: id,
    title: def.title,
    hint: sub(def.hint),
    text: sub(b?.text ?? def.text),
    createdTick: w.tick,
    roles,
    options: (b?.options ?? def.options).map((o) => {
      const delta = structuredClone(effects[o.effectKey] ?? {});
      const hint = Object.entries(delta)
        .flatMap(([role, ns]) =>
          Object.entries(ns).map(
            ([n, value]) =>
              `${byId(w, roles[role])?.name ?? ''}${needsText[n as keyof typeof needsText]}${value! >= 0 ? '+' : ''}${value}`,
          ),
        )
        .join('，');
      return {
        label: hint ? `${o.label}（${hint}）` : o.label,
        default: o.default,
        effects: delta,
        result: sub(o.result),
      };
    }),
  };
}
export function resolveDiscipleStory(
  w: World,
  id: string,
  optionIndex: number,
  ctx: StepContext = {},
) {
  if (!unlocked(w)) return false;
  closeUnavailable(w);
  const s = state(w),
    p = s.pending;
  if (
    !p ||
    p.id !== id ||
    !Number.isInteger(optionIndex) ||
    !p.options[optionIndex]
  )
    return false;
  // A newly arriving original chronicle or personal season choice always wins.
  if (conflicted(w, Object.values(p.roles))) return false;
  let rec: NonNullable<StoryState['repercussions']>[RepercussionId];
  if (p.repercussionId) {
    rec = s.repercussions?.[p.repercussionId];
    const step = p.definitionId.endsWith('_01')
      ? 1
      : p.definitionId.endsWith('_02')
        ? 2
        : 0;
    if (!rec || !step) return false;
    if (step === 1 && rec.status !== 'offered') return false;
    if (step === 2) {
      if (
        rec.status !== 'committed' ||
        rec.plan !== recPlan(p.repercussionId, rec)
      )
        return false;
    }
  }
  const o = p.options[optionIndex];
  for (const [role, ns] of Object.entries(o.effects)) {
    const d = byId(w, p.roles[role])!;
    for (const [n, value] of Object.entries(ns)) {
      const name = n as keyof typeof needsText;
      d.needs[name] = Math.max(0, Math.min(100, d.needs[name] + (value ?? 0)));
    }
  }
  if (p.chain) {
    const c = chainState(s, p.chain);
    c.stage++;
    c.lastResolved = w.tick;
    c.choices.push(optionIndex);
    const key = branchKeys[p.chain][c.stage - 1];
    c.branches[key] =
      branchValues[p.chain][c.stage - 1]?.[optionIndex] ?? String(optionIndex);
  }
  if (p.echoId)
    estate(s).echoes[p.echoId] = {
      choice: optionIndex,
      resolvedTick: w.tick,
      discipleId: p.roles.A,
    };

  if (p.artKey) {
    const a = s.arts[p.artKey];
    a.status = 'done';
    a.resolvedTick = w.tick;
    a.choice = optionIndex;
  }
  if (p.repercussionId && rec) {
    const step = p.definitionId.endsWith('_01') ? 1 : 2;
    rec.lastOutcome = o.result;
    if (step === 1) {
      rec.choice01 = optionIndex;
      rec.resolvedTick01 = w.tick;
      if (optionIndex === 0) rec.status = 'declined';
      else {
        rec.status = 'committed';
        rec.plan = recPlan(p.repercussionId, rec);
      }
    } else {
      rec.choice02 = optionIndex;
      rec.resolvedTick02 = w.tick;
      rec.status = 'done';
    }
  }
  s.pending = undefined;
  s.lastOutcome = o.result;
  if (w.cultivation) w.cultivation.lastOutcome = undefined;
  noteLightActivity(w);
  log(w, o.result);
  ctx.onHint?.(o.result);
  return true;
}
export function tickDiscipleStories(w: World, ctx: StepContext = {}) {
  if (!unlocked(w)) return;
  observeEstate(w, state(w));
  if (!ctx.offline) observeRepercussions(w, state(w));
  adoptPendingStoryCompletion(w);
  closeUnavailable(w);
  const s = state(w),
    p = s.pending;
  if (p) {
    // applyOffline owns the one permitted departure settlement. A card hidden
    // at departure must not be swallowed later when a guest times out offline.
    if (ctx.offline) {
      p.hiddenSteps = (p.hiddenSteps ?? 0) + 1;
      return;
    }
    if (storyPresentationBlocked(w)) {
      p.hiddenSteps = (p.hiddenSteps ?? 0) + 1;
      return;
    }
    const age = w.tick - p.createdTick - (p.hiddenSteps ?? 0);
    if (age >= C.scheduler.autoResolveSteps)
      resolveDiscipleStory(
        w,
        p.id,
        Math.max(
          0,
          p.options.findIndex((o) => o.default),
        ),
        ctx,
      );
    return;
  }
  if (ctx.offline || !lightSlotReady(w)) return;
  const candidates: {
    due: number;
    id: string;
    roles: Record<string, string>;
    chain?: Chain;
    artKey?: string;
    echoId?: string;
    branch?: string;
    repercussionId?: RepercussionId;
  }[] = [];
  for (const chain of chains) {
    const c = chainState(s, chain);
    if (c.closed || c.stage >= 3) continue;
    const stage = c.stage + 1;
    const due =
      c.lastResolved === undefined
        ? chain === 'HRB' || chain === 'RHY'
          ? cfg.firstTicks[chain]
          : cfg.estate.firstTicks[chain]
        : c.lastResolved +
          (chain === 'INK' || chain === 'THD'
            ? cfg.estate.chainSteps
            : cfg.chainSteps);
    const branchKey = branchKeys[chain][stage - 2];
    candidates.push({
      due,
      id: `EV_${chain}_0${stage}`,
      roles: rolesFor[chain],
      chain,
      branch: c.branches[branchKey],
    });
  }
  for (const [artKey, a] of Object.entries(s.arts))
    if (a.status === 'eligible' && a.personalTick !== undefined)
      candidates.push({
        due: a.personalTick + cfg.spacingSteps,
        id: artIds[a.technique],
        roles: { A: a.discipleId },
        artKey,
      });
  const e = estate(s);
  const actor = [...w.disciples]
    .filter((d) => originalIds.has(d.id) && !storyBlockReason(w, [d.id]))
    .sort((a, b) => a.id.localeCompare(b.id))[0];
  if (actor)
    for (const [echoId, buildingId] of Object.entries(echoBuildings)) {
      const built = e.buildingTicks[buildingId];
      if (
        e.echoes[echoId] ||
        built === undefined ||
        (w.buildings.find((b) => b.id === buildingId)?.level ?? 0) < 1
      )
        continue;
      candidates.push({
        due: Math.max(
          cfg.estate.firstTicks[echoId as keyof typeof echoBuildings],
          built + cfg.estate.buildingDelaySteps,
        ),
        id: echoId,
        roles: { A: actor.id },
        echoId,
      });
    }
  const recRoles = {
    LST: lstRoles,
    REV: revRoles,
    WTN: wtnRoles,
    LOG: logRoles,
  };
  for (const id of ['LST', 'REV', 'WTN', 'LOG'] as const) {
    const rec = s.repercussions?.[id];
    const roles = recRoles[id];
    if (rec?.status === 'offered')
      candidates.push({
        due: rec.dueTick,
        id: `EV_${id}_01`,
        roles,
        branch: recBranch(id, rec),
        repercussionId: id,
      });
    else if (
      rec?.status === 'committed' &&
      rec.resolvedTick01 !== undefined &&
      rec.plan === recPlan(id, rec)
    )
      candidates.push({
        due: rec.resolvedTick01 + cfg.repercussions.chainSteps,
        id: `EV_${id}_02`,
        roles,
        branch: rec.plan,
        repercussionId: id,
      });
  }
  candidates.sort(
    (a, b) =>
      a.due - b.due ||
      (a.id < b.id
        ? -1
        : a.id > b.id
          ? 1
          : (a.artKey ?? '').localeCompare(b.artKey ?? '')),
  );
  const due = candidates.filter((c) => c.due <= w.tick);
  const skipped = due.find((c) => conflicted(w, Object.values(c.roles)));
  const c = due.find((c) => !conflicted(w, Object.values(c.roles)));
  s.lastBlockReason = skipped
    ? storyBlockReason(w, Object.values(skipped.roles))
    : undefined;
  if (!c) return;
  s.pending = {
    ...instantiate(w, c.id, c.roles, c.branch),
    chain: c.chain,
    artKey: c.artKey,
    echoId: c.echoId,
    repercussionId: c.repercussionId,
  };
  if (c.artKey) s.arts[c.artKey].status = 'pending';
  noteLightActivity(w);
  log(w, s.pending.hint);
  ctx.onHint?.(s.pending.hint);
}
