// Old Shrine (荒郊旧祠) 3-Lantern Water-Level Alignment Puzzle & Old Shrine questline (旧祠镇水).
// Pure functions, zero DOM, zero Three.js.
// Coupled GF(2) toggle matrix:
//   left  -> toggles [0, 1]
//   mid   -> toggles [0, 1, 2]
//   right -> toggles [1, 2]
// Initial state: [true, false, true]. Unique minimal solution: toggle left, mid, right (any order) -> [true, true, true].

import { addItem, countItem, countUsableItem, removeItemByDef } from '../inventory.js';
import { addRecord, completeAgreement, setTrackedAgreement, upsertAgreement } from '../journal.js';
import { addCultivationXp } from '../cultivation.js';
import { cloneValue } from '../rules.js';
import {
  buildChoiceResult,
  buildInteraction,
  bumpAffinity,
  choice,
  ensureWave3Story,
  getAffinityTag,
  safeUnlockCompanion,
  unlockScenes,
} from './story-schema.js';

export const SHRINE_INITIAL_LANTERNS = Object.freeze([true, false, true]);

const LANTERN_MASK = Object.freeze({
  'lantern-left': Object.freeze([true, true, false]),
  'lantern-mid': Object.freeze([true, true, true]),
  'lantern-right': Object.freeze([false, true, true]),
});

const LANTERN_NAMES = Object.freeze({
  'lantern-left': '左石灯',
  'lantern-mid': '中石灯',
  'lantern-right': '右石灯',
});

export function isShrineSolved(lanterns) {
  return Array.isArray(lanterns) && lanterns.length === 3 && lanterns[0] && lanterns[1] && lanterns[2];
}

export function toggleShrineLantern(lanterns, lanternId) {
  const mask = LANTERN_MASK[lanternId];
  if (!mask || !Array.isArray(lanterns) || lanterns.length !== 3) {
    return [true, false, true];
  }
  return [
    mask[0] ? !lanterns[0] : lanterns[0],
    mask[1] ? !lanterns[1] : lanterns[1],
    mask[2] ? !lanterns[2] : lanterns[2],
  ];
}

export function formatShrineStatus(lanterns) {
  const arr = Array.isArray(lanterns) && lanterns.length === 3 ? lanterns : SHRINE_INITIAL_LANTERNS;
  const lit = arr.filter(Boolean).length;
  return {
    lanterns: [...arr],
    litCount: lit,
    solved: lit === 3,
    statusText: arr.map((v) => (v ? '明' : '灭')).join('·'),
    tag: lit === 3 ? '三灯齐明' : `已明${lit}盏`,
  };
}

export function getShrineInteraction(state, hotspotId) {
  const { story, inventory, hero } = state;
  const sh = story.shrine;
  const sq = story.sideQuests.shrineWater;
  const status = formatShrineStatus(sh.lanterns);

  if (hotspotId === 'shrine-guard') {
    const canClaimCharm = sh.solved && sh.golemStatus === 'cleared' && !sh.waterCharmObtained;
    let line;
    if (sh.waterCharmObtained) {
      line = '“镇水玉符已交付于你。潭口水煞猖獗，进了雾潭古洞，玉符自会震碎妖将护身水盾。”';
    } else if (canClaimCharm) {
      line = '“三灯归位，石傀也已安息！老朽守了半辈子的镇水玉符，正该交予你去平雾潭水患。”';
    } else if (sh.solved && sh.golemStatus !== 'cleared') {
      line = '“好手段，三灯齐明了！可门前石傀还醒着，力破岩盾或拓古碑安抚皆可过关。”';
    } else if (!sh.guardTalked) {
      line = '“止步！近来雾潭水煞外涌，祠内三座石灯错位，连镇祠石傀都惊醒了。你能帮老朽复阵么？”';
    } else {
      line = `“三灯眼下呈「${status.statusText}」。左灯牵中，中灯牵三，右灯牵中，三灯齐明方能归位。”`;
    }

    const choices = [];
    if (canClaimCharm) {
      choices.push(
        choice({
          id: 'claim-water-charm',
          label: '接镇水符',
          sublabel: '得镇水玉符',
          tag: '阵宝',
          detail: '接过镇水玉符，开启雾潭古洞入口并削弱妖将水盾。',
        }),
      );
    } else if (!sh.waterCharmObtained) {
      choices.push(
        choice({
          id: 'ask-array',
          label: '细问灯阵',
          sublabel: '三灯联掣法',
          tag: '解阵',
          detail: '向守祠老卒讨教三座石灯的联动规律与潭患根源。',
          done: sh.guardTalked,
        }),
      );
      if (sh.solved && !sh.waterCharmObtained && sh.golemStatus !== 'cleared') {
        choices.push(
          choice({
            id: 'ask-golem',
            label: '问石傀弱点',
            sublabel: '破岩盾之法',
            tag: '弱点',
            detail: '打听石傀周期岩盾弱点，金系、枪术或引雷符可破。',
          }),
        );
      }
    }

    choices.push(
      choice({
        id: 'leave',
        label: '暂且告退',
        sublabel: '察看旧祠',
        tag: '作罢',
        detail: '转身察看祠内三座石灯、古碑与石傀守卫。',
      }),
    );

    return buildInteraction({
      hotspotId: 'shrine-guard',
      title: '守祠老卒',
      speaker: '守祠老卒',
      portraitKey: 'shrineGuard',
      affinityTag: getAffinityTag(story, 'shrineGuard'),
      tag: sh.waterCharmObtained ? '已授玉符' : status.tag,
      line,
      shrineState: status,
      choices,
    });
  }

  if (hotspotId === 'lantern-left' || hotspotId === 'lantern-mid' || hotspotId === 'lantern-right') {
    const idx = hotspotId === 'lantern-left' ? 0 : hotspotId === 'lantern-mid' ? 1 : 2;
    const isLit = sh.lanterns[idx];
    const linkDesc =
      hotspotId === 'lantern-left'
        ? '转动左石灯会同时切换左灯与中灯明灭。'
        : hotspotId === 'lantern-mid'
          ? '转动中石灯会同时切换左、中、右三灯明灭。'
          : '转动右石灯会同时切换中灯与右灯明灭。';

    const choices = [];
    if (!sh.solved) {
      choices.push(
        choice({
          id: 'toggle-lantern',
          label: isLit ? '旋灭石灯' : '旋亮石灯',
          sublabel: `当前${status.statusText}`,
          tag: '调灯',
          detail: linkDesc,
        }),
      );
      const hasWaterRoot = Boolean(hero?.aptitude?.roots?.[2] > 0);
      if (sh.steleRubbed && hasWaterRoot) {
        choices.push(
          choice({
            id: 'resonate-water-array',
            label: '水灵引阵',
            sublabel: '依古碑直解',
            tag: '灵根',
            detail: '凭水灵根与所拓碑文引动水脉，三灯一次齐明。',
          }),
        );
      }
      choices.push(
        choice({
          id: 'reset-lanterns',
          label: '重置灯位',
          sublabel: '归初明灭明',
          tag: '复原',
          detail: '将三座石灯复原为初始明灭状态，重新推演。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'leave',
        label: '收手退开',
        sublabel: '再看灯阵',
        tag: '作罢',
        detail: '退开一步细看三座石灯与水纹呼应。',
      }),
    );

    return buildInteraction({
      hotspotId,
      title: LANTERN_NAMES[hotspotId],
      speaker: LANTERN_NAMES[hotspotId],
      tag: sh.solved ? '三灯齐明' : isLit ? '青焰微明' : '灯芯已暗',
      line: sh.solved
        ? '三座石灯青金焰火齐燃，地面水阵符纹连成一线，指向深处潭口。'
        : `${LANTERN_NAMES[hotspotId]}眼下${isLit ? '正燃着青光' : '寂然未亮'}，三灯灯势为「${status.statusText}」。`,
      shrineState: status,
      choices,
    });
  }

  if (hotspotId === 'ancient-stele') {
    const fragTaken = Boolean(story.scrollFrags?.ancientStele);
    const choices = [];
    if (!sh.steleRubbed) {
      choices.push(
        choice({
          id: 'rub-stele',
          label: '拓印水纹',
          sublabel: '得水阵碑拓',
          tag: '拓碑',
          detail: '记下镇水古碑纹路，可用于安抚石傀或印证灯阵。',
        }),
      );
    }
    if (!fragTaken) {
      choices.push(
        choice({
          id: 'search-shrine-frag',
          label: '取碑龛残卷',
          sublabel: '得传法残卷',
          tag: '残卷',
          detail: '自旧祠古碑下石龛取出传法残卷，可交传法书院。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'leave',
        label: '合卷离开',
        sublabel: '查看旧祠',
        tag: '作罢',
        detail: '收起思绪，回到旧祠庭中继续探查。',
      }),
    );

    return buildInteraction({
      hotspotId: 'ancient-stele',
      title: '旧祠古碑',
      speaker: '镇水古碑',
      tag: sh.steleRubbed ? '已录碑文' : '苍苔古刻',
      line: '碑面刻着旧祠水阵口诀：“左牵中，中牵三，右牵中；三灯齐明水脉定，寒石映纹傀心平。”',
      shrineState: status,
      choices,
    });
  }

  if (hotspotId === 'golem') {
    if (sh.golemStatus === 'cleared') {
      return buildInteraction({
        hotspotId: 'golem',
        title: '静默石傀',
        speaker: '石傀守卫',
        tag: '已归沉寂',
        line: '石傀已收起双臂静立祠侧，再无阻拦之意。',
        shrineState: status,
        choices: [
          choice({
            id: 'leave',
            label: '拱手离开',
            sublabel: '前路通畅',
            tag: '前行',
            detail: '绕过石傀，向守祠老卒复命或赴雾潭古洞。',
          }),
        ],
      });
    }

    const stones = countUsableItem(inventory, 'stone', 'bag');
    const coldStones = countUsableItem(inventory, 'cold_stone', 'bag');
    const canPacify = sh.solved && sh.steleRubbed && (coldStones >= 1 || stones >= 1);
    const hasArt = Boolean(story.lesson.learnedArtId);

    const choices = [
      choice({
        id: 'fight-golem',
        label: '迎战石傀',
        sublabel: '破岩盾实战',
        tag: '交手',
        detail: '正面力战石傀守卫，善用金系、枪术或引雷符破盾。',
        disabled: !hasArt,
        disabledReason: '尚未习得术法，难敌石傀守卫。',
      }),
      choice({
        id: 'pacify-golem',
        label: '依碑安傀',
        sublabel: coldStones >= 1 ? '耗一寒潭石' : '耗一枚灵石',
        tag: '智解',
        detail: '借三灯齐明与古碑水纹安抚石傀核心，免于硬拼。',
        disabled: !canPacify,
        disabledReason: !sh.solved
          ? '须先令三座石灯齐明。'
          : !sh.steleRubbed
            ? '须先拓印旧祠古碑水纹。'
            : '随身缺少寒潭石或灵石嵌芯。',
      }),
      choice({
        id: 'leave',
        label: '暂且退步',
        sublabel: '整备再试',
        tag: '作罢',
        detail: '先去解三灯阵或备齐引雷符，稍后再来应对。',
      }),
    ];

    return buildInteraction({
      hotspotId: 'golem',
      title: '石傀守卫',
      speaker: '石傀守卫',
      tag: sh.golemStatus === 'retreated' ? '岩盾重聚' : '轰鸣拦路',
      line:
        sh.golemStatus === 'retreated'
          ? '石傀重新凝起厚重岩盾，双目青光沉沉扫视旧祠台阶。'
          : '一尊高大的青岩石傀横亘在旧祠后阶，周身浮现护体岩盾，拦住通往雾潭的石道。',
      shrineState: status,
      choices,
    });
  }

  return null;
}

export function applyShrineChoice(state, hotspotId, choiceId) {
  let story = ensureWave3Story(state.story);
  let inventory = state.inventory;
  let journal = state.journal;
  let cultivation = state.cultivation;
  let noticeText = '';
  let noticeTone = 'good';
  let keepDialogOpen = false;

  const sh = story.shrine;
  const sq = story.sideQuests.shrineWater;

  if (hotspotId === 'shrine-guard') {
    if (choiceId === 'ask-array') {
      sh.guardTalked = true;
      sq.accepted = true;
      sq.stage = Math.max(sq.stage, 1);
      bumpAffinity(story, 'shrineGuard', 1);
      journal = upsertAgreement(journal, {
        id: 'shrine-water',
        title: '旧祠镇水',
        tag: '三灯水阵',
        issuer: '守祠老卒',
        location: '荒郊旧祠',
        items: [],
        nextStep: '令三灯齐明并平息石傀。',
        summary: '守祠老卒告知三灯联动规律：左牵中、中牵三、右牵中。三灯齐明并平息石傀后，可领镇水玉符。',
      });
      journal = setTrackedAgreement(journal, 'shrine-water');
      noticeText = '记下三灯联掣之法，可动手调灯。';
      keepDialogOpen = true;
    } else if (choiceId === 'ask-golem') {
      noticeText = '金系、御枪与引雷符最善击碎岩盾。';
      noticeTone = 'info';
      keepDialogOpen = true;
    } else if (choiceId === 'claim-water-charm') {
      if (countItem(inventory, 'water_charm', 'all') === 0) {
        const added = addItem(inventory, 'water_charm', 1, 'bag', '守祠老卒');
        if (!added.ok) return buildChoiceResult({ ok: false, error: added.error });
        inventory = added.inventory;
      }
      sh.waterCharmObtained = true;
      sq.charmAwarded = true;
      sq.stage = 3;
      bumpAffinity(story, 'shrineGuard', 2);
      unlockScenes(story, ['mist-cave', 'moon-bridge']);
      if (cultivation) {
        cultivation = safeUnlockCompanion(cultivation, 'shrineGuard');
        cultivation = addCultivationXp(cultivation, 40).cultivation;
      }
      journal = completeAgreement(journal, 'shrine-water', {
        id: 'shrine-water',
        title: '旧祠镇水',
        tag: '得镇水符',
        location: '荒郊旧祠',
        outcome: '重排三灯阵并平石傀，获赠镇水玉符。',
        summary: '在荒郊旧祠复原三灯水位阵并平息石傀守卫，守祠老卒郑重相赠镇水玉符，雾潭古洞入口随之显露。',
      });
      journal = upsertAgreement(journal, {
        id: 'mist-pacify',
        title: '雾潭平患',
        tag: '赴雾潭洞',
        issuer: '守祠老卒',
        location: '雾潭古洞',
        items: ['water_charm'],
        nextStep: '携玉符入雾潭平息水患。',
        summary: '既得镇水玉符，可从旧祠后道踏入雾潭古洞，清剿水煞灵蛇并直面深潭雾潭妖将。',
      });
      journal = setTrackedAgreement(journal, 'mist-pacify');
      noticeText = '获赠镇水玉符，雾潭古洞石道已开！';
    }
  } else if (
    (hotspotId === 'lantern-left' || hotspotId === 'lantern-mid' || hotspotId === 'lantern-right') &&
    (choiceId === 'toggle-lantern' || choiceId === 'reset-lanterns' || choiceId === 'resonate-water-array')
  ) {
    if (choiceId === 'reset-lanterns') {
      sh.lanterns = [...SHRINE_INITIAL_LANTERNS];
      noticeText = '三座石灯已复原为初始明灭状态。';
      noticeTone = 'info';
      keepDialogOpen = true;
    } else if (choiceId === 'resonate-water-array') {
      sh.lanterns = [true, true, true];
      sh.solved = true;
      sq.lanternsSolved = true;
      sq.stage = Math.max(sq.stage, sh.golemStatus === 'cleared' ? 2 : 1);
      unlockScenes(story, ['mist-cave']);
      if (cultivation) {
        cultivation = addCultivationXp(cultivation, 25).cultivation;
      }
      noticeText = '水灵应纹，三座石灯瞬间齐明！';
      keepDialogOpen = false;
    } else {
      sh.lanterns = toggleShrineLantern(sh.lanterns, hotspotId);
      const nextStatus = formatShrineStatus(sh.lanterns);
      if (nextStatus.solved) {
        sh.solved = true;
        sq.lanternsSolved = true;
        sq.stage = Math.max(sq.stage, sh.golemStatus === 'cleared' ? 2 : 1);
        unlockScenes(story, ['mist-cave']);
        if (cultivation) {
          cultivation = addCultivationXp(cultivation, 25).cultivation;
        }
        journal = addRecord(journal, {
          id: 'shrine-lantern-solved',
          title: '三灯归位',
          tag: '破水位阵',
          location: '荒郊旧祠',
          outcome: '三座石灯齐明，旧祠镇水阵重开。',
          summary: '依三灯联掣之理调匀青焰，荒郊旧祠镇水阵重现微光，通往雾潭古洞的石道显露。',
        });
        noticeText = '三灯齐明，镇水阵纹连成一线！';
        keepDialogOpen = false;
      } else {
        noticeText = `石灯转为「${nextStatus.statusText}」。`;
        noticeTone = 'info';
        keepDialogOpen = true;
      }
    }
  } else if (hotspotId === 'ancient-stele' && choiceId === 'rub-stele') {
    sh.steleRubbed = true;
    story.grotto.unlocked = true;
    story.sideQuests.hiddenGrotto.unlocked = true;
    unlockScenes(story, ['hidden-grotto']);
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 15).cultivation;
    }
    noticeText = '拓得水阵碑文，并察觉灵脉秘窟暗道线索！';
    keepDialogOpen = false;
  } else if (hotspotId === 'ancient-stele' && choiceId === 'search-shrine-frag') {
    const added = addItem(inventory, 'scroll_frag', 1, 'bag', '荒郊旧祠古碑');
    if (!added.ok) return buildChoiceResult({ ok: false, error: added.error });
    inventory = added.inventory;
    story.scrollFrags.ancientStele = true;
    unlockScenes(story, ['academy-hall']);
    noticeText = '从旧祠古碑石龛取出「传法残卷」！';
    keepDialogOpen = true;
  } else if (hotspotId === 'golem' && choiceId === 'fight-golem') {
    return buildChoiceResult({
      ok: true,
      combatTrigger: { mode: 'encounter', enemyId: 'golem' },
      keepDialogOpen: false,
    });
  } else if (hotspotId === 'golem' && choiceId === 'pacify-golem') {
    const useCold = countUsableItem(inventory, 'cold_stone', 'bag') >= 1;
    const paid = removeItemByDef(inventory, useCold ? 'cold_stone' : 'stone', 1, 'bag');
    if (!paid.ok) {
      return buildChoiceResult({ ok: false, error: '随身缺少寒潭石或灵石。' });
    }
    inventory = paid.inventory;
    sh.golemStatus = 'cleared';
    sh.golemResolution = 'pacify';
    sq.golemCleared = true;
    sq.stage = Math.max(sq.stage, 2);
    unlockScenes(story, ['mist-cave']);
    bumpAffinity(story, 'shrineGuard', 1);
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 35).cultivation;
    }
    journal = addRecord(journal, {
      id: 'shrine-golem-pacify',
      title: '依碑安傀',
      tag: '智平石傀',
      location: '荒郊旧祠',
      outcome: '借三灯水纹与灵石安抚石傀，免于苦战。',
      summary: '在荒郊旧祠齐明三灯并拓碑印证后，嵌入灵石安抚镇祠石傀核心，令其自行退守归位。',
    });
    journal = upsertAgreement(journal, {
      id: 'shrine-water',
      title: '旧祠镇水',
      tag: '可领玉符',
      issuer: '守祠老卒',
      location: '荒郊旧祠',
      items: [],
      nextStep: '向守祠老卒领取镇水符。',
      summary: '三灯已明、石傀已平，前往守祠老卒身前复命即可领得镇水玉符。',
    });
    noticeText = '石傀应纹退守，可向守祠老卒领玉符。';
  } else {
    return buildChoiceResult({ ok: false, error: '无效的旧祠操作。' });
  }

  return buildChoiceResult({
    ok: true,
    story,
    inventory,
    journal,
    cultivation,
    notice: noticeText ? { text: noticeText, tone: noticeTone } : null,
    keepDialogOpen,
  });
}
