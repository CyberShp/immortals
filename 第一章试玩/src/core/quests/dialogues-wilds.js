// Wilds & Dungeon scenes interactions & choice resolvers:
// herb-slope (灵草坡), bamboo-woods (青竹幽林), old-shrine (荒郊旧祠), mist-cave (雾潭古洞).
// Zero DOM, zero Three.js. Every UI label <=6, tag <=4, sublabel <=8, detail/reason/nextStep <=25.

import { ARTS, getArtById } from '../combat.js';
import { addCultivationXp, learnArt, recordArtUsage } from '../cultivation.js';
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
import { cloneValue } from '../rules.js';
import {
  artNameOf,
  buildChoiceResult,
  buildInteraction,
  bumpAffinity,
  choice,
  ensureWave3Story,
  getAffinityTag,
  getLearnedArtIds,
  recordNpcMet,
  safeUnlockCompanion,
  unlockScenes,
} from './story-schema.js';
import { isGatherNodeReady } from './world-graph.js';
import { applyShrineChoice, getShrineInteraction } from './shrine-puzzle.js';

export const SLOPE_METHOD_LABELS = Object.freeze({
  combat: { label: '实战驱狼', tag: '阵斩妖狼', outcome: '以所学法术正面击退青鳞妖狼，救下采药人。' },
  remedy: { label: '药香安抚', tag: '安神退狼', outcome: '撒出百草药铺安神草包，安抚妖狼救下药客。' },
  'stone-decoy': { label: '抛石引开', tag: '声东击西', outcome: '向崖边掷出一枚灵石引开妖狼，救出采药人。' },
  'art-deter': { label: '术威惊退', tag: '智退妖狼', outcome: '依闻知的狼性虚张术势，震退妖狼解救药客。' },
});

// Pick up to 3 unlearned arts prioritizing combo partners & matching spirit roots.
function getSteleArtCandidates(state) {
  const learned = new Set(getLearnedArtIds(state));
  const candidates = [];
  const push = (id) => {
    if (id && !learned.has(id) && !candidates.includes(id) && getArtById(id)) {
      candidates.push(id);
    }
  };

  // Combo synergies first: wood <-> fire, water <-> metal
  if (learned.has('wood')) push('fire');
  if (learned.has('fire')) push('wood');
  if (learned.has('water')) push('metal');
  if (learned.has('metal')) push('water');

  // Matching spirit root arts
  const roots = state?.hero?.aptitude?.roots || [];
  const rootMap = [
    ['metal', 0],
    ['wood', 1],
    ['water', 2],
    ['fire', 3],
    ['earth', 4],
  ];
  for (const [id, idx] of rootMap) {
    if (roots[idx] > 0) push(id);
  }

  // Fallback balanced spread
  for (const art of ARTS) {
    push(art.id);
    if (candidates.length >= 3) break;
  }
  return candidates.slice(0, 3);
}

export function getWildsInteraction(state, hotspotId) {
  const { story, inventory, loadout, hero, cultivation } = state;
  const clock = state.clock || { day: 1, slot: 'morning', totalTurns: 0 };
  const realm = cultivation?.realm ?? 1;
  const lesson = story.lesson;
  const artName = lesson.learnedArtId ? artNameOf(lesson.learnedArtId) : '';
  const stones = countUsableItem(inventory, 'stone', 'bag');

  // Delegate Old Shrine hotspots
  if (
    hotspotId === 'shrine-guard' ||
    hotspotId === 'lantern-left' ||
    hotspotId === 'lantern-mid' ||
    hotspotId === 'lantern-right' ||
    hotspotId === 'golem' ||
    hotspotId === 'ancient-stele'
  ) {
    return getShrineInteraction(state, hotspotId);
  }

  // =========================================================================
  // 5. HERB SLOPE (灵草坡)
  // =========================================================================
  if (hotspotId === 'wolf') {
    if (story.slope.status === 'resolved') {
      return buildInteraction({
        hotspotId: 'wolf',
        title: '灵草石径',
        speaker: '空坡石径',
        tag: '险情已解',
        line: '青鳞妖狼已经退入深林，坡上石径再无阻拦，清风里尽是青露草香。',
        choices: [
          choice({
            id: 'leave',
            label: '继续前行',
            sublabel: '前路通畅',
            tag: '前行',
            detail: '可采收青露灵草，或东入青竹幽林与下坡赴渡口。',
          }),
        ],
      });
    }

    const hasRemedy = countUsableItem(inventory, 'remedy', 'bag') >= 1;
    const canDeter = Boolean(lesson.learnedArtId) && story.street.flags.knowsWolfHabit;
    const needsRest = hero && (hero.hp < loadout.maxHp || hero.qi < loadout.maxQi);

    const choices = [
      choice({
        id: 'fight',
        label: '拔招迎战',
        sublabel: '实战驱狼',
        tag: '交手',
        detail: '正面对战青鳞妖狼，躲开红线扑击与扇刃。',
        disabled: !lesson.learnedArtId,
        disabledReason: '尚未习得入门术法，难与妖狼交手。',
      }),
      choice({
        id: 'remedy',
        label: '撒安神草',
        sublabel: '耗安神草包',
        tag: '安抚',
        detail: '撒出药铺安神草包，药香散开令妖狼伏退。',
        disabled: !hasRemedy,
        disabledReason: '需先在百草药铺取得安神草包。',
      }),
      choice({
        id: 'stone-decoy',
        label: '抛石引开',
        sublabel: '耗一枚灵石',
        tag: '引开',
        detail: '向林边掷出一枚灵石，趁妖狼扑逐救走药客。',
        disabled: stones < 1,
        disabledReason: '随身灵石不足一枚，无法抛石引开。',
      }),
      choice({
        id: 'art-deter',
        label: '扬术惊退',
        sublabel: artName ? '展' + artName : '展所学术法',
        tag: '惊退',
        detail: '依城南打听的狼性虚张术势，将妖狼震退。',
        disabled: !canDeter,
        disabledReason: '需先在城南面摊或药铺摸清妖狼习性。',
      }),
    ];
    if (story.slope.status === 'retreated' || needsRest) {
      choices.push(
        choice({
          id: 'rest',
          label: '调息重整',
          sublabel: '回满气血',
          tag: '休整',
          detail: '退至坡下调息片刻，恢复气血与灵气再试。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'leave',
        label: '暂且避开',
        sublabel: '先做准备',
        tag: '作罢',
        detail: '先不惊动妖狼，可回长街备药或东去竹林历练。',
      }),
    );

    return buildInteraction({
      hotspotId: 'wolf',
      title: '青鳞妖狼',
      speaker: '青鳞妖狼',
      tag: story.slope.status === 'retreated' ? '仍在盘踞' : '龇牙伏草',
      line:
        story.slope.status === 'retreated'
          ? '青鳞妖狼仍伏在石径当中，见你折返，背脊鳞片再度竖起。'
          : '一头青鳞妖狼拦在灵草坡石径前，将负伤的采药人逼在青岩之后。',
      choices,
    });
  }

  if (hotspotId === 'gatherer') {
    const needsRest = hero && (hero.hp < loadout.maxHp || hero.qi < loadout.maxQi);
    if (story.slope.status !== 'resolved') {
      const choices = [];
      if (needsRest) {
        choices.push(
          choice({
            id: 'rest',
            label: '借地调息',
            sublabel: '回满气血',
            tag: '休整',
            detail: '在青岩后稍作喘息，恢复全部气血灵气。',
          }),
        );
      }
      choices.push(
        choice({
          id: 'fight-wolf',
          label: '出手解围',
          sublabel: '迎战妖狼',
          tag: '交手',
          detail: '拔招迎战青鳞妖狼，替负伤采药人解围。',
          disabled: !lesson.learnedArtId,
          disabledReason: '尚未习得术法，不可贸然上前。',
        }),
        choice({
          id: 'leave',
          label: '先看地形',
          sublabel: '另寻他法',
          tag: '作罢',
          detail: '先观察妖狼动静，决定迎战还是用药智取。',
        }),
      );
      return buildInteraction({
        hotspotId: 'gatherer',
        title: '山坡采药人',
        speaker: '采药人',
        portraitKey: 'gatherer',
        affinityTag: getAffinityTag(story, 'gatherer'),
        tag: '受困岩后',
        line:
          story.slope.status === 'retreated'
            ? '“方才真是险！你先歇口气，那畜生贪灵石，也最怕药铺的安神草香。”'
            : '“小友留步！青鳞妖狼堵在路中，硬拼或是用药引开它才过得去！”',
        choices,
      });
    }

    const choices = [];
    if (needsRest) {
      choices.push(
        choice({
          id: 'rest',
          label: '歇脚调息',
          sublabel: '回满气血',
          tag: '休整',
          detail: '与采药人并坐歇息，气血与灵气尽数恢复。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'leave',
        label: '渡口再会',
        sublabel: '东去或赴渡',
        tag: '告辞',
        detail: '收好木牌告别采药人，可东入青竹林或赴渡口。',
      }),
    );
    return buildInteraction({
      hotspotId: 'gatherer',
      title: '山坡采药人',
      speaker: '采药人',
      portraitKey: 'gatherer',
      affinityTag: getAffinityTag(story, 'gatherer'),
      tag: '承情致谢',
      line: '“多亏小友搭救！木牌你收好，东边青竹幽林常生竹心露，临江启程时我定去渡口送你！”',
      choices,
    });
  }

  if (hotspotId === 'spirit-herb') {
    if (story.slope.status !== 'resolved') {
      return buildInteraction({
        hotspotId: 'spirit-herb',
        title: '青露灵草',
        speaker: '灵草丛',
        tag: '妖狼近侧',
        line: '石缝间生着几株青露灵草，叶尖凝露，但妖狼就在近侧虎视眈眈。',
        choices: [
          choice({
            id: 'leave',
            label: '先解狼患',
            sublabel: '不可轻取',
            tag: '作罢',
            detail: '须先赶走或引开青鳞妖狼，再安心采草。',
          }),
        ],
      });
    }

    const ready = isGatherNodeReady(story, clock, 'spirit-herb');
    const choices = [];
    if (ready) {
      choices.push(
        choice({
          id: 'harvest',
          label: '采摘灵草',
          sublabel: '得二株青露草',
          tag: '采草',
          detail: '小心采下两株青露灵草收入行囊，换时段再生。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'leave',
        label: '收手离开',
        sublabel: '继续前行',
        tag: '作罢',
        detail: '离开草丛，可往灵泉吐纳、东入竹林或赴渡口。',
      }),
    );

    return buildInteraction({
      hotspotId: 'spirit-herb',
      title: '青露灵草',
      speaker: '灵草丛',
      tag: ready ? '露气清香' : '新芽待长',
      line: ready
        ? '石缝间的青露灵草正值鲜嫩，叶尖凝着清凉露珠，可采下一束。'
        : '草丛留了根苗蓄势，待下一个时段露气重凝便可再采。',
      choices,
    });
  }

  if (hotspotId === 'spirit-spring') {
    const usedThisTurn = story.slope.springUsedTurn === clock.totalTurns;
    return buildInteraction({
      hotspotId: 'spirit-spring',
      title: '山间灵泉',
      speaker: '清冽灵泉',
      tag: usedThisTurn ? '泉气渐复' : '灵气充盈',
      line: '青岩缝中涌出一汪清冽灵泉，灵雾缭绕，在此吐纳比寻常庭院事半功倍。',
      choices: [
        choice({
          id: 'spring-meditate',
          label: '泉畔吐纳',
          sublabel: '增灵元进一时',
          tag: '吐纳',
          detail: '借山间灵泉吐纳一时段，大增灵元并回满状态。',
        }),
        choice({
          id: 'rest',
          label: '掬水调息',
          sublabel: '回满气血灵气',
          tag: '休整',
          detail: '掬饮清泉稍作歇息，不耗时段回满气血灵气。',
        }),
        choice({
          id: 'leave',
          label: '起身离开',
          sublabel: '继续探山',
          tag: '作罢',
          detail: '离开灵泉，继续在灵草坡或东去青竹幽林游历。',
        }),
      ],
    });
  }

  // =========================================================================
  // 6. BAMBOO WOODS (青竹幽林) — Side Quests: 面摊旧账 & 竹林剑痕
  // =========================================================================
  if (hotspotId === 'wood-scout') {
    const bs = story.sideQuests.bambooSword;
    const rogueCleared = story.bamboo.rogueStatus === 'cleared';
    let line;
    if (bs.comprehended) {
      line = '“你能悟出碑上剑痕新术，天分不俗！东出竹林便是荒郊旧祠，近来水气重得反常。”';
    } else if (story.bamboo.scoutTalked) {
      line = '“林中残碑晨时看剑势，夜里显灵纹。若肯随我林间拆招一番，悟碑也更快些。”';
    } else {
      line = '“止步，林深多雾！前头有个黑风劫修专抢路人，东侧还立着一块刻满剑痕的古碑。”';
    }

    const choices = [
      choice({
        id: 'ask-woods',
        label: '打听林情',
        sublabel: '剑碑与旧祠路',
        tag: '消息',
        detail: '打听剑痕古碑晨夜之秘与东侧荒郊旧祠去路。',
        done: story.bamboo.scoutTalked,
      }),
      choice({
        id: 'scout-drill',
        label: '林间拆招',
        sublabel: '进一时增熟练',
        tag: '练招',
        detail: '与散修拆招一时段，增术法熟练度与灵元助悟碑。',
        disabled: !lesson.learnedArtId,
        disabledReason: '尚未习得术法，暂难与散修拆招。',
        done: bs.scoutSparred,
      }),
    ];
    if (rogueCleared && !story.bamboo.stashFound) {
      choices.push(
        choice({
          id: 'claim-stash',
          label: '取贼窟藏',
          sublabel: '得焰砂符纸石',
          tag: '缴获',
          detail: '随散修掘出黑风劫修藏在竹根下的炼器符材。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'leave',
        label: '拱手告辞',
        sublabel: '探访竹林',
        tag: '作罢',
        detail: '辞别巡林散修，去察看古碑、灵露或东去旧祠。',
      }),
    );

    return buildInteraction({
      hotspotId: 'wood-scout',
      title: '巡林散修',
      speaker: '巡林散修',
      portraitKey: 'woodScout',
      affinityTag: getAffinityTag(story, 'woodScout'),
      tag: bs.scoutSparred ? '竹林同道' : '林间守望',
      line,
      choices,
    });
  }

  if (hotspotId === 'sword-stele') {
    const bs = story.sideQuests.bambooSword;
    const isDay = clock.slot === 'morning' || clock.slot === 'noon';
    const hasRoot = Boolean(hero?.aptitude?.roots?.some((g) => g > 0));
    const seenAny = bs.morningSeen || bs.nightSeen;
    const canComprehend =
      !bs.comprehended &&
      ((bs.morningSeen && bs.nightSeen) || (seenAny && (bs.scoutSparred || hasRoot)));

    const fragTaken = Boolean(story.scrollFrags?.swordStele);
    if (bs.comprehended) {
      const doneChoices = [];
      if (!fragTaken) {
        doneChoices.push(
          choice({
            id: 'search-stele-frag',
            label: '取碑座残卷',
            sublabel: '得传法残卷',
            tag: '残卷',
            detail: '从剑痕古碑石座缝隙取出传法残卷，可交传法书院。',
          }),
        );
      }
      doneChoices.push(
        choice({
          id: 'leave',
          label: '稽首离开',
          sublabel: '收心前行',
          tag: '作罢',
          detail: '离开残碑，可在修行面板将新术装入二号槽位。',
        }),
      );
      return buildInteraction({
        hotspotId: 'sword-stele',
        title: '剑痕古碑',
        speaker: '竹林残碑',
        tag: fragTaken ? '已悟新术' : '碑藏残卷',
        line: `碑上剑痕与心中《${artNameOf(bs.artId)}》隐隐共鸣，清风吹竹沙沙作响。`,
        choices: doneChoices,
      });
    }

    const choices = [];
    if (!fragTaken) {
      choices.push(
        choice({
          id: 'search-stele-frag',
          label: '取碑座残卷',
          sublabel: '得传法残卷',
          tag: '残卷',
          detail: '从剑痕古碑石座缝隙取出传法残卷，可交传法书院。',
        }),
      );
    }
    if (canComprehend) {
      const candidates = getSteleArtCandidates(state);
      for (const artId of candidates) {
        const art = getArtById(artId);
        choices.push(
          choice({
            id: `comprehend-${artId}`,
            label: `悟${art.name}`,
            sublabel: `${art.tag}系新术`,
            tag: '顿悟',
            detail: `自碑痕中悟得《${art.name}》，直接入栏并增熟练。`,
          }),
        );
      }
    } else {
      choices.push(
        choice({
          id: 'observe-stele',
          label: isDay ? '日观剑痕' : '夜观灵纹',
          sublabel: isDay ? '察晨午招势' : '察暮夜气脉',
          tag: '观碑',
          detail: isDay
            ? '趁日光细察碑面纵横剑痕，悟得十五点灵元。'
            : '趁暮夜幽光察看碑内灵气走向，悟得十五点灵元。',
          done: isDay ? bs.morningSeen : bs.nightSeen,
        }),
        choice({
          id: 'wait-stele',
          label: '静候变时',
          sublabel: '进二时段换昼夜',
          tag: '候时',
          detail: '在碑前打坐静候两个时段，待昼夜交替再观碑纹。',
        }),
      );
    }

    choices.push(
      choice({
        id: 'leave',
        label: '收目离开',
        sublabel: '稍后再悟',
        tag: '作罢',
        detail: '暂离剑痕古碑，先在青竹幽林四处走走。',
      }),
    );

    const progressTag = bs.morningSeen && bs.nightSeen ? '昼夜俱明' : seenAny ? '初窥碑意' : '古刻斑驳';
    const line = canComprehend
      ? '晨光剑势与夜色灵纹在识海合一，碑上气韵流转，正可借势领悟一门全新术法！'
      : isDay
        ? '日光穿过竹叶映在残碑上，招痕纵横凛冽，若能在暮夜再观或与散修拆招，必有所悟。'
        : '暮夜微凉，残碑刻痕竟泛起淡青气脉，若能对照白日剑痕或引灵根感应，定可悟出新术。';

    return buildInteraction({
      hotspotId: 'sword-stele',
      title: '剑痕古碑',
      speaker: '竹林残碑',
      tag: progressTag,
      line,
      choices,
    });
  }

  if (hotspotId === 'rogue') {
    if (story.bamboo.rogueStatus === 'cleared') {
      return buildInteraction({
        hotspotId: 'rogue',
        title: '竹林空地',
        speaker: '青竹小径',
        tag: '恶修已退',
        line: '黑风劫修早已狼狈遁走，林间再无埋伏，唯余风穿青竹之声。',
        choices: [
          choice({
            id: 'leave',
            label: '继续前行',
            sublabel: '前路无阻',
            tag: '前行',
            detail: '沿竹径前行，可回面摊交账或东赴荒郊旧祠。',
          }),
        ],
      });
    }

    const learnedCount = getLearnedArtIds(state).length;
    const canIntimidate = realm >= 2 || learnedCount >= 2;
    return buildInteraction({
      hotspotId: 'rogue',
      title: '黑风劫修',
      speaker: '黑风劫修',
      tag: story.bamboo.rogueStatus === 'retreated' ? '虎视眈眈' : '截道拦路',
      line: story.sideQuests.noodleDebt.accepted
        ? '“嘿，面摊那本烂账就在老子怀里！想要回去，拿两枚灵石来赎，或者尝尝我的双刃！”'
        : '“站住！进了青竹幽林就得留点买路灵石。看你年纪轻轻，别自讨苦吃！”',
      choices: [
        choice({
          id: 'fight-rogue',
          label: '拔招擒贼',
          sublabel: '实战破劫修',
          tag: '交手',
          detail: '正面迎战黑风劫修，夺回面摊账本并缴获灵石。',
          disabled: !lesson.learnedArtId,
          disabledReason: '尚未习得术法，难与黑风劫修交手。',
        }),
        choice({
          id: 'intimidate-rogue',
          label: '威压震退',
          sublabel: '二层或双术可震',
          tag: '震慑',
          detail: '展露炼气二层气息或双术威势，迫使劫修丢账遁走。',
          disabled: !canIntimidate,
          disabledReason: '须突破炼气二层或习得两门以上术法。',
        }),
        choice({
          id: 'bribe-rogue',
          label: '付石赎账',
          sublabel: '耗二枚灵石',
          tag: '赎账',
          detail: '付二枚灵石换回面摊账本，不伤和气息事宁人。',
          disabled: stones < 2,
          disabledReason: '随身灵石不足两枚。',
        }),
        choice({
          id: 'leave',
          label: '暂且退开',
          sublabel: '整备再来',
          tag: '作罢',
          detail: '暂不冲突，可先去悟碑或回城备好丹符。',
        }),
      ],
    });
  }

  if (hotspotId === 'bamboo-dew-node') {
    const ready = isGatherNodeReady(story, clock, 'bamboo-dew-node');
    const choices = [];
    if (ready) {
      choices.push(
        choice({
          id: 'harvest-dew',
          label: '采集竹露',
          sublabel: '得二瓶竹心露',
          tag: '采集',
          detail: '收集竹节间凝成的两瓶竹心露，炼丹配药皆宜。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'leave',
        label: '收手离开',
        sublabel: '继续前行',
        tag: '作罢',
        detail: '离开竹丛，待下一时段竹心露再凝时可复采。',
      }),
    );
    return buildInteraction({
      hotspotId: 'bamboo-dew-node',
      title: '青竹灵露',
      speaker: '翠竹露节',
      tag: ready ? '灵露盈节' : '待时再凝',
      line: ready
        ? '几竿老青竹节间凝着晶莹清露，正是炼制培元丹与清心散的上佳竹心露。'
        : '此处竹心露方才采尽，待历法推进一个时段便会重新凝露。',
      choices,
    });
  }

  // =========================================================================
  // 7B. CLIFF PAVILION (望江古亭) — Side Quest: 望江论剑 & 茶楼密信暗匣
  // =========================================================================
  if (hotspotId === 'rival-duel') {
    const cp = story.cliffPavilion || {};
    const line = cp.duelWon
      ? '痛快！等你动身过江，我就去渡口。'
      : cp.duelDone
        ? '“好剑胆！记住我起金盾反击架势时，莫用寻常普攻硬撞，以金系、厚土或引雷破势即可。再来！”'
        : '“山风正好，大江在眼底奔流。你果然赴约而来！今日点到为止，且看你的极限踏影与术法连携！”';

    return buildInteraction({
      hotspotId: 'rival-duel',
      title: '陆沉舟',
      speaker: '陆沉舟',
      portraitKey: 'rivalNpc',
      affinityTag: getAffinityTag(story, 'rivalNpc'),
      tag: cp.duelWon ? '莫逆之交' : '望江论剑',
      line,
      choices: [
        choice({
          id: 'fight-rival',
          label: cp.duelWon ? '再叙一剑' : '拔招论剑',
          sublabel: '点到为止切磋',
          tag: '论剑',
          detail: '与陆沉舟切磋，首胜得灵元、丹药且其赴甲板同行。',
          disabled: !lesson.learnedArtId,
          disabledReason: '尚未习得术法，暂难与陆沉舟论剑。',
          done: Boolean(cp.duelWon),
        }),
        choice({
          id: 'rest',
          label: '亭中调息',
          sublabel: '回满气血灵气',
          tag: '休整',
          detail: '于古亭石凳调息片刻，回满全部气血与灵气。',
        }),
        choice({
          id: 'leave',
          label: '凭栏暂歇',
          sublabel: '察看古亭',
          tag: '作罢',
          detail: '暂不拔招，先去查看亭侧古石匣或凭崖吐纳。',
        }),
      ],
    });
  }

  if (hotspotId === 'cliff-chest') {
    const cp = story.cliffPavilion || {};
    if (cp.chestOpened) {
      return buildInteraction({
        hotspotId: 'cliff-chest',
        title: '古亭石匣',
        speaker: '青岩石匣',
        tag: '已取藏珍',
        line: '石匣暗扣已经敞开，里面的玄灵露与引雷符早已收入行囊。',
        choices: [
          choice({
            id: 'leave',
            label: '合上石盖',
            sublabel: '离开石龛',
            tag: '作罢',
            detail: '合上古亭石匣，转身望向江风绝壁。',
          }),
        ],
      });
    }

    const hasLetter = countItem(inventory, 'tea_letter', 'bag') > 0;
    const hasCold = countUsableItem(inventory, 'cold_stone', 'bag') >= 1;
    const canPry = realm >= 2 && hasCold;

    return buildInteraction({
      hotspotId: 'cliff-chest',
      title: '古亭石匣',
      speaker: '青岩石匣',
      tag: '密纹封匣',
      line: '古亭石龛藏着一只雕纹青岩石匣。匣盖刻有茶楼密信所载的暗扣机关，亦可借二层修为嵌寒潭石强启。',
      choices: [
        choice({
          id: 'open-chest-letter',
          label: '依信启匣',
          sublabel: '凭茶楼密信',
          tag: '密信',
          detail: '按茶楼密信暗扣无损启匣，得玄灵露、二引雷符三石。',
          disabled: !hasLetter,
          disabledReason: '需先在临水茶楼三轮论道赢取茶楼密信。',
        }),
        choice({
          id: 'open-chest-cold',
          label: '寒石强启',
          sublabel: '二层耗一寒石',
          tag: '破扣',
          detail: '以炼气二层真气嵌寒潭石震开石扣，得玄灵露二石。',
          disabled: !canPry,
          disabledReason: '须炼气二层且随身携带一块寒潭石。',
        }),
        choice({
          id: 'leave',
          label: '暂不启匣',
          sublabel: '先寻密信',
          tag: '作罢',
          detail: '暂不动石匣，可回临水茶楼三轮论道求取密信。',
        }),
      ],
    });
  }

  if (hotspotId === 'cliff-view') {
    return buildInteraction({
      hotspotId: 'cliff-view',
      title: '望江绝壁',
      speaker: '古亭崖台',
      tag: '灵风吐纳',
      line: '立于望江古亭绝壁石台，脚下云雾翻涌，远江红帆如豆，天地灵气奔涌清冽，最宜吐纳精进。',
      choices: [
        choice({
          id: 'cliff-meditate',
          label: '临风吐纳',
          sublabel: '进一时增卌元',
          tag: '吐纳',
          detail: '迎绝壁清风吐纳一时段，大增四十灵元并回满状态。',
        }),
        choice({
          id: 'rest',
          label: '凭崖歇气',
          sublabel: '回满气血灵气',
          tag: '休整',
          detail: '靠栏俯瞰大江喘息片刻，不耗时段回满状态。',
        }),
        choice({
          id: 'leave',
          label: '收步回亭',
          sublabel: '继续前行',
          tag: '作罢',
          detail: '转身回到古亭石阶，可往竹林或旧祠。',
        }),
      ],
    });
  }

  // =========================================================================
  // 8. MIST CAVE (雾潭古洞) — 3-Stage Chapter 1 Dungeon!
  // =========================================================================
  if (hotspotId === 'serpent') {
    if (story.cave.serpentDefeated) {
      return buildInteraction({
        hotspotId: 'serpent',
        title: '外潭水岸',
        speaker: '幽碧外潭',
        tag: '水蛇已除',
        line: '外潭水面已复平静，水煞灵蛇退散，前方封水阵门清晰可见。',
        choices: [
          choice({
            id: 'leave',
            label: '继续深入',
            sublabel: '赴封水阵门',
            tag: '前行',
            detail: '沿石堤深入古洞，查探封水阵门。',
          }),
        ],
      });
    }

    const hasRemedy = countUsableItem(inventory, 'remedy', 'bag') >= 1;
    const hasQingxin = countUsableItem(inventory, 'qingxin_powder', 'bag') >= 1;
    const canDistract = hasRemedy && hasQingxin;

    return buildInteraction({
      hotspotId: 'serpent',
      title: '水煞灵蛇',
      speaker: '水煞灵蛇',
      tag: '外潭拦路',
      line: '外潭水浪翻涌，一条通体青黑的水煞灵蛇盘踞石堤，吐信拦住通往深潭的阵门！',
      choices: [
        choice({
          id: 'fight-serpent',
          label: '迎战灵蛇',
          sublabel: '破外潭水煞',
          tag: '交手',
          detail: '正面斩退水煞灵蛇，缴获寒潭石与灵石。',
          disabled: !lesson.learnedArtId,
          disabledReason: '尚未习得术法，难敌水煞灵蛇。',
        }),
        choice({
          id: 'remedy-serpent',
          label: '合药驱蛇',
          sublabel: '耗草包清心散',
          tag: '智驱',
          detail: '投下安神草包与清心散净水驱蛇，免战开路。',
          disabled: !canDistract,
          disabledReason: '需同时携带安神草包与清心散。',
        }),
        choice({
          id: 'rest',
          label: '岸边调息',
          sublabel: '回满气血灵气',
          tag: '休整',
          detail: '退回洞口干燥处调息，回满气血与灵气。',
        }),
        choice({
          id: 'leave',
          label: '暂且后撤',
          sublabel: '备齐再战',
          tag: '作罢',
          detail: '先退回洞口，准备丹药与引雷符再来破关。',
        }),
      ],
    });
  }

  if (hotspotId === 'cave-array-gate') {
    if (story.cave.gateOpened) {
      return buildInteraction({
        hotspotId: 'cave-array-gate',
        title: '已开阵门',
        speaker: '洞窟石门',
        tag: '通往深潭',
        line: '封水阵门符光散尽，石门洞开，深潭传出阵阵低沉潮鸣。',
        choices: [
          choice({
            id: 'leave',
            label: '踏入深潭',
            sublabel: '直面妖将',
            tag: '前行',
            detail: '穿过石门步入雾潭深处，直面雾潭妖将。',
          }),
        ],
      });
    }

    const hasCharm = countItem(inventory, 'water_charm', 'bag') > 0;
    const hasThunder = countUsableItem(inventory, 'thunder_talisman', 'bag') >= 1;
    const hasCold2 = countUsableItem(inventory, 'cold_stone', 'bag') >= 2;
    const learnedCount = getLearnedArtIds(state).length;
    const canArtBreak = realm >= 2 && learnedCount >= 2;

    return buildInteraction({
      hotspotId: 'cave-array-gate',
      title: '封水阵门',
      speaker: '水纹石门',
      tag: '二段机关',
      line: '一道镌满水纹的厚重石门隔断深潭。可借镇水玉符无损引开，亦可用雷符、寒石或双术硬破。',
      choices: [
        choice({
          id: 'gate-charm',
          label: '玉符引开',
          sublabel: '凭镇水玉符',
          tag: '阵宝',
          detail: '高举镇水玉符映照水纹，石门无损洞开并增灵元。',
          disabled: !hasCharm,
          disabledReason: '行囊中未携带荒郊旧祠镇水玉符。',
        }),
        choice({
          id: 'gate-thunder',
          label: '引雷炸门',
          sublabel: '耗一张引雷符',
          tag: '破阵',
          detail: '以一张引雷符轰碎门心水印，强开深潭石门。',
          disabled: !hasThunder,
          disabledReason: '行囊中缺少引雷符。',
        }),
        choice({
          id: 'gate-stone',
          label: '寒石解印',
          sublabel: '耗二块寒潭石',
          tag: '解印',
          detail: '嵌入两块寒潭石平复门槽水压，石门缓缓开启。',
          disabled: !hasCold2,
          disabledReason: '随身寒潭石不足两块。',
        }),
        choice({
          id: 'gate-art',
          label: '双术强破',
          sublabel: '二层双术破印',
          tag: '强破',
          detail: '合两门术法之力震碎封门水印，不耗身外器物。',
          disabled: !canArtBreak,
          disabledReason: '须炼气二层且习得两门以上术法。',
        }),
        choice({
          id: 'leave',
          label: '暂不破门',
          sublabel: '稍后再开',
          tag: '作罢',
          detail: '先去采些寒潭石或回旧祠取镇水玉符。',
        }),
      ],
    });
  }

  if (hotspotId === 'cold-stone-node') {
    const ready = isGatherNodeReady(story, clock, 'cold-stone-node');
    const choices = [];
    if (ready) {
      choices.push(
        choice({
          id: 'harvest-cold-stone',
          label: '采寒潭石',
          sublabel: '得二块寒潭石',
          tag: '采矿',
          detail: '撬下两块冷雾凝结的寒潭石，可用于炼器配药。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'leave',
        label: '收手离开',
        sublabel: '继续探洞',
        tag: '作罢',
        detail: '离开矿石壁，换时段后寒潭石会再度凝生。',
      }),
    );

    return buildInteraction({
      hotspotId: 'cold-stone-node',
      title: '寒潭灵石',
      speaker: '幽寒岩壁',
      tag: ready ? '寒晶闪烁' : '尚待凝晶',
      line: ready
        ? '潮湿岩壁嵌着数枚莹蓝寒潭石，触手生凉，正是炼器与配药所需的稀罕灵材。'
        : '岩壁表层寒晶刚被采完，待下一时段潭雾浸润便会复生。',
      choices,
    });
  }

  if (hotspotId === 'tide-boss') {
    if (story.cave.bossDefeated) {
      return buildInteraction({
        hotspotId: 'tide-boss',
        title: '平息深潭',
        speaker: '清澈古潭',
        tag: '水患已平',
        line: '赤潮妖雾散尽，深潭化作一泓碧水，后侧水路捷径已可直通临江渡口。',
        choices: [
          choice({
            id: 'leave',
            label: '赴临江渡',
            sublabel: '水患已平',
            tag: '启程',
            detail: '沿水路捷径或舆图前往临江渡口，与众人作别启程。',
          }),
        ],
      });
    }

    const hasCharm = countItem(inventory, 'water_charm', 'bag') > 0;
    const charmHint = hasCharm
      ? '怀中镇水玉符隐隐嗡鸣——开战瞬间即可震碎其一阶段护体水盾！'
      : '其周身裹着厚重水盾，若先回旧祠求得镇水玉符，开战便可直破护盾！';
    const realmHint =
      realm >= 3
        ? '你已至炼气三层，三术齐备，正可在此一战平息江患！'
        : '妖将实力强横（半血后启二阶段安全环阵），备妥引雷符与三层修为更稳妥。';

    return buildInteraction({
      hotspotId: 'tide-boss',
      title: '雾潭妖将',
      speaker: '雾潭妖将',
      tag: hasCharm ? '玉符克制' : '深潭妖将',
      line: `赤潮翻涌，雾潭妖将踏浪而起！${charmHint}${realmHint}`,
      choices: [
        choice({
          id: 'fight-tide-boss',
          label: '决战妖将',
          sublabel: hasCharm ? '玉符碎盾决战' : '双阶段首领战',
          tag: '决战',
          detail: '直面雾潭妖将，二阶段踏影步进安全环阵破敌！',
          disabled: !lesson.learnedArtId,
          disabledReason: '尚未习得术法，不可贸然迎战妖将。',
        }),
        choice({
          id: 'rest',
          label: '潭边调息',
          sublabel: '回满气血灵气',
          tag: '休整',
          detail: '稳住呼吸回满气血灵气，查验三槽术法与符箓。',
        }),
        choice({
          id: 'leave',
          label: '暂避锋芒',
          sublabel: '先作筹备',
          tag: '作罢',
          detail: '暂退一步，可先回城炼丹破境或取镇水玉符。',
        }),
      ],
    });
  }

  return null;
}

export function applyWildsChoice(state, hotspotId, choiceId) {
  // Delegate Old Shrine
  if (
    hotspotId === 'shrine-guard' ||
    hotspotId === 'lantern-left' ||
    hotspotId === 'lantern-mid' ||
    hotspotId === 'lantern-right' ||
    hotspotId === 'golem' ||
    hotspotId === 'ancient-stele'
  ) {
    return applyShrineChoice(state, hotspotId, choiceId);
  }

  let story = ensureWave3Story(state.story);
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

  if (choiceId === 'fight' || choiceId === 'fight-wolf') {
    return buildChoiceResult({ combatTrigger: { mode: 'encounter', enemyId: 'wolf' } });
  }
  if (choiceId === 'fight-rogue') {
    return buildChoiceResult({ combatTrigger: { mode: 'encounter', enemyId: 'rogue' } });
  }
  if (choiceId === 'fight-serpent') {
    return buildChoiceResult({ combatTrigger: { mode: 'encounter', enemyId: 'serpent' } });
  }
  if (choiceId === 'fight-rival') {
    return buildChoiceResult({ combatTrigger: { mode: 'spar', enemyId: 'rival' } });
  }
  if (choiceId === 'fight-tide-boss') {
    return buildChoiceResult({ combatTrigger: { mode: 'encounter', enemyId: 'tide-boss' } });
  }
  if (choiceId === 'rest') {
    return buildChoiceResult({ restRecover: true });
  }

  // HERB SLOPE
  if (hotspotId === 'wolf' && (choiceId === 'remedy' || choiceId === 'stone-decoy' || choiceId === 'art-deter')) {
    if (choiceId === 'remedy') {
      const spent = removeItemByDef(inventory, 'remedy', 1, 'bag');
      if (!spent.ok) return buildChoiceResult({ ok: false, error: '行囊中缺少安神草包。' });
      inventory = spent.inventory;
      const bonusHerb = addItem(inventory, 'herb', 1, 'bag', '灵草坡');
      if (bonusHerb.ok) inventory = bonusHerb.inventory;
      noticeText = '安神草香散开，妖狼低伏退入深林。';
    } else if (choiceId === 'stone-decoy') {
      const spent = removeItemByDef(inventory, 'stone', 1, 'bag');
      if (!spent.ok) return buildChoiceResult({ ok: false, error: '随身灵石不足一枚。' });
      inventory = spent.inventory;
      noticeText = '灵石引走妖狼，趁机救出岩后采药人。';
    } else {
      noticeText = '依狼性虚张术势，青鳞妖狼惊退入林。';
    }

    if (countItem(inventory, 'gatherer_gift', 'all') === 0) {
      const gift = addItem(inventory, 'gatherer_gift', 1, 'bag', '山坡采药人');
      if (gift.ok) inventory = gift.inventory;
    }

    story.slope.status = 'resolved';
    story.slope.resolution = choiceId;
    story.slope.gathererSaved = true;
    bumpAffinity(story, 'gatherer', 2);
    unlockScenes(story, ['bamboo-woods', 'medicinal-valley', 'river-pier']);
    if (cultivation) {
      cultivation = safeUnlockCompanion(cultivation, 'gatherer');
      cultivation = addCultivationXp(cultivation, 25).cultivation;
    }

    const info = SLOPE_METHOD_LABELS[choiceId];
    journal = completeAgreement(journal, 'slope-crisis', {
      id: 'slope-crisis',
      title: '灵草坡解围',
      tag: info.tag,
      location: '灵草坡',
      outcome: info.outcome,
      summary: `在城外灵草坡以「${info.label}」化解青鳞妖狼之危，救下负伤采药人并获赠木牌谢礼。`,
    });
    journal = upsertAgreement(journal, {
      id: 'river-departure',
      title: '临江启程',
      tag: '待登舟',
      issuer: '采药人',
      location: '临江渡口',
      items: ['gatherer_gift', 'token'],
      nextStep: '东探竹林旧祠或赴渡口。',
      summary: '灵草坡险情已解，下坡石径畅通。可继续东入青竹幽林破境追查水患，或直接赴渡口候船。',
    });
    journal = setTrackedAgreement(journal, 'river-departure');
  } else if (hotspotId === 'spirit-herb' && choiceId === 'harvest') {
    const added = addItem(inventory, 'herb', 2, 'bag', '灵草坡');
    if (!added.ok) return buildChoiceResult({ ok: false, error: added.error });
    inventory = added.inventory;
    story.slope.herbHarvested = true;
    story.gathering['spirit-herb'] = clock.totalTurns;
    noticeText = '采得两株青露灵草收入行囊。';
  } else if (hotspotId === 'spirit-spring' && choiceId === 'spring-meditate') {
    story.slope.springUsedTurn = clock.totalTurns + 1;
    clockAdvance = 1;
    heroPatch = { fullRestore: true };
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 35).cultivation;
    }
    noticeText = '灵泉畔吐纳一时段，灵元大增三十五！';
  }

  // BAMBOO WOODS
  else if (hotspotId === 'wood-scout' && choiceId === 'ask-woods') {
    story.bamboo.scoutTalked = true;
    bumpAffinity(story, 'woodScout', 1);
    unlockScenes(story, ['old-shrine']);
    if (!story.sideQuests.bambooSword.comprehended) {
      journal = upsertAgreement(journal, {
        id: 'bamboo-sword',
        title: '竹林剑痕',
        tag: '昼夜观碑',
        issuer: '巡林散修',
        location: '青竹幽林',
        items: [],
        nextStep: '昼夜观碑或拆招悟新术。',
        summary: '巡林散修指点林中残碑昼夜异象。在昼夜各观一次，或观碑后与散修拆招，可领悟全新术法。',
      });
    }
    noticeText = '记下古碑昼夜之秘与东侧荒郊旧祠路径。';
    noticeTone = 'info';
    keepDialogOpen = true;
  } else if (hotspotId === 'wood-scout' && choiceId === 'scout-drill') {
    story.bamboo.scoutSparred = true;
    story.sideQuests.bambooSword.scoutSparred = true;
    story.sideQuests.bambooSword.stage = Math.max(story.sideQuests.bambooSword.stage, 1);
    bumpAffinity(story, 'woodScout', 1);
    clockAdvance = 1;
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 25).cultivation;
      const activeArt =
        cultivation.equippedArts?.[cultivation.activeSlot] || story.lesson.learnedArtId;
      if (activeArt) {
        cultivation = recordArtUsage(cultivation, activeArt, 3).cultivation;
      }
    }
    noticeText = '林间拆招一时段，术法熟练度与灵元大增！';
  } else if (hotspotId === 'wood-scout' && choiceId === 'claim-stash') {
    let inv = inventory;
    const g1 = addItem(inv, 'flame_sand', 2, 'bag', '竹林贼藏');
    if (g1.ok) inv = g1.inventory;
    const g2 = addItem(inv, 'talisman_paper', 2, 'bag', '竹林贼藏');
    if (g2.ok) inv = g2.inventory;
    const g3 = addItem(inv, 'stone', 1, 'bag', '竹林贼藏');
    if (g3.ok) inv = g3.inventory;
    inventory = inv;
    story.bamboo.stashFound = true;
    bumpAffinity(story, 'woodScout', 1);
    noticeText = '寻获贼窟藏品：赤焰砂、残符纸与灵石！';
  } else if (hotspotId === 'sword-stele' && choiceId === 'search-stele-frag') {
    const added = addItem(inventory, 'scroll_frag', 1, 'bag', '青竹剑痕古碑');
    if (!added.ok) return buildChoiceResult({ ok: false, error: added.error });
    inventory = added.inventory;
    story.scrollFrags.swordStele = true;
    unlockScenes(story, ['academy-hall']);
    noticeText = '从剑碑石座取出「传法残卷」，可交传法书院！';
    keepDialogOpen = true;
  } else if (hotspotId === 'sword-stele' && choiceId === 'observe-stele') {
    const isDay = clock.slot === 'morning' || clock.slot === 'noon';
    if (isDay) story.sideQuests.bambooSword.morningSeen = true;
    else story.sideQuests.bambooSword.nightSeen = true;
    story.sideQuests.bambooSword.stage = Math.max(story.sideQuests.bambooSword.stage, 1);
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 15).cultivation;
    }
    noticeText = isDay
      ? '白日剑痕凛冽入心，灵元增十五。'
      : '夜色碑纹青光流转，灵元增十五。';
    keepDialogOpen = true;
  } else if (hotspotId === 'sword-stele' && choiceId === 'wait-stele') {
    clockAdvance = 2;
    noticeText = '碑前静候两个时段，天色昼夜已易。';
    noticeTone = 'info';
    keepDialogOpen = true;
  } else if (hotspotId === 'sword-stele' && choiceId.startsWith('comprehend-')) {
    const artId = choiceId.slice('comprehend-'.length);
    const art = getArtById(artId);
    if (!art) return buildChoiceResult({ ok: false, error: '无法领悟未知术法。' });
    story.sideQuests.bambooSword.comprehended = true;
    story.sideQuests.bambooSword.artId = artId;
    story.sideQuests.bambooSword.stage = 3;
    bumpAffinity(story, 'woodScout', 1);
    if (cultivation) {
      cultivation = learnArt(cultivation, artId);
      cultivation = recordArtUsage(cultivation, artId, 4).cultivation;
      cultivation = addCultivationXp(cultivation, 35).cultivation;
    }
    journal = completeAgreement(journal, 'bamboo-sword', {
      id: 'bamboo-sword',
      title: '竹林剑痕',
      tag: '碑前顿悟',
      location: '青竹幽林',
      outcome: `观青竹残碑顿悟《${art.name}》，术法入栏。`,
      summary: `在青竹幽林参透残碑剑痕与灵气脉络，顺势领悟《${art.name}》，并大幅精进术法熟练度。`,
    });
    noticeText = `碑前顿悟《${art.name}》，新术已入战斗栏！`;
  } else if (hotspotId === 'rogue' && (choiceId === 'intimidate-rogue' || choiceId === 'bribe-rogue')) {
    if (choiceId === 'bribe-rogue') {
      const paid = removeItemByDef(inventory, 'stone', 2, 'bag');
      if (!paid.ok) return buildChoiceResult({ ok: false, error: '随身灵石不足两枚。' });
      inventory = paid.inventory;
    } else {
      const g = addItem(inventory, 'stone', 1, 'bag', '黑风劫修');
      if (g.ok) inventory = g.inventory;
      if (cultivation) cultivation = addCultivationXp(cultivation, 20).cultivation;
    }
    story.bamboo.rogueStatus = 'cleared';
    story.bamboo.rogueResolution = choiceId === 'bribe-rogue' ? 'bribe' : 'intimidate';
    story.sideQuests.noodleDebt.accepted = true;
    story.sideQuests.noodleDebt.ledgerFound = true;
    story.sideQuests.noodleDebt.stage = 2;
    journal = upsertAgreement(journal, {
      id: 'noodle-debt',
      title: '面摊旧账',
      tag: '账已追回',
      issuer: '面摊摊主',
      location: '城南长街',
      items: [],
      nextStep: '回城南面摊交还账本。',
      summary: '已从青竹幽林黑风劫修处取回面摊赊账本，速回城南长街交还摊主。',
    });
    noticeText =
      choiceId === 'bribe-rogue'
        ? '付二灵石赎回面摊账本，劫修收手退走。'
        : '气息威压震退黑风劫修，夺回面摊账本！';
  } else if (hotspotId === 'bamboo-dew-node' && choiceId === 'harvest-dew') {
    const added = addItem(inventory, 'bamboo_dew', 2, 'bag', '青竹幽林');
    if (!added.ok) return buildChoiceResult({ ok: false, error: added.error });
    inventory = added.inventory;
    story.gathering['bamboo-dew-node'] = clock.totalTurns;
    noticeText = '采得两瓶竹心露收入行囊。';
  }

  // CLIFF PAVILION
  else if (hotspotId === 'cliff-chest' && (choiceId === 'open-chest-letter' || choiceId === 'open-chest-cold')) {
    const byLetter = choiceId === 'open-chest-letter';
    if (!byLetter) {
      const paid = removeItemByDef(inventory, 'cold_stone', 1, 'bag');
      if (!paid.ok) return buildChoiceResult({ ok: false, error: '行囊缺少寒潭石。' });
      inventory = paid.inventory;
    }
    let inv = inventory;
    const g1 = addItem(inv, 'xuanling_dew', 1, 'bag', '望江古石匣');
    if (g1.ok) inv = g1.inventory;
    const g2 = addItem(inv, 'stone', byLetter ? 3 : 2, 'bag', '望江古石匣');
    if (g2.ok) inv = g2.inventory;
    if (byLetter) {
      const g3 = addItem(inv, 'thunder_talisman', 2, 'bag', '望江古石匣');
      if (g3.ok) inv = g3.inventory;
    }
    inventory = inv;
    story.cliffPavilion.chestOpened = true;
    story.cliffPavilion.chestMethod = byLetter ? 'letter' : 'cold-stone';
    story.grotto.unlocked = true;
    story.sideQuests.hiddenGrotto.unlocked = true;
    unlockScenes(story, ['hidden-grotto']);
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, byLetter ? 20 : 10).cultivation;
    }
    journal = addRecord(journal, {
      id: 'cliff-chest',
      title: '古亭石匣',
      tag: byLetter ? '依信启匣' : '寒石启匣',
      location: '望江古亭',
      outcome: byLetter
        ? '凭茶楼密信开启石匣，得玄灵露与引雷符。'
        : '借寒潭石震开古亭石匣，得玄灵露与灵石。',
      summary: '在望江古亭开启青岩石匣，取走前人留下的玄灵露、灵石与防身符箓。',
    });
    noticeText = byLetter
      ? '依信启匣！得玄灵露、引雷符两张与三灵石！'
      : '震开古亭石匣！得玄灵露与两枚灵石。';
  } else if (hotspotId === 'cliff-view' && choiceId === 'cliff-meditate') {
    story.cliffPavilion.viewUsedTurn = clock.totalTurns + 1;
    clockAdvance = 1;
    heroPatch = { fullRestore: true };
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 40).cultivation;
    }
    noticeText = '绝壁临风吐纳一时段，灵元大增四十！';
  }

  // MIST CAVE
  else if (hotspotId === 'serpent' && choiceId === 'remedy-serpent') {
    const r1 = removeItemByDef(inventory, 'remedy', 1, 'bag');
    if (!r1.ok) return buildChoiceResult({ ok: false, error: '缺少安神草包。' });
    const r2 = removeItemByDef(r1.inventory, 'qingxin_powder', 1, 'bag');
    if (!r2.ok) return buildChoiceResult({ ok: false, error: '缺少清心散。' });
    inventory = r2.inventory;
    story.cave.serpentDefeated = true;
    story.cave.serpentMethod = 'remedy';
    story.cave.stage = Math.max(story.cave.stage, 2);
    if (cultivation) cultivation = addCultivationXp(cultivation, 30).cultivation;
    journal = addRecord(journal, {
      id: 'cave-serpent',
      title: '外潭驱蛇',
      tag: '合药驱蛇',
      location: '雾潭古洞',
      outcome: '投下草包与清心散净水驱退水煞灵蛇。',
      summary: '在雾潭古洞外潭将安神草包与清心散合投潭水，令水煞灵蛇畏香退避，打通封水阵门前路。',
    });
    noticeText = '药香净水驱退灵蛇，封水阵门现于前方！';
  } else if (hotspotId === 'cave-array-gate' && choiceId.startsWith('gate-')) {
    const method = choiceId.slice('gate-'.length);
    if (method === 'thunder') {
      const r = removeItemByDef(inventory, 'thunder_talisman', 1, 'bag');
      if (!r.ok) return buildChoiceResult({ ok: false, error: '行囊缺少引雷符。' });
      inventory = r.inventory;
    } else if (method === 'stone') {
      const r = removeItemByDef(inventory, 'cold_stone', 2, 'bag');
      if (!r.ok) return buildChoiceResult({ ok: false, error: '行囊寒潭石不足两块。' });
      inventory = r.inventory;
    } else if (method === 'charm' && cultivation) {
      cultivation = addCultivationXp(cultivation, 20).cultivation;
    }
    story.cave.gateOpened = true;
    story.cave.gateMethod = method;
    story.cave.stage = 3;
    story.grotto.unlocked = true;
    story.sideQuests.hiddenGrotto.unlocked = true;
    unlockScenes(story, ['hidden-grotto']);
    journal = addRecord(journal, {
      id: 'cave-gate',
      title: '洞开水门',
      tag: method === 'charm' ? '玉符引门' : method === 'thunder' ? '雷符破门' : '解开阵门',
      location: '雾潭古洞',
      outcome: '破开雾潭封水阵门，直面深潭雾潭妖将。',
      summary: '解开雾潭古洞二段封水阵门，深潭中掀起滚滚赤潮，雾潭妖将就在前方。',
    });
    // Live Boss-fight tracker update (<= 15 chars, zero ellipsis!)
    journal = upsertAgreement(journal, {
      id: 'mist-pacify',
      title: '雾潭平患',
      tag: '决战妖将',
      issuer: '守祠老卒',
      location: '雾潭古洞',
      items: ['water_charm'],
      nextStep: '直面雾潭妖将，借安全环避潮！',
      summary: '封水阵门已开，深潭雾潭妖将正待迎战。二阶段须踏影步入青色安全环阵规避赤潮。',
    });
    journal = setTrackedAgreement(journal, 'mist-pacify');
    noticeText = '封水阵门轰然洞开，深潭妖将现身！';
  } else if (hotspotId === 'cold-stone-node' && choiceId === 'harvest-cold-stone') {
    const added = addItem(inventory, 'cold_stone', 2, 'bag', '雾潭古洞');
    if (!added.ok) return buildChoiceResult({ ok: false, error: added.error });
    inventory = added.inventory;
    story.gathering['cold-stone-node'] = clock.totalTurns;
    noticeText = '采得两块寒潭石收入行囊。';
  } else {
    return buildChoiceResult({ ok: false, error: '无效的探索操作。' });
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
