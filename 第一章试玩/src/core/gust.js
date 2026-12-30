// Field actions use the same hero, satchel, journal and save slots as the lesson.
import { addItem, countItem, removeItemByDef } from './inventory.js';
import { addRecord } from './journal.js';
import { deepFreeze } from './rules.js';

export const PAST = Object.freeze({
  letter: ['私拆家书', '重封家书', '封蜡已裂。信里说，家中打点过渡口。', '印泥压平，封口又合上了。'],
  bowl: ['替兄挨责', '喝下冷药', '那回替兄长挨了责，抬手时肩头还酸。', '一口微苦，切磋时可挡下头一招。'],
  sword: [
    '夜偷观剑',
    '循痕出剑',
    '昨夜隔窗看剑，回来在桩上试了三回。',
    '剑痕合在一处。切磋起手快了半拍。',
  ],
});
// Foot position, approach path, interaction rectangle and effect origin share the same landmarks.
const trainingPost = deepFreeze({
  x: 412,
  y: 361,
  stand: [342, 420],
  badge: [412, 230],
  hit: [388, 260, 439, 367],
  target: [412, 313],
});
const writingDesk = deepFreeze({
  x: 150,
  y: 352,
  stand: [206, 403],
  badge: [148, 246],
  hit: [97, 263, 200, 310],
  target: [151, 303],
});
export const homeSite = (past) => (past === 'sword' ? trainingPost : writingDesk);
export const CART = Object.freeze({ park: 540, restY: 311, pushY: 358, stove: 426, handle: 54 });
export const SIDE_STEPS = Object.freeze({ x: 1008, y: 554 });
export function newGust() {
  return { noodle: 'open', herb: 'open', gate: 'open', fire: 0, bags: 0, bells: 0 };
}
export function recordPast(journal, past) {
  const [title, , line] = PAST[past];
  return addRecord(journal, {
    id: 'home-memory',
    title,
    tag: '旧事',
    location: '江城家中',
    outcome: line,
    summary: line,
  });
}

export function fieldAction(state, action) {
  const { hero, story, loadout } = state;
  const fail = (error) => ({ error });
  if (!hero || state.screen !== 'play' || state.openPanel || state.activeDialog || state.combat?.active)
    return fail('眼下腾不出手。');
  const { place, method, part } = action;
  const at = (x, y, d) => Math.hypot(hero.x - x, hero.y - y) <= d;
  const next = { ...story };
  let effect = '',
    title = '',
    outcome = '',
    tag = '',
    inventory = state.inventory,
    nextHero = hero;
  if (place === 'home') {
    const past = PAST[story.pastEvent];
    if (
      !Object.hasOwn(PAST, story.pastEvent) ||
      story.lesson?.farewellDone ||
      story.pastUsed ||
      story.scene !== 'courtyard' ||
      !at(homeSite(story.pastEvent).x, homeSite(story.pastEvent).y, 116)
    )
      return fail('走近院中旧物。');
    next.pastUsed = true;
    [, title, , outcome] = past;
    tag = '旧事';
    effect = outcome;
  } else {
    if (story.scene !== 'south-street' || !story.lesson.learnedArtId || !story.lesson.farewellDone)
      return fail('先去庭院拜别老师。');
    const g = { ...newGust(), ...story.gust };
    next.gust = g;
    const token = () => countItem(inventory, 'token', 'bag') > 0;
    const setBit = (key) => {
      if (!Number.isInteger(part) || part < 0 || part > 2 || g[key] & (1 << part)) return false;
      g[key] |= 1 << part;
      return true;
    };
    if (place === 'noodle' && ['open', 'burnt'].includes(g.noodle)) {
      if (!at(437, 346, 225)) return fail('靠近面摊再试。');
      title = '风里的面摊';
      if (method === 'miss') {
        g.noodle = 'burnt';
        tag = '焦痕';
        effect = outcome = '棚角烧焦了。还能推车泼水。';
      } else if (method === 'pay' && g.noodle === 'burnt') {
        const removed = removeItemByDef(inventory, 'stone', 1, 'bag');
        if (!removed.ok) return fail('行囊里还差一枚灵石。');
        inventory = removed.inventory;
        g.noodle = 'paid';
        tag = '赔付';
        effect = outcome = '摊主拿了灵石，换下烧焦的棚布。';
      } else if (method === 'cast' || method === 'cart') {
        if (method === 'cast') {
          if (!setBit('fire')) return fail('这里的火星已经灭了。');
          if (g.fire !== 7) return { patch: { story: deepFreeze(next) } };
        } else if (!at(CART.stove + CART.handle, CART.pushY, 65)) return fail('水桶车还差几步。');
        g.noodle = 'saved';
        g.noodleMethod = method;
        nextHero = Object.freeze({
          ...hero,
          qi: loadout.maxQi,
          hp: Math.min(loadout.maxHp, hero.hp + 20),
        });
        tag = method === 'cast' ? '断火引' : '推车泼水';
        outcome =
          method === 'cast'
            ? '三道火引尽断，摊主端来一碗热面。'
            : '将水车推到炉旁，泼灭火星，吃了碗热面。';
        effect = '「趁热吃。」一碗面下肚，灵气回满。';
      } else return fail('火势还没稳住。');
    } else if (place === 'herb' && ['open', 'spilled'].includes(g.herb)) {
      if (!at(1086, 337, 219)) return fail('靠近药铺再试。');
      title = '晒架下的药';
      if (method === 'miss' && g.herb === 'open') {
        g.herb = 'spilled';
        tag = '落地';
        effect = outcome = '瓷罐摔破了，药包散在街上。';
      } else if (method === 'token' && token()) {
        g.herb = 'token';
        tag = '记账';
        effect = outcome = '掌柜认得家中玉简，记下瓷罐钱。';
      } else if (
        (method === 'cast' && g.herb === 'open') ||
        (method === 'gather' && g.herb === 'spilled')
      ) {
        if (method === 'gather') {
          const pt = Number.isInteger(part) ? PACKETS[part] : null;
          if (!pt || !at(...pt, 55) || !setBit('bags')) return fail('走到药包旁。');
          if (g.bags !== 7) return { patch: { story: deepFreeze(next) } };
        }
        const gift = addItem(inventory, 'elixir', 1, 'bag', '百草药铺还礼');
        if (!gift.ok) return fail('请先腾出放丹药的空位。');
        inventory = gift.inventory;
        g.herb = 'saved';
        g.herbMethod = method;
        tag = method === 'gather' ? '拾药' : '稳架';
        outcome =
          method === 'gather'
            ? '捡齐三包药，掌柜把回气丹塞进我手里。'
            : '趁药架回正时定住支脚，收下回气丹。';
        effect = '「路上备着。」掌柜递来一颗回气丹。';
      } else return fail(method === 'token' ? '先把玉简带在身上。' : '走近药包，逐个拾起。');
    } else if (place === 'gate' && g.gate === 'open') {
      if (method === 'alley' ? !at(SIDE_STEPS.x, SIDE_STEPS.y, 57) : !at(626, 465, 145))
        return fail('再往南走几步。');
      title = '门下铜铃';
      if (method === 'skill') {
        if (part !== g.bells) return fail('等下一只铜铃亮起。');
        g.bells += 1;
        if (g.bells < 3) return { patch: { story: deepFreeze(next) } };
        tag = '三响';
        effect = outcome = '三铃齐响，拦索撤下。甲板遇袭可抢先。';
      } else if (method === 'token' && token()) {
        tag = '亮简';
        const promised = story.pastUsed && story.pastEvent === 'letter';
        if (promised) {
          next.street = { ...story.street, flags: { ...story.street.flags, hasCabinPromise: true } };
          g.letterPass = true;
        }
        effect = outcome = promised
          ? '「信收到了，船舱也给你留好了。」'
          : '「原来有人照应。」哨长放下拦索。';
      } else if (method === 'alley') {
        tag = '绕巷';
        effect = outcome = '沿东侧石阶绕过拦索，自己去找船家。';
      } else return fail('请把引路玉简带在身上。');
      g.gate = method;
    } else return fail('这件事已经办完了。');
  }
  const journal = addRecord(state.journal, {
    id: 'field-' + place,
    title,
    tag,
    location: place === 'home' ? '城中庭院' : '城南长街',
    outcome,
    summary: outcome,
  });
  return { patch: { story: deepFreeze(next), inventory, hero: nextHero, journal }, effect };
}
export const PACKETS = [
  [945, 407],
  [1082, 406],
  [1148, 366],
];
