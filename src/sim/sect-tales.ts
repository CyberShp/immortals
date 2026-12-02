import { z } from 'zod';
import { eventDefinitions } from './catalog';
import { CONFIG } from './config';
import type { Resources } from './data';
import type { World } from './world';
import { romanceStory } from './romance-story';
import { vengeanceStory } from './vengeance-story';

export type TaleId = 'romance' | 'vengeance';
type Price = Partial<Pick<Resources, 'stone' | 'herb' | 'pill'>>;
export type TaleChoice = {
  id: string;
  label: string;
  receipt: string;
  cost?: Price;
  effect?: (w: World) => void;
  consequence?: string;
  unavailable?: (w: World) => string | null;
} & (
  | { next: string; ending?: never; delay?: number }
  | { ending: string; next?: never; delay?: never }
);
export interface TaleDefinition {
  id: TaleId;
  title: string;
  premise: string;
  first: string;
  unlockHint: string;
  unlocked: (w: World) => boolean;
  cast?: { id: string; name: string }[];
  nodes: Record<string, { title: string; text: string; choices: TaleChoice[] }>;
}

const stories: Record<TaleId, TaleDefinition> = {
  romance: romanceStory,
  vengeance: vengeanceStory,
};
const decision = z.object({
  nodeId: z.string(),
  choiceId: z.string(),
  tick: z.number().int().nonnegative(),
});
type Decision = z.infer<typeof decision>;
const decisions = z.array(decision).min(1).max(32).optional();
export const sectTalesSchema = z
  .object({ romance: decisions, vengeance: decisions })
  .superRefine((state, ctx) => {
    for (const story of Object.values(stories)) {
      let expected: string | undefined = story.first;
      let earliest = 0;
      for (const [i, entry] of (state[story.id] ?? []).entries()) {
        const choice = story.nodes[entry.nodeId]?.choices?.find(
          (c) => c.id === entry.choiceId,
        );
        if (entry.nodeId !== expected || !choice || entry.tick < earliest) {
          ctx.addIssue({
            code: 'custom',
            path: [story.id, i],
            message: '长卷章节或日期与前文不符',
          });
          break;
        }
        expected = choice.next;
        earliest = entry.tick + (choice.delay ?? 0);
      }
    }
  });

export interface TaleTravel {
  discipleId: string;
  name: string;
  outside: boolean;
  stepsUntilReturnEligible: number | null;
  petitionId: string | null;
  petitionKind: 'departure' | 'return' | null;
}

export interface TaleView {
  id: TaleId;
  title: string;
  premise: string;
  status: 'locked' | 'ready' | 'waiting' | 'ended';
  hint: string;
  nodeId?: string;
  chapter?: string;
  text?: string;
  ending?: string;
  travel?: TaleTravel[];
  choices: {
    id: string;
    label: string;
    consequence: string;
    blocked: string | null;
  }[];
  history: { tick: number; chapter: string; label: string; receipt: string }[];
}

const units = { stone: '灵石', herb: '灵草', pill: '丹药' } as const;
function costs(choice: TaleChoice) {
  return (Object.keys(units) as (keyof Price)[]).flatMap((key) => {
    const amount = choice.cost?.[key];
    return amount ? [{ key, amount }] : [];
  });
}
function picked(story: TaleDefinition, entry: Decision) {
  return story.nodes[entry.nodeId].choices.find(
    (c) => c.id === entry.choiceId,
  )!;
}
const returnEvent = eventDefinitions.find((event) => event.id === 'EV_ADV_02')!;
function travelForDisciple(
  w: World,
  d: World['disciples'][number],
): TaleTravel | undefined {
  const petition = w.events.find(
    (e) =>
      e.roles.A === d.id &&
      (e.definitionId === 'EV_ADV_01' || e.definitionId === returnEvent.id),
  );
  const outside = d.state.awayUntil > 0;
  if (!outside && !petition) return;
  const petitionKind = !petition
    ? null
    : petition.definitionId === returnEvent.id
      ? 'return'
      : 'departure';
  let stepsUntilReturnEligible: number | null = null;
  if (outside) {
    // Meeting the time gates only makes a return eligible for the event queue.
    // The actor remains away until their own return petition is resolved.
    const earliestTick = Math.max(
      d.state.awayUntil,
      ((returnEvent.trigger.earliestRound ?? 1) - 1) * CONFIG.stepsPerRound + 1,
      Number(w.flags.lastEvent ?? -CONFIG.scheduler.interval) +
        CONFIG.scheduler.interval,
      Number(w.flags['cool:' + returnEvent.id + ':' + d.id] ?? -10000) +
        returnEvent.cooldown * CONFIG.stepsPerRound,
    );
    stepsUntilReturnEligible =
      petitionKind === 'return' ? 0 : Math.max(0, earliestTick - w.tick);
  }
  return {
    discipleId: d.id,
    name: d.name,
    outside,
    stepsUntilReturnEligible,
    petitionId: petition?.id ?? null,
    petitionKind,
  };
}

function taleView(w: World, story: TaleDefinition): TaleView {
  const entries = w.sectTales?.[story.id] ?? [];
  const last = entries.at(-1);
  const previous = last && picked(story, last);
  const view: TaleView = {
    id: story.id,
    title: story.title,
    premise: story.premise,
    status: 'locked',
    hint: story.unlockHint,
    choices: [],
    history: entries.map((e) => {
      const c = picked(story, e);
      return {
        tick: e.tick,
        chapter: story.nodes[e.nodeId].title,
        label: c.label,
        receipt: c.receipt,
      };
    }),
  };
  if (previous?.ending)
    return {
      ...view,
      status: 'ended',
      ending: previous.ending,
      hint: previous.receipt,
    };
  if (!last && !story.unlocked(w)) return view;
  const cast = (story.cast ?? []).map((actor) => ({
    actor,
    disciple: w.disciples.find(
      (d) => d.id === actor.id && d.name === actor.name,
    ),
  }));
  const missing = cast.find(
    ({ disciple }) => !disciple || disciple.remainingSeasons <= 0,
  );
  if (missing) {
    const hint = missing.actor.name + '已无法再赴此约。';
    return last
      ? {
          ...view,
          status: 'ended',
          ending: story.id === 'romance' ? '余音入卷' : '故人遗卷',
          hint: hint + '山门仍收着此前的记录。',
        }
      : { ...view, hint };
  }
  const travel = cast.flatMap(({ disciple }) => {
    const entry = disciple && travelForDisciple(w, disciple);
    return entry ? [entry] : [];
  });
  if (travel.length) view.travel = travel;
  const away = travel.filter((entry) => entry.outside);
  if (away.length)
    return {
      ...view,
      status: 'waiting',
      hint: '等' + away.map((entry) => entry.name).join('、') + '回山再叙。',
    };
  const remaining = (last?.tick ?? 0) + (previous?.delay ?? 0) - w.tick;
  if (last && remaining > 0)
    return {
      ...view,
      status: 'waiting',
      hint: '续章还需 ' + remaining + ' 步。',
    };
  const nodeId = previous?.next ?? story.first;
  const chapter = story.nodes[nodeId];
  return {
    ...view,
    status: 'ready',
    hint: last ? '续章已至，可亲自定夺。' : '卷首可读。',
    nodeId,
    chapter: chapter.title,
    text: chapter.text,
    choices: chapter.choices.map((c) => {
      const payment = costs(c);
      const shortage = payment
        .filter(({ key, amount }) => w.resources[key] < amount)
        .map(
          ({ key, amount }) =>
            units[key] + '还缺 ' + Math.ceil(amount - w.resources[key]),
        );
      return {
        id: c.id,
        label: c.label,
        consequence: [
          ...payment.map(
            ({ key, amount }) => '花费' + units[key] + ' ' + amount,
          ),
          c.consequence,
        ]
          .filter(Boolean)
          .join(' · '),
        blocked: shortage.length
          ? shortage.join('、')
          : (c.unavailable?.(w) ?? null),
      };
    }),
  };
}

export function getSectTales(w: World): TaleView[] {
  return Object.values(stories).map((story) => taleView(w, story));
}
export function talesForDisciple(w: World, discipleId: string): TaleView[] {
  const disciple = w.disciples.find((d) => d.id === discipleId);
  if (!disciple) return [];
  return Object.values(stories)
    .filter((story) =>
      story.cast?.some(
        (actor) => actor.id === disciple.id && actor.name === disciple.name,
      ),
    )
    .map((story) => taleView(w, story));
}

export function chooseSectTale(
  w: World,
  id: TaleId,
  nodeId: string,
  choiceId: string,
): string | null {
  const story = stories[id];
  if (!story) return '未找到这部长卷。';
  const view = taleView(w, story);
  if (view.status !== 'ready' || view.nodeId !== nodeId)
    return '这一章当前不可办理。';
  const option = view.choices.find((c) => c.id === choiceId);
  if (!option || option.blocked) return option?.blocked || '没有这个选择。';
  const choice = story.nodes[nodeId].choices.find((c) => c.id === choiceId)!;
  for (const { key, amount } of costs(choice)) w.resources[key] -= amount;
  choice.effect?.(w);
  const state = (w.sectTales ??= {});
  (state[id] ??= []).push({ nodeId, choiceId, tick: w.tick });
  return null;
}
