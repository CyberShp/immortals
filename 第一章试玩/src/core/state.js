// Unified Chapter 1 Wave 5 root store with deterministic dispatch and subscribe API.
// Integrates 16 scenes, Companion Assist (Q), 4 Heart-Methods, 12 enemies, 3-wave gauntlet,
// Guqin 4-beat resonance puzzle, Challenge Mode, telemetry stats, crafting/forge & NPC Codex.
// Zero DOM, zero Three.js. Strict full-state rollback on save load.

import { fieldAction, PAST, recordPast, newGust } from './gust.js';
import { normalizePierJournal } from './quests/dialogues-pier.js';
import { createSeed, defaultHeroName, generateAptitude } from './aptitude.js';
import * as chapter1 from './chapter1.js';
import {
  advanceTime,
  buildDayTransition,
  createInitialClock,
  markDepartureReady,
} from './clock.js';
import {
  ENEMY_PRESETS,
  consumeCombatItem,
  createCombatSession,
  getArtById,
  getCombatSnapshot,
  requestPlayerCast,
  requestPlayerDash,
  setCombatActiveSlot,
  setCombatLock,
  stepCombat,
  syncCombatLoadout,
  triggerCompanionAssist,
  useCombatTalisman,
} from './combat.js';
import {
  executeCraft,
  executeShopBuy,
  executeTemper,
  getShopCatalog,
  getTemperSpec,
} from './crafting.js';
import {
  SEALS,
  addCultivationXp,
  applyCalmBonus,
  applyMeditation,
  applyPermanentElixirBonus,
  createInitialCultivation,
  equipArtSlot,
  equipHeartMethod,
  evaluateSeals,
  getCompanionById,
  getHeartMethodById,
  getMasteryInfo,
  getSealById,
  learnArt,
  recordArtUsage,
  resolveBreakthrough,
  setActiveArtSlot,
  setActiveCompanion,
  setEquippedTalisman,
} from './cultivation.js';
import {
  addItem,
  computeLoadout,
  countItem,
  countUsableItem,
  createInitialInventory,
  equipItem,
  getItemDef,
  markItemRead,
  removeItemByDef,
  removeItemByUid,
  transferItem,
  unequipSlot,
} from './inventory.js';
import {
  addRecord,
  completeAgreement,
  createInitialJournal,
  setTrackedAgreement,
  upsertAgreement,
} from './journal.js';
import { createInitialStats, createSaveManager } from './save.js';
import {
  COURT_BOUNDS,
  DEFAULT_SPAWNS,
  SCENE_META,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  cloneValue,
  deepFreeze,
  isValidHeroName,
} from './rules.js';

const VALID_PANELS = new Set([
  'folio',
  'bag',
  'journal',
  'aptitude',
  'pause',
  'saves',
  'settings',
  'worldmap',
  'cultivation',
  'shop',
  'forge',
  'bounty',
  'debate',
  'zither',
]);

const VALID_JOURNAL_TABS = new Set(['agreements', 'records', 'codex']);

const DEFAULT_SETTINGS = Object.freeze({
  sound: true,
  volume: 0.7,
  reducedMotion: false,
  combatHints: true,
  difficulty: 'normal',
});

function accumulateCombatStats(prevStats, events) {
  if (!Array.isArray(events) || events.length === 0) return prevStats;
  let perfectDodges = prevStats.perfectDodges;
  let combosTriggered = prevStats.combosTriggered;
  let maxGauntletWave = prevStats.maxGauntletWave;
  let enemiesDefeated = prevStats.enemiesDefeated;
  let companionAssists = prevStats.companionAssists || 0;
  let changed = false;

  for (const e of events) {
    if (!e) continue;
    if (e.type === 'perfect_dodge') {
      perfectDodges += 1;
      changed = true;
    } else if (e.type === 'combo') {
      combosTriggered += 1;
      changed = true;
    } else if (e.type === 'wave_clear') {
      const w = Number.isInteger(e.clearedWave) ? e.clearedWave : 0;
      if (w > maxGauntletWave) maxGauntletWave = w;
      enemiesDefeated += 1;
      changed = true;
    } else if (e.type === 'companion_assist') {
      companionAssists += 1;
      changed = true;
    }
  }
  if (!changed) return prevStats;
  return Object.freeze({
    ...prevStats,
    perfectDodges,
    combosTriggered,
    maxGauntletWave,
    enemiesDefeated,
    companionAssists,
  });
}

function createCharacterId(seed, counter) {
  const hex = (seed >>> 0).toString(16).padStart(8, '0');
  return `hero-${hex}-${counter}`;
}

export function createGameStore({ storage, seedProvider, resolveSpawn } = {}) {
  const saveManager = createSaveManager(storage);
  const nextSeed = typeof seedProvider === 'function' ? seedProvider : createSeed;
  const listeners = new Set();

  let heroCounter = 1;
  let noticeSeq = 0;
  let sealSeq = 0;
  let dayTransitionSeq = 0;
  let draftConsumed = false;
  let combatSession = null;

  function makeDraft(gender = 'male') {
    const seed = nextSeed();
    return Object.freeze({
      gender,
      name: defaultHeroName(gender, seed),
      pastEvent: null,
      aptitude: generateAptitude(seed),
    });
  }

  const initialInventory = createInitialInventory();
  const initialCultivation = createInitialCultivation();
  let state = {
    screen: 'menu',
    storageAvailable: saveManager.isAvailable(),
    settings: { ...DEFAULT_SETTINGS },
    draft: makeDraft('male'),
    hero: null,
    inventory: initialInventory,
    cultivation: initialCultivation,
    loadout: computeLoadout(initialInventory, initialCultivation),
    journal: createInitialJournal(),
    story: chapter1.createInitialStory(),
    clock: createInitialClock(),
    stats: createInitialStats(),
    seals: Object.freeze([]),
    recentSeal: null,
    dayTransition: null,
    combat: null,
    debate: null,
    zither: null,
    activeDialog: null,
    openPanel: null,
    bagTab: 'bag',
    cultivationTab: 'practice',
    journalTab: 'agreements',
    activeShopId: null,
    activeSlotId: null,
    notice: null,
    epilogue: null,
    revision: 0,
  };

  function emitNotice(text, tone = 'info') {
    if (!text) return null;
    noticeSeq += 1;
    return Object.freeze({ text: String(text), tone, seq: noticeSeq });
  }

  function isLiveCombat() {
    return Boolean(combatSession && combatSession.active);
  }

  function isGauntletMode(mode) {
    return mode === 'gauntlet' || mode === 'master-gauntlet';
  }

  function isCombatLockedForGear() {
    return Boolean(
      combatSession &&
        combatSession.active &&
        (combatSession.mode === 'encounter' ||
          isGauntletMode(combatSession.mode) ||
          combatSession.started),
    );
  }

  function notify() {
    const snap = getState();
    for (const listener of Array.from(listeners)) {
      listener(snap);
    }
  }

  function maybeBuildDayTransition(prevClock, nextClock) {
    if (!prevClock || !nextClock || nextClock.day <= prevClock.day) {
      return state.dayTransition;
    }
    dayTransitionSeq += 1;
    return buildDayTransition(prevClock, nextClock, dayTransitionSeq);
  }

  function commit(patch, { bumpRevision = true, autoSave = false, skipSealCheck = false } = {}) {
    let nextState = {
      ...state,
      ...patch,
      storageAvailable: saveManager.isAvailable(),
      revision: bumpRevision ? state.revision + 1 : state.revision,
    };
    if (
      !skipSealCheck &&
      nextState.hero &&
      (nextState.screen === 'play' || nextState.screen === 'epilogue') &&
      (patch.story !== undefined || patch.stats !== undefined || patch.cultivation !== undefined)
    ) {
      const prevSet = new Set(Array.isArray(nextState.seals) ? nextState.seals : []);
      const evaluated = evaluateSeals(nextState);
      const newlyEarned = evaluated.filter((id) => !prevSet.has(id));
      if (newlyEarned.length > 0) {
        const merged = SEALS.map((s) => s.id).filter(
          (id) => prevSet.has(id) || newlyEarned.includes(id),
        );
        const latest = getSealById(newlyEarned[newlyEarned.length - 1]);
        sealSeq += 1;
        nextState = {
          ...nextState,
          seals: Object.freeze(merged),
          recentSeal: latest
            ? Object.freeze({
                id: latest.id,
                name: latest.name,
                tag: latest.tag,
                note: latest.note,
                seq: sealSeq,
              })
            : nextState.recentSeal,
        };
      }
    }
    state = nextState;
    if (autoSave && state.hero && saveManager.isAvailable()) {
      const saved = saveManager.autoSave(state);
      if (saved.ok && !state.activeSlotId) {
        state = { ...state, activeSlotId: saved.summary.slotId };
      }
      state = { ...state, storageAvailable: saveManager.isAvailable() };
    }
    notify();
  }

  function fail(error, noticeTone = 'warn') {
    if (error) {
      state = {
        ...state,
        notice: emitNotice(error, noticeTone),
        revision: state.revision + 1,
      };
      notify();
    }
    return { ok: false, error, events: [], state: getState() };
  }

  function applyHeroPatch(hero, loadout, heroPatch) {
    if (!hero || !heroPatch) return hero;
    let next = { ...hero };
    if (heroPatch.fullRestore) {
      next.hp = loadout.maxHp;
      next.qi = loadout.maxQi;
    }
    if (Number.isFinite(heroPatch.hp)) {
      next.hp = Math.max(1, Math.min(loadout.maxHp, Math.round(heroPatch.hp)));
    }
    if (Number.isFinite(heroPatch.qi)) {
      next.qi = Math.max(0, Math.min(loadout.maxQi, Math.round(heroPatch.qi)));
    }
    if (Number.isFinite(heroPatch.hpDelta)) {
      next.hp = Math.max(1, Math.min(loadout.maxHp, Math.round(next.hp + heroPatch.hpDelta)));
    }
    if (Number.isFinite(heroPatch.qiDelta)) {
      next.qi = Math.max(0, Math.min(loadout.maxQi, Math.round(next.qi + heroPatch.qiDelta)));
    }
    if (Number.isFinite(heroPatch.x)) {
      next.x = Math.max(0, Math.min(STAGE_WIDTH, heroPatch.x));
    }
    if (Number.isFinite(heroPatch.y)) {
      next.y = Math.max(0, Math.min(STAGE_HEIGHT, heroPatch.y));
    }
    if (heroPatch.facing === 1 || heroPatch.facing === -1) {
      next.facing = heroPatch.facing;
    }
    return Object.freeze(next);
  }

  function startCombatInternal({ mode, enemyId, enemyPos, bounds }) {
    if (!state.hero) return { ok: false, error: '尚未创建角色。' };
    const equippedIds = state.cultivation.equippedArts.filter(Boolean);
    const fallbackArtId = equippedIds[0] || state.story.lesson.learnedArtId;
    if (!fallbackArtId) return { ok: false, error: '尚未习得入门术法，无法交手。' };

    const preset = ENEMY_PRESETS[enemyId];
    const effectiveMode = mode || preset?.defaultMode || 'spar';
    const resolvedEnemyId = enemyId || (effectiveMode === 'encounter' ? 'wolf' : 'master');

    if (
      effectiveMode === 'spar' &&
      resolvedEnemyId === 'master' &&
      combatSession &&
      combatSession.active &&
      combatSession.mode === 'spar' &&
      combatSession.enemyId === 'master' &&
      !combatSession.started
    ) {
      syncCombatLoadout(
        combatSession,
        state.loadout,
        state.hero.aptitude,
        state.cultivation.artMastery,
      );
      commit({
        combat: getCombatSnapshot(combatSession),
        activeDialog: null,
        openPanel: null,
        activeShopId: null,
      });
      return { ok: true };
    }

    const hasWaterCharm =
      resolvedEnemyId === 'tide-boss' && countItem(state.inventory, 'water_charm', 'all') > 0;

    const onDeck = resolvedEnemyId === 'ferry-remnant';
    const regular = state.settings.difficulty !== 'challenge';
    // The conversation ends at the captain's feet. The duel needs a clear lane.
    combatSession = createCombatSession({
      mode: effectiveMode,
      enemyId: resolvedEnemyId,
      difficulty: state.settings.difficulty,
      activeCompanion: state.cultivation.activeCompanion || null,
      artId: fallbackArtId,
      artIds: equippedIds.length > 0 ? state.cultivation.equippedArts : [fallbackArtId, null, null],
      artMastery: state.cultivation.artMastery,
      hasWaterCharm,
      loadout: state.loadout,
      aptitude: state.hero.aptitude,
      playerPos: onDeck ? { x: 360, y: 480 } : { x: state.hero.x, y: state.hero.y },
      enemyPos,
      bounds: bounds ?? (state.story.scene === 'courtyard' && effectiveMode === 'spar' ? COURT_BOUNDS : undefined),
      initialHp: effectiveMode === 'encounter' ? state.hero.hp : state.loadout.maxHp,
      initialQi: effectiveMode === 'encounter' ? state.hero.qi : state.loadout.maxQi,
    });

    if (resolvedEnemyId === 'master' && state.story.pastUsed) {
      if (state.story.pastEvent === 'bowl') combatSession.player.talismanShield += 1;
      if (state.story.pastEvent === 'sword') combatSession.firstWindup = 0.06;
    }
    if (onDeck) {
      const enemy = combatSession.enemy;
      if (regular) {
        combatSession.locked = true;
        enemy.nextActionAt += 1.1;
        // This route is available immediately after the lesson, with a single spell.
        if (state.cultivation.realm === 1 && equippedIds.length === 1) {
          enemy.hp = enemy.maxHp = 150;
        }
      }
      if (state.story.gust?.gate === 'skill') enemy.nextActionAt += 2.4;
    }
    if (state.cultivation.activeSlot >= 0 && state.cultivation.activeSlot <= 2) {
      setCombatActiveSlot(combatSession, state.cultivation.activeSlot);
    }

    let nextJournal = state.journal;
    if (resolvedEnemyId === 'tide-boss') {
      const existing = nextJournal.agreements.find((a) => a.id === 'mist-crisis');
      if (existing) {
        nextJournal = upsertAgreement(nextJournal, {
          ...existing,
          tag: '决战妖将',
          nextStep: '直面雾潭妖将，借安全环避潮！',
        });
      }
    }

    let startNotice =
      effectiveMode === 'master-gauntlet'
        ? '五关宗师演武启幕，连破五阵！'
        : effectiveMode === 'gauntlet'
          ? '三关演武启幕，连破三阵！'
          : resolvedEnemyId === 'secret-guardian'
          ? '玄冰古傀苏醒，破其寒盾！'
          : resolvedEnemyId === 'venom-toad'
            ? '碧瘴毒蟾现身，避开地面毒潭！'
            : resolvedEnemyId === 'shadow-assassin'
              ? '幽影剑客突袭，当心背后瞬斩！'
              : resolvedEnemyId === 'ferry-remnant'
                ? '江雾残煞扑舟而来，护住甲板！'
                : resolvedEnemyId === 'rival'
                  ? '陆沉舟拔剑出鞘，破其反击架势！'
                  : resolvedEnemyId === 'master-peak'
                    ? '宗师考校将启，第一发留给你。'
                    : effectiveMode === 'spar'
                      ? '切磋开始，第一发留给你。'
                      : `${combatSession.enemyName}袭来，留意预警！`;
    if (combatSession.waterCharmTriggered) {
      startNotice = '镇水玉符放光，直碎妖将一阶段水盾！';
    }

    commit({
      combat: getCombatSnapshot(combatSession),
      journal: nextJournal,
      activeDialog: null,
      openPanel: null,
      activeShopId: null,
      debate: null,
      zither: null,
      dayTransition: null,
      notice: emitNotice(startNotice, combatSession.waterCharmTriggered ? 'good' : 'info'),
    });
    return { ok: true };
  }

  function settleCombatEnd(result, baseStats = state.stats) {
    const mode = combatSession.mode;
    const enemyId = combatSession.enemyId;
    const artUses = { ...combatSession.artUses };
    const snap = getCombatSnapshot(combatSession);

    let nextStats = baseStats;
    const isGauntlet = isGauntletMode(mode);
    if (result === 'win') {
      const maxGauntletWave = isGauntlet
        ? Math.max(nextStats.maxGauntletWave, combatSession.totalWaves || 3)
        : nextStats.maxGauntletWave;
      const challengeVictories =
        combatSession.difficulty === 'challenge'
          ? nextStats.challengeVictories + 1
          : nextStats.challengeVictories;
      nextStats = Object.freeze({
        ...nextStats,
        enemiesDefeated: nextStats.enemiesDefeated + 1,
        maxGauntletWave,
        challengeVictories,
      });
    } else if (isGauntlet) {
      const cleared = Math.max(0, (combatSession.waveIndex || 1) - 1);
      if (cleared > nextStats.maxGauntletWave) {
        nextStats = Object.freeze({ ...nextStats, maxGauntletWave: cleared });
      }
    }

    let nextCultivation = state.cultivation;
    let masteryLevelUpText = '';
    for (const [artId, uses] of Object.entries(artUses)) {
      if (uses <= 0) continue;
      const rec = recordArtUsage(nextCultivation, artId, uses);
      nextCultivation = rec.cultivation;
      if (rec.leveledUp) {
        const art = getArtById(artId);
        const info = getMasteryInfo(nextCultivation, artId);
        masteryLevelUpText = `《${art?.name || artId}》精进至${info.tag}！`;
      }
    }

    let nextClock = state.clock;
    if (enemyId === 'tide-boss' && result === 'win') {
      nextClock = markDepartureReady(nextClock);
    }

    if (typeof chapter1.onCombatFinished === 'function') {
      const stateForQuest = {
        ...state,
        cultivation: nextCultivation,
        clock: nextClock,
        stats: nextStats,
        hero: Object.freeze({
          ...state.hero,
          x: snap.player.x,
          y: snap.player.y,
          facing: snap.player.facing,
          hp: Math.max(0, Math.round(snap.player.hp)),
          qi: Math.max(0, Math.round(snap.player.qi)),
        }),
      };

      const outcome = chapter1.onCombatFinished(stateForQuest, {
        mode,
        enemyId,
        result,
        artUses,
        waveIndex: combatSession.waveIndex,
      });

      if (outcome) {
        const finalCultivation = outcome.cultivation || nextCultivation;
        const finalInventory = outcome.inventory || state.inventory;
        const finalLoadout = computeLoadout(finalInventory, finalCultivation);
        const finalClock = outcome.clockAdvance
          ? advanceTime(nextClock, outcome.clockAdvance)
          : nextClock;

        const nonLethal = mode === 'spar' || isGauntlet;
        let finalHero = Object.freeze({
          ...state.hero,
          x: snap.player.x,
          y: snap.player.y,
          facing: snap.player.facing,
          hp: nonLethal
            ? finalLoadout.maxHp
            : Math.max(1, Math.min(finalLoadout.maxHp, Math.round(snap.player.hp))),
          qi: nonLethal
            ? finalLoadout.maxQi
            : Math.max(0, Math.min(finalLoadout.maxQi, Math.round(snap.player.qi))),
        });

        if (outcome.heroPatch) {
          finalHero = applyHeroPatch(finalHero, finalLoadout, outcome.heroPatch);
        }

        const noticeObj = outcome.notice
          ? typeof outcome.notice === 'string'
            ? emitNotice(outcome.notice, result === 'win' ? 'good' : 'warn')
            : emitNotice(outcome.notice.text, outcome.notice.tone || 'info')
          : masteryLevelUpText
            ? emitNotice(masteryLevelUpText, 'good')
            : state.notice;

        commit(
          {
            hero: finalHero,
            story: outcome.story ? deepFreeze(outcome.story) : state.story,
            inventory: finalInventory,
            cultivation: finalCultivation,
            loadout: finalLoadout,
            journal: outcome.journal || state.journal,
            clock: finalClock,
            dayTransition: maybeBuildDayTransition(state.clock, finalClock),
            stats: nextStats,
            combat: snap,
            notice: noticeObj,
          },
          { autoSave: outcome.autoSave !== false },
        );
        return;
      }
    }

    // Legacy fallback settlement
    let story = cloneValue(state.story);
    let inventory = state.inventory;
    let journal = state.journal;
    const nextLoadout = computeLoadout(inventory, nextCultivation);
    let hero = { ...state.hero, x: snap.player.x, y: snap.player.y, facing: snap.player.facing };
    let notice;

    if (mode === 'spar') {
      story.lesson.sparCount += 1;
      if (!story.lesson.firstResult) story.lesson.firstResult = result;
      if (result === 'win') story.lesson.won = true;
      hero.hp = nextLoadout.maxHp;
      hero.qi = nextLoadout.maxQi;
      const outcome = chapter1.resolveLessonOutcomeText(story.lesson);
      const art = getArtById(story.lesson.learnedArtId);
      journal = completeAgreement(journal, 'lesson-first', {
        id: 'lesson-first',
        title: '入门首课',
        tag: outcome.tag,
        location: '城中庭院',
        outcome: outcome.outcome,
        summary: `在城中庭院择学《${art?.name || '入门术法'}》并与银发老师切磋，${outcome.outcome}`,
      });
      notice = emitNotice(
        masteryLevelUpText ||
          (result === 'win' ? '切磋获胜，招式收发渐熟。' : '切磋落败，课已修完，可再战。'),
        result === 'win' ? 'good' : 'info',
      );
    } else if (result === 'win') {
      hero.hp = Math.max(1, Math.round(snap.player.hp));
      hero.qi = Math.max(0, Math.round(snap.player.qi));
      notice = emitNotice(masteryLevelUpText || '交手获胜！', 'good');
    } else {
      hero.hp = Math.max(15, Math.round(nextLoadout.maxHp * 0.25));
      hero.qi = Math.round(nextLoadout.maxQi * 0.4);
      notice = emitNotice('负伤暂退，可调息再战。', 'warn');
    }

    commit(
      {
        hero: Object.freeze(hero),
        story: deepFreeze(story),
        inventory,
        cultivation: nextCultivation,
        loadout: nextLoadout,
        journal,
        clock: nextClock,
        stats: nextStats,
        combat: snap,
        notice,
      },
      { autoSave: true },
    );
  }

  function transitionToScene(targetScene, spawnKey = 'default', timeCost = 0) {
    const meta = SCENE_META[targetScene];
    if (!meta) return fail('未知的场景地点。');

    // Autosave must use the same arrival point that is drawn in the scene.
    const spawn =
      resolveSpawn?.(targetScene, spawnKey) ||
      DEFAULT_SPAWNS[targetScene]?.[spawnKey] ||
      DEFAULT_SPAWNS[targetScene]?.default || { x: 320, y: 520, facing: 1 };

    const nextClock = timeCost > 0 ? advanceTime(state.clock, timeCost) : state.clock;
    let nextStory = cloneValue(state.story);
    if (state.story.scene === 'south-street' && targetScene === 'river-pier' && nextStory.gust) {
      // The wind does not wait at the shops. Returning still allows repairs.
      if (nextStory.gust.noodle === 'open') nextStory.gust.noodle = 'burnt';
      if (nextStory.gust.herb === 'open') nextStory.gust.herb = 'spilled';
    }
    nextStory.scene = targetScene;
    nextStory.act = Math.max(nextStory.act, meta.act);

    let nextJournal = state.journal;
    let sceneNotice = `已抵达${meta.name}。`;

    if (typeof chapter1.onSceneEntered === 'function') {
      const entered = chapter1.onSceneEntered(
        {
          ...state,
          story: deepFreeze(nextStory),
          clock: nextClock,
          journal: nextJournal,
        },
        targetScene,
      );
      if (entered?.story) nextStory = cloneValue(entered.story);
      if (entered?.journal) nextJournal = entered.journal;
      if (entered?.notice) {
        sceneNotice = typeof entered.notice === 'string' ? entered.notice : entered.notice.text;
      }
    }

    if (targetScene==='south-street' && nextStory.gust && !state.story.street.visited) {
      sceneNotice='风卷着火星，药铺的晒架也要倒了！';
      const trip = nextJournal.agreements.find(a => a.id === 'south-outing');
      if (trip) {
        nextJournal = upsertAgreement(nextJournal, {
          ...trip, title: '城南长街', tag: '风起',
          nextStep: '沿长街访客，过哨往渡口。',
          summary: '风把火星卷上面棚，药铺的晒架也摇晃起来。',
        });
      }
    }
    const nextHero = state.hero
      ? Object.freeze({
          ...state.hero,
          x: spawn.x,
          y: spawn.y,
          facing: spawn.facing,
        })
      : null;

    combatSession = null;
    commit(
      {
        story: deepFreeze(nextStory),
        journal: nextJournal,
        clock: nextClock,
        dayTransition: maybeBuildDayTransition(state.clock, nextClock),
        hero: nextHero,
        combat: null,
        debate: null,
        zither: null,
        activeDialog: null,
        openPanel: null,
        activeShopId: null,
        notice: emitNotice(sceneNotice, 'info'),
      },
      { autoSave: true },
    );
    return { ok: true, events: [], state: getState() };
  }

  function getState() {
    return Object.freeze({ ...state });
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') {
      throw new TypeError('listener must be a function');
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function dispatch(action) {
    if (!action || typeof action.type !== 'string') {
      return fail('无效的操作指令。');
    }

    switch (action.type) {
      case 'OPEN_CREATION': {
        const needFresh = Boolean(action.fresh) || draftConsumed || !state.draft;
        const draft = needFresh ? makeDraft(state.draft?.gender || 'male') : state.draft;
        draftConsumed = false;
        combatSession = null;
        commit({
          screen: 'creation',
          draft,
          combat: null,
          debate: null,
          zither: null,
          dayTransition: null,
          activeDialog: null,
          openPanel: null,
          activeShopId: null,
          epilogue: null,
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'BACK_TO_MENU': {
        if ((state.screen === 'play' || state.screen === 'epilogue') && state.hero) {
          if (saveManager.isAvailable()) {
            saveManager.autoSave(state);
          }
        }
        combatSession = null;
        commit({
          screen: 'menu',
          combat: null,
          debate: null,
          zither: null,
          dayTransition: null,
          activeDialog: null,
          openPanel: null,
          activeShopId: null,
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'FIELD_ACTION': {
        const result = fieldAction(state, action);
        if (result.error) return fail(result.error);
        if (result.effect) result.patch.notice = emitNotice(result.effect, 'info');
        commit(result.patch, {autoSave:true});
        return { ok:true, events:[], state:getState() };
      }
      case 'UPDATE_DRAFT': {
        const nextGender =
          action.gender === 'male' || action.gender === 'female'
            ? action.gender
            : state.draft.gender;
        const nextName =
          typeof action.name === 'string' ? action.name.trim() : state.draft.name;
        commit({
          draft: Object.freeze({
            pastEvent: Object.hasOwn(PAST, action.pastEvent) ? action.pastEvent : state.draft.pastEvent,
            gender: nextGender,
            name: nextName,
            aptitude: state.draft.aptitude,
          }),
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'CONFIRM_CHARACTER': {
        const gender =
          action.gender === 'male' || action.gender === 'female'
            ? action.gender
            : state.draft.gender;
        const name = (typeof action.name === 'string' ? action.name : state.draft.name).trim();
        if (!isValidHeroName(name)) {
          return fail('姓名须为一至六个汉字。');
        }
        const aptitude = state.draft.aptitude;
        const inventory = createInitialInventory();
        const cultivation = createInitialCultivation();
        const loadout = computeLoadout(inventory, cultivation);
        const pastEvent = state.draft.pastEvent;
        const initialJournal = createInitialJournal();
        const journal = pastEvent ? recordPast(initialJournal, pastEvent) : initialJournal;
        const story = deepFreeze({...chapter1.createInitialStory(),pastEvent,pastUsed:false,gust:newGust()});
        const clock = createInitialClock();
        const spawn = DEFAULT_SPAWNS.courtyard.default;
        const id = createCharacterId(aptitude.seed, heroCounter++);
        const hero = Object.freeze({
          id,
          name,
          gender,
          aptitude,
          hp: loadout.maxHp,
          qi: loadout.maxQi,
          x: spawn.x,
          y: spawn.y,
          facing: spawn.facing,
        });

        draftConsumed = true;
        combatSession = null;

        commit(
          {
            screen: 'play',
            hero,
            inventory,
            cultivation,
            loadout,
            journal,
            story,
            clock,
            stats: createInitialStats(),
            seals: Object.freeze([]),
            recentSeal: null,
            dayTransition: null,
            combat: null,
            debate: null,
            zither: null,
            activeDialog: null,
            openPanel: null,
            bagTab: 'bag',
            cultivationTab: 'practice',
            journalTab: 'agreements',
            activeShopId: null,
            activeSlotId: 'auto-' + id,
            epilogue: null,
            notice: emitNotice(
              saveManager.isAvailable()
                ? `${name}步入庭院，首课将启。`
                : '存储受限，已进入临时试玩模式。',
              saveManager.isAvailable() ? 'info' : 'warn',
            ),
          },
          { autoSave: true, skipSealCheck: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'CONTINUE_GAME': {
        const slots = saveManager.listSlots();
        if (slots.length === 0) {
          return fail('暂无可继续的存档。');
        }
        return dispatch({ type: 'LOAD_SAVE', slotId: slots[0].slotId });
      }

      case 'LOAD_SAVE': {
        const loaded = saveManager.loadSlot(action.slotId);
        if (!loaded.ok) {
          return fail(loaded.error);
        }
        const snap = loaded.snapshot;
        const cultivation = deepFreeze(snap.cultivation || createInitialCultivation());
        const clock = deepFreeze(snap.clock || createInitialClock());
        const inventory = deepFreeze(snap.inventory);
        const loadout = computeLoadout(inventory, cultivation);
        const hero = Object.freeze({
          ...snap.hero,
          hp: Math.min(snap.hero.hp, loadout.maxHp),
          qi: Math.min(snap.hero.qi, loadout.maxQi),
        });
        const restored = cloneValue(snap.story);
        if (restored.pier && snap.screen !== 'epilogue') restored.pier.departed = false;
        if (!restored.gust && !restored.street?.visited) restored.gust = newGust();
        const story = deepFreeze(restored);
        const journal = normalizePierJournal(deepFreeze(snap.journal), story);
        const stats = deepFreeze(snap.stats || createInitialStats());
        const seals = Object.freeze(
          Array.isArray(snap.seals) ? [...snap.seals] : [...evaluateSeals({ story, stats, cultivation })],
        );
        const settings = Object.freeze({
          ...DEFAULT_SETTINGS,
          ...snap.settings,
          difficulty: snap.settings?.difficulty === 'challenge' ? 'challenge' : 'normal',
        });
        const epilogue = snap.screen === 'epilogue' && story.pier?.boarded
          ? chapter1.buildEpilogue({
              hero,
              story,
              inventory,
              cultivation,
              clock,
              journal,
              stats,
              seals,
              settings,
            })
          : null;

        combatSession = null;
        commit(
          {
            screen: snap.screen === 'epilogue' && epilogue ? 'epilogue' : 'play',
            settings,
            hero,
            inventory,
            cultivation,
            loadout,
            journal,
            story,
            clock,
            stats,
            seals,
            recentSeal: null,
            dayTransition: null,
            combat: null,
            debate: null,
            zither: null,
            activeDialog: null,
            openPanel: null,
            bagTab: 'bag',
            cultivationTab: 'practice',
            journalTab: 'agreements',
            activeShopId: null,
            activeSlotId: action.slotId,
            epilogue,
            notice: emitNotice(`已读取「${hero.name}」的进度。`, 'good'),
          },
          { skipSealCheck: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'MANUAL_SAVE': {
        if (!state.hero) return fail('尚未创建角色，无法存档。');
        const slotId = action.slotId || state.activeSlotId || 'auto-' + state.hero.id;
        const saved = saveManager.saveSlot(slotId, state);
        if (!saved.ok) {
          commit({ notice: emitNotice(saved.error, 'warn') });
          return { ok: false, error: saved.error, events: [], state: getState() };
        }
        commit({
          activeSlotId: slotId,
          notice: emitNotice('已保存当前进度。', 'good'),
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'DELETE_SAVE': {
        const removed = saveManager.deleteSlot(action.slotId);
        if (!removed.ok) return fail(removed.error);
        commit({
          activeSlotId: state.activeSlotId === action.slotId ? null : state.activeSlotId,
          notice: emitNotice('已删除该条存档。', 'info'),
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'UPDATE_SETTINGS':
      case 'SET_SETTINGS': {
        const nextDifficulty =
          action.difficulty === 'challenge' || action.difficulty === 'normal'
            ? action.difficulty
            : state.settings.difficulty;
        const next = {
          sound: typeof action.sound === 'boolean' ? action.sound : state.settings.sound,
          volume:
            typeof action.volume === 'number' && Number.isFinite(action.volume)
              ? Math.max(0, Math.min(1, action.volume))
              : state.settings.volume,
          reducedMotion:
            typeof action.reducedMotion === 'boolean'
              ? action.reducedMotion
              : state.settings.reducedMotion,
          combatHints:
            typeof action.combatHints === 'boolean'
              ? action.combatHints
              : state.settings.combatHints,
          difficulty: nextDifficulty,
        };
        const notice =
          nextDifficulty !== state.settings.difficulty
            ? emitNotice(
                nextDifficulty === 'challenge'
                  ? '已启问道险途：敌强赏厚，慎行！'
                  : '已切回常规问道难度。',
                nextDifficulty === 'challenge' ? 'warn' : 'info',
              )
            : state.notice;
        commit({ settings: Object.freeze(next), notice });
        return { ok: true, events: [], state: getState() };
      }

      case 'OPEN_PANEL': {
        const panel = action.panel;
        if (!VALID_PANELS.has(panel)) return fail('未知面板。');

        if (
          isLiveCombat() &&
          (panel === 'worldmap' ||
            panel === 'shop' ||
            panel === 'forge' ||
            panel === 'bounty' ||
            panel === 'debate' ||
            panel === 'zither')
        ) {
          return fail('交手之中不可打开此界面。');
        }

        if (panel === 'debate' && !state.debate) {
          return dispatch({ type: 'START_DEBATE' });
        }
        if (panel === 'zither' && !state.zither) {
          return dispatch({ type: 'START_ZITHER' });
        }

        let bagTab = action.bagTab === 'case' ? 'case' : 'bag';
        let cultivationTab =
          action.cultivationTab === 'craft'
            ? 'craft'
            : action.cultivationTab === 'practice'
              ? 'practice'
              : state.cultivationTab;
        let journalTab = VALID_JOURNAL_TABS.has(action.journalTab)
          ? action.journalTab
          : state.journalTab;
        let activeShopId = panel === 'shop' ? action.shopId || state.activeShopId : null;
        let notice = state.notice;

        if (panel === 'bag' && bagTab === 'case') {
          if (isCombatLockedForGear()) {
            bagTab = 'bag';
            notice = emitNotice('交手之中不可打开家匣。', 'warn');
          } else if (state.story.scene !== 'courtyard') {
            bagTab = 'bag';
            notice = emitNotice('家匣仅可在城中庭院存取。', 'warn');
          }
        }

        if (isLiveCombat() && panel !== 'folio') {
          combatSession.paused = true;
        }

        commit({
          openPanel: panel,
          bagTab,
          cultivationTab,
          journalTab,
          activeShopId,
          activeDialog:
            panel === 'folio' ||
            panel === 'bag' ||
            panel === 'worldmap' ||
            panel === 'cultivation' ||
            panel === 'shop' ||
            panel === 'forge' ||
            panel === 'bounty' ||
            panel === 'debate' ||
            panel === 'zither'
              ? null
              : state.activeDialog,
          combat: combatSession ? getCombatSnapshot(combatSession) : state.combat,
          notice,
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'OPEN_SHOP': {
        if (isLiveCombat()) return fail('交手之中不可光顾商摊。');
        const catalog = getShopCatalog(action.shopId, state);
        if (!catalog) return fail('未知的坊市商摊。');
        if (!catalog.open) return fail(catalog.closedReason || '商摊尚未开市。');
        commit({
          openPanel: 'shop',
          activeShopId: action.shopId,
          activeDialog: null,
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'CLOSE_PANEL': {
        if (isLiveCombat() && combatSession.paused) {
          combatSession.paused = false;
        }
        commit({
          openPanel: null,
          activeShopId: null,
          debate: state.openPanel === 'debate' ? null : state.debate,
          zither: state.openPanel === 'zither' ? null : state.zither,
          combat: combatSession ? getCombatSnapshot(combatSession) : state.combat,
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'INTERACT_HOTSPOT': {
        if (isLiveCombat()) return fail('交手之中无法分心交谈。');
        if (combatSession && !combatSession.active) {
          combatSession = null;
        }

        let story = state.story;
        if (action.hotspotId === 'master' && !story.lesson.metMaster) {
          const nextStory = cloneValue(story);
          nextStory.lesson.metMaster = true;
          story = deepFreeze(nextStory);
        }
        if (typeof chapter1.recordNpcMet === 'function') {
          const updated = chapter1.recordNpcMet(story, action.hotspotId);
          if (updated && updated !== story) {
            story = deepFreeze(updated);
          }
        }

        const interaction = chapter1.getInteraction({ ...state, story }, action.hotspotId);
        if (!interaction) return fail('此处无可交互对象。');

        commit({
          story,
          combat: null,
          openPanel: null,
          activeShopId: null,
          activeDialog: interaction,
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'CLOSE_DIALOG': {
        commit({ activeDialog: null });
        return { ok: true, events: [], state: getState() };
      }

      case 'CHOOSE_OPTION': {
        if (isLiveCombat()) return fail('交手之中不可进行此操作。');
        const outcome = chapter1.applyStoryChoice(state, action.hotspotId, action.choiceId);
        if (!outcome || !outcome.ok) return fail(outcome?.error || '无效操作。');

        const nextStory = outcome.story ? deepFreeze(outcome.story) : state.story;
        const nextInventory = outcome.inventory || state.inventory;
        const nextCultivation = outcome.cultivation || state.cultivation;
        const nextJournal = outcome.journal || state.journal;
        const nextClock =
          Number.isInteger(outcome.clockAdvance) && outcome.clockAdvance > 0
            ? advanceTime(state.clock, outcome.clockAdvance)
            : state.clock;
        const nextLoadout = computeLoadout(nextInventory, nextCultivation);
        let nextHero = state.hero;

        if (nextHero && outcome.heroPatch) {
          nextHero = applyHeroPatch(nextHero, nextLoadout, outcome.heroPatch);
        }
        if (nextHero && outcome.restRecover) {
          nextHero = Object.freeze({
            ...nextHero,
            hp: nextLoadout.maxHp,
            qi: nextLoadout.maxQi,
          });
        }

        const nextBase = {
          ...state,
          hero: nextHero,
          story: nextStory,
          inventory: nextInventory,
          cultivation: nextCultivation,
          loadout: nextLoadout,
          journal: nextJournal,
          clock: nextClock,
        };
        const preEvalSeals = evaluateSeals(nextBase);
        const mergedSeals = SEALS.map((s) => s.id).filter(
          (id) => state.seals.includes(id) || preEvalSeals.includes(id),
        );
        nextBase.seals = Object.freeze(mergedSeals);

        const wantEpilogue = Boolean(outcome.epilogue || outcome.triggerEpilogue);
        const epilogueData = wantEpilogue
          ? typeof outcome.epilogue === 'object' && outcome.epilogue !== null
            ? deepFreeze(outcome.epilogue)
            : chapter1.buildEpilogue(nextBase)
          : state.epilogue;

        const combatTrig = outcome.combatTrigger || outcome.startCombat || null;
        const shopId = outcome.shopId || null;
        const wantDebate = Boolean(outcome.startDebate || outcome.openPanel === 'debate');
        const wantZither = Boolean(outcome.startZither || outcome.openPanel === 'zither');
        const openPanel = outcome.openPanel || (shopId ? 'shop' : null);
        const portalTrig = outcome.portalTrigger || null;

        const shouldCloseDialog =
          outcome.keepDialogOpen === true
            ? false
            : outcome.closeDialog === true ||
              outcome.keepDialogOpen === false ||
              wantEpilogue ||
              wantDebate ||
              wantZither ||
              Boolean(combatTrig) ||
              Boolean(openPanel) ||
              Boolean(portalTrig);

        const nextDialog = shouldCloseDialog
          ? null
          : chapter1.getInteraction(nextBase, action.hotspotId);

        const noticeObj = outcome.notice
          ? typeof outcome.notice === 'string'
            ? emitNotice(outcome.notice, 'info')
            : emitNotice(outcome.notice.text, outcome.notice.tone || 'info')
          : state.notice;

        const shouldAutoSave =
          outcome.autoSave !== undefined
            ? Boolean(outcome.autoSave)
            : Boolean(
                outcome.story ||
                  outcome.inventory ||
                  outcome.cultivation ||
                  outcome.clockAdvance ||
                  outcome.restRecover ||
                  wantEpilogue,
              );

        commit(
          {
            screen: wantEpilogue ? 'epilogue' : state.screen,
            hero: nextHero,
            story: nextStory,
            inventory: nextInventory,
            cultivation: nextCultivation,
            loadout: nextLoadout,
            journal: nextJournal,
            clock: nextClock,
            dayTransition: wantEpilogue ? null : maybeBuildDayTransition(state.clock, nextClock),
            activeDialog: nextDialog,
            epilogue: epilogueData,
            notice: noticeObj,
          },
          { autoSave: shouldAutoSave },
        );

        if (wantDebate) {
          return dispatch({ type: 'START_DEBATE' });
        }
        if (wantZither) {
          return dispatch({ type: 'START_ZITHER' });
        }
        if (shopId && !outcome.openPanel) {
          return dispatch({ type: 'OPEN_SHOP', shopId });
        }
        if (openPanel) {
          return dispatch({
            type: 'OPEN_PANEL',
            panel: openPanel,
            bagTab: outcome.bagTab || 'bag',
            cultivationTab: outcome.cultivationTab,
            shopId,
          });
        }
        if (combatTrig) {
          return dispatch({
            type: 'START_COMBAT',
            mode: combatTrig.mode,
            enemyId: combatTrig.enemyId,
          });
        }
        if (portalTrig) {
          if (typeof portalTrig === 'string') {
            return dispatch({ type: 'ENTER_PORTAL', portalId: portalTrig });
          }
          if (portalTrig.portalId) {
            return dispatch({ type: 'ENTER_PORTAL', portalId: portalTrig.portalId });
          }
          if (portalTrig.targetScene) {
            return transitionToScene(
              portalTrig.targetScene,
              portalTrig.spawnKey || 'default',
              portalTrig.timeCost || 0,
            );
          }
        }
        return { ok: true, events: [], state: getState() };
      }

      case 'CONFIRM_ART': {
        if (isLiveCombat()) return fail('交手之中不可择书。');
        if (state.story.lesson.chosenArtId) return fail('本课已择定入门术法。');
        const art = getArtById(action.artId);
        if (!art) return fail('未知的入门术法。');

        const added = addItem(state.inventory, 'text.' + art.id, 1, 'bag', '老师亲授');
        if (!added.ok) return fail(added.error);

        const nextStory = cloneValue(state.story);
        nextStory.lesson.metMaster = true;
        nextStory.lesson.chosenArtId = art.id;
        nextStory.lesson.bookUid = added.uid;

        let nextJournal = upsertAgreement(state.journal, {
          id: 'lesson-first',
          title: '入门首课',
          tag: '待领悟',
          issuer: '银发老师',
          location: '城中庭院',
          items: ['text.' + art.id],
          nextStep: `行囊学习《${art.name}》。`,
          summary: `已向银发老师领得《${art.name}》典籍。打开行囊点「学习」领悟此术，再与老师切磋。`,
        });
        nextJournal = setTrackedAgreement(nextJournal, 'lesson-first');

        commit(
          {
            inventory: added.inventory,
            story: deepFreeze(nextStory),
            journal: nextJournal,
            openPanel: null,
            activeDialog: null,
            notice: emitNotice(`《${art.name}》已入行囊，请前去学习。`, 'good'),
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'LEARN_BOOK': {
        if (isLiveCombat()) return fail('交手之中不可研读典籍。');
        const row = state.inventory.items.find((r) => r.uid === action.uid);
        if (!row || row.place !== 'bag') return fail('请先将典籍放入行囊。');
        const meta = getItemDef(row.def);
        if (!meta?.teaches) return fail('此物并非术法典籍。');
        const artId = meta.teaches;
        if (state.cultivation.learnedArts.includes(artId) || row.read) {
          return fail('此门术法已经领悟，无须重学。');
        }

        const marked = markItemRead(state.inventory, row.uid);
        if (!marked.ok) return fail(marked.error);

        const nextCultivation = learnArt(state.cultivation, artId);
        const nextStory = cloneValue(state.story);
        const isFirstLessonBook = !nextStory.lesson.learnedArtId;
        if (isFirstLessonBook) {
          nextStory.lesson.learnedArtId = artId;
          if (!nextStory.lesson.chosenArtId) {
            nextStory.lesson.chosenArtId = artId;
            nextStory.lesson.bookUid = row.uid;
          }
        }

        let nextJournal = state.journal;
        if (isFirstLessonBook) {
          nextJournal = upsertAgreement(nextJournal, {
            id: 'lesson-first',
            title: '入门首课',
            tag: '待切磋',
            issuer: '银发老师',
            location: '城中庭院',
            items: [row.def],
            nextStep: '与银发老师切磋一场。',
            summary: `已领悟《${meta.name}》，招式入栏。在庭院中与银发老师切磋一场，完成入门首课。`,
          });
          nextJournal = setTrackedAgreement(nextJournal, 'lesson-first');
        }

        commit(
          {
            inventory: marked.inventory,
            cultivation: nextCultivation,
            story: deepFreeze(nextStory),
            journal: nextJournal,
            openPanel: null,
            activeDialog: null,
            notice: emitNotice(`已领悟《${meta.name}》，招式已入栏。`, 'good'),
          },
          { autoSave: true },
        );

        if (
          isFirstLessonBook &&
          action.autoSpar !== false &&
          state.story.scene === 'courtyard' &&
          !state.story.lesson.firstResult
        ) {
          startCombatInternal({ mode: 'spar', enemyId: 'master' });
        }

        return { ok: true, events: [], state: getState() };
      }

      case 'EQUIP_ITEM': {
        if (isCombatLockedForGear()) return fail('交手之中不可更换法衣或佩饰。');
        const row = state.inventory.items.find((r) => r.uid === action.uid);
        if (!row) return fail('未找到该装备。');
        if (row.place === 'case' && state.story.scene !== 'courtyard') {
          return fail('家匣衣物仅可在城中庭院换穿。');
        }

        const prevMaxHp = state.loadout.maxHp;
        const equipped = equipItem(state.inventory, action.uid, state.cultivation);
        if (!equipped.ok) return fail(equipped.error);

        const nextLoadout = equipped.loadout;
        let hero = state.hero;
        if (hero) {
          const hp =
            hero.hp >= prevMaxHp
              ? nextLoadout.maxHp
              : Math.min(hero.hp, nextLoadout.maxHp);
          hero = Object.freeze({ ...hero, hp });
        }

        if (combatSession && combatSession.active && !combatSession.started) {
          syncCombatLoadout(
            combatSession,
            nextLoadout,
            hero?.aptitude,
            state.cultivation.artMastery,
          );
        }

        const def = getItemDef(row.def);
        commit(
          {
            inventory: equipped.inventory,
            loadout: nextLoadout,
            hero,
            combat: combatSession ? getCombatSnapshot(combatSession) : state.combat,
            notice: emitNotice(`已换上「${def?.name || '装备'}」。`, 'good'),
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'UNEQUIP_SLOT': {
        if (isCombatLockedForGear()) return fail('交手之中不可卸下佩饰。');
        const res = unequipSlot(state.inventory, action.slot, state.cultivation);
        if (!res.ok) return fail(res.error);

        const nextLoadout = res.loadout;
        let hero = state.hero;
        if (hero && hero.hp > nextLoadout.maxHp) {
          hero = Object.freeze({ ...hero, hp: nextLoadout.maxHp });
        }

        if (combatSession && combatSession.active && !combatSession.started) {
          syncCombatLoadout(
            combatSession,
            nextLoadout,
            hero?.aptitude,
            state.cultivation.artMastery,
          );
        }

        commit(
          {
            inventory: res.inventory,
            loadout: nextLoadout,
            hero,
            combat: combatSession ? getCombatSnapshot(combatSession) : state.combat,
            notice: emitNotice('已卸下佩饰并收回行囊。', 'info'),
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'TRANSFER_ITEM': {
        if (isCombatLockedForGear()) return fail('交手之中不可存取家匣。');
        if (state.story.scene !== 'courtyard') return fail('家匣仅可在城中庭院存取。');
        const res = transferItem(state.inventory, action.uid, action.targetPlace, action.qty);
        if (!res.ok) return fail(res.error);

        commit(
          {
            inventory: res.inventory,
            notice: emitNotice(
              action.targetPlace === 'case' ? '已存入家中木匣。' : '已取出放入行囊。',
              'info',
            ),
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'USE_ITEM': {
        if (!state.hero) return fail('尚未创建角色。');
        const row = state.inventory.items.find((r) => r.uid === action.uid);
        if (!row || row.place !== 'bag') return fail('仅可使用随身行囊中的物品。');
        const meta = getItemDef(row.def);
        if (!meta) return fail('未知物品。');
        if (row.locked) return fail('该物品已锁定，不可消耗。');

        const usableDefs = new Set([
          'elixir',
          'stone',
          'peiyuan_pill',
          'xuanling_dew',
          'qingxin_powder',
          'jiuzhuan_pill',
        ]);
        if (!usableDefs.has(row.def)) {
          return fail('此物不可直接服用或汲取。');
        }

        if (
          isLiveCombat() &&
          (row.def === 'peiyuan_pill' ||
            row.def === 'xuanling_dew' ||
            row.def === 'qingxin_powder' ||
            row.def === 'jiuzhuan_pill')
        ) {
          return fail('此丹药须在战后静心服用。');
        }

        let nextHero = state.hero;
        let nextCultivation = state.cultivation;
        let nextLoadout = state.loadout;
        const pillMult = state.loadout.pillBonusMult || 1.0;
        let msg = '';

        if (isLiveCombat()) {
          const used = consumeCombatItem(combatSession, row.def);
          if (!used.ok) return fail(used.reason);
          nextHero = Object.freeze({
            ...state.hero,
            hp: Math.round(combatSession.player.hp),
            qi: Math.round(combatSession.player.qi),
          });
          msg =
            row.def === 'elixir'
              ? `服下回气丹，回气 ${Math.round(used.restoredQi)}。`
              : `汲取灵石，回气 ${Math.round(used.restoredQi)}，余空石壳。`;
        } else if (row.def === 'elixir') {
          const needQi = state.loadout.maxQi - state.hero.qi;
          const needHp = state.loadout.maxHp - state.hero.hp;
          if (needQi <= 0 && needHp <= 0) return fail('气血与灵气均已充盈。');
          const restoredQi = Math.min(Math.round(30 * pillMult), Math.max(0, needQi));
          const restoredHp = Math.min(Math.round(15 * pillMult), Math.max(0, needHp));
          nextHero = Object.freeze({
            ...state.hero,
            hp: Math.min(state.loadout.maxHp, state.hero.hp + restoredHp),
            qi: Math.min(state.loadout.maxQi, state.hero.qi + restoredQi),
          });
          msg = `服下回气丹，回气 ${Math.round(restoredQi)}。`;
        } else if (row.def === 'stone') {
          const needQi = state.loadout.maxQi - state.hero.qi;
          if (needQi <= 0) return fail('灵气已满，无须汲取。');
          const restoredQi = Math.min(18, Math.max(0, needQi));
          nextHero = Object.freeze({
            ...state.hero,
            qi: Math.min(state.loadout.maxQi, state.hero.qi + restoredQi),
          });
          msg = `汲取灵石，回气 ${Math.round(restoredQi)}，余空石壳。`;
        } else if (row.def === 'peiyuan_pill' || row.def === 'xuanling_dew') {
          const gained = addCultivationXp(state.cultivation, meta.restoreXp || 35);
          nextCultivation = gained.cultivation;
          const hpHeal = Math.round((meta.restoreHp || 20) * pillMult);
          nextHero = Object.freeze({
            ...state.hero,
            hp: Math.min(state.loadout.maxHp, state.hero.hp + hpHeal),
          });
          msg = gained.canBreakthrough
            ? `服${meta.name}增${gained.xpGain}灵元，可试破境！`
            : `服下${meta.name}，增${gained.xpGain}点灵元。`;
        } else if (row.def === 'jiuzhuan_pill') {
          const bonusHp = meta.permanentHpBonus || 15;
          const bonusQi = meta.permanentQiBonus || 15;
          const withPerm = applyPermanentElixirBonus(state.cultivation, bonusHp, bonusQi);
          const gained = addCultivationXp(withPerm, meta.restoreXp || 100);
          nextCultivation = gained.cultivation;
          nextLoadout = computeLoadout(state.inventory, nextCultivation);
          nextHero = Object.freeze({
            ...state.hero,
            hp: Math.min(nextLoadout.maxHp, state.hero.hp + bonusHp),
            qi: Math.min(nextLoadout.maxQi, state.hero.qi + bonusQi),
          });
          msg = `服九转凝气丹，血气上限各永增${bonusHp}！`;
        } else if (row.def === 'qingxin_powder') {
          if (state.cultivation.calmBonus && state.hero.qi >= state.loadout.maxQi) {
            return fail('清心药效已在身，无须重复服用。');
          }
          nextCultivation = applyCalmBonus(state.cultivation);
          nextHero = Object.freeze({
            ...state.hero,
            qi: Math.min(state.loadout.maxQi, state.hero.qi + Math.round((meta.restoreQi || 20) * pillMult)),
          });
          msg = '服下清心散，下次破境心神更稳。';
        }

        const removed = removeItemByUid(state.inventory, row.uid, 1);
        if (!removed.ok) return fail(removed.error);
        let nextInventory = removed.inventory;
        if (meta.spentDef) {
          const addedShell = addItem(nextInventory, meta.spentDef, 1, 'bag', row.source);
          if (addedShell.ok) nextInventory = addedShell.inventory;
        }

        commit(
          {
            inventory: nextInventory,
            cultivation: nextCultivation,
            loadout: nextLoadout,
            hero: nextHero,
            combat: combatSession ? getCombatSnapshot(combatSession) : state.combat,
            notice: emitNotice(msg, 'good'),
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'SET_TRACKED_AGREEMENT': {
        const nextJournal = setTrackedAgreement(state.journal, action.id ?? null);
        commit({ journal: nextJournal }, { autoSave: Boolean(state.hero) });
        return { ok: true, events: [], state: getState() };
      }

      // === Calendar, World Map, Cultivation, Crafting, Tempering, Bounties & Debate ===

      case 'ADVANCE_TIME': {
        if (isLiveCombat()) return fail('交手之中历法暂缓流转。');
        const slots = Number.isInteger(action.slots) && action.slots > 0 ? action.slots : 1;
        const nextClock = advanceTime(state.clock, slots);
        commit(
          {
            clock: nextClock,
            dayTransition: maybeBuildDayTransition(state.clock, nextClock),
          },
          { autoSave: Boolean(state.hero) },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'DISMISS_DAY_TRANSITION': {
        if (!state.dayTransition) {
          return { ok: true, events: [], state: getState() };
        }
        commit({ dayTransition: null }, { bumpRevision: true, autoSave: false });
        return { ok: true, events: [], state: getState() };
      }

      case 'FAST_TRAVEL': {
        if (isLiveCombat()) return fail('交手之中不可启程快行。');
        const targetScene = action.targetScene;
        if (!targetScene || !SCENE_META[targetScene]) return fail('未知的目标地点。');
        if (targetScene === state.story.scene) {
          commit({ openPanel: null });
          return { ok: true, events: [], state: getState() };
        }
        if (typeof chapter1.canFastTravel === 'function') {
          const check = chapter1.canFastTravel(state, targetScene);
          if (!check.allowed) return fail(check.reason || '此地暂不可快行抵达。');
          return transitionToScene(
            targetScene,
            check.spawnKey || 'default',
            Number.isInteger(check.timeCost) ? check.timeCost : 1,
          );
        }
        return transitionToScene(targetScene, 'default', 1);
      }

      case 'MEDITATE': {
        if (isLiveCombat()) return fail('交手之中不可静坐吐纳。');
        if (!state.hero) return fail('尚未创建角色。');
        const sceneId = action.sceneId || state.story.scene;
        const res = applyMeditation(state.cultivation, sceneId, state.hero.aptitude, state.clock);
        const nextClock = advanceTime(state.clock, 1);
        const nextHero = Object.freeze({
          ...state.hero,
          hp: Math.min(state.loadout.maxHp, state.hero.hp + 20),
          qi: state.loadout.maxQi,
        });
        const effSuffix = res.efficiencyPct < 100 ? `（效率${res.efficiencyPct}%）` : '';
        const msg = res.canBreakthrough
          ? `吐纳得${res.xpGain}灵元，已可冲击破境！`
          : `吐纳得${res.xpGain}灵元${effSuffix}。`;

        commit(
          {
            cultivation: res.cultivation,
            clock: nextClock,
            dayTransition: maybeBuildDayTransition(state.clock, nextClock),
            hero: nextHero,
            notice: emitNotice(msg, 'good'),
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'ATTEMPT_BREAKTHROUGH': {
        if (isLiveCombat()) return fail('交手之中不可强行破境。');
        if (!state.hero) return fail('尚未创建角色。');
        const res = resolveBreakthrough(state.cultivation, action.focusScore);
        if (!res.ok) return fail(res.error);

        const nextLoadout = computeLoadout(state.inventory, res.cultivation);
        let nextHero;
        if (res.outcome === 'flawed') {
          nextHero = Object.freeze({
            ...state.hero,
            hp: Math.max(1, Math.min(nextLoadout.maxHp, state.hero.hp + res.hpDelta)),
          });
        } else {
          nextHero = Object.freeze({
            ...state.hero,
            hp: nextLoadout.maxHp,
            qi: nextLoadout.maxQi,
          });
        }

        commit(
          {
            cultivation: res.cultivation,
            loadout: nextLoadout,
            hero: nextHero,
            notice: emitNotice(res.notice, res.outcome === 'flawed' ? 'warn' : 'good'),
          },
          { autoSave: true },
        );
        return { ok: true, outcome: res.outcome, events: [], state: getState() };
      }

      case 'EQUIP_ART_SLOT': {
        if (isCombatLockedForGear()) return fail('交手之中不可调整术法槽位。');
        const res = equipArtSlot(state.cultivation, action.slotIndex, action.artId);
        if (!res.ok) return fail(res.error);
        commit(
          {
            cultivation: res.cultivation,
            notice: emitNotice('已调整随身术法槽位。', 'info'),
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'EQUIP_HEART_METHOD': {
        if (isCombatLockedForGear()) return fail('交手之中不可改换被动心法。');
        const targetId = action.heartMethodId ?? action.id ?? null;
        const prevMaxHp = state.loadout.maxHp;
        const res = equipHeartMethod(state.cultivation, targetId);
        if (!res.ok) return fail(res.error);

        const nextLoadout = computeLoadout(state.inventory, res.cultivation);
        let nextHero = state.hero;
        if (nextHero) {
          const hp =
            nextHero.hp >= prevMaxHp
              ? nextLoadout.maxHp
              : Math.min(nextHero.hp, nextLoadout.maxHp);
          nextHero = Object.freeze({ ...nextHero, hp });
        }

        if (combatSession && combatSession.active && !combatSession.started) {
          syncCombatLoadout(
            combatSession,
            nextLoadout,
            nextHero?.aptitude,
            res.cultivation.artMastery,
          );
        }

        const hm = targetId ? getHeartMethodById(targetId) : null;
        commit(
          {
            cultivation: res.cultivation,
            loadout: nextLoadout,
            hero: nextHero,
            combat: combatSession ? getCombatSnapshot(combatSession) : state.combat,
            notice: emitNotice(
              hm ? `已运转心法《${hm.name}》。` : '已停运当前被动心法。',
              hm ? 'good' : 'info',
            ),
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'SET_ACTIVE_COMPANION': {
        if (isLiveCombat()) return fail('交手之中不可更替助战同道。');
        const targetId = action.companionId ?? action.id ?? null;
        const res = setActiveCompanion(state.cultivation, targetId);
        if (!res.ok) return fail(res.error);

        const nextLoadout = computeLoadout(state.inventory, res.cultivation);
        if (combatSession && combatSession.active && !combatSession.started) {
          syncCombatLoadout(
            combatSession,
            nextLoadout,
            state.hero?.aptitude,
            res.cultivation.artMastery,
          );
        }

        const comp = targetId ? getCompanionById(targetId) : null;
        commit(
          {
            cultivation: res.cultivation,
            loadout: nextLoadout,
            combat: combatSession ? getCombatSnapshot(combatSession) : state.combat,
            notice: emitNotice(
              comp ? `已邀${comp.name}随行助战。` : '已暂撤随行助战同道。',
              comp ? 'good' : 'info',
            ),
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'SET_ACTIVE_ART_SLOT': {
        const res = setActiveArtSlot(state.cultivation, action.slotIndex);
        if (!res.ok) return fail(res.error);
        if (combatSession && combatSession.active) {
          setCombatActiveSlot(combatSession, action.slotIndex);
        }
        commit(
          {
            cultivation: res.cultivation,
            combat: combatSession ? getCombatSnapshot(combatSession) : state.combat,
          },
          { bumpRevision: false },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'SET_EQUIPPED_TALISMAN': {
        const res = setEquippedTalisman(state.cultivation, action.def ?? null);
        if (!res.ok) return fail(res.error);
        commit(
          {
            cultivation: res.cultivation,
            notice: emitNotice(
              action.def
                ? `已将${getItemDef(action.def)?.name || '灵符'}置入4号位。`
                : '已清空4号符箓位。',
              'info',
            ),
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'CRAFT_ITEM': {
        if (isLiveCombat()) return fail('交手之中不可开炉炼制。');
        const res = executeCraft(state.inventory, action.recipeId, action.heatScore);
        if (!res.ok) return fail(res.error);

        const xpRes = addCultivationXp(state.cultivation, res.bonusXp);
        const nextClock =
          action.advanceClock === false ? state.clock : advanceTime(state.clock, 1);

        commit(
          {
            inventory: res.inventory,
            cultivation: xpRes.cultivation,
            clock: nextClock,
            dayTransition: maybeBuildDayTransition(state.clock, nextClock),
            notice: emitNotice(res.notice, res.grade === 'inferior' ? 'info' : 'good'),
          },
          { autoSave: true },
        );
        return { ok: true, craftResult: res, events: [], state: getState() };
      }

      case 'TEMPER_GEAR': {
        if (isLiveCombat()) return fail('交手之中不可淬炼器物。');
        const prevMaxHp = state.loadout.maxHp;
        const res = executeTemper(state.inventory, action.uid, state.cultivation);
        if (!res.ok) return fail(res.error);

        const xpRes = addCultivationXp(state.cultivation, res.bonusXp);
        const nextLoadout = computeLoadout(res.inventory, xpRes.cultivation);
        let nextHero = state.hero;
        if (nextHero && nextLoadout.maxHp > prevMaxHp) {
          const gainedHp = nextLoadout.maxHp - prevMaxHp;
          nextHero = Object.freeze({
            ...nextHero,
            hp: Math.min(nextLoadout.maxHp, nextHero.hp + gainedHp),
          });
        }

        commit(
          {
            inventory: res.inventory,
            cultivation: xpRes.cultivation,
            loadout: nextLoadout,
            hero: nextHero,
            notice: emitNotice(res.notice, 'good'),
          },
          { autoSave: true },
        );
        return { ok: true, temperResult: res, events: [], state: getState() };
      }

      case 'BUY_SHOP_ITEM': {
        if (isLiveCombat()) return fail('交手之中不可交易。');
        const shopId = action.shopId || state.activeShopId;
        const res = executeShopBuy(state.inventory, shopId, action.itemId, state);
        if (!res.ok) return fail(res.error);

        commit(
          {
            inventory: res.inventory,
            notice: emitNotice(res.notice, 'good'),
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'ACCEPT_BOUNTY': {
        if (isLiveCombat()) return fail('交手之中不可揭榜。');
        if (typeof chapter1.acceptBounty !== 'function') return fail('悬赏榜尚未开启。');
        const res = chapter1.acceptBounty(state, action.bountyId);
        if (!res?.ok) return fail(res?.error || '无法揭取该悬赏。');
        commit(
          {
            story: res.story ? deepFreeze(res.story) : state.story,
            journal: res.journal || state.journal,
            notice: res.notice
              ? emitNotice(
                  typeof res.notice === 'string' ? res.notice : res.notice.text,
                  res.notice.tone || 'good',
                )
              : state.notice,
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'CLAIM_BOUNTY': {
        if (isLiveCombat()) return fail('交手之中不可领赏。');
        if (typeof chapter1.claimBounty !== 'function') return fail('悬赏榜尚未开启。');
        const res = chapter1.claimBounty(state, action.bountyId);
        if (!res?.ok) return fail(res?.error || '无法领取该悬赏。');
        const nextInv = res.inventory || state.inventory;
        const nextCult = res.cultivation || state.cultivation;
        commit(
          {
            story: res.story ? deepFreeze(res.story) : state.story,
            inventory: nextInv,
            cultivation: nextCult,
            loadout: computeLoadout(nextInv, nextCult),
            journal: res.journal || state.journal,
            notice: res.notice
              ? emitNotice(
                  typeof res.notice === 'string' ? res.notice : res.notice.text,
                  res.notice.tone || 'good',
                )
              : state.notice,
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'START_DEBATE': {
        if (isLiveCombat()) return fail('交手之中不可坐谈论道。');
        if (typeof chapter1.createDebateSession !== 'function') {
          return fail('茶楼论道尚未开启。');
        }
        const session = chapter1.createDebateSession(state);
        if (!session) return fail('此刻无人与你论道。');
        commit({
          debate: deepFreeze(session),
          openPanel: 'debate',
          activeDialog: null,
          activeShopId: null,
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'DEBATE_MOVE': {
        if (isLiveCombat()) return fail('交手之中不可论道。');
        if (!state.debate) return fail('尚未开始茶楼论道。');
        if (typeof chapter1.resolveDebateRound !== 'function') {
          return fail('茶楼论道接口未就绪。');
        }
        const res = chapter1.resolveDebateRound(state, action.move);
        if (!res?.ok) return fail(res?.error || '无效的论道应对。');

        const nextInv = res.inventory || state.inventory;
        const nextCult = res.cultivation || state.cultivation;
        const nextClock =
          Number.isInteger(res.clockAdvance) && res.clockAdvance > 0
            ? advanceTime(state.clock, res.clockAdvance)
            : state.clock;

        commit(
          {
            debate: res.debate ? deepFreeze(res.debate) : null,
            story: res.story ? deepFreeze(res.story) : state.story,
            inventory: nextInv,
            cultivation: nextCult,
            loadout: computeLoadout(nextInv, nextCult),
            journal: res.journal || state.journal,
            clock: nextClock,
            dayTransition: maybeBuildDayTransition(state.clock, nextClock),
            notice: res.notice
              ? emitNotice(
                  typeof res.notice === 'string' ? res.notice : res.notice.text,
                  res.notice.tone || 'info',
                )
              : state.notice,
          },
          { autoSave: Boolean(res.debate?.finished || res.story || res.inventory) },
        );
        return { ok: true, debate: getState().debate, events: [], state: getState() };
      }

      case 'CLOSE_DEBATE': {
        commit({
          debate: null,
          openPanel: state.openPanel === 'debate' ? null : state.openPanel,
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'START_ZITHER': {
        if (isLiveCombat()) return fail('交手之中不可抚琴共鸣。');
        if (typeof chapter1.createZitherSession !== 'function') {
          return fail('古琴共鸣尚未开启。');
        }
        const session = chapter1.createZitherSession(state);
        if (!session) return fail('此刻无人与你抚琴共鸣。');
        commit({
          zither: deepFreeze(session),
          openPanel: 'zither',
          activeDialog: null,
          activeShopId: null,
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'ZITHER_NOTE': {
        if (isLiveCombat()) return fail('交手之中不可抚琴。');
        if (!state.zither) return fail('尚未启琴共鸣。');
        if (typeof chapter1.resolveZitherNote !== 'function') {
          return fail('古琴共鸣接口未就绪。');
        }
        const res = chapter1.resolveZitherNote(state, action.noteIndex);
        if (!res?.ok) return fail(res?.error || '无效的琴音指法。');

        const nextInv = res.inventory || state.inventory;
        const nextCult = res.cultivation || state.cultivation;
        const nextClock =
          Number.isInteger(res.clockAdvance) && res.clockAdvance > 0
            ? advanceTime(state.clock, res.clockAdvance)
            : state.clock;

        commit(
          {
            zither: res.zither ? deepFreeze(res.zither) : null,
            story: res.story ? deepFreeze(res.story) : state.story,
            inventory: nextInv,
            cultivation: nextCult,
            loadout: computeLoadout(nextInv, nextCult),
            journal: res.journal || state.journal,
            clock: nextClock,
            dayTransition: maybeBuildDayTransition(state.clock, nextClock),
            openPanel: res.closePanel ? null : state.openPanel,
            notice: res.notice
              ? emitNotice(
                  typeof res.notice === 'string' ? res.notice : res.notice.text,
                  res.notice.tone || 'info',
                )
              : state.notice,
          },
          { autoSave: Boolean(res.finished || res.zither?.finished || res.story || res.inventory) },
        );

        if (res.combatTrigger) {
          return dispatch({
            type: 'START_COMBAT',
            mode: res.combatTrigger.mode,
            enemyId: res.combatTrigger.enemyId,
          });
        }
        return { ok: true, zither: getState().zither, events: [], state: getState() };
      }

      case 'CLOSE_ZITHER': {
        commit({
          zither: null,
          openPanel: state.openPanel === 'zither' ? null : state.openPanel,
        });
        return { ok: true, events: [], state: getState() };
      }

      case 'ENTER_PORTAL': {
        if (isLiveCombat()) return fail('交手之中无法离开当前场地。');
        const check = chapter1.canUsePortal(state, action.portalId);
        if (!check.allowed) return fail(check.reason);
        return transitionToScene(
          check.targetScene,
          check.spawnKey || 'default',
          Number.isInteger(check.timeCost) ? check.timeCost : 0,
        );
      }

      case 'SET_HERO_POSE': {
        if (!state.hero) return { ok: false, error: '尚未创建角色。', events: [], state: getState() };
        const x = Number.isFinite(action.x)
          ? Math.max(0, Math.min(STAGE_WIDTH, action.x))
          : state.hero.x;
        const y = Number.isFinite(action.y)
          ? Math.max(0, Math.min(STAGE_HEIGHT, action.y))
          : state.hero.y;
        const facing = action.facing === -1 || action.facing === 1 ? action.facing : state.hero.facing;

        if (x === state.hero.x && y === state.hero.y && facing === state.hero.facing) {
          return { ok: true, events: [], state: getState() };
        }
        commit(
          {
            hero: Object.freeze({ ...state.hero, x, y, facing }),
          },
          { bumpRevision: false, autoSave: false },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'REST_RECOVER': {
        if (isLiveCombat()) return fail('交手之中无法安心调息。');
        if (!state.hero) return fail('尚未创建角色。');
        const nextHero = Object.freeze({
          ...state.hero,
          hp: state.loadout.maxHp,
          qi: state.loadout.maxQi,
        });
        commit(
          {
            hero: nextHero,
            activeDialog: null,
            notice: emitNotice('调息片刻，气血与灵气尽数恢复。', 'good'),
          },
          { autoSave: true },
        );
        return { ok: true, events: [], state: getState() };
      }

      case 'RETURN_TO_PIER_FREE_ROAM': {
        if (!state.hero) return fail('尚未创建角色。');
        if (state.screen !== 'epilogue') return fail('只能从终幕回到渡口。');
        const nextStory = cloneValue(state.story);
        nextStory.scene = 'river-pier';
        nextStory.pier.departed = false;
        commit({
          screen: 'play',
          epilogue: null,
          hero: Object.freeze({...state.hero,...(resolveSpawn?.('river-pier', 'from-ferry-deck') || DEFAULT_SPAWNS['river-pier']['from-ferry-deck'])}),
          journal:normalizePierJournal(state.journal,nextStory),
          story: deepFreeze(nextStory),
          activeDialog: null,
          openPanel: null,
          activeShopId: null,
          notice: emitNotice('暂留临江渡口，仍可四处走动。', 'info'),
        },{autoSave:true});
        return { ok: true, events: [], state: getState() };
      }

      case 'START_COMBAT': {
        const res = startCombatInternal({
          mode: action.mode,
          enemyId: action.enemyId,
          enemyPos: action.enemyPos,
          bounds: action.bounds,
        });
        if (!res.ok) return fail(res.error);
        return { ok: true, events: [], state: getState() };
      }

      case 'STEP_COMBAT': {
        if (!combatSession || !combatSession.active) {
          return { ok: true, events: [], state: getState() };
        }
        const events = stepCombat(combatSession, action.dt, action.input || {});
        const snap = getCombatSnapshot(combatSession);
        const nextStats = accumulateCombatStats(state.stats, events);

        if (snap.result) {
          settleCombatEnd(snap.result, nextStats);
          return { ok: true, events, state: getState() };
        }

        const nextHero = state.hero
          ? Object.freeze({
              ...state.hero,
              x: snap.player.x,
              y: snap.player.y,
              facing: snap.player.facing,
              hp: Math.round(snap.player.hp),
              qi: Math.round(snap.player.qi),
            })
          : null;

        commit(
          {
            hero: nextHero,
            combat: snap,
            stats: nextStats,
          },
          { bumpRevision: false, autoSave: false },
        );
        return { ok: true, events, state: getState() };
      }

      case 'PLAYER_CAST': {
        if (!combatSession || !combatSession.active) {
          return fail('当前未在交手中。');
        }
        const res = requestPlayerCast(
          combatSession,
          action.aimX,
          action.aimY,
          action.slotIndex,
        );
        if (!res.ok) {
          return { ok: false, error: res.reason, events: [], state: getState() };
        }
        const snap = getCombatSnapshot(combatSession);
        const nextCultivation =
          Number.isInteger(action.slotIndex) && action.slotIndex !== state.cultivation.activeSlot
            ? setActiveArtSlot(state.cultivation, action.slotIndex).cultivation
            : state.cultivation;
        const nextHero = state.hero
          ? Object.freeze({
              ...state.hero,
              facing: snap.player.facing,
              qi: Math.round(snap.player.qi),
            })
          : null;
        commit(
          { hero: nextHero, cultivation: nextCultivation, combat: snap },
          { bumpRevision: false },
        );
        return { ok: true, events: res.events, state: getState() };
      }

      case 'PLAYER_DASH': {
        if (!combatSession || !combatSession.active) {
          return fail('当前未在交手中。');
        }
        const res = requestPlayerDash(combatSession, action.dirX, action.dirY);
        if (!res.ok) {
          return { ok: false, error: res.reason, events: [], state: getState() };
        }
        const nextStats = accumulateCombatStats(state.stats, res.events);
        commit(
          { combat: getCombatSnapshot(combatSession), stats: nextStats },
          { bumpRevision: false },
        );
        return { ok: true, events: res.events, state: getState() };
      }

      case 'USE_COMBAT_TALISMAN': {
        if (!combatSession || !combatSession.active) {
          return fail('当前未在交手中。');
        }
        const def = action.def || state.cultivation.equippedTalisman;
        if (!def) return fail('4号位尚未装配灵符。');
        if (countUsableItem(state.inventory, def, 'bag') < 1) {
          const name = getItemDef(def)?.name || '灵符';
          return fail(`行囊中缺少${name}。`);
        }
        const used = useCombatTalisman(combatSession, def);
        if (!used.ok) {
          return { ok: false, error: used.reason, events: [], state: getState() };
        }
        const consumed = removeItemByDef(state.inventory, def, 1, 'bag');
        const nextInventory = consumed.ok ? consumed.inventory : state.inventory;
        const snap = getCombatSnapshot(combatSession);
        const nextStats = accumulateCombatStats(state.stats, used.events);

        commit(
          {
            inventory: nextInventory,
            combat: snap,
            stats: nextStats,
            notice: emitNotice(
              def === 'ward_talisman' ? '催动护身符，身前凝出灵盾！' : '催动引雷符，天雷劈落！',
              'good',
            ),
          },
          { bumpRevision: true, autoSave: false },
        );

        if (snap.result) {
          settleCombatEnd(snap.result, nextStats);
        }
        return { ok: true, events: used.events, state: getState() };
      }

      case 'TRIGGER_COMPANION_ASSIST': {
        if (!combatSession || !combatSession.active) {
          return fail('当前未在交手中。');
        }
        const res = triggerCompanionAssist(combatSession);
        if (!res.ok) {
          return { ok: false, error: res.reason, events: [], state: getState() };
        }
        const snap = getCombatSnapshot(combatSession);
        const nextStats = accumulateCombatStats(state.stats, res.events);
        const nextHero = state.hero
          ? Object.freeze({
              ...state.hero,
              hp: Math.round(snap.player.hp),
              qi: Math.round(snap.player.qi),
            })
          : null;

        commit(
          {
            hero: nextHero,
            combat: snap,
            stats: nextStats,
            notice: emitNotice(
              `${res.companion.name}施展「${res.companion.skillName}」助战！`,
              'good',
            ),
          },
          { bumpRevision: true, autoSave: false },
        );

        if (snap.result) {
          settleCombatEnd(snap.result, nextStats);
        }
        return { ok: true, companion: res.companion, events: res.events, state: getState() };
      }

      case 'TOGGLE_LOCK': {
        if (!combatSession || !combatSession.active) {
          return { ok: false, error: '当前未在交手中。', events: [], state: getState() };
        }
        const nextLocked =
          typeof action.locked === 'boolean' ? action.locked : !combatSession.locked;
        setCombatLock(combatSession, nextLocked);
        commit({ combat: getCombatSnapshot(combatSession) }, { bumpRevision: false });
        return { ok: true, events: [], state: getState() };
      }

      case 'TOGGLE_COMBAT_PAUSE': {
        if (!combatSession || !combatSession.active) {
          return { ok: false, error: '当前未在交手中。', events: [], state: getState() };
        }
        combatSession.paused =
          typeof action.paused === 'boolean' ? action.paused : !combatSession.paused;
        commit({ combat: getCombatSnapshot(combatSession) }, { bumpRevision: false });
        return { ok: true, events: [], state: getState() };
      }

      case 'EXIT_COMBAT': {
        if (!combatSession) {
          return { ok: true, events: [], state: getState() };
        }
        const mode = combatSession.mode;
        combatSession = null;
        if (mode === 'spar' || isGauntletMode(mode)) {
          const nextHero = state.hero
            ? Object.freeze({
                ...state.hero,
                hp: state.loadout.maxHp,
                qi: state.loadout.maxQi,
              })
            : null;
          commit({
            hero: nextHero,
            combat: null,
            openPanel: null,
            notice: emitNotice(
              isGauntletMode(mode) ? '已退出演武台，状态已复原。' : '已退出切磋，状态已复原。',
              'info',
            ),
          });
        } else {
          const nextStory = cloneValue(state.story);
          if (state.story.scene === 'herb-slope' && nextStory.slope?.status !== 'resolved') {
            nextStory.slope.status = 'retreated';
          }
          commit(
            {
              story: deepFreeze(nextStory),
              combat: null,
              openPanel: null,
              notice: emitNotice('已暂退喘息，可整备后再试。', 'info'),
            },
            { autoSave: true },
          );
        }
        return { ok: true, events: [], state: getState() };
      }

      default:
        return fail('未知的操作类型: ' + action.type);
    }
  }

  return Object.freeze({
    getState,
    subscribe,
    dispatch,
    listSaves: () => saveManager.listSlots(),
    getWorldMapData: () =>
      typeof chapter1.getWorldMapData === 'function' ? chapter1.getWorldMapData(getState()) : [],
    getVisibleHotspots: (sceneId) =>
      typeof chapter1.getVisibleHotspots === 'function'
        ? chapter1.getVisibleHotspots(getState(), sceneId || state.story.scene)
        : {},
    getBountyBoardData: () =>
      typeof chapter1.getBountyBoardData === 'function'
        ? chapter1.getBountyBoardData(getState())
        : [],
    getNpcCodex: () =>
      typeof chapter1.getNpcCodex === 'function' ? chapter1.getNpcCodex(getState()) : [],
    getAmbientChatter: (sceneId) =>
      typeof chapter1.getAmbientChatter === 'function'
        ? chapter1.getAmbientChatter(sceneId || state.story.scene, state.clock)
        : [],
    getTemperSpec: (uid) => {
      const row = state.inventory.items.find((r) => r.uid === uid);
      return getTemperSpec(row, state.inventory);
    },
    saveManager,
  });
}
