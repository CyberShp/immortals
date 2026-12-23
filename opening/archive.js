import { traits, household } from './life.js';
const prefix = 'journey.first.1/';
const numberIn = (x, n) => Number.isInteger(x) && x >= 0 && x < n;
const sameHousehold = (a, b) => {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return false;
  const keys = Object.keys(a);
  if (keys.length !== 8) return false;
  if (
    a.caregiver !== b.caregiver ||
    a.relatives !== b.relatives ||
    a.householdCoins !== b.householdCoins ||
    a.debt !== b.debt ||
    a.money !== b.money ||
    a.teaCost !== b.teaCost ||
    a.entrusted !== b.entrusted ||
    !Array.isArray(a.notes) ||
    a.notes.length !== b.notes.length
  )
    return false;
  for (let i = 0; i < b.notes.length; i++) {
    const row = a.notes[i],
      expected = b.notes[i];
    if (
      !Array.isArray(row) ||
      row.length !== 2 ||
      row[0] !== expected[0] ||
      row[1] !== expected[1]
    )
      return false;
  }
  return true;
};
const valid = (x, k) =>
  x &&
  x.version === 1 &&
  x.id === k &&
  typeof x.name === 'string' &&
  typeof x.nick === 'string' &&
  x.look &&
  numberIn(x.look.sex, 2) &&
  numberIn(x.look.region, 3) &&
  Object.entries(traits).every(([t, opts]) =>
    numberIn(x.look[t], opts.length - 1),
  ) &&
  Array.isArray(x.talent?.roots) &&
  x.talent.roots.length === 9 &&
  x.talent.roots.every((n) => numberIn(n, 6)) &&
  Array.isArray(x.talent.ability) &&
  x.talent.ability.length === 5 &&
  x.talent.ability.every(
    (v) => Array.isArray(v) && v.length === 3 && numberIn(v[1], 6),
  ) &&
  x.state &&
  typeof x.state === 'object' &&
  !Array.isArray(x.state) &&
  numberIn(x.family, 12) &&
  numberIn(x.a, 2) &&
  numberIn(x.b, 2) &&
  Math.floor(x.family / 4) === x.look.region &&
  (!x.state.rice || (x.family === 0 && x.a === 1)) &&
  sameHousehold(x.household, household(x));
export function archive(storage) {
  const loaded = new WeakMap();
  const parse = (text, id) => {
    try {
      if (!text) return null;
      const saved = JSON.parse(text);
      return valid(saved, id) ? saved : null;
    } catch {
      return null;
    }
  };
  return {
    list() {
      const ids = new Set();
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k?.startsWith(prefix))
          ids.add(k.slice(prefix.length).split('/')[0]);
      }
      return Array.from(ids, (id) => {
        const raw = storage.getItem(prefix + id);
        const data = parse(raw, id),
          backup = parse(storage.getItem(prefix + id + '/last'), id);
        if (data) loaded.set(data, raw);
        if (backup) loaded.set(backup, raw);
        return { id, data, backup, stamp: (data || backup)?.stamp || 0 };
      }).sort((a, b) => b.stamp - a.stamp);
    },
    conflict: false,
    write(data, create = false) {
      this.conflict = false;
      const key = prefix + data.id;
      const changes = [];
      const put = (k, text, old) => {
        storage.setItem(k, text);
        changes.push([k, old]);
        if (storage.getItem(k) !== text) throw Error('存档回读失败');
      };
      try {
        if (!valid(data, data.id)) return false;
        const old = storage.getItem(key),
          copy = storage.getItem(key + '/last');
        if (create && (old !== null || copy !== null)) return false;
        const parsedOld = old ? parse(old, data.id) : null;
        if (
          !create &&
          loaded.has(data) &&
          loaded.get(data) !== old &&
          parsedOld
        ) {
          this.conflict = true;
          return false;
        }
        const text = JSON.stringify({ ...data, stamp: Date.now() });
        if (!parse(text, data.id)) return false;
        if (parsedOld) put(key + '/last', old, copy);
        put(key, text, old);
        loaded.set(data, text);
        return true;
      } catch {
        for (const [k, prev] of changes.reverse()) {
          try {
            if (prev === null) storage.removeItem(k);
            else storage.setItem(k, prev);
          } catch {}
        }
        return false;
      }
    },
  };
}
