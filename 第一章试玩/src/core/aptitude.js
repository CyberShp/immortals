// Deterministic-seed innate aptitude generation and art affinity calculation.
// Zero DOM, zero external dependencies.

import { deepFreeze } from './rules.js';

export const ROOT_NAMES = Object.freeze(['金', '木', '水', '火', '土', '风', '雷', '冰', '暗']);
export const ROOT_GRADES = Object.freeze(['未显', '一等', '二等', '三等', '四等', '五等']);
export const ABILITY_NAMES = Object.freeze(['体魄', '悟性', '心性', '灵觉', '身法']);
export const ELEMENT_ART_ROOT_INDEX = Object.freeze({
  metal: 0,
  wood: 1,
  water: 2,
  fire: 3,
  earth: 4,
});

const ABILITY_NOTES = Object.freeze({
  体魄: '长久劳作与习武留下的身子底子。',
  悟性: '拆解招式与领会法诀的快慢。',
  心性: '临阵受压时守住呼吸与分寸。',
  灵觉: '察觉灵气波动与敌手先机的敏锐度。',
  身法: '闪避落点与游斗腾挪的轻灵程度。',
});

const CONSTITUTIONS = Object.freeze([
  Object.freeze({ name: '寻常体质', tag: '寻常', note: '眼下未见异体，靠勤修稳扎稳打。' }),
  Object.freeze({ name: '耐寒体质', tag: '异体', note: '比旁人更耐霜寒，冬夜行路不易冻僵。' }),
  Object.freeze({ name: '轻灵之体', tag: '异体', note: '身轻步稳，翻越山径少耗几分力气。' }),
  Object.freeze({ name: '温阳体质', tag: '异体', note: '气血充沛温厚，寻常风邪难侵其身。' }),
]);

const TALENT_POOL = Object.freeze([
  Object.freeze({ name: '听微', noteAwake: '能从杂声里辨出细微动静。', noteDormant: '醒后可从杂声里辨出细微动静。' }),
  Object.freeze({ name: '辨风', noteAwake: '能凭微风走向察觉异动。', noteDormant: '醒后可凭微风走向察觉异动。' }),
  Object.freeze({ name: '识香', noteAwake: '能分清混在一处的草木药气。', noteDormant: '醒后可分清混杂的草木药气。' }),
  Object.freeze({ name: '过目', noteAwake: '初见过的纹样与招路不易忘。', noteDormant: '醒后对初见纹样与招路过目不忘。' }),
  Object.freeze({ name: '稳手', noteAwake: '临阵起手沉稳，不易因惊慌走形。', noteDormant: '醒后临阵起手沉稳，不易走形。' }),
]);

const DEFAULT_NAMES = Object.freeze({
  male: Object.freeze(['林青', '沈砚', '温松', '陆溪', '江柏', '顾舟']),
  female: Object.freeze(['温雪', '苏棠', '林穗', '叶青', '柳溪', '白露']),
});

function isUint32(n) {
  return Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
}

export function hashRoll(seed, key, mod) {
  let x = seed >>> 0;
  for (let i = 0; i < key.length; i += 1) {
    x = Math.imul(x ^ key.charCodeAt(i), 16777619);
  }
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) % mod;
}

export function createSeed() {
  if (globalThis.crypto?.getRandomValues) {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return buf[0] === 0 ? 1 : buf[0];
  }
  const fallback = (Math.floor(Math.random() * 0xfffffffe) + 1) >>> 0;
  return fallback === 0 ? 1 : fallback;
}

export function defaultHeroName(gender = 'male', seed = 1) {
  const pool = gender === 'female' ? DEFAULT_NAMES.female : DEFAULT_NAMES.male;
  return pool[hashRoll(seed >>> 0, 'default-name/' + gender, pool.length)];
}

function pickGrade(seed, key) {
  const q = hashRoll(seed, key, 100);
  if (q < 18) return 1;
  if (q < 52) return 2;
  if (q < 80) return 3;
  if (q < 94) return 4;
  return 5;
}

export function generateAptitude(seed) {
  if (!isUint32(seed)) {
    throw new RangeError('资质种子须为有效 32 位无符号整数');
  }

  const r = (label, mod) => hashRoll(seed, 'ch1-apt/' + label, mod);

  // ~82% chance to manifest spirit roots; ~18% rootless (distinct gameplay path via borrowed artifact)
  const hasRoot = r('has-root', 100) < 82;
  const primaryIdx = r('primary-kind', 100) < 84 ? r('primary-five', 5) : 5 + r('primary-extra', 4);

  const roots = ROOT_NAMES.map((_, i) => {
    if (!hasRoot) return 0;
    if (i === primaryIdx) return pickGrade(seed, 'ch1-apt/root-grade/' + i);
    const secondaryChance = i < 5 ? 16 : 4;
    if (r('secondary/' + i, 100) >= secondaryChance) return 0;
    return pickGrade(seed, 'ch1-apt/root-grade/' + i);
  });

  const rootless = roots.every((g) => g === 0);

  const abilities = ABILITY_NAMES.map((name) => ({
    name,
    grade: 1 + r('ability/' + name, 5),
    note: ABILITY_NOTES[name],
  }));

  const inheritedCount = (r('kin-0', 100) < 28 ? 1 : 0) + (r('kin-1', 100) < 28 ? 1 : 0);
  const veinName = inheritedCount > 0 ? ROOT_NAMES[primaryIdx] : null;
  const bloodline = veinName
    ? {
        name: `${veinName}脉家传`,
        tag: '家传血脉',
        note: '祖上曾有此脉传人，不可替代灵根。',
      }
    : {
        name: '寻常凡脉',
        tag: '无特脉',
        note: '不靠家世血脉，凭手艺也能立身。',
      };

  const constitutionRoll = r('constitution', 12);
  const constitution =
    constitutionRoll < 3
      ? { ...CONSTITUTIONS[1 + constitutionRoll] }
      : { ...CONSTITUTIONS[0] };

  const hasGift = r('has-talent', 100) < 40;
  let talent;
  if (hasGift) {
    const picked = TALENT_POOL[r('which-talent', TALENT_POOL.length)];
    const awakened = r('talent-awake', 2) === 1;
    talent = {
      name: picked.name,
      awakened,
      tag: awakened ? '已醒' : '未醒',
      note: awakened ? picked.noteAwake : picked.noteDormant,
    };
  } else {
    talent = {
      name: '未显天赋',
      awakened: false,
      tag: '未显',
      note: '尚无异赋，勤练招式一样靠得住。',
    };
  }

  const fiveMatched = ROOT_NAMES.slice(0, 5).filter((_, i) => roots[i] > 0);
  let summary;
  if (rootless) {
    summary = '无灵根，切磋借师器每秒回气七点。';
  } else if (fiveMatched.length > 0) {
    summary = `${fiveMatched.join('')}系术法省二气，其余八门皆可学。`;
  } else {
    summary = '异灵根自有用处，首课八门皆可学。';
  }

  return deepFreeze({
    seed,
    roots,
    abilities,
    bloodline,
    constitution,
    talent,
    rootless,
    summary,
  });
}

export function getAptitudeSections(aptitude) {
  if (!aptitude || !Array.isArray(aptitude.roots) || aptitude.roots.length !== ROOT_NAMES.length) {
    throw new TypeError('无效的资质对象');
  }
  return deepFreeze({
    灵根: ROOT_NAMES.map((name, i) => {
      const grade = aptitude.roots[i];
      const active = grade > 0;
      const note = active
        ? i < 5
          ? `可感${name}气，对应术法省二点灵气。`
          : `可感${name}气，首课八门皆可修习。`
        : `此根未显，尚难直接引入${name}气。`;
      return {
        name,
        tag: ROOT_GRADES[grade],
        grade,
        active,
        note,
      };
    }),
    身心: aptitude.abilities.map((a) => ({
      name: a.name,
      tag: ROOT_GRADES[a.grade],
      grade: a.grade,
      active: true,
      note: a.note,
    })),
    血脉: [
      {
        name: aptitude.bloodline.name,
        tag: aptitude.bloodline.tag,
        grade: aptitude.bloodline.tag === '家传血脉' ? 1 : 0,
        active: aptitude.bloodline.tag === '家传血脉',
        note: aptitude.bloodline.note,
      },
      {
        name: aptitude.constitution.name,
        tag: aptitude.constitution.tag,
        grade: aptitude.constitution.tag === '异体' ? 1 : 0,
        active: aptitude.constitution.tag === '异体',
        note: aptitude.constitution.note,
      },
    ],
    天赋: [
      {
        name: aptitude.talent.name,
        tag: aptitude.talent.tag,
        grade: aptitude.talent.awakened ? 1 : 0,
        active: aptitude.talent.awakened,
        note: aptitude.talent.note,
      },
    ],
  });
}

export function getArtAffinity(artId, aptitude) {
  const roots = Array.isArray(aptitude?.roots) && aptitude.roots.length === ROOT_NAMES.length
    ? aptitude.roots
    : null;
  const rootless = roots ? roots.every((g) => g === 0) : false;
  const qiRate = rootless ? 7 : 6;
  const idx = Object.hasOwn(ELEMENT_ART_ROOT_INDEX, artId) ? ELEMENT_ART_ROOT_INDEX[artId] : -1;
  const matchedRoot = idx >= 0 && roots && roots[idx] > 0 ? ROOT_NAMES[idx] : null;
  const rootDiscount = matchedRoot ? 2 : 0;

  let tip;
  if (rootless) {
    tip = '无灵根，借师器每秒回气七点。';
  } else if (matchedRoot) {
    tip = `有${matchedRoot}灵根，此术少耗二点灵气。`;
  } else if (artId) {
    tip = '无对应灵根，按常耗灵气施放。';
  } else {
    tip = aptitude?.summary || '八门术法皆可随心挑选。';
  }

  return Object.freeze({
    matchedRoot,
    rootDiscount,
    qiRate,
    tip,
  });
}

export function getEffectiveQiCost(art, loadout, aptitude) {
  if (!art || typeof art.cost !== 'number') {
    throw new TypeError('无效的术法定义');
  }
  const affinity = getArtAffinity(art.id, aptitude);
  const discount = Number.isFinite(loadout?.discount) ? loadout.discount : 0;
  return Math.max(1, art.cost - discount - affinity.rootDiscount);
}

export function validateAptitude(value) {
  if (!value || typeof value !== 'object' || !isUint32(value.seed)) return false;
  const expected = generateAptitude(value.seed);
  if (!Array.isArray(value.roots) || value.roots.length !== ROOT_NAMES.length) return false;
  if (value.rootless !== expected.rootless) return false;
  for (let i = 0; i < ROOT_NAMES.length; i += 1) {
    if (value.roots[i] !== expected.roots[i]) return false;
  }
  if (!Array.isArray(value.abilities) || value.abilities.length !== expected.abilities.length) return false;
  for (let i = 0; i < expected.abilities.length; i += 1) {
    if (
      value.abilities[i]?.name !== expected.abilities[i].name ||
      value.abilities[i]?.grade !== expected.abilities[i].grade
    ) {
      return false;
    }
  }
  return (
    value.bloodline?.name === expected.bloodline.name &&
    value.constitution?.name === expected.constitution.name &&
    value.talent?.name === expected.talent.name &&
    value.talent?.awakened === expected.talent.awakened
  );
}
