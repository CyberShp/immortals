// River Pier (临江渡口) & Ferry Deck (渡舟甲板) interactions and choice resolvers.
// Zero DOM, zero Three.js. Every UI label <=6, tag <=4, sublabel <=8, detail/reason/nextStep <=25.

import { getFarewellCompanions, shoreGuest } from './farewells.js';
export { getFarewellCompanions } from './farewells.js';
import { ARTS } from '../combat.js';
import { addCultivationXp } from '../cultivation.js';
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
  unlockScenes,
} from './story-schema.js';

export const BOARDING_LABELS = Object.freeze({
  cabin: { label: '客舱登舟', tag: '客舱', detail: '船家留了客舱，你踏上甲板。' },
  vouch: { label: '药客作保', tag: '情义免资', detail: '采药人作保，船家免收船资。' },
  cured: { label: '医恩登舱', tag: '赠药免资', detail: '船家寒症已好，留了上舱答谢。' },
  flight: { label: '御风免资', tag: '御风', detail: '凭御风的本领免了船资。' },
  paid: { label: '付石买渡', tag: '买渡', detail: '付了一枚灵石，换来船位。' },
});

// A cabin may be reserved with either item, or by the outpost. Remember which
// proof was used at boarding. Later inventory changes cannot tell us that.
const CABIN_PROOFS = Object.freeze({
  token: { label: '凭简登舱', tag: '玉简客舱', detail: '船家认出引路玉简，让你登舱。' },
  pass: { label: '凭契登舱', tag: '船契客舱', detail: '船家验过船契，让你登舱。' },
  promise: { label: '预留客舱', tag: '前哨留舱', detail: '前哨留了舱位，船家领你登舟。' },
});

function cabinProof({ inventory, story }) {
  if (story.gust?.letterPass && story.street.flags.hasCabinPromise) return 'promise';
  if (countItem(inventory, 'token', 'bag')) return 'token';
  if (countItem(inventory, 'pier_pass', 'bag')) return 'pass';
  return story.street.flags.hasCabinPromise ? 'promise' : null;
}

export function boardingInfo(pier) {
  if (pier.boardingMethod === 'cabin' && Object.hasOwn(CABIN_PROOFS, pier.boardingProof)) {
    return CABIN_PROOFS[pier.boardingProof];
  }
  return BOARDING_LABELS[pier.boardingMethod] || (pier.boarded
    ? { label: '登上渡舟', tag: '登舟', detail: '沿跳板踏上渡舟。' }
    : { label: '候船未发', tag: '候船', detail: '尚未登舟。' });
}

function departureRecord(story) {
  const info = boardingInfo(story.pier);
  return {
    id: 'river-departure',
    title: '临江启程',
    tag: info.tag,
    location: '渡舟甲板',
    outcome: info.detail,
    summary: info.detail + '红帆离岸。',
  };
}

function deckAgreement(story) {
  const danger = !story.cave?.cleared && !story.ferry?.remnantDefeated && story.lesson?.learnedArtId;
  return {
    id: 'river-departure',
    title: '临江启程',
    tag: danger ? '江雾未散' : '甲板启航',
    issuer: '渡舟船主',
    location: '渡舟甲板',
    items: [],
    nextStep: danger ? '向船主问清江雾。' : '到甲板请船主扬帆。',
    summary: danger ? '江雾正往船头卷，船主在甲板上等你。' : '船位已留好，随时可回甲板启航。',
  };
}

// Also repairs pre-fix saves where sailing was recorded while freely roaming.
// A return keeps the reservation, the deck victory and all unrelated records.
export function normalizePierJournal(journal, story) {
  const pier = story.pier;
  if (!pier?.boarded) return journal;
  let next = journal;
  const ambush = journal.records.find((r) => r.id === 'ferry-remnant-win');
  if (typeof ambush?.summary === 'string' && ambush.summary.startsWith('未入雾潭')) {
    next = addRecord(next, { ...ambush, summary: '甲板骤遇江雾残煞，斩退后江路复通。' });
  }
  if (pier.departed) return completeAgreement(next, 'river-departure', departureRecord(story));
  if (!next.records.some((r) => r.id === 'river-departure')) return next;
  const records = next.records.filter((r) => r.id !== 'river-departure');
  next = upsertAgreement({ ...next, records }, deckAgreement(story));
  return next.trackedId ? next : setTrackedAgreement(next, 'river-departure');
}

function pickBoatmanBonusArt(state) {
  const learned = new Set(getLearnedArtIds(state));
  const preferred = ['water', 'wood', 'earth', 'sword', 'spear', 'saber', 'metal', 'fire'];
  for (const id of preferred) {
    if (!learned.has(id)) return id;
  }
  return ARTS[0].id;
}

function buildBoardingChoices(state) {
  const { inventory, loadout, story } = state;
  const proof = cabinProof(state);
  const cabin = CABIN_PROOFS[proof];
  const hasVouch =
    story.slope.gathererSaved || countItem(inventory, 'gatherer_gift', 'bag') > 0;
  const hasCured = Boolean(story.pier.boatmanHealed);
  const hasFlight =
    Boolean(loadout?.enablesFlight) ||
    loadout?.robe === 'snowrobe' ||
    loadout?.robe === 'cloud_robe' ||
    story.street.flags.hasFreePassage;
  const hasStone = countUsableItem(inventory, 'stone', 'bag') >= 1;

  const list = [
    choice({
      id: 'board-cabin',
      label: cabin?.label || '客舱登舟',
      sublabel: proof === 'promise' ? '前哨留舱' : '玉简或船契',
      tag: '客舱',
      detail: cabin?.detail || '出示引路玉简或渡口船契登舱。',
      disabled: !proof,
      disabledReason: '需随身带引路玉简或渡口船契。',
      done: story.pier.boardingMethod === 'cabin',
    }),
    choice({
      id: 'board-vouch',
      label: '药客作保',
      sublabel: '采药人谢礼',
      tag: '免资',
      detail: '采药人上前向船家作保，允你免费登舟过江。',
      disabled: !hasVouch,
      disabledReason: '未曾搭救灵草坡采药人，无人作保。',
      done: story.pier.boardingMethod === 'vouch',
    }),
  ];

  if (hasCured) {
    list.push(
      choice({
        id: 'board-cured',
        label: '医恩登舱',
        sublabel: '治好船家寒症',
        tag: '上舱',
        detail: '船家感念送药治寒之恩，邀你免资登上上舱甲板。',
        done: story.pier.boardingMethod === 'cured',
      }),
    );
  }

  list.push(
    choice({
      id: 'board-flight',
      label: story.street.flags.hasFreePassage ? '免资登舟' : '御风踏舟',
      sublabel: story.street.flags.hasFreePassage ? '前哨免资' : '凭御风法衣',
      tag: '仙姿',
      detail: story.street.flags.hasFreePassage ? '前哨管事应允免资，船家请你上船。' : '衣袂临风踏波登舟，船家敬服免收船资。',
      disabled: !hasFlight,
      disabledReason: '需穿素雪道袍、流云法袍或前哨御风折服。',
      done: story.pier.boardingMethod === 'flight',
    }),
    choice({
      id: 'board-paid',
      label: '付石买渡',
      sublabel: '耗一枚灵石',
      tag: '轻舟',
      detail: '付一枚灵石买下船位，踏上甲板候潮过江。',
      disabled: !hasStone,
      disabledReason: '随身灵石不足，可改用其他凭证或点货赚石。',
      done: story.pier.boardingMethod === 'paid',
    }),
  );

  return list;
}

export function getPierInteraction(state, hotspotId) {
  const { story } = state;
  const ht = story.sideQuests.herbTrail;
  const companions = getFarewellCompanions(story);

  // =========================================================================
  // 9. RIVER PIER (临江渡口)
  // =========================================================================
  if (hotspotId === 'boatman') {
    const canCureBoatman = ht.deliveredHerbs && !ht.boatmanCured;
    const gust = story.gust || {};
    let line;
    if (canCureBoatman) {
      line = '咳……这药香，是百草铺的驱寒汤？';
    } else if (story.pier.boarded) {
      line = '船位还给你留着。踩稳跳板，慢些。';
    } else if (story.cave.cleared) {
      line = '江雾散了！这趟船，托你的福。';
    } else if (gust.gate === 'skill') {
      line = '三声铃，听得真切。船头交给你！';
    } else if (gust.gate === 'token') {
      line = gust.letterPass
        ? '家信我看了。走跳板，靠窗给你留了舱。'
        : '亮块玉简就放行？江上的雾可不认它。';
    } else if (gust.gate === 'alley') {
      line = '绕巷来的？顺着缆绳，自己找跳板。';
    } else if (gust.noodle === 'saved') {
      line = '好香！你吃的可是街口那碗面？';
    } else if (gust.herb === 'saved') {
      line = '药铺给的回气丹，收好了。';
    } else if (story.slope.gathererSaved) {
      line = '采药人托我捎句话，说要替你作保。';
    } else {
      line = '跳板搭好了。你打算怎么过江？';
    }

    const choices = [];
    if (canCureBoatman) {
      choices.push(
        choice({
          id: 'cure-boatman',
          label: '呈驱寒药',
          sublabel: '得秘籍与培元丹',
          tag: '送药',
          detail: '奉上百草药铺驱寒汤药，得船家赠船契、秘籍与丹药。',
        }),
      );
    }

    if (story.pier.boarded) {
      choices.push(
        choice({
          id: 'go-ferry-deck',
          label: '登舟甲板',
          sublabel: '赴渡舟甲板',
          tag: '登舟',
          detail: '踏上跳板进入渡舟甲板，准备挥别众人扬帆启航。',
        }),
      );
    } else {
      choices.push(...buildBoardingChoices(state));
    }

    choices.push(
      choice({
        id: 'leave',
        label: '暂缓登船',
        sublabel: '再看渡口',
        tag: '作罢',
        detail: '先在江畔与旧识话别或继续历练，稍后再登舟。',
      }),
    );

    return buildInteraction({
      hotspotId: 'boatman',
      title: '渡口船家',
      speaker: '船家',
      portraitKey: 'boatman',
      affinityTag: getAffinityTag(story, 'boatman'),
      tag: story.cave.cleared ? '江清待发' : '江畔候客',
      line,
      choices,
    });
  }

  if (hotspotId === 'cargo-tally') {
    return buildInteraction({
      hotspotId: 'cargo-tally',
      title: '码头点货',
      speaker: '渡口货栈',
      tag: '帮工赚石',
      line: `已帮工${story.pier.workCount}次。一时段，两枚灵石。`,
      choices: [
        choice({
          id: 'work-shift',
          label: '点货帮工',
          sublabel: '进一时得二石',
          tag: '帮工',
          detail: '替渡口清点货单耗时一时段，赚取两枚灵石。',
        }),
        choice({
          id: 'leave',
          label: '收手离开',
          sublabel: '暂不帮工',
          tag: '作罢',
          detail: '离开货栈，去寻船家或送行旧识。',
        }),
      ],
    });
  }

  if (hotspotId === 'farewell-guest') {
    const gust = story.gust || {};
    const talked = story.pier.farewellsDone.includes('pier-group');
    if (companions.length > 0) {
      const speaker = shoreGuest(story);
      let line = companions.length > 1 ? '我们几个赶上了。过了江，一路当心！' : '赶上了！过了江，一路当心。';
      if (speaker.id === 'noodle' && gust.noodle === 'saved') {
        line = '灶火稳了！下回还来摊上吃面啊。';
      } else if (speaker.id === 'herbalist') {
        line = gust.herbMethod === 'gather' ? '三包药一包没少！回气丹可收好了？' : '架脚稳了。那颗回气丹，别沾江水。';
      }
      const givesElixir = companions.length >= 2;
      const choices = [];
      if (!talked) {
        choices.push(
          choice({
            id: 'farewell-talk',
            label: '拱手话别',
            sublabel: givesElixir ? '收故人临行礼' : '道一声珍重',
            tag: '送行',
            detail: givesElixir ? '向故人话别，收下回气丹，灵元微增。' : '向故人话别，灵元微增。',
          }),
        );
      }
      choices.push(
        choice({
          id: 'leave',
          label: '转身望舟',
          sublabel: '前路珍重',
          tag: '道别',
          detail: '拱手谢过江畔众人，转身望向红帆渡舟。',
        }),
      );

      return buildInteraction({
        hotspotId: 'farewell-guest',
        title: companions.length > 1 ? '江畔故人' : companions[0].name,
        speaker: speaker.name,
        portraitKey: speaker.portraitKey || 'farewellGuest',
        tag: `相送${companions.length}人`,
        line,
        choices,
      });
    }

    let line = '岸边风大，沿着缆绳走，别踩湿石头。';
    if (gust.noodle === 'paid') line = '面棚换了新布，是你赔的吧？';
    else if (gust.noodle === 'burnt') line = '闻到焦味了么？街口那面棚烧了。';
    else if (gust.herb === 'token') line = '亮了玉简，药铺就肯赊账？';
    else if (gust.herb === 'spilled') line = '药铺门前碎了一地瓷，回去时绕着点。';
    return buildInteraction({
      hotspotId: 'farewell-guest',
      title: '渡口老客',
      speaker: '渡口老客',
      portraitKey: 'farewellGuest',
      tag: '临江闲话',
      line,
      choices: [
        choice({
          id: 'leave',
          label: '拱手致意',
          sublabel: '记下消息',
          tag: '闲话',
          detail: '听过老客的提醒，拱手告辞。',
        }),
      ],
    });
  }

  if (hotspotId === 'boarding-plank') {
    const choices = story.pier.boarded
      ? [
          choice({
            id: 'go-ferry-deck',
            label: '登舟甲板',
            sublabel: '赴渡舟甲板',
            tag: '登舟',
            detail: '沿跳板步上渡舟甲板，眺望江面并择时启航。',
          }),
        ]
      : [...buildBoardingChoices(state)];

    choices.push(
      choice({
        id: 'leave',
        label: '再看一眼',
        sublabel: '暂不登舟',
        tag: '作罢',
        detail: '暂不踏上跳板，再在渡口石阶上驻足片刻。',
      }),
    );

    return buildInteraction({
      hotspotId: 'boarding-plank',
      title: '登船跳板',
      speaker: '江畔木舟',
      tag: '红帆待发',
      line: story.gust?.gate === 'alley' ? '缆绳尽头，跳板正搭在船舷上。' : '渡舟随浪轻晃，跳板已搭稳。',
      choices,
    });
  }

  // =========================================================================
  // 10. FERRY DECK (渡舟甲板) — Climax, Remnant Ambush & Chapter 1 Epilogue
  // =========================================================================
  if (hotspotId === 'deck-captain') {
    const caveCleared = Boolean(story.cave?.cleared || story.cave?.bossDefeated);
    const remnantDefeated = Boolean(story.ferry?.remnantDefeated);
    const needsAmbush = !caveCleared && !remnantDefeated && Boolean(story.lesson?.learnedArtId);
    const needsRest =
      state.hero &&
      state.loadout &&
      (state.hero.hp < state.loadout.maxHp || state.hero.qi < state.loadout.maxQi);

    let line;
    let tag;
    if (caveCleared) {
      tag = '红帆待发';
      line = '江雾散了，风也顺。解缆么？';
    } else if (remnantDefeated) {
      tag = '残煞已平';
      line = story.gust?.gate === 'token'
        ? '玉简先收好。刚才那一招，老汉服了！'
        : '好身手！雾散了，咱们解缆么？';
    } else {
      tag = '残雾逼近';
      line = story.gust?.gate === 'skill'
        ? '站稳船头，抢先出手！残煞就要上来了。'
        : '雾里有东西。要是现在拔锚，就得迎战。';
    }

    if (!needsAmbush && !story.pier.farewellsDone.includes('pier-group') && companions.length) {
      line = '岸边还有人等你。回去道个别，还是开船？';
    } else if (!needsAmbush && story.gust && !companions.length && !story.lesson.won) {
      line = '还想回院里试试身手么？船能再等一会儿。';
    }
    const choices = [
      choice({
        id: 'depart-sail',
        label: needsAmbush ? '强渡破雾' : '扬帆启程',
        sublabel: needsAmbush ? '迎击江雾残煞' : '结束第一章',
        tag: needsAmbush ? '突袭' : '启航',
        detail: needsAmbush
          ? '迎战江雾残煞，胜后可再找船主启航。'
          : '解开缆绳，扬帆过江。',
      }),
    ];
    if (needsRest || (story.ferry?.remnantDefeatCount || 0) > 0) {
      choices.push(
        choice({
          id: 'deck-rest',
          label: '船舱调息',
          sublabel: '回满气血灵气',
          tag: '休整',
          detail: '暂入船舱稳息调气，不耗时段回满全部状态。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'return-pier',
        label: '返岸整备',
        sublabel: '回临江渡口',
        tag: '回岸',
        detail: '暂不起航，走回临江渡口继续未尽支线或修行。',
      }),
      choice({
        id: 'leave',
        label: '甲板漫步',
        sublabel: '凭栏再望',
        tag: '作罢',
        detail: '先留在甲板上凭栏望江或向岸上众人挥别。',
      }),
    );

    return buildInteraction({
      hotspotId: 'deck-captain',
      title: '渡舟船主',
      speaker: '渡舟船主',
      portraitKey: 'boatman',
      tag,
      line,
      choices,
    });
  }

  if (hotspotId === 'deck-rail') {
    const caveCleared = Boolean(story.cave?.cleared || story.cave?.bossDefeated);
    const remnantDefeated = Boolean(story.ferry?.remnantDefeated);
    const line = caveCleared
      ? '雾潭那边，水天之间再没一丝赤雾。'
      : remnantDefeated
        ? '刚才残煞扑上来的地方，只剩细浪。'
        : '一团赤雾贴着水面，往船头卷来。';

    const choices = [];
    if (!story.pier.deckGazed) {
      choices.push(
        choice({
          id: 'gaze-river',
          label: '凭栏静思',
          sublabel: '回味此行',
          tag: '感悟',
          detail: '迎着江风静心片刻，灵元微增。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'leave',
        label: '收回目光',
        sublabel: '望向船首',
        tag: '作罢',
        detail: '收回望向远山的目光，转身寻船主准备启航。',
      }),
    );

    return buildInteraction({
      hotspotId: 'deck-rail',
      title: '甲板江栏',
      speaker: '江风船栏',
      tag: story.pier.deckGazed ? '心境澄明' : '江风拂面',
      line,
      choices,
    });
  }

  if (hotspotId === 'deck-farewell') {
    const caveCleared = Boolean(story.cave?.cleared || story.cave?.bossDefeated);
    const remnantDefeated = Boolean(story.ferry?.remnantDefeated);
    const needsAmbush = !caveCleared && !remnantDefeated && Boolean(story.lesson?.learnedArtId);
    const line = companions.length
      ? companions[0].name + (companions.length > 1 ? '等人' : '') + '在岸边挥手，江风鼓起衣袖。'
      : '身后是城南的屋檐，眼前是满江风。';

    return buildInteraction({
      hotspotId: 'deck-farewell',
      title: companions.length ? '挥手作别' : '回望江城',
      speaker: companions.length ? '渡口远影' : '渡舟船主',
      portraitKey: companions[0]?.portraitKey || 'boatman',
      tag: companions.length > 0 ? `送别${companions.length}人` : '辞别旧城',
      line,
      choices: [
        choice({
          id: 'depart-sail',
          label: needsAmbush ? '迎雾启航' : '挥别启航',
          sublabel: needsAmbush ? '击退江雾残煞' : '进入终幕行记',
          tag: needsAmbush ? '突袭' : '启程',
          detail: needsAmbush
            ? '迎战残煞，胜后可再决定是否启航。'
            : '朝岸边挥手，乘风过江。',
        }),
        choice({
          id: 'leave',
          label: '再驻片刻',
          sublabel: '留步甲板',
          tag: '作罢',
          detail: '在甲板上再看一眼江岸。',
        }),
      ],
    });
  }

  return null;
}

export function applyPierChoice(state, hotspotId, choiceId) {
  let story = ensureWave3Story(state.story);
  recordNpcMet(story, hotspotId);
  let inventory = state.inventory;
  let journal = state.journal;
  let cultivation = state.cultivation;
  let clockAdvance = 0;
  let portalTrigger = null;
  let epilogue = false;
  let noticeText = '';
  let noticeTone = 'good';

  if (hotspotId === 'boatman' && choiceId === 'cure-boatman') {
    const bonusArtId = pickBoatmanBonusArt(state);
    const bonusArtName = artNameOf(bonusArtId);
    let inv = inventory;
    if (countItem(inv, 'pier_pass', 'all') === 0) {
      const g1 = addItem(inv, 'pier_pass', 1, 'bag', '渡口船家');
      if (g1.ok) inv = g1.inventory;
    }
    const g2 = addItem(inv, 'peiyuan_pill', 1, 'bag', '渡口船家');
    if (g2.ok) inv = g2.inventory;
    if (countItem(inv, 'text.' + bonusArtId, 'all') === 0) {
      const g3 = addItem(inv, 'text.' + bonusArtId, 1, 'bag', '船家珍藏');
      if (g3.ok) inv = g3.inventory;
    }
    inventory = inv;
    story.pier.boatmanHealed = true;
    story.sideQuests.herbTrail.boatmanCured = true;
    story.sideQuests.herbTrail.bonusArtId = bonusArtId;
    story.sideQuests.herbTrail.stage = 3;
    bumpAffinity(story, 'boatman', 3);
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 30).cultivation;
    }
    journal = completeAgreement(journal, 'herb-trail', {
      id: 'herb-trail',
      title: '百草寻踪',
      tag: '药到寒除',
      location: '临江渡口',
      outcome: `送药治好船家江寒，获船契、培元丹与《${bonusArtName}》。`,
      summary: `将三味灵材煎成的驱寒汤药送至临江渡口，船家寒症立解，赠予免资船契、培元丹及旧藏《${bonusArtName}》。`,
    });
    noticeText = `船家寒症大好，赠船契、培元丹与《${bonusArtName}》！`;
  } else if (hotspotId === 'cargo-tally' && choiceId === 'work-shift') {
    const added = addItem(inventory, 'stone', 2, 'bag', '渡口点货');
    if (!added.ok) return buildChoiceResult({ ok: false, error: added.error });
    inventory = added.inventory;
    story.pier.workCount += 1;
    story.pier.lastWorkTurn = (state.clock?.totalTurns ?? 0) + 1;
    if (story.pier.workCount === 1) bumpAffinity(story, 'boatman', 1);
    clockAdvance = 1;
    noticeText = '点货帮工一时段，赚得两枚灵石。';
  } else if (hotspotId === 'farewell-guest' && choiceId === 'farewell-talk') {
    if (!story.pier.farewellsDone.includes('pier-group')) {
      story.pier.farewellsDone.push('pier-group');
      const companions = getFarewellCompanions(story);
      if (companions.length >= 2) {
        const g = addItem(inventory, 'elixir', 1, 'bag', '故人临行礼');
        if (g.ok) inventory = g.inventory;
      }
      if (cultivation) {
        cultivation = addCultivationXp(cultivation, 15).cultivation;
      }
      noticeText =
        companions.length >= 2
          ? '与江畔故人一一话别，获临行回气丹一颗。'
          : '与江畔旧识拱手话别，前路更添暖意。';
    }
  } else if (
    (hotspotId === 'boatman' || hotspotId === 'boarding-plank') &&
    choiceId === 'go-ferry-deck'
  ) {
    unlockScenes(story, ['ferry-deck']);
    portalTrigger = { targetScene: 'ferry-deck', spawnKey: 'from-river-pier' };
    noticeText = '踏上跳板，步入红帆渡舟甲板。';
  } else if (
    (hotspotId === 'boatman' || hotspotId === 'boarding-plank') &&
    choiceId.startsWith('board-')
  ) {
    const method = choiceId.slice('board-'.length);
    if (method === 'paid') {
      const paid = removeItemByDef(inventory, 'stone', 1, 'bag');
      if (!paid.ok) return buildChoiceResult({ ok: false, error: '随身灵石不足一枚。' });
      inventory = paid.inventory;
    }

    story.pier.boarded = true;
    story.pier.boardingMethod = method;
    if (method === 'cabin') story.pier.boardingProof = cabinProof(state);
    story.act = 6;
    story.mainStage = 6;
    unlockScenes(story, ['ferry-deck']);

    const bInfo = boardingInfo(story.pier);
    journal = upsertAgreement(journal, deckAgreement(story));
    journal = setTrackedAgreement(journal, 'river-departure');
    portalTrigger = { targetScene: 'ferry-deck', spawnKey: 'from-river-pier' };
    noticeText = `${bInfo.label}，已步上渡舟甲板！`;
  } else if (hotspotId === 'deck-rail' && choiceId === 'gaze-river') {
    story.pier.deckGazed = true;
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, story.cave.cleared ? 15 : 10).cultivation;
    }
    noticeText = story.cave.cleared
      ? '雾散江清，心中微有所悟，灵元增十五。'
      : '江风扑面，心神渐定，灵元增十。';
  } else if (hotspotId === 'deck-captain' && choiceId === 'deck-rest') {
    return buildChoiceResult({ restRecover: true });
  } else if (hotspotId === 'deck-captain' && choiceId === 'return-pier') {
    portalTrigger = { targetScene: 'river-pier', spawnKey: 'from-ferry-deck' };
    noticeText = '走下跳板回到临江渡口。';
    noticeTone = 'info';
  } else if (
    (hotspotId === 'deck-captain' || hotspotId === 'deck-farewell') &&
    choiceId === 'depart-sail'
  ) {
    const caveCleared = Boolean(story.cave?.cleared || story.cave?.bossDefeated);
    const remnantDefeated = Boolean(story.ferry?.remnantDefeated);
    if (!caveCleared && !remnantDefeated && story.lesson?.learnedArtId) {
      return buildChoiceResult({
        story,
        combatTrigger: { mode: 'encounter', enemyId: 'ferry-remnant' },
        notice: { text: '上游赤雾骤卷甲板！江雾残煞现身阻航！', tone: 'warn' },
        keepDialogOpen: false,
      });
    }

    story.pier.boarded = true;
    story.pier.departed = true;
    story.pier.deckTalked = true;
    story.act = 6;
    story.mainStage = 6;

    journal = completeAgreement(journal, 'south-outing', null);
    journal = normalizePierJournal(journal, story);
    noticeText = '缆绳一松，红帆离岸。';
    epilogue = true;
  } else {
    return buildChoiceResult({ ok: false, error: '无效的渡口操作。' });
  }

  return buildChoiceResult({
    ok: true,
    story,
    inventory,
    journal,
    cultivation,
    clockAdvance,
    portalTrigger,
    notice: noticeText ? { text: noticeText, tone: noticeTone } : null,
    epilogue,
    keepDialogOpen: false,
  });
}
