// Alchemy, talisman crafting (with fire-heat grading), Forge Tempering (+1/+2),
// and Craft-Lane / Night Market shops.
// Every label <= 6, tag <= 4, note/reason <= 25 chars; zero forbidden words.
// Zero DOM, zero external dependencies.

import {
  addItem,
  computeLoadout,
  countItem,
  countUsableItem,
  getItemDef,
  removeItemByDef,
  setItemTemperLevel,
} from './inventory.js';
import { deepFreeze } from './rules.js';

export const TEMPER_TAGS = Object.freeze(['未淬', '淬灵+1', '精炼+2']);

export const RECIPES = deepFreeze([
  {
    id: 'craft-elixir',
    label: '炼回气丹',
    kind: 'alchemy',
    tag: '丹药',
    outputDef: 'elixir',
    outputQty: 1,
    bonusXp: 10,
    ingredients: [
      { def: 'herb', qty: 1 },
      { def: 'bamboo_dew', qty: 1 },
    ],
    note: '灵草配竹心露，炼成回气丹一颗。',
  },
  {
    id: 'craft-peiyuan',
    label: '炼培元丹',
    kind: 'alchemy',
    tag: '破境',
    outputDef: 'peiyuan_pill',
    outputQty: 1,
    bonusXp: 14,
    ingredients: [
      { def: 'herb', qty: 1 },
      { def: 'bamboo_dew', qty: 1 },
      { def: 'flame_sand', qty: 1 },
    ],
    note: '三味合炼培元丹，精进三十五灵元。',
  },
  {
    id: 'craft-xuanling',
    label: '炼玄灵露',
    kind: 'alchemy',
    tag: '灵露',
    outputDef: 'xuanling_dew',
    outputQty: 1,
    bonusXp: 20,
    ingredients: [
      { def: 'herb', qty: 1 },
      { def: 'bamboo_dew', qty: 2 },
      { def: 'cold_stone', qty: 1 },
    ],
    note: '三材凝炼玄灵露，大增六十灵元。',
  },
  {
    id: 'craft-jiuzhuan',
    label: '炼九转丹',
    kind: 'alchemy',
    tag: '奇丹',
    outputDef: 'jiuzhuan_pill',
    outputQty: 1,
    bonusXp: 28,
    ingredients: [
      { def: 'red_lotus', qty: 1 },
      { def: 'herb', qty: 2 },
      { def: 'cold_stone', qty: 1 },
    ],
    note: '九叶赤莲合炼，永增血气上限与灵元。',
  },
  {
    id: 'craft-qingxin',
    label: '配清心散',
    kind: 'alchemy',
    tag: '凝神',
    outputDef: 'qingxin_powder',
    outputQty: 1,
    bonusXp: 10,
    ingredients: [
      { def: 'bamboo_dew', qty: 1 },
      { def: 'cold_stone', qty: 1 },
    ],
    note: '寒石配竹露，助破境时心神更稳。',
  },
  {
    id: 'craft-remedy',
    label: '配安神草',
    kind: 'alchemy',
    tag: '安兽',
    outputDef: 'remedy',
    outputQty: 1,
    bonusXp: 8,
    ingredients: [
      { def: 'herb', qty: 1 },
      { def: 'talisman_paper', qty: 1 },
    ],
    note: '灵草封包成安神草，可安抚妖狼。',
  },
  {
    id: 'craft-ward',
    label: '画护身符',
    kind: 'talisman',
    tag: '护盾',
    outputDef: 'ward_talisman',
    outputQty: 1,
    bonusXp: 10,
    ingredients: [
      { def: 'talisman_paper', qty: 1 },
      { def: 'stone', qty: 1 },
    ],
    note: '灵石引气画护身符，战斗按4护体。',
  },
  {
    id: 'craft-thunder',
    label: '画引雷符',
    kind: 'talisman',
    tag: '破盾',
    outputDef: 'thunder_talisman',
    outputQty: 1,
    bonusXp: 12,
    ingredients: [
      { def: 'talisman_paper', qty: 1 },
      { def: 'flame_sand', qty: 1 },
    ],
    note: '赤焰砂绘引雷符，落雷破敌护盾。',
  },
  {
    id: 'craft-dark-robe',
    label: '炼玄墨衫',
    kind: 'gear',
    tag: '法衣',
    outputDef: 'dark_robe',
    outputQty: 1,
    bonusXp: 18,
    ingredients: [
      { def: 'cold_stone', qty: 2 },
      { def: 'flame_sand', qty: 2 },
    ],
    note: '寒石赤砂织玄墨云衫，增血减伤。',
  },
  {
    id: 'craft-lotus-seal',
    label: '刻青莲印',
    kind: 'gear',
    tag: '佩饰',
    outputDef: 'lotus_seal',
    outputQty: 1,
    bonusXp: 18,
    ingredients: [
      { def: 'cold_stone', qty: 1 },
      { def: 'bamboo_dew', qty: 2 },
      { def: 'stone', qty: 2 },
    ],
    note: '雕琢青莲印佩饰，省三气增破盾。',
  },
]);

export const SHOPS = deepFreeze({
  'herbalist-shop': {
    id: 'herbalist-shop',
    name: '百草药铺',
    tag: '丹药草摊',
    nightOnly: false,
    items: [
      { itemId: 'herb-elixir', def: 'elixir', qty: 1, price: 1, unique: false },
      { itemId: 'herb-remedy', def: 'remedy', qty: 1, price: 1, unique: false },
      { itemId: 'herb-qingxin', def: 'qingxin_powder', qty: 1, price: 2, unique: false },
      { itemId: 'herb-leaf', def: 'herb', qty: 1, price: 1, unique: false },
    ],
  },
  'alchemist-shop': {
    id: 'alchemist-shop',
    name: '坊市丹摊',
    tag: '丹药灵材',
    nightOnly: false,
    items: [
      { itemId: 'alc-peiyuan', def: 'peiyuan_pill', qty: 1, price: 2, unique: false },
      { itemId: 'alc-qingxin', def: 'qingxin_powder', qty: 1, price: 2, unique: false },
      { itemId: 'alc-flame-sand', def: 'flame_sand', qty: 1, price: 1, unique: false },
      { itemId: 'alc-bamboo-dew', def: 'bamboo_dew', qty: 1, price: 1, unique: false },
    ],
  },
  'talisman-shop': {
    id: 'talisman-shop',
    name: '符箓画摊',
    tag: '灵符符纸',
    nightOnly: false,
    items: [
      { itemId: 'tal-paper', def: 'talisman_paper', qty: 2, price: 1, unique: false },
      { itemId: 'tal-ward', def: 'ward_talisman', qty: 1, price: 2, unique: false },
      { itemId: 'tal-thunder', def: 'thunder_talisman', qty: 1, price: 2, unique: false },
      { itemId: 'tal-cold', def: 'cold_stone', qty: 1, price: 2, unique: false },
    ],
  },
  'night-market': {
    id: 'night-market',
    name: '深夜旧书摊',
    tag: '子夜珍奇',
    nightOnly: true,
    items: [
      { itemId: 'nm-cloud-robe', def: 'cloud_robe', qty: 1, price: 5, unique: true },
      { itemId: 'nm-lotus-seal', def: 'lotus_seal', qty: 1, price: 4, unique: true },
      { itemId: 'nm-book-metal', def: 'text.metal', qty: 1, price: 3, unique: true },
      { itemId: 'nm-book-wood', def: 'text.wood', qty: 1, price: 3, unique: true },
      { itemId: 'nm-book-water', def: 'text.water', qty: 1, price: 3, unique: true },
      { itemId: 'nm-book-fire', def: 'text.fire', qty: 1, price: 3, unique: true },
      { itemId: 'nm-peiyuan', def: 'peiyuan_pill', qty: 1, price: 2, unique: false },
    ],
  },
});

const RECIPE_MAP = new Map(RECIPES.map((r) => [r.id, r]));

export function getRecipeById(id) {
  return typeof id === 'string' && RECIPE_MAP.has(id) ? RECIPE_MAP.get(id) : null;
}

export function canCraftRecipe(inventory, recipeId) {
  const recipe = getRecipeById(recipeId);
  if (!recipe || !inventory) return false;
  if (recipe.kind === 'gear' && countItem(inventory, recipe.outputDef, 'all') > 0) {
    return false;
  }
  return recipe.ingredients.every(
    (ing) => countUsableItem(inventory, ing.def, 'bag') >= ing.qty,
  );
}

export function executeCraft(inventory, recipeId, heatScore = 0.65) {
  const recipe = getRecipeById(recipeId);
  if (!recipe) {
    return { ok: false, error: '未知配方。', inventory };
  }
  if (recipe.kind === 'gear' && countItem(inventory, recipe.outputDef, 'all') > 0) {
    return { ok: false, error: '已拥有此件器物，无须重炼。', inventory };
  }

  for (const ing of recipe.ingredients) {
    if (countUsableItem(inventory, ing.def, 'bag') < ing.qty) {
      const name = getItemDef(ing.def)?.name || '原料';
      return { ok: false, error: `缺少${name}，无法开炉。`, inventory };
    }
  }

  let workingInv = inventory;
  for (const ing of recipe.ingredients) {
    const deducted = removeItemByDef(workingInv, ing.def, ing.qty, 'bag');
    if (!deducted.ok) {
      return { ok: false, error: deducted.error, inventory };
    }
    workingInv = deducted.inventory;
  }

  const score = Number.isFinite(heatScore) ? Math.max(0, Math.min(1, heatScore)) : 0.5;
  let grade;
  let gradeTag;
  let outputQty = recipe.outputQty;
  let bonusXp = recipe.bonusXp;

  if (score >= 0.78) {
    grade = 'superior';
    gradeTag = '上品';
    if (recipe.kind !== 'gear') outputQty += 1;
    bonusXp = Math.round(recipe.bonusXp * 1.4);
  } else if (score >= 0.4) {
    grade = 'standard';
    gradeTag = '中品';
  } else {
    grade = 'inferior';
    gradeTag = '次品';
    bonusXp = Math.max(4, Math.round(recipe.bonusXp * 0.5));
  }

  const source = recipe.kind === 'talisman' ? '亲手绘制' : '亲手炼制';
  const granted = addItem(workingInv, recipe.outputDef, outputQty, 'bag', source);
  if (!granted.ok) {
    return { ok: false, error: granted.error, inventory };
  }

  const outName = getItemDef(recipe.outputDef)?.name || recipe.label;
  const qtyText = outputQty > 1 ? `×${outputQty}` : '';
  return {
    ok: true,
    grade,
    gradeTag,
    outputDef: recipe.outputDef,
    outputQty,
    bonusXp,
    inventory: granted.inventory,
    notice: `火候${gradeTag}，制成${outName}${qtyText}。`,
  };
}

function buildTemperStatDiffs(meta, defId, curLevel, nextLevel) {
  if (!meta?.equip) return Object.freeze([]);
  const diffs = [];
  if (meta.equip === 'robe') {
    const hpAt = (lvl) => 80 + (meta.hpBonus || 0) + (lvl >= 2 ? 32 : lvl === 1 ? 15 : 0);
    const spdAt = (lvl) => (meta.speedPct || 0) + (lvl >= 2 ? 10 : lvl === 1 ? 5 : 0);
    diffs.push(
      Object.freeze({
        label: '气血',
        before: String(hpAt(curLevel)),
        after: String(hpAt(nextLevel ?? curLevel)),
      }),
      Object.freeze({
        label: '移速',
        before: `+${spdAt(curLevel)}%`,
        after: `+${spdAt(nextLevel ?? curLevel)}%`,
      }),
    );
    if (meta.damageReduction) {
      const pct = Math.round(meta.damageReduction * 100);
      diffs.push(Object.freeze({ label: '减伤', before: `${pct}%`, after: `${pct}%` }));
    }
  } else {
    const discAt = (lvl) => (meta.discount || 0) + lvl;
    diffs.push(
      Object.freeze({
        label: '省气',
        before: String(discAt(curLevel)),
        after: String(discAt(nextLevel ?? curLevel)),
      }),
    );
    if (defId === 'charm') {
      const hpAt = (lvl) => (lvl >= 2 ? 24 : lvl === 1 ? 12 : 0);
      diffs.push(
        Object.freeze({
          label: '气血',
          before: `+${hpAt(curLevel)}`,
          after: `+${hpAt(nextLevel ?? curLevel)}`,
        }),
      );
    }
    if ((nextLevel ?? curLevel) >= 2 || curLevel >= 2) {
      const dmgAt = (lvl) => (lvl >= 2 ? 6 : 0);
      diffs.push(
        Object.freeze({
          label: '增伤',
          before: `+${dmgAt(curLevel)}%`,
          after: `+${dmgAt(nextLevel ?? curLevel)}%`,
        }),
      );
    }
    if (meta.dashCdrPct) {
      diffs.push(
        Object.freeze({
          label: '踏影',
          before: `-${meta.dashCdrPct}%`,
          after: `-${meta.dashCdrPct}%`,
        }),
      );
    }
  }
  return Object.freeze(diffs);
}

export function getTemperSpec(itemRow, inventory) {
  if (!itemRow || typeof itemRow !== 'object') {
    return Object.freeze({
      ok: false,
      canTemper: false,
      maxLevel: false,
      currentLevel: 0,
      nextLevel: null,
      currentTag: TEMPER_TAGS[0],
      nextTag: '',
      ingredients: Object.freeze([]),
      statDiffs: Object.freeze([]),
      bonusText: '',
      reason: '请先择取一件法衣或佩饰。',
    });
  }

  const meta = getItemDef(itemRow.def);
  if (!meta?.equip) {
    return Object.freeze({
      ok: false,
      uid: itemRow.uid,
      def: itemRow.def,
      name: meta?.name || itemRow.def,
      canTemper: false,
      maxLevel: false,
      currentLevel: 0,
      nextLevel: null,
      currentTag: TEMPER_TAGS[0],
      nextTag: '',
      ingredients: Object.freeze([]),
      statDiffs: Object.freeze([]),
      bonusText: '',
      reason: '此物非穿戴法衣或佩饰。',
    });
  }

  const cur = Number.isInteger(itemRow.temperLevel) ? itemRow.temperLevel : 0;
  if (cur >= 2) {
    return Object.freeze({
      ok: true,
      uid: itemRow.uid,
      def: itemRow.def,
      name: meta.name,
      equip: meta.equip,
      canTemper: false,
      maxLevel: true,
      currentLevel: 2,
      nextLevel: null,
      currentTag: TEMPER_TAGS[2],
      nextTag: '已满阶',
      ingredients: Object.freeze([]),
      statDiffs: buildTemperStatDiffs(meta, itemRow.def, 2, 2),
      bonusText: '已至精炼满阶，无需再淬。',
      reason: '此件器物已达精炼满阶。',
    });
  }

  const nextLevel = cur + 1;
  const isRobe = meta.equip === 'robe';
  const ingredients =
    cur === 0
      ? [
          { def: 'stone', qty: 2 },
          { def: isRobe ? 'cold_stone' : 'flame_sand', qty: 1 },
        ]
      : [
          { def: 'stone', qty: 3 },
          { def: 'cold_stone', qty: 2 },
          { def: 'flame_sand', qty: 1 },
        ];

  let bonusText;
  if (isRobe) {
    bonusText = nextLevel === 1 ? '气血+15，移速+5%。' : '气血共+32，移速共+10%。';
  } else if (itemRow.def === 'charm') {
    bonusText = nextLevel === 1 ? '施术省1气，气血+12。' : '省2气，气血+24，伤+6%。';
  } else {
    bonusText = nextLevel === 1 ? '每次施术再省1点灵气。' : '再省2点灵气，伤增6%。';
  }

  let canTemper = true;
  let reason = '';
  const detailedIngredients = ingredients.map((ing) => {
    const have = inventory ? countUsableItem(inventory, ing.def, 'bag') : 0;
    const ingName = getItemDef(ing.def)?.name || ing.def;
    if (have < ing.qty && canTemper) {
      canTemper = false;
      reason = `缺少${ingName}（需${ing.qty}，存${have}）。`;
    }
    return Object.freeze({
      def: ing.def,
      name: ingName,
      qty: ing.qty,
      have,
      ok: have >= ing.qty,
    });
  });

  return Object.freeze({
    ok: true,
    uid: itemRow.uid,
    def: itemRow.def,
    name: meta.name,
    equip: meta.equip,
    canTemper,
    maxLevel: false,
    currentLevel: cur,
    nextLevel,
    currentTag: TEMPER_TAGS[cur],
    nextTag: TEMPER_TAGS[nextLevel],
    ingredients: Object.freeze(detailedIngredients),
    statDiffs: buildTemperStatDiffs(meta, itemRow.def, cur, nextLevel),
    bonusText,
    reason,
  });
}

export function executeTemper(inventory, uid, cultivation = null) {
  if (!inventory || !Array.isArray(inventory.items)) {
    return { ok: false, error: '行囊数据异常。', inventory };
  }
  const row = inventory.items.find((r) => r.uid === uid);
  if (!row) return { ok: false, error: '未找到该件器物。', inventory };
  if (row.place === 'case') {
    return { ok: false, error: '请先从家匣取出后再淬炼。', inventory };
  }

  const spec = getTemperSpec(row, inventory);
  if (!spec.canTemper) {
    return { ok: false, error: spec.reason || '当前不可淬炼。', inventory };
  }

  let workingInv = inventory;
  for (const ing of spec.ingredients) {
    const deducted = removeItemByDef(workingInv, ing.def, ing.qty, 'bag');
    if (!deducted.ok) {
      return { ok: false, error: deducted.error, inventory };
    }
    workingInv = deducted.inventory;
  }

  const upgraded = setItemTemperLevel(workingInv, uid, spec.nextLevel);
  if (!upgraded.ok) {
    return { ok: false, error: upgraded.error, inventory };
  }

  const loadout = computeLoadout(upgraded.inventory, cultivation);
  return {
    ok: true,
    uid,
    newLevel: spec.nextLevel,
    tag: spec.nextTag,
    bonusXp: spec.nextLevel === 1 ? 12 : 20,
    inventory: upgraded.inventory,
    loadout,
    notice: `${spec.name}已淬至${spec.nextTag}！`,
  };
}

function isUniqueItemOwned(def, inventory, state) {
  if (countItem(inventory, def, 'all') > 0) return true;
  const meta = getItemDef(def);
  if (meta?.teaches) {
    if (state?.cultivation?.learnedArts?.includes(meta.teaches)) return true;
    if (state?.story?.lesson?.learnedArtId === meta.teaches) return true;
  }
  return false;
}

export function getShopCatalog(shopId, state = null) {
  const shop = typeof shopId === 'string' && Object.hasOwn(SHOPS, shopId) ? SHOPS[shopId] : null;
  if (!shop) return null;

  const isNight = state?.clock?.slot === 'night';
  const open = !shop.nightOnly || isNight;
  const closedReason = open ? '' : '深夜旧书摊仅在子夜开市。';
  const inventory = state?.inventory || null;
  const stones = inventory ? countUsableItem(inventory, 'stone', 'bag') : 0;

  const items = shop.items.map((entry) => {
    const meta = getItemDef(entry.def);
    const owned = entry.unique && inventory ? isUniqueItemOwned(entry.def, inventory, state) : false;
    let canBuy = open && !owned && stones >= entry.price;
    let disabledReason = '';
    if (!open) disabledReason = closedReason;
    else if (owned) disabledReason = '已拥有此物，无须重复购入。';
    else if (stones < entry.price) disabledReason = `随身灵石不足${entry.price}枚。`;

    return Object.freeze({
      itemId: entry.itemId,
      def: entry.def,
      name: meta?.name || entry.def,
      tag: meta?.tag || '货品',
      note: meta?.note || '',
      qty: entry.qty,
      price: entry.price,
      unique: entry.unique,
      owned,
      canBuy,
      disabledReason,
    });
  });

  return Object.freeze({
    id: shop.id,
    name: shop.name,
    tag: shop.tag,
    open,
    closedReason,
    stones,
    items: Object.freeze(items),
  });
}

export function executeShopBuy(inventory, shopId, itemId, state = null) {
  const shop = typeof shopId === 'string' && Object.hasOwn(SHOPS, shopId) ? SHOPS[shopId] : null;
  if (!shop) return { ok: false, error: '未知商摊。', inventory };
  if (shop.nightOnly && state?.clock?.slot !== 'night') {
    return { ok: false, error: '深夜旧书摊仅在子夜开市。', inventory };
  }
  const entry = shop.items.find((it) => it.itemId === itemId);
  if (!entry) return { ok: false, error: '摊上并无此货。', inventory };

  if (entry.unique && isUniqueItemOwned(entry.def, inventory, state)) {
    return { ok: false, error: '已拥有此物，无须重复购入。', inventory };
  }

  const paid = removeItemByDef(inventory, 'stone', entry.price, 'bag');
  if (!paid.ok) {
    return { ok: false, error: `随身灵石不足${entry.price}枚。`, inventory };
  }

  const added = addItem(paid.inventory, entry.def, entry.qty, 'bag', shop.name);
  if (!added.ok) {
    return { ok: false, error: added.error, inventory };
  }

  const meta = getItemDef(entry.def);
  const qtySuffix = entry.qty > 1 ? `×${entry.qty}` : '';
  return {
    ok: true,
    inventory: added.inventory,
    itemDef: entry.def,
    qty: entry.qty,
    price: entry.price,
    notice: `购得${meta?.name || entry.def}${qtySuffix}入行囊。`,
  };
}
