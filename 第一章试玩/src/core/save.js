// Multi-slot save/load manager ('chapter1.demo.v2') with seamless v1/v2->v3 migration,
// per-character isolation, backup recovery, Web Locks guard (safe fallback),
// temporary-play mode, and strict full-state rollback.
// Zero DOM, zero disk I/O (supports injected memory storage for unit tests).

import { validateAptitude } from './aptitude.js';
import * as chapter1 from './chapter1.js';
import { createInitialClock, formatClockLabel, validateClock } from './clock.js';
import { getArtById } from './combat.js';
import {
  createInitialCultivation,
  evaluateSeals,
  getRealmInfo,
  learnArt,
  validateCultivation,
  validateSeals,
} from './cultivation.js';
import { validateInventory } from './inventory.js';
import { validateJournal } from './journal.js';
import {
  SCENE_META,
  cloneValue,
  deepFreeze,
  hasForbiddenWord,
  isValidHeroName,
} from './rules.js';

export const SAVE_STORAGE_KEY = 'chapter1.demo.v2';
export const BACKUP_STORAGE_KEY = 'chapter1.demo.v2.backup';
export const LEGACY_STORAGE_KEY = 'chapter1.demo.v1';
const SAVE_SCHEMA_VERSION = 2;

export function createInitialStats() {
  return Object.freeze({
    perfectDodges: 0,
    combosTriggered: 0,
    maxGauntletWave: 0,
    enemiesDefeated: 0,
    challengeVictories: 0,
    companionAssists: 0,
  });
}

export function validateStats(stats) {
  if (!stats || typeof stats !== 'object' || Array.isArray(stats)) return false;
  const keys = [
    'perfectDodges',
    'combosTriggered',
    'maxGauntletWave',
    'enemiesDefeated',
    'challengeVictories',
    'companionAssists',
  ];
  for (const k of keys) {
    if (!Number.isSafeInteger(stats[k]) || stats[k] < 0) return false;
  }
  return true;
}

export function createMemoryStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(k) {
      return map.has(String(k)) ? map.get(String(k)) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    clear() {
      map.clear();
    },
  };
}

function resolveDefaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function probeStorage(storage) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    return false;
  }
  const probeKey = SAVE_STORAGE_KEY + '.__probe__';
  try {
    storage.setItem(probeKey, '1');
    const back = storage.getItem(probeKey);
    if (typeof storage.removeItem === 'function') {
      storage.removeItem(probeKey);
    }
    return back === '1';
  } catch {
    return false;
  }
}

function computeProgressLabel(story) {
  if (story?.pier?.boarded) return '临江启程';
  if (story?.grotto?.reliquaryOpened) return '秘窟得玉';
  if (story?.cave?.bossDefeated || story?.mistCave?.bossDefeated) return '雾潭平患';
  if (story?.academy?.masterGauntletCleared) return '宗师演武';
  if (story?.moonBridge?.assassinDefeated) return '断桥胜影';
  if (story?.valley?.toadDefeated) return '幽谷采莲';
  if (story?.academy?.gauntletCleared) return '演武魁首';
  if (story?.shrine?.solved || story?.shrine?.golemResolved) return '旧祠破阵';
  if (story?.cliffPavilion?.duelWon) return '望江论剑';
  if (story?.slope?.status === 'resolved') return '灵草坡解围';
  if (story?.slope?.visited) return '初探灵草坡';
  if (story?.street?.visited || story?.lesson?.farewellDone) return '城南问渡';
  if (story?.lesson?.firstResult) return '首课已毕';
  if (story?.lesson?.learnedArtId) return '领悟待战';
  if (story?.lesson?.chosenArtId) return '领书未学';
  return '初入庭院';
}

function mergeMissingDeep(target, defaults) {
  if (!target || typeof target !== 'object' || Array.isArray(target)) return target;
  if (!defaults || typeof defaults !== 'object' || Array.isArray(defaults)) return target;
  for (const [key, val] of Object.entries(defaults)) {
    if (!Object.hasOwn(target, key)) {
      target[key] = cloneValue(val);
    } else if (
      val &&
      typeof val === 'object' &&
      !Array.isArray(val) &&
      target[key] &&
      typeof target[key] === 'object' &&
      !Array.isArray(target[key])
    ) {
      mergeMissingDeep(target[key], val);
    }
  }
  return target;
}

function hydrateSnapshot(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.version !== 1 && raw.version !== SAVE_SCHEMA_VERSION) return null;

  const snap = cloneValue(raw);
  snap.version = SAVE_SCHEMA_VERSION;

  if (snap.settings && typeof snap.settings === 'object' && !Array.isArray(snap.settings)) {
    if (snap.settings.difficulty === undefined) {
      snap.settings.difficulty = 'normal';
    }
  }
  if (!snap.clock) {
    snap.clock = cloneValue(createInitialClock());
  }
  if (!snap.cultivation) {
    let cult = createInitialCultivation();
    const learnedId = snap.story?.lesson?.learnedArtId;
    if (learnedId && getArtById(learnedId)) {
      cult = learnArt(cult, learnedId);
    }
    snap.cultivation = cloneValue(cult);
  } else {
    if (snap.cultivation.meditationsToday === undefined) {
      snap.cultivation.meditationsToday = 0;
    }
    if (snap.cultivation.lastMeditationDay === undefined) {
      snap.cultivation.lastMeditationDay = snap.clock?.day || 1;
    }
    if (!Array.isArray(snap.cultivation.unlockedHeartMethods)) {
      snap.cultivation.unlockedHeartMethods = [];
    }
    if (snap.cultivation.equippedHeartMethod === undefined) {
      snap.cultivation.equippedHeartMethod = null;
    }
    if (!Array.isArray(snap.cultivation.unlockedCompanions)) {
      snap.cultivation.unlockedCompanions = [];
    }
    if (snap.cultivation.activeCompanion === undefined) {
      snap.cultivation.activeCompanion = null;
    }
    if (snap.cultivation.permanentHpBonus === undefined) {
      snap.cultivation.permanentHpBonus = 0;
    }
    if (snap.cultivation.permanentQiBonus === undefined) {
      snap.cultivation.permanentQiBonus = 0;
    }
  }

  if (snap.stats === undefined || snap.stats === null) {
    snap.stats = cloneValue(createInitialStats());
  } else if (typeof snap.stats === 'object' && !Array.isArray(snap.stats)) {
    mergeMissingDeep(snap.stats, createInitialStats());
  }

  // Smoothly migrate missing Wave 2/3/4/5/6 story fields without clobbering existing progress
  if (typeof chapter1.createInitialStory === 'function' && snap.story) {
    const baseStory = cloneValue(chapter1.createInitialStory());
    mergeMissingDeep(snap.story, baseStory);
  }

  // Migrate Wave 6 milestone seals cleanly from v1-v5 saves
  if (!Array.isArray(snap.seals)) {
    snap.seals = [...evaluateSeals(snap)];
  }

  return snap;
}

function buildSummary(slotId, snapshot, updatedAt) {
  const { hero, story, clock, cultivation } = snapshot;
  const primaryArtId =
    cultivation?.equippedArts?.find(Boolean) ||
    story?.lesson?.learnedArtId ||
    story?.lesson?.chosenArtId ||
    null;
  const art = primaryArtId ? getArtById(primaryArtId) : null;
  const sceneMeta = SCENE_META[story.scene] || SCENE_META.courtyard;
  const realmInfo = getRealmInfo(cultivation?.realm || 1);
  const clockLabel = formatClockLabel(clock);

  return deepFreeze({
    slotId,
    characterId: hero.id,
    name: hero.name,
    gender: hero.gender,
    scene: story.scene,
    sceneName: sceneMeta.name,
    act: story.act,
    artName: art ? art.name : '未择术',
    clockLabel,
    realmName: realmInfo.name,
    updatedAt,
    label: computeProgressLabel(story),
  });
}

function validateSettings(settings) {
  if (!settings || typeof settings !== 'object') return false;
  return (
    typeof settings.sound === 'boolean' &&
    typeof settings.volume === 'number' &&
    Number.isFinite(settings.volume) &&
    settings.volume >= 0 &&
    settings.volume <= 1 &&
    typeof settings.reducedMotion === 'boolean' &&
    typeof settings.combatHints === 'boolean' &&
    (settings.difficulty === 'normal' || settings.difficulty === 'challenge')
  );
}

function validateHero(hero) {
  if (!hero || typeof hero !== 'object') return false;
  if (typeof hero.id !== 'string' || !hero.id.trim()) return false;
  if (!isValidHeroName(hero.name)) return false;
  if (hero.gender !== 'male' && hero.gender !== 'female') return false;
  if (!validateAptitude(hero.aptitude)) return false;
  if (!Number.isFinite(hero.hp) || hero.hp < 0) return false;
  if (!Number.isFinite(hero.qi) || hero.qi < 0) return false;
  if (!Number.isFinite(hero.x) || !Number.isFinite(hero.y)) return false;
  if (hero.facing !== 1 && hero.facing !== -1) return false;
  return true;
}

export function validateSaveSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return false;
  if (snapshot.version !== SAVE_SCHEMA_VERSION) return false;
  if (snapshot.screen !== 'play' && snapshot.screen !== 'epilogue') return false;
  if (!validateSettings(snapshot.settings)) return false;
  if (!validateHero(snapshot.hero)) return false;
  if (!validateInventory(snapshot.inventory)) return false;
  if (!validateJournal(snapshot.journal)) return false;
  if (!validateClock(snapshot.clock)) return false;
  if (!validateCultivation(snapshot.cultivation)) return false;
  if (!validateStats(snapshot.stats)) return false;
  if (snapshot.seals !== undefined && !validateSeals(snapshot.seals)) return false;
  if (typeof chapter1.validateStory === 'function' && !chapter1.validateStory(snapshot.story)) {
    return false;
  }
  return true;
}

function validateSummary(summary) {
  if (!summary || typeof summary !== 'object') return false;
  const textFields = [
    summary.slotId,
    summary.characterId,
    summary.name,
    summary.sceneName,
    summary.artName,
    summary.clockLabel,
    summary.realmName,
    summary.label,
  ];
  for (const t of textFields) {
    if (typeof t !== 'string' || !t || hasForbiddenWord(t)) return false;
  }
  return Number.isSafeInteger(summary.updatedAt) && summary.updatedAt > 0;
}

function emptyStoreBlob() {
  return {
    version: SAVE_SCHEMA_VERSION,
    slots: {},
    backups: {},
  };
}

function parseStoreBlob(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.version !== 1 && parsed.version !== SAVE_SCHEMA_VERSION) return null;
    if (!parsed.slots || typeof parsed.slots !== 'object' || Array.isArray(parsed.slots)) {
      return null;
    }
    if (!parsed.backups || typeof parsed.backups !== 'object' || Array.isArray(parsed.backups)) {
      parsed.backups = {};
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function withWebLock(lockName, fn) {
  try {
    const locks = globalThis.navigator?.locks;
    if (locks && typeof locks.request === 'function') {
      return await locks.request(lockName, { mode: 'exclusive' }, async () => fn());
    }
  } catch {
    // Safe fallback when Web Locks is unsupported or restricted
  }
  return await fn();
}

export function createSaveManager(injectedStorage) {
  const storage = injectedStorage === undefined ? resolveDefaultStorage() : injectedStorage;
  let available = probeStorage(storage);

  function readBlob() {
    if (!available) return emptyStoreBlob();
    try {
      const mainRaw = storage.getItem(SAVE_STORAGE_KEY);
      const parsedMain = parseStoreBlob(mainRaw);
      if (parsedMain) return parsedMain;
      if (mainRaw) {
        const backupRaw = storage.getItem(BACKUP_STORAGE_KEY);
        const parsedBackup = parseStoreBlob(backupRaw);
        if (parsedBackup) return parsedBackup;
      }
      const legacyRaw = storage.getItem(LEGACY_STORAGE_KEY);
      const parsedLegacy = parseStoreBlob(legacyRaw);
      if (parsedLegacy) return parsedLegacy;

      return emptyStoreBlob();
    } catch {
      available = false;
      return emptyStoreBlob();
    }
  }

  function writeBlob(blob) {
    if (!available) return { ok: false, error: '当前处于临时游玩模式，无法写入存档。' };
    try {
      const normalized = { ...blob, version: SAVE_SCHEMA_VERSION };
      const serialized = JSON.stringify(normalized);
      storage.setItem(SAVE_STORAGE_KEY, serialized);
      if (storage.getItem(SAVE_STORAGE_KEY) !== serialized) {
        throw new Error('storage-verify-failed');
      }
      try {
        storage.setItem(BACKUP_STORAGE_KEY, serialized);
      } catch {
        // Backup write is best-effort if quota is tight
      }
      return { ok: true };
    } catch {
      available = false;
      return { ok: false, error: '存档写入失败，已转为临时游玩。' };
    }
  }

  function extractSnapshot(state) {
    return cloneValue({
      version: SAVE_SCHEMA_VERSION,
      screen: state.screen === 'epilogue' ? 'epilogue' : 'play',
      settings: {
        ...state.settings,
        difficulty: state.settings?.difficulty === 'challenge' ? 'challenge' : 'normal',
      },
      hero: state.hero,
      inventory: state.inventory,
      journal: state.journal,
      story: state.story,
      clock: state.clock || createInitialClock(),
      cultivation: state.cultivation || createInitialCultivation(),
      stats: state.stats || createInitialStats(),
      seals: Array.isArray(state.seals) ? state.seals : [...evaluateSeals(state)],
    });
  }

  function isAvailable() {
    return available;
  }

  function listSlots() {
    const blob = readBlob();
    const out = [];
    for (const [slotId, rec] of Object.entries(blob.slots)) {
      if (!rec) continue;
      const hydrated = hydrateSnapshot(rec.snapshot);
      if (!hydrated || !validateSaveSnapshot(hydrated)) continue;
      const updatedAt = Number.isSafeInteger(rec.summary?.updatedAt)
        ? rec.summary.updatedAt
        : Date.now();
      const summary = buildSummary(slotId, hydrated, updatedAt);
      if (!validateSummary(summary)) continue;
      out.push(summary);
    }
    out.sort((a, b) => b.updatedAt - a.updatedAt);
    return out;
  }

  function saveSlot(slotId, state) {
    if (typeof slotId !== 'string' || !slotId.trim()) {
      return { ok: false, error: '存档槽位名称无效。' };
    }
    if (!state?.hero) {
      return { ok: false, error: '尚未创建角色，无法存档。' };
    }
    if (!available) {
      return { ok: false, error: '当前存储不可用，进度仅本次有效。' };
    }

    const snapshot = extractSnapshot(state);
    if (!validateSaveSnapshot(snapshot)) {
      return { ok: false, error: '存档状态校验失败，已中止写入。' };
    }

    const blob = readBlob();
    let maxUpdatedAt = 0;
    for (const rec of Object.values(blob.slots)) {
      if (Number.isSafeInteger(rec?.summary?.updatedAt)) {
        maxUpdatedAt = Math.max(maxUpdatedAt, rec.summary.updatedAt);
      }
    }
    const updatedAt = Math.max(Date.now(), maxUpdatedAt + 1);
    const summary = buildSummary(slotId, snapshot, updatedAt);
    const record = { summary, snapshot };

    blob.slots[slotId] = record;
    blob.backups[snapshot.hero.id] = cloneValue(record);

    const written = writeBlob(blob);
    if (!written.ok) return written;
    return { ok: true, summary };
  }

  function autoSave(state) {
    if (!state?.hero?.id) {
      return { ok: false, error: '尚未创建角色，无法自动存档。' };
    }
    return saveSlot('auto-' + state.hero.id, state);
  }

  function loadSlot(slotId) {
    if (typeof slotId !== 'string' || !slotId.trim()) {
      return { ok: false, error: '存档槽位无效。' };
    }
    const blob = readBlob();
    let rec = blob.slots[slotId];
    let hydrated = rec ? hydrateSnapshot(rec.snapshot) : null;

    if ((!hydrated || !validateSaveSnapshot(hydrated)) && slotId.startsWith('auto-')) {
      const charId = slotId.slice('auto-'.length);
      const backup = blob.backups[charId];
      if (backup) {
        const bHydrated = hydrateSnapshot(backup.snapshot);
        if (bHydrated && validateSaveSnapshot(bHydrated)) {
          rec = backup;
          hydrated = bHydrated;
        }
      }
    }

    if (!hydrated || !validateSaveSnapshot(hydrated)) {
      return { ok: false, error: '存档不存在或已损坏。' };
    }

    const updatedAt = Number.isSafeInteger(rec?.summary?.updatedAt)
      ? rec.summary.updatedAt
      : Date.now();
    const summary = buildSummary(slotId, hydrated, updatedAt);

    return {
      ok: true,
      summary,
      snapshot: cloneValue(hydrated),
    };
  }

  function loadBackup(characterId) {
    if (typeof characterId !== 'string' || !characterId.trim()) {
      return { ok: false, error: '角色编号无效。' };
    }
    const blob = readBlob();
    const rec = blob.backups[characterId];
    const hydrated = rec ? hydrateSnapshot(rec.snapshot) : null;
    if (!hydrated || !validateSaveSnapshot(hydrated)) {
      return { ok: false, error: '未找到该角色的备份存档。' };
    }
    const updatedAt = Number.isSafeInteger(rec?.summary?.updatedAt)
      ? rec.summary.updatedAt
      : Date.now();
    return {
      ok: true,
      summary: buildSummary('backup-' + characterId, hydrated, updatedAt),
      snapshot: cloneValue(hydrated),
    };
  }

  function deleteSlot(slotId) {
    if (typeof slotId !== 'string' || !slotId.trim()) {
      return { ok: false, error: '存档槽位无效。' };
    }
    if (!available) {
      return { ok: false, error: '当前存储不可用。' };
    }
    const blob = readBlob();
    if (!Object.hasOwn(blob.slots, slotId)) {
      return { ok: false, error: '未找到该存档槽位。' };
    }
    delete blob.slots[slotId];
    if (slotId.startsWith('auto-')) {
      const charId = slotId.slice('auto-'.length);
      if (blob.backups && Object.hasOwn(blob.backups, charId)) {
        delete blob.backups[charId];
      }
    }
    return writeBlob(blob);
  }

  async function saveSlotLocked(slotId, state) {
    return withWebLock(SAVE_STORAGE_KEY, () => saveSlot(slotId, state));
  }

  return Object.freeze({
    isAvailable,
    listSlots,
    saveSlot,
    saveSlotLocked,
    autoSave,
    loadSlot,
    loadBackup,
    deleteSlot,
  });
}
