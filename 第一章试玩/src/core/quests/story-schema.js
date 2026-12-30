// Initial story schema, validator, affinity helpers, met-NPC tracking, scene-entry hooks, and UI-safe builders (Wave 5).
// Zero DOM, zero Three.js, zero disk I/O. Every tracker nextStep <= 15 chars to prevent ellipsis clipping.

import { getArtById } from '../combat.js';
import * as cultivationApi from '../cultivation.js';
import { setTrackedAgreement, upsertAgreement } from '../journal.js';
import { cloneValue, deepFreeze } from '../rules.js';
import { WORLD_SCENE_IDS } from './world-graph.js';

export const BARTER_STONE_COST = 2;

const AFFINITY_TAGS = Object.freeze(['初识', '熟络', '信赖', '深交']);

const HOTSPOT_TO_NPC_ID = Object.freeze({
  master: 'master',
  steward: 'steward',
  librarian: 'librarian',
  'arena-master': 'arenaMaster',
  noodle: 'noodle',
  herb: 'herbalist',
  'pier-outpost': 'pierScout',
  storyteller: 'storyteller',
  'rival-guest': 'rivalNpc',
  'rival-duel': 'rivalNpc',
  alchemist: 'alchemist',
  'talisman-master': 'talismanMaster',
  'forge-stall': 'blacksmith',
  'night-merchant': 'nightMerchant',
  gatherer: 'gatherer',
  'valley-hermit': 'valleyHermit',
  'wood-scout': 'woodScout',
  'shrine-guard': 'shrineGuard',
  'zither-cultivator': 'zitherCultivator',
  boatman: 'boatman',
  'deck-captain': 'boatman',
});

export function safeUnlockCompanion(cultivation, companionId) {
  if (!cultivation || !companionId) return cultivation;
  if (typeof cultivationApi.unlockCompanion === 'function') {
    return cultivationApi.unlockCompanion(cultivation, companionId);
  }
  const next = cloneValue(cultivation);
  const list = Array.isArray(next.unlockedCompanions) ? next.unlockedCompanions : [];
  if (!list.includes(companionId)) list.push(companionId);
  next.unlockedCompanions = list;
  if (!next.activeCompanion) next.activeCompanion = companionId;
  return deepFreeze(next);
}

export function getAffinityTag(story, npcKey) {
  const val = Number(story?.affinities?.[npcKey] ?? 0);
  const idx = Math.max(0, Math.min(AFFINITY_TAGS.length - 1, Math.floor(val)));
  return AFFINITY_TAGS[idx];
}

export function bumpAffinity(story, npcKey, delta = 1) {
  if (!story.affinities) story.affinities = {};
  const cur = Number(story.affinities[npcKey] ?? 0);
  story.affinities[npcKey] = Math.max(0, Math.min(3, cur + delta));
}

export function recordNpcMet(story, hotspotOrNpcId) {
  if (!story || !hotspotOrNpcId) return story;
  const npcId = HOTSPOT_TO_NPC_ID[hotspotOrNpcId] || hotspotOrNpcId;
  const known = Array.isArray(story.metNpcs) ? story.metNpcs : [];
  if (known.includes(npcId)) return story;
  if (Object.isFrozen(story)) {
    const next = cloneValue(story);
    next.metNpcs = [...known, npcId];
    return deepFreeze(next);
  }
  story.metNpcs = [...known, npcId];
  return story;
}

export function unlockScenes(story, sceneIds) {
  if (!Array.isArray(story.unlockedScenes)) story.unlockedScenes = ['courtyard', 'family-hall'];
  for (const id of sceneIds) {
    if (WORLD_SCENE_IDS.includes(id) && !story.unlockedScenes.includes(id)) {
      story.unlockedScenes.push(id);
    }
  }
}

export function markSceneVisited(story, sceneId) {
  if (!Array.isArray(story.visitedScenes)) story.visitedScenes = ['courtyard'];
  if (WORLD_SCENE_IDS.includes(sceneId) && !story.visitedScenes.includes(sceneId)) {
    story.visitedScenes.push(sceneId);
  }
  unlockScenes(story, [sceneId]);
}

export function artNameOf(artId) {
  return getArtById(artId)?.name || '所学术法';
}

export function getLearnedArtIds(state) {
  const fromCult = Array.isArray(state?.cultivation?.learnedArts)
    ? state.cultivation.learnedArts
    : [];
  const primary = state?.story?.lesson?.learnedArtId;
  const set = new Set(fromCult);
  if (primary) set.add(primary);
  return [...set];
}

export function choice(spec) {
  return Object.freeze({
    id: spec.id,
    label: spec.label,
    sublabel: spec.sublabel ?? '',
    tag: spec.tag ?? '',
    detail: spec.detail,
    disabled: Boolean(spec.disabled),
    disabledReason: spec.disabled ? String(spec.disabledReason || '暂不可用。') : '',
    done: Boolean(spec.done),
  });
}

export function buildInteraction(spec) {
  const base = {
    hotspotId: spec.hotspotId,
    title: spec.title,
    speaker: spec.speaker,
    tag: spec.tag ?? '',
    line: spec.line,
    openFolio: Boolean(spec.openFolio),
    choices: Object.freeze(spec.choices || []),
  };
  if (spec.portraitKey) base.portraitKey = spec.portraitKey;
  if (spec.affinityTag) base.affinityTag = spec.affinityTag;
  if (typeof spec.dialogueStep === 'number') base.dialogueStep = spec.dialogueStep;
  if (spec.openPanel) base.openPanel = spec.openPanel;
  if (spec.shopId) base.shopId = spec.shopId;
  if (spec.shrineState) base.shrineState = deepFreeze(spec.shrineState);
  return Object.freeze(base);
}

// Uniform incremental patch returned by applyStoryChoice so state.js handles v1/v2/v3 keys cleanly.
export function buildChoiceResult({
  ok = true,
  error,
  story,
  inventory,
  journal,
  cultivation,
  clockAdvance = 0,
  combatTrigger = null,
  openPanel = null,
  bagTab,
  cultivationTab,
  shopId = null,
  startDebate = false,
  startZither = false,
  portalTrigger = null,
  restRecover = false,
  heroPatch = null,
  notice = null,
  epilogue = false,
  keepDialogOpen = false,
  autoSave,
} = {}) {
  if (!ok) {
    return { ok: false, error: error || '操作失败。' };
  }
  const out = { ok: true };
  if (story) out.story = deepFreeze(story);
  if (inventory) out.inventory = inventory;
  if (journal) out.journal = journal;
  if (cultivation) out.cultivation = cultivation;
  if (clockAdvance > 0) out.clockAdvance = clockAdvance;
  if (combatTrigger) {
    out.combatTrigger = combatTrigger;
    out.startCombat = combatTrigger;
  }
  if (openPanel) {
    out.openPanel = openPanel;
    if (bagTab) out.bagTab = bagTab;
    if (cultivationTab) out.cultivationTab = cultivationTab;
  }
  if (shopId) out.shopId = shopId;
  if (startDebate) out.startDebate = true;
  if (startZither) out.startZither = true;
  if (portalTrigger) out.portalTrigger = portalTrigger;
  if (restRecover) out.restRecover = true;
  if (heroPatch) out.heroPatch = heroPatch;
  if (notice) out.notice = notice;
  if (epilogue) {
    out.epilogue = true;
    out.triggerEpilogue = true;
  }
  out.keepDialogOpen = Boolean(keepDialogOpen);
  out.closeDialog = !keepDialogOpen;
  if (typeof autoSave === 'boolean') {
    out.autoSave = autoSave;
  } else {
    out.autoSave = Boolean(story || inventory || cultivation || clockAdvance > 0 || epilogue);
  }
  return out;
}

export function createInitialStory() {
  return deepFreeze({
    act: 1,
    mainStage: 1,
    scene: 'courtyard',
    visitedScenes: ['courtyard'],
    unlockedScenes: ['courtyard', 'family-hall'],
    metNpcs: [],
    lesson: {
      metMaster: false,
      chosenArtId: null,
      bookUid: null,
      learnedArtId: null,
      firstResult: null,
      won: false,
      sparCount: 0,
      bartered: false,
      farewellDone: false,
      advTrialDone: false,
      advTrialWon: false,
      advTrialCount: 0,
      peakTrialDone: false,
      peakTrialWon: false,
      peakTrialCount: 0,
    },
    family: {
      visited: false,
      greetedSteward: false,
      ledgerSettled: false,
      ledgerChoice: null,
      keepsakeChoice: null,
      dinnerDone: false,
    },
    street: {
      visited: false,
      steps: [],
      noticeRead: false,
      flags: {
        knowsPier: false,
        knowsSlope: false,
        knowsWolfHabit: false,
        hasFreePassage: false,
        hasCabinPromise: false,
        knowsCraftLane: false,
        knowsMistDelay: false,
      },
    },
    teaHouse: {
      visited: false,
      metStoryteller: false,
      talesHeardDays: [],
      heroTaleHeard: false,
      debateAttempts: 0,
      debateWon: false,
      metRival: false,
      rivalToasted: false,
      teaRestTurn: -1,
    },
    academy: {
      visited: false,
      metLibrarian: false,
      metArenaMaster: false,
      restoredCount: 0,
      allHeartsUnlocked: false,
      gauntletCleared: false,
      gauntletAttempts: 0,
      gauntletBestWave: 0,
      gauntletArtClaimed: false,
      masterGauntletCleared: false,
      masterGauntletAttempts: 0,
      dummyDrilledTurn: -1,
    },
    grotto: {
      visited: false,
      unlocked: false,
      guardianDefeated: false,
      guardianDefeatCount: 0,
      reliquaryOpened: false,
      altarUsedTurn: -1,
    },
    valley: {
      visited: false,
      metHermit: false,
      toadStatus: 'threat', // 'threat' | 'retreated' | 'cleared'
      toadResolution: null, // null | 'combat' | 'calm'
      toadDefeatCount: 0,
      lotusHarvested: false,
      heartSpringAwarded: false,
      poolUsedTurn: -1,
    },
    moonBridge: {
      visited: false,
      metZither: false,
      zitherSolved: false,
      assassinUnlocked: false,
      assassinDefeated: false,
      assassinDefeatCount: 0,
    },
    scrollFrags: {
      teaTable: false,
      swordStele: false,
      ancientStele: false,
    },
    craft: {
      visited: false,
      metAlchemist: false,
      metTalisman: false,
      metForge: false,
      forgeRefined: false,
      metNightMerchant: false,
      craftCount: 0,
    },
    slope: {
      visited: false,
      status: 'threat', // 'threat' | 'retreated' | 'resolved'
      resolution: null, // null | 'combat' | 'remedy' | 'stone-decoy' | 'art-deter'
      gathererSaved: false,
      herbHarvested: false,
      defeatCount: 0,
      springUsedTurn: -1,
    },
    bamboo: {
      visited: false,
      scoutTalked: false,
      scoutSparred: false,
      scoutWon: false,
      rogueStatus: 'threat', // 'threat' | 'retreated' | 'cleared'
      rogueResolution: null, // null | 'combat' | 'bribe' | 'intimidate'
      rogueDefeatCount: 0,
      stashFound: false,
    },
    cliffPavilion: {
      visited: false,
      duelDone: false,
      duelWon: false,
      duelCount: 0,
      chestOpened: false,
      chestMethod: null, // null | 'letter' | 'cold-stone'
      viewUsedTurn: -1,
    },
    shrine: {
      visited: false,
      guardTalked: false,
      lanterns: [true, false, true],
      solved: false,
      golemStatus: 'guarding', // 'guarding' | 'retreated' | 'cleared'
      golemResolution: null, // null | 'combat' | 'pacify'
      golemDefeatCount: 0,
      steleRubbed: false,
      waterCharmObtained: false,
    },
    cave: {
      visited: false,
      stage: 1, // 1: outer serpent, 2: array gate, 3: deep pool boss
      serpentDefeated: false,
      serpentMethod: null, // null | 'combat' | 'remedy'
      serpentDefeatCount: 0,
      gateOpened: false,
      gateMethod: null, // null | 'charm' | 'stone' | 'art'
      bossDefeated: false,
      bossCharmUsed: false,
      bossDefeatCount: 0,
      cleared: false,
    },
    pier: {
      visited: false,
      boarded: false,
      boardingMethod: null, // null | 'cabin' | 'vouch' | 'flight' | 'paid' | 'cured'
      workCount: 0,
      lastWorkTurn: -1,
      boatmanHealed: false,
      farewellsDone: [],
      deckReached: false,
      deckTalked: false,
      deckGazed: false,
      departed: false,
    },
    ferry: {
      remnantDefeated: false,
      remnantDefeatCount: 0,
    },
    bounties: {
      'bounty-wolf': 'available', // 'available' | 'active' | 'claimed'
      'bounty-rogue': 'available',
      'bounty-shrine': 'available',
    },
    sideQuests: {
      noodleDebt: {
        stage: 0,
        accepted: false,
        ledgerFound: false,
        returned: false,
        rewardBuff: false,
      },
      herbTrail: {
        stage: 0,
        accepted: false,
        deliveredHerbs: false,
        boatmanCured: false,
        bonusArtId: null,
      },
      bambooSword: {
        stage: 0,
        morningSeen: false,
        nightSeen: false,
        scoutSparred: false,
        comprehended: false,
        artId: null,
      },
      shrineWater: {
        stage: 0,
        accepted: false,
        lanternsSolved: false,
        golemCleared: false,
        charmAwarded: false,
      },
      familyFarewell: {
        stage: 0,
        greeted: false,
        ledgerSettled: false,
        ledgerChoice: null,
        keepsakeChoice: null,
        dinnerDone: false,
      },
      nightTalk: {
        stage: 0,
        met: false,
        appraised: false,
        method: null,
        reward: null,
      },
      teaWind: {
        stage: 0, // 0: unseen, 1: heard tale, 2: debating, 3: won & got tea_letter
        met: false,
        debateWon: false,
        letterObtained: false,
      },
      cliffDuel: {
        stage: 0, // 0: unseen, 1: met rival at tea house, 2: dueled, 3: won duel
        met: false,
        duelDone: false,
        duelWon: false,
        bonusArtId: null,
      },
      academyScroll: {
        stage: 0, // 0: unseen, 1: accepted, 2: partial restored, 3: all 3 restored
        accepted: false,
        fragsSubmitted: 0,
        completed: false,
      },
      hiddenGrotto: {
        stage: 0, // 0: locked, 1: unlocked/entered, 2: guardian defeated, 3: jade obtained
        unlocked: false,
        guardianDefeated: false,
        jadeObtained: false,
      },
      valleyHerb: {
        stage: 0, // 0: unseen, 1: accepted, 2: toad cleared, 3: lotus delivered & heart-spring unlocked
        accepted: false,
        toadCleared: false,
        lotusDelivered: false,
        completed: false,
      },
      moonZither: {
        stage: 0, // 0: unseen, 1: met, 2: zither solved, 3: assassin defeated
        met: false,
        zitherSolved: false,
        pendantAwarded: false,
        assassinDefeated: false,
        completed: false,
      },
    },
    gathering: {
      'spirit-herb': -1,
      'bamboo-dew-node': -1,
      'cold-stone-node': -1,
      'rare-herb-node': -1,
    },
    affinities: {
      master: 1,
      steward: 1,
      librarian: 0,
      arenaMaster: 0,
      noodle: 0,
      herbalist: 0,
      storyteller: 0,
      rivalNpc: 0,
      alchemist: 0,
      talisman: 0,
      blacksmith: 0,
      woodScout: 0,
      shrineGuard: 0,
      gatherer: 0,
      valleyHermit: 0,
      zitherCultivator: 0,
      boatman: 0,
    },
    dialogueNodes: {},
  });
}

// Safely hydrates migrated v1/v2 story objects so Wave 3 fields never throw undefined errors.
export function ensureWave3Story(story) {
  const base = createInitialStory();
  if (!story || typeof story !== 'object') return cloneValue(base);
  const next = cloneValue(story);
  if (!Array.isArray(next.metNpcs)) next.metNpcs = [];
  if (!next.teaHouse) next.teaHouse = cloneValue(base.teaHouse);
  if (typeof next.teaHouse.heroTaleHeard !== 'boolean') next.teaHouse.heroTaleHeard = false;
  if (!next.academy) next.academy = cloneValue(base.academy);
  if (typeof next.academy.masterGauntletCleared !== 'boolean') {
    next.academy.masterGauntletCleared = false;
    next.academy.masterGauntletAttempts = 0;
  }
  if (!next.grotto) next.grotto = cloneValue(base.grotto);
  if (!next.valley) next.valley = cloneValue(base.valley);
  if (!next.moonBridge) next.moonBridge = cloneValue(base.moonBridge);
  if (!next.ferry) next.ferry = cloneValue(base.ferry);
  if (!next.scrollFrags) next.scrollFrags = cloneValue(base.scrollFrags);
  if (!next.cliffPavilion) next.cliffPavilion = cloneValue(base.cliffPavilion);
  if (!next.bounties) next.bounties = cloneValue(base.bounties);
  if (!next.sideQuests) next.sideQuests = cloneValue(base.sideQuests);
  if (!next.sideQuests.teaWind) next.sideQuests.teaWind = cloneValue(base.sideQuests.teaWind);
  if (!next.sideQuests.cliffDuel) next.sideQuests.cliffDuel = cloneValue(base.sideQuests.cliffDuel);
  if (!next.sideQuests.academyScroll) next.sideQuests.academyScroll = cloneValue(base.sideQuests.academyScroll);
  if (!next.sideQuests.hiddenGrotto) next.sideQuests.hiddenGrotto = cloneValue(base.sideQuests.hiddenGrotto);
  if (!next.sideQuests.valleyHerb) next.sideQuests.valleyHerb = cloneValue(base.sideQuests.valleyHerb);
  if (!next.sideQuests.moonZither) next.sideQuests.moonZither = cloneValue(base.sideQuests.moonZither);
  if (!next.gathering) next.gathering = cloneValue(base.gathering);
  if (typeof next.gathering['rare-herb-node'] !== 'number') next.gathering['rare-herb-node'] = -1;
  if (!next.affinities) next.affinities = cloneValue(base.affinities);
  if (typeof next.lesson?.peakTrialDone !== 'boolean') {
    next.lesson.peakTrialDone = false;
    next.lesson.peakTrialWon = false;
    next.lesson.peakTrialCount = 0;
  }
  return next;
}

export function validateStory(story) {
  if (!story || typeof story !== 'object') return false;
  if (!Number.isInteger(story.act) || story.act < 1 || story.act > 6) return false;
  if (!WORLD_SCENE_IDS.includes(story.scene)) return false;
  const { lesson, street, slope, pier } = story;
  if (!lesson || !street || !slope || !pier) return false;
  if (![null, 'win', 'lose'].includes(lesson.firstResult)) return false;
  if (
    typeof lesson.won !== 'boolean' ||
    typeof lesson.bartered !== 'boolean' ||
    typeof lesson.farewellDone !== 'boolean'
  ) {
    return false;
  }
  if (!Array.isArray(street.steps) || !street.flags || typeof street.flags !== 'object') return false;
  if (!['threat', 'retreated', 'resolved'].includes(slope.status)) return false;
  if (![null, 'combat', 'remedy', 'stone-decoy', 'art-deter'].includes(slope.resolution)) return false;
  if (![null, 'cabin', 'vouch', 'flight', 'paid', 'cured'].includes(pier.boardingMethod)) return false;
  if (story.shrine) {
    if (
      !Array.isArray(story.shrine.lanterns) ||
      story.shrine.lanterns.length !== 3 ||
      !story.shrine.lanterns.every((v) => typeof v === 'boolean')
    ) {
      return false;
    }
  }
  if (story.cave) {
    if (!Number.isInteger(story.cave.stage) || story.cave.stage < 1 || story.cave.stage > 3) {
      return false;
    }
  }
  return true;
}

export function computeMainStage(story, cultivation) {
  if (story.pier?.departed || story.pier?.boarded || story.cave?.cleared) return 6;
  if (story.cave?.visited || story.shrine?.waterCharmObtained) return 5;
  if (story.shrine?.visited || story.cliffPavilion?.visited || (cultivation?.realm ?? 1) >= 2) return 4;
  if (story.slope?.visited || story.bamboo?.visited) return 3;
  if (story.lesson?.farewellDone) return 2;
  return 1;
}

// Triggered by state.js when entering any of the 12 scenes via ENTER_PORTAL or FAST_TRAVEL.
export function onSceneEntered(state, targetScene) {
  const story = ensureWave3Story(state.story);
  let journal = state.journal;
  let notice = null;

  story.scene = targetScene;
  markSceneVisited(story, targetScene);

  if (targetScene === 'family-hall') {
    story.family.visited = true;
    story.act = Math.max(story.act, 2);
  } else if (targetScene === 'south-street') {
    story.street.visited = true;
    story.act = Math.max(story.act, 2);
    unlockScenes(story, ['academy-hall', 'tea-house', 'craft-lane', 'herb-slope', 'river-pier']);
  } else if (targetScene === 'academy-hall') {
    story.academy.visited = true;
    story.act = Math.max(story.act, 2);
    unlockScenes(story, ['tea-house', 'south-street']);
  } else if (targetScene === 'tea-house') {
    story.teaHouse.visited = true;
    story.act = Math.max(story.act, 2);
    unlockScenes(story, ['craft-lane', 'academy-hall']);
  } else if (targetScene === 'craft-lane') {
    story.craft.visited = true;
    story.act = Math.max(story.act, 2);
    unlockScenes(story, ['tea-house']);
  } else if (targetScene === 'herb-slope') {
    story.slope.visited = true;
    story.act = Math.max(story.act, 3);
    unlockScenes(story, ['bamboo-woods', 'medicinal-valley']);
    if (story.slope.status !== 'resolved') {
      journal = upsertAgreement(journal, {
        id: 'slope-crisis',
        title: '灵草坡险情',
        tag: '妖狼拦路',
        issuer: '采药人',
        location: '灵草坡',
        items: [],
        nextStep: '击退或智驱青鳞妖狼。',
        summary: '城外灵草坡有青鳞妖狼堵住石径并困住采药人。可正面对敌，也可用安神草包或灵石智取。',
      });
      journal = setTrackedAgreement(journal, 'slope-crisis');
    }
  } else if (targetScene === 'medicinal-valley') {
    story.valley.visited = true;
    story.act = Math.max(story.act, 3);
    unlockScenes(story, ['herb-slope', 'bamboo-woods']);
  } else if (targetScene === 'bamboo-woods') {
    story.bamboo.visited = true;
    story.act = Math.max(story.act, 3);
    unlockScenes(story, ['old-shrine', 'cliff-pavilion', 'medicinal-valley']);
  } else if (targetScene === 'cliff-pavilion') {
    story.cliffPavilion.visited = true;
    story.act = Math.max(story.act, 4);
    unlockScenes(story, ['old-shrine', 'bamboo-woods']);
  } else if (targetScene === 'old-shrine') {
    story.shrine.visited = true;
    story.act = Math.max(story.act, 4);
    unlockScenes(story, ['cliff-pavilion', 'moon-bridge']);
    if (!story.shrine.waterCharmObtained) {
      journal = upsertAgreement(journal, {
        id: 'shrine-water',
        title: '旧祠镇水',
        tag: '三灯水阵',
        issuer: '守祠老卒',
        location: '荒郊旧祠',
        items: [],
        nextStep: '解三灯水阵并平石傀。',
        summary: '荒郊旧祠水气漫溢，三座石灯错位且石傀苏醒。解开石灯阵并平息石傀，可求得镇水玉符。',
      });
      if (!journal.trackedId) {
        journal = setTrackedAgreement(journal, 'shrine-water');
      }
    }
  } else if (targetScene === 'moon-bridge') {
    story.moonBridge.visited = true;
    story.act = Math.max(story.act, 4);
    unlockScenes(story, ['river-pier', 'old-shrine']);
  } else if (targetScene === 'mist-cave') {
    story.cave.visited = true;
    story.act = Math.max(story.act, 5);
    if (!story.cave.cleared) {
      const nextStep = story.cave.gateOpened
        ? '直面雾潭妖将，借安全环避潮！'
        : story.cave.serpentDefeated
          ? '破开封水阵门入深潭。'
          : '破外潭水蛇，直取妖将。';
      journal = upsertAgreement(journal, {
        id: 'mist-pacify',
        title: '雾潭平患',
        tag: story.cave.gateOpened ? '决战妖将' : '深潭水煞',
        issuer: '守祠老卒',
        location: '雾潭古洞',
        items: ['water_charm'],
        nextStep,
        summary: '雾潭古洞乃是江雾滞航之源。先破外潭水煞灵蛇，再解封水阵门，最终力战深潭雾潭妖将。',
      });
      journal = setTrackedAgreement(journal, 'mist-pacify');
    }
  } else if (targetScene === 'hidden-grotto') {
    story.grotto.visited = true;
    story.grotto.unlocked = true;
    story.sideQuests.hiddenGrotto.unlocked = true;
    story.sideQuests.hiddenGrotto.stage = Math.max(story.sideQuests.hiddenGrotto.stage, 1);
    story.act = Math.max(story.act, 5);
    unlockScenes(story, ['cliff-pavilion', 'mist-cave']);
    if (!story.grotto.reliquaryOpened) {
      journal = upsertAgreement(journal, {
        id: 'hidden-grotto',
        title: '灵脉秘窟',
        tag: story.grotto.guardianDefeated ? '可启玉匣' : '玄冰古傀',
        issuer: '古亭密纹',
        location: '灵脉秘窟',
        items: [],
        nextStep: story.grotto.guardianDefeated ? '启太虚玉匣取灵玉。' : '破玄冰古傀启玉匣。',
        summary: '隐于悬崖与雾潭之间的灵脉秘窟灵气惊人，击败镇脉玄冰古傀便可开启太虚玉匣。',
      });
    }
  } else if (targetScene === 'river-pier') {
    story.pier.visited = true;
    story.act = Math.max(story.act, 6);
    unlockScenes(story, ['moon-bridge']);
    if (!story.pier.boarded) {
      journal = upsertAgreement(journal, {
        id: 'river-departure',
        title: '临江启程',
        tag: '候船登舟',
        issuer: '渡口船家',
        location: '临江渡口',
        items: ['token'],
        nextStep: '寻渡口船家择凭登舟。',
        summary: '红帆木舟候于临江渡口。可先平雾潭水患或访齐旧识，凭玉简、船契、道袍、作保或灵石登舟。',
      });
      if (story.cave?.cleared || !journal.trackedId) {
        journal = setTrackedAgreement(journal, 'river-departure');
      }
    }
  } else if (targetScene === 'ferry-deck') {
    story.pier.deckReached = true;
    story.act = 6;
    notice = { text: '已登红帆渡舟甲板，江风拂面。', tone: 'good' };
  }

  story.mainStage = computeMainStage(story, state.cultivation);

  return {
    story: deepFreeze(story),
    journal,
    notice,
  };
}
