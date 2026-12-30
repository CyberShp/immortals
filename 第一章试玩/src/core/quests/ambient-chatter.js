// Living Town Ambient Chatter (活态城镇闲谈) for 16-scene world.
// Pure ES module, zero DOM, zero Three.js.
// HARD RULES: every line <= 14 chars, schedule-accurate, zero spoilers, zero forbidden words!

import { isNpcActiveAt } from '../clock.js';
import { deepFreeze } from '../rules.js';
import { NPC_SCHEDULES } from './world-graph.js';

const CHATTER_BY_SCENE = deepFreeze({
  courtyard: {
    morning: [
      { hotspotId: 'master', line: '晨露未散，正宜运功。' },
    ],
    noon: [
      { hotspotId: 'master', line: '招不在繁，贵在收发有度。' },
    ],
    dusk: [
      { hotspotId: 'master', line: '暮风起时，心气切莫浮躁。' },
    ],
    night: [
      { hotspotId: 'master', line: '夜静宜吐纳，莫负好光阴。' },
    ],
  },
  'family-hall': {
    morning: [
      { hotspotId: 'steward', line: '账册理妥了，早饭还热着。' },
    ],
    noon: [
      { hotspotId: 'steward', line: '出城盘缠可莫漏带了。' },
    ],
    dusk: [
      { hotspotId: 'steward', line: '晚膳将备，少主记得回堂。' },
    ],
    night: [
      { hotspotId: 'steward', line: '夜凉风重，添件法衣再出。' },
    ],
  },
  'academy-hall': {
    morning: [
      { hotspotId: 'librarian', line: '晨读心法，字字入神台。' },
      { hotspotId: 'arena-master', line: '早起活动筋骨，来闯三关！' },
    ],
    noon: [
      { hotspotId: 'librarian', line: '残卷若寻得，随时送来合修。' },
      { hotspotId: 'arena-master', line: '踏影闪得好，灵气自不断！' },
    ],
    dusk: [
      { hotspotId: 'librarian', line: '三诀各有妙用，依战而换。' },
      { hotspotId: 'arena-master', line: '石傀岩盾厚，金雷最克它！' },
    ],
    night: [
      { hotspotId: 'librarian', line: '青灯校残卷，犹觉墨香清。' },
      { hotspotId: 'arena-master', line: '演武台彻夜点灯，随时奉陪！' },
    ],
  },
  'south-street': {
    morning: [
      { hotspotId: 'noodle', line: '刚出锅的热面，鲜汤管够！' },
      { hotspotId: 'herb', line: '新晒的青露草，清香安神。' },
      { hotspotId: 'pier-outpost', line: '今晨江雾未散，船讯贴齐啦。' },
    ],
    noon: [
      { hotspotId: 'noodle', line: '客官歇歇脚，来碗热汤面？' },
      { hotspotId: 'herb', line: '城外灵草坡近来风紧哪。' },
      { hotspotId: 'pier-outpost', line: '凭玉简船契，早报早留舱！' },
    ],
    dusk: [
      { hotspotId: 'noodle', line: '收摊前最后一锅，香得很！' },
      { hotspotId: 'herb', line: '日落将闭铺，抓药趁早来。' },
      { hotspotId: 'pier-outpost', line: '红帆靠岸，渡口候客。' },
    ],
    night: [
      { hotspotId: 'noodle', line: '夜风凉，热面配姜最暖胃。' },
      { hotspotId: 'pier-outpost', line: '夜里江潮急，渡口亮着灯。' },
    ],
  },
  'tea-house': {
    morning: [
      { hotspotId: 'storyteller', line: '清茶刚沏好，今日说新段！' },
      { hotspotId: 'rival-guest', line: '城东古亭风高，最宜试剑。' },
    ],
    noon: [
      { hotspotId: 'storyteller', line: '攻守化三势，客官可敢一辩？' },
      { hotspotId: 'rival-guest', line: '好茶配剑意，甚合我心。' },
    ],
    dusk: [
      { hotspotId: 'storyteller', line: '听说断桥暮时常闻古琴声。' },
      { hotspotId: 'rival-guest', line: '日落江色美，望江亭一叙。' },
    ],
    night: [
      { hotspotId: 'storyteller', line: '茶楼夜话深，暗巷奇珍出。' },
      { hotspotId: 'rival-guest', line: '夜雨未至，剑锋不可生锈。' },
    ],
  },
  'craft-lane': {
    morning: [
      { hotspotId: 'alchemist', line: '文火慢温炉，金区出上品！' },
      { hotspotId: 'talisman-master', line: '晨磨朱砂匀，画符最灵验。' },
      { hotspotId: 'forge-stall', line: '赤焰砂淬衣，灵气省几分！' },
    ],
    noon: [
      { hotspotId: 'alchemist', line: '丹火正旺，灵草带够了么？' },
      { hotspotId: 'talisman-master', line: '出门备雷符，破盾不求人。' },
      { hotspotId: 'forge-stall', line: '千锤百炼，法器方能趁手！' },
    ],
    dusk: [
      { hotspotId: 'alchemist', line: '收炉前再炼一炉培元丹。' },
      { hotspotId: 'talisman-master', line: '黄昏赶几张护身符备用。' },
      { hotspotId: 'forge-stall', line: '趁天未黑，淬件好衣裳？' },
    ],
    night: [
      { hotspotId: 'talisman-master', line: '夜静心澄，正宜绘镇煞符。' },
      { hotspotId: 'night-merchant', line: '子夜开暗匣，识货的请进。' },
    ],
  },
  'medicinal-valley': {
    morning: [
      { hotspotId: 'valley-hermit', line: '山谷晨雾重，赤莲将绽露。' },
    ],
    noon: [
      { hotspotId: 'valley-hermit', line: '毒蟾畏火金，莫踩地瘴潭。' },
    ],
    dusk: [
      { hotspotId: 'valley-hermit', line: '药鼎飘清气，暮色最养灵。' },
    ],
    night: [
      { hotspotId: 'valley-hermit', line: '萤火映药池，青木最回春。' },
    ],
  },
  'moon-bridge': {
    dusk: [
      { hotspotId: 'zither-cultivator', line: '暮水映古桥，知音听五音。' },
    ],
    night: [
      { hotspotId: 'zither-cultivator', line: '月明风清，留心桥畔暗影。' },
    ],
  },
  'river-pier': {
    morning: [
      { hotspotId: 'boatman', line: '早潮平稳，红帆已整装。' },
    ],
    noon: [
      { hotspotId: 'boatman', line: '江雾若散，顺风半日可渡。' },
    ],
    dusk: [
      { hotspotId: 'boatman', line: '渔火渐起，候客上红帆！' },
    ],
    night: [
      { hotspotId: 'boatman', line: '夜潮拍木桩，断桥隐琴声。' },
    ],
  },
});

export function getAmbientChatter(sceneId, clock) {
  const slot = clock?.slot || 'morning';
  const scenePool = CHATTER_BY_SCENE[sceneId];
  if (!scenePool) return Object.freeze([]);
  const raw = scenePool[slot] || [];
  const valid = [];
  for (const item of raw) {
    const sched = NPC_SCHEDULES[item.hotspotId];
    if (sched && !isNpcActiveAt(sched.slots, { slot })) continue;
    valid.push(Object.freeze({ hotspotId: item.hotspotId, line: item.line }));
  }
  return Object.freeze(valid);
}
