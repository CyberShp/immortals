import test from 'node:test';
import assert from 'node:assert/strict';
import { archive } from '../opening/archive.js';
import {
  appearance,
  autoName,
  choose,
  innate,
  kinds,
  materialize,
  newLife,
  readings,
  suggest,
  traits,
} from '../opening/life.js';

function draft(family = 0, seed = 0x8032223) {
  const d = newLife(seed);
  d.sex = d.look.sex = 1;
  choose(d, 'region', Math.floor(family / 4));
  choose(d, 'family', family);
  choose(d, 'a', 1);
  choose(d, 'b', 0);
  return d;
}

test('同一回创建往返三地十二户，家庭、名字和天生底子可复现', () => {
  const d = draft();
  const first = Array.from({ length: 12 }, (_, family) => {
    const known = draft(family);
    return [autoName(known), innate(known)];
  });
  assert.ok(new Set(first.map(([, t]) => JSON.stringify(t))).size > 1);
  for (const family of [0, 1, 2, 3, 7, 9, 5, 11, 4, 6, 8, 10, 0]) {
    const region = Math.floor(family / 4);
    choose(d, 'region', region);
    choose(d, 'family', family);
    assert.deepEqual([autoName(d), innate(d)], first[family]);
    assert.equal(d.look.region, region);
    d.nameIndex++;
    appearance(d, family);
    assert.deepEqual(innate(d), first[family][1]);
  }
});

test('改相貌只换未锁部件，跨户保留手填姓名与脸，去掉随家衣纹', () => {
  const d = draft(11);
  d.typed = { name: '林礁', nick: '阿礁' };
  d.look.eyes = 5;
  d.look.trim = 1;
  d.locks.eyes = d.locks.trim = true;
  const born = innate(d);
  for (let i = 0; i < 10; i++) {
    appearance(d, i);
    assert.equal(d.look.eyes, 5);
    assert.equal(d.look.trim, 1);
    for (const [k, labels] of Object.entries(traits)) {
      assert.ok(
        Number.isInteger(d.look[k]) &&
          d.look[k] >= 0 &&
          d.look[k] < labels.length - 1,
      );
    }
    assert.deepEqual(innate(d), born);
    assert.deepEqual([d.a, d.b], [1, 0]);
  }
  const before = { ...d.look };
  choose(d, 'region', 1);
  assert.deepEqual([d.family, d.a, d.b], [null, null, null]);
  choose(d, 'family', 6);
  assert.deepEqual(d.look, { ...before, region: 1, trim: 0 });
  assert.ok(!d.locks.trim);
  assert.equal(d.sex, 1);
  assert.deepEqual(autoName(d), { name: '林礁', nick: '阿礁' });
  d.typed.full = true;
  assert.equal(autoName(d).nick, '林礁');
  d.typed = { nick: '海子' };
  d.nameIndex++;
  assert.equal(autoName(d).nick, '海子');
});

test('换第二回不动第一回，改第一回必重答第二回，未定不能建档', () => {
  const d = draft(6);
  const before = materialize(d, 'one');
  choose(d, 'b', 1);
  choose(d, 'a', 1);
  assert.deepEqual([d.a, d.b], [1, 1]);
  choose(d, 'a', 0);
  assert.deepEqual([d.a, d.b], [0, null]);
  assert.throws(() => materialize(d, 'two'));
  choose(d, 'b', 1);
  const after = materialize(d, 'two');
  assert.deepEqual(after.talent, before.talent);
  assert.deepEqual([before.a, before.b, after.a, after.b], [1, 0, 0, 1]);
  d.look.sex = d.sex = 0;
  assert.equal(before.look.sex, 1);
  assert.deepEqual(materialize(d, 'three').talent, before.talent);
  choose(d, 'family', 7);
  assert.deepEqual([d.a, d.b], [null, null]);
  for (const key of ['sex', 'family', 'a', 'b']) {
    assert.throws(() => materialize({ ...draft(), [key]: null }, 'x'));
  }
});

test('天意建议只读、可重看，在所选家乡内挑户，两次往事都等人确认', () => {
  for (const seed of [0, 1, 0xabcdef, 0xffffffff]) {
    const d = newLife(seed);
    const preview = (key, count) => {
      const before = structuredClone(d);
      const value = suggest(d, key);
      assert.ok(Number.isInteger(value) && value >= 0 && value < count);
      assert.equal(suggest(d, key), value);
      assert.deepEqual(d, before);
      return value;
    };
    d.sex = d.look.sex = preview('sex', 2);
    choose(d, 'region', preview('region', 3));
    choose(d, 'family', d.region * 4 + preview('family', 4));
    const a = preview('a', 2);
    assert.equal(d.a, null);
    choose(d, 'a', 1 - a);
    preview('b', 2);
    assert.equal(d.b, null);
    assert.throws(() => materialize(d, 'pending'));
  }
});

test('自查显示各自根性品级、五项身心、血脉与未醒天赋。无根也有路', () => {
  assert.deepEqual(kinds, [...'金木水火土风雷电冰']);
  const t = {
    ...innate(draft()),
    roots: [0, 0, 3, 0, 0, 0, 0, 1, 0],
    gift: ['辨风', '能察觉风势的变化'],
    awakened: false,
    vein: '土',
  };
  const snapshot = structuredClone(t);
  const view = readings(t);
  assert.deepEqual(
    view.灵根.map(([name]) => name),
    ['水根 · 三等', '电根 · 一等'],
  );
  assert.deepEqual(
    view.身心.map(([s]) => s.split(' ')[0]),
    ['经脉', '体魄', '悟性', '神魂', '心性'],
  );
  assert.match(view.天赋.flat().join(''), /辨风.*未醒.*风势/);
  assert.match(view.血脉.flat().join(''), /土脉可传/);
  const full = readings(t, true);
  assert.equal(full.灵根.length, 9);
  assert.deepEqual(t, snapshot);
  const noRoots = readings({ ...t, roots: Array(9).fill(0), awakened: true });
  assert.equal(noRoots.灵根.length, 1);
  assert.match(noRoots.灵根.flat().join(''), /无灵根.*炼体.*借器/);
  assert.match(noRoots.天赋[0][0], /已醒/);
  for (const row of Object.values(full).flat()) {
    assert.ok([...row[0]].length <= 8 && [...row[1]].length <= 25);
  }
});

// 同步模拟浏览器 Storage，每次测试使用独立内存。故障只注入指定的一次操作。
class Storage {
  map = new Map();
  get length() {
    return this.map.size;
  }
  key(i) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k) {
    return this.map.get(k) ?? null;
  }
  setItem(k, v) {
    this.map.set(k, v);
  }
  removeItem(k) {
    this.map.delete(k);
  }
}

function fixture() {
  const storage = new Storage();
  const disk = archive(storage);
  const save = materialize(draft(11), 'slot-a');
  save.state.step = 1;
  assert.equal(disk.write(save, true), true);
  const [key] = storage.map.keys();
  save.state.step = 2;
  assert.equal(disk.write(save), true);
  return { storage, disk, save, key, last: key + '/last' };
}

test('另建不会覆盖，读回不共享对象，上一份备份独立于其他存档和设置', () => {
  const { storage, disk, save, key, last } = fixture();
  storage.setItem('journey.settings', '{}');
  const old = new Map(storage.map);
  save.state.step = 3;
  assert.equal(disk.write(save, true), false);
  assert.deepEqual(storage.map, old);
  const other = materialize(draft(2), 'slot-b');
  assert.equal(disk.write(other, true), true);
  assert.equal(disk.list().length, 2);
  const a = disk.list().find((row) => row.id === save.id);
  assert.equal(a.data.state.step, 2);
  assert.equal(a.backup.state.step, 1);
  assert.equal(a.data.family, 11);
  a.data.state.step = 9;
  assert.equal(storage.getItem(key), old.get(key));
  assert.equal(storage.getItem(last), old.get(last));
  assert.equal(storage.getItem('journey.settings'), '{}');
  assert.equal(
    disk.list().find((row) => row.id === save.id).data.state.step,
    2,
  );
});

test('主档损坏或缺失仍能取备份；不能用同名新档吞掉备份', () => {
  const { storage, disk, key, save, last } = fixture();
  const raw = storage.getItem(last);
  storage.setItem(key, '{');
  for (const damaged of ['invalid', 'absent']) {
    if (damaged === 'absent') storage.removeItem(key);
    const [row] = disk.list();
    assert.equal(row.data, null);
    assert.equal(row.backup.state.step, 1);
    assert.equal(disk.write(save, true), false);
    assert.equal(storage.getItem(last), raw);
  }
  assert.equal(disk.write(disk.list()[0].backup), true);
  assert.equal(disk.list()[0].data.state.step, 1);
  assert.equal(storage.getItem(last), raw);
});

test('能解析但缺字段的存档不能当作可玩主档或取代正常备份', () => {
  const { storage, disk, key, save, last } = fixture();
  const raw = storage.getItem(last);
  for (const change of [
    { id: 'other' },
    { version: 8 },
    { family: 12 },
    { a: null },
    { b: 2 },
    { talent: {} },
    { talent: { ...save.talent, roots: [1] } },
    { look: {} },
    { state: 'invalid' },
  ]) {
    storage.setItem(key, JSON.stringify({ ...save, ...change }));
    assert.equal(disk.list()[0].data, null, JSON.stringify(change));
    assert.equal(storage.getItem(last), raw);
  }
  assert.ok(disk.write(save));
  assert.equal(storage.getItem(last), raw);
});

test('存档目录读取失败须让上层重试，和单份坏档区分', () => {
  const { storage, disk } = fixture();
  storage.getItem = () => {
    throw new Error('read denied');
  };
  assert.throws(() => disk.list());
});

test('备份或主档写失败，原主档与可用备份一起保留', () => {
  for (const target of ['last', 'key']) {
    const f = fixture();
    const before = new Map(f.storage.map);
    f.save.state.step = 3;
    f.storage.setItem = (k, v) => {
      if (k === f[target]) {
        delete f.storage.setItem;
        throw new Error('quota');
      }
      f.storage.map.set(k, v);
    };
    assert.equal(f.disk.write(f.save), false);
    assert.deepEqual(f.storage.map, before);
  }
});

test('新建后校验回读失败，不留下误认成功的新档，也不影响其他存档', () => {
  const { storage, disk } = fixture();
  const before = new Map(storage.map);
  storage.setItem = (k, v) => {
    storage.map.set(k, v);
    storage.getItem = () => {
      delete storage.getItem;
      throw new Error('verify failed');
    };
  };
  assert.equal(disk.write(materialize(draft(0), 'new-slot'), true), false);
  assert.deepEqual(storage.map, before);
});

test('家用、私钱与托还款分别记，买茶撤回后完整恢复船钱', () => {
  const d = draft(0);
  const house = () => materialize(d, 'start').household;
  assert.equal(house().entrusted, 6);
  assert.ok(house().money > 0);
  choose(d, 'family', 1);
  choose(d, 'a', 0);
  choose(d, 'b', 1);
  const before = house();
  assert.equal(before.entrusted, 0);
  choose(d, 'b', 0);
  assert.equal(house().money, 0);
  assert.equal(house().teaCost, before.money);
  choose(d, 'b', 1);
  assert.deepEqual(house(), before);
});

test('另一页已保存时，旧页不能覆盖主档或备份', () => {
  const { storage, disk, save } = fixture();
  const oldPage = archive(storage);
  const stale = oldPage.list()[0].data;
  save.state.step = 3;
  assert.ok(disk.write(save));
  const latest = new Map(storage.map);
  assert.equal(oldPage.write(stale), false);
  assert.equal(oldPage.conflict, true);
  assert.deepEqual(storage.map, latest);
});
