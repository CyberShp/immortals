// Cultivation realm progression (炼气一/二/三层), soft-diminishing meditation,
// breakthrough trial, 3-slot art loadout (1/2/3), per-art proficiency mastery,
// and Passive Heart-Methods (心法构筑).
// Zero DOM, zero external dependencies.

import { SCENE_META, cloneValue, deepFreeze } from './rules.js';

export const REALMS = deepFreeze([
  { level: 1, name: '炼气一层', tag: '一层', needXp: 100, hpBonus: 0, qiBonus: 0, dmgMult: 1.0, qiRateBonus: 0 },
  { level: 2, name: '炼气二层', tag: '二层', needXp: 220, hpBonus: 25, qiBonus: 20, dmgMult: 1.15, qiRateBonus: 1 },
  { level: 3, name: '炼气三层', tag: '三层', needXp: 0, hpBonus: 55, qiBonus: 40, dmgMult: 1.32, qiRateBonus: 2 },
]);

export const MASTERY_TIERS = deepFreeze([
  { level: 1, tag: '初窥', minUses: 0, nextUses: 6, dmgMult: 1.0, cdMult: 1.0, evolved: false },
  { level: 2, tag: '熟稔', minUses: 6, nextUses: 16, dmgMult: 1.15, cdMult: 0.9, evolved: false },
  { level: 3, tag: '贯通', minUses: 16, nextUses: null, dmgMult: 1.3, cdMult: 0.82, evolved: true },
]);

export const HEART_METHODS = deepFreeze([
  {
    id: 'heart-calm',
    name: '清心吐纳诀',
    tag: '回气',
    note: '回气增二成半，极限踏影多回十气。',
    qiRateMult: 1.25,
    perfectDodgeQiBonus: 10,
    dmgMultBonus: 0,
    comboMultBonus: 0,
    hpBonus: 0,
    damageReduction: 0,
    shieldDurationBonus: 0,
    hpRegenPerSec: 0,
    pillBonusMult: 1.0,
  },
  {
    id: 'heart-blade',
    name: '炽锋诀',
    tag: '增伤',
    note: '术法与连携伤害提高两成。',
    qiRateMult: 1.0,
    perfectDodgeQiBonus: 0,
    dmgMultBonus: 0.2,
    comboMultBonus: 0.2,
    hpBonus: 0,
    damageReduction: 0,
    shieldDurationBonus: 0,
    hpRegenPerSec: 0,
    pillBonusMult: 1.0,
  },
  {
    id: 'heart-bastion',
    name: '不动明王诀',
    tag: '护体',
    note: '气血增三十，减伤一成半，盾延二秒。',
    qiRateMult: 1.0,
    perfectDodgeQiBonus: 0,
    dmgMultBonus: 0,
    comboMultBonus: 0,
    hpBonus: 30,
    damageReduction: 0.15,
    shieldDurationBonus: 2.0,
    hpRegenPerSec: 0,
    pillBonusMult: 1.0,
  },
  {
    id: 'heart-spring',
    name: '青木回春诀',
    tag: '回春',
    note: '战中每秒回血二点，服丹回复增三成。',
    qiRateMult: 1.0,
    perfectDodgeQiBonus: 0,
    dmgMultBonus: 0,
    comboMultBonus: 0,
    hpBonus: 0,
    damageReduction: 0,
    shieldDurationBonus: 0,
    hpRegenPerSec: 2,
    pillBonusMult: 1.3,
  },
]);

const HEART_METHOD_MAP = new Map(HEART_METHODS.map((h) => [h.id, h]));

export const COMPANION_COOLDOWN = 14;

export const COMPANIONS = deepFreeze([
  {
    id: 'rival',
    name: '陆沉舟',
    npcId: 'rivalNpc',
    skillName: '流云掠影',
    tag: '破甲',
    note: '剑影破盾造成五十五伤并施加裂甲。',
    cooldown: COMPANION_COOLDOWN,
    damage: 55,
    hpHeal: 0,
    qiHeal: 0,
    shieldLayers: 0,
  },
  {
    id: 'shrineGuard',
    name: '守祠老卒',
    npcId: 'shrineGuard',
    skillName: '镇水护阵',
    tag: '护盾',
    note: '凝出一层护身水盾并恢复二十五血。',
    cooldown: COMPANION_COOLDOWN,
    damage: 0,
    hpHeal: 25,
    qiHeal: 0,
    shieldLayers: 1,
  },
  {
    id: 'gatherer',
    name: '采药人',
    npcId: 'gatherer',
    skillName: '灵雾回春',
    tag: '回春',
    note: '灵雾回血三十五、回气三十并清迟滞。',
    cooldown: COMPANION_COOLDOWN,
    damage: 0,
    hpHeal: 35,
    qiHeal: 30,
    shieldLayers: 0,
  },
]);

const COMPANION_MAP = new Map(COMPANIONS.map((c) => [c.id, c]));

export const SEALS = deepFreeze([
  {
    id: 'first-edge',
    name: '初试锋芒',
    tag: '首课',
    note: '完成城中庭院入门首课切磋。',
  },
  {
    id: 'gauntlet-champ',
    name: '三关折桂',
    tag: '演武',
    note: '连破传法书院三关演武夺魁。',
  },
  {
    id: 'tide-calmer',
    name: '镇水安澜',
    tag: '平患',
    note: '击败雾潭妖将平定江雾水患。',
  },
  {
    id: 'valley-elixir',
    name: '幽谷丹成',
    tag: '丹道',
    note: '完成药王幽谷采药并悟回春。',
  },
  {
    id: 'bridge-chime',
    name: '断桥知音',
    tag: '琴心',
    note: '完成断桥古渡五音共鸣考验。',
  },
  {
    id: 'grotto-breaker',
    name: '秘窟破冰',
    tag: '秘窟',
    note: '力破玄冰古傀并取太虚灵玉。',
  },
  {
    id: 'bond-assist',
    name: '同道并肩',
    tag: '同道',
    note: '交手中发动同道助战并肩克敌。',
  },
  {
    id: 'challenge-master',
    name: '险途无双',
    tag: '险途',
    note: '于问道险途难度下克敌制胜。',
  },
  {
    id: 'gauntlet-master',
    name: '宗师演武',
    tag: '宗师',
    note: '连破传法书院五关宗师演武夺魁。',
  },
]);

const SEAL_MAP = new Map(SEALS.map((s) => [s.id, s]));

export function getSealById(id) {
  return typeof id === 'string' && SEAL_MAP.has(id) ? SEAL_MAP.get(id) : null;
}

export function validateSeals(seals) {
  if (!Array.isArray(seals)) return false;
  const seen = new Set();
  for (const id of seals) {
    if (!SEAL_MAP.has(id) || seen.has(id)) return false;
    seen.add(id);
  }
  return true;
}

export function evaluateSeals(state) {
  if (!state || typeof state !== 'object') return Object.freeze([]);
  const story = state.story || {};
  const stats = state.stats || {};
  const cultivation = state.cultivation || {};
  const earned = [];

  if (Boolean(story.lesson?.firstResult) || (story.lesson?.sparCount || 0) > 0) {
    earned.push('first-edge');
  }
  if (Boolean(story.academy?.gauntletCleared) || (stats.maxGauntletWave || 0) >= 3) {
    earned.push('gauntlet-champ');
  }
  if (
    Boolean(story.cave?.bossDefeated) ||
    Boolean(story.cave?.cleared) ||
    Boolean(story.mistCave?.bossDefeated)
  ) {
    earned.push('tide-calmer');
  }
  if (
    Boolean(story.valley?.heartSpringAwarded) ||
    Boolean(story.sideQuests?.valleyHerb?.completed) ||
    (Array.isArray(cultivation.unlockedHeartMethods) &&
      cultivation.unlockedHeartMethods.includes('heart-spring'))
  ) {
    earned.push('valley-elixir');
  }
  if (
    Boolean(story.moonBridge?.zitherSolved) ||
    Boolean(story.sideQuests?.moonZither?.zitherSolved)
  ) {
    earned.push('bridge-chime');
  }
  if (
    Boolean(story.grotto?.reliquaryOpened) ||
    Boolean(story.sideQuests?.hiddenGrotto?.jadeObtained)
  ) {
    earned.push('grotto-breaker');
  }
  if ((stats.companionAssists || 0) >= 1) {
    earned.push('bond-assist');
  }
  if ((stats.challengeVictories || 0) >= 1) {
    earned.push('challenge-master');
  }
  if (Boolean(story.academy?.masterGauntletCleared) || (stats.maxGauntletWave || 0) >= 5) {
    earned.push('gauntlet-master');
  }

  return Object.freeze(earned);
}

const KNOWN_ART_IDS = new Set([
  'sword',
  'spear',
  'saber',
  'metal',
  'wood',
  'water',
  'fire',
  'earth',
]);

const VALID_TALISMANS = new Set(['ward_talisman', 'thunder_talisman']);

const WILD_SPIRIT_SCENES = new Set([
  'medicinal-valley',
  'herb-slope',
  'bamboo-woods',
  'cliff-pavilion',
  'old-shrine',
  'moon-bridge',
  'mist-cave',
  'hidden-grotto',
]);

const SCENE_MEDITATION = deepFreeze({
  courtyard: { base: 28, detail: '庭院蒲团静气凝神，吐纳平稳。' },
  'family-hall': { base: 26, detail: '正堂清静无扰，调息固本培元。' },
  'academy-hall': { base: 30, detail: '传法书院墨香静雅，调息益神。' },
  'tea-house': { base: 26, detail: '临水品茗静气，心神渐趋澄澈。' },
  'medicinal-valley': { base: 42, detail: '药王幽谷灵泉药雾缭绕，聚气甚速。' },
  'herb-slope': { base: 38, detail: '灵草坡灵泉水汽清冽，聚气甚速。' },
  'bamboo-woods': { base: 34, detail: '青竹幽林清风徐来，心神澄明。' },
  'cliff-pavilion': { base: 40, detail: '望江古亭山风浩荡，聚气甚速。' },
  'old-shrine': { base: 32, detail: '荒郊旧祠石韵犹存，引气顺畅。' },
  'moon-bridge': { base: 36, detail: '断桥古渡江月清幽，吐纳心境澄明。' },
  'mist-cave': { base: 42, detail: '雾潭水灵浓郁充盈，吐纳大进。' },
  'hidden-grotto': { base: 46, detail: '灵脉秘窟玄气奔涌，聚气至速。' },
  'river-pier': { base: 26, detail: '江风拍岸听潮吐纳，气机渐长。' },
  'ferry-deck': { base: 28, detail: '舟行江面水气缭绕，吐纳生津。' },
});

export function createInitialCultivation() {
  return deepFreeze({
    realm: 1,
    xp: 0,
    totalXp: 0,
    calmBonus: false,
    meditationCount: 0,
    meditationsToday: 0,
    lastMeditationDay: 1,
    learnedArts: [],
    equippedArts: [null, null, null],
    activeSlot: 0,
    artMastery: {},
    equippedTalisman: 'ward_talisman',
    unlockedHeartMethods: [],
    equippedHeartMethod: null,
    unlockedCompanions: [],
    activeCompanion: null,
    permanentHpBonus: 0,
    permanentQiBonus: 0,
  });
}

export function getRealmInfo(realm) {
  return REALMS.find((r) => r.level === realm) || REALMS[0];
}

export function getHeartMethodById(id) {
  return typeof id === 'string' && HEART_METHOD_MAP.has(id) ? HEART_METHOD_MAP.get(id) : null;
}

export function unlockHeartMethod(cultivation, id) {
  if (!HEART_METHOD_MAP.has(id)) {
    throw new RangeError('未知心法编号: ' + id);
  }
  const existing = Array.isArray(cultivation.unlockedHeartMethods)
    ? cultivation.unlockedHeartMethods
    : [];
  if (existing.includes(id)) return cultivation;
  const draft = cloneValue(cultivation);
  draft.unlockedHeartMethods = [...existing, id];
  return deepFreeze(draft);
}

export function equipHeartMethod(cultivation, id) {
  if (id === null) {
    if (cultivation.equippedHeartMethod === null) {
      return { ok: true, cultivation };
    }
    const draft = cloneValue(cultivation);
    draft.equippedHeartMethod = null;
    return { ok: true, cultivation: deepFreeze(draft) };
  }
  if (!HEART_METHOD_MAP.has(id)) {
    return { ok: false, error: '未知心法。', cultivation };
  }
  const unlocked = Array.isArray(cultivation.unlockedHeartMethods)
    ? cultivation.unlockedHeartMethods
    : [];
  if (!unlocked.includes(id)) {
    return { ok: false, error: '尚未领悟此门被动心法。', cultivation };
  }
  const draft = cloneValue(cultivation);
  draft.equippedHeartMethod = id;
  return { ok: true, cultivation: deepFreeze(draft) };
}

export function getCompanionById(id) {
  return typeof id === 'string' && COMPANION_MAP.has(id) ? COMPANION_MAP.get(id) : null;
}

export function unlockCompanion(cultivation, id) {
  if (!COMPANION_MAP.has(id)) {
    throw new RangeError('未知同道编号: ' + id);
  }
  const existing = Array.isArray(cultivation.unlockedCompanions)
    ? cultivation.unlockedCompanions
    : [];
  if (existing.includes(id)) return cultivation;
  const draft = cloneValue(cultivation);
  draft.unlockedCompanions = [...existing, id];
  if (!draft.activeCompanion) {
    draft.activeCompanion = id;
  }
  return deepFreeze(draft);
}

export function setActiveCompanion(cultivation, id) {
  if (id === null) {
    if (!cultivation.activeCompanion) {
      return { ok: true, cultivation };
    }
    const draft = cloneValue(cultivation);
    draft.activeCompanion = null;
    return { ok: true, cultivation: deepFreeze(draft) };
  }
  if (!COMPANION_MAP.has(id)) {
    return { ok: false, error: '未知助战同道。', cultivation };
  }
  const unlocked = Array.isArray(cultivation.unlockedCompanions)
    ? cultivation.unlockedCompanions
    : [];
  if (!unlocked.includes(id)) {
    return { ok: false, error: '尚未结识并邀得此同道助战。', cultivation };
  }
  const draft = cloneValue(cultivation);
  draft.activeCompanion = id;
  return { ok: true, cultivation: deepFreeze(draft) };
}

export function applyPermanentElixirBonus(cultivation, hpBonus = 0, qiBonus = 0) {
  const addHp = Number.isFinite(hpBonus) && hpBonus > 0 ? Math.round(hpBonus) : 0;
  const addQi = Number.isFinite(qiBonus) && qiBonus > 0 ? Math.round(qiBonus) : 0;
  if (addHp === 0 && addQi === 0) return cultivation;
  const draft = cloneValue(cultivation);
  draft.permanentHpBonus = (draft.permanentHpBonus || 0) + addHp;
  draft.permanentQiBonus = (draft.permanentQiBonus || 0) + addQi;
  return deepFreeze(draft);
}

function tierForUses(uses) {
  const safe = Number.isFinite(uses) && uses > 0 ? Math.floor(uses) : 0;
  if (safe >= MASTERY_TIERS[2].minUses) return MASTERY_TIERS[2];
  if (safe >= MASTERY_TIERS[1].minUses) return MASTERY_TIERS[1];
  return MASTERY_TIERS[0];
}

export function getMasteryInfo(cultivation, artId) {
  const rec = cultivation?.artMastery?.[artId];
  const uses = Number.isFinite(rec?.uses) ? rec.uses : 0;
  const tier = tierForUses(uses);
  return Object.freeze({
    level: tier.level,
    tag: tier.tag,
    uses,
    nextUses: tier.nextUses,
    dmgMult: tier.dmgMult,
    cdMult: tier.cdMult,
    evolved: tier.evolved,
  });
}

function computeDailyMeditationCount(cultivation, clock) {
  if (!cultivation) return 0;
  const currentDay = Number.isInteger(clock?.day) ? clock.day : cultivation.lastMeditationDay || 1;
  if (cultivation.lastMeditationDay !== currentDay) return 0;
  return Number.isSafeInteger(cultivation.meditationsToday) ? cultivation.meditationsToday : 0;
}

export function getMeditationGain(sceneId, aptitude, cultivation = null, clock = null) {
  const node = SCENE_MEDITATION[sceneId] || { base: 24, detail: '随处静坐吐纳，缓慢积蓄灵元。' };
  let rootBonus = 4;
  if (aptitude && Array.isArray(aptitude.roots)) {
    if (aptitude.rootless) {
      rootBonus = 6;
    } else {
      const bestGrade = Math.max(0, ...aptitude.roots);
      rootBonus = bestGrade * 3;
    }
  }
  const rawGain = node.base + rootBonus;
  const countToday = computeDailyMeditationCount(cultivation, clock);
  const isWild = WILD_SPIRIT_SCENES.has(sceneId);

  let efficiencyPct = 100;
  if (isWild) {
    efficiencyPct = countToday >= 1 ? 85 : 100;
  } else {
    if (countToday === 1) efficiencyPct = 65;
    else if (countToday >= 2) efficiencyPct = 40;
  }

  const xpGain = Math.max(12, Math.round((rawGain * efficiencyPct) / 100));
  const place = SCENE_META[sceneId]?.name;
  const detail = place ? `${place}吐纳耗一时段，可得${xpGain}灵元。` : node.detail;

  return Object.freeze({
    xpGain,
    efficiencyPct,
    detail,
  });
}

export function canAttemptBreakthrough(cultivation) {
  if (!cultivation || cultivation.realm >= 3) return false;
  const info = getRealmInfo(cultivation.realm);
  return info.needXp > 0 && cultivation.xp >= info.needXp;
}

export function addCultivationXp(cultivation, amount) {
  const gain = Number.isFinite(amount) && amount > 0 ? Math.round(amount) : 0;
  if (gain <= 0) {
    return {
      cultivation,
      xpGain: 0,
      canBreakthrough: canAttemptBreakthrough(cultivation),
    };
  }
  const draft = cloneValue(cultivation);
  draft.xp += gain;
  draft.totalXp += gain;
  const frozen = deepFreeze(draft);
  return {
    cultivation: frozen,
    xpGain: gain,
    canBreakthrough: canAttemptBreakthrough(frozen),
  };
}

export function applyMeditation(cultivation, sceneId, aptitude, clock = null) {
  const { xpGain, efficiencyPct } = getMeditationGain(sceneId, aptitude, cultivation, clock);
  const currentDay = Number.isInteger(clock?.day) ? clock.day : cultivation.lastMeditationDay || 1;
  const prevToday = computeDailyMeditationCount(cultivation, clock);

  const draft = cloneValue(cultivation);
  draft.xp += xpGain;
  draft.totalXp += xpGain;
  draft.meditationCount += 1;
  draft.lastMeditationDay = currentDay;
  draft.meditationsToday = prevToday + 1;

  const frozen = deepFreeze(draft);
  return {
    cultivation: frozen,
    xpGain,
    efficiencyPct,
    canBreakthrough: canAttemptBreakthrough(frozen),
  };
}

export function applyCalmBonus(cultivation) {
  if (cultivation.calmBonus) return cultivation;
  const draft = cloneValue(cultivation);
  draft.calmBonus = true;
  return deepFreeze(draft);
}

export function resolveBreakthrough(cultivation, focusScore = 0.5) {
  if (!canAttemptBreakthrough(cultivation)) {
    return {
      ok: false,
      error: cultivation.realm >= 3 ? '已达本章炼气三层圆满。' : '灵元尚未圆满，不可强行破境。',
      cultivation,
      hpDelta: 0,
    };
  }

  const score = Number.isFinite(focusScore) ? Math.max(0, Math.min(1, focusScore)) : 0;
  const info = getRealmInfo(cultivation.realm);
  const perfectCutoff = cultivation.calmBonus ? 0.68 : 0.78;
  const steadyCutoff = cultivation.calmBonus ? 0.3 : 0.45;

  const draft = cloneValue(cultivation);
  draft.calmBonus = false;

  if (score >= steadyCutoff) {
    const isPerfect = score >= perfectCutoff;
    draft.realm = Math.min(3, draft.realm + 1);
    const overflow = Math.max(0, draft.xp - info.needXp);
    draft.xp = overflow + (isPerfect && draft.realm < 3 ? 20 : 0);
    if (isPerfect && draft.realm < 3) {
      draft.totalXp += 20;
    }
    const nextInfo = getRealmInfo(draft.realm);
    const notice = isPerfect
      ? `凝气入金区，破入${nextInfo.name}${draft.realm < 3 ? '，额外得20灵元' : ''}。`
      : `稳守灵台，顺利踏入${nextInfo.name}。`;
    return {
      ok: true,
      outcome: isPerfect ? 'perfect' : 'steady',
      cultivation: deepFreeze(draft),
      hpDelta: 0,
      notice,
    };
  }

  draft.xp = Math.floor(draft.xp * 0.8);
  return {
    ok: true,
    outcome: 'flawed',
    cultivation: deepFreeze(draft),
    hpDelta: -10,
    notice: '游针落在青区外，破境未成，保留八成灵元。',
  };
}

export function learnArt(cultivation, artId) {
  if (!KNOWN_ART_IDS.has(artId)) {
    throw new RangeError('未知术法编号: ' + artId);
  }
  const draft = cloneValue(cultivation);
  if (!draft.learnedArts.includes(artId)) {
    draft.learnedArts.push(artId);
  }
  if (!draft.artMastery[artId]) {
    draft.artMastery[artId] = { level: 1, uses: 0 };
  }
  if (!draft.equippedArts.includes(artId)) {
    const emptyIdx = draft.equippedArts.indexOf(null);
    if (emptyIdx >= 0) {
      draft.equippedArts[emptyIdx] = artId;
    }
  }
  return deepFreeze(draft);
}

export function equipArtSlot(cultivation, slotIndex, artId) {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 2) {
    return { ok: false, error: '术法槽位无效。', cultivation };
  }
  const draft = cloneValue(cultivation);
  if (artId === null) {
    draft.equippedArts[slotIndex] = null;
    return { ok: true, cultivation: deepFreeze(draft) };
  }
  if (!draft.learnedArts.includes(artId)) {
    return { ok: false, error: '尚未领悟该门术法。', cultivation };
  }
  const existingIdx = draft.equippedArts.indexOf(artId);
  if (existingIdx >= 0 && existingIdx !== slotIndex) {
    draft.equippedArts[existingIdx] = draft.equippedArts[slotIndex];
  }
  draft.equippedArts[slotIndex] = artId;
  return { ok: true, cultivation: deepFreeze(draft) };
}

export function setActiveArtSlot(cultivation, slotIndex) {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 2) {
    return { ok: false, error: '术法槽位无效。', cultivation };
  }
  const draft = cloneValue(cultivation);
  draft.activeSlot = slotIndex;
  return { ok: true, cultivation: deepFreeze(draft) };
}

export function setEquippedTalisman(cultivation, def) {
  if (def !== null && !VALID_TALISMANS.has(def)) {
    return { ok: false, error: '仅可装配护身符或引雷符。', cultivation };
  }
  const draft = cloneValue(cultivation);
  draft.equippedTalisman = def;
  return { ok: true, cultivation: deepFreeze(draft) };
}

export function recordArtUsage(cultivation, artId, count = 1) {
  if (!KNOWN_ART_IDS.has(artId) || !Number.isFinite(count) || count <= 0) {
    return { cultivation, leveledUp: false, newLevel: 1 };
  }
  const draft = cloneValue(cultivation);
  const prev = draft.artMastery[artId] || { level: 1, uses: 0 };
  const nextUses = prev.uses + Math.floor(count);
  const nextTier = tierForUses(nextUses);
  const leveledUp = nextTier.level > prev.level;
  draft.artMastery[artId] = { level: nextTier.level, uses: nextUses };
  return {
    cultivation: deepFreeze(draft),
    leveledUp,
    newLevel: nextTier.level,
  };
}

export function validateCultivation(c) {
  if (!c || typeof c !== 'object') return false;
  if (!Number.isInteger(c.realm) || c.realm < 1 || c.realm > 3) return false;
  if (!Number.isFinite(c.xp) || c.xp < 0 || !Number.isFinite(c.totalXp) || c.totalXp < 0) {
    return false;
  }
  if (typeof c.calmBonus !== 'boolean') return false;
  if (!Number.isSafeInteger(c.meditationCount) || c.meditationCount < 0) return false;
  if (
    c.meditationsToday !== undefined &&
    (!Number.isSafeInteger(c.meditationsToday) || c.meditationsToday < 0)
  ) {
    return false;
  }
  if (
    c.lastMeditationDay !== undefined &&
    (!Number.isInteger(c.lastMeditationDay) || c.lastMeditationDay < 1 || c.lastMeditationDay > 3)
  ) {
    return false;
  }
  if (!Array.isArray(c.learnedArts) || !c.learnedArts.every((id) => KNOWN_ART_IDS.has(id))) {
    return false;
  }
  if (
    !Array.isArray(c.equippedArts) ||
    c.equippedArts.length !== 3 ||
    !c.equippedArts.every((id) => id === null || KNOWN_ART_IDS.has(id))
  ) {
    return false;
  }
  if (!Number.isInteger(c.activeSlot) || c.activeSlot < 0 || c.activeSlot > 2) return false;
  if (!c.artMastery || typeof c.artMastery !== 'object' || Array.isArray(c.artMastery)) {
    return false;
  }
  if (c.equippedTalisman !== null && !VALID_TALISMANS.has(c.equippedTalisman)) return false;
  if (
    c.unlockedHeartMethods !== undefined &&
    (!Array.isArray(c.unlockedHeartMethods) ||
      !c.unlockedHeartMethods.every((id) => HEART_METHOD_MAP.has(id)))
  ) {
    return false;
  }
  if (
    c.equippedHeartMethod !== undefined &&
    c.equippedHeartMethod !== null &&
    !HEART_METHOD_MAP.has(c.equippedHeartMethod)
  ) {
    return false;
  }
  if (
    c.unlockedCompanions !== undefined &&
    (!Array.isArray(c.unlockedCompanions) ||
      !c.unlockedCompanions.every((id) => COMPANION_MAP.has(id)))
  ) {
    return false;
  }
  if (
    c.activeCompanion !== undefined &&
    c.activeCompanion !== null &&
    !COMPANION_MAP.has(c.activeCompanion)
  ) {
    return false;
  }
  if (
    c.permanentHpBonus !== undefined &&
    (!Number.isSafeInteger(c.permanentHpBonus) || c.permanentHpBonus < 0)
  ) {
    return false;
  }
  if (
    c.permanentQiBonus !== undefined &&
    (!Number.isSafeInteger(c.permanentQiBonus) || c.permanentQiBonus < 0)
  ) {
    return false;
  }
  return true;
}
