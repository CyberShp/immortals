// Wave 5 scenes interactions & choice resolvers:
// medicinal-valley (药王幽谷: Side Quest 11 《幽谷采药》 -> heart-spring & jiuzhuan_pill)
// moon-bridge (断桥古渡: Side Quest 12 《断桥听琴》 -> Guqin 4-Beat Puzzle & night shadow-assassin -> star_pendant).
// Zero DOM, zero Three.js. Every UI label <=6, tag <=4, sublabel <=8, detail/reason/nextStep <=25.

import { addCultivationXp, unlockHeartMethod } from '../cultivation.js';
import { addItem, countItem, countUsableItem, removeItemByDef } from '../inventory.js';
import { addRecord, completeAgreement, setTrackedAgreement, upsertAgreement } from '../journal.js';
import { isNpcActiveAt } from '../clock.js';
import {
  buildChoiceResult,
  buildInteraction,
  bumpAffinity,
  choice,
  ensureWave3Story,
  getAffinityTag,
  recordNpcMet,
  unlockScenes,
} from './story-schema.js';
import { NPC_SCHEDULES, isGatherNodeReady } from './world-graph.js';

function turnsUntilSlot(currentSlot, targetSlot) {
  const order = ['morning', 'noon', 'dusk', 'night'];
  const cur = order.indexOf(currentSlot || 'morning');
  const tgt = order.indexOf(targetSlot);
  if (cur < 0 || tgt < 0) return 1;
  return (tgt - cur + 4) % 4 || 4;
}

export function getWave5Interaction(state, hotspotId) {
  const { story, inventory } = state;
  const clock = state.clock || { day: 1, slot: 'morning', totalTurns: 0 };
  const val = story.valley || {};
  const mb = story.moonBridge || {};
  const hasArt = Boolean(story.lesson.learnedArtId);
  const redLotusCount = countUsableItem(inventory, 'red_lotus', 'bag');

  // =========================================================================
  // 15. MEDICINAL VALLEY (药王幽谷) — Side Quest 11 《幽谷采药》
  // =========================================================================
  if (hotspotId === 'valley-hermit') {
    let line;
    if (val.heartSpringAwarded) {
      line = '“《青木回春诀》与九转凝气丹丹方皆已相授。灵泉药鼎随时借你炼丹调息，望你过江后平安顺遂！”';
    } else if (redLotusCount >= 1) {
      line = '“咦！这竟是东崖灵根「九叶赤莲」！交予老朽试药，我便把压箱底的《青木回春诀》与九转丹方尽数传你！”';
    } else if (!val.metHermit) {
      line = '“稀客呀！幽谷东崖生着珍稀「九叶赤莲」，偏被碧瘴毒蟾盘踞。若能采回一朵，我以回春心法与九转仙丹相报！”';
    } else if (val.toadStatus !== 'cleared') {
      line = '“碧瘴毒蟾会吐毒潭，切忌久立绿瘴之中！善用踏影步绕行，或备安神草包与竹心露亦可引退。”';
    } else {
      line = '“毒蟾既退，快去东崖采一朵「九叶赤莲」回来，老朽这就传你《青木回春诀》与九转凝气丹！”';
    }

    const choices = [];
    if (!val.metHermit && !val.heartSpringAwarded) {
      choices.push(
        choice({
          id: 'accept-valley-quest',
          label: '应承采莲',
          sublabel: '接幽谷采药托',
          tag: '采药',
          detail: '应承替隐世药叟采回九叶赤莲，换取第四门回春心法。',
        }),
      );
    }
    if (!val.heartSpringAwarded) {
      choices.push(
        choice({
          id: 'deliver-red-lotus',
          label: '献九叶莲',
          sublabel: '得回春诀九转丹',
          tag: '传法',
          detail: '交一朵九叶赤莲，解《青木回春诀》并获九转凝气丹！',
          disabled: redLotusCount < 1,
          disabledReason: '行囊尚缺九叶赤莲，须先化解毒蟾后采摘。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'rest',
        label: '借药茶歇',
        sublabel: '回满气血灵气',
        tag: '休整',
        detail: '饮一盏药叟泡的清灵草茶，不耗时段回满状态。',
      }),
      choice({
        id: 'leave',
        label: '拱手辞别',
        sublabel: '留步幽谷',
        tag: '作罢',
        detail: '辞别隐世药叟，在药王幽谷探看药鼎与赤莲。',
      }),
    );

    return buildInteraction({
      hotspotId: 'valley-hermit',
      title: '隐世药叟',
      speaker: '隐世药叟',
      portraitKey: 'valleyHermit',
      affinityTag: getAffinityTag(story, 'valleyHermit'),
      tag: val.heartSpringAwarded ? '已传回春' : '幽谷药师',
      line,
      choices,
    });
  }

  if (hotspotId === 'venom-toad') {
    if (val.toadStatus === 'cleared') {
      return buildInteraction({
        hotspotId: 'venom-toad',
        title: '澄明苔石',
        speaker: '静谧石台',
        tag: '毒蟾已退',
        line: '碧瘴毒蟾已潜回深潭不再作祟，石台周遭毒雾散尽，赤莲清香扑鼻。',
        choices: [
          choice({
            id: 'leave',
            label: '采莲去罢',
            sublabel: '前路通畅',
            tag: '前行',
            detail: '绕过石台前往采摘九叶赤莲，或赴灵泉药鼎炼丹。',
          }),
        ],
      });
    }

    const canCalm =
      countUsableItem(inventory, 'remedy', 'bag') >= 1 &&
      countUsableItem(inventory, 'bamboo_dew', 'bag') >= 1;

    return buildInteraction({
      hotspotId: 'venom-toad',
      title: '碧瘴毒蟾',
      speaker: '碧瘴毒蟾',
      tag: val.toadStatus === 'retreated' ? '毒囊鼓胀' : '盘踞莲崖',
      line: '一只硕大的碧瘴毒蟾盘踞在赤莲崖前，鼓胀毒囊随时准备吐出碧绿毒潭！善用踏影步远离地面毒潭！',
      choices: [
        choice({
          id: 'fight-toad',
          label: '迎战毒蟾',
          sublabel: '避毒潭实战',
          tag: '交手',
          detail: '正面击退碧瘴毒蟾，切忌踩入脚下绿色毒潭区域！',
          disabled: !hasArt,
          disabledReason: '尚未习得术法，难敌碧瘴毒蟾。',
        }),
        choice({
          id: 'calm-toad',
          label: '草露驱瘴',
          sublabel: '耗草包与竹露',
          tag: '智解',
          detail: '以安神草包配竹心露洒散谷雾，令毒蟾沉眠退让。',
          disabled: !canCalm,
          disabledReason: '需同时携带安神草包与竹心露各一份。',
        }),
        choice({
          id: 'leave',
          label: '暂避毒雾',
          sublabel: '先作整备',
          tag: '作罢',
          detail: '暂退一步，可先回药鼎调息或备好同道助战。',
        }),
      ],
    });
  }

  if (hotspotId === 'rare-herb-node') {
    if (val.toadStatus !== 'cleared') {
      return buildInteraction({
        hotspotId: 'rare-herb-node',
        title: '九叶赤莲',
        speaker: '赤莲灵株',
        tag: '毒蟾盘踞',
        line: '石崖缝隙盛放着一株火红晶莹的「九叶赤莲」，但碧瘴毒蟾正守在近前虎视眈眈。',
        choices: [
          choice({
            id: 'leave',
            label: '先退毒蟾',
            sublabel: '不可强采',
            tag: '作罢',
            detail: '须先击退或以草露引退碧瘴毒蟾，方可采莲。',
          }),
        ],
      });
    }

    const ready = isGatherNodeReady(story, clock, 'rare-herb-node');
    const choices = [];
    if (ready) {
      choices.push(
        choice({
          id: 'harvest-red-lotus',
          label: '采九叶莲',
          sublabel: '得一株赤莲',
          tag: '采药',
          detail: '小心采下一株九叶赤莲，可赠药叟或炼九转凝气丹。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'leave',
        label: '暂且离开',
        sublabel: '探访幽谷',
        tag: '作罢',
        detail: '离开赤莲崖，隔两时段后灵根还会再抽新蕾。',
      }),
    );

    return buildInteraction({
      hotspotId: 'rare-herb-node',
      title: '九叶赤莲',
      speaker: '赤莲灵株',
      tag: ready ? '灵莲盛放' : '待抽新蕾',
      line: ready
        ? '碧瘴已散，九叶赤莲在谷雾中流转赤霞，正是炼制九转凝气丹的绝世主药！'
        : '崖上刚采过一朵九叶赤莲，须待两时段灵泉滋养后方再开花。',
      choices,
    });
  }

  if (hotspotId === 'herb-pool') {
    return buildInteraction({
      hotspotId: 'herb-pool',
      title: '灵泉药鼎',
      speaker: '幽谷药鼎',
      tag: '炼丹灵泉',
      line: '碧玉药池旁架着一口古朴青铜药鼎，泉气氤氲，既可就地炼丹（含九转凝气丹），亦可临泉吐纳。',
      choices: [
        choice({
          id: 'open-craft',
          label: '药鼎炼丹',
          sublabel: '可炼九转凝气丹',
          tag: '炼丹',
          detail: '打开炼丹画符面板，集齐赤莲灵草寒石可炼九转丹！',
        }),
        choice({
          id: 'pool-soak',
          label: '灵泉吐纳',
          sublabel: '进一时增四十元',
          tag: '吐纳',
          detail: '借幽谷灵泉药气吐纳一时段，增四十灵元并回满状态。',
        }),
        choice({
          id: 'leave',
          label: '退离药鼎',
          sublabel: '继续探谷',
          tag: '作罢',
          detail: '收势离开药鼎，去拜访隐世药叟或采摘灵莲。',
        }),
      ],
    });
  }

  // =========================================================================
  // 16. MOON BRIDGE (断桥古渡) — Side Quest 12 《断桥听琴》
  // =========================================================================
  if (hotspotId === 'zither-cultivator') {
    const activeNow = isNpcActiveAt(NPC_SCHEDULES['zither-cultivator'].slots, clock);
    if (!activeNow) {
      return buildInteraction({
        hotspotId: 'zither-cultivator',
        title: '断桥琴位',
        speaker: '空置石栏',
        tag: '暮夜方至',
        line: '白日里断桥空寂，青石琴台旁留着一张字笺：“暮霭沉桥、明月照水时，抚琴候知音。”',
        choices: [
          choice({
            id: 'wait-to-dusk',
            label: '候至暮时',
            sublabel: '静待琴修现身',
            tag: '候时',
            detail: '倚桥听水静候至暮时，与断桥琴修共听五音。',
          }),
          choice({
            id: 'leave',
            label: '日后再来',
            sublabel: '先访他处',
            tag: '作罢',
            detail: '暂离断桥古渡，待暮色或入夜再来听琴。',
          }),
        ],
      });
    }

    let line;
    if (mb.assassinDefeated) {
      line = '“幽影剑客既已惊遁，断桥重归清朗。星辉佩与我之琴意皆赠予你，祝小友过江前程如月朗照！”';
    } else if (mb.zitherSolved) {
      line =
        clock.slot === 'night'
          ? '“五音余韵正引动桥畔杀机！幽影剑客已现身暗处，小友务须提防其瞬移背刺！”'
          : '“好一曲五音共鸣！星辉佩已归你，不过子夜时分常有幽影剑客窥桥，可愿留待入夜一并清剿？”';
    } else {
      line = '“暮江月白，幸遇知音！若能依我四拍五音律动共鸣两段古琴，这枚减冷省气的「星辉佩」便赠予小友。”';
    }

    const choices = [
      choice({
        id: 'start-zither',
        label: mb.zitherSolved ? '再奏古琴' : '古琴共鸣',
        sublabel: '五音四拍两段',
        tag: '抚琴',
        detail: '按宫商角徵羽（1-5键）合奏两段四拍，赢取星辉佩！',
        done: Boolean(mb.zitherSolved),
      }),
    ];
    if (mb.zitherSolved && !mb.assassinDefeated && clock.slot !== 'night') {
      choices.push(
        choice({
          id: 'wait-to-night',
          label: '候至子夜',
          sublabel: '引出幽影剑客',
          tag: '候夜',
          detail: '静坐断桥候至子夜，正面迎战暗中窥伺的幽影剑客。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'ask-assassin-tip',
        label: '问夜影讯',
        sublabel: '破瞬移伏击诀',
        tag: '指点',
        detail: '请教琴修如何应对幽影剑客瞬移背刺与五镖扇射。',
      }),
      choice({
        id: 'leave',
        label: '拱手听风',
        sublabel: '漫步断桥',
        tag: '作罢',
        detail: '辞别断桥琴修，在古渡石桥凭栏赏月。',
      }),
    );

    return buildInteraction({
      hotspotId: 'zither-cultivator',
      title: '断桥琴修',
      speaker: '断桥琴修',
      portraitKey: 'zitherCultivator',
      affinityTag: getAffinityTag(story, 'zitherCultivator'),
      tag: mb.assassinDefeated ? '断桥知音' : mb.zitherSolved ? '夜影将至' : '暮夜抚琴',
      line,
      choices,
    });
  }

  if (hotspotId === 'zither-stone') {
    const canPlay = isNpcActiveAt(NPC_SCHEDULES['zither-cultivator'].slots, clock) || mb.zitherSolved;
    const choices = [];
    if (canPlay) {
      choices.push(
        choice({
          id: 'start-zither',
          label: '抚琴共鸣',
          sublabel: '五音四拍谜题',
          tag: '抚琴',
          detail: '轻抚石台古琴，按1-5键奏响两段五音共鸣。',
        }),
      );
    } else {
      choices.push(
        choice({
          id: 'wait-to-dusk',
          label: '倚台候暮',
          sublabel: '进至暮时听琴',
          tag: '候时',
          detail: '倚石台观江候至暮时，等待断桥琴修携琴赴约。',
        }),
      );
    }
    if (mb.zitherSolved && !mb.assassinDefeated && clock.slot !== 'night') {
      choices.push(
        choice({
          id: 'wait-to-night',
          label: '静候子夜',
          sublabel: '引夜影现身',
          tag: '候夜',
          detail: '在石台调息候至子夜，迎击潜伏断桥的幽影剑客。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'leave',
        label: '收手起身',
        sublabel: '离开石台',
        tag: '作罢',
        detail: '离开古琴石台，前往渡口或荒郊旧祠。',
      }),
    );

    return buildInteraction({
      hotspotId: 'zither-stone',
      title: '古琴青石',
      speaker: '抚琴石台',
      tag: mb.zitherSolved ? '余韵未绝' : '五音石刻',
      line: canPlay
        ? '青石琴台摆着一张古拙七弦琴，石面刻有「宫·商·角·徵·羽」五音徽位，随月色微亮。'
        : '青石琴台刻着「宫·商·角·徵·羽」五音徽位，白日寂静无声，待暮色降临琴修便会到来。',
      choices,
    });
  }

  if (hotspotId === 'shadow-assassin') {
    if (mb.assassinDefeated) {
      return buildInteraction({
        hotspotId: 'shadow-assassin',
        title: '月下断桥',
        speaker: '清静桥头',
        tag: '夜影已退',
        line: '幽影剑客已在月色下狼狈远遁，断桥水波泛起碎银般的静谧微光。',
        choices: [
          choice({
            id: 'leave',
            label: '踏月而归',
            sublabel: '断桥清朗',
            tag: '前行',
            detail: '断桥暗影已除，可回访琴修或前往临江渡口。',
          }),
        ],
      });
    }

    const readyNight = clock.slot === 'night' && Boolean(mb.zitherSolved || mb.assassinUnlocked);
    return buildInteraction({
      hotspotId: 'shadow-assassin',
      title: '幽影剑客',
      speaker: '幽影剑客',
      tag: readyNight ? '子夜伏击' : '暗影潜伏',
      line: readyNight
        ? '黑衣蒙面的幽影剑客踏月现身断桥！双刃紫电微闪——其身法鬼魅，随时会瞬移至你身后疾斩！'
        : '断桥暗影似有杀机潜伏，唯完成五音古琴共鸣且入子夜时分方会现身。',
      choices: [
        choice({
          id: 'fight-assassin',
          label: '迎战夜影',
          sublabel: '破瞬移暗镖',
          tag: '决战',
          detail: '正面迎战幽影剑客，见暗影闪现即按Shift踏影！',
          disabled: !hasArt || !readyNight,
          disabledReason: !hasArt
            ? '尚未习得术法，不可贸然迎战。'
            : '须先解古琴共鸣且于子夜时分迎战。',
        }),
        choice({
          id: 'rest',
          label: '桥头稳息',
          sublabel: '回满气血灵气',
          tag: '休整',
          detail: '吸纳清冷月华稳住呼吸，回满全部气血与灵气。',
        }),
        choice({
          id: 'leave',
          label: '暂退几步',
          sublabel: '整备佩饰',
          tag: '作罢',
          detail: '暂退几步，可先佩好星辉佩与同道助战再决胜负。',
        }),
      ],
    });
  }

  return null;
}

export function applyWave5Choice(state, hotspotId, choiceId) {
  const story = ensureWave3Story(state.story);
  recordNpcMet(story, hotspotId);
  let inventory = state.inventory;
  let journal = state.journal;
  let cultivation = state.cultivation;
  const clock = state.clock || { day: 1, slot: 'morning', totalTurns: 0 };
  let clockAdvance = 0;
  let heroPatch = null;
  let noticeText = '';
  let noticeTone = 'good';
  let keepDialogOpen = false;

  if (choiceId === 'rest') {
    return buildChoiceResult({ restRecover: true });
  }
  if (choiceId === 'open-craft') {
    return buildChoiceResult({ story, openPanel: 'cultivation', cultivationTab: 'craft' });
  }
  if (choiceId === 'fight-toad') {
    return buildChoiceResult({
      story,
      combatTrigger: { mode: 'encounter', enemyId: 'venom-toad' },
    });
  }
  if (choiceId === 'fight-assassin') {
    return buildChoiceResult({
      story,
      combatTrigger: { mode: 'encounter', enemyId: 'shadow-assassin' },
    });
  }
  if (choiceId === 'start-zither') {
    story.moonBridge.metZither = true;
    story.sideQuests.moonZither.met = true;
    story.sideQuests.moonZither.stage = Math.max(story.sideQuests.moonZither.stage, 1);
    return buildChoiceResult({
      story,
      startZither: true,
      keepDialogOpen: false,
      autoSave: false,
    });
  }

  // MEDICINAL VALLEY
  if (hotspotId === 'valley-hermit' && choiceId === 'accept-valley-quest') {
    story.valley.metHermit = true;
    story.sideQuests.valleyHerb.accepted = true;
    story.sideQuests.valleyHerb.stage = Math.max(story.sideQuests.valleyHerb.stage, 1);
    bumpAffinity(story, 'valleyHermit', 1);
    unlockScenes(story, ['herb-slope', 'bamboo-woods']);
    journal = upsertAgreement(journal, {
      id: 'valley-herb',
      title: '幽谷采药',
      tag: '采九叶莲',
      issuer: '隐世药叟',
      location: '药王幽谷',
      items: ['red_lotus'],
      nextStep: '退毒蟾采九叶赤莲交药叟。',
      summary: '隐世药叟托你化解东崖碧瘴毒蟾并采回「九叶赤莲」，事成传授《青木回春诀》与九转凝气丹方。',
    });
    noticeText = '应承药叟之托！化解毒蟾后采九叶赤莲。';
    keepDialogOpen = true;
  } else if (hotspotId === 'valley-hermit' && choiceId === 'deliver-red-lotus') {
    const removed = removeItemByDef(inventory, 'red_lotus', 1, 'bag');
    if (!removed.ok) return buildChoiceResult({ ok: false, error: '行囊中尚缺九叶赤莲。' });
    inventory = removed.inventory;

    const pill = addItem(inventory, 'jiuzhuan_pill', 1, 'bag', '隐世药叟赠丹');
    if (pill.ok) inventory = pill.inventory;

    story.valley.metHermit = true;
    story.valley.heartSpringAwarded = true;
    story.sideQuests.valleyHerb.accepted = true;
    story.sideQuests.valleyHerb.lotusDelivered = true;
    story.sideQuests.valleyHerb.completed = true;
    story.sideQuests.valleyHerb.stage = 3;
    bumpAffinity(story, 'valleyHermit', 2);

    if (cultivation) {
      cultivation = unlockHeartMethod(cultivation, 'heart-spring');
      cultivation = addCultivationXp(cultivation, 45).cultivation;
    }

    journal = completeAgreement(journal, 'valley-herb', {
      id: 'valley-herb',
      title: '幽谷采药',
      tag: '得回春诀',
      location: '药王幽谷',
      outcome: '献九叶赤莲，得《青木回春诀》与九转凝气丹。',
      summary: '在药王幽谷采得九叶赤莲献与隐世药叟，获传第四心法《青木回春诀》并得九转凝气丹与丹方。',
    });
    journal = addRecord(journal, {
      id: 'valley-herb',
      title: '幽谷采药',
      tag: '得回春诀',
      location: '药王幽谷',
      outcome: '献九叶赤莲，得《青木回春诀》与九转凝气丹。',
      summary: '在药王幽谷采得九叶赤莲献与隐世药叟，获传第四心法《青木回春诀》并得九转凝气丹与丹方。',
    });
    noticeText = '解锁《青木回春诀》，获赠九转凝气丹！';
  } else if (hotspotId === 'venom-toad' && choiceId === 'calm-toad') {
    const s1 = removeItemByDef(inventory, 'remedy', 1, 'bag');
    if (!s1.ok) return buildChoiceResult({ ok: false, error: '行囊缺少安神草包。' });
    const s2 = removeItemByDef(s1.inventory, 'bamboo_dew', 1, 'bag');
    if (!s2.ok) return buildChoiceResult({ ok: false, error: '行囊缺少竹心露。' });
    inventory = s2.inventory;

    story.valley.toadStatus = 'cleared';
    story.valley.toadResolution = 'calm';
    story.sideQuests.valleyHerb.toadCleared = true;
    story.sideQuests.valleyHerb.stage = Math.max(story.sideQuests.valleyHerb.stage, 2);
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 35).cultivation;
    }
    journal = addRecord(journal, {
      id: 'valley-toad-calm',
      title: '草露驱蟾',
      tag: '智退毒蟾',
      location: '药王幽谷',
      outcome: '以安神草包配竹心露安抚碧瘴毒蟾，赤莲可采。',
      summary: '在药王幽谷巧妙混合安神草包与竹心露驱散瘴雾，碧瘴毒蟾沉眠退入深潭，九叶赤莲现已可采。',
    });
    noticeText = '草露清瘴，碧瘴毒蟾退入深潭！快采九叶赤莲！';
  } else if (hotspotId === 'rare-herb-node' && choiceId === 'harvest-red-lotus') {
    const added = addItem(inventory, 'red_lotus', 1, 'bag', '药王幽谷');
    if (!added.ok) return buildChoiceResult({ ok: false, error: added.error });
    inventory = added.inventory;
    story.valley.lotusHarvested = true;
    story.gathering['rare-herb-node'] = clock.totalTurns;
    noticeText = '采得珍稀主药「九叶赤莲」一株！';
  } else if (hotspotId === 'herb-pool' && choiceId === 'pool-soak') {
    story.valley.poolUsedTurn = clock.totalTurns + 1;
    clockAdvance = 1;
    heroPatch = { fullRestore: true };
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 40).cultivation;
    }
    noticeText = '幽谷灵泉吐纳一时段，灵元大增四十！';
  }

  // MOON BRIDGE
  else if ((hotspotId === 'zither-cultivator' || hotspotId === 'zither-stone') && choiceId === 'wait-to-dusk') {
    clockAdvance = turnsUntilSlot(clock.slot, 'dusk');
    heroPatch = { fullRestore: true };
    noticeText = '倚桥观水静候至暮时，断桥琴声渐起！';
  } else if ((hotspotId === 'zither-cultivator' || hotspotId === 'zither-stone') && choiceId === 'wait-to-night') {
    clockAdvance = turnsUntilSlot(clock.slot, 'night');
    heroPatch = { fullRestore: true };
    noticeText = '明月当空步入子夜，桥畔幽影剑客现身！';
  } else if (hotspotId === 'zither-cultivator' && choiceId === 'ask-assassin-tip') {
    story.moonBridge.metZither = true;
    noticeText = '见暗影闪现即按Shift踏影，佩星辉减冷更稳！';
    noticeTone = 'info';
    keepDialogOpen = true;
  } else {
    return buildChoiceResult({ ok: false, error: '无效的操作。' });
  }

  return buildChoiceResult({
    ok: true,
    story,
    inventory,
    journal,
    cultivation,
    clockAdvance,
    heroPatch,
    notice: noticeText ? { text: noticeText, tone: noticeTone } : null,
    keepDialogOpen,
  });
}
