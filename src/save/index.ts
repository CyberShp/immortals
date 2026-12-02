import { lifeLines } from '../display/lifeline';
import { z } from 'zod';
import { createStore, get, setMany } from 'idb-keyval';
import { parseJson, validate } from '../sim/data';
import { offlineSummarySchema, type OfflineSummary } from '../sim/offline';
import { settleCliffFacilities, worldSchema, type World } from '../sim/world';
export const VERSION = 3;
export const saveSchema = z.object({
  version: z.literal(VERSION),
  lastSeen: z.number().nonnegative(),
  world: worldSchema,
  offlineReport: offlineSummarySchema.optional(),
  lifeLines: z.record(z.string(), z.string().min(1).max(16)).optional(),
});
export type Save = z.infer<typeof saveSchema>;
export const migrations: Record<
  number,
  (value: Record<string, unknown>) => unknown
> = {
  1: (value) => ({ ...value, version: 2, lastSeen: value.lastSeen ?? 0 }),
  2: (value) => ({ ...value, version: 3 }),
};
export function migrate(value: unknown): Save {
  if (!value || typeof value !== 'object') throw new Error('存档：必须是对象');
  let raw = value as Record<string, unknown>;
  if (raw.version === 1) raw = migrations[1](raw) as Record<string, unknown>;
  if (raw.version === 2) raw = migrations[2](raw) as Record<string, unknown>;
  const save = validate(saveSchema, raw, '存档');
  const hall = save.world.buildings.find((b) => b.id === 'B_HALL');
  const credit = save.world.flags.hallDiscount;
  const unusedCredit =
    (value as { version?: number }).version !== VERSION &&
    typeof credit === 'number' &&
    credit > 0 &&
    (hall?.level ?? 0) < 2 &&
    (hall?.targetLevel ?? 0) < 2;
  settleCliffFacilities(save.world);
  if (unusedCredit)
    save.world.resources.stone = Math.min(
      save.world.capacity.stone * 2,
      save.world.resources.stone + credit,
    );
  delete save.world.flags.hallDiscount;
  save.lifeLines = lifeLines(save.world, save.lifeLines);
  return save;
}
type Entry = [string, unknown];
type StorageUpdate<T> = (values: unknown[]) => { result: T; entries?: Entry[] };
export interface Storage {
  read(key: string): Promise<unknown>;
  write(entries: Entry[]): Promise<void>;
  update<T>(keys: [string, ...string[]], change: StorageUpdate<T>): Promise<T>;
}
export class IndexedStorage implements Storage {
  private store = createStore('xianfu', 'saves');
  read(key: string) {
    return get(key, this.store);
  }
  write(entries: Entry[]) {
    return setMany(entries, this.store);
  }
  update<T>(keys: [string, ...string[]], change: StorageUpdate<T>): Promise<T> {
    return this.store(
      'readwrite',
      (store) =>
        new Promise<T>((resolve, reject) => {
          const tx = store.transaction;
          let result: T;
          tx.oncomplete = () => resolve(result);
          tx.onabort = () => reject(tx.error ?? new Error('存档事务已中止。'));
          // IndexedDB executes requests in order. Make the comparison and queue
          // all writes inside the final request callback, while the lock is held.
          const reads = keys.map((key) => store.get(key));
          reads[reads.length - 1].onsuccess = () => {
            try {
              const update = change(reads.map((request) => request.result));
              result = update.result;
              for (const [key, value] of update.entries ?? [])
                store.put(value, key);
            } catch (error) {
              tx.abort();
              reject(error);
            }
          };
        }),
    );
  }
}
export class MemoryStorage implements Storage {
  values = new Map<string, unknown>();
  private pending: Promise<unknown> = Promise.resolve();
  async read(key: string) {
    return structuredClone(this.values.get(key));
  }
  async write(entries: Entry[]) {
    for (const [key, value] of structuredClone(entries))
      this.values.set(key, value);
  }
  update<T>(keys: [string, ...string[]], change: StorageUpdate<T>): Promise<T> {
    const operation = this.pending
      .catch(() => {})
      .then(async () => {
        const update = change(
          keys.map((key) => structuredClone(this.values.get(key))),
        );
        if (update.entries?.length) await this.write(update.entries);
        return update.result;
      });
    this.pending = operation;
    return operation;
  }
}
export const MAIN = 'main',
  BACKUP = 'backup';
const GENERATION = 'generation';
const REVISION = 'revision';
function newGeneration() {
  return crypto.getRandomValues(new Uint32Array(4)).join('-');
}
function storedGeneration(value: unknown) {
  return typeof value === 'string' ? value : null;
}
function storedRevision(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : 0;
}

// Save records contain JSON data. Record insertion order and optional keys
// that are undefined do not distinguish two public saved worlds.
function sameJson(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object')
    return false;
  if (Array.isArray(left)) {
    return (
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((value, i) => sameJson(value, right[i]))
    );
  }
  if (Array.isArray(right)) return false;
  const a = left as Record<string, unknown>,
    b = right as Record<string, unknown>;
  const keys = Object.keys(a).filter((key) => a[key] !== undefined);
  return (
    keys.length ===
      Object.keys(b).filter((key) => b[key] !== undefined).length &&
    keys.every((key) => Object.hasOwn(b, key) && sameJson(a[key], b[key]))
  );
}
function sameContent(main: unknown, next: Save): main is Save {
  const old = main as Partial<Save> | null;
  // Most meaningful writes advance the tick. Only compare an entire world
  // when a clock-only update or two equal same-step snapshots are possible.
  return (
    old?.version === next.version &&
    Number.isFinite(old.lastSeen) &&
    old.world?.tick === next.world.tick &&
    old.world.rng?.state === next.world.rng.state &&
    sameJson(old.offlineReport, next.offlineReport) &&
    sameJson(old.world, next.world) &&
    sameJson(old.lifeLines, next.lifeLines)
  );
}
export class StaleSaveSessionError extends Error {
  constructor() {
    super('山门存档已有更新，请重新载入当前山门。');
    this.name = 'StaleSaveSessionError';
  }
}
export function snapshot(
  world: World,
  lastSeen: number,
  unreadReturn?: OfflineSummary | null,
): Save {
  return validate(
    saveSchema,
    {
      version: VERSION,
      world: structuredClone(world),
      lastSeen,
      ...(unreadReturn ? { offlineReport: unreadReturn } : {}),
      lifeLines: { ...lifeLines(world) },
    },
    '存档',
  );
}
export class SaveManager {
  private pending: Promise<unknown> = Promise.resolve();
  private currentGeneration: string | null = null;
  private currentRevision = 0;
  get revision() {
    return this.currentRevision;
  }
  get generation() {
    return this.currentGeneration;
  }
  constructor(readonly storage: Storage) {}

  private enqueue<T>(run: () => Promise<T>): Promise<T> {
    const operation = this.pending.catch(() => {}).then(run);
    this.pending = operation;
    return operation;
  }

  load(): Promise<{ save: Save | null; recovered: boolean }> {
    return this.enqueue(async () => {
      type Loaded = {
        save: Save | null;
        recovered: boolean;
        generation: string | null;
        revision: number;
      };
      const loaded = await this.storage.update<Loaded>(
        [GENERATION, REVISION, MAIN, BACKUP],
        ([tag, version, main, backup]) => {
          const revision = storedRevision(version);
          const generation = storedGeneration(tag);
          if (main === undefined && backup === undefined)
            return {
              result: { save: null, recovered: false, generation, revision },
            };
          let save: Save;
          try {
            save = migrate(main);
          } catch {
            if (backup === undefined)
              throw new Error(
                '主存档损坏，且没有可用备份。请导入已导出的存档。',
              );
            save = migrate(backup);
            const restored = newGeneration();
            // Repair the active slot and invalidate any session still holding the
            // damaged branch. Leave the last good backup untouched.
            return {
              result: {
                save,
                recovered: true,
                generation: restored,
                revision: 0,
              },
              entries: [
                [MAIN, save],
                [GENERATION, restored],
                [REVISION, 0],
              ],
            };
          }
          const needsUpgrade =
            (main as Save).version !== VERSION || !(main as Save).lifeLines;
          return {
            result: { save, recovered: false, generation, revision },
            entries: needsUpgrade ? [[MAIN, save]] : [],
          };
        },
      );
      this.currentGeneration = loaded.generation;
      this.currentRevision = loaded.revision;
      return { save: loaded.save, recovered: loaded.recovered };
    });
  }

  write(save: Save, backupOverride?: Save): Promise<void> {
    return this.commit(migrate(structuredClone(save)), backupOverride);
  }
  private commit(
    save: Save,
    backupOverride?: Save,
    replacement?: string,
  ): Promise<void> {
    // Bind the snapshot at submission. An old-world save queued while an
    // import is in flight must not acquire the newly imported branch's tag.
    const expected = this.currentGeneration;
    const backup = backupOverride && structuredClone(backupOverride);
    return this.enqueue(async () => {
      this.currentRevision = await this.storage.update<number>(
        [GENERATION, REVISION, MAIN, BACKUP],
        ([tag, version, main, previousBackup]) => {
          if (storedGeneration(tag) !== expected)
            throw new StaleSaveSessionError();
          const revision = storedRevision(version);
          if (!replacement && sameContent(main, save)) {
            const entries: Entry[] = [];
            if (save.lastSeen > main.lastSeen) {
              // The first heartbeat can establish a fallback without rotating
              // an existing backup or advancing this world's content revision.
              if (previousBackup === undefined) entries.push([BACKUP, main]);
              entries.push([MAIN, save]);
            }
            return { result: revision, entries };
          }
          // Same-manager writes are already serialized: successful earlier
          // writes in this queue have advanced our revision. Other tabs cannot.
          if (this.currentRevision !== revision)
            throw new StaleSaveSessionError();
          const old = backup ?? main;
          const entries: Entry[] = [];
          if (old !== undefined) {
            try {
              entries.push([BACKUP, migrate(old)]);
            } catch {
              /* 损坏的主档不得覆盖健康备份。 */
            }
          }
          entries.push([MAIN, save]);
          if (replacement) entries.push([GENERATION, replacement]);
          const nextRevision = replacement ? 0 : revision + 1;
          entries.push([REVISION, nextRevision]);
          return { result: nextRevision, entries };
        },
      );
      if (replacement) this.currentGeneration = replacement;
    });
  }
  async import(text: string, current: Save): Promise<Save> {
    const candidate = migrate(parseJson(text, '导入存档'));
    await this.commit(candidate, current, newGeneration());
    return candidate;
  }
}
export async function encodeText(save: Save): Promise<string> {
  if (typeof CompressionStream === 'undefined')
    throw new Error('此浏览器不支持压缩，请下载 JSON 存档');
  const stream = new Blob([JSON.stringify(save)])
    .stream()
    .pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return 'XF2:' + btoa(binary);
}
export async function decodeText(text: string): Promise<string> {
  const input = text.trim();
  if (!input.startsWith('XF2:')) return input;
  try {
    const bytes = Uint8Array.from(atob(input.slice(4)), (c) => c.charCodeAt(0));
    return await new Response(
      new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).text();
  } catch {
    throw new Error('导入存档：压缩文本损坏或浏览器不支持解压');
  }
}
