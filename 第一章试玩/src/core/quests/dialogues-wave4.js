// Wave 4 scenes interactions & choice resolvers:
// academy-hall (传法书院: Side Quest 9 《书院残卷》 + 3-Wave Survival Gauntlet)
// hidden-grotto (灵脉秘窟: Side Quest 10 《灵脉秘窟》 + Secret Guardian + 太虚灵玉 -> 5th Secret Ending 问道凌云).
// Zero DOM, zero Three.js. Every UI label <=6, tag <=4, sublabel <=8, detail/reason/nextStep <=25.

import { ARTS, getArtById } from '../combat.js';
import { addCultivationXp, recordArtUsage, unlockHeartMethod } from '../cultivation.js';
import { addItem, countItem, countUsableItem, removeItemByDef } from '../inventory.js';
import { addRecord, completeAgreement, setTrackedAgreement, upsertAgreement } from '../journal.js';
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

function getGauntletArtCandidates(state) {
  const learned = new Set(getLearnedArtIds(state));
  const out = [];
  for (const art of ARTS) {
    if (!learned.has(art.id) && countItem(state.inventory, 'text.' + art.id, 'all') === 0) {
      out.push(art.id);
      if (out.length >= 3) break;
    }
  }
  return out;
}

export function getWave4Interaction(state, hotspotId) {
  const { story, inventory } = state;
  const ac = story.academy || {};
  const gr = story.grotto || {};
  const fragsInBag = countUsableItem(inventory, 'scroll_frag', 'bag');
  const submitted = ac.restoredCount || 0;
  const sf = story.scrollFrags || {};

  // =========================================================================
  // 13. ACADEMY HALL (传法书院) — Side Quest 9 《书院残卷》 & 3-Wave Gauntlet
  // =========================================================================
  if (hotspotId === 'librarian') {
    let line;
    if (ac.allHeartsUnlocked) {
      line = '“三页传法残卷皆已合修归位！清心、炽锋、不动明王三门心法随你切换，祝你问途顺遂。”';
    } else if (!ac.metLibrarian) {
      line = '“欢迎踏入传法书院！先赠你一卷《清心吐纳诀》入门心法。若能寻回三页散落残卷，可补全炽锋与不动明王二诀！”';
    } else if (fragsInBag > 0) {
      line = `“小友携来 ${fragsInBag} 页传法残卷！快交与我合修补缺，已归档 ${submitted}/3 页。”`;
    } else {
      const missing = [];
      if (!sf.teaTable) missing.push('临水茶楼茶案');
      if (!sf.swordStele) missing.push('青竹幽林剑碑');
      if (!sf.ancientStele) missing.push('荒郊旧祠古碑');
      line = `“三页传法残卷尚缺 ${missing.join('、')} 处。寻齐交来，便可尽得三门被动心法！”`;
    }

    const choices = [];
    if (!ac.metLibrarian) {
      choices.push(
        choice({
          id: 'accept-scroll-quest',
          label: '领入门心法',
          sublabel: '得清心吐纳诀',
          tag: '心法',
          detail: '拜会传法执事，即刻解锁《清心吐纳诀》并接残卷之托。',
        }),
      );
    } else if (!ac.allHeartsUnlocked) {
      choices.push(
        choice({
          id: 'submit-scroll-frags',
          label: '合修残卷',
          sublabel: `归${submitted}/3·携${fragsInBag}`,
          tag: '合修',
          detail: '交付传法残卷，满二解炽锋诀，满三解不动明王诀。',
          disabled: fragsInBag < 1,
          disabledReason: '行囊暂无传法残卷，可往茶楼、竹林、旧祠寻觅。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'open-cultivation',
        label: '装配心法',
        sublabel: '打开修行面板',
        tag: '修行',
        detail: '打开修行面板切换已解锁心法，定型个人斗法流派。',
      }),
      choice({
        id: 'leave',
        label: '拱手告退',
        sublabel: '留步书院',
        tag: '作罢',
        detail: '辞别传法执事，去演武台或残卷书案瞧瞧。',
      }),
    );

    return buildInteraction({
      hotspotId: 'librarian',
      title: '传法执事',
      speaker: '传法执事',
      portraitKey: 'librarian',
      affinityTag: getAffinityTag(story, 'librarian'),
      tag: ac.allHeartsUnlocked ? '三诀已全' : `卷${submitted}/3`,
      line,
      choices,
    });
  }

  if (hotspotId === 'lore-desk') {
    const missing = [];
    if (!sf.teaTable) missing.push('临水茶楼·茶案暗格');
    if (!sf.swordStele) missing.push('青竹幽林·剑痕古碑');
    if (!sf.ancientStele) missing.push('荒郊旧祠·镇水古碑');
    const line =
      missing.length === 0
        ? '书案上三页传法残卷拓本整齐装订，墨迹犹新，记述着清心、炽锋、不动明王三门心法奥义。'
        : `书案摊着残卷目录，朱笔标出三处散落去向：${missing.join('、')}。`;

    const choices = [];
    if (ac.metLibrarian && !ac.allHeartsUnlocked && fragsInBag > 0) {
      choices.push(
        choice({
          id: 'submit-scroll-frags',
          label: '案前合卷',
          sublabel: `交付${fragsInBag}页残卷`,
          tag: '合修',
          detail: '在残卷书案将随身残卷拼合归档，解封高阶心法。',
        }),
      );
    }
    choices.push(
      choice({
        id: 'open-cultivation',
        label: '阅览心法',
        sublabel: '切换被动心法',
        tag: '心法',
        detail: '打开修行面板查看三门被动心法数值并装配。',
      }),
      choice({
        id: 'leave',
        label: '合卷退步',
        sublabel: '离开书案',
        tag: '作罢',
        detail: '收起目录，转身去寻残卷或试炼演武。',
      }),
    );

    return buildInteraction({
      hotspotId: 'lore-desk',
      title: '残卷书案',
      speaker: '传法书案',
      tag: ac.allHeartsUnlocked ? '全卷归档' : '残卷指引',
      line,
      choices,
    });
  }

  if (hotspotId === 'arena-master') {
    const hasArt = Boolean(story.lesson.learnedArtId);
    const canClaimReward = Boolean(ac.gauntletCleared && !ac.gauntletArtClaimed);
    let line;
    if (canClaimReward) {
      line = '“好一个三关演武魁首！连破妖狼、劫修与石傀，演武金牌归你，阁中典籍再任挑一卷带走！”';
    } else if (ac.masterGauntletCleared) {
      line = '“五关宗师演武竟真被你一气打穿，连陆沉舟剑影亦甘拜下风！全城演武台数你最耀眼！”';
    } else if (ac.gauntletCleared) {
      line = '“三关魁首再来试锋？今番为你开启「五关宗师演武」：妖狼、劫修、石傀、水蛇再加陆沉舟，通关赐玄灵露与八灵石！”';
    } else {
      line = '“传法阁三关演武连战妖狼、黑风劫修与石傀三波，每过一关回三十血三十五气，点到为止。敢不敢闯？”';
    }

    const choices = [];
    if (canClaimReward) {
      const candidates = getGauntletArtCandidates(state);
      if (candidates.length > 0) {
        for (const artId of candidates) {
          const art = getArtById(artId);
          choices.push(
            choice({
              id: `claim-gauntlet-art-${artId}`,
              label: `领${art.name}`,
              sublabel: `${art.tag}系赏书`,
              tag: '赏赐',
              detail: `领取《${art.name}》秘本收入行囊，习得后扩充三槽连携。`,
            }),
          );
        }
      } else {
        choices.push(
          choice({
            id: 'claim-gauntlet-dew',
            label: '领玄灵露',
            sublabel: '得玄灵露二石',
            tag: '赏赐',
            detail: '八门已齐，改领玄灵露一瓶与两枚灵石作为魁首赏赐。',
          }),
        );
      }
    }

    if (ac.gauntletCleared) {
      choices.push(
        choice({
          id: 'start-master-gauntlet',
          label: ac.masterGauntletCleared ? '再闯五关' : '五关演武',
          sublabel: '连破五强夺宗师',
          tag: '宗师',
          detail: '连战妖狼劫修石傀水蛇陆沉舟，通关得玄灵露八石！',
          disabled: !hasArt,
          disabledReason: '尚未习得术法，不可登台演武。',
          done: Boolean(ac.masterGauntletCleared),
        }),
      );
    }

    choices.push(
      choice({
        id: 'start-gauntlet',
        label: ac.gauntletCleared ? '再闯三关' : '三关演武',
        sublabel: '连战三波非致命',
        tag: '演武',
        detail: '连战妖狼、劫修、石傀，每波回血回气，通关得金牌。',
        disabled: !hasArt,
        disabledReason: '尚未习得术法，不可登台演武。',
        done: Boolean(ac.gauntletCleared),
      }),
      choice({
        id: 'ask-gauntlet-tip',
        label: '问破关诀',
        sublabel: '三波换阵提示',
        tag: '指点',
        detail: '听教头指点三关应对：破石傀岩盾须备金系或引雷符。',
      }),
      choice({
        id: 'leave',
        label: '抱拳退下',
        sublabel: '暂不登台',
        tag: '作罢',
        detail: '抱拳暂退，整备心法与丹符后再来登台演武。',
      }),
    );

    return buildInteraction({
      hotspotId: 'arena-master',
      title: '演武教头',
      speaker: '演武教头',
      portraitKey: 'arenaMaster',
      affinityTag: getAffinityTag(story, 'arenaMaster'),
      tag: ac.masterGauntletCleared ? '五关宗师' : ac.gauntletCleared ? '三关魁首' : '三关演武',
      line,
      choices,
    });
  }

  if (hotspotId === 'bronze-dummy') {
    const hasArt = Boolean(story.lesson.learnedArtId);
    return buildInteraction({
      hotspotId: 'bronze-dummy',
      title: '演武铜人',
      speaker: '铜人木桩',
      tag: '试招练手',
      line: '一尊刻满灵纹的演武铜人桩矗立演武台边，可用以拆招精进术法熟练度，或直接启三关演武。',
      choices: [
        choice({
          id: 'dummy-drill',
          label: '铜人试招',
          sublabel: '进一时增熟练',
          tag: '练招',
          detail: '对铜人桩试招一时段，增三点熟练度与二十点灵元。',
          disabled: !hasArt,
          disabledReason: '尚未习得术法，难与铜人试招。',
        }),
        choice({
          id: 'start-gauntlet',
          label: '启三关阵',
          sublabel: '三波连战试炼',
          tag: '演武',
          detail: '拍响铜人演武锣，即刻开启三关连续演武试炼。',
          disabled: !hasArt,
          disabledReason: '尚未习得术法，不可开启演武阵。',
        }),
        choice({
          id: 'leave',
          label: '收势退步',
          sublabel: '离开铜人',
          tag: '作罢',
          detail: '收招离开铜人桩，在传法书院四处看看。',
        }),
      ],
    });
  }

  // =========================================================================
  // 14. HIDDEN GROTTO (灵脉秘窟) — Side Quest 10 《灵脉秘窟》 & Secret Ending
  // =========================================================================
  if (hotspotId === 'secret-guardian') {
    if (gr.guardianDefeated) {
      return buildInteraction({
        hotspotId: 'secret-guardian',
        title: '静默冰台',
        speaker: '玄冰石座',
        tag: '古傀已破',
        line: '镇脉玄冰古傀已化作静谧霜纹归于地脉，后方太虚玉匣不再受寒阵阻拦。',
        choices: [
          choice({
            id: 'leave',
            label: '赴玉匣前',
            sublabel: '前路已通',
            tag: '前行',
            detail: '绕过冰台，前往启开秘窟深处的太虚玉匣。',
          }),
        ],
      });
    }

    const hasArt = Boolean(story.lesson.learnedArtId);
    return buildInteraction({
      hotspotId: 'secret-guardian',
      title: '玄冰古傀',
      speaker: '镇脉玄冰古傀',
      tag: '八十冰盾',
      line: '秘窟深处寒气凛冽，一尊周身覆着八十点玄冰护盾的古傀苏醒拦路！破其寒盾方能触及太虚玉匣！',
      choices: [
        choice({
          id: 'fight-guardian',
          label: '迎战古傀',
          sublabel: '破八十玄冰盾',
          tag: '决战',
          detail: '正面力破镇脉玄冰古傀，善用水引金或引雷符碎盾！',
          disabled: !hasArt,
          disabledReason: '尚未习得术法，不可贸然迎战古傀。',
        }),
        choice({
          id: 'rest',
          label: '秘窟调息',
          sublabel: '回满气血灵气',
          tag: '休整',
          detail: '在灵脉古坛旁稳住气机，回满全部气血与灵气。',
        }),
        choice({
          id: 'leave',
          label: '暂避寒锋',
          sublabel: '整备心法',
          tag: '作罢',
          detail: '暂退一步，可配好心法与引雷符再来破关。',
        }),
      ],
    });
  }

  if (hotspotId === 'spirit-altar') {
    return buildInteraction({
      hotspotId: 'spirit-altar',
      title: '灵脉古坛',
      speaker: '青莲古坛',
      tag: '顶阶灵脉',
      line: '紫翠灵晶簇拥着一方悬浮莲纹古坛，乃全城灵气最盛之眼，在此吐纳一日千里。',
      choices: [
        choice({
          id: 'altar-meditate',
          label: '古坛吐纳',
          sublabel: '进一时增五十元',
          tag: '吐纳',
          detail: '借秘窟灵脉古坛吐纳一时段，大增五十灵元并回满状态。',
        }),
        choice({
          id: 'rest',
          label: '汲灵回气',
          sublabel: '回满气血灵气',
          tag: '休整',
          detail: '轻触灵脉古坛稳息片刻，不耗时段回满状态。',
        }),
        choice({
          id: 'leave',
          label: '退离古坛',
          sublabel: '探访秘窟',
          tag: '作罢',
          detail: '退下古坛，准备迎战玄冰古傀或开启太虚玉匣。',
        }),
      ],
    });
  }

  if (hotspotId === 'jade-reliquary') {
    if (gr.reliquaryOpened) {
      return buildInteraction({
        hotspotId: 'jade-reliquary',
        title: '太虚玉匣',
        speaker: '莲纹玉匣',
        tag: '已得灵玉',
        line: '玉匣已启，秘窟至宝「太虚灵玉」正温润贴于怀中。平定雾潭后登舟启程，必见凌云之象。',
        choices: [
          choice({
            id: 'leave',
            label: '稽首离开',
            sublabel: '踏上归途',
            tag: '作罢',
            detail: '收好太虚灵玉离开秘窟，可赴雾潭或临江启程。',
          }),
        ],
      });
    }

    const canOpen = Boolean(gr.guardianDefeated);
    return buildInteraction({
      hotspotId: 'jade-reliquary',
      title: '太虚玉匣',
      speaker: '莲纹玉匣',
      tag: canOpen ? '寒阵已散' : '古傀护匣',
      line: canOpen
        ? '玄冰古傀既破，玉匣外寒阵消融，匣内静静卧着一枚流光溢彩的「太虚灵玉」！'
        : '莲纹玉匣被玄冰古傀寒气紧锁，唯有击败镇脉玄冰古傀方可启匣取宝。',
      choices: [
        choice({
          id: 'claim-taixu-jade',
          label: '取太虚玉',
          sublabel: '秘窟至宝灵石',
          tag: '至宝',
          detail: '取走太虚灵玉与五枚灵石，解锁隐藏至高结局线索！',
          disabled: !canOpen,
          disabledReason: '须先击败镇脉玄冰古傀，方能启匣。',
        }),
        choice({
          id: 'leave',
          label: '暂且退开',
          sublabel: '察看秘窟',
          tag: '作罢',
          detail: '离开玉匣，先去古坛调息或迎战镇脉玄冰古傀。',
        }),
      ],
    });
  }

  return null;
}

export function applyWave4Choice(state, hotspotId, choiceId) {
  const story = ensureWave3Story(state.story);
  recordNpcMet(story, hotspotId);
  let inventory = state.inventory;
  let journal = state.journal;
  let cultivation = state.cultivation;
  let clockAdvance = 0;
  let heroPatch = null;
  let noticeText = '';
  let noticeTone = 'good';
  let keepDialogOpen = false;

  if (choiceId === 'open-cultivation') {
    return buildChoiceResult({ story, openPanel: 'cultivation', cultivationTab: 'practice' });
  }
  if (choiceId === 'start-gauntlet') {
    story.academy.metArenaMaster = true;
    return buildChoiceResult({
      story,
      combatTrigger: { mode: 'gauntlet', enemyId: 'wolf' },
    });
  }
  if (choiceId === 'start-master-gauntlet') {
    story.academy.metArenaMaster = true;
    return buildChoiceResult({
      story,
      combatTrigger: { mode: 'master-gauntlet', enemyId: 'wolf' },
    });
  }
  if (choiceId === 'fight-guardian') {
    return buildChoiceResult({
      story,
      combatTrigger: { mode: 'encounter', enemyId: 'secret-guardian' },
    });
  }
  if (choiceId === 'rest') {
    return buildChoiceResult({ restRecover: true });
  }

  // ACADEMY HALL
  if (hotspotId === 'librarian' && choiceId === 'accept-scroll-quest') {
    story.academy.metLibrarian = true;
    story.sideQuests.academyScroll.accepted = true;
    story.sideQuests.academyScroll.stage = Math.max(story.sideQuests.academyScroll.stage, 1);
    bumpAffinity(story, 'librarian', 1);
    unlockScenes(story, ['tea-house', 'bamboo-woods', 'old-shrine']);
    if (cultivation) {
      cultivation = unlockHeartMethod(cultivation, 'heart-calm');
    }
    journal = upsertAgreement(journal, {
      id: 'academy-scroll',
      title: '书院残卷',
      tag: '寻三残卷',
      issuer: '传法执事',
      location: '传法书院',
      items: ['scroll_frag'],
      nextStep: '寻茶楼竹林旧祠三页残卷。',
      summary: '传法执事赠下入门心法《清心吐纳诀》。寻齐散落茶楼茶案、青竹剑碑与旧祠古碑的三页残卷，可合修另两门心法。',
    });
    noticeText = '领得《清心吐纳诀》！可往三处寻残卷。';
    keepDialogOpen = true;
  } else if (
    (hotspotId === 'librarian' || hotspotId === 'lore-desk') &&
    choiceId === 'submit-scroll-frags'
  ) {
    const qty = countUsableItem(inventory, 'scroll_frag', 'bag');
    if (qty < 1) return buildChoiceResult({ ok: false, error: '行囊中尚无传法残卷。' });
    const need = Math.max(1, 3 - (story.academy.restoredCount || 0));
    const take = Math.min(qty, need);
    const removed = removeItemByDef(inventory, 'scroll_frag', take, 'bag');
    if (!removed.ok) return buildChoiceResult({ ok: false, error: removed.error });
    inventory = removed.inventory;

    story.academy.metLibrarian = true;
    story.academy.restoredCount = Math.min(3, (story.academy.restoredCount || 0) + take);
    story.sideQuests.academyScroll.accepted = true;
    story.sideQuests.academyScroll.fragsSubmitted = story.academy.restoredCount;
    bumpAffinity(story, 'librarian', 1);

    const unlockedNames = [];
    if (cultivation) {
      cultivation = unlockHeartMethod(cultivation, 'heart-calm');
      if (story.academy.restoredCount >= 2) {
        if (!cultivation.unlockedHeartMethods?.includes('heart-blade')) unlockedNames.push('炽锋诀');
        cultivation = unlockHeartMethod(cultivation, 'heart-blade');
      }
      if (story.academy.restoredCount >= 3) {
        if (!cultivation.unlockedHeartMethods?.includes('heart-bastion')) unlockedNames.push('不动明王诀');
        cultivation = unlockHeartMethod(cultivation, 'heart-bastion');
      }
      cultivation = addCultivationXp(cultivation, take * 15).cultivation;
    }

    if (story.academy.restoredCount >= 3) {
      story.academy.allHeartsUnlocked = true;
      story.sideQuests.academyScroll.completed = true;
      story.sideQuests.academyScroll.stage = 3;
      const g = addItem(inventory, 'xuanling_dew', 1, 'bag', '传法书院合卷');
      if (g.ok) inventory = g.inventory;
      if (cultivation) cultivation = addCultivationXp(cultivation, 25).cultivation;
      journal = completeAgreement(journal, 'academy-scroll', {
        id: 'academy-scroll',
        title: '书院残卷',
        tag: '三诀合修',
        location: '传法书院',
        outcome: '集齐三页残卷合修，尽得清心炽锋明王三诀。',
        summary: '寻齐散落茶楼、竹林与旧祠的三页传法残卷交回传法书院，合修尽得三门被动心法并获玄灵露。',
      });
      noticeText = '三卷合修圆满！尽得三门心法与玄灵露！';
    } else {
      story.sideQuests.academyScroll.stage = 2;
      journal = upsertAgreement(journal, {
        id: 'academy-scroll',
        title: '书院残卷',
        tag: `归${story.academy.restoredCount}/3`,
        issuer: '传法执事',
        location: '传法书院',
        items: ['scroll_frag'],
        nextStep: `尚缺${3 - story.academy.restoredCount}页残卷，寻齐回书院。`,
        summary: `已向传法书院归档 ${story.academy.restoredCount}/3 页传法残卷，继续寻齐剩余残卷以尽得三门心法。`,
      });
      noticeText =
        unlockedNames.length > 0
          ? `合修残卷(${story.academy.restoredCount}/3)，解锁《${unlockedNames.join('·')}》！`
          : `归档残卷(${story.academy.restoredCount}/3)，灵元增${take * 15}。`;
      keepDialogOpen = true;
    }
  } else if (hotspotId === 'arena-master' && choiceId === 'ask-gauntlet-tip') {
    story.academy.metArenaMaster = true;
    noticeText = '三波过关皆回血气，备金系引雷破石傀盾。';
    noticeTone = 'info';
    keepDialogOpen = true;
  } else if (hotspotId === 'arena-master' && choiceId.startsWith('claim-gauntlet-art-')) {
    const artId = choiceId.slice('claim-gauntlet-art-'.length);
    const art = getArtById(artId);
    if (!art) return buildChoiceResult({ ok: false, error: '未知典籍。' });
    const g = addItem(inventory, 'text.' + artId, 1, 'bag', '三关演武赏赐');
    if (!g.ok) return buildChoiceResult({ ok: false, error: g.error });
    inventory = g.inventory;
    story.academy.gauntletArtClaimed = true;
    bumpAffinity(story, 'arenaMaster', 1);
    noticeText = `领得演武赏书《${art.name}》，请于行囊学习！`;
  } else if (hotspotId === 'arena-master' && choiceId === 'claim-gauntlet-dew') {
    let inv = inventory;
    const g1 = addItem(inv, 'xuanling_dew', 1, 'bag', '三关演武赏赐');
    if (g1.ok) inv = g1.inventory;
    const g2 = addItem(inv, 'stone', 2, 'bag', '三关演武赏赐');
    if (g2.ok) inv = g2.inventory;
    inventory = inv;
    story.academy.gauntletArtClaimed = true;
    bumpAffinity(story, 'arenaMaster', 1);
    noticeText = '领得演武魁首赏赐：玄灵露与两枚灵石！';
  } else if (hotspotId === 'bronze-dummy' && choiceId === 'dummy-drill') {
    story.academy.dummyDrilledTurn = (state.clock?.totalTurns ?? 0) + 1;
    clockAdvance = 1;
    heroPatch = { fullRestore: true };
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 20).cultivation;
      const activeArt =
        cultivation.equippedArts?.[cultivation.activeSlot] || story.lesson.learnedArtId;
      if (activeArt) {
        cultivation = recordArtUsage(cultivation, activeArt, 3).cultivation;
      }
    }
    noticeText = '铜人试招一时段，术法熟练度与灵元大增！';
  }

  // HIDDEN GROTTO
  else if (hotspotId === 'spirit-altar' && choiceId === 'altar-meditate') {
    story.grotto.altarUsedTurn = (state.clock?.totalTurns ?? 0) + 1;
    clockAdvance = 1;
    heroPatch = { fullRestore: true };
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 50).cultivation;
    }
    noticeText = '灵脉古坛吐纳一时段，灵元暴涨五十！';
  } else if (hotspotId === 'jade-reliquary' && choiceId === 'claim-taixu-jade') {
    if (!story.grotto.guardianDefeated) {
      return buildChoiceResult({ ok: false, error: '须先击败镇脉玄冰古傀，方能启匣。' });
    }
    let inv = inventory;
    if (countItem(inv, 'taixu_jade', 'all') === 0) {
      const g1 = addItem(inv, 'taixu_jade', 1, 'bag', '灵脉秘窟玉匣');
      if (g1.ok) inv = g1.inventory;
    }
    const g2 = addItem(inv, 'stone', 5, 'bag', '灵脉秘窟玉匣');
    if (g2.ok) inv = g2.inventory;
    inventory = inv;

    story.grotto.reliquaryOpened = true;
    story.sideQuests.hiddenGrotto.unlocked = true;
    story.sideQuests.hiddenGrotto.guardianDefeated = true;
    story.sideQuests.hiddenGrotto.jadeObtained = true;
    story.sideQuests.hiddenGrotto.stage = 3;
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 60).cultivation;
    }
    journal = completeAgreement(journal, 'hidden-grotto', {
      id: 'hidden-grotto',
      title: '灵脉秘窟',
      tag: '得太虚玉',
      location: '灵脉秘窟',
      outcome: '破玄冰古傀启太虚玉匣，喜得秘窟太虚灵玉。',
      summary: '深入灵脉秘窟击碎镇脉玄冰古傀八十冰盾，启开莲纹玉匣夺得太虚灵玉，凌云气象自生。',
    });
    journal = addRecord(journal, {
      id: 'hidden-grotto',
      title: '灵脉秘窟',
      tag: '得太虚玉',
      location: '灵脉秘窟',
      outcome: '破玄冰古傀启太虚玉匣，喜得秘窟太虚灵玉。',
      summary: '深入灵脉秘窟击碎镇脉玄冰古傀八十冰盾，启开莲纹玉匣夺得太虚灵玉，凌云气象自生。',
    });
    if (story.cave?.cleared) {
      journal = setTrackedAgreement(journal, 'river-departure');
    }
    noticeText = '夺得「太虚灵玉」与五灵石！平雾潭即启隐藏终幕！';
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
