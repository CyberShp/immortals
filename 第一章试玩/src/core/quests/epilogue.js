// Multi-branch Chapter 1 Epilogue & Chronicle builder.
// Strictly records ONLY protagonist-experienced facts across the 3 days — ZERO lore leaks or forbidden words.

import { getArtById } from '../combat.js';
import * as cultivationApi from '../cultivation.js';
import { getRealmInfo } from '../cultivation.js';
import { ITEM_DEFS, countItem } from '../inventory.js';
import { formatClockLabel } from '../clock.js';
import { deepFreeze } from '../rules.js';
import { getLearnedArtIds } from './story-schema.js';
import { STREET_LOG_TEMPLATES } from './dialogues-town.js';
import { SLOPE_METHOD_LABELS } from './dialogues-wilds.js';
import { boardingInfo } from './dialogues-pier.js';
import { peopleOnQuay } from './farewells.js';

export function resolveLessonOutcomeText(lesson) {
  if (!lesson.firstResult) return { tag: '尚未切磋', outcome: '尚未与银发老师切磋。' };
  if (lesson.firstResult === 'win') {
    return { tag: '初战获胜', outcome: '与银发老师首战切磋获胜，入门首课已毕。' };
  }
  if (lesson.won) {
    return { tag: '再战获胜', outcome: '初战落败，再战获胜，招式收发已见章法。' };
  }
  return { tag: '初战落败', outcome: '与银发老师初战落败，课已修完，可再战。' };
}

// The three street incidents may be left unresolved. Missing fields belong to
// older saves and do not imply that a shop was damaged, helped or even visited.
const STREET_RESULTS = {
  noodle: {
    saved: ['面摊', '护住炉火', '灶火稳了，摊主端来一碗热面。'],
    cart: ['面摊', '推车泼水', '你推车泼灭火星，吃了碗热面。'],
    cast: ['面摊', '断火引', '三道火引尽断，面摊又开了锅。'],
    burnt: ['面摊', '焦棚', '火星燎焦了面棚。'],
    paid: ['面摊', '赔付', '你赔了面棚的钱。'],
  },
  herb: {
    saved: ['药铺', '护药', '你在药铺帮忙，收下回气丹。'],
    cast: ['药铺', '稳架', '你定住架脚，掌柜递来回气丹。'],
    gather: ['药铺', '拾药', '你拾齐三包药，收下回气丹。'],
    spilled: ['药铺', '洒药', '药架打翻，药材洒了一地。'],
    token: ['药铺', '记账', '你亮出玉简，掌柜记下瓷罐钱。'],
  },
  gate: {
    skill: ['前哨', '三响', '铜铃响了三声，前哨撤下拦索。'],
    token: ['前哨', '亮简放行', '你亮出玉简，前哨放了行。'],
    alley: ['前哨', '绕巷', '你绕过前哨，穿巷到了渡口。'],
  },
};

function streetResults(gust) {
  const results = [];
  for (const [spot, options] of Object.entries(STREET_RESULTS)) {
    const method = gust?.[spot];
    if (!Object.hasOwn(options, method)) continue;
    const technique = method === 'saved' && gust[spot + 'Method'];
    const [title, tag, outcome] = Object.hasOwn(options, technique) ? options[technique] : options[method];
    results.push({ spot, method, title, tag, outcome });
  }
  return results;
}

function resolveEndingVariant({ story, cultivation, inventory, completedSideCount, farewells, street }) {
  const realm = cultivation?.realm ?? 1;
  const hasTaixuJade =
    Boolean(story.grotto?.reliquaryOpened) ||
    (inventory ? countItem(inventory, 'taixu_jade', 'all') > 0 : false);

  if (story.cave?.cleared && hasTaixuJade) {
    return {
      id: 'secret-ascend',
      title: '问道凌云',
      tag: '至高启程',
      summary: '雾潭已清。你得了太虚灵玉，乘舟过江。',
    };
  }
  if (story.cave?.cleared && realm >= 3 && completedSideCount >= 4) {
    return {
      id: 'tide-tamer',
      title: '平涛问道',
      tag: '圆满启程',
      summary: '你已修至炼气三层。雾潭水患平了，红帆离岸。',
    };
  }
  if (story.cave?.cleared) {
    return {
      id: 'mist-cleared',
      title: '斩雾清江',
      tag: '平患启程',
      summary: '你在雾潭击败妖将。江面雾散，船家解缆。',
    };
  }

  const lead = street[0]?.outcome || (farewells.length
    ? farewells[0].name + '在岸边挥手。'
    : realm >= 2 ? '你已修至' + getRealmInfo(realm).name + '。' : '');
  const finish = story.ferry?.remnantDefeated ? '甲板破煞，红帆离岸。' : '船家解缆，红帆离岸。';
  if (completedSideCount >= 3 || realm >= 2) {
    return {
      id: 'wanderer-friends',
      title: '烟火问途',
      tag: farewells.length ? '故人相送' : realm >= 2 ? '破境启程' : '乘风启程',
      summary: lead + finish,
    };
  }
  return {
    id: 'early-sail',
    title: '轻舟初渡',
    tag: farewells.length ? '故人相送' : '顺潮启程',
    summary: lead + finish,
  };
}

export function buildEpilogue(state) {
  const { hero, story, inventory, cultivation, clock } = state;
  const art = story.lesson.learnedArtId ? getArtById(story.lesson.learnedArtId) : null;
  const lessonResult = resolveLessonOutcomeText(story.lesson);
  const realmInfo = getRealmInfo(cultivation?.realm ?? 1);
  const clockLabel = formatClockLabel(clock);

  const learnedArts = getLearnedArtIds(state)
    .map((id) => getArtById(id))
    .filter(Boolean)
    .map((a) => Object.freeze({ id: a.id, name: a.name, tag: a.tag }));

  const street = streetResults(story.gust);
  const earlierSteps = story.street.steps
    .map((s) => {
      const tpl = STREET_LOG_TEMPLATES[`${s.spot}:${s.method}`];
      return tpl
        ? Object.freeze({
            spot: s.spot,
            method: s.method,
            title: tpl.title,
            tag: tpl.tag,
            outcome: tpl.outcome,
          })
        : null;
    })
    .filter(Boolean);
  const streetHighlights = [...street, ...earlierSteps];

  const slopeInfo = story.slope.resolution
    ? SLOPE_METHOD_LABELS[story.slope.resolution]
    : {
        label: story.slope.visited ? '暂避未解' : '未入草坡',
        tag: story.slope.visited ? '暂避' : '未往',
        outcome: story.slope.visited ? '你到过灵草坡，妖狼仍在。' : '',
      };

  const boardInfo = boardingInfo(story.pier);

  // Side Quest summaries (strictly only what player actually accomplished)
  const sq = story.sideQuests || {};
  const sideQuestSummaries = [];
  if (sq.familyFarewell?.dinnerDone) {
    sideQuestSummaries.push({
      id: 'familyFarewell',
      title: '家宅临别',
      tag: sq.familyFarewell.keepsakeChoice === 'carry' ? '携匣同行' : '留匣镇宅',
      outcome:
        sq.familyFarewell.keepsakeChoice === 'carry'
          ? '清账用过辞行家宴，携祖传旧物踏上旅途。'
          : '清账用过辞行家宴，留祖传旧物镇守家门。',
    });
  }
  if (sq.noodleDebt?.returned) {
    sideQuestSummaries.push({
      id: 'noodleDebt',
      title: '面摊旧账',
      tag: '账归原主',
      outcome: '自青竹幽林追回面摊赊账本，摊主江畔相送。',
    });
  }
  if (sq.herbTrail?.boatmanCured) {
    sideQuestSummaries.push({
      id: 'herbTrail',
      title: '百草寻踪',
      tag: '药到寒除',
      outcome: '寻齐三味灵材配药，治好渡口船家江寒。',
    });
  }
  if (sq.bambooSword?.comprehended) {
    sideQuestSummaries.push({
      id: 'bambooSword',
      title: '竹林剑痕',
      tag: '碑前顿悟',
      outcome: `参透竹林残碑剑痕，领悟《${getArtById(sq.bambooSword.artId)?.name || '新术'}》。`,
    });
  }
  if (sq.shrineWater?.charmAwarded) {
    sideQuestSummaries.push({
      id: 'shrineWater',
      title: '旧祠镇水',
      tag: '得镇水符',
      outcome: '复原旧祠三灯水阵并平石傀，获赠镇水玉符。',
    });
  }
  if (sq.nightTalk?.reward) {
    sideQuestSummaries.push({
      id: 'nightTalk',
      title: '坊市夜谈',
      tag: '子夜得珍',
      outcome: '子夜访百艺坊市暗巷鉴真开匣，喜得珍藏。',
    });
  }
  if (sq.teaWind?.debateWon || story.teaHouse?.debateWon) {
    sideQuestSummaries.push({
      id: 'teaWind',
      title: '茶楼听风',
      tag: '论道得信',
      outcome: '临水茶楼三轮论道胜出，获赠茶楼密信。',
    });
  }
  if (sq.cliffDuel?.duelWon || story.cliffPavilion?.duelWon) {
    sideQuestSummaries.push({
      id: 'cliffDuel',
      title: '望江论剑',
      tag: '剑逢知己',
      outcome: '你在望江古亭论剑，胜了陆沉舟。',
    });
  }
  if (sq.academyScroll?.completed || story.academy?.allHeartsUnlocked) {
    sideQuestSummaries.push({
      id: 'academyScroll',
      title: '书院残卷',
      tag: '三诀合修',
      outcome: '寻齐三页残卷交回书院，尽得三门心法。',
    });
  }
  if (sq.hiddenGrotto?.jadeObtained || story.grotto?.reliquaryOpened) {
    sideQuestSummaries.push({
      id: 'hiddenGrotto',
      title: '灵脉秘窟',
      tag: '得太虚玉',
      outcome: '深入秘窟力破玄冰古傀，启匣夺太虚灵玉。',
    });
  }
  if (sq.valleyHerb?.completed || story.valley?.heartSpringAwarded) {
    sideQuestSummaries.push({
      id: 'valleyHerb',
      title: '幽谷采药',
      tag: '得回春诀',
      outcome: '献上九叶赤莲，学会《青木回春诀》。',
    });
  }
  if (sq.moonZither?.completed || story.moonBridge?.assassinDefeated) {
    sideQuestSummaries.push({
      id: 'moonZither',
      title: '断桥听琴',
      tag: '星辉断影',
      outcome: '你在断桥古渡击退了幽影剑客。',
    });
  }

  const farewellCompanions = peopleOnQuay(story);
  const endingVariant = resolveEndingVariant({
    story,
    cultivation,
    inventory,
    completedSideCount: sideQuestSummaries.length,
    farewells: farewellCompanions,
    street,
  });

  const keepsakeDefs = [
    'taixu_jade',
    'star_pendant',
    'gauntlet_medal',
    'jiuzhuan_pill',
    'token',
    'water_charm',
    'tea_letter',
    'pier_pass',
    'gatherer_gift',
    'lotus_seal',
    'cloud_robe',
    'dark_robe',
    'xuanling_dew',
    'herb',
    'remedy',
  ];
  const keepsakes = [];
  for (const def of keepsakeDefs) {
    const qty = countItem(inventory, def, 'bag') + countItem(inventory, def, 'worn');
    if (qty > 0 && ITEM_DEFS[def]) {
      const meta = ITEM_DEFS[def];
      keepsakes.push(Object.freeze({ def, name: meta.name, tag: meta.tag, qty }));
    }
  }

  const chronicleLines = [];
  if (art) {
    chronicleLines.push(`城中庭院拜师入门，择学《${art.name}》：${lessonResult.outcome}`);
  }
  if (story.lesson.advTrialWon) {
    chronicleLines.push('破境后回庭院应银发老师进阶考校获胜，收发已成章法。');
  }
  if (story.lesson.peakTrialWon) {
    chronicleLines.push('炼气三层再破银发老师宗师三连剑阵，得宗师印可。');
  }
  if (story.lesson.farewellDone) {
    chronicleLines.push('拜别银发老师，收下引路玉简。');
  }
  if (sq.familyFarewell?.dinnerDone) {
    chronicleLines.push(
      sq.familyFarewell.keepsakeChoice === 'carry'
        ? '家宅正堂清账并共进辞行家宴，携祖传旧物告别家门。'
        : '家宅正堂清账并共进辞行家宴，将祖传旧物留守宅中。',
    );
  }
  for (const h of streetHighlights) {
    chronicleLines.push(`城南长街 · ${h.title}：${h.outcome}`);
  }
  if (story.slope.resolution) {
    chronicleLines.push(`城外灵草坡 · ${slopeInfo.label}：${slopeInfo.outcome}`);
  } else if (story.slope.visited) {
    chronicleLines.push(slopeInfo.outcome);
  }
  for (const s of sideQuestSummaries) {
    if (s.id === 'familyFarewell') continue;
    chronicleLines.push(`${s.title} · ${s.tag}：${s.outcome}`);
  }
  if (story.cave?.cleared) {
    chronicleLines.push(
      story.cave.bossCharmUsed
        ? '雾潭古洞 · 镇水玉符直碎妖将水盾，力克双阶段妖将平息江患。'
        : '雾潭古洞 · 力战雾潭妖将两重攻势，彻底涤尽江雾水患。',
    );
  }
  if (story.ferry?.remnantDefeated) {
    chronicleLines.push('在渡舟甲板击退江雾残煞。');
  }
  if (story.pier.boarded) {
    chronicleLines.push(`临江渡口 · ${boardInfo.label}：${boardInfo.detail}`);
  }
  if (farewellCompanions.length > 0) {
    chronicleLines.push(
      `渡口相送 · ${farewellCompanions.map((c) => c.name).join('、')}在江畔送行。`,
    );
  }

  const caveOutcome = story.cave?.cleared
    ? Object.freeze({
        cleared: true,
        remnantDefeated: Boolean(story.ferry?.remnantDefeated),
        charmUsed: Boolean(story.cave.bossCharmUsed),
        label: story.cave.bossCharmUsed ? '玉符镇妖' : '力斩妖将',
        tag: story.cave.bossCharmUsed ? '破盾平患' : '平息水患',
        outcome: story.cave.bossCharmUsed
          ? '以镇水玉符碎妖将水盾，彻底平息江雾水患。'
          : '力战双阶段雾潭妖将获胜，涤尽滞航赤雾。',
      })
    : story.ferry?.remnantDefeated
      ? Object.freeze({
          cleared: false,
          remnantDefeated: true,
          charmUsed: false,
          label: '甲板破煞',
          tag: '临江斩雾',
          outcome: '你在渡舟甲板上斩退江雾残煞。',
        })
      : story.cave?.visited
        ? Object.freeze({
            cleared: false,
            remnantDefeated: false,
            charmUsed: false,
            label: '探潭未尽',
            tag: '暂离古洞',
            outcome: '曾深入雾潭古洞查探水煞，暂留待日后再平。',
          })
        : null;

  const rawStats = state.stats || {};
  const difficulty = state.settings?.difficulty === 'challenge' ? 'challenge' : 'normal';
  const perfectDodges = Number(rawStats.perfectDodges || 0);
  const combosTriggered = Number(rawStats.combosTriggered || 0);
  const maxGauntletWave = Math.max(
    Number(rawStats.maxGauntletWave || 0),
    Number(story.academy?.gauntletBestWave || 0),
  );
  const enemiesDefeated = Number(rawStats.enemiesDefeated || 0);
  const challengeVictories = Number(rawStats.challengeVictories || 0);
  const companionAssists = Number(rawStats.companionAssists || 0);
  const summaryParts = [];
  if (perfectDodges > 0) summaryParts.push(`极限踏影${perfectDodges}次`);
  if (combosTriggered > 0) summaryParts.push(`五行连携${combosTriggered}次`);
  if (companionAssists > 0) summaryParts.push(`同道助战${companionAssists}次`);
  if (maxGauntletWave > 0) summaryParts.push(`演武第${maxGauntletWave}关`);
  if (difficulty === 'challenge' || challengeVictories > 0) summaryParts.push('问道险途');
  const combatSummaryLine =
    summaryParts.length > 0
      ? summaryParts.join(' · ')
      : enemiesDefeated > 0
        ? `历战破敌 ${enemiesDefeated} 场`
        : '初试锋芒，来日方长';

  const combatStats = Object.freeze({
    perfectDodges,
    combosTriggered,
    companionAssists,
    maxGauntletWave,
    enemiesDefeated,
    challengeVictories,
    difficulty,
    challengeMode: difficulty === 'challenge' || challengeVictories > 0,
    summaryLine: combatSummaryLine,
  });

  const COMPANION_LABEL = {
    rival: { name: '陆沉舟', skillName: '流云掠影', tag: '破甲' },
    shrineGuard: { name: '守祠老卒', skillName: '镇水护阵', tag: '护盾' },
    gatherer: { name: '采药人', skillName: '灵雾回春', tag: '回春' },
  };
  const unlockedCompIds = Array.isArray(cultivation?.unlockedCompanions)
    ? cultivation.unlockedCompanions.filter((id) => Boolean(COMPANION_LABEL[id]))
    : [];
  const leadCompId =
    (cultivation?.activeCompanion && COMPANION_LABEL[cultivation.activeCompanion]
      ? cultivation.activeCompanion
      : unlockedCompIds[0]) || null;
  const companionBond = leadCompId
    ? Object.freeze({
        id: leadCompId,
        name: COMPANION_LABEL[leadCompId].name,
        skillName: COMPANION_LABEL[leadCompId].skillName,
        tag: COMPANION_LABEL[leadCompId].tag,
        count: unlockedCompIds.length,
        names: unlockedCompIds.map((id) => COMPANION_LABEL[id].name),
        line:
          companionAssists > 0
            ? `同道共助战 ${companionAssists} 次。`
            : `${unlockedCompIds.map((id) => COMPANION_LABEL[id].name).join('、')}愿助你一臂之力。`,
      })
    : null;

  if (companionBond) {
    chronicleLines.push(`同道羁绊 · ${companionBond.line}`);
  }
  if (story.academy?.masterGauntletCleared) {
    chronicleLines.push('传法书院 · 连破五关宗师演武，名动临江全城。');
  } else if (story.academy?.gauntletCleared) {
    chronicleLines.push('传法书院 · 三关连续演武全胜，荣膺演武金牌魁首。');
  }
  if (story.grotto?.reliquaryOpened) {
    chronicleLines.push('灵脉秘窟 · 力破镇脉玄冰古傀，启太虚玉匣夺得太虚灵玉。');
  }

  const FALLBACK_SEALS = [
    { id: 'first-edge', name: '初试锋芒', tag: '首课' },
    { id: 'gauntlet-champ', name: '三关折桂', tag: '演武' },
    { id: 'tide-calmer', name: '镇水安澜', tag: '平患' },
    { id: 'valley-elixir', name: '幽谷丹成', tag: '丹道' },
    { id: 'bridge-chime', name: '断桥知音', tag: '琴心' },
    { id: 'grotto-breaker', name: '秘窟破冰', tag: '秘窟' },
    { id: 'bond-assist', name: '同道并肩', tag: '同道' },
    { id: 'challenge-master', name: '险途无双', tag: '险途' },
    { id: 'gauntlet-master', name: '宗师演武', tag: '宗师' },
  ];
  const sealCatalog = Array.isArray(cultivationApi.SEALS) ? cultivationApi.SEALS : FALLBACK_SEALS;
  const sealMap = new Map(sealCatalog.map((s) => [s.id, s]));
  const rawSealIds = Array.isArray(state.seals)
    ? state.seals
    : typeof cultivationApi.evaluateSeals === 'function'
      ? cultivationApi.evaluateSeals(state)
      : [];
  const unlockedSealIds = [...new Set(rawSealIds.filter((id) => sealMap.has(id)))];
  const sealItems = unlockedSealIds.map((id) => {
    const meta = sealMap.get(id);
    return Object.freeze({ id: meta.id, name: meta.name, tag: meta.tag });
  });
  const seals = Object.freeze({
    unlocked: Object.freeze(unlockedSealIds),
    count: unlockedSealIds.length,
    total: sealCatalog.length,
    items: Object.freeze(sealItems),
  });
  if (seals.count > 0) {
    chronicleLines.push(`里程印记 · 此行共获 ${seals.count}/${seals.total} 枚里程碑印记。`);
  }

  return deepFreeze({
    heroName: hero?.name || '',
    gender: hero?.gender || 'male',
    clockLabel,
    realmName: realmInfo.name,
    realmLevel: realmInfo.level,
    ending: endingVariant,
    endingTitle: endingVariant.title,
    endingTag: endingVariant.tag,
    summary: endingVariant.summary,
    closing: endingVariant.summary,
    chosenArt: art ? { id: art.id, name: art.name, tag: art.tag } : null,
    learnedArts,
    lessonOutcome: lessonResult.outcome,
    lessonTag: lessonResult.tag,
    streetHighlights,
    sideQuests: sideQuestSummaries,
    combatStats,
    companionBond,
    seals,
    ferryRemnantDefeated: Boolean(story.ferry?.remnantDefeated),
    caveCleared: Boolean(story.cave?.cleared),
    caveOutcome,
    farewells: farewellCompanions.map((c) => c.name),
    farewellCompanions,
    slopeOutcome: {
      status: story.slope.status,
      resolution: story.slope.resolution,
      label: slopeInfo.label,
      tag: slopeInfo.tag,
      gathererSaved: story.slope.gathererSaved,
      outcome: slopeInfo.outcome,
    },
    boarding: {
      method: story.pier.boardingMethod,
      label: boardInfo.label,
      tag: boardInfo.tag,
      detail: boardInfo.detail,
    },
    keepsakes,
    chronicleLines,
  });
}
