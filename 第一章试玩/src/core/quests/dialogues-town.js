// Town scenes interactions & choice resolvers:
// courtyard (城中庭院), family-hall (家宅正堂), south-street (城南长街), craft-lane (百艺坊市).
// Zero DOM, zero Three.js. Every UI label <=6, tag <=4, sublabel <=8, detail/reason/nextStep <=25.

import { ARTS, getArtById } from '../combat.js';
import { addCultivationXp, applyMeditation } from '../cultivation.js';
import {
  addItem,
  countItem,
  countUsableItem,
  removeItemByDef,
} from '../inventory.js';
import {
  addRecord,
  completeAgreement,
  setTrackedAgreement,
  upsertAgreement,
} from '../journal.js';
import { isNpcActiveAt } from '../clock.js';
import { SCENE_META, cloneValue } from '../rules.js';
import {
  BARTER_STONE_COST,
  artNameOf,
  buildChoiceResult,
  buildInteraction,
  bumpAffinity,
  choice,
  ensureWave3Story,
  getAffinityTag,
  getLearnedArtIds,
  recordNpcMet,
  unlockScenes,
} from './story-schema.js';
import { NPC_SCHEDULES } from './world-graph.js';

export const STREET_LOG_TEMPLATES = Object.freeze({
  'noodle:token': {
    id: 'street-noodle-token',
    title: '面摊问渡',
    tag: '示简问路',
    outcome: '凭玉简向面摊摊主问明渡口候船规矩。',
    summary: '在城南街口面摊出示老师赠与的引路玉简，摊主认得印纹，细说了临江渡口候船的规矩。',
  },
  'noodle:stone': {
    id: 'street-noodle-stone',
    title: '面摊闻狼',
    tag: '投石打听',
    outcome: '付一灵石得知灵草坡妖狼贪石畏安神香。',
    summary: '在街口面摊付出一枚灵石打听近郊动静，得知城外灵草坡有青鳞妖狼出没，贪恋灵石且畏安神草香。',
  },
  'noodle:art': {
    id: 'street-noodle-art',
    title: '面摊压风',
    tag: '露手得信',
    outcome: '露手稳住晃动灯笼，食客指明灵草坡。',
    summary: '在街口面摊略展所学术法稳住风中晃灯，过路食客刮目相看，指点了城外灵草坡的山径。',
  },
  'herb:token': {
    id: 'street-herb-token',
    title: '药铺赠方',
    tag: '示简讨方',
    outcome: '凭玉简获赠安神草包与回气丹各一份。',
    summary: '在百草药铺出示老师玉简，掌柜感念旧情，赠了安神草包与回气丹，并提醒城外灵草坡近来有妖狼。',
  },
  'herb:stone': {
    id: 'street-herb-stone',
    title: '药铺购丹',
    tag: '投石买药',
    outcome: '付一灵石购得回气丹与安神草包各一。',
    summary: '在百草药铺付出一枚灵石，买下一颗回气丹与一份安神草包以备出城防身。',
  },
  'herb:art': {
    id: 'street-herb-art',
    title: '药铺辨草',
    tag: '凝气辨草',
    outcome: '以术法辨清药柜灵气，获赠青露灵草。',
    summary: '在百草药铺借所学法术感应药柜灵气，准确辨出青露灵草，掌柜赞许之余赠下一株。',
  },
  'pier-outpost:token': {
    id: 'street-pier-token',
    title: '前哨留舱',
    tag: '示简留舱',
    outcome: '管事验过引路玉简，允在渡口留客舱。',
    summary: '在渡口前哨出示老师引路玉简，管事验明印信，写下渡口船契并在临江渡口留妥客舱。',
  },
  'pier-outpost:stone': {
    id: 'street-pier-stone',
    title: '前哨立契',
    tag: '投石订契',
    outcome: '付一枚灵石立好船契，到渡口免再付费。',
    summary: '在渡口前哨付出一枚灵石预先立好渡口船契，凭契到临江渡口即可径直登舟。',
  },
  'pier-outpost:flight': {
    id: 'street-pier-flight',
    title: '前哨御风',
    tag: '御风折服',
    outcome: '着素雪道袍御风三尺，管事惊服免资。',
    summary: '身着素雪道袍在渡口前哨御风踏波离地三尺，管事惊叹仙姿，爽快允免过江船资。',
  },
});

function hasStreetStep(story, spot, method) {
  return story.street.steps.some((s) => s.spot === spot && s.method === method);
}

function pickUnlearnedArtId(state, preferredOrder = ['metal', 'fire', 'wood', 'water', 'earth', 'spear', 'saber', 'sword']) {
  const learned = new Set(getLearnedArtIds(state));
  const roots = state?.hero?.aptitude?.roots || [];
  const rootArts = [
    ['metal', 0],
    ['wood', 1],
    ['water', 2],
    ['fire', 3],
    ['earth', 4],
  ];
  for (const [id, idx] of rootArts) {
    if (roots[idx] > 0 && !learned.has(id)) return id;
  }
  for (const id of preferredOrder) {
    if (!learned.has(id)) return id;
  }
  return ARTS.find((a) => !learned.has(a.id))?.id || 'metal';
}

export function getTownInteraction(state, hotspotId) {
  const { story, inventory, loadout, hero, cultivation } = state;
  const clock = state.clock || { day: 1, slot: 'morning', totalTurns: 0 };
  const realm = cultivation?.realm ?? 1;
  const lesson = story.lesson;
  const artName = lesson.learnedArtId ? artNameOf(lesson.learnedArtId) : '';
  const stones = countUsableItem(inventory, 'stone', 'bag');
  const hasTokenBag = countItem(inventory, 'token', 'bag') > 0;
  const hasTokenCase = countItem(inventory, 'token', 'case') > 0;

  // =========================================================================
  // 1. COURTYARD (城中庭院)
  // =========================================================================
  if (hotspotId === 'master') {
    if (!lesson.chosenArtId) {
      return buildInteraction({
        hotspotId: 'master',
        title: '银发老师',
        speaker: '银发老师',
        portraitKey: 'master',
        affinityTag: getAffinityTag(story, 'master'),
        tag: '上门授业',
        line: '“我和你家长辈同修一门。来，选本想学的。”',
        openFolio: true,
        choices: [
          choice({
            id: 'open-folio',
            label: '翻看八门',
            sublabel: '择一入门',
            tag: '择术',
            detail: '逐门查看耗气与招意，确认后才发典籍。',
          }),
          choice({
            id: 'leave',
            label: '暂且告退',
            sublabel: '稍后再挑',
            tag: '作罢',
            detail: '先在庭院走动整理家匣，稍后再来请教。',
          }),
        ],
      });
    }

    if (!lesson.learnedArtId) {
      const chosenName = artNameOf(lesson.chosenArtId);
      return buildInteraction({
        hotspotId: 'master',
        title: '银发老师',
        speaker: '银发老师',
        portraitKey: 'master',
        affinityTag: getAffinityTag(story, 'master'),
        tag: '待领悟',
        line: `“《${chosenName}》已在你行囊里。先静心习得，再来院中与我过几招。”`,
        choices: [
          choice({
            id: 'open-bag',
            label: '打开行囊',
            sublabel: '习得典籍',
            tag: '学习',
            detail: `在行囊中选中《${chosenName}》，点学习领悟。`,
          }),
          choice({
            id: 'leave',
            label: '稍后再来',
            sublabel: '先整行囊',
            tag: '作罢',
            detail: '先在院中查看行囊或换装，稍后再来。',
          }),
        ],
      });
    }

    if (!lesson.firstResult) {
      return buildInteraction({
        hotspotId: 'master',
        title: '银发老师',
        speaker: '银发老师',
        portraitKey: 'master',
        affinityTag: getAffinityTag(story, 'master'),
        tag: '待切磋',
        line: `“${artName}既已上手，便在院中过几招。第一发留给你，出手便是。”`,
        choices: [
          choice({
            id: 'start-spar',
            label: '开始切磋',
            sublabel: '院中过招',
            tag: '切磋',
            detail: '第一击留给你，见红线预警便走位躲开。',
          }),
          choice({
            id: 'trade-elixir',
            label: '灵石换丹',
            sublabel: '二石换一丹',
            tag: '换药',
            detail: '以两枚灵石换回气丹一颗，限换一次。',
            disabled: lesson.bartered || stones < BARTER_STONE_COST,
            disabledReason: lesson.bartered ? '老师手头仅此一颗回气丹。' : '随身灵石不足两枚。',
            done: lesson.bartered,
          }),
          choice({
            id: 'leave',
            label: '先整行囊',
            sublabel: '换装再战',
            tag: '作罢',
            detail: '可先去家匣换装或佩戴护佩，再来切磋。',
          }),
        ],
      });
    }

    let postLine;
    const hasTaixuJade =
      Boolean(story.grotto?.reliquaryOpened) || countItem(inventory, 'taixu_jade', 'all') > 0;
    if (!lesson.farewellDone) {
      postLine = lesson.won
        ? '“好身手，收发已见章法。首课既毕，辞行后我赠你一枚玉简出城。”'
        : '“胜负本是常事，你能看清来路便算入门。要再战一场，或是就此辞行？”';
    } else if (story.cave?.cleared && hasTaixuJade) {
      postLine = '雾潭平了？连太虚灵玉也取回来了！';
    } else if (story.cave?.cleared) {
      postLine = '城外的雾散了。出门这堂课，你学得好。';
    } else if (realm >= 3 && !lesson.peakTrialWon) {
      postLine = '“已至炼气三层圆满！来与我试一场宗师考校，破我三连剑阵与灵盾，方见真章。”';
    } else if (lesson.peakTrialWon) {
      postLine = story.academy?.masterGauntletCleared
        ? '“连破我三连剑阵又登五关宗师演武之巅，青出于蓝！去临江过江罢，天地正宽！”'
        : '“宗师三连剑阵亦被你破去，青出于蓝。去平雾潭或临江过江，前路宽广！”';
    } else if (story.academy?.gauntletCleared) {
      postLine = '“听闻你在传法书院连破演武夺得金牌，临阵进退愈见沉稳。继续破境，前路可期。”';
    } else if (realm >= 2 && !lesson.advTrialDone) {
      postLine = '“已破炼气二层，气息稳了许多。可愿应我一场进阶考校，试一试踏影步与多术连携？”';
    } else if (lesson.advTrialWon) {
      postLine = '“进阶考校已过，你已有独当一面之资。破入炼气三层后，再来领教宗师考校！”';
    } else {
      postLine = '“玉简既已交给你，城南长街、茶楼坊市与城外山林皆可历练。破境二层后再来讨教。”';
    }

    const choices = [];
    if (!lesson.farewellDone) {
      choices.push(
        choice({
          id: 'farewell',
          label: '辞行领简',
          sublabel: '得引路玉简',
          tag: '辞行',
          detail: '拜别老师收下引路玉简，南院门随之开启。',
        }),
      );
    } else if (realm >= 3) {
      choices.push(
        choice({
          id: 'start-peak-trial',
          label: lesson.peakTrialWon ? '再试宗师' : '宗师考校',
          sublabel: '三层巅峰剑阵',
          tag: '宗师',
          detail: '迎战老师三连剑阵与灵盾，首胜赐玄灵露与引雷符。',
          done: lesson.peakTrialWon,
        }),
      );
      if (!lesson.advTrialWon) {
        choices.push(
          choice({
            id: 'start-adv-trial',
            label: '进阶考校',
            sublabel: '二层高阶战',
            tag: '考校',
            detail: '与老师全力切磋，首胜赠稀有典籍与灵元。',
          }),
        );
      }
    } else if (realm >= 2) {
      choices.push(
        choice({
          id: 'start-adv-trial',
          label: lesson.advTrialDone ? '再试进阶' : '进阶考校',
          sublabel: '二层高阶战',
          tag: '考校',
          detail: '与老师全力切磋，首胜赠稀有典籍与灵元。',
          done: lesson.advTrialWon,
        }),
      );
    } else {
      choices.push(
        choice({
          id: 'ask-realm-tip',
          label: '请教破境',
          sublabel: '炼气二层诀',
          tag: '指点',
          detail: '请教如何积蓄灵元突破炼气二层与多术连携。',
        }),
      );
    }

    choices.push(
      choice({
        id: 'start-spar',
        label: '再战一场',
        sublabel: '院中切磋',
        tag: '再战',
        detail: '与老师再次切磋，点到为止并复原状态。',
      }),
      choice({
        id: 'trade-elixir',
        label: '灵石换丹',
        sublabel: '二石换一丹',
        tag: '换药',
        detail: '以两枚灵石换回气丹一颗，限换一次。',
        disabled: lesson.bartered || stones < BARTER_STONE_COST,
        disabledReason: lesson.bartered ? '老师手头仅此一颗回气丹。' : '随身灵石不足两枚。',
        done: lesson.bartered,
      }),
      choice({
        id: 'leave',
        label: '暂且告退',
        sublabel: '留步庭院',
        tag: '作罢',
        detail: '暂且告退，可在院中吐纳或推门外出历练。',
      }),
    );

    return buildInteraction({
      hotspotId: 'master',
      title: '银发老师',
      speaker: '银发老师',
      portraitKey: 'master',
      affinityTag: getAffinityTag(story, 'master'),
      tag: lesson.advTrialWon ? '进阶已毕' : lesson.won ? '首课已毕' : '可再切磋',
      line: postLine,
      choices,
    });
  }

  if (hotspotId === 'chest') {
    return buildInteraction({
      hotspotId: 'chest',
      title: '家中木匣',
      speaker: '家匣',
      tag: '家藏衣物',
      line: '匣中收着素雪道袍与听雪佩，在庭院内可随时取用或暂存随身物件。',
      choices: [
        choice({
          id: 'open-case',
          label: '打开家匣',
          sublabel: '存取换装',
          tag: '家匣',
          detail: '查看家匣内法衣佩饰，可与行囊互转。',
        }),
        choice({
          id: 'leave',
          label: '合上木匣',
          sublabel: '暂不取用',
          tag: '作罢',
          detail: '暂不整理家匣，留待稍后再看。',
        }),
      ],
    });
  }

  if (hotspotId === 'meditation-mat') {
    return buildInteraction({
      hotspotId: 'meditation-mat',
      title: '静心蒲团',
      speaker: '庭院蒲团',
      tag: '吐纳调息',
      line: '青砖檐下铺着一方素色蒲团，清风穿竹，最宜打坐吐纳或歇息推进时辰。',
      choices: [
        choice({
          id: 'open-cultivation',
          label: '静心修行',
          sublabel: '吐纳与破境',
          tag: '修行',
          detail: '打开修行面板，打坐吐纳、破境或配齐三门术法。',
        }),
        choice({
          id: 'mat-rest',
          label: '歇息一时',
          sublabel: '推进一时段',
          tag: '调息',
          detail: '小憩一个时段，回满气血灵气并推进历法时辰。',
        }),
        choice({
          id: 'leave',
          label: '起身离开',
          sublabel: '留步庭院',
          tag: '作罢',
          detail: '暂不打坐，转身在庭院内继续走动。',
        }),
      ],
    });
  }

  if (hotspotId === 'alchemy-stove') {
    return buildInteraction({
      hotspotId: 'alchemy-stove',
      title: '庭院丹炉',
      speaker: '青铜丹炉',
      tag: '炼丹画符',
      line: '院角置着一只小巧青铜炉，炉灰尚温，可在此控火炼丹、配药或画制护身符。',
      choices: [
        choice({
          id: 'open-craft',
          label: '开炉炼制',
          sublabel: '炼丹与画符',
          tag: '百艺',
          detail: '打开炼丹画符面板，依火候炼制上品丹药与符箓。',
        }),
        choice({
          id: 'leave',
          label: '暂不开炉',
          sublabel: '稍后再炼',
          tag: '作罢',
          detail: '暂不动火，等采齐灵草与灵露后再来开炉。',
        }),
      ],
    });
  }

  // =========================================================================
  // 2. FAMILY HALL (家宅正堂) — Side Quest: 家宅临别
  // =========================================================================
  if (hotspotId === 'steward') {
    const ff = story.sideQuests.familyFarewell;
    const canDinner = ff.greeted && (ff.ledgerSettled || ff.keepsakeChoice || lesson.farewellDone) && !ff.dinnerDone;
    const hasJade =
      Boolean(story.grotto?.reliquaryOpened) || countItem(inventory, 'taixu_jade', 'all') > 0;
    const hasMedal =
      Boolean(story.academy?.gauntletCleared) || countItem(inventory, 'gauntlet_medal', 'all') > 0;
    let line;
    if (ff.dinnerDone) {
      if (story.cave?.cleared) {
        line = '“街坊都传少主平息了雾潭水患，满江云开！老仆听着心里比什么都欢喜，放心过江罢！”';
      } else if (hasJade || hasMedal) {
        line = hasJade
          ? '“少主怀中那枚太虚灵玉光华温润，真乃大机缘！家里有老仆守着，只管安心远行！”'
          : '“听说少主在传法书院夺了演武金牌！老仆早就晓得少主非池中物，安心过江问途罢！”';
      } else if (realm >= 3) {
        line = '“少主竟已修至炼气三层，周身清气朗朗！家里有老仆看顾，只管安心过江问途！”';
      } else {
        line = '“饭菜已用过，家里的事有老仆看顾，少主只管安心过江问途，切莫挂心。”';
      }
    } else if (canDinner) {
      line = '“灶上温着一桌家常菜。少主既将远行，趁热用过这顿辞行饭再走吧。”';
    } else if (!ff.greeted) {
      line = `“${hero?.name || '少主'}来了！听闻老师正在院中授业，家里备了些盘缠，桌上有家账与祖传木匣等你定夺。”`;
    } else {
      line = '“堂上账册与祖传匣子都摆在案边。少主清点定夺之后，咱们便摆上辞行家宴。”';
    }

    const choices = [];
    if (!ff.greeted) {
      choices.push(
        choice({
          id: 'greet-steward',
          label: '拜别管家',
          sublabel: '领家中盘缠',
          tag: '家事',
          detail: '向管家辞行并收下家中所备二枚灵石盘缠。',
        }),
      );
    }
    if (canDinner) {
      choices.push(
        choice({
          id: 'departure-dinner',
          label: '共进家宴',
          sublabel: '进一时段回满',
          tag: '辞家',
          detail: '与家人用完辞行饭，回满气血灵气并得回气丹。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'ask-home',
        label: '问及家事',
        sublabel: '堂中叮嘱',
        tag: '叙旧',
        detail: '听管家细说家中近况与城南坊市的几处老铺。',
      }),
      choice({
        id: 'leave',
        label: '暂且告退',
        sublabel: '查看正堂',
        tag: '作罢',
        detail: '先在正堂察看账册与祖传匣子，稍后再叙。',
      }),
    );

    return buildInteraction({
      hotspotId: 'steward',
      title: '家中管家',
      speaker: '老管家',
      portraitKey: 'steward',
      affinityTag: getAffinityTag(story, 'steward'),
      tag: ff.dinnerDone ? '已备行囊' : '家宅临别',
      line,
      choices,
    });
  }

  if (hotspotId === 'family-ledger') {
    const ff = story.sideQuests.familyFarewell;
    if (ff.ledgerSettled) {
      const choiceText =
        ff.ledgerChoice === 'generous'
          ? '账册上批着减免佃租的朱批，合卷整洁。'
          : ff.ledgerChoice === 'balanced'
            ? '账册收支平允，每一笔皆已落印结清。'
            : '账册余银悉数折成灵石入囊，账页已封。';
      return buildInteraction({
        hotspotId: 'family-ledger',
        title: '家中账册',
        speaker: '家账案台',
        tag: '账目已清',
        line: choiceText,
        choices: [
          choice({
            id: 'leave',
            label: '合上账册',
            sublabel: '离开案台',
            tag: '作罢',
            detail: '账目既已清妥，转身办理他事。',
          }),
        ],
      });
    }

    return buildInteraction({
      hotspotId: 'family-ledger',
      title: '家中账册',
      speaker: '家账案台',
      tag: '待清家账',
      line: '青布封面的账册摊在案头，记着城郊薄田租息与远行余资，正待临行前批示。',
      choices: [
        choice({
          id: 'ledger-generous',
          label: '宽待佃户',
          sublabel: '得二石添乡誉',
          tag: '仁厚',
          detail: '减免近郊三成薄租，只取二枚灵石，乡邻感念。',
        }),
        choice({
          id: 'ledger-balanced',
          label: '秉公核账',
          sublabel: '得三石增灵元',
          tag: '公允',
          detail: '按旧例收支两清，取三枚灵石并静心悟得十点灵元。',
        }),
        choice({
          id: 'ledger-frugal',
          label: '收拢盘缠',
          sublabel: '得四枚灵石',
          tag: '节俭',
          detail: '将历年结余尽数折成四枚灵石随身携带。',
        }),
        choice({
          id: 'leave',
          label: '稍后再批',
          sublabel: '暂不落笔',
          tag: '作罢',
          detail: '先合上账册，思量妥当后再作批示。',
        }),
      ],
    });
  }

  if (hotspotId === 'ancestral-box') {
    const ff = story.sideQuests.familyFarewell;
    if (ff.keepsakeChoice) {
      return buildInteraction({
        hotspotId: 'ancestral-box',
        title: '祖传匣子',
        speaker: '乌木香匣',
        tag: ff.keepsakeChoice === 'carry' ? '已随身携' : '留匣镇宅',
        line:
          ff.keepsakeChoice === 'carry'
            ? '匣中培元丹与家传灵石已妥善收入行囊，乌木空匣静静合于供案。'
            : '家传玉镇仍安放供案镇宅，管家已另赠护身符与清心散为你压惊。',
        choices: [
          choice({
            id: 'leave',
            label: '轻手合匣',
            sublabel: '离开供案',
            tag: '作罢',
            detail: '向供案轻轻一揖，转身离开。',
          }),
        ],
      });
    }

    return buildInteraction({
      hotspotId: 'ancestral-box',
      title: '祖传匣子',
      speaker: '乌木香匣',
      tag: '家传旧物',
      line: '乌木匣内衬着红绸，收着祖上传下的镇宅灵玉与一颗培元丹，不知是带在身边还是留守家宅。',
      choices: [
        choice({
          id: 'keepsake-carry',
          label: '携匣同行',
          sublabel: '得培元丹二石',
          tag: '随身',
          detail: '带走培元丹一颗与二枚灵石，助益早日破境。',
        }),
        choice({
          id: 'keepsake-leave',
          label: '留匣镇宅',
          sublabel: '得护符清心散',
          tag: '守家',
          detail: '留旧物护持家宅，换得护身符两张与清心散一份。',
        }),
        choice({
          id: 'leave',
          label: '暂不定夺',
          sublabel: '稍后再看',
          tag: '作罢',
          detail: '先不动匣中旧物，等问过管家再做决定。',
        }),
      ],
    });
  }

  // =========================================================================
  // 3. SOUTH STREET (城南长街)
  // =========================================================================
  if (hotspotId === 'noodle') {
    const doneToken = hasStreetStep(story, 'noodle', 'token');
    const doneStone = hasStreetStep(story, 'noodle', 'stone');
    const doneArt = hasStreetStep(story, 'noodle', 'art');
    const nd = story.sideQuests.noodleDebt;

    let line = '红灯下热锅翻滚，摊主边捞面边同来往脚夫船客搭话，消息最灵通。';
    if (nd.returned) {
      line = '“小恩公来了！账本找回后生意稳当多了，热面随时管够，临江启程那日我也去送你！”';
    } else if (nd.ledgerFound) {
      line = '“哎呀，你从青竹幽林回来了？那黑风劫修抢走的赊账本可追回来了？”';
    } else if (nd.accepted) {
      line = '“那劫修往城外灵草坡东边的青竹幽林溜了。小友千万当心，他身法刁钻得很！”';
    }

    const choices = [];
    if (nd.ledgerFound && !nd.returned) {
      choices.push(
        choice({
          id: 'return-noodle-ledger',
          label: '交还面账',
          sublabel: '热面酬谢二石',
          tag: '交账',
          detail: '奉还赊账本，获热面回满状态、二灵石与渡口密讯。',
        }),
      );
    } else if (!nd.accepted && lesson.farewellDone) {
      choices.push(
        choice({
          id: 'accept-noodle-debt',
          label: '问失账事',
          sublabel: '面摊旧账支线',
          tag: '支线',
          detail: '听摊主哭诉账本被黑风劫修劫往青竹幽林。',
        }),
      );
    } else if (nd.returned) {
      choices.push(
        choice({
          id: 'eat-noodle',
          label: '吃碗热面',
          sublabel: '回满气血灵气',
          tag: '热面',
          detail: '摊主盛来一大碗热汤面，气血与灵气尽数恢复。',
        }),
      );
    }

    choices.push(
      choice({
        id: 'token',
        label: '示简问路',
        sublabel: '凭引路玉简',
        tag: '问渡',
        detail: '亮出老师玉简，摊主细说临江渡口候船规矩。',
        disabled: doneToken || !hasTokenBag,
        disabledReason: doneToken
          ? '已向摊主问明渡口规矩。'
          : hasTokenCase
            ? '引路玉简留在家匣中。'
            : '随身未携带引路玉简。',
        done: doneToken,
      }),
      choice({
        id: 'stone',
        label: '投石打听',
        sublabel: '耗一枚灵石',
        tag: '狼讯',
        detail: '递一枚灵石，打听出灵草坡妖狼贪石畏药。',
        disabled: doneStone || stones < 1,
        disabledReason: doneStone ? '已打听过城外妖狼习性。' : '随身灵石不足一枚。',
        done: doneStone,
      }),
      choice({
        id: 'art',
        label: '露手压风',
        sublabel: artName ? '展' + artName : '展所学术法',
        tag: '草坡',
        detail: `借${artName || '所学术法'}稳住晃灯，食客指明灵草坡路径。`,
        disabled: doneArt || !lesson.learnedArtId,
        disabledReason: doneArt ? '已在面摊露过一手。' : '尚未习得入门术法。',
        done: doneArt,
      }),
      choice({
        id: 'leave',
        label: '暂且作罢',
        sublabel: '逛逛长街',
        tag: '作罢',
        detail: '收步离开面摊，先去街上他处瞧瞧。',
      }),
    );

    return buildInteraction({
      hotspotId: 'noodle',
      title: '街口面摊',
      speaker: '面摊摊主',
      portraitKey: 'noodleVendor',
      affinityTag: getAffinityTag(story, 'noodle'),
      tag: nd.returned ? '热面飘香' : '热锅冒烟',
      line,
      choices,
    });
  }

  if (hotspotId === 'herb') {
    const herbOpen = isNpcActiveAt(NPC_SCHEDULES.herb.slots, clock);
    if (!herbOpen) {
      return buildInteraction({
        hotspotId: 'herb',
        title: '百草药铺',
        speaker: '药铺门扉',
        tag: '夜间暂歇',
        line: '药铺门板已上，门缝仍透出淡淡草药香。待天明晨时掌柜便会重新开铺。',
        choices: [
          choice({
            id: 'leave',
            label: '改日再来',
            sublabel: '晨午暮开铺',
            tag: '作罢',
            detail: '子夜药铺歇业，可转往百艺坊市深夜书摊瞧瞧。',
          }),
        ],
      });
    }

    const doneToken = hasStreetStep(story, 'herb', 'token');
    const doneStone = hasStreetStep(story, 'herb', 'stone');
    const doneArt = hasStreetStep(story, 'herb', 'art');
    const ht = story.sideQuests.herbTrail;

    const hasHerb = countUsableItem(inventory, 'herb', 'bag') >= 1;
    const hasDew = countUsableItem(inventory, 'bamboo_dew', 'bag') >= 1;
    const hasCold = countUsableItem(inventory, 'cold_stone', 'bag') >= 1;
    const hasQingxin = countUsableItem(inventory, 'qingxin_powder', 'bag') >= 1;
    const canDeliver = hasHerb && hasDew && (hasCold || hasQingxin);

    let line = '百子柜前药香浮动，掌柜正捣研安神草粉，听闻近郊山坡出了妖狼。';
    if (ht.boatmanCured) {
      line = '“听说渡口老船家的江寒大好了！药柜常备灵草与丹粉，小友随时可来采买。”';
    } else if (ht.deliveredHerbs) {
      line = '“驱寒汤药已经配妥托人记档，小友去临江渡口寻船家送药，他定有厚报。”';
    } else if (ht.accepted) {
      line = '“配驱寒方须青露灵草、竹心露，再加寒潭石或清心散任一味，凑齐拿来便是。”';
    }

    const choices = [];
    if (!ht.accepted) {
      choices.push(
        choice({
          id: 'accept-herb-trail',
          label: '问船家病',
          sublabel: '百草寻踪支线',
          tag: '支线',
          detail: '听闻渡口船家染了江寒，帮掌柜寻齐三味灵材。',
        }),
      );
    } else if (!ht.deliveredHerbs) {
      choices.push(
        choice({
          id: 'deliver-herb-bundle',
          label: '交三味药',
          sublabel: '配驱寒汤药',
          tag: '配药',
          detail: '交付青露草、竹心露及寒潭石(或清心散)配药。',
          disabled: !canDeliver,
          disabledReason: '尚缺青露灵草、竹心露或寒潭石/清心散。',
        }),
      );
    }

    choices.push(
      choice({
        id: 'open-herbalist-shop',
        label: '选购药材',
        sublabel: '百草药铺柜',
        tag: '商铺',
        detail: '打开百草药铺货柜，购买灵草、回气丹与清心散。',
      }),
      choice({
        id: 'token',
        label: '示简讨方',
        sublabel: '凭引路玉简',
        tag: '赠药',
        detail: '掌柜认得玉简，赠安神草包与回气丹各一。',
        disabled: doneToken || !hasTokenBag,
        disabledReason: doneToken
          ? '已领过掌柜所赠药包。'
          : hasTokenCase
            ? '引路玉简留在家匣中。'
            : '随身未携带引路玉简。',
        done: doneToken,
      }),
      choice({
        id: 'stone',
        label: '投石买药',
        sublabel: '耗一枚灵石',
        tag: '买药',
        detail: '付一枚灵石买回气丹与安神草包各一份。',
        disabled: doneStone || stones < 1,
        disabledReason: doneStone ? '已在药铺购得防身丹药。' : '随身灵石不足一枚。',
        done: doneStone,
      }),
      choice({
        id: 'art',
        label: '凝气辨草',
        sublabel: artName ? '展' + artName : '展所学术法',
        tag: '辨草',
        detail: `以${artName || '所学术法'}辨清药柜青露草，得赠一株。`,
        disabled: doneArt || !lesson.learnedArtId,
        disabledReason: doneArt ? '已在药铺辨过灵草。' : '尚未习得入门术法。',
        done: doneArt,
      }),
      choice({
        id: 'leave',
        label: '暂且作罢',
        sublabel: '逛逛长街',
        tag: '作罢',
        detail: '暂不取药，转身回城南长街继续走动。',
      }),
    );

    return buildInteraction({
      hotspotId: 'herb',
      title: '百草药铺',
      speaker: '药铺掌柜',
      portraitKey: 'herbalist',
      affinityTag: getAffinityTag(story, 'herbalist'),
      tag: '药柜飘香',
      line,
      shopId: 'herbalist-shop',
      choices,
    });
  }

  if (hotspotId === 'pier-outpost') {
    const doneToken = hasStreetStep(story, 'pier-outpost', 'token');
    const doneStone = hasStreetStep(story, 'pier-outpost', 'stone');
    const doneFlight = hasStreetStep(story, 'pier-outpost', 'flight');
    const wearingFlight = Boolean(loadout?.enablesFlight || loadout?.robe === 'snowrobe' || loadout?.robe === 'cloud_robe');

    return buildInteraction({
      hotspotId: 'pier-outpost',
      title: '渡口前哨',
      speaker: '渡口管事',
      portraitKey: 'pierScout',
      tag: '候船报号',
      line: story.cave.cleared
        ? '“雾潭水雾一散，江面清朗多了！这班红帆渡舟随时可登，小友快往渡口去吧。”'
        : '江雾重，红帆还在渡口。要走就去问船家。',
      choices: [
        choice({
          id: 'ask-mist-delay',
          label: '问滞航由',
          sublabel: '探雾潭线索',
          tag: '水患',
          detail: '打听江雾滞航缘由，得知东山旧祠与雾潭古洞异象。',
          done: story.street.flags.knowsMistDelay,
        }),
        choice({
          id: 'token',
          label: '示简留舱',
          sublabel: '凭引路玉简',
          tag: '留舱',
          detail: '管事验过玉简，允你在临江渡口留妥客舱。',
          disabled: doneToken || !hasTokenBag,
          disabledReason: doneToken
            ? '已凭玉简留妥渡口客舱。'
            : hasTokenCase
              ? '引路玉简留在家匣中。'
              : '随身未携带引路玉简。',
          done: doneToken,
        }),
        choice({
          id: 'stone',
          label: '投石订契',
          sublabel: '耗一枚灵石',
          tag: '船契',
          detail: '付一枚灵石立好渡口船契，到渡口免再付费。',
          disabled: doneStone || stones < 1,
          disabledReason: doneStone ? '已立下渡口船契。' : '随身灵石不足一枚。',
          done: doneStone,
        }),
        choice({
          id: 'flight',
          label: '御风踏波',
          sublabel: '需御风法衣',
          tag: '免资',
          detail: '衣袂拂风离地三尺，管事惊服愿免船资。',
          disabled: doneFlight || !wearingFlight,
          disabledReason: doneFlight ? '管事已应允免收船资。' : '需先换上素雪道袍或流云法袍。',
          done: doneFlight,
        }),
        choice({
          id: 'leave',
          label: '暂且作罢',
          sublabel: '稍后再订',
          tag: '作罢',
          detail: '暂不定船，先在长街或西侧百艺坊市走走。',
        }),
      ],
    });
  }

  if (hotspotId === 'noticeboard') {
    return buildInteraction({
      hotspotId: 'noticeboard',
      title: '城南告示',
      speaker: '悬赏木榜',
      tag: story.street.noticeRead ? '三桩悬赏' : '新贴悬赏',
      line: '木榜贴着三桩城郊悬赏与近讯：西侧有临水茶楼与百艺坊市，城外灵草坡、青竹幽林与荒郊旧祠皆有赏银。',
      choices: [
        choice({
          id: 'open-bounty',
          label: '揭榜悬赏',
          sublabel: '三桩城郊悬赏',
          tag: '悬赏',
          detail: '打开城南悬赏榜，接取清坡、竹林与旧祠悬赏领赏。',
        }),
        choice({
          id: 'read-notice',
          label: '细记榜文',
          sublabel: '记下茶楼坊市',
          tag: '见闻',
          detail: '记下临水茶楼、百艺坊市与灵草坡去路并入舆图。',
          done: story.street.noticeRead,
        }),
        choice({
          id: 'leave',
          label: '收步离开',
          sublabel: '继续逛街',
          tag: '作罢',
          detail: '收目转身，沿城南长街继续走动。',
        }),
      ],
    });
  }

  // =========================================================================
  // 3B. TEA HOUSE (临水茶楼) — Side Quests: 茶楼听风 & 望江论剑(初遇)
  // =========================================================================
  if (hotspotId === 'storyteller') {
    const th = story.teaHouse || { talesHeardDays: [], debateWon: false };
    const day = clock.day || 1;
    const heardToday = Array.isArray(th.talesHeardDays) && th.talesHeardDays.includes(day);

    const heroFeats = [];
    if (story.cave?.cleared) heroFeats.push('平定雾潭妖将');
    if (story.grotto?.reliquaryOpened) heroFeats.push('秘窟破玄冰夺太虚灵玉');
    if (story.academy?.masterGauntletCleared) heroFeats.push('五关宗师演武连破五强');
    else if (story.academy?.gauntletCleared) heroFeats.push('传法书院三关演武夺魁');

    const dayTales = {
      1: '“诸位且听！近郊灵草坡出了青鳞妖狼，东山荒郊旧祠三灯暗沉，莫非又是水脉作祟？”',
      2: '“今日讲一段剑客奇闻！流云剑客陆沉舟已登望江古亭，传闻亭畔石匣藏着前人旧物！”',
      3: '“初三暮潮将至！雾潭深处赤潮翻滚，若无高手持镇水重宝平患，江雾怕难散尽！”',
    };
    const line =
      heroFeats.length > 0
        ? `“满堂客官正津津乐道——${hero?.name || '小友'}${heroFeats.join('、')}的佳话已传遍全城！要不要听老朽为你新编的一段书？”`
        : th.debateWon
          ? `“小友论道令老朽折服！${dayTales[day] || dayTales[3]}”`
          : `${dayTales[day] || dayTales[1]}“小友若有意，不妨上台与老朽来一场攻守化三轮论道？”`;

    const stChoices = [];
    if (heroFeats.length > 0) {
      stChoices.push(
        choice({
          id: 'hear-hero-tale',
          label: '听新段子',
          sublabel: '评你城中奇功',
          tag: '奇闻',
          detail: '听说书先生把你近日斩妖破窟与演武壮举编成新书！',
          done: Boolean(th.heroTaleHeard),
        }),
      );
    }
    stChoices.push(
      choice({
        id: 'listen-tale',
        label: '听今日书',
        sublabel: heardToday ? '重温近闻' : '得十点灵元',
        tag: '听风',
        detail: '细听今日茶楼风闻，记下城郊与望江古亭线索。',
        done: heardToday,
      }),
      choice({
        id: 'start-debate',
        label: th.debateWon ? '再试论道' : '三轮论道',
        sublabel: th.debateWon ? '攻守化切磋' : '胜得茶楼密信',
        tag: '论道',
        detail: '以攻克化、化克守、守克攻三轮对弈，胜得密信灵元。',
        done: th.debateWon,
      }),
      choice({
        id: 'leave',
        label: '拱手退席',
        sublabel: '逛逛茶楼',
        tag: '作罢',
        detail: '离开说书高台，去茶案小坐或会会临窗剑客。',
      }),
    );

    return buildInteraction({
      hotspotId: 'storyteller',
      title: '说书先生',
      speaker: '说书先生',
      portraitKey: 'storyteller',
      affinityTag: getAffinityTag(story, 'storyteller'),
      tag: heroFeats.length > 0 ? '名传茶楼' : th.debateWon ? '论道知音' : `初${['一', '二', '三'][day - 1] || '一'}说书`,
      line,
      choices: stChoices,
    });
  }

  if (hotspotId === 'rival-guest') {
    const th = story.teaHouse || {};
    const cp = story.cliffPavilion || {};
    if (cp.duelDone) {
      return buildInteraction({
        hotspotId: 'rival-guest',
        title: '空茶座',
        speaker: '临窗木案',
        tag: '剑客已行',
        line: '窗畔青瓷茶盏犹存微温，陆沉舟已收剑前往临江渡口候舟。',
        choices: [
          choice({
            id: 'leave',
            label: '转身离开',
            sublabel: '渡口再会',
            tag: '作罢',
            detail: '收起目光，待临江登舟时再与陆沉舟同行。',
          }),
        ],
      });
    }

    const line = th.metRival
      ? '“我已在城东望江古亭备好清风明月。等你破境整装完毕，便去古亭与我以剑论道！”'
      : '“在下陆沉舟，路过此城候渡过江。见阁下身带灵气，可愿共饮一盏，约战东山望江古亭？”';

    return buildInteraction({
      hotspotId: 'rival-guest',
      title: '陆沉舟',
      speaker: '陆沉舟',
      portraitKey: 'rivalNpc',
      affinityTag: getAffinityTag(story, 'rivalNpc'),
      tag: th.metRival ? '古亭之约' : '流云剑客',
      line,
      choices: [
        choice({
          id: 'meet-rival-toast',
          label: '举盏论剑',
          sublabel: th.rivalToasted ? '重申古亭约' : '得清心散指路',
          tag: '论剑',
          detail: '与陆沉舟碰盏定下望江古亭之约，获清心散一份。',
          done: Boolean(th.rivalToasted),
        }),
        choice({
          id: 'ask-rival-stance',
          label: '问其剑路',
          sublabel: '探反击架势',
          tag: '剑意',
          detail: '探听流云剑反击架势破绽：金系、厚土与引雷可破。',
        }),
        choice({
          id: 'leave',
          label: '抱拳暂别',
          sublabel: '古亭再会',
          tag: '作罢',
          detail: '向陆沉舟抱拳告辞，择日登望江古亭赴约。',
        }),
      ],
    });
  }

  if (hotspotId === 'tea-table') {
    const fragTaken = Boolean(story.scrollFrags?.teaTable);
    const choices = [];
    if (!fragTaken) {
      choices.push(
        choice({
          id: 'search-tea-frag',
          label: '探茶案暗格',
          sublabel: '得传法残卷',
          tag: '残卷',
          detail: '自临水茶案暗格拾得一页传法残卷，可交传法书院。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'tea-drink',
        label: '品茗调息',
        sublabel: '回满气血灵气',
        tag: '回气',
        detail: '饮一杯热茶，不耗时段回满气血与灵气。',
      }),
      choice({
        id: 'tea-wait',
        label: '听风候时',
        sublabel: '进一时增灵元',
        tag: '候时',
        detail: '临水独坐一个时段，回满状态并微增十点灵元。',
      }),
      choice({
        id: 'leave',
        label: '起身离开',
        sublabel: '暂不歇脚',
        tag: '作罢',
        detail: '离开茶案，继续在临水茶楼走动。',
      }),
    );

    return buildInteraction({
      hotspotId: 'tea-table',
      title: '临水茶案',
      speaker: '临窗茶案',
      tag: fragTaken ? '品茗观水' : '暗格残卷',
      line: fragTaken
        ? '临水木窗映着红枫波光，案上温着一壶碧螺清茶，可免费歇脚品茗或坐待时辰流转。'
        : '临水木窗映着红枫波光，茶案抽屉暗格隐约露出一角泛黄书页，似是传法书院遗失的残卷！',
      choices,
    });
  }

  // =========================================================================
  // 4. CRAFT LANE (百艺坊市)
  // =========================================================================
  if (hotspotId === 'alchemist') {
    if (!isNpcActiveAt(NPC_SCHEDULES.alchemist.slots, clock)) {
      return buildInteraction({
        hotspotId: 'alchemist',
        title: '坊市丹摊',
        speaker: '熄火丹炉',
        tag: '夜间收摊',
        line: '丹摊已收起药瓶，炉火压成暗炭。待天明晨时丹师便会重开炉灶。',
        choices: [
          choice({
            id: 'leave',
            label: '转身离开',
            sublabel: '去逛夜摊',
            tag: '作罢',
            detail: '子夜丹摊歇业，坊市东隅旧书摊正亮着灯。',
          }),
        ],
      });
    }

    return buildInteraction({
      hotspotId: 'alchemist',
      title: '坊市丹师',
      speaker: '坊市丹师',
      portraitKey: 'alchemist',
      affinityTag: getAffinityTag(story, 'alchemist'),
      tag: '丹香四溢',
      line: story.craft.metAlchemist
        ? '“火候落进金区出上品，成丹多出一颗！药材不够随时来摊前挑选。”'
        : '“小友面生，刚入门吧？炼丹讲究控火，培元丹助修灵元，清心散稳破境心神！”',
      shopId: 'alchemist-shop',
      choices: [
        choice({
          id: 'open-alchemist-shop',
          label: '选购丹材',
          sublabel: '坊市丹摊',
          tag: '商铺',
          detail: '购买回气丹、培元丹、清心散与赤焰砂。',
        }),
        choice({
          id: 'open-craft',
          label: '借炉炼丹',
          sublabel: '开炼丹面板',
          tag: '炼丹',
          detail: '借用坊市丹炉亲手控火炼制丹药。',
        }),
        choice({
          id: 'ask-fire-tip',
          label: '请教控火',
          sublabel: story.craft.metAlchemist ? '温习丹诀' : '赠青露灵草',
          tag: '丹诀',
          detail: '讨教上品火候诀窍，初次请教获赠一株青露灵草。',
          done: story.craft.metAlchemist,
        }),
        choice({
          id: 'leave',
          label: '暂且告退',
          sublabel: '逛逛坊市',
          tag: '作罢',
          detail: '拱手离开丹摊，去坊市他处看看。',
        }),
      ],
    });
  }

  if (hotspotId === 'talisman-master') {
    return buildInteraction({
      hotspotId: 'talisman-master',
      title: '符箓画师',
      speaker: '符箓画师',
      portraitKey: 'talismanMaster',
      affinityTag: getAffinityTag(story, 'talisman'),
      tag: '朱砂墨香',
      line: story.craft.metTalisman
        ? '“遇上带护盾的石傀或水妖，先泼水再落引雷符，水引金雷立碎其盾！”'
        : '“画符需一笔贯气。护身符临阵挡险，引雷符专破硬盾，配在四号键上最顺手。”',
      shopId: 'talisman-shop',
      choices: [
        choice({
          id: 'open-talisman-shop',
          label: '选购符箓',
          sublabel: '符箓画摊',
          tag: '商铺',
          detail: '购买残符纸、护身符与引雷符。',
        }),
        choice({
          id: 'open-craft',
          label: '借案画符',
          sublabel: '开画符面板',
          tag: '画符',
          detail: '借用朱砂画案亲手绘制护身符与引雷符。',
        }),
        choice({
          id: 'ask-talisman-tip',
          label: '请教符理',
          sublabel: story.craft.metTalisman ? '温习连携' : '赠残符纸',
          tag: '符理',
          detail: '讨教破盾与水引金连携，初次获赠一张残符纸。',
          done: story.craft.metTalisman,
        }),
        choice({
          id: 'leave',
          label: '暂且告退',
          sublabel: '逛逛坊市',
          tag: '作罢',
          detail: '离开符摊，继续在百艺坊市走动。',
        }),
      ],
    });
  }

  if (hotspotId === 'forge-stall') {
    if (!isNpcActiveAt(NPC_SCHEDULES['forge-stall'].slots, clock)) {
      return buildInteraction({
        hotspotId: 'forge-stall',
        title: '铁匠铺子',
        speaker: '冷炉铁砧',
        tag: '夜间封炉',
        line: '铁匠铺已经封炉落锁，炉膛里只余几点红星。待天亮再来锻器吧。',
        choices: [
          choice({
            id: 'leave',
            label: '转身离开',
            sublabel: '白日再来',
            tag: '作罢',
            detail: '离开铁匠铺，夜里可去东隅旧书摊淘珍。',
          }),
        ],
      });
    }

    const canForgeHelp = !story.craft.forgeRefined && stones >= 2;
    return buildInteraction({
      hotspotId: 'forge-stall',
      title: '铁匠铺子',
      speaker: '坊市铁匠',
      portraitKey: 'blacksmith',
      affinityTag: getAffinityTag(story, 'blacksmith'),
      tag: story.craft.forgeRefined ? '可淬法器' : '炉火正旺',
      line: story.craft.forgeRefined
        ? '“法衣与佩饰皆可拿来我炉上淬灵精炼，+1 淬灵、+2 精炼，立竿见影增气血省灵气！”'
        : '“城外妖兽皮糙肉厚，寻常法衣吃不住重击。拿灵石与寒潭石、赤焰砂来，我替你淬灵强化！”',
      choices: [
        choice({
          id: 'open-forge',
          label: '淬炼装备',
          sublabel: '淬灵+1精炼+2',
          tag: '淬器',
          detail: '打开铁匠淬器面板，消耗灵石灵材强化法衣与佩饰。',
        }),
        choice({
          id: 'forge-refine',
          label: '备料学锻',
          sublabel: '二石换砂与符',
          tag: '备料',
          detail: '付二枚灵石向铁匠购赤焰砂与护身符，并得炼器心得。',
          disabled: !canForgeHelp,
          disabledReason: story.craft.forgeRefined ? '已向铁匠购得炼器备料。' : '随身灵石不足两枚。',
          done: story.craft.forgeRefined,
        }),
        choice({
          id: 'open-craft',
          label: '开炉炼器',
          sublabel: '玄墨衫青莲印',
          tag: '打造',
          detail: '打开百艺面板，炼制玄墨云衫或刻制青莲印。',
        }),
        choice({
          id: 'leave',
          label: '暂且告退',
          sublabel: '逛逛坊市',
          tag: '作罢',
          detail: '离开铁匠铺，在百艺坊市四处转转。',
        }),
      ],
    });
  }

  if (hotspotId === 'night-merchant') {
    if (!isNpcActiveAt(NPC_SCHEDULES['night-merchant'].slots, clock)) {
      return buildInteraction({
        hotspotId: 'night-merchant',
        title: '空置暗巷',
        speaker: '石拱暗角',
        tag: '昼伏夜出',
        line: '石拱下白日空无一物，只留几道旧摊车辙。坊间传闻唯有子夜时分旧书商才肯出摊。',
        choices: [
          choice({
            id: 'leave',
            label: '夜后再来',
            sublabel: '子夜出摊',
            tag: '作罢',
            detail: '等历法行至「夜」时再来百艺坊市暗巷寻他。',
          }),
        ],
      });
    }

    const nt = story.sideQuests.nightTalk;
    const learnedCount = getLearnedArtIds(state).length;
    const senseGrade = hero?.aptitude?.abilities?.[3]?.grade ?? 1;
    const maxRoot = Math.max(...(hero?.aptitude?.roots || [0]));
    const canAppraiseSense = realm >= 2 || learnedCount >= 2 || senseGrade >= 3 || maxRoot >= 3;
    const hasElixirOrHerb =
      countUsableItem(inventory, 'elixir', 'bag') >= 1 ||
      countUsableItem(inventory, 'herb', 'bag') >= 1;
    const canBarter = stones >= 3 && hasElixirOrHerb;

    if (!nt.appraised) {
      return buildInteraction({
        hotspotId: 'night-merchant',
        title: '深夜旧书摊',
        speaker: '深夜旧书商',
        portraitKey: 'nightMerchant',
        tag: '子夜鉴宝',
        line: '“嘘——子夜不开寻常买卖。我匣里混着三件旧物两真一赝，你若辨得出灵纹，我便开暗匣让你挑一件！”',
        shopId: 'night-market',
        choices: [
          choice({
            id: 'appraise-sense',
            label: '灵觉鉴真',
            sublabel: '二层或多术可辨',
            tag: '鉴宝',
            detail: '以灵觉或二层修为辨出暗纹真品，免去冤枉灵石。',
            disabled: !canAppraiseSense,
            disabledReason: '须炼气二层、习得两术或灵觉三等以上。',
          }),
          choice({
            id: 'appraise-barter',
            label: '以物易珍',
            sublabel: '三石加丹或草',
            tag: '易珍',
            detail: '付三灵石并添一颗回气丹(或青露草)，直接开暗匣。',
            disabled: !canBarter,
            disabledReason: '须随身带三枚灵石及回气丹或青露灵草。',
          }),
          choice({
            id: 'open-night-market',
            label: '先看明摊',
            sublabel: '深夜旧书摊',
            tag: '商铺',
            detail: '先浏览子夜书摊上的流云法袍与珍稀术法典籍。',
          }),
          choice({
            id: 'leave',
            label: '暂且告退',
            sublabel: '改夜再来',
            tag: '作罢',
            detail: '收起好奇，转身隐入坊市夜色。',
          }),
        ],
      });
    }

    if (!nt.reward) {
      const bonusArtId = pickUnlearnedArtId(state);
      const bonusArtName = artNameOf(bonusArtId);
      return buildInteraction({
        hotspotId: 'night-merchant',
        title: '深夜旧书摊',
        speaker: '深夜旧书商',
        portraitKey: 'nightMerchant',
        tag: '暗匣已开',
        line: '“好眼力！暗匣里玄墨云衫、青莲印与一卷秘传术法典籍，任你择取一件带走！”',
        shopId: 'night-market',
        choices: [
          choice({
            id: 'claim-dark-robe',
            label: '择玄墨衫',
            sublabel: '减伤一成半',
            tag: '法衣',
            detail: '取走玄墨云衫：气血加三十五、移速增一成并减伤。',
          }),
          choice({
            id: 'claim-lotus-seal',
            label: '择青莲印',
            sublabel: '省气兼破盾',
            tag: '佩饰',
            detail: '取走青莲印：施术省三气，破敌护盾威力增半。',
          }),
          choice({
            id: 'claim-hidden-art',
            label: '择秘传书',
            sublabel: `得《${bonusArtName}》`,
            tag: '典籍',
            detail: `取走《${bonusArtName}》秘本入囊，习得后添一门术法。`,
          }),
          choice({
            id: 'leave',
            label: '稍后再择',
            sublabel: '暗匣留着',
            tag: '作罢',
            detail: '先看看身上装备，待会儿再定取哪件。',
          }),
        ],
      });
    }

    return buildInteraction({
      hotspotId: 'night-merchant',
      title: '深夜旧书摊',
      speaker: '深夜旧书商',
      portraitKey: 'nightMerchant',
      tag: '夜集奇珍',
      line: '“旧识归来，摊上还有流云法袍与各门古本，看中哪件只管拿灵石来换。”',
      shopId: 'night-market',
      choices: [
        choice({
          id: 'open-night-market',
          label: '逛子夜摊',
          sublabel: '珍稀法衣典籍',
          tag: '商铺',
          detail: '打开子夜旧书摊，选购流云法袍、青莲印与典籍。',
        }),
        choice({
          id: 'leave',
          label: '拱手道别',
          sublabel: '步入夜色',
          tag: '作罢',
          detail: '向旧书商拱手告辞，继续子夜行路。',
        }),
      ],
    });
  }

  return null;
}

export function applyTownChoice(state, hotspotId, choiceId) {
  let story = ensureWave3Story(state.story);
  recordNpcMet(story, hotspotId);
  let inventory = state.inventory;
  let journal = state.journal;
  let cultivation = state.cultivation;
  let clockAdvance = 0;
  let heroPatch = null;
  let noticeText = '';
  let noticeTone = 'good';
  let keepDialogOpen = false;

  // Quick panel/combat triggers
  if (choiceId === 'open-folio') return buildChoiceResult({ openPanel: 'folio' });
  if (choiceId === 'open-bag') return buildChoiceResult({ openPanel: 'bag', bagTab: 'bag' });
  if (choiceId === 'open-case') return buildChoiceResult({ openPanel: 'bag', bagTab: 'case' });
  if (choiceId === 'open-cultivation') {
    return buildChoiceResult({ openPanel: 'cultivation', cultivationTab: 'practice' });
  }
  if (choiceId === 'open-craft') {
    return buildChoiceResult({ openPanel: 'cultivation', cultivationTab: 'craft' });
  }
  if (choiceId === 'open-forge') {
    story.craft.metForge = true;
    return buildChoiceResult({ story, openPanel: 'forge' });
  }
  if (choiceId === 'open-bounty') return buildChoiceResult({ openPanel: 'bounty' });
  if (choiceId === 'start-debate') {
    story.teaHouse.metStoryteller = true;
    return buildChoiceResult({ story, openPanel: 'debate', startDebate: true });
  }
  if (choiceId === 'open-herbalist-shop') return buildChoiceResult({ shopId: 'herbalist-shop' });
  if (choiceId === 'open-alchemist-shop') return buildChoiceResult({ shopId: 'alchemist-shop' });
  if (choiceId === 'open-talisman-shop') return buildChoiceResult({ shopId: 'talisman-shop' });
  if (choiceId === 'open-night-market') return buildChoiceResult({ shopId: 'night-market' });
  if (choiceId === 'start-spar') return buildChoiceResult({ combatTrigger: { mode: 'spar', enemyId: 'master' } });
  if (choiceId === 'start-adv-trial') {
    return buildChoiceResult({ combatTrigger: { mode: 'spar', enemyId: 'master-adv' } });
  }
  if (choiceId === 'start-peak-trial') {
    return buildChoiceResult({ combatTrigger: { mode: 'spar', enemyId: 'master-peak' } });
  }

  // COURTYARD
  if (hotspotId === 'master' && choiceId === 'trade-elixir') {
    const paid = removeItemByDef(inventory, 'stone', BARTER_STONE_COST, 'bag');
    if (!paid.ok) return buildChoiceResult({ ok: false, error: '随身灵石不足两枚。' });
    const granted = addItem(paid.inventory, 'elixir', 1, 'bag', '老师所换');
    if (!granted.ok) return buildChoiceResult({ ok: false, error: granted.error });
    inventory = granted.inventory;
    story.lesson.bartered = true;
    noticeText = '以两枚灵石换得回气丹一颗。';
    keepDialogOpen = true;
  } else if (hotspotId === 'master' && choiceId === 'farewell') {
    const granted = addItem(inventory, 'token', 1, 'bag', '老师亲赠');
    if (!granted.ok) return buildChoiceResult({ ok: false, error: granted.error });
    inventory = granted.inventory;
    story.lesson.farewellDone = true;
    story.mainStage = Math.max(story.mainStage, 2);
    bumpAffinity(story, 'master', 1);
    unlockScenes(story, ['south-street', 'academy-hall', 'tea-house', 'craft-lane']);
    journal = completeAgreement(journal, 'master-farewell', {
      id: 'master-farewell',
      title: '辞行得简',
      tag: '已领玉简',
      location: '城中庭院',
      outcome: '拜别银发老师，获赠引路玉简出城游历。',
      summary: '首课切磋结束后向银发老师辞行，得赠一枚刻有印纹的引路玉简，南院门随之开启。',
    });
    journal = upsertAgreement(journal, {
      id: 'south-outing',
      title: '辞家问市',
      tag: '城南长街',
      issuer: '银发老师',
      location: '城南长街',
      items: ['token'],
      nextStep: '从南院门去长街，也可先回正堂。',
      summary: '携引路玉简走出庭院，可先入北门家宅正堂拜别管家，再逛城南长街、临水茶楼与百艺坊市筹备历练。',
    });
    journal = setTrackedAgreement(journal, 'south-outing');
    noticeText = '「玉简铺路，本事护身。去吧。」';
  } else if (hotspotId === 'master' && choiceId === 'ask-realm-tip') {
    noticeText = '蒲团或灵泉吐纳积灵元，服清心散稳破境。';
    noticeTone = 'info';
    keepDialogOpen = true;
  } else if (hotspotId === 'meditation-mat' && choiceId === 'mat-rest') {
    clockAdvance = 1;
    heroPatch = { fullRestore: true };
    if (cultivation) {
      const med = applyMeditation(cultivation, 'courtyard', state.hero?.aptitude);
      cultivation = med.cultivation;
      noticeText = `庭院歇息一时段，灵元增 ${med.xpGain}，气血回满。`;
    } else {
      noticeText = '庭院小憩一时段，气血与灵气回满。';
    }
  }

  // FAMILY HALL
  else if (hotspotId === 'steward' && choiceId === 'greet-steward') {
    const added = addItem(inventory, 'stone', 2, 'bag', '家中盘缠');
    if (!added.ok) return buildChoiceResult({ ok: false, error: added.error });
    inventory = added.inventory;
    story.family.greetedSteward = true;
    story.sideQuests.familyFarewell.greeted = true;
    story.sideQuests.familyFarewell.stage = Math.max(story.sideQuests.familyFarewell.stage, 1);
    bumpAffinity(story, 'steward', 1);
    journal = upsertAgreement(journal, {
      id: 'family-farewell',
      title: '家宅临别',
      tag: '清账辞家',
      issuer: '老管家',
      location: '家宅正堂',
      items: [],
      nextStep: '清点家账木匣，共进家宴。',
      summary: '老管家赠下二枚灵石盘缠。清点堂上账册、定夺祖传木匣后，可同用辞行家宴。',
    });
    noticeText = '拜别老管家，收下家中二枚灵石盘缠。';
    keepDialogOpen = true;
  } else if (hotspotId === 'steward' && choiceId === 'ask-home') {
    noticeText = '管家叮嘱：长街西侧百艺坊市可备丹符。';
    noticeTone = 'info';
    unlockScenes(story, ['craft-lane']);
    keepDialogOpen = true;
  } else if (hotspotId === 'steward' && choiceId === 'departure-dinner') {
    const added = addItem(inventory, 'elixir', 1, 'bag', '家宴备丹');
    if (added.ok) inventory = added.inventory;
    story.family.dinnerDone = true;
    story.sideQuests.familyFarewell.dinnerDone = true;
    story.sideQuests.familyFarewell.stage = 3;
    bumpAffinity(story, 'steward', 2);
    clockAdvance = 1;
    heroPatch = { fullRestore: true };
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 25).cultivation;
    }
    journal = completeAgreement(journal, 'family-farewell', {
      id: 'family-farewell',
      title: '家宅临别',
      tag: '辞家远行',
      location: '家宅正堂',
      outcome: '清妥家账并共进辞行家宴，安然告别家门。',
      summary: '在正堂批妥家账、安顿旧物，与老管家吃了辞行饭。',
    });
    noticeText = '共进辞行家宴，状态回满，得回气丹一颗。';
  } else if (hotspotId === 'family-ledger' && choiceId.startsWith('ledger-')) {
    const mode = choiceId.slice('ledger-'.length);
    const stoneGain = mode === 'frugal' ? 4 : mode === 'balanced' ? 3 : 2;
    const added = addItem(inventory, 'stone', stoneGain, 'bag', '家中账余');
    if (!added.ok) return buildChoiceResult({ ok: false, error: added.error });
    inventory = added.inventory;
    story.family.ledgerSettled = true;
    story.family.ledgerChoice = mode;
    story.sideQuests.familyFarewell.ledgerSettled = true;
    story.sideQuests.familyFarewell.ledgerChoice = mode;
    story.sideQuests.familyFarewell.stage = Math.max(story.sideQuests.familyFarewell.stage, 2);
    if (mode === 'generous') bumpAffinity(story, 'steward', 1);
    if (mode === 'balanced' && cultivation) {
      cultivation = addCultivationXp(cultivation, 10).cultivation;
    }
    journal = addRecord(journal, {
      id: 'family-ledger',
      title: '清点家账',
      tag: mode === 'generous' ? '宽待乡邻' : mode === 'balanced' ? '秉公核账' : '收拢盘缠',
      location: '家宅正堂',
      outcome: `批示家中账册，收得${stoneGain}枚灵石作为行资。`,
      summary: `临行前在正堂清点家账，收妥${stoneGain}枚灵石行资，将家里田租账目安排明白。`,
    });
    noticeText = `家账已清，收得 ${stoneGain} 枚灵石行资。`;
  } else if (hotspotId === 'ancestral-box' && (choiceId === 'keepsake-carry' || choiceId === 'keepsake-leave')) {
    const isCarry = choiceId === 'keepsake-carry';
    if (isCarry) {
      const g1 = addItem(inventory, 'peiyuan_pill', 1, 'bag', '祖传乌木匣');
      if (g1.ok) inventory = g1.inventory;
      const g2 = addItem(inventory, 'stone', 2, 'bag', '祖传乌木匣');
      if (g2.ok) inventory = g2.inventory;
      noticeText = '携祖传旧物同行，得培元丹与二枚灵石。';
    } else {
      const g1 = addItem(inventory, 'ward_talisman', 2, 'bag', '管家酬赠');
      if (g1.ok) inventory = g1.inventory;
      const g2 = addItem(inventory, 'qingxin_powder', 1, 'bag', '管家酬赠');
      if (g2.ok) inventory = g2.inventory;
      bumpAffinity(story, 'steward', 1);
      noticeText = '留玉镇宅，管家赠护身符两张与清心散。';
    }
    story.family.keepsakeChoice = isCarry ? 'carry' : 'leave';
    story.sideQuests.familyFarewell.keepsakeChoice = isCarry ? 'carry' : 'leave';
    story.sideQuests.familyFarewell.stage = Math.max(story.sideQuests.familyFarewell.stage, 2);
    journal = addRecord(journal, {
      id: 'family-keepsake',
      title: '祖传木匣',
      tag: isCarry ? '携匣同行' : '留匣镇宅',
      location: '家宅正堂',
      outcome: isCarry ? '带走祖传培元丹与灵石助益修行。' : '留旧物镇宅，得护身符与清心散防身。',
      summary: isCarry
        ? '开乌木匣带走培元丹与灵石，留待破境。'
        : '决定将祖传镇宅旧物留在正堂护持家人，老管家感怀赠下护身符与清心散。',
    });
  }

  // SOUTH STREET
  else if (hotspotId === 'noodle' && choiceId === 'accept-noodle-debt') {
    story.sideQuests.noodleDebt.accepted = true;
    story.sideQuests.noodleDebt.stage = 1;
    bumpAffinity(story, 'noodle', 1);
    unlockScenes(story, ['herb-slope', 'bamboo-woods']);
    journal = upsertAgreement(journal, {
      id: 'noodle-debt',
      title: '面摊旧账',
      tag: '追讨账本',
      issuer: '面摊摊主',
      location: '青竹幽林',
      items: [],
      nextStep: '赴青竹幽林追回面摊账本。',
      summary: '面摊摊主的赊账本被黑风劫修抢走，逃往城外青竹幽林。擒贼、震慑或赎回皆可追回账本。',
    });
    noticeText = '接下「面摊旧账」，可赴青竹幽林寻贼。';
    keepDialogOpen = true;
  } else if (hotspotId === 'noodle' && choiceId === 'return-noodle-ledger') {
    const g1 = addItem(inventory, 'stone', 2, 'bag', '面摊酬谢');
    if (g1.ok) inventory = g1.inventory;
    story.sideQuests.noodleDebt.returned = true;
    story.sideQuests.noodleDebt.rewardBuff = true;
    story.sideQuests.noodleDebt.stage = 3;
    story.street.flags.knowsMistDelay = true;
    bumpAffinity(story, 'noodle', 2);
    heroPatch = { fullRestore: true };
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 20).cultivation;
    }
    journal = completeAgreement(journal, 'noodle-debt', {
      id: 'noodle-debt',
      title: '面摊旧账',
      tag: '账归原主',
      location: '城南长街',
      outcome: '追回面摊账本，获热面厚礼与渡口密讯。',
      summary: '将黑风劫修抢走的赊账本交还面摊摊主，饱食热面并获二灵石酬谢，摊主亦透露雾潭滞航内情。',
    });
    noticeText = '交还账本，热面回满状态并得二枚灵石！';
  } else if (hotspotId === 'noodle' && choiceId === 'eat-noodle') {
    heroPatch = { fullRestore: true };
    noticeText = '热汤面下肚，气血与灵气尽数恢复。';
  } else if (hotspotId === 'herb' && choiceId === 'accept-herb-trail') {
    story.sideQuests.herbTrail.accepted = true;
    story.sideQuests.herbTrail.stage = 1;
    bumpAffinity(story, 'herbalist', 1);
    unlockScenes(story, ['herb-slope', 'bamboo-woods']);
    journal = upsertAgreement(journal, {
      id: 'herb-trail',
      title: '百草寻踪',
      tag: '寻三味药',
      issuer: '药铺掌柜',
      location: '百草药铺',
      items: ['herb', 'bamboo_dew', 'cold_stone'],
      nextStep: '集三味药回百草药铺配药。',
      summary: '临江渡口船家染上江寒。需收集青露灵草、竹心露以及寒潭石（或清心散），交回百草药铺配药。',
    });
    noticeText = '接下「百草寻踪」，寻三味灵材配药。';
    keepDialogOpen = true;
  } else if (hotspotId === 'herb' && choiceId === 'deliver-herb-bundle') {
    const r1 = removeItemByDef(inventory, 'herb', 1, 'bag');
    if (!r1.ok) return buildChoiceResult({ ok: false, error: '行囊缺少青露灵草。' });
    const r2 = removeItemByDef(r1.inventory, 'bamboo_dew', 1, 'bag');
    if (!r2.ok) return buildChoiceResult({ ok: false, error: '行囊缺少竹心露。' });
    const thirdDef = countUsableItem(r2.inventory, 'cold_stone', 'bag') >= 1 ? 'cold_stone' : 'qingxin_powder';
    const r3 = removeItemByDef(r2.inventory, thirdDef, 1, 'bag');
    if (!r3.ok) return buildChoiceResult({ ok: false, error: '行囊缺少寒潭石或清心散。' });
    inventory = r3.inventory;
    story.sideQuests.herbTrail.deliveredHerbs = true;
    story.sideQuests.herbTrail.stage = 2;
    bumpAffinity(story, 'herbalist', 2);
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 15).cultivation;
    }
    journal = upsertAgreement(journal, {
      id: 'herb-trail',
      title: '百草寻踪',
      tag: '送药渡口',
      issuer: '药铺掌柜',
      location: '临江渡口',
      items: [],
      nextStep: '赴临江渡口送驱寒汤药。',
      summary: '三味药材已交百草药铺煎成驱寒汤药。前往临江渡口送予染寒的船家，可解其病苦。',
    });
    noticeText = '驱寒汤药配成，请赴临江渡口交予船家！';
  } else if (hotspotId === 'pier-outpost' && choiceId === 'ask-mist-delay') {
    story.street.flags.knowsMistDelay = true;
    story.street.flags.knowsPier = true;
    unlockScenes(story, ['craft-lane', 'herb-slope', 'river-pier']);
    noticeText = '得知雾潭水煞扰江，线索指向东山旧祠。';
    noticeTone = 'info';
    keepDialogOpen = true;
  } else if (hotspotId === 'noticeboard' && choiceId === 'read-notice') {
    if (!story.street.noticeRead && cultivation) {
      cultivation = addCultivationXp(cultivation, 5).cultivation;
    }
    story.street.noticeRead = true;
    story.street.flags.knowsCraftLane = true;
    story.street.flags.knowsSlope = true;
    story.street.flags.knowsMistDelay = true;
    unlockScenes(story, ['academy-hall', 'tea-house', 'craft-lane', 'herb-slope', 'river-pier']);
    noticeText = '城南近讯已记入舆图，茶楼坊市皆可快行。';
    noticeTone = 'info';
  }

  // TEA HOUSE
  else if (hotspotId === 'storyteller' && choiceId === 'hear-hero-tale') {
    story.teaHouse.metStoryteller = true;
    const firstHear = !story.teaHouse.heroTaleHeard;
    story.teaHouse.heroTaleHeard = true;
    if (firstHear) {
      bumpAffinity(story, 'storyteller', 1);
      if (cultivation) {
        cultivation = addCultivationXp(cultivation, 15).cultivation;
      }
    }
    noticeText = firstHear
      ? '满座听客击节叫好，赞你壮举，灵元增十五！'
      : '茶楼新段再起，满座皆颂你的问途奇功！';
    keepDialogOpen = true;
  } else if (hotspotId === 'storyteller' && choiceId === 'listen-tale') {
    const day = state.clock?.day || 1;
    story.teaHouse.metStoryteller = true;
    if (!story.teaHouse.talesHeardDays.includes(day)) {
      story.teaHouse.talesHeardDays.push(day);
      bumpAffinity(story, 'storyteller', 1);
      if (cultivation) {
        cultivation = addCultivationXp(cultivation, 10).cultivation;
      }
    }
    story.sideQuests.teaWind.met = true;
    story.sideQuests.teaWind.stage = Math.max(story.sideQuests.teaWind.stage, 1);
    unlockScenes(story, ['craft-lane', 'herb-slope', 'cliff-pavilion']);
    if (!story.teaHouse.debateWon) {
      journal = upsertAgreement(journal, {
        id: 'tea-wind',
        title: '茶楼听风',
        tag: '三轮论道',
        issuer: '说书先生',
        location: '临水茶楼',
        items: [],
        nextStep: '与说书先生三轮论道赢密信。',
        summary: '听罢茶楼近闻，上台与说书先生以攻、守、化三轮论道胜出，可赢取茶楼密信探寻望江古亭石匣。',
      });
    }
    noticeText = '听罢今日风闻，灵元微增并记下古亭传闻。';
    keepDialogOpen = true;
  } else if (hotspotId === 'rival-guest' && choiceId === 'meet-rival-toast') {
    story.teaHouse.metRival = true;
    story.sideQuests.cliffDuel.met = true;
    story.sideQuests.cliffDuel.stage = Math.max(story.sideQuests.cliffDuel.stage, 1);
    unlockScenes(story, ['herb-slope', 'bamboo-woods', 'cliff-pavilion']);
    if (!story.teaHouse.rivalToasted) {
      story.teaHouse.rivalToasted = true;
      bumpAffinity(story, 'rivalNpc', 1);
      const added = addItem(inventory, 'qingxin_powder', 1, 'bag', '陆沉舟相赠');
      if (added.ok) inventory = added.inventory;
      journal = upsertAgreement(journal, {
        id: 'cliff-duel',
        title: '望江论剑',
        tag: '古亭之约',
        issuer: '陆沉舟',
        location: '望江古亭',
        items: [],
        nextStep: '登望江古亭与陆沉舟论剑。',
        summary: '在临水茶楼与流云剑客陆沉舟举盏相约，前往城东望江古亭展开剑道切磋。',
      });
      noticeText = '与陆沉舟定下古亭之约，获赠清心散！';
    } else {
      noticeText = '陆沉舟微笑颔首，静候你登望江古亭。';
      noticeTone = 'info';
    }
    keepDialogOpen = true;
  } else if (hotspotId === 'rival-guest' && choiceId === 'ask-rival-stance') {
    story.teaHouse.metRival = true;
    noticeText = '其起金盾反击势时，金系厚土引雷可破！';
    noticeTone = 'info';
    keepDialogOpen = true;
  } else if (hotspotId === 'tea-table' && choiceId === 'search-tea-frag') {
    const added = addItem(inventory, 'scroll_frag', 1, 'bag', '临水茶案暗格');
    if (!added.ok) return buildChoiceResult({ ok: false, error: added.error });
    inventory = added.inventory;
    story.scrollFrags.teaTable = true;
    unlockScenes(story, ['academy-hall']);
    noticeText = '自茶案暗格拾得「传法残卷」，可交传法书院！';
  } else if (hotspotId === 'tea-table' && choiceId === 'tea-drink') {
    heroPatch = { fullRestore: true };
    noticeText = '临水品茗一杯，气血与灵气尽数恢复。';
  } else if (hotspotId === 'tea-table' && choiceId === 'tea-wait') {
    clockAdvance = 1;
    heroPatch = { fullRestore: true };
    story.teaHouse.teaRestTurn = (state.clock?.totalTurns ?? 0) + 1;
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 10).cultivation;
    }
    noticeText = '临水听风候过一时段，状态回满灵元增十。';
  } else if (
    (hotspotId === 'noodle' || hotspotId === 'herb' || hotspotId === 'pier-outpost') &&
    ['token', 'stone', 'art', 'flight'].includes(choiceId)
  ) {
    const method = choiceId;
    if (method === 'stone') {
      const paid = removeItemByDef(inventory, 'stone', 1, 'bag');
      if (!paid.ok) return buildChoiceResult({ ok: false, error: '随身灵石不足一枚。' });
      inventory = paid.inventory;
    }

    if (hotspotId === 'noodle') {
      bumpAffinity(story, 'noodle', 1);
      if (method === 'token') {
        story.street.flags.knowsPier = true;
        noticeText = '面摊摊主指明了临江渡口候船规矩。';
      } else if (method === 'stone') {
        story.street.flags.knowsSlope = true;
        story.street.flags.knowsWolfHabit = true;
        noticeText = '打听出灵草坡妖狼贪石畏安神草香。';
      } else if (method === 'art') {
        story.street.flags.knowsSlope = true;
        noticeText = '食客称赞身手，指明城外灵草坡。';
      }
    } else if (hotspotId === 'herb') {
      bumpAffinity(story, 'herbalist', 1);
      if (method === 'token') {
        const g1 = addItem(inventory, 'remedy', 1, 'bag', '百草药铺');
        if (!g1.ok) return buildChoiceResult({ ok: false, error: g1.error });
        const g2 = addItem(g1.inventory, 'elixir', 1, 'bag', '百草药铺');
        if (!g2.ok) return buildChoiceResult({ ok: false, error: g2.error });
        inventory = g2.inventory;
        story.street.flags.knowsSlope = true;
        story.street.flags.knowsWolfHabit = true;
        noticeText = '掌柜赠下安神草包与回气丹各一。';
      } else if (method === 'stone') {
        const g1 = addItem(inventory, 'elixir', 1, 'bag', '街市购得');
        if (!g1.ok) return buildChoiceResult({ ok: false, error: g1.error });
        const g2 = addItem(g1.inventory, 'remedy', 1, 'bag', '街市购得');
        if (!g2.ok) return buildChoiceResult({ ok: false, error: g2.error });
        inventory = g2.inventory;
        noticeText = '购得回气丹与安神草包收入行囊。';
      } else if (method === 'art') {
        const g1 = addItem(inventory, 'herb', 1, 'bag', '百草药铺');
        if (!g1.ok) return buildChoiceResult({ ok: false, error: g1.error });
        inventory = g1.inventory;
        story.street.flags.knowsSlope = true;
        noticeText = '凝气辨出青露灵草，获赠一株。';
      }
    } else if (hotspotId === 'pier-outpost') {
      if (method === 'token') {
        story.street.flags.hasCabinPromise = true;
        story.street.flags.knowsPier = true;
        if (countItem(inventory, 'pier_pass', 'all') === 0) {
          const g1 = addItem(inventory, 'pier_pass', 1, 'bag', '渡口前哨');
          if (!g1.ok) return buildChoiceResult({ ok: false, error: g1.error });
          inventory = g1.inventory;
        }
        noticeText = '管事验过玉简，为你在渡口留妥客舱。';
      } else if (method === 'stone') {
        story.street.flags.knowsPier = true;
        if (countItem(inventory, 'pier_pass', 'all') === 0) {
          const g1 = addItem(inventory, 'pier_pass', 1, 'bag', '渡口前哨');
          if (!g1.ok) return buildChoiceResult({ ok: false, error: g1.error });
          inventory = g1.inventory;
        }
        noticeText = '立下渡口船契，赴渡口可径直登舟。';
      } else if (method === 'flight') {
        story.street.flags.hasFreePassage = true;
        story.street.flags.knowsPier = true;
        noticeText = '御风之姿折服管事，允免过江船资。';
      }
    }

    story.street.steps.push({ spot: hotspotId, method });
    unlockScenes(story, ['craft-lane', 'herb-slope', 'river-pier']);
    const tpl = STREET_LOG_TEMPLATES[`${hotspotId}:${method}`];
    if (tpl) {
      journal = addRecord(journal, {
        id: tpl.id,
        title: tpl.title,
        tag: tpl.tag,
        location: SCENE_META['south-street'].name,
        outcome: tpl.outcome,
        summary: tpl.summary,
      });
    }

    if (journal.agreements.some((a) => a.id === 'south-outing')) {
      const nextStep = story.street.flags.knowsSlope
        ? '赴灵草坡、茶楼或百艺坊市。'
        : '逛长街茶楼坊市再出城历练。';
      journal = upsertAgreement(journal, {
        id: 'south-outing',
        title: '辞家问市',
        tag: '已有眉目',
        issuer: '银发老师',
        location: '城南长街',
        items: countItem(inventory, 'pier_pass', 'bag') > 0 ? ['token', 'pier_pass'] : ['token'],
        nextStep,
        summary: '城南长街已有所获，可赴百艺坊市采买丹符，或出城往灵草坡与青竹幽林历练破境。',
      });
    }
    keepDialogOpen = true;
  }

  // CRAFT LANE
  else if (hotspotId === 'alchemist' && choiceId === 'ask-fire-tip') {
    if (!story.craft.metAlchemist) {
      story.craft.metAlchemist = true;
      bumpAffinity(story, 'alchemist', 1);
      const added = addItem(inventory, 'herb', 1, 'bag', '丹师赠草');
      if (added.ok) inventory = added.inventory;
      noticeText = '记下控火诀，丹师赠一株青露灵草试手。';
    } else {
      noticeText = '指针落金区成上品，丹药符箓多出一份。';
      noticeTone = 'info';
    }
    keepDialogOpen = true;
  } else if (hotspotId === 'talisman-master' && choiceId === 'ask-talisman-tip') {
    if (!story.craft.metTalisman) {
      story.craft.metTalisman = true;
      bumpAffinity(story, 'talisman', 1);
      const added = addItem(inventory, 'talisman_paper', 1, 'bag', '画师赠纸');
      if (added.ok) inventory = added.inventory;
      noticeText = '习得水引金破盾诀，获赠残符纸一张。';
    } else {
      noticeText = '柔水浸润后接引雷符，破盾且增伤四成半。';
      noticeTone = 'info';
    }
    keepDialogOpen = true;
  } else if (hotspotId === 'forge-stall' && choiceId === 'forge-refine') {
    const paid = removeItemByDef(inventory, 'stone', 2, 'bag');
    if (!paid.ok) return buildChoiceResult({ ok: false, error: '随身灵石不足两枚。' });
    let inv = paid.inventory;
    const g1 = addItem(inv, 'flame_sand', 1, 'bag', '铁匠铺子');
    if (g1.ok) inv = g1.inventory;
    const g2 = addItem(inv, 'ward_talisman', 1, 'bag', '铁匠铺子');
    if (g2.ok) inv = g2.inventory;
    inventory = inv;
    story.craft.metForge = true;
    story.craft.forgeRefined = true;
    bumpAffinity(story, 'blacksmith', 1);
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 20).cultivation;
    }
    noticeText = '购得赤焰砂与护身符，炼器心得已记下。';
    keepDialogOpen = true;
  } else if (hotspotId === 'night-merchant' && (choiceId === 'appraise-sense' || choiceId === 'appraise-barter')) {
    if (choiceId === 'appraise-barter') {
      const paid = removeItemByDef(inventory, 'stone', 3, 'bag');
      if (!paid.ok) return buildChoiceResult({ ok: false, error: '随身灵石不足三枚。' });
      const bonusDef = countUsableItem(paid.inventory, 'elixir', 'bag') >= 1 ? 'elixir' : 'herb';
      const paid2 = removeItemByDef(paid.inventory, bonusDef, 1, 'bag');
      if (!paid2.ok) return buildChoiceResult({ ok: false, error: '需另附一颗回气丹或青露灵草。' });
      inventory = paid2.inventory;
    }
    story.craft.metNightMerchant = true;
    story.sideQuests.nightTalk.met = true;
    story.sideQuests.nightTalk.appraised = true;
    story.sideQuests.nightTalk.method = choiceId === 'appraise-sense' ? 'sense' : 'barter';
    story.sideQuests.nightTalk.stage = 2;
    noticeText =
      choiceId === 'appraise-sense'
        ? '灵觉辨出暗纹真品，书商爽快开启暗匣！'
        : '旧书商收下灵石草丹，欣然为你开启暗匣。';
    keepDialogOpen = true;
  } else if (
    hotspotId === 'night-merchant' &&
    (choiceId === 'claim-dark-robe' || choiceId === 'claim-lotus-seal' || choiceId === 'claim-hidden-art')
  ) {
    let rewardLabel = '';
    if (choiceId === 'claim-dark-robe') {
      const g = addItem(inventory, 'dark_robe', 1, 'bag', '子夜书摊');
      if (!g.ok) return buildChoiceResult({ ok: false, error: g.error });
      inventory = g.inventory;
      rewardLabel = '玄墨云衫';
      story.sideQuests.nightTalk.reward = 'dark_robe';
    } else if (choiceId === 'claim-lotus-seal') {
      const g = addItem(inventory, 'lotus_seal', 1, 'bag', '子夜书摊');
      if (!g.ok) return buildChoiceResult({ ok: false, error: g.error });
      inventory = g.inventory;
      rewardLabel = '青莲印';
      story.sideQuests.nightTalk.reward = 'lotus_seal';
    } else {
      const bonusArtId = pickUnlearnedArtId(state);
      const bonusArtName = artNameOf(bonusArtId);
      const g = addItem(inventory, 'text.' + bonusArtId, 1, 'bag', '子夜书摊');
      if (!g.ok) return buildChoiceResult({ ok: false, error: g.error });
      inventory = g.inventory;
      rewardLabel = `《${bonusArtName}》`;
      story.sideQuests.nightTalk.reward = 'text.' + bonusArtId;
    }
    story.sideQuests.nightTalk.stage = 3;
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 25).cultivation;
    }
    journal = completeAgreement(journal, 'night-talk', {
      id: 'night-talk',
      title: '坊市夜谈',
      tag: '子夜得珍',
      location: '百艺坊市',
      outcome: `子夜访旧书摊辨真开匣，喜得${rewardLabel}。`,
      summary: `子夜独访百艺坊市暗巷旧书摊，破局开启暗匣，挑得${rewardLabel}收入行囊。`,
    });
    noticeText = `喜得${rewardLabel}，已放入随身行囊！`;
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
