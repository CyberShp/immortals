import { z } from 'zod';
import { eventDefinitions } from './catalog';
import { CONFIG } from './config';
import { log } from './journal';
import type { World } from './world';

const duel = eventDefinitions.find((event) => event.id === 'EV_A2')!;
export const swordBookAftermathTitle = '先前那封战书有了下文';
const hostility = Number(
  duel.trigger.conditions.find((c) => c.op === 'relation')!.value,
);
export const swordBookWaitSteps =
  Number(duel.trigger.conditions.find((c) => c.op === 'completed')!.value) *
  CONFIG.stepsPerRound;

export const swordBookClosureSchema = z.object({
  firstId: z.string().min(1),
  secondId: z.string().min(1),
  firstName: z.string().min(1),
  secondName: z.string().min(1),
  settledTick: z.number().int().nonnegative(),
});

const receipt = (first: string, second: string) =>
  `${second}递出一页写了批注的剑谱，${first}接了过去。两人说定，先前的口角就此揭过。`;

export function swordBookChallengeIssued(w: {
  flags: Record<string, unknown>;
  events: { definitionId: string }[];
}) {
  return (
    ['first:EV_A2', 'done:EV_A2', 'done:EV_A3'].some(
      (key) => w.flags[key] !== undefined,
    ) ||
    w.events.some(
      (e) => e.definitionId === 'EV_A2' || e.definitionId === 'EV_A3',
    )
  );
}

export function getSwordBookClosure(w: World) {
  const saved = w.swordBookClosure;
  if (saved)
    return {
      ...saved,
      blocked: null,
      summary: receipt(saved.firstName, saved.secondName),
    };
  const firstChapter = w.flags['done:EV_A1'];
  if (typeof firstChapter !== 'number' || swordBookChallengeIssued(w))
    return null;
  const a = w.disciples.find((d) => d.id === w.flags['cast:A:A']);
  const b = w.disciples.find((d) => d.id === w.flags['cast:A:B']);
  if (!a || !b || a.id === b.id) return null;
  let blocked: string | null = null;
  if (!a.remainingSeasons || !b.remainingSeasons)
    blocked = '一位当事人已经离世，这桩旧事只能留在册中。';
  else if (a.state.awayUntil || b.state.awayUntil)
    blocked = '等两位当事人都回山，可再商量此事。';
  else if (w.tick - firstChapter < swordBookWaitSteps)
    blocked = `口角初歇，再过 ${swordBookWaitSteps - (w.tick - firstChapter)} 步可问两人的心意。`;
  else if (
    Math.min(a.relations[b.id]?.value ?? 0, b.relations[a.id]?.value ?? 0) <=
    hostility
  )
    blocked = '两人之间还有芥蒂，此时难以言和。';
  else if (
    w.events.some((e) =>
      Object.values(e.roles).some((id) => id === a.id || id === b.id),
    )
  )
    blocked = '当事人还有请示待办，办过以后再问。';
  return {
    firstId: a.id,
    secondId: b.id,
    firstName: a.name,
    secondName: b.name,
    settledTick: null,
    blocked,
    summary:
      blocked ??
      `${a.name}与${b.name}如今已无意下战书。掌门可以让这桩旧事到此为止。`,
  };
}

export function settleSwordBook(
  w: World,
  firstId: string,
  secondId: string,
): string | null {
  const view = getSwordBookClosure(w);
  if (
    !view ||
    view.settledTick !== null ||
    firstId !== view.firstId ||
    secondId !== view.secondId
  )
    return '此事已变化，请再看一眼山门近况。';
  if (view.blocked) return view.blocked;
  w.swordBookClosure = {
    firstId,
    secondId,
    firstName: view.firstName,
    secondName: view.secondName,
    settledTick: w.tick,
  };
  log(w, receipt(view.firstName, view.secondName));
  return null;
}
