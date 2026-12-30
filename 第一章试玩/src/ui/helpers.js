import { ARTS } from '../core/combat.js';
import { COMPANIONS, SEALS } from '../core/cultivation.js';
import { ITEM_DEFS } from '../core/inventory.js';
import {
  ABILITY_NAMES,
  ROOT_GRADES,
  ROOT_NAMES,
  getAptitudeSections,
} from '../core/aptitude.js';

export const SCENE_IDS = Object.freeze([
  'courtyard',
  'family-hall',
  'academy-hall',
  'south-street',
  'craft-lane',
  'tea-house',
  'herb-slope',
  'medicinal-valley',
  'bamboo-woods',
  'cliff-pavilion',
  'old-shrine',
  'moon-bridge',
  'mist-cave',
  'hidden-grotto',
  'river-pier',
  'ferry-deck',
]);

export const SCENE_NAMES = Object.freeze({
  courtyard: '城中庭院',
  'family-hall': '家宅正堂',
  'academy-hall': '传法书院',
  'south-street': '城南长街',
  'craft-lane': '百艺坊市',
  'tea-house': '临水茶楼',
  'herb-slope': '灵草坡',
  'medicinal-valley': '药王幽谷',
  'bamboo-woods': '青竹幽林',
  'cliff-pavilion': '望江古亭',
  'old-shrine': '荒郊旧祠',
  'moon-bridge': '断桥古渡',
  'mist-cave': '雾潭古洞',
  'hidden-grotto': '灵脉秘窟',
  'river-pier': '临江渡口',
  'ferry-deck': '渡舟甲板',
});

export const HOTSPOT_DEFAULT_LABELS = Object.freeze({
  // courtyard
  master: '拜见老师',
  chest: '家匣',
  'meditation-mat': '静室蒲团',
  'alchemy-stove': '庭院丹炉',
  // family-hall
  steward: '家宅长辈',
  'family-ledger': '家中账册',
  'ancestral-box': '祖传旧匣',
  // academy-hall
  librarian: '传法执事',
  'arena-master': '演武教头',
  'lore-desk': '残卷书案',
  'bronze-dummy': '演武铜人',
  // south-street
  noodle: '街口面摊',
  herb: '百草药铺',
  'pier-outpost': '渡口前哨',
  noticeboard: '城南告示',
  // craft-lane
  alchemist: '坊市丹师',
  'talisman-master': '符箓画师',
  'forge-stall': '百炼铁匠',
  'night-merchant': '深夜书商',
  // tea-house
  storyteller: '说书先生',
  'rival-guest': '陆沉舟',
  'tea-table': '临水茶座',
  // herb-slope
  gatherer: '采药人',
  wolf: '青鳞妖狼',
  'spirit-herb': '青露灵草',
  'spirit-spring': '山坡灵泉',
  // bamboo-woods
  'wood-scout': '巡林散修',
  'sword-stele': '竹林剑碑',
  rogue: '黑风劫修',
  'bamboo-dew-node': '竹心灵露',
  // cliff-pavilion
  'rival-duel': '陆沉舟',
  'cliff-chest': '望江石匣',
  'cliff-view': '望江古亭',
  // old-shrine
  'shrine-guard': '守祠老卒',
  'lantern-left': '左石灯',
  'lantern-mid': '中石灯',
  'lantern-right': '右石灯',
  golem: '石傀守卫',
  'ancient-stele': '旧祠古碑',
  // mist-cave
  serpent: '水煞灵蛇',
  'cave-array-gate': '水阵石门',
  'cold-stone-node': '寒潭矿脉',
  'tide-boss': '雾潭妖将',
  // hidden-grotto
  'secret-guardian': '玄冰古傀',
  'spirit-altar': '灵脉古坛',
  'jade-reliquary': '太虚玉匣',
  // medicinal-valley
  'valley-hermit': '隐世药叟',
  'rare-herb-node': '九叶赤莲',
  'venom-toad': '碧瘴毒蟾',
  'herb-pool': '灵泉药鼎',
  // moon-bridge
  'zither-cultivator': '断桥琴修',
  'zither-stone': '古琴青石',
  'shadow-assassin': '幽影剑客',
  // river-pier
  boatman: '渡口船家',
  'cargo-tally': '渡口点货',
  'farewell-guest': '临行道别',
  'boarding-plank': '登船跳板',
  // ferry-deck
  'deck-captain': '渡舟船主',
  'deck-rail': '凭栏望江',
  'deck-farewell': '舟头辞行',
});

export const PORTAL_DEFAULT_LABELS = Object.freeze({
  'to-courtyard': '回庭院',
  'to-family-hall': '家宅正堂',
  'to-academy-hall': '传法书院',
  'to-south-street': '城南长街',
  'to-craft-lane': '百艺坊市',
  'to-tea-house': '临水茶楼',
  'to-herb-slope': '灵草坡',
  'to-medicinal-valley': '药王幽谷',
  'to-bamboo-woods': '青竹幽林',
  'to-cliff-pavilion': '望江古亭',
  'to-old-shrine': '荒郊旧祠',
  'to-moon-bridge': '断桥古渡',
  'to-mist-cave': '雾潭古洞',
  'to-hidden-grotto': '灵脉秘窟',
  'to-river-pier': '临江渡口',
  'to-ferry-deck': '登舟甲板',
});

export const PRESET_NAMES = Object.freeze({
  male: ['林清砚', '沈怀舟', '谢明尘', '顾青禾'],
  female: ['林清露', '沈疏月', '谢明棠', '顾青岚'],
});

export const ART_LIST = Object.freeze(
  Array.isArray(ARTS) ? ARTS : Object.values(ARTS || {}),
);

export const ART_BY_ID = Object.freeze(
  Object.fromEntries(ART_LIST.map((art) => [art.id, art])),
);

const FALLBACK_EXT_ITEMS = Object.freeze({
  bamboo_dew: { def: 'bamboo_dew', name: '竹心露', category: '材料', tag: '幽林灵露', note: '青竹幽林采得灵露，炼丹良材。' },
  flame_sand: { def: 'flame_sand', name: '赤焰砂', category: '材料', tag: '火系灵材', note: '蕴含微火之力的朱砂，用于画符炼器。' },
  cold_stone: { def: 'cold_stone', name: '寒潭石', category: '材料', tag: '水灵矿石', note: '雾潭寒水凝成灵石，可配丹制器。' },
  talisman_paper: { def: 'talisman_paper', name: '残符纸', category: '材料', tag: '画符底纸', note: '灵竹所制符纸，用以绘制防攻符箓。' },
  peiyuan_pill: { def: 'peiyuan_pill', name: '培元丹', category: '丹药', tag: '固本增元', note: '服用增长灵元修为，兼复气血。' },
  qingxin_powder: { def: 'qingxin_powder', name: '清心散', category: '丹药', tag: '破境宁神', note: '服下后下次冲关破境判定区更宽。' },
  ward_talisman: { def: 'ward_talisman', name: '护身符', category: '符箓', tag: '即时护盾', note: '战时按4催动，即刻生成一层护盾。' },
  thunder_talisman: { def: 'thunder_talisman', name: '引雷符', category: '符箓', tag: '雷击破盾', note: '战时按4催动，引雷重创并速破敌盾。' },
  dark_robe: { def: 'dark_robe', name: '玄墨云衫', category: '法衣', tag: '玄衫减伤', equip: 'robe', note: '气血加三十五，移速增一成，受击减伤。' },
  cloud_robe: { def: 'cloud_robe', name: '流云法袍', category: '法衣', tag: '御风轻袍', equip: 'robe', note: '气血加四十五，移速增两成，可御风。' },
  lotus_seal: { def: 'lotus_seal', name: '青莲印', category: '佩饰', tag: '省气破盾', equip: 'heart', note: '施术少耗三气，击破敌盾威力大增。' },
  water_charm: { def: 'water_charm', name: '镇水玉符', category: '信物', tag: '破阵镇水', note: '旧祠镇水重宝，可直碎雾潭妖将水盾。' },
  xuanling_dew: { def: 'xuanling_dew', name: '玄灵露', category: '丹药', tag: '上等灵露', note: '服下增进六十灵元，兼复二十五气血。' },
  tea_letter: { def: 'tea_letter', name: '茶楼密信', category: '信物', tag: '论道密信', note: '临水茶楼论道所得，指向望江古亭暗匣。' },
  taixu_jade: { def: 'taixu_jade', name: '太虚灵玉', category: '信物', tag: '秘窟至宝', note: '灵脉秘窟古玉，携之登舟可启隐世终幕。' },
  gauntlet_medal: { def: 'gauntlet_medal', name: '演武金牌', category: '信物', tag: '三关魁首', note: '连破传法书院三关演武所颁魁首令牌。' },
  scroll_frag: { def: 'scroll_frag', name: '传法残卷', category: '材料', tag: '心法残页', note: '散落三处的残卷，集齐三页可复原心法。' },
  red_lotus: { def: 'red_lotus', name: '九叶赤莲', category: '材料', tag: '幽谷灵材', note: '药王幽谷稀世赤莲，可炼九转凝气丹。' },
  jiuzhuan_pill: { def: 'jiuzhuan_pill', name: '九转凝气丹', category: '丹药', tag: '永增上限', note: '永久增气血灵气上限十五，添百点灵元。' },
  star_pendant: { def: 'star_pendant', name: '星辉佩', category: '佩饰', tag: '省气踏影', equip: 'heart', discount: 3, dashCdrPct: 15, note: '施术省三气，踏影冷却缩减一成半。' },
});

export function getCompanionsList(bridge) {
  if (typeof bridge?.getCompanions === 'function') {
    const list = bridge.getCompanions();
    if (Array.isArray(list) && list.length > 0) return list;
  }
  return COMPANIONS;
}

export function getCompanionMeta(id, bridge) {
  if (!id) return null;
  const list = getCompanionsList(bridge);
  return list.find((c) => c.id === id) || null;
}

export function getSealsList(bridge) {
  if (typeof bridge?.getSeals === 'function') {
    const list = bridge.getSeals();
    if (Array.isArray(list) && list.length > 0) return list;
  }
  return SEALS;
}

export function getArtById(artId) {
  return ART_BY_ID[artId] || null;
}

export function getItemDef(def) {
  if (!def) return null;
  if (ITEM_DEFS && ITEM_DEFS[def]) return ITEM_DEFS[def];
  if (FALLBACK_EXT_ITEMS[def]) return FALLBACK_EXT_ITEMS[def];
  if (typeof def === 'string' && def.startsWith('text.')) {
    const artId = def.slice(5);
    const art = getArtById(artId);
    if (art) {
      return {
        def,
        name: art.name,
        category: '典籍',
        tag: art.tag || '典籍',
        teaches: art.id,
        note: art.desc || '研读后可领悟此门术法。',
      };
    }
  }
  return {
    def,
    name: String(def).slice(0, 6),
    category: '信物',
    tag: '物件',
    note: '随身携带之物。',
  };
}

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'className') {
      node.className = val;
    } else if (key === 'text') {
      node.textContent = String(val);
    } else if (key === 'dataset' && typeof val === 'object') {
      for (const [dk, dv] of Object.entries(val)) {
        if (dv !== undefined && dv !== null) node.dataset[dk] = String(dv);
      }
    } else if (key === 'style' && typeof val === 'object') {
      Object.assign(node.style, val);
    } else if (key.startsWith('on') && typeof val === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (val === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(val));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === undefined || child === null || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }
  return node;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function resolveManifestPath(bridge, relPath) {
  if (!relPath) return '';
  if (bridge && typeof bridge.resolveAssetUrl === 'function') {
    return bridge.resolveAssetUrl(relPath);
  }
  return './' + String(relPath).replace(/^\.?\//, '');
}

export function getPortraitUrl(bridge, gender, robe = 'bamboo') {
  const manifest = bridge?.manifest;
  const g = gender === 'female' ? 'female' : 'male';
  const r =
    robe === 'snowrobe' || robe === 'cloud_robe'
      ? 'snowrobe'
      : 'bamboo';
  const rel =
    manifest?.portraits?.[g]?.[robe] ||
    manifest?.portraits?.[g]?.[r] ||
    manifest?.portraits?.[g]?.bamboo ||
    '';
  return resolveManifestPath(bridge, rel);
}

const PAINTED_PORTRAIT_MAP = Object.freeze({
  master: 'master',
  rival: 'rival',
  rivalNpc: 'rival',
  'rival-guest': 'rival',
  'rival-duel': 'rival',
  zither: 'zither',
  zitherCultivator: 'zither',
  'zither-cultivator': 'zither',
  hermit: 'hermit',
  valleyHermit: 'hermit',
  'valley-hermit': 'hermit',
  steward: 'steward',
  storyteller: 'storyteller',
  gatherer: 'gatherer',
  shrineGuard: 'shrineGuard',
  'shrine-guard': 'shrineGuard',
});

export function createNpcPortrait(bridge, portraitKey, speaker = '') {
  const wrap = el('div', {
    className: 'ui-dialog__portrait',
    dataset: { testid: 'dialog-portrait' },
    'aria-hidden': 'true',
  });

  const manifest = bridge?.manifest;
  const camelKey = portraitKey
    ? String(portraitKey).replace(/-([a-z])/g, (_, c) => c.toUpperCase())
    : '';
  const npcEntry = portraitKey
    ? manifest?.actors?.npcs?.[portraitKey] || manifest?.actors?.npcs?.[camelKey]
    : null;

  function appendSpriteOrGlyph() {
    wrap.textContent = '';
    if (npcEntry && npcEntry.src) {
      const url = resolveManifestPath(bridge, npcEntry.src);
      const cols = Math.max(1, Number(npcEntry.frames) || 5);
      const rows =
        Number(npcEntry.rows) ||
        (String(npcEntry.src).includes('wave5') || String(npcEntry.src).includes('wave4')
          ? 2
          : String(npcEntry.src).includes('wave3')
            ? 3
            : 6);
      const rowIdx =
        typeof npcEntry.row === 'number'
          ? npcEntry.row
          : Array.isArray(npcEntry.rect) && npcEntry.rect[3]
            ? Math.round(npcEntry.rect[1] / npcEntry.rect[3])
            : 0;
      const yPct = rows > 1 ? (rowIdx / (rows - 1)) * 100 : 0;
      wrap.appendChild(
        el('span', {
          className: 'ui-dialog__portrait-sprite',
          style: {
            backgroundImage: `url("${url}")`,
            backgroundSize: `${cols * 100}% ${rows * 100}%`,
            backgroundPosition: `0% ${yPct}%`,
          },
        }),
      );
      return;
    }
    wrap.appendChild(
      el('span', {
        className: 'ui-dialog__portrait-glyph',
        text: String(speaker || '客').slice(0, 1),
      }),
    );
  }

  const paintedKey = portraitKey
    ? PAINTED_PORTRAIT_MAP[portraitKey] || PAINTED_PORTRAIT_MAP[camelKey]
    : null;
  const paintedPath = paintedKey ? manifest?.portraits?.[paintedKey] : null;
  if (paintedPath) {
    const img = el('img', {
      className: 'ui-dialog__portrait-painted',
      src: resolveManifestPath(bridge, paintedPath),
      alt: '',
    });
    img.addEventListener('error', appendSpriteOrGlyph);
    wrap.appendChild(img);
    return wrap;
  }

  appendSpriteOrGlyph();
  return wrap;
}

export function createSpriteIcon(bridge, kind, key, fallbackText = '物', size = 34) {
  const manifest = bridge?.manifest;
  const mapping =
    kind === 'art'
      ? manifest?.items?.arts?.[key]
      : manifest?.items?.map?.[key] ||
        (typeof key === 'string' && key.startsWith('text.')
          ? manifest?.items?.map?.book
          : null);
  const sheet = mapping ? manifest?.items?.sheets?.[mapping.sheet] : null;

  if (mapping && sheet && sheet.src) {
    const cols = Math.max(1, Number(sheet.cols) || 4);
    const rows = Math.max(1, Number(sheet.rows) || 2);
    const idx = Math.max(0, Number(mapping.index) || 0);
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const xPct = cols > 1 ? (col / (cols - 1)) * 100 : 0;
    const yPct = rows > 1 ? (row / (rows - 1)) * 100 : 0;
    const url = resolveManifestPath(bridge, sheet.src);
    return el('span', {
      className: 'ui-sprite-icon',
      'aria-hidden': 'true',
      style: {
        width: `${size}px`,
        height: `${size}px`,
        backgroundImage: `url("${url}")`,
        backgroundSize: `${cols * 100}% ${rows * 100}%`,
        backgroundPosition: `${xPct}% ${yPct}%`,
      },
    });
  }

  return el('span', {
    className: 'ui-sprite-icon ui-sprite-icon--fallback',
    'aria-hidden': 'true',
    style: { width: `${size}px`, height: `${size}px` },
    text: String(fallbackText || '物').slice(0, 1),
  });
}

export function formatShortLabel(text, max = 6) {
  const s = String(text || '').trim();
  return s.length <= max ? s : s.slice(0, max);
}

export function formatDetail(text, max = 25) {
  const s = String(text || '').trim();
  return s.length <= max ? s : s.slice(0, max - 1) + '…';
}

export function formatTimestamp(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${mm}-${dd} ${hh}:${mi}`;
  } catch {
    return '';
  }
}

export function formatClockChipFallback(clock) {
  const days = ['初一', '初二', '初三'];
  const slots = { morning: '晨', noon: '午', dusk: '暮', night: '夜' };
  const d = days[clamp((clock?.day || 1) - 1, 0, 2)];
  const s = slots[clock?.slot] || '晨';
  return `${d}·${s}`;
}

export function getRealmNameFallback(realm) {
  if (realm === 3) return '炼气三层';
  if (realm === 2) return '炼气二层';
  return '炼气一层';
}

export function getMasteryTagFallback(level) {
  if (level >= 3) return '贯通';
  if (level === 2) return '熟稔';
  return '初窥';
}

export function buildAptitudeSectionsSafe(aptitude) {
  if (!aptitude) {
    return { 灵根: [], 身心: [], 血脉: [], 天赋: [] };
  }
  if (typeof getAptitudeSections === 'function') {
    const raw = getAptitudeSections(aptitude);
    if (raw && typeof raw === 'object') {
      return raw;
    }
  }
  const roots = (aptitude.roots || []).map((grade, idx) => ({
    name: ROOT_NAMES[idx] || `根${idx + 1}`,
    tag: ROOT_GRADES[grade] || '未显',
    grade,
    active: grade > 0,
    note: grade > 0 ? `${ROOT_NAMES[idx]}灵根${ROOT_GRADES[grade]}，施同属术法省二气。` : '尚未显现此属灵根。',
  }));
  const abilities = (aptitude.abilities || []).map((ab, idx) => ({
    name: ab.name || ABILITY_NAMES[idx] || '身心',
    tag: typeof ab.grade === 'number' ? ROOT_GRADES[ab.grade] || '寻常' : ab.grade || '寻常',
    grade: ab.grade,
    active: true,
    note: ab.note || '资质平正，待修行砥砺。',
  }));
  const bloodline = [
    {
      name: aptitude.bloodline?.name || '凡俗血脉',
      tag: aptitude.bloodline?.tag || '血脉',
      active: true,
      note: aptitude.bloodline?.note || '脉息清正，无异象。',
    },
    {
      name: aptitude.constitution?.name || '寻常体质',
      tag: aptitude.constitution?.tag || '体质',
      active: true,
      note: aptitude.constitution?.note || '筋骨匀称，可堪吐纳。',
    },
  ];
  const talent = [
    {
      name: aptitude.talent?.name || '静水明心',
      tag: aptitude.talent?.tag || (aptitude.talent?.awakened ? '已醒' : '未显'),
      active: aptitude.talent?.awakened !== false,
      note: aptitude.talent?.note || '临阵不乱，心思澄明。',
    },
  ];
  return { 灵根: roots, 身心: abilities, 血脉: bloodline, 天赋: talent };
}

export function normalizeAptEntry(entry) {
  const name = entry?.name || entry?.label || '未详';
  const grade =
    typeof entry?.tag === 'string' && entry.tag
      ? entry.tag
      : typeof entry?.grade === 'string'
        ? entry.grade
        : typeof entry?.grade === 'number'
          ? ROOT_GRADES[entry.grade] || ''
          : entry?.value || '';
  const latent =
    entry?.active === false ||
    Boolean(entry?.latent) ||
    grade === '未显' ||
    entry?.awakened === false;
  const note = formatDetail(entry?.note || entry?.detail || '暂未显现异状。', 25);
  return { name, grade, latent, note };
}

export function renderAptitudeMatrix({
  container,
  aptitude,
  uiState,
  onUiChange,
  onClose,
  playClick,
  title = '灵根资质',
}) {
  const sections = buildAptitudeSectionsSafe(aptitude);
  const shelfNames = ['灵根', '身心', '血脉', '天赋'];
  const activeShelf = shelfNames.includes(uiState.aptShelf) ? uiState.aptShelf : '灵根';
  const rawEntries = Array.isArray(sections[activeShelf]) ? sections[activeShelf] : [];
  const entries = rawEntries.map(normalizeAptEntry);
  const selectedIndex = clamp(uiState.aptIndex ?? 0, 0, Math.max(0, entries.length - 1));
  const selectedEntry = entries[selectedIndex] || null;

  container.textContent = '';

  const head = el('div', { className: 'ui-apt__head' }, [
    el('span', { className: 'ui-apt__title', text: title }),
    el('button', {
      type: 'button',
      className: 'ui-close-btn',
      text: '收起',
      'aria-label': '收起资质',
      onClick: () => {
        playClick?.();
        onClose?.();
      },
    }),
  ]);

  const tabs = el(
    'div',
    { className: 'ui-apt__tabs', role: 'tablist', 'aria-label': '资质分页' },
    shelfNames.map((shelf) =>
      el('button', {
        type: 'button',
        className: 'ui-apt__tab',
        'aria-pressed': String(shelf === activeShelf),
        text: shelf,
        onClick: () => {
          playClick?.();
          uiState.aptShelf = shelf;
          uiState.aptIndex = 0;
          onUiChange?.();
        },
      }),
    ),
  );

  const gridClass =
    activeShelf === '血脉'
      ? 'ui-apt__grid ui-apt__grid--two'
      : activeShelf === '天赋'
        ? 'ui-apt__grid ui-apt__grid--one'
        : 'ui-apt__grid';

  const grid = el(
    'div',
    { className: gridClass },
    entries.map((entry, idx) => {
      const isSelected = idx === selectedIndex;
      return el(
        'button',
        {
          type: 'button',
          className: `ui-apt__cell${entry.latent ? ' ui-apt__cell--latent' : ''}`,
          'aria-pressed': String(isSelected),
          onClick: () => {
            playClick?.();
            uiState.aptIndex = idx;
            onUiChange?.();
          },
          onFocus: () => {
            if (uiState.aptIndex !== idx) {
              uiState.aptIndex = idx;
              const noteEl = container.querySelector('.ui-apt__note');
              if (noteEl) noteEl.textContent = entry.note;
              const cells = container.querySelectorAll('.ui-apt__cell');
              cells.forEach((c, ci) => c.setAttribute('aria-pressed', String(ci === idx)));
            }
          },
        },
        [
          el('span', { className: 'ui-apt__cell-name', text: formatShortLabel(entry.name, 6) }),
          el('span', { className: 'ui-apt__cell-grade', text: formatShortLabel(entry.grade, 4) }),
        ],
      );
    }),
  );

  const noteText = selectedEntry
    ? selectedEntry.note
    : formatDetail(aptitude?.summary || '点选条目查看说明。', 25);

  const note = el('div', {
    className: 'ui-apt__note',
    dataset: { uiRole: 'detail' },
    text: noteText,
  });

  container.append(head, tabs, grid, note);
}
