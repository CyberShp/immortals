// Pure Node zero-disk-write test suite for Chapter 1 Wave 5 90-minute living-world quests:
// 16-scene world graph, 6-stage Main Quest, 12 interwoven Side Quests, 3 Town Bounties,
// Tea House 3-round Dao Debate, Guqin 4-Beat Pentatonic Puzzle, Living Town Ambient Chatter,
// 3 Companions & 19-NPC Codex (met-only, zero spoilers), Shrine 3-lantern puzzle, 3-Wave Gauntlet,
// Mist-Cave 3-stage dungeon, Secret Guardian, Venom Toad, Shadow Assassin, 5th Secret Ending (问道凌云),
// and exhaustive UI hard-limit (<=6/4/8/25, tracker <=15, chatter <=14) & zero-forbidden-word audit.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BOUNTY_DEFS,
  DEBATE_MOVE_META,
  FORBIDDEN_WORDS,
  DEFAULT_SPAWNS,
  SAVE_STORAGE_KEY,
  SCENE_IDS,
  UI_LIMITS,
  ZITHER_NOTES,
  ZITHER_PHASES,
  acceptBounty,
  buildEpilogue,
  canFastTravel,
  canUsePortal,
  charLength,
  claimBounty,
  createDebateSession,
  createGameStore,
  createMemoryStorage,
  createZitherSession,
  findForbiddenWords,
  formatClockLabel,
  formatShrineStatus,
  generateAptitude,
  getAmbientChatter,
  getBountyBoardData,
  getInteraction,
  getNpcCodex,
  getVisibleHotspots,
  getWorldMapData,
  isShrineSolved,
  onCombatFinished,
  resolveDebateRound,
  resolveLessonOutcomeText,
  resolveZitherNote,
  toggleShrineLantern,
  validateStory,
} from '../src/core/index.js';

function findSeed(predicate, limit = 5000) {
  for (let s = 1; s <= limit; s += 1) {
    if (predicate(generateAptitude(s))) return s;
  }
  throw new Error('Could not find matching aptitude seed');
}

const WATER_ROOT_SEED = findSeed((a) => !a.rootless && a.roots[2] >= 3);
const FIRE_ROOT_SEED = findSeed((a) => !a.rootless && a.roots[3] >= 2);

function makeStore(seed = WATER_ROOT_SEED, storage = createMemoryStorage()) {
  const store = createGameStore({
    storage,
    seedProvider: () => seed,
  });
  store.dispatch({ type: 'OPEN_CREATION' });
  store.dispatch({ type: 'UPDATE_DRAFT', gender: 'male', name: '林青' });
  const created = store.dispatch({ type: 'CONFIRM_CHARACTER' });
  assert.equal(created.ok, true);
  return store;
}

function winCurrentCombat(store, maxSeconds = 120) {
  store.dispatch({ type: 'TOGGLE_LOCK', locked: true });
  let elapsed = 0;
  let lastDash = -10;
  while (elapsed < maxSeconds) {
    const st = store.getState();
    if (!st.combat?.active) break;
    const c = st.combat;
    let moveX = 0;
    let moveY = 0;
    let dashPressed = false;

    if (c.telegraphs.length > 0) {
      const tg = c.telegraphs[0];
      if (tg.kind === 'safe-ring') {
        const dx = tg.x - c.player.x;
        const dy = tg.y - c.player.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 12) {
          moveX = dx / dist;
          moveY = dy / dist;
        }
      } else {
        moveX = -Math.sin(tg.angle || 0);
        moveY = Math.cos(tg.angle || 0);
        if (elapsed - lastDash > 2.0 && c.player.dashCooldown <= 0) {
          dashPressed = true;
          lastDash = elapsed;
        }
      }
    }

    let castSlot = -1;
    const slots = c.player.slots || [];
    for (let i = 0; i < slots.length; i += 1) {
      const sl = slots[i];
      if (sl?.art && sl.cooldown <= 0 && c.player.windup <= 0 && c.player.qi >= sl.art.cost) {
        castSlot = i;
        break;
      }
    }
    if (castSlot >= 0) {
      store.dispatch({
        type: 'PLAYER_CAST',
        aimX: c.enemy.x,
        aimY: c.enemy.y,
        slotIndex: castSlot,
      });
    }

    store.dispatch({
      type: 'STEP_COMBAT',
      dt: 1 / 60,
      input: {
        moveX,
        moveY,
        aimX: c.enemy.x,
        aimY: c.enemy.y,
        castPressed: false,
        dashPressed,
        locked: true,
      },
    });
    elapsed += 1 / 60;
  }
  return store.getState();
}

function loseCurrentCombat(store, maxSeconds = 90) {
  const c0 = store.getState().combat;
  if (c0 && !c0.started) {
    store.dispatch({ type: 'PLAYER_CAST', aimX: 40, aimY: 40 });
  }
  let elapsed = 0;
  while (elapsed < maxSeconds) {
    const st = store.getState();
    if (!st.combat?.active) break;
    store.dispatch({ type: 'STEP_COMBAT', dt: 1 / 60, input: { moveX: 0, moveY: 0 } });
    elapsed += 1 / 60;
  }
  return store.getState();
}

function completeFirstLesson(store, artId = 'water') {
  assert.equal(store.dispatch({ type: 'CONFIRM_ART', artId }).ok, true);
  const bookUid = store.getState().story.lesson.bookUid;
  assert.equal(store.dispatch({ type: 'LEARN_BOOK', uid: bookUid, autoSpar: true }).ok, true);
  const afterSpar = winCurrentCombat(store);
  assert.equal(afterSpar.story.lesson.won, true);
  const fw = store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'master', choiceId: 'farewell' });
  assert.equal(fw.ok, true);
  assert.equal(store.getState().story.lesson.farewellDone, true);
  return store.getState();
}

function advanceToSlot(store, targetSlot) {
  for (let i = 0; i < 8; i += 1) {
    if (store.getState().clock.slot === targetSlot) return store.getState();
    store.dispatch({ type: 'ADVANCE_TIME', slots: 1 });
  }
  throw new Error('Could not reach slot ' + targetSlot);
}

function assertUiText(value, limit, context) {
  const text = String(value ?? '');
  assert.deepEqual(
    findForbiddenWords(text),
    [],
    `Forbidden word in ${context}: "${text}"`,
  );
  if (limit > 0) {
    assert.ok(
      charLength(text) <= limit,
      `Length ${charLength(text)} > ${limit} in ${context}: "${text}"`,
    );
  }
}

function auditInteraction(inter, ctx) {
  if (!inter) return;
  assertUiText(inter.title, UI_LIMITS.label, `${ctx}.title`);
  assertUiText(inter.speaker, UI_LIMITS.label, `${ctx}.speaker`);
  if (inter.tag) assertUiText(inter.tag, UI_LIMITS.tag, `${ctx}.tag`);
  if (inter.affinityTag) assertUiText(inter.affinityTag, UI_LIMITS.tag, `${ctx}.affinityTag`);
  assertUiText(inter.line, 0, `${ctx}.line`);
  for (const ch of inter.choices || []) {
    assertUiText(ch.label, UI_LIMITS.label, `${ctx}.choice(${ch.id}).label`);
    if (ch.sublabel) assertUiText(ch.sublabel, UI_LIMITS.sublabel, `${ctx}.choice(${ch.id}).sublabel`);
    if (ch.tag) assertUiText(ch.tag, UI_LIMITS.tag, `${ctx}.choice(${ch.id}).tag`);
    assertUiText(ch.detail, UI_LIMITS.detail, `${ctx}.choice(${ch.id}).detail`);
    if (ch.disabledReason) {
      assertUiText(ch.disabledReason, UI_LIMITS.detail, `${ctx}.choice(${ch.id}).disabledReason`);
    }
  }
}

function auditJournal(journal, ctx) {
  for (const a of journal.agreements || []) {
    assertUiText(a.title, UI_LIMITS.label, `${ctx}.agreement(${a.id}).title`);
    assertUiText(a.tag, UI_LIMITS.tag, `${ctx}.agreement(${a.id}).tag`);
    assertUiText(a.nextStep, UI_LIMITS.detail, `${ctx}.agreement(${a.id}).nextStep`);
    // Guard against Wave 2 top-right tracker ellipsis clipping on newly written agreements
    assert.ok(
      charLength(a.nextStep) <= 18,
      `Tracker nextStep too long (${charLength(a.nextStep)}) in ${ctx}.agreement(${a.id}): "${a.nextStep}"`,
    );
    assertUiText(a.summary, 0, `${ctx}.agreement(${a.id}).summary`);
  }
  for (const r of journal.records || []) {
    assertUiText(r.title, UI_LIMITS.label, `${ctx}.record(${r.id}).title`);
    assertUiText(r.tag, UI_LIMITS.tag, `${ctx}.record(${r.id}).tag`);
    assertUiText(r.outcome, UI_LIMITS.detail, `${ctx}.record(${r.id}).outcome`);
    assertUiText(r.summary, 0, `${ctx}.record(${r.id}).summary`);
  }
}

// =========================================================================
// 1. 12-Scene World Graph, Portal Gates & Fast-Travel Rules
// =========================================================================

test('world-graph: 16 scenes (+medicinal-valley, +moon-bridge), portal gates, fast travel & zero soft-lock', () => {
  const store = makeStore();
  let st = store.getState();
  assert.equal(validateStory(st.story), true);

  const map0 = getWorldMapData(st);
  assert.equal(map0.length, 16);
  assert.deepEqual(
    map0.map((n) => n.id),
    [...SCENE_IDS],
  );

  // Before farewell: can visit family-hall freely (0 time), blocked from south-street
  assert.equal(canUsePortal(st, 'to-family-hall').allowed, true);
  assert.equal(canUsePortal(st, 'to-south-street').allowed, false);
  assert.equal(canFastTravel(st, 'family-hall').allowed, true);
  assert.equal(canFastTravel(st, 'family-hall').timeCost, 0);
  assert.equal(canFastTravel(st, 'south-street').allowed, false);

  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-family-hall' }).ok, true);
  assert.equal(store.getState().story.scene, 'family-hall');
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-courtyard' }).ok, true);

  completeFirstLesson(store, 'sword');
  st = store.getState();
  assert.equal(canUsePortal(st, 'to-south-street').allowed, true);
  assert.equal(canFastTravel(st, 'south-street').allowed, true);
  assert.equal(canFastTravel(st, 'academy-hall').allowed, true);
  assert.equal(canFastTravel(st, 'tea-house').allowed, true);

  // Walk through town -> Academy Hall -> Tea House -> Craft Lane -> Wilds -> Cliff Pavilion
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' }).ok, true);
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-academy-hall' }).ok, true);
  assert.equal(store.getState().story.scene, 'academy-hall');
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-tea-house' }).ok, true);
  assert.equal(store.getState().story.scene, 'tea-house');
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-craft-lane' }).ok, true);
  assert.equal(store.getState().story.scene, 'craft-lane');
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-tea-house' }).ok, true);
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' }).ok, true);
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-herb-slope' }).ok, true);

  assert.equal(canUsePortal(store.getState(), 'to-river-pier').allowed, false);
  assert.equal(canUsePortal(store.getState(), 'to-medicinal-valley').allowed, true);
  assert.equal(canUsePortal(store.getState(), 'to-bamboo-woods').allowed, true);

  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-medicinal-valley' }).ok, true);
  assert.equal(store.getState().story.scene, 'medicinal-valley');
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-bamboo-woods' }).ok, true);
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-cliff-pavilion' }).ok, true);
  assert.equal(store.getState().story.scene, 'cliff-pavilion');
  // Hidden Grotto locked until secret clue obtained
  assert.equal(canUsePortal(store.getState(), 'to-hidden-grotto').allowed, false);
  assert.equal(canFastTravel(store.getState(), 'hidden-grotto').allowed, false);

  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-old-shrine' }).ok, true);
  assert.equal(store.getState().story.scene, 'old-shrine');
  assert.equal(canUsePortal(store.getState(), 'to-mist-cave').allowed, false);
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-moon-bridge' }).ok, true);
  assert.equal(store.getState().story.scene, 'moon-bridge');
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-river-pier' }).ok, true);
  assert.equal(store.getState().story.scene, 'river-pier');

  const turnsBefore = store.getState().clock.totalTurns;
  assert.equal(store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'courtyard' }).ok, true);
  assert.equal(store.getState().story.scene, 'courtyard');
  assert.equal(store.getState().clock.totalTurns, turnsBefore + 1);
});

// =========================================================================
// 2. NPC Schedules, Night-Only Market & Gathering Node Regeneration
// =========================================================================

test('schedules & gathering: night-only merchant, daytime shops, overtime cycle & node regen', () => {
  const store = makeStore();
  completeFirstLesson(store, 'water');
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' });
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-craft-lane' });

  advanceToSlot(store, 'morning');
  let vis = getVisibleHotspots(store.getState(), 'craft-lane');
  assert.equal(vis.alchemist.visible, true);
  assert.equal(vis['forge-stall'].visible, true);
  assert.equal(vis['night-merchant'].visible, false);

  advanceToSlot(store, 'night');
  vis = getVisibleHotspots(store.getState(), 'craft-lane');
  assert.equal(vis['night-merchant'].visible, true);
  assert.equal(vis.alchemist.visible, false);
  assert.equal(vis['forge-stall'].visible, false);
  assert.equal(getInteraction(store.getState(), 'herb').tag, '夜间暂歇');

  store.dispatch({ type: 'ADVANCE_TIME', slots: 16 });
  assert.equal(store.getState().clock.day, 3);
  assert.equal(store.getState().clock.overtime, true);
  advanceToSlot(store, 'night');
  assert.equal(getVisibleHotspots(store.getState(), 'craft-lane')['night-merchant'].visible, true);

  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' });
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-herb-slope' });
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-bamboo-woods' });

  const h1 = store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'bamboo-dew-node', choiceId: 'harvest-dew' });
  assert.equal(h1.ok, true);
  assert.equal(
    getInteraction(store.getState(), 'bamboo-dew-node').choices.some((c) => c.id === 'harvest-dew'),
    false,
  );
  store.dispatch({ type: 'ADVANCE_TIME', slots: 1 });
  assert.equal(
    getInteraction(store.getState(), 'bamboo-dew-node').choices.some((c) => c.id === 'harvest-dew'),
    true,
  );
});

// =========================================================================
// 3. Old Shrine 3-Lantern Puzzle & Both Golem Paths
// =========================================================================

test('old-shrine: 3-lantern coupled puzzle math, reset, water-root shortcut & pacify/combat paths', () => {
  const perms = [
    ['lantern-left', 'lantern-mid', 'lantern-right'],
    ['lantern-right', 'lantern-left', 'lantern-mid'],
    ['lantern-mid', 'lantern-right', 'lantern-left'],
  ];
  for (const seq of perms) {
    let arr = [true, false, true];
    assert.equal(isShrineSolved(arr), false);
    for (const id of seq) arr = toggleShrineLantern(arr, id);
    assert.equal(isShrineSolved(arr), true);
    assert.equal(formatShrineStatus(arr).statusText, '明·明·明');
  }

  const store = makeStore(WATER_ROOT_SEED);
  completeFirstLesson(store, 'water');
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' });
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-herb-slope' });
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-bamboo-woods' });
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-old-shrine' });

  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'shrine-guard', choiceId: 'ask-array' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'ancient-stele', choiceId: 'rub-stele' }).ok, true);

  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'lantern-left', choiceId: 'toggle-lantern' }).ok, true);
  assert.deepEqual(store.getState().story.shrine.lanterns, [false, true, true]);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'lantern-left', choiceId: 'reset-lanterns' }).ok, true);
  assert.deepEqual(store.getState().story.shrine.lanterns, [true, false, true]);

  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'lantern-left', choiceId: 'toggle-lantern' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'lantern-mid', choiceId: 'toggle-lantern' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'lantern-right', choiceId: 'toggle-lantern' }).ok, true);
  assert.equal(store.getState().story.shrine.solved, true);
  assert.equal(canUsePortal(store.getState(), 'to-mist-cave').allowed, true);

  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'golem', choiceId: 'pacify-golem' }).ok, true);
  assert.equal(store.getState().story.shrine.golemStatus, 'cleared');

  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'shrine-guard', choiceId: 'claim-water-charm' }).ok, true);
  assert.equal(store.getState().story.shrine.waterCharmObtained, true);

  const store2 = makeStore(WATER_ROOT_SEED);
  completeFirstLesson(store2, 'water');
  store2.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' });
  store2.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-herb-slope' });
  store2.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-bamboo-woods' });
  store2.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-old-shrine' });
  store2.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'ancient-stele', choiceId: 'rub-stele' });
  assert.equal(
    store2.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'lantern-mid', choiceId: 'resonate-water-array' }).ok,
    true,
  );
  assert.equal(store2.getState().story.shrine.solved, true);
});

// =========================================================================
// 4. Wave 3 Systems: Bounty Board, 3-Round Tea House Debate & NPC Codex
// =========================================================================

test('wave 3 systems: 3 escalating bounties, Tea House 3-round Dao Debate, Cliff Chest & met-only NPC Codex', () => {
  const store = makeStore(WATER_ROOT_SEED);

  // Fresh game before meeting anyone: NPC Codex must be strictly empty (zero spoilers!)
  assert.equal(getNpcCodex(store.getState()).length, 0);

  // Verify fixed comma in resolveLessonOutcomeText
  const rematchText = resolveLessonOutcomeText({ firstResult: 'lose', won: true });
  assert.equal(rematchText.outcome.includes('初战落败，再战获胜'), true);

  completeFirstLesson(store, 'water');
  // Now Master is met -> appears in Codex
  const codex1 = getNpcCodex(store.getState());
  assert.ok(codex1.some((e) => e.id === 'master'));
  assert.equal(codex1.some((e) => e.id === 'shrineGuard'), false, 'Unmet NPCs must not leak into Codex');

  // Test Bounty Board pure API (accept -> complete target -> claim -> reject double-claim)
  let bData = getBountyBoardData(store.getState());
  assert.equal(bData.length, 3);
  assert.equal(bData[0].id, 'bounty-wolf');
  assert.equal(bData[0].canAccept, true);
  assert.equal(bData[0].canClaim, false);

  const acc = acceptBounty(store.getState(), 'bounty-wolf');
  assert.equal(acc.ok, true);
  const stateWithActive = { ...store.getState(), story: acc.story, journal: acc.journal };
  assert.equal(claimBounty(stateWithActive, 'bounty-wolf').ok, false, 'Cannot claim incomplete bounty');

  // Resolve wolf -> bounty becomes ready & claimable
  const resolvedState = {
    ...stateWithActive,
    story: { ...stateWithActive.story, slope: { ...stateWithActive.story.slope, status: 'resolved' } },
  };
  assert.equal(getBountyBoardData(resolvedState)[0].status, 'ready');
  const claimed = claimBounty(resolvedState, 'bounty-wolf');
  assert.equal(claimed.ok, true);
  assert.equal(claimed.story.bounties['bounty-wolf'], 'claimed');
  assert.equal(claimBounty({ ...resolvedState, story: claimed.story }, 'bounty-wolf').ok, false);

  // Test Tea House 3-Round Dao Debate (attack > flow > defend > attack)
  let debate = createDebateSession(store.getState());
  assert.equal(debate.round, 1);
  assert.equal(debate.opponentMove, 'flow');
  assertUiText(debate.opponentCue, UI_LIMITS.detail, 'debate.r1.cue');

  // Winning sequence: attack (beats flow), flow (beats defend), defend (beats attack)
  let dRes1 = resolveDebateRound({ ...store.getState(), debate }, 'attack');
  assert.equal(dRes1.ok, true);
  assert.equal(dRes1.debate.playerScore, 1);
  assert.equal(dRes1.debate.round, 2);

  let dRes2 = resolveDebateRound({ ...store.getState(), debate: dRes1.debate }, 'flow');
  assert.equal(dRes2.ok, true);
  assert.equal(dRes2.debate.playerScore, 2);
  assert.equal(dRes2.debate.round, 3);

  let dRes3 = resolveDebateRound({ ...store.getState(), debate: dRes2.debate }, 'defend');
  assert.equal(dRes3.ok, true);
  assert.equal(dRes3.debate.finished, true);
  assert.equal(dRes3.debate.won, true);
  assert.equal(dRes3.story.teaHouse.debateWon, true);
  assert.equal(dRes3.story.sideQuests.teaWind.letterObtained, true);
  assert.equal(
    dRes3.inventory.items.some((r) => r.def === 'tea_letter'),
    true,
    'Winning Dao Debate must award tea_letter',
  );

  // Also test losing path (no soft-lock, can rematch!)
  let dLoss = createDebateSession(store.getState());
  dLoss = resolveDebateRound({ ...store.getState(), debate: dLoss }, 'defend').debate; // loses to flow
  dLoss = resolveDebateRound({ ...store.getState(), debate: dLoss }, 'attack').debate; // loses to defend
  const dLossEnd = resolveDebateRound({ ...store.getState(), debate: dLoss }, 'flow'); // loses to attack
  assert.equal(dLossEnd.debate.finished, true);
  assert.equal(dLossEnd.debate.won, false);
  assert.equal(dLossEnd.story.teaHouse.debateWon, false);

  // Test Rival Duel & Master-Peak combat settlement via onCombatFinished
  const rivalWin = onCombatFinished(store.getState(), { mode: 'spar', enemyId: 'rival', result: 'win' });
  assert.equal(rivalWin.story.cliffPavilion.duelWon, true);
  assert.equal(rivalWin.story.sideQuests.cliffDuel.duelWon, true);
  assert.ok(rivalWin.heroPatch.hp > 0);
  assertUiText(rivalWin.notice.text, UI_LIMITS.detail, 'rival.win.notice');

  const peakWin = onCombatFinished(store.getState(), { mode: 'spar', enemyId: 'master-peak', result: 'win' });
  assert.equal(peakWin.story.lesson.peakTrialWon, true);
  assert.equal(
    peakWin.inventory.items.some((r) => r.def === 'xuanling_dew'),
    true,
    'Winning master-peak must award xuanling_dew',
  );
  assertUiText(peakWin.notice.text, UI_LIMITS.detail, 'master-peak.win.notice');

  // Audit all Bounty & Debate UI strings
  for (const b of BOUNTY_DEFS) {
    assertUiText(b.title, UI_LIMITS.label, `bounty(${b.id}).title`);
    assertUiText(b.location, UI_LIMITS.label, `bounty(${b.id}).location`);
    assertUiText(b.rewardSummary, UI_LIMITS.sublabel, `bounty(${b.id}).rewardSummary`);
    assertUiText(b.detail, UI_LIMITS.detail, `bounty(${b.id}).detail`);
  }
  for (const m of Object.values(DEBATE_MOVE_META)) {
    assertUiText(m.label, UI_LIMITS.label, `debate(${m.id}).label`);
    assertUiText(m.tag, UI_LIMITS.tag, `debate(${m.id}).tag`);
    assertUiText(m.detail, UI_LIMITS.detail, `debate(${m.id}).detail`);
  }
});

// =========================================================================
// 4B. Wave 5 Systems: Guqin 4-Beat Pentatonic Puzzle & Living Town Chatter
// =========================================================================

test('wave 5 systems: Guqin 4-beat puzzle (wrong-note reset + 2 phases) & schedule-accurate ambient chatter', () => {
  const store = makeStore(WATER_ROOT_SEED);
  completeFirstLesson(store, 'water');
  assert.equal(ZITHER_NOTES.length, 5);
  assert.equal(ZITHER_PHASES.length, 2);

  // Direct session check + live store START_ZITHER / ZITHER_NOTE / CLOSE_ZITHER
  const pureSess = createZitherSession(store.getState());
  assert.equal(pureSess.phase, 1);
  assert.deepEqual(pureSess.pattern, [0, 2, 3, 4]);
  assertUiText(pureSess.cue, UI_LIMITS.detail, 'zither.phase1.cue');

  assert.equal(store.dispatch({ type: 'START_ZITHER' }).ok, true);
  assert.equal(store.getState().openPanel, 'zither');
  assert.equal(store.getState().zither?.phase, 1);

  // Play 2 right notes then 1 wrong note -> resets current phase cleanly (zero soft-lock)
  assert.equal(store.dispatch({ type: 'ZITHER_NOTE', noteIndex: 0 }).ok, true);
  assert.equal(store.dispatch({ type: 'ZITHER_NOTE', noteIndex: 2 }).ok, true);
  assert.equal(store.getState().zither.entered.length, 2);
  assert.equal(store.dispatch({ type: 'ZITHER_NOTE', noteIndex: 1 }).ok, true);
  assert.equal(store.getState().zither.entered.length, 0);
  assert.equal(store.getState().zither.phase, 1);
  assert.equal(store.getState().zither.mistakeCount, 1);

  // Clear Phase 1 ([0, 2, 3, 4]) -> advances to Phase 2 ([4, 3, 2, 1])
  for (const n of [0, 2, 3, 4]) {
    assert.equal(store.dispatch({ type: 'ZITHER_NOTE', noteIndex: n }).ok, true);
  }
  assert.equal(store.getState().zither.phase, 2);
  assertUiText(store.getState().zither.cue, UI_LIMITS.detail, 'zither.phase2.cue');

  // Clear Phase 2 ([4, 3, 2, 1]) -> wins, grants star_pendant + unlocks shadow-assassin!
  for (const n of [4, 3, 2, 1]) {
    assert.equal(store.dispatch({ type: 'ZITHER_NOTE', noteIndex: n }).ok, true);
  }
  assert.equal(store.getState().zither.finished, true);
  assert.equal(store.getState().zither.won, true);
  assert.equal(store.getState().story.moonBridge.zitherSolved, true);
  assert.equal(store.getState().story.moonBridge.assassinUnlocked, true);
  assert.equal(store.getState().inventory.items.some((r) => r.def === 'star_pendant'), true);
  assert.equal(store.dispatch({ type: 'CLOSE_ZITHER' }).ok, true);
  assert.equal(store.getState().openPanel, null);

  // Exhaustive ambient chatter audit across all 16 scenes x 4 slots
  let totalLines = 0;
  for (const sceneId of SCENE_IDS) {
    for (const slot of ['morning', 'noon', 'dusk', 'night']) {
      const list = getAmbientChatter(sceneId, { day: 1, slot });
      assert.ok(Array.isArray(list));
      for (const item of list) {
        totalLines += 1;
        assert.ok(item.hotspotId, `Missing hotspotId in ambient chatter (${sceneId}/${slot})`);
        assertUiText(item.line, 14, `ambient(${sceneId}/${slot}/${item.hotspotId})`);
      }
    }
  }
  assert.ok(totalLines >= 25, `Expected rich ambient chatter pool, got ${totalLines}`);
  // Schedule enforcement: night-merchant only at night, zither-cultivator only at dusk/night, herb closed at night
  assert.equal(
    getAmbientChatter('craft-lane', { slot: 'morning' }).some((c) => c.hotspotId === 'night-merchant'),
    false,
  );
  assert.equal(
    getAmbientChatter('craft-lane', { slot: 'night' }).some((c) => c.hotspotId === 'night-merchant'),
    true,
  );
  assert.equal(
    getAmbientChatter('south-street', { slot: 'night' }).some((c) => c.hotspotId === 'herb'),
    false,
  );
  assert.equal(getAmbientChatter('moon-bridge', { slot: 'morning' }).length, 0);
  assert.equal(getAmbientChatter('moon-bridge', { slot: 'night' }).length, 1);
});

// =========================================================================
// 5. Full 90-Min Living-World Campaign: 16 Scenes, 6 Stages, 12 Side Quests,
//    4 Heart-Methods, 3 Companions, Guqin Puzzle, Gauntlet, Secret Guardian & 问道凌云!
// =========================================================================

test('full 90-min campaign: 16 scenes, 6 main stages, 12 side quests, Companions, Guqin & 问道凌云 epilogue', () => {
  const store = makeStore(WATER_ROOT_SEED);

  const snowrobeRow = store.getState().inventory.items.find((r) => r.def === 'snowrobe');
  const snowRow = store.getState().inventory.items.find((r) => r.def === 'snow');
  store.dispatch({ type: 'EQUIP_ITEM', uid: snowrobeRow.uid });
  store.dispatch({ type: 'EQUIP_ITEM', uid: snowRow.uid });
  completeFirstLesson(store, 'water');
  assert.equal(store.getState().story.mainStage, 2);

  // SIDE QUEST 1: 家宅临别 (Family Hall)
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-family-hall' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'steward', choiceId: 'greet-steward' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'family-ledger', choiceId: 'ledger-balanced' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'ancestral-box', choiceId: 'keepsake-leave' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'steward', choiceId: 'departure-dinner' }).ok, true);
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-courtyard' });

  // STAGE 2: South Street (accept all 3 escalating bounties via live ACCEPT_BOUNTY!)
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' });
  advanceToSlot(store, 'morning');
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'noticeboard', choiceId: 'read-notice' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'noticeboard', choiceId: 'open-bounty' }).ok, true);
  assert.equal(store.getState().openPanel, 'bounty');
  assert.equal(store.dispatch({ type: 'ACCEPT_BOUNTY', bountyId: 'bounty-wolf' }).ok, true);
  assert.equal(store.dispatch({ type: 'ACCEPT_BOUNTY', bountyId: 'bounty-rogue' }).ok, true);
  assert.equal(store.dispatch({ type: 'ACCEPT_BOUNTY', bountyId: 'bounty-shrine' }).ok, true);
  store.dispatch({ type: 'CLOSE_PANEL' });

  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'noodle', choiceId: 'accept-noodle-debt' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'noodle', choiceId: 'token' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'herb', choiceId: 'accept-herb-trail' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'herb', choiceId: 'token' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'pier-outpost', choiceId: 'ask-mist-delay' }).ok, true);

  // TEA HOUSE: Side Quest 7 (茶楼听风 + live 3-round Dao Debate) + Side Quest 8 Act 1 + Scroll Frag #1
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-tea-house' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'storyteller', choiceId: 'listen-tale' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'rival-guest', choiceId: 'meet-rival-toast' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'tea-table', choiceId: 'search-tea-frag' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'tea-table', choiceId: 'tea-drink' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'storyteller', choiceId: 'start-debate' }).ok, true);
  assert.equal(store.getState().openPanel, 'debate');
  assert.equal(store.getState().debate?.active, true);
  assert.equal(store.dispatch({ type: 'DEBATE_MOVE', move: 'attack' }).ok, true);
  assert.equal(store.dispatch({ type: 'DEBATE_MOVE', move: 'flow' }).ok, true);
  assert.equal(store.dispatch({ type: 'DEBATE_MOVE', move: 'defend' }).ok, true);
  assert.equal(store.getState().story.teaHouse.debateWon, true);
  assert.equal(store.dispatch({ type: 'CLOSE_DEBATE' }).ok, true);

  // ACADEMY HALL: Side Quest 9 (书院残卷 starter heart-calm) + Bronze Dummy Drill
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-academy-hall' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'librarian', choiceId: 'accept-scroll-quest' }).ok, true);
  assert.equal(store.getState().cultivation.unlockedHeartMethods.includes('heart-calm'), true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'bronze-dummy', choiceId: 'dummy-drill' }).ok, true);
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-tea-house' });

  // CRAFT LANE
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-craft-lane' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'alchemist', choiceId: 'ask-fire-tip' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'talisman-master', choiceId: 'ask-talisman-tip' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'forge-stall', choiceId: 'forge-refine' }).ok, true);

  // STAGE 3: Herb Slope + Bamboo Woods
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' });
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-herb-slope' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'wolf', choiceId: 'fight' }).ok, true);
  winCurrentCombat(store);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'spirit-herb', choiceId: 'harvest' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'spirit-spring', choiceId: 'spring-meditate' }).ok, true);

  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-bamboo-woods' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'bamboo-dew-node', choiceId: 'harvest-dew' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'wood-scout', choiceId: 'ask-woods' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'wood-scout', choiceId: 'scout-drill' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'sword-stele', choiceId: 'search-stele-frag' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'sword-stele', choiceId: 'observe-stele' }).ok, true);
  const compChoice = getInteraction(store.getState(), 'sword-stele').choices.find((c) => c.id.startsWith('comprehend-'));
  assert.ok(compChoice);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'sword-stele', choiceId: compChoice.id }).ok, true);

  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'rogue', choiceId: 'fight-rogue' }).ok, true);
  winCurrentCombat(store);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'wood-scout', choiceId: 'claim-stash' }).ok, true);

  // Breakthrough to Realm 2
  while (store.getState().cultivation.xp < 100 && store.getState().cultivation.realm === 1) {
    store.dispatch({ type: 'MEDITATE' });
  }
  assert.equal(store.dispatch({ type: 'ATTEMPT_BREAKTHROUGH', focusScore: 0.85 }).ok, true);
  assert.equal(store.getState().cultivation.realm, 2);

  // CLIFF PAVILION: Ancient Chest (via tea_letter) + View Meditate + Live Rival Duel (陆沉舟)
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-cliff-pavilion' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'cliff-view', choiceId: 'cliff-meditate' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'cliff-chest', choiceId: 'open-chest-letter' }).ok, true);
  assert.equal(store.getState().story.cliffPavilion.chestOpened, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'rival-duel', choiceId: 'fight-rival' }).ok, true);
  assert.equal(store.getState().combat?.enemyId, 'rival');
  winCurrentCombat(store, 140);
  assert.equal(store.getState().story.cliffPavilion.duelWon, true);

  // Return to South Street -> complete 面摊旧账 + Night Market
  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'south-street' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'noodle', choiceId: 'return-noodle-ledger' }).ok, true);
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-craft-lane' });
  advanceToSlot(store, 'night');
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'night-merchant', choiceId: 'appraise-sense' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'night-merchant', choiceId: 'claim-lotus-seal' }).ok, true);
  const lotusRow = store.getState().inventory.items.find((r) => r.def === 'lotus_seal');
  store.dispatch({ type: 'EQUIP_ITEM', uid: lotusRow.uid });

  // Courtyard Realm 2 Advanced Trial
  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'courtyard' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'master', choiceId: 'start-adv-trial' }).ok, true);
  winCurrentCombat(store);
  const unreadBook = store.getState().inventory.items.find((r) => r.def.startsWith('text.') && !r.read && r.place === 'bag');
  if (unreadBook) store.dispatch({ type: 'LEARN_BOOK', uid: unreadBook.uid });

  // STAGE 4: Old Shrine -> Scroll Frag #3 + water_charm
  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'old-shrine' });
  store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'shrine-guard', choiceId: 'ask-array' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'ancient-stele', choiceId: 'search-shrine-frag' }).ok, true);
  store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'lantern-left', choiceId: 'toggle-lantern' });
  store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'lantern-mid', choiceId: 'toggle-lantern' });
  store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'lantern-right', choiceId: 'toggle-lantern' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'golem', choiceId: 'fight-golem' }).ok, true);
  winCurrentCombat(store);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'shrine-guard', choiceId: 'claim-water-charm' }).ok, true);

  // Return to Academy Hall -> submit all 3 scroll_frag -> unlock all 3 Passive Heart-Methods!
  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'academy-hall' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'librarian', choiceId: 'submit-scroll-frags' }).ok, true);
  assert.equal(store.getState().story.academy.allHeartsUnlocked, true);
  assert.equal(store.getState().cultivation.unlockedHeartMethods.includes('heart-blade'), true);
  assert.equal(store.getState().cultivation.unlockedHeartMethods.includes('heart-bastion'), true);
  // Equip heart-blade unconditionally via Wave 4 EQUIP_HEART_METHOD
  const eqH = store.dispatch({ type: 'EQUIP_HEART_METHOD', heartMethodId: 'heart-blade' });
  assert.equal(eqH.ok, true);
  assert.equal(store.getState().cultivation.equippedHeartMethod, 'heart-blade');
  // Run live 3-Wave Survival Gauntlet (wolf -> rogue -> golem) & claim Gauntlet reward
  const gStart = store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'arena-master', choiceId: 'start-gauntlet' });
  assert.equal(gStart.ok, true);
  assert.equal(store.getState().combat?.mode, 'gauntlet');
  winCurrentCombat(store, 240);
  assert.equal(store.getState().story.academy.gauntletCleared, true);
  assert.equal(store.getState().stats?.maxGauntletWave, 3);
  assert.equal(store.getState().inventory.items.some((r) => r.def === 'gauntlet_medal'), true);
  const amInter = getInteraction(store.getState(), 'arena-master');
  const claimCh = amInter.choices.find((c) => c.id.startsWith('claim-gauntlet-'));
  assert.ok(claimCh, 'Gauntlet reward choice must be offered after first 3-wave clear');
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'arena-master', choiceId: claimCh.id }).ok, true);
  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'old-shrine' });

  // STAGE 5: Mist Cave (Serpent -> Gate + live Boss tracker -> Realm 3 -> Tide Boss!)
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-mist-cave' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'cold-stone-node', choiceId: 'harvest-cold-stone' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'serpent', choiceId: 'fight-serpent' }).ok, true);
  winCurrentCombat(store);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'cave-array-gate', choiceId: 'gate-charm' }).ok, true);
  const bossAgreement = store.getState().journal.agreements.find((a) => a.id === 'mist-pacify');
  assert.equal(bossAgreement?.nextStep, '直面雾潭妖将，借安全环避潮！');

  while (store.getState().cultivation.xp < 220 && store.getState().cultivation.realm === 2) {
    store.dispatch({ type: 'MEDITATE' });
  }
  assert.equal(store.dispatch({ type: 'ATTEMPT_BREAKTHROUGH', focusScore: 0.9 }).ok, true);
  assert.equal(store.getState().cultivation.realm, 3);

  store.dispatch({ type: 'REST_RECOVER' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'tide-boss', choiceId: 'fight-tide-boss' }).ok, true);
  assert.equal(store.getState().combat.enemy.shield, 0);
  winCurrentCombat(store, 180);
  assert.equal(store.getState().story.cave.cleared, true);

  // SIDE QUEST 10: Hidden Grotto (灵脉秘窟 -> secret-guardian -> 太虚灵玉 -> 5th Secret Ending 问道凌云!)
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-hidden-grotto' }).ok, true);
  assert.equal(store.getState().story.scene, 'hidden-grotto');
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'spirit-altar', choiceId: 'altar-meditate' }).ok, true);
  const sgStart = store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'secret-guardian', choiceId: 'fight-guardian' });
  assert.equal(sgStart.ok, true);
  assert.equal(store.getState().combat?.enemyId, 'secret-guardian');
  winCurrentCombat(store, 220);
  assert.equal(store.getState().story.grotto.guardianDefeated, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'jade-reliquary', choiceId: 'claim-taixu-jade' }).ok, true);
  assert.equal(store.getState().story.grotto.reliquaryOpened, true);
  assert.equal(store.getState().inventory.items.some((r) => r.def === 'taixu_jade'), true);

  // Verify ALL 3 Companions unlocked (gatherer from Herb Slope, rival from Cliff Duel, shrineGuard from Old Shrine)
  assert.equal(store.getState().cultivation.unlockedCompanions.includes('gatherer'), true);
  assert.equal(store.getState().cultivation.unlockedCompanions.includes('rival'), true);
  assert.equal(store.getState().cultivation.unlockedCompanions.includes('shrineGuard'), true);
  assert.equal(store.dispatch({ type: 'SET_ACTIVE_COMPANION', companionId: 'rival' }).ok, true);
  assert.equal(store.getState().cultivation.activeCompanion, 'rival');

  // SIDE QUEST 11: Medicinal Valley (药王幽谷 -> valley-hermit -> venom-toad -> red_lotus -> heart-spring & jiuzhuan_pill!)
  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'medicinal-valley' });
  assert.equal(store.getState().story.scene, 'medicinal-valley');
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'valley-hermit', choiceId: 'accept-valley-quest' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'venom-toad', choiceId: 'fight-toad' }).ok, true);
  assert.equal(store.getState().combat?.enemyId, 'venom-toad');
  // Trigger live Q Companion Assist during Venom Toad fight!
  assert.equal(store.dispatch({ type: 'TRIGGER_COMPANION_ASSIST' }).ok, true);
  winCurrentCombat(store, 200);
  assert.equal(store.getState().story.valley.toadStatus, 'cleared');
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'rare-herb-node', choiceId: 'harvest-red-lotus' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'valley-hermit', choiceId: 'deliver-red-lotus' }).ok, true);
  assert.equal(store.getState().story.valley.heartSpringAwarded, true);
  assert.equal(store.getState().cultivation.unlockedHeartMethods.includes('heart-spring'), true);
  assert.equal(store.getState().inventory.items.some((r) => r.def === 'jiuzhuan_pill'), true);

  // SIDE QUEST 12: Moon Bridge (断桥古渡 -> dusk Guqin 4-Beat Puzzle -> star_pendant -> night shadow-assassin!)
  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'moon-bridge' });
  advanceToSlot(store, 'dusk');
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'zither-cultivator', choiceId: 'start-zither' }).ok, true);
  assert.equal(store.getState().openPanel, 'zither');
  for (const n of [0, 2, 3, 4, 4, 3, 2, 1]) {
    assert.equal(store.dispatch({ type: 'ZITHER_NOTE', noteIndex: n }).ok, true);
  }
  assert.equal(store.getState().story.moonBridge.zitherSolved, true);
  assert.equal(store.getState().inventory.items.some((r) => r.def === 'star_pendant'), true);
  assert.equal(store.dispatch({ type: 'CLOSE_ZITHER' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'zither-cultivator', choiceId: 'wait-to-night' }).ok, true);
  assert.equal(store.getState().clock.slot, 'night');
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'shadow-assassin', choiceId: 'fight-assassin' }).ok, true);
  assert.equal(store.getState().combat?.enemyId, 'shadow-assassin');
  winCurrentCombat(store, 220);
  assert.equal(store.getState().story.moonBridge.assassinDefeated, true);

  // Claim all 3 completed bounties at South Street + complete 百草寻踪!
  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'south-street' });
  advanceToSlot(store, 'morning');
  assert.equal(store.dispatch({ type: 'CLAIM_BOUNTY', bountyId: 'bounty-wolf' }).ok, true);
  assert.equal(store.dispatch({ type: 'CLAIM_BOUNTY', bountyId: 'bounty-rogue' }).ok, true);
  assert.equal(store.dispatch({ type: 'CLAIM_BOUNTY', bountyId: 'bounty-shrine' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'herb', choiceId: 'deliver-herb-bundle' }).ok, true);

  // Courtyard Realm 3 Master Peak Trial (master-peak) + Wave 7 Reactive Dialogues & 5-Wave Master Gauntlet!
  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'courtyard' });
  const masterLateInter = getInteraction(store.getState(), 'master');
  assert.ok(masterLateInter.line.includes('太虚灵玉'), 'Master must react to Mist Cave + Taixu Jade');
  auditInteraction(masterLateInter, 'late.courtyard/master');
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'master', choiceId: 'start-peak-trial' }).ok, true);
  assert.equal(store.getState().combat?.enemyId, 'master-peak');
  winCurrentCombat(store, 180);
  assert.equal(store.getState().story.lesson.peakTrialWon, true);

  // Family Hall Steward late-game reactive praise
  const stewardLateInter = getInteraction(store.getState(), 'steward');
  assert.ok(stewardLateInter.line.includes('雾潭水患'), 'Steward must react to Mist Cave victory');
  auditInteraction(stewardLateInter, 'late.family-hall/steward');

  // Academy Hall 5-Wave Master Gauntlet (wolf -> rogue -> golem -> serpent -> rival) -> 9th Seal!
  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'academy-hall' });
  const mgStart = store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'arena-master', choiceId: 'start-master-gauntlet' });
  assert.equal(mgStart.ok, true);
  assert.equal(store.getState().combat?.mode, 'master-gauntlet');
  assert.equal(store.getState().combat?.totalWaves, 5);
  winCurrentCombat(store, 360);
  assert.equal(store.getState().story.academy.masterGauntletCleared, true);
  assert.equal(store.getState().stats?.maxGauntletWave, 5);
  const amLateInter = getInteraction(store.getState(), 'arena-master');
  assert.equal(amLateInter.tag, '五关宗师');
  auditInteraction(amLateInter, 'late.academy-hall/arena-master');

  // Tea House Storyteller late-game reactive tale (`听新段子`) praising player's feats!
  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'tea-house' });
  const stLateInter = getInteraction(store.getState(), 'storyteller');
  assert.equal(stLateInter.tag, '名传茶楼');
  assert.ok(stLateInter.line.includes('平定雾潭妖将'), 'Storyteller must praise Mist Cave victory');
  assert.ok(stLateInter.line.includes('五关宗师演武'), 'Storyteller must praise 5-Wave Master Gauntlet');
  auditInteraction(stLateInter, 'late.tea-house/storyteller');
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'storyteller', choiceId: 'hear-hero-tale' }).ok, true);
  assert.equal(store.getState().story.teaHouse.heroTaleHeard, true);

  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'river-pier' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'boatman', choiceId: 'cure-boatman' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'cargo-tally', choiceId: 'work-shift' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'farewell-guest', choiceId: 'farewell-talk' }).ok, true);

  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'boatman', choiceId: 'board-cured' }).ok, true);
  assert.equal(store.getState().story.scene, 'ferry-deck');
  const deckAgree = store.getState().journal.agreements.find((a) => a.id === 'river-departure');
  assert.ok(charLength(deckAgree?.nextStep) <= 15, 'Ferry deck tracker must never ellipsize');

  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'deck-rail', choiceId: 'gaze-river' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'deck-captain', choiceId: 'depart-sail' }).ok, true);

  const finalState = store.getState();
  assert.equal(finalState.screen, 'epilogue');
  assert.equal(finalState.epilogue.ending.id, 'secret-ascend');
  assert.equal(finalState.epilogue.endingTitle, '问道凌云');
  assert.equal(finalState.epilogue.clockLabel, formatClockLabel(finalState.clock));
  assert.equal(finalState.epilogue.realmLevel, 3);
  assert.equal(
    finalState.epilogue.sideQuests.length,
    12,
    'All 12 completed side quests must appear in Epilogue',
  );
  assert.ok(finalState.epilogue.combatStats, 'Epilogue must expose combatStats (斗法造诣)');
  assert.equal(finalState.epilogue.combatStats.maxGauntletWave, 5);
  assert.ok(finalState.epilogue.combatStats.companionAssists >= 1, 'companionAssists must record Q assists');
  assert.ok(finalState.epilogue.combatStats.enemiesDefeated >= 8);
  assert.ok(finalState.epilogue.companionBond?.line, 'Epilogue must expose companionBond (同道同行)');
  assert.equal(finalState.epilogue.ferryRemnantDefeated, false, 'Cleared Mist Cave sails peacefully without ambush');
  assert.ok(finalState.epilogue.seals, 'Epilogue must expose Milestone Seals summary');
  assert.equal(finalState.epilogue.seals.total, 9);
  assert.ok(
    finalState.epilogue.seals.count >= 8,
    `Full campaign should unlock >= 8/9 seals, got ${finalState.epilogue.seals.count}`,
  );
  for (const reqSeal of [
    'first-edge',
    'gauntlet-champ',
    'tide-calmer',
    'valley-elixir',
    'bridge-chime',
    'grotto-breaker',
    'bond-assist',
    'gauntlet-master',
  ]) {
    assert.equal(
      finalState.epilogue.seals.unlocked.includes(reqSeal),
      true,
      `Expected seal "${reqSeal}" unlocked in full campaign`,
    );
  }
  assert.equal(finalState.epilogue.farewells.includes('陆沉舟'), true, 'Rival 陆沉舟 must attend farewell');
  auditJournal(finalState.journal, 'full-campaign');

  // Verify 19-NPC Codex has rich met entries, Companion flags & zero forbidden words/limit violations
  const codex = getNpcCodex(finalState);
  assert.ok(codex.length >= 15, `Expected >= 15 met NPCs in full campaign codex, got ${codex.length}`);
  assert.ok(codex.some((e) => e.id === 'librarian'), 'librarian must appear in Codex once met');
  assert.ok(codex.some((e) => e.id === 'arenaMaster'), 'arenaMaster must appear in Codex once met');
  assert.ok(codex.some((e) => e.id === 'valleyHermit'), 'valleyHermit must appear in Codex once met');
  assert.ok(codex.some((e) => e.id === 'zitherCultivator'), 'zitherCultivator must appear in Codex once met');
  const rivalCodex = codex.find((e) => e.id === 'rivalNpc');
  assert.equal(rivalCodex?.companionId, 'rival');
  assert.equal(rivalCodex?.companionUnlocked, true);
  assert.equal(rivalCodex?.companionActive, true);
  for (const entry of codex) {
    assertUiText(entry.name, UI_LIMITS.label, `codex(${entry.id}).name`);
    assertUiText(entry.roleTag, UI_LIMITS.tag, `codex(${entry.id}).roleTag`);
    assertUiText(entry.sceneName, UI_LIMITS.label, `codex(${entry.id}).sceneName`);
    assertUiText(entry.affinityTag, UI_LIMITS.tag, `codex(${entry.id}).affinityTag`);
    assertUiText(entry.knownLine, UI_LIMITS.detail, `codex(${entry.id}).knownLine`);
    if (entry.companionDesc) {
      assertUiText(entry.companionSkill, UI_LIMITS.label, `codex(${entry.id}).companionSkill`);
      assertUiText(entry.companionTag, UI_LIMITS.tag, `codex(${entry.id}).companionTag`);
      assertUiText(entry.companionDesc, UI_LIMITS.detail, `codex(${entry.id}).companionDesc`);
    }
    for (const f of entry.facts) {
      assertUiText(f, UI_LIMITS.detail, `codex(${entry.id}).fact`);
    }
  }
});

// =========================================================================
// 6. Alternative Multi-Method Paths, Skipped-Cave Ferry-Remnant Ambush,
//    Defeat Retreats & Early-Sail Epilogue
// =========================================================================

function sailFromStreet(store, method = 'board-cabin') {
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-river-pier' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'boarding-plank', choiceId: method }).ok, true);
  const sail = { type: 'CHOOSE_OPTION', hotspotId: 'deck-captain', choiceId: 'depart-sail' };
  assert.equal(store.dispatch(sail).ok, true);
  assert.equal(store.getState().combat?.enemyId, 'ferry-remnant');
  winCurrentCombat(store);
  assert.equal(store.getState().story.ferry.remnantDefeated, true);
  assert.equal(store.dispatch(sail).ok, true);
  assert.equal(store.getState().screen, 'epilogue');
  return store.getState();
}

test('early sailing uses the departure clock, actual cabin proof and only visited places at both realms', () => {
  for (const train of [false, true]) {
    const store = makeStore();
    completeFirstLesson(store);
    if (train) {
      for (let i = 0; i < 3; i++) assert.ok(store.dispatch({ type: 'MEDITATE' }).ok);
      assert.ok(store.dispatch({ type: 'ATTEMPT_BREAKTHROUGH', focusScore: 0.9 }).ok);
      assert.equal(store.getState().cultivation.realm, 2);
    }
    assert.ok(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' }).ok);
    const st = sailFromStreet(store);
    assert.deepEqual(st.story.visitedScenes, ['courtyard', 'south-street', 'river-pier', 'ferry-deck']);
    const ep = st.epilogue;
    assert.equal(ep.clockLabel, train ? '初一·夜' : '初一·晨');
    assert.equal(store.listSaves()[0].clockLabel, ep.clockLabel);
    assert.equal(ep.sideQuests.length, 0);
    assert.deepEqual(ep.farewells, []);
    assert.match(ep.boarding.detail, /玉简/);
    const record = st.journal.records.find((r) => r.id === 'river-departure');
    assert.doesNotMatch(JSON.stringify([ep, record]), /三日|初四|故人相送|船契|茶楼|坊市|书院|已助乡邻/);
    assert.ok(store.dispatch({ type: 'CONTINUE_GAME' }).ok);
    assert.deepEqual(store.getState().epilogue, ep);
  }
});

test('a purchased pass works without carrying the teacher token and stays on record after reloading', () => {
  const store = makeStore();
  completeFirstLesson(store);
  const token = store.getState().inventory.items.find((row) => row.def === 'token');
  assert.ok(store.dispatch({ type: 'TRANSFER_ITEM', uid: token.uid, targetPlace: 'case' }).ok);
  assert.ok(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' }).ok);
  assert.ok(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'pier-outpost', choiceId: 'stone' }).ok);
  assert.ok(store.dispatch({ type: 'CLOSE_DIALOG' }).ok);
  const st = sailFromStreet(store);
  assert.match(st.epilogue.boarding.detail, /船契/);
  assert.doesNotMatch(st.epilogue.boarding.detail, /玉简/);
  assert.ok(store.dispatch({ type: 'CONTINUE_GAME' }).ok);
  assert.deepEqual(store.getState().epilogue, st.epilogue);
});

test('pier and ending recall each street action, including failed attempts and alternate methods', () => {
  for (const route of ['skill', 'token', 'alley']) {
    const store = makeStore();
    completeFirstLesson(store);
    assert.ok(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' }).ok);
    const move = (x, y) => assert.ok(store.dispatch({ type: 'SET_HERO_POSE', x, y }).ok);
    const act = (place, method, part) => {
      const result = store.dispatch({ type: 'FIELD_ACTION', place, method, part });
      assert.ok(result.ok, result.error);
    };
    move(451, 390);
    act('noodle', 'miss');
    if (route === 'skill') act('noodle', 'cart');
    if (route === 'token') act('noodle', 'pay');
    move(1086, 337);
    act('herb', 'miss');
    if (route === 'token') act('herb', 'token');
    if (route === 'skill') {
      [[945, 407], [1082, 406], [1148, 366]].forEach(([x, y], i) => {
        move(x, y);
        act('herb', 'gather', i);
      });
    }
    if (route === 'alley') move(1008, 554);
    else move(626, 365);
    if (route === 'skill') {
      for (let i = 0; i < 3; i++) act('gate', 'skill', i);
    } else {
      act('gate', route);
    }
    const gust = store.getState().story.gust;
    assert.ok(store.dispatch({ type: 'CONTINUE_GAME' }).ok);
    assert.deepEqual(store.getState().story.gust, gust);
    const boatman = getInteraction(store.getState(), 'boatman');
    assert.match(boatman.line, { skill: /三声铃/, token: /玉简/, alley: /绕巷/ }[route]);
    assertUiText(boatman.line, UI_LIMITS.detail, 'boatman');
    const farewell = getInteraction(store.getState(), 'farewell-guest');
    assert.match(farewell.line, { skill: /灶火/, token: /新布/, alley: /焦味/ }[route]);
    assertUiText(farewell.line, UI_LIMITS.detail, 'farewell');
    const st = sailFromStreet(store, 'board-paid');
    const ep = st.epilogue;
    assert.equal(ep.boarding.method, 'paid');
    assert.equal(ep.streetHighlights.length, 3);
    assert.deepEqual(ep.farewells, route === 'skill' ? ['面摊摊主', '药铺掌柜', '前哨守卫'] : []);
    assert.match(ep.closing, { skill: /推车/, token: /赔/, alley: /燎焦/ }[route]);
    assert.match(ep.streetHighlights[1].outcome, { skill: /拾齐/, token: /记下/, alley: /洒/ }[route]);
    assert.match(ep.streetHighlights[2].outcome, { skill: /铜铃/, token: /玉简/, alley: /穿巷/ }[route]);
    assertUiText(ep.closing, UI_LIMITS.detail, 'ending');
    assert.ok(store.dispatch({ type: 'CONTINUE_GAME' }).ok);
    assert.deepEqual(store.getState().epilogue, ep);
    assert.ok(store.dispatch({ type: 'RETURN_TO_PIER_FREE_ROAM' }).ok);
    assert.ok(store.dispatch({ type: 'CONTINUE_GAME' }).ok);
    const returned = store.getState();
    assert.equal(returned.screen, 'play');
    assert.equal(returned.epilogue, null);
    assert.equal(returned.story.scene, 'river-pier');
    assert.equal(returned.hero.x, DEFAULT_SPAWNS['river-pier']['from-ferry-deck'].x);
    assert.equal(returned.hero.y, DEFAULT_SPAWNS['river-pier']['from-ferry-deck'].y);
    assert.equal(returned.story.pier.departed, false);
    assert.equal(returned.story.pier.boarded, true);
    assert.ok(returned.journal.agreements.some((a) => a.id === 'river-departure'));
    assert.ok(!returned.journal.records.some((r) => r.id === 'river-departure'));
    assert.ok(returned.journal.records.some((r) => r.id === 'ferry-remnant-win'));
    assert.ok(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'boatman', choiceId: 'go-ferry-deck' }).ok);
    assert.ok(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'deck-captain', choiceId: 'depart-sail' }).ok);
    assert.deepEqual(store.getState().inventory, st.inventory);
    assert.deepEqual(store.getState().epilogue, ep);
  }
});

test('legacy cabin saves do not invent credentials and resume from the pier without replaying the ambush', () => {
  const storage = createMemoryStorage();
  const store = makeStore(WATER_ROOT_SEED, storage);
  completeFirstLesson(store);
  assert.ok(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' }).ok);
  const st = sailFromStreet(store);
  const blob = JSON.parse(storage.getItem(SAVE_STORAGE_KEY));
  const slotId = 'auto-' + st.hero.id;
  const { snapshot } = blob.slots[slotId];
  delete snapshot.story.gust;
  delete snapshot.story.pier.boardingProof;
  const record = snapshot.journal.records.find((r) => r.id === 'river-departure');
  record.summary = '于甲板向三日旧识挥手作别';
  record.outcome = '凭老师引路玉简与船契登上客舱';
  for (const screen of ['epilogue', 'play']) {
    snapshot.screen = screen;
    if (screen === 'play') snapshot.story.scene = 'river-pier';
    const raw = JSON.stringify(blob);
    storage.setItem(SAVE_STORAGE_KEY, raw);
    assert.ok(store.dispatch({ type: 'LOAD_SAVE', slotId }).ok);
    const loaded = store.getState();
    assert.equal(loaded.screen, screen);
    assert.equal(loaded.story.pier.departed, screen === 'epilogue');
    assert.equal(loaded.story.ferry.remnantDefeated, true);
    assert.equal(loaded.journal.records.some((r) => r.id === 'river-departure'), screen === 'epilogue');
    assert.doesNotMatch(JSON.stringify([loaded.epilogue?.boarding, loaded.journal.records]), /船契|三日旧识/);
    assert.equal(storage.getItem(SAVE_STORAGE_KEY), raw);
  }
});

test('multi-method alternatives, skipped-cave ferry-remnant defense, defeat-retreat & early-sail epilogue', () => {
  const store = makeStore(FIRE_ROOT_SEED);
  completeFirstLesson(store, 'fire');
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-south-street' });
  store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'herb', choiceId: 'token' });
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-herb-slope' });

  store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'wolf', choiceId: 'fight' });
  loseCurrentCombat(store);
  assert.equal(store.getState().story.slope.status, 'retreated');
  assert.ok(store.getState().hero.hp >= 15);
  store.dispatch({ type: 'REST_RECOVER' });

  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'wolf', choiceId: 'remedy' }).ok, true);
  store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-bamboo-woods' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'rogue', choiceId: 'bribe-rogue' }).ok, true);

  store.dispatch({ type: 'FAST_TRAVEL', targetScene: 'river-pier' });
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'boarding-plank', choiceId: 'board-vouch' }).ok, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'deck-captain', choiceId: 'return-pier' }).ok, true);
  assert.equal(store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-ferry-deck' }).ok, true);

  // Skipped Mist Cave -> ordering depart-sail triggers dramatic ferry-remnant (江雾残煞) deck ambush!
  const ambush = store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'deck-captain', choiceId: 'depart-sail' });
  assert.equal(ambush.ok, true);
  assert.equal(store.getState().combat?.enemyId, 'ferry-remnant');

  // Non-lethal retreat safety on deck
  loseCurrentCombat(store);
  assert.equal(store.getState().story.ferry.remnantDefeated, false);
  assert.equal(store.getState().story.ferry.remnantDefeatCount, 1);
  assert.equal(store.getState().hero.hp, store.getState().loadout.maxHp);
  assert.equal(store.getState().hero.qi, store.getState().loadout.maxQi);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'deck-captain', choiceId: 'deck-rest' }).ok, true);

  // Retry and defeat ferry-remnant -> clears mist & unlocks peaceful sail
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'deck-captain', choiceId: 'depart-sail' }).ok, true);
  assert.equal(store.getState().combat?.enemyId, 'ferry-remnant');
  winCurrentCombat(store, 200);
  assert.equal(store.getState().story.ferry.remnantDefeated, true);
  assert.equal(store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'deck-farewell', choiceId: 'depart-sail' }).ok, true);

  const ep = store.getState().epilogue;
  assert.equal(ep.ending.id, 'early-sail');
  assert.equal(ep.clockLabel, formatClockLabel(store.getState().clock));
  assert.equal(ep.caveCleared, false);
  assert.equal(ep.ferryRemnantDefeated, true);
  assert.equal(ep.caveOutcome?.label, '甲板破煞');
  assert.equal(ep.sideQuests.length, 0);
  assert.equal(ep.seals.unlocked.includes('first-edge'), true);

  for (const enemyId of ['rogue', 'golem', 'serpent', 'tide-boss', 'rival', 'master-peak', 'secret-guardian', 'venom-toad', 'shadow-assassin', 'ferry-remnant']) {
    const out = onCombatFinished(store.getState(), { mode: 'encounter', enemyId, result: 'lose' });
    assert.ok(out.heroPatch.hp >= 15, `${enemyId} retreat hp must be positive`);
    assertUiText(out.notice.text, UI_LIMITS.detail, `retreat(${enemyId}).notice`);
  }
  // Verify 3-Wave & 5-Wave Gauntlet victories do NOT mutate wilds/cave/cliff quest flags!
  const freshStore = makeStore(WATER_ROOT_SEED);
  const gWin = onCombatFinished(freshStore.getState(), { mode: 'gauntlet', enemyId: 'golem', result: 'win', waveIndex: 3 });
  assert.equal(gWin.story.academy.gauntletCleared, true);
  assert.equal(gWin.story.slope.status, 'threat', 'Gauntlet must not resolve Herb Slope wolf');
  assert.equal(gWin.story.shrine.golemStatus, 'guarding', 'Gauntlet must not clear Old Shrine golem');
  assert.equal(gWin.inventory.items.some((r) => r.def === 'gauntlet_medal'), true);

  const mgWin = onCombatFinished(freshStore.getState(), { mode: 'master-gauntlet', enemyId: 'rival', result: 'win', waveIndex: 5 });
  assert.equal(mgWin.story.academy.masterGauntletCleared, true);
  assert.equal(mgWin.story.academy.gauntletBestWave, 5);
  assert.equal(mgWin.story.cliffPavilion.duelWon, false, 'Master Gauntlet must not clear Cliff Pavilion rival');
  assert.equal(mgWin.story.cave.serpentDefeated, false, 'Master Gauntlet must not clear Mist Cave serpent');
  assert.equal(mgWin.inventory.items.some((r) => r.def === 'xuanling_dew'), true);

  // Verify Challenge Mode (问道险途) 1.25x XP scaling & epilogue combatStats difficulty flag
  const normalXpBefore = freshStore.getState().cultivation.xp;
  const normalRes = onCombatFinished(freshStore.getState(), { mode: 'encounter', enemyId: 'secret-guardian', result: 'win' });
  const normalGain = normalRes.cultivation.xp - normalXpBefore;
  assert.equal(normalGain, 75, 'Normal mode secret-guardian awards base 75 XP');

  assert.equal(freshStore.dispatch({ type: 'UPDATE_SETTINGS', difficulty: 'challenge' }).ok, true);
  const chalXpBefore = freshStore.getState().cultivation.xp;
  const chalRes = onCombatFinished(freshStore.getState(), { mode: 'encounter', enemyId: 'secret-guardian', result: 'win' });
  const chalGain = chalRes.cultivation.xp - chalXpBefore;
  assert.equal(chalGain, Math.round(75 * 1.25), 'Challenge mode must award 1.25x XP (94)');
  const chalEpilogue = buildEpilogue(freshStore.getState());
  assert.equal(chalEpilogue.combatStats.difficulty, 'challenge');
  assert.equal(chalEpilogue.combatStats.challengeMode, true);
});

// =========================================================================
// 7. Exhaustive UI Red-Line, Portrait & Forbidden-Word Audit (16 Scenes!)
// =========================================================================

test('ui red-line audit: all 16 scenes, 58 hotspots, 22 NPC portraits & zero forbidden words', () => {
  const ALL_HOTSPOTS_BY_SCENE = {
    courtyard: ['master', 'chest', 'meditation-mat', 'alchemy-stove'],
    'family-hall': ['steward', 'family-ledger', 'ancestral-box'],
    'academy-hall': ['librarian', 'arena-master', 'lore-desk', 'bronze-dummy'],
    'south-street': ['noodle', 'herb', 'pier-outpost', 'noticeboard'],
    'tea-house': ['storyteller', 'rival-guest', 'tea-table'],
    'craft-lane': ['alchemist', 'talisman-master', 'forge-stall', 'night-merchant'],
    'herb-slope': ['gatherer', 'wolf', 'spirit-herb', 'spirit-spring'],
    'medicinal-valley': ['valley-hermit', 'rare-herb-node', 'venom-toad', 'herb-pool'],
    'bamboo-woods': ['wood-scout', 'sword-stele', 'rogue', 'bamboo-dew-node'],
    'cliff-pavilion': ['rival-duel', 'cliff-chest', 'cliff-view'],
    'old-shrine': ['shrine-guard', 'lantern-left', 'lantern-mid', 'lantern-right', 'golem', 'ancient-stele'],
    'moon-bridge': ['zither-cultivator', 'zither-stone', 'shadow-assassin'],
    'mist-cave': ['serpent', 'cave-array-gate', 'cold-stone-node', 'tide-boss'],
    'hidden-grotto': ['secret-guardian', 'spirit-altar', 'jade-reliquary'],
    'river-pier': ['boatman', 'cargo-tally', 'farewell-guest', 'boarding-plank'],
    'ferry-deck': ['deck-captain', 'deck-rail', 'deck-farewell'],
  };

  const store = makeStore(WATER_ROOT_SEED);
  const snapshots = [];

  snapshots.push(['fresh-morning', store.getState()]);
  store.dispatch({ type: 'CONFIRM_ART', artId: 'sword' });
  snapshots.push(['chosen-unlearned', store.getState()]);
  const uid = store.getState().story.lesson.bookUid;
  store.dispatch({ type: 'LEARN_BOOK', uid, autoSpar: false });
  snapshots.push(['learned-prespar', store.getState()]);
  store.dispatch({ type: 'START_COMBAT', mode: 'spar', enemyId: 'master' });
  winCurrentCombat(store);
  store.dispatch({ type: 'CHOOSE_OPTION', hotspotId: 'master', choiceId: 'farewell' });
  advanceToSlot(store, 'night');
  snapshots.push(['farewell-night', store.getState()]);
  advanceToSlot(store, 'morning');
  while (store.getState().cultivation.xp < 100) store.dispatch({ type: 'MEDITATE' });
  store.dispatch({ type: 'ATTEMPT_BREAKTHROUGH', focusScore: 0.9 });
  snapshots.push(['realm2-day', store.getState()]);
  while (store.getState().cultivation.xp < 220) store.dispatch({ type: 'MEDITATE' });
  store.dispatch({ type: 'ATTEMPT_BREAKTHROUGH', focusScore: 0.95 });
  snapshots.push(['realm3-day', store.getState()]);

  for (const [label, st] of snapshots) {
    for (const node of getWorldMapData(st)) {
      assertUiText(node.name, UI_LIMITS.label, `${label}.map(${node.id}).name`);
      assertUiText(node.tag, UI_LIMITS.tag, `${label}.map(${node.id}).tag`);
      assertUiText(node.summary, UI_LIMITS.detail, `${label}.map(${node.id}).summary`);
      if (node.reason) assertUiText(node.reason, UI_LIMITS.detail, `${label}.map(${node.id}).reason`);
    }

    for (const [sceneId, hotspots] of Object.entries(ALL_HOTSPOTS_BY_SCENE)) {
      const visMap = getVisibleHotspots(st, sceneId);
      for (const hid of hotspots) {
        const meta = visMap[hid];
        assert.ok(meta, `Missing visible meta for ${sceneId}/${hid}`);
        assertUiText(meta.label, UI_LIMITS.label, `${label}.vis(${sceneId}/${hid}).label`);
        if (meta.tag) assertUiText(meta.tag, UI_LIMITS.tag, `${label}.vis(${sceneId}/${hid}).tag`);

        const inter = getInteraction(st, hid);
        assert.ok(inter, `Missing interaction for ${sceneId}/${hid} in ${label}`);
        auditInteraction(inter, `${label}.${sceneId}/${hid}`);
      }
    }

    const ep = buildEpilogue(st);
    assertUiText(ep.endingTitle, UI_LIMITS.label, `${label}.epilogue.endingTitle`);
    assertUiText(ep.endingTag, UI_LIMITS.tag, `${label}.epilogue.endingTag`);
    assertUiText(ep.summary, 0, `${label}.epilogue.summary`);
    for (const line of ep.chronicleLines) {
      assertUiText(line, 0, `${label}.epilogue.chronicleLine`);
    }
    auditJournal(st.journal, label);
  }

  // Regression guard: ALL 22 active NPC dialogue hotspots expose a valid manifest v5 portraitKey!
  const VALID_PORTRAIT_KEYS = new Set([
    'master',
    'noodleVendor',
    'herbalist',
    'pierScout',
    'gatherer',
    'boatman',
    'farewellGuest',
    'steward',
    'alchemist',
    'talismanMaster',
    'nightMerchant',
    'woodScout',
    'shrineGuard',
    'storyteller',
    'rivalNpc',
    'blacksmith',
    'librarian',
    'arenaMaster',
    'valleyHermit',
    'zitherCultivator',
  ]);
  const dayState = snapshots.find(([lbl]) => lbl === 'realm3-day')[1];
  const nightState = snapshots.find(([lbl]) => lbl === 'farewell-night')[1];
  const DAY_NPC_HOTSPOTS = [
    'master',
    'steward',
    'librarian',
    'arena-master',
    'noodle',
    'herb',
    'pier-outpost',
    'storyteller',
    'rival-guest',
    'alchemist',
    'talisman-master',
    'forge-stall',
    'gatherer',
    'valley-hermit',
    'wood-scout',
    'rival-duel',
    'shrine-guard',
    'boatman',
    'farewell-guest',
    'deck-captain',
    'deck-farewell',
  ];
  for (const hid of DAY_NPC_HOTSPOTS) {
    const inter = getInteraction(dayState, hid);
    assert.ok(
      VALID_PORTRAIT_KEYS.has(inter?.portraitKey),
      `Missing or invalid portraitKey on NPC hotspot "${hid}": ${inter?.portraitKey}`,
    );
  }
  const nightMerchantInter = getInteraction(nightState, 'night-merchant');
  assert.ok(
    VALID_PORTRAIT_KEYS.has(nightMerchantInter?.portraitKey),
    `Missing or invalid portraitKey on night-merchant: ${nightMerchantInter?.portraitKey}`,
  );
  const zitherInter = getInteraction(nightState, 'zither-cultivator');
  assert.ok(
    VALID_PORTRAIT_KEYS.has(zitherInter?.portraitKey),
    `Missing or invalid portraitKey on zither-cultivator: ${zitherInter?.portraitKey}`,
  );
  assert.ok(FORBIDDEN_WORDS.length >= 5);
});
