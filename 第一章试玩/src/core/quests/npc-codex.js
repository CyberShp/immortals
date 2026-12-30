// NPC Codex (人物志) for Journal J 3rd tab (人物) — 19 met-only NPCs + Companion Assist (Wave 5).
// Strictly returns ONLY NPCs the protagonist has actually met — zero spoilers, zero forbidden words.
// Every field obeys UI hard limits: name <=6, roleTag <=4, sceneName <=6, affinityTag <=4, knownLine/fact <=25.

import { deepFreeze } from '../rules.js';
import { getAffinityTag } from './story-schema.js';

const COMPANION_BY_NPC = Object.freeze({
  rivalNpc: Object.freeze({
    companionId: 'rival',
    companionSkill: '流云掠影',
    companionTag: '破甲',
    companionDesc: '流云剑影破甲强攻，克制高盾强敌。',
  }),
  shrineGuard: Object.freeze({
    companionId: 'shrineGuard',
    companionSkill: '镇水护阵',
    companionTag: '护盾',
    companionDesc: '镇水护阵授一层护盾并回血二十五。',
  }),
  gatherer: Object.freeze({
    companionId: 'gatherer',
    companionSkill: '灵雾回春',
    companionTag: '回春',
    companionDesc: '灵雾回春回血三十五、回气三十。',
  }),
});

function isMet(story, npcId, extraFlag) {
  if (extraFlag) return true;
  return Array.isArray(story?.metNpcs) && story.metNpcs.includes(npcId);
}

export function getNpcCodex(state) {
  const story = state?.story;
  if (!story) return deepFreeze([]);

  const sq = story.sideQuests || {};
  const unlockedCompanions = Array.isArray(state?.cultivation?.unlockedCompanions)
    ? state.cultivation.unlockedCompanions
    : [];
  const activeCompanion = state?.cultivation?.activeCompanion || null;
  const entries = [];

  const push = (spec) => {
    const comp = COMPANION_BY_NPC[spec.id] || null;
    const compUnlocked = comp ? unlockedCompanions.includes(comp.companionId) : false;
    const compActive = comp ? activeCompanion === comp.companionId : false;
    entries.push(
      Object.freeze({
        id: spec.id,
        name: spec.name,
        roleTag: spec.roleTag,
        sceneName: spec.sceneName,
        affinityTag: getAffinityTag(story, spec.affinityKey || spec.id),
        portraitKey: spec.portraitKey,
        knownLine: spec.knownLine,
        facts: Object.freeze(spec.facts.filter(Boolean)),
        companionId: comp ? comp.companionId : null,
        companionSkill: comp ? comp.companionSkill : '',
        companionTag: comp ? comp.companionTag : '',
        companionDesc: comp ? comp.companionDesc : '',
        companionUnlocked: compUnlocked,
        companionActive: compActive,
      }),
    );
  };

  if (isMet(story, 'master', story.lesson?.metMaster || Boolean(story.lesson?.chosenArtId))) {
    const facts = ['上门授业于城中庭院，传八门入门术法。'];
    if (story.lesson.farewellDone) facts.push('辞行时赠下引路玉简，嘱出城游历问途。');
    if (story.lesson.advTrialWon) facts.push('炼气二层进阶考校中嘉许你收发有度。');
    if (story.lesson.peakTrialWon) facts.push('炼气三层宗师考校获其印可，赐玄灵露。');
    push({
      id: 'master',
      name: '银发老师',
      roleTag: '授业师长',
      sceneName: '城中庭院',
      portraitKey: 'master',
      knownLine: '银发束冠，言简意赅，点到为止教导入门术法。',
      facts,
    });
  }

  if (isMet(story, 'steward', story.family?.greetedSteward || story.family?.visited)) {
    const facts = ['照看家宅正堂日常账目与田租旧事。'];
    if (story.family?.ledgerSettled) facts.push('已同你清妥家中账册并备好远行盘缠。');
    if (story.family?.dinnerDone) facts.push('为你摆下辞行家宴，嘱托过江莫念家门。');
    push({
      id: 'steward',
      name: '家中管家',
      roleTag: '家门长辈',
      sceneName: '家宅正堂',
      portraitKey: 'steward',
      knownLine: '鬓角微霜的老仆，行事周全，惦记少主远行冷暖。',
      facts,
    });
  }

  if (isMet(story, 'librarian', story.academy?.metLibrarian || sq.academyScroll?.accepted)) {
    const facts = ['掌管传法书院典籍，初见即赠《清心吐纳诀》。'];
    if (story.academy?.restoredCount > 0) {
      facts.push(`已助其合修 ${story.academy.restoredCount}/3 页散落传法残卷。`);
    }
    if (story.academy?.allHeartsUnlocked) facts.push('三卷合修圆满，传齐三门被动心法流派。');
    push({
      id: 'librarian',
      name: '传法执事',
      roleTag: '书院执事',
      sceneName: '传法书院',
      portraitKey: 'librarian',
      knownLine: '手持玉卷的儒雅执事，专司残卷校勘与心法传授。',
      facts,
    });
  }

  if (isMet(story, 'arenaMaster', story.academy?.metArenaMaster || story.academy?.gauntletCleared)) {
    const facts = ['主司传法书院三关连续演武，考验临阵续航。'];
    if (story.academy?.gauntletCleared) facts.push('亲手颁下演武金牌，允你自选阁中秘本。');
    if (story.academy?.masterGauntletCleared) facts.push('五关宗师演武连破五强，获其赞为全城武魁。');
    push({
      id: 'arenaMaster',
      name: '演武教头',
      roleTag: '演武教头',
      sceneName: '传法书院',
      portraitKey: 'arenaMaster',
      knownLine: '声如洪钟的武阁教头，最赏识临阵敢用踏影之人。',
      facts,
    });
  }

  if (
    isMet(
      story,
      'noodle',
      story.street?.steps?.some((s) => s.spot === 'noodle') || sq.noodleDebt?.accepted,
    )
  ) {
    const facts = ['在城南街口支起热面摊，往来船客脚夫常来歇脚。'];
    if (sq.noodleDebt?.accepted) facts.push('赊账本遭黑风劫修抢往青竹幽林。');
    if (sq.noodleDebt?.returned) facts.push('重得账本后热面管够，并来临江渡口相送。');
    push({
      id: 'noodle',
      name: '面摊摊主',
      roleTag: '长街摊主',
      sceneName: '城南长街',
      portraitKey: 'noodleVendor',
      knownLine: '红灯下热锅常沸，消息灵通，待人豪爽热心。',
      facts,
    });
  }

  if (
    isMet(
      story,
      'herbalist',
      story.street?.steps?.some((s) => s.spot === 'herb') || sq.herbTrail?.accepted,
    )
  ) {
    const facts = ['城南百草药铺掌柜，精于安神草包与驱寒汤方。'];
    if (sq.herbTrail?.accepted) facts.push('托你寻青露草、竹心露与寒潭石救治船家。');
    if (sq.herbTrail?.boatmanCured) facts.push('所配汤药治好老船家江寒，口碑传遍长街。');
    push({
      id: 'herbalist',
      name: '药铺掌柜',
      roleTag: '百草医者',
      sceneName: '城南长街',
      portraitKey: 'herbalist',
      knownLine: '守着百子药柜，认得老师玉简，通晓山坡妖兽习性。',
      facts,
    });
  }

  if (
    isMet(
      story,
      'pierScout',
      story.street?.steps?.some((s) => s.spot === 'pier-outpost') || story.street?.flags?.knowsMistDelay,
    )
  ) {
    const facts = ['在城南尽头核验船契，安排临江渡口过江舱位。'];
    if (story.street?.flags?.knowsMistDelay) facts.push('透露连日江雾滞航疑与东山雾潭水煞有关。');
    push({
      id: 'pierScout',
      name: '渡口管事',
      roleTag: '报号管事',
      sceneName: '城南长街',
      portraitKey: 'pierScout',
      knownLine: '行事干练的船棚管事，凭玉简船契或仙姿皆认账。',
      facts,
    });
  }

  if (isMet(story, 'storyteller', story.teaHouse?.metStoryteller || story.teaHouse?.debateWon)) {
    const facts = ['在临水茶楼每日摇扇说书，暗藏城郊异闻线索。'];
    if (story.teaHouse?.debateWon) facts.push('三轮论道佩服你的见地，赠下茶楼密信。');
    push({
      id: 'storyteller',
      name: '说书先生',
      roleTag: '茶楼名嘴',
      sceneName: '临水茶楼',
      portraitKey: 'storyteller',
      knownLine: '一把折扇道尽三日风波，喜以攻守化三势考较来客。',
      facts,
    });
  }

  if (isMet(story, 'rivalNpc', story.teaHouse?.metRival || story.cliffPavilion?.duelDone)) {
    const facts = ['白衣负剑的过路炼气士，性情孤傲却重承诺。'];
    if (story.teaHouse?.metRival) facts.push('在临水茶楼初遇，约你赴望江古亭以剑论道。');
    if (story.cliffPavilion?.duelWon) facts.push('古亭论剑切磋后惺惺相惜，允同舟过江。');
    push({
      id: 'rivalNpc',
      name: '陆沉舟',
      roleTag: '流云剑客',
      sceneName: story.cliffPavilion?.duelDone ? '望江古亭' : '临水茶楼',
      portraitKey: 'rivalNpc',
      knownLine: '流云剑势迅疾，临阵善起借力反击架势。',
      facts,
    });
  }

  if (isMet(story, 'alchemist', story.craft?.metAlchemist)) {
    const facts = ['百艺坊市丹师，指点控火落金区出上品成丹之诀。'];
    push({
      id: 'alchemist',
      name: '坊市丹师',
      roleTag: '炼丹行家',
      sceneName: '百艺坊市',
      portraitKey: 'alchemist',
      knownLine: '白日守着青铜丹炉售卖灵材，性喜指点后辈火候。',
      facts,
    });
  }

  if (isMet(story, 'talismanMaster', story.craft?.metTalisman)) {
    const facts = ['百艺坊市画符名家，擅制护身符与引雷符。'];
    push({
      id: 'talismanMaster',
      name: '符箓画师',
      roleTag: '朱砂符师',
      sceneName: '百艺坊市',
      affinityKey: 'talisman',
      portraitKey: 'talismanMaster',
      knownLine: '昼夜伏案勾画朱砂符纹，熟稔水引金雷破盾之理。',
      facts,
    });
  }

  if (isMet(story, 'blacksmith', story.craft?.metForge || story.craft?.forgeRefined)) {
    const facts = ['在百艺坊市东隅掌炉打铁，可替法衣佩饰淬灵精炼。'];
    if (story.craft?.forgeRefined) facts.push('传授玄墨云衫与青莲印的炼器备料心得。');
    push({
      id: 'blacksmith',
      name: '坊市铁匠',
      roleTag: '炼器匠人',
      sceneName: '百艺坊市',
      portraitKey: 'blacksmith',
      knownLine: '臂力惊人的炼器老师傅，重料更重火候。',
      facts,
    });
  }

  if (isMet(story, 'nightMerchant', story.craft?.metNightMerchant || sq.nightTalk?.met)) {
    const facts = ['昼伏夜出，唯子夜时分在百艺坊市石拱下开摊。'];
    if (sq.nightTalk?.appraised) facts.push('折服于你的鉴宝眼力，为你敞开珍藏暗匣。');
    push({
      id: 'nightMerchant',
      name: '深夜书商',
      roleTag: '子夜奇商',
      sceneName: '百艺坊市',
      portraitKey: 'nightMerchant',
      knownLine: '只做子夜生意的神秘旧书商，暗匣藏有稀世法袍典籍。',
      facts,
    });
  }

  if (isMet(story, 'gatherer', story.slope?.visited || story.slope?.gathererSaved)) {
    const facts = ['常年往来城外灵草坡采药，熟识渡口船家。'];
    if (story.slope?.gathererSaved) facts.push('承你解救青鳞妖狼之危，赠木牌并愿同道助战。');
    push({
      id: 'gatherer',
      name: '山坡采药人',
      roleTag: '采药山客',
      sceneName: '灵草坡',
      portraitKey: 'gatherer',
      knownLine: '背篓采草的实诚山民，恩怨分明，知晓青竹灵露去处。',
      facts,
    });
  }

  if (isMet(story, 'valleyHermit', story.valley?.metHermit || sq.valleyHerb?.accepted)) {
    const facts = ['隐居药王幽谷的医道老者，守护幽谷药鼎与丹方。'];
    if (story.valley?.toadStatus === 'cleared') facts.push('赞你化解东崖碧瘴毒蟾，令九叶赤莲重现。');
    if (story.valley?.heartSpringAwarded) facts.push('已传授《青木回春诀》与九转凝气丹秘方。');
    push({
      id: 'valleyHermit',
      name: '隐世药叟',
      roleTag: '幽谷药师',
      sceneName: '药王幽谷',
      portraitKey: 'valleyHermit',
      knownLine: '携药葫芦居于幽谷的医道老者，精研九转丹方。',
      facts,
    });
  }

  if (isMet(story, 'woodScout', story.bamboo?.scoutTalked || sq.bambooSword?.scoutSparred)) {
    const facts = ['常年巡守青竹幽林，熟知林中残碑昼夜异象。'];
    if (sq.bambooSword?.scoutSparred) facts.push('曾与你林间拆招，助你参悟剑痕古碑新术。');
    push({
      id: 'woodScout',
      name: '巡林散修',
      roleTag: '竹林散修',
      sceneName: '青竹幽林',
      portraitKey: 'woodScout',
      knownLine: '独行竹海的警觉散修，照看林道并防备劫修作乱。',
      facts,
    });
  }

  if (isMet(story, 'shrineGuard', story.shrine?.guardTalked || story.shrine?.waterCharmObtained)) {
    const facts = ['独守荒郊旧祠多年，看护三座石灯镇水古阵。'];
    if (story.shrine?.waterCharmObtained) facts.push('感念你复阵平傀，赠镇水玉符并愿同道护阵。');
    push({
      id: 'shrineGuard',
      name: '守祠老卒',
      roleTag: '旧祠守阵',
      sceneName: '荒郊旧祠',
      portraitKey: 'shrineGuard',
      knownLine: '脊背微驼却目光如炬的老卒，恪守水阵规矩。',
      facts,
    });
  }

  if (isMet(story, 'zitherCultivator', story.moonBridge?.metZither || story.moonBridge?.zitherSolved)) {
    const facts = ['暮夜在断桥古渡抚琴待知音的高士。'];
    if (story.moonBridge?.zitherSolved) facts.push('赞你五音四拍合鸣通透，赠下减冷「星辉佩」。');
    if (story.moonBridge?.assassinDefeated) facts.push('共历子夜断桥破影，赞你身法凛然。');
    push({
      id: 'zitherCultivator',
      name: '断桥琴修',
      roleTag: '抚琴高士',
      sceneName: '断桥古渡',
      portraitKey: 'zitherCultivator',
      knownLine: '暮夜在断桥抚琴待知音的高士，琴音可破迷瘴。',
      facts,
    });
  }

  if (isMet(story, 'boatman', story.pier?.visited || story.pier?.boarded)) {
    const facts = ['驾红帆渡舟往来大江两岸的老船家。'];
    if (story.pier?.boatmanHealed) facts.push('服你送来的驱寒汤药寒症大好，赠免资船契与秘籍。');
    if (story.pier?.boarded) facts.push('已为你留妥船位，静候扬帆过江。');
    push({
      id: 'boatman',
      name: '渡口船家',
      roleTag: '红帆船主',
      sceneName: '临江渡口',
      portraitKey: 'boatman',
      knownLine: '熟悉江潮雾候的老船夫，重情守信，认简也认人情。',
      facts,
    });
  }

  return deepFreeze(entries);
}
