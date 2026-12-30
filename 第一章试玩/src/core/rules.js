// Shared constants, 16-scene world metadata, UI hard-limit checks, and immutable utilities.
// Zero DOM, zero Three.js, zero disk I/O.

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;
export const COURT_BOUNDS = Object.freeze({ minX: 110, maxX: 1146, minY: 378, maxY: 632 });

export const UI_LIMITS = Object.freeze({
  label: 6,
  tag: 4,
  sublabel: 8,
  detail: 25,
});

export const FORBIDDEN_WORDS = Object.freeze([
  '模拟仙府',
  '修仙歌剧',
  '第49纪',
  '归墟',
  '轮回',
]);

export const SCENE_IDS = Object.freeze([
  'courtyard',
  'family-hall',
  'south-street',
  'academy-hall',
  'tea-house',
  'craft-lane',
  'medicinal-valley',
  'herb-slope',
  'bamboo-woods',
  'cliff-pavilion',
  'old-shrine',
  'moon-bridge',
  'mist-cave',
  'hidden-grotto',
  'river-pier',
  'ferry-deck',
]);

export const SCENE_META = Object.freeze({
  courtyard: Object.freeze({ id: 'courtyard', name: '城中庭院', act: 1 }),
  'family-hall': Object.freeze({ id: 'family-hall', name: '家宅正堂', act: 2 }),
  'south-street': Object.freeze({ id: 'south-street', name: '城南长街', act: 2 }),
  'academy-hall': Object.freeze({ id: 'academy-hall', name: '传法书院', act: 2 }),
  'tea-house': Object.freeze({ id: 'tea-house', name: '临水茶楼', act: 2 }),
  'craft-lane': Object.freeze({ id: 'craft-lane', name: '百艺坊市', act: 2 }),
  'medicinal-valley': Object.freeze({ id: 'medicinal-valley', name: '药王幽谷', act: 3 }),
  'herb-slope': Object.freeze({ id: 'herb-slope', name: '灵草坡', act: 3 }),
  'bamboo-woods': Object.freeze({ id: 'bamboo-woods', name: '青竹幽林', act: 3 }),
  'cliff-pavilion': Object.freeze({ id: 'cliff-pavilion', name: '望江古亭', act: 4 }),
  'old-shrine': Object.freeze({ id: 'old-shrine', name: '荒郊旧祠', act: 4 }),
  'moon-bridge': Object.freeze({ id: 'moon-bridge', name: '断桥古渡', act: 4 }),
  'mist-cave': Object.freeze({ id: 'mist-cave', name: '雾潭古洞', act: 5 }),
  'hidden-grotto': Object.freeze({ id: 'hidden-grotto', name: '灵脉秘窟', act: 5 }),
  'river-pier': Object.freeze({ id: 'river-pier', name: '临江渡口', act: 6 }),
  'ferry-deck': Object.freeze({ id: 'ferry-deck', name: '渡舟甲板', act: 6 }),
});

// All spawn coordinates keep >= 80px anti-bounce clearance from corresponding return portals.
export const DEFAULT_SPAWNS = Object.freeze({
  courtyard: Object.freeze({
    default: Object.freeze({ x: 340, y: 520, facing: 1 }),
    'from-family-hall': Object.freeze({ x: 260, y: 470, facing: 1 }),
    'from-south-street': Object.freeze({ x: 640, y: 580, facing: 1 }),
  }),
  'family-hall': Object.freeze({
    default: Object.freeze({ x: 640, y: 560, facing: 1 }),
    'from-courtyard': Object.freeze({ x: 640, y: 560, facing: 1 }),
  }),
  'south-street': Object.freeze({
    default: Object.freeze({ x: 250, y: 520, facing: 1 }),
    'from-courtyard': Object.freeze({ x: 250, y: 520, facing: 1 }),
    'from-academy-hall': Object.freeze({ x: 340, y: 430, facing: 1 }),
    'from-tea-house': Object.freeze({ x: 260, y: 430, facing: 1 }),
    'from-craft-lane': Object.freeze({ x: 260, y: 485, facing: 1 }),
    'from-herb-slope': Object.freeze({ x: 1010, y: 465, facing: -1 }),
    'from-river-pier': Object.freeze({ x: 960, y: 585, facing: -1 }),
  }),
  'academy-hall': Object.freeze({
    default: Object.freeze({ x: 640, y: 565, facing: 1 }),
    'from-south-street': Object.freeze({ x: 960, y: 565, facing: -1 }),
    'from-tea-house': Object.freeze({ x: 320, y: 565, facing: 1 }),
  }),
  'tea-house': Object.freeze({
    default: Object.freeze({ x: 640, y: 575, facing: 1 }),
    'from-south-street': Object.freeze({ x: 980, y: 560, facing: -1 }),
    'from-craft-lane': Object.freeze({ x: 300, y: 575, facing: 1 }),
    'from-academy-hall': Object.freeze({ x: 420, y: 440, facing: 1 }),
  }),
  'craft-lane': Object.freeze({
    default: Object.freeze({ x: 260, y: 530, facing: 1 }),
    'from-south-street': Object.freeze({ x: 260, y: 530, facing: 1 }),
    'from-tea-house': Object.freeze({ x: 300, y: 500, facing: 1 }),
  }),
  'medicinal-valley': Object.freeze({
    default: Object.freeze({ x: 300, y: 545, facing: 1 }),
    'from-herb-slope': Object.freeze({ x: 260, y: 545, facing: 1 }),
    'from-bamboo-woods': Object.freeze({ x: 1000, y: 530, facing: -1 }),
  }),
  'herb-slope': Object.freeze({
    default: Object.freeze({ x: 250, y: 530, facing: 1 }),
    'from-south-street': Object.freeze({ x: 250, y: 530, facing: 1 }),
    'from-medicinal-valley': Object.freeze({ x: 640, y: 425, facing: 1 }),
    'from-bamboo-woods': Object.freeze({ x: 1010, y: 440, facing: -1 }),
    'from-river-pier': Object.freeze({ x: 1000, y: 560, facing: -1 }),
  }),
  'bamboo-woods': Object.freeze({
    default: Object.freeze({ x: 240, y: 530, facing: 1 }),
    'from-herb-slope': Object.freeze({ x: 240, y: 530, facing: 1 }),
    'from-medicinal-valley': Object.freeze({ x: 320, y: 430, facing: 1 }),
    'from-cliff-pavilion': Object.freeze({ x: 940, y: 410, facing: -1 }),
    'from-old-shrine': Object.freeze({ x: 1020, y: 510, facing: -1 }),
  }),
  'cliff-pavilion': Object.freeze({
    default: Object.freeze({ x: 300, y: 540, facing: 1 }),
    'from-bamboo-woods': Object.freeze({ x: 280, y: 545, facing: 1 }),
    'from-old-shrine': Object.freeze({ x: 980, y: 560, facing: -1 }),
    'from-hidden-grotto': Object.freeze({ x: 940, y: 470, facing: -1 }),
  }),
  'old-shrine': Object.freeze({
    default: Object.freeze({ x: 240, y: 540, facing: 1 }),
    'from-bamboo-woods': Object.freeze({ x: 240, y: 540, facing: 1 }),
    'from-cliff-pavilion': Object.freeze({ x: 320, y: 445, facing: 1 }),
    'from-moon-bridge': Object.freeze({ x: 420, y: 580, facing: 1 }),
    'from-mist-cave': Object.freeze({ x: 1010, y: 470, facing: -1 }),
  }),
  'moon-bridge': Object.freeze({
    default: Object.freeze({ x: 290, y: 525, facing: 1 }),
    'from-river-pier': Object.freeze({ x: 260, y: 535, facing: 1 }),
    'from-old-shrine': Object.freeze({ x: 990, y: 525, facing: -1 }),
  }),
  'mist-cave': Object.freeze({
    default: Object.freeze({ x: 240, y: 530, facing: 1 }),
    'from-old-shrine': Object.freeze({ x: 240, y: 530, facing: 1 }),
    'from-hidden-grotto': Object.freeze({ x: 940, y: 455, facing: -1 }),
    'from-river-pier': Object.freeze({ x: 1010, y: 530, facing: -1 }),
  }),
  'hidden-grotto': Object.freeze({
    default: Object.freeze({ x: 280, y: 545, facing: 1 }),
    'from-cliff-pavilion': Object.freeze({ x: 280, y: 545, facing: 1 }),
    'from-mist-cave': Object.freeze({ x: 980, y: 550, facing: -1 }),
  }),
  'river-pier': Object.freeze({
    default: Object.freeze({ x: 250, y: 515, facing: 1 }),
    'from-south-street': Object.freeze({ x: 250, y: 515, facing: 1 }),
    'from-herb-slope': Object.freeze({ x: 290, y: 460, facing: 1 }),
    'from-moon-bridge': Object.freeze({ x: 980, y: 520, facing: -1 }),
    'from-mist-cave': Object.freeze({ x: 340, y: 450, facing: 1 }),
    'from-ferry-deck': Object.freeze({ x: 640, y: 480, facing: -1 }),
  }),
  'ferry-deck': Object.freeze({
    default: Object.freeze({ x: 340, y: 520, facing: 1 }),
    'from-river-pier': Object.freeze({ x: 340, y: 520, facing: 1 }),
  }),
});

export function charLength(str) {
  return Array.from(String(str ?? '')).length;
}

export function findForbiddenWords(str) {
  const text = String(str ?? '');
  return FORBIDDEN_WORDS.filter((word) => text.includes(word));
}

export function hasForbiddenWord(str) {
  return findForbiddenWords(str).length > 0;
}

export function isValidHeroName(name) {
  return typeof name === 'string' && /^\p{Script=Han}{1,6}$/u.test(name);
}

export function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) {
      deepFreeze(child);
    }
  }
  return value;
}

export function cloneValue(value) {
  return structuredClone(value);
}
