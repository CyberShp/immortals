import type { World } from '../sim/world';
import type { Disciple } from '../sim/data';
export function activityReason(d: Disciple) {
  const reason =
    d.needs.energy < 30
      ? '精力不足，先养足精神'
      : d.policy === '勤工'
        ? '按勤工方针安排'
        : d.policy === '专修'
          ? '按专修方针安排'
          : '按当前需要安排';
  return `${d.state.location} · ${d.state.behavior}；${reason}`;
}
export function resourceChanges(
  before: Record<string, number>,
  after: Record<string, number>,
) {
  const names: Record<string, string> = {
    stone: '灵石',
    herb: '灵草',
    pill: '丹药',
    reputation: '声望',
  };
  return Object.keys(names)
    .filter((k) => after[k] !== before[k])
    .map(
      (k) =>
        `${names[k]} ${after[k] - before[k] > 0 ? '+' : ''}${Number((after[k] - before[k]).toFixed(2))}`,
    );
}

/** Attribute only unambiguous net receipts; otherwise the shared settlement stays authoritative. */
export function observeWork(before: World, after: World) {
  const result: {
    actorId: string;
    location: string;
    delta: World['resources'];
  }[] = [];
  if (
    after.tick !== before.tick + 1 ||
    after.tick % 30 === 0 ||
    JSON.stringify(before.logs) !== JSON.stringify(after.logs) ||
    JSON.stringify(before.events) !== JSON.stringify(after.events)
  )
    return result;
  const workers = after.disciples.filter((d) => d.state.behavior === '做工');
  for (const [location, key] of [
    ['药圃', 'herb'],
    ['炼丹房', 'pill'],
  ] as const) {
    const candidates = workers.filter((d) => d.state.location === location);
    if (
      candidates.length !== 1 ||
      (key === 'herb' && workers.some((d) => d.state.location === '炼丹房'))
    )
      continue;
    const d = candidates[0],
      previous = before.disciples.find((p) => p.id === d.id);
    if (
      key === 'herb' &&
      Number(d.flags.gardenWork ?? 0) <= Number(previous?.flags.gardenWork ?? 0)
    )
      continue;
    const amount = after.resources[key] - before.resources[key];
    if (amount > 0)
      result.push({
        actorId: d.id,
        location,
        delta: { stone: 0, herb: 0, pill: 0, reputation: 0, [key]: amount },
      });
  }
  return result;
}
