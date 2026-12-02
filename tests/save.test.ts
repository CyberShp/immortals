import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import {
  BACKUP,
  MAIN,
  IndexedStorage,
  MemoryStorage,
  SaveManager,
  snapshot,
  migrate,
  encodeText,
  decodeText,
} from '../src/save';
import { createWorld, advance } from '../src/sim/world';
import { loadData } from '../src/sim/data';
const sample = () => snapshot(createWorld(42, loadData()), 123456);
describe('存档与迁移', () => {
  it.each([
    ['内存', () => new MemoryStorage()],
    ['IndexedDB', () => new IndexedStorage()],
  ] as const)('%s 往返与写前备份', async (_name, create) => {
    const storage = create();
    const manager = new SaveManager(storage);
    const a = sample();
    await manager.write(a);
    const b = sample();
    advance(b.world, 30);
    await manager.write(b);
    expect((await manager.load()).save).toEqual(b);
    expect(await storage.read(BACKUP)).toEqual(a);
  });
  it('坏 JSON、坏字段、未来版本导入不覆盖', async () => {
    const store = new MemoryStorage(),
      manager = new SaveManager(store),
      a = sample();
    await manager.write(a);
    for (const text of [
      '{坏数据}',
      JSON.stringify({ ...a, version: 999 }),
      JSON.stringify({ ...a, world: {} }),
    ]) {
      await expect(manager.import(text, a)).rejects.toThrow();
      expect(await store.read(MAIN)).toEqual(a);
      expect(await store.read(BACKUP)).toBeUndefined();
    }
  });
  it('导入前备份当前内存进度而非旧磁盘进度', async () => {
    const store = new MemoryStorage(),
      manager = new SaveManager(store),
      current = sample(),
      incoming = sample();
    advance(current.world, 5);
    await manager.write(incoming);
    await manager.import(JSON.stringify(incoming), current);
    expect(await store.read(BACKUP)).toEqual(current);
  });
  it('版本一迁移到当前版，不篡改模拟状态', () => {
    const a = sample();
    expect(migrate({ ...a, version: 1 })).toEqual(a);
    const old = { version: 1, world: a.world };
    expect(migrate(old).lastSeen).toBe(0);
  });
  it('gzip 文本往返', async () => {
    const a = sample();
    expect(JSON.parse(await decodeText(await encodeText(a)))).toEqual(a);
    await expect(decodeText('XF2:坏文本')).rejects.toThrow('压缩文本');
  });
  it('主档损坏恢复备份，健康备份不会被损坏主档覆盖', async () => {
    const store = new MemoryStorage(),
      manager = new SaveManager(store),
      a = sample();
    await store.write([
      [MAIN, { broken: true }],
      [BACKUP, a],
    ]);
    expect(await manager.load()).toEqual({ save: a, recovered: true });
    await manager.write(a);
    expect(await store.read(BACKUP)).toEqual(a);
  });
  it('并发写入保持先后与上一份备份', async () => {
    const store = new MemoryStorage(),
      manager = new SaveManager(store),
      a = sample(),
      b = sample();
    b.lastSeen++;
    await Promise.all([manager.write(a), manager.write(b)]);
    expect(await store.read(MAIN)).toEqual(b);
    expect(await store.read(BACKUP)).toEqual(a);
  });
});

it('导入后离线结算写回仍保留导入前进度', async () => {
  const storage = new MemoryStorage(),
    manager = new SaveManager(storage);
  const before = sample(),
    incoming = sample();
  advance(before.world, 7);
  await manager.import(JSON.stringify(incoming), before);
  advance(incoming.world, 30);
  await manager.write(incoming, before);
  expect(await storage.read(BACKUP)).toEqual(before);
  expect(await storage.read(MAIN)).toEqual(incoming);
});

it('旧档入山时结清已付工程，保留资源、门人和旧坐标，重复读档不重复发放', async () => {
  const store = new MemoryStorage();
  const manager = new SaveManager(store);
  const saved = sample();
  saved.world.tick = 151;
  const hall = saved.world.buildings.find((b) => b.id === 'B_HALL')!;
  Object.assign(hall, {
    level: 1,
    targetLevel: 2,
    progress: 5.5,
    x: 818,
    y: 27,
  });
  const dorm = saved.world.buildings.find((b) => b.id === 'B_DORM')!;
  Object.assign(dorm, { level: 2, builtTick: 23 });
  saved.world.buildings = [hall, dorm];
  saved.world.flags.hallDiscount = 30;
  const worker = saved.world.disciples[0];
  Object.assign(worker.state, {
    behavior: '做工',
    location: '工地:B_HALL',
    stepsLeft: 4,
  });
  const old = { ...saved, version: 2 };
  const original = structuredClone(old);
  await store.write([
    [MAIN, old],
    [BACKUP, sample()],
  ]);
  const beforeBackup = await store.read(BACKUP);
  const first = (await manager.load()).save!;
  expect(first.version).toBe(3);
  expect(first.world.resources).toEqual(old.world.resources);
  expect(first.world.rng).toEqual(old.world.rng);
  expect(first.world.flags['built:B_HALL:2']).toBe(151);
  expect(first.world.buildings[0]).toMatchObject({
    level: 2,
    targetLevel: 0,
    progress: 0,
    builtTick: 151,
    x: 818,
    y: 27,
  });
  expect(first.world.buildings[1].builtTick).toBe(23);
  expect(first.world.buildings.map((b) => b.level)).toEqual([2, 2, 1, 1, 1]);
  expect(first.world.disciples[0].state).toMatchObject({
    behavior: '休息',
    location: '居舍',
    stepsLeft: 0,
  });
  expect(first.world.disciples.slice(1)).toEqual(old.world.disciples.slice(1));
  expect(await store.read(MAIN)).toEqual(first);
  expect(await store.read(BACKUP)).toEqual(beforeBackup);
  expect((await manager.load()).save).toEqual(first);
  expect(await manager.import(JSON.stringify(old), first)).toEqual(first);
  expect(await store.read(BACKUP)).toEqual(first);
  expect(old).toEqual(original);
});

it('主殿尚未开工的旧抵价折为一次库银，重读与重复导入均不能叠加', async () => {
  const legacy = { ...sample(), version: 1 };
  const hall = legacy.world.buildings.find((b) => b.id === 'B_HALL')!;
  hall.level = 1;
  legacy.world.flags.hallDiscount = 30;
  const result = migrate(legacy);
  expect(result.world.resources.stone).toBe(legacy.world.resources.stone + 30);
  expect(result.world.flags.hallDiscount).toBeUndefined();
  expect(migrate(result)).toEqual(result);
  const manager = new SaveManager(new MemoryStorage());
  await manager.import(JSON.stringify(legacy), result);
  expect(
    (await manager.import(JSON.stringify(legacy), result)).world.resources,
  ).toEqual(result.world.resources);
});
