import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ARTS,
  BASE_STATS,
  COMPANIONS,
  COMPANION_COOLDOWN,
  DASH_COOLDOWN,
  ENEMY_PRESETS,
  FIXED_DT,
  GAUNTLET_WAVES,
  HEART_METHODS,
  ITEM_DEFS,
  LEGACY_STORAGE_KEY,
  MASTER_GAUNTLET_WAVES,
  MASTERY_TIERS,
  REALMS,
  RECIPES,
  ROOT_NAMES,
  SAVE_STORAGE_KEY,
  SCENE_IDS,
  SCENE_META,
  SEALS,
  SHOPS,
  SLOT_LIGHTING,
  TEMPER_TAGS,
  UI_LIMITS,
  addItem,
  advanceTime,
  applyCalmBonus,
  applyMeditation,
  applyPermanentElixirBonus,
  buildDayTransition,
  buildEpilogue,
  canAttemptBreakthrough,
  canCraftRecipe,
  canUsePortal,
  charLength,
  computeLoadout,
  consumeCombatItem,
  countItem,
  createCombatSession,
  createGameStore,
  createInitialClock,
  createInitialCultivation,
  createInitialInventory,
  createInitialStats,
  createMemoryStorage,
  createSaveManager,
  equipArtSlot,
  equipHeartMethod,
  equipItem,
  evaluateSeals,
  executeCraft,
  executeShopBuy,
  executeTemper,
  findForbiddenWords,
  formatClockLabel,
  generateAptitude,
  getAptitudeSections,
  getArtAffinity,
  getArtById,
  getCombatSnapshot,
  getCompanionById,
  getEffectiveQiCost,
  getHeartMethodById,
  getInteraction,
  getMasteryInfo,
  getMeditationGain,
  getRealmInfo,
  getSealById,
  getShopCatalog,
  getTemperSpec,
  getTrackerDisplay,
  isNpcActiveAt,
  learnArt,
  recordArtUsage,
  removeItemByDef,
  requestPlayerCast,
  requestPlayerDash,
  resolveBreakthrough,
  setActiveCompanion,
  setCombatLock,
  stepCombat,
  transferItem,
  triggerCompanionAssist,
  unequipSlot,
  unlockCompanion,
  unlockHeartMethod,
  useCombatTalisman,
  validateClock,
  validateCultivation,
  validateInventory,
  validateSeals,
  validateStats,
  withWebLock,
} from '../src/core/index.js';

function findSeedMatching(predicate, limit = 5000) {
  for (let s = 1; s <= limit; s += 1) {
    const apt = generateAptitude(s);
    if (predicate(apt)) return s;
  }
  throw new Error('Could not find matching aptitude seed');
}

const ROOTLESS_SEED = findSeedMatching((a) => a.rootless);
const FIRE_ROOT_SEED = findSeedMatching((a) => !a.rootless && a.roots[3] > 0);
const METAL_ROOT_SEED = findSeedMatching((a) => !a.rootless && a.roots[0] > 0);
const EXOTIC_ONLY_SEED = findSeedMatching(
  (a) => !a.rootless && a.roots.slice(0, 5).every((g) => g === 0) && a.roots.slice(5).some((g) => g > 0),
);

function createTestStore(seed = FIRE_ROOT_SEED, storage = createMemoryStorage()) {
  let idx = 0;
  const seeds = Array.isArray(seed) ? seed : [seed];
  const store = createGameStore({
    storage,
    seedProvider: () => seeds[Math.min(idx++, seeds.length - 1)],
  });
  return { store, storage };
}

function advanceToCourtyard(store, { name = '林青', gender = 'male' } = {}) {
  store.dispatch({ type: 'OPEN_CREATION' });
  store.dispatch({ type: 'UPDATE_DRAFT', gender, name });
  const res = store.dispatch({ type: 'CONFIRM_CHARACTER' });
  assert.equal(res.ok, true);
  return res.state;
}

function learnAndStartSpar(store, artId = 'sword', autoSpar = true) {
  const conf = store.dispatch({ type: 'CONFIRM_ART', artId });
  assert.equal(conf.ok, true);
  const bookUid = conf.state.story.lesson.bookUid;
  const learned = store.dispatch({ type: 'LEARN_BOOK', uid: bookUid, autoSpar });
  assert.equal(learned.ok, true);
  return learned.state;
}

function finishCombatByWin(store, maxSeconds = 40) {
  store.dispatch({ type: 'TOGGLE_LOCK', locked: true });
  let elapsed = 0;
  while (elapsed < maxSeconds) {
    const st = store.getState();
    if (!st.combat?.active) break;
    const c = st.combat;
    let moveX = 0;
    let moveY = 0;
    let dashPressed = false;
    if (c.telegraphs.length > 0) {
      const tg = c.telegraphs[0];
      moveX = -Math.sin(tg.angle);
      moveY = Math.cos(tg.angle);
      if (tg.progress >= 0.55 && c.player.dashCooldown <= 0) {
        dashPressed = true;
      }
    }
    const castPressed = c.player.cooldown <= 0 && c.player.windup <= 0 && c.player.qi >= c.art.cost;
    store.dispatch({
      type: 'STEP_COMBAT',
      dt: 1 / 60,
      input: {
        moveX,
        moveY,
        aimX: c.enemy.x,
        aimY: c.enemy.y,
        castPressed,
        dashPressed,
        locked: true,
      },
    });
    elapsed += 1 / 60;
  }
  return store.getState();
}

function finishCombatByLose(store, maxSeconds = 45) {
  const c0 = store.getState().combat;
  if (c0 && !c0.started) {
    store.dispatch({ type: 'PLAYER_CAST', aimX: 50, aimY: 50 });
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

// =========================================================================
// 1. Aptitude & Stability
// =========================================================================

test('aptitude: deterministic seed, 9 roots, affinity discounts, rootless regen, and draft stability', () => {
  const a1 = generateAptitude(FIRE_ROOT_SEED);
  const a2 = generateAptitude(FIRE_ROOT_SEED);
  assert.deepEqual(a1, a2);
  assert.equal(a1.roots.length, 9);
  assert.equal(ROOT_NAMES.join(''), '金木水火土风雷冰暗');
  assert.equal(a1.abilities.length, 5);
  assert.throws(() => generateAptitude(-1), RangeError);

  const fireArt = getArtById('fire');
  const swordArt = getArtById('sword');
  const fireAffinity = getArtAffinity('fire', a1);
  assert.equal(fireAffinity.matchedRoot, '火');
  assert.equal(fireAffinity.rootDiscount, 2);
  assert.equal(fireAffinity.qiRate, 6);
  assert.equal(getEffectiveQiCost(fireArt, BASE_STATS, a1), fireArt.cost - 2);
  assert.equal(getEffectiveQiCost(fireArt, { ...BASE_STATS, discount: 4 }, a1), fireArt.cost - 6);
  assert.equal(getEffectiveQiCost(swordArt, BASE_STATS, a1), swordArt.cost);

  const rootless = generateAptitude(ROOTLESS_SEED);
  assert.equal(rootless.rootless, true);
  assert.equal(getArtAffinity('fire', rootless).qiRate, 7);

  const { store } = createTestStore([FIRE_ROOT_SEED, METAL_ROOT_SEED]);
  store.dispatch({ type: 'OPEN_CREATION' });
  const initialSeed = store.getState().draft.aptitude.seed;
  store.dispatch({ type: 'UPDATE_DRAFT', gender: 'female', name: '温雪' });
  store.dispatch({ type: 'BACK_TO_MENU' });
  store.dispatch({ type: 'OPEN_CREATION' });
  assert.equal(store.getState().draft.aptitude.seed, initialSeed);

  store.dispatch({ type: 'CONFIRM_CHARACTER' });
  assert.equal(store.getState().hero.aptitude.seed, initialSeed);
  store.dispatch({ type: 'OPEN_CREATION' });
  assert.equal(store.getState().draft.aptitude.seed, METAL_ROOT_SEED);
});

// =========================================================================
// 2. Inventory, New Gear & Chest Guards
// =========================================================================

test('inventory: UID monotonicity, atomic split/transfer, Wave 1 & Wave 2 gear loadout', () => {
  let inv = createInitialInventory();
  assert.equal(validateInventory(inv), true);
  assert.equal(computeLoadout(inv).maxHp, 80);

  const stoneRow = inv.items.find((r) => r.def === 'stone');
  const split = transferItem(inv, stoneRow.uid, 'case', 2);
  assert.equal(split.ok, true);
  inv = split.inventory;
  assert.equal(countItem(inv, 'stone', 'bag'), 3);
  assert.equal(countItem(inv, 'stone', 'case'), 2);

  const badRemove = removeItemByDef(inv, 'stone', 99, 'bag');
  assert.equal(badRemove.ok, false);
  assert.equal(badRemove.inventory, inv);

  // Wave 2 gear: dark_robe (+35 HP, +10% speed, 15% damage reduction) & lotus_seal (-3 Qi, +50% shield break)
  const addDark = addItem(inv, 'dark_robe', 1, 'bag', '测试');
  const addLotus = addItem(addDark.inventory, 'lotus_seal', 1, 'bag', '测试');
  const addCloud = addItem(addLotus.inventory, 'cloud_robe', 1, 'bag', '测试');
  let cur = addCloud.inventory;

  const eqDark = equipItem(cur, addDark.uid);
  assert.equal(eqDark.ok, true);
  assert.equal(eqDark.loadout.maxHp, 115);
  assert.equal(eqDark.loadout.damageReduction, 0.15);
  assert.ok(Math.abs(eqDark.loadout.speed - 184 * 1.1) < 1e-6);
  cur = eqDark.inventory;

  const eqLotus = equipItem(cur, addLotus.uid);
  assert.equal(eqLotus.ok, true);
  assert.equal(eqLotus.loadout.discount, 3);
  assert.equal(eqLotus.loadout.shieldBreakBonus, 0.5);
  cur = eqLotus.inventory;

  const eqCloud = equipItem(cur, addCloud.uid);
  assert.equal(eqCloud.ok, true);
  assert.equal(eqCloud.loadout.maxHp, 125);
  assert.equal(eqCloud.loadout.enablesFlight, true);
  assert.ok(Math.abs(eqCloud.loadout.speed - 184 * 1.2) < 1e-6);

  assert.equal(unequipSlot(eqCloud.inventory, 'robe').ok, false);
  assert.equal(unequipSlot(eqCloud.inventory, 'heart').ok, true);
});

// =========================================================================
// 3. Calendar Clock (3 Days x 4 Slots, Zero Softlock Overtime)
// =========================================================================

test('clock: 3-day x 4-slot progression, departureReady, and infinite zero-softlock overtime cycle', () => {
  let c = createInitialClock();
  assert.equal(validateClock(c), true);
  assert.equal(formatClockLabel(c), '初一·晨');
  assert.equal(c.departureReady, false);
  assert.equal(c.overtime, false);
  assert.equal(isNpcActiveAt(['night'], c), false);

  // Advance to 初一·夜 (+3)
  c = advanceTime(c, 3);
  assert.equal(formatClockLabel(c), '初一·夜');
  assert.equal(isNpcActiveAt(['night'], c), true);

  // Advance to 初三·暮 (+7 -> totalTurns 10)
  c = advanceTime(c, 7);
  assert.equal(formatClockLabel(c), '初三·暮');
  assert.equal(c.departureReady, true);
  assert.equal(c.overtime, false);

  // Advance past 初三·夜 (+2 -> totalTurns 12): stays day 3, overtime=true, cycles cleanly back to morning
  c = advanceTime(c, 2);
  assert.equal(c.day, 3);
  assert.equal(c.slot, 'morning');
  assert.equal(c.overtime, true);
  assert.equal(c.departureReady, true);
  assert.equal(formatClockLabel(c), '初三·晨');

  // Cycling another 3 slots reaches night again (night-market never softlocked!)
  c = advanceTime(c, 3);
  assert.equal(c.day, 3);
  assert.equal(c.slot, 'night');
  assert.equal(isNpcActiveAt(['night'], c), true);
});

// =========================================================================
// 4. Cultivation Realms, Breakthrough Trial, 3-Slot Arts & Mastery
// =========================================================================

test('cultivation: meditation, calmBonus breakthrough trial, realms 1->3, 3 art slots & mastery tiers', () => {
  let cult = createInitialCultivation();
  assert.equal(validateCultivation(cult), true);
  assert.equal(cult.realm, 1);
  assert.equal(canAttemptBreakthrough(cult), false);

  const aptRooted = generateAptitude(FIRE_ROOT_SEED);
  const aptRootless = generateAptitude(ROOTLESS_SEED);
  assert.ok(getMeditationGain('mist-cave', aptRooted).xpGain > getMeditationGain('courtyard', aptRooted).xpGain);
  assert.ok(getMeditationGain('courtyard', aptRootless).xpGain >= 30);

  // Meditate until ready for Realm 2 (100 XP)
  while (!canAttemptBreakthrough(cult)) {
    cult = applyMeditation(cult, 'herb-slope', aptRooted).cultivation;
  }
  assert.equal(canAttemptBreakthrough(cult), true);

  // Flawed attempt (<0.45 without calmBonus): retains 80% XP, -10 HP
  const xpBeforeFail = cult.xp;
  const flawed = resolveBreakthrough(cult, 0.35);
  assert.equal(flawed.ok, true);
  assert.equal(flawed.outcome, 'flawed');
  assert.equal(flawed.hpDelta, -10);
  assert.equal(flawed.cultivation.realm, 1);
  assert.equal(flawed.cultivation.xp, Math.floor(xpBeforeFail * 0.8));

  // Refill & take 清心散 (calmBonus): score 0.35 NOW succeeds as steady!
  cult = applyMeditation(flawed.cultivation, 'mist-cave', aptRooted).cultivation;
  cult = applyCalmBonus(cult);
  const steady = resolveBreakthrough(cult, 0.35);
  assert.equal(steady.ok, true);
  assert.equal(steady.outcome, 'steady');
  assert.equal(steady.cultivation.realm, 2);
  assert.equal(steady.cultivation.calmBonus, false);
  cult = steady.cultivation;

  // Realm 2 loadout bonus check (+25 HP, +20 Qi, 1.15 dmgMult, +1 qiRate)
  const inv = createInitialInventory();
  const r2Loadout = computeLoadout(inv, cult);
  assert.equal(r2Loadout.maxHp, 105);
  assert.equal(r2Loadout.maxQi, 120);
  assert.equal(r2Loadout.dmgMult, 1.15);
  assert.equal(r2Loadout.qiRateBonus, 1);

  // Push to Realm 3 via perfect breakthrough
  while (!canAttemptBreakthrough(cult)) {
    cult = applyMeditation(cult, 'mist-cave', aptRooted).cultivation;
  }
  const perfect = resolveBreakthrough(cult, 0.85);
  assert.equal(perfect.ok, true);
  assert.equal(perfect.outcome, 'perfect');
  assert.equal(perfect.cultivation.realm, 3);
  assert.equal(computeLoadout(inv, perfect.cultivation).maxHp, 135);
  assert.equal(computeLoadout(inv, perfect.cultivation).maxQi, 140);
  cult = perfect.cultivation;

  // Learn 3 arts -> auto-fills slots 0, 1, 2; swap slots cleanly
  cult = learnArt(cult, 'wood');
  cult = learnArt(cult, 'fire');
  cult = learnArt(cult, 'metal');
  assert.deepEqual(cult.equippedArts, ['wood', 'fire', 'metal']);
  cult = equipArtSlot(cult, 0, 'metal').cultivation;
  assert.deepEqual(cult.equippedArts, ['metal', 'fire', 'wood']);

  // Mastery progression: 6 uses -> level 2 (熟稔), 16 uses -> level 3 (贯通, evolved: true)
  let rec = recordArtUsage(cult, 'fire', 6);
  assert.equal(rec.leveledUp, true);
  assert.equal(rec.newLevel, 2);
  assert.equal(getMasteryInfo(rec.cultivation, 'fire').tag, '熟稔');
  rec = recordArtUsage(rec.cultivation, 'fire', 10);
  assert.equal(rec.leveledUp, true);
  assert.equal(rec.newLevel, 3);
  assert.equal(getMasteryInfo(rec.cultivation, 'fire').evolved, true);
});

// =========================================================================
// 5. Crafting (Fire-Heat Grading) & Craft-Lane / Night-Market Shops
// =========================================================================

test('crafting & shops: all 8 recipes, 上品/中品/次品 heat grading, and night-only shop gating', () => {
  let inv = createInitialInventory();
  // Grant raw crafting materials
  inv = addItem(inv, 'herb', 4, 'bag', '采集').inventory;
  inv = addItem(inv, 'bamboo_dew', 6, 'bag', '采集').inventory;
  inv = addItem(inv, 'flame_sand', 5, 'bag', '坊市').inventory;
  inv = addItem(inv, 'cold_stone', 5, 'bag', '雾潭').inventory;
  inv = addItem(inv, 'talisman_paper', 5, 'bag', '坊市').inventory;
  inv = addItem(inv, 'stone', 5, 'bag', '测试').inventory;

  assert.equal(canCraftRecipe(inv, 'craft-elixir'), true);

  // Superior heat (>=0.78) grants +1 extra pill!
  const sup = executeCraft(inv, 'craft-peiyuan', 0.88);
  assert.equal(sup.ok, true);
  assert.equal(sup.gradeTag, '上品');
  assert.equal(sup.outputQty, 2);
  assert.equal(countItem(sup.inventory, 'peiyuan_pill', 'bag'), 2);
  inv = sup.inventory;

  // Standard heat -> qty 1
  const std = executeCraft(inv, 'craft-thunder', 0.55);
  assert.equal(std.ok, true);
  assert.equal(std.gradeTag, '中品');
  assert.equal(std.outputQty, 1);
  inv = std.inventory;

  // Gear craft (unique: cannot craft second dark_robe)
  const gear = executeCraft(inv, 'craft-dark-robe', 0.9);
  assert.equal(gear.ok, true);
  assert.equal(gear.outputQty, 1);
  assert.equal(canCraftRecipe(gear.inventory, 'craft-dark-robe'), false);
  inv = gear.inventory;

  // Night market blocked at morning, open at night
  const morningClock = createInitialClock();
  const nightClock = advanceTime(morningClock, 3);
  const closedCat = getShopCatalog('night-market', { inventory: inv, clock: morningClock });
  assert.equal(closedCat.open, false);
  assert.equal(
    executeShopBuy(inv, 'night-market', 'nm-cloud-robe', { clock: morningClock }).ok,
    false,
  );

  const openCat = getShopCatalog('night-market', { inventory: inv, clock: nightClock });
  assert.equal(openCat.open, true);
  const bought = executeShopBuy(inv, 'night-market', 'nm-cloud-robe', { clock: nightClock });
  assert.equal(bought.ok, true);
  assert.equal(countItem(bought.inventory, 'cloud_robe', 'bag'), 1);
  // Duplicate unique purchase blocked
  assert.equal(
    executeShopBuy(bought.inventory, 'night-market', 'nm-cloud-robe', { clock: nightClock }).ok,
    false,
  );
});

// =========================================================================
// 6. Combat 2.0: 8 Arts, Shift Dash i-frames, 3-Slot Combos, Talismans & 7 Enemies
// =========================================================================

test('combat 2.0: all 8 arts, Shift dash i-frames, 木生火/水引金 combos, and Slot 4 talismans', () => {
  // Verify all 8 arts work cleanly in 120Hz engine
  for (const art of ARTS) {
    const s = createCombatSession({
      mode: 'spar',
      enemyId: 'master',
      artId: art.id,
      playerPos: { x: 340, y: 420 },
      enemyPos: { x: 760, y: 420 },
    });
    assert.equal(stepCombat(s, 1.5, {}).length, 0); // Master waits for first player cast
    assert.equal(requestPlayerCast(s, 760, 420).ok, true);
    let hit = null;
    for (let i = 0; i < 120; i += 1) {
      const evs = stepCombat(s, 1 / 60, {});
      hit = evs.find((e) => e.type === 'hit' && e.target === 'enemy') || hit;
      if (hit) break;
    }
    assert.ok(hit, `${art.id} should hit`);
    assert.equal(hit.damage, art.damage);
  }

  // Shift Dash i-frames phase straight through incoming projectile with 0 damage!
  const dashSess = createCombatSession({
    mode: 'spar',
    artId: 'sword',
    playerPos: { x: 340, y: 440 },
    enemyPos: { x: 640, y: 440 },
  });
  requestPlayerCast(dashSess, 340, 320); // wake Master
  let enemyShotSpawned = false;
  let dashed = false;
  for (let i = 0; i < 240; i += 1) {
    const projNear = dashSess.projectiles.some(
      (pr) => pr.owner === 'enemy' && Math.hypot(pr.x - dashSess.player.x, pr.y - dashSess.player.y) < 95,
    );
    const dashPressed = projNear && !dashed;
    if (dashPressed) dashed = true;
    const evs = stepCombat(dashSess, 1 / 60, { dashPressed, moveX: 1 });
    if (evs.some((e) => e.type === 'projectile_spawn' && e.owner === 'enemy')) {
      enemyShotSpawned = true;
    }
  }
  assert.equal(enemyShotSpawned, true);
  assert.equal(dashed, true);
  assert.equal(dashSess.player.hp, dashSess.player.maxHp);

  // 3-slot independent cooldowns + 木生火 (+50% burn) + 水引金 (+45% & instant shield shatter)
  const comboSess = createCombatSession({
    mode: 'encounter',
    enemyId: 'golem', // starts with 45 rock shield!
    artIds: ['wood', 'fire', 'water'],
    loadout: { ...BASE_STATS, maxQi: 140 },
    playerPos: { x: 340, y: 440 },
    enemyPos: { x: 620, y: 440 },
  });
  assert.equal(comboSess.enemy.shield, 45);

  // Slot 0 (wood) then Slot 1 (fire) immediately after 0.22s windup -> 木生火!
  assert.equal(requestPlayerCast(comboSess, 620, 440, 0).ok, true);
  let events = [];
  for (let i = 0; i < 45; i += 1) {
    events.push(...stepCombat(comboSess, 1 / 60, {}));
  }
  assert.equal(requestPlayerCast(comboSess, 620, 440, 1).ok, true); // independent slot 1 ready!
  for (let i = 0; i < 80; i += 1) {
    events.push(...stepCombat(comboSess, 1 / 60, {}));
  }
  assert.ok(events.some((e) => e.type === 'combo' && e.kind === 'wood_fire'));

  // Slot 2 (water) -> Slot 4 thunder_talisman -> 水引金 + instant shield break!
  comboSess.enemy.shield = 45;
  comboSess.enemy.hp = 200;
  comboSess.player.qi = 120;
  assert.equal(requestPlayerCast(comboSess, comboSess.enemy.x, comboSess.enemy.y, 2).ok, true);
  for (let i = 0; i < 50; i += 1) {
    stepCombat(comboSess, 1 / 60, {});
    if (getCombatSnapshot(comboSess).enemy.soakedTime > 0) break;
  }
  assert.ok(getCombatSnapshot(comboSess).enemy.soakedTime > 0);
  const thunder = useCombatTalisman(comboSess, 'thunder_talisman');
  assert.equal(thunder.ok, true);
  assert.ok(thunder.events.some((e) => e.type === 'combo' && e.kind === 'water_metal'));
  assert.ok(thunder.events.some((e) => e.type === 'shield_break'));
  assert.equal(comboSess.enemy.shield, 0);

  // Ward talisman adds protective shield without refreshing 护心佩
  comboSess.player.wardActive = false;
  comboSess.player.talismanCooldown = 0;
  const wardRes = useCombatTalisman(comboSess, 'ward_talisman');
  assert.equal(wardRes.ok, true);
  assert.equal(comboSess.player.talismanShield, 1);
  assert.equal(comboSess.player.wardActive, false);
});

test('combat 2.0: all 13 enemies + 2-phase tide-boss (water_charm shatter & safe-ring mechanic)', () => {
  assert.equal(Object.keys(ENEMY_PRESETS).length, 13);

  // Verify rogue, golem, serpent, master-adv all execute telegraphs cleanly
  for (const enemyId of ['master-adv', 'wolf', 'rogue', 'golem', 'serpent']) {
    const mode = enemyId === 'master-adv' ? 'spar' : 'encounter';
    const sess = createCombatSession({
      mode,
      enemyId,
      artId: 'sword',
      playerPos: { x: 300, y: 450 },
      enemyPos: { x: 860, y: 450 },
    });
    if (mode === 'spar') requestPlayerCast(sess, 300, 320);
    let sawTelegraph = false;
    for (let i = 0; i < 260; i += 1) {
      const evs = stepCombat(sess, 1 / 60, { moveY: Math.sin(i / 25) > 0 ? 1 : -1 });
      if (evs.some((e) => e.type === 'telegraph')) sawTelegraph = true;
      if (sawTelegraph) break;
    }
    assert.equal(sawTelegraph, true, `Enemy ${enemyId} must telegraph attacks`);
  }

  // Tide Boss without water_charm keeps 60 shield
  const bossNoCharm = createCombatSession({
    mode: 'encounter',
    enemyId: 'tide-boss',
    artId: 'metal',
    hasWaterCharm: false,
  });
  assert.equal(bossNoCharm.enemy.shield, 60);
  assert.equal(bossNoCharm.waterCharmTriggered, false);

  // Tide Boss WITH water_charm shatters Phase 1 shield immediately + Phase 2 safe-ring test!
  const boss = createCombatSession({
    mode: 'encounter',
    enemyId: 'tide-boss',
    artId: 'metal',
    hasWaterCharm: true,
    loadout: { ...BASE_STATS, maxHp: 180, maxQi: 140 },
    playerPos: { x: 340, y: 470 },
    enemyPos: { x: 880, y: 470 },
  });
  assert.equal(boss.enemy.shield, 0);
  assert.equal(boss.waterCharmTriggered, true);
  const firstEvents = stepCombat(boss, 1 / 60, {});
  assert.ok(firstEvents.some((e) => e.type === 'shield_break' && e.source === 'water_charm'));

  // Push boss below 55% HP -> triggers Phase 2 & spawns 'safe-ring' telegraph!
  boss.enemy.hp = 235;
  requestPlayerCast(boss, boss.enemy.x, boss.enemy.y);
  let sawPhase2 = false;
  let safeRing = null;
  for (let i = 0; i < 240; i += 1) {
    const evs = stepCombat(boss, 1 / 60, {});
    if (evs.some((e) => e.type === 'boss_phase2')) sawPhase2 = true;
    const tg = boss.telegraphs.find((t) => t.kind === 'safe-ring');
    if (tg) {
      safeRing = tg;
      break;
    }
  }
  assert.equal(sawPhase2, true);
  assert.equal(boss.enemy.phase, 2);
  assert.ok(safeRing, 'Boss Phase 2 must trigger safe-ring telegraph');

  // Stand INSIDE safe-ring center -> 0 damage when surge explodes!
  boss.player.x = safeRing.targetX;
  boss.player.y = safeRing.targetY;
  const hpBeforeSafe = boss.player.hp;
  for (let i = 0; i < 110; i += 1) {
    stepCombat(boss, 1 / 60, {});
    if (!boss.telegraphs.some((t) => t.kind === 'safe-ring')) break;
  }
  assert.equal(boss.player.hp, hpBeforeSafe);

  // Also test OUTSIDE safe-ring penalty + dark_robe 15% damage reduction + Level 3 evolved Sword twin blade
  const bossOut = createCombatSession({
    mode: 'encounter',
    enemyId: 'tide-boss',
    artIds: ['sword'],
    artMastery: { sword: { level: 3, uses: 20 } },
    hasWaterCharm: true,
    loadout: { ...BASE_STATS, maxHp: 180, maxQi: 140, damageReduction: 0.15 },
    playerPos: { x: 160, y: 580 },
    enemyPos: { x: 880, y: 440 },
  });
  // Level 3 evolved sword spawns 2 projectiles on one cast!
  requestPlayerCast(bossOut, 880, 440, 0);
  stepCombat(bossOut, 0.25, {});
  assert.equal(bossOut.projectiles.length, 2);

  // Trigger phase 2 safe-ring and stand far outside -> takes Math.round(34 * 0.85) = 29 damage
  bossOut.enemy.hp = 235;
  bossOut.projectiles.length = 0;
  bossOut.player.cooldown = 0;
  bossOut.slots[0].cooldown = 0;
  requestPlayerCast(bossOut, bossOut.enemy.x, bossOut.enemy.y, 0);
  let ring2 = null;
  for (let i = 0; i < 240; i += 1) {
    stepCombat(bossOut, 1 / 60, {});
    ring2 = bossOut.telegraphs.find((t) => t.kind === 'safe-ring');
    if (ring2) break;
  }
  assert.ok(ring2);
  bossOut.player.x = 120;
  bossOut.player.y = 630;
  const hpBeforeOutside = bossOut.player.hp;
  for (let i = 0; i < 110; i += 1) {
    stepCombat(bossOut, 1 / 60, {});
    if (!bossOut.telegraphs.some((t) => t.kind === 'safe-ring')) break;
  }
  assert.equal(bossOut.player.hp, hpBeforeOutside - Math.round(34 * 0.85));
});

test('store Wave 2 actions: CRAFT_ITEM, USE_ITEM pills, ATTEMPT_BREAKTHROUGH, PLAYER_DASH, USE_COMBAT_TALISMAN & pause shields', () => {
  const { store } = createTestStore(FIRE_ROOT_SEED);
  advanceToCourtyard(store, { name: '林青', gender: 'male' });
  learnAndStartSpar(store, 'fire');
  finishCombatByWin(store);

  // Buy crafting materials & craft thunder_talisman + peiyuan_pill via store
  const st0 = store.getState();
  // Grant materials through shop buys (herbalist & alchemist & talisman shops)
  assert.equal(store.dispatch({ type: 'BUY_SHOP_ITEM', shopId: 'talisman-shop', itemId: 'tal-paper' }).ok, true);
  assert.equal(store.dispatch({ type: 'BUY_SHOP_ITEM', shopId: 'alchemist-shop', itemId: 'alc-flame-sand' }).ok, true);
  const craftRes = store.dispatch({ type: 'CRAFT_ITEM', recipeId: 'craft-thunder', heatScore: 0.85 });
  assert.equal(craftRes.ok, true);
  assert.equal(countItem(store.getState().inventory, 'thunder_talisman', 'bag'), 2); // 上品 -> +1!
  assert.ok(store.getState().cultivation.xp > st0.cultivation.xp);

  // Buy & consume peiyuan_pill & qingxin_powder, meditate to 100 XP, breakthrough to Realm 2
  assert.equal(store.dispatch({ type: 'BUY_SHOP_ITEM', shopId: 'alchemist-shop', itemId: 'alc-peiyuan' }).ok, true);
  const pill = store.getState().inventory.items.find((r) => r.def === 'peiyuan_pill');
  assert.equal(store.dispatch({ type: 'USE_ITEM', uid: pill.uid }).ok, true);
  while (store.getState().cultivation.xp < 100) {
    store.dispatch({ type: 'MEDITATE' });
  }
  const bt = store.dispatch({ type: 'ATTEMPT_BREAKTHROUGH', focusScore: 0.85 });
  assert.equal(bt.ok, true);
  assert.equal(bt.outcome, 'perfect');
  assert.equal(store.getState().cultivation.realm, 2);
  assert.equal(store.getState().loadout.maxHp, 105);
  assert.equal(store.getState().hero.hp, 105);

  // Start advanced master spar, test PLAYER_DASH, USE_COMBAT_TALISMAN (consumes 1 from bag), & paused USE_ITEM
  assert.equal(store.dispatch({ type: 'SET_EQUIPPED_TALISMAN', def: 'thunder_talisman' }).ok, true);
  assert.equal(store.dispatch({ type: 'START_COMBAT', mode: 'spar', enemyId: 'master-adv' }).ok, true);
  const dashRes = store.dispatch({ type: 'PLAYER_DASH', dirX: 0, dirY: 1 });
  assert.equal(dashRes.ok, true);
  assert.equal(store.getState().combat.player.dashActive, true);

  const talRes = store.dispatch({ type: 'USE_COMBAT_TALISMAN' });
  assert.equal(talRes.ok, true);
  assert.equal(countItem(store.getState().inventory, 'thunder_talisman', 'bag'), 1);
  assert.equal(store.getState().combat.enemy.hp, 240 - 42);

  // Pause via Bag, spend stone to restore Qi -> never refreshes ward!
  store.dispatch({ type: 'PLAYER_CAST', aimX: 900, aimY: 420 });
  store.dispatch({ type: 'OPEN_PANEL', panel: 'bag' });
  assert.equal(store.getState().combat.paused, true);
  const stone = store.getState().inventory.items.find((r) => r.def === 'stone');
  assert.equal(store.dispatch({ type: 'USE_ITEM', uid: stone.uid }).ok, true);
  assert.equal(countItem(store.getState().inventory, 'shell', 'bag'), 1);
  store.dispatch({ type: 'CLOSE_PANEL' });
  assert.equal(store.getState().combat.paused, false);
});

// =========================================================================
// 7. Full Store Wave 2 Lifecycle + Rollback + v1->v2 Save Migration
// =========================================================================

test('store & save v2: Wave 2 actions, full-state rollback, per-character isolation, v1 migration & blocked storage', async () => {
  const storage = createMemoryStorage();
  const { store } = createTestStore([FIRE_ROOT_SEED, EXOTIC_ONLY_SEED], storage);

  advanceToCourtyard(store, { name: '林青', gender: 'male' });
  const charAId = store.getState().hero.id;
  assert.equal(store.dispatch({ type: 'MANUAL_SAVE', slotId: 'slot-early' }).ok, true);

  // Learn art, spar win, meditate, craft, buy, advance time to night
  learnAndStartSpar(store, 'fire');
  finishCombatByWin(store);
  assert.equal(store.getState().cultivation.learnedArts.includes('fire'), true);
  assert.ok(store.getState().cultivation.artMastery.fire.uses > 0);

  // Meditate advances clock + XP
  const turnsBefore = store.getState().clock.totalTurns;
  assert.equal(store.dispatch({ type: 'MEDITATE' }).ok, true);
  assert.equal(store.getState().clock.totalTurns, turnsBefore + 1);
  assert.ok(store.getState().cultivation.xp > 0);

  // Advance to night -> open night-market shop
  while (store.getState().clock.slot !== 'night') {
    store.dispatch({ type: 'ADVANCE_TIME', slots: 1 });
  }
  assert.equal(store.dispatch({ type: 'OPEN_SHOP', shopId: 'night-market' }).ok, true);
  assert.equal(store.getState().openPanel, 'shop');
  assert.equal(
    store.dispatch({ type: 'BUY_SHOP_ITEM', shopId: 'night-market', itemId: 'nm-book-water' }).ok,
    true,
  );
  // Learn 2nd art from night-market book!
  const waterBook = store.getState().inventory.items.find((r) => r.def === 'text.water');
  assert.ok(waterBook);
  assert.equal(store.dispatch({ type: 'LEARN_BOOK', uid: waterBook.uid }).ok, true);
  assert.deepEqual(store.getState().cultivation.equippedArts.slice(0, 2), ['fire', 'water']);

  // Reload 'slot-early' -> STRICT full rollback wipes clock, cultivation, 2nd art, items, records!
  const rolled = store.dispatch({ type: 'LOAD_SAVE', slotId: 'slot-early' });
  assert.equal(rolled.ok, true);
  assert.equal(rolled.state.clock.totalTurns, 0);
  assert.equal(rolled.state.cultivation.realm, 1);
  assert.equal(rolled.state.cultivation.xp, 0);
  assert.equal(rolled.state.cultivation.learnedArts.length, 0);
  assert.equal(countItem(rolled.state.inventory, 'text.water', 'bag'), 0);

  // Character B isolation
  store.dispatch({ type: 'OPEN_CREATION' });
  store.dispatch({ type: 'UPDATE_DRAFT', name: '苏棠', gender: 'female' });
  store.dispatch({ type: 'CONFIRM_CHARACTER' });
  const charBId = store.getState().hero.id;
  assert.notEqual(charAId, charBId);

  const mgr = createSaveManager(storage);
  assert.equal(mgr.loadBackup(charAId).ok, true);
  assert.equal(mgr.loadBackup(charBId).ok, true);

  // Corrupted primary JSON falls back cleanly to backup
  storage.setItem(SAVE_STORAGE_KEY, '{corrupted');
  assert.equal(mgr.loadSlot('slot-early').ok, true);

  // Legacy v1 -> v2 save migration check
  const legacyStorage = createMemoryStorage();
  const baseSnap = mgr.loadSlot('slot-early').snapshot;
  const v1Snap = {
    version: 1,
    screen: 'play',
    settings: baseSnap.settings,
    hero: baseSnap.hero,
    inventory: baseSnap.inventory,
    journal: baseSnap.journal,
    story: baseSnap.story,
  };
  legacyStorage.setItem(
    LEGACY_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      slots: {
        'v1-slot': { summary: { updatedAt: 1000 }, snapshot: v1Snap },
      },
      backups: {},
    }),
  );
  const migratedMgr = createSaveManager(legacyStorage);
  const migrated = migratedMgr.loadSlot('v1-slot');
  assert.equal(migrated.ok, true);
  assert.equal(migrated.snapshot.version, 2);
  assert.equal(validateClock(migrated.snapshot.clock), true);
  assert.equal(validateCultivation(migrated.snapshot.cultivation), true);

  // Web Lock safe fallback
  assert.equal(await withWebLock(SAVE_STORAGE_KEY, () => 99), 99);

  // Blocked storage enters temporary-play mode cleanly
  const blocked = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('SecurityError');
    },
    removeItem() {
      throw new Error('SecurityError');
    },
  };
  const { store: tempStore } = createTestStore(ROOTLESS_SEED, blocked);
  assert.equal(tempStore.getState().storageAvailable, false);
  advanceToCourtyard(tempStore, { name: '江柏', gender: 'male' });
  assert.equal(tempStore.dispatch({ type: 'MANUAL_SAVE' }).ok, false);
});

// =========================================================================
// 8. Automated UI Red-Line & Forbidden-Word Audit across ALL Core Data
// =========================================================================

test('ui red-line audit: all 16 scenes, 38+ items, 4 heart methods, 3 companions, 10 recipes, 4 shops, 12 enemies & saves obey limits', () => {
  const violations = [];

  function checkLen(path, value, max) {
    if (value === undefined || value === null) return;
    const text = String(value);
    const len = charLength(text);
    if (len > max) violations.push(`${path}: len ${len} > ${max} ("${text}")`);
    const bad = findForbiddenWords(text);
    if (bad.length > 0) violations.push(`${path}: forbidden [${bad.join(',')}] in "${text}"`);
  }

  // 16 Scenes
  assert.equal(SCENE_IDS.length, 16);
  for (const id of SCENE_IDS) {
    checkLen(`SCENE_META.${id}.name`, SCENE_META[id].name, UI_LIMITS.label);
  }
  for (const tag of TEMPER_TAGS) {
    checkLen(`TEMPER_TAG.${tag}`, tag, UI_LIMITS.tag);
  }

  // 4 Passive Heart-Methods
  assert.equal(HEART_METHODS.length, 4);
  for (const hm of HEART_METHODS) {
    checkLen(`HEART_METHOD.${hm.id}.name`, hm.name, UI_LIMITS.label);
    checkLen(`HEART_METHOD.${hm.id}.tag`, hm.tag, UI_LIMITS.tag);
    checkLen(`HEART_METHOD.${hm.id}.note`, hm.note, UI_LIMITS.detail);
  }

  // 3 Assist Companions
  assert.equal(COMPANIONS.length, 3);
  for (const comp of COMPANIONS) {
    checkLen(`COMPANION.${comp.id}.name`, comp.name, UI_LIMITS.label);
    checkLen(`COMPANION.${comp.id}.skillName`, comp.skillName, UI_LIMITS.label);
    checkLen(`COMPANION.${comp.id}.tag`, comp.tag, UI_LIMITS.tag);
    checkLen(`COMPANION.${comp.id}.note`, comp.note, UI_LIMITS.detail);
  }

  // 9 Milestone Seals & Day-Transition Interludes
  assert.equal(SEALS.length, 9);
  for (const seal of SEALS) {
    checkLen(`SEAL.${seal.id}.name`, seal.name, UI_LIMITS.label);
    checkLen(`SEAL.${seal.id}.tag`, seal.tag, UI_LIMITS.tag);
    checkLen(`SEAL.${seal.id}.note`, seal.note, UI_LIMITS.detail);
  }
  const d1Night = advanceTime(createInitialClock(), 3);
  const d2Morn = advanceTime(d1Night, 1);
  const d2Night = advanceTime(d2Morn, 3);
  const d3Morn = advanceTime(d2Night, 1);
  for (const dt of [buildDayTransition(d1Night, d2Morn, 1), buildDayTransition(d2Night, d3Morn, 2)]) {
    assert.ok(dt);
    checkLen(`DAY_TRANSITION.${dt.day}.label`, dt.label, UI_LIMITS.sublabel);
    checkLen(`DAY_TRANSITION.${dt.day}.line`, dt.line, UI_LIMITS.detail);
  }

  // Clock lighting & labels
  for (const [slot, cfg] of Object.entries(SLOT_LIGHTING)) {
    checkLen(`SLOT_LIGHTING.${slot}.tag`, cfg.tag, UI_LIMITS.tag);
  }
  let clk = createInitialClock();
  for (let i = 0; i < 16; i += 1) {
    checkLen(`clock.label(${i})`, formatClockLabel(clk), UI_LIMITS.tag);
    clk = advanceTime(clk, 1);
  }

  // Realms & Mastery
  for (const r of REALMS) {
    checkLen(`REALMS.${r.level}.name`, r.name, UI_LIMITS.label);
    checkLen(`REALMS.${r.level}.tag`, r.tag, UI_LIMITS.tag);
  }
  for (const m of MASTERY_TIERS) {
    checkLen(`MASTERY.${m.level}.tag`, m.tag, UI_LIMITS.tag);
  }

  // 8 Arts & 7 Enemies
  for (const art of ARTS) {
    checkLen(`ARTS.${art.id}.name`, art.name, UI_LIMITS.label);
    checkLen(`ARTS.${art.id}.tag`, art.tag, UI_LIMITS.tag);
    checkLen(`ARTS.${art.id}.desc`, art.desc, UI_LIMITS.detail);
  }
  for (const [id, enemy] of Object.entries(ENEMY_PRESETS)) {
    checkLen(`ENEMY.${id}.name`, enemy.name, UI_LIMITS.label);
  }

  // All Item Definitions
  for (const [def, item] of Object.entries(ITEM_DEFS)) {
    checkLen(`ITEM.${def}.name`, item.name, UI_LIMITS.label);
    checkLen(`ITEM.${def}.tag`, item.tag, UI_LIMITS.tag);
    checkLen(`ITEM.${def}.note`, item.note, UI_LIMITS.detail);
  }

  // All 8 Recipes
  for (const r of RECIPES) {
    checkLen(`RECIPE.${r.id}.label`, r.label, UI_LIMITS.label);
    checkLen(`RECIPE.${r.id}.tag`, r.tag, UI_LIMITS.tag);
    checkLen(`RECIPE.${r.id}.note`, r.note, UI_LIMITS.detail);
  }

  // All 4 Shops
  const inv = createInitialInventory();
  for (const shopId of Object.keys(SHOPS)) {
    for (const slot of ['morning', 'night']) {
      const cat = getShopCatalog(shopId, {
        inventory: inv,
        clock: slot === 'night' ? advanceTime(createInitialClock(), 3) : createInitialClock(),
      });
      checkLen(`SHOP.${shopId}.name`, cat.name, UI_LIMITS.label);
      checkLen(`SHOP.${shopId}.tag`, cat.tag, UI_LIMITS.tag);
      if (cat.closedReason) checkLen(`SHOP.${shopId}.closed`, cat.closedReason, UI_LIMITS.detail);
      for (const it of cat.items) {
        checkLen(`SHOP.${shopId}.${it.itemId}.name`, it.name, UI_LIMITS.label);
        checkLen(`SHOP.${shopId}.${it.itemId}.tag`, it.tag, UI_LIMITS.tag);
        checkLen(`SHOP.${shopId}.${it.itemId}.note`, it.note, UI_LIMITS.detail);
        if (it.disabledReason) {
          checkLen(`SHOP.${shopId}.${it.itemId}.disabled`, it.disabledReason, UI_LIMITS.detail);
        }
      }
    }
  }

  // Aptitude seeds
  for (const seed of [ROOTLESS_SEED, FIRE_ROOT_SEED, METAL_ROOT_SEED, EXOTIC_ONLY_SEED]) {
    const apt = generateAptitude(seed);
    checkLen(`apt(${seed}).summary`, apt.summary, UI_LIMITS.detail);
    for (const [tab, entries] of Object.entries(getAptitudeSections(apt))) {
      for (const e of entries) {
        checkLen(`apt(${seed}).${tab}.${e.name}.name`, e.name, UI_LIMITS.label);
        checkLen(`apt(${seed}).${tab}.${e.name}.tag`, e.tag, UI_LIMITS.tag);
        checkLen(`apt(${seed}).${tab}.${e.name}.note`, e.note, UI_LIMITS.detail);
      }
    }
    for (const art of ARTS) {
      checkLen(`affinity(${seed},${art.id})`, getArtAffinity(art.id, apt).tip, UI_LIMITS.detail);
    }
    for (const sceneId of SCENE_IDS) {
      checkLen(`meditate(${sceneId})`, getMeditationGain(sceneId, apt).detail, UI_LIMITS.detail);
    }
  }

  // Save summary v2 fields
  const { store } = createTestStore(FIRE_ROOT_SEED);
  advanceToCourtyard(store, { name: '林青', gender: 'male' });
  for (const slot of store.listSaves()) {
    checkLen('save.name', slot.name, UI_LIMITS.label);
    checkLen('save.sceneName', slot.sceneName, UI_LIMITS.label);
    checkLen('save.artName', slot.artName, UI_LIMITS.label);
    checkLen('save.clockLabel', slot.clockLabel, UI_LIMITS.tag);
    checkLen('save.realmName', slot.realmName, UI_LIMITS.label);
    checkLen('save.label', slot.label, UI_LIMITS.label);
  }

  assert.deepEqual(violations, [], `UI red-line violations:\n${violations.join('\n')}`);
});

// =========================================================================
// 9. Wave 3: Perfect Dodge, 4 Debuffs & 4 Combos, Rival & Master-Peak AI
// =========================================================================

test('combat 3.0: Perfect Dodge (+15 Qi, -0.8s CDs) & all 4 elemental combos/debuffs', () => {
  // 1. Perfect Dodge through active telegraph (progress >= 0.45)
  const pdSess = createCombatSession({
    mode: 'spar',
    artIds: ['sword', 'fire', 'water'],
    loadout: { ...BASE_STATS, maxQi: 120 },
    playerPos: { x: 340, y: 440 },
    enemyPos: { x: 760, y: 440 },
  });
  // Put slots 0 & 1 on cooldown and spend Qi
  pdSess.slots[0].cooldown = 1.8;
  pdSess.slots[1].cooldown = 2.5;
  pdSess.player.qi = 50;
  pdSess.started = true;
  pdSess.enemy.nextActionAt = 0;

  // Step until Master's line telegraph reaches progress >= 0.50 right on player
  let tgReady = false;
  for (let i = 0; i < 60; i += 1) {
    stepCombat(pdSess, 1 / 60, {});
    if (pdSess.telegraphs.some((t) => t.progress >= 0.5)) {
      tgReady = true;
      break;
    }
  }
  assert.equal(tgReady, true);
  const qiBefore = pdSess.player.qi;
  const cd0Before = pdSess.slots[0].cooldown;
  const cd1Before = pdSess.slots[1].cooldown;

  const dashRes = requestPlayerDash(pdSess, 0, 1);
  assert.equal(dashRes.ok, true);
  const pdEvt = dashRes.events.find((e) => e.type === 'perfect_dodge');
  assert.ok(pdEvt, 'Expected perfect_dodge event');
  assert.equal(pdEvt.qiGain, 15);
  assert.equal(pdEvt.cdRefund, 0.8);
  assert.ok(pdSess.player.qi >= qiBefore + 14.9);
  assert.ok(pdSess.slots[0].cooldown <= cd0Before - 0.79);
  assert.ok(pdSess.slots[1].cooldown <= cd1Before - 0.79);
  assert.ok(getCombatSnapshot(pdSess).player.perfectDodgeFlash > 0);

  // 2. 厚土承锋 (earth -> sundered -> sword +35%) & 水火激荡 (fire -> scorched -> water +25% + knockback + stagger)
  const cSess = createCombatSession({
    mode: 'encounter',
    enemyId: 'golem',
    artIds: ['earth', 'sword', 'water'],
    loadout: { ...BASE_STATS, maxQi: 140 },
    playerPos: { x: 340, y: 440 },
    enemyPos: { x: 600, y: 440 },
  });
  cSess.enemy.shield = 0; // focus on debuffs & combos

  // Earth hit applies sundered (裂甲)
  assert.equal(requestPlayerCast(cSess, 600, 440, 0).ok, true);
  for (let i = 0; i < 50; i += 1) {
    stepCombat(cSess, 1 / 60, {});
    if (getCombatSnapshot(cSess).enemy.debuffs.some((d) => d.id === 'sundered')) break;
  }
  const snapAfterEarth = getCombatSnapshot(cSess);
  assert.ok(snapAfterEarth.enemy.debuffs.some((d) => d.id === 'sundered' && d.label === '裂甲'));

  // Sword hit on sundered triggers 厚土承锋 (earth-blade)!
  assert.equal(requestPlayerCast(cSess, cSess.enemy.x, cSess.enemy.y, 1).ok, true);
  let bladeEvents = [];
  for (let i = 0; i < 50; i += 1) {
    bladeEvents.push(...stepCombat(cSess, 1 / 60, {}));
  }
  assert.ok(
    bladeEvents.some((e) => e.type === 'combo' && e.comboType === 'earth-blade' && e.label === '厚土承锋'),
  );

  // Water hit applies soaked (浸润); then fire hit triggers 水火激荡 (water-fire) + knockback + stagger!
  const wfSess = createCombatSession({
    mode: 'encounter',
    enemyId: 'serpent',
    artIds: ['water', 'fire'],
    loadout: { ...BASE_STATS, maxQi: 140 },
    playerPos: { x: 340, y: 440 },
    enemyPos: { x: 600, y: 440 },
  });
  assert.equal(requestPlayerCast(wfSess, 600, 440, 0).ok, true);
  for (let i = 0; i < 50; i += 1) {
    stepCombat(wfSess, 1 / 60, {});
    if (getCombatSnapshot(wfSess).enemy.debuffs.some((d) => d.id === 'soaked')) break;
  }
  const enemyXBefore = wfSess.enemy.x;
  assert.equal(requestPlayerCast(wfSess, wfSess.enemy.x, wfSess.enemy.y, 1).ok, true);
  let wfEvents = [];
  for (let i = 0; i < 80; i += 1) {
    wfEvents.push(...stepCombat(wfSess, 1 / 60, {}));
    if (wfEvents.some((e) => e.type === 'combo' && e.comboType === 'water-fire')) break;
  }
  assert.ok(wfEvents.some((e) => e.type === 'combo' && e.comboType === 'water-fire' && e.label === '水火激荡'));
  assert.ok(wfSess.enemy.x > enemyXBefore + 20, 'Water-fire combo should knock enemy back');
  assert.ok(wfSess.enemy.staggerTime > 0.5);
});

test('combat 3.0: Rival (陆沉舟 counterStance & break) and Master-Peak (triple sword array & shield)', () => {
  // 1. Rival: active on start, counterStance deflects sword & ripostes, but shatters on metal/earth/thunder!
  const rival = createCombatSession({
    mode: 'spar',
    enemyId: 'rival',
    artIds: ['sword', 'metal'],
    loadout: { ...BASE_STATS, maxHp: 140, maxQi: 140 },
    playerPos: { x: 340, y: 450 },
    enemyPos: { x: 620, y: 450 },
  });
  assert.equal(rival.started, true);
  assert.equal(rival.enemy.maxHp, 290);

  // Force counterStance active and test ordinary sword -> triggers riposte
  rival.enemy.counterStanceTime = 1.4;
  rival.enemy.state = 'counter';
  assert.equal(getCombatSnapshot(rival).enemy.counterStance, true);
  requestPlayerCast(rival, rival.enemy.x, rival.enemy.y, 0);
  let riposteSeen = false;
  for (let i = 0; i < 50; i += 1) {
    const evs = stepCombat(rival, 1 / 60, {});
    if (evs.some((e) => e.type === 'projectile_spawn' && e.artId === 'rival_riposte')) {
      riposteSeen = true;
      break;
    }
  }
  assert.equal(riposteSeen, true);

  // Re-arm counterStance and hit with metal -> shatters stance + applies sundered + staggers!
  rival.enemy.counterStanceTime = 1.4;
  rival.enemy.state = 'counter';
  requestPlayerCast(rival, rival.enemy.x, rival.enemy.y, 1);
  let breakSeen = false;
  for (let i = 0; i < 50; i += 1) {
    const evs = stepCombat(rival, 1 / 60, {});
    if (evs.some((e) => e.type === 'shield_break' && e.source === 'counter_break')) {
      breakSeen = true;
      break;
    }
  }
  assert.equal(breakSeen, true);
  assert.equal(getCombatSnapshot(rival).enemy.counterStance, false);
  assert.ok(getCombatSnapshot(rival).enemy.debuffs.some((d) => d.id === 'sundered'));

  // 2. Master-Peak (340 HP, 60 shield, triple staggered sword lines on first retaliation)
  const peak = createCombatSession({
    mode: 'spar',
    enemyId: 'master-peak',
    artIds: ['metal'],
    playerPos: { x: 340, y: 440 },
    enemyPos: { x: 920, y: 420 },
  });
  assert.equal(peak.started, false);
  assert.equal(peak.enemy.maxHp, 340);
  assert.equal(peak.enemy.shield, 60);
  requestPlayerCast(peak, 340, 320, 0); // start trial
  let tripleLines = false;
  for (let i = 0; i < 120; i += 1) {
    stepCombat(peak, 1 / 60, {});
    if (peak.telegraphs.filter((t) => t.kind === 'line').length >= 3) {
      tripleLines = true;
      break;
    }
  }
  assert.equal(tripleLines, true, 'Master-Peak must open with 3 staggered line telegraphs');
});

// =========================================================================
// 10. Wave 3: Meditation Diminishing Returns, 玄灵露 & Forge Tempering (+1/+2)
// =========================================================================

test('wave 3 progression: meditation soft diminishing returns, xuanling_dew, and Forge Tempering (+1/+2)', () => {
  const apt = generateAptitude(FIRE_ROOT_SEED);
  let cult = createInitialCultivation();
  let clk = createInitialClock();

  // Town meditation on Day 1: 100% -> 65% -> 40% (min >= 12 XP, zero softlock)
  const m1 = applyMeditation(cult, 'courtyard', apt, clk);
  assert.equal(m1.efficiencyPct, 100);
  cult = m1.cultivation;
  clk = advanceTime(clk, 1);

  const m2 = applyMeditation(cult, 'courtyard', apt, clk);
  assert.equal(m2.efficiencyPct, 65);
  assert.ok(m2.xpGain < m1.xpGain);
  cult = m2.cultivation;
  clk = advanceTime(clk, 1);

  const m3 = applyMeditation(cult, 'courtyard', apt, clk);
  assert.equal(m3.efficiencyPct, 40);
  assert.ok(m3.xpGain >= 12);
  cult = m3.cultivation;

  // Wild spirit node (cliff-pavilion) stays high (85% even after town repeats!)
  const wildGain = getMeditationGain('cliff-pavilion', apt, cult, clk);
  assert.equal(wildGain.efficiencyPct, 85);
  assert.ok(wildGain.xpGain > m3.xpGain);

  // Crossing to Day 2 resets town efficiency cleanly back to 100%
  const day2Clock = advanceTime(createInitialClock(), 4);
  assert.equal(day2Clock.day, 2);
  assert.equal(getMeditationGain('courtyard', apt, cult, day2Clock).efficiencyPct, 100);

  // Forge Tempering (+0 -> +1 淬灵 -> +2 精炼) via store TEMPER_GEAR & craft-xuanling!
  const { store } = createTestStore(FIRE_ROOT_SEED);
  advanceToCourtyard(store, { name: '林青', gender: 'male' });

  // Stock materials directly on a standalone inventory test first + via shop buys in store
  let inv = createInitialInventory();
  inv = addItem(inv, 'stone', 12, 'bag', '测试').inventory;
  inv = addItem(inv, 'cold_stone', 6, 'bag', '测试').inventory;
  inv = addItem(inv, 'flame_sand', 6, 'bag', '测试').inventory;
  inv = addItem(inv, 'herb', 2, 'bag', '测试').inventory;
  inv = addItem(inv, 'bamboo_dew', 4, 'bag', '测试').inventory;

  // Craft 玄灵露
  const xl = executeCraft(inv, 'craft-xuanling', 0.85);
  assert.equal(xl.ok, true);
  assert.equal(xl.outputDef, 'xuanling_dew');
  assert.equal(xl.outputQty, 2);
  inv = xl.inventory;

  // Temper worn bamboo robe: +0 -> +1 (+15 HP, +5% speed) -> +2 (+32 HP, +10% speed) -> max blocked
  const robeUid = inv.items.find((r) => r.def === 'bamboo').uid;
  const spec0 = getTemperSpec(inv.items.find((r) => r.uid === robeUid), inv);
  assert.equal(spec0.canTemper, true);
  assert.equal(spec0.nextTag, '淬灵+1');

  const t1 = executeTemper(inv, robeUid);
  assert.equal(t1.ok, true);
  assert.equal(t1.newLevel, 1);
  assert.equal(t1.loadout.robeTemper, 1);
  assert.equal(t1.loadout.maxHp, 95);
  assert.ok(Math.abs(t1.loadout.speed - 184 * 1.05) < 1e-6);
  inv = t1.inventory;

  const t2 = executeTemper(inv, robeUid);
  assert.equal(t2.ok, true);
  assert.equal(t2.newLevel, 2);
  assert.equal(t2.loadout.robeTemper, 2);
  assert.equal(t2.loadout.maxHp, 112);
  assert.ok(Math.abs(t2.loadout.speed - 184 * 1.1) < 1e-6);
  inv = t2.inventory;

  assert.equal(executeTemper(inv, robeUid).ok, false);

  // Temper equipped 护心佩 (+0 -> +1 -> +2): +24 HP, -2 Qi discount, +6% dmgMult
  const charmUid = inv.items.find((r) => r.def === 'charm').uid;
  inv = equipItem(inv, charmUid).inventory;
  const hc1 = executeTemper(inv, charmUid);
  assert.equal(hc1.ok, true);
  assert.equal(hc1.loadout.maxHp, 124); // 112 + 12
  assert.equal(hc1.loadout.discount, 1);
  inv = hc1.inventory;

  const hc2 = executeTemper(inv, charmUid);
  assert.equal(hc2.ok, true);
  assert.equal(hc2.loadout.maxHp, 136); // 112 + 24
  assert.equal(hc2.loadout.discount, 2);
  assert.equal(hc2.loadout.dmgMult, 1.06);
  assert.equal(hc2.loadout.heartTemper, 2);
});

// =========================================================================
// 11. Wave 4: Passive Heart-Methods, 3-Wave Gauntlet, Secret Guardian,
//     Challenge Mode & Telemetry Rollback/Migration
// =========================================================================

test('wave 4 heart-methods: unlock/equip, computeLoadout bonuses & combat mechanics', () => {
  assert.equal(HEART_METHODS.length, 4);
  assert.equal(getHeartMethodById('heart-calm')?.name, '清心吐纳诀');

  const inv = createInitialInventory();
  let cult = createInitialCultivation();
  assert.deepEqual(cult.unlockedHeartMethods, []);
  assert.equal(cult.equippedHeartMethod, null);

  // Equipping a locked heart-method fails
  assert.equal(equipHeartMethod(cult, 'heart-calm').ok, false);

  // Unlocking does NOT auto-equip
  cult = unlockHeartMethod(cult, 'heart-calm');
  assert.deepEqual(cult.unlockedHeartMethods, ['heart-calm']);
  assert.equal(cult.equippedHeartMethod, null);
  assert.equal(validateCultivation(cult), true);

  // 1. heart-calm: 1.25x qiRate + +10 Perfect Dodge Qi bonus (25 total)
  const eqCalm = equipHeartMethod(cult, 'heart-calm');
  assert.equal(eqCalm.ok, true);
  const calmLoadout = computeLoadout(inv, eqCalm.cultivation);
  assert.equal(calmLoadout.heartMethod, 'heart-calm');
  assert.equal(calmLoadout.qiRateMult, 1.25);
  assert.equal(calmLoadout.perfectDodgeQiBonus, 10);

  const calmSess = createCombatSession({
    mode: 'spar',
    artIds: ['sword'],
    loadout: calmLoadout,
    playerPos: { x: 340, y: 440 },
    enemyPos: { x: 760, y: 440 },
  });
  assert.equal(calmSess.player.qiRate, 6 * 1.25);
  calmSess.player.qi = 30;
  calmSess.started = true;
  calmSess.enemy.nextActionAt = 0;
  for (let i = 0; i < 60; i += 1) {
    stepCombat(calmSess, 1 / 60, {});
    if (calmSess.telegraphs.some((t) => t.progress >= 0.5)) break;
  }
  const pdCalm = requestPlayerDash(calmSess, 0, 1);
  const pdEvt = pdCalm.events.find((e) => e.type === 'perfect_dodge');
  assert.ok(pdEvt, 'Expected perfect_dodge under heart-calm');
  assert.equal(pdEvt.qiGain, 25);

  // 2. heart-blade: +0.20 dmgMult & +0.20 comboMultBonus
  cult = unlockHeartMethod(eqCalm.cultivation, 'heart-blade');
  const eqBlade = equipHeartMethod(cult, 'heart-blade');
  const bladeLoadout = computeLoadout(inv, eqBlade.cultivation);
  assert.equal(bladeLoadout.dmgMult, 1.2);
  assert.equal(bladeLoadout.comboMultBonus, 0.2);

  // Compare wood->fire combo hit damage with vs without heart-blade
  const measureCombo = (loadout) => {
    const s = createCombatSession({
      mode: 'encounter',
      enemyId: 'golem',
      artIds: ['wood', 'fire'],
      loadout: { ...loadout, maxQi: 140 },
      playerPos: { x: 340, y: 440 },
      enemyPos: { x: 600, y: 440 },
    });
    s.enemy.shield = 0;
    requestPlayerCast(s, 600, 440, 0);
    for (let i = 0; i < 45; i += 1) stepCombat(s, 1 / 60, {});
    const hpBefore = s.enemy.hp;
    requestPlayerCast(s, s.enemy.x, s.enemy.y, 1);
    for (let i = 0; i < 80; i += 1) {
      const evs = stepCombat(s, 1 / 60, {});
      if (evs.some((e) => e.type === 'combo')) break;
    }
    return hpBefore - s.enemy.hp;
  };
  assert.ok(measureCombo(bladeLoadout) > measureCombo(BASE_STATS) + 12);

  // 3. heart-bastion: +30 maxHp, +15% DR, +2.0s earth shield duration (6.0s total)
  cult = unlockHeartMethod(eqBlade.cultivation, 'heart-bastion');
  const eqBastion = equipHeartMethod(cult, 'heart-bastion');
  const bastionLoadout = computeLoadout(inv, eqBastion.cultivation);
  assert.equal(bastionLoadout.maxHp, 110);
  assert.equal(bastionLoadout.damageReduction, 0.15);
  assert.equal(bastionLoadout.shieldDurationBonus, 2.0);

  const baseEarthSess = createCombatSession({
    mode: 'spar',
    artIds: ['earth'],
    loadout: BASE_STATS,
    playerPos: { x: 340, y: 440 },
    enemyPos: { x: 760, y: 440 },
  });
  requestPlayerCast(baseEarthSess, 760, 440, 0);
  stepCombat(baseEarthSess, 0.25, {});

  const bastionSess = createCombatSession({
    mode: 'spar',
    artIds: ['earth'],
    loadout: bastionLoadout,
    playerPos: { x: 340, y: 440 },
    enemyPos: { x: 760, y: 440 },
  });
  requestPlayerCast(bastionSess, 760, 440, 0);
  stepCombat(bastionSess, 0.25, {});
  assert.ok(
    bastionSess.player.earthShield >= baseEarthSess.player.earthShield + 1.9,
    'heart-bastion should extend earthShield by +2.0s (3.0s -> 5.0s)',
  );

  // Unequip cleanly returns to base loadout
  const uneq = equipHeartMethod(eqBastion.cultivation, null);
  assert.equal(uneq.ok, true);
  assert.equal(uneq.cultivation.equippedHeartMethod, null);
  assert.equal(computeLoadout(inv, uneq.cultivation).maxHp, 80);
});

test('wave 4 gauntlet: 3-wave survival (wolf -> rogue -> golem), twin-blade safe clear & non-lethal store flow', () => {
  assert.deepEqual(GAUNTLET_WAVES, ['wolf', 'rogue', 'golem']);

  // Direct combat session test with Level 3 evolved sword (2 projectiles per cast!) to guard multi-projectile wave clear
  const gSess = createCombatSession({
    mode: 'gauntlet',
    enemyId: 'wolf',
    artIds: ['sword'],
    artMastery: { sword: { level: 3, uses: 20 } },
    loadout: { ...BASE_STATS, maxHp: 140, maxQi: 140 },
    playerPos: { x: 320, y: 480 },
    enemyPos: { x: 700, y: 480 },
  });
  assert.equal(gSess.mode, 'gauntlet');
  assert.equal(gSess.waveIndex, 1);
  assert.equal(gSess.totalWaves, 3);
  assert.equal(gSess.enemyId, 'wolf');
  assert.equal(getCombatSnapshot(gSess).waveIndex, 1);
  assert.equal(getCombatSnapshot(gSess).totalWaves, 3);

  // Damage player slightly, drop wolf HP so twin sword finishes wave 1 cleanly without crashing
  gSess.player.hp = 90;
  gSess.player.qi = 70;
  gSess.enemy.hp = 10;
  requestPlayerCast(gSess, gSess.enemy.x, gSess.enemy.y, 0);
  let wave1Clear = null;
  for (let i = 0; i < 60; i += 1) {
    const evs = stepCombat(gSess, 1 / 60, {});
    wave1Clear = evs.find((e) => e.type === 'wave_clear') || wave1Clear;
    if (wave1Clear) break;
  }
  assert.ok(wave1Clear, 'Wave 1 clear must emit wave_clear');
  assert.equal(wave1Clear.clearedWave, 1);
  assert.equal(wave1Clear.nextWave, 2);
  assert.equal(wave1Clear.nextEnemyId, 'rogue');
  assert.equal(gSess.result, null);
  assert.equal(gSess.active, true);
  assert.equal(gSess.waveIndex, 2);
  assert.equal(gSess.enemyId, 'rogue');
  assert.ok(gSess.waveTransition > 1.2);
  assert.equal(gSess.player.hp, 120); // 90 + 30
  assert.ok(gSess.player.qi >= 80); // 70 - 24 sword cast + 35 wave heal + regen

  // Wait out waveTransition (1.4s), then finish wave 2 -> advances to wave 3 (golem)
  for (let i = 0; i < 95; i += 1) {
    stepCombat(gSess, 1 / 60, {});
  }
  assert.equal(gSess.waveTransition, 0);
  gSess.enemy.hp = 10;
  gSess.slots[0].cooldown = 0;
  gSess.player.cooldown = 0;
  requestPlayerCast(gSess, gSess.enemy.x, gSess.enemy.y, 0);
  let wave2Clear = null;
  for (let i = 0; i < 60; i += 1) {
    const evs = stepCombat(gSess, 1 / 60, {});
    wave2Clear = evs.find((e) => e.type === 'wave_clear') || wave2Clear;
    if (wave2Clear) break;
  }
  assert.ok(wave2Clear);
  assert.equal(wave2Clear.clearedWave, 2);
  assert.equal(wave2Clear.nextWave, 3);
  assert.equal(wave2Clear.nextEnemyId, 'golem');
  assert.equal(gSess.waveIndex, 3);
  assert.equal(gSess.enemyId, 'golem');
  assert.equal(gSess.enemy.shield, 45);

  // Wait out waveTransition, finish wave 3 -> combat ends with win!
  for (let i = 0; i < 95; i += 1) stepCombat(gSess, 1 / 60, {});
  gSess.enemy.shield = 0;
  gSess.enemy.hp = 10;
  gSess.slots[0].cooldown = 0;
  gSess.player.cooldown = 0;
  requestPlayerCast(gSess, gSess.enemy.x, gSess.enemy.y, 0);
  for (let i = 0; i < 60; i += 1) {
    stepCombat(gSess, 1 / 60, {});
    if (gSess.result) break;
  }
  assert.equal(gSess.result, 'win');
  assert.equal(gSess.active, false);

  // Full store integration: win 3-wave gauntlet -> stats.maxGauntletWave === 3, enemiesDefeated >= 3, gauntlet_medal
  const { store } = createTestStore(FIRE_ROOT_SEED);
  advanceToCourtyard(store, { name: '林青', gender: 'male' });
  learnAndStartSpar(store, 'sword', false);
  // Boost to Realm 3 via meditation + breakthroughs so player cleanly solos all 3 waves
  while (store.getState().cultivation.realm < 3) {
    while (store.getState().cultivation.xp < (store.getState().cultivation.realm === 1 ? 100 : 220)) {
      store.dispatch({ type: 'MEDITATE', sceneId: 'hidden-grotto' });
    }
    store.dispatch({ type: 'ATTEMPT_BREAKTHROUGH', focusScore: 0.9 });
  }
  assert.equal(store.dispatch({ type: 'START_COMBAT', mode: 'gauntlet', enemyId: 'wolf' }).ok, true);
  assert.equal(store.getState().combat.mode, 'gauntlet');
  assert.equal(store.getState().combat.waveIndex, 1);

  const afterGauntlet = finishCombatByWin(store, 90);
  assert.equal(afterGauntlet.combat.result, 'win');
  assert.equal(afterGauntlet.stats.maxGauntletWave, 3);
  assert.equal(afterGauntlet.stats.enemiesDefeated, 3);
  assert.equal(countItem(afterGauntlet.inventory, 'gauntlet_medal', 'bag'), 1);
  assert.equal(afterGauntlet.hero.hp, afterGauntlet.loadout.maxHp);
});

test('wave 4 secret-guardian, Challenge Mode (问道险途), telemetry stats & save v4 rollback/migration', () => {
  // 1. secret-guardian Normal (380 HP, 80 frost shield) vs Challenge (494 HP, faster telegraphs, +15% enemy dmg)
  const gNorm = createCombatSession({
    mode: 'encounter',
    enemyId: 'secret-guardian',
    difficulty: 'normal',
    artIds: ['metal'],
    loadout: { ...BASE_STATS, maxHp: 180, maxQi: 140 },
    playerPos: { x: 320, y: 480 },
    enemyPos: { x: 640, y: 480 },
  });
  const gChal = createCombatSession({
    mode: 'encounter',
    enemyId: 'secret-guardian',
    difficulty: 'challenge',
    artIds: ['metal'],
    loadout: { ...BASE_STATS, maxHp: 180, maxQi: 140 },
    playerPos: { x: 320, y: 480 },
    enemyPos: { x: 640, y: 480 },
  });
  assert.equal(gNorm.enemy.maxHp, 380);
  assert.equal(gNorm.enemy.shield, 80);
  assert.equal(gChal.enemy.maxHp, Math.round(380 * 1.3));
  assert.equal(gChal.difficulty, 'challenge');

  // Step both until first telegraph spawns -> challenge telegraph duration is 0.85x of normal!
  let normTg = null;
  let chalTg = null;
  for (let i = 0; i < 180; i += 1) {
    stepCombat(gNorm, 1 / 60, {});
    stepCombat(gChal, 1 / 60, {});
    if (!normTg && gNorm.telegraphs.length > 0) normTg = gNorm.telegraphs[0];
    if (!chalTg && gChal.telegraphs.length > 0) chalTg = gChal.telegraphs[0];
    if (normTg && chalTg) break;
  }
  assert.ok(normTg && chalTg, 'secret-guardian must telegraph attacks');
  assert.ok(chalTg.duration < normTg.duration * 0.9, 'Challenge telegraphs must be faster (0.85x)');

  // Enrage below 50% HP restores +30 frost shield once
  gNorm.enemy.shield = 0;
  gNorm.enemy.hp = 195;
  requestPlayerCast(gNorm, gNorm.enemy.x, gNorm.enemy.y, 0);
  for (let i = 0; i < 60; i += 1) {
    stepCombat(gNorm, 1 / 60, {});
    if (gNorm.enemy.enraged) break;
  }
  assert.equal(gNorm.enemy.enraged, true);
  assert.equal(gNorm.enemy.shield, 30);

  // 2. Store: SET_SETTINGS / UPDATE_SETTINGS difficulty toggle, stats tracking, EQUIP_HEART_METHOD, save & rollback
  const storage = createMemoryStorage();
  const { store } = createTestStore(FIRE_ROOT_SEED, storage);
  advanceToCourtyard(store, { name: '林青', gender: 'male' });
  assert.deepEqual(store.getState().stats, createInitialStats());
  assert.equal(store.getState().settings.difficulty, 'normal');
  assert.equal(store.dispatch({ type: 'MANUAL_SAVE', slotId: 'slot-clean' }).ok, true);

  // Toggle Challenge Mode via SET_SETTINGS alias
  assert.equal(store.dispatch({ type: 'SET_SETTINGS', difficulty: 'challenge' }).ok, true);
  assert.equal(store.getState().settings.difficulty, 'challenge');

  // Learn art and win spar in Challenge Mode -> challengeVictories === 1, XP === Math.round(25 * 1.25) = 31 (NOT double-multiplied!)
  // Also unlock heart-calm via academy-hall librarian & verify store EQUIP_HEART_METHOD action
  learnAndStartSpar(store, 'sword');
  assert.equal(store.getState().combat.difficulty, 'challenge');
  const afterChallengeWin = finishCombatByWin(store);
  assert.equal(afterChallengeWin.combat.result, 'win');
  assert.equal(afterChallengeWin.stats.enemiesDefeated, 1);
  assert.equal(afterChallengeWin.stats.challengeVictories, 1);
  assert.equal(afterChallengeWin.cultivation.xp, Math.round(25 * 1.25));

  // Verify EQUIP_HEART_METHOD rejects locked heart-method, then succeeds once unlocked via librarian
  assert.equal(store.dispatch({ type: 'EQUIP_HEART_METHOD', heartMethodId: 'heart-calm' }).ok, false);
  const meetLib = store.dispatch({
    type: 'CHOOSE_OPTION',
    hotspotId: 'librarian',
    choiceId: 'accept-scroll-quest',
  });
  assert.equal(meetLib.ok, true);
  assert.equal(meetLib.state.cultivation.unlockedHeartMethods.includes('heart-calm'), true);
  const eqHm = store.dispatch({ type: 'EQUIP_HEART_METHOD', heartMethodId: 'heart-calm' });
  assert.equal(eqHm.ok, true);
  assert.equal(eqHm.state.cultivation.equippedHeartMethod, 'heart-calm');
  assert.equal(eqHm.state.loadout.heartMethod, 'heart-calm');
  assert.equal(eqHm.state.loadout.qiRateMult, 1.25);

  // Verify combo telemetry & perfect dodge telemetry accumulate in store state.stats
  assert.equal(store.dispatch({ type: 'SET_SETTINGS', difficulty: 'normal' }).ok, true);
  assert.equal(store.dispatch({ type: 'SET_SETTINGS', difficulty: 'challenge' }).ok, true);
  const epi = buildEpilogue(store.getState());
  assert.equal(epi.combatStats.enemiesDefeated, 1);
  assert.equal(epi.combatStats.challengeVictories, 1);
  assert.equal(epi.combatStats.difficulty, 'challenge');

  // Save Wave 4 progress, then reload slot-clean -> strict full rollback resets stats, difficulty & heart methods!
  assert.equal(store.dispatch({ type: 'MANUAL_SAVE', slotId: 'slot-w4' }).ok, true);
  const rolledBack = store.dispatch({ type: 'LOAD_SAVE', slotId: 'slot-clean' });
  assert.equal(rolledBack.ok, true);
  assert.equal(rolledBack.state.settings.difficulty, 'normal');
  assert.deepEqual(rolledBack.state.stats, createInitialStats());
  assert.deepEqual(rolledBack.state.cultivation.unlockedHeartMethods, []);
  assert.equal(rolledBack.state.cultivation.equippedHeartMethod, null);

  // Reload slot-w4 -> restores stats, difficulty & heart method cleanly
  const restored = store.dispatch({ type: 'LOAD_SAVE', slotId: 'slot-w4' });
  assert.equal(restored.ok, true);
  assert.equal(restored.state.settings.difficulty, 'challenge');
  assert.equal(restored.state.stats.challengeVictories, 1);
  assert.equal(restored.state.stats.enemiesDefeated, 1);
  assert.equal(restored.state.cultivation.equippedHeartMethod, 'heart-calm');
  assert.equal(restored.state.loadout.heartMethod, 'heart-calm');

  // 3. Legacy v2/v3 save (missing stats, difficulty, unlockedHeartMethods) migrates cleanly
  const mgr = createSaveManager(storage);
  const baseSnap = mgr.loadSlot('slot-clean').snapshot;
  const legacyV3Snap = JSON.parse(JSON.stringify(baseSnap));
  delete legacyV3Snap.stats;
  delete legacyV3Snap.settings.difficulty;
  delete legacyV3Snap.cultivation.unlockedHeartMethods;
  delete legacyV3Snap.cultivation.equippedHeartMethod;
  const migStorage = createMemoryStorage();
  migStorage.setItem(
    SAVE_STORAGE_KEY,
    JSON.stringify({
      version: 2,
      slots: { 'v3-slot': { summary: { updatedAt: 2000 }, snapshot: legacyV3Snap } },
      backups: {},
    }),
  );
  const migMgr = createSaveManager(migStorage);
  const migLoaded = migMgr.loadSlot('v3-slot');
  assert.equal(migLoaded.ok, true);
  assert.equal(migLoaded.snapshot.settings.difficulty, 'normal');
  assert.equal(validateStats(migLoaded.snapshot.stats), true);
  assert.deepEqual(migLoaded.snapshot.cultivation.unlockedHeartMethods, []);
  assert.equal(migLoaded.snapshot.cultivation.equippedHeartMethod, null);
});

// =========================================================================
// 12. Wave 5: Companion Assist (Q, 14s CD), heart-spring, star_pendant,
//     jiuzhuan_pill, venom-toad hazards, shadow-assassin blink & v5 save
// =========================================================================

test('wave 5 companions: unlock auto-equip, setActiveCompanion & Q assist (rival/shrineGuard/gatherer)', () => {
  assert.equal(COMPANIONS.length, 3);
  assert.equal(COMPANION_COOLDOWN, 14);
  assert.equal(getCompanionById('rival')?.skillName, '流云掠影');

  let cult = createInitialCultivation();
  assert.deepEqual(cult.unlockedCompanions, []);
  assert.equal(cult.activeCompanion, null);
  assert.equal(setActiveCompanion(cult, 'rival').ok, false);

  // First unlock auto-sets activeCompanion
  cult = unlockCompanion(cult, 'rival');
  assert.deepEqual(cult.unlockedCompanions, ['rival']);
  assert.equal(cult.activeCompanion, 'rival');

  // Subsequent unlocks do NOT override activeCompanion
  cult = unlockCompanion(cult, 'shrineGuard');
  cult = unlockCompanion(cult, 'gatherer');
  assert.equal(cult.activeCompanion, 'rival');
  assert.equal(validateCultivation(cult), true);

  // Switch companion & dismiss cleanly
  const sw = setActiveCompanion(cult, 'shrineGuard');
  assert.equal(sw.ok, true);
  assert.equal(sw.cultivation.activeCompanion, 'shrineGuard');
  const dis = setActiveCompanion(sw.cultivation, null);
  assert.equal(dis.ok, true);
  assert.equal(dis.cultivation.activeCompanion, null);

  // 1. rival assist: heavy shield-breaking damage + sundered + 14s CD
  const sRival = createCombatSession({
    mode: 'encounter',
    enemyId: 'golem',
    artIds: ['sword'],
    activeCompanion: 'rival',
    loadout: { ...BASE_STATS, maxHp: 140, maxQi: 120, dmgMult: 1.2 },
  });
  assert.equal(sRival.enemy.shield, 45);
  const rRes = triggerCompanionAssist(sRival);
  assert.equal(rRes.ok, true);
  assert.ok(rRes.events.some((e) => e.type === 'companion_assist' && e.companionId === 'rival'));
  assert.equal(sRival.enemy.shield, 0); // 55 * 1.2 * 2x breaker easily shatters 45 rock shield!
  assert.ok(getCombatSnapshot(sRival).enemy.debuffs.some((d) => d.id === 'sundered'));
  assert.equal(sRival.player.companionCooldown, 14);
  assert.equal(triggerCompanionAssist(sRival).ok, false); // blocked while on cooldown

  // 2. shrineGuard assist: +1 ward shield layer + +25 HP
  const sGuard = createCombatSession({
    mode: 'encounter',
    enemyId: 'wolf',
    artIds: ['sword'],
    activeCompanion: 'shrineGuard',
    loadout: { ...BASE_STATS, maxHp: 140, maxQi: 120 },
    initialHp: 80,
  });
  const gRes = triggerCompanionAssist(sGuard);
  assert.equal(gRes.ok, true);
  assert.equal(sGuard.player.talismanShield, 1);
  assert.equal(sGuard.player.hp, 105);

  // 3. gatherer assist: +35 HP, +30 Qi & dash CD reduction
  const sGath = createCombatSession({
    mode: 'encounter',
    enemyId: 'wolf',
    artIds: ['sword'],
    activeCompanion: 'gatherer',
    loadout: { ...BASE_STATS, maxHp: 140, maxQi: 120 },
    initialHp: 60,
    initialQi: 50,
  });
  sGath.player.dashCooldown = 1.2;
  const aRes = triggerCompanionAssist(sGath);
  assert.equal(aRes.ok, true);
  assert.equal(sGath.player.hp, 95);
  assert.equal(sGath.player.qi, 80);
  assert.ok(sGath.player.dashCooldown <= 0.41);
});

test('wave 5 build: heart-spring (+2 HP/s & +30% pill), star_pendant (-15% dash CD), jiuzhuan_pill & forge statDiffs', () => {
  let inv = createInitialInventory();
  inv = addItem(inv, 'star_pendant', 1, 'bag', '断桥听琴').inventory;
  inv = addItem(inv, 'red_lotus', 2, 'bag', '药王幽谷').inventory;
  inv = addItem(inv, 'herb', 4, 'bag', '采集').inventory;
  inv = addItem(inv, 'cold_stone', 4, 'bag', '雾潭').inventory;
  inv = addItem(inv, 'flame_sand', 4, 'bag', '坊市').inventory;
  inv = addItem(inv, 'stone', 6, 'bag', '测试').inventory;

  // Equip star_pendant -> discount 3, dashCdrPct 15
  const starRow = inv.items.find((r) => r.def === 'star_pendant');
  const eqStar = equipItem(inv, starRow.uid);
  assert.equal(eqStar.ok, true);
  inv = eqStar.inventory;
  assert.equal(eqStar.loadout.discount, 3);
  assert.equal(eqStar.loadout.dashCdrPct, 15);

  // Verify explicit Forge statDiffs on robe & star_pendant
  const robeRow = inv.items.find((r) => r.def === 'bamboo');
  const robeSpec = getTemperSpec(robeRow, inv);
  assert.ok(robeSpec.statDiffs.some((d) => d.label === '气血' && d.before === '80' && d.after === '95'));
  const starSpec = getTemperSpec(inv.items.find((r) => r.def === 'star_pendant'), inv);
  assert.ok(starSpec.statDiffs.some((d) => d.label === '省气' && d.before === '3' && d.after === '4'));
  assert.ok(starSpec.statDiffs.some((d) => d.label === '踏影' && d.before === '-15%'));

  // Equip 4th Heart-Method heart-spring (+2 HP/s regen, 1.3x pill recovery)
  let cult = createInitialCultivation();
  cult = unlockHeartMethod(cult, 'heart-spring');
  cult = equipHeartMethod(cult, 'heart-spring').cultivation;
  const springLoadout = computeLoadout(inv, cult);
  assert.equal(springLoadout.hpRegenPerSec, 2);
  assert.equal(springLoadout.pillBonusMult, 1.3);

  // Combat check: star_pendant reduces dash CD by 15%, heart-spring regens +2 HP/s & boosts elixir +30%!
  const sess = createCombatSession({
    mode: 'encounter',
    enemyId: 'wolf',
    artIds: ['sword'],
    loadout: springLoadout,
    initialHp: 40,
    initialQi: 30,
  });
  const dashRes = requestPlayerDash(sess, 0, 1);
  assert.equal(dashRes.ok, true);
  assert.equal(sess.player.dashCooldown, Number((DASH_COOLDOWN * 0.85).toFixed(3)));

  // Step 1.0s out of danger -> regenerates ~2.0 HP
  sess.enemy.nextActionAt = 10;
  for (let i = 0; i < 60; i += 1) stepCombat(sess, 1 / 60, {});
  assert.ok(sess.player.hp >= 41.9 && sess.player.hp <= 42.1);

  // Elixir recovery boosted +30% (39 Qi, 20 HP)
  const elix = consumeCombatItem(sess, 'elixir');
  assert.equal(elix.ok, true);
  assert.equal(elix.restoredQi, 39);
  assert.equal(elix.restoredHp, 20);

  // Craft & consume jiuzhuan_pill (permanent +15 Max HP / +15 Max Qi + +100 XP)
  assert.equal(canCraftRecipe(inv, 'craft-jiuzhuan'), true);
  const crafted = executeCraft(inv, 'craft-jiuzhuan', 0.6);
  assert.equal(crafted.ok, true);
  assert.equal(crafted.outputDef, 'jiuzhuan_pill');

  // Verify applyPermanentElixirBonus fuses into computeLoadout AND store USE_ITEM for jiuzhuan_pill
  const boostedCult = applyPermanentElixirBonus(cult, 15, 15);
  const boostedLoadout = computeLoadout(crafted.inventory, boostedCult);
  assert.equal(boostedLoadout.maxHp, springLoadout.maxHp + 15);
  assert.equal(boostedLoadout.maxQi, springLoadout.maxQi + 15);

  const pillStorage = createMemoryStorage();
  const { store: pillStore } = createTestStore(FIRE_ROOT_SEED, pillStorage);
  advanceToCourtyard(pillStore, { name: '林青', gender: 'male' });
  pillStore.dispatch({ type: 'MANUAL_SAVE', slotId: 'slot-pill' });
  const blob = JSON.parse(pillStorage.getItem(SAVE_STORAGE_KEY));
  const invWithPill = addItem(blob.slots['slot-pill'].snapshot.inventory, 'jiuzhuan_pill', 1, 'bag', '炼丹');
  blob.slots['slot-pill'].snapshot.inventory = JSON.parse(JSON.stringify(invWithPill.inventory));
  pillStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(blob));
  assert.equal(pillStore.dispatch({ type: 'LOAD_SAVE', slotId: 'slot-pill' }).ok, true);
  const hpBeforePill = pillStore.getState().loadout.maxHp;
  const qiBeforePill = pillStore.getState().loadout.maxQi;
  const pillRow = pillStore.getState().inventory.items.find((r) => r.def === 'jiuzhuan_pill');
  const usePill = pillStore.dispatch({ type: 'USE_ITEM', uid: pillRow.uid });
  assert.equal(usePill.ok, true);
  assert.equal(usePill.state.loadout.maxHp, hpBeforePill + 15);
  assert.equal(usePill.state.loadout.maxQi, qiBeforePill + 15);
  assert.equal(usePill.state.cultivation.permanentHpBonus, 15);
  assert.equal(usePill.state.cultivation.permanentQiBonus, 15);
  assert.equal(usePill.state.cultivation.xp, 100);
  assert.equal(countItem(usePill.state.inventory, 'jiuzhuan_pill', 'bag'), 0);
});

test('wave 5 enemies (venom-toad hazards & shadow-assassin blink) + store companion assist & v4->v5 migration', () => {
  // 1. venom-toad (310 HP): spawns persistent venom ground hazard that ticks damage when player stands inside
  const toad = createCombatSession({
    mode: 'encounter',
    enemyId: 'venom-toad',
    artIds: ['sword'],
    loadout: { ...BASE_STATS, maxHp: 180, maxQi: 120 },
    playerPos: { x: 420, y: 480 },
    enemyPos: { x: 860, y: 480 },
  });
  assert.equal(toad.enemy.maxHp, 310);
  toad.enemy.nextActionAt = 0;

  // Step until venom puddle spawns on player position
  let sawVenomTick = false;
  let sawHazard = false;
  for (let i = 0; i < 240; i += 1) {
    const evs = stepCombat(toad, 1 / 60, {});
    const snap = getCombatSnapshot(toad);
    if (snap.hazards.some((h) => h.kind === 'venom')) sawHazard = true;
    if (evs.some((e) => e.type === 'venom_tick')) {
      sawVenomTick = true;
      break;
    }
  }
  assert.equal(sawHazard, true, 'venom-toad must spawn persistent venom ground hazard');
  assert.equal(sawVenomTick, true, 'standing in venom puddle must trigger venom_tick damage');

  // 2. shadow-assassin (330 HP): blinks behind player with shadow_blink event + fast 0.55s slash line!
  const assassin = createCombatSession({
    mode: 'encounter',
    enemyId: 'shadow-assassin',
    artIds: ['sword'],
    loadout: { ...BASE_STATS, maxHp: 180, maxQi: 120 },
    playerPos: { x: 520, y: 480 },
    enemyPos: { x: 920, y: 480 },
  });
  assert.equal(assassin.enemy.maxHp, 330);
  assassin.player.facing = 1;
  assassin.enemy.nextActionAt = 0;
  let blinkEvt = null;
  for (let i = 0; i < 30; i += 1) {
    const evs = stepCombat(assassin, 1 / 60, {});
    blinkEvt = evs.find((e) => e.type === 'shadow_blink') || blinkEvt;
    if (blinkEvt) break;
  }
  assert.ok(blinkEvt, 'shadow-assassin must emit shadow_blink');
  assert.ok(blinkEvt.toX < assassin.player.x, 'shadow-assassin should blink behind facing-right player');
  assert.ok(
    assassin.telegraphs.some((t) => t.attackType === 'assassin_slash' && t.duration <= 0.56),
    'shadow-assassin blink must immediately cue 0.55s slash telegraph',
  );

  // 3. Store flow: unlock companion via Herb Slope wolf victory -> TRIGGER_COMPANION_ASSIST -> stats.companionAssists === 1 -> rollback & v4 migration
  const storage = createMemoryStorage();
  const { store } = createTestStore(FIRE_ROOT_SEED, storage);
  advanceToCourtyard(store, { name: '林青', gender: 'male' });
  learnAndStartSpar(store, 'sword', false);
  assert.equal(store.dispatch({ type: 'MANUAL_SAVE', slotId: 'slot-v5-early' }).ok, true);

  // Win wolf encounter -> unlocks gatherer companion (or verify explicit SET_ACTIVE_COMPANION after unlock)
  assert.equal(store.dispatch({ type: 'START_COMBAT', mode: 'encounter', enemyId: 'wolf' }).ok, true);
  const afterWolf = finishCombatByWin(store, 60);
  assert.equal(afterWolf.combat.result, 'win');

  // If quest-writer unlocked gatherer on wolf win, test live Q assist in store right now!
  if (afterWolf.cultivation.unlockedCompanions.includes('gatherer')) {
    assert.equal(store.dispatch({ type: 'SET_ACTIVE_COMPANION', companionId: 'gatherer' }).ok, true);
    assert.equal(store.dispatch({ type: 'START_COMBAT', mode: 'spar', enemyId: 'master' }).ok, true);
    const assistRes = store.dispatch({ type: 'TRIGGER_COMPANION_ASSIST' });
    assert.equal(assistRes.ok, true);
    assert.equal(store.getState().stats.companionAssists, 1);
    assert.equal(store.dispatch({ type: 'EXIT_COMBAT' }).ok, true);

    // Reload early save -> companionAssists rolls back to 0 cleanly!
    const rolled = store.dispatch({ type: 'LOAD_SAVE', slotId: 'slot-v5-early' });
    assert.equal(rolled.ok, true);
    assert.equal(rolled.state.stats.companionAssists, 0);
    assert.deepEqual(rolled.state.cultivation.unlockedCompanions, []);
  }

  // 4. Legacy v4 save (missing companionAssists, unlockedCompanions, activeCompanion, permanentHpBonus/QiBonus) migrates cleanly!
  const mgr = createSaveManager(storage);
  const v4Snap = JSON.parse(JSON.stringify(mgr.loadSlot('slot-v5-early').snapshot));
  delete v4Snap.stats.companionAssists;
  delete v4Snap.cultivation.unlockedCompanions;
  delete v4Snap.cultivation.activeCompanion;
  delete v4Snap.cultivation.permanentHpBonus;
  delete v4Snap.cultivation.permanentQiBonus;
  const v4Storage = createMemoryStorage();
  v4Storage.setItem(
    SAVE_STORAGE_KEY,
    JSON.stringify({
      version: 2,
      slots: { 'v4-slot': { summary: { updatedAt: 3000 }, snapshot: v4Snap } },
      backups: {},
    }),
  );
  const v4Mgr = createSaveManager(v4Storage);
  const v4Loaded = v4Mgr.loadSlot('v4-slot');
  assert.equal(v4Loaded.ok, true);
  assert.equal(v4Loaded.snapshot.stats.companionAssists, 0);
  assert.equal(validateStats(v4Loaded.snapshot.stats), true);
  assert.equal(validateCultivation(v4Loaded.snapshot.cultivation), true);
  assert.deepEqual(v4Loaded.snapshot.cultivation.unlockedCompanions, []);
  assert.equal(v4Loaded.snapshot.cultivation.activeCompanion, null);
  assert.equal(v4Loaded.snapshot.cultivation.permanentHpBonus, 0);
  assert.equal(v4Loaded.snapshot.cultivation.permanentQiBonus, 0);
});

// =========================================================================
// 13. Wave 6: 8 Milestone Seals, 13th Enemy ferry-remnant, Day-Transition,
//     DELETE_SAVE & v5->v6 Save Migration
// =========================================================================

test('wave 6: 8 milestone seals, 13th enemy ferry-remnant, dayTransition, DELETE_SAVE & v5->v6 migration', () => {
  // 1. All 9 Milestone Seals evaluation
  assert.equal(SEALS.length, 9);
  assert.equal(getSealById('tide-calmer')?.name, '镇水安澜');
  assert.equal(getSealById('gauntlet-master')?.name, '宗师演武');
  assert.deepEqual(evaluateSeals({}), []);
  const allEarned = evaluateSeals({
    story: {
      lesson: { firstResult: 'win', sparCount: 1 },
      academy: { gauntletCleared: true, masterGauntletCleared: true },
      cave: { bossDefeated: true, cleared: true },
      valley: { heartSpringAwarded: true },
      moonBridge: { zitherSolved: true },
      grotto: { reliquaryOpened: true },
    },
    stats: { companionAssists: 2, challengeVictories: 1, maxGauntletWave: 5 },
    cultivation: { unlockedHeartMethods: ['heart-spring'] },
  });
  assert.equal(allEarned.length, 9);
  assert.equal(validateSeals(allEarned), true);
  assert.equal(validateSeals(['first-edge', 'first-edge']), false);
  assert.equal(validateSeals(['non-existent']), false);

  // 2. 13th Enemy ferry-remnant (260 HP, 35 shield, tint: 'remnant', 3 telegraphed attacks)
  const rem = createCombatSession({
    mode: 'encounter',
    enemyId: 'ferry-remnant',
    artIds: ['metal'],
    loadout: { ...BASE_STATS, maxHp: 180, maxQi: 140 },
    playerPos: { x: 340, y: 470 },
    enemyPos: { x: 860, y: 470 },
  });
  assert.equal(rem.enemy.maxHp, 260);
  assert.equal(rem.enemy.shield, 35);
  assert.equal(rem.enemy.tint, 'remnant');
  assert.equal(getCombatSnapshot(rem).enemy.tint, 'remnant');
  assert.equal(getCombatSnapshot(rem).enemy.spriteKey, 'enemySerpent');

  const seenAttacks = new Set();
  for (let i = 0; i < 600; i += 1) {
    stepCombat(rem, 1 / 60, { moveY: Math.sin(i / 25) > 0 ? 1 : -1 });
    for (const tg of rem.telegraphs) seenAttacks.add(tg.attackType);
    if (seenAttacks.size >= 3) break;
  }
  assert.equal(seenAttacks.has('remnant_triple_bolt'), true);
  assert.equal(seenAttacks.has('remnant_mist_ring'), true);
  assert.equal(seenAttacks.has('remnant_surge'), true);

  // 3. Store: Day-Transition Interlude, live Seal unlock + strict rollback, DELETE_SAVE & v5->v6 migration
  const storage = createMemoryStorage();
  const { store } = createTestStore(FIRE_ROOT_SEED, storage);
  advanceToCourtyard(store, { name: '林青', gender: 'male' });
  const autoSlotId = store.getState().activeSlotId;
  assert.deepEqual(store.getState().seals, []);
  assert.equal(store.getState().dayTransition, null);
  assert.equal(store.dispatch({ type: 'MANUAL_SAVE', slotId: 'slot-v6-early' }).ok, true);

  // Advance 初一·晨 -> 初一·夜 (no day transition yet)
  store.dispatch({ type: 'ADVANCE_TIME', slots: 3 });
  assert.equal(store.getState().clock.slot, 'night');
  assert.equal(store.getState().dayTransition, null);

  // Advance 初一·夜 -> 初二·晨 triggers Day 2 interlude!
  store.dispatch({ type: 'ADVANCE_TIME', slots: 1 });
  assert.equal(store.getState().clock.day, 2);
  assert.equal(store.getState().dayTransition?.day, 2);
  assert.equal(store.getState().dayTransition?.label, '初二 · 晨');

  // DISMISS_DAY_TRANSITION clears it cleanly
  assert.equal(store.dispatch({ type: 'DISMISS_DAY_TRANSITION' }).ok, true);
  assert.equal(store.getState().dayTransition, null);

  // Advance to 初三·晨 triggers Day 3 interlude, then Day 3 overtime loop does NOT trigger a bogus day transition
  store.dispatch({ type: 'ADVANCE_TIME', slots: 4 });
  assert.equal(store.getState().clock.day, 3);
  assert.equal(store.getState().dayTransition?.day, 3);
  assert.equal(store.getState().dayTransition?.label, '初三 · 晨');
  store.dispatch({ type: 'DISMISS_DAY_TRANSITION' });
  store.dispatch({ type: 'ADVANCE_TIME', slots: 4 });
  assert.equal(store.getState().clock.overtime, true);
  assert.equal(store.getState().dayTransition, null);

  // Enable Challenge Mode, win spar -> unlocks BOTH first-edge & challenge-master seals + sets recentSeal!
  store.dispatch({ type: 'SET_SETTINGS', difficulty: 'challenge' });
  learnAndStartSpar(store, 'sword');
  const afterSpar = finishCombatByWin(store);
  assert.equal(afterSpar.combat.result, 'win');
  assert.equal(afterSpar.seals.includes('first-edge'), true);
  assert.equal(afterSpar.seals.includes('challenge-master'), true);
  assert.ok(afterSpar.recentSeal && afterSpar.recentSeal.seq >= 1);

  // Save to slot-v6-late, reload slot-v6-early -> strict full rollback wipes seals & recentSeal!
  assert.equal(store.dispatch({ type: 'MANUAL_SAVE', slotId: 'slot-v6-late' }).ok, true);
  const rolled = store.dispatch({ type: 'LOAD_SAVE', slotId: 'slot-v6-early' });
  assert.equal(rolled.ok, true);
  assert.deepEqual(rolled.state.seals, []);
  assert.equal(rolled.state.recentSeal, null);
  assert.equal(rolled.state.dayTransition, null);

  // Reload slot-v6-late -> restores earned seals cleanly!
  const restored = store.dispatch({ type: 'LOAD_SAVE', slotId: 'slot-v6-late' });
  assert.equal(restored.ok, true);
  assert.equal(restored.state.seals.includes('first-edge'), true);
  assert.equal(restored.state.seals.includes('challenge-master'), true);

  // DELETE_SAVE deletes manual slot AND auto slot permanently (zero backup resurrection)
  assert.equal(store.dispatch({ type: 'DELETE_SAVE', slotId: 'slot-v6-late' }).ok, true);
  assert.equal(store.saveManager.loadSlot('slot-v6-late').ok, false);
  assert.equal(store.dispatch({ type: 'DELETE_SAVE', slotId: autoSlotId }).ok, true);
  assert.equal(store.saveManager.loadSlot(autoSlotId).ok, false);

  // Legacy v5 save (missing seals array) migrates cleanly & evaluates earned seals!
  const v5Snap = JSON.parse(JSON.stringify(store.saveManager.loadSlot('slot-v6-early').snapshot));
  delete v5Snap.seals;
  v5Snap.story.lesson.firstResult = 'win';
  const v5Storage = createMemoryStorage();
  v5Storage.setItem(
    SAVE_STORAGE_KEY,
    JSON.stringify({
      version: 2,
      slots: { 'v5-slot': { summary: { updatedAt: 4000 }, snapshot: v5Snap } },
      backups: {},
    }),
  );
  const v5Loaded = createSaveManager(v5Storage).loadSlot('v5-slot');
  assert.equal(v5Loaded.ok, true);
  assert.deepEqual(v5Loaded.snapshot.seals, ['first-edge']);
});

// =========================================================================
// 14. Wave 7: 5-Wave Master Gauntlet (mode: 'master-gauntlet') & 9th Seal
// =========================================================================

test('wave 7: 5-wave master-gauntlet (wolf->rogue->golem->serpent->rival) & 9th Seal gauntlet-master', () => {
  assert.deepEqual(MASTER_GAUNTLET_WAVES, ['wolf', 'rogue', 'golem', 'serpent', 'rival']);

  // Direct combat session test stepping across all 5 waves cleanly
  const mg = createCombatSession({
    mode: 'master-gauntlet',
    artIds: ['metal'],
    loadout: { ...BASE_STATS, maxHp: 180, maxQi: 160, dmgMult: 1.4 },
    playerPos: { x: 320, y: 480 },
    enemyPos: { x: 700, y: 480 },
  });
  assert.equal(mg.mode, 'master-gauntlet');
  assert.equal(mg.waveIndex, 1);
  assert.equal(mg.totalWaves, 5);
  assert.equal(mg.enemyId, 'wolf');

  for (let w = 1; w <= 5; w += 1) {
    assert.equal(mg.waveIndex, w);
    assert.equal(mg.enemyId, MASTER_GAUNTLET_WAVES[w - 1]);
    mg.enemy.shield = 0;
    mg.enemy.counterStanceTime = 0;
    mg.enemy.hp = 10;
    mg.slots[0].cooldown = 0;
    mg.player.cooldown = 0;
    requestPlayerCast(mg, mg.enemy.x, mg.enemy.y, 0);
    let cleared = false;
    for (let i = 0; i < 60; i += 1) {
      const evs = stepCombat(mg, 1 / 60, {});
      if (w < 5 && evs.some((e) => e.type === 'wave_clear' && e.clearedWave === w && e.nextWave === w + 1)) {
        cleared = true;
        break;
      }
      if (w === 5 && mg.result === 'win') {
        cleared = true;
        break;
      }
    }
    assert.equal(cleared, true, `Master gauntlet wave ${w} must clear`);
    if (w < 5) {
      for (let i = 0; i < 95; i += 1) stepCombat(mg, 1 / 60, {});
      assert.equal(mg.waveTransition, 0);
    }
  }
  assert.equal(mg.result, 'win');
  assert.equal(mg.active, false);

  // Store integration: winning master-gauntlet updates maxGauntletWave === 5, enemiesDefeated === 5, and unlocks 9th seal!
  const { store } = createTestStore(FIRE_ROOT_SEED);
  advanceToCourtyard(store, { name: '林青', gender: 'male' });
  learnAndStartSpar(store, 'metal', false);
  assert.equal(store.dispatch({ type: 'MANUAL_SAVE', slotId: 'slot-v7-early' }).ok, true);
  while (store.getState().cultivation.realm < 3) {
    while (store.getState().cultivation.xp < (store.getState().cultivation.realm === 1 ? 100 : 220)) {
      store.dispatch({ type: 'MEDITATE', sceneId: 'hidden-grotto' });
    }
    store.dispatch({ type: 'ATTEMPT_BREAKTHROUGH', focusScore: 0.9 });
  }
  assert.equal(store.dispatch({ type: 'START_COMBAT', mode: 'master-gauntlet' }).ok, true);
  assert.equal(store.getState().combat.mode, 'master-gauntlet');
  assert.equal(store.getState().combat.totalWaves, 5);

  const afterMG = finishCombatByWin(store, 140);
  assert.equal(afterMG.combat.result, 'win');
  assert.equal(afterMG.stats.maxGauntletWave, 5);
  assert.equal(afterMG.stats.enemiesDefeated, 5);
  assert.equal(afterMG.seals.includes('gauntlet-master'), true);
  assert.equal(afterMG.hero.hp, afterMG.loadout.maxHp);

  // Strict rollback wipes 9th seal cleanly
  const rolled = store.dispatch({ type: 'LOAD_SAVE', slotId: 'slot-v7-early' });
  assert.equal(rolled.ok, true);
  assert.equal(rolled.state.seals.includes('gauntlet-master'), false);
  assert.equal(rolled.state.stats.maxGauntletWave, 0);
});

test('every first book can carry a level-one character from the lesson through the ferry fight', () => {
  for (const art of ARTS) {
    const {store} = createTestStore(36);
    const act = (type, data = {}) => {
      const result = store.dispatch({type, ...data});
      assert.ok(result.ok, art.name + ' ' + type + ' ' + (result.error || ''));
      return result.state;
    };
    advanceToCourtyard(store);
    act('SET_HERO_POSE', {x: 840, y: 444});
    learnAndStartSpar(store, art.id);
    assert.equal(finishCombatByWin(store, 85).story.lesson.firstResult, 'win', art.name);
    act('CHOOSE_OPTION', {hotspotId: 'master', choiceId: 'farewell'});
    act('ENTER_PORTAL', {portalId: 'to-south-street'});
    act('SET_HERO_POSE', {x: 640, y: 410});
    act('FIELD_ACTION', {place: 'gate', method: 'token'});
    act('ENTER_PORTAL', {portalId: 'to-river-pier'});
    act('CHOOSE_OPTION', {hotspotId: 'boarding-plank', choiceId: 'board-cabin'});
    const deck = act('CHOOSE_OPTION', {hotspotId: 'deck-captain', choiceId: 'depart-sail'});
    assert.equal(deck.cultivation.realm, 1);
    assert.equal(deck.combat.enemyId, 'ferry-remnant');
    assert.ok(deck.combat.enemy.x - deck.combat.player.x > 400);
    assert.equal(finishCombatByWin(store, 120).story.ferry.remnantDefeated, true, art.name);
    const final = act('CHOOSE_OPTION', {hotspotId: 'deck-captain', choiceId: 'depart-sail'});
    assert.equal(final.screen, 'epilogue');
    assert.deepEqual(final.epilogue.farewells, []);
    assert.equal(final.epilogue.clockLabel, '初一·晨');
  }
});
