// Inventory catalog (v1 + Wave 2 + Wave 3 + Wave 4 items), UID/stack/split/atomic transfer,
// equipment slots with Forge Tempering (+1/+2) & Passive Heart-Method fusion.
// Zero DOM, zero external dependencies.

import { getHeartMethodById, getRealmInfo } from './cultivation.js';
import { cloneValue, deepFreeze } from './rules.js';

export const BASE_STATS = Object.freeze({
  maxHp: 80,
  maxQi: 100,
  speed: 184,
  ward: false,
  discount: 0,
  robe: 'bamboo',
  heart: null,
});

const ART_BOOK_SPECS = Object.freeze([
  ['sword', '飞剑术', '御剑直取，出手轻快。'],
  ['spear', '御枪术', '枪出如虹，远袭迅疾。'],
  ['saber', '御刀诀', '弧刃横扫，势大力沉。'],
  ['metal', '凝金指', '金芒一线，疾速破敌。'],
  ['wood', '缠木诀', '藤缠敌手，延缓还击。'],
  ['water', '柔水诀', '水波连发，耗气较少。'],
  ['fire', '赤火诀', '火球缓行，触敌爆裂。'],
  ['earth', '厚土诀', '地刺攻敌，短盾挡击。'],
]);

const RAW_ITEM_DEFS = {
  // v1 core items
  bamboo: {
    def: 'bamboo',
    name: '青竹常服',
    category: '法衣',
    tag: '常穿法衣',
    stack: 1,
    equip: 'robe',
    hpBonus: 0,
    speedPct: 0,
    damageReduction: 0,
    enablesFlight: false,
    robeStyle: 'bamboo',
    note: '家中常穿青竹衫，气血上限八十。',
  },
  snowrobe: {
    def: 'snowrobe',
    name: '素雪道袍',
    category: '法衣',
    tag: '御风法衣',
    stack: 1,
    equip: 'robe',
    hpBonus: 20,
    speedPct: 15,
    damageReduction: 0,
    enablesFlight: true,
    robeStyle: 'snowrobe',
    note: '气血上限加二十，移速增一成半。',
  },
  charm: {
    def: 'charm',
    name: '护心佩',
    category: '佩饰',
    tag: '首击护盾',
    stack: 1,
    equip: 'heart',
    ward: true,
    note: '每场战斗挡下第一击，卸下失效。',
  },
  snow: {
    def: 'snow',
    name: '听雪佩',
    category: '佩饰',
    tag: '省气四点',
    stack: 1,
    equip: 'heart',
    discount: 4,
    note: '佩戴后每次施术少耗四点灵气。',
  },
  stone: {
    def: 'stone',
    name: '灵石',
    category: '材料',
    tag: '汲气交易',
    stack: 99,
    restoreQi: 18,
    restoreHp: 0,
    spentDef: 'shell',
    note: '汲取回十八气留石壳，亦可交易。',
  },
  shell: {
    def: 'shell',
    name: '空石壳',
    category: '材料',
    tag: '灵气已尽',
    stack: 99,
    note: '灵气已尽的石壳，不可交易汲取。',
  },
  elixir: {
    def: 'elixir',
    name: '回气丹',
    category: '丹药',
    tag: '回气回血',
    stack: 20,
    restoreQi: 30,
    restoreHp: 15,
    note: '服下回三十灵气，兼复十五气血。',
  },
  token: {
    def: 'token',
    name: '引路玉简',
    category: '信物',
    tag: '师赠信物',
    stack: 1,
    note: '老师临别所赠，出城问路凭此简。',
  },
  herb: {
    def: 'herb',
    name: '青露灵草',
    category: '材料',
    tag: '山坡灵草',
    stack: 20,
    note: '灵草坡所采青露草，清香凝神。',
  },
  remedy: {
    def: 'remedy',
    name: '安神草包',
    category: '丹药',
    tag: '安抚灵兽',
    stack: 5,
    note: '百草药铺所配草包，可安抚妖狼。',
  },
  pier_pass: {
    def: 'pier_pass',
    name: '渡口船契',
    category: '信物',
    tag: '免资登舟',
    stack: 1,
    note: '渡口船家所立船契，过江免付灵石。',
  },
  gatherer_gift: {
    def: 'gatherer_gift',
    name: '采药人谢礼',
    category: '信物',
    tag: '药客信物',
    stack: 1,
    note: '山坡药客赠与木牌，渡口可作保。',
  },

  // Wave 2: 12 items
  bamboo_dew: {
    def: 'bamboo_dew',
    name: '竹心露',
    category: '材料',
    tag: '清润灵露',
    stack: 20,
    note: '青竹幽林晨露凝成，炼丹上品辅料。',
  },
  flame_sand: {
    def: 'flame_sand',
    name: '赤焰砂',
    category: '材料',
    tag: '火炼灵砂',
    stack: 20,
    note: '坊市矿摊赤热灵砂，炼器画符皆宜。',
  },
  cold_stone: {
    def: 'cold_stone',
    name: '寒潭石',
    category: '材料',
    tag: '寒气灵石',
    stack: 20,
    note: '雾潭边拾得寒石，可炼法袍与清散。',
  },
  talisman_paper: {
    def: 'talisman_paper',
    name: '残符纸',
    category: '材料',
    tag: '画符底纸',
    stack: 30,
    note: '浸过灵墨的黄纸，可用于绘制灵符。',
  },
  peiyuan_pill: {
    def: 'peiyuan_pill',
    name: '培元丹',
    category: '丹药',
    tag: '精进灵元',
    stack: 20,
    restoreXp: 35,
    restoreHp: 20,
    note: '服下增三十五灵元，兼复二十气血。',
  },
  qingxin_powder: {
    def: 'qingxin_powder',
    name: '清心散',
    category: '丹药',
    tag: '助益破境',
    stack: 10,
    calmBonus: true,
    restoreQi: 20,
    note: '静气凝神，下次破境判定区更宽。',
  },
  ward_talisman: {
    def: 'ward_talisman',
    name: '护身符',
    category: '符箓',
    tag: '战时护盾',
    stack: 20,
    talisman: true,
    note: '战斗按4催动，即刻凝出护身灵盾。',
  },
  thunder_talisman: {
    def: 'thunder_talisman',
    name: '引雷符',
    category: '符箓',
    tag: '破盾雷击',
    stack: 20,
    talisman: true,
    note: '战斗按4催动，落雷破盾兼触发连携。',
  },
  dark_robe: {
    def: 'dark_robe',
    name: '玄墨云衫',
    category: '法衣',
    tag: '坚韧法衣',
    stack: 1,
    equip: 'robe',
    hpBonus: 35,
    speedPct: 10,
    damageReduction: 0.15,
    enablesFlight: false,
    robeStyle: 'dark',
    note: '气血加三十五，移速增一成，减伤。',
  },
  cloud_robe: {
    def: 'cloud_robe',
    name: '流云法袍',
    category: '法衣',
    tag: '御风仙袍',
    stack: 1,
    equip: 'robe',
    hpBonus: 45,
    speedPct: 20,
    damageReduction: 0,
    enablesFlight: true,
    robeStyle: 'cloud',
    note: '气血加四十五，移速增二成可御风。',
  },
  lotus_seal: {
    def: 'lotus_seal',
    name: '青莲印',
    category: '佩饰',
    tag: '省气破盾',
    stack: 1,
    equip: 'heart',
    discount: 3,
    shieldBreakBonus: 0.5,
    note: '施术省三气，破除敌方护盾增五成。',
  },
  water_charm: {
    def: 'water_charm',
    name: '镇水玉符',
    category: '信物',
    tag: '破潭水盾',
    stack: 1,
    note: '旧祠古符，雾潭首战可直碎妖将盾。',
  },

  // Wave 3: 2 items
  xuanling_dew: {
    def: 'xuanling_dew',
    name: '玄灵露',
    category: '丹药',
    tag: '大增灵元',
    stack: 20,
    restoreXp: 60,
    restoreHp: 25,
    note: '服下增六十灵元，兼复二十五气血。',
  },
  tea_letter: {
    def: 'tea_letter',
    name: '茶楼密信',
    category: '信物',
    tag: '古亭线索',
    stack: 1,
    note: '茶楼论道所得密信，指明望江古亭。',
  },

  // Wave 4: 3 items
  taixu_jade: {
    def: 'taixu_jade',
    name: '太虚灵玉',
    category: '信物',
    tag: '秘窟至宝',
    stack: 1,
    note: '灵脉秘窟所藏古玉，携之启问道终幕。',
  },
  gauntlet_medal: {
    def: 'gauntlet_medal',
    name: '演武金牌',
    category: '信物',
    tag: '演武魁首',
    stack: 1,
    note: '连破传法书院三关演武所颁魁首金牌。',
  },
  scroll_frag: {
    def: 'scroll_frag',
    name: '传法残卷',
    category: '材料',
    tag: '心法残页',
    stack: 10,
    note: '散落各处的古法残页，集三卷可合修。',
  },

  // Wave 5: 3 items
  red_lotus: {
    def: 'red_lotus',
    name: '九叶赤莲',
    category: '材料',
    tag: '秘谷灵药',
    stack: 10,
    note: '药王幽谷珍稀灵莲，可炼九转凝气丹。',
  },
  jiuzhuan_pill: {
    def: 'jiuzhuan_pill',
    name: '九转凝气丹',
    category: '丹药',
    tag: '固本奇丹',
    stack: 5,
    restoreXp: 100,
    permanentHpBonus: 15,
    permanentQiBonus: 15,
    note: '永久增十五血气上限，并增百点灵元。',
  },
  star_pendant: {
    def: 'star_pendant',
    name: '星辉佩',
    category: '佩饰',
    tag: '踏影省气',
    stack: 1,
    equip: 'heart',
    discount: 3,
    dashCdrPct: 15,
    note: '施术省三气，踏影步冷却缩减一成半。',
  },
};

for (const [artId, name, desc] of ART_BOOK_SPECS) {
  const def = 'text.' + artId;
  RAW_ITEM_DEFS[def] = {
    def,
    name,
    category: '典籍',
    tag: '入门典籍',
    stack: 1,
    teaches: artId,
    note: desc,
  };
}

export const ITEM_DEFS = deepFreeze(RAW_ITEM_DEFS);

const VALID_PLACES = new Set(['bag', 'worn', 'case']);
const UID_RE = /^i([1-9]\d*)$/;

function isPositiveInt(n) {
  return Number.isSafeInteger(n) && n > 0;
}

export function getItemDef(def) {
  return typeof def === 'string' && Object.hasOwn(ITEM_DEFS, def) ? ITEM_DEFS[def] : null;
}

export function matchesBagFilter(def, filter = 'all') {
  const meta = getItemDef(def);
  if (!meta) return false;
  if (filter === 'all') return true;
  if (filter === 'book') return meta.category === '典籍';
  if (filter === 'pill') return meta.category === '丹药' || meta.category === '符箓';
  if (filter === 'material') {
    return (
      meta.category === '材料' ||
      meta.category === '信物' ||
      meta.category === '法衣' ||
      meta.category === '佩饰'
    );
  }
  return true;
}

export function createInitialInventory() {
  return deepFreeze({
    nextUid: 6,
    items: [
      { uid: 'i1', def: 'bamboo', qty: 1, place: 'worn', source: '平日穿着', locked: false },
      { uid: 'i2', def: 'stone', qty: 5, place: 'bag', source: '家中所赠', locked: false },
      { uid: 'i3', def: 'charm', qty: 1, place: 'bag', source: '家中所赠', locked: false },
      { uid: 'i4', def: 'snowrobe', qty: 1, place: 'case', source: '家中所藏', locked: false },
      { uid: 'i5', def: 'snow', qty: 1, place: 'case', source: '家中所藏', locked: false },
    ],
  });
}

export function validateInventory(inventory) {
  if (!inventory || typeof inventory !== 'object' || Array.isArray(inventory)) return false;
  if (!isPositiveInt(inventory.nextUid) || !Array.isArray(inventory.items)) return false;

  const seenUids = new Set();
  const wornSlots = new Set();

  for (const row of inventory.items) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
    if (typeof row.uid !== 'string') return false;
    const match = UID_RE.exec(row.uid);
    if (!match) return false;
    const num = Number(match[1]);
    if (!isPositiveInt(num) || num >= inventory.nextUid) return false;
    if (seenUids.has(row.uid)) return false;
    seenUids.add(row.uid);

    const def = getItemDef(row.def);
    if (!def) return false;
    if (!isPositiveInt(row.qty) || row.qty > def.stack) return false;
    if (!VALID_PLACES.has(row.place)) return false;
    if (typeof row.source !== 'string' || !row.source.trim()) return false;
    if (typeof row.locked !== 'boolean') return false;
    if (row.read !== undefined && typeof row.read !== 'boolean') return false;
    if (
      row.temperLevel !== undefined &&
      (!Number.isInteger(row.temperLevel) || row.temperLevel < 0 || row.temperLevel > 2)
    ) {
      return false;
    }

    if (row.place === 'worn') {
      if (!def.equip || row.qty !== 1) return false;
      if (wornSlots.has(def.equip)) return false;
      wornSlots.add(def.equip);
    }
  }

  return wornSlots.has('robe');
}

export function computeLoadout(inventory, cultivation = null) {
  const stats = {
    ...BASE_STATS,
    damageReduction: 0,
    dmgMult: 1.0,
    qiRateBonus: 0,
    qiRateMult: 1.0,
    perfectDodgeQiBonus: 0,
    comboMultBonus: 0,
    shieldDurationBonus: 0,
    shieldBreakBonus: 0,
    dashCdrPct: 0,
    hpRegenPerSec: 0,
    pillBonusMult: 1.0,
    enablesFlight: false,
    robeStyle: 'bamboo',
    robeUid: null,
    heartUid: null,
    robeTemper: 0,
    heartTemper: 0,
    heartMethod: null,
    activeCompanion: null,
  };

  let extraHpFromHeart = 0;
  let extraDmgFromHeart = 0;

  const items = Array.isArray(inventory?.items) ? inventory.items : [];
  for (const row of items) {
    if (row.place !== 'worn') continue;
    const def = getItemDef(row.def);
    if (!def?.equip) continue;
    const temper = Number.isInteger(row.temperLevel) ? row.temperLevel : 0;

    if (def.equip === 'robe') {
      const temperHp = temper >= 2 ? 32 : temper === 1 ? 15 : 0;
      const temperSpeedPct = temper >= 2 ? 10 : temper === 1 ? 5 : 0;
      stats.robe = row.def;
      stats.robeUid = row.uid;
      stats.robeTemper = temper;
      stats.maxHp = BASE_STATS.maxHp + (def.hpBonus || 0) + temperHp;
      stats.speed = BASE_STATS.speed * (1 + ((def.speedPct || 0) + temperSpeedPct) / 100);
      stats.damageReduction = def.damageReduction || 0;
      stats.enablesFlight = Boolean(def.enablesFlight);
      stats.robeStyle = def.robeStyle || row.def;
    } else if (def.equip === 'heart') {
      stats.heart = row.def;
      stats.heartUid = row.uid;
      stats.heartTemper = temper;
      stats.ward = Boolean(def.ward);
      stats.discount = (def.discount || 0) + temper;
      stats.shieldBreakBonus = def.shieldBreakBonus || 0;
      stats.dashCdrPct = def.dashCdrPct || 0;
      if (row.def === 'charm') {
        extraHpFromHeart = temper >= 2 ? 24 : temper === 1 ? 12 : 0;
      }
      if (temper >= 2) {
        extraDmgFromHeart = 0.06;
      }
    }
  }

  stats.maxHp += extraHpFromHeart;

  if (cultivation && Number.isInteger(cultivation.realm)) {
    const realmInfo = getRealmInfo(cultivation.realm);
    stats.maxHp += realmInfo.hpBonus + (cultivation.permanentHpBonus || 0);
    stats.maxQi += realmInfo.qiBonus + (cultivation.permanentQiBonus || 0);
    stats.dmgMult = Number((realmInfo.dmgMult + extraDmgFromHeart).toFixed(4));
    stats.qiRateBonus = realmInfo.qiRateBonus;
    stats.activeCompanion = cultivation.activeCompanion || null;
  } else if (extraDmgFromHeart > 0) {
    stats.dmgMult = Number((1.0 + extraDmgFromHeart).toFixed(4));
  }

  // Fuse Passive Heart-Method (心法) build bonuses
  const hm = cultivation?.equippedHeartMethod
    ? getHeartMethodById(cultivation.equippedHeartMethod)
    : null;
  if (hm) {
    stats.heartMethod = hm.id;
    stats.qiRateMult = hm.qiRateMult;
    stats.perfectDodgeQiBonus = hm.perfectDodgeQiBonus;
    stats.comboMultBonus = hm.comboMultBonus;
    stats.shieldDurationBonus = hm.shieldDurationBonus;
    stats.hpRegenPerSec = hm.hpRegenPerSec || 0;
    stats.pillBonusMult = hm.pillBonusMult || 1.0;
    stats.maxHp += hm.hpBonus;
    stats.damageReduction = Number(Math.min(0.45, stats.damageReduction + hm.damageReduction).toFixed(4));
    stats.dmgMult = Number((stats.dmgMult + hm.dmgMultBonus).toFixed(4));
  }

  return Object.freeze(stats);
}

export function countItem(inventory, def, place = 'bag') {
  const items = Array.isArray(inventory?.items) ? inventory.items : [];
  let total = 0;
  for (const row of items) {
    if (row.def !== def) continue;
    if (place !== null && place !== 'all' && row.place !== place) continue;
    total += row.qty;
  }
  return total;
}

export function countUsableItem(inventory, def, place = 'bag') {
  const items = Array.isArray(inventory?.items) ? inventory.items : [];
  let total = 0;
  for (const row of items) {
    if (row.def !== def || row.locked) continue;
    if (place !== null && place !== 'all' && row.place !== place) continue;
    total += row.qty;
  }
  return total;
}

function insertIntoDraft(draft, defId, qty, place, source, locked = false, preferredUid = null) {
  const def = getItemDef(defId);
  let remaining = qty;
  let primaryUid = null;

  if (def.stack > 1) {
    for (const row of draft.items) {
      if (row.def === defId && row.place === place && row.locked === locked && row.qty < def.stack) {
        const take = Math.min(remaining, def.stack - row.qty);
        row.qty += take;
        remaining -= take;
        if (!primaryUid) primaryUid = row.uid;
        if (remaining === 0) return primaryUid;
      }
    }
  }

  let uidToUse = preferredUid;
  while (remaining > 0) {
    const chunk = Math.min(remaining, def.stack);
    const uid = uidToUse || 'i' + draft.nextUid++;
    uidToUse = null;
    if (!primaryUid) primaryUid = uid;
    draft.items.push({
      uid,
      def: defId,
      qty: chunk,
      place,
      source,
      locked,
    });
    remaining -= chunk;
  }

  return primaryUid;
}

export function addItem(inventory, def, qty = 1, place = 'bag', source = '随身所得') {
  const fail = (error) => ({ ok: false, inventory, uid: null, error });
  if (!validateInventory(inventory)) return fail('行囊数据异常。');
  const meta = getItemDef(def);
  if (!meta) return fail('未知物品，无法入囊。');
  if (!isPositiveInt(qty)) return fail('物品数量无效。');
  if (!VALID_PLACES.has(place)) return fail('存放位置无效。');
  if (place === 'worn') {
    if (!meta.equip || qty !== 1) return fail('此物不可直接穿戴。');
  }

  const draft = cloneValue(inventory);
  if (place === 'worn') {
    for (const row of draft.items) {
      if (row.place === 'worn' && getItemDef(row.def)?.equip === meta.equip) {
        row.place = 'bag';
      }
    }
  }
  const uid = insertIntoDraft(draft, def, qty, place, String(source || '随身所得'), false, null);
  if (!validateInventory(draft)) return fail('物品入囊校验未通过。');
  return { ok: true, inventory: deepFreeze(draft), uid };
}

export function removeItemByDef(inventory, def, qty = 1, place = 'bag') {
  const fail = (error) => ({ ok: false, inventory, error });
  if (!validateInventory(inventory)) return fail('行囊数据异常。');
  if (!getItemDef(def)) return fail('未知物品。');
  if (!isPositiveInt(qty)) return fail('扣除数量无效。');
  if (countUsableItem(inventory, def, place) < qty) return fail('随身物品数量不足。');

  const draft = cloneValue(inventory);
  let remaining = qty;
  for (let i = 0; i < draft.items.length && remaining > 0; i += 1) {
    const row = draft.items[i];
    if (row.def !== def || row.place !== place || row.locked) continue;
    const take = Math.min(remaining, row.qty);
    row.qty -= take;
    remaining -= take;
  }
  draft.items = draft.items.filter((r) => r.qty > 0);
  if (!validateInventory(draft)) return fail('扣除后行囊校验异常。');
  return { ok: true, inventory: deepFreeze(draft) };
}

export function removeItemByUid(inventory, uid, qty = 1) {
  const fail = (error) => ({ ok: false, inventory, error });
  if (!validateInventory(inventory)) return fail('行囊数据异常。');
  if (!isPositiveInt(qty)) return fail('消耗数量无效。');

  const draft = cloneValue(inventory);
  const idx = draft.items.findIndex((r) => r.uid === uid);
  if (idx < 0) return fail('未找到该物品。');
  const row = draft.items[idx];
  if (row.locked) return fail('物品已锁定，不可消耗。');
  if (row.place === 'worn') return fail('穿戴中物品不可直接消耗。');
  if (qty > row.qty) return fail('物品数量不足。');

  if (qty === row.qty) {
    draft.items.splice(idx, 1);
  } else {
    row.qty -= qty;
  }
  if (!validateInventory(draft)) return fail('行囊校验异常。');
  return { ok: true, inventory: deepFreeze(draft), removedDef: row.def, source: row.source };
}

export function markItemRead(inventory, uid) {
  const fail = (error) => ({ ok: false, inventory, error });
  if (!validateInventory(inventory)) return fail('行囊数据异常。');
  const draft = cloneValue(inventory);
  const row = draft.items.find((r) => r.uid === uid);
  if (!row) return fail('未找到对应典籍。');
  row.read = true;
  return { ok: true, inventory: deepFreeze(draft) };
}

export function setItemTemperLevel(inventory, uid, level) {
  const fail = (error) => ({ ok: false, inventory, error });
  if (!validateInventory(inventory)) return fail('行囊数据异常。');
  if (!Number.isInteger(level) || level < 0 || level > 2) return fail('淬炼等阶无效。');
  const draft = cloneValue(inventory);
  const row = draft.items.find((r) => r.uid === uid);
  if (!row) return fail('未找到该器物。');
  if (!getItemDef(row.def)?.equip) return fail('此物不可淬炼。');
  row.temperLevel = level;
  if (!validateInventory(draft)) return fail('淬炼后行囊校验异常。');
  return { ok: true, inventory: deepFreeze(draft) };
}

export function transferItem(inventory, uid, targetPlace, qty) {
  const fail = (error) => ({ ok: false, inventory, error });
  if (!validateInventory(inventory)) return fail('行囊数据异常。');
  if (targetPlace !== 'bag' && targetPlace !== 'case') {
    return fail('仅可在行囊与家匣间转移。');
  }

  const draft = cloneValue(inventory);
  const idx = draft.items.findIndex((r) => r.uid === uid);
  if (idx < 0) return fail('物品已不在此处。');
  const row = draft.items[idx];
  if (row.place === 'worn') return fail('请先卸下或换穿后再存放。');
  if (row.place === targetPlace) return fail('物品已在该处。');

  const moveQty = qty === undefined ? row.qty : qty;
  if (!isPositiveInt(moveQty) || moveQty > row.qty) return fail('转移数量无效。');

  const isWhole = moveQty === row.qty;
  const { def, source, locked, read, temperLevel } = row;
  if (isWhole) {
    draft.items.splice(idx, 1);
  } else {
    row.qty -= moveQty;
  }

  const newUid = insertIntoDraft(draft, def, moveQty, targetPlace, source, locked, isWhole ? uid : null);
  const targetRow = draft.items.find((r) => r.uid === newUid);
  if (targetRow) {
    if (read !== undefined) targetRow.read = read;
    if (temperLevel !== undefined) targetRow.temperLevel = temperLevel;
  }

  if (!validateInventory(draft)) return fail('转移后行囊校验未通过。');
  return { ok: true, inventory: deepFreeze(draft), uid: newUid };
}

export function equipItem(inventory, uid, cultivation = null) {
  const fail = (error) => ({ ok: false, inventory, error });
  if (!validateInventory(inventory)) return fail('行囊数据异常。');

  const draft = cloneValue(inventory);
  const row = draft.items.find((r) => r.uid === uid);
  if (!row) return fail('未找到该装备。');
  const def = getItemDef(row.def);
  if (!def?.equip) return fail('此物不可穿戴。');
  if (row.place === 'worn') return fail('该装备已在身上。');

  for (const existing of draft.items) {
    if (existing.place === 'worn' && getItemDef(existing.def)?.equip === def.equip) {
      existing.place = 'bag';
    }
  }
  row.place = 'worn';

  if (!validateInventory(draft)) return fail('穿戴后行囊校验异常。');
  return { ok: true, inventory: deepFreeze(draft), loadout: computeLoadout(draft, cultivation) };
}

export function unequipSlot(inventory, slot, cultivation = null) {
  const fail = (error) => ({ ok: false, inventory, error });
  if (!validateInventory(inventory)) return fail('行囊数据异常。');
  if (slot === 'robe') return fail('须穿一件法衣，请直接换穿。');
  if (slot !== 'heart') return fail('未知装备部位。');

  const draft = cloneValue(inventory);
  const worn = draft.items.find((r) => r.place === 'worn' && getItemDef(r.def)?.equip === slot);
  if (!worn) return fail('当前未佩戴佩饰。');
  worn.place = 'bag';

  if (!validateInventory(draft)) return fail('卸下后行囊校验异常。');
  return { ok: true, inventory: deepFreeze(draft), loadout: computeLoadout(draft, cultivation) };
}
