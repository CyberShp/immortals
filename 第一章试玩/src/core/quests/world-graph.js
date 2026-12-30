// 16-scene world graph, foot-portal rules, fast-travel rules, NPC schedules, and World Map data (Wave 5).
// Zero DOM, zero Three.js, zero disk I/O. Every UI string obeys strict char limits (<=6/4/8/25).

import { shoreGuest } from './farewells.js';
import { isNpcActiveAt } from '../clock.js';
import { countItem } from '../inventory.js';
import { deepFreeze } from '../rules.js';

export const WORLD_SCENE_IDS = Object.freeze([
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

// Normalized 0..100 coordinates matching Contract v5 §3 4x4 zero-overlap grid (>=64px separation).
export const WORLD_NODES = Object.freeze({
  'academy-hall': Object.freeze({
    id: 'academy-hall',
    name: '传法书院',
    tag: '书院',
    act: 2,
    mapX: 13,
    mapY: 14,
    summary: '合修残卷悟心法，三关演武试锋芒。',
    neighbors: Object.freeze(['south-street', 'tea-house']),
  }),
  'tea-house': Object.freeze({
    id: 'tea-house',
    name: '临水茶楼',
    tag: '茶楼',
    act: 2,
    mapX: 13,
    mapY: 36,
    summary: '临水听书论道，结识过路剑客。',
    neighbors: Object.freeze(['south-street', 'craft-lane', 'academy-hall']),
  }),
  'craft-lane': Object.freeze({
    id: 'craft-lane',
    name: '百艺坊市',
    tag: '坊市',
    act: 2,
    mapX: 13,
    mapY: 58,
    summary: '丹师符师铁匠云集，子夜开书摊。',
    neighbors: Object.freeze(['south-street', 'tea-house']),
  }),
  'ferry-deck': Object.freeze({
    id: 'ferry-deck',
    name: '渡舟甲板',
    tag: '启航',
    act: 6,
    mapX: 13,
    mapY: 84,
    summary: '红帆高悬江风正起，望江启程。',
    neighbors: Object.freeze(['river-pier']),
  }),
  'family-hall': Object.freeze({
    id: 'family-hall',
    name: '家宅正堂',
    tag: '家宅',
    act: 2,
    mapX: 36,
    mapY: 12,
    summary: '长辈理事之地，可点账辞行。',
    neighbors: Object.freeze(['courtyard']),
  }),
  courtyard: Object.freeze({
    id: 'courtyard',
    name: '城中庭院',
    tag: '首课',
    act: 1,
    mapX: 36,
    mapY: 34,
    summary: '银发老师授业处，内有家匣丹炉。',
    neighbors: Object.freeze(['family-hall', 'south-street']),
  }),
  'south-street': Object.freeze({
    id: 'south-street',
    name: '城南长街',
    tag: '街市',
    act: 2,
    mapX: 36,
    mapY: 56,
    summary: '面摊药铺悬赏榜所在，消息灵通。',
    neighbors: Object.freeze(['courtyard', 'academy-hall', 'tea-house', 'craft-lane', 'herb-slope', 'river-pier']),
  }),
  'river-pier': Object.freeze({
    id: 'river-pier',
    name: '临江渡口',
    tag: '渡口',
    act: 6,
    mapX: 36,
    mapY: 80,
    summary: '红帆木舟候潮过江，旧识相送处。',
    neighbors: Object.freeze(['south-street', 'herb-slope', 'moon-bridge', 'mist-cave', 'ferry-deck']),
  }),
  'medicinal-valley': Object.freeze({
    id: 'medicinal-valley',
    name: '药王幽谷',
    tag: '幽谷',
    act: 3,
    mapX: 61,
    mapY: 20,
    summary: '隐世药叟居所，赤莲药鼎伴毒蟾。',
    neighbors: Object.freeze(['herb-slope', 'bamboo-woods']),
  }),
  'herb-slope': Object.freeze({
    id: 'herb-slope',
    name: '灵草坡',
    tag: '城外',
    act: 3,
    mapX: 61,
    mapY: 44,
    summary: '青露灵草与灵泉所在，近有狼患。',
    neighbors: Object.freeze(['south-street', 'medicinal-valley', 'bamboo-woods', 'river-pier']),
  }),
  'moon-bridge': Object.freeze({
    id: 'moon-bridge',
    name: '断桥古渡',
    tag: '古渡',
    act: 4,
    mapX: 61,
    mapY: 66,
    summary: '暮夜抚琴闻五音，月明防夜影。',
    neighbors: Object.freeze(['river-pier', 'old-shrine']),
  }),
  'mist-cave': Object.freeze({
    id: 'mist-cave',
    name: '雾潭古洞',
    tag: '水潭',
    act: 5,
    mapX: 61,
    mapY: 88,
    summary: '水煞盘踞深潭，渡口滞航根源。',
    neighbors: Object.freeze(['old-shrine', 'hidden-grotto', 'river-pier']),
  }),
  'cliff-pavilion': Object.freeze({
    id: 'cliff-pavilion',
    name: '望江古亭',
    tag: '古亭',
    act: 4,
    mapX: 87,
    mapY: 14,
    summary: '绝壁古亭瞰大江，剑客约战处。',
    neighbors: Object.freeze(['bamboo-woods', 'old-shrine', 'hidden-grotto']),
  }),
  'bamboo-woods': Object.freeze({
    id: 'bamboo-woods',
    name: '青竹幽林',
    tag: '竹林',
    act: 3,
    mapX: 87,
    mapY: 36,
    summary: '雾竹残碑存剑痕，劫修藏匿林间。',
    neighbors: Object.freeze(['herb-slope', 'medicinal-valley', 'cliff-pavilion', 'old-shrine']),
  }),
  'old-shrine': Object.freeze({
    id: 'old-shrine',
    name: '荒郊旧祠',
    tag: '旧祠',
    act: 4,
    mapX: 87,
    mapY: 58,
    summary: '三座石灯守水位阵，旧卒看古碑。',
    neighbors: Object.freeze(['bamboo-woods', 'cliff-pavilion', 'moon-bridge', 'mist-cave']),
  }),
  'hidden-grotto': Object.freeze({
    id: 'hidden-grotto',
    name: '灵脉秘窟',
    tag: '秘窟',
    act: 5,
    mapX: 87,
    mapY: 82,
    summary: '玄冰古傀镇守灵脉，藏太虚玉匣。',
    neighbors: Object.freeze(['cliff-pavilion', 'mist-cave']),
  }),
});

export const WORLD_EDGES = Object.freeze([
  Object.freeze(['academy-hall', 'south-street']),
  Object.freeze(['academy-hall', 'tea-house']),
  Object.freeze(['family-hall', 'courtyard']),
  Object.freeze(['courtyard', 'south-street']),
  Object.freeze(['tea-house', 'south-street']),
  Object.freeze(['tea-house', 'craft-lane']),
  Object.freeze(['craft-lane', 'south-street']),
  Object.freeze(['south-street', 'herb-slope']),
  Object.freeze(['south-street', 'river-pier']),
  Object.freeze(['herb-slope', 'medicinal-valley']),
  Object.freeze(['herb-slope', 'bamboo-woods']),
  Object.freeze(['herb-slope', 'river-pier']),
  Object.freeze(['bamboo-woods', 'medicinal-valley']),
  Object.freeze(['bamboo-woods', 'cliff-pavilion']),
  Object.freeze(['bamboo-woods', 'old-shrine']),
  Object.freeze(['cliff-pavilion', 'old-shrine']),
  Object.freeze(['cliff-pavilion', 'hidden-grotto']),
  Object.freeze(['old-shrine', 'moon-bridge']),
  Object.freeze(['old-shrine', 'mist-cave']),
  Object.freeze(['river-pier', 'moon-bridge']),
  Object.freeze(['mist-cave', 'hidden-grotto']),
  Object.freeze(['mist-cave', 'river-pier']),
  Object.freeze(['river-pier', 'ferry-deck']),
]);

const ALL_SLOTS = Object.freeze(['morning', 'noon', 'dusk', 'night']);
const DAY_SLOTS = Object.freeze(['morning', 'noon', 'dusk']);
const EVENING_SLOTS = Object.freeze(['dusk', 'night']);

// Time-of-day schedules for all NPCs (all labels <= 6 chars).
export const NPC_SCHEDULES = Object.freeze({
  master: Object.freeze({ scene: 'courtyard', name: '银发老师', slots: ALL_SLOTS }),
  steward: Object.freeze({ scene: 'family-hall', name: '家中管家', slots: ALL_SLOTS }),
  librarian: Object.freeze({ scene: 'academy-hall', name: '传法执事', slots: ALL_SLOTS }),
  'arena-master': Object.freeze({ scene: 'academy-hall', name: '演武教头', slots: ALL_SLOTS }),
  noodle: Object.freeze({ scene: 'south-street', name: '面摊摊主', slots: ALL_SLOTS }),
  herb: Object.freeze({ scene: 'south-street', name: '药铺掌柜', slots: DAY_SLOTS }),
  'pier-outpost': Object.freeze({ scene: 'south-street', name: '渡口管事', slots: ALL_SLOTS }),
  storyteller: Object.freeze({ scene: 'tea-house', name: '说书先生', slots: ALL_SLOTS }),
  'rival-guest': Object.freeze({ scene: 'tea-house', name: '陆沉舟', slots: ALL_SLOTS }),
  alchemist: Object.freeze({ scene: 'craft-lane', name: '坊市丹师', slots: DAY_SLOTS }),
  'talisman-master': Object.freeze({ scene: 'craft-lane', name: '符箓画师', slots: ALL_SLOTS }),
  'forge-stall': Object.freeze({ scene: 'craft-lane', name: '坊市铁匠', slots: DAY_SLOTS }),
  'night-merchant': Object.freeze({ scene: 'craft-lane', name: '深夜书商', slots: Object.freeze(['night']) }),
  gatherer: Object.freeze({ scene: 'herb-slope', name: '采药人', slots: ALL_SLOTS }),
  'valley-hermit': Object.freeze({ scene: 'medicinal-valley', name: '隐世药叟', slots: ALL_SLOTS }),
  'wood-scout': Object.freeze({ scene: 'bamboo-woods', name: '巡林散修', slots: ALL_SLOTS }),
  'rival-duel': Object.freeze({ scene: 'cliff-pavilion', name: '陆沉舟', slots: ALL_SLOTS }),
  'shrine-guard': Object.freeze({ scene: 'old-shrine', name: '守祠老卒', slots: ALL_SLOTS }),
  'zither-cultivator': Object.freeze({ scene: 'moon-bridge', name: '断桥琴修', slots: EVENING_SLOTS }),
  boatman: Object.freeze({ scene: 'river-pier', name: '渡口船家', slots: ALL_SLOTS }),
  'farewell-guest': Object.freeze({ scene: 'river-pier', name: '江畔旧识', slots: ALL_SLOTS }),
  'deck-captain': Object.freeze({ scene: 'ferry-deck', name: '渡舟船主', slots: ALL_SLOTS }),
});

// Regenerating gathering nodes across the 16 scenes (cooldown in clock totalTurns).
export const GATHER_NODES = Object.freeze({
  'spirit-herb': Object.freeze({
    scene: 'herb-slope',
    itemDef: 'herb',
    qty: 2,
    label: '青露灵草',
    cooldownTurns: 1,
  }),
  'rare-herb-node': Object.freeze({
    scene: 'medicinal-valley',
    itemDef: 'red_lotus',
    qty: 1,
    label: '九叶赤莲',
    cooldownTurns: 2,
  }),
  'bamboo-dew-node': Object.freeze({
    scene: 'bamboo-woods',
    itemDef: 'bamboo_dew',
    qty: 2,
    label: '竹心露',
    cooldownTurns: 1,
  }),
  'cold-stone-node': Object.freeze({
    scene: 'mist-cave',
    itemDef: 'cold_stone',
    qty: 2,
    label: '寒潭石',
    cooldownTurns: 1,
  }),
});

export function isGatherNodeReady(story, clock, nodeId) {
  const spec = GATHER_NODES[nodeId];
  if (!spec) return false;
  const lastTurn = story?.gathering?.[nodeId];
  if (typeof lastTurn !== 'number' || lastTurn < 0) return true;
  const currentTurn = clock?.totalTurns ?? 0;
  return currentTurn - lastTurn >= spec.cooldownTurns;
}

export function isHiddenGrottoUnlocked(state) {
  const story = state?.story;
  if (!story) return false;
  if (story.grotto?.unlocked || story.grotto?.visited) return true;
  if (story.cliffPavilion?.chestOpened) return true;
  if (story.shrine?.steleRubbed && story.shrine?.solved) return true;
  if (story.cave?.gateOpened || story.cave?.cleared) return true;
  if (state.inventory && countItem(state.inventory, 'tea_letter', 'all') > 0) return true;
  return false;
}

// Foot-portal routing table across all 14 scenes.
const PORTAL_ROUTES = Object.freeze({
  courtyard: Object.freeze({
    'to-family-hall': Object.freeze({ targetScene: 'family-hall', spawnKey: 'from-courtyard', timeCost: 0 }),
    'to-south-street': Object.freeze({ targetScene: 'south-street', spawnKey: 'from-courtyard', timeCost: 0 }),
  }),
  'family-hall': Object.freeze({
    'to-courtyard': Object.freeze({ targetScene: 'courtyard', spawnKey: 'from-family-hall', timeCost: 0 }),
  }),
  'south-street': Object.freeze({
    'to-courtyard': Object.freeze({ targetScene: 'courtyard', spawnKey: 'from-south-street', timeCost: 0 }),
    'to-academy-hall': Object.freeze({ targetScene: 'academy-hall', spawnKey: 'from-south-street', timeCost: 0 }),
    'to-tea-house': Object.freeze({ targetScene: 'tea-house', spawnKey: 'from-south-street', timeCost: 0 }),
    'to-craft-lane': Object.freeze({ targetScene: 'craft-lane', spawnKey: 'from-south-street', timeCost: 0 }),
    'to-herb-slope': Object.freeze({ targetScene: 'herb-slope', spawnKey: 'from-south-street', timeCost: 0 }),
    'to-river-pier': Object.freeze({ targetScene: 'river-pier', spawnKey: 'from-south-street', timeCost: 0 }),
  }),
  'academy-hall': Object.freeze({
    'to-south-street': Object.freeze({ targetScene: 'south-street', spawnKey: 'from-academy-hall', timeCost: 0 }),
    'to-tea-house': Object.freeze({ targetScene: 'tea-house', spawnKey: 'from-academy-hall', timeCost: 0 }),
  }),
  'tea-house': Object.freeze({
    'to-south-street': Object.freeze({ targetScene: 'south-street', spawnKey: 'from-tea-house', timeCost: 0 }),
    'to-craft-lane': Object.freeze({ targetScene: 'craft-lane', spawnKey: 'from-tea-house', timeCost: 0 }),
    'to-academy-hall': Object.freeze({ targetScene: 'academy-hall', spawnKey: 'from-tea-house', timeCost: 0 }),
  }),
  'craft-lane': Object.freeze({
    'to-south-street': Object.freeze({ targetScene: 'south-street', spawnKey: 'from-craft-lane', timeCost: 0 }),
    'to-tea-house': Object.freeze({ targetScene: 'tea-house', spawnKey: 'from-craft-lane', timeCost: 0 }),
  }),
  'herb-slope': Object.freeze({
    'to-south-street': Object.freeze({ targetScene: 'south-street', spawnKey: 'from-herb-slope', timeCost: 0 }),
    'to-medicinal-valley': Object.freeze({ targetScene: 'medicinal-valley', spawnKey: 'from-herb-slope', timeCost: 0 }),
    'to-bamboo-woods': Object.freeze({ targetScene: 'bamboo-woods', spawnKey: 'from-herb-slope', timeCost: 0 }),
    'to-river-pier': Object.freeze({ targetScene: 'river-pier', spawnKey: 'from-herb-slope', timeCost: 0 }),
  }),
  'medicinal-valley': Object.freeze({
    'to-herb-slope': Object.freeze({ targetScene: 'herb-slope', spawnKey: 'from-medicinal-valley', timeCost: 0 }),
    'to-bamboo-woods': Object.freeze({ targetScene: 'bamboo-woods', spawnKey: 'from-medicinal-valley', timeCost: 0 }),
  }),
  'bamboo-woods': Object.freeze({
    'to-herb-slope': Object.freeze({ targetScene: 'herb-slope', spawnKey: 'from-bamboo-woods', timeCost: 0 }),
    'to-medicinal-valley': Object.freeze({ targetScene: 'medicinal-valley', spawnKey: 'from-bamboo-woods', timeCost: 0 }),
    'to-cliff-pavilion': Object.freeze({ targetScene: 'cliff-pavilion', spawnKey: 'from-bamboo-woods', timeCost: 0 }),
    'to-old-shrine': Object.freeze({ targetScene: 'old-shrine', spawnKey: 'from-bamboo-woods', timeCost: 0 }),
  }),
  'cliff-pavilion': Object.freeze({
    'to-bamboo-woods': Object.freeze({ targetScene: 'bamboo-woods', spawnKey: 'from-cliff-pavilion', timeCost: 0 }),
    'to-old-shrine': Object.freeze({ targetScene: 'old-shrine', spawnKey: 'from-cliff-pavilion', timeCost: 0 }),
    'to-hidden-grotto': Object.freeze({ targetScene: 'hidden-grotto', spawnKey: 'from-cliff-pavilion', timeCost: 0 }),
  }),
  'old-shrine': Object.freeze({
    'to-bamboo-woods': Object.freeze({ targetScene: 'bamboo-woods', spawnKey: 'from-old-shrine', timeCost: 0 }),
    'to-cliff-pavilion': Object.freeze({ targetScene: 'cliff-pavilion', spawnKey: 'from-old-shrine', timeCost: 0 }),
    'to-moon-bridge': Object.freeze({ targetScene: 'moon-bridge', spawnKey: 'from-old-shrine', timeCost: 0 }),
    'to-mist-cave': Object.freeze({ targetScene: 'mist-cave', spawnKey: 'from-old-shrine', timeCost: 0 }),
  }),
  'moon-bridge': Object.freeze({
    'to-river-pier': Object.freeze({ targetScene: 'river-pier', spawnKey: 'from-moon-bridge', timeCost: 0 }),
    'to-old-shrine': Object.freeze({ targetScene: 'old-shrine', spawnKey: 'from-moon-bridge', timeCost: 0 }),
  }),
  'mist-cave': Object.freeze({
    'to-old-shrine': Object.freeze({ targetScene: 'old-shrine', spawnKey: 'from-mist-cave', timeCost: 0 }),
    'to-hidden-grotto': Object.freeze({ targetScene: 'hidden-grotto', spawnKey: 'from-mist-cave', timeCost: 0 }),
    'to-river-pier': Object.freeze({ targetScene: 'river-pier', spawnKey: 'from-mist-cave', timeCost: 0 }),
  }),
  'hidden-grotto': Object.freeze({
    'to-cliff-pavilion': Object.freeze({ targetScene: 'cliff-pavilion', spawnKey: 'from-hidden-grotto', timeCost: 0 }),
    'to-mist-cave': Object.freeze({ targetScene: 'mist-cave', spawnKey: 'from-hidden-grotto', timeCost: 0 }),
  }),
  'river-pier': Object.freeze({
    'to-south-street': Object.freeze({ targetScene: 'south-street', spawnKey: 'from-river-pier', timeCost: 0 }),
    'to-moon-bridge': Object.freeze({ targetScene: 'moon-bridge', spawnKey: 'from-river-pier', timeCost: 0 }),
    'to-ferry-deck': Object.freeze({ targetScene: 'ferry-deck', spawnKey: 'from-river-pier', timeCost: 0 }),
  }),
  'ferry-deck': Object.freeze({
    'to-river-pier': Object.freeze({ targetScene: 'river-pier', spawnKey: 'from-ferry-deck', timeCost: 0 }),
  }),
});

export function canUsePortal(state, portalId) {
  const story = state?.story;
  const scene = story?.scene || 'courtyard';
  const route = PORTAL_ROUTES[scene]?.[portalId];
  if (!route) {
    return Object.freeze({
      allowed: false,
      reason: '此处并无通往该处的出口。',
      targetScene: scene,
      spawnKey: 'default',
      timeCost: 0,
    });
  }

  if (scene === 'courtyard' && portalId === 'to-south-street' && !story.lesson.farewellDone) {
    return Object.freeze({
      allowed: false,
      reason: '须先完成首课切磋并向老师辞行。',
      targetScene: route.targetScene,
      spawnKey: route.spawnKey,
      timeCost: 0,
    });
  }

  if (scene === 'herb-slope' && portalId === 'to-river-pier' && story.slope.status !== 'resolved') {
    return Object.freeze({
      allowed: false,
      reason: '青鳞妖狼堵住下坡石径，须先化解。',
      targetScene: route.targetScene,
      spawnKey: route.spawnKey,
      timeCost: 0,
    });
  }

  if (scene === 'old-shrine' && portalId === 'to-mist-cave') {
    const caveOpen = Boolean(
      story.shrine?.solved ||
        story.shrine?.golemStatus === 'cleared' ||
        story.shrine?.waterCharmObtained,
    );
    if (!caveOpen) {
      return Object.freeze({
        allowed: false,
        reason: '须先解三灯阵或过石傀，方见潭口。',
        targetScene: route.targetScene,
        spawnKey: route.spawnKey,
        timeCost: 0,
      });
    }
  }

  if (portalId === 'to-hidden-grotto' && !isHiddenGrottoUnlocked(state)) {
    return Object.freeze({
      allowed: false,
      reason: '需凭茶楼密信、古亭石匣或旧祠线索开启。',
      targetScene: route.targetScene,
      spawnKey: route.spawnKey,
      timeCost: 0,
    });
  }

  if (scene === 'mist-cave' && portalId === 'to-river-pier' && !story.cave?.cleared) {
    return Object.freeze({
      allowed: false,
      reason: '雾潭妖将未平，水路捷径尚未通行。',
      targetScene: route.targetScene,
      spawnKey: route.spawnKey,
      timeCost: 0,
    });
  }

  if (scene === 'river-pier' && portalId === 'to-ferry-deck' && !story.pier?.boarded) {
    return Object.freeze({
      allowed: false,
      reason: '请先向船家或跳板出示登舟凭证。',
      targetScene: route.targetScene,
      spawnKey: route.spawnKey,
      timeCost: 0,
    });
  }

  return Object.freeze({
    allowed: true,
    targetScene: route.targetScene,
    spawnKey: route.spawnKey,
    timeCost: route.timeCost,
  });
}

export function canFastTravel(state, targetScene) {
  const story = state?.story;
  const current = story?.scene || 'courtyard';

  if (!WORLD_NODES[targetScene]) {
    return Object.freeze({
      allowed: false,
      reason: '舆图上无此去处。',
      timeCost: 0,
      spawnKey: 'default',
    });
  }
  if (current === targetScene) {
    return Object.freeze({
      allowed: false,
      reason: '已身处此处，无须快行。',
      timeCost: 0,
      spawnKey: 'default',
    });
  }

  const isHousePair =
    (current === 'courtyard' && targetScene === 'family-hall') ||
    (current === 'family-hall' && targetScene === 'courtyard');

  if (!story?.lesson?.farewellDone && !isHousePair) {
    return Object.freeze({
      allowed: false,
      reason: '须先向老师辞行，方可出城游历。',
      timeCost: 0,
      spawnKey: 'default',
    });
  }

  if (targetScene === 'ferry-deck' && !story?.pier?.boarded) {
    return Object.freeze({
      allowed: false,
      reason: '须先在临江渡口择凭登舟。',
      timeCost: 0,
      spawnKey: 'default',
    });
  }

  if (targetScene === 'hidden-grotto' && !isHiddenGrottoUnlocked(state)) {
    return Object.freeze({
      allowed: false,
      reason: '灵脉秘窟隐于深崖，尚缺入窟线索。',
      timeCost: 0,
      spawnKey: 'default',
    });
  }

  const visited = Array.isArray(story?.visitedScenes) ? story.visitedScenes : ['courtyard'];
  const unlocked = Array.isArray(story?.unlockedScenes) ? story.unlockedScenes : ['courtyard', 'family-hall'];
  const known =
    visited.includes(targetScene) ||
    unlocked.includes(targetScene) ||
    (targetScene === 'hidden-grotto' && isHiddenGrottoUnlocked(state));

  if (!known) {
    return Object.freeze({
      allowed: false,
      reason: '尚未探明此地路径，请先步行前往。',
      timeCost: 0,
      spawnKey: 'default',
    });
  }

  return Object.freeze({
    allowed: true,
    timeCost: isHousePair ? 0 : 1,
    spawnKey: 'default',
  });
}

function getSceneIndicator(state, sceneId) {
  const story = state?.story;
  const clock = state?.clock || { day: 1, slot: 'morning', totalTurns: 0 };
  const realm = state?.cultivation?.realm ?? 1;
  if (!story) return null;

  if (sceneId === 'courtyard') {
    if (!story.lesson.farewellDone) return 'main';
    if (realm >= 3 && !story.lesson.peakTrialWon) return 'side';
    if (realm >= 2 && !story.lesson.advTrialDone) return 'side';
    return null;
  }
  if (sceneId === 'family-hall') {
    if (!story.sideQuests?.familyFarewell?.dinnerDone) return 'side';
    return null;
  }
  if (sceneId === 'academy-hall') {
    if (!story.academy?.allHeartsUnlocked || !story.academy?.gauntletCleared) return 'side';
    return null;
  }
  if (sceneId === 'south-street') {
    if (story.lesson.farewellDone && story.street.steps.length === 0) return 'main';
    const b = story.bounties || {};
    const anyReadyBounty =
      (b['bounty-wolf'] === 'active' && story.slope.status === 'resolved') ||
      (b['bounty-rogue'] === 'active' && story.bamboo?.rogueStatus === 'cleared') ||
      (b['bounty-shrine'] === 'active' &&
        (story.shrine?.golemStatus === 'cleared' || story.shrine?.waterCharmObtained));
    if (
      anyReadyBounty ||
      (story.sideQuests?.noodleDebt?.ledgerFound && !story.sideQuests.noodleDebt.returned) ||
      (story.sideQuests?.herbTrail?.stage === 1 && !story.sideQuests.herbTrail.deliveredHerbs)
    ) {
      return 'side';
    }
    return null;
  }
  if (sceneId === 'tea-house') {
    if (!story.teaHouse?.debateWon || !story.teaHouse?.metRival) return 'side';
    return null;
  }
  if (sceneId === 'craft-lane') {
    if (clock.slot === 'night' && !story.sideQuests?.nightTalk?.appraised) return 'side';
    if (!story.craft?.visited && story.lesson.farewellDone) return 'shop';
    return null;
  }
  if (sceneId === 'herb-slope') {
    if (story.slope.status !== 'resolved') return 'main';
    if (isGatherNodeReady(story, clock, 'spirit-herb')) return 'gather';
    return null;
  }
  if (sceneId === 'medicinal-valley') {
    if (!story.valley?.heartSpringAwarded) return 'side';
    if (story.valley?.toadStatus === 'cleared' && isGatherNodeReady(story, clock, 'rare-herb-node')) {
      return 'gather';
    }
    return null;
  }
  if (sceneId === 'bamboo-woods') {
    if (story.bamboo?.rogueStatus !== 'cleared') return 'side';
    if (!story.sideQuests?.bambooSword?.comprehended) return 'side';
    if (isGatherNodeReady(story, clock, 'bamboo-dew-node')) return 'gather';
    return null;
  }
  if (sceneId === 'cliff-pavilion') {
    if (!story.cliffPavilion?.duelWon || !story.cliffPavilion?.chestOpened) return 'side';
    return null;
  }
  if (sceneId === 'old-shrine') {
    if (!story.shrine?.waterCharmObtained) return 'main';
    return null;
  }
  if (sceneId === 'moon-bridge') {
    if (!story.moonBridge?.assassinDefeated) {
      return clock.slot === 'dusk' || clock.slot === 'night' ? 'side' : null;
    }
    return null;
  }
  if (sceneId === 'mist-cave') {
    if (!story.cave?.cleared) return 'boss';
    if (isGatherNodeReady(story, clock, 'cold-stone-node')) return 'gather';
    return null;
  }
  if (sceneId === 'hidden-grotto') {
    if (!story.grotto?.reliquaryOpened) return 'boss';
    return null;
  }
  if (sceneId === 'river-pier') {
    if (story.cave?.cleared && !story.pier.boarded) return 'main';
    if (story.sideQuests?.herbTrail?.deliveredHerbs && !story.sideQuests.herbTrail.boatmanCured) {
      return 'side';
    }
    if (clock.day >= 3 && !story.pier.boarded) return 'main';
    return null;
  }
  if (sceneId === 'ferry-deck') {
    if (story.pier.boarded && !story.pier.departed) return 'main';
    return null;
  }
  return null;
}

function getActiveNpcsInScene(state, sceneId) {
  const clock = state?.clock || { day: 1, slot: 'morning', totalTurns: 0 };
  const names = [];
  for (const [id, spec] of Object.entries(NPC_SCHEDULES)) {
    if (spec.scene !== sceneId) continue;
    if (!isNpcActiveAt(spec.slots, clock)) continue;
    if (id === 'rival-guest' && state?.story?.cliffPavilion?.duelDone) continue;
    if (id === 'farewell-guest' && state?.story?.slope?.gathererSaved) {
      names.push('采药人');
    } else {
      names.push(spec.name);
    }
  }
  return names;
}

export function getVisibleHotspots(state, sceneId) {
  const target = sceneId || state?.story?.scene || 'courtyard';
  const story = state?.story;
  const clock = state?.clock || { day: 1, slot: 'morning', totalTurns: 0 };
  const realm = state?.cultivation?.realm ?? 1;
  const result = {};

  const put = (id, visible, label, tag = '', indicator = null) => {
    result[id] = Object.freeze({ visible: Boolean(visible), label, tag, indicator });
  };

  if (target === 'courtyard') {
    const masterInd = !story.lesson.farewellDone
      ? 'main'
      : (realm >= 3 && !story.lesson.peakTrialWon) || (realm >= 2 && !story.lesson.advTrialDone)
        ? 'side'
        : null;
    put('master', true, '银发老师', story.lesson.farewellDone ? '可切磋' : '入门首课', masterInd);
    put('chest', true, '家中木匣', '存装', null);
    put('meditation-mat', true, '静心蒲团', '吐纳', null);
    put('alchemy-stove', true, '庭院丹炉', '炼丹', null);
  } else if (target === 'family-hall') {
    const ff = story.sideQuests?.familyFarewell || {};
    put('steward', true, '家中管家', ff.dinnerDone ? '已辞家' : '家宅临别', ff.dinnerDone ? null : 'side');
    put('family-ledger', true, '家中账册', ff.ledgerSettled ? '已清账' : '待清点', ff.ledgerSettled ? null : 'side');
    put('ancestral-box', true, '祖传匣子', ff.keepsakeChoice ? '已定夺' : '家传旧物', ff.keepsakeChoice ? null : 'side');
  } else if (target === 'academy-hall') {
    const ac = story.academy || {};
    put(
      'librarian',
      true,
      '传法执事',
      ac.allHeartsUnlocked ? '三诀已全' : '残卷心法',
      ac.allHeartsUnlocked ? null : 'side',
    );
    put(
      'arena-master',
      true,
      '演武教头',
      ac.gauntletCleared ? '三关魁首' : '三关演武',
      ac.gauntletCleared && ac.gauntletArtClaimed ? null : 'boss',
    );
    put('lore-desk', true, '残卷书案', ac.allHeartsUnlocked ? '心法典藏' : '残卷线索', null);
    put('bronze-dummy', true, '演武铜人', '试招练手', null);
  } else if (target === 'south-street') {
    const nd = story.sideQuests?.noodleDebt || {};
    const ht = story.sideQuests?.herbTrail || {};
    const herbOpen = isNpcActiveAt(NPC_SCHEDULES.herb.slots, clock);
    put(
      'noodle',
      true,
      '街口面摊',
      nd.returned ? '热面飘香' : nd.ledgerFound ? '可交账' : '热锅冒烟',
      nd.ledgerFound && !nd.returned ? 'side' : !nd.accepted && story.lesson.farewellDone ? 'side' : null,
    );
    put(
      'herb',
      true,
      '百草药铺',
      herbOpen ? (ht.deliveredHerbs ? '药成待送' : '药柜飘香') : '夜间暂歇',
      herbOpen ? (ht.stage >= 1 && !ht.deliveredHerbs ? 'side' : 'shop') : null,
    );
    put('pier-outpost', true, '渡口前哨', '船讯', story.street.steps.length === 0 ? 'main' : null);
    put('noticeboard', true, '城南告示', '悬赏榜', 'side');
  } else if (target === 'tea-house') {
    const th = story.teaHouse || {};
    const cp = story.cliffPavilion || {};
    put('storyteller', true, '说书先生', th.debateWon ? '论道已胜' : '听书论道', th.debateWon ? null : 'side');
    put(
      'rival-guest',
      !cp.duelDone,
      '陆沉舟',
      th.metRival ? '古亭候战' : '流云剑客',
      !th.metRival ? 'side' : null,
    );
    put(
      'tea-table',
      true,
      '临水茶案',
      story.scrollFrags?.teaTable ? '品茗候时' : '暗格残卷',
      !story.scrollFrags?.teaTable ? 'side' : null,
    );
  } else if (target === 'craft-lane') {
    const alcOpen = isNpcActiveAt(NPC_SCHEDULES.alchemist.slots, clock);
    const forgeOpen = isNpcActiveAt(NPC_SCHEDULES['forge-stall'].slots, clock);
    const nightOpen = isNpcActiveAt(NPC_SCHEDULES['night-merchant'].slots, clock);
    const nt = story.sideQuests?.nightTalk || {};
    put('alchemist', alcOpen, '坊市丹师', '丹摊', 'shop');
    put('talisman-master', true, '符箓画师', '符摊', 'shop');
    put('forge-stall', forgeOpen, '铁匠铺子', '淬器', 'shop');
    put(
      'night-merchant',
      nightOpen,
      '深夜书摊',
      nt.appraised ? '夜集奇珍' : '子夜鉴宝',
      nightOpen ? (nt.appraised ? 'shop' : 'side') : null,
    );
  } else if (target === 'herb-slope') {
    const wolfAlive = story.slope.status !== 'resolved';
    const herbReady = !wolfAlive && isGatherNodeReady(story, clock, 'spirit-herb');
    put('gatherer', true, '采药人', wolfAlive ? '受困岩后' : '承情致谢', wolfAlive ? 'main' : null);
    put('wolf', wolfAlive, '青鳞妖狼', '妖兽拦路', wolfAlive ? 'boss' : null);
    put('spirit-herb', true, '青露灵草', wolfAlive ? '妖狼近侧' : herbReady ? '可采摘' : '待再生', herbReady ? 'gather' : null);
    put('spirit-spring', true, '山间灵泉', '吐纳休整', null);
  } else if (target === 'medicinal-valley') {
    const val = story.valley || {};
    const toadAlive = val.toadStatus !== 'cleared';
    const lotusReady = !toadAlive && isGatherNodeReady(story, clock, 'rare-herb-node');
    put(
      'valley-hermit',
      true,
      '隐世药叟',
      val.heartSpringAwarded ? '已传回春' : '幽谷采药',
      val.heartSpringAwarded ? null : 'side',
    );
    put('venom-toad', toadAlive, '碧瘴毒蟾', '毒潭守莲', toadAlive ? 'boss' : null);
    put(
      'rare-herb-node',
      true,
      '九叶赤莲',
      toadAlive ? '毒蟾盘踞' : lotusReady ? '可采摘' : '待抽新蕾',
      lotusReady ? 'gather' : null,
    );
    put('herb-pool', true, '灵泉药鼎', '炼丹吐纳', null);
  } else if (target === 'bamboo-woods') {
    const rogueAlive = story.bamboo?.rogueStatus !== 'cleared';
    const bs = story.sideQuests?.bambooSword || {};
    const dewReady = isGatherNodeReady(story, clock, 'bamboo-dew-node');
    put('wood-scout', true, '巡林散修', bs.scoutSparred ? '竹林切磋' : '林间守望', !bs.comprehended ? 'side' : null);
    put('sword-stele', true, '剑痕古碑', bs.comprehended ? '已悟碑意' : '可观剑痕', !bs.comprehended || !story.scrollFrags?.swordStele ? 'side' : null);
    put('rogue', rogueAlive, '黑风劫修', '截道恶修', rogueAlive ? 'boss' : null);
    put('bamboo-dew-node', true, '青竹灵露', dewReady ? '可采集' : '待再生', dewReady ? 'gather' : null);
  } else if (target === 'cliff-pavilion') {
    const cp = story.cliffPavilion || {};
    put(
      'rival-duel',
      true,
      '陆沉舟',
      cp.duelWon ? '论剑已胜' : '古亭论剑',
      cp.duelWon ? null : 'boss',
    );
    put(
      'cliff-chest',
      true,
      '古亭石匣',
      cp.chestOpened ? '已启石匣' : '密信暗匣',
      cp.chestOpened ? null : 'side',
    );
    put('cliff-view', true, '望江绝壁', '高台吐纳', null);
  } else if (target === 'old-shrine') {
    const sh = story.shrine || { lanterns: [true, false, true], solved: false, golemStatus: 'guarding' };
    const golemAlive = sh.golemStatus !== 'cleared';
    put(
      'shrine-guard',
      true,
      '守祠老卒',
      sh.waterCharmObtained ? '已赠玉符' : sh.solved ? '阵已归位' : '旧祠守阵',
      !sh.waterCharmObtained ? 'main' : null,
    );
    put('lantern-left', true, '左石灯', sh.lanterns[0] ? '灯明' : '灯灭', sh.solved ? null : 'main');
    put('lantern-mid', true, '中石灯', sh.lanterns[1] ? '灯明' : '灯灭', sh.solved ? null : 'main');
    put('lantern-right', true, '右石灯', sh.lanterns[2] ? '灯明' : '灯灭', sh.solved ? null : 'main');
    put('golem', golemAlive, '石傀守卫', '岩盾护祠', golemAlive ? 'boss' : null);
    put('ancient-stele', true, '旧祠古碑', sh.steleRubbed ? '已拓碑文' : '水阵铭文', !sh.steleRubbed || !story.scrollFrags?.ancientStele ? 'side' : null);
  } else if (target === 'moon-bridge') {
    const mb = story.moonBridge || {};
    const zitherOpen = isNpcActiveAt(NPC_SCHEDULES['zither-cultivator'].slots, clock);
    const assassinVisible =
      clock.slot === 'night' && Boolean(mb.zitherSolved || mb.assassinUnlocked) && !mb.assassinDefeated;
    put(
      'zither-cultivator',
      zitherOpen,
      '断桥琴修',
      mb.assassinDefeated ? '断桥知音' : mb.zitherSolved ? '夜影将至' : '暮夜抚琴',
      zitherOpen && !mb.assassinDefeated ? 'side' : null,
    );
    put(
      'zither-stone',
      true,
      '古琴青石',
      mb.zitherSolved ? '余韵未绝' : '五音共鸣',
      !mb.zitherSolved ? 'side' : null,
    );
    put(
      'shadow-assassin',
      assassinVisible,
      '幽影剑客',
      '子夜伏击',
      assassinVisible ? 'boss' : null,
    );
  } else if (target === 'mist-cave') {
    const cv = story.cave || { serpentDefeated: false, gateOpened: false, bossDefeated: false };
    const stoneReady = isGatherNodeReady(story, clock, 'cold-stone-node');
    put('serpent', !cv.serpentDefeated, '水煞灵蛇', '外潭妖蛇', !cv.serpentDefeated ? 'boss' : null);
    put(
      'cave-array-gate',
      cv.serpentDefeated && !cv.gateOpened,
      '封水阵门',
      '待破阵',
      cv.serpentDefeated && !cv.gateOpened ? 'main' : null,
    );
    put('cold-stone-node', true, '寒潭灵石', stoneReady ? '可采集' : '待再生', stoneReady ? 'gather' : null);
    put(
      'tide-boss',
      cv.gateOpened && !cv.bossDefeated,
      '雾潭妖将',
      '深潭妖将',
      cv.gateOpened && !cv.bossDefeated ? 'boss' : null,
    );
  } else if (target === 'hidden-grotto') {
    const gr = story.grotto || {};
    put(
      'secret-guardian',
      !gr.guardianDefeated,
      '玄冰古傀',
      '镇脉古傀',
      !gr.guardianDefeated ? 'boss' : null,
    );
    put('spirit-altar', true, '灵脉古坛', '顶阶吐纳', null);
    put(
      'jade-reliquary',
      true,
      '太虚玉匣',
      gr.reliquaryOpened ? '已取灵玉' : gr.guardianDefeated ? '可启玉匣' : '古傀护匣',
      !gr.reliquaryOpened ? 'side' : null,
    );
  } else if (target === 'river-pier') {
    const ht = story.sideQuests?.herbTrail || {};
    put(
      'boatman',
      true,
      '渡口船家',
      story.pier.boarded ? '已定船位' : ht.deliveredHerbs && !ht.boatmanCured ? '待送汤药' : '候潮过江',
      ht.deliveredHerbs && !ht.boatmanCured ? 'side' : story.cave?.cleared && !story.pier.boarded ? 'main' : null,
    );
    put('cargo-tally', true, '码头点货', '帮工赚石', null);
    const guest = shoreGuest(story);
    const awaited = guest && !story.pier.farewellsDone.includes('pier-group');
    result['farewell-guest'] = Object.freeze({
      visible: true,
      label: guest?.name || '渡口老客',
      actorKey: guest?.portraitKey || 'farewellGuest',
      tag: '临江送行',
      indicator: awaited ? 'side' : null,
    });
    put('boarding-plank', true, '登船跳板', story.pier.boarded ? '登舟甲板' : '红帆待发', story.cave?.cleared ? 'main' : null);
  } else if (target === 'ferry-deck') {
    put('deck-captain', true, '渡舟船主', '待命启航', 'main');
    put('deck-rail', true, '甲板江栏', story.pier.deckGazed ? '已望江雾' : '凭栏望江', null);
    put('deck-farewell', true, shoreGuest(story) ? '挥手作别' : '回望江城', '别离岸上', null);
  }

  return deepFreeze(result);
}

export function getWorldMapData(state) {
  const story = state?.story;
  const current = story?.scene || 'courtyard';
  const visited = Array.isArray(story?.visitedScenes) ? story.visitedScenes : ['courtyard'];
  const unlocked = Array.isArray(story?.unlockedScenes) ? story.unlockedScenes : ['courtyard', 'family-hall'];
  const grottoOpen = isHiddenGrottoUnlocked(state);

  return deepFreeze(
    WORLD_SCENE_IDS.map((id) => {
      const node = WORLD_NODES[id];
      const travel = canFastTravel(state, id);
      const isVisited = visited.includes(id);
      const isUnlocked =
        isVisited || unlocked.includes(id) || (id === 'hidden-grotto' && grottoOpen);
      return {
        id: node.id,
        name: node.name,
        tag: node.tag,
        act: node.act,
        x: node.mapX,
        y: node.mapY,
        neighbors: node.neighbors,
        current: current === id,
        visited: isVisited,
        unlocked: isUnlocked,
        canTravel: travel.allowed,
        timeCost: travel.timeCost,
        reason: travel.reason || '',
        indicator: isUnlocked ? getSceneIndicator(state, id) : null,
        activeNpcs: isUnlocked ? getActiveNpcsInScene(state, id) : [],
        summary: isUnlocked ? node.summary : '尚未探明去路，可沿相邻路径前往。',
      };
    }),
  );
}
