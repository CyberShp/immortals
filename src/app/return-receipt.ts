import type { OfflineSummary } from '../sim/offline';
import type { World } from '../sim/world';

type SaveScope = { generation: string | null; revision: number };
const key = 'xianfu.read-return';
function scoped(key: string, scope?: SaveScope) {
  const branch = scope?.generation ? key + '.' + scope.generation : key;
  return scope?.revision ? branch + '.' + scope.revision : branch;
}
// A reload can interrupt the normal save. Its synchronous receipt belongs
// only to the exact revision in which the player saw and acknowledged it.
function signature(seed: number, report: OfflineSummary) {
  return JSON.stringify([seed, report.returnedAt ?? report]);
}

export function unreadReturn(
  seed: number,
  report?: OfflineSummary,
  scope?: SaveScope,
) {
  if (!report) return null;
  try {
    if (localStorage.getItem(scoped(key, scope)) === signature(seed, report))
      return null;
  } catch {
    // Private storage may still allow IndexedDB while localStorage is unavailable.
  }
  return report;
}

export function markReturnRead(
  seed: number,
  report: OfflineSummary | null,
  scope?: SaveScope,
) {
  try {
    if (report)
      localStorage.setItem(scoped(key, scope), signature(seed, report));
    else localStorage.removeItem(scoped(key, scope));
  } catch {
    // The normal save still records the acknowledgement.
  }
}

const storyKey = 'xianfu.read-story-report';
function storySignature(world: World) {
  return JSON.stringify([
    world.rng.seed,
    world.flags['done:EV_SEC_02'] ?? null,
  ]);
}

export function restoreStoryRead(world: World, scope?: SaveScope) {
  if (!world.flags.storyReport || world.flags.reportRead) return;
  try {
    if (localStorage.getItem(scoped(storyKey, scope)) === storySignature(world))
      world.flags.reportRead = true;
  } catch {
    // The regular save also carries this flag.
  }
}

export function rememberShownStory(world: World | null, scope?: SaveScope) {
  try {
    if (world)
      localStorage.setItem(scoped(storyKey, scope), storySignature(world));
    else localStorage.removeItem(scoped(storyKey, scope));
  } catch {
    // Explicit imports and the normal save still work without localStorage.
  }
}
