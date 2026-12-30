// Unified post-combat narrative, reward, mastery, journal, and defeat-retreat handler
// for all 13 Chapter 1 encounters + 3-Wave Survival Gauntlet (with Challenge Mode 1.25x XP).
// Zero DOM, zero Three.js. Strict UI char limits & zero soft-locks.

import { getArtById } from '../combat.js';
import { addCultivationXp } from '../cultivation.js';
import { addItem, countItem } from '../inventory.js';
import {
  addRecord,
  completeAgreement,
  setTrackedAgreement,
  upsertAgreement,
} from '../journal.js';
import { DEFAULT_SPAWNS, cloneValue, deepFreeze } from '../rules.js';
import {
  bumpAffinity,
  computeMainStage,
  ensureWave3Story,
  getLearnedArtIds,
  recordNpcMet,
  safeUnlockCompanion,
  unlockScenes,
} from './story-schema.js';
import { resolveLessonOutcomeText } from './epilogue.js';

function pickAdvTrialRewardArt(state) {
  const learned = new Set(getLearnedArtIds(state));
  const preferred = ['spear', 'saber', 'metal', 'fire', 'wood', 'water', 'earth', 'sword'];
  for (const id of preferred) {
    if (!learned.has(id) && countItem(state.inventory, 'text.' + id, 'all') === 0) {
      return id;
    }
  }
  return null;
}

export function onCombatFinished(state, { mode, enemyId, result, waveIndex } = {}) {
  const story = ensureWave3Story(state.story);
  let inventory = state.inventory;
  let journal = state.journal;
  // state.js already recorded combat artUses into state.cultivation before calling onCombatFinished.
  let cultivation = state.cultivation;
  const maxHp = state.loadout?.maxHp ?? 80;
  const maxQi = state.loadout?.maxQi ?? 100;
  const isChallenge = state.settings?.difficulty === 'challenge';
  const gainXp = (base) => {
    if (!cultivation || !base) return;
    const scaled = isChallenge ? Math.round(base * 1.25) : base;
    cultivation = addCultivationXp(cultivation, scaled).cultivation;
  };
  let heroPatch = {};
  let notice = { text: '交手结束。', tone: 'info' };

  // =========================================================================
  // 0. ACADEMY 3-WAVE & 5-WAVE SURVIVAL GAUNTLETS (mode === 'gauntlet' | 'master-gauntlet')
  //    MUST check before wolf/rogue/golem/serpent/rival so gauntlets NEVER mutate wilds quests!
  // =========================================================================
  if (mode === 'gauntlet' || mode === 'master-gauntlet') {
    const isMaster = mode === 'master-gauntlet';
    const maxWaves = isMaster ? 5 : 3;
    story.academy.metArenaMaster = true;
    if (isMaster) {
      story.academy.masterGauntletAttempts = (story.academy.masterGauntletAttempts || 0) + 1;
    } else {
      story.academy.gauntletAttempts = (story.academy.gauntletAttempts || 0) + 1;
    }
    const reachedWave = result === 'win' ? maxWaves : Math.max(1, Number(waveIndex) || 1);
    story.academy.gauntletBestWave = Math.max(story.academy.gauntletBestWave || 0, reachedWave);
    recordNpcMet(story, 'arenaMaster');
    heroPatch = { hp: maxHp, qi: maxQi };

    if (result === 'win') {
      if (isMaster) {
        const firstMasterClear = !story.academy.masterGauntletCleared;
        story.academy.masterGauntletCleared = true;
        story.academy.gauntletCleared = true;
        bumpAffinity(story, 'arenaMaster', firstMasterClear ? 2 : 1);
        gainXp(firstMasterClear ? 90 : 35);

        if (firstMasterClear) {
          const gd = addItem(inventory, 'xuanling_dew', 1, 'bag', '五关宗师演武');
          if (gd.ok) inventory = gd.inventory;
          const gs = addItem(inventory, 'stone', 8, 'bag', '五关宗师赏银');
          if (gs.ok) inventory = gs.inventory;
          journal = addRecord(journal, {
            id: 'academy-master-gauntlet',
            title: '五关宗师',
            tag: '宗师演武',
            location: '传法书院',
            outcome: '五关宗师演武连破五强，获玄灵露与八灵石。',
            summary: '在传法书院连破妖狼、黑风劫修、石傀、水煞灵蛇与陆沉舟五波强敌，荣膺五关宗师演武魁首。',
          });
          notice = { text: '五关宗师演武全胜！获玄灵露与八枚灵石！', tone: 'good' };
        } else {
          notice = { text: '再破五关宗师演武，临阵从容已臻化境！', tone: 'good' };
        }
      } else {
        const firstClear = !story.academy.gauntletCleared;
        story.academy.gauntletCleared = true;
        bumpAffinity(story, 'arenaMaster', firstClear ? 2 : 1);
        gainXp(firstClear ? 65 : 25);

        if (firstClear) {
          if (countItem(inventory, 'gauntlet_medal', 'all') === 0) {
            const gm = addItem(inventory, 'gauntlet_medal', 1, 'bag', '传法书院演武');
            if (gm.ok) inventory = gm.inventory;
          }
          const gs = addItem(inventory, 'stone', 4, 'bag', '三关演武赏银');
          if (gs.ok) inventory = gs.inventory;
          journal = addRecord(journal, {
            id: 'academy-gauntlet',
            title: '三关演武',
            tag: '演武魁首',
            location: '传法书院',
            outcome: '连破妖狼劫修石傀三关，夺演武金牌。',
            summary: '在传法书院登台应三关连续演武，连破青鳞妖狼、黑风劫修与石傀守卫，荣膺魁首并获演武金牌。',
          });
          notice = { text: '三关全胜夺演武金牌！向教头另选赏书！', tone: 'good' };
        } else {
          notice = { text: '再破三关演武，招式衔接愈发纯熟！', tone: 'good' };
        }
      }
    } else {
      gainXp(isMaster ? 20 : 15);
      notice = {
        text: isMaster
          ? `止步宗师第${reachedWave}关，调息重整随时再战。`
          : `止步第${reachedWave}关，调息重整后可随时再闯。`,
        tone: 'info',
      };
    }
  }

  // =========================================================================
  // 1. COURTYARD FIRST SPAR (master)
  // =========================================================================
  else if (mode === 'spar' && (enemyId === 'master' || !enemyId)) {
    const firstWinNow = result === 'win' && !story.lesson.won;
    story.lesson.sparCount += 1;
    if (!story.lesson.firstResult) {
      story.lesson.firstResult = result;
    }
    if (result === 'win') {
      story.lesson.won = true;
      bumpAffinity(story, 'master', 1);
    }

    heroPatch = { hp: maxHp, qi: maxQi };
    gainXp(firstWinNow ? 25 : 10);

    const outcome = resolveLessonOutcomeText(story.lesson);
    const art = getArtById(story.lesson.learnedArtId);
    journal = completeAgreement(journal, 'lesson-first', {
      id: 'lesson-first',
      title: '入门首课',
      tag: outcome.tag,
      location: '城中庭院',
      outcome: outcome.outcome,
      summary: `在城中庭院择学《${art?.name || '入门术法'}》并与银发老师切磋，${outcome.outcome}`,
    });

    if (!story.lesson.farewellDone) {
      journal = upsertAgreement(journal, {
        id: 'master-farewell',
        title: '拜别老师',
        tag: '待辞行',
        issuer: '银发老师',
        location: '城中庭院',
        items: [],
        nextStep: '向老师辞行领取引路玉简。',
        summary: '首课切磋已毕，前往银发老师身前辞行，领取出城问路所需的引路玉简。',
      });
      journal = setTrackedAgreement(journal, 'master-farewell');
    }

    notice = {
      text: result === 'win' ? '切磋获胜，招式收发渐熟。' : '切磋落败，课已修完，可再战。',
      tone: result === 'win' ? 'good' : 'info',
    };
  }

  // =========================================================================
  // 2. COURTYARD REALM-2 ADVANCED TRIAL (master-adv)
  // =========================================================================
  else if (enemyId === 'master-adv') {
    story.lesson.advTrialDone = true;
    story.lesson.advTrialCount = (story.lesson.advTrialCount || 0) + 1;
    heroPatch = { hp: maxHp, qi: maxQi };

    if (result === 'win') {
      const firstAdvWin = !story.lesson.advTrialWon;
      story.lesson.advTrialWon = true;
      bumpAffinity(story, 'master', 1);
      gainXp(firstAdvWin ? 45 : 15);

      if (firstAdvWin) {
        const rewardArtId = pickAdvTrialRewardArt(state);
        if (rewardArtId) {
          const added = addItem(inventory, 'text.' + rewardArtId, 1, 'bag', '老师进阶赠书');
          if (added.ok) inventory = added.inventory;
          const artName = getArtById(rewardArtId)?.name || '术法';
          journal = addRecord(journal, {
            id: 'master-adv-trial',
            title: '进阶考校',
            tag: '胜师得书',
            location: '城中庭院',
            outcome: `破境后再战老师获胜，获赠《${artName}》典籍。`,
            summary: `突破炼气二层后回庭院应老师进阶考校获胜，老师嘉许并赐下《${artName}》秘本。`,
          });
          notice = { text: `进阶考校获胜！获赠《${artName}》与四十五灵元。`, tone: 'good' };
        } else {
          const g1 = addItem(inventory, 'peiyuan_pill', 2, 'bag', '老师进阶赏赐');
          if (g1.ok) inventory = g1.inventory;
          const g2 = addItem(inventory, 'thunder_talisman', 1, 'bag', '老师进阶赏赐');
          if (g2.ok) inventory = g2.inventory;
          journal = addRecord(journal, {
            id: 'master-adv-trial',
            title: '进阶考校',
            tag: '进阶获胜',
            location: '城中庭院',
            outcome: '破境后再战老师获胜，获赐培元丹与引雷符。',
            summary: '突破炼气二层后回庭院通过老师进阶考校，获赐培元丹与引雷符以备雾潭之行。',
          });
          notice = { text: '进阶考校获胜！获赐培元丹两颗与引雷符。', tone: 'good' };
        }
      } else {
        notice = { text: '再胜进阶考校，身法与招式愈发纯熟。', tone: 'good' };
      }
    } else {
      if (cultivation) {
        cultivation = addCultivationXp(cultivation, 15).cultivation;
      }
      notice = { text: '进阶考校虽败犹有所悟，善用踏影步再试。', tone: 'info' };
    }
  }

  // =========================================================================
  // 2B. COURTYARD REALM-3 MASTER PEAK TRIAL (master-peak)
  // =========================================================================
  else if (enemyId === 'master-peak') {
    story.lesson.peakTrialDone = true;
    story.lesson.peakTrialCount = (story.lesson.peakTrialCount || 0) + 1;
    recordNpcMet(story, 'master');
    heroPatch = { hp: maxHp, qi: maxQi };

    if (result === 'win') {
      const firstPeakWin = !story.lesson.peakTrialWon;
      story.lesson.peakTrialWon = true;
      bumpAffinity(story, 'master', 2);
      gainXp(firstPeakWin ? 70 : 20);

      if (firstPeakWin) {
        const g1 = addItem(inventory, 'xuanling_dew', 1, 'bag', '宗师考校赐礼');
        if (g1.ok) inventory = g1.inventory;
        const g2 = addItem(inventory, 'thunder_talisman', 2, 'bag', '宗师考校赐礼');
        if (g2.ok) inventory = g2.inventory;
        journal = addRecord(journal, {
          id: 'master-peak-trial',
          title: '宗师考校',
          tag: '宗师印可',
          location: '城中庭院',
          outcome: '炼气三层破老师三连剑阵，赐玄灵露与雷符。',
          summary: '突破炼气三层后回庭院应银发老师宗师考校，破其三连剑阵与灵盾，获赐玄灵露与引雷符。',
        });
        notice = { text: '宗师考校获胜！获赐玄灵露与两张引雷符！', tone: 'good' };
      } else {
        notice = { text: '再破宗师剑阵，招意已达本章巅峰。', tone: 'good' };
      }
    } else {
      if (cultivation) {
        cultivation = addCultivationXp(cultivation, 20).cultivation;
      }
      notice = { text: '三连剑阵凶猛，善用极限踏影与破盾再试。', tone: 'info' };
    }
  }

  // =========================================================================
  // 2C. CLIFF PAVILION RIVAL DUEL — 陆沉舟 (rival)
  // =========================================================================
  else if (enemyId === 'rival') {
    story.cliffPavilion.duelDone = true;
    story.cliffPavilion.duelCount = (story.cliffPavilion.duelCount || 0) + 1;
    story.sideQuests.cliffDuel.met = true;
    story.sideQuests.cliffDuel.duelDone = true;
    story.sideQuests.cliffDuel.stage = Math.max(story.sideQuests.cliffDuel.stage, 2);
    recordNpcMet(story, 'rivalNpc');
    // Non-lethal honorable duel restores full HP/Qi
    heroPatch = { hp: maxHp, qi: maxQi };

    if (result === 'win') {
      const firstWin = !story.cliffPavilion.duelWon;
      story.cliffPavilion.duelWon = true;
      story.sideQuests.cliffDuel.duelWon = true;
      story.sideQuests.cliffDuel.stage = 3;
      bumpAffinity(story, 'rivalNpc', 2);
      if (cultivation) {
        cultivation = safeUnlockCompanion(cultivation, 'rival');
      }
      gainXp(firstWin ? 60 : 15);
      if (firstWin) {
        const g1 = addItem(inventory, 'stone', 3, 'bag', '陆沉舟赠礼');
        if (g1.ok) inventory = g1.inventory;
        const g2 = addItem(inventory, 'peiyuan_pill', 1, 'bag', '陆沉舟赠礼');
        if (g2.ok) inventory = g2.inventory;
        const rewardArtId = pickAdvTrialRewardArt(state);
        let artText = '';
        if (rewardArtId && getLearnedArtIds(state).length < 4) {
          const g3 = addItem(inventory, 'text.' + rewardArtId, 1, 'bag', '陆沉舟切磋赠书');
          if (g3.ok) {
            inventory = g3.inventory;
            story.sideQuests.cliffDuel.bonusArtId = rewardArtId;
            artText = `与《${getArtById(rewardArtId)?.name || '新术'}》`;
          }
        }
        journal = completeAgreement(journal, 'cliff-duel', {
          id: 'cliff-duel',
          title: '望江论剑',
          tag: '剑逢知己',
          location: '望江古亭',
          outcome: '古亭论剑胜陆沉舟，相约红帆渡舟同行。',
          summary: '在望江古亭胜了陆沉舟，相约在渡口碰头。',
        });
        notice = { text: `论剑获胜！得培元丹${artText}，陆沉舟赴渡同行！`, tone: 'good' };
      } else {
        notice = { text: '与陆沉舟再叙一剑，双方笑罢收锋。', tone: 'good' };
      }
    } else {
      if (cultivation) {
        cultivation = addCultivationXp(cultivation, 20).cultivation;
      }
      notice = { text: '陆沉舟反击凌厉，金系厚土引雷可破势再战！', tone: 'info' };
    }
  }

  // =========================================================================
  // 3. HERB SLOPE WOLF (wolf)
  // =========================================================================
  else if (enemyId === 'wolf') {
    if (result === 'win') {
      story.slope.status = 'resolved';
      story.slope.resolution = 'combat';
      story.slope.gathererSaved = true;
      bumpAffinity(story, 'gatherer', 2);
      unlockScenes(story, ['bamboo-woods', 'medicinal-valley', 'river-pier']);
      if (cultivation) {
        cultivation = safeUnlockCompanion(cultivation, 'gatherer');
      }

      const g1 = addItem(inventory, 'herb', 2, 'bag', '灵草坡');
      if (g1.ok) inventory = g1.inventory;
      const gStone = addItem(inventory, 'stone', 2, 'bag', '青鳞妖狼');
      if (gStone.ok) inventory = gStone.inventory;
      if (countItem(inventory, 'gatherer_gift', 'all') === 0) {
        const g2 = addItem(inventory, 'gatherer_gift', 1, 'bag', '山坡采药人');
        if (g2.ok) inventory = g2.inventory;
      }
      gainXp(30);

      journal = completeAgreement(journal, 'slope-crisis', {
        id: 'slope-crisis',
        title: '灵草坡解围',
        tag: '阵斩妖狼',
        location: '灵草坡',
        outcome: '正面击退青鳞妖狼，救下负伤采药人。',
        summary: '在城外灵草坡以所学法术正面击退青鳞妖狼，采得青露灵草并救下负伤采药人。',
      });
      journal = upsertAgreement(journal, {
        id: 'river-departure',
        title: '临江启程',
        tag: '待登舟',
        issuer: '采药人',
        location: '临江渡口',
        items: ['gatherer_gift', 'token'],
        nextStep: '东探竹林古亭或赴渡口。',
        summary: '青鳞妖狼已退，下坡石径畅通。可继续东入青竹幽林历练破境，或直接前往临江渡口。',
      });
      journal = setTrackedAgreement(journal, 'river-departure');
      notice = { text: '击退青鳞妖狼，得灵草、灵石与药客谢礼。', tone: 'good' };
    } else {
      const retreat = DEFAULT_SPAWNS['herb-slope']?.default || { x: 240, y: 530, facing: 1 };
      heroPatch = {
        x: retreat.x,
        y: retreat.y,
        facing: retreat.facing,
        hp: Math.max(15, Math.round(maxHp * 0.25)),
        qi: Math.round(maxQi * 0.4),
      };
      story.slope.status = 'retreated';
      story.slope.defeatCount += 1;
      journal = upsertAgreement(journal, {
        id: 'slope-crisis',
        title: '灵草坡险情',
        tag: '暂退重整',
        issuer: '采药人',
        location: '灵草坡',
        items: [],
        nextStep: '调息再战妖狼或智取。',
        summary: '初次不敌青鳞妖狼负伤暂退。可先调息恢复气血灵气，或用安神草包与灵石智取。',
      });
      journal = setTrackedAgreement(journal, 'slope-crisis');
      journal = addRecord(journal, {
        id: 'slope-retreat',
        title: '草坡受挫',
        tag: '暂退休整',
        location: '灵草坡',
        outcome: '不敌青鳞妖狼负伤暂退，整备后再试。',
        summary: '在城外灵草坡与青鳞妖狼交手落败，负伤退至坡下稳住气息，准备重整旗鼓。',
      });
      notice = { text: '负伤暂退坡下，可调息再战或智取。', tone: 'warn' };
    }
  }

  // =========================================================================
  // 4. BAMBOO WOODS BLACK-WIND ROGUE (rogue)
  // =========================================================================
  else if (enemyId === 'rogue') {
    if (result === 'win') {
      story.bamboo.rogueStatus = 'cleared';
      story.bamboo.rogueResolution = 'combat';
      story.sideQuests.noodleDebt.accepted = true;
      story.sideQuests.noodleDebt.ledgerFound = true;
      story.sideQuests.noodleDebt.stage = 2;
      unlockScenes(story, ['old-shrine']);

      const g1 = addItem(inventory, 'stone', 3, 'bag', '黑风劫修');
      if (g1.ok) inventory = g1.inventory;
      const g2 = addItem(inventory, 'flame_sand', 1, 'bag', '黑风劫修');
      if (g2.ok) inventory = g2.inventory;
      gainXp(35);

      journal = upsertAgreement(journal, {
        id: 'noodle-debt',
        title: '面摊旧账',
        tag: '账已追回',
        issuer: '面摊摊主',
        location: '城南长街',
        items: [],
        nextStep: '回城南面摊交还账本。',
        summary: '在青竹幽林击退黑风劫修并夺回面摊赊账本，缴获三枚灵石与赤焰砂，速回面摊复命。',
      });
      journal = addRecord(journal, {
        id: 'bamboo-rogue-win',
        title: '林中擒贼',
        tag: '败黑风修',
        location: '青竹幽林',
        outcome: '实战击溃黑风劫修，夺回面摊赊账本。',
        summary: '在青竹幽林迎战截道的黑风劫修并获胜，夺回被抢的面摊账本与随身灵石。',
      });
      notice = { text: '击溃黑风劫修！夺回账本并获三灵石。', tone: 'good' };
    } else {
      const retreat = DEFAULT_SPAWNS['bamboo-woods']?.default || { x: 200, y: 540, facing: 1 };
      heroPatch = {
        x: retreat.x,
        y: retreat.y,
        facing: retreat.facing,
        hp: Math.max(20, Math.round(maxHp * 0.3)),
        qi: Math.round(maxQi * 0.45),
      };
      story.bamboo.rogueStatus = 'retreated';
      story.bamboo.rogueDefeatCount += 1;
      notice = { text: '暂退竹林外围，可调息破境或再战劫修。', tone: 'warn' };
    }
  }

  // =========================================================================
  // 5. OLD SHRINE STONE GOLEM (golem)
  // =========================================================================
  else if (enemyId === 'golem') {
    if (result === 'win') {
      story.shrine.golemStatus = 'cleared';
      story.shrine.golemResolution = 'combat';
      story.sideQuests.shrineWater.golemCleared = true;
      story.sideQuests.shrineWater.stage = Math.max(story.sideQuests.shrineWater.stage, 2);
      unlockScenes(story, ['mist-cave']);
      bumpAffinity(story, 'shrineGuard', 1);

      const g1 = addItem(inventory, 'stone', 3, 'bag', '石傀守卫');
      if (g1.ok) inventory = g1.inventory;
      const g2 = addItem(inventory, 'cold_stone', 2, 'bag', '石傀守卫');
      if (g2.ok) inventory = g2.inventory;
      gainXp(45);

      journal = addRecord(journal, {
        id: 'shrine-golem-combat',
        title: '力破石傀',
        tag: '击碎岩盾',
        location: '荒郊旧祠',
        outcome: '正面击破石傀岩盾，打通雾潭前路。',
        summary: '在荒郊旧祠力战镇祠石傀并击碎其周期岩盾，缴获灵石与寒潭石，雾潭入口随之显现。',
      });
      if (story.shrine.solved && !story.shrine.waterCharmObtained) {
        journal = upsertAgreement(journal, {
          id: 'shrine-water',
          title: '旧祠镇水',
          tag: '可领玉符',
          issuer: '守祠老卒',
          location: '荒郊旧祠',
          items: [],
          nextStep: '向守祠老卒领取镇水符。',
          summary: '三灯已明且石傀已平，前往守祠老卒身前即可领得镇水玉符。',
        });
      }
      notice = { text: '击破石傀守卫！得三灵石与二块寒潭石。', tone: 'good' };
    } else {
      const retreat = DEFAULT_SPAWNS['old-shrine']?.default || { x: 220, y: 560, facing: 1 };
      heroPatch = {
        x: retreat.x,
        y: retreat.y,
        facing: retreat.facing,
        hp: Math.max(20, Math.round(maxHp * 0.3)),
        qi: Math.round(maxQi * 0.45),
      };
      story.shrine.golemStatus = 'retreated';
      story.shrine.golemDefeatCount += 1;
      notice = { text: '岩盾厚重暂退一步，可备引雷符或依碑安傀。', tone: 'warn' };
    }
  }

  // =========================================================================
  // 6. MIST CAVE STAGE 1 WATER SERPENT (serpent)
  // =========================================================================
  else if (enemyId === 'serpent') {
    if (result === 'win') {
      story.cave.serpentDefeated = true;
      story.cave.serpentMethod = 'combat';
      story.cave.stage = Math.max(story.cave.stage, 2);

      const g1 = addItem(inventory, 'cold_stone', 2, 'bag', '水煞灵蛇');
      if (g1.ok) inventory = g1.inventory;
      const g2 = addItem(inventory, 'stone', 3, 'bag', '水煞灵蛇');
      if (g2.ok) inventory = g2.inventory;
      gainXp(45);

      journal = addRecord(journal, {
        id: 'cave-serpent',
        title: '外潭斩蛇',
        tag: '破外潭煞',
        location: '雾潭古洞',
        outcome: '斩退外潭水煞灵蛇，封水阵门现于前方。',
        summary: '在雾潭古洞外潭击退水煞灵蛇，获寒潭石与灵石，通往封水阵门的石堤已清。',
      });
      journal = upsertAgreement(journal, {
        id: 'mist-pacify',
        title: '雾潭平患',
        tag: '待破阵门',
        issuer: '守祠老卒',
        location: '雾潭古洞',
        items: ['water_charm'],
        nextStep: '破开封水阵门入深潭。',
        summary: '外潭水煞灵蛇已除，前往前方封水阵门，以镇水玉符、雷符或寒潭石破门深入。',
      });
      notice = { text: '斩退水煞灵蛇！前方封水阵门已显现。', tone: 'good' };
    } else {
      const retreat = DEFAULT_SPAWNS['mist-cave']?.default || { x: 190, y: 540, facing: 1 };
      heroPatch = {
        x: retreat.x,
        y: retreat.y,
        facing: retreat.facing,
        hp: Math.max(25, Math.round(maxHp * 0.3)),
        qi: Math.round(maxQi * 0.45),
      };
      story.cave.serpentDefeatCount += 1;
      notice = { text: '外潭水浪凶险暂退洞口，调息后再试。', tone: 'warn' };
    }
  }

  // =========================================================================
  // 7. MIST CAVE STAGE 3 FINAL 2-PHASE BOSS (tide-boss)
  // =========================================================================
  else if (enemyId === 'tide-boss') {
    if (result === 'win') {
      story.cave.bossDefeated = true;
      story.cave.cleared = true;
      story.cave.bossCharmUsed = countItem(inventory, 'water_charm', 'bag') > 0;
      story.act = 6;
      story.mainStage = 6;
      unlockScenes(story, ['river-pier']);

      const g1 = addItem(inventory, 'stone', 5, 'bag', '雾潭妖将');
      if (g1.ok) inventory = g1.inventory;
      const g2 = addItem(inventory, 'cold_stone', 2, 'bag', '雾潭妖将');
      if (g2.ok) inventory = g2.inventory;
      const g3 = addItem(inventory, 'peiyuan_pill', 1, 'bag', '深潭灵晶');
      if (g3.ok) inventory = g3.inventory;
      gainXp(80);

      journal = completeAgreement(journal, 'mist-pacify', {
        id: 'mist-pacify',
        title: '雾潭平患',
        tag: story.cave.bossCharmUsed ? '玉符镇妖' : '力斩妖将',
        location: '雾潭古洞',
        outcome: '力克双阶段雾潭妖将，彻底平息江雾水患。',
        summary: story.cave.bossCharmUsed
          ? '携镇水玉符直碎雾潭妖将护体水盾，破其二阶段潮阵并将其彻底击溃，江面红雾随之散尽。'
          : '力克雾潭妖将两重攻势，平息雾潭水患，渡口水路捷径就此畅通。',
      });
      journal = upsertAgreement(journal, {
        id: 'river-departure',
        title: '临江启程',
        tag: '水患已平',
        issuer: '渡口船家',
        location: '临江渡口',
        items: ['token'],
        nextStep: '赴临江渡口作别登舟。',
        summary: '雾潭水患既平，江面云开雾散。从深潭捷径可直赴临江渡口登舟。',
      });
      journal = setTrackedAgreement(journal, 'river-departure');
      notice = { text: '力克雾潭妖将！江患已平，渡口捷径开启！', tone: 'good' };
    } else {
      const retreat = DEFAULT_SPAWNS['mist-cave']?.default || { x: 190, y: 540, facing: 1 };
      heroPatch = {
        x: retreat.x,
        y: retreat.y,
        facing: retreat.facing,
        hp: Math.max(30, Math.round(maxHp * 0.35)),
        qi: Math.round(maxQi * 0.5),
      };
      story.cave.bossDefeatCount += 1;
      const hasCharm = countItem(inventory, 'water_charm', 'bag') > 0;
      notice = {
        text: hasCharm
          ? '妖将二阶段留意踏影步进安全环阵，整备再战！'
          : '不敌妖将暂退洞口，先取旧祠镇水玉符更易破盾。',
        tone: 'warn',
      };
    }
  }

  // =========================================================================
  // 8. HIDDEN GROTTO SECRET GUARDIAN (secret-guardian)
  // =========================================================================
  else if (enemyId === 'secret-guardian') {
    if (result === 'win') {
      story.grotto.unlocked = true;
      story.grotto.guardianDefeated = true;
      story.sideQuests.hiddenGrotto.unlocked = true;
      story.sideQuests.hiddenGrotto.guardianDefeated = true;
      story.sideQuests.hiddenGrotto.stage = Math.max(story.sideQuests.hiddenGrotto.stage, 2);

      const g1 = addItem(inventory, 'stone', 5, 'bag', '镇脉玄冰古傀');
      if (g1.ok) inventory = g1.inventory;
      const g2 = addItem(inventory, 'cold_stone', 2, 'bag', '镇脉玄冰古傀');
      if (g2.ok) inventory = g2.inventory;
      const g3 = addItem(inventory, 'xuanling_dew', 1, 'bag', '秘窟冰晶');
      if (g3.ok) inventory = g3.inventory;
      gainXp(75);

      journal = addRecord(journal, {
        id: 'grotto-guardian-win',
        title: '破玄冰傀',
        tag: '碎八十盾',
        location: '灵脉秘窟',
        outcome: '力破镇脉玄冰古傀，太虚玉匣寒阵随之消散。',
        summary: '深入灵脉秘窟正面击碎镇脉玄冰古傀八十点冰盾，缴获灵石与玄灵露，太虚玉匣现已可启。',
      });
      journal = upsertAgreement(journal, {
        id: 'hidden-grotto',
        title: '灵脉秘窟',
        tag: '可启玉匣',
        issuer: '古亭密纹',
        location: '灵脉秘窟',
        items: [],
        nextStep: '启太虚玉匣取灵玉。',
        summary: '镇脉玄冰古傀已破，前往秘窟深处开启太虚玉匣取走太虚灵玉。',
      });
      notice = { text: '击破镇脉玄冰古傀！快启太虚玉匣取灵玉！', tone: 'good' };
    } else {
      const retreat = DEFAULT_SPAWNS['hidden-grotto']?.default || { x: 240, y: 540, facing: 1 };
      heroPatch = {
        x: retreat.x,
        y: retreat.y,
        facing: retreat.facing,
        hp: Math.max(30, Math.round(maxHp * 0.35)),
        qi: Math.round(maxQi * 0.5),
      };
      story.grotto.guardianDefeatCount = (story.grotto.guardianDefeatCount || 0) + 1;
      notice = { text: '寒盾难摧暂退一步，备引雷符与水引金再试。', tone: 'warn' };
    }
  }

  // =========================================================================
  // 9. MEDICINAL VALLEY VENOM TOAD (venom-toad) — Side Quest 11
  // =========================================================================
  else if (enemyId === 'venom-toad') {
    if (result === 'win') {
      story.valley.toadStatus = 'cleared';
      story.valley.toadResolution = 'combat';
      story.sideQuests.valleyHerb.toadCleared = true;
      story.sideQuests.valleyHerb.stage = Math.max(story.sideQuests.valleyHerb.stage, 2);

      const g1 = addItem(inventory, 'stone', 3, 'bag', '碧瘴毒蟾');
      if (g1.ok) inventory = g1.inventory;
      const g2 = addItem(inventory, 'herb', 2, 'bag', '药王幽谷');
      if (g2.ok) inventory = g2.inventory;
      gainXp(55);

      journal = addRecord(journal, {
        id: 'valley-toad-win',
        title: '除碧瘴蟾',
        tag: '击退毒蟾',
        location: '药王幽谷',
        outcome: '正面击退碧瘴毒蟾，东崖九叶赤莲已可采摘。',
        summary: '在药王幽谷闪避毒潭正面击退碧瘴毒蟾，现可前往东崖采摘九叶赤莲献与隐世药叟。',
      });
      if (!story.valley.heartSpringAwarded) {
        journal = upsertAgreement(journal, {
          id: 'valley-herb',
          title: '幽谷采药',
          tag: '可采赤莲',
          issuer: '隐世药叟',
          location: '药王幽谷',
          items: ['red_lotus'],
          nextStep: '采九叶赤莲交隐世药叟。',
          summary: '碧瘴毒蟾既退，前往幽谷东崖采一株九叶赤莲交予隐世药叟，换取《青木回春诀》与九转丹。',
        });
      }
      notice = { text: '击退碧瘴毒蟾！东崖九叶赤莲已可采摘！', tone: 'good' };
    } else {
      const retreat = DEFAULT_SPAWNS['medicinal-valley']?.default || { x: 240, y: 540, facing: 1 };
      heroPatch = {
        x: retreat.x,
        y: retreat.y,
        facing: retreat.facing,
        hp: Math.max(25, Math.round(maxHp * 0.35)),
        qi: Math.round(maxQi * 0.5),
      };
      story.valley.toadStatus = 'retreated';
      story.valley.toadDefeatCount = (story.valley.toadDefeatCount || 0) + 1;
      notice = { text: '毒潭侵袭暂退谷口，善用踏影步避瘴再战。', tone: 'warn' };
    }
  }

  // =========================================================================
  // 10. MOON BRIDGE SHADOW ASSASSIN (shadow-assassin) — Side Quest 12
  // =========================================================================
  else if (enemyId === 'shadow-assassin') {
    if (result === 'win') {
      story.moonBridge.assassinUnlocked = true;
      story.moonBridge.assassinDefeated = true;
      story.sideQuests.moonZither.met = true;
      story.sideQuests.moonZither.assassinDefeated = true;
      story.sideQuests.moonZither.completed = true;
      story.sideQuests.moonZither.stage = 3;
      bumpAffinity(story, 'zitherCultivator', 2);

      if (countItem(inventory, 'star_pendant', 'all') === 0) {
        const g0 = addItem(inventory, 'star_pendant', 1, 'bag', '断桥琴修');
        if (g0.ok) {
          inventory = g0.inventory;
          story.sideQuests.moonZither.pendantAwarded = true;
        }
      }
      const g1 = addItem(inventory, 'stone', 4, 'bag', '幽影剑客');
      if (g1.ok) inventory = g1.inventory;
      const g2 = addItem(inventory, 'xuanling_dew', 1, 'bag', '断桥谢礼');
      if (g2.ok) inventory = g2.inventory;
      gainXp(65);

      journal = completeAgreement(journal, 'moon-zither', {
        id: 'moon-zither',
        title: '断桥听琴',
        tag: '星辉断影',
        location: '断桥古渡',
        outcome: '古琴共鸣得星辉佩，子夜击退幽影剑客。',
        summary: '暮夜在断桥古渡与琴修合奏五音共鸣获赠星辉佩，并于子夜正面击退瞬移伏击的幽影剑客。',
      });
      journal = addRecord(journal, {
        id: 'moon-assassin-win',
        title: '断桥破影',
        tag: '击退夜影',
        location: '断桥古渡',
        outcome: '子夜断桥击退幽影剑客，获灵石与玄灵露。',
        summary: '识破幽影剑客暗影瞬移与五向暗镖，子夜将其击退，断桥重归清朗。',
      });
      notice = { text: '击退幽影剑客！断桥重明，得灵石玄灵露！', tone: 'good' };
    } else {
      const retreat = DEFAULT_SPAWNS['moon-bridge']?.default || { x: 240, y: 540, facing: 1 };
      heroPatch = {
        x: retreat.x,
        y: retreat.y,
        facing: retreat.facing,
        hp: Math.max(30, Math.round(maxHp * 0.35)),
        qi: Math.round(maxQi * 0.5),
      };
      story.moonBridge.assassinDefeatCount = (story.moonBridge.assassinDefeatCount || 0) + 1;
      notice = { text: '夜影身法极快暂退桥头，见闪现即踏影避斩！', tone: 'warn' };
    }
  }

  // =========================================================================
  // 11. FERRY DECK CONSEQUENCE AMBUSH (ferry-remnant) — Wave 6 13th Enemy
  // =========================================================================
  else if (enemyId === 'ferry-remnant') {
    if (result === 'win') {
      story.ferry.remnantDefeated = true;
      const g1 = addItem(inventory, 'stone', 3, 'bag', '江雾残煞');
      if (g1.ok) inventory = g1.inventory;
      gainXp(50);

      journal = addRecord(journal, {
        id: 'ferry-remnant-win',
        title: '甲板斩煞',
        tag: '破雾启航',
        location: '渡舟甲板',
        outcome: '启航前于红帆甲板斩退江雾残煞，江路畅通。',
        summary: '甲板骤遇江雾残煞，斩退后江路复通。',
      });
      journal = upsertAgreement(journal, {
        id: 'river-departure',
        title: '临江启程',
        tag: '雾散可航',
        issuer: '渡舟船主',
        location: '渡舟甲板',
        items: [],
        nextStep: '告知船主扬帆过江。',
        summary: '江雾残煞既已伏诛，红帆甲板重归澄明，告知船主即可顺风启航进入终幕。',
      });
      journal = setTrackedAgreement(journal, 'river-departure');
      notice = { text: '斩退江雾残煞！江雾顿散，请告知船主扬帆启航！', tone: 'good' };
    } else {
      const retreat = DEFAULT_SPAWNS['ferry-deck']?.default || { x: 460, y: 510, facing: 1 };
      heroPatch = {
        x: retreat.x,
        y: retreat.y,
        facing: retreat.facing,
        hp: isChallenge ? Math.max(35, Math.round(maxHp * 0.45)) : maxHp,
        qi: isChallenge ? Math.round(maxQi * 0.6) : maxQi,
      };
      story.ferry.remnantDefeatCount = (story.ferry.remnantDefeatCount || 0) + 1;
      notice = { text: isChallenge
        ? '暂退船舱稳息，调息重整后可再战江雾残煞。'
        : '已在舱内调息。找船主再战，侧身避开水箭。', tone: 'warn' };
    }
  }

  story.mainStage = computeMainStage(story, cultivation);

  return {
    story: deepFreeze(story),
    inventory,
    journal,
    cultivation,
    heroPatch,
    notice,
    autoSave: true,
  };
}
