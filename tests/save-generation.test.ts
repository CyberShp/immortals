import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BACKUP,
  MAIN,
  IndexedStorage,
  MemoryStorage,
  SaveManager,
  StaleSaveSessionError,
  snapshot,
} from '../src/save';
import { advance, createWorld, setPillPolicy } from '../src/sim/world';
import { loadData } from '../src/sim/data';

const sample = (seen: number) => snapshot(createWorld(42, loadData()), seen);
const stores = [
  [
    '内存',
    () => {
      const shared = new MemoryStorage();
      return () => shared;
    },
  ],
  ['IndexedDB', () => () => new IndexedStorage()],
] as const;

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
});

describe.each(stores)('%s 存档世代', (_name, makeStore) => {
  it('旧档读取和普通保存原样兼容；同种子导入隔离两页面、主档和备份', async () => {
    const connect = makeStore();
    const active = new SaveManager(connect()),
      stale = new SaveManager(connect());
    const initial = sample(1),
      incoming = sample(2),
      later = sample(3);
    await active.storage.write([[MAIN, initial]]);
    expect((await active.load()).save).toEqual(initial);
    await stale.load();
    expect(active.generation).toBeNull();
    expect(stale.generation).toBeNull();

    await active.import(JSON.stringify(incoming), initial);
    const first = active.generation;
    expect(first).toEqual(expect.any(String));
    await expect(stale.write(later)).rejects.toBeInstanceOf(
      StaleSaveSessionError,
    );
    await expect(
      stale.import(JSON.stringify(incoming), initial),
    ).rejects.toBeInstanceOf(StaleSaveSessionError);
    expect(await stale.storage.read(MAIN)).toEqual(incoming);
    expect(await stale.storage.read(BACKUP)).toEqual(initial);

    const fresh = new SaveManager(connect());
    expect((await fresh.load()).save).toEqual(incoming);
    expect(fresh.generation).toBe(first);
    // Importing exactly the same file is also a new branch.
    await active.import(JSON.stringify(incoming), incoming);
    expect(active.generation).not.toBe(first);
    await expect(fresh.write(initial)).rejects.toBeInstanceOf(
      StaleSaveSessionError,
    );
    await active.write(later);
    expect(await fresh.storage.read(MAIN)).toEqual(later);
    expect(await fresh.storage.read(BACKUP)).toEqual(incoming);
  });

  it('导入过程中同一页尚未切换的旧世界保存，不会认领新世代', async () => {
    const manager = new SaveManager(makeStore()());
    const old = sample(10),
      incoming = sample(20);
    await manager.write(old);
    const first = manager.import(JSON.stringify(incoming), old);
    const late = manager.write(old);
    await expect(Promise.allSettled([first, late])).resolves.toMatchObject([
      { status: 'fulfilled' },
      { status: 'rejected', reason: expect.any(StaleSaveSessionError) },
    ]);
    expect(await manager.storage.read(MAIN)).toEqual(incoming);
    expect(await manager.storage.read(BACKUP)).toEqual(old);
    await manager.write(sample(21));
    expect(await manager.storage.read(BACKUP)).toEqual(old);
  });

  it('两连接同时声明导入，其中一个原子提交；被拒之页不能覆盖备份', async () => {
    const connect = makeStore(),
      a = new SaveManager(connect()),
      b = new SaveManager(connect());
    const old = sample(10),
      first = sample(20),
      second = sample(30);
    await a.write(old);
    await Promise.all([a.load(), b.load()]);
    const results = await Promise.allSettled([
      a.import(JSON.stringify(first), old),
      b.import(JSON.stringify(second), old),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toMatchObject([
      { reason: expect.any(StaleSaveSessionError) },
    ]);
    const aWon = results[0].status === 'fulfilled',
      winner = aWon ? a : b,
      loser = aWon ? b : a;
    const fresh = new SaveManager(connect());
    expect((await fresh.load()).save).toEqual(aWon ? first : second);
    expect(fresh.generation).toBe(winner.generation);
    expect(loser.generation).toBeNull();
    expect(await fresh.storage.read(BACKUP)).toEqual(old);
  });

  it('两页同档：首次只更新时间不夺权，同步保存后过期写与过期导入全部拒绝', async () => {
    const connect = makeStore(),
      first = new SaveManager(connect()),
      other = new SaveManager(connect());
    const initial = sample(100),
      protectedBackup = sample(50);
    await first.storage.write([
      [MAIN, initial],
      [BACKUP, protectedBackup],
    ]);
    await Promise.all([first.load(), other.load()]);
    expect(first.revision).toBe(0);
    expect(other.revision).toBe(0);
    const opened = { ...initial, lastSeen: 105 };
    await other.write(opened);
    expect(other.revision).toBe(0);
    expect(await first.storage.read(BACKUP)).toEqual(protectedBackup);
    const decided = sample(107);
    setPillPolicy(decided.world, 'elder');
    await first.write(decided);
    expect(first.revision).toBe(1);
    expect(await first.storage.read(BACKUP)).toEqual(opened);
    const stale = sample(109);
    setPillPolicy(stale.world, 'foundation');
    await expect(other.write(stale)).rejects.toBeInstanceOf(
      StaleSaveSessionError,
    );
    await expect(
      other.write({ ...initial, lastSeen: 111 }),
    ).rejects.toBeInstanceOf(StaleSaveSessionError);
    // An explicit import never adopts a revision, even if its incoming file is identical to the committed world.
    await expect(
      other.import(JSON.stringify(decided), stale),
    ).rejects.toBeInstanceOf(StaleSaveSessionError);
    expect(other.revision).toBe(0);
    expect(await first.storage.read(MAIN)).toEqual(decided);
    expect(await first.storage.read(BACKUP)).toEqual(opened);
    const third = new SaveManager(connect());
    await third.load();
    await third.write({ ...decided, lastSeen: 112 });
    expect(third.revision).toBe(1);
    expect(await third.storage.read(BACKUP)).toEqual(opened);
  });

  it('不同页独立得出相同玩法结果，吸收已提交修订、保留较新时间和原备份', async () => {
    const connect = makeStore(),
      a = new SaveManager(connect()),
      b = new SaveManager(connect());
    const initial = sample(10),
      current = sample(19);
    await a.storage.write([[MAIN, initial]]);
    await Promise.all([a.load(), b.load()]);
    advance(current.world, 3);
    await a.write(current);
    const equivalent = { ...structuredClone(current), lastSeen: 16 };
    equivalent.world.flags = Object.fromEntries(
      Object.entries(current.world.flags).reverse(),
    );
    await b.write(equivalent);
    expect(b.revision).toBe(a.revision);
    expect(a.revision).toBe(1);
    expect(await b.storage.read(MAIN)).toEqual(current);
    expect(await b.storage.read(BACKUP)).toEqual(initial);
    const next = structuredClone(current);
    setPillPolicy(next.world, 'foundation');
    next.lastSeen = 20;
    await b.write(next);
    expect(b.revision).toBe(2);
    expect(await b.storage.read(BACKUP)).toEqual(current);
    const strict = structuredClone(next);
    strict.world.flags.storyReport = true;
    await expect(a.write(strict)).rejects.toBeInstanceOf(StaleSaveSessionError);
  });

  it('存档的未读纪事与故事已读都属于真实内容；同一页相邻保存按序提交', async () => {
    const store = makeStore()(),
      a = new SaveManager(store);
    const initial = sample(2);
    await a.storage.write([[MAIN, initial]]);
    await a.load();
    const report = {
      elapsedMs: 20000,
      effectiveMs: 20000,
      rounds: 0,
      clamped: 'none' as const,
      resources: { stone: 0, herb: 0, pill: 0, reputation: 0 },
      breakthroughs: [],
      relations: [],
      warehouseFull: false,
      hints: [],
      clockRollback: false,
    };
    const unread = { ...sample(3), offlineReport: report },
      read = sample(4),
      story = sample(5);
    story.world.flags.reportRead = true;
    await Promise.all([a.write(unread), a.write(read), a.write(story)]);
    expect(a.revision).toBe(3);
    expect(await store.read(MAIN)).toEqual(story);
    expect(await store.read(BACKUP)).toEqual(read);
    const same = { ...story, lastSeen: 6 };
    await a.write(same);
    expect(a.revision).toBe(3);
    expect(await store.read(BACKUP)).toEqual(read);
    const b = new SaveManager(store);
    await b.load();
    await a.import(JSON.stringify(same), same);
    expect(a.revision).toBe(0);
    await expect(b.write(same)).rejects.toBeInstanceOf(StaleSaveSessionError);
  });

  it('同世代两个连接同时提交不同的门中决定，只有一个可以替换主备', async () => {
    const connect = makeStore(),
      a = new SaveManager(connect()),
      b = new SaveManager(connect());
    const old = sample(8),
      decisionA = sample(9),
      decisionB = sample(9);
    await a.storage.write([[MAIN, old]]);
    await Promise.all([a.load(), b.load()]);
    setPillPolicy(decisionA.world, 'elder');
    setPillPolicy(decisionB.world, 'foundation');
    const results = await Promise.allSettled([
      a.write(decisionA),
      b.write(decisionB),
    ]);
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((x) => x.status === 'rejected')).toMatchObject([
      { reason: expect.any(StaleSaveSessionError) },
    ]);
    expect(await a.storage.read(MAIN)).toEqual(
      results[0].status === 'fulfilled' ? decisionA : decisionB,
    );
    expect(await a.storage.read(BACKUP)).toEqual(old);
  });
  it('恢复备份同时修复主档和换世代，旧页面不能用损坏分支覆盖备份', async () => {
    const connect = makeStore(),
      a = new SaveManager(connect());
    const good = sample(30),
      damagedBranch = sample(40);
    await a.import(JSON.stringify(damagedBranch), good);
    const branch = a.generation;
    await a.storage.write([[MAIN, { broken: true }]]);
    const fresh = new SaveManager(connect());
    expect(await fresh.load()).toEqual({ save: good, recovered: true });
    expect(fresh.generation).not.toBe(branch);
    await expect(a.write(damagedBranch)).rejects.toBeInstanceOf(
      StaleSaveSessionError,
    );
    expect(await fresh.storage.read(MAIN)).toEqual(good);
    expect(await fresh.storage.read(BACKUP)).toEqual(good);
    const reopened = new SaveManager(connect());
    expect(await reopened.load()).toEqual({ save: good, recovered: false });
    expect(reopened.generation).toBe(fresh.generation);
  });
});

it('写到世代时出错中止整个 IndexedDB 事务；普通保存及重试继续可用', async () => {
  const db = new IndexedStorage(),
    manager = new SaveManager(db);
  const old = sample(1),
    incoming = sample(2),
    existingBackup = sample(0);
  await db.write([
    [MAIN, old],
    [BACKUP, existingBackup],
  ]);
  const put = IDBObjectStore.prototype.put;
  const fault = vi
    .spyOn(IDBObjectStore.prototype, 'put')
    .mockImplementation(function (
      this: IDBObjectStore,
      value: unknown,
      key?: IDBValidKey,
    ) {
      if (key === 'generation') throw new Error('写入故障');
      return put.call(this, value, key);
    });
  try {
    await expect(manager.import(JSON.stringify(incoming), old)).rejects.toThrow(
      '写入故障',
    );
    expect(manager.generation).toBeNull();
    expect(await db.read(MAIN)).toEqual(old);
    expect(await db.read(BACKUP)).toEqual(existingBackup);
    expect(await db.read('generation')).toBeUndefined();
  } finally {
    fault.mockRestore();
  }
  await manager.write(old);
  await manager.import(JSON.stringify(incoming), old);
  expect(manager.generation).toEqual(expect.any(String));
  expect(await db.read(MAIN)).toEqual(incoming);
});
