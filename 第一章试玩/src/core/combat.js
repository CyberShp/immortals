// Combat 5.0 — 120Hz fixed-timestep real-time projectile combat engine.
// Supports Companion Assist (Q, 14s CD), 12 enemies (incl. venom-toad ground hazards &
// shadow-assassin blink-behind), 3-Wave Survival Gauntlet, 4 Passive Heart-Methods,
// Challenge Mode, Shift Dash + Perfect Dodge, 3 art slots, 4 elemental combos & Slot 4 talismans.
// Zero DOM, zero Three.js, deterministic geometry collision.

import { getArtAffinity, getEffectiveQiCost } from './aptitude.js';
import { COMPANION_COOLDOWN, getCompanionById, getMasteryInfo } from './cultivation.js';
import { BASE_STATS } from './inventory.js';
import { STAGE_WIDTH, STAGE_HEIGHT } from './rules.js';

export const FIXED_DT = 1 / 120;
export const CAST_WINDUP = 0.2;
export const FIRE_AOE_RADIUS = 92;
export const FIRE_EVOLVED_AOE_RADIUS = 112;
export const WOOD_STAGGER_DURATION = 1.35;
export const EARTH_SHIELD_DURATION = 3.0;
export const EARTH_EVOLVED_SHIELD_DURATION = 3.8;

export const ENTANGLED_DURATION = 3.5;
export const SOAKED_DURATION = 4.5;
export const SCORCHED_DURATION = 4.0;
export const SUNDERED_DURATION = 5.0;

export const DASH_COOLDOWN = 1.6;
export const DASH_DURATION = 0.22;
export const DASH_IFRAMES = 0.22;
export const DASH_SPEED_MULT = 3.1;
export const PERFECT_DODGE_QI_GAIN = 15;
export const PERFECT_DODGE_CD_REFUND = 0.8;
export const PERFECT_DODGE_PROJ_RADIUS = 64;

export const WARD_TALISMAN_COOLDOWN = 5.0;
export const THUNDER_TALISMAN_COOLDOWN = 4.0;
export const THUNDER_TALISMAN_DAMAGE = 42;

export const GAUNTLET_WAVES = Object.freeze(['wolf', 'rogue', 'golem']);
export const MASTER_GAUNTLET_WAVES = Object.freeze(['wolf', 'rogue', 'golem', 'serpent', 'rival']);
export const GAUNTLET_TRANSITION_TIME = 1.4;
export const GAUNTLET_WAVE_HP_HEAL = 30;
export const GAUNTLET_WAVE_QI_HEAL = 35;

const DEBUFF_LABELS = Object.freeze({
  entangled: '缠缚',
  soaked: '浸润',
  scorched: '灼痕',
  sundered: '裂甲',
});

const EPS = 1e-8;
const MUZZLE_OFFSET = 24;
const TARGET_HIT_RADIUS = 16;
const DODGE_NEAR_RADIUS = 84;
const MIN_ACTOR_GAP = 56;

const DEFAULT_BOUNDS = Object.freeze({
  minX: 110,
  maxX: 1170,
  minY: 320,
  maxY: 640,
});

function defineArt(spec) {
  return Object.freeze({
    windup: CAST_WINDUP,
    pierce: false,
    aoeRadius: 0,
    stagger: 0,
    shieldDuration: 0,
    ...spec,
  });
}

export const ARTS = Object.freeze([
  defineArt({
    id: 'sword',
    tag: '剑',
    name: '飞剑术',
    desc: '御剑直取，出手轻快。',
    cost: 24,
    cooldown: 2.0,
    damage: 20,
    speed: 780,
    radius: 22,
  }),
  defineArt({
    id: 'spear',
    tag: '枪',
    name: '御枪术',
    desc: '枪出如虹，远袭迅疾。',
    cost: 29,
    cooldown: 2.4,
    damage: 26,
    speed: 1120,
    radius: 20,
    pierce: true,
  }),
  defineArt({
    id: 'saber',
    tag: '刀',
    name: '御刀诀',
    desc: '弧刃横扫，势大力沉。',
    cost: 34,
    cooldown: 3.1,
    damage: 33,
    speed: 640,
    radius: 38,
  }),
  defineArt({
    id: 'metal',
    tag: '金',
    name: '凝金指',
    desc: '金芒一线，疾速破敌。',
    cost: 33,
    cooldown: 2.9,
    damage: 29,
    speed: 1540,
    radius: 14,
  }),
  defineArt({
    id: 'wood',
    tag: '木',
    name: '缠木诀',
    desc: '藤缠敌手，延缓还击。',
    cost: 23,
    cooldown: 2.2,
    damage: 18,
    speed: 620,
    radius: 24,
    stagger: WOOD_STAGGER_DURATION,
  }),
  defineArt({
    id: 'water',
    tag: '水',
    name: '柔水诀',
    desc: '水波连发，耗气较少。',
    cost: 17,
    cooldown: 1.45,
    damage: 15,
    speed: 730,
    radius: 26,
  }),
  defineArt({
    id: 'fire',
    tag: '火',
    name: '赤火诀',
    desc: '火球缓行，触敌爆裂。',
    cost: 38,
    cooldown: 3.8,
    damage: 38,
    speed: 460,
    radius: 30,
    aoeRadius: FIRE_AOE_RADIUS,
  }),
  defineArt({
    id: 'earth',
    tag: '土',
    name: '厚土诀',
    desc: '地刺攻敌，短盾挡击。',
    cost: 27,
    cooldown: 2.3,
    damage: 24,
    speed: 900,
    radius: 22,
    shieldDuration: EARTH_SHIELD_DURATION,
  }),
]);

export const ART_MAP = Object.freeze(Object.fromEntries(ARTS.map((a) => [a.id, a])));

export function getArtById(artId) {
  return typeof artId === 'string' && Object.hasOwn(ART_MAP, artId) ? ART_MAP[artId] : null;
}

export const ENEMY_PRESETS = Object.freeze({
  master: Object.freeze({
    id: 'master',
    name: '银发老师',
    maxHp: 140,
    maxShield: 0,
    defaultMode: 'spar',
    activeOnStart: false,
    spriteKey: 'master',
    staggerResist: 1.0,
    defaultPos: Object.freeze({ x: 870, y: 420 }),
  }),
  'master-adv': Object.freeze({
    id: 'master-adv',
    name: '银发老师',
    maxHp: 240,
    maxShield: 0,
    defaultMode: 'spar',
    activeOnStart: false,
    spriteKey: 'master',
    staggerResist: 0.85,
    defaultPos: Object.freeze({ x: 870, y: 420 }),
  }),
  'master-peak': Object.freeze({
    id: 'master-peak',
    name: '银发老师',
    maxHp: 340,
    maxShield: 60,
    defaultMode: 'spar',
    activeOnStart: false,
    spriteKey: 'master',
    staggerResist: 0.72,
    defaultPos: Object.freeze({ x: 870, y: 420 }),
  }),
  rival: Object.freeze({
    id: 'rival',
    name: '陆沉舟',
    maxHp: 290,
    maxShield: 0,
    defaultMode: 'spar',
    activeOnStart: true,
    spriteKey: 'enemyRival',
    staggerResist: 0.85,
    defaultPos: Object.freeze({ x: 910, y: 450 }),
  }),
  wolf: Object.freeze({
    id: 'wolf',
    name: '青鳞妖狼',
    maxHp: 165,
    maxShield: 0,
    defaultMode: 'encounter',
    activeOnStart: true,
    spriteKey: 'enemyWolf',
    staggerResist: 1.0,
    defaultPos: Object.freeze({ x: 920, y: 450 }),
  }),
  rogue: Object.freeze({
    id: 'rogue',
    name: '黑风劫修',
    maxHp: 210,
    maxShield: 0,
    defaultMode: 'encounter',
    activeOnStart: true,
    spriteKey: 'enemyRogue',
    staggerResist: 0.9,
    defaultPos: Object.freeze({ x: 920, y: 460 }),
  }),
  golem: Object.freeze({
    id: 'golem',
    name: '石傀守卫',
    maxHp: 260,
    maxShield: 45,
    defaultMode: 'encounter',
    activeOnStart: true,
    spriteKey: 'enemyGolem',
    staggerResist: 0.7,
    defaultPos: Object.freeze({ x: 900, y: 440 }),
  }),
  serpent: Object.freeze({
    id: 'serpent',
    name: '水煞灵蛇',
    maxHp: 235,
    maxShield: 0,
    defaultMode: 'encounter',
    activeOnStart: true,
    spriteKey: 'enemySerpent',
    staggerResist: 0.9,
    defaultPos: Object.freeze({ x: 910, y: 460 }),
  }),
  'tide-boss': Object.freeze({
    id: 'tide-boss',
    name: '雾潭妖将',
    maxHp: 420,
    maxShield: 60,
    defaultMode: 'encounter',
    activeOnStart: true,
    spriteKey: 'bossTide',
    staggerResist: 0.65,
    defaultPos: Object.freeze({ x: 930, y: 440 }),
  }),
  'secret-guardian': Object.freeze({
    id: 'secret-guardian',
    name: '镇脉玄冰古傀',
    maxHp: 380,
    maxShield: 80,
    defaultMode: 'encounter',
    activeOnStart: true,
    spriteKey: 'enemyGuardian',
    staggerResist: 0.68,
    defaultPos: Object.freeze({ x: 920, y: 450 }),
  }),
  'venom-toad': Object.freeze({
    id: 'venom-toad',
    name: '碧瘴毒蟾',
    maxHp: 310,
    maxShield: 0,
    defaultMode: 'encounter',
    activeOnStart: true,
    spriteKey: 'enemyToad',
    staggerResist: 0.82,
    defaultPos: Object.freeze({ x: 910, y: 465 }),
  }),
  'shadow-assassin': Object.freeze({
    id: 'shadow-assassin',
    name: '幽影剑客',
    maxHp: 330,
    maxShield: 0,
    defaultMode: 'encounter',
    activeOnStart: true,
    spriteKey: 'enemyAssassin',
    staggerResist: 0.88,
    defaultPos: Object.freeze({ x: 910, y: 455 }),
  }),
  'ferry-remnant': Object.freeze({
    id: 'ferry-remnant',
    name: '江雾残煞',
    maxHp: 260,
    maxShield: 35,
    defaultMode: 'encounter',
    activeOnStart: true,
    spriteKey: 'enemySerpent',
    tint: 'remnant',
    staggerResist: 0.85,
    defaultPos: Object.freeze({ x: 900, y: 455 }),
  }),
});

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function clampPos(x, y, bounds) {
  return {
    x: clamp(x, bounds.minX, bounds.maxX),
    y: clamp(y, bounds.minY, bounds.maxY),
  };
}

function segmentToPointDist(ax, ay, bx, by, px, py) {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= EPS) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

function angleDiff(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function resolveEffectiveArt(artId, loadout, aptitude, artMastery = null) {
  const base = getArtById(artId);
  if (!base) return null;
  const effectiveCost = getEffectiveQiCost(base, loadout, aptitude);
  const mastery = getMasteryInfo({ artMastery: artMastery || {} }, artId);
  const realmDmgMult = Number.isFinite(loadout?.dmgMult) ? loadout.dmgMult : 1.0;
  const damage = Math.round(base.damage * realmDmgMult * mastery.dmgMult);
  const cooldown = Number((base.cooldown * mastery.cdMult).toFixed(3));
  const aoeRadius =
    base.id === 'fire' && mastery.evolved ? FIRE_EVOLVED_AOE_RADIUS : base.aoeRadius;
  const baseShieldDur =
    base.id === 'earth' && mastery.evolved ? EARTH_EVOLVED_SHIELD_DURATION : base.shieldDuration;
  const shieldDuration =
    baseShieldDur > 0 ? baseShieldDur + (loadout?.shieldDurationBonus || 0) : 0;

  return Object.freeze({
    ...base,
    baseCost: base.cost,
    cost: effectiveCost,
    damage,
    cooldown,
    aoeRadius,
    shieldDuration,
    masteryLevel: mastery.level,
    masteryTag: mastery.tag,
    evolved: mastery.evolved,
  });
}

function buildSlots(artIds, fallbackArtId, loadout, aptitude, artMastery) {
  const raw =
    Array.isArray(artIds) && artIds.some(Boolean)
      ? [artIds[0] ?? null, artIds[1] ?? null, artIds[2] ?? null]
      : [fallbackArtId ?? null, null, null];

  return raw.map((id, slotIndex) => {
    const art = id ? resolveEffectiveArt(id, loadout, aptitude, artMastery) : null;
    return {
      slotIndex,
      art,
      cooldown: 0,
      maxCooldown: art ? art.cooldown : 0,
      masteryLevel: art ? art.masteryLevel : 0,
    };
  });
}

function buildEnemyState(preset, pos, playerPos, isChallenge, waterCharmTriggered, activeOnStart, startTime = 0) {
  const scaledHp = isChallenge ? Math.round(preset.maxHp * 1.3) : preset.maxHp;
  const initialShield = waterCharmTriggered ? 0 : preset.maxShield;
  return {
    x: pos.x,
    y: pos.y,
    vx: 0,
    vy: 0,
    facing: playerPos.x >= pos.x ? 1 : -1,
    hp: scaledHp,
    maxHp: scaledHp,
    shield: initialShield,
    maxShield: preset.maxShield,
    phase: 1,
    spriteKey: preset.spriteKey,
    tint: preset.tint || null,
    staggerResist: preset.staggerResist,
    state: 'idle',
    enraged: false,
    enrageShieldRestored: false,
    staggerTime: 0,
    counterStanceTime: 0,
    debuffs: {
      entangled: 0,
      soaked: 0,
      scorched: 0,
      sundered: 0,
    },
    castAge: Infinity,
    castAngle: Math.PI,
    nextActionAt: activeOnStart ? startTime + 0.65 : Infinity,
    patternIndex: 0,
    lunge: null,
    hitFlash: 0,
  };
}

export function createCombatSession({
  mode = 'spar',
  enemyId = mode === 'encounter'
    ? 'wolf'
    : mode === 'gauntlet'
      ? GAUNTLET_WAVES[0]
      : mode === 'master-gauntlet'
        ? MASTER_GAUNTLET_WAVES[0]
        : 'master',
  artId = 'sword',
  artIds = null,
  artMastery = null,
  hasWaterCharm = false,
  difficulty = 'normal',
  gauntletWaves = null,
  activeCompanion = null,
  loadout = BASE_STATS,
  aptitude = null,
  playerPos = null,
  enemyPos = null,
  bounds = null,
  initialHp = null,
  initialQi = null,
} = {}) {
  if (
    mode !== 'spar' &&
    mode !== 'encounter' &&
    mode !== 'gauntlet' &&
    mode !== 'master-gauntlet'
  ) {
    throw new RangeError('未知战斗模式: ' + mode);
  }
  const isGauntlet = mode === 'gauntlet' || mode === 'master-gauntlet';
  const defaultWaves = mode === 'master-gauntlet' ? MASTER_GAUNTLET_WAVES : GAUNTLET_WAVES;
  const waves = isGauntlet
    ? Array.isArray(gauntletWaves) && gauntletWaves.length > 0
      ? [...gauntletWaves]
      : [...defaultWaves]
    : null;
  const resolvedEnemyId = isGauntlet ? waves[0] : enemyId;
  const preset =
    ENEMY_PRESETS[resolvedEnemyId] ||
    ENEMY_PRESETS[mode === 'encounter' ? 'wolf' : 'master'];

  const slots = buildSlots(artIds, artId, loadout, aptitude, artMastery);
  const firstActiveIdx = slots.findIndex((s) => s.art !== null);
  if (firstActiveIdx < 0) {
    throw new RangeError('未知术法: ' + artId);
  }

  const activeArt = slots[firstActiveIdx].art;
  const arenaBounds = Object.freeze({
    minX: bounds?.minX ?? DEFAULT_BOUNDS.minX,
    maxX: bounds?.maxX ?? DEFAULT_BOUNDS.maxX,
    minY: bounds?.minY ?? DEFAULT_BOUNDS.minY,
    maxY: bounds?.maxY ?? DEFAULT_BOUNDS.maxY,
  });

  const pStart = clampPos(playerPos?.x ?? 340, playerPos?.y ?? 520, arenaBounds);
  const eStart = clampPos(
    enemyPos?.x ?? preset.defaultPos.x,
    enemyPos?.y ?? preset.defaultPos.y,
    arenaBounds,
  );

  const affinity = getArtAffinity(activeArt.id, aptitude);
  const maxHp = Number.isFinite(loadout?.maxHp) ? loadout.maxHp : BASE_STATS.maxHp;
  const maxQi = Number.isFinite(loadout?.maxQi) ? loadout.maxQi : BASE_STATS.maxQi;
  const speed = Number.isFinite(loadout?.speed) ? loadout.speed : BASE_STATS.speed;
  const baseQiRate =
    affinity.qiRate + (Number.isFinite(loadout?.qiRateBonus) ? loadout.qiRateBonus : 0);
  const qiRate = Number((baseQiRate * (loadout?.qiRateMult || 1.0)).toFixed(3));

  const startHp =
    mode === 'encounter' && Number.isFinite(initialHp) ? clamp(initialHp, 1, maxHp) : maxHp;
  const startQi =
    mode === 'encounter' && Number.isFinite(initialQi) ? clamp(initialQi, 0, maxQi) : maxQi;

  const isChallenge = difficulty === 'challenge';
  const activeOnStart = mode === 'encounter' || isGauntlet || Boolean(preset.activeOnStart);
  const waterCharmTriggered =
    preset.id === 'tide-boss' && Boolean(hasWaterCharm) && preset.maxShield > 0;

  const initEvents = [];
  if (waterCharmTriggered) {
    initEvents.push({
      type: 'shield_break',
      source: 'water_charm',
      x: eStart.x,
      y: eStart.y,
    });
  }

  return {
    active: true,
    mode,
    difficulty: isChallenge ? 'challenge' : 'normal',
    enemyId: preset.id,
    enemyName: preset.name,
    started: activeOnStart,
    paused: false,
    result: null,
    time: 0,
    remainder: 0,
    bounds: arenaBounds,
    art: activeArt,
    activeSlot: firstActiveIdx,
    slots,
    artMastery: artMastery || {},
    artUses: {},
    waterCharmTriggered,
    gauntletWaves: waves,
    waveIndex: isGauntlet ? 1 : null,
    totalWaves: isGauntlet ? waves.length : null,
    waveTransition: 0,
    _initEvents: initEvents,
    locked: false,
    nextProjId: 1,
    nextTelegraphId: 1,
    nextHazardId: 1,
    player: {
      x: pStart.x,
      y: pStart.y,
      vx: 0,
      vy: 0,
      facing: eStart.x >= pStart.x ? 1 : -1,
      hp: startHp,
      maxHp,
      qi: startQi,
      maxQi,
      qiRate,
      speed,
      dmgMult: Number.isFinite(loadout?.dmgMult) ? loadout.dmgMult : 1.0,
      damageReduction: Number.isFinite(loadout?.damageReduction) ? loadout.damageReduction : 0,
      shieldBreakBonus: Number.isFinite(loadout?.shieldBreakBonus) ? loadout.shieldBreakBonus : 0,
      perfectDodgeQiBonus: Number.isFinite(loadout?.perfectDodgeQiBonus)
        ? loadout.perfectDodgeQiBonus
        : 0,
      comboMultBonus: Number.isFinite(loadout?.comboMultBonus) ? loadout.comboMultBonus : 0,
      dashCdrPct: Number.isFinite(loadout?.dashCdrPct) ? loadout.dashCdrPct : 0,
      hpRegenPerSec: Number.isFinite(loadout?.hpRegenPerSec) ? loadout.hpRegenPerSec : 0,
      pillBonusMult: Number.isFinite(loadout?.pillBonusMult) ? loadout.pillBonusMult : 1.0,
      companionId: activeCompanion || loadout?.activeCompanion || null,
      companionCooldown: 0,
      companionMaxCooldown: COMPANION_COOLDOWN,
      cooldown: 0,
      maxCooldown: activeArt.cooldown,
      windup: 0,
      windupArt: null,
      aim: null,
      castAge: Infinity,
      castAngle: 0,
      wardActive: Boolean(loadout?.ward),
      earthShield: 0,
      talismanShield: 0,
      talismanCooldown: 0,
      dashCooldown: 0,
      dashTimer: 0,
      iframes: 0,
      dashDir: null,
      dashPerfectTriggered: false,
      perfectDodgeFlash: 0,
    },
    enemy: buildEnemyState(
      preset,
      eStart,
      pStart,
      isChallenge,
      waterCharmTriggered,
      activeOnStart,
      0,
    ),
    projectiles: [],
    telegraphs: [],
    hazards: [],
  };
}

export function syncCombatLoadout(session, loadout, aptitude, artMastery = null) {
  if (!session || !session.active || session.result) return false;
  if (
    session.mode === 'encounter' ||
    session.mode === 'gauntlet' ||
    session.mode === 'master-gauntlet' ||
    session.started
  ) {
    return false;
  }
  const mastery = artMastery || session.artMastery || {};
  session.artMastery = mastery;
  for (const slot of session.slots) {
    if (!slot.art) continue;
    slot.art = resolveEffectiveArt(slot.art.id, loadout, aptitude, mastery);
    slot.maxCooldown = slot.art.cooldown;
    slot.masteryLevel = slot.art.masteryLevel;
  }
  const activeSlotObj = session.slots[session.activeSlot] || session.slots.find((s) => s.art);
  if (activeSlotObj?.art) {
    session.art = activeSlotObj.art;
    session.player.maxCooldown = activeSlotObj.art.cooldown;
  }
  const affinity = getArtAffinity(session.art.id, aptitude);
  const baseQiRate = affinity.qiRate + (loadout.qiRateBonus || 0);
  session.player.maxHp = loadout.maxHp;
  session.player.hp = loadout.maxHp;
  session.player.maxQi = loadout.maxQi;
  session.player.qi = loadout.maxQi;
  session.player.speed = loadout.speed;
  session.player.qiRate = Number((baseQiRate * (loadout.qiRateMult || 1.0)).toFixed(3));
  session.player.wardActive = Boolean(loadout.ward);
  session.player.dmgMult = Number.isFinite(loadout.dmgMult) ? loadout.dmgMult : 1.0;
  session.player.damageReduction = loadout.damageReduction || 0;
  session.player.shieldBreakBonus = loadout.shieldBreakBonus || 0;
  session.player.perfectDodgeQiBonus = loadout.perfectDodgeQiBonus || 0;
  session.player.comboMultBonus = loadout.comboMultBonus || 0;
  session.player.dashCdrPct = loadout.dashCdrPct || 0;
  session.player.hpRegenPerSec = loadout.hpRegenPerSec || 0;
  session.player.pillBonusMult = loadout.pillBonusMult || 1.0;
  if (loadout.activeCompanion !== undefined) {
    session.player.companionId = loadout.activeCompanion || null;
  }
  return true;
}

export function setCombatLock(session, locked) {
  if (!session) return false;
  session.locked = Boolean(locked);
  return session.locked;
}

export function setCombatActiveSlot(session, slotIndex) {
  if (!session || !Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 2) return false;
  const slot = session.slots[slotIndex];
  if (!slot?.art) return false;
  session.activeSlot = slotIndex;
  session.art = slot.art;
  session.player.cooldown = slot.cooldown;
  session.player.maxCooldown = slot.maxCooldown;
  return true;
}

export function consumeCombatItem(session, kind) {
  if (!session || !session.active || session.result) {
    return { ok: false, restoredQi: 0, restoredHp: 0, reason: '当前不在战斗中。' };
  }
  const p = session.player;
  if (kind === 'elixir') {
    const needQi = p.maxQi - p.qi;
    const needHp = p.maxHp - p.hp;
    if (needQi <= EPS && needHp <= EPS) {
      return { ok: false, restoredQi: 0, restoredHp: 0, reason: '气血与灵气均已充盈。' };
    }
    const pillMult = p.pillBonusMult || 1.0;
    const restoredQi = Math.min(Math.round(30 * pillMult), Math.max(0, needQi));
    const restoredHp = Math.min(Math.round(15 * pillMult), Math.max(0, needHp));
    p.qi = Math.min(p.maxQi, p.qi + restoredQi);
    p.hp = Math.min(p.maxHp, p.hp + restoredHp);
    return { ok: true, restoredQi, restoredHp };
  }
  if (kind === 'stone') {
    const needQi = p.maxQi - p.qi;
    if (needQi <= EPS) {
      return { ok: false, restoredQi: 0, restoredHp: 0, reason: '灵气已满，无须汲取。' };
    }
    const restoredQi = Math.min(18, Math.max(0, needQi));
    p.qi = Math.min(p.maxQi, p.qi + restoredQi);
    return { ok: true, restoredQi, restoredHp: 0 };
  }
  return { ok: false, restoredQi: 0, restoredHp: 0, reason: '此物不可在战中使用。' };
}

function triggerPerfectDodge(session, events) {
  const p = session.player;
  if (p.dashPerfectTriggered) return false;
  const qiGain = PERFECT_DODGE_QI_GAIN + (p.perfectDodgeQiBonus || 0);
  p.dashPerfectTriggered = true;
  p.perfectDodgeFlash = 0.6;
  p.qi = Math.min(p.maxQi, p.qi + qiGain);
  for (const slot of session.slots) {
    if (slot.cooldown > EPS) {
      slot.cooldown = Math.max(0, slot.cooldown - PERFECT_DODGE_CD_REFUND);
    }
  }
  const activeSlotObj = session.slots[session.activeSlot];
  p.cooldown = activeSlotObj ? activeSlotObj.cooldown : 0;
  events.push({
    type: 'perfect_dodge',
    x: p.x,
    y: p.y,
    qiGain,
    cdRefund: PERFECT_DODGE_CD_REFUND,
  });
  events.push({ type: 'hitstop', duration: 0.035 });
  return true;
}

function isPlayerInsideActiveDanger(session) {
  const p = session.player;
  for (const proj of session.projectiles) {
    if (proj.owner !== 'enemy') continue;
    if (Math.hypot(proj.x - p.x, proj.y - p.y) <= PERFECT_DODGE_PROJ_RADIUS) {
      return true;
    }
  }
  for (const tg of session.telegraphs) {
    if (tg.progress < 0.45) continue;
    if (tg.kind === 'line') {
      if (segmentToPointDist(tg.x, tg.y, tg.targetX, tg.targetY, p.x, p.y) <= tg.radius + 26) {
        return true;
      }
    } else if (tg.kind === 'circle') {
      if (Math.hypot(p.x - tg.targetX, p.y - tg.targetY) <= tg.radius + 26) {
        return true;
      }
    } else if (tg.kind === 'fan') {
      const d = Math.hypot(p.x - tg.x, p.y - tg.y);
      if (d <= tg.length && angleDiff(Math.atan2(p.y - tg.y, p.x - tg.x), tg.angle) <= 0.48) {
        return true;
      }
    } else if (tg.kind === 'safe-ring') {
      const d = Math.hypot(p.x - tg.targetX, p.y - tg.targetY);
      if (d >= tg.radius - 28) {
        return true;
      }
    }
  }
  return false;
}

export function requestPlayerDash(session, dirX, dirY) {
  if (!session || !session.active || session.result) {
    return { ok: false, reason: '当前未在交手。', events: [] };
  }
  if (session.paused) {
    return { ok: false, reason: '战斗暂停中。', events: [] };
  }
  const p = session.player;
  if (p.dashTimer > EPS) return { ok: false, reason: '正在踏影闪身。', events: [] };
  if (p.dashCooldown > EPS) return { ok: false, reason: '踏影步尚在回气。', events: [] };

  let dx = Number.isFinite(dirX) ? dirX : 0;
  let dy = Number.isFinite(dirY) ? dirY : 0;
  if (Math.hypot(dx, dy) <= EPS) {
    if (Math.hypot(p.vx, p.vy) > 5) {
      dx = p.vx;
      dy = p.vy;
    } else {
      dx = p.facing || 1;
      dy = 0;
    }
  }
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const angle = Math.atan2(uy, ux);

  p.dashDir = { x: ux, y: uy };
  p.dashTimer = DASH_DURATION;
  p.iframes = DASH_IFRAMES;
  p.dashCooldown = Number((DASH_COOLDOWN * (1 - (p.dashCdrPct || 0) / 100)).toFixed(3));
  p.dashPerfectTriggered = false;
  if (Math.abs(ux) > 0.05) p.facing = Math.sign(ux);

  const dashSpeed = p.speed * DASH_SPEED_MULT;
  const events = [
    {
      type: 'dash',
      x: p.x,
      y: p.y,
      vx: ux * dashSpeed,
      vy: uy * dashSpeed,
      angle,
    },
  ];

  if (isPlayerInsideActiveDanger(session)) {
    triggerPerfectDodge(session, events);
  }

  return { ok: true, events };
}

export function requestPlayerCast(session, aimX, aimY, slotIndex) {
  if (!session || !session.active || session.result) {
    return { ok: false, reason: '当前未在交手。', events: [] };
  }
  if (session.paused) {
    return { ok: false, reason: '战斗暂停中。', events: [] };
  }
  if (session.waveTransition > EPS) {
    return { ok: false, reason: '阵势交替中，稍候再出招。', events: [] };
  }
  const p = session.player;
  const e = session.enemy;

  if (Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex <= 2) {
    if (!session.slots[slotIndex]?.art) {
      return { ok: false, reason: '该槽位未装配术法。', events: [] };
    }
    session.activeSlot = slotIndex;
  }

  const slot = session.slots[session.activeSlot];
  const art = slot?.art || session.art;
  if (!art) return { ok: false, reason: '尚未习得术法。', events: [] };
  if (p.windup > EPS) return { ok: false, reason: '正在起手施法。', events: [] };
  if (slot.cooldown > EPS) return { ok: false, reason: '招式尚在调息。', events: [] };
  if (p.qi + EPS < art.cost) return { ok: false, reason: '灵气不足。', events: [] };

  let tx;
  let ty;
  if (Number.isFinite(aimX) && Number.isFinite(aimY)) {
    tx = aimX;
    ty = aimY;
  } else if (session.locked) {
    tx = e.x;
    ty = e.y;
  } else {
    tx = p.x + p.facing * 280;
    ty = p.y;
  }

  let dx = tx - p.x;
  let dy = ty - p.y;
  if (Math.hypot(dx, dy) <= EPS) {
    dx = p.facing || 1;
    dy = 0;
    tx = p.x + dx * 240;
    ty = p.y;
  }

  const angle = Math.atan2(dy, dx);
  session.art = art;
  p.qi = Math.max(0, p.qi - art.cost);
  slot.cooldown = art.cooldown;
  slot.maxCooldown = art.cooldown;
  p.cooldown = art.cooldown;
  p.maxCooldown = art.cooldown;
  p.windup = session.firstWindup ?? art.windup;
  session.firstWindup = null;
  p.windupArt = art;
  p.castAge = 0;
  p.castAngle = angle;
  p.aim = { x: tx, y: ty };
  if (Math.abs(dx) > EPS) p.facing = Math.sign(dx);

  session.artUses[art.id] = (session.artUses[art.id] || 0) + 1;

  if (session.mode === 'spar' && !session.started) {
    session.started = true;
    e.nextActionAt = session.time + 1.05;
  }

  const evt = {
    type: 'cast_start',
    owner: 'player',
    artId: art.id,
    x: p.x,
    y: p.y,
    angle,
  };
  return { ok: true, events: [evt] };
}

export function useCombatTalisman(session, def) {
  if (!session || !session.active || session.result) {
    return { ok: false, reason: '当前未在交手。', events: [] };
  }
  if (session.paused) {
    return { ok: false, reason: '战斗暂停中。', events: [] };
  }
  if (session.waveTransition > EPS && def === 'thunder_talisman') {
    return { ok: false, reason: '阵势交替中，稍候再催符。', events: [] };
  }
  const p = session.player;
  const e = session.enemy;
  if (p.talismanCooldown > EPS) {
    return { ok: false, reason: '符箓尚在回气。', events: [] };
  }

  const events = [];
  if (def === 'ward_talisman') {
    p.talismanShield += 1;
    p.talismanCooldown = WARD_TALISMAN_COOLDOWN;
    events.push({
      type: 'talisman_cast',
      def: 'ward_talisman',
      x: p.x,
      y: p.y,
    });
    return { ok: true, events };
  }

  if (def === 'thunder_talisman') {
    p.talismanCooldown = THUNDER_TALISMAN_COOLDOWN;
    if (session.mode === 'spar' && !session.started) {
      session.started = true;
      e.nextActionAt = session.time + 1.05;
    }
    events.push({
      type: 'talisman_cast',
      def: 'thunder_talisman',
      x: e.x,
      y: e.y,
    });
    damageEnemy(session, THUNDER_TALISMAN_DAMAGE, 'thunder_talisman', e.x, e.y, events, 0);
    return { ok: true, events };
  }

  return { ok: false, reason: '不支持此种战时符箓。', events: [] };
}

export function triggerCompanionAssist(session) {
  if (!session || !session.active || session.result) {
    return { ok: false, reason: '当前未在交手。', events: [] };
  }
  if (session.paused) {
    return { ok: false, reason: '战斗暂停中。', events: [] };
  }
  const p = session.player;
  const e = session.enemy;
  if (!p.companionId) {
    return { ok: false, reason: '尚未邀得同道随行助战。', events: [] };
  }
  const comp = getCompanionById(p.companionId);
  if (!comp) {
    return { ok: false, reason: '未知助战同道。', events: [] };
  }
  if (p.companionCooldown > EPS) {
    return { ok: false, reason: '同道助战尚在回气。', events: [] };
  }
  if (comp.id === 'rival' && session.waveTransition > EPS) {
    return { ok: false, reason: '阵势交替中，稍候再请同道。', events: [] };
  }

  p.companionCooldown = comp.cooldown;
  p.companionMaxCooldown = comp.cooldown;
  if (session.mode === 'spar' && !session.started) {
    session.started = true;
    e.nextActionAt = session.time + 1.05;
  }

  const events = [
    {
      type: 'companion_assist',
      companionId: comp.id,
      name: comp.name,
      skillName: comp.skillName,
      npcId: comp.npcId,
      tag: comp.tag,
      x: p.x,
      y: p.y,
      targetX: e.x,
      targetY: e.y,
    },
  ];

  if (comp.id === 'rival') {
    const dmg = Math.round(comp.damage * (p.dmgMult || 1.0));
    damageEnemy(session, dmg, 'companion_rival', e.x, e.y, events, 0.7);
  } else if (comp.id === 'shrineGuard') {
    p.talismanShield += comp.shieldLayers || 1;
    p.hp = Math.min(p.maxHp, p.hp + (comp.hpHeal || 25));
  } else if (comp.id === 'gatherer') {
    p.hp = Math.min(p.maxHp, p.hp + (comp.hpHeal || 35));
    p.qi = Math.min(p.maxQi, p.qi + (comp.qiHeal || 30));
    p.dashCooldown = Math.max(0, p.dashCooldown - 0.8);
  }

  return { ok: true, companion: comp, events };
}

function finishCombat(session, result, events) {
  session.active = false;
  session.result = result;
  session.projectiles.length = 0;
  session.telegraphs.length = 0;
  session.hazards.length = 0;
  session.player.vx = 0;
  session.player.vy = 0;
  session.player.windup = 0;
  session.player.windupArt = null;
  session.player.aim = null;
  session.player.dashTimer = 0;
  session.player.iframes = 0;
  session.enemy.vx = 0;
  session.enemy.vy = 0;
  session.enemy.lunge = null;
  session.enemy.counterStanceTime = 0;
  session.enemy.state = result === 'win' ? 'defeat' : 'idle';
  events.push({
    type: 'combat_end',
    mode: session.mode,
    result,
  });
}

function advanceGauntletWave(session, events) {
  const clearedWave = session.waveIndex;
  const nextWave = clearedWave + 1;
  const nextEnemyId = session.gauntletWaves[nextWave - 1];
  const preset = ENEMY_PRESETS[nextEnemyId] || ENEMY_PRESETS.golem;
  const p = session.player;

  const hpHeal = Math.min(GAUNTLET_WAVE_HP_HEAL, Math.max(0, p.maxHp - p.hp));
  const qiHeal = Math.min(GAUNTLET_WAVE_QI_HEAL, Math.max(0, p.maxQi - p.qi));
  p.hp = Math.min(p.maxHp, p.hp + GAUNTLET_WAVE_HP_HEAL);
  p.qi = Math.min(p.maxQi, p.qi + GAUNTLET_WAVE_QI_HEAL);
  p.windup = 0;
  p.windupArt = null;
  p.aim = null;

  session.projectiles.length = 0;
  session.telegraphs.length = 0;
  session.hazards.length = 0;
  session.waveIndex = nextWave;
  session.waveTransition = GAUNTLET_TRANSITION_TIME;
  session.enemyId = preset.id;
  session.enemyName = preset.name;

  const ePos = clampPos(preset.defaultPos.x, preset.defaultPos.y, session.bounds);
  session.enemy = buildEnemyState(
    preset,
    ePos,
    p,
    session.difficulty === 'challenge',
    false,
    true,
    session.time + GAUNTLET_TRANSITION_TIME,
  );

  events.push({
    type: 'wave_clear',
    clearedWave,
    nextWave,
    nextEnemyId: preset.id,
    nextEnemyName: preset.name,
    hpHeal: Math.round(hpHeal),
    qiHeal: Math.round(qiHeal),
  });
}

function damagePlayer(session, rawDamage, artId, hitX, hitY, events) {
  const p = session.player;
  if (p.iframes > EPS) {
    triggerPerfectDodge(session, events);
    events.push({ type: 'dodge_near', x: p.x, y: p.y });
    return;
  }
  if (p.talismanShield > 0) {
    p.talismanShield -= 1;
    events.push({
      type: 'ward_block',
      target: 'player',
      source: 'talisman',
      x: hitX,
      y: hitY,
    });
    return;
  }
  if (p.earthShield > EPS) {
    p.earthShield = 0;
    events.push({
      type: 'ward_block',
      target: 'player',
      source: 'earth',
      x: hitX,
      y: hitY,
    });
    return;
  }
  if (p.wardActive) {
    p.wardActive = false;
    events.push({
      type: 'ward_block',
      target: 'player',
      source: 'charm',
      x: hitX,
      y: hitY,
    });
    return;
  }

  const diffMult = session.difficulty === 'challenge' ? 1.15 : 1.0;
  const scaled = rawDamage * diffMult;
  const reduced = Math.max(1, Math.round(scaled * (1 - (p.damageReduction || 0))));
  const actual = Math.min(reduced, p.hp);
  p.hp = Math.max(0, p.hp - actual);
  events.push({
    type: 'hit',
    target: 'player',
    artId,
    damage: actual,
    x: hitX,
    y: hitY,
  });
  if (p.hp <= 0) {
    finishCombat(session, 'lose', events);
  }
}

function spawnEnemyProjectile(session, { artId, angle, speed, damage, radius, maxAge = 2.8 }, events) {
  const e = session.enemy;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const sx = e.x + ux * MUZZLE_OFFSET;
  const sy = e.y + uy * MUZZLE_OFFSET;
  const id = 'p' + session.nextProjId++;
  session.projectiles.push({
    id,
    owner: 'enemy',
    artId,
    x: sx,
    y: sy,
    vx: ux * speed,
    vy: uy * speed,
    angle,
    radius,
    damage,
    pierce: false,
    aoeRadius: 0,
    stagger: 0,
    evolved: false,
    age: 0,
    maxAge,
    traveled: 0,
    targetDist: Infinity,
    hitEnemy: false,
    nearTriggered: false,
  });
  events.push({
    type: 'projectile_spawn',
    owner: 'enemy',
    artId,
    id,
    x: sx,
    y: sy,
    angle,
  });
}

function damageEnemy(session, baseDamage, artId, hitX, hitY, events, staggerDuration = 0) {
  const e = session.enemy;
  const p = session.player;
  const deb = e.debuffs;
  const comboBoost = 1 + (p.comboMultBonus || 0);
  let totalDamage = baseDamage;
  let forceBreakShield = false;
  let extraStagger = 0;
  let counterBroken = false;

  if (e.counterStanceTime > EPS) {
    const breaksCounter =
      artId === 'metal' ||
      artId === 'earth' ||
      artId === 'thunder_talisman' ||
      artId === 'companion_rival';
    if (breaksCounter) {
      e.counterStanceTime = 0;
      counterBroken = true;
      deb.sundered = SUNDERED_DURATION;
      extraStagger = Math.max(extraStagger, 1.4);
      events.push({ type: 'shield_break', source: 'counter_break', x: e.x, y: e.y });
      events.push({ type: 'hitstop', duration: 0.035 });
    } else {
      totalDamage = Math.max(1, Math.round(totalDamage * 0.5));
      e.counterStanceTime = 0;
      e.state = 'cast';
      const riposteAngle = Math.atan2(p.y - e.y, p.x - e.x);
      spawnEnemyProjectile(
        session,
        { artId: 'rival_riposte', angle: riposteAngle, speed: 760, damage: 22, radius: 22, maxAge: 2.0 },
        events,
      );
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'rival_riposte', x: e.x, y: e.y, angle: riposteAngle });
    }
  }

  const wasSundered = deb.sundered > EPS;
  if (wasSundered) {
    totalDamage = Math.round(totalDamage * 1.15);
  }

  // 4 Elemental Combos (amplified by heart-blade comboMultBonus!)
  if (artId === 'fire' && (deb.entangled > EPS || e.staggerTime > EPS)) {
    const bonusDamage = Math.round(baseDamage * 0.5 * comboBoost);
    totalDamage += bonusDamage;
    deb.entangled = 0;
    events.push({
      type: 'combo',
      comboType: 'wood-fire',
      kind: 'wood_fire',
      label: '木生火',
      bonusDamage,
      x: hitX,
      y: hitY,
    });
    events.push({ type: 'hitstop', duration: 0.035 });
  } else if ((artId === 'metal' || artId === 'thunder_talisman') && deb.soaked > EPS) {
    const bonusDamage = Math.round(baseDamage * 0.45 * comboBoost);
    totalDamage += bonusDamage;
    deb.soaked = 0;
    forceBreakShield = true;
    events.push({
      type: 'combo',
      comboType: 'water-metal',
      kind: 'water_metal',
      label: '水引金',
      bonusDamage,
      x: hitX,
      y: hitY,
    });
    events.push({ type: 'hitstop', duration: 0.035 });
  } else if ((artId === 'sword' || artId === 'spear' || artId === 'saber') && wasSundered) {
    const bonusDamage = Math.round(baseDamage * 0.35 * comboBoost);
    totalDamage += bonusDamage;
    deb.sundered = 0;
    events.push({
      type: 'combo',
      comboType: 'earth-blade',
      kind: 'earth_blade',
      label: '厚土承锋',
      bonusDamage,
      x: hitX,
      y: hitY,
    });
    events.push({ type: 'hitstop', duration: 0.035 });
  } else if ((artId === 'water' && deb.scorched > EPS) || (artId === 'fire' && deb.soaked > EPS)) {
    const bonusDamage = Math.round(baseDamage * 0.25 * comboBoost);
    totalDamage += bonusDamage;
    if (artId === 'water') deb.scorched = 0;
    else deb.soaked = 0;
    extraStagger = Math.max(extraStagger, 1.0);
    const kx = e.x - p.x;
    const ky = e.y - p.y;
    const kd = Math.hypot(kx, ky) || 1;
    const pushed = clampPos(e.x + (kx / kd) * 55, e.y + (ky / kd) * 55, session.bounds);
    e.x = pushed.x;
    e.y = pushed.y;
    events.push({
      type: 'combo',
      comboType: 'water-fire',
      kind: 'water_fire',
      label: '水火激荡',
      bonusDamage,
      x: hitX,
      y: hitY,
    });
    events.push({ type: 'hitstop', duration: 0.035 });
  }

  if (artId === 'wood') deb.entangled = ENTANGLED_DURATION;
  if (artId === 'water') deb.soaked = SOAKED_DURATION;
  if (artId === 'fire') deb.scorched = SCORCHED_DURATION;
  if (artId === 'earth' || artId === 'companion_rival') deb.sundered = SUNDERED_DURATION;

  let hpDamage = totalDamage;
  let shieldBrokenNow = false;
  if (e.shield > 0) {
    const isBreaker =
      artId === 'metal' ||
      artId === 'spear' ||
      artId === 'thunder_talisman' ||
      artId === 'companion_rival';
    const breakMult = (isBreaker ? 2.0 : 1.0) * (1 + (p.shieldBreakBonus || 0));
    const shieldDamage = forceBreakShield ? e.shield : Math.round(totalDamage * breakMult);

    if (shieldDamage >= e.shield) {
      const consumedBase = forceBreakShield ? 0 : Math.ceil(e.shield / breakMult);
      e.shield = 0;
      shieldBrokenNow = true;
      deb.sundered = SUNDERED_DURATION;
      hpDamage = Math.max(0, totalDamage - consumedBase);
      events.push({ type: 'shield_break', x: e.x, y: e.y });
      events.push({ type: 'hitstop', duration: 0.035 });
    } else {
      e.shield -= shieldDamage;
      hpDamage = Math.max(1, Math.round(totalDamage * 0.2));
    }
  }

  const actual = Math.min(hpDamage, e.hp);
  e.hp = Math.max(0, e.hp - actual);
  e.hitFlash = 0.16;
  events.push({
    type: 'hit',
    target: 'enemy',
    artId,
    damage: actual,
    x: hitX,
    y: hitY,
  });

  if (
    (session.enemyId === 'wolf' || session.enemyId === 'secret-guardian') &&
    !e.enraged &&
    e.hp > 0 &&
    e.hp < e.maxHp * 0.5
  ) {
    e.enraged = true;
    if (session.enemyId === 'secret-guardian' && !e.enrageShieldRestored) {
      e.enrageShieldRestored = true;
      e.shield = Math.min(e.maxShield, e.shield + 30);
    }
  }
  if (session.enemyId === 'tide-boss' && e.phase === 1 && e.hp > 0 && e.hp < e.maxHp * 0.55) {
    e.phase = 2;
    e.enraged = true;
    e.lunge = null;
    session.telegraphs.length = 0;
    e.patternIndex = 0;
    e.nextActionAt = session.time + 0.55;
    events.push({ type: 'boss_phase2', x: e.x, y: e.y });
    events.push({ type: 'hitstop', duration: 0.05 });
  }

  const rawStagger = Math.max(
    staggerDuration * e.staggerResist,
    extraStagger,
    shieldBrokenNow ? 1.2 : 0,
    counterBroken ? 1.4 : 0,
  );

  if (rawStagger > 0 && e.hp > 0) {
    e.staggerTime = Math.max(e.staggerTime, rawStagger);
    e.state = 'stagger';
    e.lunge = null;
    session.telegraphs.length = 0;
    e.nextActionAt = Math.max(e.nextActionAt + rawStagger, session.time + rawStagger);
    events.push({
      type: 'stagger',
      target: 'enemy',
      duration: rawStagger,
      x: e.x,
      y: e.y,
    });
  }

  if (e.hp <= 0) {
    if (
      (session.mode === 'gauntlet' || session.mode === 'master-gauntlet') &&
      session.waveIndex < session.totalWaves
    ) {
      advanceGauntletWave(session, events);
    } else {
      finishCombat(session, 'win', events);
    }
  }
}

function stepPlayerMovement(session, moveX, moveY, events) {
  const p = session.player;
  const e = session.enemy;

  p.dashCooldown = p.dashCooldown > FIXED_DT + EPS ? p.dashCooldown - FIXED_DT : 0;
  p.iframes = p.iframes > FIXED_DT + EPS ? p.iframes - FIXED_DT : 0;
  p.perfectDodgeFlash =
    p.perfectDodgeFlash > FIXED_DT + EPS ? p.perfectDodgeFlash - FIXED_DT : 0;

  let dx = 0;
  let dy = 0;
  let moveSpeed = p.speed;

  if (p.dashTimer > EPS && p.dashDir) {
    p.dashTimer = p.dashTimer > FIXED_DT + EPS ? p.dashTimer - FIXED_DT : 0;
    dx = p.dashDir.x;
    dy = p.dashDir.y;
    moveSpeed = p.speed * DASH_SPEED_MULT;
    if (p.dashTimer <= EPS) p.dashDir = null;
  } else {
    dx = Number.isFinite(moveX) ? moveX : 0;
    dy = Number.isFinite(moveY) ? moveY : 0;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
  }

  if (Math.hypot(dx, dy) > EPS) {
    const nextX = p.x + dx * moveSpeed * FIXED_DT;
    const nextY = p.y + dy * moveSpeed * FIXED_DT;
    let clamped = clampPos(nextX, nextY, session.bounds);

    if (!e.lunge && p.iframes <= EPS) {
      const rx = clamped.x - e.x;
      const ry = clamped.y - e.y;
      const dist = Math.hypot(rx, ry);
      if (dist < MIN_ACTOR_GAP) {
        if (dist <= EPS) {
          clamped = clampPos(e.x, e.y + MIN_ACTOR_GAP, session.bounds);
        } else {
          clamped = clampPos(
            e.x + (rx / dist) * MIN_ACTOR_GAP,
            e.y + (ry / dist) * MIN_ACTOR_GAP,
            session.bounds,
          );
        }
      }
    }

    p.vx = (clamped.x - p.x) / FIXED_DT;
    p.vy = (clamped.y - p.y) / FIXED_DT;
    p.x = clamped.x;
    p.y = clamped.y;
    if (p.windup <= EPS && Math.abs(dx) > 0.05) {
      p.facing = Math.sign(dx);
    }
  } else {
    p.vx = 0;
    p.vy = 0;
  }

  if ((p.dashTimer > EPS || p.iframes > EPS) && !p.dashPerfectTriggered) {
    if (isPlayerInsideActiveDanger(session)) {
      triggerPerfectDodge(session, events);
    }
  }
}

function stepPlayerCast(session, events) {
  const p = session.player;
  p.qi = Math.min(p.maxQi, p.qi + p.qiRate * FIXED_DT);
  if (p.hpRegenPerSec > EPS && p.hp > 0 && p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + p.hpRegenPerSec * FIXED_DT);
  }
  p.castAge += FIXED_DT;
  p.earthShield = p.earthShield > FIXED_DT + EPS ? p.earthShield - FIXED_DT : 0;
  p.talismanCooldown = p.talismanCooldown > FIXED_DT + EPS ? p.talismanCooldown - FIXED_DT : 0;
  p.companionCooldown = p.companionCooldown > FIXED_DT + EPS ? p.companionCooldown - FIXED_DT : 0;

  for (const slot of session.slots) {
    if (slot.cooldown > EPS) {
      slot.cooldown = slot.cooldown > FIXED_DT + EPS ? slot.cooldown - FIXED_DT : 0;
    }
  }
  const activeSlotObj = session.slots[session.activeSlot];
  p.cooldown = activeSlotObj ? activeSlotObj.cooldown : 0;
  p.maxCooldown = activeSlotObj ? activeSlotObj.maxCooldown : 0;

  if (p.windup <= EPS) return;
  p.windup = p.windup > FIXED_DT + EPS ? p.windup - FIXED_DT : 0;
  if (p.windup > EPS) return;

  const art = p.windupArt || session.art;
  const aim = p.aim || { x: p.x + p.facing * 240, y: p.y };
  const dx = aim.x - p.x;
  const dy = aim.y - p.y;
  const distToAim = Math.hypot(dx, dy);
  const angle = distToAim > EPS ? Math.atan2(dy, dx) : p.castAngle;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  if (Math.abs(ux) > EPS) p.facing = Math.sign(ux);

  const sx = p.x + ux * MUZZLE_OFFSET;
  const sy = p.y + uy * MUZZLE_OFFSET;

  if (art.shieldDuration > 0) {
    p.earthShield = art.shieldDuration;
  }

  const spawnOne = (projAngle, dmg, speedMult = 1) => {
    const px = Math.cos(projAngle);
    const py = Math.sin(projAngle);
    const id = 'p' + session.nextProjId++;
    session.projectiles.push({
      id,
      owner: 'player',
      artId: art.id,
      x: p.x + px * MUZZLE_OFFSET,
      y: p.y + py * MUZZLE_OFFSET,
      vx: px * art.speed * speedMult,
      vy: py * art.speed * speedMult,
      angle: projAngle,
      radius: art.radius,
      damage: dmg,
      pierce: art.pierce,
      aoeRadius: art.aoeRadius,
      stagger: art.stagger,
      evolved: Boolean(art.evolved),
      age: 0,
      maxAge: 2.8,
      traveled: 0,
      targetDist: art.aoeRadius > 0 ? Math.max(80, distToAim - MUZZLE_OFFSET) : Infinity,
      hitEnemy: false,
      nearTriggered: false,
    });
    events.push({
      type: 'projectile_spawn',
      owner: 'player',
      artId: art.id,
      id,
      x: sx,
      y: sy,
      angle: projAngle,
    });
  };

  spawnOne(angle, art.damage, 1);

  if (art.id === 'sword' && art.evolved) {
    spawnOne(angle + 0.14, Math.round(art.damage * 0.4), 1.05);
  }

  p.aim = null;
  p.windupArt = null;
}

function pushTelegraph(session, tg, events) {
  const id = 't' + session.nextTelegraphId++;
  const windupMult = session.difficulty === 'challenge' ? 0.85 : 1.0;
  const duration = Number((tg.duration * windupMult).toFixed(3));
  session.telegraphs.push({
    id,
    elapsed: 0,
    progress: 0,
    ...tg,
    duration,
  });
  events.push({
    type: 'telegraph',
    kind: tg.kind,
    x: tg.x,
    y: tg.y,
    targetX: tg.targetX,
    targetY: tg.targetY,
    radius: tg.radius,
  });
}

function spawnEnemyTelegraph(session, events) {
  const e = session.enemy;
  const p = session.player;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const dist = Math.hypot(dx, dy);
  const angle = dist > EPS ? Math.atan2(dy, dx) : Math.PI;
  if (Math.abs(dx) > EPS) e.facing = Math.sign(dx);

  e.state = 'telegraph';
  e.castAngle = angle;

  const id = session.enemyId;
  const cycle = e.patternIndex;
  e.patternIndex += 1;

  if (id === 'master') {
    const length = 760;
    pushTelegraph(
      session,
      {
        kind: 'line',
        attackType: 'master_sword',
        x: e.x,
        y: e.y,
        targetX: e.x + Math.cos(angle) * length,
        targetY: e.y + Math.sin(angle) * length,
        angle,
        radius: 26,
        length,
        duration: 0.85,
      },
      events,
    );
    return;
  }

  if (id === 'master-adv') {
    if (cycle % 2 === 0) {
      const length = 540;
      pushTelegraph(
        session,
        {
          kind: 'fan',
          attackType: 'master_fan',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 28,
          length,
          duration: 0.8,
        },
        events,
      );
    } else {
      const length = 760;
      pushTelegraph(
        session,
        {
          kind: 'line',
          attackType: 'master_cross',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 28,
          length,
          duration: 0.72,
        },
        events,
      );
    }
    return;
  }

  if (id === 'master-peak') {
    const step = cycle % 3;
    if (step === 0) {
      const length = 780;
      for (const l of [
        { off: 0, duration: 0.72 },
        { off: -0.17, duration: 0.88 },
        { off: 0.17, duration: 1.04 },
      ]) {
        const a = angle + l.off;
        pushTelegraph(
          session,
          {
            kind: 'line',
            attackType: 'peak_triple_sword',
            x: e.x,
            y: e.y,
            targetX: e.x + Math.cos(a) * length,
            targetY: e.y + Math.sin(a) * length,
            angle: a,
            radius: 26,
            length,
            duration: l.duration,
          },
          events,
        );
      }
      return;
    }
    if (step === 1) {
      const dest = clampPos(p.x, p.y, session.bounds);
      pushTelegraph(
        session,
        {
          kind: 'circle',
          attackType: 'peak_radial_bloom',
          x: e.x,
          y: e.y,
          targetX: dest.x,
          targetY: dest.y,
          angle,
          radius: 82,
          length: Math.hypot(dest.x - e.x, dest.y - e.y),
          duration: 0.82,
        },
        events,
      );
      return;
    }
    e.shield = Math.min(e.maxShield, e.shield + 25);
    const length = 760;
    pushTelegraph(
      session,
      {
        kind: 'line',
        attackType: 'master_cross',
        x: e.x,
        y: e.y,
        targetX: e.x + Math.cos(angle) * length,
        targetY: e.y + Math.sin(angle) * length,
        angle,
        radius: 28,
        length,
        duration: 0.68,
      },
      events,
    );
    return;
  }

  if (id === 'rival') {
    const step = cycle % 3;
    if (step === 0) {
      const dashLen = clamp(dist + 85, 220, 420);
      const dest = clampPos(e.x + Math.cos(angle) * dashLen, e.y + Math.sin(angle) * dashLen, session.bounds);
      pushTelegraph(
        session,
        {
          kind: 'line',
          attackType: 'rival_dash',
          x: e.x,
          y: e.y,
          targetX: dest.x,
          targetY: dest.y,
          angle: Math.atan2(dest.y - e.y, dest.x - e.x),
          radius: 34,
          length: Math.hypot(dest.x - e.x, dest.y - e.y),
          duration: 0.68,
        },
        events,
      );
      return;
    }
    if (step === 1) {
      const length = 540;
      pushTelegraph(
        session,
        {
          kind: 'fan',
          attackType: 'rival_wave',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 28,
          length,
          duration: 0.72,
        },
        events,
      );
      return;
    }
    e.counterStanceTime = 1.4;
    e.state = 'counter';
    e.nextActionAt = session.time + 1.75;
    events.push({
      type: 'telegraph',
      kind: 'circle',
      x: e.x,
      y: e.y,
      targetX: e.x,
      targetY: e.y,
      radius: 56,
    });
    return;
  }

  if (id === 'wolf') {
    const step = cycle % 3;
    if (step === 1) {
      const length = 460;
      pushTelegraph(
        session,
        {
          kind: 'fan',
          attackType: 'wolf_fan',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 28,
          length,
          duration: e.enraged ? 0.7 : 0.9,
        },
        events,
      );
      return;
    }
    if (step === 2 && e.enraged) {
      const dest = clampPos(p.x, p.y, session.bounds);
      pushTelegraph(
        session,
        {
          kind: 'circle',
          attackType: 'wolf_slam',
          x: e.x,
          y: e.y,
          targetX: dest.x,
          targetY: dest.y,
          angle,
          radius: 68,
          length: Math.hypot(dest.x - e.x, dest.y - e.y),
          duration: 0.68,
        },
        events,
      );
      return;
    }
    const dashLen = clamp(dist + 70, 200, 400);
    const dest = clampPos(e.x + Math.cos(angle) * dashLen, e.y + Math.sin(angle) * dashLen, session.bounds);
    pushTelegraph(
      session,
      {
        kind: 'line',
        attackType: 'wolf_lunge',
        x: e.x,
        y: e.y,
        targetX: dest.x,
        targetY: dest.y,
        angle: Math.atan2(dest.y - e.y, dest.x - e.x),
        radius: 36,
        length: Math.hypot(dest.x - e.x, dest.y - e.y),
        duration: e.enraged ? 0.66 : 0.85,
      },
      events,
    );
    return;
  }

  if (id === 'rogue') {
    if (cycle % 2 === 0) {
      const dashLen = clamp(dist + 90, 220, 420);
      const dest = clampPos(e.x + Math.cos(angle) * dashLen, e.y + Math.sin(angle) * dashLen, session.bounds);
      pushTelegraph(
        session,
        {
          kind: 'line',
          attackType: 'rogue_dash',
          x: e.x,
          y: e.y,
          targetX: dest.x,
          targetY: dest.y,
          angle: Math.atan2(dest.y - e.y, dest.x - e.x),
          radius: 32,
          length: Math.hypot(dest.x - e.x, dest.y - e.y),
          duration: 0.72,
        },
        events,
      );
    } else {
      const length = 500;
      pushTelegraph(
        session,
        {
          kind: 'fan',
          attackType: 'rogue_blades',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 26,
          length,
          duration: 0.78,
        },
        events,
      );
    }
    return;
  }

  if (id === 'golem') {
    const step = cycle % 3;
    if (step === 0) {
      const dest = clampPos(p.x, p.y, session.bounds);
      pushTelegraph(
        session,
        {
          kind: 'circle',
          attackType: 'golem_slam',
          x: e.x,
          y: e.y,
          targetX: dest.x,
          targetY: dest.y,
          angle,
          radius: 82,
          length: Math.hypot(dest.x - e.x, dest.y - e.y),
          duration: 0.95,
        },
        events,
      );
    } else if (step === 1) {
      const length = 780;
      pushTelegraph(
        session,
        {
          kind: 'line',
          attackType: 'golem_beam',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 30,
          length,
          duration: 0.9,
        },
        events,
      );
    } else {
      e.shield = Math.min(e.maxShield, e.shield + 28);
      pushTelegraph(
        session,
        {
          kind: 'circle',
          attackType: 'golem_slam',
          x: e.x,
          y: e.y,
          targetX: e.x,
          targetY: e.y,
          angle,
          radius: 105,
          length: 0,
          duration: 0.85,
        },
        events,
      );
    }
    return;
  }

  if (id === 'serpent') {
    const step = cycle % 3;
    if (step === 0) {
      const length = 760;
      pushTelegraph(
        session,
        {
          kind: 'line',
          attackType: 'serpent_wave',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 30,
          length,
          duration: 0.8,
        },
        events,
      );
    } else if (step === 1) {
      const length = 480;
      pushTelegraph(
        session,
        {
          kind: 'fan',
          attackType: 'serpent_burst',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 28,
          length,
          duration: 0.85,
        },
        events,
      );
    } else {
      const dest = clampPos(p.x, p.y, session.bounds);
      pushTelegraph(
        session,
        {
          kind: 'circle',
          attackType: 'serpent_ambush',
          x: e.x,
          y: e.y,
          targetX: dest.x,
          targetY: dest.y,
          angle,
          radius: 72,
          length: Math.hypot(dest.x - e.x, dest.y - e.y),
          duration: 0.85,
        },
        events,
      );
    }
    return;
  }

  // 10th Enemy: 镇脉玄冰古傀 (secret-guardian)
  if (id === 'secret-guardian') {
    const step = cycle % 3;
    const speedUp = e.enraged ? 0.82 : 1.0;
    if (step === 0) {
      // 玄冰震地圆环 (when enraged: twin staggered frost circles!)
      const dest = clampPos(p.x, p.y, session.bounds);
      pushTelegraph(
        session,
        {
          kind: 'circle',
          attackType: 'guardian_frost_ring',
          x: e.x,
          y: e.y,
          targetX: dest.x,
          targetY: dest.y,
          angle,
          radius: 88,
          length: Math.hypot(dest.x - e.x, dest.y - e.y),
          duration: 0.88 * speedUp,
        },
        events,
      );
      if (e.enraged) {
        const dest2 = clampPos(p.x + p.facing * 95, p.y, session.bounds);
        pushTelegraph(
          session,
          {
            kind: 'circle',
            attackType: 'guardian_frost_ring',
            x: e.x,
            y: e.y,
            targetX: dest2.x,
            targetY: dest2.y,
            angle,
            radius: 78,
            length: Math.hypot(dest2.x - e.x, dest2.y - e.y),
            duration: 1.15 * speedUp,
          },
          events,
        );
      }
      return;
    }
    if (step === 1) {
      // 六向寒晶放射
      const length = 540;
      pushTelegraph(
        session,
        {
          kind: 'fan',
          attackType: 'guardian_shards',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 30,
          length,
          duration: 0.85 * speedUp,
        },
        events,
      );
      return;
    }
    // 寒锋直线冲刺
    const dashLen = clamp(dist + 90, 220, 420);
    const dest = clampPos(e.x + Math.cos(angle) * dashLen, e.y + Math.sin(angle) * dashLen, session.bounds);
    pushTelegraph(
      session,
      {
        kind: 'line',
        attackType: 'guardian_charge',
        x: e.x,
        y: e.y,
        targetX: dest.x,
        targetY: dest.y,
        angle: Math.atan2(dest.y - e.y, dest.x - e.x),
        radius: 38,
        length: Math.hypot(dest.x - e.x, dest.y - e.y),
        duration: 0.74 * speedUp,
      },
      events,
    );
    return;
  }

  // 11th Enemy: 碧瘴毒蟾 (venom-toad)
  if (id === 'venom-toad') {
    const step = cycle % 3;
    if (step === 0) {
      // 毒潭喷吐 -> spawns 5.5s ground venom puddle
      const dest = clampPos(p.x, p.y, session.bounds);
      pushTelegraph(
        session,
        {
          kind: 'circle',
          attackType: 'toad_venom_spit',
          x: e.x,
          y: e.y,
          targetX: dest.x,
          targetY: dest.y,
          angle,
          radius: 78,
          length: Math.hypot(dest.x - e.x, dest.y - e.y),
          duration: 0.85,
        },
        events,
      );
      return;
    }
    if (step === 1) {
      // 毒舌突刺
      const length = 560;
      pushTelegraph(
        session,
        {
          kind: 'line',
          attackType: 'toad_tongue',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 26,
          length,
          duration: 0.68,
        },
        events,
      );
      return;
    }
    // 跃起震地圆环
    const dest = clampPos(p.x, p.y, session.bounds);
    pushTelegraph(
      session,
      {
        kind: 'circle',
        attackType: 'toad_leap_slam',
        x: e.x,
        y: e.y,
        targetX: dest.x,
        targetY: dest.y,
        angle,
        radius: 102,
        length: Math.hypot(dest.x - e.x, dest.y - e.y),
        duration: 0.88,
      },
      events,
    );
    return;
  }

  // 12th Enemy: 幽影剑客 (shadow-assassin)
  if (id === 'shadow-assassin') {
    const step = cycle % 3;
    if (step === 0) {
      // 暗影瞬移至玩家背后 + 0.55s 疾斩红线
      const fromX = e.x;
      const fromY = e.y;
      const dest = clampPos(p.x - (p.facing || 1) * 115, p.y, session.bounds);
      e.x = dest.x;
      e.y = dest.y;
      const slashAngle = Math.atan2(p.y - e.y, p.x - e.x);
      if (Math.abs(p.x - e.x) > 2) e.facing = Math.sign(p.x - e.x);
      events.push({
        type: 'shadow_blink',
        fromX,
        fromY,
        toX: e.x,
        toY: e.y,
      });
      const lungeTarget = clampPos(
        p.x + Math.cos(slashAngle) * 75,
        p.y + Math.sin(slashAngle) * 75,
        session.bounds,
      );
      pushTelegraph(
        session,
        {
          kind: 'line',
          attackType: 'assassin_slash',
          x: e.x,
          y: e.y,
          targetX: lungeTarget.x,
          targetY: lungeTarget.y,
          angle: Math.atan2(lungeTarget.y - e.y, lungeTarget.x - e.x),
          radius: 34,
          length: Math.hypot(lungeTarget.x - e.x, lungeTarget.y - e.y),
          duration: 0.55,
        },
        events,
      );
      return;
    }
    if (step === 1) {
      // 五向暗镖扇射
      const length = 500;
      pushTelegraph(
        session,
        {
          kind: 'fan',
          attackType: 'assassin_dart_fan',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 26,
          length,
          duration: 0.72,
        },
        events,
      );
      return;
    }
    // 高频双连影斩
    const length = 640;
    for (const [idx, dur] of [
      [0, 0.58],
      [1, 0.86],
    ]) {
      const a = angle + (idx === 1 ? 0.1 : -0.06);
      pushTelegraph(
        session,
        {
          kind: 'line',
          attackType: 'assassin_twin_strike',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(a) * length,
          targetY: e.y + Math.sin(a) * length,
          angle: a,
          radius: 24,
          length,
          duration: dur,
        },
        events,
      );
    }
    return;
  }

  // 13th Enemy: 江雾残煞 (ferry-remnant)
  if (id === 'ferry-remnant') {
    const step = cycle % 3;
    if (step === 0) {
      // 快发水箭三连
      const length = 760;
      pushTelegraph(
        session,
        {
          kind: 'line',
          attackType: 'remnant_triple_bolt',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 28,
          length,
          duration: 0.68,
        },
        events,
      );
      return;
    }
    if (step === 1) {
      // 雾环震荡
      const dest = clampPos(p.x, p.y, session.bounds);
      pushTelegraph(
        session,
        {
          kind: 'circle',
          attackType: 'remnant_mist_ring',
          x: e.x,
          y: e.y,
          targetX: dest.x,
          targetY: dest.y,
          angle,
          radius: 86,
          length: Math.hypot(dest.x - e.x, dest.y - e.y),
          duration: 0.82,
        },
        events,
      );
      return;
    }
    // 潮涌突袭
    const dashLen = clamp(dist + 80, 220, 400);
    const dest = clampPos(e.x + Math.cos(angle) * dashLen, e.y + Math.sin(angle) * dashLen, session.bounds);
    pushTelegraph(
      session,
      {
        kind: 'line',
        attackType: 'remnant_surge',
        x: e.x,
        y: e.y,
        targetX: dest.x,
        targetY: dest.y,
        angle: Math.atan2(dest.y - e.y, dest.x - e.x),
        radius: 34,
        length: Math.hypot(dest.x - e.x, dest.y - e.y),
        duration: 0.68,
      },
      events,
    );
    return;
  }

  if (id === 'tide-boss') {
    const step = cycle % 3;
    if (e.phase === 2) {
      if (step === 0) {
        const safeCenter = clampPos((p.x + 640) * 0.5, (p.y + 470) * 0.5, {
          minX: session.bounds.minX + 120,
          maxX: session.bounds.maxX - 120,
          minY: session.bounds.minY + 60,
          maxY: session.bounds.maxY - 60,
        });
        pushTelegraph(
          session,
          {
            kind: 'safe-ring',
            attackType: 'boss_safe_ring',
            x: e.x,
            y: e.y,
            targetX: safeCenter.x,
            targetY: safeCenter.y,
            angle,
            radius: 135,
            length: 0,
            duration: 1.35,
          },
          events,
        );
        return;
      }
      if (step === 1) {
        const length = 780;
        pushTelegraph(
          session,
          {
            kind: 'line',
            attackType: 'boss_cross_beam',
            x: e.x,
            y: e.y,
            targetX: e.x + Math.cos(angle) * length,
            targetY: e.y + Math.sin(angle) * length,
            angle,
            radius: 32,
            length,
            duration: 0.68,
          },
          events,
        );
        return;
      }
      const dashLen = clamp(dist + 80, 220, 420);
      const dest = clampPos(e.x + Math.cos(angle) * dashLen, e.y + Math.sin(angle) * dashLen, session.bounds);
      pushTelegraph(
        session,
        {
          kind: 'line',
          attackType: 'boss_lunge',
          x: e.x,
          y: e.y,
          targetX: dest.x,
          targetY: dest.y,
          angle: Math.atan2(dest.y - e.y, dest.x - e.x),
          radius: 40,
          length: Math.hypot(dest.x - e.x, dest.y - e.y),
          duration: 0.66,
        },
        events,
      );
      return;
    }

    if (step === 0) {
      const length = 780;
      pushTelegraph(
        session,
        {
          kind: 'line',
          attackType: 'boss_tide_lance',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 30,
          length,
          duration: 0.85,
        },
        events,
      );
    } else if (step === 1) {
      const length = 540;
      pushTelegraph(
        session,
        {
          kind: 'fan',
          attackType: 'boss_tide_fan',
          x: e.x,
          y: e.y,
          targetX: e.x + Math.cos(angle) * length,
          targetY: e.y + Math.sin(angle) * length,
          angle,
          radius: 28,
          length,
          duration: 0.9,
        },
        events,
      );
    } else {
      const dest = clampPos(p.x, p.y, session.bounds);
      pushTelegraph(
        session,
        {
          kind: 'circle',
          attackType: 'boss_whirlpool',
          x: e.x,
          y: e.y,
          targetX: dest.x,
          targetY: dest.y,
          angle,
          radius: 85,
          length: Math.hypot(dest.x - e.x, dest.y - e.y),
          duration: 0.9,
        },
        events,
      );
    }
  }
}

function executeTelegraph(session, tg, events) {
  const e = session.enemy;
  const p = session.player;
  e.castAge = 0;

  const startLunge = (speed, damage, artId) => {
    e.state = 'lunge';
    const dx = tg.targetX - e.x;
    const dy = tg.targetY - e.y;
    const d = Math.hypot(dx, dy);
    const ux = d > EPS ? dx / d : Math.cos(tg.angle);
    const uy = d > EPS ? dy / d : Math.sin(tg.angle);
    e.lunge = {
      targetX: tg.targetX,
      targetY: tg.targetY,
      ux,
      uy,
      speed,
      radius: tg.radius,
      damage,
      artId,
      hitPlayer: false,
      closestDist: Infinity,
    };
    events.push({ type: 'cast_start', owner: 'enemy', artId, x: e.x, y: e.y, angle: tg.angle });
  };

  switch (tg.attackType) {
    case 'master_sword':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'sword', x: e.x, y: e.y, angle: tg.angle });
      spawnEnemyProjectile(session, { artId: 'sword', angle: tg.angle, speed: 680, damage: 20, radius: 22 }, events);
      e.nextActionAt = session.time + 2.85;
      return;

    case 'master_fan':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'sword', x: e.x, y: e.y, angle: tg.angle });
      for (const off of [-0.26, 0, 0.26]) {
        spawnEnemyProjectile(session, { artId: 'sword', angle: tg.angle + off, speed: 690, damage: 22, radius: 20 }, events);
      }
      e.nextActionAt = session.time + 2.15;
      return;

    case 'master_cross':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'saber', x: e.x, y: e.y, angle: tg.angle });
      spawnEnemyProjectile(session, { artId: 'saber', angle: tg.angle, speed: 740, damage: 26, radius: 26 }, events);
      spawnEnemyProjectile(session, { artId: 'sword', angle: tg.angle + 0.12, speed: 780, damage: 18, radius: 18 }, events);
      e.nextActionAt = session.time + 2.0;
      return;

    case 'peak_triple_sword':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'sword', x: e.x, y: e.y, angle: tg.angle });
      spawnEnemyProjectile(session, { artId: 'sword', angle: tg.angle, speed: 800, damage: 24, radius: 22 }, events);
      if (session.telegraphs.length === 0) {
        e.nextActionAt = session.time + 1.85;
      }
      return;

    case 'peak_radial_bloom': {
      e.state = 'cast';
      events.push({ type: 'aoe_blast', artId: 'metal', x: tg.targetX, y: tg.targetY, radius: tg.radius });
      const dist = Math.hypot(p.x - tg.targetX, p.y - tg.targetY);
      if (dist <= tg.radius + TARGET_HIT_RADIUS) {
        damagePlayer(session, 26, 'peak_radial_bloom', p.x, p.y, events);
      }
      for (let k = 0; k < 6; k += 1) {
        spawnEnemyProjectile(
          session,
          { artId: 'sword', angle: tg.angle + (k * Math.PI) / 3, speed: 560, damage: 20, radius: 18, maxAge: 2.3 },
          events,
        );
      }
      e.nextActionAt = session.time + 1.95;
      return;
    }

    case 'rival_dash':
      startLunge(860, 26, 'rival_dash');
      return;

    case 'rival_wave':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'saber', x: e.x, y: e.y, angle: tg.angle });
      for (const off of [-0.18, 0.18]) {
        spawnEnemyProjectile(session, { artId: 'saber', angle: tg.angle + off, speed: 720, damage: 22, radius: 24, maxAge: 2.3 }, events);
      }
      e.nextActionAt = session.time + 1.75;
      return;

    case 'wolf_fan': {
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'wolf_wind', x: e.x, y: e.y, angle: tg.angle });
      const speed = e.enraged ? 590 : 510;
      for (const off of [-0.28, 0, 0.28]) {
        spawnEnemyProjectile(session, { artId: 'wolf_wind', angle: tg.angle + off, speed, damage: 16, radius: 18, maxAge: 2.5 }, events);
      }
      e.nextActionAt = session.time + (e.enraged ? 1.4 : 2.05);
      return;
    }

    case 'wolf_slam': {
      e.state = 'lunge';
      e.x = tg.targetX;
      e.y = tg.targetY;
      const dist = Math.hypot(p.x - tg.targetX, p.y - tg.targetY);
      if (dist <= tg.radius + TARGET_HIT_RADIUS) {
        damagePlayer(session, 26, 'wolf_slam', p.x, p.y, events);
      } else if (dist <= tg.radius + DODGE_NEAR_RADIUS) {
        events.push({ type: 'dodge_near', x: p.x, y: p.y });
      }
      e.nextActionAt = session.time + 1.35;
      return;
    }

    case 'wolf_lunge':
      startLunge(e.enraged ? 860 : 720, e.enraged ? 28 : 24, 'wolf_lunge');
      return;

    case 'rogue_dash':
      startLunge(820, 26, 'rogue_dash');
      return;

    case 'rogue_blades':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'rogue_blade', x: e.x, y: e.y, angle: tg.angle });
      for (const off of [-0.14, 0.14]) {
        spawnEnemyProjectile(session, { artId: 'rogue_blade', angle: tg.angle + off, speed: 680, damage: 20, radius: 17, maxAge: 2.4 }, events);
      }
      e.nextActionAt = session.time + 1.75;
      return;

    case 'golem_slam': {
      e.state = 'lunge';
      const dist = Math.hypot(p.x - tg.targetX, p.y - tg.targetY);
      events.push({ type: 'aoe_blast', artId: 'earth', x: tg.targetX, y: tg.targetY, radius: tg.radius });
      if (dist <= tg.radius + TARGET_HIT_RADIUS) {
        damagePlayer(session, 30, 'golem_slam', p.x, p.y, events);
      } else if (dist <= tg.radius + DODGE_NEAR_RADIUS) {
        events.push({ type: 'dodge_near', x: p.x, y: p.y });
      }
      e.nextActionAt = session.time + 2.15;
      return;
    }

    case 'golem_beam':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'golem_beam', x: e.x, y: e.y, angle: tg.angle });
      spawnEnemyProjectile(session, { artId: 'golem_beam', angle: tg.angle, speed: 920, damage: 28, radius: 22, maxAge: 2.2 }, events);
      e.nextActionAt = session.time + 2.1;
      return;

    case 'serpent_wave':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'serpent_wave', x: e.x, y: e.y, angle: tg.angle });
      spawnEnemyProjectile(session, { artId: 'serpent_wave', angle: tg.angle, speed: 660, damage: 24, radius: 26, maxAge: 2.6 }, events);
      e.nextActionAt = session.time + 1.85;
      return;

    case 'serpent_burst':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'serpent_orb', x: e.x, y: e.y, angle: tg.angle });
      for (const off of [-0.42, -0.14, 0.14, 0.42]) {
        spawnEnemyProjectile(session, { artId: 'serpent_orb', angle: tg.angle + off, speed: 520, damage: 18, radius: 18, maxAge: 2.6 }, events);
      }
      e.nextActionAt = session.time + 1.95;
      return;

    case 'serpent_ambush': {
      e.state = 'lunge';
      e.x = tg.targetX;
      e.y = tg.targetY;
      const dist = Math.hypot(p.x - tg.targetX, p.y - tg.targetY);
      if (dist <= tg.radius + TARGET_HIT_RADIUS) {
        damagePlayer(session, 26, 'serpent_ambush', p.x, p.y, events);
      } else if (dist <= tg.radius + DODGE_NEAR_RADIUS) {
        events.push({ type: 'dodge_near', x: p.x, y: p.y });
      }
      e.nextActionAt = session.time + 1.9;
      return;
    }

    case 'guardian_frost_ring': {
      e.state = 'cast';
      events.push({ type: 'aoe_blast', artId: 'water', x: tg.targetX, y: tg.targetY, radius: tg.radius });
      const dist = Math.hypot(p.x - tg.targetX, p.y - tg.targetY);
      if (dist <= tg.radius + TARGET_HIT_RADIUS) {
        damagePlayer(session, 28, 'guardian_frost_ring', p.x, p.y, events);
      } else if (dist <= tg.radius + DODGE_NEAR_RADIUS) {
        events.push({ type: 'dodge_near', x: p.x, y: p.y });
      }
      if (session.telegraphs.length === 0) {
        e.nextActionAt = session.time + (e.enraged ? 1.45 : 1.9);
      }
      return;
    }

    case 'guardian_shards': {
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'guardian_shard', x: e.x, y: e.y, angle: tg.angle });
      const speed = e.enraged ? 620 : 540;
      for (let k = 0; k < 6; k += 1) {
        spawnEnemyProjectile(
          session,
          { artId: 'guardian_shard', angle: tg.angle + (k * Math.PI) / 3, speed, damage: 18, radius: 18, maxAge: 2.5 },
          events,
        );
      }
      e.nextActionAt = session.time + (e.enraged ? 1.5 : 1.95);
      return;
    }

    case 'guardian_charge':
      startLunge(e.enraged ? 880 : 800, 30, 'guardian_charge');
      return;

    case 'toad_venom_spit': {
      e.state = 'cast';
      events.push({ type: 'aoe_blast', artId: 'wood', x: tg.targetX, y: tg.targetY, radius: tg.radius });
      const hid = 'h' + session.nextHazardId++;
      session.hazards.push({
        id: hid,
        kind: 'venom',
        x: tg.targetX,
        y: tg.targetY,
        radius: tg.radius,
        remaining: 5.5,
        tickTimer: 0.45,
      });
      const dist = Math.hypot(p.x - tg.targetX, p.y - tg.targetY);
      if (dist <= tg.radius + TARGET_HIT_RADIUS) {
        damagePlayer(session, 16, 'toad_venom_spit', p.x, p.y, events);
      } else if (dist <= tg.radius + DODGE_NEAR_RADIUS) {
        events.push({ type: 'dodge_near', x: p.x, y: p.y });
      }
      e.nextActionAt = session.time + 1.8;
      return;
    }

    case 'toad_tongue':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'toad_tongue', x: e.x, y: e.y, angle: tg.angle });
      spawnEnemyProjectile(
        session,
        { artId: 'toad_tongue', angle: tg.angle, speed: 960, damage: 22, radius: 20, maxAge: 1.8 },
        events,
      );
      e.nextActionAt = session.time + 1.65;
      return;

    case 'toad_leap_slam': {
      e.state = 'lunge';
      e.x = tg.targetX;
      e.y = tg.targetY;
      events.push({ type: 'aoe_blast', artId: 'wood', x: tg.targetX, y: tg.targetY, radius: tg.radius });
      const hid = 'h' + session.nextHazardId++;
      session.hazards.push({
        id: hid,
        kind: 'venom',
        x: tg.targetX,
        y: tg.targetY,
        radius: 58,
        remaining: 4.0,
        tickTimer: 0.55,
      });
      const dist = Math.hypot(p.x - tg.targetX, p.y - tg.targetY);
      if (dist <= tg.radius + TARGET_HIT_RADIUS) {
        damagePlayer(session, 26, 'toad_leap_slam', p.x, p.y, events);
      } else if (dist <= tg.radius + DODGE_NEAR_RADIUS) {
        events.push({ type: 'dodge_near', x: p.x, y: p.y });
      }
      e.nextActionAt = session.time + 1.9;
      return;
    }

    case 'assassin_slash':
      startLunge(940, 26, 'assassin_slash');
      return;

    case 'assassin_dart_fan':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'assassin_dart', x: e.x, y: e.y, angle: tg.angle });
      for (const off of [-0.36, -0.18, 0, 0.18, 0.36]) {
        spawnEnemyProjectile(
          session,
          { artId: 'assassin_dart', angle: tg.angle + off, speed: 740, damage: 16, radius: 14, maxAge: 2.2 },
          events,
        );
      }
      e.nextActionAt = session.time + 1.45;
      return;

    case 'assassin_twin_strike':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'assassin_slash', x: e.x, y: e.y, angle: tg.angle });
      spawnEnemyProjectile(
        session,
        { artId: 'assassin_slash', angle: tg.angle, speed: 880, damage: 20, radius: 18, maxAge: 2.0 },
        events,
      );
      if (session.telegraphs.length === 0) {
        e.nextActionAt = session.time + 1.35;
      }
      return;

    case 'remnant_triple_bolt':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'serpent_wave', x: e.x, y: e.y, angle: tg.angle });
      for (const off of [-0.14, 0, 0.14]) {
        spawnEnemyProjectile(
          session,
          { artId: 'serpent_wave', angle: tg.angle + off, speed: 720, damage: 18, radius: 18, maxAge: 2.3 },
          events,
        );
      }
      e.nextActionAt = session.time + 1.5;
      return;

    case 'remnant_mist_ring': {
      e.state = 'cast';
      events.push({ type: 'aoe_blast', artId: 'water', x: tg.targetX, y: tg.targetY, radius: tg.radius });
      const dist = Math.hypot(p.x - tg.targetX, p.y - tg.targetY);
      if (dist <= tg.radius + TARGET_HIT_RADIUS) {
        damagePlayer(session, 24, 'remnant_mist_ring', p.x, p.y, events);
      } else if (dist <= tg.radius + DODGE_NEAR_RADIUS) {
        events.push({ type: 'dodge_near', x: p.x, y: p.y });
      }
      e.nextActionAt = session.time + 1.65;
      return;
    }

    case 'remnant_surge':
      startLunge(820, 26, 'remnant_surge');
      return;

    case 'boss_tide_lance':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'boss_tide', x: e.x, y: e.y, angle: tg.angle });
      spawnEnemyProjectile(session, { artId: 'boss_tide', angle: tg.angle, speed: 740, damage: 28, radius: 24, maxAge: 2.6 }, events);
      e.nextActionAt = session.time + 1.8;
      return;

    case 'boss_tide_fan':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'boss_tide', x: e.x, y: e.y, angle: tg.angle });
      for (const off of [-0.44, -0.22, 0, 0.22, 0.44]) {
        spawnEnemyProjectile(session, { artId: 'boss_tide', angle: tg.angle + off, speed: 520, damage: 20, radius: 18, maxAge: 2.6 }, events);
      }
      e.nextActionAt = session.time + 1.95;
      return;

    case 'boss_whirlpool': {
      e.state = 'cast';
      events.push({ type: 'aoe_blast', artId: 'water', x: tg.targetX, y: tg.targetY, radius: tg.radius });
      const dist = Math.hypot(p.x - tg.targetX, p.y - tg.targetY);
      if (dist <= tg.radius + TARGET_HIT_RADIUS) {
        damagePlayer(session, 30, 'boss_whirlpool', p.x, p.y, events);
      } else if (dist <= tg.radius + DODGE_NEAR_RADIUS) {
        events.push({ type: 'dodge_near', x: p.x, y: p.y });
      }
      e.nextActionAt = session.time + 1.85;
      return;
    }

    case 'boss_safe_ring': {
      e.state = 'cast';
      const dist = Math.hypot(p.x - tg.targetX, p.y - tg.targetY);
      events.push({ type: 'aoe_blast', artId: 'boss_tide', x: tg.targetX, y: tg.targetY, radius: tg.radius });
      if (dist > tg.radius) {
        damagePlayer(session, 34, 'boss_safe_ring', p.x, p.y, events);
      } else {
        events.push({ type: 'dodge_near', x: p.x, y: p.y });
      }
      e.nextActionAt = session.time + 1.45;
      return;
    }

    case 'boss_cross_beam':
      e.state = 'cast';
      events.push({ type: 'cast_start', owner: 'enemy', artId: 'boss_tide', x: e.x, y: e.y, angle: tg.angle });
      for (const off of [-0.15, 0, 0.15]) {
        spawnEnemyProjectile(session, { artId: 'boss_tide', angle: tg.angle + off, speed: 780, damage: 24, radius: 20, maxAge: 2.4 }, events);
      }
      e.nextActionAt = session.time + 1.45;
      return;

    case 'boss_lunge':
      startLunge(880, 32, 'boss_lunge');
      return;

    default:
      e.nextActionAt = session.time + 2.0;
  }
}

function stepEnemyAI(session, events) {
  const e = session.enemy;
  const p = session.player;
  e.castAge += FIXED_DT;
  if (e.hitFlash > EPS) e.hitFlash = Math.max(0, e.hitFlash - FIXED_DT);

  for (const key of Object.keys(e.debuffs)) {
    if (e.debuffs[key] > EPS) {
      e.debuffs[key] = e.debuffs[key] > FIXED_DT + EPS ? e.debuffs[key] - FIXED_DT : 0;
    }
  }

  if (session.waveTransition > EPS) {
    session.waveTransition =
      session.waveTransition > FIXED_DT + EPS ? session.waveTransition - FIXED_DT : 0;
    e.vx = 0;
    e.vy = 0;
    e.state = 'idle';
    if (Math.abs(p.x - e.x) > 2) e.facing = Math.sign(p.x - e.x);
    return;
  }

  if (e.staggerTime > EPS) {
    e.staggerTime = e.staggerTime > FIXED_DT + EPS ? e.staggerTime - FIXED_DT : 0;
    e.vx = 0;
    e.vy = 0;
    e.state = e.staggerTime > EPS ? 'stagger' : 'idle';
    return;
  }

  if (e.counterStanceTime > EPS) {
    e.counterStanceTime =
      e.counterStanceTime > FIXED_DT + EPS ? e.counterStanceTime - FIXED_DT : 0;
    e.vx = 0;
    e.vy = 0;
    e.state = e.counterStanceTime > EPS ? 'counter' : 'idle';
    if (Math.abs(p.x - e.x) > 2) e.facing = Math.sign(p.x - e.x);
    return;
  }

  if (e.lunge) {
    const l = e.lunge;
    const prevX = e.x;
    const prevY = e.y;
    const remX = l.targetX - e.x;
    const remY = l.targetY - e.y;
    const remDist = Math.hypot(remX, remY);
    const stepDist = l.speed * FIXED_DT;
    let done = false;

    if (remDist <= stepDist + EPS) {
      e.x = l.targetX;
      e.y = l.targetY;
      done = true;
    } else {
      e.x += l.ux * stepDist;
      e.y += l.uy * stepDist;
    }
    e.vx = (e.x - prevX) / FIXED_DT;
    e.vy = (e.y - prevY) / FIXED_DT;

    const d = segmentToPointDist(prevX, prevY, e.x, e.y, p.x, p.y);
    if (d < l.closestDist) l.closestDist = d;
    if (!l.hitPlayer && d <= l.radius + TARGET_HIT_RADIUS) {
      l.hitPlayer = true;
      damagePlayer(session, l.damage, l.artId || 'lunge', p.x, p.y, events);
      if (session.result) return;
    }

    if (done) {
      if (!l.hitPlayer && l.closestDist <= l.radius + DODGE_NEAR_RADIUS) {
        events.push({ type: 'dodge_near', x: p.x, y: p.y });
      }
      e.lunge = null;
      e.vx = 0;
      e.vy = 0;
      e.state = 'idle';
      e.nextActionAt = session.time + (e.enraged ? 1.35 : 1.85);
    }
    return;
  }

  for (let i = session.telegraphs.length - 1; i >= 0; i -= 1) {
    const tg = session.telegraphs[i];
    tg.elapsed += FIXED_DT;
    tg.progress = clamp(tg.elapsed / tg.duration, 0, 1);
    if (tg.elapsed + EPS >= tg.duration) {
      session.telegraphs.splice(i, 1);
      executeTelegraph(session, tg, events);
      if (session.result) return;
    }
  }

  if (session.telegraphs.length > 0) {
    e.vx = 0;
    e.vy = 0;
    return;
  }

  if (Math.abs(p.x - e.x) > 2) e.facing = Math.sign(p.x - e.x);

  const mobileEnemy =
    session.mode === 'encounter' ||
    session.mode === 'gauntlet' ||
    session.mode === 'master-gauntlet' ||
    session.enemyId === 'rival';
  if (mobileEnemy) {
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy);
    const prowlSpeed =
      session.enemyId === 'shadow-assassin'
        ? 128
        : session.enemyId === 'rogue' || session.enemyId === 'rival'
          ? 112
          : session.enemyId === 'ferry-remnant'
            ? 98
            : session.enemyId === 'golem' || session.enemyId === 'secret-guardian'
              ? 56
              : session.enemyId === 'venom-toad'
                ? 68
                : e.enraged
                  ? 115
                  : 88;

    if (dist > 250) {
      const next = clampPos(
        e.x + (dx / dist) * prowlSpeed * FIXED_DT,
        e.y + (dy / dist) * prowlSpeed * FIXED_DT,
        session.bounds,
      );
      e.vx = (next.x - e.x) / FIXED_DT;
      e.vy = (next.y - e.y) / FIXED_DT;
      e.x = next.x;
      e.y = next.y;
    } else if (
      (session.enemyId === 'rogue' ||
        session.enemyId === 'rival' ||
        session.enemyId === 'shadow-assassin') &&
      dist > 120
    ) {
      const perpX = -dy / dist;
      const perpY = dx / dist;
      const next = clampPos(
        e.x + perpX * 75 * FIXED_DT,
        e.y + perpY * 75 * FIXED_DT,
        session.bounds,
      );
      e.vx = (next.x - e.x) / FIXED_DT;
      e.vy = (next.y - e.y) / FIXED_DT;
      e.x = next.x;
      e.y = next.y;
    } else {
      e.vx = 0;
      e.vy = 0;
    }
  } else {
    e.vx = 0;
    e.vy = 0;
  }

  if (e.castAge > 0.35 && e.state !== 'idle') {
    e.state = 'idle';
  }

  if (session.started && session.time + EPS >= e.nextActionAt) {
    spawnEnemyTelegraph(session, events);
  }
}

function detonateFireball(session, proj, events) {
  const e = session.enemy;
  events.push({
    type: 'aoe_blast',
    artId: 'fire',
    x: proj.x,
    y: proj.y,
    radius: proj.aoeRadius,
  });
  const dist = Math.hypot(e.x - proj.x, e.y - proj.y);
  if (dist <= proj.aoeRadius + TARGET_HIT_RADIUS) {
    damageEnemy(session, proj.damage, 'fire', proj.x, proj.y, events, 0);
  }
}

function stepProjectiles(session, events) {
  const p = session.player;
  const e = session.enemy;

  for (let i = session.projectiles.length - 1; i >= 0; i -= 1) {
    const proj = session.projectiles[i];
    if (!proj) continue;
    const prevX = proj.x;
    const prevY = proj.y;
    const stepX = proj.vx * FIXED_DT;
    const stepY = proj.vy * FIXED_DT;
    proj.x += stepX;
    proj.y += stepY;
    proj.age += FIXED_DT;
    proj.traveled += Math.hypot(stepX, stepY);

    if (proj.owner === 'player') {
      if (session.waveTransition > EPS) continue;
      const dist = segmentToPointDist(prevX, prevY, proj.x, proj.y, e.x, e.y);
      const hitDirect = !proj.hitEnemy && dist <= proj.radius + TARGET_HIT_RADIUS;
      const reachedAoe = proj.aoeRadius > 0 && proj.traveled >= proj.targetDist;

      if (proj.aoeRadius > 0 && (hitDirect || reachedAoe)) {
        session.projectiles.splice(i, 1);
        detonateFireball(session, proj, events);
        if (session.result || session.waveTransition > EPS) return;
        continue;
      }

      if (hitDirect) {
        proj.hitEnemy = true;
        if (!proj.pierce) {
          session.projectiles.splice(i, 1);
        }
        damageEnemy(session, proj.damage, proj.artId, proj.x, proj.y, events, proj.stagger);
        if (session.result || session.waveTransition > EPS) return;
        continue;
      }
    } else {
      const dist = segmentToPointDist(prevX, prevY, proj.x, proj.y, p.x, p.y);
      if (dist <= proj.radius + TARGET_HIT_RADIUS) {
        if (p.iframes > EPS) {
          triggerPerfectDodge(session, events);
          if (!proj.nearTriggered) {
            proj.nearTriggered = true;
            events.push({ type: 'dodge_near', x: p.x, y: p.y });
          }
        } else {
          session.projectiles.splice(i, 1);
          damagePlayer(session, proj.damage, proj.artId, proj.x, proj.y, events);
          if (session.result) return;
          continue;
        }
      } else if (!proj.nearTriggered && dist <= proj.radius + DODGE_NEAR_RADIUS) {
        const dot = (p.x - proj.x) * proj.vx + (p.y - proj.y) * proj.vy;
        if (dot <= 0) {
          proj.nearTriggered = true;
          events.push({ type: 'dodge_near', x: p.x, y: p.y });
        }
      }
    }

    const outOfBounds =
      proj.x < -80 ||
      proj.x > STAGE_WIDTH + 80 ||
      proj.y < -80 ||
      proj.y > STAGE_HEIGHT + 80 ||
      proj.age >= proj.maxAge;
    if (outOfBounds) {
      session.projectiles.splice(i, 1);
    }
  }
}

function stepHazards(session, events) {
  if (!session.hazards || session.hazards.length === 0) return;
  const p = session.player;
  for (let i = session.hazards.length - 1; i >= 0; i -= 1) {
    const h = session.hazards[i];
    h.remaining = h.remaining > FIXED_DT + EPS ? h.remaining - FIXED_DT : 0;
    if (h.remaining <= EPS) {
      session.hazards.splice(i, 1);
      continue;
    }
    if (h.kind === 'venom') {
      const dist = Math.hypot(p.x - h.x, p.y - h.y);
      if (dist <= h.radius) {
        if (p.iframes <= EPS) {
          h.tickTimer -= FIXED_DT;
          if (h.tickTimer <= EPS) {
            h.tickTimer = 0.65;
            events.push({
              type: 'venom_tick',
              hazardId: h.id,
              x: p.x,
              y: p.y,
              damage: 8,
            });
            damagePlayer(session, 8, 'venom_pool', p.x, p.y, events);
            if (session.result) return;
          }
        }
      } else {
        h.tickTimer = Math.min(h.tickTimer, 0.25);
      }
    }
  }
}

export function stepCombat(session, dt, input = {}) {
  if (!session || !session.active || session.paused || session.result) {
    return [];
  }
  if (!Number.isFinite(dt) || dt <= 0) {
    return [];
  }

  const events = [];
  if (session._initEvents.length > 0) {
    events.push(...session._initEvents);
    session._initEvents.length = 0;
  }

  if (typeof input.locked === 'boolean') {
    session.locked = input.locked;
  }
  if (input.dashPressed) {
    const dashRes = requestPlayerDash(session, input.moveX, input.moveY);
    if (dashRes.ok && dashRes.events.length) {
      events.push(...dashRes.events);
    }
  }
  if (input.castPressed) {
    const res = requestPlayerCast(session, input.aimX, input.aimY, input.slotIndex);
    if (res.ok && res.events.length) {
      events.push(...res.events);
    }
  }

  session.remainder += Math.min(dt, 0.25);
  while (session.active && !session.result && session.remainder + EPS >= FIXED_DT) {
    session.remainder -= FIXED_DT;
    session.time += FIXED_DT;

    stepPlayerMovement(session, input.moveX ?? 0, input.moveY ?? 0, events);
    stepPlayerCast(session, events);
    stepProjectiles(session, events);
    if (session.result) break;
    stepEnemyAI(session, events);
    if (session.result) break;
    stepHazards(session, events);
    if (session.result) break;
  }

  return events;
}

export function getCombatSnapshot(session) {
  if (!session) return null;

  const activeDebuffs = [];
  for (const [id, remaining] of Object.entries(session.enemy.debuffs)) {
    if (remaining > EPS) {
      activeDebuffs.push(
        Object.freeze({
          id,
          label: DEBUFF_LABELS[id] || id,
          remaining: Number(remaining.toFixed(2)),
        }),
      );
    }
  }

  return Object.freeze({
    active: session.active,
    mode: session.mode,
    difficulty: session.difficulty,
    enemyId: session.enemyId,
    enemyName: session.enemyName,
    started: session.started,
    paused: session.paused,
    result: session.result,
    time: session.time,
    art: session.art,
    locked: session.locked,
    waterCharmTriggered: session.waterCharmTriggered,
    waveIndex: session.waveIndex,
    totalWaves: session.totalWaves,
    waveTransition: Number(session.waveTransition.toFixed(2)),
    player: Object.freeze({
      x: session.player.x,
      y: session.player.y,
      vx: session.player.vx,
      vy: session.player.vy,
      facing: session.player.facing,
      hp: session.player.hp,
      maxHp: session.player.maxHp,
      qi: session.player.qi,
      maxQi: session.player.maxQi,
      qiRate: session.player.qiRate,
      cooldown: session.player.cooldown,
      maxCooldown: session.player.maxCooldown,
      windup: session.player.windup,
      castAge: session.player.castAge,
      castAngle: session.player.castAngle,
      wardActive: session.player.wardActive,
      earthShield: session.player.earthShield,
      dashCooldown: session.player.dashCooldown,
      dashActive: session.player.dashTimer > EPS,
      iframes: session.player.iframes,
      perfectDodgeFlash: session.player.perfectDodgeFlash,
      talismanCooldown: session.player.talismanCooldown,
      talismanShield: session.player.talismanShield,
      companionId: session.player.companionId,
      companionCooldown: Number(session.player.companionCooldown.toFixed(2)),
      companionMaxCooldown: session.player.companionMaxCooldown,
      activeSlot: session.activeSlot,
      slots: Object.freeze(
        session.slots.map((s) =>
          Object.freeze({
            slotIndex: s.slotIndex,
            art: s.art,
            cooldown: s.cooldown,
            maxCooldown: s.maxCooldown,
            masteryLevel: s.masteryLevel,
          }),
        ),
      ),
    }),
    enemy: Object.freeze({
      x: session.enemy.x,
      y: session.enemy.y,
      vx: session.enemy.vx,
      vy: session.enemy.vy,
      facing: session.enemy.facing,
      hp: session.enemy.hp,
      maxHp: session.enemy.maxHp,
      shield: session.enemy.shield,
      maxShield: session.enemy.maxShield,
      phase: session.enemy.phase,
      soakedTime: session.enemy.debuffs.soaked,
      debuffs: Object.freeze(activeDebuffs),
      counterStance: session.enemy.counterStanceTime > EPS,
      spriteKey: session.enemy.spriteKey,
      tint: session.enemy.tint || null,
      state: session.enemy.state,
      enraged: session.enemy.enraged,
      staggerTime: session.enemy.staggerTime,
      castAge: session.enemy.castAge,
      castAngle: session.enemy.castAngle,
    }),
    projectiles: Object.freeze(
      session.projectiles.map((pr) =>
        Object.freeze({
          id: pr.id,
          owner: pr.owner,
          artId: pr.artId,
          x: pr.x,
          y: pr.y,
          vx: pr.vx,
          vy: pr.vy,
          angle: pr.angle,
          radius: pr.radius,
          evolved: pr.evolved,
          age: pr.age,
          maxAge: pr.maxAge,
        }),
      ),
    ),
    telegraphs: Object.freeze(
      session.telegraphs.map((tg) =>
        Object.freeze({
          id: tg.id,
          kind: tg.kind,
          x: tg.x,
          y: tg.y,
          targetX: tg.targetX,
          targetY: tg.targetY,
          angle: tg.angle,
          radius: tg.radius,
          length: tg.length,
          progress: tg.progress,
          duration: tg.duration,
        }),
      ),
    ),
    hazards: Object.freeze(
      (session.hazards || []).map((h) =>
        Object.freeze({
          id: h.id,
          kind: h.kind,
          x: h.x,
          y: h.y,
          radius: h.radius,
          remaining: Number(h.remaining.toFixed(2)),
        }),
      ),
    ),
  });
}
